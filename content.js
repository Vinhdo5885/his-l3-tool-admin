// His L3 - VDH Tool — bản test 0.51
// Luồng MỘT tab duy nhất: vào DM - Tương tác thuốc (Menu HIS/module)
// addon tự Load DM một lần, nút Lấy DM vẫn giữ để tải lại khi cần; addon thử lấy
// danh mục dược vật tư bằng API cùng domain ngay trong tab đó; nếu buộc
// phải vào trang dược vật tư để bắt API/đọc bảng thì chuyển hướng CÙNG tab
// sang /web_his/duocvattu, lấy/gán xong tự chuyển cùng tab về
// /web_his/dmtuongtacthuoc. Khu Dược chỉ có 3 nút thao tác: Lấy DM (xong
// hiện ✓), Thêm tương tác, Tạm dừng/Tiếp tục. Một ô tìm kiếm duy nhất
// theo hoạt chất/tên thuốc/mã VT, gợi ý từng dòng Mã VT | Tên thuốc |
// Hoạt chất; Load DM xong hiện ngay lưới tất cả cặp đã gán (phân
// trang), tìm kiếm thu gọn lưới, Check all ở tiêu đề lưới + check lẻ
// từng dòng cặp, giữ lựa chọn khi đổi/xóa từ khóa; tiến trình chỉ hiện
// một dòng thông báo duy nhất
// "Load DM (✓) — Đang gán tương tác — Thành công x/tổng, Lỗi y/tổng";
// bấm Thêm tương tác addon tự điền
// form chọn đúng mã VT, điền Tác dụng, bấm Thêm của HIS và kiểm tra bảng
// cập nhật. Kết quả lưu qua service worker (content script không chạm trực
// tiếp chrome.storage.session). Không sửa danh mục, không gửi dữ liệu đi.
"use strict";

