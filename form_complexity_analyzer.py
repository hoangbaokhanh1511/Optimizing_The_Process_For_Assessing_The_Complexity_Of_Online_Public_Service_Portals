
import re
import json
import argparse
from dataclasses import dataclass, asdict
from pathlib import Path
from typing import List, Dict, Any, Optional

from bs4 import BeautifulSoup
from playwright.sync_api import sync_playwright


@dataclass
class FieldInfo:
    tag: str
    input_type: str
    name: str
    field_id: str
    label: str
    placeholder: str
    required: bool
    visible: bool
    readonly: bool
    disabled: bool
    is_manual_input: bool
    is_upload: bool


def clean_text(text: Optional[str]) -> str:
    if not text:
        return ""
    return re.sub(r"\s+", " ", text).strip()


def normalize(text: Optional[str]) -> str:
    return clean_text(text).lower()


def safe_attr(el, attr_name: str) -> str:
    return clean_text(el.get(attr_name, ""))


def is_required(el) -> bool:
    attrs = el.attrs
    if "required" in attrs:
        return True
    if str(attrs.get("aria-required", "")).lower() == "true":
        return True
    cls = attrs.get("class", [])
    if isinstance(cls, list):
        cls = " ".join(cls)
    cls = str(cls).lower()
    label_text = clean_text(el.parent.get_text(" ", strip=True)).lower() if el.parent else ""
    return ("required" in cls) or ("*" in label_text)


def is_disabled(el) -> bool:
    attrs = el.attrs
    return "disabled" in attrs or str(attrs.get("aria-disabled", "")).lower() == "true"


def is_readonly(el) -> bool:
    attrs = el.attrs
    return "readonly" in attrs or str(attrs.get("aria-readonly", "")).lower() == "true"


def is_hidden_like(el) -> bool:
    style = normalize(el.get("style", ""))
    input_type = normalize(el.get("type", ""))
    hidden_attr = "hidden" in el.attrs
    cls = el.get("class", [])
    if isinstance(cls, list):
        cls = " ".join(cls)
    cls = str(cls).lower()
    if input_type == "hidden":
        return True
    if hidden_attr:
        return True
    if "display:none" in style or "visibility:hidden" in style:
        return True
    if "hidden" in cls and "not-hidden" not in cls:
        return True
    return False

def has_hidden_ancestor(el) -> bool:
    parent = el.parent
    while parent and getattr(parent, "name", None):
        style = normalize(parent.get("style", ""))
        cls = parent.get("class", [])
        if isinstance(cls, list):
            cls = " ".join(cls)
        cls = str(cls).lower()

        if "hidden" in parent.attrs:
            return True
        if "display:none" in style or "visibility:hidden" in style:
            return True
        if "hidden" in cls and "not-hidden" not in cls:
            return True

        parent = parent.parent
    return False

def find_label_for_field(soup: BeautifulSoup, el) -> str:
    field_id = el.get("id", "")
    if field_id:
        lab = soup.find("label", attrs={"for": field_id})
        if lab:
            txt = clean_text(lab.get_text(" ", strip=True))
            return txt.replace("(*)", "").replace("*", "").strip()

    # Tìm form-group gần nhất rồi lấy .label-text
    parent = el.parent
    while parent and getattr(parent, "name", None):
        classes = parent.get("class", [])
        if isinstance(classes, list) and "form-group" in classes:
            label_div = parent.find(class_="label-text")
            if label_div:
                txt = clean_text(label_div.get_text(" ", strip=True))
                return txt.replace("(*)", "").replace("*", "").strip()
        parent = parent.parent

    # fallback
    prev = el.find_previous(["label", "div", "span", "p"])
    if prev:
        txt = clean_text(prev.get_text(" ", strip=True))
        txt = txt.replace("(*)", "").replace("*", "").strip()
        if 0 < len(txt) <= 150:
            return txt

    return ""


