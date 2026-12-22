// His L3 - VDH Tool: hook chạy trong MAIN world từ document_start để tự
// bắt request tải grid của chính trang HIS (fetch/XMLHttpRequest) và đọc
// cấu hình jqGrid nếu trang có jQuery. Chỉ ghi URL/method/body/content-type
// của request trả dữ liệu grid cùng origin và gửi cho content script qua
// postMessage. Không đọc cookie, mật khẩu, session token hay header
// Authorization; gọi lại API dùng phiên đăng nhập sẵn có của trình duyệt
// (credentials: "include") ở content script.
"use strict";
(function () {
  if (window.__hisL3VdhApiHook) return;
  window.__hisL3VdhApiHook = true;
  const captures = [];
  window.__hisL3GridCaptures = captures;
  // Ánh xạ autocomplete thuốc từ response layvattu_hienthi (MAIN world):
  // tìm theo mã VT trả records=1, MAVATTU -> TENVATTU/HOATCHAT, trong khi
  // ui.item của menu không chứa mã VT. Chỉ lưu mã/tên/hoạt chất + tên
  // trường cho chẩn đoán, không lưu giá trị nhạy cảm khác.
  const layVatTuCaptures = [];
  window.__hisL3LayVatTuCaptures = layVatTuCaptures;
  // Sau cặp đầu thành công phải reset sạch: không dùng ánh xạ
  // layvattu_hienthi của cặp trước cho cặp sau.
  let layVatTuResetAt = 0;
  function parseLayVatTuResponse(entry) {
    const url = String(entry && entry.url || "");
    if (!/layvattu_hienthi/i.test(url)) return null;
    let parsed = null;
    try { parsed = JSON.parse(String(entry.responseText || "")); }
    catch (_) { return null; }
    if (!parsed || typeof parsed !== "object") return null;
    const rawRows = Array.isArray(parsed) ? parsed
      : (Array.isArray(parsed.rows) ? parsed.rows
        : (Array.isArray(parsed.data) ? parsed.data : []));
    const pick = (row, names) => {
      for (const name of names) {
        if (row && row[name] !== null && row[name] !== undefined &&
            String(row[name]).trim() !== "") return String(row[name]).trim();
      }
      return "";
    };
    const rows = rawRows.filter((r) => r && typeof r === "object")
      .map((r) => {
        // Giữ mọi trường vô hướng hiển thị được để phân biệt combogrid
        // trùng tên (cùng loại thuốc thêm nhiều lần, mỗi lần một mã VT
        // khác): TENVATTU/HOATCHAT/HAMLUONG/DVT/hãng/quy cách...
        const display = {};
        for (const [key, value] of Object.entries(r)) {
          if (value === null || value === undefined ||
              typeof value === "object") continue;
          if (/token|password|passwd|cookie|authorization|session|secret/i
              .test(key)) continue;
          const text = String(value).trim();
          if (text) display[key] = text;
        }
        return {
          maVt: pick(r, ["MAVATTU", "MA_VATTU", "MATHUOC", "MA_THUOC"]),
          tenThuoc: pick(r, ["TENVATTU", "TEN_VATTU", "TENTHUOC", "TEN_THUOC"]),
          hoatChat: pick(r, ["HOATCHAT", "HOAT_CHAT"]),
          hamLuong: pick(r, ["HAMLUONG", "HAM_LUONG"]),
          dvt: pick(r, ["DVT", "DONVITINH", "DON_VI_TINH"]),
          display,
        };
      }).filter((r) => r.maVt || r.tenThuoc);
    const fields = Array.from(new Set(rawRows.slice(0, 20)
      .flatMap((r) => r && typeof r === "object" ? Object.keys(r) : [])))
      .filter((k) => !/token|password|passwd|cookie|authorization|session|secret/i.test(k))
      .slice(0, 40);
    let searchTerm = "";
    try { searchTerm = new URL(url, window.location.href)
      .searchParams.get("searchTerm") || ""; } catch (_) {}
    return { rows, rowCount: rows.length, fields, searchTerm,
      at: Number(entry.at) || Date.now() };
  }
  function layVatTuLookup(maVt) {
    const target = String(maVt || "").trim();
    const sorted = layVatTuCaptures
      .filter((capture) => Number(capture.at || 0) >= layVatTuResetAt)
      .slice().sort((a, b) => b.at - a.at);
    const latest = sorted[0] || null;
    const normKey = (v) => String(v || "").replace(/đ/g, "d").replace(/Đ/g, "D")
      .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .toLowerCase().replace(/\s+/g, " ").trim();
    for (const capture of sorted) {
      const hits = capture.rows.filter((r) => r.maVt === target && r.tenThuoc);
      if (!hits.length) continue;
      const names = Array.from(new Set(hits.map((r) => normKey(r.tenThuoc))));
      const tenThuoc = hits[0].tenThuoc;
      const sameNameOtherCodes = Array.from(new Set(capture.rows
        .filter((r) => normKey(r.tenThuoc) === normKey(tenThuoc) &&
          r.maVt && r.maVt !== target).map((r) => r.maVt)));
      const signatures = Array.from(new Set(hits.map((r) =>
        JSON.stringify(r.display || {}))));
      return { matched: names.length === 1 && signatures.length === 1,
        tenThuoc: names.length === 1 ? tenThuoc : "",
        hoatChat: hits[0].hoatChat || "", hamLuong: hits[0].hamLuong || "",
        dvt: hits[0].dvt || "", row: hits[0],
        display: hits[0].display || {}, rowCount: capture.rowCount,
        fields: capture.fields, searchTerm: capture.searchTerm,
        duplicateName: sameNameOtherCodes.length > 0,
        duplicateCodes: sameNameOtherCodes,
        ambiguous: names.length !== 1 || signatures.length !== 1 ||
          sameNameOtherCodes.length > 0 };
    }
    return { matched: false, tenThuoc: "", hoatChat: "", hamLuong: "",
      dvt: "", row: null, display: {},
      rowCount: latest ? latest.rowCount : 0,
      fields: latest ? latest.fields : [],
      searchTerm: latest ? latest.searchTerm : "",
      duplicateName: false, ambiguous: false };
  }


  // Menu autocomplete HIS thật có thể là bảng/grid dropdown chứ không
  // phải ul.ui-autocomplete > li (0.43: dropdown nhìn thấy 21 dòng,
  // MAIN world đọc 0 dòng). Đọc mọi container đang hiện gần ô thuốc:
  // bảng/grid/listbox/popup absolute, dòng tr/div/li/role row/option.
  function dropdownVisible(el) {
    if (!el || !(el.getClientRects && el.getClientRects().length)) return false;
    try {
      const style = window.getComputedStyle(el);
      return style.display !== "none" && style.visibility !== "hidden" &&
        Number(style.opacity || 1) !== 0;
    } catch (_) { return true; }
  }
  function dropdownDescriptor(el) {
    const clean = (v) => String(v || "").replace(/\s+/g, " ").trim()
      .split(" ").filter(Boolean).slice(0, 8)
      .map((part) => /^[a-z0-9_-]{32,}$/i.test(part) ? "[dài]" : part)
      .join(".");
    const tag = String(el && el.tagName || "div").toLowerCase();
    const id = clean(el && el.id);
    const cls = clean(el && el.className);
    return tag + (id ? "#" + id : "") + (cls ? "." + cls : "");
  }
  function collectDropdownMenus(field) {
    if (!field || !field.getBoundingClientRect) {
      return { rows: [], containers: [] };
    }
    const fieldRect = field.getBoundingClientRect();
    const selector = "body > div, body > table, body > ul, " +
      ".ui-autocomplete, [role='listbox'], [role='grid'], " +
      "[class*='autocomplete'], [class*='dropdown'], " +
      "[class*='listbox'], [class*='popup'], [id*='autocomplete'], " +
      "[id*='dropdown'], table";
    const candidates = Array.from(document.querySelectorAll(selector))
      .filter((el) => {
        if (!dropdownVisible(el)) return false;
        if (el.closest && el.closest("#ttt-panel")) return false;
        if (el === field || (el.contains && el.contains(field))) return false;
        const rect = el.getBoundingClientRect();
        if (!rect.width || !rect.height) return false;
        const horizontalOverlap = rect.right >= fieldRect.left - 160 &&
          rect.left <= fieldRect.right + 160;
        const nearField = horizontalOverlap &&
          rect.bottom >= fieldRect.top - 30 &&
          rect.top <= fieldRect.bottom + 650;
        if (!nearField) return false;
        const marker = [el.id, el.className,
          el.getAttribute && el.getAttribute("role")]
          .join(" ").toLowerCase();
        let position = "";
        try { position = window.getComputedStyle(el).position; } catch (_) {}
        if (/(autocomplete|dropdown|listbox|popup|ui-menu|jqx-list)/
            .test(marker)) return true;
        if (position === "absolute" || position === "fixed") return true;
        return rect.top >= fieldRect.top - 4 &&
          rect.top <= fieldRect.bottom + 80 &&
          /^(TABLE|DIV|UL)$/.test(String(el.tagName || ""));
      })
      .sort((a, b) => {
        const area = (el) => {
          const r = el.getBoundingClientRect();
          return r.width * r.height;
        };
        return area(a) - area(b);
      });
    const claimed = new Set();
    const rows = [];
    const containers = [];
    // Tiêu đề cột combogrid có thể nằm container riêng: gom trước theo
    // số ô để gán tên trường cho từng ô dòng (Mã VT/Tên thuốc/Hoạt
    // chất/Hàm lượng/ĐVT...), phục vụ phân biệt trùng tên + chẩn đoán.
    const headerFieldsByCellCount = new Map();
    const norm = (v) => String(v || "").replace(/\s+/g, " ").trim();
    const normKey = (v) => norm(v).replace(/đ/g, "d").replace(/Đ/g, "D")
      .normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    for (const container of candidates) {
      let rowEls = Array.from(container.querySelectorAll(
        "tr, li, [role='option'], [role='row'], .ui-menu-item, " +
        ".jqx-listitem-element, .autocomplete-suggestion, " +
        "[class*='listitem'], [class*='menu-item'], " +
        ":scope > div, :scope > tr, :scope > li"));
      if (!rowEls.length && container.children) {
        rowEls = Array.from(container.children);
      }
      rowEls = rowEls.filter((el) => dropdownVisible(el) &&
        !(el.closest && el.closest("#ttt-panel")));
      // Chỉ giữ dòng lá: dòng tổ tiên chứa dòng con không đếm trùng.
      rowEls = rowEls.filter((el) =>
        !rowEls.some((other) => other !== el && el.contains(other)));
      let rowCount = 0;
      for (const el of rowEls) {
        if (claimed.has(el)) continue;
        const text = norm(el.innerText || el.textContent || "");
        if (!text || text.length > 300) continue;
        if (el.querySelector &&
            el.querySelector("input, select, textarea")) continue;
        const cellEls = Array.from(el.querySelectorAll("td, th"));
        const cells = cellEls
          .map((c) => norm(c.innerText || c.textContent || ""));
        const key = normKey(text);
        const headerHits = ["ma vt", "ten thuoc", "hoat chat",
          "ham luong", "dvt", "don vi tinh"].filter((h) => key.includes(h));
        if (headerHits.length >= 2 && cells.length >= 2) {
          if (!headerFieldsByCellCount.has(cells.length)) {
            headerFieldsByCellCount.set(cells.length, cells.slice());
          }
          continue;
        }
        if (key.includes("ma vt") && key.includes("ten thuoc") &&
            key.includes("hoat chat")) continue;
        const headerFields = headerFieldsByCellCount.get(cells.length) || [];
        const cellFields = (cells.length ? cells : [text]).map((_, i) => {
          const cellEl = cellEls[i];
          const named = cellEl && (cellEl.getAttribute("data-field") ||
            cellEl.getAttribute("data-name") || cellEl.getAttribute("name") ||
            cellEl.id || "");
          const safeNamed = /^[a-zA-Z][\w-]{0,40}$/.test(String(named || ""))
            ? String(named) : "";
          return headerFields[i] || safeNamed || ("ô " + (i + 1));
        });
        claimed.add(el);
        rowCount++;
        rows.push({ li: el, el, container,
          text: el.innerText || el.textContent || "",
          cells: cells.length ? cells : [text], cellFields });
      }
      containers.push({ selector: dropdownDescriptor(container),
        tagName: String(container.tagName || "").toLowerCase(),
        id: container.id || "",
        className: String(container.className || "")
          .replace(/\s+/g, " ").trim().slice(0, 160),
        rowCount });
    }
    return { rows,
      containers: containers.filter((c) => c.rowCount > 0).slice(0, 12) };
  }
  function closeDrugAutocompleteMenus(field) {
    const $ = window.jQuery || window.$;
    const fields = field ? [field] : Array.from(document.querySelectorAll(
      "#tenthuoc, #tenthuoctuongtac"));
    for (const el of fields) {
      if ($ && $(el).autocomplete) {
        try { $(el).autocomplete("close"); } catch (_) {}
      }
      for (const row of collectDropdownMenus(el).rows) {
        if (row.container) row.container.style.display = "none";
      }
    }
  }
  function resetDrugAutocompleteState() {
    layVatTuCaptures.length = 0;
    layVatTuResetAt = Date.now();
    closeDrugAutocompleteMenus(null);
  }

  function sameOrigin(url) {
    try { return new URL(url, window.location.href).origin === window.location.origin; }
    catch (_) { return false; }
  }
  function looksLikeGrid(url, text) {
    const u = String(url || "").toLowerCase();
    if (/duocvattu|nhanvien|danhsachnhanvien|dmtuongtacthuoc|grid|jqgrid|danhsach|danh-sach|list/.test(u)) return true;
    const t = String(text || "").slice(0, 8000);
    if (/"rows"\s*:|"records"\s*:|"items"\s*:|"data"\s*:\s*[\[{]/.test(t) &&
        /MAVATTU|TENVATTU|HOATCHAT|HOTEN|HO_TEN|TENNHANVIEN|TEN_NHANVIEN|TEN_NHAN_VIEN|SOCMT_NHANVIEN|SOCMT|SO_CMT|TENDANGNHAP|TEN_DANG_NHAP|username/i.test(t)) return true;
    return /MAVATTU|TENVATTU|HOATCHAT|HOTEN|TEN_NHANVIEN|TENNHANVIEN|SOCMT_NHANVIEN|SOCMT|TENDANGNHAP/.test(t);
  }
  function send(payload) {
    try {
      window.postMessage(Object.assign(
        { source: "his-l3-vdh-tool", type: "grid-capture" }, payload),
        window.location.origin);
    } catch (_) { /* trang chặn postMessage: fallback đọc DOM */ }
  }
  // Content script chạy document_idle có thể lỡ postMessage lúc grid vừa
  // tải: nó gửi yêu cầu này để hook phát lại mọi capture đã bắt.
  window.addEventListener("message", (event) => {
    if (event.source !== window || !event.data ||
        event.data.source !== "his-l3-vdh-tool") return;
    if (event.data.type === "grid-capture-request") {
      captures.forEach((capture) => send({ capture }));
      return;
    }
    if (event.data.type === "drug-autocomplete-reset") {
      resetDrugAutocompleteState();
      return;
    }
    // Chọn dòng nhân viên bằng jqxGrid/jqGrid API ở MAIN world: bảng
    // cuộn ảo không render dòng đích trong DOM, nhưng bounddata vẫn đủ
    // 423 dòng. Tìm grid chứa cột/trường nhân viên, khớp MA_NHANVIEN id
    // trước rồi SOCMT_NHANVIEN + họ tên, ensurerowvisible + selectrow
    // (jqxGrid) hoặc setSelection (jqGrid). Chỉ trả token/kết quả/cách
    // khớp/id-class grid/số dòng, không trả dữ liệu nhân viên.
    if (event.data.type === "staff-grid-select") {
      const token = String(event.data.token || "");
      const reply = (result) => {
        try {
          window.postMessage({ source: "his-l3-vdh-tool",
            type: "staff-grid-select-result", token, result },
            window.location.origin);
        } catch (_) { /* content script tự timeout/fallback lọc DOM */ }
      };
      try {
        const $ = window.jQuery || window.$;
        if (!$) { reply({ ok: false, reason: "không thấy jQuery" }); return; }
        const norm = (v) => String(v === null || v === undefined ? "" : v)
          .replace(/đ/g, "d").replace(/Đ/g, "D")
          .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
          .toLowerCase().replace(/\s+/g, " ").trim();
        const code = norm(event.data.employeeCode);
        const username = norm(event.data.username);
        const name = norm(event.data.name);
        const rowValue = (row, names) => {
          if (!row || typeof row !== "object") return "";
          for (const key of names) {
            if (row[key] !== null && row[key] !== undefined &&
                String(row[key]).trim() !== "") return norm(row[key]);
          }
          const entries = Object.entries(row);
          for (const key of names) {
            const squash = (v) => norm(v).replace(/[^a-z0-9]/g, "");
            const hit = entries.find(([k, v]) => squash(k) === squash(key) &&
              v !== null && v !== undefined && String(v).trim() !== "");
            if (hit) return norm(hit[1]);
          }
          return "";
        };
        const findIndex = (rows) => {
          const unique = (predicate) => {
            const hits = [];
            (rows || []).forEach((row, index) => {
              if (predicate(row)) hits.push(index);
            });
            return hits.length === 1 ? hits[0] : -1;
          };
          if (code) {
            const byCode = unique((row) =>
              rowValue(row, ["MA_NHANVIEN", "MA_NHAN_VIEN", "MANHANVIEN",
                "employeeCode", "id"]) === code);
            if (byCode >= 0) return byCode;
          }
          if (username && name) {
            const hit = unique((row) =>
              rowValue(row, ["SOCMT_NHANVIEN", "SOCMT", "username"]) ===
                username &&
              rowValue(row, ["TEN_NHANVIEN", "HOTEN", "name"]) === name);
            if (hit >= 0) return hit;
          }
          if (username) {
            return unique((row) =>
              rowValue(row, ["SOCMT_NHANVIEN", "SOCMT", "username"]) ===
                username);
          }
          return -1;
        };
        const looksStaff = (rows, columns) => {
          const text = norm([
            (columns || []).join(" "),
            rows && rows[0] ? Object.keys(rows[0]).join(" ") : "",
          ].join(" ")).replace(/[^a-z0-9]/g, "");
          return text.includes("socmtnhanvien") ||
            (text.includes("manhanvien") && text.includes("tennhanvien")) ||
            (text.includes("ho ten".replace(/[^a-z0-9]/g, "")) &&
              text.includes("socmt"));
        };
        const candidates = Array.from(document.querySelectorAll(
          "[id].jqx-grid, [id][class*='jqx-grid'], table[id], " +
          "[id][role='grid'], [id].ui-jqgrid-btable"))
          .filter((el) => !(el.closest && el.closest("#ttt-panel")));
        const attempts = [];
        for (const el of candidates) {
          const $grid = $(el);
          const descriptor = { gridId: el.id || "",
            gridClass: String(el.className || "").replace(/\s+/g, " ").trim() };
          // jqxGrid: getboundrows/getrows + ensurerowvisible/selectrow.
          if ($grid.jqxGrid) {
            let rows = null;
            for (const method of ["getboundrows", "getrows"]) {
              try {
                const value = $grid.jqxGrid(method);
                if (Array.isArray(value) && value.length) { rows = value; break; }
              } catch (_) { /* thử method kế */ }
            }
            let columns = [];
            try {
              const cols = $grid.jqxGrid("columns");
              const records = cols && (cols.records || cols);
              if (Array.isArray(records)) {
                columns = records.map((c) =>
                  c && (c.datafield || c.text || c.displayfield || ""));
              }
            } catch (_) { /* bounddata vẫn đủ nhận diện */ }
            if (rows && looksStaff(rows, columns)) {
              const index = findIndex(rows);
              attempts.push("jqxGrid " + (el.id || "?") + " " + rows.length +
                " dòng bounddata, index=" + index);
              if (index >= 0) {
                try { $grid.jqxGrid("ensurerowvisible", index); } catch (_) {}
                try { $grid.jqxGrid("selectrow", index); } catch (_) {}
                try { $grid.jqxGrid("focus"); } catch (_) {}
                reply(Object.assign({ ok: true, method: "jqxGrid selectrow",
                  index, rowCount: rows.length, attempts }, descriptor));
                return;
              }
            }
          }
          // jqGrid: getGridParam data + setSelection theo row id.
          if ($grid.jqGrid) {
            try {
              const param = (key) => {
                try { return $grid.jqGrid("getGridParam", key); }
                catch (_) { return null; }
              };
              const rows = param("data");
              const colModel = param("colModel") || [];
              const columns = colModel.map((c) =>
                c && (c.name || c.index || ""));
              if (Array.isArray(rows) && rows.length &&
                  looksStaff(rows, columns)) {
                const index = findIndex(rows);
                attempts.push("jqGrid " + (el.id || "?") + " " + rows.length +
                  " dòng data, index=" + index);
                if (index >= 0) {
                  const rowId = rows[index] && rows[index].id !== undefined
                    ? rows[index].id : index + 1;
                  try { $grid.jqGrid("setSelection", rowId, true); }
                  catch (_) {}
                  const rowEl = document.getElementById(String(rowId));
                  if (rowEl && rowEl.scrollIntoView) {
                    rowEl.scrollIntoView({ block: "center" });
                  }
                  reply(Object.assign({ ok: true, method: "jqGrid setSelection",
                    index, rowCount: rows.length, attempts }, descriptor));
                  return;
                }
              }
            } catch (_) { /* thử grid kế */ }
          }
        }
        reply({ ok: false, reason: "không chọn được dòng bằng jqxGrid/jqGrid API",
          attempts });
      } catch (error) {
        reply({ ok: false,
          reason: "jqxGrid API lỗi: " +
            String(error && error.message ? error.message : error).slice(0, 200) });
      }
      return;
    }

    // Chọn dòng autocomplete thuốc bằng sự kiện select thật ở MAIN
    // world (jQuery UI): ô #tenthuoc/#tenthuoctuongtac có class
    // ui-autocomplete-input; bấm dòng từ isolated world không kích hoạt
    // handler select nên trường ẩn mã thuốc chưa được gán, POST
    // themThuocTuongTac thiếu dữ liệu và trả HTTP 500. Menu HIS có thể
    // không hiện mã VT trong chữ dòng (chẩn đoán 0.41: dropdown 21 dòng,
    // 0 dòng khớp mã VT trong chữ, ô còn class cg-loading, nút Thêm
    // button_disabled) nên ở đây chờ hết cg-loading rồi đọc dữ liệu
    // ui.item của widget (id/value/label/mã thuốc) khớp mã VT tuyệt
    // đối, gọi instance._trigger("select", ...) + "change" như người
    // dùng chọn; không có item thì mô phỏng chuột thật trên dòng menu
    // mà chữ dòng khớp mã VT. Chẩn đoán chỉ trả tên trường ui.item,
    // không trả giá trị.
    if (event.data.type === "drug-autocomplete-select") {
      const token = String(event.data.token || "");
      const maVt = String(event.data.maVt || "").trim();
      const mappedTenThuoc = String(event.data.mappedTenThuoc || "").trim();
      const mappedDrugRow = event.data.mappedDrugRow &&
        typeof event.data.mappedDrugRow === "object"
        ? event.data.mappedDrugRow : null;
      const reply = (result) => {
        try {
          window.postMessage({ source: "his-l3-vdh-tool",
            type: "drug-autocomplete-select-result", token, result },
            window.location.origin);
        } catch (_) { /* content tự timeout */ }
      };
      const fieldLoading = (el) => !!el &&
        /(^|\s)(cg-loading|ui-autocomplete-loading)(\s|$)/
          .test(String(el.className || ""));
      const attemptSelect = () => {
        const el = token && document.querySelector(
          '[data-his-l3-autocomplete-token="' + token + '"]');
        if (!el) { reply({ ok: false, reason: "không thấy ô thuốc theo token" }); return; }
        const $ = window.jQuery || window.$;
        const norm = (v) => String(v === null || v === undefined ? "" : v)
          .replace(/\s+/g, " ").trim();
        const rowHasCode = (text) => {
          const cells = norm(text).split(/\t|\s{2,}|\s*[|·]\s*/).filter(Boolean);
          return cells.some((cell) => cell === maVt ||
            cell.split(/[\s,;:()[\]-]+/).filter(Boolean)[0] === maVt) ||
            norm(text).split(/\s+/)[0] === maVt;
        };
        // ui.item khớp mã VT tuyệt đối: một trường vô hướng bằng đúng mã
        // VT, hoặc trường mã (id/ma*/code*) chứa mã VT như token riêng.
        const itemFields = (item) => {
          const fields = [];
          const visit = (obj, prefix, depth) => {
            if (!obj || typeof obj !== "object" || depth > 1) return;
            for (const key of Object.keys(obj)) {
              const value = obj[key];
              const name = prefix ? prefix + "." + key : key;
              if (value === null || value === undefined) continue;
              if (typeof value === "object") { visit(value, name, depth + 1); continue; }
              fields.push({ name, value: String(value).trim() });
            }
          };
          visit(item, "", 0);
          return fields;
        };
        const itemMatchedField = (item) => {
          if (!item || typeof item !== "object") return "";
          const fields = itemFields(item);
          for (const field of fields) {
            if (field.value === maVt) return field.name;
          }
          for (const field of fields) {
            const leaf = field.name.split(".").pop();
            if (!/^(id|ma|ma_?\w+|code|mathuoc|mavattu)$/i.test(leaf)) continue;
            if (field.value.split(/[\s|·,;:()[\]-]+/).filter(Boolean)
                .includes(maVt)) return field.name;
          }
          return "";
        };
        const itemOfNode = (node) => {
          if (!$ || !node) return null;
          const data = $(node).data();
          const item = data && (data.uiAutocompleteItem ||
            data["ui-autocomplete-item"] || data.itemAutocomplete ||
            data["item.autocomplete"] || data.item);
          return item && typeof item === "object" ? item : null;
        };
        const collected = collectDropdownMenus(el);
        const dropdownContainers = collected.containers;
        const menuRows = collected.rows.map((row) => {
          let item = itemOfNode(row.el);
          if (!item && row.el.querySelectorAll) {
            for (const child of row.el.querySelectorAll("*")) {
              item = itemOfNode(child);
              if (item) break;
            }
          }
          return { li: row.el, el: row.el, container: row.container,
            cells: row.cells, cellFields: row.cellFields || [],
            item, text: row.text };
        });
        const menuItemKeys = Array.from(new Set(menuRows.flatMap((row) =>
          itemFields(row.item).map((f) =>
            /token|password|passwd|cookie|authorization|session|secret/i
              .test(f.name) ? "[trường nhạy cảm]" : f.name)))).slice(0, 40);
        // ui.item không chứa mã VT: dùng response layvattu_hienthi
        // records=1 ánh xạ MAVATTU -> TENVATTU rồi chọn dòng menu theo
        // tên chính xác đó. Trùng tên nhiều dòng/mã thì không chọn bừa.
        const layVatTu = layVatTuLookup(maVt);
        if (!layVatTu.matched && mappedTenThuoc) {
          layVatTu.matched = true;
          layVatTu.tenThuoc = mappedTenThuoc;
          layVatTu.fromContent = true;
        }
        if (mappedDrugRow && mappedDrugRow.tenThuoc) {
          layVatTu.matched = true;
          layVatTu.tenThuoc = mappedDrugRow.tenThuoc;
          layVatTu.row = mappedDrugRow;
          layVatTu.display = mappedDrugRow.display || {};
          layVatTu.fromContent = true;
        }
        const normKey = (v) => norm(v).replace(/đ/g, "d").replace(/Đ/g, "D")
          .normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
        const expectedName = layVatTu.matched ? normKey(layVatTu.tenThuoc) : "";
        const rowExactName = (row) => {
          if (!expectedName) return false;
          const texts = [row.text].concat(row.cells || [],
            [row.item && row.item.label, row.item && row.item.value]);
          return texts.some((t) => normKey(t) === expectedName ||
            String(t || "").split(/\t|\n|\s*[|·]\s*/)
              .some((cell) => normKey(cell) === expectedName));
        };
        // Phân biệt trùng tên bằng toàn bộ ô dòng so với dòng
        // layvattu_hienthi của đúng MAVATTU (mirror form.js
        // findAutocompleteDrugRowIndex): TENVATTU + HOATCHAT +
        // HAMLUONG + DVT + trường hiển thị khác menu có. Dòng giống
        // hệt chỉ khác mã VT mà menu không hiện mã thì không chọn bừa.
        const normalizeCell = (v) => normKey(v)
          .replace(/(\d)\s*,\s*(\d)/g, "$1.$2")
          .replace(/(\d)(mg|mcg|g|ml|l|iu|ui|mmol|meq)\b/g, "$1 $2")
          .replace(/[^a-z0-9.]+/g, " ").replace(/\s+/g, " ").trim();
        const cellMatches = (cellValue, expectedValue) => {
          const cell = normalizeCell(cellValue);
          const expected = normalizeCell(expectedValue);
          return !!cell && !!expected && (cell === expected ||
            (" " + cell + " ").includes(" " + expected + " "));
        };
        const cellFieldToLayVatTu = (name) => {
          const key = normKey(name).replace(/[^a-z0-9]/g, "");
          return ({ mavattu: "MAVATTU", mavt: "MAVATTU",
            mathuoc: "MAVATTU", tenvattu: "TENVATTU",
            tenthuoc: "TENVATTU", hoatchat: "HOATCHAT",
            hamluong: "HAMLUONG", dvt: "DVT", donvitinh: "DVT",
            tenhangsx: "TEN_HANG_SX", hangsx: "TEN_HANG_SX",
            hangsanxuat: "TEN_HANG_SX", tenquocgia: "TEN_QUOC_GIA",
            quocgia: "TEN_QUOC_GIA", sogpdk: "SOGPDK",
            sodangky: "SOGPDK", ghichuvattu: "GHICHUVATTU",
            ghichu: "GHICHUVATTU", mabaocao: "MABAOCAO",
            quyetdinh: "QUYETDINH", congbodmdc: "CONGBO_DMDC",
            manhacc: "MANHACC", soluongdmdc: "SOLUONG_DMDC",
            duocconlai: "DUOCCONLAI", dongiabv: "DONGIA_BV",
            dongiabh: "DONGIA_BH", magoithauvt: "MA_GOI_THAU_VT",
            manhomthauvt: "MA_NHOM_THAU_VT" })[key] || "";
        };
        const expectedDisplayFields = () => {
          const row = layVatTu.row || {};
          const display = layVatTu.display || row.display || {};
          const fields = []; const seen = new Set();
          const add = (field, value) => {
            const text = String(value === null || value === undefined
              ? "" : value).trim();
            if (!field || !text || seen.has(field)) return;
            if (/token|password|passwd|cookie|authorization|session|secret/i
                .test(field)) return;
            seen.add(field); fields.push({ field, value: text });
          };
          add("MAVATTU", row.maVt || display.MAVATTU || maVt);
          add("TENVATTU", row.tenThuoc || display.TENVATTU || layVatTu.tenThuoc);
          add("HOATCHAT", row.hoatChat || display.HOATCHAT || layVatTu.hoatChat);
          add("HAMLUONG", row.hamLuong || display.HAMLUONG || layVatTu.hamLuong);
          add("DVT", row.dvt || display.DVT || layVatTu.dvt);
          for (const [field, value] of Object.entries(display)) add(field, value);
          return fields;
        };
        const disambiguateNameRows = (nameRows) => {
          const expected = expectedDisplayFields();
          const scored = nameRows.map((row) => {
            const cells = (row.cells || []).map((text, i) => ({
              text: String(text || ""),
              fieldName: String((row.cellFields || [])[i] || "") }));
            if (!cells.length && row.text) {
              cells.push({ text: String(row.text), fieldName: "" });
            }
            const menuCellFields = cells.map((cell, i) =>
              cell.fieldName || ("ô " + (i + 1)));
            const itemFields = itemFieldsOf(row);
            const displayed = new Set();
            cells.forEach((cell) => {
              const field = cellFieldToLayVatTu(cell.fieldName);
              if (field) displayed.add(field);
            });
            itemFields.forEach((f) => {
              const field = cellFieldToLayVatTu(f.name.split(".").pop());
              if (field) displayed.add(field);
            });
            const matchedFields = []; const mismatchFields = [];
            for (const field of expected) {
              const cellHit = cells.some((cell) => {
                const cellField = cellFieldToLayVatTu(cell.fieldName);
                if (cellField && cellField !== field.field) return false;
                return cellMatches(cell.text, field.value);
              });
              const itemHit = itemFields.some((f) =>
                cellFieldToLayVatTu(f.name.split(".").pop()) === field.field &&
                cellMatches(f.value, field.value));
              const textHit = field.field !== "MAVATTU" &&
                cellMatches(row.text || "", field.value);
              if (cellHit || itemHit || textHit) matchedFields.push(field.field);
              else if (displayed.has(field.field)) mismatchFields.push(field.field);
            }
            return { row, matchedFields, mismatchFields, menuCellFields,
              exactCells: cells.filter((cell) => expected.some((field) =>
                normalizeCell(cell.text) === normalizeCell(field.value))).length };
          });
          const rank = (c) => [c.matchedFields.length,
            -c.mismatchFields.length, c.exactCells];
          const sorted = scored.slice().sort((a, b) => {
            const ra = rank(a); const rb = rank(b);
            for (let i = 0; i < ra.length; i++) {
              if (rb[i] !== ra[i]) return rb[i] - ra[i];
            }
            return 0;
          });
          const top = sorted[0] || null;
          const tied = top ? sorted.filter((c) =>
            JSON.stringify(rank(c)) === JSON.stringify(rank(top)) &&
            JSON.stringify(c.matchedFields.slice().sort()) ===
              JSON.stringify(top.matchedFields.slice().sort()) &&
            JSON.stringify(c.mismatchFields.slice().sort()) ===
              JSON.stringify(top.mismatchFields.slice().sort())) : [];
          const unique = !!top && tied.length === 1 &&
            top.mismatchFields.length === 0 &&
            (nameRows.length === 1 || top.matchedFields.length > 1);
          return { unique, top, duplicateCount: unique ? 0 : tied.length,
            matchedFields: top ? top.matchedFields : [],
            mismatchFields: top ? top.mismatchFields : [],
            menuCellFields: Array.from(new Set(
              tied.flatMap((c) => c.menuCellFields))).slice(0, 20) };
        };
        const itemFieldsOf = (row) => itemFields(row && row.item);
        const hits = [];
        const signatures = new Set();
        menuRows.forEach((row, rowIndex) => {
          const matchedField = itemMatchedField(row.item);
          const textMatch = !matchedField && rowHasCode(row.text);
          const nameMatch = !matchedField && !textMatch && rowExactName(row);
          if (!matchedField && !textMatch && !nameMatch) return;
          const signature = nameMatch ? "name-row:" + rowIndex : (row.item
            ? itemFields(row.item).map((f) =>
                f.name + "=" + norm(f.value).toLowerCase()).sort().join("|")
            : "text:" + norm(row.text).toLowerCase());
          if (signatures.has(signature)) return;
          signatures.add(signature);
          hits.push({ row, matchedField: matchedField ||
            (textMatch ? "chữ dòng menu"
              : "layvattu_hienthi MAVATTU->TENVATTU") });
        });
        // Dòng khớp tên (không khớp mã trong ui.item/chữ dòng): so toàn
        // bộ ô dòng với dòng layvattu_hienthi của đúng MAVATTU. Duy
        // nhất một dòng khớp đủ trường menu hiển thị mới chọn; giống
        // hệt chỉ khác mã VT thì chẩn đoán số dòng trùng + tên trường
        // ô menu, không chọn bừa.
        let disambiguation = null;
        const nameHits = hits.filter((h) =>
          /layvattu_hienthi/.test(h.matchedField));
        if (nameHits.length && nameHits.length === hits.length &&
            (layVatTu.row || layVatTu.display)) {
          disambiguation = disambiguateNameRows(nameHits.map((h) => h.row));
          if (disambiguation.unique) {
            const winner = nameHits.find((h) => h.row === disambiguation.top.row);
            winner.matchedField = "layvattu_hienthi MAVATTU->" +
              disambiguation.matchedFields.join("/");
            hits.length = 0;
            hits.push(winner);
          }
        }
        const layVatTuDiag = { rowCount: layVatTu.rowCount,
          fields: layVatTu.fields, matchedCode: !!layVatTu.matched,
          matchedName: hits.length === 1 &&
            /layvattu_hienthi/.test(hits[0].matchedField),
          duplicateName: !!layVatTu.duplicateName || nameHits.length > 1,
          ambiguous: !!layVatTu.ambiguous || hits.length > 1,
          duplicateCount: disambiguation ? disambiguation.duplicateCount : 0,
          menuCellFields: disambiguation ? disambiguation.menuCellFields : [],
          matchedDisplayFields: disambiguation
            ? disambiguation.matchedFields : [] };
        if (hits.length !== 1) {
          const duplicateText = disambiguation &&
              disambiguation.duplicateCount > 1
            ? "; trùng tuyệt đối " + disambiguation.duplicateCount +
              " dòng giống hệt chỉ khác mã VT, trường ô menu: " +
              (disambiguation.menuCellFields.join(", ") || "(không rõ)") +
              ", không chọn bừa khi chưa rõ HIS lưu mã nào"
            : (hits.length > 1
              ? "; trùng tên nhiều dòng, không chọn bừa" : "");
          reply({ ok: false, reason: "menu autocomplete thấy " +
            hits.length + " dòng khớp mã VT " + maVt + " trong " +
            menuRows.length + " dòng menu (khớp theo ui.item/chữ dòng/" +
            "layvattu_hienthi MAVATTU->TENVATTU/HOATCHAT/HAMLUONG/DVT)" +
            duplicateText,
            menuRows: menuRows.length, menuItemKeys, dropdownContainers,
            itemKeys: menuItemKeys, layVatTu: layVatTuDiag });
          return;
        }
        const li = hits[0].row.li;
        const item = hits[0].row.item;
        const itemKeys = item ? Object.keys(item).slice(0, 30) : menuItemKeys;
        let method = "";
        if ($ && item) {
          let instance = null;
          try { instance = $(el).autocomplete("instance"); } catch (_) {}
          if (!instance) {
            try { instance = $(el).data("ui-autocomplete") ||
              $(el).data("uiAutocomplete"); } catch (_) {}
          }
          if (instance && typeof instance._trigger === "function") {
            const selectEvent = $.Event("autocompleteselect");
            const notCancelled = instance._trigger("select", selectEvent, { item });
            if (notCancelled !== false) {
              el.value = item.value !== undefined && item.value !== null
                ? String(item.value) : String(item.label || el.value);
            }
            try { instance._trigger("change",
              $.Event("autocompletechange"), { item }); } catch (_) {}
            try { $(el).autocomplete("close"); } catch (_) {}
            method = "MAIN world jQuery UI autocomplete _trigger select ui.item" +
              " (khớp mã VT qua trường " + hits[0].matchedField + ")";
          } else {
            el.value = item.value !== undefined && item.value !== null
              ? String(item.value) : String(item.label || el.value);
            $(el).trigger("autocompleteselect", { item });
            $(el).trigger("autocompletechange", { item });
            method = "MAIN world trigger autocompleteselect ui.item" +
              " (khớp mã VT qua trường " + hits[0].matchedField + ")";
          }
        }
        if (!method) {
          // Không lấy được ui.item: chuột thật MAIN world trên dòng menu
          // để chính jQuery UI menu phát select.
          const cells = Array.from(li.querySelectorAll("td, th, a, div, span"));
          const target = cells.find((cell) =>
            normKey(cell.innerText || cell.textContent || "") ===
              expectedName) || cells[0] || li;
          for (const type of ["mouseover", "mouseenter", "mousedown",
              "mouseup", "click"]) {
            target.dispatchEvent(new MouseEvent(type,
              { bubbles: true, cancelable: true, view: window,
                button: 0, buttons: type === "mousedown" ? 1 : 0, detail: 1 }));
          }
          if (expectedName && normKey(el.value) !== expectedName &&
              layVatTu.tenThuoc) {
            el.value = layVatTu.tenThuoc;
            el.dispatchEvent(new Event("input", { bubbles: true }));
            el.dispatchEvent(new Event("change", { bubbles: true }));
          }
          method = "MAIN world chuột thật trên dòng menu autocomplete" +
            " (khớp mã VT qua trường " + hits[0].matchedField + ")";
        }
        closeDrugAutocompleteMenus(el);
        reply({ ok: true, method, itemKeys, menuItemKeys,
          matchedField: hits[0].matchedField, menuRows: menuRows.length,
          dropdownContainers, layVatTu: layVatTuDiag,
          valueAfter: String(el.value || "") });
      };
      try {
        // Ô còn cg-loading thì menu có thể là menu cũ của từ khóa trước:
        // chờ hết loading (tối đa ~4 giây) rồi mới đọc menu/ui.item.
        const startedAt = Date.now();
        let lastMenuSignature = "";
        let stablePolls = 0;
        const menuSignature = () => {
          const el = token && document.querySelector(
            '[data-his-l3-autocomplete-token="' + token + '"]');
          if (!el) return "";
          const collected = collectDropdownMenus(el);
          return collected.containers.map((c) =>
            c.selector + ":" + c.rowCount).join("|") + "||" +
            collected.rows.map((r) =>
              String(r.text || "").replace(/\s+/g, " ").trim()).join("||");
        };
        const waitLoading = () => {
          const el = token && document.querySelector(
            '[data-his-l3-autocomplete-token="' + token + '"]');
          const signature = menuSignature();
          if (signature && signature === lastMenuSignature) stablePolls++;
          else { lastMenuSignature = signature; stablePolls = 0; }
          // Dropdown đã hiện dòng thì chọn ngay, không chờ cg-loading/
          // ổn định cố định; chỉ chờ khi menu chưa có dòng nào.
          const menuHasRows = !!signature &&
            signature.split("||").slice(1).some((t) => t.trim());
          if (el && !menuHasRows && Date.now() - startedAt < 6000) {
            setTimeout(waitLoading, 25);
            return;
          }
          try { attemptSelect(); } catch (error) {
            reply({ ok: false, reason: "MAIN world autocomplete select lỗi: " +
              String(error && error.message ? error.message : error).slice(0, 200) });
          }
        };
        waitLoading();
      } catch (error) {
        reply({ ok: false, reason: "MAIN world autocomplete select lỗi: " +
          String(error && error.message ? error.message : error).slice(0, 200) });
      }
      return;
    }
    // Bấm nút Thêm tương tác thật ở MAIN world (chỉ nút đang hiện/khả
    // dụng; nút ẩn do content kiểm tra trước và reload một lần, không
    // tự hiện nút, không bấm Lưu thay Thêm): handler HIS có thể không
    // ăn click từ isolated world. Lần đầu chuỗi pointer/mouse/click gốc,
    // lần còn lại mới jQuery trigger (content chỉ gọi lần hai khi chưa
    // thấy request/hộp thoại/form xóa/bảng đổi để tránh thêm trùng).
    if (event.data.type === "drug-add-click") {
      const token = String(event.data.token || "");
      const mode = String(event.data.mode || "native");
      const reply = (result) => {
        try {
          window.postMessage({ source: "his-l3-vdh-tool",
            type: "drug-add-click-result", token, result },
            window.location.origin);
        } catch (_) { /* content tự timeout */ }
      };
      try {
        const form = document.querySelector("form#form_kb");
        const scope = form || document;
        const el = Array.from(scope.querySelectorAll(
          'input#them[name="them"][type="button"]'))
          .find((item) => !(item.closest && item.closest("#ttt-panel")) &&
            item.getClientRects && item.getClientRects().length &&
            !item.disabled && item.getAttribute("aria-disabled") !== "true" &&
            !/(^|\s)button_disabled(\s|$)/
              .test(String(item.className || "")));
        if (!el) {
          reply({ ok: false, mode,
            reason: "không thấy input#them[name=them] khả dụng" });
          return;
        }
        if (el.scrollIntoView) el.scrollIntoView({ block: "center" });
        try { el.focus(); } catch (_) {}
        if (mode === "jquery") {
          const $ = window.jQuery || window.$;
          if ($ && $(el).trigger) {
            for (const type of ["mousedown", "mouseup", "click"]) {
              $(el).trigger(type);
            }
            reply({ ok: true, mode, method: "MAIN world jQuery trigger " +
              "mousedown/mouseup/click input#them" });
          } else {
            el.click();
            reply({ ok: true, mode, method: "MAIN world el.click() input#them" });
          }
          return;
        }
        for (const type of ["pointerdown", "mousedown", "pointerup",
            "mouseup", "click"]) {
          let eventObject = null;
          try {
            eventObject = type.startsWith("pointer") && window.PointerEvent
              ? new PointerEvent(type, { bubbles: true, cancelable: true,
                  view: window, button: 0, buttons: type.endsWith("down") ? 1 : 0,
                  pointerId: 1, pointerType: "mouse", isPrimary: true })
              : new MouseEvent(type, { bubbles: true, cancelable: true,
                  view: window, button: 0,
                  buttons: type.endsWith("down") ? 1 : 0, detail: 1 });
          } catch (_) {
            eventObject = new MouseEvent(type,
              { bubbles: true, cancelable: true, view: window });
          }
          el.dispatchEvent(eventObject);
        }
        reply({ ok: true, mode, method: "MAIN world pointerdown/mousedown/" +
          "pointerup/mouseup/click input#them" });
      } catch (error) {
        reply({ ok: false, mode, reason: "MAIN world bấm #them lỗi: " +
          String(error && error.message ? error.message : error).slice(0, 200) });
      }
      return;
    }
    // Kích hoạt autocomplete thuốc bằng chính jQuery/jqx của trang: content
    // script isolated world gõ từng ký tự vẫn có thể không ăn với
    // jqxInput/jqxComboBox, nên MAIN world thử gọi API widget + trigger
    // focus/input/keyup/change trên đúng ô đã gắn token tạm.
    if (event.data.type !== "drug-autocomplete-trigger") return;
    try {
      const token = String(event.data.token || "");
      const term = String(event.data.term || "");
      const el = token && document.querySelector(
        '[data-his-l3-autocomplete-token="' + token + '"]');
      if (!el) return;
      const $ = window.jQuery || window.$;
      if (!$) return;
      const $el = $(el);
      try {
        if ($el.autocomplete) $el.autocomplete("search", term);
      } catch (_) {}
      const containers = [$el, $el.parent(), $el.closest(
        ".jqx-combobox, .jqx-input, .jqx-widget")];
      for (const $box of containers) {
        if (!$box || !$box.length) continue;
        try {
          if ($box.jqxInput) {
            try { $box.jqxInput("val", term); } catch (_) {}
            try { $box.jqxInput("search", term); } catch (_) {}
          }
        } catch (_) {}
        try {
          if ($box.jqxComboBox) {
            try { $box.jqxComboBox("open"); } catch (_) {}
            try { $box.jqxComboBox("search", term); } catch (_) {}
          }
        } catch (_) {}
      }
      for (const type of ["focus", "keydown", "keypress", "input",
          "keyup", "change"]) {
        try {
          $el.trigger($.Event(type, {
            key: term.slice(-1) || "Backspace",
            which: term ? term.charCodeAt(term.length - 1) : 8,
            keyCode: term ? term.charCodeAt(term.length - 1) : 8,
          }));
        } catch (_) {}
      }
    } catch (_) { /* fallback gõ từng ký tự ở content script */ }
  });
  function looksLikeInteractionAdd(entry) {
    const method = String(entry && entry.method || "GET").toUpperCase();
    const url = String(entry && entry.url || "").toLowerCase();
    return method !== "GET" &&
      /tuongtac|them|luu|add|save|insert|dmtuongtacthuoc/.test(url);
  }
  function looksLikeStaticAsset(url) {
    try {
      return /\.(?:css|js|mjs|png|jpe?g|gif|svg|webp|ico|woff2?|ttf|map)(?:$|\?)/i
        .test(new URL(url, window.location.href).pathname);
    } catch (_) { return false; }
  }
  function record(entry) {
    if (!entry || !sameOrigin(entry.url)) return;
    // Khung Bắt API cuối panel tự bắt nền mọi thao tác Nhân viên/Dược:
    // ghi mọi request cùng origin trừ file tĩnh. Chẩn đoán chỉ hiện
    // endpoint/method/trường đã che giá trị ở content script.
    if (looksLikeStaticAsset(entry.url)) return;
    if (!looksLikeGrid(entry.url, entry.responseText) &&
        entry.responseText && entry.responseText.length > 200000) {
      entry = Object.assign({}, entry,
        { responseText: entry.responseText.slice(0, 200000) });
    }
    entry.at = Date.now();
    const layVatTu = parseLayVatTuResponse(entry);
    if (layVatTu) {
      layVatTuCaptures.push(layVatTu);
      if (layVatTuCaptures.length > 40) layVatTuCaptures.shift();
    }
    captures.push(entry);
    if (captures.length > 40) captures.shift();
    send({ capture: entry });
  }
  function bodyToString(body) {
    if (body === null || body === undefined) return "";
    if (typeof body === "string") return body;
    try {
      if (typeof body === "object" && !(body instanceof FormData)) {
        const params = new URLSearchParams();
        Object.entries(body).forEach(([k, v]) => {
          if (v !== null && v !== undefined && typeof v !== "object") {
            params.append(k, String(v));
          } else if (v && typeof v === "object") {
            // data lồng nhau/serializeArray: vẫn ghi tên trường cấp trong
            // để chẩn đoán thấy đủ tenthuoc/tenthuoctuongtac/tacdung/mã
            // thuốc, giá trị bị che ở content script.
            if (Array.isArray(v)) {
              v.forEach((item) => {
                if (item && item.name) params.append(String(item.name), "x");
                else if (item && typeof item === "object") {
                  Object.keys(item).forEach((key) => params.append(key, "x"));
                }
              });
            } else {
              Object.keys(v).forEach((key) => params.append(key, "x"));
            }
          }
        });
        const text = params.toString();
        if (text) return text;
      }
      if (body instanceof URLSearchParams) return body.toString();
      if (body instanceof FormData) {
        const params = new URLSearchParams();
        body.forEach((v, k) => { if (typeof v === "string") params.append(k, v); });
        return params.toString();
      }
    } catch (_) { /* bỏ qua body không đọc được */ }
    return "";
  }

  const nativeFetch = window.fetch;
  if (typeof nativeFetch === "function") {
    window.fetch = function (input, init) {
      const url = typeof input === "string" ? input
        : (input && input.url) || "";
      const method = String((init && init.method) ||
        (input && input.method) || "GET").toUpperCase();
      const body = bodyToString(init && init.body);
      const promise = nativeFetch.apply(this, arguments);
      promise.then((response) => {
        try {
          response.clone().text().then((text) => {
            record({ url: new URL(url, window.location.href).href,
              method, body, contentType: (init && init.headers &&
                (init.headers["Content-Type"] || init.headers["content-type"])) || "",
              status: response.status, responseText: text.slice(0, 4000000) });
          }).catch(() => {});
        } catch (_) { /* không chặn request của trang */ }
      }).catch(() => {});
      return promise;
    };
  }

  const NativeXHR = window.XMLHttpRequest;
  if (NativeXHR) {
    const open = NativeXHR.prototype.open;
    const sendXhr = NativeXHR.prototype.send;
    NativeXHR.prototype.open = function (method, url) {
      this.__hisL3Method = String(method || "GET").toUpperCase();
      this.__hisL3Url = url;
      return open.apply(this, arguments);
    };
    NativeXHR.prototype.send = function (body) {
      const xhr = this;
      const requestBody = bodyToString(body);
      xhr.addEventListener("load", () => {
        try {
          let text = "";
          try {
            text = typeof xhr.responseText === "string" ? xhr.responseText
              : (xhr.response ? JSON.stringify(xhr.response) : "");
          } catch (_) { text = ""; }
          record({ url: new URL(xhr.__hisL3Url, window.location.href).href,
            method: xhr.__hisL3Method || "GET", body: requestBody,
            contentType: "", status: xhr.status,
            responseText: text.slice(0, 4000000) });
        } catch (_) { /* không chặn request của trang */ }
      });
      return sendXhr.apply(this, arguments);
    };
  }

  // Đọc cấu hình jqGrid (url/datatype/postData/rowNum/colModel names) nếu
  // trang nạp jQuery + jqGrid; thử lại vài lần vì grid khởi tạo sau khi
  // trang tải. Không đọc dữ liệu phiên đăng nhập.
  let tries = 0;
  const timer = setInterval(() => {
    tries++;
    try {
      const $ = window.jQuery || window.$;
      // jQuery ajax (mọi method): bọc $.ajax một lần khi jQuery xuất hiện,
      // vì grid HIS có thể tải bằng $.ajax/$.get/$.post thay vì fetch/XHR
      // trần. Chỉ ghi URL/method/body/response grid cùng origin.
      if ($ && $.ajax && !$.__hisL3AjaxWrapped) {
        $.__hisL3AjaxWrapped = true;
        const nativeAjax = $.ajax;
        $.ajax = function (urlOrSettings, maybeSettings) {
          const settings = typeof urlOrSettings === "string"
            ? Object.assign({}, maybeSettings, { url: urlOrSettings })
            : (urlOrSettings || {});
          const request = nativeAjax.apply(this, arguments);
          try {
            const done = (data) => {
              try {
                const text = typeof data === "string" ? data
                  : JSON.stringify(data || "");
                record({ url: new URL(settings.url || window.location.href,
                    window.location.href).href,
                  method: String(settings.type || settings.method || "GET").toUpperCase(),
                  body: bodyToString(settings.data),
                  contentType: settings.contentType || "",
                  status: 200, responseText: String(text).slice(0, 4000000) });
              } catch (_) { /* không chặn request của trang */ }
            };
            const fail = (xhr) => {
              try {
                record({ url: new URL(settings.url || window.location.href,
                    window.location.href).href,
                  method: String(settings.type || settings.method || "GET").toUpperCase(),
                  body: bodyToString(settings.data),
                  contentType: settings.contentType || "",
                  status: Number(xhr && xhr.status) || 0,
                  responseText: String(xhr && xhr.responseText || "").slice(0, 4000000) });
              } catch (_) { /* không chặn request của trang */ }
            };
            if (request && typeof request.done === "function") request.done(done);
            if (request && typeof request.fail === "function") request.fail(fail);
            else if (request && typeof request.then === "function") request.then(done, fail);
          } catch (_) { /* không chặn request của trang */ }
          return request;
        };
      }
      if ($ && $.fn && $.fn.jqGrid) {
        document.querySelectorAll("table").forEach((table) => {
          if (!table.id) return;
          const grid = $("#" + table.id);
          if (!grid || !grid.jqGrid) return;
          const param = (name) => {
            try { return grid.jqGrid("getGridParam", name); }
            catch (_) { return null; }
          };
          const url = param("url");
          if (!url || !sameOrigin(url)) return;
          const colModel = param("colModel") || [];
          send({ capture: {
            url: new URL(url, window.location.href).href,
            method: String(param("mtype") || "GET").toUpperCase(),
            body: "", contentType: "", status: 0, responseText: "",
            gridConfig: {
              datatype: param("datatype") || "",
              rowNum: param("rowNum") || null,
              postData: param("postData") || {},
              colNames: colModel.map((c) => c && (c.name || c.index || "")),
            },
            at: Date.now(),
          } });
        });
      }
    } catch (_) { /* fallback đọc DOM */ }
    if (tries >= 20) clearInterval(timer);
  }, 1000);
})();