(function () {
  // Chỉ chạy ở route chuẩn một dấu gạch chéo. Dạng // (link ẩn) không được
  // dùng để vào trang khi tài khoản không có quyền.
  const pageKind = pageKindFromPath(window.location.pathname);
  if (!pageKind) return;
  // Chống tiêm trùng: cùng phiên bản đã có panel thì bỏ qua; bản mới hơn
  // (cập nhật addon khi tab HIS đang mở) thì gỡ panel cũ mồ côi rồi dựng
  // lại, listener bản mới nhận lệnh toggle. Thư viện đã bọc IIFE guard
  // nên tiêm lại không khai báo trùng const SYNONYMS/BYT_PAIRS/...
  const existingPanel = document.getElementById("ttt-panel");
  if (existingPanel &&
      globalThis.__hisL3VdhToolContentVersion === "0.51.0") return;
  if (existingPanel) existingPanel.remove();
  globalThis.__hisL3VdhToolContentVersion = "0.51.0";

  const state = {
    pageKind,
    unitName: "",
    running: false,
    cancel: false,
    catalog: [],
    catalogCount: 0,
    pairRows: [],
    review: [],
    summary: null,
    takenAt: null,
    duplicates: 0,
    selectedPairKeys: new Set(),
    pairFiltered: [],
    pairRenderLimit: 100,
    loadDone: false,
    paused: false,
    bulkRunning: false,
    workflow: null,
    addSucceededKeys: new Set(),
    addFailedKeys: new Set(),
    drugPhase: "idle",
    addTotal: 0,
    addSuccess: 0,
    addFailed: 0,
    bulkPlan: null,
    staffEmployees: [],
    staffFiltered: [],
    staffSelectedKeys: new Set(),
    staffPage: 1,
    staffPageSize: 20,
    staffLoaded: false,
    staffLoading: false,
    staffTotalOnPage: 0,
    staffRunning: false,
    staffCancel: false,
    apiDiagnosticsText: "",
    drugFormDiagnosticsText: "",
    lastDropdownRows: 0,
    lastDropdownContainers: [],
    drugAutocompleteResetAt: 0,
    lastDropdownStep: "",
    lastAddDialogText: "",
    theme: "light",
    themeChosen: false,
    gridCaptures: [],
    panelVisible: true,
    panelVisibilityTouched: false,
    catalogPartial: "",
    drugAutoLoadStarted: false,
    drugPageRecognized: false,
    drugInteractionReturn: false,
    pendingAddQueue: null,
    addQueueContext: null,
    layVatTuCache: new Map(),
  };

  const currentVersion = (typeof chrome !== "undefined" && chrome.runtime &&
    chrome.runtime.getManifest)
    ? chrome.runtime.getManifest().version : "0.51.0";
  const updateChecker = createUpdateChecker({ currentVersion });
  // Lưu trữ qua service worker: content script chạm trực tiếp
  // chrome.storage.session bị Chrome chặn ("Access to storage is not
  // allowed from this context"), nên gửi message cho background.js.
  const storageArea = (typeof chrome !== "undefined" && chrome.runtime &&
    chrome.runtime.sendMessage)
    ? createMessageStorageArea((message) => chrome.runtime.sendMessage(message))
    : null;

  let els = {};
  // Tắt/mở sidepanel: mặc định mở ở đúng menu; người dùng tắt (nút đóng
  // hoặc bấm icon addon) thì ghi nhớ, reload/chuyển trang không tự bật
  // lại; bấm icon addon mới mở lại. Không còn popup trung gian.
  function setPanelVisible(visible, save) {
    state.panelVisible = visible !== false;
    state.panelVisibilityTouched = true;
    if (els.panel) {
      els.panel.classList.toggle("ttt-hidden", !state.panelVisible);
    }
    if (save !== false && typeof chrome !== "undefined" && chrome.storage &&
        chrome.storage.local) {
      try {
        const done = chrome.storage.local.set(
          { [PANEL_HIDDEN_KEY]: !state.panelVisible });
        if (done && done.catch) done.catch(() => {});
      } catch (_) { /* context cũ sau cập nhật addon: bỏ qua */ }
    }
    return state.panelVisible;
  }
  if (typeof chrome !== "undefined" && chrome.runtime &&
      chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
      if (!message || (message.type !== TOGGLE_PANEL_MESSAGE_TYPE &&
          message.type !== SET_PANEL_MESSAGE_TYPE)) return false;
      if (sender && sender.id && chrome.runtime.id &&
          sender.id !== chrome.runtime.id) return false;
      const visible = message.type === TOGGLE_PANEL_MESSAGE_TYPE
        ? setPanelVisible(!state.panelVisible)
        : setPanelVisible(message.visible !== false);
      if (visible) resumePendingAddQueueOrAutoLoad().catch(() => {});
      sendResponse({ ok: true, visible });
      return false;
    });
  }
  if (typeof chrome !== "undefined" && chrome.storage &&
      chrome.storage.onChanged) {
    // Tắt/mở ở một tab thì các tab HIS khác theo cùng trạng thái.
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== "local" || !changes[PANEL_HIDDEN_KEY]) return;
      const hidden = changes[PANEL_HIDDEN_KEY].newValue === true;
      if (hidden === !state.panelVisible) return;
      state.panelVisible = !hidden;
      state.panelVisibilityTouched = true;
      if (els.panel) els.panel.classList.toggle("ttt-hidden", hidden);
      if (!hidden) resumePendingAddQueueOrAutoLoad().catch(() => {});
    });
  }

  // Nhận request grid do api-hook.js (MAIN world, document_start) bắt
  // được trong phiên đăng nhập. Lần đầu cài/cập nhật addon có thể cần
  // tải lại trang HIS để hook chạy trước request tải grid.
  const staffGridSelectPending = new Map();
  const drugAddClickPending = new Map();
  const drugAutocompleteSelectPending = new Map();
  window.addEventListener("message", (event) => {
    if (event.source !== window || !event.data ||
        event.data.source !== "his-l3-vdh-tool") return;
    if (event.data.type === "staff-grid-select-result") {
      const pending = staffGridSelectPending.get(event.data.token);
      if (pending) {
        staffGridSelectPending.delete(event.data.token);
        pending(event.data.result || { ok: false });
      }
      return;
    }
    if (event.data.type === "drug-add-click-result") {
      const pending = drugAddClickPending.get(event.data.token);
      if (pending) {
        drugAddClickPending.delete(event.data.token);
        pending(event.data.result || { ok: false });
      }
      return;
    }
    if (event.data.type === "drug-autocomplete-select-result") {
      const pending = drugAutocompleteSelectPending.get(event.data.token);
      if (pending) {
        drugAutocompleteSelectPending.delete(event.data.token);
        pending(event.data.result || { ok: false });
      }
      return;
    }
    if (event.data.type !== "grid-capture" || !event.data.capture) return;
    state.gridCaptures.push(event.data.capture);
    if (state.gridCaptures.length > 40) state.gridCaptures.shift();
    renderApiCaptureDiagnostics();
  });

  function requestGridCaptures() {
    try {
      window.postMessage({ source: "his-l3-vdh-tool",
        type: "grid-capture-request" }, window.location.origin);
    } catch (_) { /* fallback đọc DOM */ }
  }
  requestGridCaptures();
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const esc = (s) => String(s === null || s === undefined ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
  const normText = (s) => stripAccents(String(s || "")).toLowerCase()
    .replace(/\s+/g, " ").trim();

  // Icon SVG vẽ trong addon, không tải từ mạng. Nút phụ dùng icon kèm
  // nhãn ngắn/tooltip; nút chính giữ icon kèm chữ rõ để tránh bấm nhầm.
  const svgIcon = (path) =>
    '<svg class="ttt-icon" viewBox="0 0 24 24" width="18" height="18" ' +
    'fill="none" stroke="currentColor" stroke-width="2.4" ' +
    'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    path + "</svg>";
  const ICONS = {
    chevron: svgIcon('<path d="m9 5 7 7-7 7"/>'),
    collapse: svgIcon('<path d="m14 5-7 7 7 7"/>'),
    sun: svgIcon('<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'),
    moon: svgIcon('<path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5Z"/>'),
    refresh: svgIcon('<path d="M20 12a8 8 0 1 1-2.3-5.6M20 3v5h-5"/>'),
    search: svgIcon('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.8-3.8"/>'),
    check: svgIcon('<path d="m4 12.5 5 5L20 6.5"/>'),
    x: svgIcon('<path d="M5 5l14 14M19 5 5 19"/>'),
    stop: svgIcon('<rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor" stroke="none"/>'),
    pause: svgIcon('<path d="M8 5v14M16 5v14"/>'),
    play: svgIcon('<path d="m7 4 13 8-13 8Z"/>'),
    download: svgIcon('<path d="M12 3v12m0 0 5-5m-5 5-5-5M4 21h16"/>'),
    copy: svgIcon('<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>'),
    key: svgIcon('<circle cx="8" cy="15" r="4"/><path d="m11 12 9-9m-4 4 3 3m-6 0 2 2"/>'),
    plus: svgIcon('<path d="M12 5v14M5 12h14"/>'),
    open: svgIcon('<path d="M14 4h6v6m0-6-9 9M20 14v6H4V4h6"/>'),
  };

  // ---------- Nhận diện trang ----------
  // Chỉ đọc chữ của trang HIS, loại panel addon để nhãn trong panel không
  // tự làm trang được nhận diện nhầm.
  function hostPageText() {
    if (!document.body) return "";
    const parts = [];
    for (const child of document.body.children) {
      if (child.id === "ttt-panel") continue;
      // textContent (không chỉ innerText) + value của nút/ô nhập: nút HIS
      // dạng <input value="Reset mật khẩu"> không có innerText, và chữ form
      // có thể nằm sau 30.000 ký tự menu nên không cắt ngắn trước khi tìm.
      parts.push(child.textContent || "");
      if (child.querySelectorAll) {
        for (const el of child.querySelectorAll(
            "input, button, [title], [aria-label]")) {
          if (el.closest && el.closest("#ttt-panel")) continue;
          parts.push(el.value || "", el.title || "",
            el.getAttribute ? (el.getAttribute("aria-label") || "") : "");
        }
      }
    }
    return parts.join(" ");
  }

  function pageTextIncludes(phrase) {
    return normText(hostPageText()).includes(normText(phrase));
  }

  function findExportButton() {
    const els = document.querySelectorAll("button, input[type='button'], a");
    for (const el of els) {
      const label = normText(el.innerText || el.value || "");
      if (label === "xuat excel") return el;
    }
    return null;
  }

  function isCatalogPage() {
    return pageKind === "catalog" &&
      (pageTextIncludes("Thông tin dược vật tư") ||
        pageTextIncludes("Danh sách dược vật tư")) &&
      (!!findCatalogTable() || !!findExportButton() ||
        gridCaptureCandidates("catalog").length > 0);
  }

  // Màn hình DM - Tương tác thuốc theo khảo sát 2026-12-22: form
  // "Tương tác thuốc" (Tên thuốc / Tên thuốc tương tác / Tác dụng, nút
  // Thêm/Sửa/Lưu/Hủy/Xóa) và bảng "Danh sách tương tác thuốc".
  function isInteractionPage() {
    return pageKind === "interaction" &&
      pageTextIncludes("Danh sách tương tác thuốc") &&
      pageTextIncludes("Tên thuốc tương tác") &&
      pageTextIncludes("Tác dụng");
  }

  // Màn hình DM - Nhân viên theo khảo sát 2026-12-22: form "Thông tin
  // nhân viên", bảng Họ tên | ... | Số CMT (tên đăng nhập) | ... |
  // Enabled, nút Reset mật khẩu.
  function isStaffPage() {
    if (pageKind !== "staff") return false;
    const signals = [
      pageTextIncludes("Thông tin nhân viên"),
      pageTextIncludes("Reset mật khẩu"),
      pageTextIncludes("Họ tên") && pageTextIncludes("Số CMT") &&
        pageTextIncludes("Enabled"),
      !!findStaffTable(),
    ].filter(Boolean).length;
    // Route chuẩn + ít nhất 2 dấu hiệu form/nút/bảng là đúng màn hình;
    // không báo chưa thấy màn hình khi form và bảng đang hiện rõ.
    return signals >= 2;
  }

  function isRecognizedPage() {
    if (pageKind === "catalog") return isCatalogPage();
    if (pageKind === "staff") return isStaffPage();
    return isInteractionPage();
  }

  function readUnitName() {
    // Tên đơn vị ở header chung: "[tài khoản] đăng nhập vào [tên đơn vị]".
    // Quét textContent toàn trang (kể cả phần bị sidepanel che/không hiện
    // hết), không chỉ innerText của vài thẻ; Thiết lập/Đăng xuất có thể
    // nằm ở phần tử riêng nên không bắt buộc thấy hai chữ đó.
    const candidates = [];
    const add = (text) => {
      const name = parseUnitName(text);
      if (name) candidates.push(name);
    };
    if (document.body) {
      const bodyText = document.body.textContent || "";
      const idx = bodyText.toLowerCase().indexOf("đăng nhập vào");
      if (idx >= 0) add(bodyText.slice(Math.max(0, idx - 120), idx + 320));
    }
    for (const el of document.querySelectorAll("*")) {
      if (el.closest && el.closest("#ttt-panel")) continue;
      const text = (el.textContent || "").replace(/\s+/g, " ").trim();
      if (text.length < 15 || text.length > 600) continue;
      if (!/đăng nhập vào|dang nhap vao/i.test(text)) continue;
      add(text);
    }
    candidates.sort((a, b) => a.length - b.length);
    return candidates[0] || "";
  }

  // Header HIS có thể render chậm hơn panel: thử lại nhiều lần, chỉ khi
  // thật sự không có cụm "đăng nhập vào" mới giữ dòng chưa đọc được.
  async function refreshUnitName(retries) {
    for (let i = 0; i <= (retries || 0); i++) {
      state.unitName = readUnitName() || state.unitName;
      if (state.unitName) {
        if (els.unit) {
          els.unit.textContent = state.unitName;
        }
        return state.unitName;
      }
      if (i < (retries || 0)) await sleep(700);
    }
    return "";
  }

  // ---------- Tải danh mục: API grid trước, DOM jqGrid dự phòng ----------
  function tableSnapshot() {
    return Array.from(document.querySelectorAll("table"))
      .filter((table) => !(table.closest && table.closest("#ttt-panel")))
      .map((table) => ({
        table,
        rows: Array.from(table.querySelectorAll("tr"))
          .filter((row) => row.closest("table") === table)
          .map((row) => ({
          el: row,
          hasTextInput: !!row.querySelector(
            "input[type='text'], input[type='search'], input:not([type]), select, textarea"),
          cells: Array.from(row.children)
            .filter((cell) => /^(TH|TD)$/.test(cell.tagName)).map((cell) => {
            const checkbox = cell.querySelector("input[type='checkbox']");
            return {
              text: (cell.textContent || cell.innerText || "")
                .replace(/\s+/g, " ").trim(),
              checked: checkbox ? checkbox.checked : null,
            };
          }),
        })),
      }));
  }

  function findCatalogGrid() {
    const snapshot = tableSnapshot();
    const found = extractCatalogFromTables(snapshot);
    if (!found) return null;
    return Object.assign({}, found, {
      table: snapshot[found.bodyTableIndex].table,
      headerTable: snapshot[found.headerTableIndex].table,
    });
  }
  function findCatalogTable() {
    const found = findCatalogGrid();
    return found ? found.table : null;
  }
  function readCurrentRows() {
    const found = findCatalogGrid();
    return found ? found.rows : [];
  }

  function isGridLoading() {
    for (const el of document.querySelectorAll(
        ".ui-jqgrid-loading, .loading, [aria-busy='true']")) {
      if (el.closest && el.closest("#ttt-panel")) continue;
      const style = getComputedStyle(el);
      const visible = el.getClientRects().length &&
        style.display !== "none" && style.visibility !== "hidden" &&
        Number(style.opacity || 1) > 0;
      if (visible && /loading|đang tải/i.test(el.textContent || "Loading")) {
        return true;
      }
    }
    return false;
  }
  function isLoading() { return isGridLoading(); }

  function findPageInput() {
    const inputs = Array.from(document.querySelectorAll(
      "input.ui-pg-input, input[type='text'], input:not([type])"))
      .filter((el) => !(el.closest && el.closest("#ttt-panel")));
    for (const input of inputs) {
      if ((input.className || "").includes("ui-pg-input")) return input;
      const around = normText(
        (input.parentElement ? input.parentElement.innerText : "") + " " +
        (input.closest("td, div") ? input.closest("td, div").innerText : ""));
      if (around.includes("page") && around.includes("of")) return input;
    }
    return null;
  }

  function paginationInfo() {
    let text = "";
    for (const el of document.querySelectorAll(
        ".ui-jqgrid-pager, .ui-pager-control, [id*='pager']")) {
      if (el.closest && el.closest("#ttt-panel")) continue;
      if (/Page|View/i.test(el.innerText || "")) { text = el.innerText; break; }
    }
    if (!text && document.body) {
      const body = document.body.innerText || "";
      const m = body.match(/Page[\s\S]{0,120}?View[\s\S]{0,60}/i);
      text = m ? m[0] : "";
    }
    const info = parsePagination(text);
    const input = findPageInput();
    const inputPage = input ? parseInt(input.value, 10) : NaN;
    if (Number.isFinite(inputPage) && inputPage > 0) info.currentPage = inputPage;
    if (!info.currentPage && info.viewFrom === 1) info.currentPage = 1;
    return info;
  }

  function findNextButton() {
    const candidates = Array.from(document.querySelectorAll(
      ".ui-pg-button, button, a, span, img, input[type='button']"))
      .filter((el) => !(el.closest && el.closest("#ttt-panel")));
    for (const el of candidates) {
      const label = normText([el.innerText, el.value, el.title, el.alt,
        el.id, el.className].join(" "));
      const isNext = ["»", "›", ">", "next", "trang sau", "sau"].includes(label) ||
        /next|seek-next/.test(label);
      if (!isNext) continue;
      const clickable = el.closest(".ui-pg-button, button, a") || el;
      const disabled = clickable.disabled ||
        (clickable.className || "").includes("ui-state-disabled") ||
        clickable.getAttribute("aria-disabled") === "true";
      if (!disabled) return clickable;
    }
    return null;
  }

  // Chờ một bước tải rõ ràng, timeout ngắn và báo đúng bước kẹt. Có dòng
  // dữ liệu mới là đạt, không chờ số trang parse được (có thể null).
  async function waitCatalogRows(stepLabel, previousFirstCode, timeoutMs) {
    let start = Date.now();
    let lastCount = 0;
    while (Date.now() - start < timeoutMs) {
      if (state.paused) {
        const pauseStart = Date.now();
        await waitWhilePaused();
        start += Date.now() - pauseStart;
      }
      if (state.cancel) throw new Error("Đã dừng theo yêu cầu.");
      const rows = readCurrentRows();
      lastCount = rows.length;
      const firstCode = rows.length ? rows[0].maVt : "";
      const changed = !previousFirstCode || firstCode !== previousFirstCode;
      if (rows.length && changed && !isGridLoading()) return rows;
      if (rows.length && changed && Date.now() - start > 2500) return rows;
      await sleep(250);
    }
    throw new Error("Kẹt ở bước " + stepLabel + " sau " +
      Math.round(timeoutMs / 1000) + " giây (bảng hiện " + lastCount +
      " dòng, Loading " + (isGridLoading() ? "còn hiện" : "đã hết") +
      "). Phần đã tải được vẫn giữ để thao tác tiếp kèm cảnh báo.");
  }

  async function goToCatalogPage(page) {
    const before = readCurrentRows();
    const firstCode = before.length ? before[0].maVt : "";
    const info = paginationInfo();
    if ((info.currentPage === page || (page === 1 && info.viewFrom === 1)) &&
        before.length && !isGridLoading()) return before;
    const input = findPageInput();
    if (input) {
      input.focus();
      input.value = String(page);
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new Event("change", { bubbles: true }));
      for (const type of ["keydown", "keypress", "keyup"]) {
        input.dispatchEvent(new KeyboardEvent(type, {
          key: "Enter", code: "Enter", keyCode: 13, which: 13, bubbles: true,
        }));
      }
      try {
        return await waitCatalogRows("chuyển tới trang " + page, firstCode, 8000);
      } catch (e) {
        if (state.cancel) throw e;
        if (page === 1 && before.length) return before;
      }
    }
    let guard = 0;
    while (guard++ < 120) {
      const cur = paginationInfo().currentPage;
      if (cur === page) {
        return waitCatalogRows("nạp trang " + page, "", 8000);
      }
      const btn = findNextButton();
      if (!btn) break;
      const prev = readCurrentRows();
      btn.click();
      await waitCatalogRows("bấm trang sau tới trang " +
        (cur ? cur + 1 : "?"), prev.length ? prev[0].maVt : "", 8000);
      if (!cur) return readCurrentRows();
    }
    throw new Error("Kẹt ở bước chuyển tới trang " + page +
      ": không thấy nút trang sau khả dụng hoặc pager không đổi trang.");
  }

  // Gọi lại API grid đã bắt được trong cùng phiên đăng nhập. Chỉ dùng
  // request cùng origin do chính trang HIS gọi; không đọc cookie/token.
  async function replayGridCapture(capture, page, rowsPerPage, fullCatalog, staffFull) {
    const changed = staffFull
      ? withStaffFullParams(capture.url, capture.body, page, rowsPerPage)
      : fullCatalog
        ? withCatalogFullParams(capture.url, capture.body, page, rowsPerPage)
        : withGridPageParams(capture.url, capture.body, page, rowsPerPage);
    const method = String(capture.method || "GET").toUpperCase();
    const init = { method, credentials: "include" };
    if (method !== "GET" && method !== "HEAD" && changed.body) {
      init.body = changed.body;
      init.headers = { "Content-Type": capture.contentType ||
        (changed.body.trim().startsWith("{")
          ? "application/json" : "application/x-www-form-urlencoded; charset=UTF-8") };
    }
    const response = await fetch(changed.url, init);
    if (!response.ok) throw new Error("API grid trả lỗi " + response.status);
    const text = await response.text();
    const parsed = parseGridApiResponse(text);
    if (!parsed) throw new Error("API grid trả dữ liệu không phải JSON grid");
    return parsed;
  }

  function captureLooksCatalog(capture) {
    const colNames = capture.gridConfig && capture.gridConfig.colNames;
    const names = new Set((colNames || []).map(normalizedFieldName));
    const parsed = parseGridApiResponse(capture.responseText || "");
    if (parsed && isInteractionGridData(parsed.rows, colNames)) return false;
    if (names.has("mavattu") || names.has("tenvattu") ||
        names.has("hoatchat") || names.has("loaithuoc")) return true;
    if (parsed) {
      return parsed.rows.slice(0, 5).some((row) => row &&
        typeof row === "object" && !Array.isArray(row) &&
        Object.keys(row).some((k) => ["mavattu", "tenvattu", "hoatchat",
          "loaithuoc", "mathuocbv"].includes(normalizedFieldName(k))));
    }
    return false;
  }
  function gridCaptureCandidates(kind) {
    const route = kind === "staff" ? "nhanvien" : "duocvattu";
    const candidates = state.gridCaptures.slice().reverse().filter((capture) => {
      try {
        const url = new URL(capture.url, window.location.href);
        if (url.origin !== window.location.origin) return false;
        const hay = (url.pathname + url.search).toLowerCase();
        if (kind === "catalog") {
          // Không nhận grid tương tác thuốc ở màn hình hiện tại: chỉ API
          // dược vật tư (route duocvattu hoặc trường MAVATTU/TENVATTU/
          // HOATCHAT/LOAITHUOC) mới là danh mục.
          if (hay.includes("dmtuongtacthuoc") || hay.includes("danhsachthuoctuongtac")) return false;
          return hay.includes(route) || captureLooksCatalog(capture);
        }
        return hay.includes(route) || hay.includes("danhsachnhanvien") ||
          /grid|jqgrid/.test(hay) ||
          !!parseGridApiResponse(capture.responseText || "");
      } catch (_) { return false; }
    });
    if (kind === "staff") {
      // API thật đã bắt: /web_his/danhsachnhanvien trả 423 dòng nhân viên,
      // /web_his/cmu_getlist trả mảng 0 dòng không phải danh sách nhân
      // viên. Ưu tiên danhsachnhanvien, cmu_getlist xếp cuối để chẩn đoán
      // vẫn thấy nhưng khâu tải bỏ qua.
      const rank = (capture) => {
        const hay = String(capture.url || "").toLowerCase();
        const body = String(capture.body || "").toLowerCase();
        if (hay.includes("danhsachnhanvien") &&
            !hay.includes("loadonlyenableduser") &&
            !body.includes("loadonlyenableduser")) return 0;
        if (hay.includes("danhsachnhanvien")) return 1;
        if (hay.includes("cmu_getlist")) return 3;
        return 2;
      };
      candidates.sort((a, b) => rank(a) - rank(b));
    }
    return candidates;
  }

  async function tryLoadCatalogApi(onStep) {
    const dom = findCatalogGrid();
    const domCols = dom ? dom.cols : null;
    for (const capture of gridCaptureCandidates("catalog")) {
      try {
        if (onStep) onStep("Đang gọi API danh mục dược vật tư trong phiên đăng nhập…");
        const colNames = capture.gridConfig && capture.gridConfig.colNames;
        // layvattu_hienthi là autocomplete theo searchTerm: response đã
        // bắt (records=1) không bao giờ là danh mục. Gọi lại cùng phiên
        // searchTerm rỗng, rows lớn; capture thường cũng gọi lại để biết
        // tổng records thật thay vì tin trang đầu đã bắt.
        const pageSize = 1000;
        const first = await replayGridCapture(capture, 1, pageSize, true);
        if (!first || !first.rows.length) continue;
        if (isInteractionGridData(first.rows, colNames)) continue;
        const totalRows = first.totalRows || null;
        if (!totalRows || totalRows < CATALOG_MIN_RECORDS) continue;
        const firstItems = first.rows.map((row) =>
          catalogItemFromApiRow(row, colNames, domCols));
        if (!validateCatalogRows(firstItems,
            { rawRows: first.rows, colNames }).ok) continue;
        const byCode = new Map();
        const addRows = (rows) => {
          for (const row of rows) {
            const item = catalogItemFromApiRow(row, colNames, domCols);
            if (!item.maVt && !item.tenThuoc) continue;
            if (!byCode.has(item.maVt || item.tenThuoc)) {
              byCode.set(item.maVt || item.tenThuoc, item);
            }
          }
        };
        addRows(first.rows);
        const totalPages = Math.max(1, Math.ceil(totalRows / pageSize));
        let error = "";
        for (let page = 2; page <= totalPages && byCode.size < totalRows; page++) {
          await waitWhilePaused();
          if (state.cancel) break;
          if (onStep) onStep("Đang lấy danh mục qua API: trang " + page +
            "/" + totalPages + " — đã đọc " + byCode.size.toLocaleString("vi-VN") +
            "/" + totalRows.toLocaleString("vi-VN") + " mã VT");
          try {
            const parsed = await replayGridCapture(capture, page, pageSize, true);
            if (!parsed.rows.length) break;
            addRows(parsed.rows);
          } catch (e) {
            error = "Kẹt ở bước gọi API trang " + page + "/" + totalPages +
              ": " + (e && e.message ? e.message : String(e));
            break;
          }
        }
        const collected = Array.from(byCode.values());
        const completeness = validateCatalogCompleteness(collected, totalRows);
        if (completeness.ok && validateCatalogRows(collected,
            { rawRows: first.rows, colNames }).ok) {
          return { rows: collected, duplicates: 0,
            pagesRead: totalPages, stopped: state.cancel,
            error: "", partial: false, source: "api",
            totalRows, uniqueCodes: completeness.uniqueCodes };
        }
        // Chưa đủ records: không trả kết quả, không hiện Lấy DM ✓; thử
        // capture khác, rồi chuyển cùng tab DM - Dược - Vật tư.
        if (onStep) onStep("Danh mục API chưa đủ: " + completeness.reason +
          (error ? " (" + error + ")" : "") + ". Đang thử cách khác…");
      } catch (_) { /* thử capture khác, rồi fallback DOM/chuyển tab */ }
    }
    return null;
  }

  async function scrapeCatalog(options) {
    await waitWhilePaused();
    const apiOnly = !!(options && options.apiOnly);
    requestGridCaptures();
    await sleep(350);
    const apiResult = await tryLoadCatalogApi(() => renderDrugProgress());
    if (apiResult && apiResult.rows.length) return apiResult;
    if (apiOnly) return null;
    renderDrugProgress();
    const firstRows = await waitCatalogRows(
      "nạp trang danh mục đầu tiên", "", 10000);
    const info = paginationInfo();
    const totalPages = info.totalPages ||
      (info.totalRows && firstRows.length
        ? Math.ceil(info.totalRows / firstRows.length) : 1);
    setProgress(0, totalPages, 0);
    const result = await collectPages(
      (page) => page === (info.currentPage || 1) && page === 1
        ? Promise.resolve(firstRows) : goToCatalogPage(page),
      totalPages,
      (page, total, count) => setProgress(page, total, count),
      () => state.cancel
    );
    if (!validateCatalogRows(result.rows).ok) {
      throw new Error("Bảng đọc được không phải DM - Dược - Vật tư " +
        "(thiếu mã VT/hoạt chất/loại thuốc); chưa Load DM.");
    }
    result.source = "dom";
    result.totalRows = info.totalRows || null;
    if (result.totalRows &&
        !validateCatalogCompleteness(result.rows, result.totalRows).ok) {
      result.partial = true;
      result.error = result.error ||
        validateCatalogCompleteness(result.rows, result.totalRows).reason;
    }
    try { await goToCatalogPage(1); } catch (e) { /* giữ trang hiện tại */ }
    return result;
  }

  // ---------- Giao diện panel ----------
  const THEME_KEY = "hisL3VdhTool.theme";

  function applyTheme(theme, save) {
    state.theme = theme === "dark" ? "dark" : "light";
    if (els.panel) els.panel.dataset.theme = state.theme;
    if (els.themeToggle) {
      const dark = state.theme === "dark";
      els.themeToggle.innerHTML =
        '<span class="ttt-theme-sun" aria-hidden="true">' + ICONS.sun + "</span>" +
        '<span class="ttt-theme-moon" aria-hidden="true">' + ICONS.moon + "</span>" +
        '<span class="ttt-theme-thumb" aria-hidden="true"></span>';
      els.themeToggle.dataset.theme = state.theme;
      els.themeToggle.setAttribute("aria-label",
        dark ? "Chế độ tối, bấm để chuyển sang sáng"
          : "Chế độ sáng, bấm để chuyển sang tối");
      els.themeToggle.title = els.themeToggle.getAttribute("aria-label");
      els.themeToggle.setAttribute("aria-pressed", dark ? "true" : "false");
    }
    if (save && typeof chrome !== "undefined" && chrome.storage &&
        chrome.storage.local) {
      try {
        const done = chrome.storage.local.set({ [THEME_KEY]: state.theme });
        if (done && done.catch) done.catch(() => {});
      } catch (_) { /* bỏ qua */ }
    }
  }

  async function initTheme() {
    const systemDark = typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-color-scheme: dark)").matches;
    applyTheme(systemDark ? "dark" : "light", false);
    try {
      if (typeof chrome !== "undefined" && chrome.storage &&
          chrome.storage.local) {
        const saved = await chrome.storage.local.get(THEME_KEY);
        if (saved && (saved[THEME_KEY] === "dark" ||
            saved[THEME_KEY] === "light")) {
          state.themeChosen = true;
          applyTheme(saved[THEME_KEY], false);
          return;
        }
      }
    } catch (_) { /* giữ mặc định theo hệ thống */ }
    if (typeof window.matchMedia === "function") {
      const mq = window.matchMedia("(prefers-color-scheme: dark)");
      const onChange = (e) => {
        if (!state.themeChosen) applyTheme(e.matches ? "dark" : "light", false);
      };
      if (mq.addEventListener) mq.addEventListener("change", onChange);
    }
  }

  function buildPanel() {
    const panel = document.createElement("div");
    panel.id = "ttt-panel";
    const logoUrl = (typeof HIS_L3_LOGO_DATA_URI !== "undefined")
      ? HIS_L3_LOGO_DATA_URI : "";
    const isStaff = pageKind === "staff";
    const staffModuleBtn = isStaff
      ? '<button type="button" class="ttt-module-btn ttt-module-active" id="ttt-module-staff" aria-current="page">' + ICONS.key + '<span class="ttt-module-label">Reset mật khẩu hàng loạt</span> <span class="ttt-active-badge">Đang dùng</span></button>'
      : '<button type="button" class="ttt-module-btn" id="ttt-module-staff-open">' + ICONS.key + '<span class="ttt-module-label">Reset mật khẩu hàng loạt</span> <span class="ttt-soon-badge">Mở DM Nhân viên</span></button>';
    const interactionModuleBtn = '<div class="ttt-module-function-row">' + (isStaff
      ? '<button type="button" class="ttt-module-btn" id="ttt-module-interaction-open">' + ICONS.plus + '<span class="ttt-module-label">Tương tác thuốc</span> <span class="ttt-soon-badge">Mở DM Tương tác thuốc</span></button>'
      : '<button type="button" class="ttt-module-btn ttt-module-active" id="ttt-module-interaction" aria-current="page">' + ICONS.plus + '<span class="ttt-module-label">Tương tác thuốc</span> <span class="ttt-active-badge">Đang dùng</span></button>') +
      '<button type="button" class="ttt-module-reload-btn" id="ttt-interaction-reload" title="Reload trang" aria-label="Reload trang">' + ICONS.refresh + '</button></div>';
    const staffSection =
      '<div id="ttt-staff-section"' + (isStaff ? "" : " hidden") + ">" +
        '<div class="ttt-module-title">Nhân viên — Reset mật khẩu hàng loạt</div>' +
        '<div class="ttt-message" id="ttt-staff-message">Đang tự tải danh sách nhân viên…</div>' +
        '<button type="button" class="ttt-back-btn ttt-icon-label-btn" id="ttt-staff-load" title="Tải lại danh sách nhân viên" aria-label="Tải lại danh sách nhân viên">' + ICONS.refresh + '<span>Tải lại danh sách nhân viên</span></button>' +
        '<div id="ttt-staff-result" hidden>' +
          '<div class="ttt-summary" id="ttt-staff-summary"></div>' +
          '<div class="ttt-module-title ttt-staff-step">Check chọn từng người hoặc Check all</div>' +
          '<div class="ttt-tools">' +
            '<span class="ttt-dropdown-wrap ttt-search-wrap">' +
              '<span class="ttt-search-icon" aria-hidden="true">' + ICONS.search + '</span>' +
              '<input type="search" id="ttt-staff-search" placeholder="Tìm tên nhân viên (gợi ý)" aria-label="Tìm tên nhân viên, có gợi ý" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="ttt-staff-dropdown" autocomplete="off">' +
              '<div class="ttt-ingredient-dropdown" id="ttt-staff-dropdown" role="listbox" aria-label="Gợi ý nhân viên" hidden></div>' +
            "</span>" +
            '<select id="ttt-staff-active" aria-label="Lọc trạng thái nhân viên">' +
              '<option value="all" selected>Tất cả</option>' +
              '<option value="active">Chỉ active</option>' +
            "</select>" +
          "</div>" +
          '<div class="ttt-select-bar">' +
            '<label class="ttt-check-all">' + ICONS.check + '<input type="checkbox" id="ttt-staff-check-all"> Check all</label>' +
            '<button type="button" class="ttt-icon-label-btn" id="ttt-staff-uncheck-all" title="Bỏ chọn tất cả" aria-label="Bỏ chọn tất cả">' + ICONS.x + '<span>Bỏ chọn</span></button>' +
            '<span id="ttt-staff-selected-info"></span>' +
          "</div>" +
          '<div class="ttt-table-wrap ttt-pair-table-wrap" id="ttt-pair-table-wrap"><table class="ttt-table">' +
            "<thead><tr><th>Chọn</th><th>Nhân viên</th><th>Chức danh / Chức vụ</th><th>Enabled</th></tr></thead>" +
            '<tbody id="ttt-staff-tbody"></tbody></table></div>' +
          '<div class="ttt-pager">' +
            '<button type="button" id="ttt-staff-prev">‹ Trước</button>' +
            '<span id="ttt-staff-page-info"></span>' +
            '<button type="button" id="ttt-staff-next">Sau ›</button>' +
          "</div>" +
          '<div class="ttt-bulk" id="ttt-staff-reset-box">' +
            '<div class="ttt-bulk-title">Reset mật khẩu các người đã chọn</div>' +
            '<div class="ttt-bulk-preview" id="ttt-staff-preview"></div>' +
            '<div class="ttt-bulk-actions">' +
              '<button type="button" class="ttt-icon-label-btn" id="ttt-staff-start" disabled>' + ICONS.key + '<span>Reset mật khẩu</span></button>' +
              '<button type="button" class="ttt-icon-label-btn" id="ttt-staff-stop" title="Dừng reset" aria-label="Dừng reset" hidden>' + ICONS.stop + '<span>Dừng</span></button>' +
            "</div>" +
            '<div class="ttt-bulk-log" id="ttt-staff-log"></div>' +
          "</div>" +
        "</div>" +
      "</div>";

    panel.innerHTML =
      '<div class="ttt-head">' +
        (logoUrl ? '<img class="ttt-logo" src="' + esc(logoUrl) +
          '" width="40" height="40" alt="Logo His L3 - VDH Tool">' : "") +
        '<div class="ttt-head-text"><div class="ttt-title">His L3 - VDH Tool 0.51</div>' +
        '<div class="ttt-unit" id="ttt-unit">Đang đọc tên đơn vị…</div>' +
        '<div class="ttt-screen" id="ttt-screen">' + esc(screenLabel(pageKind)) + "</div></div>" +
        '<span class="ttt-head-actions">' +
          '<button type="button" class="ttt-theme-btn" id="ttt-theme-toggle" aria-label="Chế độ sáng, bấm để chuyển sang tối" title="Chuyển sáng/tối"></button>' +
          '<button type="button" class="ttt-icon-btn ttt-close-btn" id="ttt-close" aria-label="Tắt sidepanel" title="Tắt sidepanel — bấm icon addon để mở lại">' + ICONS.x + '</button>' +
        "</span>" +
      "</div>" +
      '<div class="ttt-body" id="ttt-body">' +
        '<div class="ttt-update" id="ttt-update" hidden>' +
          '<button type="button" class="ttt-update-toggle" id="ttt-update-toggle" aria-expanded="false">' +
            ICONS.download + '<span id="ttt-update-status"></span>' +
            '<span class="ttt-module-chevron" aria-hidden="true">' + ICONS.chevron + "</span></button>" +
          '<div class="ttt-update-details" id="ttt-update-details" hidden>' +
            '<div class="ttt-update-notes" id="ttt-update-notes" hidden></div>' +
            '<a class="ttt-update-download" id="ttt-update-download" href="#" ' +
              'target="_blank" rel="noopener noreferrer" hidden>' + ICONS.download +
              "<span>Tải về</span></a>" +
          "</div>" +
        "</div>" +
        // Quy tắc hàng nút module: thêm module/chức năng mới thì thêm nút
        // kế bên trong .ttt-module-bar (cùng hàng, CSS tự chia đều theo số
        // nút, tối đa 4 nút/hàng rồi xuống hàng) và menu xổ bên dưới hàng.
        '<nav class="ttt-modules" aria-label="Nhóm chức năng His L3 - VDH Tool">' +
          '<div class="ttt-module-bar">' +
            '<button type="button" class="ttt-module-group-btn" data-module-group="staff" aria-expanded="' + (isStaff ? "true" : "false") + '" aria-controls="ttt-module-menu-staff"><span>Nhân viên</span><span class="ttt-module-chevron" aria-hidden="true">' + ICONS.chevron + "</span></button>" +
            '<button type="button" class="ttt-module-group-btn" data-module-group="drug" aria-expanded="' + (isStaff ? "false" : "true") + '" aria-controls="ttt-module-menu-drug"><span>Dược</span><span class="ttt-module-chevron" aria-hidden="true">' + ICONS.chevron + "</span></button>" +
          "</div>" +
          '<div class="ttt-module-menu" id="ttt-module-menu-staff"' + (isStaff ? "" : " hidden") + ">" +
            staffModuleBtn +
          "</div>" +
          '<div class="ttt-module-menu" id="ttt-module-menu-drug"' + (isStaff ? " hidden" : "") + ">" +
            interactionModuleBtn +
          "</div>" +
        "</nav>" +
        staffSection +
        '<div id="ttt-drug-section"' + (isStaff ? " hidden" : "") + ">" +
        '<div class="ttt-module-title">Dược — Tương tác thuốc</div>' +
        '<div class="ttt-module-subtitle">Theo Quyết định 5948/QĐ-BYT ngày 30/12/2021</div>' +
        '<div class="ttt-progress-line" id="ttt-progress-line" role="status" aria-live="polite"></div>' +
        '<div class="ttt-drug-actions">' +
          '<button type="button" class="ttt-main-btn ttt-icon-label-btn" id="ttt-run">' + ICONS.refresh + '<span>Lấy DM</span></button>' +
          '<button type="button" class="ttt-main-btn ttt-icon-label-btn" id="ttt-add" disabled>' + ICONS.plus + '<span>Thêm tương tác</span></button>' +
          '<button type="button" class="ttt-stop-btn ttt-icon-label-btn" id="ttt-pause" disabled>' + ICONS.pause + '<span>Tạm dừng</span></button>' +
        "</div>" +
        '<div id="ttt-result" hidden>' +
          '<div class="ttt-summary" id="ttt-summary"></div>' +
          '<div class="ttt-group-checks" id="ttt-group-checks">' +
            '<span class="ttt-dropdown-wrap ttt-search-wrap ttt-drug-search-wrap">' +
              '<span class="ttt-search-icon" aria-hidden="true">' + ICONS.search + '</span>' +
              '<input type="search" id="ttt-drug-search" placeholder="Tìm theo hoạt chất, tên thuốc, mã VT" aria-label="Tìm theo hoạt chất, tên thuốc, mã VT" autocomplete="off">' +
            "</span>" +
          "</div>" +
          '<div class="ttt-table-wrap ttt-pair-table-wrap" id="ttt-pair-table-wrap"><table class="ttt-table">' +
            '<thead><tr><th class="ttt-pair-check-cell"><label class="ttt-pair-check-all"><input type="checkbox" id="ttt-pair-check-all" aria-label="Check all cặp đang hiện"> Check all</label></th><th>Cặp BYT</th><th>Thuốc 1</th><th>Thuốc 2</th><th>Mức</th></tr></thead>' +
            '<tbody id="ttt-tbody"></tbody></table></div>' +
          '<div class="ttt-page-info" id="ttt-page-info"></div>' +
          '<div class="ttt-bulk-log" id="ttt-bulk-log"></div>' +
          '<div class="ttt-diagnostics-frame" id="ttt-drug-form-frame" hidden>' +
            '<button type="button" class="ttt-diagnostics-copy" id="ttt-drug-form-copy" title="Sao chép chẩn đoán form Tương tác thuốc" aria-label="Sao chép chẩn đoán form Tương tác thuốc" disabled>' + ICONS.copy + '</button>' +
            '<pre class="ttt-diagnostics" id="ttt-drug-form-diagnostics"></pre>' +
          "</div>" +
        "</div>" +
        "</div>" +
        // Khung Bắt API cố định cuối panel, luôn hiện mặc định: mọi thao
        // tác Nhân viên/Dược tự bắt API nền. Icon copy nằm trong từng ô
        // chẩn đoán (form Tương tác thuốc và Bắt API), mặc định ẩn, rê
        // chuột vào ô hoặc focus bàn phím mới hiện; không icon cạnh chữ
        // Bắt API.
        '<section class="ttt-api-capture" id="ttt-api-capture" aria-label="Bắt API">' +
          '<div class="ttt-api-capture-head"><span class="ttt-api-capture-title">Bắt API</span></div>' +
          '<div class="ttt-diagnostics-frame ttt-api-capture-frame" id="ttt-api-capture-frame">' +
            '<button type="button" class="ttt-diagnostics-copy" id="ttt-api-capture-copy" title="Sao chép chẩn đoán Bắt API" aria-label="Sao chép chẩn đoán Bắt API" disabled>' + ICONS.copy + '</button>' +
            '<pre class="ttt-diagnostics" id="ttt-api-capture-diagnostics"></pre>' +
          "</div>" +
        "</section>" +
      "</div>";
    document.body.appendChild(panel);
    els = {
      panel,
      unit: panel.querySelector("#ttt-unit"),
      screen: panel.querySelector("#ttt-screen"),
      body: panel.querySelector("#ttt-body"),
      run: panel.querySelector("#ttt-run"),
      add: panel.querySelector("#ttt-add"),
      pause: panel.querySelector("#ttt-pause"),
      progressLine: panel.querySelector("#ttt-progress-line"),
      result: panel.querySelector("#ttt-result"),
      summary: panel.querySelector("#ttt-summary"),
      groupChecks: panel.querySelector("#ttt-group-checks"),
      pairCheckAll: panel.querySelector("#ttt-pair-check-all"),
      drugSearch: panel.querySelector("#ttt-drug-search"),
      tbody: panel.querySelector("#ttt-tbody"),
      pageInfo: panel.querySelector("#ttt-page-info"),
      pairTableWrap: panel.querySelector("#ttt-pair-table-wrap"),
      bulkLog: panel.querySelector("#ttt-bulk-log"),
      drugFormFrame: panel.querySelector("#ttt-drug-form-frame"),
      drugFormDiagnostics: panel.querySelector("#ttt-drug-form-diagnostics"),
      drugFormCopy: panel.querySelector("#ttt-drug-form-copy"),
      updateBox: panel.querySelector("#ttt-update"),
      updateToggle: panel.querySelector("#ttt-update-toggle"),
      updateDetails: panel.querySelector("#ttt-update-details"),
      updateStatus: panel.querySelector("#ttt-update-status"),
      updateNotes: panel.querySelector("#ttt-update-notes"),
      updateDownload: panel.querySelector("#ttt-update-download"),
      themeToggle: panel.querySelector("#ttt-theme-toggle"),
      staffLoad: panel.querySelector("#ttt-staff-load"),
      interactionReload: panel.querySelector("#ttt-interaction-reload"),
      apiCaptureCopy: panel.querySelector("#ttt-api-capture-copy"),
      apiCaptureFrame: panel.querySelector("#ttt-api-capture-frame"),
      apiCaptureDiagnostics: panel.querySelector("#ttt-api-capture-diagnostics"),
      staffMessage: panel.querySelector("#ttt-staff-message"),
      staffResult: panel.querySelector("#ttt-staff-result"),
      staffSummary: panel.querySelector("#ttt-staff-summary"),
      staffSearch: panel.querySelector("#ttt-staff-search"),
      staffDropdown: panel.querySelector("#ttt-staff-dropdown"),
      staffActive: panel.querySelector("#ttt-staff-active"),
      staffCheckAll: panel.querySelector("#ttt-staff-check-all"),
      staffUncheckAll: panel.querySelector("#ttt-staff-uncheck-all"),
      staffSelectedInfo: panel.querySelector("#ttt-staff-selected-info"),
      staffTbody: panel.querySelector("#ttt-staff-tbody"),
      staffPrev: panel.querySelector("#ttt-staff-prev"),
      staffNext: panel.querySelector("#ttt-staff-next"),
      staffPageInfo: panel.querySelector("#ttt-staff-page-info"),
      staffPreview: panel.querySelector("#ttt-staff-preview"),
      staffStart: panel.querySelector("#ttt-staff-start"),
      staffStop: panel.querySelector("#ttt-staff-stop"),
      staffLog: panel.querySelector("#ttt-staff-log"),
    };
    panel.querySelector("#ttt-close").addEventListener("click", () => {
      // Tắt hẳn sidepanel và ghi nhớ; bấm icon addon để mở lại.
      setPanelVisible(false);
    });
    panel.classList.toggle("ttt-hidden", !state.panelVisible);
    els.themeToggle.addEventListener("click", () => {
      state.themeChosen = true;
      applyTheme(state.theme === "dark" ? "light" : "dark", true);
    });
    applyTheme(state.theme, false);
    initTheme().catch(() => {});
    panel.querySelectorAll("[data-module-group]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const open = btn.getAttribute("aria-expanded") !== "true";
        // Hai nút cùng hàng: bấm nút nào chỉ xổ chức năng module đó
        // bên dưới, module còn lại đóng để trạng thái rõ ràng.
        panel.querySelectorAll("[data-module-group]").forEach((other) => {
          const otherMenu = panel.querySelector(
            "#" + other.getAttribute("aria-controls"));
          const otherOpen = other === btn && open;
          other.setAttribute("aria-expanded", otherOpen ? "true" : "false");
          if (otherMenu) otherMenu.hidden = !otherOpen;
        });
      });
    });
    els.updateToggle.addEventListener("click", () => {
      const open = els.updateToggle.getAttribute("aria-expanded") !== "true";
      els.updateToggle.setAttribute("aria-expanded", open ? "true" : "false");
      els.updateDetails.hidden = !open;
    });
    els.run.addEventListener("click", () => { handleRunButton().catch(() => {}); });
    els.add.addEventListener("click", () => { bulkAdd().catch(() => {}); });
    els.pause.addEventListener("click", togglePause);
    els.pairCheckAll.addEventListener("change", () => {
      // Check all áp dụng tập cặp đang hiện theo tìm kiếm; lựa chọn cũ
      // ngoài tập hiện tại được giữ nguyên cả khi check lẫn bỏ check.
      state.selectedPairKeys = applyPairCheckAll(
        state.selectedPairKeys, state.pairFiltered,
        els.pairCheckAll.checked);
      refreshBulkPreview();
    });
    els.drugSearch.addEventListener("input", () => {
      // Gõ thì lưới thu gọn còn cặp khớp; xóa từ khóa hiện lại tất cả.
      // Lựa chọn đã check được giữ nguyên.
      state.pairRenderLimit = 100;
      if (els.pairTableWrap) els.pairTableWrap.scrollTop = 0;
      refreshBulkPreview();
    });
    els.tbody.addEventListener("change", (e) => {
      const box = e.target.closest("[data-pair-select]");
      if (!box) return;
      if (box.checked) state.selectedPairKeys.add(box.dataset.pairSelect);
      else state.selectedPairKeys.delete(box.dataset.pairSelect);
      refreshBulkPreview();
    });
    els.pairTableWrap.addEventListener("scroll", () => {
      // Cuộn ảo từng đợt 100 dòng: lưới 4.576 cặp vẫn mượt, không dựng
      // toàn bộ DOM một lúc và không thêm nút phân trang.
      const wrap = els.pairTableWrap;
      if (wrap.scrollTop + wrap.clientHeight >= wrap.scrollHeight - 240 &&
          state.pairRenderLimit < state.pairFiltered.length) {
        state.pairRenderLimit += 100;
        renderPreviewTable();
      }
    });
    const interactionBtn = panel.querySelector("#ttt-module-interaction");
    if (interactionBtn) interactionBtn.addEventListener("click", () => {
      // Đang ở DM - Tương tác thuốc mà chưa tự Load (panel từng tắt):
      // bấm module là tự Load DM luôn; đã Load rồi chỉ đưa focus về nút
      // Lấy DM để tải lại khi cần, không Load lại oan.
      if (pageKind === "interaction" && !state.drugAutoLoadStarted) {
        autoLoadInteractionOnce().catch(() => {});
      } else {
        els.run.focus();
      }
    });
    const staffBtn = panel.querySelector("#ttt-module-staff");
    if (staffBtn) staffBtn.addEventListener("click", () => {
      if (state.staffLoaded) els.staffSearch.focus();
      else els.staffLoad.focus();
    });
    const staffOpenBtn = panel.querySelector("#ttt-module-staff-open");
    if (staffOpenBtn) staffOpenBtn.addEventListener("click", async () => {
      // Tự vào DM - Nhân viên bằng route chuẩn ngay trong tab hiện tại.
      setPanelVisible(true);
      try {
        if (storageArea) await setStaffAutoRunAsync(storageArea);
      } catch (_) { /* vẫn chuyển trang */ }
      window.location.assign(routeUrl(window.location.origin, "staff"));
    });
    const interactionOpenBtn =
      panel.querySelector("#ttt-module-interaction-open");
    if (interactionOpenBtn) interactionOpenBtn.addEventListener("click", async () => {
      // Bấm qua module Tương tác thuốc: xóa cờ quay về cũ (nếu còn) để
      // trang đích tự Load DM một lần, không cần nhấn Lấy DM.
      setPanelVisible(true);
      try {
        if (storageArea) await clearInteractionReturnAsync(storageArea);
      } catch (_) { /* vẫn chuyển trang */ }
      window.location.assign(routeUrl(window.location.origin, "interaction"));
    });
    if (els.interactionReload) {
      els.interactionReload.addEventListener("click", () => {
        // icon reload cạnh nút Tương tác thuốc: bấm là reload trang HIS
        // hiện tại, không đổi route và không tự thêm/xóa dữ liệu.
        window.location.reload();
      });
    }
    els.staffLoad.addEventListener("click", () => loadStaffList({ manual: true })
      .catch((err) => setStaffMessage(
        err && err.message ? err.message : String(err), true)));
    els.drugFormCopy.addEventListener("click", () =>
      copyDrugFormDiagnostics().catch(() => {}));
    els.apiCaptureCopy.addEventListener("click", () =>
      copyApiCaptureDiagnostics().catch(() => {}));
    renderApiCaptureDiagnostics();
    setupStaffDropdown();
    els.staffActive.addEventListener("change", applyStaffFilter);
    els.staffTbody.addEventListener("change", (e) => {
      const box = e.target.closest("[data-staff-select]");
      if (!box) return;
      if (box.checked) state.staffSelectedKeys.add(box.dataset.staffSelect);
      else state.staffSelectedKeys.delete(box.dataset.staffSelect);
      updateStaffSelectionUi();
      refreshResetPreview();
    });
    els.staffCheckAll.addEventListener("change", () => {
      if (els.staffCheckAll.checked) {
        // Check all theo bộ lọc, trừ tài khoản quản trị phải tick riêng.
        state.staffSelectedKeys = checkAllStaff(
          state.staffFiltered, state.staffSelectedKeys);
      } else {
        for (const e of state.staffFiltered) {
          state.staffSelectedKeys.delete(e.key);
        }
      }
      renderStaffTable();
      refreshResetPreview();
    });
    els.staffUncheckAll.addEventListener("click", () => {
      state.staffSelectedKeys.clear();
      renderStaffTable();
      refreshResetPreview();
    });
    els.staffPrev.addEventListener("click", () => {
      state.staffPage--; renderStaffTable();
    });
    els.staffNext.addEventListener("click", () => {
      state.staffPage++; renderStaffTable();
    });
    els.staffStart.addEventListener("click", () => { resetStaff().catch(() => {}); });
    els.staffStop.addEventListener("click", () => {
      state.staffCancel = true;
    });
  }

  // ---------- Kiểm tra phiên bản mới trên Git ----------
  function renderUpdate(result) {
    // Khối phiên bản tự ẩn: chỉ hiện thông báo khi thật sự có bản mới.
    // Chưa kiểm tra được hoặc đang bản mới nhất thì ẩn hoàn toàn, không
    // hiện nút kiểm tra/tải thường trực chiếm sidepanel.
    if (!result || result.status !== "update") {
      els.updateBox.hidden = true;
      els.updateDetails.hidden = true;
      els.updateToggle.setAttribute("aria-expanded", "false");
      return;
    }
    els.updateBox.hidden = false;
    els.updateStatus.textContent = "Có phiên bản mới " + result.latestVersion;
    const notes = [
      "Bản đang dùng: " + result.currentVersion +
        (result.releasedAt ? " · phát hành " + result.releasedAt : ""),
      result.notes,
      result.sha256 ? "SHA-256: " + result.sha256 : "",
    ].filter(Boolean).join("\n");
    els.updateNotes.textContent = notes;
    els.updateNotes.hidden = !notes;
    if (result.zipUrl) {
      els.updateDownload.href = result.zipUrl;
      els.updateDownload.innerHTML = ICONS.download +
        "<span>Tải về " + esc(result.latestVersion) + "</span>";
      els.updateDownload.hidden = false;
    } else {
      els.updateDownload.hidden = true;
    }
  }

  async function refreshUpdate(force) {
    // Repo phát hành chưa tạo: không tự fetch version.json (404 ghi lỗi
    // đỏ). Bật UPDATE_CHECK_ENABLED trong update.js khi repo sẵn sàng.
    if (typeof UPDATE_CHECK_ENABLED !== "undefined" &&
        !UPDATE_CHECK_ENABLED) {
      if (els.updateBox) els.updateBox.hidden = true;
      return;
    }
    try {
      renderUpdate(await updateChecker.check(force));
    } catch (_) {
      els.updateBox.hidden = true;
    }
  }

  // Tiến trình Dược chỉ hiện MỘT dòng thông báo duy nhất, cập nhật tại
  // chỗ: "Load DM (✓) — Đang gán tương tác — Thành công x/tổng, Lỗi
  // y/tổng". Tổng số là số cặp đã check sẽ thêm. Lỗi cần hành động cũng
  // hiện trong chính dòng này; nhật ký chỉ giữ lỗi ngắn từng cặp.
  function drugProgressTotal() {
    if (state.bulkRunning || state.drugPhase === "done" ||
        state.drugPhase === "stopped") return state.addTotal || 0;
    const plan = state.bulkPlan;
    return plan && plan.toAdd ? plan.toAdd.length : 0;
  }
  function renderDrugProgress() {
    if (!els.progressLine) return "";
    const text = drugProgressLine({
      phase: state.paused && state.bulkRunning ? "paused" : state.drugPhase,
      loadDone: state.loadDone,
      total: drugProgressTotal(),
      success: state.addSuccess,
      failed: state.addFailed,
    });
    els.progressLine.textContent = text;
    els.progressLine.className = "ttt-progress-line";
    return text;
  }
  function setMessage(text, isError) {
    if (!text) { renderDrugProgress(); return; }
    if (!els.progressLine) return;
    els.progressLine.textContent = text;
    els.progressLine.className = "ttt-progress-line" +
      (isError ? " ttt-error" : "");
  }
  function setProgress() {
    // Đang Load DM: vẫn chỉ một dòng thông báo, không thanh/dòng phụ.
    if (state.drugPhase !== "adding") state.drugPhase = "loading";
    renderDrugProgress();
  }
  // Giữ dòng thông báo xuyên điều hướng cùng một tab qua service worker.
  function renderWorkflow(step, detail) {
    state.workflow = { step: step || "load", detail: detail || "" };
    if (detail && /^(Đang Load DM|Load DM)/.test(detail)) {
      if (els.progressLine) {
        els.progressLine.textContent = detail;
        els.progressLine.className = "ttt-progress-line";
      }
    } else {
      renderDrugProgress();
    }
  }
  async function setWorkflow(step) {
    const detail = renderDrugProgress();
    state.workflow = { step: step || "load", detail };
    if (storageArea) await saveWorkflowAsync(storageArea, state.workflow);
  }

  // Khu Dược chỉ có 3 nút thao tác: Lấy DM (xong hiện ✓), Thêm tương tác,
  // Tạm dừng/Tiếp tục. Trạng thái nút luôn phản ánh đúng bước đang chạy.
  function updateDrugActionButtons() {
    if (!els.run || !els.add || !els.pause) return;
    els.run.innerHTML = ICONS.refresh + "<span>Lấy DM" +
      (state.loadDone ? " ✓" : "") + "</span>";
    els.run.setAttribute("aria-label", state.loadDone
      ? "Lấy DM thành công, bấm để lấy lại danh mục" : "Lấy DM");
    els.run.disabled = state.running || state.bulkRunning;
    const plan = state.bulkPlan;
    const toAdd = plan && plan.toAdd ? plan.toAdd.length : 0;
    els.add.innerHTML = ICONS.plus + "<span>Thêm tương tác" +
      (toAdd ? " (" + toAdd.toLocaleString("vi-VN") + " cặp)" : "") + "</span>";
    els.add.disabled = pageKind !== "interaction" || !state.loadDone ||
      !toAdd || state.running || state.bulkRunning;
    els.add.title = pageKind !== "interaction"
      ? "Thêm tương tác chạy ở DM - Tương tác thuốc"
      : (!state.loadDone ? "Chưa Load DM xong"
        : (!toAdd ? "Check cặp trong lưới trước" : "Thêm các cặp đã check"));
    els.pause.innerHTML = (state.paused ? ICONS.play : ICONS.pause) +
      "<span>" + (state.paused ? "Tiếp tục" : "Tạm dừng") + "</span>";
    els.pause.disabled = !(state.running || state.bulkRunning);
    els.pause.setAttribute("aria-pressed", state.paused ? "true" : "false");
  }
  function togglePause() {
    if (!(state.running || state.bulkRunning)) return;
    state.paused = !state.paused;
    renderDrugProgress();
    updateDrugActionButtons();
  }
  async function waitWhilePaused() {
    while (state.paused) await sleep(300);
  }

  // Vào DM - Tương tác thuốc qua Menu HIS/module: tự Load DM đúng một
  // lần cho lượt vào trang này, không cần nhấn Lấy DM. Lượt quay về từ
  // DM - Dược - Vật tư sau khi đã Load (cờ interactionReturn) và lượt
  // panel đang tắt thì không tự chạy; mở panel lại mới tự Load. Nút
  // Lấy DM vẫn giữ để tải lại thủ công khi cần.
  async function autoLoadInteractionOnce() {
    if (pageKind !== "interaction" || state.drugAutoLoadStarted ||
        state.drugInteractionReturn || state.pendingAddQueue ||
        !state.drugPageRecognized ||
        !state.panelVisible || state.running || state.bulkRunning) {
      return false;
    }
    state.drugAutoLoadStarted = true;
    await handleRunButton();
    return true;
  }

  // Sau reload vì nút Thêm ẩn/disabled: tiếp tục hàng chờ đã xác nhận,
  // không tự Load DM đè lựa chọn; không có hàng chờ mới tự Load DM.
  async function resumePendingAddQueueOrAutoLoad() {
    if (state.pendingAddQueue && pageKind === "interaction" &&
        state.drugPageRecognized && state.panelVisible &&
        !state.running && !state.bulkRunning) {
      if (!state.loadDone) {
        const restored = await restoreSavedResult();
        if (!restored) {
          state.pendingAddQueue = null;
          if (storageArea) await clearAddQueueAsync(storageArea);
          return autoLoadInteractionOnce();
        }
      }
      const queue = state.pendingAddQueue;
      state.pendingAddQueue = null;
      state.drugAutoLoadStarted = true;
      await bulkAdd({ resumeQueue: queue });
      return true;
    }
    return autoLoadInteractionOnce();
  }

  // Ở DM - Tương tác thuốc: một tab duy nhất, thử API tại chỗ trước.
  async function handleRunButton() {
    if (state.running || state.bulkRunning) return;
    if (pageKind === "interaction") state.drugAutoLoadStarted = true;
    if (pageKind === "interaction") {
      state.drugPhase = "loading";
      state.addTotal = 0; state.addSuccess = 0; state.addFailed = 0;
      await setWorkflow("load");
      const done = await run({ apiOnly: true });
      if (done) return;
      // Chưa bắt được endpoint ở màn hình này: chuyển hướng CÙNG tab sang
      // DM - Dược - Vật tư để bắt API/đọc bảng, xong tự quay về cùng tab.
      if (storageArea) await setAutoRunAsync(storageArea);
      state.drugPhase = "loading";
      await setWorkflow("load");
      setMessage("Danh mục tại màn hình này chưa đủ (autocomplete tìm thuốc " +
        "không phải danh mục). Đang chuyển cùng tab sang DM - Dược - Vật tư " +
        "lấy đủ danh mục rồi tự quay về…");
      window.location.assign(routeUrl(window.location.origin, "catalog"));
      return;
    }
    run().catch(() => {});
  }

  function showResult() {
    if (pageKind === "staff") return;
    renderSummary();
    els.result.hidden = false;
    renderGroupChecks();
    refreshBulkPreview();
  }

  // Xem lại kết quả gán gần nhất trong phiên mà không lấy lại danh mục.
  async function restoreSavedResult() {
    if (!storageArea) return false;
    const saved = await loadResultAsync(storageArea, BYT_PAIRS);
    if (!saved || !saved.summary) return false;
    if ((saved.catalogCount || 0) <= 20 &&
        !(saved.pairRows && saved.pairRows.length)) return false;
    state.unitName = saved.unitName || state.unitName;
    state.takenAt = saved.takenAt;
    state.catalogCount = saved.catalogCount;
    state.duplicates = saved.duplicates;
    state.summary = saved.summary;
    state.review = saved.review;
    state.pairRows = saved.pairRows;
    state.loadDone = true;
    state.drugPhase = "loaded";
    seedLayVatTuCacheFromPairs();
    if (state.pendingAddQueue) {
      const validKeys = new Set(state.pairRows.map((r) => pairRowKey(r)));
      state.selectedPairKeys = new Set(
        (state.pendingAddQueue.selectedKeys || [])
          .filter((k) => validKeys.has(k)));
      state.addTotal = state.pendingAddQueue.total || 0;
      state.addSuccess = state.pendingAddQueue.success || 0;
      state.addFailed = state.pendingAddQueue.failed || 0;
    }
    if (state.unitName) els.unit.textContent = state.unitName;
    showResult();
    return true;
  }

  async function run(options) {
    const apiOnly = !!(options && options.apiOnly);
    if (state.running) return false;
    if (!apiOnly && !isCatalogPage()) {
      setMessage("Chưa vào được trang DM - Dược - Vật tư. Tài khoản cần được " +
        "cấp quyền xem danh mục này, rồi mở lại trang và thử lại.", true);
      return false;
    }
    state.running = true;
    state.cancel = false;
    state.paused = false;
    state.loadDone = false;
    state.bulkPlan = null;
    state.selectedPairKeys = new Set();
    state.pairRenderLimit = 100;
    if (els.drugSearch) els.drugSearch.value = "";
    state.drugPhase = "loading";
    state.addTotal = 0; state.addSuccess = 0; state.addFailed = 0;
    els.result.hidden = true;
    if (els.bulkLog) els.bulkLog.innerHTML = "";
    updateDrugActionButtons();
    renderDrugProgress();
    try {
      state.unitName = readUnitName() || state.unitName;
      els.unit.textContent = state.unitName || "Chưa đọc được tên đơn vị";
      const scraped = await scrapeCatalog({ apiOnly });
      if (!scraped) return false;
      if (scraped.stopped) {
        setMessage("Đã dừng. Danh mục lấy chưa đủ nên chưa gán tương tác.", true);
        return false;
      }
      const catalogCheck = validateCatalogRows(scraped.rows);
      if (!catalogCheck.ok) {
        if (apiOnly) return false;
        throw new Error("Dữ liệu lấy được không phải DM - Dược - Vật tư: " +
          catalogCheck.reason + ". Chưa Load DM.");
      }
      if (!scraped.rows.length) {
        throw new Error(scraped.error ||
          "Chưa tải được dòng danh mục nào. Lần đầu có thể cần tải lại trang HIS để addon bắt API grid, rồi bấm lại.");
      }
      if (scraped.partial) {
        // Danh mục chưa đủ records: không gán, không hiện Lấy DM ✓.
        state.loadDone = false;
        state.drugPhase = "idle";
        setMessage("Load DM chưa đủ: mới lấy " +
          scraped.rows.length.toLocaleString("vi-VN") + " dòng" +
          (scraped.totalRows ? "/" +
            scraped.totalRows.toLocaleString("vi-VN") + " records" : "") +
          (scraped.error ? " (" + scraped.error + ")" : "") +
          ". Chưa gán tương tác; bấm Lấy DM lại để addon lấy đủ danh mục.", true);
        return false;
      }
      state.catalogPartial = "";
      state.catalog = scraped.rows;
      state.catalogCount = scraped.rows.length;
      state.duplicates = scraped.duplicates;
      renderDrugProgress();
      await sleep(30);
      const matchResult = buildMatches(BYT_PAIRS, state.catalog);
      state.pairRows = matchResult.pairRows;
      state.review = buildReview(BYT_PAIRS, matchResult);
      state.summary = summarize(matchResult, state.review);
      state.takenAt = new Date();
      seedLayVatTuCacheFromPairs();
      showResult();
      const saved = storageArea
        ? await saveResultDetailedAsync(storageArea, state)
        : { ok: false, pairCount: state.pairRows.length, chars: 0, chunks: 0,
            error: "không gửi được yêu cầu lưu trữ tới service worker" };
      if (!saved.ok) {
        state.drugPhase = "idle";
        await setWorkflow("load");
        setMessage((state.catalogPartial ? state.catalogPartial + " " : "") +
          "Đã gán xong nhưng chưa lưu được kết quả (" +
          saved.pairCount.toLocaleString("vi-VN") + " cặp, " +
          saved.chars.toLocaleString("vi-VN") + " ký tự, " + saved.chunks +
          " mảnh): " + saved.error +
          ". Bấm Lấy DM lại; nếu vẫn lỗi, chụp màn hình gửi lại.", true);
        return false;
      }
      state.loadDone = true;
      state.drugPhase = "loaded";
      showResult();
      if (state.catalogPartial) bulkLogLine(state.catalogPartial);
      await setWorkflow("add");
      if (pageKind === "catalog") {
        // Đã Load xong mới quay về Tương tác thuốc: đặt cờ một lần để
        // trang đích giữ kết quả vừa gán, không tự Load lại thành vòng lặp.
        if (storageArea) await setInteractionReturnAsync(storageArea);
        await sleep(500);
        window.location.assign(routeUrl(window.location.origin, "interaction"));
        return true;
      }
      renderDrugProgress();
      return true;
    } catch (e) {
      state.drugPhase = "idle";
      setMessage(e && e.message ? e.message : String(e), true);
      return false;
    } finally {
      state.running = false;
      state.paused = false;
      updateDrugActionButtons();
    }
  }

  function renderSummary() {
    const s = state.summary;
    const fmt = (n) => n.toLocaleString("vi-VN");
    const when = state.takenAt.toLocaleString("vi-VN");
    els.summary.innerHTML =
      "<div><b>" + esc(state.unitName || "Đơn vị") + "</b> — lấy lúc " + esc(when) + "</div>" +
      "<div>Danh mục: <b>" + fmt(state.catalogCount || state.catalog.length) + "</b> dòng/mã VT" +
      (state.duplicates ? " (bỏ " + fmt(state.duplicates) + " dòng trùng mã VT)" : "") + "</div>" +
      "<div>Cặp BYT đủ 2 phía: <b>" + fmt(s.capBytDu) + "/633</b> · chỉ 1 phía: " +
      fmt(s.capBytMotPhia) + " · không có: " + fmt(s.capBytKhongCo) + "</div>" +
      "<div>Cặp mã VT đã gán: <b>" + fmt(s.tongCapMaVt) + "</b> (" +
      fmt(s.capChongChiDinh) + " chống chỉ định, " + fmt(s.capCoDieuKien) +
      " có điều kiện), liên quan " + fmt(s.soMaVtLienQuan) + " mã VT</div>" +
      "<div>Dòng cần rà tay: <b>" + fmt(s.soRaTay) + "</b></div>";
  }

  // Lưới cặp tương tác: Load DM xong hiện ngay tất cả cặp đã gán,
  // cuộn ảo từng đợt 100 dòng cho mượt với vài nghìn cặp. Ô tìm kiếm một
  // ô duy nhất: gõ thì lưới thu gọn còn cặp khớp hoạt chất/tên thuốc/
  // mã VT (không dấu), xóa từ khóa hiện lại tất cả. Check all ở tiêu đề
  // lưới áp dụng tập đang hiện theo tìm kiếm, check lẻ từng dòng cặp;
  // lựa chọn được giữ khi đổi/xóa từ khóa và khi cuộn lưới.
  function filteredPairRows() {
    return filterPairRows(state.pairRows,
      { query: els.drugSearch ? els.drugSearch.value : "" });
  }
  function updatePairCheckAll() {
    if (!els.pairCheckAll) return;
    const checkState = pairCheckAllState(
      state.selectedPairKeys, state.pairFiltered);
    els.pairCheckAll.checked = checkState === "all";
    els.pairCheckAll.indeterminate = checkState === "partial";
    els.pairCheckAll.disabled = state.bulkRunning ||
      !state.pairFiltered.length;
  }
  function renderGroupChecks() {
    updatePairCheckAll();
  }
  function selectedGroupRows() {
    return selectedPairRows(state.pairRows, state.selectedPairKeys);
  }
  function renderPreviewTable() {
    state.pairFiltered = filteredPairRows();
    const rows = state.pairFiltered.slice(0, state.pairRenderLimit);
    els.tbody.innerHTML = rows.map((r) => {
      const conditional = r.muc.includes("có điều kiện");
      const key = pairRowKey(r);
      return "<tr>" +
        '<td class="ttt-pair-check-cell"><input type="checkbox" data-pair-select="' +
          esc(key) + '"' +
          (state.selectedPairKeys.has(key) ? " checked" : "") +
          (state.bulkRunning ? " disabled" : "") +
          ' aria-label="Check cặp BYT ' + esc(r.sttByt) + " " +
          esc(r.tenThuoc1) + " và " + esc(r.tenThuoc2) + '"></td>' +
        "<td>" + esc(r.sttByt) + "</td>" +
        "<td><b>" + esc(r.tenThuoc1) + "</b><br><span class='ttt-sub'>Mã VT " +
          esc(r.maVt1) + " · " + esc(r.hoatChat1) +
          (r.loaiThuoc1 ? " · " + esc(r.loaiThuoc1) : "") + "</span></td>" +
        "<td><b>" + esc(r.tenThuoc2) + "</b><br><span class='ttt-sub'>Mã VT " +
          esc(r.maVt2) + " · " + esc(r.hoatChat2) +
          (r.loaiThuoc2 ? " · " + esc(r.loaiThuoc2) : "") + "</span></td>" +
        "<td><span class='ttt-badge " +
          (conditional ? "ttt-badge-yellow" : "ttt-badge-red") + "'>" +
          esc(conditional ? "Có điều kiện" : "Chống chỉ định") +
          "</span></td></tr>";
    }).join("") ||
      "<tr><td colspan='5'>Không có cặp nào khớp từ khóa.</td></tr>";
    const chosenCount = selectedGroupRows().length;
    els.pageInfo.textContent =
      "Đã chọn " + chosenCount.toLocaleString("vi-VN") + "/" +
      state.pairRows.length.toLocaleString("vi-VN") + " cặp · đang hiện " +
      rows.length.toLocaleString("vi-VN") + "/" +
      state.pairFiltered.length.toLocaleString("vi-VN") + " cặp";
    updatePairCheckAll();
  }

  // ---------- Thao tác trên form DM - Tương tác thuốc ----------
  function hostElements(selector) {
    return Array.from(document.querySelectorAll(selector))
      .filter((el) => !(el.closest && el.closest("#ttt-panel")));
  }
  function isVisible(el) {
    return !!(el && el.getClientRects && el.getClientRects().length &&
      getComputedStyle(el).visibility !== "hidden" &&
      getComputedStyle(el).display !== "none");
  }
  function clickElement(el) {
    if (!el) return;
    if (el.scrollIntoView) el.scrollIntoView({ block: "center" });
    for (const type of ["mousedown", "mouseup", "click"]) {
      el.dispatchEvent(new MouseEvent(type,
        { bubbles: true, cancelable: true, view: window }));
    }
  }
  function findFieldByLabel(label) {
    const target = normText(label);
    const fields = hostElements(
      "input:not([type='hidden']):not([type='button']):not([type='submit'])" +
      ":not([type='checkbox']):not([type='radio']), textarea, select")
      .filter(isVisible);
    for (const field of fields) {
      const hint = normText([field.placeholder, field.name, field.id,
        field.getAttribute && field.getAttribute("aria-label"),
        field.getAttribute && field.getAttribute("title")].join(" "));
      if (hint === target || hint.includes(target)) return field;
    }
    for (const lab of hostElements("label, td, span, div")) {
      if (normText(lab.innerText) !== target) continue;
      if (lab.htmlFor) {
        const linked = document.getElementById(lab.htmlFor);
        if (linked && !linked.closest("#ttt-panel")) return linked;
      }
      let scope = lab;
      for (let i = 0; i < 4 && scope; i++) {
        const field = Array.from(scope.querySelectorAll(
          "input:not([type='hidden']), textarea, select"))
          .find((f) => !f.closest("#ttt-panel") && isVisible(f));
        if (field) return field;
        scope = scope.parentElement;
      }
    }
    return null;
  }
  function findInteractionFields() {
    const field2 = findFieldByLabel("Tên thuốc tương tác");
    let field1 = findFieldByLabel("Tên thuốc");
    if (field1 && field1 === field2) field1 = null;
    if (!field1) {
      const fields = hostElements(
        "input:not([type='hidden']):not([type='button']):not([type='submit'])" +
        ":not([type='checkbox']):not([type='radio'])").filter(isVisible);
      field1 = fields.find((f) => f !== field2 &&
        normText([f.placeholder, f.name, f.id].join(" ")).includes("ten thuoc")) || null;
    }
    return { field1, field2, fieldAction: findFieldByLabel("Tác dụng") };
  }
  function findButtonByLabel(label) {
    const target = normText(label);
    return hostElements("button, input[type='button'], input[type='submit'], a")
      .filter(isVisible)
      .find((el) => normText(el.innerText || el.value) === target) || null;
  }
  // Nút Reset thật của HIS (DevTools 2026-12-22):
  // <input type="button" name="resetmk" id="resetmk"
  //   value="Reset mật khẩu">. Chỉ bấm đúng phần tử này ngoài panel,
  // không tìm theo nhãn để tránh bấm nhầm nút Reset của panel addon.
  function findHisResetButton() {
    return hostElements('input#resetmk[name="resetmk"][type="button"]')
      .filter(isVisible)
      .find((el) => !el.disabled &&
        el.getAttribute("aria-disabled") !== "true" &&
        normText(el.value) === normText("Reset mật khẩu")) || null;
  }
  // Nút Thêm tương tác thật của HIS (DevTools 2026-12-22):
  // <input name="them" id="them" type="button" value="Thêm"
  // class="button_shadow"> trong form#form_kb. Chỉ bấm đúng phần tử này
  // ngoài panel, không tìm theo nhãn để tránh bấm nhầm nút panel.
  function findHisAddButtonRaw(includeHidden) {
    const form = document.querySelector("form#form_kb");
    const inForm = form ? Array.from(form.querySelectorAll(
      'input#them[name="them"][type="button"]')) : [];
    const candidates = inForm.concat(
      hostElements('input#them[name="them"][type="button"]')
        .filter((el) => !inForm.includes(el)));
    // Không loại vì value/class khác dự kiến: nút bật thật class
    // button_shadow, value có thể kèm khoảng trắng. Chẩn đoán/kiểm tra
    // trước khi điền cần thấy cả nút đang ẩn (includeHidden) để biết
    // HIS ẩn nút vì đổi chế độ form; bấm thật chỉ dùng nút đang hiện.
    return candidates.find((el) =>
      !(el.closest && el.closest("#ttt-panel")) &&
      (includeHidden || isVisible(el))) || null;
  }
  function buttonStateInfo(el, key, label) {
    if (!el) return { key, label, found: false, visible: false };
    let style = {};
    try { style = getComputedStyle(el); } catch (_) {}
    return { key, label, found: true, id: el.id || "",
      name: el.name || "", className: String(el.className || ""),
      visible: isVisible(el), display: style.display || "",
      visibility: style.visibility || "",
      offsetWidth: el.offsetWidth || 0, offsetHeight: el.offsetHeight || 0,
      disabled: !!el.disabled,
      ariaDisabled: el.getAttribute("aria-disabled") };
  }
  function addButtonInfo(el) {
    if (!el) return { found: false, visible: false };
    return buttonStateInfo(el, "them", "Thêm");
  }
  // Trạng thái ẩn/hiện của cả cụm nút form HIS them/sua/luu/huy/xoa:
  // chẩn đoán display/visibility/offset để phân biệt nút Thêm bị ẩn vì
  // form đang ở chế độ Sửa/Lưu. Không tự hiện nút, không bấm Lưu thay
  // Thêm khi chưa rõ luồng (có thể ghi đè bản ghi đang sửa).
  function findHisFormButton(key, label) {
    const form = document.querySelector("form#form_kb");
    const selector = 'input#' + key + ', input[name="' + key + '"], ' +
      'button#' + key + ', button[name="' + key + '"]';
    let candidates = form ? Array.from(form.querySelectorAll(selector)) : [];
    candidates = candidates.concat(hostElements(selector)
      .filter((el) => !candidates.includes(el)));
    let el = candidates.find((item) =>
      !(item.closest && item.closest("#ttt-panel"))) || null;
    if (!el && label) {
      const labelCandidates = hostElements(
        "button, input[type='button'], input[type='submit'], a")
        .filter((item) => normText(item.innerText || item.value) ===
          normText(label));
      el = (form ? labelCandidates.find((item) => form.contains(item))
        : null) || labelCandidates[0] || null;
    }
    return el;
  }
  function hisFormButtonStates() {
    const defs = [["them", "Thêm"], ["sua", "Sửa"], ["luu", "Lưu"],
      ["huy", "Hủy"], ["xoa", "Xóa"]];
    return defs.map(([key, label]) =>
      buttonStateInfo(findHisFormButton(key, label), key, label));
  }
  function findHisAddButton() {
    const el = findHisAddButtonRaw();
    if (!el) return null;
    // Nút Thêm HIS khóa bằng class button_disabled khi chưa chọn xong
    // autocomplete/đang cg-loading: chưa hết khóa thì chưa khả dụng.
    return addButtonReady(addButtonInfo(el)) ? el : null;
  }
  function fieldAutocompleteLoadingNow(field) {
    return !!field && fieldAutocompleteLoading(field.className);
  }
  // Chờ ô thuốc hết cg-loading/ui-autocomplete-loading: menu lúc còn
  // loading có thể là menu cũ của từ khóa trước, đọc vội sẽ khớp sai
  // hoặc kết luận 0 dòng khớp mã VT oan.
  async function waitAutocompleteSettled(field, timeoutMs) {
    let start = Date.now();
    while (fieldAutocompleteLoadingNow(field) &&
        Date.now() - start < timeoutMs) {
      if (state.paused) {
        const pauseStart = Date.now();
        await waitWhilePaused();
        start += Date.now() - pauseStart;
      }
      await sleep(25);
    }
    return !fieldAutocompleteLoadingNow(field);
  }
  // Chọn autocomplete xong chờ form bật nút Thêm (hết button_disabled)
  // và hai ô thuốc hết cg-loading rồi mới kết luận không thấy nút khả
  // dụng.
  async function waitAddButtonReady(fields, timeoutMs) {
    let start = Date.now();
    // cg-loading có thể dính lại sau khi chọn combogrid xong (chẩn đoán
    // 0.44: nút đã button_shadow, hai ô còn cg-loading): chờ loading
    // mất tối đa 3 giây, quá đó nút sẵn sàng thì bấm luôn, không chờ
    // hết timeout rồi báo không khả dụng oan.
    const loadingWaitMs = Math.min(timeoutMs || 8000, 3000);
    for (;;) {
      const btn = findHisAddButton();
      const loading = fields && (fieldAutocompleteLoadingNow(fields.field1) ||
        fieldAutocompleteLoadingNow(fields.field2));
      if (btn && (!loading || Date.now() - start >= loadingWaitMs)) {
        return btn;
      }
      if (Date.now() - start >= timeoutMs) return null;
      if (state.paused) {
        const pauseStart = Date.now();
        await waitWhilePaused();
        start += Date.now() - pauseStart;
      }
      await sleep(25);
    }
  }

  // Sau cặp đầu thành công (và trước mỗi cặp) reset form/menu/
  // autocomplete sạch: xóa tenthuoc/tenthuoctuongtac/tacdung, đóng menu
  // cũ, xóa ánh xạ layvattu của cặp trước, chờ cg-loading/button_disabled
  // ổn định rồi mới điền cặp sau.
  async function resetDrugFormForNextPair(fields) {
    if (!fields) return;
    state.drugAutocompleteResetAt = Date.now();
    state.lastDropdownRows = 0;
    state.lastDropdownContainers = [];
    state.lastAutocompleteSelectResult = null;
    try {
      window.postMessage({ source: "his-l3-vdh-tool",
        type: "drug-autocomplete-reset" }, window.location.origin);
    } catch (_) {}
    for (const field of [fields.field1, fields.field2, fields.fieldAction]) {
      if (!field) continue;
      setNativeFieldValue(field, "");
      field.removeAttribute("data-value");
      field.removeAttribute("aria-activedescendant");
      field.dispatchEvent(new InputEvent("input",
        { bubbles: true, inputType: "deleteContentBackward", data: null }));
      field.dispatchEvent(new Event("change", { bubbles: true }));
      try { field.blur(); } catch (_) {}
    }
    await waitAutocompleteSettled(fields.field1, 1200);
    await waitAutocompleteSettled(fields.field2, 1200);
    // Chờ trạng thái nút Thêm ổn định hai lần đọc liên tiếp (form trống
    // nút có thể button_disabled, đó là ổn định chứ không phải lỗi).
    let lastSignature = "";
    let stablePolls = 0;
    const startedAt = Date.now();
    while (Date.now() - startedAt < 4000) {
      const btn = findHisAddButtonRaw(true);
      const signature = [btn ? btn.className : "",
        btn && btn.disabled ? "disabled" : "",
        fieldAutocompleteLoadingNow(fields.field1) ? "loading1" : "",
        fieldAutocompleteLoadingNow(fields.field2) ? "loading2" : "",
        fields.field1.value, fields.field2.value,
        fields.fieldAction.value].join("|");
      if (signature === lastSignature) stablePolls++;
      else { lastSignature = signature; stablePolls = 0; }
      if (stablePolls >= 1) break;
      await sleep(25);
    }
  }
  function dispatchFieldKey(field, type, key) {
    const text = String(key || "");
    const code = text.length === 1 ? text.charCodeAt(0) : 0;
    field.dispatchEvent(new KeyboardEvent(type, {
      bubbles: true, cancelable: true, key: text || "Backspace",
      code: text.length === 1 ? "Key" + text.toUpperCase() : text,
      which: code, keyCode: code,
    }));
  }
  function setNativeFieldValue(field, value) {
    const proto = field.tagName === "TEXTAREA"
      ? window.HTMLTextAreaElement.prototype
      : window.HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, "value");
    if (setter && setter.set) setter.set.call(field, value);
    else field.value = value;
  }
  function setFieldValue(field, value) {
    field.focus();
    setNativeFieldValue(field, value);
    field.dispatchEvent(new InputEvent("input",
      { bubbles: true, inputType: "insertText", data: String(value || "") }));
    dispatchFieldKey(field, "keydown", String(value || "").slice(-1));
    dispatchFieldKey(field, "keyup", String(value || "").slice(-1));
    field.dispatchEvent(new Event("change", { bubbles: true }));
  }
  // Kích hoạt autocomplete bằng jQuery/jqx của chính trang (MAIN world).
  // Token tạm chỉ để hook tìm đúng ô, gỡ ngay sau khi gửi.
  function triggerMainWorldAutocomplete(field, term) {
    const token = "t" + Date.now().toString(36) +
      Math.random().toString(36).slice(2, 8);
    try {
      field.setAttribute("data-his-l3-autocomplete-token", token);
      window.postMessage({ source: "his-l3-vdh-tool",
        type: "drug-autocomplete-trigger", token, term },
        window.location.origin);
    } catch (_) { /* fallback sự kiện isolated world */ }
    setTimeout(() => {
      try { field.removeAttribute("data-his-l3-autocomplete-token"); }
      catch (_) {}
    }, 1000);
  }
  function clearAutocompleteField(field) {
    field.focus();
    field.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
    clickElement(field);
    try { field.select(); } catch (_) {}
    dispatchFieldKey(field, "keydown", "Backspace");
    setNativeFieldValue(field, "");
    field.dispatchEvent(new InputEvent("input",
      { bubbles: true, inputType: "deleteContentBackward", data: null }));
    dispatchFieldKey(field, "keyup", "Backspace");
  }
  // Gõ tên thuốc chạy chữ nhanh từng ký tự, độ trễ rất ngắn 5ms/ký tự
  // để dropdown combogrid hiện sớm; gõ xong kích hoạt autocomplete một
  // lần ở MAIN world rồi chờ menu, chọn đúng mã VT.
  async function fastFillAutocompleteTerm(field, term, maVt) {
    const text = String(term || "");
    field.focus();
    field.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
    setNativeFieldValue(field, "");
    for (const ch of text) {
      dispatchFieldKey(field, "keydown", ch);
      setNativeFieldValue(field, String(field.value || "") + ch);
      field.dispatchEvent(new InputEvent("input",
        { bubbles: true, inputType: "insertText", data: ch }));
      dispatchFieldKey(field, "keyup", ch);
      await sleep(5);
    }
    triggerMainWorldAutocomplete(field, text);
    const found = findVisibleDropdownRow(maVt);
    return found.rowEl ? found : null;
  }
  // Trường ẩn trong form#form_kb: snapshot giá trị chỉ để so sánh đã đổi
  // sau select (chẩn đoán chỉ ghi id/name + đã đổi/còn trống, che giá trị).
  function hiddenFormFieldSnapshot() {
    const form = document.querySelector("form#form_kb");
    const scope = form || document;
    return Array.from(scope.querySelectorAll("input[type='hidden']"))
      .filter((el) => !(el.closest && el.closest("#ttt-panel")))
      .map((el, index) => ({ key: (el.id || "") + "|" + (el.name || "") +
          "|" + index, id: el.id || "", name: el.name || "",
        value: String(el.value || "") }));
  }
  function hiddenFormFieldStatus(before) {
    const after = hiddenFormFieldSnapshot();
    const beforeByKey = new Map((before || []).map((h) => [h.key, h.value]));
    return after.map((h) => ({ id: h.id, name: h.name,
      changed: beforeByKey.has(h.key) && beforeByKey.get(h.key) !== h.value,
      empty: !h.value.trim() }));
  }
  // Cache ánh xạ mã VT -> tên/hoạt chất/hàm lượng/ĐVT lấy sẵn từ DM đã
  // Load (pairRows/catalog) và response layvattu_hienthi đã bắt: chọn
  // combogrid không phải chờ layvattu_hienthi trả về mới biết tên thuốc.
  function cacheLayVatTuRow(maVt, row) {
    const code = String(maVt || "").trim();
    if (!code || !row || !row.tenThuoc) return null;
    const cached = { maVt: code, tenThuoc: row.tenThuoc,
      hoatChat: row.hoatChat || "", hamLuong: row.hamLuong || "",
      dvt: row.dvt || "",
      display: Object.assign({}, row.display || {}, {
        MAVATTU: code, TENVATTU: row.tenThuoc,
        HOATCHAT: row.hoatChat || "", HAMLUONG: row.hamLuong || "",
        DVT: row.dvt || "" }) };
    state.layVatTuCache.set(code, cached);
    return cached;
  }
  function seedLayVatTuCacheFromPairs() {
    for (const row of state.pairRows || []) {
      cacheLayVatTuRow(row.maVt1, { tenThuoc: row.tenThuoc1,
        hoatChat: row.hoatChatDm1 || row.hoatChat1,
        hamLuong: row.hamLuong1, dvt: row.dvt1 });
      cacheLayVatTuRow(row.maVt2, { tenThuoc: row.tenThuoc2,
        hoatChat: row.hoatChatDm2 || row.hoatChat2,
        hamLuong: row.hamLuong2, dvt: row.dvt2 });
    }
    for (const item of state.catalog || []) {
      cacheLayVatTuRow(item.maVt, item);
    }
  }
  function cachedDrugRow(maVt, fallback) {
    const code = String(maVt || "").trim();
    if (state.layVatTuCache.has(code)) return state.layVatTuCache.get(code);
    if (fallback && fallback.tenThuoc) {
      return cacheLayVatTuRow(code, fallback);
    }
    return null;
  }
  // Chọn dòng autocomplete bằng sự kiện select thật ở MAIN world
  // (api-hook.js): ui.item thật + _trigger("select") để handler HIS gán
  // trường ẩn mã thuốc. Token tạm gỡ ngay sau khi gửi.
  function requestMainWorldAutocompleteSelect(field, drug) {
    return new Promise((resolve) => {
      const token = "sel" + Date.now().toString(36) +
        Math.random().toString(36).slice(2, 8);
      const timer = setTimeout(() => {
        drugAutocompleteSelectPending.delete(token);
        try { field.removeAttribute("data-his-l3-autocomplete-token"); } catch (_) {}
        resolve({ ok: false, timeout: true,
          reason: "MAIN world không trả kết quả autocomplete select" });
      }, 6500);
      drugAutocompleteSelectPending.set(token, (result) => {
        clearTimeout(timer);
        try { field.removeAttribute("data-his-l3-autocomplete-token"); } catch (_) {}
        resolve(result || { ok: false });
      });
      try {
        field.setAttribute("data-his-l3-autocomplete-token", token);
        // Response layvattu_hienthi records=1 (MAVATTU/TENVATTU/HOATCHAT)
        // do hook MAIN world bắt và gửi về gridCaptures: ánh xạ mã VT ->
        // TENVATTU để MAIN world chọn dòng menu theo tên chính xác khi
        // ui.item không chứa mã VT.
        // Ưu tiên tên/hoạt chất sẵn từ DM đã Load (cache): không chờ
        // layvattu_hienthi, không gửi request thử thừa làm chậm thêm.
        const cached = cachedDrugRow(drug.maVt, drug.catalogRow);
        let mapped;
        if (cached) {
          mapped = { matched: true, tenThuoc: cached.tenThuoc,
            row: cached, rowCount: 0, fields: [], fromCatalogCache: true };
        } else {
          const freshCaptures = state.gridCaptures.filter((capture) =>
            Number(capture.at || 0) >= (state.drugAutocompleteResetAt || 0));
          mapped = typeof layVatTuNameForCode === "function"
            ? layVatTuNameForCode(freshCaptures, drug.maVt)
            : { matched: false, tenThuoc: "" };
          if (mapped.matched && mapped.row) {
            cacheLayVatTuRow(drug.maVt, mapped.row);
          }
        }
        drug.mappedTenThuoc = mapped.matched ? mapped.tenThuoc : "";
        // Dòng của đúng MAVATTU (TENVATTU/HOATCHAT/HAMLUONG/DVT/trường
        // hiển thị khác) để MAIN world phân biệt combogrid trùng tên:
        // cùng loại thuốc nhiều mã VT khác nhau.
        drug.mappedDrugRow = mapped.matched ? (mapped.row || null) : null;
        drug.layVatTuContent = mapped;
        window.postMessage({ source: "his-l3-vdh-tool",
          type: "drug-autocomplete-select", token,
          maVt: String(drug.maVt || ""), tenThuoc: drug.tenThuoc || "",
          mappedTenThuoc: drug.mappedTenThuoc,
          mappedDrugRow: drug.mappedDrugRow || null },
          window.location.origin);
      } catch (_) {
        clearTimeout(timer);
        drugAutocompleteSelectPending.delete(token);
        resolve({ ok: false, reason: "không gửi được lệnh MAIN world select" });
      }
    });
  }
  function dropdownAncestorLike(el) {
    let node = el;
    for (let i = 0; node && i < 6; i++, node = node.parentElement) {
      const cls = String(node.className || "");
      const role = node.getAttribute && node.getAttribute("role");
      if (role === "listbox" || role === "option" ||
          /ui-autocomplete|autocomplete|jqx-listbox|jqx-combobox|jqx-popup|dropdown|listbox/i.test(cls)) {
        return true;
      }
      try {
        const style = getComputedStyle(node);
        if (style.position === "absolute" || style.position === "fixed") {
          return true;
        }
      } catch (_) {}
    }
    return false;
  }
  function dropdownCandidates() {
    const out = [];
    const seen = new Set();
    const signatures = new Set();
    const elements = hostElements(
      "tr, li, [role='option'], [role='row'], .dropdown-item, " +
      ".ui-menu-item, .autocomplete-suggestion, .ui-autocomplete > *, " +
      "[role='listbox'] > *, .jqx-listitem-element, " +
      ".jqx-listbox-container > *, .jqx-combobox-content > *")
      .filter((el) => isVisible(el) && dropdownAncestorLike(el));
    // Phần tử nhỏ/sâu trước để dòng thật thắng khung tổ tiên gộp chữ.
    elements.sort((a, b) => {
      const area = (el) => {
        const r = el.getBoundingClientRect ? el.getBoundingClientRect() : {};
        return (r.width || 0) * (r.height || 0);
      };
      return area(a) - area(b);
    });
    for (const el of elements) {
      if (seen.has(el)) continue;
      const directCells = Array.from(el.children || [])
        .filter((c) => /^(TD|TH|DIV|SPAN)$/.test(c.tagName))
        .map((c) => (c.innerText || c.textContent || "")
          .replace(/\s+/g, " ").trim()).filter(Boolean);
      const tableCells = Array.from(el.querySelectorAll("td, th"))
        .map((c) => (c.innerText || "").replace(/\s+/g, " ").trim())
        .filter(Boolean);
      const text = (el.innerText || el.textContent || "")
        .replace(/\s+/g, " ").trim();
      if (!text || text.length > 300) continue;
      if (/^(ma vt|ten thuoc|hoat chat)$/.test(normText(text))) continue;
      if (normText(text).includes("ma vt") &&
          normText(text).includes("ten thuoc") &&
          normText(text).includes("hoat chat")) continue;
      const cells = tableCells.length > 1 ? tableCells
        : (directCells.length > 1 ? directCells
          : text.split(/\t|\s{2,}/).map((c) => c.trim()).filter(Boolean));
      const signature = cells.map((c) => normText(c)).join(" | ");
      if (!signature || signatures.has(signature)) continue;
      seen.add(el);
      signatures.add(signature);
      out.push({ el, cells: cells.length ? cells : [text], text });
    }
    state.lastDropdownRows = out.length;
    return out;
  }
  function findVisibleDropdownRow(maVt) {
    const candidates = dropdownCandidates();
    const idx = findDropdownRowIndex(candidates.map((c) => c.cells), maVt);
    return { rowEl: idx >= 0 ? candidates[idx].el : null,
      candidate: idx >= 0 ? candidates[idx] : null,
      candidates, count: candidates.length };
  }
  // Chờ dropdown combogrid hiện bằng MutationObserver + poll ngắn 25ms:
  // điền xong khoảng 3 giây dropdown mới hiện, trong lúc chờ không gửi
  // thêm request thử (gửi lại làm HIS tính lại từ đầu, càng chậm).
  // Menu hiện là trả ngay để chọn, không chờ cố định.
  async function waitDropdownMenu(maVt, timeoutMs) {
    let start = Date.now();
    let found = findVisibleDropdownRow(maVt);
    if (found.count || found.rowEl) return found;
    return new Promise((resolve) => {
      let done = false;
      let observer = null;
      const finish = (value) => {
        if (done) return;
        done = true;
        if (observer) observer.disconnect();
        clearInterval(timer);
        resolve(value);
      };
      const check = () => {
        if (state.paused) return;
        found = findVisibleDropdownRow(maVt);
        if (found.count || found.rowEl) { finish(found); return; }
        if (Date.now() - start >= timeoutMs) finish(found);
      };
      const timer = setInterval(check, 25);
      try {
        observer = new MutationObserver(check);
        observer.observe(document.body, { childList: true, subtree: true,
          attributes: true, attributeFilter: ["class", "style"] });
      } catch (_) { /* poll 25ms vẫn chạy */ }
      check();
    });
  }
  async function waitDropdownRow(maVt, timeoutMs) {
    return waitDropdownMenu(maVt, timeoutMs);
  }
  function fieldSelectionSnapshot(field) {
    const hidden = [];
    let scope = field;
    for (let i = 0; scope && i < 4; i++, scope = scope.parentElement) {
      for (const el of scope.querySelectorAll(
          "input[type='hidden'], [data-value], [aria-activedescendant]")) {
        if (el === field || el.closest("#ttt-panel")) continue;
        hidden.push([el.id || "", el.name || "",
          el.value || el.getAttribute("data-value") || "",
          el.getAttribute("aria-activedescendant") || ""].join(":"));
      }
      if (hidden.length) break;
    }
    return [field.getAttribute("data-value") || "",
      field.getAttribute("aria-activedescendant") || "",
      field.dataset ? JSON.stringify(field.dataset) : "",
      hidden.join("|")].join("::");
  }
  async function clickDropdownRowAndVerify(field, found, drug) {
    const beforeMarker = fieldSelectionSnapshot(field);
    const hiddenBefore = drug.hiddenBefore || hiddenFormFieldSnapshot();
    const result = await requestMainWorldAutocompleteSelect(field, drug);
    state.lastAutocompleteSelectResult = result;
    if (Array.isArray(result.dropdownContainers)) {
      state.lastDropdownContainers = result.dropdownContainers;
    }
    if (Number(result.menuRows) >= 0) {
      state.lastDropdownRows = Number(result.menuRows) || 0;
    }
    state.lastSelectionAttempts = state.lastSelectionAttempts || [];
    const itemFieldNames = (result.itemKeys && result.itemKeys.length)
      ? result.itemKeys : (result.menuItemKeys || []);
    const layVatTu = result.layVatTu || drug.layVatTuContent || {};
    const layVatTuText = " · layvattu_hienthi response " +
      (Number(layVatTu.rowCount) || 0) + " dòng" +
      ((layVatTu.fields && layVatTu.fields.length)
        ? ", trường dòng: " + layVatTu.fields.join(", ") : "") +
      ", tên khớp mã VT: " +
      ((layVatTu.matchedCode || layVatTu.matched) ? "có" : "không") +
      (layVatTu.duplicateName ? ", trùng tên nhiều mã/dòng" : "") +
      ((layVatTu.matchedDisplayFields &&
        layVatTu.matchedDisplayFields.length)
        ? ", trường ô khớp: " + layVatTu.matchedDisplayFields.join("/") : "") +
      (Number(layVatTu.duplicateCount) > 1
        ? ", trùng tuyệt đối " + layVatTu.duplicateCount +
          " dòng giống hệt chỉ khác mã VT, trường ô menu: " +
          ((layVatTu.menuCellFields || []).join(", ") || "(không rõ)") +
          ", không chọn bừa khi chưa rõ HIS lưu mã nào" : "");
    state.lastSelectionAttempts.push((drug.fieldLabel || "Ô thuốc") +
      " mã VT " + drug.maVt + ": " +
      (result.method || result.reason || "autocomplete select") +
      layVatTuText +
      ((result.dropdownContainers && result.dropdownContainers.length)
        ? " · container dropdown: " + result.dropdownContainers
            .map((c) => c.selector + " " + c.rowCount + " dòng").join("; ")
        : "") +
      (itemFieldNames.length
        ? " · ui.item trường: " + itemFieldNames.join(", ") : ""));
    const deadline = Date.now() + 1800;
    while (Date.now() < deadline) {
      await waitWhilePaused();
      const still = findVisibleDropdownRow(drug.maVt);
      const hiddenStatus = hiddenFormFieldStatus(hiddenBefore);
      const hiddenChanged = hiddenStatus.some((h) => h.changed && !h.empty);
      const accepted = selectedDrugValueAccepted({
        value: field.value, tenThuoc: drug.tenThuoc, maVt: drug.maVt,
        hoatChat: drug.hoatChat, term: drug.term,
        dropdownClosed: !still.rowEl,
        selectionMarkerChanged:
          fieldSelectionSnapshot(field) !== beforeMarker || hiddenChanged,
      });
      // Có trường ẩn mã thuốc thì bắt buộc đã đổi/có giá trị sau select
      // mới coi là chọn xong; chưa đổi thì bấm Thêm sẽ POST thiếu dữ
      // liệu và HIS trả HTTP 500.
      // MAIN world đã select đúng ui.item khớp mã VT và ô hiện đúng tên
      // thuốc: nhận kể cả menu cũ còn sót dòng nhìn thấy.
      const exactNameAfterSelect = result.ok &&
        (normText(field.value) === normText(drug.tenThuoc) ||
          (drug.mappedTenThuoc &&
            normText(field.value) === normText(drug.mappedTenThuoc)));
      if ((accepted || exactNameAfterSelect) &&
          (!hiddenStatus.length || hiddenChanged)) {
        // Phát change/blur đúng combogrid để HIS cập nhật trạng thái
        // form/nút Thêm, chỉ chờ cg-loading mất tối đa ngắn.
        field.dispatchEvent(new Event("change", { bubbles: true }));
        try { field.blur(); } catch (_) {}
        await waitAutocompleteSettled(field, 300);
        return true;
      }
      if (!result.ok) break;
      await sleep(25);
    }
    return false;
  }
  // Điền nhanh: gõ tên thuốc chạy chữ nhanh trước (kích hoạt
  // combogrid MỘT lần), dùng sẵn tên/hoạt chất từ DM đã Load (cache)
  // để dropdown hiện là chọn đúng mã VT ngay; mã VT/hoạt chất chỉ dự
  // phòng khi tên không ra, không gửi request thử thừa lúc chờ menu.
  async function selectDrugByCode(field, tenThuoc, maVt, hoatChat,
      fieldLabel, catalogRow) {
    const terms = drugAutocompleteTerms(tenThuoc, maVt, hoatChat)
      .filter(Boolean).slice(0, 3);
    const hiddenBefore = hiddenFormFieldSnapshot();
    const attempts = [];
    for (const term of terms) {
      await waitWhilePaused();
      await fastFillAutocompleteTerm(field, term, maVt);
      // Chờ menu bằng MutationObserver/poll 25ms, tối đa 6 giây cho
      // dropdown chậm hiện; menu hiện là chọn ngay, không chờ
      // cg-loading cố định và không kích hoạt lại combogrid.
      const found = await waitDropdownMenu(maVt, 6000);
      if (!found.count && !found.rowEl) {
        attempts.push(term + ": không thấy dropdown");
        state.lastDropdownStep = fieldLabel + " — " +
          attempts[attempts.length - 1];
        continue;
      }
      const accepted = await clickDropdownRowAndVerify(field, found, {
        tenThuoc, maVt, hoatChat, term, fieldLabel, hiddenBefore,
        catalogRow: catalogRow || { tenThuoc, hoatChat },
      });
      if (accepted) {
        state.lastDropdownStep = fieldLabel + " — đã chọn mã VT " + maVt;
        return;
      }
      const result = state.lastAutocompleteSelectResult || {};
      attempts.push(term + ": " + (result.ok
        ? "select ui.item xong nhưng trường ẩn mã thuốc/ô chưa nhận"
        : (result.reason || ("dropdown " + found.count +
            " dòng, không thấy mã VT " + maVt))));
      state.lastDropdownStep = fieldLabel + " — " +
        attempts[attempts.length - 1];
      // Menu đã hiện mà trùng tuyệt đối/không khớp mã VT: thử từ khóa
      // khác cũng ra cùng menu, dừng để không gửi request thừa.
      if (/trùng tuyệt đối|trùng tên nhiều dòng/.test(
          attempts[attempts.length - 1])) break;
    }
    const error = new Error("Không chọn được " + fieldLabel + " theo mã VT " +
      maVt + " (" + tenThuoc + "). Đã thử: " + attempts.join("; ") +
      ". Không chọn bừa theo tên trùng.");
    error.attempts = attempts.join("; ");
    error.step = state.lastDropdownStep;
    throw error;
  }
  function fieldDescriptor(field) {
    if (!field) return null;
    return {
      id: field.id || "",
      name: field.name || "",
      type: field.type || String(field.tagName || "").toLowerCase(),
      className: String(field.className || "").replace(/\s+/g, " ").trim(),
      placeholder: field.placeholder || "",
      ariaLabel: field.getAttribute
        ? (field.getAttribute("aria-label") || "") : "",
    };
  }
  function renderDrugFormDiagnostics(text) {
    state.drugFormDiagnosticsText = text || "";
    if (!els.drugFormDiagnostics) return;
    els.drugFormDiagnostics.textContent = state.drugFormDiagnosticsText;
    if (els.drugFormFrame) {
      els.drugFormFrame.hidden = !state.drugFormDiagnosticsText;
    }
    if (els.drugFormCopy) {
      els.drugFormCopy.disabled = !state.drugFormDiagnosticsText;
      if (!els.drugFormCopy.dataset.copied) {
        els.drugFormCopy.innerHTML = ICONS.copy;
      }
    }
  }
  function showDrugFormDiagnostics(fields, step, attempts, extra) {
    const addBtn = findHisAddButtonRaw(true) || findButtonByLabel("Thêm");
    const details = extra || {};
    renderDrugFormDiagnostics(drugFormDiagnosticsText({
      field1: fieldDescriptor(fields && fields.field1),
      field2: fieldDescriptor(fields && fields.field2),
      fieldAction: fieldDescriptor(fields && fields.fieldAction),
      addButton: fieldDescriptor(addBtn),
      addButtonReasons: (typeof addButtonRejectionReasons === "function")
        ? addButtonRejectionReasons(addButtonInfo(addBtn)) : [],
      buttonStates: hisFormButtonStates(),
      fieldValues: (typeof drugFieldValuePresence === "function")
        ? drugFieldValuePresence({
            field1: fields && fields.field1 && fields.field1.value,
            field2: fields && fields.field2 && fields.field2.value,
            fieldAction: fields && fields.fieldAction &&
              fields.fieldAction.value })
        : null,
      dropdownRows: state.lastDropdownRows || 0,
      dropdownContainers: details.dropdownContainers ||
        state.lastDropdownContainers || [],
      step: step || state.lastDropdownStep || "",
      attempts: attempts || "",
      hiddenFields: details.hiddenFields ||
        hiddenFormFieldStatus(state.drugHiddenBefore || []),
      selectionAttempts: details.selectionAttempts ||
        state.lastSelectionAttempts || [],
      addAttempts: details.addAttempts || [],
      addRequests: details.addRequests || [],
      dialogText: details.dialogText || state.lastAddDialogText || "",
    }));
  }
  async function fillPairIntoForm(row) {
    if (pageKind !== "interaction") {
      const error = new Error(
        "Chỉ thêm tương tác được ở màn hình DM - Tương tác thuốc.");
      error.fatal = true;
      throw error;
    }
    const fields = findInteractionFields();
    const { field1, field2, fieldAction } = fields;
    if (!field1 || !field2 || !fieldAction) {
      showDrugFormDiagnostics(fields, "không tìm thấy đủ ô form HIS", "");
      const error = new Error("Không tìm thấy đủ ô Tên thuốc / Tên thuốc tương tác / " +
        "Tác dụng trên form HIS (thấy: Tên thuốc " + (field1 ? "có" : "không") +
        ", Tên thuốc tương tác " + (field2 ? "có" : "không") +
        ", Tác dụng " + (fieldAction ? "có" : "không") + "). Chưa điền gì.");
      error.fatal = true;
      throw error;
    }
    // Cột TACDUNG HIS tối đa 200: rút sẵn tối đa 200 ký tự và không quá
    // 200 byte UTF-8 trước khi điền, kể cả kết quả cũ còn lưu Tác dụng dài.
    if (typeof buildTacDung === "function" && row.hauQua && row.xuTri) {
      row.tacDung = buildTacDung({ muc: row.muc, stt: row.sttByt,
        hauQua: row.hauQua, xuTri: row.xuTri });
    } else if (typeof shortenTacDung === "function") {
      row.tacDung = shortenTacDung(row.tacDung || "");
    }
    if (!row.tacDung) {
      throw new Error("Cặp BYT " + row.sttByt + " thiếu nội dung Tác dụng soạn sẵn.");
    }
    if (typeof utf8ByteLength === "function" &&
        (utf8ByteLength(row.tacDung) > TACDUNG_MAX_BYTES ||
         Array.from(row.tacDung).length > TACDUNG_MAX_CHARS)) {
      row.tacDung = shortenTacDung(row.tacDung);
    }
    renderDrugProgress();
    await resetDrugFormForNextPair(fields);
    state.drugHiddenBefore = hiddenFormFieldSnapshot();
    state.lastSelectionAttempts = [];
    try {
      await selectDrugByCode(field1, row.tenThuoc1, row.maVt1,
        row.hoatChatDm1 || row.hoatChat1, "Tên thuốc",
        { tenThuoc: row.tenThuoc1,
          hoatChat: row.hoatChatDm1 || row.hoatChat1,
          hamLuong: row.hamLuong1, dvt: row.dvt1 });
      await selectDrugByCode(field2, row.tenThuoc2, row.maVt2,
        row.hoatChatDm2 || row.hoatChat2, "Tên thuốc tương tác",
        { tenThuoc: row.tenThuoc2,
          hoatChat: row.hoatChatDm2 || row.hoatChat2,
          hamLuong: row.hamLuong2, dvt: row.dvt2 });
    } catch (e) {
      showDrugFormDiagnostics(fields, e.step || state.lastDropdownStep,
        e.attempts || "");
      throw e;
    }
    // Điền lại Tác dụng sau khi chọn xong cả hai thuốc (chọn combogrid
    // có thể xóa form), focus/blur để HIS cập nhật nút Thêm.
    setFieldValue(fieldAction, row.tacDung);
    fieldAction.dispatchEvent(new Event("change", { bubbles: true }));
    try { fieldAction.blur(); } catch (_) {}
    if (normText(fieldAction.value) !== normText(row.tacDung)) {
      showDrugFormDiagnostics(fields, "điền ô Tác dụng không ăn", "");
      throw new Error("Điền ô Tác dụng không ăn cho cặp BYT " + row.sttByt + ".");
    }
    return fields;
  }
  function readExistingPairs() {
    const snapshot = hostElements("table").map((table) => ({
      rows: Array.from(table.querySelectorAll("tr"))
        .filter((row) => row.closest("table") === table)
        .map((row) => ({
          hasTextInput: !!row.querySelector(
            "input[type='text'], input[type='search'], input:not([type])"),
          cells: Array.from(row.children)
            .filter((cell) => /^(TH|TD)$/.test(cell.tagName))
            .map((cell) => (cell.innerText || "").replace(/\s+/g, " ").trim()),
        })),
    }));
    const fromDom = extractExistingPairsFromTables(snapshot);
    // Bổ sung API thật /web_his/danhSachThuocTuongTac đã tự bắt ở khung
    // Bắt API cuối panel (TENTHUOC/TENTHUOC_TUONGTAC/MATHUOC).
    const merged = new Map();
    for (const pair of fromDom) {
      merged.set(pairNameKey(pair.tenThuoc1, pair.tenThuoc2), pair);
    }
    for (const capture of state.gridCaptures.slice().reverse()) {
      if (!String(capture.url || "").toLowerCase()
          .includes("danhsachthuoctuongtac")) continue;
      const parsed = parseGridApiResponse(capture.responseText || "");
      if (!parsed) continue;
      for (const pair of parseInteractionApiRows(parsed.rows)) {
        const key = pairNameKey(pair.tenThuoc1, pair.tenThuoc2);
        if (!merged.has(key)) merged.set(key, pair);
      }
      break; // capture mới nhất là đủ
    }
    return Array.from(merged.values());
  }
  function refreshBulkPreview() {
    const chosen = selectedGroupRows();
    renderPreviewTable();
    state.bulkPlan = planBulkAdd(chosen,
      pageKind === "interaction" ? readExistingPairs() : []);
    // Tổng trên dòng thông báo duy nhất là số cặp đã check sẽ thêm.
    if (!state.bulkRunning && state.drugPhase !== "done" &&
        state.drugPhase !== "stopped") {
      state.addTotal = state.bulkPlan.toAdd.length;
      state.addSuccess = 0;
      state.addFailed = 0;
      if (state.loadDone && state.drugPhase !== "loading") {
        state.drugPhase = "loaded";
      }
    }
    renderDrugProgress();
    updateDrugActionButtons();
  }
  function bulkLogLine(text) {
    const line = document.createElement("div");
    line.textContent = text;
    els.bulkLog.appendChild(line);
    els.bulkLog.scrollTop = els.bulkLog.scrollHeight;
  }
  // Hộp trùng cặp HIS thật 0.50 có thể là div thường, không mang
  // role dialog/.ui-dialog: tìm nút Đồng ý đang hiện rồi leo lên tổ tiên
  // gần nhất chứa chữ "Tương tác thuốc này đã có!", tự bấm Đồng ý.
  function handleDuplicatePairDialog() {
    const buttons = hostElements(
      "button, input[type='button'], input[type='submit'], a")
      .filter((b) => isVisible(b) &&
        isAddConfirmButtonLabel(b.innerText || b.value));
    for (const btn of buttons) {
      let el = btn;
      for (let depth = 0; el && depth < 8; depth++, el = el.parentElement) {
        if (el === document.body || el.id === "ttt-panel") break;
        const text = (el.innerText || "").replace(/\s+/g, " ").trim();
        if (text.length > 600) continue;
        if (classifyAddDialog(text).action === "duplicate") {
          state.lastAddDialogText = text.slice(0, 300);
          clickElement(btn);
          return "duplicate";
        }
      }
    }
    return "";
  }
  // Hộp thoại HIS sau bấm Thêm: trùng cặp thì tự bấm Đồng ý tính đã
  // có/bỏ qua, thành công thì đóng, xác nhận thêm/lưu thì bấm đồng ý,
  // lỗi/hộp lạ thì ném lỗi rõ nội dung để dừng và ghi nhật ký.
  function handleAddDialogs() {
    const duplicate = handleDuplicatePairDialog();
    if (duplicate) return duplicate;
    for (const el of hostElements(
        "[role='alertdialog'], [role='dialog'], .modal, .ui-dialog, .swal2-popup")) {
      if (!isVisible(el)) continue;
      const text = (el.innerText || "").replace(/\s+/g, " ").trim();
      if (!text) continue;
      state.lastAddDialogText = text.slice(0, 300);
      const classified = classifyAddDialog(text);
      const buttons = Array.from(el.querySelectorAll(
        "button, input[type='button'], input[type='submit'], a"))
        .filter(isVisible);
      if (classified.action === "duplicate" ||
          classified.action === "success" || classified.action === "confirm") {
        const btn = buttons.find((b) =>
          isAddConfirmButtonLabel(b.innerText || b.value));
        if (btn) clickElement(btn);
        return classified.action;
      }
      if (buttons.length && text.length < 600) {
        const error = new Error("HIS báo: " + text.slice(0, 300));
        if (classified.action === "error") {
          // Lỗi riêng cặp này: đóng hộp rồi bỏ qua chạy cặp sau.
          const btn = buttons.find((b) =>
            isAddConfirmButtonLabel(b.innerText || b.value));
          if (btn) clickElement(btn);
          error.fatal = false;
        } else {
          // Hộp lạ/cảnh báo chưa rõ: dừng cả đợt để kiểm tra.
          error.fatal = true;
        }
        throw error;
      }
    }
    return "";
  }
  function requestMainWorldAddClick(mode) {
    return new Promise((resolve) => {
      const token = "add" + Date.now().toString(36) +
        Math.random().toString(36).slice(2, 8);
      const timer = setTimeout(() => {
        drugAddClickPending.delete(token);
        resolve({ ok: false, mode, timeout: true,
          reason: "MAIN world không trả kết quả bấm #them" });
      }, 2500);
      drugAddClickPending.set(token, (result) => {
        clearTimeout(timer);
        resolve(result || { ok: false, mode });
      });
      try {
        window.postMessage({ source: "his-l3-vdh-tool",
          type: "drug-add-click", token, mode }, window.location.origin);
      } catch (_) {
        clearTimeout(timer);
        drugAddClickPending.delete(token);
        resolve({ ok: false, mode, reason: "không gửi được lệnh MAIN world" });
      }
    });
  }
  function addFormValuesMatch(fields, row) {
    const valueMatches = (value, expected) => {
      const actual = normText(value);
      const wanted = normText(expected);
      return !!actual && !!wanted &&
        (actual === wanted || actual.includes(wanted) ||
          wanted.includes(actual));
    };
    return valueMatches(fields.field1.value, row.tenThuoc1) &&
      valueMatches(fields.field2.value, row.tenThuoc2) &&
      normText(fields.fieldAction.value) === normText(row.tacDung);
  }
  async function waitAddOutcome(row, fields, before, clickAt, timeoutMs) {
    const key = pairNameKey(row.tenThuoc1, row.tenThuoc2);
    let start = Date.now();
    let sawSuccess = false;
    let evidence = false;
    while (Date.now() - start < timeoutMs) {
      if (state.paused) {
        const pauseStart = Date.now();
        await waitWhilePaused();
        start += Date.now() - pauseStart;
      }
      await sleep(50);
      const httpError = drugAddHttpError(state.gridCaptures, clickAt);
      if (httpError) {
        return { done: false, evidence: true, httpError,
          requests: drugAddRequestDiagnostics(state.gridCaptures, clickAt) };
      }
      const dialog = handleAddDialogs();
      if (dialog) evidence = true;
      if (dialog === "duplicate") {
        // Hộp Cảnh báo trùng cặp đã tự bấm Đồng ý: cặp đã có, bỏ qua
        // không tính Lỗi, tiếp cặp sau, không bấm Thêm lại.
        return { done: true, duplicate: true, evidence: true,
          requests: drugAddRequestDiagnostics(state.gridCaptures, clickAt) };
      }
      if (dialog === "success") sawSuccess = true;
      const requests = drugAddRequestDiagnostics(state.gridCaptures, clickAt);
      if (requests.length) evidence = true;
      const existing = readExistingPairs();
      // Kiểm chứng 0.49: POST themThuocTuongTac 200 + danh sách tăng,
      // MATHUOC đúng mã VT, hoặc tên hai thuốc khớp gần — không chỉ tên
      // chính xác (trùng tên danh mục làm tên bảng khác tên gán).
      const postOk = typeof drugAddPostOk === "function" &&
        drugAddPostOk(state.gridCaptures, clickAt);
      if (postOk) evidence = true;
      if (typeof interactionAddVerified === "function"
          ? interactionAddVerified(row, before, existing, postOk)
          : interactionPairMatchesExisting(row, existing)) {
        return { done: true, evidence: true, requests };
      }
      const formCleared = !normText(fields.field1.value) &&
        !normText(fields.field2.value) &&
        !normText(fields.fieldAction.value);
      if (formCleared) evidence = true;
      if (sawSuccess && formCleared) {
        return { done: true, evidence: true, requests };
      }
      if (formCleared && existing.length > before.length) {
        return { done: true, evidence: true, requests };
      }
      if (formCleared && requests.length) {
        return { done: true, evidence: true, requests };
      }
    }
    return { done: false, evidence,
      requests: drugAddRequestDiagnostics(state.gridCaptures, clickAt) };
  }
  async function persistAddQueueContext() {
    if (!storageArea || !state.addQueueContext) return false;
    return saveAddQueueAsync(storageArea, state.addQueueContext);
  }
  // Kiểm tra nút Thêm TRƯỚC khi điền mỗi cặp (chốt cuối người dùng):
  // hiện/khả dụng mới điền; ẩn/disabled thì reload trang một lần rồi
  // kiểm tra lại mới điền, giữ hàng chờ/lựa chọn qua reload. Đã reload
  // cho cặp này mà vẫn ẩn/disabled thì dừng kèm chẩn đoán cụm nút
  // them/sua/luu/huy/xoa, không reload vòng lặp, không tự hiện nút.
  async function ensureAddButtonReady(row, fields, phase) {
    const key = pairRowKey(row);
    let startedAt = Date.now();
    let cancelAttempted = false;
    for (;;) {
      const btn = findHisAddButton();
      const loading = fields && (fieldAutocompleteLoadingNow(fields.field1) ||
        fieldAutocompleteLoadingNow(fields.field2));
      if (btn && (!loading || phase === "before-fill" ||
          Date.now() - startedAt >= 800)) {
        return btn;
      }
      // Chế độ form 0.49: luu/huy bật + them disabled là form đang
      // Lưu/Hủy. Trước khi điền thì bấm Hủy để về chế độ Thêm,
      // chỉ điền khi them khả dụng; sau khi điền không bấm Hủy (mất cặp
      // vừa điền) mà reload một lần giữ hàng chờ rồi điền lại.
      const buttonStates = hisFormButtonStates();
      const mode = typeof hisFormMode === "function"
        ? hisFormMode(buttonStates) : "unknown";
      if (mode === "save-cancel" && phase === "before-fill" &&
          !cancelAttempted) {
        cancelAttempted = true;
        const huyBtn = findHisFormButton("huy", "Hủy");
        if (huyBtn && isVisible(huyBtn) && !huyBtn.disabled) {
          clickElement(huyBtn);
          setMessage("Form đang ở chế độ Lưu/Hủy, đã bấm Hủy để về " +
            "chế độ Thêm…");
          startedAt = Date.now();
          await sleep(25);
          continue;
        }
      }
      // Chỉ chờ điều kiện thật (nút bật/cg-loading mất) poll ngắn 25ms,
      // tối đa 2 giây trước khi điền, 3 giây sau khi điền.
      const waitMs = phase === "before-fill" ? 2000 : 3000;
      if (Date.now() - startedAt < waitMs) {
        await waitWhilePaused();
        await sleep(25);
        continue;
      }
      const rawBtn = findHisAddButtonRaw(true);
      const info = addButtonInfo(rawBtn);
      const attempted = !!(state.addQueueContext &&
        state.addQueueContext.reloadAttemptedKey === key);
      const decision = (typeof formModePrecheckDecision === "function")
        ? formModePrecheckDecision(buttonStates, attempted,
            cancelAttempted || phase !== "before-fill")
        : ((typeof addButtonPrecheckDecision === "function")
          ? addButtonPrecheckDecision(info, attempted)
          : (attempted ? "stop" : "reload"));
      if (decision === "ready") return rawBtn;
      if (decision === "reload" && state.addQueueContext) {
        state.addQueueContext.reloadAttemptedKey = key;
        state.addQueueContext.currentKey = key;
        await persistAddQueueContext();
        if (storageArea) await setInteractionReturnAsync(storageArea);
        showDrugFormDiagnostics(fields,
          "nút Thêm ẩn/disabled " + (phase === "before-fill"
            ? "trước khi điền" : "sau khi điền") +
          ", tự reload một lần rồi tiếp tục cặp này", "");
        setMessage("Nút Thêm đang ẩn/disabled, tự reload trang một lần " +
          "rồi kiểm tra lại và tiếp tục cặp đang thêm…");
        await sleep(50);
        window.location.reload();
        // Trang sắp unload: treo tại đây để không điền/bấm tiếp.
        await new Promise(() => {});
      }
      showDrugFormDiagnostics(fields,
        "nút Thêm vẫn ẩn/disabled sau reload một lần", "");
      const error = new Error("Đã kiểm tra nút Thêm trước khi điền cặp BYT " +
        row.sttByt + ": nút Thêm vẫn ẩn/disabled" +
        (attempted ? " sau khi đã reload một lần" : "") +
        " (" + addButtonRejectionReasons(info).join("; ") +
        "). Đã dừng cả đợt, không tự hiện nút và không bấm Lưu thay Thêm. " +
        "Xem chẩn đoán cụm nút them/sua/luu/huy/xoa trong ô chẩn đoán form.");
      error.fatal = true;
      throw error;
    }
  }
  async function addOnePair(row) {
    const key = pairNameKey(row.tenThuoc1, row.tenThuoc2);
    // Trước thêm kiểm tra danhSachThuocTuongTac/bảng HIS theo tên khớp
    // gần/MATHUOC: cặp đã có thì bỏ qua, tránh POST trùng.
    const before = readExistingPairs();
    if (interactionPairMatchesExisting(row, before)) {
      bulkLogLine("↷ BYT " + row.sttByt + ": " + row.tenThuoc1 +
        " ↔ " + row.tenThuoc2 + " — đã có, bỏ qua không tính Lỗi.");
      return { skippedExisting: true };
    }
    // Kiểm tra nút Thêm trước, ẩn thì reload: chưa điền gì khi nút
    // Thêm chưa hiện/khả dụng, tránh điền xong mới lỗi.
    const preFields = findInteractionFields();
    await ensureAddButtonReady(row, preFields, "before-fill");
    const fields = await fillPairIntoForm(row);
    await waitWhilePaused();
    if (!addFormValuesMatch(fields, row)) {
      showDrugFormDiagnostics(fields,
        "ba ô form chưa khớp cặp trước khi bấm Thêm", "");
      throw new Error("Ba ô form chưa khớp cặp BYT " + row.sttByt +
        " trước khi bấm Thêm. Ô Tên thuốc đang là \"" +
        (fields.field1.value || "") + "\", Tên thuốc tương tác \"" +
        (fields.field2.value || "") + "\".");
    }
    // Sau chọn thuốc/điền lại Tác dụng: focus/blur tacdung, chờ
    // cg-loading mất và nút bật; vẫn ẩn/disabled thì reload một lần
    // giữ hàng chờ rồi điền lại cặp này từ đầu.
    try { fields.fieldAction.focus(); fields.fieldAction.blur(); } catch (_) {}
    // Kiểm tra lại ngay trước bấm Thêm (bảng/API có thể vừa cập nhật):
    // đã có thì bỏ qua, không POST trùng.
    if (interactionPairMatchesExisting(row, readExistingPairs())) {
      bulkLogLine("↷ BYT " + row.sttByt + ": " + row.tenThuoc1 +
        " ↔ " + row.tenThuoc2 + " — đã có, bỏ qua không tính Lỗi.");
      await resetDrugFormForNextPair(fields);
      return { skippedExisting: true };
    }
    const addBtn = await ensureAddButtonReady(row, fields, "after-fill");
    state.lastAddDialogText = "";
    const attempts = [];
    const firstClickAt = Date.now();
    try {
      // Lần 1: MAIN world chuỗi pointer/mouse/click gốc. Chờ ngắn để
      // phát hiện bằng chứng handler đã ăn (request/hộp/form xóa/bảng).
      let clickResult = await requestMainWorldAddClick("native");
      if (!clickResult.ok && clickResult.timeout) {
        // Hook MAIN world không trả lời: fallback click isolated world
        // một lần, vẫn ghi rõ cách kích hoạt trong chẩn đoán.
        clickElement(addBtn);
        clickResult = { ok: true, mode: "native",
          method: "fallback isolated world mousedown/mouseup/click input#them" };
      }
      attempts.push((clickResult.method || clickResult.reason ||
        "MAIN world native input#them") +
        (clickResult.ok ? "" : " (không kích hoạt được)"));
      let outcome = await waitAddOutcome(row, fields, before,
        firstClickAt, 4500);
      if (outcome.done) {
        if (outcome.duplicate) {
          bulkLogLine("↷ BYT " + row.sttByt + ": " + row.tenThuoc1 +
            " ↔ " + row.tenThuoc2 +
            " — HIS báo tương tác thuốc này đã có, đã bấm Đồng ý, " +
            "bỏ qua không tính Lỗi.");
        }
        await resetDrugFormForNextPair(fields);
        return outcome.duplicate ? { skippedExisting: true } : undefined;
      }
      if (outcome.httpError) {
        // POST themThuocTuongTac HTTP 500: handler đã ăn nhưng dữ liệu
        // chưa qua (ví dụ TACDUNG quá 200). Ghi rõ, bỏ qua cặp sau,
        // không bấm Thêm lặp lại.
        showDrugFormDiagnostics(fields,
          "POST thêm tương tác HTTP " + outcome.httpError.status, "", {
            addAttempts: attempts,
            addRequests: outcome.requests,
            dialogText: state.lastAddDialogText,
          });
        const error = new Error("Thêm cặp BYT " + row.sttByt + " (" +
          row.tenThuoc1 + " mã VT " + row.maVt1 + " ↔ " + row.tenThuoc2 +
          " mã VT " + row.maVt2 + ") lỗi HTTP " + outcome.httpError.status +
          " từ " + outcome.httpError.method + " " +
          outcome.httpError.endpoint + ", trường request: " +
          (outcome.httpError.requestKeys.join(", ") || "(không có)") +
          (outcome.httpError.reason ? ". Lý do: " + outcome.httpError.reason : "") +
          ". Bỏ qua cặp này, chạy cặp sau, không bấm Thêm lặp lại.");
        error.fatal = false;
        throw error;
      }
      if (!outcome.evidence) {
        // Chưa request/hộp/form/bảng đổi: thử cách kích hoạt còn lại
        // đúng một lần. Đã có request thì không bấm nữa tránh trùng.
        const secondClickAt = Date.now();
        clickResult = await requestMainWorldAddClick("jquery");
        attempts.push((clickResult.method || clickResult.reason ||
          "MAIN world jQuery trigger input#them") +
          (clickResult.ok ? "" : " (không kích hoạt được)"));
        outcome = await waitAddOutcome(row, fields, before,
          firstClickAt, 10000);
        if (outcome.done) {
        if (outcome.duplicate) {
          bulkLogLine("↷ BYT " + row.sttByt + ": " + row.tenThuoc1 +
            " ↔ " + row.tenThuoc2 +
            " — HIS báo tương tác thuốc này đã có, đã bấm Đồng ý, " +
            "bỏ qua không tính Lỗi.");
        }
        await resetDrugFormForNextPair(fields);
        return outcome.duplicate ? { skippedExisting: true } : undefined;
      }
        outcome.requests = drugAddRequestDiagnostics(
          state.gridCaptures, firstClickAt);
        if (!outcome.requests.length && secondClickAt) {
          outcome.requests = [];
        }
      } else {
        // Handler đã ăn/request đã phát sinh: chờ thêm, tuyệt đối không
        // bấm Thêm lần hai để tránh tạo cặp trùng.
        outcome = await waitAddOutcome(row, fields, before,
          firstClickAt, 10000);
        if (outcome.done) {
        if (outcome.duplicate) {
          bulkLogLine("↷ BYT " + row.sttByt + ": " + row.tenThuoc1 +
            " ↔ " + row.tenThuoc2 +
            " — HIS báo tương tác thuốc này đã có, đã bấm Đồng ý, " +
            "bỏ qua không tính Lỗi.");
        }
        await resetDrugFormForNextPair(fields);
        return outcome.duplicate ? { skippedExisting: true } : undefined;
      }
      }
      showDrugFormDiagnostics(fields,
        "bấm input#them xong chưa thấy cặp vào bảng", "", {
          addAttempts: attempts,
          addRequests: outcome.requests.length ? outcome.requests
            : ["(không thấy request nào phát sinh sau bấm Thêm)"],
          dialogText: state.lastAddDialogText,
        });
      throw new Error("Bấm Thêm xong chưa thấy cặp BYT " + row.sttByt + " (" +
        row.tenThuoc1 + " ↔ " + row.tenThuoc2 + ") xuất hiện trong bảng " +
        "Danh sách tương tác thuốc. Đã kích hoạt: " + attempts.join("; ") +
        ". Request sau bấm: " +
        (outcome.requests.length ? outcome.requests.join(" | ")
          : "không thấy request nào phát sinh") +
        ". Ô Tên thuốc đang là \"" + (fields.field1.value || "") +
        "\", Tên thuốc tương tác \"" + (fields.field2.value || "") + "\".");
    } catch (e) {
      if (!state.drugFormDiagnosticsText ||
          !state.drugFormDiagnosticsText.includes("Kích hoạt nút Thêm")) {
        showDrugFormDiagnostics(fields,
          "bấm input#them gặp hộp thoại/lỗi HIS", "", {
            addAttempts: attempts,
            addRequests: drugAddRequestDiagnostics(
              state.gridCaptures, firstClickAt).length
              ? drugAddRequestDiagnostics(state.gridCaptures, firstClickAt)
              : ["(không thấy request nào phát sinh sau bấm Thêm)"],
            dialogText: state.lastAddDialogText,
          });
      }
      throw e;
    }
  }
  async function bulkAdd(options) {
    if (state.bulkRunning || state.running) return;
    if (pageKind !== "interaction") {
      setMessage("Thêm tương tác chạy ở DM - Tương tác thuốc. " +
        "Bấm Lấy DM để addon tự quay về màn hình đó.", true);
      return;
    }
    if (!state.loadDone) {
      setMessage("Chưa Lấy DM. Bấm Lấy DM trước, xong hiện dấu ✓ rồi mới Thêm tương tác.", true);
      return;
    }
    const resumeQueue = options && options.resumeQueue
      ? options.resumeQueue : null;
    let rows;
    let baseSuccess = 0;
    let baseFailed = 0;
    let totalAll = 0;
    if (resumeQueue) {
      // Tiếp tục hàng chờ sau reload một lần: lựa chọn đã khôi phục,
      // phạm vi đã xác nhận trước reload nên không hỏi lại.
      const byKey = new Map(state.pairRows.map((r) => [pairRowKey(r), r]));
      rows = (resumeQueue.queueKeys || []).map((k) => byKey.get(k))
        .filter(Boolean);
      if (!rows.length) {
        if (storageArea) await clearAddQueueAsync(storageArea);
        setMessage("Hàng chờ Thêm tương tác không còn cặp khớp danh mục " +
          "đã Load nên đã bỏ hàng chờ, không tự thêm.", true);
        return;
      }
      baseSuccess = resumeQueue.success || 0;
      baseFailed = resumeQueue.failed || 0;
      totalAll = resumeQueue.total || (baseSuccess + baseFailed + rows.length);
      state.selectedPairKeys = new Set(
        (resumeQueue.selectedKeys || []).filter((k) => byKey.has(k)));
      refreshBulkPreview();
    } else {
      refreshBulkPreview();
      const chosen = selectedGroupRows();
      const plan = state.bulkPlan;
      if (!chosen.length) {
        setMessage("Chưa check cặp nào. Check lẻ từng dòng hoặc Check all rồi bấm Thêm tương tác.", true);
        return;
      }
      if (!plan || !plan.toAdd.length) {
        setMessage("Đã check " + chosen.length + " cặp nhưng tất cả đã có " +
          "trong bảng hoặc trùng tên nên không còn cặp nào để thêm.", true);
        return;
      }
      rows = plan.toAdd;
      totalAll = rows.length;
      const scope = "Thêm tương tác " + rows.length.toLocaleString("vi-VN") +
        " cặp đã check vào DM - Tương tác thuốc của " +
        (state.unitName || "đơn vị") + "? Đã bỏ qua " +
        plan.skippedExisting.length + " cặp đã có và " +
        plan.skippedDuplicateName.length + " cặp trùng tên. " +
        "Addon kiểm tra nút Thêm trước khi điền từng cặp, tự điền đúng mã VT, " +
        "bấm Thêm của HIS; nút Thêm ẩn/disabled thì tự reload một lần giữ " +
        "hàng chờ rồi tiếp tục. Lỗi riêng một cặp sẽ ghi nhật ký, bỏ qua " +
        "chạy cặp sau; chỉ hộp HIS lạ/lỗi hệ thống mới dừng cả đợt. " +
        "Tạm dừng/Tiếp tục được.";
      if (!window.confirm(scope)) {
        renderDrugProgress();
        return;
      }
    }
    state.bulkRunning = true;
    state.paused = false;
    state.drugPhase = "adding";
    state.addTotal = totalAll;
    state.addSuccess = baseSuccess;
    state.addFailed = baseFailed;
    state.addSucceededKeys = new Set();
    state.addFailedKeys = new Set();
    if (els.bulkLog && !resumeQueue) els.bulkLog.innerHTML = "";
    if (!resumeQueue) renderDrugFormDiagnostics("");
    renderGroupChecks();
    updateDrugActionButtons();
    // Hàng chờ/lựa chọn lưu qua service worker để reload một lần khi
    // nút Thêm ẩn/disabled vẫn tiếp tục đúng cặp, tránh vòng lặp reload.
    state.addQueueContext = {
      selectedKeys: Array.from(state.selectedPairKeys),
      queueKeys: rows.map((r) => pairRowKey(r)),
      total: totalAll, success: baseSuccess, failed: baseFailed,
      currentKey: rows.length ? pairRowKey(rows[0]) : "",
      reloadAttemptedKey: resumeQueue
        ? (resumeQueue.reloadAttemptedKey || "") : "",
    };
    await persistAddQueueContext();
    await setWorkflow("add");
    const queueKeysAll = rows.map((r) => pairRowKey(r));
    const syncQueueAfter = async (row, ok, failed) => {
      const idx = queueKeysAll.indexOf(pairRowKey(row));
      state.addQueueContext.queueKeys = idx >= 0
        ? queueKeysAll.slice(idx + 1) : [];
      state.addQueueContext.currentKey =
        state.addQueueContext.queueKeys[0] || "";
      state.addQueueContext.success = baseSuccess + ok;
      state.addQueueContext.failed = baseFailed + failed;
      state.addQueueContext.selectedKeys =
        Array.from(state.selectedPairKeys);
      if (state.addQueueContext.queueKeys.length) {
        await persistAddQueueContext();
      }
    };
    const result = await runBulkAdd(rows, async (row) => {
      const idx = queueKeysAll.indexOf(pairRowKey(row));
      state.addQueueContext.queueKeys = idx >= 0
        ? queueKeysAll.slice(idx) : [pairRowKey(row)];
      state.addQueueContext.currentKey = pairRowKey(row);
      state.addQueueContext.success = state.addSuccess;
      state.addQueueContext.failed = state.addFailed;
      await persistAddQueueContext();
      await addOnePair(row);
    }, {
      sleep,
      isPaused: () => state.paused,
      onPause: () => renderDrugProgress(),
      onSuccess: async (row, ok, total, failed) => {
        state.addSucceededKeys.add(pairRowKey(row));
        state.addSuccess = baseSuccess + ok;
        state.addFailed = baseFailed + (failed || 0);
        state.addTotal = totalAll;
        state.drugPhase = "adding";
        await syncQueueAfter(row, ok, failed || 0);
        await setWorkflow("add");
      },
      onError: async (row, message, ok, total, failed, fatal) => {
        state.addFailedKeys.add(pairRowKey(row));
        state.addSuccess = baseSuccess + ok;
        state.addFailed = baseFailed + (failed || 1);
        state.addTotal = totalAll;
        state.drugPhase = fatal ? "stopped" : "adding";
        bulkLogLine("✗ BYT " + row.sttByt + ": " + row.tenThuoc1 +
          " (mã VT " + row.maVt1 + ") ↔ " + row.tenThuoc2 +
          " (mã VT " + row.maVt2 + ") — " + message +
          (fatal ? " Đã dừng cả đợt." : " Bỏ qua cặp này, chạy cặp sau."));
        await syncQueueAfter(row, ok, failed || 1);
        await setWorkflow("add");
      },
    });
    state.bulkRunning = false;
    state.paused = false;
    state.addSuccess = baseSuccess + result.ok;
    state.addFailed = baseFailed + (result.failed || 0);
    state.addTotal = totalAll;
    // Xong đợt hoặc dừng hẳn đều xóa hàng chờ để reload sau không tự
    // chạy lại; reload giữa đợt giữ hàng chờ qua persistAddQueueContext.
    state.addQueueContext = null;
    if (storageArea) await clearAddQueueAsync(storageArea);
    state.drugPhase = result.stopped ? "stopped" : "done";
    renderGroupChecks();
    await setWorkflow(state.drugPhase === "done" ? "done" : "add");
    const chosenAfter = selectedGroupRows();
    state.bulkPlan = planBulkAdd(chosenAfter, readExistingPairs());
    renderPreviewTable();
    renderDrugProgress();
    updateDrugActionButtons();
  }

  // ---------- Nhân viên: load danh sách và reset mật khẩu ----------
  function setStaffMessage(text, isError) {
    if (!els.staffMessage) return;
    els.staffMessage.textContent = text || "";
    els.staffMessage.className = "ttt-message" + (isError ? " ttt-error" : "");
  }


  // Khung Bắt API cố định cuối panel, luôn hiện mặc định. Hook MAIN
  // world tự bắt nền mọi request cùng origin khi thao tác Nhân viên/
  // Dược; mỗi capture mới tự cập nhật khung, không cần bấm nút riêng.
  function renderApiCaptureDiagnostics() {
    state.apiDiagnosticsText = apiCaptureDiagnosticsText(state.gridCaptures);
    if (!els.apiCaptureDiagnostics) return;
    els.apiCaptureDiagnostics.textContent = state.apiDiagnosticsText;
    if (els.apiCaptureFrame) els.apiCaptureFrame.hidden = false;
    if (els.apiCaptureCopy) {
      els.apiCaptureCopy.disabled = !state.apiDiagnosticsText;
      if (!els.apiCaptureCopy.dataset.copied) {
        els.apiCaptureCopy.innerHTML = ICONS.copy;
      }
    }
  }
  // Mỗi icon copy trong ô chẩn đoán chỉ sao chép đúng nội dung ô đó.
  async function copyDiagnosticsText(text, btn) {
    if (!text) return;
    let copied = false;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        copied = true;
      }
    } catch (_) { copied = false; }
    if (!copied) {
      const area = document.createElement("textarea");
      area.value = text;
      area.setAttribute("readonly", "");
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.select();
      try { copied = document.execCommand("copy"); } catch (_) {}
      area.remove();
    }
    if (copied && btn) {
      btn.dataset.copied = "1";
      btn.innerHTML = ICONS.check;
      setTimeout(() => {
        if (btn) {
          delete btn.dataset.copied;
          btn.innerHTML = ICONS.copy;
        }
      }, 1200);
    }
  }
  async function copyDrugFormDiagnostics() {
    await copyDiagnosticsText(state.drugFormDiagnosticsText,
      els.drugFormCopy);
  }
  async function copyApiCaptureDiagnostics() {
    renderApiCaptureDiagnostics();
    await copyDiagnosticsText(state.apiDiagnosticsText, els.apiCaptureCopy);
  }

  // Quét mọi cấu trúc bảng/lưới, không phụ thuộc id/class jqGrid: <table>
  // thật (hàng/cột trực tiếp, tránh bảng lồng nhau làm lệch cột) và lưới
  // div role=grid/table/row/gridcell/columnheader. Hàng lọc có ô nhập
  // được đánh dấu để bỏ; Enabled đọc checkbox theo vị trí cột tiêu đề.
  function staffTableSnapshot() {
    const cellOf = (cell) => {
      const checkbox = cell.querySelector
        ? cell.querySelector("input[type='checkbox']") : null;
      return {
        text: (cell.textContent || cell.innerText || "")
          .replace(/\s+/g, " ").trim(),
        checked: checkbox ? checkbox.checked : null,
      };
    };
    const cellsOfRow = (row) => {
      let cells = Array.from(row.querySelectorAll(
        ":scope > td, :scope > th, :scope > [role='gridcell'], " +
        ":scope > [role='columnheader'], :scope > [role='cell'], " +
        ":scope > .datagrid-cell, :scope > [class*='datagrid-cell']"));
      if (!cells.length) cells = Array.from(row.children || []);
      // Một ô cha dồn nhiều div cột (EasyUI/jqGrid): tách div con trực
      // tiếp thành từng ô để header/body không dính thành một chuỗi.
      if (cells.length === 1 && cells[0].children &&
          cells[0].children.length >= 4) {
        const nested = Array.from(cells[0].children)
          .filter((el) => (el.textContent || "").trim() ||
            el.querySelector("input[type='checkbox']"));
        if (nested.length >= 4) cells = nested;
      }
      return cells.map(cellOf);
    };
    const rowOf = (row) => ({
      el: row,
      hasTextInput: !!row.querySelector(
        "input[type='text'], input[type='search'], input:not([type]), select, textarea"),
      cells: cellsOfRow(row),
    });
    const tables = hostElements("table").map((table) => ({
      table, kind: "table",
      rows: Array.from(table.querySelectorAll("tr"))
        .filter((row) => row.closest("table") === table)
        .map(rowOf),
    }));
    const grids = hostElements(
        "[role='grid'], [role='table'], .datagrid, .ui-jqgrid, " +
        ".datagrid-view, .ui-jqgrid-view, [class*='datagrid'], " +
        "[class*='jqgrid']")
      .map((grid) => {
        const rowEls = Array.from(grid.querySelectorAll(
          "[role='row'], .datagrid-row, .datagrid-header-row, " +
          ".ui-row-ltr, tr"))
          .filter((row) => !(row.closest && row.closest("#ttt-panel")));
        // Bỏ dòng cha chứa dòng con để không đếm trùng cấu trúc lồng nhau.
        const leafRows = rowEls.filter((row) =>
          !rowEls.some((other) => other !== row && row.contains(other)));
        return {
          table: grid, kind: "div-grid",
          rows: leafRows.map(rowOf),
        };
      })
      .filter((grid) => grid.rows.length);
    return tables.concat(grids);
  }

  function staffDiagnostics() {
    try { return staffDiagnosticsText(staffTableSnapshot()); }
    catch (_) { return "Chẩn đoán: không quét được cấu trúc bảng."; }
  }

  function findStaffTable() {
    // jqGrid HIS tách bảng tiêu đề (Họ tên | Ngày sinh | Số CMT | ... |
    // Enabled) và bảng dữ liệu thành hai <table> riêng; ghép hai bảng
    // theo cấu trúc cột thay vì bắt chúng nằm chung một bảng.
    const snapshot = staffTableSnapshot();
    const found = extractStaffFromTables(snapshot);
    if (!found) return null;
    const headerTable = snapshot[found.headerTableIndex];
    const bodyTable = snapshot[found.bodyTableIndex];
    return {
      table: bodyTable.table,
      headerTable: headerTable.table,
      headerRow: found.headerRowIndex >= 0 && headerTable.rows[found.headerRowIndex]
        ? headerTable.rows[found.headerRowIndex].el : null,
      headers: found.headers,
      columnShift: found.columnShift || 0,
      bodyRows: bodyTable.rows,
      employees: found.employees,
    };
  }

  // Các dòng nhân viên đang có trong DOM kèm phần tử dòng, để chọn đúng
  // dòng khi reset. Bỏ hàng tiêu đề và hàng ô lọc.
  function staffDomRows() {
    const found = findStaffTable();
    if (!found) return [];
    return found.employees
      .map((employee) => {
        const el = found.bodyRows[employee.rowIndex]
          ? found.bodyRows[employee.rowIndex].el : null;
        if (el && !employee.employeeCode) {
          const code = el.getAttribute && (
            el.getAttribute("data-manhanvien") ||
            el.getAttribute("data-ma-nhan-vien") ||
            el.getAttribute("data-employee-code") ||
            el.getAttribute("data-id") || el.id || "");
          // jqGrid thường để mã nhân viên ở id dòng; chỉ nhận mã số dài,
          // không lấy id cấu trúc ngắn làm mã người.
          if (/^\d{5,}$/.test(String(code || "").trim())) {
            employee.employeeCode = String(code).trim();
          }
        }
        return { el, employee };
      })
      .filter((r) => r.el);
  }

  // Ô lọc cột của bảng nhân viên jqxGrid: hàng lọc nằm dưới tiêu đề
  // Họ tên/Số CMT, mỗi ô trong một cell. Chỉ nhận ô nhập trong vùng grid
  // chứa bảng nhân viên, map cột theo vị trí cell + tiêu đề đã nhận diện,
  // không lấy ô form Thông tin nhân viên phía trên.
  function staffGridFilterInputs() {
    const found = findStaffTable();
    if (!found) return [];
    const roots = new Set();
    const addRoot = (el) => { if (el) roots.add(el); };
    addRoot(found.headerTable);
    addRoot(found.table);
    let node = found.table;
    for (let i = 0; i < 5 && node && node !== document.body; i++) {
      node = node.parentElement;
      if (!node) break;
      const cls = String(node.className || "");
      if (node.contains(found.headerTable) &&
          /jqx-grid|jqgrid|datagrid|grid/i.test(cls + " " + (node.id || ""))) {
        addRoot(node);
        break;
      }
      if (i < 2) addRoot(node);
    }
    const inputs = [];
    const seen = new Set();
    for (const root of roots) {
      const fields = root.querySelectorAll
        ? Array.from(root.querySelectorAll(
            "input[type='text'], input[type='search'], input:not([type])"))
        : [];
      for (const field of fields) {
        if (seen.has(field) || !isVisible(field) || field.disabled ||
            (field.closest && field.closest("#ttt-panel"))) continue;
        // Ô form nhân viên (Số CMT/Tên nhân viên) không phải ô lọc grid:
        // ô lọc nằm trong hàng/cell của grid hoặc khung filter jqx.
        const cell = field.closest("td, th, [role='gridcell'], " +
          "[role='columnheader'], .jqx-grid-cell, [class*='filter']");
        const inGrid = field.closest(
          ".jqx-grid, [class*='jqx-grid'], .ui-jqgrid, .datagrid, " +
          "[role='grid'], table");
        if (!cell || !inGrid) continue;
        seen.add(field);
        let kind = "";
        const hint = normText([field.placeholder, field.name, field.id,
          field.getAttribute && field.getAttribute("aria-label"),
          field.getAttribute && field.getAttribute("title")].join(" "));
        if (/socmt|so cmt|tendangnhap|ten dang nhap|username|tai khoan/.test(hint)) {
          kind = "username";
        } else if (/hoten|ho ten|tennhanvien|ten nhan vien/.test(hint)) {
          kind = "name";
        }
        if (!kind && cell.parentElement) {
          const siblings = Array.from(cell.parentElement.children || [])
            .filter((el) => /^(TD|TH|DIV|SPAN)$/.test(el.tagName));
          const cellIndex = siblings.indexOf(cell);
          const headerIndex = cellIndex - (found.columnShift || 0);
          kind = staffHeaderKind(found.headers[headerIndex] || "");
        }
        if (kind === "username" || kind === "name") {
          inputs.push({ el: field, kind,
            id: field.id || "", name: field.name || "",
            className: String(field.className || "")
              .replace(/\s+/g, " ").trim() });
        }
      }
    }
    return inputs;
  }

  function dispatchEnterKey(field) {
    for (const type of ["keydown", "keypress", "keyup"]) {
      field.dispatchEvent(new KeyboardEvent(type, {
        bubbles: true, cancelable: true, key: "Enter", code: "Enter",
        which: 13, keyCode: 13,
      }));
    }
  }

  async function waitStaffDomRow(employee, timeoutMs) {
    const deadline = Date.now() + (timeoutMs || 6000);
    while (Date.now() < deadline) {
      if (state.staffCancel) return null;
      const rows = staffDomRows();
      const idx = findStaffRowIndex(rows.map((r) => r.employee), employee);
      if (idx >= 0) return rows[idx].el;
      await sleep(300);
    }
    const rows = staffDomRows();
    const idx = findStaffRowIndex(rows.map((r) => r.employee), employee);
    return idx >= 0 ? rows[idx].el : null;
  }

  // Xóa lọc bảng HIS sau mỗi người/đợt để bảng trở lại toàn bộ danh sách.
  async function clearStaffGridFilter() {
    const inputs = staffGridFilterInputs();
    let cleared = false;
    for (const input of inputs) {
      if (!String(input.el.value || "")) continue;
      setFieldValue(input.el, "");
      dispatchEnterKey(input.el);
      cleared = true;
    }
    if (cleared) await sleep(600);
    return cleared;
  }

  // Ưu tiên lọc bảng HIS: gõ tên đăng nhập vào ô lọc Số CMT (hoặc họ tên
  // vào ô Họ tên) + Enter, dòng đích hiện trong DOM dù grid cuộn ảo.
  async function selectStaffRowByFilter(employee, attempts) {
    const inputs = staffGridFilterInputs();
    const plan = staffGridFilterPlan(employee, inputs);
    if (!plan) {
      attempts.push("lọc bảng: không thấy ô lọc Họ tên/Số CMT");
      return null;
    }
    await clearStaffGridFilter();
    const field = inputs[plan.inputIndex].el;
    setFieldValue(field, plan.value);
    dispatchEnterKey(field);
    const rowEl = await waitStaffDomRow(employee, 7000);
    attempts.push(plan.label + ": " + (rowEl
      ? "đã hiện đúng dòng" : "chưa hiện dòng đích"));
    return rowEl ? { rowEl, method: plan.label } : null;
  }

  // Đồng thời thử jqxGrid/jqGrid API ở MAIN world (api-hook.js):
  // bounddata theo MA_NHANVIEN/SOCMT_NHANVIEN, ensurerowvisible/selectrow.
  function selectStaffRowByGridApi(employee, attempts) {
    return new Promise((resolve) => {
      const token = "staff" + Date.now().toString(36) +
        Math.random().toString(36).slice(2, 8);
      const timer = setTimeout(() => {
        staffGridSelectPending.delete(token);
        attempts.push("jqxGrid API: hết thời gian chờ MAIN world");
        resolve(null);
      }, 5000);
      staffGridSelectPending.set(token, (result) => {
        clearTimeout(timer);
        if (result && Array.isArray(result.attempts)) {
          attempts.push.apply(attempts, result.attempts);
        }
        if (result && result.ok) {
          attempts.push(result.method + ": index " + result.index + "/" +
            result.rowCount);
          resolve({ rowEl: null, method: result.method });
        } else {
          attempts.push("jqxGrid API: " +
            ((result && result.reason) || "không chọn được dòng"));
          resolve(null);
        }
      });
      try {
        window.postMessage({ source: "his-l3-vdh-tool",
          type: "staff-grid-select", token,
          employeeCode: employee.employeeCode || "",
          username: employee.username || "",
          name: employee.name || "" }, window.location.origin);
      } catch (_) {
        clearTimeout(timer);
        staffGridSelectPending.delete(token);
        attempts.push("jqxGrid API: không gửi được yêu cầu MAIN world");
        resolve(null);
      }
    });
  }

  // Chọn đúng dòng nhân viên trong bảng jqxGrid cuộn ảo. Thứ tự:
  // 1) dòng đang hiện trong DOM; 2) lọc ô Số CMT/Họ tên + Enter;
  // 3) jqxGrid/jqGrid API MAIN world selectrow/setSelection;
  // 4) cuộn DOM dự phòng. Trả {rowEl, method, attempts}.
  async function selectStaffRow(employee) {
    const attempts = [];
    const currentRows = staffDomRows();
    let idx = findStaffRowIndex(
      currentRows.map((r) => r.employee), employee);
    if (idx >= 0) {
      attempts.push("dòng đang hiện trong DOM");
      return { rowEl: currentRows[idx].el, method: "dòng đang hiện",
        attempts };
    }
    const byFilter = await selectStaffRowByFilter(employee, attempts);
    if (byFilter) return Object.assign(byFilter, { attempts });
    if (state.staffCancel) return { rowEl: null, method: "", attempts };
    const byApi = await selectStaffRowByGridApi(employee, attempts);
    if (byApi) {
      // selectrow xong dòng đích thường render vào DOM; chờ ngắn để có
      // phần tử dòng bấm chọn/kiểm chứng, không có vẫn kiểm chứng form.
      const rowEl = await waitStaffDomRow(employee, 2500);
      return { rowEl, method: byApi.method, attempts };
    }
    const found = findStaffTable();
    const scroller = found ? scrollableAncestor(found.table) : null;
    if (!scroller) {
      attempts.push("cuộn DOM: không thấy container cuộn");
      return { rowEl: null, method: "", attempts };
    }
    const originalTop = scroller.scrollTop;
    const deadline = Date.now() + 20000;
    let stagnant = 0;
    try {
      scroller.scrollTop = 0;
      scroller.dispatchEvent(new Event("scroll", { bubbles: true }));
      await sleep(300);
      for (let step = 0; step < 100 && Date.now() < deadline; step++) {
        if (state.staffCancel) return { rowEl: null, method: "", attempts };
        const rows = staffDomRows();
        idx = findStaffRowIndex(rows.map((r) => r.employee), employee);
        if (idx >= 0) {
          attempts.push("cuộn DOM tới dòng đích");
          return { rowEl: rows[idx].el, method: "cuộn DOM", attempts };
        }
        const beforeTop = scroller.scrollTop;
        const maxTop = Math.max(0,
          scroller.scrollHeight - scroller.clientHeight);
        if (beforeTop >= maxTop - 2) break;
        scroller.scrollTop = Math.min(maxTop,
          beforeTop + Math.max(240, scroller.clientHeight * 0.9));
        scroller.dispatchEvent(new Event("scroll", { bubbles: true }));
        await sleep(260);
        if (scroller.scrollTop <= beforeTop + 1) stagnant++; else stagnant = 0;
        if (stagnant >= 2) break;
      }
      const rows = staffDomRows();
      idx = findStaffRowIndex(rows.map((r) => r.employee), employee);
      attempts.push("cuộn DOM: " + (idx >= 0
        ? "đã tới dòng đích" : "không render tới dòng đích"));
      return { rowEl: idx >= 0 ? rows[idx].el : null,
        method: idx >= 0 ? "cuộn DOM" : "", attempts };
    } finally {
      const rows = staffDomRows();
      if (findStaffRowIndex(rows.map((r) => r.employee), employee) < 0) {
        scroller.scrollTop = originalTop;
      }
    }
  }

  function staffTotalOnPage() {
    const text = document.body ? (document.body.textContent || "") : "";
    const matches = Array.from(text.matchAll(/Tổng\s*:\s*([\d.,]+)/g));
    const m = matches[matches.length - 1];
    return m ? Number(m[1].replace(/[.,]/g, "")) : 0;
  }

  function scrollableAncestor(el) {
    let node = el ? el.parentElement : null;
    while (node && node !== document.body) {
      if (node.scrollHeight > node.clientHeight + 4 &&
          /(auto|scroll)/.test(getComputedStyle(node).overflowY)) {
        return node;
      }
      node = node.parentElement;
    }
    return null;
  }


  // Dropdown gợi ý tìm tên nhân viên như dropdown hoạt chất: gõ tên
  // không dấu là sổ danh sách nhân viên khớp kèm tên đăng nhập và trạng
  // thái Enabled; bấm chọn một người thì bảng lọc đúng người đó và tick
  // chọn sẵn để reset. Phím lên/xuống, Enter chọn, Esc/bấm ra ngoài đóng.
  function setupStaffDropdown() {
    const input = els.staffSearch;
    const dropdown = els.staffDropdown;
    const wrap = els.groupChecks || input.parentElement;
    let items = [];
    let activeIndex = -1;
    function closeDropdown() {
      dropdown.hidden = true;
      input.setAttribute("aria-expanded", "false");
      input.removeAttribute("aria-activedescendant");
      activeIndex = -1;
    }
    function setActive(index, scroll) {
      activeIndex = index;
      const options = dropdown.querySelectorAll("[data-staff-dropdown-index]");
      options.forEach((option, i) => {
        const active = i === activeIndex;
        option.classList.toggle("ttt-dropdown-active", active);
        option.setAttribute("aria-selected", active ? "true" : "false");
        if (active && scroll && option.scrollIntoView) {
          option.scrollIntoView({ block: "nearest" });
        }
      });
      if (activeIndex >= 0 && options[activeIndex]) {
        input.setAttribute("aria-activedescendant", options[activeIndex].id);
      } else {
        input.removeAttribute("aria-activedescendant");
      }
    }
    function renderDropdown() {
      if (!state.staffLoaded) { closeDropdown(); return; }
      items = staffSuggestions(state.staffEmployees, input.value, 30);
      dropdown.innerHTML = items.map((e, i) =>
        '<div class="ttt-dropdown-item' +
          (e.admin ? " ttt-staff-admin-item" : "") + '"' +
          ' id="ttt-staff-dropdown-option-' + i + '"' +
          ' role="option" aria-selected="false" data-staff-dropdown-index="' + i + '">' +
          '<span class="ttt-dropdown-name"><b>' + esc(e.name) + "</b> · " +
            esc(e.username || "thiếu tên đăng nhập") +
            (e.admin ? " · quản trị" : "") + "</span>" +
          '<span class="ttt-dropdown-count">' +
            (e.enabled === true ? "Active"
              : e.enabled === false ? "Không active" : "Enabled ?") +
          "</span></div>").join("") ||
        '<div class="ttt-dropdown-empty">Không có nhân viên khớp chữ đang gõ.</div>';
      dropdown.hidden = false;
      input.setAttribute("aria-expanded", "true");
      setActive(activeIndex >= 0 && activeIndex < items.length
        ? activeIndex : -1, false);
    }
    function choose(index) {
      const employee = items[index];
      if (!employee) return;
      closeDropdown();
      if (employee.enabled === false) els.staffActive.value = "all";
      input.value = employee.username || employee.name;
      if (employee.selectable) state.staffSelectedKeys.add(employee.key);
      applyStaffFilter();
      setStaffMessage(employee.selectable
        ? "Đã chọn " + employee.name + " (" + employee.username + ")."
        : employee.name + ": không chọn được (thiếu tên đăng nhập/trùng dòng).",
        !employee.selectable);
      input.focus();
    }
    input.addEventListener("focus", renderDropdown);
    input.addEventListener("click", renderDropdown);
    input.addEventListener("input", () => {
      applyStaffFilter();
      activeIndex = -1;
      renderDropdown();
    });
    input.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        if (dropdown.hidden) renderDropdown();
        setActive(moveDropdownIndex(activeIndex,
          e.key === "ArrowDown" ? 1 : -1, items.length), true);
      } else if (e.key === "Enter" && !dropdown.hidden && activeIndex >= 0) {
        e.preventDefault();
        choose(activeIndex);
      } else if (e.key === "Escape" && !dropdown.hidden) {
        e.preventDefault();
        closeDropdown();
      }
    });
    dropdown.addEventListener("mousedown", (e) => {
      const option = e.target.closest("[data-staff-dropdown-index]");
      if (!option) return;
      e.preventDefault();
      choose(Number(option.dataset.staffDropdownIndex));
    });
    dropdown.addEventListener("mouseover", (e) => {
      const option = e.target.closest("[data-staff-dropdown-index]");
      if (option) setActive(Number(option.dataset.staffDropdownIndex), false);
    });
    document.addEventListener("mousedown", (e) => {
      if (wrap && !wrap.contains(e.target)) closeDropdown();
    });
    input.addEventListener("focusout", (e) => {
      if (!wrap || !wrap.contains(e.relatedTarget)) closeDropdown();
    });
  }

  function isStaffLoading() { return isGridLoading(); }

  async function tryLoadStaffApi(onStep) {
    const found = findStaffTable();
    const domCols = found ? mapStaffColumns(found.headers) : null;
    for (const capture of gridCaptureCandidates("staff")) {
      // Bỏ qua cmu_getlist (mảng 0 dòng, không phải danh sách nhân viên).
      if (String(capture.url || "").toLowerCase().includes("cmu_getlist")) {
        continue;
      }
      try {
        if (onStep) onStep("Đang gọi API danh sách nhân viên trong phiên đăng nhập…");
        const colNames = capture.gridConfig && capture.gridConfig.colNames;
        const employees = [];
        const addRows = (rows) => {
          for (const row of rows) {
            const e = staffItemFromApiRow(row, colNames, domCols);
            if (e.name || e.username) employees.push(e);
          }
        };
        // Grid chỉ active (loadOnlyEnabledUser) chỉ còn 9 dòng: luôn gọi
        // lại bỏ tham số đó, pagesize=1000 lấy đủ 423 thay vì tin
        // response đã bắt của grid lọc active.
        let first = null;
        try {
          first = await replayGridCapture(capture, 1, 1000, false, true);
        } catch (_) { first = null; }
        if (!first || !first.rows.length) {
          first = capture.responseText
            ? parseGridApiResponse(capture.responseText) : null;
        }
        if (!first || !first.rows.length) continue;
        if (isInteractionGridData(first.rows, colNames)) continue;
        // API nhân viên phải kiểm bằng họ tên + tên đăng nhập, tuyệt đối
        // không dùng validateCatalogRows (mã VT/hoạt chất) của Dược: lỗi
        // đó làm API nhân viên đúng vẫn bị loại ở bản 0.23.
        const firstItems = first.rows.map((row) =>
          staffItemFromApiRow(row, colNames, domCols));
        if (!validateStaffRows(firstItems).ok) continue;
        let totalRows = first.totalRows || staffTotalOnPage() || first.rows.length;
        // danhsachnhanvien phân trang jqxGrid: response bắt được có thể
        // chỉ là trang đầu. Gọi lại trang 1 với pagesize lớn (đổi
        // pagenum/pagesize/recordstartindex/recordendindex) để lấy đủ;
        // API vẫn cắt trang thì vòng lặp dưới lấy tiếp từng trang cùng
        // kích thước trang đầu.
        if (first.rows.length < totalRows) {
          try {
            const big = await replayGridCapture(capture, 1, 1000, false, true);
            if (big && big.rows.length > first.rows.length &&
                validateStaffRows(big.rows.map((row) =>
                  staffItemFromApiRow(row, colNames, domCols))).ok) {
              first = big;
              totalRows = first.totalRows || totalRows;
            }
          } catch (_) { /* lấy tiếp từng trang ở vòng lặp dưới */ }
        }
        addRows(first.rows);
        const pageSize = Math.max(1, first.rows.length);
        const totalPages = Math.ceil(totalRows / pageSize);
        let error = "";
        for (let page = 2; page <= totalPages && employees.length < totalRows; page++) {
          if (state.staffCancel) break;
          if (onStep) onStep("Đang lấy nhân viên qua API: trang " + page +
            "/" + totalPages + " — đã đọc " + employees.length + " người");
          try {
            const parsed = await replayGridCapture(capture, page, pageSize, false, true);
            if (!parsed.rows.length) break;
            addRows(parsed.rows);
          } catch (e) {
            error = "Kẹt ở bước gọi API nhân viên trang " + page + "/" +
              totalPages + ": " + (e && e.message ? e.message : String(e));
            break;
          }
        }
        let deduped = dedupeStaff(employees);
        const withUsername = () =>
          deduped.filter((e) => e.username).length;
        if (deduped.length && withUsername() < deduped.length) {
          const domFound = findStaffTable();
          if (domFound) deduped = mergeStaffUsernames(deduped, domFound.employees);
        }
        // API thiếu tên đăng nhập hàng loạt thì không nhận: fallback đọc
        // bảng DOM để hiện danh sách check từng người được.
        if (deduped.length && withUsername() >= Math.max(1, deduped.length * 0.5)) {
          return { employees: deduped, total: totalRows, error, source: "api" };
        }
      } catch (_) { /* thử capture khác, rồi fallback DOM */ }
    }
    return null;
  }

  // Load danh sách nhân viên: API grid trong phiên đăng nhập trước; chưa
  // bắt được API thì đọc DOM cuộn ảo (Tổng + dòng đầu là dấu hiệu nạp
  // xong, không chờ pager). Cuộn có giới hạn thời gian/bước, tải thiếu
  // vẫn hiện phần đã tải kèm cảnh báo, không kẹt vô hạn.
  async function loadStaffList(options) {
    const manual = !!(options && options.manual);
    if (pageKind !== "staff" || state.staffRunning || state.staffLoading) return;
    state.staffLoading = true;
    state.staffCancel = false;
    els.staffLoad.disabled = true;
    els.staffLoad.innerHTML = ICONS.refresh +
      "<span>Đang tải danh sách nhân viên…</span>";
    setStaffMessage(manual
      ? "Đang tải lại danh sách nhân viên…"
      : "Đang tự tải danh sách nhân viên…");
    try {
      await refreshUnitName(2);
      requestGridCaptures();
      // Chờ hook phát lại capture/API grid trả về trước khi kết luận chưa
      // bắt được API; bảng Tổng + dòng đầu hiện rõ thì không kẹt chờ lâu.
      for (let i = 0; i < 10 && !gridCaptureCandidates("staff").length; i++) {
        await sleep(300);
        requestGridCaptures();
      }
      const apiResult = await tryLoadStaffApi((text) => setStaffMessage(text));
      if ((!apiResult || !apiResult.employees.length) &&
          claimStaffApiReload(window.sessionStorage)) {
        // Chưa bắt được API: tự load lại trang đúng một lần để hook chạy
        // trước request grid. Cờ sessionStorage sống qua reload nên không
        // vòng lặp; người dùng không cần thao tác.
        setStaffMessage("Chưa bắt được API nhân viên; addon tự tải lại trang " +
          "một lần để bắt API rồi tự load danh sách…");
        await sleep(400);
        window.location.reload();
        return;
      }
      if (apiResult && apiResult.employees.length) {
        clearStaffApiReload(window.sessionStorage);
      }
      let employees;
      let total;
      let loadError = "";
      if (apiResult && apiResult.employees.length) {
        employees = apiResult.employees;
        total = apiResult.total;
        loadError = apiResult.error || "";
      } else {
        setStaffMessage("Chưa bắt được API grid sau lần tự tải lại trang; " +
          "đang đọc bảng nhân viên ngay từ Tổng và dòng đầu đang hiện…");
        const deadline = Date.now() + 8000;
        let found = findStaffTable();
        while (Date.now() < deadline &&
            (!found || !found.employees.length)) {
          await sleep(300);
          found = findStaffTable();
        }
        if (!found || !found.employees.length) {
          if (isStaffPage()) {
            throw new Error("Kẹt ở bước đọc bảng nhân viên sau 8 giây: bảng " +
              "đang hiện nhưng addon chưa đọc được cấu trúc bảng (cột Họ tên, " +
              "Số CMT, Enabled). " + staffDiagnostics() +
              " Chụp màn hình này gửi lại để sửa đúng cấu trúc bảng.");
          }
          throw new Error("Chưa thấy màn hình DM - Nhân viên. Kiểm tra tài " +
            "khoản đã được cấp quyền xem DM - Nhân viên, mở lại trang rồi thử lại. " +
            staffDiagnostics());
        }
        total = staffTotalOnPage();
        setStaffMessage("Đã thấy Tổng " +
          (total ? total.toLocaleString("vi-VN") : "?") + " và " +
          found.employees.length.toLocaleString("vi-VN") +
          " dòng đầu; đang gom danh sách nhân viên…");
        const groups = new Map();
        const collect = () => {
          const snapshot = new Map();
          for (const { employee } of staffDomRows()) {
            if (!snapshot.has(employee.key)) snapshot.set(employee.key, []);
            snapshot.get(employee.key).push(employee);
          }
          for (const [key, list] of snapshot) {
            if (!groups.has(key) || list.length > groups.get(key).length) {
              groups.set(key, list);
            }
          }
        };
        const countLoaded = () =>
          Array.from(groups.values()).reduce((n, l) => n + l.length, 0);
        collect();
        const scroller = scrollableAncestor(found.table);
        const scrollDeadline = Date.now() + 5000;
        if (scroller && total && countLoaded() < total) {
          const originalTop = scroller.scrollTop;
          let guard = 0;
          let stagnant = 0;
          while (guard++ < 40 && countLoaded() < total &&
              Date.now() < scrollDeadline && !state.staffCancel) {
            const beforeTop = scroller.scrollTop;
            const beforeCount = countLoaded();
            scroller.scrollTop = Math.min(scroller.scrollHeight,
              beforeTop + Math.max(240, scroller.clientHeight * 0.9));
            scroller.dispatchEvent(new Event("scroll", { bubbles: true }));
            await sleep(220);
            collect();
            setStaffMessage("Đang cuộn gom danh sách nhân viên: đã đọc " +
              countLoaded().toLocaleString("vi-VN") + "/" +
              total.toLocaleString("vi-VN") + " người…");
            if (countLoaded() <= beforeCount) stagnant++; else stagnant = 0;
            if (stagnant >= 2 ||
                scroller.scrollTop + scroller.clientHeight >=
                  scroller.scrollHeight - 2) {
              collect();
              break;
            }
          }
          scroller.scrollTop = originalTop;
          if (countLoaded() < total && Date.now() >= scrollDeadline) {
            loadError = "cuộn gom dòng nhân viên dừng sau 5 giây";
          }
        }
        employees = dedupeStaff(Array.from(groups.values()).flat());
      }
      state.staffEmployees = employees;
      state.staffTotalOnPage = total || employees.length;
      state.staffLoaded = true;
      state.staffSelectedKeys.clear();
      state.staffPage = 1;
      els.staffSearch.value = "";
      els.staffActive.value = "all";
      els.staffResult.hidden = false;
      els.staffLog.innerHTML = "";
      renderStaffSummary();
      applyStaffFilter();
      if ((total && employees.length < total) || loadError) {
        setStaffMessage("Mới tải được " + employees.length.toLocaleString("vi-VN") +
          (total ? "/" + total.toLocaleString("vi-VN") : "") + " nhân viên" +
          (loadError ? " (" + loadError + ")" : "") +
          ". Vẫn check chọn/reset được trên phần đã tải; bấm Tải lại danh " +
          "sách nhân viên để addon thử lại API/bảng.", true);
      } else {
        setStaffMessage("Đã tải " +
          employees.length.toLocaleString("vi-VN") + " nhân viên.");
      }
    } finally {
      state.staffLoading = false;
      els.staffLoad.disabled = false;
      els.staffLoad.innerHTML = ICONS.refresh +
        "<span>Tải lại danh sách nhân viên</span>";
    }
  }

  function renderStaffSummary() {
    const list = state.staffEmployees;
    const fmt = (n) => n.toLocaleString("vi-VN");
    const active = list.filter((e) => e.enabled === true).length;
    const inactive = list.filter((e) => e.enabled === false).length;
    const admins = list.filter((e) => e.admin).length;
    const blocked = list.filter((e) => !e.selectable).length;
    els.staffSummary.innerHTML =
      "<div>Đã tải <b>" + fmt(list.length) + "</b> nhân viên" +
      (state.staffTotalOnPage
        ? " (HIS ghi Tổng: " + fmt(state.staffTotalOnPage) + ")" : "") +
      " tại <b>" + esc(state.unitName || "đơn vị") + "</b></div>" +
      "<div>Active: <b>" + fmt(active) + "</b> · không active: " + fmt(inactive) +
      " · quản trị: <b>" + fmt(admins) + "</b>" +
      (blocked ? " · không chọn được (thiếu tên đăng nhập/trùng dòng): " +
        fmt(blocked) : "") + "</div>";
  }

  function applyStaffFilter() {
    if (!state.staffLoaded) return;
    state.staffFiltered = filterStaff(state.staffEmployees, {
      query: els.staffSearch.value,
      activeOnly: els.staffActive.value === "active",
    });
    state.staffPage = 1;
    renderStaffTable();
    refreshResetPreview();
  }

  function updateStaffSelectionUi() {
    const selectedTotal = selectedStaff(
      state.staffEmployees, state.staffSelectedKeys).length;
    const selectedFiltered = countSelectedStaffIn(
      state.staffFiltered, state.staffSelectedKeys);
    els.staffSelectedInfo.textContent = "Đã chọn " +
      selectedTotal.toLocaleString("vi-VN") + " người · trong bộ lọc hiện tại " +
      selectedFiltered.toLocaleString("vi-VN") + "/" +
      state.staffFiltered.length.toLocaleString("vi-VN") + " người";
    const checkable = state.staffFiltered
      .filter((e) => e.selectable && !e.admin);
    const checkableSelected = checkable
      .filter((e) => state.staffSelectedKeys.has(e.key)).length;
    els.staffCheckAll.checked = checkable.length > 0 &&
      checkableSelected === checkable.length;
    els.staffCheckAll.indeterminate = checkableSelected > 0 &&
      checkableSelected < checkable.length;
    els.staffCheckAll.disabled = !checkable.length || state.staffRunning;
    els.staffUncheckAll.disabled = !selectedTotal || state.staffRunning;
  }

  function renderStaffTable() {
    const pageInfo = staffPageInfo(state.staffFiltered.length,
      state.staffPage, state.staffPageSize);
    const totalPages = pageInfo.totalPages;
    state.staffPage = pageInfo.page;
    const rows = state.staffFiltered.slice(pageInfo.start, pageInfo.end);
    els.staffTbody.innerHTML = rows.map((e) => {
      const note = e.admin ? "Tài khoản quản trị — tick riêng"
        : !e.username ? "Thiếu tên đăng nhập — không chọn được"
        : e.duplicate ? "Trùng họ tên + tên đăng nhập — không chọn được" : "";
      return "<tr" + (e.admin ? ' class="ttt-staff-admin-row"' : "") + ">" +
        "<td><input type='checkbox' data-staff-select='" + esc(e.key) +
          "' aria-label='Chọn nhân viên " + esc(e.name) + "'" +
          (state.staffSelectedKeys.has(e.key) ? " checked" : "") +
          (!e.selectable || state.staffRunning ? " disabled" : "") + "></td>" +
        "<td><b>" + esc(e.name) + "</b><br><span class='ttt-sub'>" +
          esc(e.username || "—") + "</span>" +
          (note ? "<br><span class='ttt-staff-note'>" + esc(note) + "</span>" : "") +
          "</td>" +
        "<td>" + esc([e.title, e.position].filter(Boolean).join(" / ") || "—") + "</td>" +
        "<td>" + (e.enabled === true
          ? "<span class='ttt-badge ttt-badge-green'>Active</span>"
          : e.enabled === false
            ? "<span class='ttt-badge ttt-badge-yellow'>Không active</span>"
            : "<span class='ttt-sub'>Không rõ</span>") + "</td>" +
        "</tr>";
    }).join("") ||
      "<tr><td colspan='4'>Không có nhân viên nào khớp bộ lọc.</td></tr>";
    els.staffPageInfo.textContent = "Trang " + state.staffPage + "/" + totalPages +
      " · " + state.staffFiltered.length.toLocaleString("vi-VN") + " người";
    els.staffPrev.disabled = state.staffPage <= 1;
    els.staffNext.disabled = state.staffPage >= totalPages;
    updateStaffSelectionUi();
  }

  function refreshResetPreview() {
    if (!els.staffPreview) return;
    const chosen = selectedStaff(state.staffEmployees, state.staffSelectedKeys);
    const plan = planReset(chosen);
    if (!chosen.length) {
      els.staffPreview.textContent = "Chưa chọn nhân viên nào.";
    } else {
      els.staffPreview.textContent = "Đã chọn " + chosen.length + " người" +
        (plan.admins.length ? " · quản trị: " + plan.admins.length : "") +
        (plan.inactive.length ? " · không active: " + plan.inactive.length : "") +
        ".";
    }
    els.staffStart.disabled = state.staffRunning || state.staffLoading ||
      !chosen.length;
    els.staffStart.innerHTML = ICONS.key + "<span>" + (chosen.length
      ? "Reset mật khẩu (" + chosen.length + " người)" : "Reset mật khẩu") +
      "</span>";
    updateStaffSelectionUi();
  }

  function staffLogLine(text) {
    const line = document.createElement("div");
    line.textContent = text;
    els.staffLog.appendChild(line);
    els.staffLog.scrollTop = els.staffLog.scrollHeight;
  }

  function visibleStaffDialog() {
    for (const el of hostElements(
        "[role='alertdialog'], [role='dialog'], .modal, .ui-dialog, .swal2-popup")) {
      if (!isVisible(el)) continue;
      const text = (el.innerText || "").replace(/\s+/g, " ").trim();
      if (text) return { el, text };
    }
    return null;
  }

  function visibleStaffToast() {
    for (const el of hostElements(
        "[role='alert'], .toast, .alert, .notification, .swal2-toast")) {
      if (!isVisible(el)) continue;
      const text = (el.innerText || "").replace(/\s+/g, " ").trim();
      if (text && text.length < 500) return text;
    }
    return "";
  }

  function clickDialogButton(dialogEl, labels) {
    const buttons = Array.from(dialogEl.querySelectorAll(
      "button, input[type='button'], input[type='submit'], a"))
      .filter((b) => isVisible(b));
    const btn = buttons.find((b) =>
      labels(normText(b.innerText || b.value || "")));
    if (btn) { btn.click(); return true; }
    return false;
  }

  // Đã chọn đúng dòng chưa: form Thông tin nhân viên nạp đúng người.
  // DevTools HIS thật xác nhận input#ma_nhanvien (name="ma_nhanvien",
  // disabled, data-value là mã số) giữ MA_NHANVIEN — id duy nhất bên
  // Nhân viên; ô Số CMT chứa SOCMT_NHANVIEN (tên đăng nhập).
  function staffRowVerified(rowEl, employee) {
    const fields = hostElements("input:not([type='hidden']), textarea");
    const values = fields.map((f) => normText(f.value || ""));
    const hasName = !!employee.name &&
      values.some((v) => v.includes(normText(employee.name)));
    const hasUsername = !!employee.username &&
      values.includes(normText(employee.username));
    const codeField = fields.find((f) =>
      f.id === "ma_nhanvien" || f.name === "ma_nhanvien");
    if (employee.employeeCode) {
      if (!codeField) return false;
      const formCode = normText(codeField.value ||
        (codeField.getAttribute && codeField.getAttribute("data-value")) ||
        "");
      // Bắt buộc #ma_nhanvien khớp MA_NHANVIEN id, kèm họ tên hoặc
      // SOCMT_NHANVIEN corroborate khi có dữ liệu đó, mới được bấm
      // input#resetmk của HIS.
      return formCode === normText(employee.employeeCode) &&
        (hasName || hasUsername || (!employee.name && !employee.username));
    }
    const hasEmployeeCode = !!employee.employeeCode &&
      values.includes(normText(employee.employeeCode));
    if (hasUsername || hasEmployeeCode) return true;
    const cls = String((rowEl && rowEl.className) || "").toLowerCase();
    const selected = (rowEl && rowEl.getAttribute &&
      rowEl.getAttribute("aria-selected") === "true") ||
      /(selected|active|highlight|current)/.test(cls);
    return hasName && selected;
  }

  // Xóa lọc phòng ban trên form: chọn nhân viên thứ nhất HIS chuyển
  // Phòng ban của form về phòng ban người đó và grid lọc theo phòng ban
  // ấy, người thứ hai khác phòng ban biến mất khỏi bounddata. Đặt lại
  // ô Phòng ban/khoa về rỗng/tất cả + change trước khi Reload.
  function clearStaffDepartmentFilter() {
    let cleared = false;
    const fields = hostElements("select, input:not([type='hidden'])");
    for (const el of fields) {
      if (!isVisible(el) || el.disabled) continue;
      const hint = normText([el.id, el.name,
        el.getAttribute && el.getAttribute("aria-label"),
        el.getAttribute && el.getAttribute("title")].join(" "));
      const row = el.closest("tr, div, td");
      const rowText = normText(row ? row.innerText || row.textContent : "");
      const isDept = /phongban|phong ban|khoa|department/.test(hint) ||
        (rowText.startsWith("phong ban") && el.tagName === "SELECT");
      if (!isDept) continue;
      if (el.tagName === "SELECT") {
        const empty = Array.from(el.options || []).find((o) =>
          !String(o.value || "").trim() ||
          /tat ca|toan bo|chon phong/.test(normText(o.textContent)));
        const target = empty ? empty.value : "";
        if (el.value !== target) {
          el.value = target;
          el.dispatchEvent(new Event("input", { bubbles: true }));
          el.dispatchEvent(new Event("change", { bubbles: true }));
          cleared = true;
        }
      } else if (String(el.value || "").trim()) {
        setFieldValue(el, "");
        el.dispatchEvent(new Event("change", { bubbles: true }));
        cleared = true;
      }
    }
    return cleared;
  }

  // Nạp lại danh sách nhân viên đầy đủ: xóa lọc cột + lọc phòng ban +
  // bỏ Chỉ active, bấm Reload HIS, chờ capture danhsachnhanvien không
  // loadOnlyEnabledUser đủ expected dòng (423) sau thời điểm bấm; chưa
  // đủ thì gọi lại API đầy đủ (bỏ khoa/phòng ban) bổ sung MA_PHONGBAN
  // để dự phòng reset_matkhau không kẹt người sau.
  async function reloadStaffGridFull(rows, reason) {
    const attempts = [];
    const expected = Math.max(rows.length, state.staffEmployees.length, 1);
    await clearStaffGridFilter().catch(() => {});
    if (clearStaffDepartmentFilter()) {
      attempts.push("đã xóa lọc phòng ban");
    }
    const checkbox = hostElements("input[type='checkbox']").find((el) => {
      if (!isVisible(el)) return false;
      const label = el.closest("label") ||
        (el.parentElement && el.parentElement);
      const text = normText(label ? label.innerText || label.textContent : "");
      return text.includes("chi hien thi nhan vien active") ||
        text.includes("only active") || text.includes("loadonlyenableduser");
    });
    if (checkbox && checkbox.checked) {
      checkbox.click();
      attempts.push("đã bỏ chọn Chỉ hiển thị nhân viên active");
    }
    const since = Date.now();
    const reloadBtn = hostElements("button, input[type='button']").find((el) =>
      isVisible(el) && normText(el.innerText || el.value || "") === "reload");
    if (reloadBtn) {
      reloadBtn.click();
      attempts.push("đã bấm Reload danh sách nhân viên");
    }
    let fullRows = 0;
    const deadline = Date.now() + 8000;
    while (Date.now() < deadline && !state.staffCancel) {
      requestGridCaptures();
      await sleep(400);
      for (const capture of state.gridCaptures) {
        fullRows = Math.max(fullRows,
          staffFullListCaptureRows(capture, expected, since));
      }
      if (fullRows >= expected) break;
    }
    if (fullRows >= expected) {
      attempts.push("grid đã nạp lại danh sách đầy đủ " + fullRows + " dòng");
    }
    const missingDept = rows.some((e) => !e.departmentCode);
    if (fullRows < expected || missingDept ||
        state.staffEmployees.length < rows.length) {
      const apiResult = await tryLoadStaffApi((text) => setStaffMessage(text))
        .catch(() => null);
      if (apiResult && apiResult.employees.length) {
        const byCode = new Map(apiResult.employees.map((e) =>
          [normText(e.employeeCode), e]));
        let staffStopBatch = false;
      for (let staffIndex = 0; staffIndex < rows.length; staffIndex++) {
        const employee = rows[staffIndex];
          const fresh = byCode.get(normText(employee.employeeCode));
          if (fresh && !employee.departmentCode) {
            employee.departmentCode = fresh.departmentCode || "";
          }
        }
        if (apiResult.employees.length > state.staffEmployees.length) {
          const selected = new Set(state.staffSelectedKeys);
          state.staffEmployees = apiResult.employees;
          state.staffSelectedKeys = selected;
          applyStaffFilter();
        }
        attempts.push("đã gọi lại API danhsachnhanvien đầy đủ " +
          apiResult.employees.length + " dòng (bỏ lọc phòng ban/active)");
        fullRows = Math.max(fullRows, apiResult.employees.length);
      }
    }
    // Không ghi dòng nạp lại danh sách vào nhật ký tiến trình.
    return attempts;
  }

  // Trước đợt reset bảo đảm grid nạp đủ 423, không lọc phòng ban/active.
  async function ensureStaffGridFull(rows) {
    return reloadStaffGridFull(rows, "");
  }

  // Dự phòng khi không chọn được dòng grid: gọi cùng phiên API HIS đã
  // bắt thật GET /web_his/reset_matkhau?manv=MA_NHANVIEN&
  // maphongban=MA_PHONGBAN, đúng phạm vi đã xác nhận, một lần duy nhất.
  async function resetStaffViaApi(employee, attempts) {
    const path = staffResetApiUrl(employee);
    if (!path) return null;
    attempts.push("dự phòng API reset_matkhau theo MA_NHANVIEN/MA_PHONGBAN");
    let response;
    try {
      response = await fetch(new URL(path, window.location.href).href,
        { method: "GET", credentials: "include" });
    } catch (e) {
      const err = new Error("API dự phòng reset_matkhau lỗi mạng: " +
        (e && e.message ? e.message : String(e)));
      err.skip = true; err.attempts = attempts; err.method = "API reset_matkhau";
      throw err;
    }
    if (!response.ok) {
      const err = new Error("API dự phòng reset_matkhau trả HTTP " +
        response.status + ", không lặp lại");
      err.skip = true; err.attempts = attempts; err.method = "API reset_matkhau";
      throw err;
    }
    return { ok: true, method: "API reset_matkhau", attempts,
      message: "HIS API reset_matkhau trả HTTP " + response.status };
  }

  // Reset một người: chọn đúng dòng trong bảng HIS (khớp họ tên + tên
  // đăng nhập duy nhất), bấm nút Reset mật khẩu của HIS, đọc hộp thoại.
  // Chỉ xác nhận hộp thoại khi hộp nhắc đúng người đang reset; hộp lạ
  // hoặc lỗi thì ném lỗi fatal để dừng toàn bộ. Không chắc dòng thì ném
  // lỗi skip để bỏ qua người đó.
  async function resetOneStaff(employee) {
    const selection = await selectStaffRow(employee);
    const rowEl = selection.rowEl;
    const method = selection.method || "";
    const attempts = selection.attempts || [];
    if (!rowEl && !method) {
      const viaApi = await resetStaffViaApi(employee, attempts);
      if (viaApi) return viaApi;
      const err = new Error("không tìm thấy đúng một dòng khớp họ tên + " +
        "tên đăng nhập cột Số CMT (hoặc mã nhân viên) sau khi lọc bảng/" +
        "jqxGrid API/cuộn bảng HIS");
      err.skip = true;
      err.attempts = attempts;
      throw err;
    }
    if (rowEl) {
      rowEl.scrollIntoView({ block: "center" });
      await sleep(300);
      rowEl.click();
      await sleep(700);
      if (!staffRowVerified(rowEl, employee)) {
        rowEl.dispatchEvent(new MouseEvent("dblclick",
          { bubbles: true, cancelable: true }));
        await sleep(700);
      }
    } else {
      // jqxGrid selectrow không để lại phần tử dòng: chờ form nạp người.
      await sleep(700);
    }
    if (!staffRowVerified(rowEl, employee)) {
      const viaApi = await resetStaffViaApi(employee, attempts);
      if (viaApi) return viaApi;
      const err = new Error("chọn dòng bằng " + (method || "DOM") +
        " xong chưa kiểm chứng được form đã nạp đúng người này " +
        "(#ma_nhanvien phải khớp MA_NHANVIEN id), không bấm Reset " +
        "để tránh reset nhầm");
      err.skip = true;
      err.attempts = attempts;
      err.method = method;
      throw err;
    }
    const resetBtn = findHisResetButton();
    if (!resetBtn) {
      const err = new Error("không tìm thấy nút Reset mật khẩu thật của HIS " +
        '(input#resetmk[name="resetmk"]) đang bật trên form');
      err.fatal = true;
      err.attempts = attempts;
      err.method = method;
      throw err;
    }
    const baselineDialog = visibleStaffDialog();
    const baselineText = baselineDialog ? baselineDialog.text : "";
    resetBtn.click();
    let confirmedText = "";
    let confirmedAt = 0;
    const start = Date.now();
    while (Date.now() - start < 12000) {
      await sleep(400);
      const dialog = visibleStaffDialog();
      if (dialog && dialog.text !== baselineText) {
        const cls = classifyResetDialog(dialog.text, employee);
        if (cls.action === "confirm" && !confirmedText) {
          const clicked = clickDialogButton(dialog.el,
            (label) => isConfirmButtonLabel(label));
          if (!clicked) {
            const err = new Error("HIS hiện hộp xác nhận đúng người nhưng " +
              "không tìm thấy nút xác nhận rõ ràng: " + cls.message.slice(0, 300));
            err.fatal = true;
      err.attempts = attempts;
      err.method = method;
            throw err;
          }
          confirmedText = cls.message;
          confirmedAt = Date.now();
          continue;
        }
        if (cls.action === "success") {
          clickDialogButton(dialog.el, (label) =>
            ["ok", "dong", "dong y", "xac nhan"].includes(label));
          return { ok: true, method, attempts,
            message: "HIS báo: " + cls.message.slice(0, 300) };
        }
        const err = new Error((cls.action === "error"
          ? "HIS báo lỗi: " : "HIS hiện hộp thoại lạ, chưa bấm gì thêm: ") +
          cls.message.slice(0, 300));
        err.fatal = true;
      err.attempts = attempts;
      err.method = method;
        throw err;
      }
      if (confirmedText && !dialog && Date.now() - confirmedAt > 1500) {
        return { ok: true, method, attempts,
          message: "đã xác nhận hộp thoại của HIS (" +
            confirmedText.slice(0, 200) + "), hộp đã đóng, HIS không báo lỗi" };
      }
      const toast = visibleStaffToast();
      if (toast) {
        const cls = classifyResetDialog(toast, employee);
        if (cls.action === "success") {
          return { ok: true, method, attempts,
            message: "HIS báo: " + cls.message.slice(0, 300) };
        }
        if (cls.action === "error") {
          const err = new Error("HIS báo lỗi: " + cls.message.slice(0, 300));
          err.fatal = true;
          err.attempts = attempts;
          err.method = method;
          throw err;
        }
      }
    }
    return { noFeedback: true, method, attempts };
  }

  // Admin chỉ check chọn và bấm Reset mật khẩu. Sau một lần xác nhận
  // phạm vi, addon tự chọn đúng dòng, bấm nút HIS, xác nhận hộp đúng
  // người và ghi nhật ký từng người; hộp lạ/lỗi/không phản hồi là dừng.
  async function resetStaff() {
    if (state.staffRunning || state.staffLoading || pageKind !== "staff") return;
    if (!isStaffPage()) {
      setStaffMessage("Chưa thấy màn hình DM - Nhân viên. Mở lại trang rồi thử lại.", true);
      return;
    }
    const rows = selectedStaff(state.staffEmployees, state.staffSelectedKeys);
    if (!rows.length) {
      setStaffMessage("Chưa chọn nhân viên nào. Check chọn hoặc Check all rồi bấm Reset mật khẩu.", true);
      return;
    }
    const plan = planReset(rows);
    const scope = "Reset mật khẩu cho " + rows.length +
      " nhân viên đã chọn tại " + (state.unitName || "đơn vị") + "?" +
      (plan.admins.length ? " CẢNH BÁO: có " + plan.admins.length +
        " tài khoản quản trị: " +
        plan.admins.map((e) => e.name + " (" + e.username + ")").join(", ") + "." : "") +
      (plan.inactive.length ? " Trong đó " + plan.inactive.length +
        " người không active." : "") +
      " Mật khẩu sau reset do HIS quy định, addon không biết/không lưu.";
    if (!window.confirm(scope)) {
      setStaffMessage("Đã hủy, chưa reset người nào.");
      return;
    }
    state.staffRunning = true;
    state.staffCancel = false;
    els.staffStop.hidden = false;
    els.staffStart.disabled = true;
    els.staffLoad.disabled = true;
    let ok = 0;
    try {
      await ensureStaffGridFull(rows);
      let staffStopBatch = false;
      for (let staffIndex = 0; staffIndex < rows.length; staffIndex++) {
        const employee = rows[staffIndex];
        if (state.staffCancel) {
          staffLogLine("Đã dừng theo yêu cầu. Đã reset " + ok + "/" +
            rows.length + " người.");
          break;
        }
        try {
          const result = await resetOneStaff(employee);
          const methodNote = result.method
            ? " Cách khớp: " + result.method + "." : "";
          if (result.noFeedback) {
            staffLogLine(staffResetErrorLogLine(employee,
              "HIS không báo kết quả, kiểm tra tài khoản này trước khi reset tiếp", false));
            staffStopBatch = true;
            break;
          }
          ok++;
          state.staffSelectedKeys.delete(employee.key);
          staffLogLine(staffResetSuccessLogLine(employee));
        } catch (e) {
          const msg = e && e.message ? e.message : String(e);
          if (e && e.skip) {
            staffLogLine(staffResetErrorLogLine(employee, msg, true));
            continue;
          }
          staffLogLine(staffResetErrorLogLine(employee, msg, false));
          staffStopBatch = true;
          break;
        } finally {
          // Sau mỗi người (kể cả lỗi/bị bỏ qua), trước người tiếp theo:
          // HIS đã lọc grid về phòng ban người vừa chọn nên phải xóa
          // lọc phòng ban/Reload nạp lại đủ 423, chờ bounddata đủ;
          // grid vẫn lọc thì người sau dự phòng API reset_matkhau.
          if (!staffStopBatch && !state.staffCancel &&
              staffIndex < rows.length - 1) {
            await reloadStaffGridFull(rows,
              employee.name + " (" + employee.username + ")")
              .catch(() => {});
          } else {
            await clearStaffGridFilter().catch(() => {});
          }
        }
      }
      setStaffMessage("Reset xong: " + ok + "/" + rows.length +
        " người. Xem nhật ký từng người trong panel.");
    } finally {
      state.staffRunning = false;
      els.staffStop.hidden = true;
      els.staffLoad.disabled = false;
      renderStaffTable();
      refreshResetPreview();
    }
  }

  // ---------- Khởi động ----------
  async function init() {
    if (!state.panelVisibilityTouched && typeof chrome !== "undefined" &&
        chrome.storage && chrome.storage.local) {
      try {
        const saved = await chrome.storage.local.get(PANEL_HIDDEN_KEY);
        if (!state.panelVisibilityTouched) {
          state.panelVisible = panelVisibleFromSaved(saved);
        }
      } catch (_) { /* mặc định mở sidepanel */ }
    }
    buildPanel();
    renderDrugProgress();
    updateDrugActionButtons();
    els.screen.textContent = screenLabel(pageKind);
    // Tự kiểm tra bản mới khi mở panel, chạy nền không chặn đọc danh mục.
    refreshUpdate(false);
    // Cờ quay về sau Load ở trang dược vật tư dùng đúng một lần ngay từ
    // đầu lượt vào trang này; không có cờ là vào mới qua Menu/module.
    state.drugInteractionReturn = pageKind === "interaction" && storageArea
      ? await consumeInteractionReturnAsync(storageArea) : false;
    // Hàng chờ Thêm tương tác sau reload vì nút Thêm ẩn/disabled: giữ
    // lựa chọn/cặp còn lại, không tự Load DM đè lên.
    state.pendingAddQueue = pageKind === "interaction" && storageArea
      ? await loadAddQueueAsync(storageArea) : null;
    if (state.pendingAddQueue) state.drugInteractionReturn = true;
    const restored = pageKind === "staff" ? false : await restoreSavedResult();
    if (pageKind !== "staff") {
      const savedWorkflow = storageArea
        ? await loadWorkflowAsync(storageArea) : null;
      if (restored) {
        state.drugPhase = "loaded";
        renderDrugProgress();
      } else if (savedWorkflow) {
        renderWorkflow(savedWorkflow.step, savedWorkflow.detail);
      } else {
        renderDrugProgress();
      }
    }
    if (pageKind === "staff") {
      // Không chờ cổng nhận diện trang: bảng hiện rõ mà cổng chờ hết 20
      // giây là lỗi bản cũ. Vào thẳng route Nhân viên là tự tải ngay;
      // API tự reload một lần, fallback đọc bảng + chẩn đoán khi lỗi.
      if (storageArea) await consumeStaffAutoRunAsync(storageArea);
      refreshUnitName(12).then((name) => {
        if (!name && els.unit) els.unit.textContent = "Chưa đọc được tên đơn vị";
      }).catch(() => {});
      setStaffMessage("Đang tự tải danh sách nhân viên…");
      loadStaffList({ auto: true }).catch((err) => setStaffMessage(
        err && err.message ? err.message : String(err), true));
      renderApiCaptureDiagnostics();
      return;
    }
    const deadline = Date.now() + 20000;
    while (Date.now() < deadline) {
      state.unitName = readUnitName() || state.unitName;
      if (state.unitName) els.unit.textContent = state.unitName;
      if (isRecognizedPage()) {
        if (!state.unitName) {
          refreshUnitName(12).then((name) => {
            if (!name && els.unit) {
              els.unit.textContent = "Chưa đọc được tên đơn vị";
            }
          }).catch(() => {});
        }
        if (pageKind === "catalog" && storageArea &&
            await consumeAutoRunAsync(storageArea)) {
          // Cùng một tab vừa chuyển sang DM - Dược - Vật tư: tự lấy danh
          // mục, gán xong tự quay về DM - Tương tác thuốc.
          state.drugPhase = "loading";
          await setWorkflow("load");
          run().catch(() => {});
        } else if (pageKind === "staff") {
          // Tự vào/tự load: mở từ panel/icon addon có cờ tự chạy, vào thẳng
          // route cũng tự tải danh sách ngay khi bảng HIS sẵn sàng.
          if (storageArea) await consumeStaffAutoRunAsync(storageArea);
          setStaffMessage("Đang tự tải danh sách nhân viên…");
          loadStaffList({ auto: true }).catch((err) => setStaffMessage(
            err && err.message ? err.message : String(err), true));
        } else if (pageKind === "interaction") {
          state.drugPageRecognized = true;
          if (state.pendingAddQueue) {
            // Kiểm tra lại nút Thêm trước khi điền cặp đang chờ; vẫn
            // ẩn/disabled sau reload thì dừng, không reload nữa.
            state.drugAutoLoadStarted = true;
            renderDrugProgress();
            resumePendingAddQueueOrAutoLoad().catch(() => {});
          } else if (state.drugInteractionReturn) {
            // Vừa quay về sau khi Load ở DM - Dược - Vật tư: giữ kết quả
            // đã gán, không tự Load lại.
            state.drugAutoLoadStarted = true;
            renderDrugProgress();
          } else {
            // Vào mới qua Menu Tương tác thuốc/module: tự Load DM luôn,
            // không cần nhấn Lấy DM (panel đang tắt thì chờ mở lại).
            renderDrugProgress();
            autoLoadInteractionOnce().catch(() => {});
          }
        }
        return;
      }
      await sleep(500);
    }
    els.unit.textContent = state.unitName || "Chưa đọc được tên đơn vị";
    if (pageKind === "catalog" && storageArea) {
      await clearAutoRunAsync(storageArea);
    }
    if (pageKind === "staff" && storageArea) {
      await clearStaffAutoRunAsync(storageArea);
    }
    if (pageKind === "staff") {
      setStaffMessage(pageTextIncludes("Thông tin nhân viên")
        ? "Màn hình DM - Nhân viên đang hiện nhưng addon chưa nhận diện " +
          "được bảng nhân viên. Bấm Tải lại danh sách nhân viên; nếu vẫn " +
          "lỗi, chụp màn hình gửi lại để sửa đúng cấu trúc bảng. " +
          staffDiagnostics()
        : "Chưa thấy màn hình DM - Nhân viên. Nếu tài khoản chưa được cấp " +
          "quyền xem màn hình này, hãy đề nghị quản trị đơn vị cấp quyền " +
          "rồi mở lại trang.", true);
    } else {
      setMessage(pageKind === "catalog"
        ? "Chưa thấy trang DM - Dược - Vật tư. Nếu tài khoản chưa được " +
          "cấp quyền xem danh mục này, hãy đề nghị quản trị đơn vị cấp quyền " +
          "rồi mở lại trang."
        : "Chưa thấy màn hình DM - Tương tác thuốc. Nếu tài khoản chưa được " +
          "cấp quyền xem màn hình này, hãy đề nghị quản trị đơn vị cấp quyền " +
          "rồi mở lại trang.", true);
    }
  }

  const startInit = () => { init().catch(() => {}); };
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", startInit);
  } else {
    startInit();
  }
})();