def infer_manual_input(tag: str, input_type: str, readonly: bool, disabled: bool) -> bool:
    """
    Chỉ tính các trường nhập thủ công thật sự bằng bàn phím.
    Không tính:
    - select dropdown
    - checkbox / radio
    - date/time picker
    - field chỉ đọc hoặc bị disable
    """
    if readonly or disabled:
        return False

    # textarea luôn là nhập tay
    if tag == "textarea":
        return True

    # Chỉ chấp nhận các input gõ tay thật sự
    manual_types = {
        "text",
        "number",
        "email",
        "tel",
        "password",
        "search",
        "url",
    }

    if tag == "input" and input_type in manual_types:
        return True

    return False

def is_dropdown_like_field(field: FieldInfo) -> bool:
    text = " ".join([
        field.label,
        field.placeholder,
        field.name,
        field.field_id
    ]).lower()

    keywords = [
        "chọn",
        "giới tính",
        "tỉnh",
        "thành phố",
        "xã",
        "phường",
        "đặc khu",
        "quận",
        "huyện",
        "dân tộc",
        "quốc tịch",
        "thủ tục",
        "trường hợp",
        "cơ quan thực hiện",
        "định dạng",
        "ngày sinh",
    ]

    return any(k in text for k in keywords)

def is_core_manual_field(field: FieldInfo) -> bool:
    key = (field.name or "").lower()

    allowed_names = {
        "txtfullname",
        "txtid_card_number",
        "txtphone_number",
        "txtemail",
        "txtcurrent_detail_addr",
        "txtchanged_content_note",
    }

    return key in allowed_names
    
def is_irrelevant_manual_field(field: FieldInfo) -> bool:
    text = " ".join([
        field.label,
        field.name,
        field.field_id,
        field.placeholder
    ]).lower()

    blocked_keywords = [
        # phần thông báo / nhận kết quả / phí
        "get_result",
        "get_noti",
        "fee",
        "lệ phí",
        "thông báo",
        "kết quả",

        # phần giấy tờ / chứng nhận / phương tiện
        "giấy tờ",
        "giấy chứng nhận",
        "certificate",
        "phương tiện",
        "bm01",
        "bm02",
        "template_id",
        "teamplate_id",

        # phần chỉ dùng cho nhánh phụ
        "diện tích",
        "thửa đất",
        "xây dựng",
        "sàn",
        "thuê",
        "mượn",
        "ở nhờ",

        # các trường metadata / xác nhận
        "confirm",
        "xác nhận",
        "status",
    ]

    return any(k in text for k in blocked_keywords)

def is_true_manual_field(field: FieldInfo) -> bool:
    if not (field.visible and field.is_manual_input):
        return False

    if is_dropdown_like_field(field):
        return False

    if is_irrelevant_manual_field(field):
        return False

    if not is_core_manual_field(field):
        return False

    return True

def infer_upload(tag: str, input_type: str, label: str, placeholder: str, name: str) -> bool:
    if tag == "input" and input_type == "file":
        return True
    text = " ".join([label, placeholder, name]).lower()
    upload_keywords = [
        "tải lên", "đính kèm", "chọn tệp", "upload", "file",
        "tài liệu", "giấy tờ", "hồ sơ"
    ]
    return any(k in text for k in upload_keywords)


def score_dmd(service_mode: str = "toan_trinh") -> int:
    return 0 if service_mode == "toan_trinh" else 20


def score_dbm(t_manual_required: int) -> int:
    return t_manual_required * 2


def score_dtk(n_tk: int) -> int:
    if n_tk <= 1:
        return 0
    return 10 * (n_tk - 1)


def score_dtl(n_tl: int) -> int:
    if n_tl <= 3:
        return 0
    if 4 <= n_tl <= 8:
        return 5 * (n_tl - 3)
    return 25 + 8 * (n_tl - 8)


def estimate_num_to_khai(page_text: str, soup: BeautifulSoup) -> int:
    text = normalize(page_text)
    patterns = [
        r"\btờ khai\b",
        r"\bbiểu mẫu\b",
        r"\bmẫu\b",
        r"\bkhai thông tin\b",
    ]
    count = 0
    for p in patterns:
        count += len(re.findall(p, text))
    if count == 0:
        return 0
    if count <= 2:
        return 1
    section_count = 0
    for sec in soup.find_all(["section", "div", "fieldset", "table"]):
        sec_text = clean_text(sec.get_text(" ", strip=True)).lower()
        if any(k in sec_text for k in ["tờ khai", "biểu mẫu", "khai thông tin"]):
            section_count += 1
    return max(1, min(section_count if section_count > 0 else count, 20))


