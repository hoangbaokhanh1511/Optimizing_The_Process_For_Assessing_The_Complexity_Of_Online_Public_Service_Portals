(() => {
    const ANALYZER_ID = "__manual_field_analyzer__";

    if (window[ANALYZER_ID] && typeof window[ANALYZER_ID].destroy === "function") {
        window[ANALYZER_ID].destroy();
    }

    const state = {
        observer: null,
        panel: null,
        styleEl: null,
        scheduled: false,
        clickHandler: null,
        changeHandler: null,
        inputHandler: null,
        mousedownHandler: null,
        pointerdownHandler: null,
        focusinHandler: null,
    };

    const MANUAL_INPUT_TYPES = new Set([
        "text", "number", "email", "tel", "password", "search", "url"
    ]);

    const CUSTOM_SELECT_CONTAINER_SELS = [
        ".select2", ".select2-container", ".chosen-container", ".bootstrap-select",
        ".ng-select", "ng-select", ".v-select", ".p-dropdown", ".p-multiselect",
        ".p-autocomplete", ".ant-select", ".el-select", ".multiselect", ".choices",
        ".ts-wrapper", ".ts-control", ".tomselect", ".vs__dropdown-toggle",
        ".form-select", ".select-wrapper", ".combo-box", ".combobox"
    ];

    const SELECT_INPUT_CLASS_FRAGS = [
        "select2-search", "vs__search", "ng-input", "multiselect__input",
        "choices__input", "chosen-search", "hidden-accessible", "select-dropdown",
        "combo-search", "ts-control", "combobox", "dropdown-input"
    ];

    const SELECT_PARENT_CLASS_FRAGS = [
        "vs__", "v-select", "vue-select", "ng-select", "multiselect",
        "choices", "select2", "chosen", "dropdown", "combobox", "tomselect", "ts-"
    ];

    const BLOCKED_NON_MANUAL_KEYWORDS = [
        "giới tính",
        "đối tượng",
        "quốc gia",
        "quốc tịch",
        "dân tộc",
        "tỉnh",
        "thành phố",
        "phường",
        "xã",
        "quận",
        "huyện",
        "đặc khu",

        // KHÔNG chặn "nơi cấp" chung chung nữa
        // vì bên Bộ GDĐT có field text thật: data[noicap]
        "nơi cấp giấy tờ",
        "nơi cấp giấy tờ tùy thân",

        "loại",
        "trường hợp",
        "thủ tục",
        "cơ quan thực hiện",
        "định dạng"
    ];
    const STYLE = `
    .manual-field-highlight {
      color: #0b57d0 !important;
      font-weight: 700 !important;
      background: rgba(66,133,244,0.08) !important;
      padding: 0 4px !important;
      border-radius: 4px !important;
      display: inline-block !important;
      pointer-events: none;
    }

    .manual-field-badge {
      display: inline-block;
      margin-left: 6px;
      font-weight: 700;
      color: #111827;
      background: #fde68a;
      border: 1px solid #f59e0b;
      border-radius: 999px;
      padding: 0 8px;
      line-height: 20px;
      font-size: 12px;
      vertical-align: middle;
      pointer-events: none;
    }

    .manual-field-badge-inline {
      display: inline-block;
      margin-left: 6px;
      font-weight: 700;
      color: #111827;
      background: #fde68a;
      border: 1px solid #f59e0b;
      border-radius: 999px;
      padding: 0 8px;
      line-height: 20px;
      font-size: 12px;
      vertical-align: middle;
      pointer-events: none;
    }

    .manual-field-outline {
      border: 2px solid #ff4d4f !important;
      background: rgba(255, 77, 79, 0.08) !important;
      border-radius: 6px !important;
      box-sizing: border-box !important;
    }

    #manual-field-counter-panel {
      position: fixed;
      top: 16px;
      right: 16px;
      z-index: 999999;
      width: 280px;
      background: #111827;
      color: #f9fafb;
      border-radius: 12px;
      box-shadow: 0 10px 30px rgba(0,0,0,0.35);
      padding: 14px 14px 12px;
      font-family: Arial, sans-serif;
      font-size: 13px;
    }

    #manual-field-counter-panel .mfc-title {
      font-size: 15px;
      font-weight: 700;
      margin-bottom: 8px;
    }

    #manual-field-counter-panel .mfc-total {
      font-size: 28px;
      font-weight: 800;
      color: #93c5fd;
      margin-bottom: 8px;
    }

    #manual-field-counter-panel .mfc-stat {
      margin: 6px 0;
      line-height: 1.45;
      color: #e5e7eb;
    }

    #manual-field-counter-panel .mfc-stat strong {
      color: #93c5fd;
      font-size: 18px;
    }

    #manual-field-counter-panel .mfc-sub {
      color: #d1d5db;
      margin-top: 8px;
      margin-bottom: 8px;
      line-height: 1.4;
    }

    #manual-field-counter-panel .mfc-actions {
      display: flex;
      gap: 8px;
      margin-top: 12px;
    }

    #manual-field-counter-panel button {
      border: none;
      border-radius: 8px;
      padding: 8px 10px;
      cursor: pointer;
      font-weight: 700;
    }

    #manual-field-counter-panel .mfc-refresh {
      background: #2563eb;
      color: white;
    }

    #manual-field-counter-panel .mfc-close {
      background: #374151;
      color: white;
    }
    .manual-field-badge-float {
        position: absolute !important;
        top: -10px !important;
        left: 8px !important;
        display: inline-block !important;
        font-weight: 700 !important;
        color: #111827 !important;
        background: #fde68a !important;
        border: 1px solid #f59e0b !important;
        border-radius: 999px !important;
        padding: 0 8px !important;
        line-height: 20px !important;
        font-size: 12px !important;
        z-index: 99999 !important;
        pointer-events: none !important;
    }

    .manual-field-badge-anchor {
        position: relative !important;
    }
  `;

    function injectStyle() {
        const old = document.getElementById("manual-field-analyzer-style");
        if (old) old.remove();

        const styleEl = document.createElement("style");
        styleEl.id = "manual-field-analyzer-style";
        styleEl.textContent = STYLE;
        document.head.appendChild(styleEl);
        state.styleEl = styleEl;
    }

    function cleanText(text) {
        return (text || "").replace(/\s+/g, " ").trim();
    }

    function removeStar(text) {
        return cleanText(text).replace(/\(\*\)/g, "").replace(/\*/g, "").trim();
    }

    function isLabelLike(el) {
        if (!el || !(el instanceof Element)) return false;
        const tag = el.tagName.toLowerCase();
        if (["input", "textarea", "select", "button", "script", "style", "svg", "img", "i"].includes(tag)) return false;
        const txt = removeStar(cleanText(el.textContent || ""));
        return txt.length > 1 && txt.length < 300;
    }

    function isAncestorHidden(el) {
        if (!el || !(el instanceof Element)) return true;
        let cur = el;
        while (cur && cur !== document.body) {
            const s = window.getComputedStyle(cur);
            if (s.display === "none" || s.visibility === "hidden") return true;
            if (cur.hasAttribute("hidden") && s.display === "none") return true;
            if (cur.getAttribute("aria-hidden") === "true" && s.display === "none") return true;
            cur = cur.parentElement;
        }
        return false;
    }

    function isElementVisible(el) {
        if (isAncestorHidden(el)) return false;
        const rect = el.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0;
    }

    function isInTable(el) {
        if (!el || !(el instanceof Element)) return false;
        return !!el.closest("table");
    }

    function getNearestSectionTitle(el) {
        const box = el.closest(".box, .form-section, .panel, .card, .dktt-box, .portlet, .section");
        if (!box) return "";
        const titleEl = box.querySelector(".title, .head .title, .box-title, h2, h3, h4, legend");
        return titleEl ? removeStar(titleEl.textContent) : "";
    }

    function isInsideCustomSelect(el) {
        if (!el || !(el instanceof Element)) return false;

        const classes = (el.className || "").toString().toLowerCase();
        if (SELECT_INPUT_CLASS_FRAGS.some(f => classes.includes(f))) return true;

        const role = (el.getAttribute("role") || "").toLowerCase();
        const popup = (el.getAttribute("aria-haspopup") || "").toLowerCase();

        if (role === "combobox") return true;
        if (popup === "listbox" || popup === "true") return true;

        for (const sel of CUSTOM_SELECT_CONTAINER_SELS) {
            try {
                if (el.closest(sel)) return true;
            } catch (e) { }
        }

        let p = el.parentElement;
        for (let i = 0; i < 5 && p && p !== document.body; i++, p = p.parentElement) {
            const pc = (p.className || "").toString().toLowerCase();
            if (SELECT_PARENT_CLASS_FRAGS.some(f => pc.includes(f))) return true;
        }

        return false;
    }

    function hasDropdownVisualHints(el) {
        if (!el || !(el instanceof Element)) return false;

        const tag = el.tagName.toLowerCase();
        const cls = (el.className || "").toLowerCase();
        const role = (el.getAttribute("role") || "").toLowerCase();
        const popup = (el.getAttribute("aria-haspopup") || "").toLowerCase();
        const expanded = el.getAttribute("aria-expanded");
        const ariaLabel = (el.getAttribute("aria-label") || "").toLowerCase();
        const placeholder = (el.getAttribute("placeholder") || "").toLowerCase();

        // select thật
        if (tag === "select") return true;

        // input search clone của choices/select2
        if (
            cls.includes("choices__input") ||
            cls.includes("select2-search") ||
            cls.includes("chosen-search") ||
            cls.includes("multiselect__input")
        ) {
            return true;
        }

        // combobox thật
        if (role === "combobox") return true;
        if (popup === "listbox" || popup === "true") return true;
        if (expanded === "true" || expanded === "false") return true;

        // autocomplete phụ trợ của formio select
        if (
            cls.includes("formio-select-autocomplete-input") ||
            ariaLabel === "autocomplete"
        ) {
            return true;
        }

        // placeholder kiểu chọn
        if (
            placeholder.startsWith("chọn ") ||
            placeholder === "chọn" ||
            ariaLabel.startsWith("chọn ")
        ) {
            return true;
        }

        // nằm trong container dropdown/select
        const wrap = el.closest(`
        .choices,
        .choices__inner,
        .formio-choices,
        .ui.selection.dropdown,
        .dropdown,
        .select2,
        .select2-container,
        .bootstrap-select,
        .chosen-container,
        .multiselect,
        .ng-select,
        .v-select,
        .ts-wrapper,
        .ts-control
        `);
        if (wrap) return true;

        return false;
    }
    function isSelectHelperInput(el) {
        if (!el || !(el instanceof Element)) return false;

        const tag = el.tagName.toLowerCase();
        if (tag !== "input") return false;

        const cls = (el.className || "").toLowerCase();
        const ariaLabel = (el.getAttribute("aria-label") || "").toLowerCase();
        const role = (el.getAttribute("role") || "").toLowerCase();
        const type = (el.getAttribute("type") || "text").toLowerCase();

        if (type === "hidden") return true;

        if (
            cls.includes("choices__input--cloned") ||
            cls.includes("choices__input") ||
            cls.includes("formio-select-autocomplete-input") ||
            cls.includes("select2-search__field") ||
            cls.includes("multiselect__input") ||
            cls.includes("chosen-search-input")
        ) {
            return true;
        }

        if (ariaLabel === "autocomplete") return true;

        if (role === "textbox" && el.closest(".choices, .formio-choices, .select2, .multiselect")) {
            return true;
        }

        return false;
    }

    function getTableHeaderLabelNode(el) {
        const td = el.closest("td");
        if (!td) return null;

        const table = td.closest("table");
        const tr = td.closest("tr");
        if (!table || !tr) return null;

        const rowCells = Array.from(tr.children).filter(x => ["TD", "TH"].includes(x.tagName));
        let colIndex = rowCells.indexOf(td);
        if (colIndex < 0) return null;

        const allRows = Array.from(table.querySelectorAll("tr"));
        const headerRows = allRows.filter(r => r.querySelector("th"));
        if (!headerRows.length) return null;

        let chosenHeaderRow = headerRows[0];
        for (const r of headerRows) {
            const pos = r.compareDocumentPosition(tr);
            if (pos & Node.DOCUMENT_POSITION_FOLLOWING) {
                chosenHeaderRow = r;
            } else {
                break;
            }
        }

        const headers = Array.from(chosenHeaderRow.children).filter(x => ["TD", "TH"].includes(x.tagName));

        // Bỏ qua các TD ẩn (bs-checkbox, hidden) khi tính colIndex
        const hiddenTdsBefore = rowCells.slice(0, colIndex + 1).filter((cell, i) => {
            if (i >= colIndex) return false;
            const cls = (cell.className || "").toLowerCase();
            return cls.includes("bs-checkbox") || (cls.includes("hidden") && !cls.includes("fht"));
        }).length;
        colIndex = Math.max(0, colIndex - hiddenTdsBefore);

        let spanAccum = 0;
        for (let i = 0; i < headers.length; i++) {
            const span = parseInt(headers[i].getAttribute("colspan") || "1", 10);
            if (colIndex < spanAccum + span) {
                return headers[i];
            }
            spanAccum += span;
        }

        return headers[colIndex] || null;
    }

    function getBestNearbyLabelNode(el) {
        const wrappers = [
            el.closest(".form-group"),
            el.closest(".form-item"),
            el.closest(".form-field"),
            el.closest(".field"),
            el.closest(".row"),
            el.closest(".col"),
            el.closest(".col-md-12"),
            el.closest(".col-md-6"),
            el.closest(".col-sm-12"),
            el.closest(".col-sm-6"),
            el.closest(".box"),
            el.closest(".section")
        ].filter(Boolean);

        for (const wrap of wrappers) {
            const candidates = Array.from(wrap.querySelectorAll("label, .label-text, .control-label, .field-label, .form-label, strong, b, span, div"));
            const filtered = candidates.filter(node => {
                if (node === el || node.contains(el)) return false;
                if (!isLabelLike(node)) return false;
                return node.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING;
            });

            if (filtered.length) {
                filtered.sort((a, b) => {
                    const ay = Math.abs(a.getBoundingClientRect().top - el.getBoundingClientRect().top);
                    const by = Math.abs(b.getBoundingClientRect().top - el.getBoundingClientRect().top);
                    return ay - by;
                });
                return filtered[0];
            }
        }

        return null;
    }

    function getLabelNode(el) {
        if (!el || !(el instanceof Element)) return null;

        // 1. label[for=id]
        if (el.id) {
            try {
                const explicit = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
                if (explicit) return explicit;
            } catch (e) { }
        }

        // 2. aria-labelledby
        const labelledBy = el.getAttribute("aria-labelledby");
        if (labelledBy) {
            const ids = labelledBy.trim().split(/\s+/);
            for (const id of ids) {
                const node = document.getElementById(id);
                if (node) return node;
            }
        }

        // 3. label cha
        const parentLabel = el.closest("label");
        if (parentLabel) return parentLabel;

        // 4. form-group gần nhất của Form.io / Bootstrap
        const formGroup = el.closest(".form-group, .formio-component, .form-item, .form-field, .field, .control-group");
        if (formGroup) {
            const direct = formGroup.querySelector("label.col-form-label, label, .label-text, .control-label, .field-label, .form-label");
            if (direct && direct !== el && !direct.contains(el)) return direct;
        }

        // 5. thử tìm ở component cha gần hơn
        const component = el.closest('[ref="component"], .formio-component');
        if (component) {
            const compLabel = component.querySelector('label.col-form-label, label[ref="label"], label, .label-text');
            if (compLabel && compLabel !== el && !compLabel.contains(el)) return compLabel;
        }

        // 6. table header
        const td = el.closest("td");
        if (td) {
            const table = td.closest("table");
            const tr = td.closest("tr");
            if (table && tr) {
                const rowCells = Array.from(tr.children).filter(x => ["TD", "TH"].includes(x.tagName));
                const colIndex = rowCells.indexOf(td);
                const allRows = Array.from(table.querySelectorAll("tr"));
                const headerRows = allRows.filter(r => r.querySelector("th"));
                if (headerRows.length) {
                    let chosenHeaderRow = headerRows[0];
                    for (const r of headerRows) {
                        const pos = r.compareDocumentPosition(tr);
                        if (pos & Node.DOCUMENT_POSITION_FOLLOWING) chosenHeaderRow = r;
                        else break;
                    }
                    const headers = Array.from(chosenHeaderRow.children).filter(x => ["TD", "TH"].includes(x.tagName));
                    if (headers[colIndex]) return headers[colIndex];
                }
            }
        }

        return null;
    }

    function getLabelText(el) {
        const node = getLabelNode(el);
        if (node) {
            const txt = removeStar(node.textContent);
            if (txt) return txt;
        }

        const aria = el.getAttribute("aria-label");
        if (aria) return removeStar(aria);

        return "";
    }

    function shouldForceIncludeField(el, labelText = "") {
        if (el.tagName.toLowerCase() !== "input" || el.disabled) return false;

        // Force include vẫn phải visible và không bị ẩn
        if (isAncestorHidden(el)) return false;
        if (!isElementVisible(el)) return false;

        const label = (labelText || "").toLowerCase();
        const placeholder = (el.placeholder || "").toLowerCase();
        const name = (el.name || "").toLowerCase();
        const id = (el.id || "").toLowerCase();

        return (
            label.includes("địa chỉ") ||
            label.includes("số nhà") ||
            label.includes("đường") ||
            label.includes("mã định danh đồng bộ quốc gia") ||
            placeholder.includes("địa chỉ") ||
            name.includes("detail_addr") ||
            id.includes("detail_addr") ||
            name.includes("address") ||
            id.includes("address") ||
            name.includes("ma_dinh_danh_dong_bo_quoc_gia") ||
            id.includes("ma_dinh_danh_dong_bo_quoc_gia")
        );
    }

    function isExcludedNonManualControl(el, labelText) {
        const tag = el.tagName.toLowerCase();
        if (tag === "select") return true;

        const type = (el.getAttribute("type") || "").toLowerCase();
        if (["radio", "checkbox", "file", "hidden"].includes(type)) return true;

        if (isSelectHelperInput(el)) return true;

        const meta = [
            labelText || "",
            el.name || "",
            el.id || "",
            el.placeholder || "",
            el.getAttribute("aria-label") || ""
        ].join(" ").toLowerCase();

        if (isInsideCustomSelect(el)) return true;
        if (hasDropdownVisualHints(el)) return true;

        // Cho phép riêng "cơ quan cấp" / "nơi cấp" nếu là input text thật
        const allowRealTextField =
            tag === "input" &&
            ["text", "search", "url", "email", "tel", "number", "password", ""].includes(type) &&
            (
                meta.includes("cơ quan cấp") ||
                meta.includes("nơi cấp") ||
                meta.includes("địa chỉ")
            ) &&
            !isInsideCustomSelect(el) &&
            !hasDropdownVisualHints(el);

        if (!allowRealTextField) {
            if (BLOCKED_NON_MANUAL_KEYWORDS.some(k => meta.includes(k))) return true;
        }

        const inTable = isInTable(el);
        const blockedOutsideTable = ["xác nhận", "confirm", "status", "get_result", "get_noti"];
        if (!inTable && blockedOutsideTable.some(k => meta.includes(k))) return true;

        return false;
    }

    function isBusinessExcluded(el, labelText) {
        if (isInTable(el)) return false;

        const meta = [
            labelText || "",
            el.name || "",
            el.id || "",
            el.placeholder || ""
        ].join(" ").toLowerCase();

        const blocked = [
            "get_result", "get_noti", "fee", "lệ phí", "thông báo", "kết quả",
            "giấy chứng nhận", "certificate", "phương tiện", "bm01", "bm02",
            "template_id", "teamplate_id", "diện tích", "thửa đất", "xây dựng",
            "sàn", "thuê", "mượn", "ở nhờ"
        ];

        return blocked.some(k => meta.includes(k));
    }

    function isTableFieldRendered(el) {
        if (!document.body.contains(el)) return false;
        if (isAncestorHidden(el)) return false;
        const table = el.closest("table");
        return !!(table && document.body.contains(table));
    }

    function isManualField(el) {
        const tag = el.tagName.toLowerCase();
        const label = getLabelText(el);
        const forceInclude = shouldForceIncludeField(el, label);

        if (!document.body.contains(el)) return false;
        if (!forceInclude && !isElementVisible(el)) return false;
        if (forceInclude && isAncestorHidden(el)) return false;
        if (el.disabled) return false;
        if (el.readOnly && !forceInclude) return false;

        if (isSelectHelperInput(el)) return false;
        if (isInsideCustomSelect(el)) return false;
        if (hasDropdownVisualHints(el)) return false;

        if (tag === "textarea") return true;
        if (tag !== "input") return false;

        const type = (el.getAttribute("type") || "text").toLowerCase();

        if (!MANUAL_INPUT_TYPES.has(type)) {
            const placeholder = (el.placeholder || "").toLowerCase();
            if (!(placeholder.includes("dd/mm/yyyy") || placeholder.includes("yyyy"))) {
                return false;
            }
        }

        if (!label && !forceInclude) {
            const ph = (el.placeholder || "").trim();
            if (!ph) return false;
        }

        return true;
    }

    function isPseudoSelectLikeInput(el, labelText = "") {
        if (!el || !(el instanceof Element)) return false;
        if (el.tagName.toLowerCase() !== "input") return false;

        const cls = (el.className || "").toLowerCase();
        const role = (el.getAttribute("role") || "").toLowerCase();
        const popup = (el.getAttribute("aria-haspopup") || "").toLowerCase();
        const expanded = el.getAttribute("aria-expanded");
        const placeholder = (el.getAttribute("placeholder") || "").toLowerCase();
        const value = (el.value || "").toLowerCase();
        const label = (labelText || "").toLowerCase();

        // helper input của select library
        if (isSelectHelperInput(el)) return true;
        if (isInsideCustomSelect(el)) return true;
        if (hasDropdownVisualHints(el)) return true;

        // readonly/combobox giả
        if (role === "combobox") return true;
        if (popup === "listbox" || popup === "true") return true;
        if (expanded === "true" || expanded === "false") return true;

        if (
            cls.includes("dropdown") ||
            cls.includes("combobox") ||
            cls.includes("select2") ||
            cls.includes("chosen") ||
            cls.includes("choices")
        ) {
            return true;
        }

        // text hiển thị kiểu chọn
        if (
            placeholder === "chọn" ||
            placeholder.startsWith("chọn ") ||
            value === "chọn" ||
            value === "chưa gửi"
        ) {
            return true;
        }

        // các cột chọn giả trong bảng BCA
        if (
            label.includes("giới tính") ||
            label.includes("quan hệ") ||
            label.includes("vai trò")
        ) {
            return true;
        }

        return false;
    }
    function isRealManualInput(el) {
        const tag = el.tagName.toLowerCase();
        const type = (el.getAttribute("type") || "text").toLowerCase();
        const placeholder = (el.placeholder || "").toLowerCase();
        const labelText = (getLabelText(el) || "").toLowerCase();

        if (tag === "select") return false;
        if (el.disabled || el.readOnly) return false;
        if (["radio", "checkbox", "file", "hidden", "button", "submit"].includes(type)) return false;

        if (isPseudoSelectLikeInput(el, labelText)) return false;

        if (tag === "textarea") return true;

        if (tag === "input") {
            if (MANUAL_INPUT_TYPES.has(type)) return true;
            if (placeholder.includes("dd/mm/yyyy") || placeholder.includes("yyyy")) return true;
        }

        return false;
    }

    function isDuplicateLogicalField(field, keptFields) {
        const label = (field.labelText || "").toLowerCase();
        const name = (field.el.name || "").toLowerCase();
        const section = (getNearestSectionTitle(field.el) || "").toLowerCase();
        const inTable = isInTable(field.el);

        if (inTable) return false;

        for (const k of keptFields) {
            const kLabel = (k.labelText || "").toLowerCase();
            const kName = (k.el.name || "").toLowerCase();
            const kSection = (getNearestSectionTitle(k.el) || "").toLowerCase();
            const kInTable = isInTable(k.el);

            if (kInTable) continue;

            const sameAddressLabel =
                label.includes("địa chỉ") && kLabel.includes("địa chỉ");

            const preferCurrentOverSuggest =
                sameAddressLabel &&
                name.includes("suggest") &&
                kName.includes("current");

            if (preferCurrentOverSuggest) return true;

            // Nhiều ô "địa chỉ" cùng label -> chỉ giữ lại 1 cả (các tab thường trú/tạm trú/khác)
            if (sameAddressLabel && label === kLabel) return true;

            if (
                name && kName && name === kName &&
                label && kLabel && label === kLabel &&
                section && kSection && section === kSection
            ) {
                return true;
            }
        }

        return false;
    }

    function getEffectiveTableHeaderText(el) {
        const node = getTableHeaderLabelNode(el);
        const txt = node ? removeStar(node.textContent || "") : getLabelText(el);
        return (txt || "").toLowerCase().trim();
    }

    function shouldCountBcaTableManualField(el) {
        if (!el || !(el instanceof Element)) return false;
        if (!isBcaSpecialTableField(el)) return true;

        const header = getEffectiveTableHeaderText(el);

        // Các cột CHỈ CHỌN, không phải nhập tay
        if (
            header.includes("giới tính") ||
            header.includes("quan hệ") ||
            header.includes("vai trò") ||
            header.includes("quốc tịch") ||
            header.includes("mối quan hệ")
        ) {
            return false;
        }

        // Các cột nhập tay thật trong bảng
        if (
            header.includes("họ và tên") ||
            header.includes("ngày sinh") ||
            header.includes("số đdcn") ||
            header.includes("cccd") ||
            header.includes("nơi cư trú") ||
            header.includes("nghề nghiệp") ||
            header.includes("nơi làm việc") ||
            header.includes("ngày cấp") ||
            header.includes("có giá trị đến ngày")
        ) {
            return true;
        }

        // fallback: dùng logic cũ
        return isRealManualInput(el);
    }
    function collectSpecialDynamicTableFields() {
        const specialFields = [];

        for (const tableId of ["#tblCUNGTHAYDOI", "#tblCONFIRMATION_LIST"]) {
            const table = document.querySelector(tableId);
            if (!table) continue;

            const rows = Array.from(table.querySelectorAll("tbody tr"));
            for (const row of rows) {
                const inputs = Array.from(row.querySelectorAll("input, textarea, select"));
                for (const el of inputs) {
                    if (!document.body.contains(el)) continue;
                    if (isAncestorHidden(el)) continue;
                    if (!isElementVisible(el)) continue;
                    if (!shouldCountBcaTableManualField(el)) continue;

                    specialFields.push({
                        el,
                        labelNode: getLabelNode(el),
                        labelText: getLabelText(el),
                        _specialDynamicTable: true
                    });
                }
            }
        }

        return specialFields;
    }
    function isBcaSpecialTableField(el) {
        if (!el || !(el instanceof Element)) return false;

        const table = el.closest("table");
        if (!table) return false;

        const tableId = (table.id || "").toLowerCase();
        const tableText = (table.innerText || "").toLowerCase();

        return (
            tableId === "tblcungthaydoi" ||
            tableId === "tblconfirmation_list" ||
            tableText.includes("những thành viên trong hộ gia đình cùng thay đổi") ||
            tableText.includes("danh sách người cần xin ý kiến") ||
            tableText.includes("tóm tắt quá trình sinh sống và làm việc từ khi sinh ra đến nay") ||
            tableText.includes("cha, mẹ, vợ, chồng, con") ||
            tableText.includes("nơi cư trú ở nước ngoài trước khi nhập cảnh việt nam")
        );
    }
    function getFallbackBadgeHost(el) {
        if (!el || !(el instanceof Element)) return null;

        // Field trong bảng đặc biệt của Bộ Công an: không tìm host để hiện badge
        if (isBcaSpecialTableField(el)) return null;

        const labelNode = getLabelNode(el);
        if (labelNode && isLabelLike(labelNode)) {
            const tag = labelNode.tagName ? labelNode.tagName.toLowerCase() : "";
            const cls = (labelNode.className || "").toString().toLowerCase();
            const txt = (labelNode.textContent || "").toLowerCase().trim();

            if (
                !["h1", "h2", "h3", "h4", "legend", "th"].includes(tag) &&
                !cls.includes("title") &&
                !cls.includes("box-title") &&
                !cls.includes("section-title") &&
                !cls.includes("header") &&
                !txt.includes("những thành viên trong hộ gia đình cùng thay đổi") &&
                !txt.includes("danh sách người cần xin ý kiến")
            ) {
                return labelNode;
            }
        }

        const comp = el.closest('[ref="component"], .formio-component');
        if (comp) {
            const host = comp.querySelector('label.col-form-label, label[ref="label"], label, .label-text');
            if (host && host !== el && !host.contains(el)) return host;
        }

        const fg = el.closest('.form-group, .form-item, .form-field, .field, .control-group');
        if (fg) {
            const host = fg.querySelector('label.col-form-label, label, .label-text, .control-label, .field-label, .form-label');
            if (host && host !== el && !host.contains(el)) return host;
        }

        return null;
    }

    function getBadgeAnchor(el) {
        if (!el || !(el instanceof Element)) return null;

        return (
            el.closest(".form-group") ||
            el.closest(".formio-component") ||
            el.closest(".form-item") ||
            el.closest(".form-field") ||
            el.closest(".field") ||
            el.closest(".input-group") ||
            el.parentElement ||
            null
        );
    }

    function shouldSuppressBadgeForTableField(el) {
        if (!el || !(el instanceof Element)) return false;

        const table = el.closest("table");
        if (!table) return false;

        const tableId = (table.id || "").toLowerCase();
        const tableText = (table.innerText || "").toLowerCase();

        // Ẩn badge ở các bảng nhập liệu lặp của Bộ Công an
        if (
            tableId === "tblcungthaydoi" ||
            tableId === "tblconfirmation_list" ||
            tableText.includes("tóm tắt quá trình sinh sống và làm việc từ khi sinh ra đến nay") ||
            tableText.includes("cha, mẹ, vợ, chồng, con") ||
            tableText.includes("nơi cư trú ở nước ngoài trước khi nhập cảnh việt nam")
        ) {
            return true;
        }

        // Không suppress cho table layout thông thường
        return false;
    }
    function markFields(fields) {
        let visibleBadgeIndex = 0;

        fields.forEach((field) => {
            const inputEl = field.el;
            inputEl.classList.add("manual-field-outline");

            visibleBadgeIndex += 1;
            const badgeText = `(${visibleBadgeIndex})`;

            // Field trong bảng đặc biệt: hiện badge inline trước input trong ô bảng
            if (isBcaSpecialTableField(inputEl)) {
                let prev = inputEl.previousElementSibling;
                if (prev && prev.classList.contains("manual-field-badge-inline")) {
                    prev.textContent = badgeText;
                } else {
                    const badge = document.createElement("span");
                    badge.className = "manual-field-badge-inline";
                    badge.textContent = badgeText;
                    inputEl.insertAdjacentElement("beforebegin", badge);
                }
                return;
            }

            const host = field.labelNode || getFallbackBadgeHost(inputEl);

            if (host && isLabelLike(host)) {
                const tag = host.tagName ? host.tagName.toLowerCase() : "";
                const cls = (host.className || "").toString().toLowerCase();
                const txt = (host.textContent || "").toLowerCase().trim();

                // Không gắn badge vào tiêu đề section / heading / header bảng
                if (
                    ["h1", "h2", "h3", "h4", "legend", "th"].includes(tag) ||
                    cls.includes("title") ||
                    cls.includes("box-title") ||
                    cls.includes("section-title") ||
                    cls.includes("header") ||
                    txt.includes("những thành viên trong hộ gia đình cùng thay đổi") ||
                    txt.includes("danh sách người cần xin ý kiến")
                ) {
                    return;
                }

                host.classList.add("manual-field-highlight");

                let existing = host.querySelector(".manual-field-badge");
                if (!existing) {
                    existing = document.createElement("span");
                    existing.className = "manual-field-badge";
                    existing.textContent = badgeText;
                    host.appendChild(existing);
                } else {
                    existing.textContent = badgeText;
                }
                return;
            }

            const anchor = getBadgeAnchor(inputEl);
            if (anchor && !anchor.closest("table")) {
                anchor.classList.add("manual-field-badge-anchor");

                let existing = anchor.querySelector(":scope > .manual-field-badge-float");
                if (!existing) {
                    existing = document.createElement("span");
                    existing.className = "manual-field-badge-float";
                    existing.textContent = badgeText;
                    anchor.appendChild(existing);
                } else {
                    existing.textContent = badgeText;
                }
                return;
            }

            let prev = inputEl.previousElementSibling;
            if (prev && prev.classList.contains("manual-field-badge-inline")) {
                prev.textContent = badgeText;
            } else if (!inputEl.closest("table")) {
                const badge = document.createElement("span");
                badge.className = "manual-field-badge-inline";
                badge.textContent = badgeText;
                inputEl.insertAdjacentElement("beforebegin", badge);
            }
        });
    }

    function clearOldMarks() {
        document.querySelectorAll(".manual-field-badge").forEach(el => el.remove());
        document.querySelectorAll(".manual-field-badge-inline").forEach(el => el.remove());
        document.querySelectorAll(".manual-field-badge-float").forEach(el => el.remove());

        document.querySelectorAll(".manual-field-highlight").forEach(el => {
            el.classList.remove("manual-field-highlight");
        });

        document.querySelectorAll(".manual-field-outline").forEach(el => {
            el.classList.remove("manual-field-outline");
        });

        document.querySelectorAll(".manual-field-badge-anchor").forEach(el => {
            el.classList.remove("manual-field-badge-anchor");
        });
    }

    function collectManualFields() {
        const candidates = Array.from(document.querySelectorAll("input, textarea, select"));
        const manuals = [];

        for (const el of candidates) {
            const labelText = getLabelText(el);
            const forceInclude = shouldForceIncludeField(el, labelText);
            const inTable = isInTable(el);

            // forceInclude bypasses exclude check
            if (!forceInclude && isExcludedNonManualControl(el, labelText)) continue;

            if (inTable) {
                const tableManual =
                    !el.disabled &&
                    isElementVisible(el) &&
                    isTableFieldRendered(el) &&
                    shouldCountBcaTableManualField(el);

                if (!tableManual && !forceInclude) continue;
            } else {
                if (!forceInclude && !isManualField(el)) continue;
                if (!forceInclude && isBusinessExcluded(el, labelText)) continue;
            }

            const field = {
                el,
                labelNode: getLabelNode(el),
                labelText,
            };

            if (!forceInclude && !inTable && isDuplicateLogicalField(field, manuals)) continue;

            manuals.push(field);
        }

        const specialFields = collectSpecialDynamicTableFields();
        for (const sf of specialFields) {
            const existed = manuals.some(m => m.el === sf.el);
            if (!existed) manuals.push(sf);
        }

        return manuals;
    }

    function getHoSoTables() {
        const tables = Array.from(document.querySelectorAll("table"));
        return tables.filter(table => {
            const boxText = (table.closest(".box, .form-section, .panel, .card, .dktt-box, .portlet, .section")?.innerText || "").toLowerCase();
            const tableText = (table.innerText || "").toLowerCase();

            return (
                boxText.includes("hồ sơ đính kèm") ||
                boxText.includes("trường hợp và hồ sơ đính kèm") ||
                tableText.includes("tên giấy tờ") ||
                tableText.includes("loại giấy tờ") ||
                tableText.includes("đính kèm")
            );
        });
    }

    function getColumnIndexByHeader(table, keywords) {
        const headerRows = Array.from(table.querySelectorAll("tr")).filter(r => r.querySelector("th"));
        if (!headerRows.length) return -1;

        const headerRow = headerRows[headerRows.length - 1];
        const headers = Array.from(headerRow.children).filter(x => ["TH", "TD"].includes(x.tagName));

        for (let i = 0; i < headers.length; i++) {
            const txt = removeStar(headers[i].innerText || "").toLowerCase();
            if (keywords.some(k => txt.includes(k))) {
                return i;
            }
        }
        return -1;
    }

    function isMeaningfulDataRow(row) {
        const cells = Array.from(row.children).filter(x => ["TD", "TH"].includes(x.tagName));
        if (!cells.length) return false;
        const txt = cleanText(row.innerText || "");
        if (!txt) return false;
        if (row.querySelector("th")) return false;
        return true;
    }

    function extractHoSoStats() {
        const tables = getHoSoTables();
        let toKhaiCount = 0;
        let taiLieuCount = 0;

        for (const table of tables) {
            const tenGiayToIdx = getColumnIndexByHeader(table, ["tên giấy tờ", "giấy tờ"]);
            const rows = Array.from(table.querySelectorAll("tr")).filter(isMeaningfulDataRow);

            for (const row of rows) {
                const cells = Array.from(row.children).filter(x => ["TD", "TH"].includes(x.tagName));
                if (!cells.length) continue;

                let tenGiayTo = "";

                if (tenGiayToIdx >= 0 && cells[tenGiayToIdx]) {
                    tenGiayTo = cleanText(cells[tenGiayToIdx].innerText || "");
                } else {
                    tenGiayTo = cleanText(row.innerText || "");
                }

                if (!tenGiayTo) continue;

                const lowered = tenGiayTo.toLowerCase();

                if (lowered.includes("tờ khai")) {
                    toKhaiCount += 1;
                } else {
                    taiLieuCount += 1;
                }
            }
        }

        return {
            toKhaiCount,
            taiLieuCount
        };
    }

    function buildPanel() {
        const oldPanel = document.getElementById("manual-field-counter-panel");
        if (oldPanel) oldPanel.remove();

        const panel = document.createElement("div");
        panel.id = "manual-field-counter-panel";
        panel.innerHTML = `
      <div class="mfc-title">Thống kê biểu mẫu</div>
      <div class="mfc-stat">Trường nhập thủ công: <strong class="mfc-total">0</strong></div>
      <div class="mfc-stat">Tờ khai đi kèm hồ sơ: <strong class="mfc-tokhai">0</strong></div>
      <div class="mfc-stat">Tài liệu đi kèm hồ sơ: <strong class="mfc-tailieu">0</strong></div>
      <div class="mfc-sub">Tự cập nhật khi bạn thao tác trên form, kể cả khi thêm dòng trong bảng.</div>
      <div class="mfc-actions">
        <button class="mfc-refresh" type="button">Quét lại</button>
        <button class="mfc-close" type="button">Tắt</button>
      </div>
      <div id="mfc-debug-list" style="margin-top:8px;font-size:11px;color:#d1d5db;max-height:200px;overflow-y:auto;border-top:1px solid #374151;padding-top:6px;"></div>
    `;

        panel.querySelector(".mfc-refresh").addEventListener("click", runScan);
        panel.querySelector(".mfc-close").addEventListener("click", destroy);

        document.body.appendChild(panel);
        state.panel = panel;
    }

    function updatePanel(fields, hoSoStats) {
        if (!state.panel) return;
        state.panel.querySelector(".mfc-total").textContent = String(fields.length);
        state.panel.querySelector(".mfc-tokhai").textContent = String(hoSoStats.toKhaiCount);
        state.panel.querySelector(".mfc-tailieu").textContent = String(hoSoStats.taiLieuCount);

        const debugList = state.panel.querySelector("#mfc-debug-list");
        if (debugList) {
            debugList.innerHTML = fields.map((f, i) => {
                const el = f.el;
                const label = f.labelText || el.getAttribute("aria-label") || "";
                const tag = el.tagName.toLowerCase();
                const type = el.getAttribute("type") || "";
                const name = el.name || el.id || "";
                const ph = el.placeholder || "";
                const inTbl = isInTable(el) ? " 📋" : "";
                return `<div style="padding:2px 0;border-bottom:1px solid #1f2937">${i + 1}. <b style="color:#93c5fd">${label || ph || name || "?"}</b> [${tag}${type ? "/" + type : ""}]${inTbl}</div>`;
            }).join("");
        }
    }

    function pauseObserver() {
        if (state.observer) state.observer.disconnect();
    }

    function observeDom() {
        if (state.observer) state.observer.disconnect();

        state.observer = new MutationObserver((mutations) => {
            let needsScan = false;

            for (const m of mutations) {
                if (m.type === "attributes" && m.attributeName === "class") {
                    const cls = (m.target.className || "").toString();
                    if (cls.includes("manual-field-")) continue;
                }

                if (m.type === "childList") {
                    const ownNodesOnly = Array.from(m.addedNodes).every(n =>
                        n instanceof Element && (
                            n.classList.contains("manual-field-badge") ||
                            n.classList.contains("manual-field-badge-inline")
                        )
                    );
                    if (ownNodesOnly) continue;
                    needsScan = true;
                    break;
                }

                if (m.type === "attributes" && ["style", "class", "disabled", "hidden", "readonly"].includes(m.attributeName)) {
                    needsScan = true;
                    break;
                }
            }

            if (needsScan) rerunWithDelay();
        });

        state.observer.observe(document.body, {
            childList: true,
            subtree: true,
            attributes: true,
            attributeFilter: ["style", "class", "disabled", "hidden", "readonly", "aria-expanded"]
        });
    }

    function resumeObserver() {
        observeDom();
    }

    function runScan() {
        pauseObserver();

        try {
            clearOldMarks();
            const manualFields = collectManualFields();
            const hoSoStats = extractHoSoStats();
            markFields(manualFields);
            updatePanel(manualFields, hoSoStats);

            console.log("=== MANUAL REQUIRED FIELDS ===", manualFields.length);
            console.log(manualFields.map(f => ({
                label: f.labelText,
                name: f.el.name,
                id: f.el.id,
                type: f.el.type,
                placeholder: f.el.placeholder
            })));
            console.log("=== HỒ SƠ ĐÍNH KÈM ===", hoSoStats);
        } finally {
            resumeObserver();
        }
    }

    function scheduleScan() {
        if (state.scheduled) return;
        state.scheduled = true;

        requestAnimationFrame(() => {
            state.scheduled = false;
            runScan();
        });
    }

    function rerunWithDelay() {
        scheduleScan();
        [100, 300, 600, 1000, 1800, 3000, 5000, 7000].forEach(ms => {
            setTimeout(() => runScan(), ms);
        });
    }

    function destroy() {
        if (state.observer) state.observer.disconnect();

        const events = [
            ["click", state.clickHandler],
            ["change", state.changeHandler],
            ["input", state.inputHandler],
            ["mousedown", state.mousedownHandler],
            ["pointerdown", state.pointerdownHandler],
            ["focusin", state.focusinHandler],
        ];

        for (const [evt, handler] of events) {
            if (handler) document.removeEventListener(evt, handler, true);
        }

        clearOldMarks();

        if (state.panel) state.panel.remove();
        if (state.styleEl) state.styleEl.remove();

        delete window[ANALYZER_ID];
    }

    injectStyle();
    buildPanel();
    observeDom();

    state.clickHandler = rerunWithDelay;
    state.changeHandler = rerunWithDelay;
    state.inputHandler = rerunWithDelay;
    state.mousedownHandler = rerunWithDelay;
    state.pointerdownHandler = rerunWithDelay;
    state.focusinHandler = scheduleScan;

    document.addEventListener("click", state.clickHandler, true);
    document.addEventListener("change", state.changeHandler, true);
    document.addEventListener("input", state.inputHandler, true);
    document.addEventListener("mousedown", state.mousedownHandler, true);
    document.addEventListener("pointerdown", state.pointerdownHandler, true);
    document.addEventListener("focusin", state.focusinHandler, true);

    setTimeout(() => runScan(), 800);
    setTimeout(() => runScan(), 1800);
    setTimeout(() => runScan(), 3500);

    window[ANALYZER_ID] = {
        rerun: runScan,
        destroy,
    };

    console.log("Manual field analyzer v4 running.");
})();