def estimate_num_tai_lieu(fields: List[FieldInfo], page_text: str) -> int:
    file_inputs = sum(1 for f in fields if f.is_upload and f.visible)
    if file_inputs > 0:
        return file_inputs
    text = normalize(page_text)
    doc_keywords = [
        "tài liệu đính kèm",
        "hồ sơ đính kèm",
        "giấy tờ",
        "thành phần hồ sơ",
        "đính kèm",
        "tải lên",
        "chọn tệp",
        "upload file",
    ]
    hits = sum(text.count(kw) for kw in doc_keywords)
    if hits == 0:
        return 0
    if hits <= 2:
        return 1
    return min(hits, 20)


def infer_service_mode_from_text(page_text: str) -> str:
    text = normalize(page_text)
    positive = [
        "trực tuyến",
        "biểu mẫu điện tử",
        "nộp hồ sơ trực tuyến",
        "thực hiện trực tuyến",
    ]
    negative = [
        "nộp trực tiếp",
        "in và nộp",
        "bổ sung bản giấy",
    ]
    pos = sum(text.count(k) for k in positive)
    neg = sum(text.count(k) for k in negative)
    return "toan_trinh" if pos >= neg else "mot_phan"


def fetch_rendered_html_after_manual_login(url: str, wait_ms: int = 3000) -> str:
    with sync_playwright() as p:
        browser = p.chromium.launch(
            headless=False,
            args=["--disable-blink-features=AutomationControlled"]
        )
        page = browser.new_page(viewport={"width": 1440, "height": 2200})
        page.goto(url, wait_until="domcontentloaded", timeout=120000)

        print("Hãy đăng nhập và mở đúng biểu mẫu cần phân tích.")
        input("Khi đã vào đúng form, nhấn Enter để tiếp tục...")

        page.wait_for_timeout(wait_ms)
        html = page.content()

        with open("rendered_snapshot_after_login.html", "w", encoding="utf-8") as f:
            f.write(html)

        browser.close()
        return html


def extract_fields_from_html(html: str) -> Dict[str, Any]:
    soup = BeautifulSoup(html, "lxml")
    fields: List[FieldInfo] = []
    for el in soup.select("input, select, textarea"):
        tag = el.name.lower()
        input_type = normalize(el.get("type", "text")) if tag == "input" else tag
        name = safe_attr(el, "name")
        field_id = safe_attr(el, "id")
        placeholder = safe_attr(el, "placeholder")
        label = find_label_for_field(soup, el)
        required = is_required(el)
        visible = (not is_hidden_like(el)) and (not has_hidden_ancestor(el))
        readonly = is_readonly(el)
        disabled = is_disabled(el)
        is_manual = infer_manual_input(tag, input_type, readonly, disabled)
        is_upload = infer_upload(tag, input_type, label, placeholder, name)
        fields.append(FieldInfo(
            tag=tag,
            input_type=input_type,
            name=name,
            field_id=field_id,
            label=label,
            placeholder=placeholder,
            required=required,
            visible=visible,
            readonly=readonly,
            disabled=disabled,
            is_manual_input=is_manual,
            is_upload=is_upload,
        ))
    page_text = clean_text(soup.get_text(" ", strip=True))
    return {
        "fields": fields,
        "page_text": page_text,
        "html_length": len(html),
    }


def analyze_complexity(html: str) -> Dict[str, Any]:
    parsed = extract_fields_from_html(html)
    fields = parsed["fields"]
    page_text = parsed["page_text"]
    soup = BeautifulSoup(html, "lxml")
    manual_required_fields = [f for f in fields if is_true_manual_field(f)]

    print("\n=== ALL EXTRACTED FIELDS ===")
    for f in fields:
        print({
            "label": f.label,
            "type": f.input_type,
            "name": f.name,
            "visible": f.visible,
            "required": f.required,
            "is_manual_input": f.is_manual_input
        })

    print("\n=== MANUAL REQUIRED FIELDS ===")
    for f in manual_required_fields:
        print({
            "label": f.label,
            "type": f.input_type,
            "name": f.name,
            "placeholder": f.placeholder
        })

    service_mode = infer_service_mode_from_text(page_text)
    n_tk = estimate_num_to_khai(page_text, soup)
    n_tl = estimate_num_tai_lieu(fields, page_text)
    dmd = score_dmd(service_mode)
    dbm = score_dbm(len(manual_required_fields))
    dtk = score_dtk(n_tk)
    dtl = score_dtl(n_tl)
    dpt = dmd + dbm + dtk + dtl
    return {
        "score_breakdown": {
            "DMD": dmd,
            "DBM": dbm,
            "DTK": dtk,
            "DTL": dtl,
            "DPT": dpt,
            "service_mode_inferred": service_mode,
            "manual_required_count_t": len(manual_required_fields),
            "num_to_khai_NTK": n_tk,
            "num_tai_lieu_NTL": n_tl,
            "total_fields_detected": len(fields),
            "html_length": parsed["html_length"],
        },
        "manual_required_fields": [asdict(f) for f in manual_required_fields],
        "all_fields": [asdict(f) for f in fields],
        "page_text_preview": page_text[:5000],
    }


def save_outputs(output_dir: Path, url: str, html: str, result: Dict[str, Any]) -> None:
    output_dir.mkdir(parents=True, exist_ok=True)
    (output_dir / "rendered_snapshot.html").write_text(html, encoding="utf-8")
    (output_dir / "analysis_result.json").write_text(
        json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    sb = result["score_breakdown"]
    summary = f"""URL: {url}

DMD  = {sb['DMD']}
DBM  = {sb['DBM']}
DTK  = {sb['DTK']}
DTL  = {sb['DTL']}
DPT  = {sb['DPT']}

service_mode_inferred = {sb['service_mode_inferred']}
manual_required_count_t = {sb['manual_required_count_t']}
num_to_khai_NTK = {sb['num_to_khai_NTK']}
num_tai_lieu_NTL = {sb['num_tai_lieu_NTL']}
total_fields_detected = {sb['total_fields_detected']}
html_length = {sb['html_length']}
"""
    (output_dir / "score_summary.txt").write_text(summary, encoding="utf-8")


def main():
    parser = argparse.ArgumentParser(
        description="Phân tích DOM/HTML biểu mẫu online và tính điểm độ phức tạp."
    )
    parser.add_argument("--url", required=True, help="URL biểu mẫu cần phân tích")
    parser.add_argument("--output", default="output_form_analysis", help="Thư mục lưu kết quả")
    parser.add_argument("--wait-ms", type=int, default=8000, help="Thời gian chờ render JS (ms)")
    parser.add_argument("--show-browser", action="store_true", help="Hiển thị browser khi chạy")
    args = parser.parse_args()

    output_dir = Path(args.output)

    print("[1/3] Đang tải và render trang...")
    html = fetch_rendered_html_after_manual_login(args.url)

    print("[2/3] Đang phân tích DOM/HTML...")
    result = analyze_complexity(html)

    print("[3/3] Đang lưu kết quả...")
    save_outputs(output_dir, args.url, html, result)

    print("\n=== SCORE BREAKDOWN ===")
    print(json.dumps(result["score_breakdown"], ensure_ascii=False, indent=2))
    print(f"\nĐã lưu vào thư mục: {output_dir.resolve()}")


if __name__ == "__main__":
    main()


# python form_complexity_analyzer.py --url "https://dichvucong.dancuquocgia.gov.vn/portal/p/home/dang-ky-thuong-tru.html?MaTTHCDP=1.004222&MaTTHC=1.004222&MaCoQuanThucHien=G01.883.817&CapThucHien=2&vnconnect=1&MaDVC=1.004222.01" --output ket_qua_form