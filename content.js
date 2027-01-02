// His L3 - VDH Tool — bản test 0.79 (VDH Titanium Admin 2.0, Side Panel thật)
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
  // 0.77: form nhà sản xuất ngầm ẩn (iframe display:none trong trang
  // chức năng đang hoạt động). Không mở tab/link nhìn thấy, không
  // điều hướng tab người dùng; frame ẩn không gửi snapshot, không
  // giành Side Panel.
  const isHiddenManufacturerFrame =
    /hisL3HiddenManufacturer/.test(window.location.hash || "");
  if (!pageKind) return;
  // Chống tiêm trùng: cùng phiên bản đã có panel thì bỏ qua; bản mới hơn
  // (cập nhật addon khi tab HIS đang mở) thì gỡ panel cũ mồ côi rồi dựng
  // lại, listener bản mới nhận lệnh toggle. Thư viện đã bọc IIFE guard
  // nên tiêm lại không khai báo trùng const SYNONYMS/BYT_PAIRS/...
  const existingPanel = document.getElementById("ttt-panel");
  if ((existingPanel || globalThis.__hisL3VdhToolContentActive) &&
      globalThis.__hisL3VdhToolContentVersion === "0.79.0") {
    if (typeof globalThis.__hisL3VdhToolReconnect === "function") {
      globalThis.__hisL3VdhToolReconnect();
    }
    return;
  }
  if (existingPanel) existingPanel.remove();
  globalThis.__hisL3VdhToolContentVersion = "0.79.0";
  globalThis.__hisL3VdhToolContentActive = true;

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
    panelVisible: false,
    sidepanelConnected: false,
    autoDeferred: false,
    panelVisibilityTouched: false,
    catalogPartial: "",
    drugAutoLoadStarted: false,
    drugPageRecognized: false,
    drugInteractionReturn: false,
    pendingAddQueue: null,
    addQueueContext: null,
    layVatTuCache: new Map(),
    yearEndBooks: [],
    yearEndOriginUnit: "",
    yearEndSelected: new Set(),
    yearEndFiltered: [],
    paramUnits: [],
    paramUnitsLoaded: false,
    paramUnitsLoading: false,
    paramSelected: new Set(),
    paramFiltered: [],
    paramRunning: false,
    paramPaused: false,
    paramStopped: false,
    paramFailed: 0,
    paramTaskText: "",
    paramImportedHistory: {},
    psRunning: false,
    psStopped: false,
    psResults: [],
    psSearchType: "bhyt",
    noticeRunning: false,
    noticeLoaded: false,
    noticeActiveList: [],
    noticeBanner: "",
    yearEndRoute: 0,
    yearEndLoaded: false,
    yearEndLoading: false,
    yearEndRunning: false,
    yearEndPaused: false,
    yearEndStopped: false,
    activeModule: "staff",
    drawerOpen: false,
    drawerTab: "tasks",
    apiFilter: "",
    expandedPairKey: "",
    yearEndStep: 1,
    yearEndFailedUnits: [],
    yearEndLastResult: null,
    staffFailed: 0,
    drugFunction: pageKind === "dmdc" ? "dmdc" : pageKind === "ngoaidm" ? "ngoaidm" : "interaction",
    dmdcRows: [], dmdcSelected: new Set(), dmdcRunning: false,
    dmdcPaused: false, dmdcStopped: false, dmdcFailed: 0,
    dmdcTaskText: "", dmdcPreviewKey: "",
    ngoaidmRows: [], ngoaidmSelected: new Set(), ngoaidmRunning: false,
    ngoaidmPaused: false, ngoaidmStopped: false, ngoaidmFailed: 0,
    ngoaidmTaskText: "", ngoaidmPreviewKey: "",
    manufacturerKnown: new Map(), manufacturerEnsurePromise: null,
    hisNativeAddBypass: false, hisNativeAddBusy: false,
    staffTaskText: "",
    taskHistory: [],
    auditEntries: [], auditTasks: [], auditLoaded: false,
    auditFilter: { query: "", feature: "all", kind: "all", result: "all" },
    auditDetailId: "", auditRollbackTaskId: "",
    auditRollbackSelected: new Set(), auditBusy: false,
    auditCurrentTask: {}, auditFeatureOverride: "",
    runs: {
      staff: createRunProgress("staff", 0),
      interaction: createRunProgress("interaction", 0),
      dmdc: createRunProgress("dmdc", 0),
      ngoaidm: createRunProgress("ngoaidm", 0),
      yearend: createRunProgress("yearend", 0),
      params: createRunProgress("params", 0),
    },
  };

  const currentVersion = (typeof chrome !== "undefined" && chrome.runtime &&
    chrome.runtime.getManifest)
    ? chrome.runtime.getManifest().version : "0.79.0";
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
  function setPanelVisible(visible) {
    // 0.62: panelVisible = Chrome Side Panel đang mở/kết nối. Không còn
    // overlay trong trang HIS, không ghi nhớ trạng thái ẩn.
    state.panelVisible = visible !== false;
    state.panelVisibilityTouched = true;
    return state.panelVisible;
  }
  // ---- Cầu nối Chrome Side Panel thật ----
  // UI render trong sidepanel.html (panel của Chrome, không che trang).
  // Content giữ cây panel tách rời (detached, không gắn vào document
  // HIS), gửi snapshot HTML + trạng thái ô nhập cho sidepanel, nhận lại
  // sự kiện click/input/change/scroll/keydown và phát vào đúng phần tử.
  // Mọi luồng Nhân viên/Dược/Cuối năm giữ nguyên hành vi cũ.
  const SIDEPANEL_SNAPSHOT_TYPE = "his-l3-vdh-tool.sidepanel-snapshot";
  const SIDEPANEL_EVENT_TYPE = "his-l3-vdh-tool.sidepanel-event";
  const SIDEPANEL_CONNECT_TYPE = "his-l3-vdh-tool.sidepanel-connect";
  const SIDEPANEL_CLOSE_TYPE = "his-l3-vdh-tool.sidepanel-close";
  const SIDEPANEL_COPY_TYPE = "his-l3-vdh-tool.sidepanel-copy";
  const DMDC_IMPORT_TYPE = "his-l3-vdh-tool.dmdc-import";
  const NGOAIDM_IMPORT_TYPE = "his-l3-vdh-tool.ngoaidm-import";
  const PARAM_IMPORT_TYPE = "his-l3-vdh-tool.param-import";
  const DOWNLOAD_TYPE = "his-l3-vdh-tool.download-file";
  let snapshotTimer = null;
  function panelSnapshot() {
    if (!els.panel) return null;
    const clone = els.panel.cloneNode(true);
    const logo = clone.querySelector(".ttt-logo");
    if (logo) logo.removeAttribute("src");
    const fields = [];
    els.panel.querySelectorAll("input, select, textarea").forEach((el, i) => {
      fields.push({ i, id: el.id || "",
        value: el.type === "file" ? "" : el.value,
        checked: !!el.checked, indeterminate: !!el.indeterminate,
        disabled: !!el.disabled });
    });
    return { html: clone.outerHTML, fields,
      theme: state.theme, pageKind,
      url: window.location.href };
  }
  function sendPanelSnapshot() {
    if (isHiddenManufacturerFrame) return;
    const snap = panelSnapshot();
    if (!snap) return;
    try {
      const done = chrome.runtime.sendMessage(
        { type: SIDEPANEL_SNAPSHOT_TYPE, snapshot: snap });
      if (done && done.catch) done.catch(() => {});
    } catch (_) { /* sidepanel chưa mở */ }
  }
  function schedulePanelSnapshot() {
    if (snapshotTimer) return;
    snapshotTimer = setTimeout(() => {
      snapshotTimer = null;
      sendPanelSnapshot();
    }, 60);
  }
  function resolvePanelPath(path) {
    let node = els.panel;
    for (const idx of path || []) {
      if (!node || !node.children || !node.children[idx]) return null;
      node = node.children[idx];
    }
    return node;
  }
  function dispatchSidepanelEvent(payload) {
    // 0.78: click tên thuốc gửi thẳng khóa dòng, không qua đường dẫn
    // vị trí phần tử (snapshot lệch cây là click mất lặng, form trống).
    if (payload && payload.eventType === "click" && payload.previewKind) {
      if (payload.previewKind === "dmdc") {
        fillDmdcFormPreview(payload.previewKey).catch(() => {});
        return true;
      }
      if (payload.previewKind === "ngoaidm") {
        fillNgoaidmFormPreview(payload.previewKey).catch(() => {});
        return true;
      }
    }
    const el = resolvePanelPath(payload && payload.path);
    if (!el) return false;
    const type = payload.eventType;
    if (type === "scroll") {
      for (const k of ["scrollTop", "clientHeight", "scrollHeight"]) {
        try {
          Object.defineProperty(el, k,
            { value: payload[k] || 0, configurable: true });
        } catch (_) { /* bỏ qua */ }
      }
      el.dispatchEvent(new Event("scroll", { bubbles: true }));
      return true;
    }
    if (payload.value !== undefined && "value" in el &&
        el.type !== "checkbox" && el.type !== "radio") {
      el.value = payload.value;
    }
    if (type === "click") {
      // Trong Chrome, el.click() trên checkbox/label thuộc cây DOM
      // detached (#ttt-panel không gắn vào document.body) đổi .checked
      // nhưng KHÔNG phát sự kiện "change"! Tự phát "change" đúng 1 lần.
      const toggleEl = (el.tagName === "INPUT" &&
        (el.type === "checkbox" || el.type === "radio")) ? el
        : (el.tagName === "LABEL"
          ? el.querySelector('input[type="checkbox"], input[type="radio"]')
          : null);
      if (toggleEl && !toggleEl.disabled) {
        if (toggleEl.type === "radio") {
          const groupName = toggleEl.name;
          if (groupName && els.panel) {
            els.panel.querySelectorAll('input[type="radio"][name="' + groupName + '"]')
              .forEach((r) => { r.checked = (r === toggleEl); });
          } else {
            toggleEl.checked = true;
          }
          toggleEl.dispatchEvent(new Event("change", { bubbles: true }));
        } else {
          let changed = false;
          const mark = () => { changed = true; };
          toggleEl.addEventListener("change", mark, { once: true });
          const before = toggleEl.checked;
          el.click();
          toggleEl.removeEventListener("change", mark);
          if (toggleEl.checked === before) toggleEl.checked = !before;
          if (!changed) {
            toggleEl.dispatchEvent(new Event("change", { bubbles: true }));
          }
        }
      } else {
        el.click();
      }
    } else if (type === "keydown") {
      el.dispatchEvent(new KeyboardEvent("keydown",
        { key: payload.key || "", bubbles: true, cancelable: true }));
    } else {
      el.dispatchEvent(new Event(type, { bubbles: true }));
    }
    schedulePanelSnapshot();
    return true;
  }
  function onSidepanelConnected() {
    if (!els.panel) buildPanel();
    state.sidepanelConnected = true;
    setPanelVisible(true);
    sendPanelSnapshot();
    // 0.75: mở Side Panel là tự gắn + tự tải dữ liệu trang HIS hiện
    // tại, không cần tải lại trang; heartbeat sau chỉ chạy khi chưa
    // tải/chưa chạy nhờ các cờ guard bên dưới.
    if (isHiddenManufacturerFrame || pageKind === "manufacturer") return;
    if (pageKind === "staff" && !state.staffLoaded &&
        !state.staffLoading && !state.staffRunning) {
      setStaffMessage("Đang tự tải danh sách nhân viên…");
      loadStaffList({ auto: true }).catch((err) => setStaffMessage(
        err && err.message ? err.message : String(err), true));
      return;
    }
    if (pageKind === "yearend" && !state.yearEndLoaded &&
        !state.yearEndLoading) {
      loadYearEnd().catch(() => {});
      return;
    }
    if (pageKind === "interaction" && !state.drugAutoLoadStarted) {
      state.drugPageRecognized = true;
      resumePendingAddQueueOrAutoLoad().catch(() => {});
      return;
    }
    // Sidepanel vừa mở: chạy phần tự động đã hoãn lúc trang tải.
    if (state.autoDeferred) {
      state.autoDeferred = false;
      if (pageKind === "staff" && !state.staffLoaded &&
          !state.staffLoading) {
        setStaffMessage("Đang tự tải danh sách nhân viên…");
        loadStaffList({ auto: true }).catch((err) => setStaffMessage(
          err && err.message ? err.message : String(err), true));
      } else if (pageKind === "catalog") {
        (async () => {
          if (storageArea && await consumeAutoRunAsync(storageArea)) {
            state.drugPhase = "loading";
            await setWorkflow("load");
            run().catch(() => {});
          }
        })().catch(() => {});
      } else {
        resumePendingAddQueueOrAutoLoad().catch(() => {});
      }
    }
  }
  if (typeof chrome !== "undefined" && chrome.runtime &&
      chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
      if (!message) return false;
      if (sender && sender.id && chrome.runtime.id &&
          sender.id !== chrome.runtime.id) return false;
      if (message.type === SIDEPANEL_CONNECT_TYPE) {
        onSidepanelConnected();
        sendResponse({ ok: true, pageKind, snapshot: panelSnapshot() });
        return false;
      }
      if (message.type === DMDC_IMPORT_TYPE) {
        state.sidepanelConnected = true; setPanelVisible(true);
        handleDmdcImport(message.payload || {});
        sendResponse({ ok: true }); return false;
      }
      if (message.type === NGOAIDM_IMPORT_TYPE) {
        state.sidepanelConnected = true; setPanelVisible(true);
        handleNgoaidmImport(message.payload || {});
        sendResponse({ ok: true }); return false;
      }
      if (message.type === PARAM_IMPORT_TYPE) {
        state.sidepanelConnected = true; setPanelVisible(true);
        const p = message.payload || {};
        if (p.error) {
          if (els.paramMessage) els.paramMessage.textContent = "File backup không hợp lệ: " + p.error;
        } else {
          let loaded = 0;
          for (const d of (p.items || [])) {
            if (!d || !d.maThamSo || !d.dvtt) continue;
            const code = String(d.maThamSo).trim();
            if (!state.paramImportedHistory[code]) state.paramImportedHistory[code] = {};
            state.paramImportedHistory[code][String(d.dvtt).trim()] = d;
            loaded++;
          }
          if (els.paramMessage) {
            els.paramMessage.textContent = "Đã nạp " + loaded +
              " bản ghi backup Rollback từ " + (p.fileName || "file backup") + ".";
          }
        }
        setActiveModule("params");
        renderParamUnits();
        sendResponse({ ok: true }); return false;
      }
      if (message.type === SIDEPANEL_EVENT_TYPE) {
        state.sidepanelConnected = true;
        setPanelVisible(true);
        const ok = dispatchSidepanelEvent(message.payload || {});
        sendResponse({ ok });
        return false;
      }
      return false;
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
    // 0.79: request/response trang HIS tự gọi cũng vào Nhật ký
    // (che nhạy cảm, cắt ngắn response đọc danh sách).
    try {
      const cap = event.data.capture;
      addAudit({ feature: "his", kind: "request",
        label: "HIS tự gọi " + String(cap.method || "GET") + " " +
          sanitizeAuditUrl(cap.url || ""),
        method: cap.method || "GET", url: cap.url || "",
        status: cap.status, ok: Number(cap.status) < 400,
        requestBody: cap.body || "",
        responseBody: String(cap.responseText || "").slice(0, 500) });
    } catch (_) { /* log phụ */ }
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
    'fill="none" stroke="currentColor" stroke-width="1.75" ' +
    'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    path + "</svg>";
  const ICONS = {
    chevron: svgIcon('<path d="m9 5 7 7-7 7"/>'),
    sliders: svgIcon('<path d="M4 21v-7m0-4V3m8 18v-9m0-4V3m8 18v-5m0-4V3M2 14h4m4-6h4m4 8h4"/>'),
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
    users: svgIcon('<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/>'),
    pill: svgIcon('<path d="m10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7Z"/><path d="m8.5 8.5 7 7"/>'),
    calendar: svgIcon('<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>'),
    tasks: svgIcon('<path d="m3 17 2 2 4-4M3 7l2 2 4-4M13 6h8M13 12h8M13 18h8"/>'),
    activity: svgIcon('<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>'),
    book: svgIcon('<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V2H6.5A2.5 2.5 0 0 0 4 4.5Z"/><path d="M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5"/>'),
    bell: svgIcon('<path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/>'),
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

  // Màn hình quyển lai giấy nghỉ ốm: form "Thông tin quyển lai giấy
  // nghỉ ốm" + bảng "Danh sách quyển lai giấy nghỉ ốm".
  function isYearEndPage() {
    return pageKind === "yearend" &&
      (pageTextIncludes("quyển lai giấy nghỉ ốm") ||
        pageTextIncludes("Tên quyển biên lai"));
  }

  function isRecognizedPage() {
    if (pageKind === "catalog") return isCatalogPage();
    if (pageKind === "staff") return isStaffPage();
    if (pageKind === "yearend") return isYearEndPage();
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
    const logged = await auditFetch(
      staffFull ? "staff" : "interaction",
      "API grid " + method, changed.url, init);
    const response = logged.response;
    if (!response.ok) throw new Error("API grid trả lỗi " + response.status);
    const text = logged.text;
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

  // ---------- Chrome Titanium: rail/drawer/action bar ----------

  // 0.73: chức năng đang chọn nổi bật rõ (class + aria-current +
  // badge Đang dùng); nội dung chức năng không chọn tự ẩn, chỉ hiện
  // nội dung chức năng đang chọn cho gọn.
  function markActiveFunction() {
    if (!els.panel) return;
    const activeKind = state.activeModule === "staff" ? "staff"
      : state.activeModule === "yearend" ? "yearend" : state.drugFunction;
    const btnOf = {
      staff: ["#ttt-module-staff", "#ttt-module-staff-open"],
      interaction: ["#ttt-module-interaction", "#ttt-module-interaction-open"],
      dmdc: ["#ttt-module-dmdc"],
      ngoaidm: ["#ttt-module-ngoaidm"],
      yearend: ["#ttt-module-yearend", "#ttt-module-yearend-open"],
    };
    for (const [kind, selectors] of Object.entries(btnOf)) {
      for (const sel of selectors) {
        const btn = els.panel.querySelector(sel);
        if (!btn) continue;
        const on = kind === activeKind;
        btn.classList.toggle("ttt-function-active", on);
        if (on) btn.setAttribute("aria-current", "page");
        else btn.removeAttribute("aria-current");
        const badge = btn.querySelector(
          ".ttt-active-badge, .ttt-soon-badge");
        if (badge) {
          badge.className = on ? "ttt-active-badge" : "ttt-soon-badge";
          if (on) badge.textContent = "Đang dùng";
          else if (kind === "dmdc") badge.textContent = "Mở DMDC SYT";
          else if (kind === "ngoaidm") {
            badge.textContent = "Mở Dược vật tư ngoài DM";
          } else if (kind === "staff") badge.textContent = "Mở DM Nhân viên";
          else if (kind === "interaction") {
            badge.textContent = "Mở DM Tương tác thuốc";
          } else if (kind === "yearend") {
            badge.textContent = "Mở quyển lai giấy nghỉ ốm";
          }
        }
      }
    }
  }
  function setActiveModule(group) {
    if (!["staff", "drug", "yearend", "params", "patientSearch", "notice"].includes(group)) return;
    state.activeModule = group;
    if (!els.panel) return;
    const sections = {
      staff: els.panel.querySelector("#ttt-staff-section"),
      drug: els.panel.querySelector("#ttt-drug-section"),
      yearend: els.panel.querySelector("#ttt-yearend-section"),
      params: els.panel.querySelector("#ttt-params-section"),
      patientSearch: els.panel.querySelector("#ttt-patient-section"),
      notice: els.panel.querySelector("#ttt-notice-section"),
    };
    for (const [name, section] of Object.entries(sections)) {
      if (section) section.hidden = name !== group;
    }
    els.panel.querySelectorAll("[data-module-group]").forEach((btn) => {
      if (btn.getAttribute("data-module-group") === group) {
        btn.setAttribute("aria-current", "page");
      } else btn.removeAttribute("aria-current");
    });
    for (const name of ["staff", "drug", "yearend", "params", "patientSearch", "notice"]) {
      const bar = els.panel.querySelector("#ttt-action-" + name);
      if (bar) bar.hidden = name !== group;
    }
    markActiveFunction();
    if (group === "staff") {
      renderStaffUnitSelect();
      if (!state.paramUnitsLoaded && !state.paramUnitsLoading) {
        loadParamUnitsList().catch(() => {});
      }
    } else if (group === "patientSearch") {
      renderPatientSearchUnitSelect();
      if (!state.paramUnitsLoaded && !state.paramUnitsLoading) {
        loadParamUnitsList().catch(() => {});
      }
    } else if (group === "notice") {
      if (!state.paramUnitsLoaded && !state.paramUnitsLoading) {
        loadParamUnitsList().then(() => {
          if (!state.noticeLoaded && !state.noticeRunning) scanNoticesFromPanel().catch(() => {});
        }).catch(() => {});
      } else if (!state.noticeLoaded && !state.noticeRunning) {
        scanNoticesFromPanel().catch(() => {});
      }
    } else if (group === "yearend") {
      renderYearEndUnits();
      if (!state.paramUnitsLoaded && !state.paramUnitsLoading) {
        loadParamUnitsList().catch(() => {});
      }
      if (!state.yearEndLoaded && !state.yearEndLoading &&
          pageKind === "yearend") {
        loadYearEnd().catch(() => {});
      }
    } else if (group === "params") {
      loadAuditLog().then(() => renderParamUnits()).catch(() => {});
      renderParamUnits();
      if (!state.paramUnitsLoaded && !state.paramUnitsLoading) {
        loadParamUnitsList().catch(() => {});
      }
    }
    renderChrome();
  }
  function setDrawerTab(tab) {
    state.drawerTab = ["api", "audit"].includes(tab) ? tab : "tasks";
    if (!els.panel) return;
    for (const name of ["tasks", "api", "audit"]) {
      const pane = els.panel.querySelector("#ttt-drawer-" + name);
      if (pane) pane.hidden = state.drawerTab !== name;
      const tabBtn = els.panel.querySelector("#ttt-tab-" + name);
      if (tabBtn) tabBtn.setAttribute("aria-selected",
        state.drawerTab === name ? "true" : "false");
    }
    if (els.drawerTitle) {
      els.drawerTitle.textContent = state.drawerTab === "api"
        ? "Bắt API" : state.drawerTab === "audit"
          ? "Nhật ký/Log + Rollback" : "Nhiệm vụ";
    }
    if (state.drawerTab === "audit") loadAuditLog().catch(() => {});
    renderChrome();
  }
  function toggleDrawer(tab) {
    if (!tab || (state.drawerOpen && state.drawerTab === tab)) {
      state.drawerOpen = false;
    } else {
      state.drawerOpen = true;
      setDrawerTab(tab);
    }
    if (els.drawer) els.drawer.hidden = !state.drawerOpen;
    renderChrome();
  }
  function pushTaskHistory(text) {
    state.taskHistory.unshift(text);
    if (state.taskHistory.length > 10) state.taskHistory.pop();
    renderChrome();
  }
  // ---------- 0.79 Nhật ký/Log + rollback theo tác vụ ----------
  // Log lưu bền chrome.storage.local có giới hạn (500 dòng/60 tác
  // vụ/~1,5MB ký tự), che nhạy cảm trước khi lưu (audit.js). Rollback
  // chỉ Cuối năm (quyển/tham số có trạng thái trước + thao tác ngược
  // xác định); chức năng khác ghi rõ lý do không rollback được.
  let auditSaveTimer = null;
  function auditStorage() {
    return (typeof chrome !== "undefined" && chrome.storage &&
      chrome.storage.local) ? chrome.storage.local : null;
  }
  function saveAuditLogNow() {
    state.auditEntries = trimAuditEntries(state.auditEntries);
    state.auditTasks = trimAuditTasks(state.auditTasks);
    const store = auditStorage();
    if (!store) return;
    if (auditSaveTimer) { clearTimeout(auditSaveTimer); auditSaveTimer = null; }
    try {
      const done = store.set({ [AUDIT_STORAGE_KEY]: {
        entries: state.auditEntries, tasks: state.auditTasks } });
      if (done && done.catch) done.catch(() => {});
    } catch (_) { /* log là phụ, không phá luồng chính */ }
  }
  function saveAuditLog() {
    state.auditEntries = trimAuditEntries(state.auditEntries);
    state.auditTasks = trimAuditTasks(state.auditTasks);
    const store = auditStorage();
    if (!store) return;
    if (auditSaveTimer) clearTimeout(auditSaveTimer);
    auditSaveTimer = setTimeout(() => {
      auditSaveTimer = null;
      try {
        const done = store.set({ [AUDIT_STORAGE_KEY]: {
          entries: state.auditEntries, tasks: state.auditTasks } });
        if (done && done.catch) done.catch(() => {});
      } catch (_) { /* log là phụ, không phá luồng chính */ }
    }, 250);
  }
  async function loadAuditLog() {
    if (state.auditLoaded) { renderAudit(); return; }
    state.auditLoaded = true;
    const store = auditStorage();
    if (store) {
      try {
        const saved = await store.get(AUDIT_STORAGE_KEY);
        const data = saved && saved[AUDIT_STORAGE_KEY];
        if (data) {
          // Gộp log đã lưu với log phát sinh trước khi nạp xong.
          const seen = new Set(state.auditEntries.map((e) => e.id));
          state.auditEntries = trimAuditEntries(
            (data.entries || []).filter((e) => e && !seen.has(e.id))
              .concat(state.auditEntries));
          const taskSeen = new Set(state.auditTasks.map((t) => t.id));
          state.auditTasks = trimAuditTasks(
            (data.tasks || []).filter((t) => t && !taskSeen.has(t.id))
              .concat(state.auditTasks));
        }
      } catch (_) { /* chưa có log lưu */ }
    }
    renderAudit();
  }
  function auditTaskIdFor(feature) {
    return state.auditCurrentTask[feature] || "";
  }
  function addAudit(input) {
    const entry = createAuditEntry(Object.assign({
      taskId: auditTaskIdFor((input && input.feature) || ""),
    }, input || {}));
    state.auditEntries.push(entry);
    saveAuditLog();
    renderAudit();
    return entry;
  }
  function startAuditTask(feature, title, detail) {
    const task = {
      id: "task-" + Date.now().toString(36) + "-" +
        Math.random().toString(36).slice(2, 7),
      feature, title: title || AUDIT_FEATURES[feature] || feature,
      detail: sanitizeAuditText(detail || "", 500),
      startedAt: new Date().toISOString(), finishedAt: "",
      status: "running", rollbackItems: [], rollbackStatus: "",
    };
    state.auditTasks.push(task);
    state.auditCurrentTask[feature] = task.id;
    addAudit({ feature, kind: "action", taskId: task.id,
      label: "Bắt đầu tác vụ: " + task.title, detail: task.detail,
      ok: null });
    saveAuditLog(); renderAudit();
    return task;
  }
  function finishAuditTask(feature, status, detail) {
    const id = auditTaskIdFor(feature);
    const task = state.auditTasks.find((t) => t.id === id);
    if (!task) return null;
    task.status = status || "done";
    task.finishedAt = new Date().toISOString();
    if (detail) task.detail = sanitizeAuditText(detail, 500);
    addAudit({ feature, kind: "action", taskId: task.id,
      label: "Kết thúc tác vụ: " + task.title + " (" + task.status + ")",
      detail: task.detail, ok: task.status !== "error" });
    delete state.auditCurrentTask[feature];
    saveAuditLog(); renderAudit();
    return task;
  }
  function recordRollbackItem(feature, item) {
    let taskId = auditTaskIdFor(feature);
    if (!taskId) {
      taskId = startAuditTask(feature,
        AUDIT_FEATURES[feature] || feature).id;
    }
    const task = state.auditTasks.find((t) => t.id === taskId);
    if (!task) return null;
    const entry = Object.assign({}, item, {
      key: item.key || (feature + "-" + (task.rollbackItems.length + 1)),
      feature: item.feature || feature,
      canRollback: !!item.canRollback,
      reason: item.canRollback ? "" :
        (item.reason || auditRollbackReason(item.feature || feature)),
      at: item.at || new Date().toISOString(),
      rolledBack: !!item.rolledBack,
    });
    const idx = task.rollbackItems.findIndex((i) => i.key === entry.key);
    if (idx >= 0) {
      entry.rolledBack = task.rollbackItems[idx].rolledBack;
      task.rollbackItems[idx] = entry;
    } else task.rollbackItems.push(entry);
    addAudit({ feature: entry.feature, kind: "action", taskId,
      label: "Đã ghi dữ liệu: " + entry.label,
      detail: entry.canRollback
        ? "Rollback được (có trạng thái trước)."
        : "Không rollback tự động: " + entry.reason, ok: true });
    saveAuditLogNow(); renderAudit();
    return entry;
  }
  // Gọi fetch có ghi log request/response đã che nhạy cảm.
  async function auditFetch(feature, label, url, init) {
    const started = Date.now();
    const method = String((init && init.method) || "GET").toUpperCase();
    try {
      const response = await fetch(url, init || {});
      const text = await response.text();
      addAudit({ feature: state.auditFeatureOverride || feature,
        kind: state.auditFeatureOverride === "rollback"
          ? "rollback" : "request",
        label, method, url: String(url),
        status: response.status, ok: response.ok,
        durationMs: Date.now() - started,
        requestBody: init && init.body ? String(init.body) : "",
        responseBody: text });
      return { response, text };
    } catch (e) {
      addAudit({ feature: state.auditFeatureOverride || feature,
        kind: state.auditFeatureOverride === "rollback"
          ? "rollback" : "request",
        label, method, url: String(url), status: 0, ok: false,
        durationMs: Date.now() - started,
        requestBody: init && init.body ? String(init.body) : "",
        detail: e && e.message ? e.message : String(e) });
      throw e;
    }
  }
  function filteredAuditEntries() {
    return filterAuditEntries(state.auditEntries, state.auditFilter);
  }
  function downloadAuditLog() {
    const entries = filteredAuditEntries();
    if (!entries.length) return false;
    const filename = auditLogFileName();
    const text = auditEntriesCsv(entries);
    try {
      const done = chrome.runtime.sendMessage(
        { type: DOWNLOAD_TYPE, filename, text });
      if (done && done.catch) done.catch(() => {});
    } catch (_) { /* dự phòng bên dưới */ }
    try {
      const url = URL.createObjectURL(new Blob([text],
        { type: "text/csv;charset=utf-8" }));
      const a = document.createElement("a");
      a.href = url; a.download = filename;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    } catch (_) { /* sidepanel đã nhận */ }
    return true;
  }
  async function clearAuditLog() {
    if (!window.confirm("Xóa toàn bộ Nhật ký/Log và danh sách tác vụ " +
        "rollback đã lưu? Không khôi phục lại được.")) return false;
    const n = state.auditEntries.length;
    state.auditEntries = []; state.auditTasks = [];
    state.auditDetailId = ""; state.auditRollbackTaskId = "";
    state.auditRollbackSelected = new Set();
    const store = auditStorage();
    if (store) {
      try { await store.remove(AUDIT_STORAGE_KEY); } catch (_) {}
    }
    addAudit({ feature: "system", kind: "system",
      label: "Đã xóa Nhật ký/Log theo xác nhận người dùng",
      detail: "Đã xóa " + n + " dòng log + tác vụ rollback đã lưu.",
      ok: true });
    renderAudit();
    return true;
  }
  function renderAudit() {
    if (!els.panel || !els.auditList) return;
    const entries = filteredAuditEntries().slice().reverse();
    if (els.auditCount) {
      els.auditCount.textContent = entries.length + "/" +
        state.auditEntries.length + " dòng · " +
        state.auditTasks.length + " tác vụ (giữ tối đa " +
        AUDIT_LIMITS.entries + " dòng/" + AUDIT_LIMITS.tasks +
        " tác vụ, đã che token/cookie/mật khẩu/secret)";
    }
    els.auditList.innerHTML = entries.slice(0, 100).map((e) =>
      '<button type="button" class="ttt-audit-row' +
        (e.ok === false ? " ttt-audit-error" : "") +
        '" data-audit-id="' + esc(e.id) + '" aria-label="Xem chi tiết log">' +
        '<span class="ttt-audit-row-head">' + esc(e.at.slice(5, 19)
          .replace("T", " ")) + " · " +
          esc(AUDIT_FEATURES[e.feature] || e.feature) + " · " +
          esc(e.kind) + (e.status !== null && e.status !== undefined
            ? " · HTTP " + e.status : "") + "</span>" +
        '<span class="ttt-audit-row-label">' +
          esc(e.label || e.url || "") + "</span></button>").join("") ||
      '<div class="ttt-empty">Chưa có log khớp bộ lọc. ' +
      'Chạy một chức năng, request/response tự ghi tại đây.</div>';
    const detail = state.auditEntries.find(
      (e) => e.id === state.auditDetailId);
    if (els.auditDetail) {
      els.auditDetail.textContent = detail
        ? auditEntryDetailText(detail) : "";
      els.auditDetail.hidden = !detail;
    }
    if (els.auditDetailCopy) els.auditDetailCopy.disabled = !detail;
    if (els.auditTasks) {
      els.auditTasks.innerHTML = state.auditTasks.slice().reverse()
        .slice(0, 30).map((task) => {
          const sum = auditTaskRollbackSummary(task);
          return '<div class="ttt-task-card ttt-audit-task">' +
            '<div class="ttt-task-title">' + esc(task.title) + "</div>" +
            '<div class="ttt-task-meta">' + esc(task.id) + " · " +
              esc(task.startedAt.slice(0, 19).replace("T", " ")) +
              " · " + esc(task.status) +
              (task.detail ? " · " + esc(task.detail) : "") + "</div>" +
            '<div class="ttt-task-meta">Mục đã ghi: ' + sum.total +
              " · Rollback được: " + sum.canRollback +
              " · Không rollback được: " + sum.cannotRollback + "</div>" +
            (task.rollbackItems || []).map((item) =>
              '<label class="ttt-audit-rollback-item">' +
              '<input type="checkbox" data-rollback-item="' +
                esc(task.id) + "|" + esc(item.key) + '"' +
                (state.auditRollbackSelected.has(task.id + "|" + item.key)
                  ? " checked" : "") +
                (!item.canRollback || item.rolledBack || state.auditBusy
                  ? " disabled" : "") + "> <span>" + esc(item.label) +
                (item.rolledBack ? " — ĐÃ ROLLBACK"
                  : item.canRollback ? ""
                  : " — Không rollback được: " + esc(item.reason)) +
                "</span></label>").join("") +
            (sum.canRollback
              ? '<button type="button" class="ttt-ghost-btn" ' +
                'data-rollback-preview="' + esc(task.id) + '"' +
                (state.auditBusy ? " disabled" : "") +
                ">Xem trước rollback mục đã check</button>" : "") +
            (state.auditRollbackTaskId === task.id
              ? '<div class="ttt-audit-preview" id="ttt-audit-preview">' +
                esc(auditRollbackPreviewText(task)) + "</div>" +
                '<button type="button" class="ttt-primary-btn" ' +
                'data-rollback-run="' + esc(task.id) + '"' +
                (state.auditBusy ? " disabled" : "") +
                ">Xác nhận rollback</button>" : "") +
            "</div>";
        }).join("") ||
        '<div class="ttt-empty">Chưa có tác vụ ghi dữ liệu nào.</div>';
    }
    schedulePanelSnapshot();
  }
  function auditRollbackPreviewText(task) {
    const selected = (task.rollbackItems || []).filter((i) =>
      state.auditRollbackSelected.has(task.id + "|" + i.key));
    if (!selected.length) {
      return "Chưa check mục nào. Check từng mục rollback được ở trên " +
        "rồi bấm Xem trước rollback.";
    }
    if (task.feature === "params") {
      const steps = planParamRollback(selected);
      return "Xem trước rollback " + selected.length + " đơn vị (" +
        steps.length + " bước, đọc lại kiểm chứng từng bước):\n" +
        steps.map((st, i) => (i + 1) + ". " + st.label).join("\n");
    }
    const steps = planYearEndRollback(selected);
    return "Xem trước rollback " + selected.length + " mục, " +
      steps.length + " bước (đọc lại kiểm chứng từng bước, khôi phục " +
      "đơn vị gốc sau cùng):\n" +
      steps.map((st, i) => (i + 1) + ". " + st.label).join("\n");
  }
  async function rollbackParamTask(task) {
    const selected = (task.rollbackItems || []).filter((i) =>
      i.canRollback && !i.rolledBack &&
      state.auditRollbackSelected.has(task.id + "|" + i.key));
    if (!selected.length || state.auditBusy) return false;
    const steps = planParamRollback(selected);
    if (!window.confirm("Rollback " + selected.length + " đơn vị?\n" +
        steps.map((st) => "- " + st.label).join("\n"))) return false;
    state.auditBusy = true;
    state.auditFeatureOverride = "rollback";
    const rbTask = startAuditTask("rollback",
      "Rollback tác vụ " + task.id, task.title);
    const origin = window.location.origin;
    let allOk = true;
    try {
      for (const item of selected) {
        const d = item.data || {};
        try {
          const res = await rollbackUnitParam({
            fetchFn: paramAuditFetch, origin,
            dvtt: d.dvtt, maThamSo: d.maThamSo,
            action: d.action, oldValue: d.oldValue, newValue: d.newValue,
            force: false,
          });
          item.rolledBack = true;
          state.auditRollbackSelected.delete(task.id + "|" + item.key);
          addAudit({ feature: "rollback", kind: "rollback",
            taskId: rbTask.id, label: "Rollback: " + item.label,
            detail: "Kết quả: " + res.status + " (→ " +
              (res.to !== undefined ? res.to : res.targetValue) + ")",
            ok: true });
        } catch (e) {
          allOk = false;
          addAudit({ feature: "rollback", kind: "rollback",
            taskId: rbTask.id, label: "Rollback lỗi: " + item.label,
            detail: e && e.message ? e.message : String(e), ok: false });
        }
      }
      task.rollbackStatus = allOk ? "rolled-back" : "rollback-partial";
    } finally {
      state.auditFeatureOverride = "";
      finishAuditTask("rollback", allOk ? "done" : "error",
        "Rollback tác vụ " + task.id + ": " +
        (allOk ? "thành công" : "có lỗi/xung đột"));
      state.auditBusy = false;
      saveAuditLogNow(); renderAudit();
    }
    return allOk;
  }
  // Rollback Cuối năm: từng mục đã check, xem trước + xác nhận ở UI,
  // kiểm trạng thái hiện tại khớp trạng thái sau chạy mới ghi (lệch
  // thì bỏ qua báo xung đột, không ghi đè), đọc lại kiểm chứng,
  // khôi phục đơn vị gốc, log từng bước kind=rollback.
  async function rollbackYearEndTask(task) {
    const selected = (task.rollbackItems || []).filter((i) =>
      i.canRollback && !i.rolledBack &&
      state.auditRollbackSelected.has(task.id + "|" + i.key));
    if (!selected.length || state.auditBusy) return false;
    const steps = planYearEndRollback(selected);
    if (!window.confirm("Rollback " + selected.length + " mục (" +
        steps.length + " bước)?\n" +
        steps.map((st) => "- " + st.label).join("\n"))) return false;
    state.auditBusy = true;
    state.auditFeatureOverride = "rollback";
    const rbTask = startAuditTask("rollback",
      "Rollback tác vụ " + task.id, task.title);
    const origin = window.location.origin;
    let originUnit = "";
    let allOk = true;
    const unitResults = new Map();
    try {
      const originBooks = await loadYearEndBooks(yearEndFetch, origin);
      originUnit = yearEndUnitCode(originBooks);
      if (!originUnit) {
        throw new Error("Chưa đọc được đơn vị gốc từ DVTT danh sách " +
          "quyển, không rollback mù.");
      }
      const byUnit = new Map();
      steps.forEach((st) => {
        if (!byUnit.has(st.unitCode)) byUnit.set(st.unitCode, []);
        byUnit.get(st.unitCode).push(st);
      });
      for (const [unitCode, unitSteps] of byUnit) {
        let unitOk = true;
        try {
          await switchYearEndUnit(yearEndFetch, origin, unitCode);
          let books = await loadYearEndBooks(yearEndFetch, origin);
          const verify = verifyYearEndBooksUnit(books, unitCode);
          if (!verify.ok) throw new Error(verify.reason);
          for (const step of unitSteps) {
            try {
              if (step.type === "param") {
                const params = await loadYearEndParams(
                  yearEndFetch, origin, unitCode);
                if (String(params[step.code]) !== String(step.from)) {
                  throw new Error("Tham số " + step.code +
                    " hiện là " + params[step.code] + ", không khớp " +
                    "giá trị sau chạy " + step.from +
                    " — xung đột, bỏ qua không ghi đè.");
                }
                await yearEndFetch(yearEndApiUrl(origin,
                  "/web_his/suathamsodonvi",
                  { url: [unitCode, step.to, step.code].join("```") }));
                const after = await loadYearEndParams(
                  yearEndFetch, origin, unitCode);
                if (String(after[step.code]) !== String(step.to)) {
                  throw new Error("Đọc lại tham số " + step.code +
                    " chưa thấy " + step.to + ".");
                }
              } else {
                const want = step.type === "deactivate-target"
                  ? "0" : "1";
                const current = books.find(
                  (b) => b.maQuyen === step.book.maQuyen);
                if (!current) {
                  throw new Error("Không thấy quyển " +
                    step.book.tenQuyen + " khi đọc lại, bỏ qua.");
                }
                if (current.trangThai !== want) {
                  const updated = Object.assign({}, current,
                    { trangThai: want });
                  await yearEndFetch(yearEndApiUrl(origin,
                    "/web_his/capnhatquyenbienlai_giaynghiom",
                    { url: yearEndBookUrlValue(updated) }));
                  books = await loadYearEndBooks(yearEndFetch, origin);
                  const check = books.find(
                    (b) => b.maQuyen === step.book.maQuyen);
                  if (!check || check.trangThai !== want) {
                    throw new Error("Đọc lại quyển " +
                      step.book.tenQuyen + " chưa thấy TRANGTHAI=" +
                      want + ".");
                  }
                }
              }
              addAudit({ feature: "rollback", kind: "rollback",
                taskId: rbTask.id, label: "Rollback: " + step.label,
                detail: "Đọc lại kiểm chứng đạt.", ok: true });
            } catch (e) {
              unitOk = false; allOk = false;
              addAudit({ feature: "rollback", kind: "rollback",
                taskId: rbTask.id, label: "Rollback lỗi: " + step.label,
                detail: e && e.message ? e.message : String(e),
                ok: false });
            }
          }
        } catch (e) {
          unitOk = false; allOk = false;
          addAudit({ feature: "rollback", kind: "rollback",
            taskId: rbTask.id,
            label: "Rollback đơn vị " + unitCode + " lỗi",
            detail: e && e.message ? e.message : String(e), ok: false });
        }
        unitResults.set(unitCode, unitOk);
      }
      selected.forEach((item) => {
        if (unitResults.get(item.data && item.data.unitCode)) {
          item.rolledBack = true;
          state.auditRollbackSelected.delete(task.id + "|" + item.key);
        }
      });
      task.rollbackStatus = allOk ? "rolled-back" : "rollback-partial";
    } catch (e) {
      allOk = false;
      addAudit({ feature: "rollback", kind: "rollback",
        taskId: rbTask.id, label: "Rollback dừng",
        detail: e && e.message ? e.message : String(e), ok: false });
    } finally {
      if (originUnit) {
        try {
          await switchYearEndUnit(yearEndFetch, origin, originUnit);
          addAudit({ feature: "rollback", kind: "rollback",
            taskId: rbTask.id,
            label: "Đã khôi phục đơn vị gốc " + originUnit, ok: true });
        } catch (e) {
          allOk = false;
          addAudit({ feature: "rollback", kind: "rollback",
            taskId: rbTask.id,
            label: "Lỗi khôi phục đơn vị gốc " + originUnit,
            detail: e && e.message ? e.message : String(e), ok: false });
        }
      }
      state.auditFeatureOverride = "";
      finishAuditTask("rollback", allOk ? "done" : "error",
        "Rollback tác vụ " + task.id + ": " +
        (allOk ? "thành công" : "có lỗi/xung đột, xem log rollback"));
      state.auditBusy = false;
      saveAuditLog(); renderAudit();
      try { await loadYearEnd(); } catch (_) {}
    }
    return allOk;
  }
  // 0.68: mọi chức năng có tiến trình Đang chạy x/tổng — Thành công,
  // Đã có (nếu có), Lỗi + nút Xuất file lỗi (CSV mở bằng Excel) gồm
  // dòng/mục lỗi + lý do từng dòng, ở section và trong Task Center.
  function startRun(feature, total) {
    // Tác vụ có thể đã mở trước (thêm nhà SX ngầm trước Thêm hàng
    // loạt): dùng lại cùng tác vụ, không tách log/rollback.
    if (!auditTaskIdFor(feature)) {
      startAuditTask(feature, AUDIT_FEATURES[feature] || feature,
        "Tổng " + total + " mục");
    }
    const run = createRunProgress(feature, total);
    run.running = true;
    run.startedAt = new Date().toISOString();
    state.runs[feature] = run;
    renderRunProgress();
    return run;
  }
  function updateRun(feature, patch) {
    const run = state.runs[feature];
    if (!run) return null;
    Object.assign(run, patch || {});
    run.done = Math.min(run.total,
      (run.success || 0) + (run.already || 0) + (run.failed || 0) +
      (run.remainingDone || 0));
    renderRunProgress();
    return run;
  }
  function recordRunError(feature, entry) {
    const run = state.runs[feature];
    if (run) addRunError(run, entry);
    renderRunProgress();
  }
  function finishRun(feature, patch) {
    const run = state.runs[feature];
    if (!run) return null;
    Object.assign(run, patch || {});
    run.running = false;
    run.finished = true;
    run.finishedAt = new Date().toISOString();
    run.done = Math.min(run.total,
      (run.success || 0) + (run.already || 0) + (run.failed || 0) +
      (run.remainingDone || 0));
    finishAuditTask(feature, run.failed ? "error" : "done",
      runProgressText(run));
    renderRunProgress();
    return run;
  }
  function renderRunProgress() {
    if (!els.panel) return;
    const map = {
      staff: ["#ttt-staff-progress", "#ttt-task-staff-meta"],
      interaction: [null, "#ttt-task-drug-meta"],
      dmdc: ["#ttt-dmdc-progress", "#ttt-task-dmdc-meta"],
      ngoaidm: ["#ttt-ngoaidm-progress", "#ttt-task-ngoaidm-meta"],
      yearend: ["#ttt-yearend-progress", "#ttt-task-yearend-meta"],
      params: ["#ttt-param-progress", null],
    };
    for (const [feature, ids] of Object.entries(map)) {
      const run = state.runs[feature];
      if (!run) continue;
      const text = runProgressText(run);
      const pct = run.total > 0
        ? Math.min(100, Math.round((run.done / run.total) * 100)) : 0;
      els.panel.querySelectorAll('[data-pbar="' + feature + '"]').forEach((bar) => {
        bar.hidden = !(run.running || run.finished) || !run.total;
        const fill = bar.querySelector(".ttt-pbar-fill");
        if (fill) {
          fill.style.width = pct + "%";
          fill.classList.toggle("ttt-pbar-err", !!run.failed);
          fill.classList.toggle("ttt-pbar-ok", !run.failed && run.finished);
        }
      });
      for (const id of ids) {
        if (!id) continue;
        const el = els.panel.querySelector(id);
        // Dòng tiến trình chính của Dược tương tác giữ nguyên mẫu cũ
        // (Load DM ✓ — …) ở renderDrugProgress; Task Center hiện mẫu
        // chung Đang chạy x/tổng — Thành công/Đã có/Lỗi.
        if (el && (run.running || run.finished)) el.textContent = text;
      }
      els.panel.querySelectorAll(
        '[data-export-errors="' + feature + '"]').forEach((btn) => {
          btn.disabled = !run.errors.length;
          btn.title = run.errors.length
            ? "Xuất file lỗi " + run.errors.length +
              " dòng (CSV mở bằng Excel)"
            : "Chưa có dòng lỗi để xuất";
          const label = btn.querySelector("span");
          if (label) label.textContent = "Xuất file lỗi" +
            (run.errors.length ? " (" + run.errors.length + ")" : "");
        });
    }
    const allBtn = els.panel.querySelector('[data-export-errors="all"]');
    if (allBtn) {
      const n = runErrorCount(Object.values(state.runs));
      allBtn.disabled = !n;
      allBtn.title = n ? "Xuất file lỗi tất cả chức năng " + n +
        " dòng (CSV mở bằng Excel)" : "Chưa có dòng lỗi để xuất";
      const label = allBtn.querySelector("span");
      if (label) label.textContent = "Xuất file lỗi tất cả" +
        (n ? " (" + n + ")" : "");
    }
    schedulePanelSnapshot();
  }
  function exportRunErrors(feature) {
    const runs = feature === "all"
      ? Object.values(state.runs) : [state.runs[feature]];
    if (!runErrorCount(runs)) return false;
    const filename = runErrorFileName(feature);
    const text = runErrorsCsv(runs);
    // Side Panel tải file (blob trong panel Chrome); dự phòng tải
    // thẳng từ trang HIS nếu sidepanel chưa nhận.
    try {
      const done = chrome.runtime.sendMessage(
        { type: DOWNLOAD_TYPE, filename, text });
      if (done && done.catch) done.catch(() => {});
    } catch (_) { /* dự phòng bên dưới */ }
    try {
      const url = URL.createObjectURL(new Blob([text],
        { type: "text/csv;charset=utf-8" }));
      const a = document.createElement("a");
      a.href = url; a.download = filename;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    } catch (_) { /* sidepanel đã nhận message tải */ }
    return true;
  }
  function exportErrorsBtn(feature) {
    return '<button type="button" class="ttt-ghost-btn ttt-error-file" ' +
      'data-export-errors="' + feature + '" disabled ' +
      'aria-label="Xuất file lỗi" title="Chưa có dòng lỗi để xuất">' +
      ICONS.download + "<span>Xuất file lỗi</span></button>";
  }
  function renderChrome() {
    if (!els.panel || !els.actionSummary) return;
    const fmt = (n) => Number(n || 0).toLocaleString("vi-VN");
    let summary = "";
    if (state.activeModule === "staff") {
      summary = (state.staffRunning || state.runs.staff.finished)
        ? runProgressText(state.runs.staff)
        : state.staffSelectedKeys.size
          ? "Đã chọn " + fmt(state.staffSelectedKeys.size) + " người"
          : state.staffLoaded ? "Chưa chọn nhân viên nào"
            : "Đang tải danh sách nhân viên…";
    } else if (state.activeModule === "drug" &&
        state.drugFunction === "ngoaidm") {
      summary = state.ngoaidmRunning
        ? (els.ngoaidmProgress ? els.ngoaidmProgress.textContent : "Đang thêm dược vật tư…")
        : state.ngoaidmRows.length
          ? "Đã chọn " + fmt(state.ngoaidmSelected.size) + "/" +
            fmt(state.ngoaidmRows.length) + " dược vật tư ngoài DM"
          : "Xuất file mẫu Excel 3 sheet, điền sheet DM import rồi import để xem trước";
    } else if (state.activeModule === "drug" &&
        state.drugFunction === "dmdc") {
      summary = state.dmdcRunning
        ? (els.dmdcProgress ? els.dmdcProgress.textContent : "Đang thêm thuốc…")
        : state.dmdcRows.length
          ? "Đã chọn " + fmt(state.dmdcSelected.size) + "/" +
            fmt(state.dmdcRows.length) + " thuốc DMDC SYT"
          : "Import file Excel ánh xạ để xem trước";
    } else if (state.activeModule === "drug") {
      summary = (state.running || state.bulkRunning)
        ? (els.progressLine ? els.progressLine.textContent : "Đang chạy…")
        : state.loadDone
          ? "Load DM ✓ · Đã chọn " + fmt(state.selectedPairKeys.size) +
            "/" + fmt(state.pairRows.length) + " cặp"
          : "Chưa Load DM — bấm icon Lấy DM";
    } else if (state.yearEndRunning) {
      summary = els.yearEndProgress && els.yearEndProgress.textContent
        ? els.yearEndProgress.textContent : "Đang tạo quyển…";
    } else if (state.activeModule === "params") {
      const unitsTotal = (state.paramUnits.length ? state.paramUnits : yearEndUnits()).length;
      if (state.paramRunning && els.paramProgress) {
        summary = els.paramProgress.textContent || "Đang chạy tham số…";
      } else {
        summary = "Đã chọn " + fmt(state.paramSelected.size) + "/" +
          fmt(unitsTotal) + " đơn vị";
      }
    } else if (state.yearEndStep === 3 && state.yearEndLastResult) {
      const r = state.yearEndLastResult;
      summary = "Thành công " + fmt(r.success) + " · Đã có " +
        fmt(r.already) + " · Lỗi " + fmt(r.failed);
    } else if (state.yearEndStep === 2) {
      summary = "Xem trước " + fmt(state.yearEndSelected.size) +
        " đơn vị · năm " + (els.yearEndYear ? els.yearEndYear.value : "");
    } else if (state.activeModule === "patientSearch") {
      summary = state.psRunning
        ? "Đang tra cứu bệnh nhân…"
        : (state.psResults && state.psResults.length
          ? "Tìm thấy " + fmt(state.psResults.length) + " lượt"
          : "Tra cứu BN liên đơn vị");
    } else if (state.activeModule === "notice") {
      summary = state.noticeRunning
        ? "Đang xử lý thông báo…"
        : ("Hiệu lực: " + fmt((state.noticeActiveList || []).length) + " thông báo");
    } else {
      summary = "Đã chọn " + fmt(state.yearEndSelected.size) + "/" +
        fmt(yearEndUnits().length) + " đơn vị";
    }
    els.actionSummary.textContent = summary;
    if (els.unit) els.unit.title = els.unit.textContent;
    const errors = (state.addFailed || 0) + (state.staffFailed || 0) + (state.dmdcFailed || 0) + (state.ngoaidmFailed || 0) +
      (state.yearEndFailedUnits ? state.yearEndFailedUnits.length : 0);
    if (els.taskBadge) {
      els.taskBadge.hidden = !errors;
      els.taskBadge.textContent = errors > 99 ? "99+" : String(errors);
    }
    const railTasks = els.panel.querySelector("#ttt-rail-tasks");
    const railApi = els.panel.querySelector("#ttt-rail-api");
    if (railTasks) railTasks.setAttribute("aria-expanded",
      state.drawerOpen && state.drawerTab === "tasks" ? "true" : "false");
    if (railApi) railApi.setAttribute("aria-expanded",
      state.drawerOpen && state.drawerTab === "api" ? "true" : "false");
    if (els.taskStaffMeta && state.staffTaskText) {
      els.taskStaffMeta.textContent = state.staffTaskText;
    }
    if (els.taskDmdcMeta && state.dmdcTaskText) {
      els.taskDmdcMeta.textContent = state.dmdcTaskText;
    }
    if (els.taskNgoaidmMeta && state.ngoaidmTaskText) {
      els.taskNgoaidmMeta.textContent = state.ngoaidmTaskText;
    }
    if (els.taskDrugMeta && els.progressLine &&
        els.progressLine.textContent) {
      els.taskDrugMeta.textContent = els.progressLine.textContent;
    }
    if (els.taskYearEndMeta) {
      if (state.yearEndRunning && els.yearEndProgress) {
        els.taskYearEndMeta.textContent = els.yearEndProgress.textContent;
      } else if (state.yearEndLastResult) {
        const r = state.yearEndLastResult;
        els.taskYearEndMeta.textContent = "Đợt gần nhất: thành công " +
          fmt(r.success) + ", đã có " + fmt(r.already) + ", lỗi " +
          fmt(r.failed) + "/" + fmt(r.total) + " đơn vị.";
      }
    }
    if (els.taskHistory) {
      els.taskHistory.innerHTML = state.taskHistory.length
        ? state.taskHistory.map((t) => "<div>" + esc(t) + "</div>").join("")
        : "Chưa có đợt chạy nào xong trong phiên này.";
    }
    if (els.yearEndNext) {
      els.yearEndNext.disabled = !state.yearEndSelected.size ||
        state.yearEndRunning;
      els.yearEndNext.title = state.yearEndSelected.size
        ? "Xem trước trước khi chạy" : "Check chọn đơn vị trước";
    }
  }


  // 0.73: bấm chức năng là tự điều hướng tab HIS hiện tại đến đúng
  // trang của chức năng. Bản 0.72 chỉ đổi section trong panel (rail +
  // nút chức năng Dược không gọi location) và HIS_ROUTES thiếu
  // dmdc/ngoaidm nên routeUrl trả rỗng. Trước khi chuyển trang lưu
  // import/lựa chọn vào sessionStorage để quay lại không mất.
  const NAV_STATE_KEY = "hisL3.navState.v1";
  function saveNavState() {
    try { saveDmdcSession(); } catch (_) {}
    try { saveNgoaidmSession(); } catch (_) {}
    try {
      window.sessionStorage.setItem(NAV_STATE_KEY, JSON.stringify({
        staffSelected: [...state.staffSelectedKeys],
        pairSelected: [...state.selectedPairKeys],
        yearEndSelected: [...state.yearEndSelected],
        yearEndYear: els.yearEndYear ? els.yearEndYear.value : "",
        drugFunction: state.drugFunction,
      }));
    } catch (_) {}
  }
  function restoreNavState() {
    try {
      const raw = window.sessionStorage.getItem(NAV_STATE_KEY);
      if (!raw) return;
      const data = JSON.parse(raw);
      if (Array.isArray(data.staffSelected) && data.staffSelected.length) {
        state.staffSelectedKeys = new Set(data.staffSelected);
      }
      if (Array.isArray(data.pairSelected) && data.pairSelected.length &&
          !state.selectedPairKeys.size) {
        state.selectedPairKeys = new Set(data.pairSelected);
      }
      if (Array.isArray(data.yearEndSelected) &&
          data.yearEndSelected.length) {
        state.yearEndSelected = new Set(data.yearEndSelected);
      }
      if (data.yearEndYear && els.yearEndYear) {
        els.yearEndYear.value = data.yearEndYear;
      }
      renderYearEndUnits();
    } catch (_) {}
  }
  async function navigateToFeature(kind) {
    const moduleOf = { staff: "staff", yearend: "yearend",
      params: "params", interaction: "drug", dmdc: "drug", ngoaidm: "drug",
      manufacturer: "drug" };
    if (!moduleOf[kind]) return false;
    if (kind === "manufacturer") {
      setActiveModule("drug"); setDrugFunction("dmdc");
    } else if (moduleOf[kind] === "drug") {
      setActiveModule("drug"); setDrugFunction(kind);
    } else setActiveModule(moduleOf[kind]);
    saveNavState(); schedulePanelSnapshot();
    if (pageKind === kind) {
      if (kind === "interaction" && !state.drugAutoLoadStarted) {
        autoLoadInteractionOnce().catch(() => {});
      } else if (kind === "staff" && state.staffLoaded &&
          els.staffSearch) els.staffSearch.focus();
      else if (kind === "yearend") {
        renderYearEndUnits();
        if (!state.yearEndLoaded && !state.yearEndLoading) {
          loadYearEnd().catch(() => {});
        }
      }
      return false;
    }
    setPanelVisible(true);
    try {
      if (kind === "staff" && storageArea) {
        await setStaffAutoRunAsync(storageArea);
      }
      if (kind === "interaction" && storageArea) {
        await clearInteractionReturnAsync(storageArea);
      }
    } catch (_) { /* vẫn chuyển trang */ }
    saveNavState();
    window.location.assign(routeUrl(window.location.origin, kind));
    return true;
  }

  // ---------- Dược: Thêm thuốc vào DMDC SYT (0.66, sửa ánh xạ 0.67) ----------
  function setDrugFunction(fn) {
    state.drugFunction = ["dmdc", "ngoaidm"].includes(fn) ? fn : "interaction";
    if (els.dmdcBlock) els.dmdcBlock.hidden = state.drugFunction !== "dmdc";
    if (els.ngoaidmBlock) {
      els.ngoaidmBlock.hidden = state.drugFunction !== "ngoaidm";
    }
    if (els.interactionBlock) {
      els.interactionBlock.hidden = state.drugFunction !== "interaction";
    }
    const dmdc = state.drugFunction === "dmdc";
    const ngoaidm = state.drugFunction === "ngoaidm";
    if (els.add) els.add.hidden = dmdc || ngoaidm;
    if (els.pause) els.pause.hidden = dmdc || ngoaidm || !state.bulkRunning;
    if (els.dmdcStart) els.dmdcStart.hidden = !dmdc;
    if (els.dmdcAddOne) els.dmdcAddOne.hidden = true;
    if (els.dmdcPause) els.dmdcPause.hidden = !dmdc || !state.dmdcRunning;
    if (els.dmdcStop) {
      els.dmdcStop.hidden = !dmdc;
      els.dmdcStop.disabled = !state.dmdcRunning;
    }
    if (els.ngoaidmStart) els.ngoaidmStart.hidden = !ngoaidm;
    if (els.ngoaidmPause) {
      els.ngoaidmPause.hidden = !ngoaidm || !state.ngoaidmRunning;
    }
    if (els.ngoaidmStop) {
      els.ngoaidmStop.hidden = !ngoaidm;
      els.ngoaidmStop.disabled = !state.ngoaidmRunning;
    }
    markActiveFunction();
    renderChrome(); schedulePanelSnapshot();
  }
  function dmdcLog(line) {
    if (els.dmdcLog) {
      const div = document.createElement("div"); div.textContent = line;
      els.dmdcLog.appendChild(div);
    }
    schedulePanelSnapshot();
  }
  function renderDmdc() {
    if (!els.dmdcList) return;
    const counts = dmdcCounts(state.dmdcRows);
    if (els.dmdcSummary) els.dmdcSummary.textContent = state.dmdcRows.length
      ? "Tổng " + counts.total + " · YHCT (05) " + counts.yhct +
        " · Tân dược " + counts.tanDuoc +
        (counts.missing ? " · Thiếu mã " + counts.missing : "") +
        (counts.duplicates.length
          ? " · Trùng mã: " + counts.duplicates.join(", ") : "")
      : "";
    els.dmdcList.innerHTML = state.dmdcRows.map((r) =>
      '<div class="ttt-dmdc-row' +
      (state.dmdcPreviewKey === r.key ? " ttt-dmdc-previewing" : "") +
      '" role="listitem">' +
      '<input type="checkbox" data-dmdc-select="' + esc(r.key) + '"' +
      (state.dmdcSelected.has(r.key) ? " checked" : "") +
      ' aria-label="Chọn ' + esc(r.maThuoc + " " + r.tenThuoc) + '">' +
      '<span class="ttt-dmdc-main ttt-preview-name" role="button" tabindex="0" ' +
      'data-dmdc-preview="' + esc(r.key) + '" title="Bấm để điền thử vào form HIS" ' +
      'aria-label="Điền thử ' + esc(r.tenThuoc) + ' vào form HIS"><strong>' +
      esc(r.maThuoc || "(thiếu mã)") + " — " + esc(r.tenThuoc) +
      '</strong><small>' +
      esc(r.loai === "YHCT" ? "Thuốc YHCT" : "Tân dược") + " · " +
      esc(r.hoatChat) + " · " + esc(r.hamLuong) + " · " +
      esc(r.soDangKy) + '</small></span></div>').join("");
    if (els.dmdcSelectedInfo) {
      els.dmdcSelectedInfo.textContent = "Đã chọn " +
        state.dmdcSelected.size + "/" + state.dmdcRows.length;
    }
    if (els.dmdcCheckAll) {
      els.dmdcCheckAll.checked = state.dmdcRows.length > 0 &&
        state.dmdcSelected.size === state.dmdcRows.length;
      els.dmdcCheckAll.indeterminate = state.dmdcSelected.size > 0 &&
        state.dmdcSelected.size < state.dmdcRows.length;
    }
    if (els.dmdcStart) {
      els.dmdcStart.disabled = !state.dmdcSelected.size || state.dmdcRunning;
    }
    renderChrome(); schedulePanelSnapshot();
  }
  function handleDmdcImport(payload) {
    setActiveModule("drug"); setDrugFunction("dmdc");
    if (payload.error) {
      if (els.dmdcMessage) els.dmdcMessage.textContent =
        "Import lỗi: " + payload.error;
      schedulePanelSnapshot(); return;
    }
    state.dmdcRows = Array.isArray(payload.rows) ? payload.rows : [];
    state.dmdcSelected = new Set(state.dmdcRows.map((r) => r.key));
    state.dmdcPreviewKey = ""; saveDmdcSession();
    const counts = dmdcCounts(state.dmdcRows);
    if (els.dmdcMessage) els.dmdcMessage.textContent =
      "Đã import " + (payload.fileName || "file Excel") + ": " +
      counts.total + " dòng, YHCT " + counts.yhct + ", Tân dược " +
      counts.tanDuoc + ". Bấm vào tên thuốc để tự điền thử vào form HIS kiểm tra, thấy đúng mới bấm Thêm; hoặc check chọn rồi Thêm hàng loạt.";
    renderDmdc();
  }

  const DMDC_SESSION_KEY = "hisL3.dmdcImport.v1";
  function saveDmdcSession() {
    try {
      window.sessionStorage.setItem(DMDC_SESSION_KEY, JSON.stringify({
        rows: state.dmdcRows, selected: [...state.dmdcSelected],
        previewKey: state.dmdcPreviewKey }));
    } catch (_) {}
  }
  function restoreDmdcSession() {
    try {
      const raw = window.sessionStorage.getItem(DMDC_SESSION_KEY);
      if (!raw) return false;
      const data = JSON.parse(raw);
      if (!Array.isArray(data.rows) || !data.rows.length) return false;
      state.dmdcRows = data.rows;
      state.dmdcSelected = new Set(Array.isArray(data.selected)
        ? data.selected : data.rows.map((r) => r.key));
      state.dmdcPreviewKey = data.previewKey || "";
      if (pageKind === "dmdc") {
        setActiveModule("drug"); setDrugFunction("dmdc");
      }
      renderDmdc();
      return true;
    } catch (_) { return false; }
  }
  function setHisField(el, value) {
    el.focus && el.focus();
    el.value = value === null || value === undefined ? "" : String(value);
    const EventCtor = (el.ownerDocument &&
      el.ownerDocument.defaultView &&
      el.ownerDocument.defaultView.Event) || Event;
    for (const type of ["input", "change", "keyup"]) {
      el.dispatchEvent(new EventCtor(type, { bubbles: true }));
    }
  }
  // 0.78: gán giá trị lặng, không focus/keyup (tránh autocomplete HIS
  // xóa ô); combobox vẫn phát change để HIS nhận phân loại.
  function setHisFieldQuiet(el, value, fireChange) {
    const proto = el.tagName === "SELECT"
      ? window.HTMLSelectElement.prototype
      : el.tagName === "TEXTAREA"
        ? window.HTMLTextAreaElement.prototype
        : window.HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, "value");
    if (setter && setter.set) setter.set.call(el, String(value ?? ""));
    else el.value = String(value ?? "");
    el.dispatchEvent(new Event("input", { bubbles: true }));
    if (fireChange) el.dispatchEvent(new Event("change", { bubbles: true }));
  }
  // 0.69: chọn 1 thuốc -> điền thử đủ trường vào form HIS, KHÔNG lưu,
  // KHÔNG bấm Thêm. Người dùng thấy đúng mới bấm Thêm trên form HIS
  // hoặc nút "Thêm thuốc này" trên panel.
  async function fillDmdcFormPreview(key) {
    const row = state.dmdcRows.find((r) => r.key === key);
    if (!row) return false;
    state.dmdcPreviewKey = key; saveDmdcSession(); renderDmdc();
    setDrugFunction("dmdc");
    if (pageKind !== "dmdc") {
      if (els.dmdcMessage) els.dmdcMessage.textContent =
        "Đang chuyển sang màn DMDC SYT để điền thử " + row.tenThuoc + "…";
      schedulePanelSnapshot();
      window.location.href = window.location.origin +
        "/web_his/dmdc_vattu_soyte";
      return true;
    }
    // 0.77: click thuốc CHỈ điền thử tại chỗ. Tuyệt đối không kiểm
    // tra/thêm nhà sản xuất ở bước này (trước đây mỗi lần click lại
    // thêm hãng một lần gây trùng). Chỉ khi bấm Thêm trên form HIS,
    // Thêm thuốc này hoặc Thêm hàng loạt mới ensureManufacturers.
    // 0.78 (video thật 0.77): combobox đổi sang Thuốc YHCT nhưng mọi
    // ô chữ trống — HIS xóa form khi đổi combobox Tân dược/YHCT, và
    // setHisField focus+keyup từng ô kích hoạt autocomplete xóa giá
    // trị. Nay: chọn combobox TRƯỚC, chờ HIS ổn định, điền lặng theo
    // nhãn trường nhìn thấy (dự phòng id), đọc ngược kiểm chứng, ô
    // nào bị xóa thì điền lại, báo số trường đọc ngược thật.
    if (els.dmdcMessage) els.dmdcMessage.textContent =
      "Đang điền thử " + row.maThuoc + " — " + row.tenThuoc +
      " vào form HIS…";
    schedulePanelSnapshot();
    const loaiLabel = dmdcLoaiLabel(row);
    const wantLoaiCode = row.loai === "YHCT" ? "0" : "1";
    let loaiOk = false;
    let loaiChanged = false;
    const loaiSel = document.getElementById("lathuoc_syt") ||
      [...document.querySelectorAll("select")].find((sel) =>
        !(sel.closest && sel.closest("#ttt-panel")) &&
        [...sel.options].some((o) => /YHCT|tân dược/i.test(o.textContent)));
    if (loaiSel) {
      const opt = [...loaiSel.options].find((o) =>
        String(o.value) === wantLoaiCode || o.textContent.trim() === loaiLabel);
      if (opt) {
        loaiChanged = String(loaiSel.value) !== String(opt.value);
        if (loaiChanged) setHisFieldQuiet(loaiSel, opt.value, true);
        loaiOk = true;
      }
    }
    if (loaiChanged) await sleep(500);
    // Ưu tiên tìm đúng theo id/name của form#vattu_syt TRƯỚC (tránh
    // findHisFieldByLabel khớp nhầm nhãn con như "Hoạt chất" -> "Mã
    // hoạt chất", "Hãng sản xuất" -> input hidden #hsx_syt).
    const findDmdcInput = (id, label) => {
      const byId = document.getElementById(id);
      if (byId && !(byId.closest && byId.closest("#ttt-panel"))) return byId;
      const byName = document.querySelector('form#vattu_syt [name="' + id + '"]') ||
        document.querySelector('[name="' + id + '"]');
      if (byName && !(byName.closest && byName.closest("#ttt-panel"))) return byName;
      return findHisFieldByLabel(label);
    };
    const values = dmdcFormValues(row);
    const fillOnce = () => {
      for (const [id, label, value] of values) {
        const el = findDmdcInput(id, label);
        if (el && !(el.closest && el.closest("#ttt-panel"))) {
          setHisFieldQuiet(el, value, false);
        }
      }
    };
    fillOnce();
    // Tra sẵn mã ẩn #hsx_syt và #nsx_syt (chỉ đọc API, không thêm mới
    // hãng ở bước điền thử) để nếu người dùng bấm Thêm trên form HIS
    // sẽ không bị báo "Chưa nhập hãng sản xuất / nhà sản xuất!".
    try {
      const hsxEl = document.getElementById("hsx_syt");
      if (hsxEl) {
        hsxEl.value = "";
        if (row.nhaSx) {
          const maHang = await dmdcLookup("/web_his/dmdc_vattu_soyte_hangsx",
            row.nhaSx, "TEN_HANG_SX", "MA_HANG_SX", "1");
          hsxEl.value = String(maHang);
        }
      }
    } catch (_) { /* hãng chưa có: để trống, guard nút Thêm sẽ tự thêm khi bấm */ }
    try {
      const nsxEl = document.getElementById("nsx_syt");
      if (nsxEl) {
        nsxEl.value = "";
        if (row.nuocSx) {
          const maNuoc = await dmdcLookup("/web_his/dmdc_vattu_soyte_nuocsx",
            row.nuocSx, "TEN_QUOC_GIA", "MA_QUOC_GIA", "133");
          nsxEl.value = String(maNuoc);
        }
      }
    } catch (_) { /* nước chưa tra được */ }
    await sleep(300);
    // Đọc ngược: ô bị HIS xóa/sửa thì điền lại một lượt lặng.
    const readback = () => values.map(([id, label, value]) => {
      const el = findDmdcInput(id, label);
      const ok = !!el && normText(el.value) === normText(value);
      return { label, ok };
    });
    if (readback().some((r) => !r.ok)) { fillOnce(); await sleep(300); }
    const checked = readback();
    const filled = checked.filter((r) => r.ok).length + (loaiOk ? 1 : 0);
    const missing = checked.filter((r) => !r.ok).map((r) => r.label);
    if (!loaiOk) missing.push("Tân dược/YHCT (" + loaiLabel + ")");
    const first = document.getElementById("tenthuoc_syt") ||
      findHisFieldByLabel("Tên thuốc/vật tư");
    if (first) first.scrollIntoView({ block: "center" });
    if (els.dmdcMessage) els.dmdcMessage.textContent =
      (filled ? "Đã điền thử " : "Điền thử LỖI: chưa điền được trường nào cho ") +
      row.maThuoc + " — " + row.tenThuoc + " (" +
      (row.loai === "YHCT" ? "Thuốc YHCT" : "Tân dược") + ") vào form HIS: " +
      filled + "/19 trường (đọc ngược kiểm chứng), CHƯA LƯU, chưa thêm nhà sản xuất." +
      (missing.length ? " Chưa điền được: " + missing.join(", ") + "." : "") +
      " Kiểm tra form, thấy đúng thì bấm Thêm trên form HIS hoặc nút " +
      "Thêm thuốc này/Thêm hàng loạt trên panel; lúc đó addon mới " +
      "kiểm tra hãng, chưa có mới thêm ngầm rồi thêm thuốc.";
    dmdcLog("Điền thử (chưa lưu): [" + row.maThuoc + "] " + row.tenThuoc +
      " — " + filled + "/19 trường");
    renderChrome(); schedulePanelSnapshot();
    return true;
  }
  async function dmdcFetchJson(path, init) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 15000);
    try {
      const feature = /hangsx|timkiemtennhasx/.test(path)
        ? "manufacturer"
        : /ngoaidm|dsnhomvattu|dsvattu/.test(path) ? "ngoaidm" : "dmdc";
      const logged = await auditFetch(feature,
        "API " + String((init && init.method) || "GET") + " " +
          String(path).split("?")[0],
        path, Object.assign(
          { credentials: "include", signal: ctrl.signal }, init || {}));
      if (!logged.response.ok) {
        throw new Error("HIS trả HTTP " + logged.response.status);
      }
      return logged.text;
    } finally { clearTimeout(timer); }
  }
  async function dmdcExistingKeys() {
    const keys = new Set();
    for (const lathuoc of ["0", "1"]) {
      const q = new URLSearchParams({ lathuoc, filterscount: "0",
        groupscount: "0", pagenum: "0", pagesize: "10",
        recordstartindex: "0", recordendindex: "16", featureClass: "P",
        style: "full", maxRows: "100000", username: "", _: String(Date.now()) });
      const text = await dmdcFetchJson(
        "/web_his/danhsach_dmdc_vattu_soyte?" + q.toString());
      let rows = [];
      try { rows = JSON.parse(text); } catch (_) { rows = []; }
      if (Array.isArray(rows)) rows.forEach((r) => keys.add(
        dmdcFullRowKey(r, lathuoc)));
    }
    return keys;
  }
  async function dmdcLookup(path, term, nameField, codeField, preferCode) {
    const q = new URLSearchParams({ url: "", sidx: "", page: "1", sord: "",
      rows: "100", searchTerm: String(term || "").slice(0, 60) });
    const text = await dmdcFetchJson(path + "?" + q.toString());
    let data = null;
    try { data = JSON.parse(text); } catch (_) { data = null; }
    const rows = data && Array.isArray(data.rows) ? data.rows : [];
    const norm = (s) => normText(s);
    const exact = rows.filter((r) => norm(r[nameField]) === norm(term));
    if (!exact.length) {
      throw new Error("Không tìm thấy khớp chính xác \"" + term +
        "\" trong danh mục HIS");
    }
    const chosen = exact.find((r) => String(r[codeField]) === String(preferCode)) ||
      exact[0];
    return chosen[codeField];
  }

  // ---------- Tự thêm nhà sản xuất chưa có (0.77) ----------
  // CHỈ gọi khi người dùng bấm Thêm trên form HIS / Thêm thuốc này /
  // Thêm hàng loạt. Click thuốc điền thử không được gọi vào đây.
  // Kiểm tra hãng chạy ngầm bằng API tra hãng. Hãng chưa có (chưa
  // có API thêm nhà SX trong HAR, không đoán payload): nạp form
  // /web_his/duoc_nhasx trong iframe ẩn display:none ngay trong
  // trang chức năng đang hoạt động, điền Tên nhà sản xuất + bấm
  // Thêm + kiểm chứng tra lại được, xong gỡ iframe. Không mở
  // tab/link nhìn thấy, không điều hướng tab người dùng.
  // Không thêm ngầm được: trả danh sách hãng lỗi, caller báo tại
  // panel, vẫn ở màn chức năng. Chưa có API thêm nhà SX trong HAR
  // nên không đoán payload.
  function manufacturerMessage(feature, text) {
    const el = feature === "ngoaidm" ? els.ngoaidmMessage : els.dmdcMessage;
    if (el) el.textContent = text;
    schedulePanelSnapshot();
  }
  function manufacturerNormKey(name) {
    return normText(name).replace(/[^a-z0-9]+/g, " ").trim()
      .replace(/\s+/g, " ");
  }
  // Kiểm tra hãng ĐÃ CÓ chưa, chống trùng tuyệt đối: nhớ hãng đã
  // xác nhận trong phiên, tra cả hai nguồn, nhiều từ khóa (tên đầy
  // đủ + 30 ký tự đầu), rows=100, khớp đúng tên sau chuẩn hóa
  // (bỏ dấu/hoa thường/dấu câu). Có rồi thì trả mã, không thêm nữa.
  async function manufacturerExactCode(name) {
    const key = manufacturerNormKey(name);
    if (!key) return "";
    if (state.manufacturerKnown.has(key)) {
      return state.manufacturerKnown.get(key);
    }
    const terms = [...new Set([String(name || "").trim(),
      String(name || "").trim().slice(0, 30)].filter(Boolean))];
    const sources = [
      ["/web_his/dmdc_vattu_soyte_hangsx", "TEN_HANG_SX", "MA_HANG_SX"],
      ["/web_his/timkiemtennhasx", "TENNHASX", "MANHASX"],
    ];
    for (const [path, nameField, codeField] of sources) {
      for (const term of terms) {
        const q = new URLSearchParams({ url: "", sidx: "", sord: "",
          page: "1", rows: "100", searchTerm: term });
        try {
          const data = JSON.parse(await dmdcFetchJson(
            path + "?" + q.toString()));
          const rows = data && Array.isArray(data.rows) ? data.rows : [];
          const hit = rows.find((r) =>
            manufacturerNormKey(r[nameField]) === key);
          if (hit) {
            const code = String(hit[codeField]);
            state.manufacturerKnown.set(key, code);
            return code;
          }
        } catch (_) { /* thử từ khóa/nguồn tiếp */ }
      }
    }
    return "";
  }
  // Trả [] nếu đủ hãng/đã thêm ngầm xong; trả [hãng lỗi...] nếu
  // không thêm ngầm được. Không bao giờ điều hướng tab hiện tại.
  // Chống trùng: gộp tên trùng sau chuẩn hóa, khóa một lượt chạy
  // duy nhất (lượt sau chờ lượt trước rồi kiểm tra lại, hãng đã có
  // thì không thêm nữa), mỗi hãng chỉ bấm Thêm tối đa một lần/lượt.
  async function ensureManufacturers(names, feature) {
    while (state.manufacturerEnsurePromise) {
      try { await state.manufacturerEnsurePromise; } catch (_) {}
    }
    const run = ensureManufacturersOnce(names, feature);
    state.manufacturerEnsurePromise = run;
    try { return await run; } finally {
      if (state.manufacturerEnsurePromise === run) {
        state.manufacturerEnsurePromise = null;
      }
    }
  }
  async function ensureManufacturersOnce(names, feature) {
    const byKey = new Map();
    for (const raw of names || []) {
      const name = String(raw || "").trim();
      const key = manufacturerNormKey(name);
      if (key && !byKey.has(key)) byKey.set(key, name);
    }
    const missing = [];
    for (const name of byKey.values()) {
      if (!(await manufacturerExactCode(name))) missing.push(name);
    }
    if (!missing.length) return [];
    manufacturerMessage(feature,
      "Nhà sản xuất chưa có trong danh sách: " + missing.join("; ") +
      ". Addon đang thêm ngầm, không mở tab/trang khác, bạn ở " +
      "nguyên màn này, " +
      "không phải thao tác…");
    try {
      const failed = await addManufacturersHidden(missing);
      // Kiểm chứng lại từ tab chính trước khi kết luận; hãng tra lại
      // được thì ghi nhớ, lần bấm Thêm sau không thêm trùng nữa.
      const still = [];
      for (const name of missing) {
        if (!(await manufacturerExactCode(name))) still.push(name);
      }
      if (!still.length) {
        missing.forEach((name) => recordRollbackItem(feature, {
          feature: "manufacturer",
          key: "manufacturer-" + manufacturerNormKey(name),
          label: "Nhà sản xuất: " + name }));
        manufacturerMessage(feature,
          "Đã thêm ngầm nhà sản xuất: " + missing.join("; ") +
          ". Đang tiếp tục tại màn này…");
        return [];
      }
      const note = failed.length ? failed
        : still.map((n) => n + " (chưa tra lại được)");
      manufacturerMessage(feature,
        "Chưa thêm ngầm được nhà sản xuất: " + note.join("; ") +
        ". Vẫn ở màn chức năng này, kiểm tra hãng trước khi Thêm.");
      return note;
    } catch (e) {
      const note = missing.map((n) => n + " (" +
        (e && e.message ? e.message : String(e)) + ")");
      manufacturerMessage(feature,
        "Chưa thêm ngầm được nhà sản xuất: " + note.join("; ") +
        ". Vẫn ở màn chức năng này, kiểm tra hãng trước khi Thêm.");
      return note;
    }
  }
  // 0.77: nút Thêm TRÊN FORM HIS (DMDC SYT/ngoài DM) cho thuốc vừa
  // click điền thử: chặn cú bấm đầu, kiểm tra hãng (có rồi không
  // thêm nữa), chưa có mới thêm ngầm (form ẩn), xong mới bấm Thêm
  // thật một lần. Không có thuốc điền thử thì không can thiệp.
  function installHisNativeAddManufacturerGuard() {
    if (isHiddenManufacturerFrame) return;
    if (pageKind !== "dmdc" && pageKind !== "ngoaidm") return;
    document.addEventListener("click", (e) => {
      if (state.hisNativeAddBypass) {
        state.hisNativeAddBypass = false;
        return;
      }
      const btn = e.target && e.target.closest
        ? e.target.closest(
            "button, input[type='button'], input[type='submit'], a")
        : null;
      if (!btn || (btn.closest && btn.closest("#ttt-panel"))) return;
      if (normText(btn.innerText || btn.value || "") !== "them") return;
      const feature = pageKind === "dmdc" ? "dmdc" : "ngoaidm";
      const row = feature === "dmdc"
        ? state.dmdcRows.find((r) => r.key === state.dmdcPreviewKey)
        : state.ngoaidmRows.find((r) => r.key === state.ngoaidmPreviewKey);
      if (!row) return;
      const manufacturer = feature === "dmdc" ? row.nhaSx : row.nhaSanXuat;
      e.preventDefault(); e.stopPropagation();
      if (state.hisNativeAddBusy) return;
      state.hisNativeAddBusy = true;
      (async () => {
        try {
          const failed = manufacturer
            ? await ensureManufacturers([manufacturer], feature) : [];
          if (failed.length) return;
          if (feature === "dmdc") {
            const hsxEl = document.getElementById("hsx_syt");
            if (hsxEl && !hsxEl.value.trim() && manufacturer) {
              try {
                hsxEl.value = String(await dmdcLookup(
                  "/web_his/dmdc_vattu_soyte_hangsx", manufacturer,
                  "TEN_HANG_SX", "MA_HANG_SX", "1"));
              } catch (_) {}
            }
            const nsxEl = document.getElementById("nsx_syt");
            if (nsxEl && !nsxEl.value.trim() && row.nuocSx) {
              try {
                nsxEl.value = String(await dmdcLookup(
                  "/web_his/dmdc_vattu_soyte_nuocsx", row.nuocSx,
                  "TEN_QUOC_GIA", "MA_QUOC_GIA", "133"));
              } catch (_) {}
            }
          }
          if (feature === "ngoaidm" && manufacturer) {
            // Hãng vừa thêm xong: chọn lại trong autocomplete trước
            // khi bấm Thêm thật.
            try {
              await fillNgoaidmField("nhaSanXuat", "Nhà sản xuất",
                manufacturer);
            } catch (_) { /* form HIS tự báo nếu chưa chọn được */ }
          }
          state.hisNativeAddBypass = true;
          btn.click();
        } finally {
          state.hisNativeAddBusy = false;
        }
      })().catch(() => { state.hisNativeAddBusy = false; });
    }, true);
  }
  function findHisButtonByText(text, doc) {
    const want = normText(text);
    const all = [...(doc || document).querySelectorAll(
      "button, input[type='button'], input[type='submit'], a")]
      .filter((el) =>
        normText(el.innerText || el.value || "") === want);
    // Form ẩn không có layout hiển thị: ưu tiên nút nhìn thấy,
    // không có thì vẫn lấy nút đúng chữ trong form.
    return all.find((el) => el.offsetParent !== null) || all[0] || null;
  }
  function dismissHisDialog(doc) {
    for (const dlg of (doc || document).querySelectorAll(
        "[role='alertdialog'], [role='dialog'], .modal, .ui-dialog, " +
        ".swal2-popup")) {
      if (dlg.offsetParent === null && !doc &&
          !isHiddenManufacturerFrame) {
        continue;
      }
      const btn = [...dlg.querySelectorAll("button, input[type='button']")]
        .find((b) => ["dong y", "ok", "dong"].includes(
          normText(b.innerText || b.value || "")));
      if (btn) { btn.click(); return true; }
    }
    return false;
  }
  // Thêm hãng bằng form ngầm ẩn: iframe display:none trong chính
  // trang chức năng đang hoạt động. Không mở tab/link nhìn thấy,
  // không điều hướng tab người dùng, xong gỡ iframe. Mỗi hãng kiểm
  // tra đã có chưa trước khi điền và ngay trước khi bấm Thêm;
  // đã có thì tuyệt đối không thêm nữa.
  async function addManufacturersHidden(names) {
    const failed = [];
    const queue = [];
    const seen = new Set();
    for (const raw of names || []) {
      const name = String(raw || "").trim();
      const key = manufacturerNormKey(name);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      if (await manufacturerExactCode(name)) continue;
      queue.push(name);
    }
    if (!queue.length) return failed;
    const frame = document.createElement("iframe");
    frame.setAttribute("aria-hidden", "true");
    frame.setAttribute("tabindex", "-1");
    frame.style.display = "none";
    frame.src = window.location.origin +
      "/web_his/duoc_nhasx#hisL3HiddenManufacturer=1";
    document.body.appendChild(frame);
    try {
      const frameDoc = async () => {
        for (let i = 0; i < 40; i++) {
          try {
            const doc = frame.contentDocument;
            if (doc && (doc.getElementById("TenNhaSX") ||
                doc.querySelector('[name="TenNhaSX"]'))) return doc;
          } catch (_) { /* frame chưa nạp/chưa cùng origin */ }
          await sleep(500);
        }
        return null;
      };
      const doc = await frameDoc();
      if (!doc) {
        return queue.map((n) => n +
          " (không nạp được form nhà SX ngầm)");
      }
      for (const name of queue) {
        if (await manufacturerExactCode(name)) continue;
        const field = doc.getElementById("TenNhaSX") ||
          doc.querySelector('[name="TenNhaSX"]');
        if (!field) {
          failed.push(name + " (không thấy form nhà SX ngầm)");
          continue;
        }
        setHisField(field, name);
        await sleep(300);
        // Kiểm tra lại ngay trước khi bấm Thêm: lượt khác vừa thêm
        // xong thì dừng, không tạo bản trùng.
        if (await manufacturerExactCode(name)) continue;
        const addBtn = findHisButtonByText("Thêm", doc);
        if (!addBtn) {
          failed.push(name + " (không thấy nút Thêm form ngầm)");
          continue;
        }
        addBtn.click();
        let ok = false;
        for (let i = 0; i < 30 && !ok; i++) {
          await sleep(500);
          dismissHisDialog(doc);
          ok = !!(await manufacturerExactCode(name));
        }
        if (!ok) failed.push(name + " (thêm ngầm chưa tra lại được)");
      }
      return failed;
    } finally {
      frame.remove();
    }
  }

  async function runDmdcBulk(chosenOverride, skipConfirm, manufacturersChecked) {
    const chosen = chosenOverride && chosenOverride.length ? chosenOverride
      : state.dmdcRows.filter((r) => state.dmdcSelected.has(r.key));
    if (!chosen.length || state.dmdcRunning) return;
    const counts = dmdcCounts(chosen);
    if (!skipConfirm && !window.confirm("Thêm " + chosen.length +
        " thuốc vào DMDC SYT (YHCT " + counts.yhct + ", Tân dược " +
        counts.tanDuoc + ")?")) return;
    if (!manufacturersChecked) {
      if (els.dmdcProgress) {
        els.dmdcProgress.textContent = "Đang kiểm tra nhà sản xuất…";
      }
      schedulePanelSnapshot();
      // Hãng thêm ngầm không được: dòng liên quan báo Lỗi trong tiến
      // trình/file lỗi, dòng khác vẫn chạy, ở nguyên màn DMDC SYT.
      await ensureManufacturers(chosen.map((r) => r.nhaSx), "dmdc");
    }
    state.dmdcRunning = true; state.dmdcPaused = false;
    state.dmdcStopped = false; state.dmdcFailed = 0;
    startRun("dmdc", chosen.length);
    if (els.dmdcLog) els.dmdcLog.innerHTML = "";
    setDrugFunction("dmdc"); renderDmdc();
    let ok = 0, already = 0, failed = 0;
    const progress = (cur) => {
      updateRun("dmdc", { success: ok, already, failed,
        current: cur < chosen.length
          ? chosen[cur].maThuoc + " — " + chosen[cur].tenThuoc : "" });
      const text = (state.dmdcPaused ? "Tạm dừng — " : "") +
        runProgressText(state.runs.dmdc);
      if (els.dmdcProgress) els.dmdcProgress.textContent = text;
      state.dmdcTaskText = text; renderChrome(); schedulePanelSnapshot();
    };
    try {
      progress(0);
      const hangCache = new Map(), nuocCache = new Map();
      for (let i = 0; i < chosen.length; i++) {
        while (state.dmdcPaused && !state.dmdcStopped) await sleep(300);
        if (state.dmdcStopped) break;
        const r = chosen[i];
        try {
          if (!r.maThuoc || !r.tenThuoc) throw new Error("Thiếu mã/tên thuốc");
          const key = dmdcFullRowKey(r);
          if (!hangCache.has(r.nhaSx)) {
            try {
              hangCache.set(r.nhaSx,
                await dmdcLookup("/web_his/dmdc_vattu_soyte_hangsx", r.nhaSx,
                  "TEN_HANG_SX", "MA_HANG_SX", "1"));
            } catch (_) {
              throw new Error("Hãng sản xuất chưa có trong danh sách: " +
                r.nhaSx + " — addon đã tự thử thêm mới nhưng chưa " +
                "tra lại được hãng này");
            }
          }
          if (!nuocCache.has(r.nuocSx)) nuocCache.set(r.nuocSx,
            await dmdcLookup("/web_his/dmdc_vattu_soyte_nuocsx", r.nuocSx,
              "TEN_QUOC_GIA", "MA_QUOC_GIA", "133"));
          const body = dmdcPostBody(dmdcPayloadParts(r,
            hangCache.get(r.nhaSx), nuocCache.get(r.nuocSx)));
          await dmdcFetchJson("/web_his/themvattu_soyte", { method: "POST",
            headers: { "Content-Type":
              "application/x-www-form-urlencoded; charset=UTF-8" }, body });
          ok++;
          recordRollbackItem("dmdc", { key: "dmdc-" + key,
            label: "[" + r.maThuoc + "] " + r.tenThuoc +
              " · SĐK " + (r.soDangKy || "") });
          dmdcLog("[" + r.maThuoc + "] " + r.tenThuoc + " — Thành công (" +
            (r.loai === "YHCT" ? "YHCT" : "Tân dược") + ")");
        } catch (e) {
          failed++; state.dmdcFailed = failed;
          const reason = e && e.message ? e.message : String(e);
          recordRunError("dmdc", { item: "Dòng Excel " + (r.line || (i + 2)),
            code: r.maThuoc, name: r.tenThuoc, reason,
            detail: "Số đăng ký " + (r.soDangKy || "") + " · " +
              (r.loai === "YHCT" ? "YHCT" : "Tân dược") + " · Hãng " +
              (r.nhaSx || "") });
          dmdcLog("[" + (r.maThuoc || "?") + "] " + r.tenThuoc +
            " — Lỗi: " + reason);
        }
        progress(i + 1);
      }
    } catch (e) {
      const reason = e && e.message ? e.message : String(e);
      recordRunError("dmdc", { item: "Toàn đợt", code: "",
        name: "Tải danh sách DMDC SYT", reason });
      dmdcLog("Lỗi tải danh sách DMDC SYT: " + reason);
    } finally {
      if (state.dmdcStopped) {
        chosen.slice(ok + already + failed).forEach((r, j) =>
          recordRunError("dmdc", {
            item: "Dòng Excel " + (r.line || (ok + already + failed + j + 2)),
            code: r.maThuoc, name: r.tenThuoc,
            reason: "Chưa chạy do dừng đợt",
            detail: "Số đăng ký " + (r.soDangKy || "") }));
      }
      finishRun("dmdc", { success: ok, already, failed,
        stopped: state.dmdcStopped, current: "" });
      state.dmdcRunning = false;
      const text = runProgressText(state.runs.dmdc);
      if (els.dmdcProgress) els.dmdcProgress.textContent = text;
      state.dmdcTaskText = text;
      pushTaskHistory("DMDC SYT: " + text);
      setDrugFunction("dmdc"); renderDmdc();
    }
  }
  // ---------- Dược: Thêm Dược vật tư ngoài DM BHYT (0.72) ----------
  // HAR 18:24 bắt API Thêm themvattungoaidm: hàng loạt gọi API trực
  // tiếp (response 1 = đã có, 0 = thêm mới), kiểm chứng danh sách
  // tải lại. Điền thử vẫn điền form HIS, chưa lưu.
  function ngoaidmLog(line) {
    if (els.ngoaidmLog) {
      const div = document.createElement("div"); div.textContent = line;
      els.ngoaidmLog.appendChild(div);
    }
    schedulePanelSnapshot();
  }
  function renderNgoaidm() {
    if (!els.ngoaidmList) return;
    const counts = ngoaidmCounts(state.ngoaidmRows);
    if (els.ngoaidmSummary) els.ngoaidmSummary.textContent =
      state.ngoaidmRows.length
        ? "Tổng " + counts.total + " · Hợp lệ " + counts.valid +
          (counts.invalid ? " · Lỗi thiếu cột bắt buộc " + counts.invalid : "")
        : "";
    els.ngoaidmList.innerHTML = state.ngoaidmRows.map((r) => {
      const bad = r.errors && r.errors.length;
      return '<div class="ttt-dmdc-row' +
        (state.ngoaidmPreviewKey === r.key ? " ttt-dmdc-previewing" : "") +
        '" role="listitem">' +
        '<input type="checkbox" data-ngoaidm-select="' + esc(r.key) + '"' +
        (state.ngoaidmSelected.has(r.key) ? " checked" : "") +
        (bad ? " disabled" : "") +
        ' aria-label="Chọn ' + esc(r.tenVatTu) + '">' +
        '<span class="ttt-dmdc-main ttt-preview-name" role="button" tabindex="0" ' +
        'data-ngoaidm-preview="' + esc(r.key) + '" title="Bấm để điền thử vào form HIS" ' +
        'aria-label="Điền thử ' + esc(r.tenVatTu) + ' vào form HIS">' +
        "<strong>Dòng " + r.line + " — " +
        esc(r.tenVatTu || "(thiếu tên)") + "</strong><small>" +
        esc([r.donViTinh, r.cachSuDung, r.donGiaBv, r.nhaSanXuat,
          r.nuocSanXuat].filter(Boolean).join(" · ")) +
        (bad ? " · Lỗi: " + esc(r.errors.join("; ")) : "") +
        "</small></span></div>";
    }).join("");
    if (els.ngoaidmSelectedInfo) {
      els.ngoaidmSelectedInfo.textContent = "Đã chọn " +
        state.ngoaidmSelected.size + "/" + counts.valid + " dòng hợp lệ";
    }
    if (els.ngoaidmCheckAll) {
      els.ngoaidmCheckAll.checked = counts.valid > 0 &&
        state.ngoaidmSelected.size === counts.valid;
      els.ngoaidmCheckAll.indeterminate = state.ngoaidmSelected.size > 0 &&
        state.ngoaidmSelected.size < counts.valid;
    }
    if (els.ngoaidmStart) {
      els.ngoaidmStart.disabled = !state.ngoaidmSelected.size ||
        state.ngoaidmRunning;
    }
    renderChrome(); schedulePanelSnapshot();
  }
  function handleNgoaidmImport(payload) {
    setActiveModule("drug"); setDrugFunction("ngoaidm");
    if (payload.error) {
      if (els.ngoaidmMessage) els.ngoaidmMessage.textContent =
        "Import lỗi: " + payload.error;
      schedulePanelSnapshot(); return;
    }
    state.ngoaidmRows = Array.isArray(payload.rows) ? payload.rows : [];
    state.ngoaidmSelected = new Set(state.ngoaidmRows
      .filter((r) => !r.errors || !r.errors.length).map((r) => r.key));
    state.ngoaidmPreviewKey = ""; saveNgoaidmSession();
    const counts = ngoaidmCounts(state.ngoaidmRows);
    // Dòng lỗi thiếu cột bắt buộc vào file lỗi ngay sau import.
    state.runs.ngoaidm = createRunProgress("ngoaidm", counts.total);
    state.ngoaidmFailed = counts.invalid;
    for (const r of state.ngoaidmRows) {
      if (r.errors && r.errors.length) {
        recordRunError("ngoaidm", { item: "Dòng " + r.line, code: "",
          name: r.tenVatTu, reason: r.errors.join("; "),
          detail: "Kiểm tra file import theo file mẫu" });
      }
    }
    if (els.ngoaidmMessage) els.ngoaidmMessage.textContent =
      "Đã import " + (payload.fileName || "file mẫu đã điền") + ": " +
      counts.total + " dòng, hợp lệ " + counts.valid +
      (counts.invalid ? ", lỗi " + counts.invalid +
        " dòng thiếu cột bắt buộc (xem Xuất file lỗi)" : "") +
      ". Bấm vào tên dòng để tự điền thử kiểm tra form, thấy đúng mới Thêm hàng loạt đã chọn.";
    renderNgoaidm(); renderRunProgress();
  }
  const NGOAIDM_SESSION_KEY = "hisL3.ngoaidmImport.v1";
  function saveNgoaidmSession() {
    try {
      window.sessionStorage.setItem(NGOAIDM_SESSION_KEY, JSON.stringify({
        rows: state.ngoaidmRows, selected: [...state.ngoaidmSelected],
        previewKey: state.ngoaidmPreviewKey }));
    } catch (_) {}
  }
  function restoreNgoaidmSession() {
    try {
      const raw = window.sessionStorage.getItem(NGOAIDM_SESSION_KEY);
      if (!raw) return false;
      const data = JSON.parse(raw);
      if (!Array.isArray(data.rows) || !data.rows.length) return false;
      state.ngoaidmRows = data.rows;
      state.ngoaidmSelected = new Set(Array.isArray(data.selected)
        ? data.selected : []);
      state.ngoaidmPreviewKey = data.previewKey || "";
      if (pageKind === "ngoaidm") {
        setActiveModule("drug"); setDrugFunction("ngoaidm");
      }
      renderNgoaidm();
      return true;
    } catch (_) { return false; }
  }
  function downloadTextFile(filename, text) {
    try {
      const done = chrome.runtime.sendMessage(
        { type: DOWNLOAD_TYPE, filename, text });
      if (done && done.catch) done.catch(() => {});
    } catch (_) { /* dự phòng bên dưới */ }
    try {
      const url = URL.createObjectURL(new Blob([text],
        { type: "text/csv;charset=utf-8" }));
      const a = document.createElement("a");
      a.href = url; a.download = filename;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    } catch (_) { /* sidepanel đã nhận */ }
  }
  function downloadBinaryFile(filename, bytes, mime) {
    try {
      const done = chrome.runtime.sendMessage({ type: DOWNLOAD_TYPE,
        filename, mime, base64: ngoaidmBytesToBase64(bytes) });
      if (done && done.catch) done.catch(() => {});
    } catch (_) { /* dự phòng bên dưới */ }
    try {
      const url = URL.createObjectURL(new Blob([bytes], { type: mime }));
      const a = document.createElement("a");
      a.href = url; a.download = filename;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    } catch (_) { /* sidepanel đã nhận */ }
  }
  // Tìm ô nhập theo nhãn trường trên form HIS (không đoán id).
  function findHisFieldByLabel(label, doc) {
    const want = normText(label);
    const labels = [...(doc || document).querySelectorAll(
      "label, td, th, span, div")].filter((el) => {
      const t = normText(el.textContent || "").replace(/\s*\*\s*$/, "");
      return t === want && el.children.length <= 2;
    });
    for (const lab of labels) {
      if (lab.htmlFor) {
        const byFor = (doc || document).getElementById(lab.htmlFor);
        if (byFor) return byFor;
      }
      let node = lab;
      for (let depth = 0; depth < 4 && node; depth++) {
        node = node.parentElement;
        if (!node) break;
        const field = node.querySelector(
          "input:not([type=hidden]):not([type=checkbox]), select, textarea");
        if (field) return field;
      }
    }
    return null;
  }
  async function fillNgoaidmField(key, label, value) {
    const el = findHisFieldByLabel(label);
    if (!el) throw new Error("Không thấy trường " + label + " trên form");
    if (el.tagName === "SELECT") {
      const opt = [...el.options].find((o) =>
        normText(o.textContent) === normText(value) ||
        String(o.value) === String(value));
      if (!opt) throw new Error("Trường " + label +
        " không có lựa chọn: " + value);
      setHisField(el, opt.value);
      await sleep(350); // Nhóm phụ thuộc Loại cần nạp lại
      return;
    }
    setHisField(el, value);
    if (key === "nhaSanXuat" || key === "nuocSanXuat") {
      // Autocomplete: chờ gợi ý, chọn đúng tên; không có thì báo lỗi,
      // không thêm khi hãng/nước chưa có trong danh sách.
      for (let i = 0; i < 16; i++) {
        await sleep(250);
        const items = [...document.querySelectorAll(
          ".cg-autocomplete-item, .ui-menu-item, .autocomplete-suggestion, " +
          "[role=option], .tt-suggestion")].filter((n) =>
          n.offsetParent !== null && normText(n.textContent));
        const exact = items.find((n) =>
          normText(n.textContent) === normText(value));
        if (exact) { exact.click(); await sleep(200); return; }
        if (items.length && i > 8) break;
      }
      throw new Error(label + " chưa có trong danh sách gợi ý: " + value);
    }
  }
  async function fillNgoaidmForm(row) {
    let filled = 0; const missing = [];
    for (const [key, label, value] of ngoaidmFormValues(row)) {
      try { await fillNgoaidmField(key, label, value); filled++; }
      catch (e) { missing.push(e.message || String(e)); }
    }
    // 0.78: đọc ngược như DMDC — ô chữ bị HIS xóa thì điền lại lặng.
    await sleep(350);
    for (const [key, label, value] of ngoaidmFormValues(row)) {
      if (!String(value || "").trim()) continue;
      const el = findHisFieldByLabel(label);
      if (el && el.tagName !== "SELECT" &&
          normText(el.value) !== normText(value)) {
        setHisFieldQuiet(el, value, false);
      }
    }
    // Checkbox Tạm ngưng / Ngoài danh mục (khóa đã tích sẵn).
    for (const [label, val, fallback] of [
      ["Tạm ngưng", row.tamNgung, false],
      ["Ngoài danh mục", row.ngoaiDanhMuc, true]]) {
      const want = normText(label);
      const box = [...document.querySelectorAll("input[type=checkbox]")]
        .find((b) => {
          const wrap = b.closest("label, td, div");
          return wrap && normText(wrap.textContent).includes(want);
        });
      if (box && !box.disabled) {
        const checked = ngoaidmYesNo(val, fallback);
        if (box.checked !== checked) box.click();
        filled++;
      }
    }
    return { filled, missing };
  }
  async function fillNgoaidmFormPreview(key) {
    const row = state.ngoaidmRows.find((r) => r.key === key);
    if (!row) return false;
    state.ngoaidmPreviewKey = key; saveNgoaidmSession(); renderNgoaidm();
    setDrugFunction("ngoaidm");
    if (pageKind !== "ngoaidm") {
      if (els.ngoaidmMessage) els.ngoaidmMessage.textContent =
        "Đang chuyển sang màn Dược vật tư ngoài DM BHYT để điền thử " +
        row.tenVatTu + "…";
      schedulePanelSnapshot();
      window.location.href = window.location.origin +
        "/web_his/duocvattungoaidm";
      return true;
    }
    // 0.77: click dòng CHỈ điền thử, không ensureManufacturers,
    // không thêm nhà SX ngầm. Thêm hãng chỉ khi bấm Thêm/Thêm
    // hàng loạt (xem guard nút Thêm HIS + runNgoaidmBulk).
    const { filled, missing } = await fillNgoaidmForm(row);
    if (els.ngoaidmMessage) els.ngoaidmMessage.textContent =
      "Đã điền thử dòng " + row.line + " — " + row.tenVatTu +
      " vào form HIS: " + filled + " trường, CHƯA LƯU, chưa thêm " +
      "nhà sản xuất." +
      (missing.length ? " Chưa điền được: " + missing.join("; ") + "." : "") +
      " Kiểm tra form, thấy đúng thì bấm Thêm trên form HIS hoặc Thêm " +
      "hàng loạt đã chọn trên panel; lúc đó addon mới kiểm tra hãng, " +
      "chưa có mới thêm ngầm rồi thêm thuốc.";
    ngoaidmLog("Điền thử (chưa lưu): dòng " + row.line + " " +
      row.tenVatTu + " — " + filled + " trường");
    renderChrome(); schedulePanelSnapshot();
    return true;
  }
  async function ngoaidmExistingKeys() {
    const q = new URLSearchParams({ MaNhomVatTu: "-1",
      MaLoaiVatTu: "-1", _search: "false", nd: String(Date.now()),
      rows: "1000000", page: "1", sord: "asc" });
    const text = await dmdcFetchJson(
      "/web_his/dsvattu_theonhomngoaidm?" + q.toString());
    let rows = [];
    try { rows = JSON.parse(text); } catch (_) { rows = []; }
    const keys = new Set();
    state.ngoaidmCountryCodes = state.ngoaidmCountryCodes || {};
    if (Array.isArray(rows)) rows.filter((r) => r && typeof r === "object")
      .forEach((r) => {
        keys.add(ngoaidmExistingKey(r.TENVATTU, r.SOGPDK, r.HOATCHAT,
          r.HAMLUONG));
        if (r.TENNUOCSX && r.MANUOCSX !== null && r.MANUOCSX !== undefined) {
          state.ngoaidmCountryCodes[normText(r.TENNUOCSX)] =
            String(r.MANUOCSX);
        }
      });
    return keys;
  }

  function ngoaidmSelectCode(label, value) {
    const el = findHisFieldByLabel(label);
    if (el && el.tagName === "SELECT") {
      const opt = [...el.options].find((o) =>
        normText(o.textContent) === normText(value));
      if (opt && String(opt.value).trim() &&
          !/^--/.test(normText(opt.textContent))) return String(opt.value);
    }
    return "";
  }
  async function ngoaidmDvtt() {
    if (state.ngoaidmDvtt) return state.ngoaidmDvtt;
    try {
      const html = await dmdcFetchJson("/web_his/duocvattungoaidm");
      const m = html.match(/DVTT\s*=\s*"\s*\+\s*"(\d+)"|var\s+DVTT\s*=\s*"(\d+)"/i);
      const dv = m && (m[1] || m[2]);
      if (dv) { state.ngoaidmDvtt = String(dv); return state.ngoaidmDvtt; }
    } catch (_) { /* thử nguồn tiếp */ }
    for (const path of ["/web_his/ds_quyenbienlai_giaynghiom_all",
      "/web_his/danhSachThuocTuongTac"]) {
      try {
        const rows = JSON.parse(await dmdcFetchJson(path));
        const found = (Array.isArray(rows) ? rows : [])
          .find((r) => r && r.DVTT);
        if (found) { state.ngoaidmDvtt = String(found.DVTT); return state.ngoaidmDvtt; }
      } catch (_) { /* thử nguồn tiếp */ }
    }
    throw new Error("Chưa đọc được mã đơn vị (DVTT) của phiên HIS");
  }
  async function ngoaidmAddViaApi(row) {
    const loaiLabel = String(row.loaiVatTu || "").trim() || "Thuốc Thường";
    const loaiCode = ngoaidmSelectCode("Loại vật tư", loaiLabel) ||
      (typeof NGOAIDM_LOAI_VAT_TU_CODES === "object"
        ? NGOAIDM_LOAI_VAT_TU_CODES[loaiLabel] : "") || "";
    if (!loaiCode) throw new Error("Chưa tra được mã Loại vật tư: " + loaiLabel);
    const nhomText = await dmdcFetchJson(
      "/web_his/dsnhomvattu?MaLoaiVatTu=" + encodeURIComponent(loaiCode),
      { method: "POST" });
    let nhomRows = [];
    try { nhomRows = JSON.parse(nhomText); } catch (_) { nhomRows = []; }
    nhomRows = (Array.isArray(nhomRows) ? nhomRows : [])
      .filter((r) => r && typeof r === "object");
    const nhomLabel = String(row.nhomVatTu || "").trim();
    const nhom = nhomLabel
      ? nhomRows.find((r) => normText(r.TENNHOMVATTU) === normText(nhomLabel))
      : (nhomRows.find((r) => normText(r.TENNHOMVATTU) === "thuoc thuong") ||
         nhomRows.find((r) => !Number(r.TAMNGUNG)) || nhomRows[0]);
    if (!nhom) throw new Error("Không thấy Nhóm vật tư: " +
      (nhomLabel || "(trống)") + " thuộc Loại " + loaiLabel);
    const q = new URLSearchParams({ sidx: "", page: "1", sord: "",
      rows: "100", searchTerm: String(row.nhaSanXuat || "").slice(0, 60) });
    const hangData = JSON.parse(await dmdcFetchJson(
      "/web_his/timkiemtennhasx?" + q.toString()));
    const hangRows = hangData && Array.isArray(hangData.rows)
      ? hangData.rows : [];
    const hang = hangRows.find((r) =>
      normText(r.TENNHASX) === normText(row.nhaSanXuat));
    if (!hang) throw new Error("Nhà sản xuất chưa có trong danh sách HIS: " +
      row.nhaSanXuat + " — addon đã tự thử thêm mới nhưng chưa tra lại được");
    const countryCodes = state.ngoaidmCountryCodes || {};
    let nuocCode = countryCodes[normText(row.nuocSanXuat)] || "";
    if (!nuocCode && row.nuocSanXuat) {
      try {
        const nq = new URLSearchParams({ sidx: "", page: "1", sord: "",
          rows: "100", searchTerm: String(row.nuocSanXuat).slice(0, 60) });
        const nuocData = JSON.parse(await dmdcFetchJson(
          "/web_his/timkiemtennuocsx?" + nq.toString()));
        const nuocRows = nuocData && Array.isArray(nuocData.rows)
          ? nuocData.rows : [];
        const nuocHit = nuocRows.find((r) =>
          normText(r.TENNUOCSX) === normText(row.nuocSanXuat));
        if (nuocHit && nuocHit.MANUOCSX !== undefined && nuocHit.MANUOCSX !== null) {
          nuocCode = String(nuocHit.MANUOCSX);
          countryCodes[normText(row.nuocSanXuat)] = nuocCode;
        }
      } catch (_) { /* thử fallback bên dưới */ }
    }
    if (!nuocCode && normText(row.nuocSanXuat) === "viet nam") nuocCode = "39";
    if (!nuocCode) throw new Error("Chưa tra được mã Nước sản xuất: " +
      row.nuocSanXuat + " trong /web_his/timkiemtennuocsx");
    const laLabel = String(row.laThuoc || "").trim() || "Thuốc tân dược";
    const laCode = ngoaidmSelectCode("Là thuốc", laLabel) ||
      (typeof NGOAIDM_LA_THUOC_CODES === "object"
        ? NGOAIDM_LA_THUOC_CODES[laLabel] : "") || "";
    if (!laCode) throw new Error("Chưa tra được mã Là thuốc: " + laLabel);
    const payload = ngoaidmAddPayload(row, { nhom: nhom.MANHOMVATTU,
      dvtt: await ngoaidmDvtt(), nhaSx: hang.MANHASX, nuocSx: nuocCode,
      laThuoc: laCode });
    const addQ = new URLSearchParams({ url: payload.url,
      sothau: payload.sothau });
    const resp = await dmdcFetchJson(
      "/web_his/themvattungoaidm?" + addQ.toString());
    return ngoaidmAddResult(resp);
  }
  async function runNgoaidmBulk(chosenOverride, skipConfirm, manufacturersChecked) {
    const chosen = chosenOverride && chosenOverride.length ? chosenOverride
      : state.ngoaidmRows.filter((r) => state.ngoaidmSelected.has(r.key));
    if (!chosen.length || state.ngoaidmRunning) return;
    // 0.77: Thêm hàng loạt chạy ngầm bằng API, không điều hướng tab
    // người dùng sang trang khác. Chỉ trang chức năng đang hoạt
    // động mới được mở (khi bấm chức năng/click điền thử).
    if (!skipConfirm && !window.confirm("Thêm " + chosen.length +
        " dược vật tư ngoài DM BHYT? Dòng đã có sẽ bỏ qua, " +
        "addon gọi API Thêm trực tiếp từng dòng.")) return;
    if (!manufacturersChecked) {
      await ensureManufacturers(
        chosen.map((r) => r.nhaSanXuat), "ngoaidm");
    }
    state.ngoaidmRunning = true; state.ngoaidmPaused = false;
    state.ngoaidmStopped = false; state.ngoaidmFailed = 0;
    startRun("ngoaidm", chosen.length);
    if (els.ngoaidmLog) els.ngoaidmLog.innerHTML = "";
    setDrugFunction("ngoaidm"); renderNgoaidm();
    let ok = 0, already = 0, failed = 0;
    const progress = (cur) => {
      updateRun("ngoaidm", { success: ok, already, failed,
        current: cur < chosen.length
          ? "Dòng " + chosen[cur].line + " — " + chosen[cur].tenVatTu : "" });
      const text = (state.ngoaidmPaused ? "Tạm dừng — " : "") +
        runProgressText(state.runs.ngoaidm);
      if (els.ngoaidmProgress) els.ngoaidmProgress.textContent = text;
      state.ngoaidmTaskText = text; renderChrome();
      schedulePanelSnapshot();
    };
    try {
      progress(0);
      const existing = await ngoaidmExistingKeys();
      for (let i = 0; i < chosen.length; i++) {
        while (state.ngoaidmPaused && !state.ngoaidmStopped) {
          await sleep(300);
        }
        if (state.ngoaidmStopped) break;
        const r = chosen[i];
        try {
          if (r.errors && r.errors.length) {
            throw new Error(r.errors.join("; "));
          }
          const key = ngoaidmExistingKey(r.tenVatTu, r.soGiayPhep,
            r.hoatChat, r.hamLuong);
          if (existing.has(key)) {
            already++;
            ngoaidmLog("Dòng " + r.line + " " + r.tenVatTu +
              " — Đã có, bỏ qua");
          } else {
            const result = await ngoaidmAddViaApi(r);
            if (result === "exists") {
              already++; existing.add(key);
              ngoaidmLog("Dòng " + r.line + " " + r.tenVatTu +
                " — Đã có (API trả 1), bỏ qua");
              progress(i + 1); continue;
            }
            if (result !== "added") {
              throw new Error("API Thêm trả kết quả chưa rõ, " +
                "kiểm tra lại trên HIS trước khi chạy lại dòng này");
            }
            existing.add(key);
            ok++;
            recordRollbackItem("ngoaidm", { key: "ngoaidm-" + key,
              label: "Dòng " + r.line + " " + r.tenVatTu +
                " · Số giấy phép " + (r.soGiayPhep || "") });
            ngoaidmLog("Dòng " + r.line + " " + r.tenVatTu +
              " — Thành công");
          }
        } catch (e) {
          failed++; state.ngoaidmFailed = failed;
          const reason = e && e.message ? e.message : String(e);
          recordRunError("ngoaidm", { item: "Dòng " + r.line, code: "",
            name: r.tenVatTu, reason,
            detail: "Số giấy phép " + (r.soGiayPhep || "") + " · Hãng " +
              (r.nhaSanXuat || "") + " · Nước " + (r.nuocSanXuat || "") });
          ngoaidmLog("Dòng " + r.line + " " + r.tenVatTu +
            " — Lỗi: " + reason);
        }
        progress(i + 1);
      }
    } catch (e) {
      const reason = e && e.message ? e.message : String(e);
      recordRunError("ngoaidm", { item: "Toàn đợt", code: "",
        name: "Tải danh sách dược vật tư ngoài DM", reason });
      ngoaidmLog("Lỗi tải danh sách: " + reason);
    } finally {
      if (state.ngoaidmStopped) {
        chosen.slice(ok + already + failed).forEach((r) =>
          recordRunError("ngoaidm", { item: "Dòng " + r.line, code: "",
            name: r.tenVatTu, reason: "Chưa chạy do dừng đợt",
            detail: "Số giấy phép " + (r.soGiayPhep || "") }));
      }
      finishRun("ngoaidm", { success: ok, already, failed,
        stopped: state.ngoaidmStopped, current: "" });
      state.ngoaidmRunning = false;
      const text = runProgressText(state.runs.ngoaidm);
      if (els.ngoaidmProgress) els.ngoaidmProgress.textContent = text;
      state.ngoaidmTaskText = text;
      pushTaskHistory("Dược vật tư ngoài DM BHYT: " + text);
      setDrugFunction("ngoaidm"); renderNgoaidm();
    }
  }

  function setYearEndStep(step) {
    state.yearEndStep = [1, 2, 3].includes(step) ? step : 1;
    if (!els.panel) return;
    for (const n of [1, 2, 3]) {
      const box = els.panel.querySelector("#ttt-yearend-step-" + n);
      if (box) box.hidden = n !== state.yearEndStep;
    }
    els.panel.querySelectorAll("#ttt-yearend-stepper li").forEach((li) => {
      const n = Number(li.getAttribute("data-step"));
      if (n === state.yearEndStep) li.setAttribute("aria-current", "step");
      else li.removeAttribute("aria-current");
      li.classList.toggle("ttt-step-done", n < state.yearEndStep);
    });
    if (els.yearEndBack) {
      els.yearEndBack.hidden = state.yearEndStep !== 2 ||
        state.yearEndRunning;
    }
    if (els.yearEndNext) els.yearEndNext.hidden = state.yearEndStep !== 1;
    if (els.yearEndStart) {
      els.yearEndStart.hidden = state.yearEndStep !== 2;
    }
    if (els.yearEndDone) {
      els.yearEndDone.hidden = state.yearEndStep !== 3 ||
        state.yearEndRunning;
    }
    if (els.yearEndRetry) {
      els.yearEndRetry.hidden = state.yearEndStep !== 3 ||
        state.yearEndRunning || !state.yearEndFailedUnits.length;
      els.yearEndRetry.textContent = "Chạy lại " +
        state.yearEndFailedUnits.length + " lỗi";
    }
    if (state.yearEndStep === 2) renderYearEndPreview();
    updateYearEndRunButtons();
    renderChrome();
  }

  // ---------- Tham số đơn vị: Thêm / Sửa hàng loạt & Rollback ----------
  const paramFmt = (n) => Number(n || 0).toLocaleString("vi-VN");
  async function paramAuditFetch(url) {
    const logged = await auditFetch("params",
      "API GET " + String(url || "").split("?")[0],
      url, { credentials: "include" });
    return {
      ok: logged.response.ok,
      status: logged.response.status,
      text: async () => logged.text,
    };
  }
  function paramAllUnits() {
    const stat = typeof YEAR_END_UNITS !== "undefined" &&
      Array.isArray(YEAR_END_UNITS) ? YEAR_END_UNITS : [];
    return mergeLiveAndStaticUnits(state.paramUnits, stat,
      { excludeProvincial: false });
  }
  function paramLog(line) {
    if (!els.paramLog) return;
    const div = document.createElement("div");
    div.textContent = line;
    els.paramLog.appendChild(div);
    els.paramLog.scrollTop = els.paramLog.scrollHeight;
  }
  function renderParamActionState() {
    const hasSel = state.paramSelected.size > 0;
    const hasCode = !!(els.paramCode && els.paramCode.value.trim());
    if (els.paramStart) {
      els.paramStart.disabled = !hasSel || !hasCode || state.paramRunning;
    }
    if (els.paramRollback) {
      els.paramRollback.disabled = !hasSel || !hasCode || state.paramRunning;
    }
    if (els.paramPause) {
      els.paramPause.hidden = !state.paramRunning;
      const sp = els.paramPause.querySelector("span");
      if (sp) sp.textContent = state.paramPaused ? "Tiếp tục" : "Tạm dừng";
    }
    if (els.paramStop) {
      els.paramStop.hidden = false;
      els.paramStop.disabled = !state.paramRunning;
    }
    renderChrome();
  }
  function renderParamLastLog() {
    if (!els.paramLastList) return;
    const codeFilter = els.paramCode ? els.paramCode.value.trim() : "";
    const byUnit = paramLastChangesByUnit(
      state.auditTasks, state.paramImportedHistory, "");
    const list = Object.values(byUnit).sort((a, b) =>
      String(b.at || "").localeCompare(String(a.at || "")));
    if (els.paramLastTitle) {
      els.paramLastTitle.textContent = "Lần sửa gần nhất theo đơn vị (" +
        paramFmt(list.length) + " đơn vị)";
    }
    els.paramLastList.innerHTML = list.length
      ? list.map((rec) => {
          const highlight = codeFilter && rec.maThamSo === codeFilter
            ? ' style="color:var(--accent)"' : "";
          const unitLabel = rec.dvtt + (rec.tenDonVi ? " — " + rec.tenDonVi : "");
          return '<div class="ttt-param-last-row">' +
            "<strong" + highlight + ">" + esc(unitLabel) + "</strong><br>" +
            esc(formatParamLastChange(rec)) + "</div>";
        }).join("")
      : '<div class="ttt-empty">Chưa có lịch sử sửa/thêm tham số nào.</div>';
  }
  function renderParamUnits() {
    if (!els.paramUnits) return;
    const query = els.paramSearch ? els.paramSearch.value : "";
    const codeFilter = els.paramCode ? els.paramCode.value.trim() : "";
    const all = paramAllUnits();
    state.paramFiltered = filterYearEndUnits(all, query, 0);
    const byUnitCode = codeFilter
      ? paramLastChangesByUnit(state.auditTasks, state.paramImportedHistory, codeFilter)
      : {};
    const byUnitAny = paramLastChangesByUnit(
      state.auditTasks, state.paramImportedHistory, "");
    const checkState = yearEndCheckAllState(
      state.paramSelected, state.paramFiltered);
    if (els.paramCheckAll) {
      els.paramCheckAll.checked = checkState.checked;
      els.paramCheckAll.indeterminate = checkState.indeterminate;
      els.paramCheckAll.disabled = !state.paramFiltered.length || state.paramRunning;
    }
    if (els.paramSelectedInfo) {
      els.paramSelectedInfo.textContent = "Đã chọn " +
        paramFmt(state.paramSelected.size) + "/" + paramFmt(all.length) +
        (query.trim() ? " (đang hiện " + paramFmt(state.paramFiltered.length) + ")" : "");
    }
    els.paramUnits.innerHTML = state.paramFiltered.length
      ? state.paramFiltered.map((u) => {
          const checked = state.paramSelected.has(u.ma) ? " checked" : "";
          const dis = state.paramRunning ? " disabled" : "";
          const last = byUnitCode[u.ma] || byUnitAny[u.ma] || null;
          const lastHtml = last
            ? '<span class="ttt-param-unit-last">' +
                esc(formatParamLastChange(last)) + "</span>"
            : "";
          return '<label class="ttt-yearend-unit ttt-param-unit">' +
            '<input type="checkbox" data-param-unit="' + esc(u.ma) + '"' +
            checked + dis + ">" +
            '<span class="ttt-param-unit-body">' +
              '<span class="ttt-param-unit-head">' +
                '<span class="ttt-yearend-code">' + esc(u.ma) + "</span>" +
                '<span class="ttt-yearend-name">' + esc(u.ten) + "</span>" +
              "</span>" + lastHtml +
            "</span></label>";
        }).join("")
      : '<div class="ttt-empty">Không có đơn vị khớp từ khóa.</div>';
    renderParamLastLog();
    renderParamActionState();
    schedulePanelSnapshot();
  }
  async function loadParamUnitsList() {
    if (state.paramUnitsLoading) return;
    state.paramUnitsLoading = true;
    if (els.paramMessage) {
      els.paramMessage.textContent = "Đang tải danh sách đơn vị từ HIS…";
    }
    try {
      const units = await loadParamUnits(paramAuditFetch, window.location.origin);
      if (units.length) {
        state.paramUnits = units;
        state.paramUnitsLoaded = true;
        if (els.paramMessage) {
          els.paramMessage.textContent = "Đã tải " + paramFmt(units.length) +
            " đơn vị từ Thiết lập đơn vị.";
        }
      } else if (els.paramMessage) {
        els.paramMessage.textContent = "Dùng danh sách mặc định (" +
          paramFmt(yearEndUnits().length) + " đơn vị).";
      }
    } catch (e) {
      if (els.paramMessage) {
        els.paramMessage.textContent = "Không tải được Thiết lập đơn vị (" +
          (e && e.message ? e.message : String(e)) +
          "), dùng danh sách dự phòng (" + paramFmt(yearEndUnits().length) + " đơn vị).";
      }
    } finally {
      state.paramUnitsLoading = false;
      renderParamUnits();
      renderYearEndUnits();
      renderStaffUnitSelect();
      renderPatientSearchUnitSelect();
    }
  }
  // Gom lịch sử oldValue gần nhất cho 1 Mã tham số từ chrome.storage.local
  // (state.auditTasks) + file backup đã import (nếu có).
  function paramHistoryMapForCode(maThamSo) {
    const code = String(maThamSo || "").trim();
    const map = {};
    for (const task of state.auditTasks || []) {
      if (!task || task.feature !== "params") continue;
      for (const item of task.rollbackItems || []) {
        const d = item && item.data;
        if (!d || String(d.maThamSo || "").trim() !== code) continue;
        if (item.rolledBack) continue;
        map[String(d.dvtt || "").trim()] = d;
      }
    }
    const imported = state.paramImportedHistory[code] || {};
    Object.keys(imported).forEach((dvtt) => {
      if (!map[dvtt]) map[dvtt] = imported[dvtt];
    });
    return map;
  }
  async function runParamUpsertAction() {
    if (state.paramRunning) return;
    const units = selectedYearEndUnits(paramAllUnits(), state.paramSelected);
    const maThamSo = els.paramCode ? els.paramCode.value.trim() : "";
    const tenThamSo = els.paramName ? els.paramName.value.trim() : "";
    const giaTri = els.paramValue ? els.paramValue.value.trim() : "";
    const check = validateParamInput({ maThamSo, tenThamSo, giaTri });
    if (!check.ok) {
      if (els.paramMessage) els.paramMessage.textContent = check.errors.join(" ");
      return;
    }
    if (!units.length) {
      if (els.paramMessage) els.paramMessage.textContent = "Chưa chọn đơn vị nào.";
      return;
    }
    const confirmMsg = "Thêm / Sửa tham số " + maThamSo +
      (tenThamSo ? " (" + tenThamSo + ")" : "") +
      " = \"" + giaTri + "\" cho " + units.length + " đơn vị?\n" +
      "- Đơn vị đã có mã " + maThamSo + " → Sửa (lưu giá trị cũ để Rollback).\n" +
      "- Đơn vị chưa có → Thêm mới (Rollback sẽ đặt về 0).";
    if (!window.confirm(confirmMsg)) return;
    await loadAuditLog();
    state.paramRunning = true; state.paramPaused = false;
    state.paramStopped = false; state.paramFailed = 0;
    startRun("params", units.length);
    if (els.paramLog) els.paramLog.innerHTML = "";
    renderParamUnits();
    let res = null;
    try {
      res = await runParamBulk({
        fetchFn: paramAuditFetch,
        origin: window.location.origin,
        units, maThamSo, tenThamSo, giaTri,
        isPaused: () => state.paramPaused,
        isStopped: () => state.paramStopped,
        log: (line) => paramLog(line),
        onRollbackItem: (item) => recordRollbackItem("params", item),
        onProgress: (c) => {
          updateRun("params", {
            success: (c.created || 0) + (c.updated || 0),
            already: c.already || 0,
            failed: c.failed || 0,
            current: c.current ? (c.current.ma + " — " + c.current.ten) : "",
          });
          const txt = (state.paramPaused ? "Tạm dừng — " : "") +
            "Đang chạy " + (c.processed || 0) + "/" + c.total +
            " — Thêm mới " + (c.created || 0) + ", Sửa " + (c.updated || 0) +
            ", Đã đúng " + (c.already || 0) + ", Lỗi " + (c.failed || 0);
          if (els.paramProgress) els.paramProgress.textContent = txt;
          state.paramTaskText = txt;
          renderChrome();
        },
      });
      state.paramFailed = res.failed || 0;
      (res.results || []).forEach((r, idx) => {
        if (r && r.status === "error") {
          recordRunError("params", {
            item: "Đơn vị #" + (idx + 1),
            code: r.dvtt || "", name: r.tenDonVi || "",
            reason: r.reason || "Không rõ lý do",
            detail: "Mã tham số " + maThamSo,
          });
        }
      });
      const doneText = "Xong " + res.processed + "/" + res.total +
        " — Thêm mới " + res.created + ", Sửa " + res.updated +
        ", Đã đúng " + res.already + ", Lỗi " + res.failed + ".";
      if (els.paramProgress) els.paramProgress.textContent = doneText;
      if (els.paramMessage) els.paramMessage.textContent = doneText +
        " Dữ liệu Rollback đã lưu bền (tắt/bật lại addon không mất).";
      state.paramTaskText = doneText;
      pushTaskHistory("Tham số " + maThamSo + ": " + doneText);
    } catch (e) {
      const reason = e && e.message ? e.message : String(e);
      if (els.paramMessage) els.paramMessage.textContent = "Lỗi: " + reason;
      paramLog("Lỗi: " + reason);
    } finally {
      finishRun("params", {
        success: res ? res.success : 0,
        already: res ? res.already : 0,
        failed: res ? res.failed : state.paramFailed,
        stopped: state.paramStopped,
        current: "",
      });
      saveAuditLogNow();
      state.paramRunning = false;
      renderParamUnits();
    }
  }
  async function runParamRollbackAction() {
    if (state.paramRunning) return;
    await loadAuditLog();
    const units = selectedYearEndUnits(paramAllUnits(), state.paramSelected);
    const maThamSo = els.paramCode ? els.paramCode.value.trim() : "";
    if (!maThamSo) {
      if (els.paramMessage) {
        els.paramMessage.textContent = "Nhập Mã tham số cần Rollback.";
      }
      return;
    }
    if (!units.length) {
      if (els.paramMessage) {
        els.paramMessage.textContent = "Chưa chọn đơn vị nào để Rollback.";
      }
      return;
    }
    const historyByUnit = paramHistoryMapForCode(maThamSo);
    let restoreCount = 0, zeroCount = 0;
    for (const u of units) {
      const h = historyByUnit[u.ma];
      if (h && h.action === "updated" && h.oldValue !== null && h.oldValue !== undefined) {
        restoreCount++;
      } else zeroCount++;
    }
    if (!window.confirm("Rollback tham số " + maThamSo + " cho " +
        units.length + " đơn vị?\n" +
        "- " + restoreCount + " đơn vị có giá trị cũ → khôi phục về giá trị cũ.\n" +
        "- " + zeroCount + " đơn vị mới thêm / không có giá trị cũ → đặt về 0 để tắt.")) {
      return;
    }
    state.paramRunning = true; state.paramPaused = false;
    state.paramStopped = false; state.paramFailed = 0;
    startAuditTask("rollback",
      "Rollback tham số " + maThamSo, units.length + " đơn vị");
    if (els.paramLog) els.paramLog.innerHTML = "";
    renderParamUnits();
    let res = null;
    try {
      res = await runParamRollbackBulk({
        fetchFn: paramAuditFetch,
        origin: window.location.origin,
        units, maThamSo, historyByUnit, force: true,
        isPaused: () => state.paramPaused,
        isStopped: () => state.paramStopped,
        log: (line) => paramLog(line),
        onProgress: (c) => {
          const txt = (state.paramPaused ? "Tạm dừng — " : "") +
            "Đang Rollback " + (c.processed || 0) + "/" + c.total +
            " — Về giá trị cũ " + (c.restored || 0) + ", Về 0 " +
            (c.zeroed || 0) + ", Lỗi " + (c.failed || 0);
          if (els.paramProgress) els.paramProgress.textContent = txt;
          state.paramTaskText = txt;
          renderChrome();
        },
      });
      const doneMap = new Map((res.results || [])
        .filter((r) => r.status === "done" || r.status === "already")
        .map((r) => [String(r.dvtt), r.to !== undefined ? r.to : r.targetValue]));
      const rbNow = new Date().toISOString();
      for (const task of state.auditTasks || []) {
        if (!task || task.feature !== "params") continue;
        for (const item of task.rollbackItems || []) {
          const d = item && item.data;
          if (d && String(d.maThamSo) === maThamSo && doneMap.has(String(d.dvtt))) {
            item.rolledBack = true;
            item.rolledBackAt = rbNow;
            item.rolledBackTo = doneMap.get(String(d.dvtt));
          }
        }
      }
      const doneText = "Rollback xong " + res.processed + "/" + res.total +
        " — Về giá trị cũ " + res.restored + ", Về 0 " + res.zeroed +
        ", Đã đúng " + res.already + ", Chưa có " + res.missing +
        ", Lỗi " + res.failed + ".";
      if (els.paramProgress) els.paramProgress.textContent = doneText;
      if (els.paramMessage) els.paramMessage.textContent = doneText;
      state.paramTaskText = doneText;
      pushTaskHistory("Rollback tham số " + maThamSo + ": " + doneText);
      finishAuditTask("rollback", res.failed ? "error" : "done", doneText);
    } catch (e) {
      const reason = e && e.message ? e.message : String(e);
      if (els.paramMessage) els.paramMessage.textContent = "Rollback lỗi: " + reason;
      paramLog("Rollback lỗi: " + reason);
      finishAuditTask("rollback", "error", reason);
    } finally {
      saveAuditLogNow();
      state.paramRunning = false;
      renderParamUnits();
    }
  }
  function exportParamBackup() {
    const maThamSo = els.paramCode ? els.paramCode.value.trim() : "";
    const items = [];
    for (const task of state.auditTasks || []) {
      if (!task || task.feature !== "params") continue;
      for (const item of task.rollbackItems || []) {
        const d = item && item.data;
        if (!d) continue;
        if (maThamSo && String(d.maThamSo) !== maThamSo) continue;
        items.push(d);
      }
    }
    if (!items.length) {
      if (els.paramMessage) {
        els.paramMessage.textContent = "Chưa có lịch sử tham số nào để xuất backup.";
      }
      return;
    }
    const text = JSON.stringify({
      version: "0.79", exportedAt: new Date().toISOString(), items,
    }, null, 2);
    const filename = "His-L3-backup-thamso-" + (maThamSo || "all") + ".json";
    try {
      chrome.runtime.sendMessage({ type: DOWNLOAD_TYPE, filename, text });
    } catch (_) {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([text], { type: "application/json" }));
      a.download = filename; a.click();
    }
    if (els.paramMessage) {
      els.paramMessage.textContent = "Đã xuất backup " + items.length +
        " bản ghi (" + filename + ").";
    }
  }

  function renderYearEndSummary(result) {
    if (!els.yearEndSummary) return;
    if (!result) { els.yearEndSummary.hidden = true; return; }
    const fmt = (n) => Number(n || 0).toLocaleString("vi-VN");
    const errors = (result.results || []).filter((r) => r.status === "error");
    els.yearEndSummary.innerHTML =
      "<div><b>Tổng kết:</b> thành công " + fmt(result.success) +
      " · đã có " + fmt(result.already) + " · lỗi " + fmt(result.failed) +
      (result.remaining ? " · chưa chạy " + fmt(result.remaining) : "") +
      " / " + fmt(result.total) + " đơn vị</div>" +
      errors.map((r) => '<div class="ttt-yearend-error-line">[' +
        esc(r.ma) + "] [" + esc(r.ten) + "] — Lỗi: " +
        esc(r.reason || r.detail || "") + "</div>").join("");
    els.yearEndSummary.hidden = false;
  }

  // 0.63 VDH Titanium Admin 2.0: Icon Rail 52px + Context Bar 44px +
  // một vùng cuộn + Sticky Action Bar + Task/API drawer. Chỉ đổi bố
  // cục/trình bày; mọi id/handler nghiệp vụ giữ nguyên.
  function buildPanel() {
    const panel = document.createElement("div");
    panel.id = "ttt-panel";
    const logoUrl = (typeof HIS_L3_LOGO_DATA_URI !== "undefined")
      ? HIS_L3_LOGO_DATA_URI : "";
    const isStaff = pageKind === "staff";
    const isYearEnd = pageKind === "yearend";
    const isParams = pageKind === "params";
    const isNotice = pageKind === "notice";
    const isDrug = pageKind === "catalog" || pageKind === "interaction" || pageKind === "dmdc" || pageKind === "ngoaidm";
    state.activeModule = isStaff ? "staff" : isYearEnd ? "yearend"
      : isParams ? "params" : isNotice ? "notice" : isDrug ? "drug" : "staff";
    const staffModuleBtn = isStaff
      ? '<button type="button" class="ttt-module-btn" id="ttt-module-staff" aria-current="page">' + ICONS.key + '<span class="ttt-module-label">Reset mật khẩu hàng loạt</span> <span class="ttt-active-badge">Đang dùng</span></button>'
      : '<button type="button" class="ttt-module-btn" id="ttt-module-staff-open">' + ICONS.key + '<span class="ttt-module-label">Reset mật khẩu hàng loạt</span> <span class="ttt-soon-badge">Mở DM Nhân viên</span></button>';
    const interactionModuleBtn = '<div class="ttt-function-row">' + (pageKind !== "interaction"
      ? '<button type="button" class="ttt-module-btn" id="ttt-module-interaction-open">' + ICONS.plus + '<span class="ttt-module-label">Tương tác thuốc</span> <span class="ttt-soon-badge">Mở DM Tương tác thuốc</span></button>'
      : '<button type="button" class="ttt-module-btn" id="ttt-module-interaction" aria-current="page">' + ICONS.plus + '<span class="ttt-module-label">Tương tác thuốc</span> <span class="ttt-active-badge">Đang dùng</span></button>') +
      '<button type="button" class="ttt-module-reload-btn" id="ttt-interaction-reload" title="Reload trang" aria-label="Reload trang">' + ICONS.refresh + '</button></div>';
    const staffSection =
      '<section id="ttt-staff-section" aria-label="Nhân viên — Reset mật khẩu hàng loạt"' + (state.activeModule === "staff" ? "" : " hidden") + ">" +
        '<div class="ttt-function-row">' + staffModuleBtn +
          '<button type="button" class="ttt-module-reload-btn" id="ttt-staff-load" title="Tải lại danh sách nhân viên" aria-label="Tải lại danh sách nhân viên">' + ICONS.refresh + "</button></div>" +
        '<div class="ttt-staff-unit-row">' +
          '<select id="ttt-staff-unit-select" aria-label="Chọn đơn vị để chuyển nhanh">' +
            '<option value="">-- Đang ở đơn vị hiện tại --</option>' +
          "</select>" +
          '<button type="button" class="ttt-ghost-btn ttt-staff-switch-btn" id="ttt-staff-switch-unit" disabled>Chuyển đơn vị</button>' +
        "</div>" +
        '<div class="ttt-staff-pw-row">' +
          '<input type="text" id="ttt-staff-custom-pw" value="Vnpt@' + new Date().getFullYear() + '" placeholder="Mật khẩu mới (để trống = mặc định HIS)" aria-label="Mật khẩu mới tùy chỉnh" autocomplete="new-password">' +
          '<button type="button" class="ttt-ghost-btn ttt-staff-pw-toggle" id="ttt-staff-pw-toggle" title="Hiện/ẩn mật khẩu">Ẩn</button>' +
        "</div>" +
        '<div class="ttt-message" id="ttt-staff-message" role="status" aria-live="polite">Đang tự tải danh sách nhân viên…</div>' +
        '<div id="ttt-staff-result" hidden>' +
          '<div class="ttt-summary ttt-stat-row" id="ttt-staff-summary"></div>' +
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
            '<label class="ttt-check-all"><input type="checkbox" id="ttt-staff-check-all"> Check all</label>' +
            '<button type="button" class="ttt-icon-label-btn" id="ttt-staff-uncheck-all" title="Bỏ chọn tất cả" aria-label="Bỏ chọn tất cả">' + ICONS.x + '<span>Bỏ chọn</span></button>' +
            '<span id="ttt-staff-selected-info"></span>' +
          "</div>" +
          '<div class="ttt-table-wrap"><table class="ttt-table">' +
            "<thead><tr><th>Chọn</th><th>Nhân viên</th><th>Chức danh / Chức vụ</th><th>Enabled</th></tr></thead>" +
            '<tbody id="ttt-staff-tbody"></tbody></table></div>' +
          '<div class="ttt-pager">' +
            '<button type="button" id="ttt-staff-prev">‹ Trước</button>' +
            '<span id="ttt-staff-page-info"></span>' +
            '<button type="button" id="ttt-staff-next">Sau ›</button>' +
          "</div>" +
          '<div class="ttt-bulk-preview" id="ttt-staff-preview"></div>' +
          '<div class="ttt-progress-line" id="ttt-staff-progress" role="status" aria-live="polite"></div>' +
          exportErrorsBtn("staff") +
        "</div>" +
      "</section>";

    const yearEndModuleBtn = isYearEnd
      ? '<button type="button" class="ttt-module-btn" id="ttt-module-yearend" aria-current="page">' + ICONS.book + '<span class="ttt-module-label">Tạo quyển số giấy nghỉ ốm</span> <span class="ttt-active-badge">Đang dùng</span></button>'
      : '<button type="button" class="ttt-module-btn" id="ttt-module-yearend-open">' + ICONS.book + '<span class="ttt-module-label">Tạo quyển số giấy nghỉ ốm</span> <span class="ttt-soon-badge">Mở quyển lai giấy nghỉ ốm</span></button>';
    const yearEndYearNow = new Date().getFullYear();
    const yearEndSection =
      '<section id="ttt-yearend-section" aria-label="Thêm GCS-GCT-GNO — Tạo quyển số hàng loạt"' + (state.activeModule === "yearend" ? "" : " hidden") + ">" +
        '<div class="ttt-function-row">' + yearEndModuleBtn +
          '<button type="button" class="ttt-module-reload-btn" id="ttt-yearend-load" title="Đọc lại đơn vị gốc" aria-label="Đọc lại đơn vị gốc">' + ICONS.refresh + "</button></div>" +
        '<ol class="ttt-stepper" id="ttt-yearend-stepper" aria-label="Các bước tạo quyển">' +
          '<li data-step="1" aria-current="step"><span class="ttt-step-num">1</span>Chọn</li>' +
          '<li data-step="2"><span class="ttt-step-num">2</span>Xem trước</li>' +
          '<li data-step="3"><span class="ttt-step-num">3</span>Chạy</li>' +
        "</ol>" +
        '<div class="ttt-message" id="ttt-yearend-message" role="status" aria-live="polite">Đang tự tải danh sách quyển của đơn vị gốc…</div>' +
        '<div id="ttt-yearend-step-1">' +
          '<div class="ttt-ye-types" role="group" aria-label="Chọn loại quyển cần thêm">' +
            '<label class="ttt-ye-type-chip"><input type="checkbox" id="ttt-ye-type-gno" checked> <span>GNO (Nghỉ ốm)</span></label>' +
            '<label class="ttt-ye-type-chip"><input type="checkbox" id="ttt-ye-type-gcs"> <span>GCS (Chứng sinh)</span></label>' +
            '<label class="ttt-ye-type-chip"><input type="checkbox" id="ttt-ye-type-gct"> <span>GCT (Báo tử)</span></label>' +
          "</div>" +
          '<div class="ttt-yearend-form">' +
            '<label class="ttt-yearend-field">Năm đích (*)' +
              '<input type="number" id="ttt-yearend-year" min="2000" max="2100" step="1" value="' + yearEndYearNow + '" aria-label="Năm đích tạo quyển"></label>' +
            '<label class="ttt-yearend-field">Số chữ số phần đuôi (*)' +
              '<select id="ttt-yearend-tail-digits" aria-label="Số chữ số phần đuôi quyển giấy nghỉ ốm">' +
              '<option value="5">5 chữ số (1–99999)</option>' +
              '<option value="6" selected>6 chữ số (1–999999)</option>' +
              '</select></label>' +
          "</div>" +
          '<div class="ttt-ye-extra-box" id="ttt-ye-gcs-box" hidden>' +
            '<div class="ttt-ye-extra-title">Cấu hình quyển Giấy chứng sinh (7 chữ số)</div>' +
            '<div class="ttt-yearend-form">' +
              '<label class="ttt-yearend-field">Tên quyển GCS' +
                '<input type="text" id="ttt-ye-gcs-name" value="GiayChungSinh{nam}" placeholder="VD: GiayChungSinh{nam}"></label>' +
              '<label class="ttt-yearend-field">Từ số — Đến số' +
                '<div class="ttt-ye-range"><input type="text" id="ttt-ye-gcs-start" value="0000001" maxlength="7" aria-label="Số bắt đầu GCS"><span>–</span><input type="text" id="ttt-ye-gcs-end" value="0099999" maxlength="7" aria-label="Số kết thúc GCS"></div></label>' +
            "</div>" +
          "</div>" +
          '<div class="ttt-ye-extra-box" id="ttt-ye-gct-box" hidden>' +
            '<div class="ttt-ye-extra-title">Cấu hình quyển Giấy báo tử / chứng tử</div>' +
            '<div class="ttt-yearend-form">' +
              '<label class="ttt-yearend-field">Tên quyển GCT' +
                '<input type="text" id="ttt-ye-gct-name" value="BaoTu{nam}" placeholder="VD: BaoTu{nam}"></label>' +
              '<label class="ttt-yearend-field">Từ số — Đến số' +
                '<div class="ttt-ye-range"><input type="text" id="ttt-ye-gct-start" value="0000001" maxlength="7" aria-label="Số bắt đầu GCT"><span>–</span><input type="text" id="ttt-ye-gct-end" value="0099999" maxlength="7" aria-label="Số kết thúc GCT"></div></label>' +
            "</div>" +
          "</div>" +
          '<div class="ttt-bulk-preview" id="ttt-yearend-auto"></div>' +
          '<div class="ttt-tools">' +
            '<span class="ttt-dropdown-wrap ttt-search-wrap">' +
              '<span class="ttt-search-icon" aria-hidden="true">' + ICONS.search + "</span>" +
              '<input type="search" id="ttt-yearend-search" placeholder="Tìm mã/tên đơn vị (không dấu)" aria-label="Tìm mã hoặc tên đơn vị, không dấu" autocomplete="off">' +
            "</span>" +
          "</div>" +
          '<div class="ttt-route-filter" role="group" aria-label="Lọc theo tuyến">' +
            '<button type="button" data-yearend-route="0">Tất cả</button>' +
            '<button type="button" data-yearend-route="3">Tuyến 3</button>' +
            '<button type="button" data-yearend-route="4">Tuyến 4</button>' +
          "</div>" +
          '<div class="ttt-select-bar">' +
            '<label class="ttt-check-all"><input type="checkbox" id="ttt-yearend-check-all" aria-label="Check all đơn vị đang hiện"> Check all</label>' +
            '<span id="ttt-yearend-selected-info"></span>' +
          "</div>" +
          '<div class="ttt-yearend-units" id="ttt-yearend-units" role="group" aria-label="Danh sách đơn vị tạo quyển"></div>' +
        "</div>" +
        '<div id="ttt-yearend-step-2" hidden>' +
          '<div class="ttt-bulk-preview" id="ttt-yearend-preview"></div>' +
        "</div>" +
        '<div id="ttt-yearend-step-3" hidden>' +
          '<div class="ttt-pbar" data-pbar="yearend" hidden><div class="ttt-pbar-fill"></div></div>' +
          '<div class="ttt-progress-line" id="ttt-yearend-progress" role="status" aria-live="polite"></div>' +
          '<div class="ttt-yearend-summary" id="ttt-yearend-summary" hidden></div>' +
          exportErrorsBtn("yearend") +
        "</div>" +
      "</section>";

    const dmdcModuleBtn = '<div class="ttt-function-row">' +
      '<button type="button" class="ttt-module-btn" id="ttt-module-dmdc">' + ICONS.plus +
      '<span class="ttt-module-label">Thêm thuốc vào DMDC SYT</span> ' +
      '<span class="' + (pageKind === "dmdc" ? "ttt-active-badge" : "ttt-soon-badge") + '" id="ttt-dmdc-badge">' + (pageKind === "dmdc" ? "Đang dùng" : "Mở DMDC SYT") + '</span></button></div>';
    const dmdcBlock =
      '<div id="ttt-dmdc-block" hidden>' +
        '<div class="ttt-module-subtitle">Mã thuốc bắt đầu 05 = thuốc YHCT, còn lại Tân dược. File đọc local, không gửi đi.</div>' +
        '<div class="ttt-dmdc-actions"><label class="ttt-ghost-btn" for="ttt-dmdc-file">Chọn file Excel ánh xạ (.xlsx)</label></div>' +
        '<input type="file" id="ttt-dmdc-file" accept=".xlsx" aria-label="Chọn file Excel ánh xạ thuốc" hidden>' +
        '<div class="ttt-message" id="ttt-dmdc-message" role="status" aria-live="polite">Chưa import file. Bấm chức năng này addon tự vào màn DMDC SYT. Hãng sản xuất chưa có trong danh sách thì addon tự thêm mới rồi quay lại, người dùng không phải thao tác.</div>' +
        '<div class="ttt-summary ttt-stat-row" id="ttt-dmdc-summary"></div>' +
        '<div class="ttt-select-bar"><label class="ttt-check-all"><input type="checkbox" id="ttt-dmdc-check-all" aria-label="Check all thuốc DMDC SYT"> Check all</label>' +
        '<span id="ttt-dmdc-selected-info"></span></div>' +
        '<div class="ttt-dmdc-list" id="ttt-dmdc-list" role="list" aria-label="Danh sách thuốc import"></div>' +
        '<div class="ttt-pbar" data-pbar="dmdc" hidden><div class="ttt-pbar-fill"></div></div>' +
        '<div class="ttt-progress-line" id="ttt-dmdc-progress" role="status" aria-live="polite"></div>' +
        exportErrorsBtn("dmdc") +
      "</div>";
    const ngoaidmModuleBtn = '<div class="ttt-function-row">' +
      '<button type="button" class="ttt-module-btn" id="ttt-module-ngoaidm">' + ICONS.plus +
      '<span class="ttt-module-label">Thêm Dược vật tư ngoài DM BHYT</span> ' +
      '<span class="' + (pageKind === "ngoaidm" ? "ttt-active-badge" : "ttt-soon-badge") + '" id="ttt-ngoaidm-badge">' + (pageKind === "ngoaidm" ? "Đang dùng" : "Mở Dược vật tư ngoài DM") + '</span></button></div>';
    const ngoaidmBlock =
      '<div id="ttt-ngoaidm-block" hidden>' +
        '<div class="ttt-dmdc-actions">' +
        '<button type="button" class="ttt-ghost-btn" id="ttt-ngoaidm-template">Xuất file mẫu</button>' +
        '<label class="ttt-ghost-btn" for="ttt-ngoaidm-file">Import file mẫu đã điền (.csv/.xlsx)</label>' +
        '<input type="file" id="ttt-ngoaidm-file" accept=".csv,.xlsx" aria-label="Import file mẫu dược vật tư ngoài DM BHYT đã điền" hidden></div>' +
        '<div class="ttt-message" id="ttt-ngoaidm-message" role="status" aria-live="polite">Xuất file mẫu Excel 3 sheet (sheet DM import: cột bắt buộc ghi * (bắt buộc); sheet Loại vật tư, sheet Là thuốc để chọn), điền rồi import lại. Bấm chức năng này addon tự vào màn Dược vật tư ngoài DM BHYT.</div>' +
        '<div class="ttt-summary ttt-stat-row" id="ttt-ngoaidm-summary"></div>' +
        '<div class="ttt-select-bar"><label class="ttt-check-all"><input type="checkbox" id="ttt-ngoaidm-check-all" aria-label="Check all dược vật tư ngoài DM BHYT"> Check all</label>' +
        '<span id="ttt-ngoaidm-selected-info"></span></div>' +
        '<div class="ttt-dmdc-list" id="ttt-ngoaidm-list" role="list" aria-label="Danh sách dược vật tư import"></div>' +
        '<div class="ttt-pbar" data-pbar="ngoaidm" hidden><div class="ttt-pbar-fill"></div></div>' +
        '<div class="ttt-progress-line" id="ttt-ngoaidm-progress" role="status" aria-live="polite"></div>' +
        exportErrorsBtn("ngoaidm") +
      "</div>";
    const drugSection =
      '<section id="ttt-drug-section" aria-label="Dược"' + (state.activeModule === "drug" ? "" : " hidden") + ">" +
        interactionModuleBtn + dmdcModuleBtn + dmdcBlock + ngoaidmModuleBtn + ngoaidmBlock +
        '<div id="ttt-interaction-block">' +
        '<div class="ttt-module-subtitle">Theo Quyết định 5948/QĐ-BYT ngày 30/12/2021</div>' +
        '<div class="ttt-drug-head">' +
          '<div class="ttt-progress-line" id="ttt-progress-line" role="status" aria-live="polite"></div>' +
          '<button type="button" class="ttt-module-reload-btn" id="ttt-run" title="Lấy DM" aria-label="Lấy DM">' + ICONS.refresh + "</button>" +
        "</div>" +
        exportErrorsBtn("interaction") +
        '<div id="ttt-result" hidden>' +
          '<div class="ttt-summary ttt-stat-row" id="ttt-summary"></div>' +
          '<div class="ttt-group-checks" id="ttt-group-checks">' +
            '<div class="ttt-tools"><span class="ttt-dropdown-wrap ttt-search-wrap ttt-drug-search-wrap">' +
              '<span class="ttt-search-icon" aria-hidden="true">' + ICONS.search + '</span>' +
              '<input type="search" id="ttt-drug-search" placeholder="Tìm theo hoạt chất, tên thuốc, mã VT" aria-label="Tìm theo hoạt chất, tên thuốc, mã VT" autocomplete="off">' +
            "</span></div>" +
          "</div>" +
          '<div class="ttt-select-bar">' +
            '<label class="ttt-pair-check-all"><input type="checkbox" id="ttt-pair-check-all" aria-label="Check all cặp đang hiện"> Check all</label>' +
            '<span id="ttt-page-info"></span>' +
          "</div>" +
          '<div class="ttt-pair-list" id="ttt-tbody" role="list" aria-label="Danh sách cặp tương tác"></div>' +
        "</div></div>" +
      "</section>";

    const paramsSection =
      '<section id="ttt-params-section" aria-label="Tham số — Thêm / Sửa tham số đơn vị"' + (state.activeModule === "params" ? "" : " hidden") + ">" +
        '<div class="ttt-function-row">' +
          '<button type="button" class="ttt-module-btn" aria-current="page">' + ICONS.sliders + '<span class="ttt-module-label">Thêm / Sửa tham số</span></button>' +
          '<button type="button" class="ttt-module-reload-btn" id="ttt-param-reload-units" title="Tải lại danh sách đơn vị từ Thiết lập đơn vị" aria-label="Tải lại danh sách đơn vị">' + ICONS.refresh + "</button>" +
        "</div>" +
        '<div class="ttt-card-body">' +
          '<div class="ttt-staff-msg" id="ttt-param-message" role="status" aria-live="polite">Chọn đơn vị, nhập Mã tham số / Tên tham số / Giá trị rồi bấm Thêm / Sửa hoặc Rollback.</div>' +
          '<div class="ttt-param-form">' +
            '<label class="ttt-param-field"><span>Mã tham số *</span>' +
              '<input type="text" id="ttt-param-code" placeholder="VD: 86237" autocomplete="off"></label>' +
            '<label class="ttt-param-field"><span>Giá trị (hỗ trợ {ma})</span>' +
              '<input type="text" id="ttt-param-value" placeholder="VD: 1 hoặc {ma}27" autocomplete="off"></label>' +
            '<label class="ttt-param-field ttt-param-field-full"><span>Tên tham số (khi thêm mới)</span>' +
              '<input type="text" id="ttt-param-name" placeholder="Tên tham số đơn vị" autocomplete="off"></label>' +
          "</div>" +
          '<div class="ttt-param-toolbar">' +
            '<span class="ttt-dropdown-wrap ttt-search-wrap">' +
              '<span class="ttt-search-icon" aria-hidden="true">' + ICONS.search + "</span>" +
              '<input type="search" id="ttt-param-search" placeholder="Tìm mã hoặc tên đơn vị" aria-label="Tìm đơn vị" autocomplete="off">' +
            "</span>" +
            '<label class="ttt-param-check-all"><input type="checkbox" id="ttt-param-check-all"> <span>Check all</span></label>' +
          "</div>" +
          '<div class="ttt-selected-info" id="ttt-param-selected-info"></div>' +
          '<div class="ttt-yearend-units" id="ttt-param-units" role="group" aria-label="Danh sách đơn vị"></div>' +
          '<div class="ttt-param-tools">' +
            '<button type="button" class="ttt-ghost-btn" id="ttt-param-export-backup" title="Xuất file backup JSON để Rollback trên máy khác">' + ICONS.download + '<span>Backup Rollback</span></button>' +
            '<label class="ttt-ghost-btn ttt-param-file-btn" for="ttt-param-import-backup" title="Nạp lại file backup JSON đã xuất"><span>Nạp Backup</span></label><input type="file" id="ttt-param-import-backup" accept=".json" hidden>' +
          "</div>" +
          '<div class="ttt-param-last-box" id="ttt-param-last-box">' +
            '<div class="ttt-param-last-title" id="ttt-param-last-title">Lần sửa gần nhất theo đơn vị</div>' +
            '<div class="ttt-param-last-list" id="ttt-param-last-list" aria-label="Lần sửa gần nhất theo đơn vị"></div>' +
          "</div>" +
          '<div class="ttt-pbar" data-pbar="params" hidden><div class="ttt-pbar-fill"></div></div>' +
          '<div class="ttt-progress" id="ttt-param-progress" role="status" aria-live="polite"></div>' +
          exportErrorsBtn("params") +
          '<div class="ttt-bulk-log" id="ttt-param-log" role="log" aria-label="Nhật ký tham số"></div>' +
        "</div>" +
      "</section>";

    const patientSearchSection =
      '<section id="ttt-patient-section" aria-label="Tra cứu BN đang khám liên đơn vị"' + (state.activeModule === "patientSearch" ? "" : " hidden") + ">" +
        '<div class="ttt-function-row">' +
          '<button type="button" class="ttt-module-btn" aria-current="page">' + ICONS.search + '<span class="ttt-module-label">Tra cứu BN liên đơn vị</span></button>' +
        "</div>" +
        '<div class="ttt-ps-box">' +
          '<div class="ttt-ps-input-row">' +
            '<span class="ttt-dropdown-wrap ttt-search-wrap">' +
              '<span class="ttt-search-icon" aria-hidden="true">' + ICONS.search + "</span>" +
              '<input type="search" id="ttt-ps-query" placeholder="Nhập Tên, CCCD (12 số) hoặc BHYT (15/17 ký tự)" aria-label="Nhập Họ tên, Số CCCD hoặc Mã thẻ BHYT" autocomplete="off">' +
            "</span>" +
            '<button type="button" class="ttt-primary-btn ttt-ps-go-btn" id="ttt-ps-go">Tìm</button>' +
          "</div>" +
          '<div class="ttt-ps-detected" id="ttt-ps-detected">Tự nhận diện: Họ tên · CCCD (12 số) · BHYT (15/17 ký tự)</div>' +
          '<div class="ttt-ps-unit-row">' +
            '<label class="ttt-ps-unit-wrap"><span>Đơn vị:</span>' +
              '<select id="ttt-ps-unit" aria-label="Chọn đơn vị tra cứu">' +
                '<option value="">Tất cả đơn vị (toàn hệ thống)</option>' +
              "</select></label>" +
          "</div>" +
          '<div class="ttt-ps-opts">' +
            '<label class="ttt-ps-days-wrap"><span>Trong:</span>' +
              '<select id="ttt-ps-days" aria-label="Khoảng ngày tiếp nhận">' +
                '<option value="0">Hôm nay</option>' +
                '<option value="3">3 ngày</option>' +
                '<option value="7" selected>7 ngày</option>' +
                '<option value="30">30 ngày</option>' +
                '<option value="90">90 ngày</option>' +
              "</select></label>" +
            '<label class="ttt-ps-other-wrap"><input type="checkbox" id="ttt-ps-active-only"> <span>Chỉ đang khám/nhập viện</span></label>' +
            '<label class="ttt-ps-other-wrap"><input type="checkbox" id="ttt-ps-other-only"> <span>Chỉ đơn vị khác</span></label>' +
          "</div>" +
        "</div>" +
        '<div class="ttt-message" id="ttt-ps-message" role="status" aria-live="polite">Tìm tất cả Ngoại trú, BA Ngoại trú (BANT) và Nội trú trên toàn hệ thống (không đổi đơn vị đang mở).</div>' +
        '<div class="ttt-pbar" data-pbar="patientSearch" hidden><div class="ttt-pbar-fill"></div></div>' +
        '<div class="ttt-progress-line" id="ttt-ps-progress" role="status" aria-live="polite"></div>' +
        '<div class="ttt-ps-results" id="ttt-ps-results" role="list" aria-label="Kết quả tìm kiếm bệnh nhân"></div>' +
      "</section>";

    const noticeTodayIso = typeof ntFormatIso === "function" ? ntFormatIso(new Date()) : "";
    const noticeEndDate = new Date();
    noticeEndDate.setDate(noticeEndDate.getDate() + 30);
    const noticeEndIso = typeof ntFormatIso === "function" ? ntFormatIso(noticeEndDate) : "";
    const defaultNoticeUnit = typeof NOTICE_DEFAULT_UNIT === "string"
      ? NOTICE_DEFAULT_UNIT : "";
    const noticeSection =
      '<section id="ttt-notice-section" aria-label="Thông báo toàn tỉnh (118 đơn vị)"' + (state.activeModule === "notice" ? "" : " hidden") + ">" +
        '<div class="ttt-function-row">' +
          '<button type="button" class="ttt-module-btn" aria-current="page">' + ICONS.bell + '<span class="ttt-module-label">Thông báo toàn tỉnh (118 ĐV)</span></button>' +
          '<button type="button" class="ttt-module-reload-btn" id="ttt-notice-scan" title="Quét lại thông báo đang hiệu lực trên 118 đơn vị" aria-label="Quét lại thông báo">' + ICONS.refresh + "</button>" +
        "</div>" +
        '<div class="ttt-ps-box">' +
          '<label class="ttt-notice-field"><span>Nội dung thông báo mới (*)</span>' +
            '<textarea id="ttt-notice-content" rows="3" placeholder="Nhập nội dung thông báo chạy toàn tỉnh…"></textarea></label>' +
          '<div class="ttt-notice-grid">' +
            '<label class="ttt-notice-field"><span>Từ ngày</span><input type="date" id="ttt-notice-from" value="' + noticeTodayIso + '"></label>' +
            '<label class="ttt-notice-field"><span>Đến ngày</span><input type="date" id="ttt-notice-to" value="' + noticeEndIso + '"></label>' +
          "</div>" +
          '<div class="ttt-notice-grid">' +
            '<label class="ttt-notice-field"><span>Đơn vị cài đặt</span><input type="text" id="ttt-notice-unit" value="' + esc(defaultNoticeUnit) + '" placeholder="Mã đơn vị"></label>' +
            '<label class="ttt-ps-other-wrap ttt-notice-chk"><input type="checkbox" id="ttt-notice-expire-old" checked> <span>Tự tắt TB cũ (về n-1)</span></label>' +
          "</div>" +
        "</div>" +
        '<div class="ttt-message" id="ttt-notice-message" role="status" aria-live="polite">Cài đặt 1 thông báo toàn tỉnh tại đơn vị ' + esc(defaultNoticeUnit) + ' (tự hiển thị trên 118 đơn vị) và tự vô hiệu lực các thông báo cũ đang chạy về ngày n-1.</div>' +
        '<div class="ttt-pbar" data-pbar="notice" hidden><div class="ttt-pbar-fill"></div></div>' +
        '<div class="ttt-progress-line" id="ttt-notice-progress" role="status" aria-live="polite"></div>' +
        '<div class="ttt-notice-live" id="ttt-notice-live" hidden></div>' +
        '<div class="ttt-notice-list-title">Thông báo đang hiệu lực trên 118 đơn vị</div>' +
        '<div class="ttt-ps-results" id="ttt-notice-list" role="list" aria-label="Danh sách thông báo đang hiệu lực"></div>' +
      "</section>";

    const railBtn = (group, icon, label, current) =>
      '<button type="button" class="ttt-rail-btn" data-module-group="' + group +
      '" aria-label="' + label + '" title="' + label + '"' +
      (current ? ' aria-current="page"' : "") + ">" + icon +
      "<span>" + label + "</span></button>";
    panel.innerHTML =
      '<nav class="ttt-rail" aria-label="Nhóm chức năng His L3 - VDH Tool">' +
        (logoUrl ? '<img class="ttt-logo" src="' + esc(logoUrl) +
          '" width="28" height="28" alt="Logo His L3 - VDH Tool">' : "") +
        railBtn("staff", ICONS.users, "Nhân viên", state.activeModule === "staff") +
        railBtn("drug", ICONS.pill, "Dược", state.activeModule === "drug") +
        railBtn("yearend", ICONS.calendar, "Thêm GCS-GCT-GNO", state.activeModule === "yearend") +
        railBtn("params", ICONS.sliders, "Tham số", state.activeModule === "params") +
        railBtn("patientSearch", ICONS.search, "Tra cứu BN", state.activeModule === "patientSearch") +
        railBtn("notice", ICONS.bell, "Thông báo", state.activeModule === "notice") +
        '<div class="ttt-rail-spacer"></div>' +
        '<button type="button" class="ttt-rail-btn" id="ttt-rail-tasks" aria-label="Nhiệm vụ" title="Nhiệm vụ" aria-expanded="false" aria-controls="ttt-drawer">' +
          ICONS.tasks + "<span>Nhiệm vụ</span>" +
          '<span class="ttt-rail-badge" id="ttt-task-badge" hidden>0</span></button>' +
        '<button type="button" class="ttt-rail-btn" id="ttt-rail-api" aria-label="Bắt API" title="Bắt API" aria-expanded="false" aria-controls="ttt-drawer">' +
          ICONS.activity + "<span>API</span></button>" +
        '<button type="button" class="ttt-rail-btn" id="ttt-rail-audit" aria-label="Nhật ký Log và Rollback" title="Nhật ký/Log + Rollback" aria-expanded="false" aria-controls="ttt-drawer">' +
          ICONS.book + "<span>Log</span></button>" +
        '<div class="ttt-rail-version" id="ttt-rail-version" title="His L3 - VDH Tool 0.79">0.79</div>' +
      "</nav>" +
      '<div class="ttt-main">' +
        '<header class="ttt-context">' +
          '<div class="ttt-head-text">' +
            '<div class="ttt-unit" id="ttt-unit">Đang đọc tên đơn vị…</div>' +
            '<div class="ttt-screen"><span class="ttt-title">His L3 - VDH Tool 0.79</span> · <span id="ttt-screen">' +
              esc(screenLabel(pageKind)) + "</span></div>" +
          "</div>" +
          '<span class="ttt-head-actions">' +
            '<button type="button" class="ttt-theme-btn" id="ttt-theme-toggle" aria-label="Chế độ sáng, bấm để chuyển sang tối" title="Chuyển sáng/tối"></button>' +
            '<button type="button" class="ttt-icon-btn ttt-close-btn" id="ttt-close" aria-label="Tắt sidepanel" title="Tắt sidepanel — bấm icon addon để mở lại">' + ICONS.x + "</button>" +
          "</span>" +
        "</header>" +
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
          staffSection + drugSection + yearEndSection + paramsSection + patientSearchSection + noticeSection +
        "</div>" +
        '<footer class="ttt-action-bar" aria-label="Hành động chính">' +
          '<div class="ttt-action-summary" id="ttt-action-summary" role="status" aria-live="polite"></div>' +
          '<div class="ttt-action-group" id="ttt-action-staff">' +
            '<button type="button" class="ttt-stop-btn ttt-icon-label-btn" id="ttt-staff-stop" title="Dừng reset" aria-label="Dừng reset" hidden>' + ICONS.stop + '<span>Dừng</span></button>' +
            '<button type="button" class="ttt-primary-btn ttt-icon-label-btn" id="ttt-staff-start" disabled>' + ICONS.key + '<span>Reset mật khẩu</span></button>' +
          "</div>" +
          '<div class="ttt-action-group" id="ttt-action-drug" hidden>' +
            '<button type="button" class="ttt-pause-btn ttt-icon-label-btn" id="ttt-pause" disabled hidden>' + ICONS.pause + '<span>Tạm dừng</span></button>' +
            '<button type="button" class="ttt-primary-btn ttt-icon-label-btn" id="ttt-add" disabled>' + ICONS.plus + '<span>Thêm tương tác</span></button>' +
            '<button type="button" class="ttt-pause-btn ttt-icon-label-btn" id="ttt-dmdc-pause" hidden>' + ICONS.pause + '<span>Tạm dừng</span></button>' +
            '<button type="button" class="ttt-stop-btn ttt-icon-label-btn" id="ttt-dmdc-stop" disabled hidden>' + ICONS.stop + '<span>Dừng</span></button>' +
            '<button type="button" class="ttt-primary-btn ttt-icon-label-btn" id="ttt-dmdc-add-one" hidden>' + ICONS.plus + '<span>Thêm thuốc này</span></button>' +
            '<button type="button" class="ttt-primary-btn ttt-icon-label-btn" id="ttt-dmdc-start" disabled hidden>' + ICONS.plus + '<span>Thêm hàng loạt</span></button>' +
            '<button type="button" class="ttt-pause-btn ttt-icon-label-btn" id="ttt-ngoaidm-pause" hidden>' + ICONS.pause + '<span>Tạm dừng</span></button>' +
            '<button type="button" class="ttt-stop-btn ttt-icon-label-btn" id="ttt-ngoaidm-stop" disabled hidden>' + ICONS.stop + '<span>Dừng</span></button>' +
            '<button type="button" class="ttt-primary-btn ttt-icon-label-btn" id="ttt-ngoaidm-start" disabled hidden>' + ICONS.plus + '<span>Thêm hàng loạt đã chọn</span></button>' +
          "</div>" +
          '<div class="ttt-action-group" id="ttt-action-yearend" hidden>' +
            '<button type="button" class="ttt-ghost-btn" id="ttt-yearend-back" hidden>‹ Quay lại</button>' +
            '<button type="button" class="ttt-pause-btn ttt-icon-label-btn" id="ttt-yearend-pause" hidden>' + ICONS.pause + "<span>Tạm dừng</span></button>" +
            '<button type="button" class="ttt-stop-btn ttt-icon-label-btn" id="ttt-yearend-stop" hidden>' + ICONS.stop + "<span>Dừng</span></button>" +
            '<button type="button" class="ttt-ghost-btn" id="ttt-yearend-retry" hidden>Chạy lại phần lỗi</button>' +
            '<button type="button" class="ttt-primary-btn" id="ttt-yearend-next">Tiếp tục ›</button>' +
            '<button type="button" class="ttt-primary-btn ttt-icon-label-btn" id="ttt-yearend-start" disabled hidden>' + ICONS.book + "<span>Tạo quyển hàng loạt</span></button>" +
            '<button type="button" class="ttt-primary-btn" id="ttt-yearend-done" hidden>Xong</button>' +
          "</div>" +
          '<div class="ttt-action-group" id="ttt-action-params" hidden>' +
            '<button type="button" class="ttt-pause-btn ttt-icon-label-btn" id="ttt-param-pause" hidden>' + ICONS.pause + "<span>Tạm dừng</span></button>" +
            '<button type="button" class="ttt-stop-btn ttt-icon-label-btn" id="ttt-param-stop" disabled>' + ICONS.stop + "<span>Dừng</span></button>" +
            '<button type="button" class="ttt-ghost-btn ttt-param-rollback-btn" id="ttt-param-rollback" disabled title="Khôi phục giá trị cũ nếu có, chưa có thì đặt về 0">Rollback</button>' +
            '<button type="button" class="ttt-primary-btn ttt-icon-label-btn" id="ttt-param-start" disabled>' + ICONS.sliders + "<span>Thêm / Sửa</span></button>" +
          "</div>" +
          '<div class="ttt-action-group" id="ttt-action-patientSearch" hidden>' +
            '<button type="button" class="ttt-stop-btn ttt-icon-label-btn" id="ttt-ps-stop" disabled>' + ICONS.stop + "<span>Dừng</span></button>" +
          "</div>" +
          '<div class="ttt-action-group" id="ttt-action-notice" hidden>' +
            '<button type="button" class="ttt-ghost-btn" id="ttt-notice-expire-btn" title="Đưa tất cả thông báo đang chạy về ngày n-1">Tắt TB cũ (n-1)</button>' +
            '<button type="button" class="ttt-primary-btn ttt-icon-label-btn" id="ttt-notice-publish">' + ICONS.bell + "<span>Cập nhật thông báo</span></button>" +
          "</div>" +
        "</footer>" +
      "</div>" +
      // Drawer chung Task Center + Bắt API: trượt đè vùng nội dung,
      // không đè rail; đóng bằng ×/Esc/bấm lại icon rail.
      '<aside class="ttt-drawer" id="ttt-drawer" role="dialog" aria-label="Nhiệm vụ và Bắt API" hidden>' +
        '<div class="ttt-drawer-head">' +
          '<span class="ttt-drawer-title" id="ttt-drawer-title">Nhiệm vụ</span>' +
          '<button type="button" class="ttt-icon-btn ttt-close-btn" id="ttt-drawer-close" aria-label="Đóng ngăn Nhiệm vụ" title="Đóng (Esc)">' + ICONS.x + "</button>" +
        "</div>" +
        '<div class="ttt-drawer-tabs" role="tablist" aria-label="Nhiệm vụ hoặc Bắt API">' +
          '<button type="button" class="ttt-drawer-tab" id="ttt-tab-tasks" role="tab" aria-selected="true" aria-controls="ttt-drawer-tasks">Đợt chạy</button>' +
          '<button type="button" class="ttt-drawer-tab" id="ttt-tab-api" role="tab" aria-selected="false" aria-controls="ttt-drawer-api">Bắt API</button>' +
          '<button type="button" class="ttt-drawer-tab" id="ttt-tab-audit" role="tab" aria-selected="false" aria-controls="ttt-drawer-audit">Nhật ký</button>' +
        "</div>" +
        '<div class="ttt-drawer-body">' +
          '<div id="ttt-drawer-tasks" role="tabpanel" aria-labelledby="ttt-tab-tasks">' +
            '<div class="ttt-task-card"><div class="ttt-task-title">Nhân viên — Reset mật khẩu</div>' +
              '<div class="ttt-task-meta" id="ttt-task-staff-meta">Chưa chạy đợt nào trong phiên này.</div>' +
              '<div class="ttt-bulk-log" id="ttt-staff-log" role="log" aria-label="Nhật ký reset mật khẩu"></div>' +
              exportErrorsBtn("staff") + "</div>" +
            '<div class="ttt-task-card"><div class="ttt-task-title">Dược — Thêm tương tác</div>' +
              '<div class="ttt-task-meta" id="ttt-task-drug-meta">Chưa chạy đợt nào trong phiên này.</div>' +
              '<div class="ttt-bulk-log" id="ttt-bulk-log" role="log" aria-label="Nhật ký thêm tương tác"></div>' +
              exportErrorsBtn("interaction") +
              '<div class="ttt-diagnostics-frame" id="ttt-drug-form-frame" hidden>' +
                '<button type="button" class="ttt-diagnostics-copy" id="ttt-drug-form-copy" title="Sao chép chẩn đoán form Tương tác thuốc" aria-label="Sao chép chẩn đoán form Tương tác thuốc" disabled>' + ICONS.copy + '</button>' +
                '<pre class="ttt-diagnostics" id="ttt-drug-form-diagnostics"></pre>' +
              "</div></div>" +
            '<div class="ttt-task-card"><div class="ttt-task-title">Dược — Thêm thuốc DMDC SYT</div>' +
              '<div class="ttt-task-meta" id="ttt-task-dmdc-meta">Chưa chạy đợt nào trong phiên này.</div>' +
              '<div class="ttt-bulk-log" id="ttt-dmdc-log" role="log" aria-label="Nhật ký thêm thuốc DMDC SYT"></div>' +
              exportErrorsBtn("dmdc") + "</div>" +
            '<div class="ttt-task-card"><div class="ttt-task-title">Dược — Thêm Dược vật tư ngoài DM BHYT</div>' +
              '<div class="ttt-task-meta" id="ttt-task-ngoaidm-meta">Chưa chạy đợt nào trong phiên này.</div>' +
              '<div class="ttt-bulk-log" id="ttt-ngoaidm-log" role="log" aria-label="Nhật ký thêm dược vật tư ngoài DM BHYT"></div>' +
              exportErrorsBtn("ngoaidm") + "</div>" +
            '<div class="ttt-task-card"><div class="ttt-task-title">Cuối năm — Tạo quyển</div>' +
              '<div class="ttt-task-meta" id="ttt-task-yearend-meta">Chưa chạy đợt nào trong phiên này.</div>' +
              '<div class="ttt-yearend-errors" id="ttt-yearend-errors" role="log" aria-live="polite" aria-label="Đơn vị lỗi"></div>' +
              '<div class="ttt-bulk-log" id="ttt-yearend-log" role="log" aria-label="Nhật ký tạo quyển"></div>' +
              exportErrorsBtn("yearend") + "</div>" +
            '<div class="ttt-task-card"><div class="ttt-task-title">Lịch sử phiên</div>' +
              '<button type="button" class="ttt-ghost-btn" id="ttt-task-copy">' + ICONS.copy + '<span>Sao chép tổng kết</span></button>' +
              exportErrorsBtn("all") +
              '<div class="ttt-task-history" id="ttt-task-history">Chưa có đợt chạy nào xong trong phiên này.</div></div>' +
          "</div>" +
          '<div id="ttt-drawer-api" role="tabpanel" aria-labelledby="ttt-tab-api" hidden>' +
            '<section class="ttt-api-capture" id="ttt-api-capture" aria-label="Bắt API">' +
              '<div class="ttt-api-tools">' +
                '<span class="ttt-dropdown-wrap ttt-search-wrap">' +
                  '<span class="ttt-search-icon" aria-hidden="true">' + ICONS.search + "</span>" +
                  '<input type="search" id="ttt-api-filter" placeholder="Lọc endpoint, method, trạng thái" aria-label="Lọc Bắt API theo endpoint, method hoặc trạng thái" autocomplete="off">' +
                "</span>" +
                '<span class="ttt-api-count" id="ttt-api-count"></span>' +
              "</div>" +
              '<div class="ttt-api-list" id="ttt-api-list" aria-label="Danh sách request đã bắt"></div>' +
              '<div class="ttt-diagnostics-frame ttt-api-capture-frame" id="ttt-api-capture-frame">' +
                '<button type="button" class="ttt-diagnostics-copy" id="ttt-api-capture-copy" title="Sao chép chẩn đoán Bắt API" aria-label="Sao chép chẩn đoán Bắt API" disabled>' + ICONS.copy + '</button>' +
                '<pre class="ttt-diagnostics" id="ttt-api-capture-diagnostics"></pre>' +
              "</div>" +
            "</section>" +
          "</div>" +
          '<div id="ttt-drawer-audit" role="tabpanel" aria-labelledby="ttt-tab-audit" hidden>' +
            '<section class="ttt-audit" aria-label="Nhật ký Log request response và rollback">' +
              '<div class="ttt-audit-tools">' +
                '<input type="search" id="ttt-audit-search" placeholder="Tìm log (endpoint, thuốc, lỗi…)" aria-label="Tìm trong Nhật ký Log" autocomplete="off">' +
                '<select id="ttt-audit-feature" aria-label="Lọc log theo chức năng">' +
                  '<option value="all">Mọi chức năng</option>' +
                  Object.entries(AUDIT_FEATURES).map(([k, v]) =>
                    '<option value="' + k + '">' + v + "</option>").join("") +
                "</select>" +
                '<select id="ttt-audit-kind" aria-label="Lọc log theo loại">' +
                  '<option value="all">Mọi loại</option>' +
                  '<option value="request">Request/response</option>' +
                  '<option value="action">Tác vụ</option>' +
                  '<option value="rollback">Rollback</option>' +
                  '<option value="system">Hệ thống</option></select>' +
                '<select id="ttt-audit-result" aria-label="Lọc log theo kết quả">' +
                  '<option value="all">Mọi kết quả</option>' +
                  '<option value="ok">Thành công</option>' +
                  '<option value="error">Lỗi</option></select>' +
              "</div>" +
              '<div class="ttt-audit-actions">' +
                '<button type="button" class="ttt-ghost-btn" id="ttt-audit-export">' + ICONS.download + "<span>Xuất log</span></button>" +
                '<button type="button" class="ttt-ghost-btn" id="ttt-audit-copy">' + ICONS.copy + "<span>Copy log đã lọc</span></button>" +
                '<button type="button" class="ttt-ghost-btn" id="ttt-audit-clear">Xóa log</button>' +
              "</div>" +
              '<div class="ttt-api-count" id="ttt-audit-count"></div>' +
              '<div class="ttt-audit-list" id="ttt-audit-list" role="list" aria-label="Danh sách dòng log"></div>' +
              '<div class="ttt-diagnostics-frame"><button type="button" class="ttt-diagnostics-copy" id="ttt-audit-detail-copy" title="Sao chép chi tiết log" aria-label="Sao chép chi tiết log" disabled>' + ICONS.copy + '</button>' +
              '<pre class="ttt-diagnostics" id="ttt-audit-detail" hidden></pre></div>' +
              '<div class="ttt-task-title">Tác vụ + Rollback</div>' +
              '<div id="ttt-audit-tasks"></div>' +
            "</section>" +
          "</div>" +
        "</div>" +
      "</aside>";
    // 0.62: KHÔNG gắn panel vào trang HIS (không overlay che trình
    // duyệt); cây panel tách rời, sidepanel render snapshot.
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
      pairTableWrap: panel.querySelector("#ttt-body"),
      bulkLog: panel.querySelector("#ttt-bulk-log"),
      dmdcBlock: panel.querySelector("#ttt-dmdc-block"),
      interactionBlock: panel.querySelector("#ttt-interaction-block"),
      dmdcMessage: panel.querySelector("#ttt-dmdc-message"),
      dmdcSummary: panel.querySelector("#ttt-dmdc-summary"),
      dmdcList: panel.querySelector("#ttt-dmdc-list"),
      dmdcCheckAll: panel.querySelector("#ttt-dmdc-check-all"),
      dmdcSelectedInfo: panel.querySelector("#ttt-dmdc-selected-info"),
      dmdcProgress: panel.querySelector("#ttt-dmdc-progress"),
      dmdcStart: panel.querySelector("#ttt-dmdc-start"),
      dmdcAddOne: panel.querySelector("#ttt-dmdc-add-one"),
      dmdcPause: panel.querySelector("#ttt-dmdc-pause"),
      dmdcStop: panel.querySelector("#ttt-dmdc-stop"),
      dmdcLog: panel.querySelector("#ttt-dmdc-log"),
      taskDmdcMeta: panel.querySelector("#ttt-task-dmdc-meta"),
      ngoaidmBlock: panel.querySelector("#ttt-ngoaidm-block"),
      ngoaidmMessage: panel.querySelector("#ttt-ngoaidm-message"),
      ngoaidmSummary: panel.querySelector("#ttt-ngoaidm-summary"),
      ngoaidmList: panel.querySelector("#ttt-ngoaidm-list"),
      ngoaidmCheckAll: panel.querySelector("#ttt-ngoaidm-check-all"),
      ngoaidmSelectedInfo: panel.querySelector("#ttt-ngoaidm-selected-info"),
      ngoaidmProgress: panel.querySelector("#ttt-ngoaidm-progress"),
      ngoaidmStart: panel.querySelector("#ttt-ngoaidm-start"),
      ngoaidmPause: panel.querySelector("#ttt-ngoaidm-pause"),
      ngoaidmStop: panel.querySelector("#ttt-ngoaidm-stop"),
      ngoaidmLog: panel.querySelector("#ttt-ngoaidm-log"),
      taskNgoaidmMeta: panel.querySelector("#ttt-task-ngoaidm-meta"),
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
      staffUnitSelect: panel.querySelector("#ttt-staff-unit-select"),
      staffSwitchUnit: panel.querySelector("#ttt-staff-switch-unit"),
      staffCustomPw: panel.querySelector("#ttt-staff-custom-pw"),
      staffPwToggle: panel.querySelector("#ttt-staff-pw-toggle"),
      interactionReload: panel.querySelector("#ttt-interaction-reload"),
      apiCaptureCopy: panel.querySelector("#ttt-api-capture-copy"),
      apiCaptureFrame: panel.querySelector("#ttt-api-capture-frame"),
      apiCaptureDiagnostics: panel.querySelector("#ttt-api-capture-diagnostics"),
      apiFilter: panel.querySelector("#ttt-api-filter"),
      apiCount: panel.querySelector("#ttt-api-count"),
      apiList: panel.querySelector("#ttt-api-list"),
      actionSummary: panel.querySelector("#ttt-action-summary"),
      drawer: panel.querySelector("#ttt-drawer"),
      drawerTitle: panel.querySelector("#ttt-drawer-title"),
      taskBadge: panel.querySelector("#ttt-task-badge"),
      taskStaffMeta: panel.querySelector("#ttt-task-staff-meta"),
      taskDrugMeta: panel.querySelector("#ttt-task-drug-meta"),
      taskYearEndMeta: panel.querySelector("#ttt-task-yearend-meta"),
      taskHistory: panel.querySelector("#ttt-task-history"),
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
      yearEndMessage: panel.querySelector("#ttt-yearend-message"),
      yearEndYear: panel.querySelector("#ttt-yearend-year"),
      yearEndAuto: panel.querySelector("#ttt-yearend-auto"),
      yearEndSearch: panel.querySelector("#ttt-yearend-search"),
      yearEndCheckAll: panel.querySelector("#ttt-yearend-check-all"),
      yearEndSelectedInfo: panel.querySelector("#ttt-yearend-selected-info"),
      yearEndUnits: panel.querySelector("#ttt-yearend-units"),
      yearEndRouteBtns: panel.querySelectorAll("[data-yearend-route]"),
      yearEndLoad: panel.querySelector("#ttt-yearend-load"),
      yearEndPreview: panel.querySelector("#ttt-yearend-preview"),
      yearEndProgress: panel.querySelector("#ttt-yearend-progress"),
      yearEndStart: panel.querySelector("#ttt-yearend-start"),
      yearEndPause: panel.querySelector("#ttt-yearend-pause"),
      yearEndStop: panel.querySelector("#ttt-yearend-stop"),
      yearEndLog: panel.querySelector("#ttt-yearend-log"),
      yearEndErrors: panel.querySelector("#ttt-yearend-errors"),
      yearEndBack: panel.querySelector("#ttt-yearend-back"),
      yearEndNext: panel.querySelector("#ttt-yearend-next"),
      yearEndRetry: panel.querySelector("#ttt-yearend-retry"),
      yearEndDone: panel.querySelector("#ttt-yearend-done"),
      yearEndSummary: panel.querySelector("#ttt-yearend-summary"),
      yearEndTailDigits: panel.querySelector("#ttt-yearend-tail-digits"),
      yeTypeGno: panel.querySelector("#ttt-ye-type-gno"),
      yeTypeGcs: panel.querySelector("#ttt-ye-type-gcs"),
      yeTypeGct: panel.querySelector("#ttt-ye-type-gct"),
      yeGcsBox: panel.querySelector("#ttt-ye-gcs-box"),
      yeGctBox: panel.querySelector("#ttt-ye-gct-box"),
      yeGcsName: panel.querySelector("#ttt-ye-gcs-name"),
      yeGcsStart: panel.querySelector("#ttt-ye-gcs-start"),
      yeGcsEnd: panel.querySelector("#ttt-ye-gcs-end"),
      yeGctName: panel.querySelector("#ttt-ye-gct-name"),
      yeGctStart: panel.querySelector("#ttt-ye-gct-start"),
      yeGctEnd: panel.querySelector("#ttt-ye-gct-end"),
      psMessage: panel.querySelector("#ttt-ps-message"),
      psQuery: panel.querySelector("#ttt-ps-query"),
      psUnit: panel.querySelector("#ttt-ps-unit"),
      psDays: panel.querySelector("#ttt-ps-days"),
      psActiveOnly: panel.querySelector("#ttt-ps-active-only"),
      psOtherOnly: panel.querySelector("#ttt-ps-other-only"),
      psProgress: panel.querySelector("#ttt-ps-progress"),
      psResults: panel.querySelector("#ttt-ps-results"),
      psDetected: panel.querySelector("#ttt-ps-detected"),
      psGo: panel.querySelector("#ttt-ps-go"),
      psStop: panel.querySelector("#ttt-ps-stop"),
      noticeScan: panel.querySelector("#ttt-notice-scan"),
      noticeContent: panel.querySelector("#ttt-notice-content"),
      noticeFrom: panel.querySelector("#ttt-notice-from"),
      noticeTo: panel.querySelector("#ttt-notice-to"),
      noticeUnit: panel.querySelector("#ttt-notice-unit"),
      noticeExpireOld: panel.querySelector("#ttt-notice-expire-old"),
      noticeMessage: panel.querySelector("#ttt-notice-message"),
      noticeProgress: panel.querySelector("#ttt-notice-progress"),
      noticeLive: panel.querySelector("#ttt-notice-live"),
      noticeList: panel.querySelector("#ttt-notice-list"),
      noticeExpireBtn: panel.querySelector("#ttt-notice-expire-btn"),
      noticePublish: panel.querySelector("#ttt-notice-publish"),
      paramMessage: panel.querySelector("#ttt-param-message"),
      paramCode: panel.querySelector("#ttt-param-code"),
      paramName: panel.querySelector("#ttt-param-name"),
      paramValue: panel.querySelector("#ttt-param-value"),
      paramSearch: panel.querySelector("#ttt-param-search"),
      paramCheckAll: panel.querySelector("#ttt-param-check-all"),
      paramSelectedInfo: panel.querySelector("#ttt-param-selected-info"),
      paramUnits: panel.querySelector("#ttt-param-units"),
      paramReloadUnits: panel.querySelector("#ttt-param-reload-units"),
      paramExportBackup: panel.querySelector("#ttt-param-export-backup"),
      paramImportBackup: panel.querySelector("#ttt-param-import-backup"),
      paramLastTitle: panel.querySelector("#ttt-param-last-title"),
      paramLastList: panel.querySelector("#ttt-param-last-list"),
      paramProgress: panel.querySelector("#ttt-param-progress"),
      paramLog: panel.querySelector("#ttt-param-log"),
      paramStart: panel.querySelector("#ttt-param-start"),
      paramRollback: panel.querySelector("#ttt-param-rollback"),
      paramPause: panel.querySelector("#ttt-param-pause"),
      paramStop: panel.querySelector("#ttt-param-stop"),
      auditList: panel.querySelector("#ttt-audit-list"),
      auditCount: panel.querySelector("#ttt-audit-count"),
      auditDetail: panel.querySelector("#ttt-audit-detail"),
      auditDetailCopy: panel.querySelector("#ttt-audit-detail-copy"),
      auditTasks: panel.querySelector("#ttt-audit-tasks"),
      auditSearch: panel.querySelector("#ttt-audit-search"),
      auditFeature: panel.querySelector("#ttt-audit-feature"),
      auditKind: panel.querySelector("#ttt-audit-kind"),
      auditResult: panel.querySelector("#ttt-audit-result"),
    };
    panel.querySelector("#ttt-close").addEventListener("click", () => {
      try {
        const done = chrome.runtime.sendMessage(
          { type: SIDEPANEL_CLOSE_TYPE });
        if (done && done.catch) done.catch(() => {});
      } catch (_) { /* sidepanel tự đóng bằng window.close */ }
    });
    panel.classList.remove("ttt-hidden");
    if (typeof MutationObserver !== "undefined") {
      new MutationObserver(schedulePanelSnapshot).observe(panel,
        { childList: true, subtree: true, attributes: true,
          characterData: true });
    }
    schedulePanelSnapshot();
    els.themeToggle.addEventListener("click", () => {
      state.themeChosen = true;
      applyTheme(state.theme === "dark" ? "light" : "dark", true);
    });
    applyTheme(state.theme, false);
    initTheme().catch(() => {});
    panel.querySelectorAll("[data-module-group]").forEach((btn) => {
      btn.addEventListener("click", () => {
        // 0.73: bấm rail tự điều hướng đến trang của module. Rail Dược
        // vào đúng chức năng Dược đang chọn; đang ở một trang Dược bất
        // kỳ (kể cả DM Dược vật tư khi Load DM) thì chỉ hiện section,
        // không kéo khỏi luồng đang chạy.
        const group = btn.getAttribute("data-module-group");
        if (group === "patientSearch" || group === "notice") {
          setActiveModule(group); return;
        }
        if (group === "drug" &&
            ["catalog", "interaction", "dmdc", "ngoaidm", "manufacturer"]
              .includes(pageKind)) {
          setActiveModule("drug"); return;
        }
        navigateToFeature(group === "drug" ? state.drugFunction : group)
          .catch(() => {});
      });
    });
    panel.querySelector("#ttt-rail-tasks").addEventListener("click",
      () => toggleDrawer("tasks"));
    panel.querySelector("#ttt-rail-api").addEventListener("click",
      () => toggleDrawer("api"));
    panel.querySelector("#ttt-drawer-close").addEventListener("click",
      () => toggleDrawer(null));
    panel.querySelector("#ttt-tab-tasks").addEventListener("click",
      () => setDrawerTab("tasks"));
    panel.querySelector("#ttt-tab-api").addEventListener("click",
      () => setDrawerTab("api"));
    panel.querySelector("#ttt-rail-audit").addEventListener("click",
      () => toggleDrawer("audit"));
    panel.querySelector("#ttt-tab-audit").addEventListener("click",
      () => setDrawerTab("audit"));
    if (els.auditSearch) els.auditSearch.addEventListener("input", () => {
      state.auditFilter.query = els.auditSearch.value; renderAudit();
    });
    for (const [el, key] of [[els.auditFeature, "feature"],
        [els.auditKind, "kind"], [els.auditResult, "result"]]) {
      if (el) el.addEventListener("change", () => {
        state.auditFilter[key] = el.value; renderAudit();
      });
    }
    panel.querySelector("#ttt-audit-export").addEventListener("click",
      () => downloadAuditLog());
    panel.querySelector("#ttt-audit-copy").addEventListener("click",
      (e) => copyDiagnosticsText(
        filteredAuditEntries().map(auditEntryDetailText).join("\n---\n"),
        e.currentTarget));
    panel.querySelector("#ttt-audit-clear").addEventListener("click",
      () => { clearAuditLog().catch(() => {}); });
    if (els.auditDetailCopy) els.auditDetailCopy.addEventListener(
      "click", (e) => copyDiagnosticsText(
        els.auditDetail ? els.auditDetail.textContent : "",
        e.currentTarget));
    if (els.auditList) els.auditList.addEventListener("click", (e) => {
      const row = e.target.closest("[data-audit-id]");
      if (!row) return;
      state.auditDetailId = row.getAttribute("data-audit-id");
      renderAudit();
    });
    if (els.auditTasks) {
      els.auditTasks.addEventListener("change", (e) => {
        const box = e.target.closest("[data-rollback-item]");
        if (!box) return;
        const key = box.getAttribute("data-rollback-item");
        if (box.checked) state.auditRollbackSelected.add(key);
        else state.auditRollbackSelected.delete(key);
        renderAudit();
      });
      els.auditTasks.addEventListener("click", (e) => {
        const preview = e.target.closest("[data-rollback-preview]");
        if (preview) {
          state.auditRollbackTaskId =
            preview.getAttribute("data-rollback-preview");
          renderAudit(); return;
        }
        const runBtn = e.target.closest("[data-rollback-run]");
        if (runBtn) {
          const task = state.auditTasks.find(
            (t) => t.id === runBtn.getAttribute("data-rollback-run"));
          if (task) {
            if (task.feature === "params") rollbackParamTask(task).catch(() => {});
            else rollbackYearEndTask(task).catch(() => {});
          }
        }
      });
    }
    if (els.paramReloadUnits) {
      els.paramReloadUnits.addEventListener("click", () => {
        loadParamUnitsList().catch(() => {});
      });
    }
    if (els.paramSearch) {
      els.paramSearch.addEventListener("input", () => renderParamUnits());
    }
    if (els.paramCode) {
      els.paramCode.addEventListener("input", () => renderParamUnits());
    }
    if (els.paramCheckAll) {
      els.paramCheckAll.addEventListener("change", () => {
        state.paramSelected = applyYearEndCheckAll(
          state.paramSelected, state.paramFiltered, els.paramCheckAll.checked);
        renderParamUnits();
      });
    }
    if (els.paramUnits) {
      els.paramUnits.addEventListener("change", (e) => {
        const cb = e.target && e.target.closest("[data-param-unit]");
        if (!cb) return;
        const ma = cb.getAttribute("data-param-unit");
        if (cb.checked) state.paramSelected.add(ma);
        else state.paramSelected.delete(ma);
        renderParamUnits();
      });
    }
    if (els.paramStart) {
      els.paramStart.addEventListener("click", () => {
        runParamUpsertAction().catch(() => {});
      });
    }
    if (els.paramRollback) {
      els.paramRollback.addEventListener("click", () => {
        runParamRollbackAction().catch(() => {});
      });
    }
    if (els.paramPause) {
      els.paramPause.addEventListener("click", () => {
        state.paramPaused = !state.paramPaused;
        renderParamActionState();
      });
    }
    if (els.paramStop) {
      els.paramStop.addEventListener("click", () => {
        state.paramStopped = true;
        state.paramPaused = false;
        renderParamActionState();
      });
    }
    if (els.paramExportBackup) {
      els.paramExportBackup.addEventListener("click", () => exportParamBackup());
    }
    if (els.paramImportBackup) {
      els.paramImportBackup.addEventListener("change", async (e) => {
        const file = e.target && e.target.files && e.target.files[0];
        if (!file) return;
        try {
          const parsed = JSON.parse(await file.text());
          const items = Array.isArray(parsed && parsed.items) ? parsed.items : [];
          let loaded = 0;
          for (const d of items) {
            if (!d || !d.maThamSo || !d.dvtt) continue;
            const code = String(d.maThamSo).trim();
            if (!state.paramImportedHistory[code]) {
              state.paramImportedHistory[code] = {};
            }
            state.paramImportedHistory[code][String(d.dvtt).trim()] = d;
            loaded++;
          }
          if (els.paramMessage) {
            els.paramMessage.textContent = "Đã nạp " + loaded +
              " bản ghi backup Rollback từ " + file.name + ".";
          }
          renderParamUnits();
        } catch (err) {
          if (els.paramMessage) {
            els.paramMessage.textContent = "File backup không hợp lệ: " +
              (err && err.message ? err.message : String(err));
          }
        } finally {
          e.target.value = "";
        }
      });
    }
    els.apiFilter.addEventListener("input", () => {
      state.apiFilter = els.apiFilter.value;
      renderApiCaptureDiagnostics();
    });
    els.updateToggle.addEventListener("click", () => {
      const open = els.updateToggle.getAttribute("aria-expanded") !== "true";
      els.updateToggle.setAttribute("aria-expanded", open ? "true" : "false");
      els.updateDetails.hidden = !open;
    });
    els.run.addEventListener("click", () => { handleRunButton().catch(() => {}); });
    els.add.addEventListener("click", () => { bulkAdd().catch(() => {}); });
    els.pause.addEventListener("click", togglePause);
    const dmdcBtn = panel.querySelector("#ttt-module-dmdc");
    if (dmdcBtn) dmdcBtn.addEventListener("click", () => {
      navigateToFeature("dmdc").catch(() => {});
    });
    if (els.dmdcCheckAll) els.dmdcCheckAll.addEventListener("change", () => {
      state.dmdcSelected = els.dmdcCheckAll.checked
        ? new Set(state.dmdcRows.map((r) => r.key)) : new Set();
      saveDmdcSession(); renderDmdc();
    });
    if (els.dmdcList) els.dmdcList.addEventListener("change", (e) => {
      const box = e.target.closest("[data-dmdc-select]");
      if (!box) return;
      if (box.checked) state.dmdcSelected.add(box.dataset.dmdcSelect);
      else state.dmdcSelected.delete(box.dataset.dmdcSelect);
      saveDmdcSession(); renderDmdc();
    });
    if (els.dmdcList) els.dmdcList.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-dmdc-preview]");
      if (btn) fillDmdcFormPreview(btn.dataset.dmdcPreview);
    });
    if (els.dmdcAddOne) els.dmdcAddOne.addEventListener("click", () => {
      const row = state.dmdcRows.find(
        (r) => r.key === state.dmdcPreviewKey);
      if (row) runDmdcBulk([row], true).catch(() => {});
    });
    if (els.dmdcStart) els.dmdcStart.addEventListener("click",
      () => { runDmdcBulk().catch(() => {}); });
    if (els.dmdcPause) els.dmdcPause.addEventListener("click", () => {
      state.dmdcPaused = !state.dmdcPaused;
      els.dmdcPause.innerHTML = (state.dmdcPaused ? ICONS.play : ICONS.pause) +
        "<span>" + (state.dmdcPaused ? "Tiếp tục" : "Tạm dừng") + "</span>";
      els.dmdcPause.setAttribute("aria-pressed",
        state.dmdcPaused ? "true" : "false");
      if (els.dmdcProgress && state.dmdcRunning) {
        els.dmdcProgress.textContent = (state.dmdcPaused
          ? "Tạm dừng — " : "") + runProgressText(state.runs.dmdc);
      }
      renderChrome(); schedulePanelSnapshot();
    });
    if (els.dmdcStop) els.dmdcStop.addEventListener("click", () => {
      state.dmdcStopped = true; state.dmdcPaused = false;
    });
    const ngoaidmBtn = panel.querySelector("#ttt-module-ngoaidm");
    if (ngoaidmBtn) ngoaidmBtn.addEventListener("click", () => {
      navigateToFeature("ngoaidm").catch(() => {});
    });
    const ngoaidmTemplateBtn = panel.querySelector("#ttt-ngoaidm-template");
    if (ngoaidmTemplateBtn) {
      ngoaidmTemplateBtn.addEventListener("click", () => {
        downloadBinaryFile(
          "His-L3-file-mau-duoc-vat-tu-ngoai-dm-bhyt.xlsx",
          ngoaidmTemplateXlsx(),
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
        if (els.ngoaidmMessage) els.ngoaidmMessage.textContent =
          "Đã xuất file mẫu Excel 3 sheet: sheet DM import để điền " +
          "(cột bắt buộc ghi * (bắt buộc)), sheet Loại vật tư và " +
          "sheet Là thuốc để chọn giá trị. Xóa dòng VÍ DỤ, điền rồi import lại.";
        schedulePanelSnapshot();
      });
    }
    if (els.ngoaidmCheckAll) {
      els.ngoaidmCheckAll.addEventListener("change", () => {
        state.ngoaidmSelected = els.ngoaidmCheckAll.checked
          ? new Set(state.ngoaidmRows
            .filter((r) => !r.errors || !r.errors.length)
            .map((r) => r.key))
          : new Set();
        saveNgoaidmSession(); renderNgoaidm();
      });
    }
    if (els.ngoaidmList) els.ngoaidmList.addEventListener("change", (e) => {
      const box = e.target.closest("[data-ngoaidm-select]");
      if (!box) return;
      if (box.checked) state.ngoaidmSelected.add(box.dataset.ngoaidmSelect);
      else state.ngoaidmSelected.delete(box.dataset.ngoaidmSelect);
      saveNgoaidmSession(); renderNgoaidm();
    });
    if (els.ngoaidmList) els.ngoaidmList.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-ngoaidm-preview]");
      if (btn) fillNgoaidmFormPreview(btn.dataset.ngoaidmPreview);
    });
    if (els.ngoaidmStart) els.ngoaidmStart.addEventListener("click",
      () => runNgoaidmBulk());
    if (els.ngoaidmPause) els.ngoaidmPause.addEventListener("click", () => {
      state.ngoaidmPaused = !state.ngoaidmPaused;
      els.ngoaidmPause.innerHTML =
        (state.ngoaidmPaused ? ICONS.play : ICONS.pause) +
        "<span>" + (state.ngoaidmPaused ? "Tiếp tục" : "Tạm dừng") + "</span>";
      els.ngoaidmPause.setAttribute("aria-pressed",
        state.ngoaidmPaused ? "true" : "false");
      if (els.ngoaidmProgress && state.ngoaidmRunning) {
        els.ngoaidmProgress.textContent = (state.ngoaidmPaused
          ? "Tạm dừng — " : "") + runProgressText(state.runs.ngoaidm);
      }
      schedulePanelSnapshot();
    });
    if (els.ngoaidmStop) els.ngoaidmStop.addEventListener("click", () => {
      state.ngoaidmStopped = true; state.ngoaidmPaused = false;
    });
    els.pairCheckAll.addEventListener("change", () => {
      state.selectedPairKeys = applyPairCheckAll(
        state.selectedPairKeys, state.pairFiltered,
        els.pairCheckAll.checked);
      refreshBulkPreview();
    });
    els.drugSearch.addEventListener("input", () => {
      state.pairRenderLimit = 100;
      if (els.body) els.body.scrollTop = 0;
      refreshBulkPreview();
    });
    els.tbody.addEventListener("change", (e) => {
      const box = e.target.closest("[data-pair-select]");
      if (!box) return;
      if (box.checked) state.selectedPairKeys.add(box.dataset.pairSelect);
      else state.selectedPairKeys.delete(box.dataset.pairSelect);
      refreshBulkPreview();
    });
    els.tbody.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-pair-expand]");
      if (!btn) return;
      const key = btn.dataset.pairExpand;
      state.expandedPairKey = state.expandedPairKey === key ? "" : key;
      renderPreviewTable();
    });
    els.body.addEventListener("scroll", () => {
      // Cuộn ảo từng đợt 100 dòng trên vùng cuộn duy nhất: lưới vài
      // nghìn cặp vẫn mượt, không dựng toàn bộ DOM một lúc.
      if (state.activeModule !== "drug") return;
      const wrap = els.body;
      if (wrap.scrollTop + wrap.clientHeight >= wrap.scrollHeight - 240 &&
          state.pairRenderLimit < state.pairFiltered.length) {
        state.pairRenderLimit += 100;
        renderPreviewTable();
      }
    });
    const interactionBtn = panel.querySelector("#ttt-module-interaction");
    if (interactionBtn) interactionBtn.addEventListener("click", () => {
      navigateToFeature("interaction").catch(() => {});
    });
    const staffBtn = panel.querySelector("#ttt-module-staff");
    if (staffBtn) staffBtn.addEventListener("click", () => {
      navigateToFeature("staff").catch(() => {});
    });
    const staffOpenBtn = panel.querySelector("#ttt-module-staff-open");
    if (staffOpenBtn) staffOpenBtn.addEventListener("click", () => {
      navigateToFeature("staff").catch(() => {});
    });
    const interactionOpenBtn =
      panel.querySelector("#ttt-module-interaction-open");
    if (interactionOpenBtn) interactionOpenBtn.addEventListener("click", () => {
      navigateToFeature("interaction").catch(() => {});
    });
    const yearEndBtn = panel.querySelector("#ttt-module-yearend");
    if (yearEndBtn) yearEndBtn.addEventListener("click", () => {
      navigateToFeature("yearend").catch(() => {});
    });
    const yearEndOpenBtn = panel.querySelector("#ttt-module-yearend-open");
    if (yearEndOpenBtn) yearEndOpenBtn.addEventListener("click", () => {
      navigateToFeature("yearend").catch(() => {});
    });
    els.yearEndLoad.addEventListener("click", () => {
      if (pageKind !== "yearend") {
        navigateToFeature("yearend").catch(() => {}); return;
      }
      loadYearEnd().catch(() => {});
    });
    for (const field of [els.yearEndYear, els.yearEndTailDigits,
      els.yeTypeGno, els.yeTypeGcs, els.yeTypeGct,
      els.yeGcsName, els.yeGcsStart, els.yeGcsEnd,
      els.yeGctName, els.yeGctStart, els.yeGctEnd]
      .filter(Boolean)) {
      field.addEventListener("input", () => {
        if (els.yeGcsBox && els.yeTypeGcs) els.yeGcsBox.hidden = !els.yeTypeGcs.checked;
        if (els.yeGctBox && els.yeTypeGct) els.yeGctBox.hidden = !els.yeTypeGct.checked;
        renderYearEndPreview();
      });
      field.addEventListener("change", () => {
        if (els.yeGcsBox && els.yeTypeGcs) els.yeGcsBox.hidden = !els.yeTypeGcs.checked;
        if (els.yeGctBox && els.yeTypeGct) els.yeGctBox.hidden = !els.yeTypeGct.checked;
        renderYearEndPreview();
      });
    }
    if (els.psGo) {
      els.psGo.addEventListener("click", () => {
        runPatientSearchFromPanel().catch(() => {});
      });
    }
    if (els.psQuery) {
      els.psQuery.addEventListener("input", () => {
        updatePatientSearchDetectedHint();
      });
      els.psQuery.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          runPatientSearchFromPanel().catch(() => {});
        }
      });
    }
    if (els.psActiveOnly) {
      els.psActiveOnly.addEventListener("change", () => {
        renderPatientSearchResults(state.psResults);
      });
    }
    if (els.psStop) {
      els.psStop.addEventListener("click", () => {
        state.psStopped = true;
        if (els.psStop) els.psStop.disabled = true;
      });
    }
    if (els.noticeScan) {
      els.noticeScan.addEventListener("click", () => {
        scanNoticesFromPanel().catch(() => {});
      });
    }
    if (els.noticeExpireBtn) {
      els.noticeExpireBtn.addEventListener("click", () => {
        expireAllNoticesFromPanel().catch(() => {});
      });
    }
    if (els.noticePublish) {
      els.noticePublish.addEventListener("click", () => {
        publishNoticeFromPanel().catch(() => {});
      });
    }
    els.yearEndSearch.addEventListener("input", () => {
      renderYearEndUnits();
    });
    els.yearEndRouteBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        state.yearEndRoute = Number(btn.dataset.yearendRoute) || 0;
        renderYearEndUnits();
      });
    });
    els.yearEndCheckAll.addEventListener("change", () => {
      state.yearEndSelected = applyYearEndCheckAll(
        state.yearEndSelected, state.yearEndFiltered,
        els.yearEndCheckAll.checked);
      renderYearEndUnits();
    });
    els.yearEndUnits.addEventListener("change", (e) => {
      const box = e.target.closest("[data-yearend-unit]");
      if (!box) return;
      if (box.checked) state.yearEndSelected.add(box.dataset.yearendUnit);
      else state.yearEndSelected.delete(box.dataset.yearendUnit);
      renderYearEndUnits();
    });
    els.yearEndNext.addEventListener("click", () => setYearEndStep(2));
    els.yearEndBack.addEventListener("click", () => setYearEndStep(1));
    els.yearEndDone.addEventListener("click", () => setYearEndStep(1));
    els.yearEndRetry.addEventListener("click", () => {
      // Chạy lại phần lỗi: chỉ giữ đơn vị lỗi của đợt vừa xong, về
      // bước Xem trước; API/quy trình chạy giữ nguyên runYearEndBulk.
      if (!state.yearEndFailedUnits.length) return;
      state.yearEndSelected = new Set(state.yearEndFailedUnits);
      renderYearEndUnits();
      setYearEndStep(2);
    });
    els.yearEndStart.addEventListener("click", () => {
      runYearEndFromPanel().catch(() => {});
    });
    els.yearEndPause.addEventListener("click", () => {
      if (!state.yearEndRunning) return;
      state.yearEndPaused = !state.yearEndPaused;
      updateYearEndRunButtons();
    });
    els.yearEndStop.addEventListener("click", () => {
      if (!state.yearEndRunning) return;
      state.yearEndStopped = true;
      state.yearEndPaused = false;
      updateYearEndRunButtons();
    });
    if (els.interactionReload) {
      els.interactionReload.addEventListener("click", () => {
        if (pageKind === "interaction") window.location.reload();
        else navigateToFeature("interaction").catch(() => {});
      });
    }
    setDrugFunction(state.drugFunction);
    if (els.staffUnitSelect) {
      els.staffUnitSelect.addEventListener("change", () => {
        if (els.staffSwitchUnit) {
          els.staffSwitchUnit.disabled = !els.staffUnitSelect.value;
        }
        schedulePanelSnapshot();
      });
    }
    if (els.staffSwitchUnit) {
      els.staffSwitchUnit.addEventListener("click", () => {
        switchStaffUnit().catch(() => {});
      });
    }
    if (els.staffPwToggle && els.staffCustomPw) {
      els.staffPwToggle.addEventListener("click", () => {
        const show = els.staffCustomPw.type === "password";
        els.staffCustomPw.type = show ? "text" : "password";
        els.staffPwToggle.textContent = show ? "Ẩn" : "Hiện";
        schedulePanelSnapshot();
      });
    }
    els.staffLoad.addEventListener("click", () => {
      if (pageKind !== "staff") {
        navigateToFeature("staff").catch(() => {}); return;
      }
      loadStaffList({ manual: true })
        .catch((err) => setStaffMessage(
          err && err.message ? err.message : String(err), true));
    });
    panel.querySelector("#ttt-task-copy").addEventListener("click", (e) => {
      const lines = ["His L3 - VDH Tool 0.79 — tổng kết đợt chạy",
        els.taskStaffMeta.textContent, els.taskDrugMeta.textContent,
        els.taskYearEndMeta.textContent].concat(state.taskHistory);
      copyDiagnosticsText(lines.join("\n"), e.currentTarget).catch(() => {});
    });
    panel.querySelectorAll("[data-export-errors]").forEach((btn) => {
      btn.addEventListener("click", () =>
        exportRunErrors(btn.getAttribute("data-export-errors")));
    });
    els.drugFormCopy.addEventListener("click", () =>
      copyDrugFormDiagnostics().catch(() => {}));
    els.apiCaptureCopy.addEventListener("click", () =>
      copyApiCaptureDiagnostics().catch(() => {}));
    renderApiCaptureDiagnostics();
    renderYearEndUnits();
    setActiveModule(state.activeModule);
    setYearEndStep(1);
    setupStaffDropdown();
    els.staffActive.addEventListener("change", applyStaffFilter);
    els.staffTbody.addEventListener("change", (e) => {
      const box = e.target.closest("[data-staff-select]");
      if (!box) return;
      if (box.checked) state.staffSelectedKeys.add(box.dataset.staffSelect);
      else state.staffSelectedKeys.delete(box.dataset.staffSelect);
      updateStaffSelectionUi();
      refreshResetPreview(); saveNavState();
    });
    els.staffCheckAll.addEventListener("change", () => {
      if (els.staffCheckAll.checked) {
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
    const railVersion = els.panel.querySelector("#ttt-rail-version");
    if (!result || result.status !== "update") {
      if (railVersion) {
        railVersion.textContent = "0.79";
        railVersion.title = "His L3 - VDH Tool 0.79";
      }
      els.updateBox.hidden = true;
      els.updateDetails.hidden = true;
      els.updateToggle.setAttribute("aria-expanded", "false");
      return;
    }
    els.updateBox.hidden = false;
    if (railVersion) {
      railVersion.textContent = "0.69 •";
      railVersion.title = "Có phiên bản mới " + result.latestVersion;
    }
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
    renderChrome();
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
    els.run.innerHTML = (state.running
      ? '<span class="ttt-spinner" aria-hidden="true"></span>' : ICONS.refresh);
    els.run.title = state.loadDone ? "Lấy DM ✓ — bấm để lấy lại" : "Lấy DM";
    els.run.setAttribute("aria-label", state.loadDone
      ? "Lấy DM ✓ thành công, bấm để lấy lại danh mục" : "Lấy DM");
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
    els.pause.hidden = !(state.running || state.bulkRunning);
    els.pause.setAttribute("aria-pressed", state.paused ? "true" : "false");
    renderChrome();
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
    if (pageKind === "other") {
      refreshUnitName(12).then((name) => {
        if (!name && els.unit) els.unit.textContent = "Chưa đọc được tên đơn vị";
      }).catch(() => {});
      renderYearEndUnits();
      renderApiCaptureDiagnostics();
      return;
    }
    if (pageKind === "yearend") {
      if (state.panelVisible && !state.yearEndLoaded) {
        return loadYearEnd();
      }
      return false;
    }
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
      const expanded = state.expandedPairKey === key;
      const detailId = "ttt-pair-detail-" +
        key.replace(/[^a-zA-Z0-9_-]/g, "_");
      return '<div class="ttt-pair-row" role="listitem">' +
        '<div class="ttt-pair-main">' +
        '<input type="checkbox" data-pair-select="' + esc(key) + '"' +
          (state.selectedPairKeys.has(key) ? " checked" : "") +
          (state.bulkRunning ? " disabled" : "") +
          ' aria-label="Check cặp BYT ' + esc(r.sttByt) + " " +
          esc(r.tenThuoc1) + " và " + esc(r.tenThuoc2) + '">' +
        '<span class="ttt-badge ' +
          (conditional ? "ttt-badge-yellow" : "ttt-badge-red") +
          '" title="' + esc(r.muc) + '">' +
          (conditional ? "CĐK" : "CCĐ") + "</span>" +
        '<div class="ttt-pair-text">' +
          '<div class="ttt-pair-names">' + esc(r.tenThuoc1) + " ↔ " +
            esc(r.tenThuoc2) + "</div>" +
          '<div class="ttt-pair-meta">Mã VT ' + esc(r.maVt1) + " ↔ " +
            esc(r.maVt2) + " · BYT " + esc(r.sttByt) + "</div>" +
        "</div>" +
        '<button type="button" class="ttt-pair-expand" data-pair-expand="' +
          esc(key) + '" aria-expanded="' + (expanded ? "true" : "false") +
          '" aria-controls="' + detailId + '" aria-label="Chi tiết cặp BYT ' +
          esc(r.sttByt) + '" title="Chi tiết cặp">' + ICONS.chevron +
          "</button>" +
        "</div>" +
        (expanded
          ? '<div class="ttt-pair-detail" id="' + detailId + '">' +
            "<div><b>Mức:</b> " + esc(r.muc) + " · BYT " + esc(r.sttByt) + "</div>" +
            "<div><b>Hoạt chất:</b> " + esc(r.hoatChat1) + " ↔ " +
              esc(r.hoatChat2) + "</div>" +
            ((r.loaiThuoc1 || r.loaiThuoc2)
              ? "<div><b>Loại thuốc:</b> " + esc(r.loaiThuoc1 || "—") +
                " ↔ " + esc(r.loaiThuoc2 || "—") + "</div>" : "") +
            (r.coChe ? "<div><b>Cơ chế:</b> " + esc(r.coChe) + "</div>" : "") +
            (r.hauQua ? "<div><b>Hậu quả:</b> " + esc(r.hauQua) + "</div>" : "") +
            (r.xuTri ? "<div><b>Xử trí:</b> " + esc(r.xuTri) + "</div>" : "") +
            (r.tacDung ? "<div><b>Tác dụng sẽ ghi:</b> " +
              esc(r.tacDung) + "</div>" : "") +
            "</div>"
          : "") +
        "</div>";
    }).join("") ||
      '<div class="ttt-empty">Không có cặp nào khớp từ khóa. Xóa từ khóa để hiện lại tất cả cặp.</div>';
    const chosenCount = selectedGroupRows().length;
    els.pageInfo.textContent =
      "Đã chọn " + chosenCount.toLocaleString("vi-VN") + "/" +
      state.pairRows.length.toLocaleString("vi-VN") + " cặp · đang hiện " +
      rows.length.toLocaleString("vi-VN") + "/" +
      state.pairFiltered.length.toLocaleString("vi-VN") + " cặp";
    updatePairCheckAll();
    renderChrome();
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
    renderChrome();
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
    startRun("interaction", totalAll);
    updateRun("interaction",
      { success: baseSuccess, failed: baseFailed });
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
        updateRun("interaction", { success: baseSuccess + ok,
          failed: baseFailed + (failed || 0),
          current: row.tenThuoc1 + " ↔ " + row.tenThuoc2 });
        state.addSucceededKeys.add(pairRowKey(row));
        recordRollbackItem("interaction", {
          key: "interaction-" + pairRowKey(row),
          label: "BYT " + row.sttByt + ": " + row.tenThuoc1 +
            " (mã VT " + row.maVt1 + ") ↔ " + row.tenThuoc2 +
            " (mã VT " + row.maVt2 + ")" });
        state.addSuccess = baseSuccess + ok;
        state.addFailed = baseFailed + (failed || 0);
        state.addTotal = totalAll;
        state.drugPhase = "adding";
        await syncQueueAfter(row, ok, failed || 0);
        await setWorkflow("add");
      },
      onError: async (row, message, ok, total, failed, fatal) => {
        recordRunError("interaction", {
          item: "BYT " + row.sttByt,
          code: row.maVt1 + " ↔ " + row.maVt2,
          name: row.tenThuoc1 + " ↔ " + row.tenThuoc2,
          reason: message,
          detail: (row.hoatChat1 || "") + " ↔ " + (row.hoatChat2 || "") +
            (fatal ? " · Đã dừng cả đợt" : "") });
        updateRun("interaction", { success: baseSuccess + ok,
          failed: baseFailed + (failed || 1) });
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
    if (result.stopped) {
      const doneKeys = new Set([...state.addSucceededKeys,
        ...state.addFailedKeys]);
      rows.filter((r) => !doneKeys.has(pairRowKey(r)))
        .forEach((row) => recordRunError("interaction", {
          item: "BYT " + row.sttByt,
          code: row.maVt1 + " ↔ " + row.maVt2,
          name: row.tenThuoc1 + " ↔ " + row.tenThuoc2,
          reason: "Chưa chạy do dừng đợt" }));
    }
    finishRun("interaction", { success: baseSuccess + result.ok,
      failed: baseFailed + (result.failed || 0),
      stopped: !!result.stopped, current: "" });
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
    pushTaskHistory("Dược: thành công " + state.addSuccess + ", lỗi " +
      state.addFailed + "/" + state.addTotal + " cặp.");
  }

  // ---------- Nhân viên: load danh sách và reset mật khẩu ----------
  function setStaffMessage(text, isError) {
    if (!els.staffMessage) return;
    els.staffMessage.textContent = text || "";
    els.staffMessage.className = "ttt-message" + (isError ? " ttt-error" : "");
  }


  // Bắt API trong drawer (tab Bắt API). Hook MAIN
  // world tự bắt nền mọi request cùng origin khi thao tác Nhân viên/
  // Dược; mỗi capture mới tự cập nhật khung, không cần bấm nút riêng.
  function renderApiCaptureDiagnostics() {
    const query = normText(state.apiFilter || "");
    const endpointOf = (c) => {
      try { return new URL(c.url, window.location.href).pathname; }
      catch (_) { return String(c.url || ""); }
    };
    const filtered = (state.gridCaptures || []).filter((c) => {
      if (!query) return true;
      return normText([c.method || "GET", c.status || "",
        endpointOf(c)].join(" ")).includes(query);
    });
    state.apiDiagnosticsText = apiCaptureDiagnosticsText(filtered);
    if (!els.apiCaptureDiagnostics) return;
    els.apiCaptureDiagnostics.textContent = state.apiDiagnosticsText;
    if (els.apiCaptureFrame) els.apiCaptureFrame.hidden = false;
    if (els.apiCount) {
      const errs = filtered.filter((c) =>
        !c.status || c.status >= 400).length;
      els.apiCount.textContent = filtered.length + "/" +
        (state.gridCaptures || []).length + " request" +
        (errs ? " · " + errs + " lỗi" : "");
    }
    if (els.apiList) {
      els.apiList.innerHTML = filtered.slice(-12).reverse().map((c) => {
        const status = c.status || 0;
        const ok = status >= 200 && status < 400;
        return '<div class="ttt-api-row"><span class="ttt-api-status ' +
          (ok ? "ttt-api-status-ok" : "ttt-api-status-err") + '">' +
          esc(status || "ERR") + '</span><span>' +
          esc(c.method || "GET") + '</span><span class="ttt-api-endpoint">' +
          esc(endpointOf(c)) + "</span></div>";
      }).join("") ||
        '<div class="ttt-empty">Chưa có request nào khớp. Thao tác trên HIS, request tự hiện tại đây.</div>';
    }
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
      // Clipboard ở trang sidepanel (có focus), content chỉ gửi text.
      await chrome.runtime.sendMessage(
        { type: SIDEPANEL_COPY_TYPE, text });
      copied = true;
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
    els.staffLoad.innerHTML =
      '<span class="ttt-spinner" aria-hidden="true"></span>';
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
      els.staffLoad.innerHTML = ICONS.refresh;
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
    renderChrome();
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
    renderChrome();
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
      response = (await auditFetch("staff",
        "API reset_matkhau", new URL(path, window.location.href).href,
        { method: "GET", credentials: "include" })).response;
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
  function renderStaffUnitSelect() {
    if (!els.staffUnitSelect) return;
    const prev = els.staffUnitSelect.value;
    const units = paramAllUnits();
    els.staffUnitSelect.innerHTML =
      '<option value="">-- Chuyển đơn vị (' + units.length + ' ĐV) --</option>' +
      units.map((u) => '<option value="' + esc(u.ma) + '">' +
        esc(u.ma + " — " + u.ten) + "</option>").join("");
    if (prev && units.some((u) => u.ma === prev)) {
      els.staffUnitSelect.value = prev;
    }
    if (els.staffSwitchUnit) {
      els.staffSwitchUnit.disabled = !els.staffUnitSelect.value;
    }
    schedulePanelSnapshot();
  }
  async function switchStaffUnit() {
    const ma = els.staffUnitSelect ? els.staffUnitSelect.value.trim() : "";
    if (!ma || state.staffRunning) return;
    if (els.staffSwitchUnit) els.staffSwitchUnit.disabled = true;
    setStaffMessage("Đang chuyển sang đơn vị " + ma + "…");
    try {
      await switchYearEndUnit(paramAuditFetch, window.location.origin, ma);
      setStaffMessage("Đã chuyển đơn vị " + ma + ", đang tải lại DM - Nhân viên…");
      saveNavState();
      window.location.href = routeUrl(window.location.origin, "staff");
    } catch (e) {
      setStaffMessage("Chuyển đơn vị lỗi: " +
        (e && e.message ? e.message : String(e)), true);
      if (els.staffSwitchUnit) els.staffSwitchUnit.disabled = false;
    }
  }
  async function changeStaffPasswordAfterReset(employee, customPw) {
    const body = staffChangePasswordBody(employee.username, customPw);
    const logged = await auditFetch("staff",
      "API POST /web_his/doimatkhauthanhvien",
      new URL("/web_his/doimatkhauthanhvien", window.location.href).href,
      {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type":
          "application/x-www-form-urlencoded; charset=UTF-8" },
        body,
      });
    if (!logged.response.ok) {
      throw Object.assign(
        new Error("Reset xong nhưng đổi mật khẩu mới trả HTTP " +
          logged.response.status), { skip: true });
    }
    const resp = String(logged.text || "").trim();
    if (resp !== "0") {
      throw Object.assign(
        new Error("Reset xong nhưng đổi mật khẩu mới không thành công " +
          "(HIS trả \"" + resp.slice(0, 40) + "\")"), { skip: true });
    }
    return true;
  }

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
    const customPw = els.staffCustomPw ? els.staffCustomPw.value : "";
    if (customPw) {
      const pwCheck = validateStaffCustomPassword(customPw);
      if (!pwCheck.ok) {
        setStaffMessage("Mật khẩu mới chưa đạt quy định HIS: " +
          pwCheck.errors.join(", ") + ".", true);
        return;
      }
    }
    const plan = planReset(rows);
    const scope = (customPw
      ? "Reset và ĐẶT MẬT KHẨU TÙY CHỈNH cho "
      : "Reset mật khẩu cho ") + rows.length +
      " nhân viên đã chọn tại " + (state.unitName || "đơn vị") + "?" +
      (plan.admins.length ? " CẢNH BÁO: có " + plan.admins.length +
        " tài khoản quản trị: " +
        plan.admins.map((e) => e.name + " (" + e.username + ")").join(", ") + "." : "") +
      (plan.inactive.length ? " Trong đó " + plan.inactive.length +
        " người không active." : "") +
      (customPw
        ? " Addon sẽ reset về mặc định rồi đổi ngay sang mật khẩu bạn đã nhập (không lưu mật khẩu)."
        : " Mật khẩu sau reset do HIS quy định, addon không biết/không lưu.");
    if (!window.confirm(scope)) {
      setStaffMessage("Đã hủy, chưa reset người nào.");
      return;
    }
    state.staffRunning = true;
    state.staffCancel = false;
    state.staffFailed = 0;
    startRun("staff", rows.length);
    state.staffTaskText = runProgressText(state.runs.staff);
    renderChrome();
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
            state.staffFailed++;
            recordRunError("staff", { item: employee.username,
              code: employee.username, name: employee.name,
              reason: "HIS không báo kết quả, kiểm tra tài khoản này trước khi reset tiếp" });
            updateRun("staff", { success: ok, failed: state.staffFailed });
            staffLogLine(staffResetErrorLogLine(employee,
              "HIS không báo kết quả, kiểm tra tài khoản này trước khi reset tiếp", false));
            staffStopBatch = true;
            break;
          }
          if (customPw) {
            await changeStaffPasswordAfterReset(employee, customPw);
          }
          ok++;
          recordRollbackItem("staff", {
            key: "staff-" + (employee.id || employee.username || ok),
            label: "[" + (employee.username || "") + "] [" +
              (employee.name || "") + "] " +
              (customPw ? "Đặt mật khẩu mới" : "Reset mật khẩu") });
          updateRun("staff", { success: ok, failed: state.staffFailed,
            current: employee.username + " — " + employee.name });
          state.staffSelectedKeys.delete(employee.key);
          if (customPw) {
            staffLogLine("[" + (employee.username || "") + "] [" +
              (employee.name || "") + "] Đặt mật khẩu mới thành công");
          } else {
            staffLogLine(staffResetSuccessLogLine(employee));
          }
        } catch (e) {
          const msg = e && e.message ? e.message : String(e);
          if (e && e.skip) {
            state.staffFailed++;
            recordRunError("staff", { item: employee.username,
              code: employee.username, name: employee.name,
              reason: msg, detail: "Bỏ qua người này" });
            updateRun("staff", { success: ok, failed: state.staffFailed });
            staffLogLine(staffResetErrorLogLine(employee, msg, true));
            continue;
          }
          state.staffFailed++;
          recordRunError("staff", { item: employee.username,
            code: employee.username, name: employee.name, reason: msg,
            detail: "Đã dừng đợt" });
          updateRun("staff", { success: ok, failed: state.staffFailed });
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
      rows.slice(ok + state.staffFailed).forEach((employee) =>
        recordRunError("staff", { item: employee.username,
          code: employee.username, name: employee.name,
          reason: "Chưa chạy do dừng đợt" }));
      finishRun("staff", { success: ok, failed: state.staffFailed,
        stopped: state.staffCancel ||
          ok + state.staffFailed < rows.length, current: "" });
      state.staffTaskText = runProgressText(state.runs.staff);
      pushTaskHistory("Nhân viên: reset xong " + ok + "/" + rows.length +
        " người, lỗi/bỏ qua " + state.staffFailed + ".");
      setStaffMessage(runProgressText(state.runs.staff) +
        ". Xem nhật ký từng người trong Nhiệm vụ, xuất file lỗi nếu có.");
    } finally {
      state.staffRunning = false;
      els.staffStop.hidden = true;
      els.staffLoad.disabled = false;
      renderStaffTable();
      refreshResetPreview();
    }
  }

  // ---------- Cuối năm: Tạo quyển số giấy nghỉ ốm hàng loạt ----------
  // API thật từ HAR (API-QUYEN-GIAY-NGHI-OM.md +
  // API-THIET-LAP-DON-VI.md): thaydoidonvi, ds_quyenbienlai_
  // giaynghiom_all, capnhat/themquyenbienlai_giaynghiom,
  // danhsachthamsodonvi, suathamsodonvi. Chạy ngầm API, không thao
  // tác form HIS. Mọi request addon gọi đều ghi
  // vào ngăn Bắt API trong drawer (endpoint/method/trường/số dòng, che
  // giá trị query) như Nhân viên/Dược.
  function yearEndFetch(url) {
    const controller = typeof AbortController !== "undefined"
      ? new AbortController() : null;
    const timer = controller
      ? setTimeout(() => controller.abort(), 15000) : null;
    return fetch(url, {
      method: "GET", credentials: "include",
      headers: { "X-Requested-With": "XMLHttpRequest" },
      signal: controller ? controller.signal : undefined,
    }).then(async (response) => {
      if (timer) clearTimeout(timer);
      const text = await response.text();
      addAudit({ feature: state.auditFeatureOverride || "yearend",
        kind: state.auditFeatureOverride === "rollback"
          ? "rollback" : "request",
        label: "API Cuối năm " + String(url).split("?")[0],
        method: "GET", url: String(url), status: response.status,
        ok: response.ok, responseBody: text.slice(0, 1000) });
      state.gridCaptures.push({
        url, method: "GET", body: "", contentType: "",
        status: response.status, responseText: text.slice(0, 4000000),
        at: Date.now(),
      });
      if (state.gridCaptures.length > 40) state.gridCaptures.shift();
      renderApiCaptureDiagnostics();
      return {
        ok: response.ok, status: response.status,
        text: async () => text,
      };
    }).catch((e) => {
      if (timer) clearTimeout(timer);
      const timedOut = e && e.name === "AbortError";
      addAudit({ feature: state.auditFeatureOverride || "yearend",
        kind: state.auditFeatureOverride === "rollback"
          ? "rollback" : "request",
        label: "API Cuối năm lỗi " + String(url).split("?")[0],
        method: "GET", url: String(url), status: 0, ok: false,
        detail: timedOut ? "Timeout 15 giây"
          : (e && e.message ? e.message : String(e)) });
      state.gridCaptures.push({
        url, method: "GET", body: "", contentType: "",
        status: 0, responseText: timedOut
          ? "TIMEOUT quá 15 giây không phản hồi"
          : "Lỗi gọi API: " + (e && e.message ? e.message : String(e)),
        at: Date.now(),
      });
      if (state.gridCaptures.length > 40) state.gridCaptures.shift();
      renderApiCaptureDiagnostics();
      throw new Error(timedOut
        ? "quá 15 giây không phản hồi (timeout)"
        : (e && e.message ? e.message : String(e)));
    });
  }
  function setYearEndMessage(text, isError) {
    if (!els.yearEndMessage) return;
    els.yearEndMessage.textContent = text || "";
    els.yearEndMessage.className = "ttt-message" +
      (isError ? " ttt-error" : "");
  }
  function yearEndLogLine(text, meta) {
    const isError = (meta && meta.kind === "error") ||
      /^\[\d+\] \[.*\] — Lỗi:/.test(String(text || ""));
    if (els.yearEndLog) {
      const line = document.createElement("div");
      if (isError) line.className = "ttt-log-error";
      line.textContent = text;
      els.yearEndLog.appendChild(line);
    }
    // 0.61: lỗi giữ riêng ngay dưới thanh tiến trình, không bị
    // nhật ký từng bước cuộn mất/ghi đè suốt đợt chạy.
    if (isError && els.yearEndErrors) {
      const err = document.createElement("div");
      err.className = "ttt-yearend-error-line";
      err.textContent = text;
      els.yearEndErrors.appendChild(err);
    }
  }
  function yearEndUnits() {
    const stat = typeof YEAR_END_UNITS !== "undefined" &&
      Array.isArray(YEAR_END_UNITS) ? YEAR_END_UNITS
      : (Array.isArray(globalThis.YEAR_END_UNITS)
        ? globalThis.YEAR_END_UNITS : []);
    if (typeof mergeLiveAndStaticUnits === "function") {
      return mergeLiveAndStaticUnits(state.paramUnits, stat,
        { excludeProvincial: true });
    }
    return stat;
  }
  function yearEndTemplateInput() {
    // 0.79: Số chữ số phần đuôi chọn 5 hoặc 6, mặc định 6.
    // 5 -> 1–99999, 6 -> 1–999999; bắt đầu/hiện tại cố định 1.
    const digits = els.yearEndTailDigits &&
      els.yearEndTailDigits.value === "5" ? "5" : "6";
    return {
      targetYear: els.yearEndYear ? els.yearEndYear.value : "",
      soChuSoSau: digits, soBatDau: "1",
      soKetThuc: digits === "5" ? "99999" : "999999",
      soHienTai: "1",
    };
  }
  // Danh sách 103 đơn vị: khung chỉ hiện đúng 5 hàng, thanh cuộn
  // riêng trong khung (panel.css); check lẻ từng đơn vị,
  // Check all theo tập đang hiện (indeterminate khi chọn một phần),
  // hiện đã chọn x/103.
  function renderYearEndUnits() {
    if (!els.yearEndUnits) return;
    const units = yearEndUnits();
    state.yearEndFiltered = filterYearEndUnits(
      units, els.yearEndSearch ? els.yearEndSearch.value : "",
      state.yearEndRoute);
    const routeCount = (r) => units.filter(
      (u) => Number(u.tuyen_bv) === r).length;
    els.yearEndRouteBtns.forEach((btn) => {
      const r = Number(btn.dataset.yearendRoute) || 0;
      btn.textContent = (r ? "Tuyến " + r : "Tất cả") + " (" +
        (r ? routeCount(r) : units.length) + ")";
      btn.classList.toggle("ttt-route-active",
        r === state.yearEndRoute);
      btn.setAttribute("aria-pressed",
        r === state.yearEndRoute ? "true" : "false");
    });
    els.yearEndUnits.innerHTML = state.yearEndFiltered.map((u) =>
      '<label class="ttt-yearend-unit" title="' +
        esc(u.ma) + " — " + esc(u.ten) + '">' +
        '<input type="checkbox" data-yearend-unit="' + esc(u.ma) + '"' +
          (state.yearEndSelected.has(u.ma) ? " checked" : "") +
          (state.yearEndRunning ? " disabled" : "") +
          ' aria-label="Chọn đơn vị ' + esc(u.ma) + " " + esc(u.ten) + '">' +
        "<span><strong>" + esc(u.ma) + "</strong> — " + esc(u.ten) +
        "</span></label>").join("") ||
      '<div class="ttt-yearend-empty">Không có đơn vị khớp từ khóa.</div>';
    const checkState = yearEndCheckAllState(
      state.yearEndSelected, state.yearEndFiltered);
    els.yearEndCheckAll.checked = checkState.checked;
    els.yearEndCheckAll.indeterminate = checkState.indeterminate;
    els.yearEndCheckAll.disabled = state.yearEndRunning ||
      !state.yearEndFiltered.length;
    els.yearEndSelectedInfo.textContent = "Đã chọn " +
      state.yearEndSelected.size + "/" + units.length +
      " · Đang hiện " + state.yearEndFiltered.length +
      (state.yearEndRoute ? " (Tuyến " + state.yearEndRoute + ")" : "");
    renderYearEndPreview();
    renderChrome();
  }
  function yearEndBookTypesInput() {
    return {
      gno: !els.yeTypeGno || els.yeTypeGno.checked,
      gcs: Boolean(els.yeTypeGcs && els.yeTypeGcs.checked),
      gct: Boolean(els.yeTypeGct && els.yeTypeGct.checked),
    };
  }
  function yearEndGcsConfigInput() {
    return {
      tenQuyen: els.yeGcsName ? els.yeGcsName.value.trim() : "GiayChungSinh{nam}",
      soBatDau: els.yeGcsStart ? els.yeGcsStart.value.trim() : "0000001",
      soKetThuc: els.yeGcsEnd ? els.yeGcsEnd.value.trim() : "0099999",
      soHienTai: els.yeGcsStart ? els.yeGcsStart.value.trim() : "0000001",
      suspendOld: true,
    };
  }
  function yearEndGctConfigInput() {
    return {
      tenQuyen: els.yeGctName ? els.yeGctName.value.trim() : "BaoTu{nam}",
      soBatDau: els.yeGctStart ? els.yeGctStart.value.trim() : "0000001",
      soKetThuc: els.yeGctEnd ? els.yeGctEnd.value.trim() : "0099999",
      soHienTai: els.yeGctStart ? els.yeGctStart.value.trim() : "0000001",
      suspendOld: true,
    };
  }
  // Xem trước: mẫu quyển + ví dụ áp cho đơn vị đã chọn đầu tiên (chưa
  // chọn thì ví dụ mã mẫu ghi rõ), ô nhập sai báo rõ từng ô.
  function renderYearEndPreview() {
    if (!els.yearEndPreview) return null;
    const units = yearEndUnits();
    const selected = selectedYearEndUnits(units, state.yearEndSelected);
    const validation = validateYearEndTemplate(yearEndTemplateInput());
    const bookTypes = yearEndBookTypesInput();
    const pickedLabels = [
      bookTypes.gno ? "GNO" : "",
      bookTypes.gcs ? "GCS" : "",
      bookTypes.gct ? "GCT" : "",
    ].filter(Boolean);
    const lines = [];
    if (!pickedLabels.length) {
      if (els.yearEndAuto) els.yearEndAuto.textContent = "";
      lines.push("Chưa chạy được: hãy tích chọn ít nhất 1 loại quyển (GNO, GCS hoặc GCT).");
    } else if (!validation.ok) {
      if (els.yearEndAuto) els.yearEndAuto.textContent = "";
      lines.push("Chưa chạy được:");
      for (const e of validation.errors) lines.push("- " + e.message);
    } else {
      const t = validation.value;
      const example = selected[0] || null;
      const exampleMa = example ? example.ma : state.yearEndOriginUnit;
      const applied = applyYearEndTemplate(t, exampleMa, t.targetYear);
      const autoParts = [];
      if (bookTypes.gno) {
        autoParts.push("Quyển " + applied.tenQuyen + " — Ký hiệu " + applied.kyHieu);
      }
      if (bookTypes.gcs) {
        const gcsCfg = yearEndGcsConfigInput();
        const gcsName = (gcsCfg.tenQuyen || "GiayChungSinh{nam}")
          .replace(/\{nam\}/gi, t.targetYear).replace(/\{ma\}/gi, exampleMa || "[mã]");
        autoParts.push("GCS: " + gcsName + " (" + yePad7(gcsCfg.soBatDau) + "–" + yePad7(gcsCfg.soKetThuc) + ")");
      }
      if (bookTypes.gct) {
        const gctCfg = yearEndGctConfigInput();
        const gctName = (gctCfg.tenQuyen || "BaoTu{nam}")
          .replace(/\{nam\}/gi, t.targetYear).replace(/\{ma\}/gi, exampleMa || "[mã]");
        autoParts.push("GCT: " + gctName + " (" + yePad7(gctCfg.soBatDau) + "–" + yePad7(gctCfg.soKetThuc) + ")");
      }
      if (els.yearEndAuto) {
        els.yearEndAuto.textContent = autoParts.join(" · ");
      }
      lines.push("Sẽ chạy [" + pickedLabels.join(" + ") + "] cho " +
        selected.length + "/" + units.length + " đơn vị, năm đích " + t.targetYear + ".");
      if (bookTypes.gno) {
        lines.push((example
          ? "Ví dụ " + example.ma + " — " + example.ten + ": "
          : "Ví dụ đơn vị gốc " + (exampleMa || "(chưa đọc được)") + ": ") +
          applied.tenQuyen + " · " + applied.kyHieu + " · " +
          applied.soChuSoSau + " chữ số đuôi · " + applied.soBatDau +
          "–" + applied.soKetThuc + " · tham số 86237/869994 = " +
          yearEndParamValue(exampleMa, t.targetYear) + ".");
      }
      if (bookTypes.gcs) {
        const gcsCfg = yearEndGcsConfigInput();
        lines.push("GCS: " + (gcsCfg.tenQuyen || "GiayChungSinh{nam}").replace(/\{nam\}/gi, t.targetYear) +
          " · " + yePad7(gcsCfg.soBatDau) + "–" + yePad7(gcsCfg.soKetThuc) + " (tự tạm ngưng quyển cũ nếu chưa khóa).");
      }
      if (bookTypes.gct) {
        const gctCfg = yearEndGctConfigInput();
        lines.push("GCT: " + (gctCfg.tenQuyen || "BaoTu{nam}").replace(/\{nam\}/gi, t.targetYear) +
          " · " + yePad7(gctCfg.soBatDau) + "–" + yePad7(gctCfg.soKetThuc) + " (tự tạm ngưng quyển cũ).");
      }
      if (!state.yearEndLoaded) {
        lines.push("Chưa đọc được đơn vị gốc: chưa chạy được, " +
          "bấm Tải lại sau khi Thiết lập sang đơn vị đã có quyển.");
      } else {
        lines.push("Đơn vị gốc " + state.yearEndOriginUnit +
          " sẽ được khôi phục sau khi chạy.");
      }
    }
    els.yearEndPreview.textContent = lines.join("\n");
    els.yearEndStart.disabled = !pickedLabels.length || !validation.ok || !selected.length ||
      !state.yearEndLoaded || state.yearEndRunning ||
      state.yearEndLoading;
    els.yearEndStart.innerHTML = ICONS.book +
      "<span>Tạo " + (pickedLabels.join("-") || "quyển") +
      (selected.length ? " (" + selected.length + " ĐV)" : "") +
      "</span>";
    return validation;
  }
  function updateYearEndRunButtons() {
    if (!els.yearEndPause || !els.yearEndStop) return;
    els.yearEndPause.hidden = !state.yearEndRunning;
    els.yearEndStop.hidden = !state.yearEndRunning;
    els.yearEndPause.innerHTML = (state.yearEndPaused
      ? ICONS.play : ICONS.pause) + "<span>" +
      (state.yearEndPaused ? "Tiếp tục" : "Tạm dừng") + "</span>";
    els.yearEndPause.setAttribute("aria-pressed",
      state.yearEndPaused ? "true" : "false");
    els.yearEndPause.disabled = state.yearEndStopped;
    els.yearEndStop.disabled = state.yearEndStopped;
    els.yearEndStop.innerHTML = ICONS.stop + "<span>" +
      (state.yearEndStopped ? "Đang dừng…" : "Dừng") + "</span>";
    if (els.yearEndDone) {
      els.yearEndDone.hidden = state.yearEndStep !== 3 ||
        state.yearEndRunning;
    }
    if (els.yearEndRetry) {
      els.yearEndRetry.hidden = state.yearEndStep !== 3 ||
        state.yearEndRunning || !state.yearEndFailedUnits.length;
    }
    renderChrome();
  }
  // Đọc đơn vị gốc từ DVTT danh sách quyển của phiên hiện tại. Không
  // đọc được thì báo rõ và chặn chạy: không đổi đơn vị mù vì không
  // biết đường khôi phục sau hàng loạt.
  async function loadYearEnd() {
    if (state.yearEndLoading ||
        state.yearEndRunning) return false;
    state.yearEndLoading = true;
    els.yearEndStart.disabled = true;
    els.yearEndLoad.disabled = true;
    els.yearEndLoad.innerHTML =
      '<span class="ttt-spinner" aria-hidden="true"></span>';
    setYearEndMessage("Đang tự tải danh sách quyển của đơn vị gốc…");
    try {
      const books = await Promise.race([
        loadYearEndBooks(yearEndFetch, window.location.origin),
        sleep(20000).then(() => { throw new Error(
          "Tải danh sách quyển đơn vị gốc quá 20 giây không xong " +
          "(timeout). Bấm Tải lại; nếu vẫn lỗi, chụp khung Bắt API."); }),
      ]);
      const originUnit = yearEndUnitCode(books);
      const dvtts = Array.from(new Set(
        books.map((b) => b.dvtt).filter(Boolean)));
      if (!originUnit || dvtts.length > 1) {
        state.yearEndLoaded = false;
        state.yearEndOriginUnit = "";
        state.yearEndBooks = books;
        setYearEndMessage("Chưa đọc được đơn vị gốc từ DVTT danh sách " +
          "quyển của phiên hiện tại nên chưa chạy hàng loạt (không " +
          "đổi đơn vị mù vì không biết đường khôi phục). Hãy Thiết " +
          "lập sang một đơn vị đã có quyển, bấm Tải lại rồi chạy.",
          true);
        renderYearEndUnits();
        return false;
      }
      state.yearEndBooks = books;
      state.yearEndOriginUnit = originUnit;
      state.yearEndLoaded = true;
      const originName = (yearEndUnits()
        .find((u) => u.ma === originUnit) || {}).ten;
      setYearEndMessage("Đơn vị gốc: " + originUnit +
        (originName ? " — " + originName : "") + " (" + books.length +
        " quyển). Check chọn đơn vị rồi bấm Tạo quyển hàng loạt.");
      renderYearEndUnits();
      return true;
    } catch (e) {
      state.yearEndLoaded = false;
      state.yearEndOriginUnit = "";
      setYearEndMessage(e && e.message ? e.message : String(e), true);
      renderYearEndUnits();
      return false;
    } finally {
      state.yearEndLoading = false;
      els.yearEndLoad.disabled = false;
      els.yearEndLoad.innerHTML = ICONS.refresh;
      renderYearEndPreview();
      renderChrome();
    }
  }
  async function runYearEndFromPanel() {
    if (state.yearEndRunning) return;
    const validation = renderYearEndPreview();
    const selected = selectedYearEndUnits(
      yearEndUnits(), state.yearEndSelected);
    if (!validation || !validation.ok || !selected.length ||
        !state.yearEndLoaded) return;
    const t = validation.value;
    const scope = "Tạo quyển số giấy nghỉ ốm hàng loạt cho " +
      selected.length + " đơn vị, năm đích " + t.targetYear + "?\n" +
      els.yearEndPreview.textContent;
    if (!window.confirm(scope)) {
      setYearEndMessage("Đã hủy, chưa thay đổi quyển/tham số nào.");
      return;
    }
    state.yearEndRunning = true;
    state.yearEndPaused = false;
    state.yearEndStopped = false;
    startRun("yearend", selected.length);
    state.yearEndFailedUnits = [];
    state.yearEndLastResult = null;
    renderYearEndSummary(null);
    setYearEndStep(3);
    els.yearEndStart.disabled = true;
    els.yearEndLoad.disabled = true;
    els.yearEndLog.textContent = "";
    if (els.yearEndErrors) els.yearEndErrors.textContent = "";
    els.yearEndProgress.textContent = yearEndBulkProgressText(
      { success: 0, already: 0, failed: 0, total: selected.length });
    updateYearEndRunButtons();
    renderYearEndUnits();
    yearEndLogLine("Bắt đầu tạo quyển hàng loạt " + selected.length +
      " đơn vị, năm đích " + t.targetYear + ", " + t.soChuSoSau +
      " chữ số phần đuôi (" + t.soBatDau + "–" + t.soKetThuc + ")…");
    addAudit({ feature: "yearend", kind: "action",
      label: "Chọn Số chữ số phần đuôi: " + t.soChuSoSau +
        " (" + t.soBatDau + "–" + t.soKetThuc + ")",
      detail: selected.length + " đơn vị, năm đích " + t.targetYear,
      ok: null });
    setYearEndMessage("Đang chạy " + selected.length +
      " đơn vị, xem nhật ký bên dưới…");
    try {
      const bookTypes = yearEndBookTypesInput();
      const gcsConfig = yearEndGcsConfigInput();
      const gctConfig = yearEndGctConfigInput();
      setProgressBar("yearend", 0, selected.length, "");
      const result = await runYearEndBulk({
        fetchFn: yearEndFetch, origin: window.location.origin,
        originUnit: state.yearEndOriginUnit,
        units: selected, targetYear: t.targetYear, template: t,
        bookTypes, gcsConfig, gctConfig,
        allowAddMissingParams: true,
        today: yearEndTodayText(), log: yearEndLogLine,
        isPaused: () => state.yearEndPaused,
        isStopped: () => state.yearEndStopped,
        onRollbackItem: (item) => recordRollbackItem("yearend", item),
        onProgress: (counts) => {
          updateRun("yearend", { success: counts.success || 0,
            already: counts.already || 0, failed: counts.failed || 0,
            current: counts.current
              ? counts.current.ma + " — " + counts.current.ten : "" });
          setProgressBar("yearend", counts.processed || 0, counts.total || selected.length,
            counts.failed > 0 ? "err" : "");
          els.yearEndProgress.textContent =
            yearEndBulkProgressText(counts);
        },
      });
      setProgressBar("yearend", result.processed || selected.length, result.total || selected.length,
        result.failed > 0 ? "err" : "ok");
      state.yearEndLastResult = result;
      (result.results || []).filter((r) => r.status === "error")
        .forEach((r) => recordRunError("yearend", {
          item: r.ma, code: r.ma, name: r.ten,
          reason: r.reason || r.detail || "Không rõ lý do" }));
      selected.slice((result.results || []).length)
        .forEach((u) => recordRunError("yearend", {
          item: u.ma, code: u.ma, name: u.ten,
          reason: "Chưa chạy do dừng đợt" }));
      if (result.restoreError) {
        recordRunError("yearend", { item: result.originUnit,
          code: result.originUnit, name: "Khôi phục đơn vị gốc",
          reason: result.restoreError });
      }
      finishRun("yearend", { success: result.success,
        already: result.already, failed: result.failed,
        stopped: !!result.stopped, current: "" });
      state.yearEndFailedUnits = (result.results || [])
        .filter((r) => r.status === "error").map((r) => r.ma);
      renderYearEndSummary(result);
      pushTaskHistory("Cuối năm " + t.targetYear + ": thành công " +
        result.success + ", đã có " + result.already + ", lỗi " +
        result.failed + "/" + result.total + " đơn vị.");
      const summary = "Xong: " + yearEndBulkProgressText(result) +
        (result.remaining
          ? ", còn " + result.remaining + " đơn vị chưa chạy" : "") +
        ".";
      state.yearEndRunning = false;
      updateYearEndRunButtons();
      if (result.restoreError) {
        state.yearEndLoaded = false;
        setYearEndMessage(summary + " Lỗi khôi phục đơn vị gốc " +
          result.originUnit + ": " + result.restoreError +
          " — hãy Thiết lập thủ công về " + result.originUnit +
          " rồi bấm Tải lại.", true);
      } else {
        await loadYearEnd().catch(() => {});
        setYearEndMessage(summary + " Đã khôi phục đơn vị gốc " +
          result.originUnit + ".", result.failed > 0);
      }
    } catch (e) {
      const msg = e && e.message ? e.message : String(e);
      recordRunError("yearend", { item: "Toàn đợt", code: "",
        name: "Tạo quyển hàng loạt", reason: msg });
      finishRun("yearend", { stopped: state.yearEndStopped,
        current: "" });
      yearEndLogLine("Lỗi: " + msg);
      setYearEndMessage(msg, true);
      state.yearEndRunning = false;
      updateYearEndRunButtons();
      await loadYearEnd().catch(() => {});
      setYearEndMessage(msg, true);
    } finally {
      state.yearEndRunning = false;
      state.yearEndPaused = false;
      els.yearEndLoad.disabled = false;
      updateYearEndRunButtons();
      renderYearEndUnits();
      setYearEndStep(state.yearEndStep);
    }
  }

  // ---------- Thanh tiến trình dùng chung ----------
  function setProgressBar(feature, done, total, status) {
    if (!els.panel) return;
    const pct = total > 0
      ? Math.min(100, Math.max(0, Math.round((done / total) * 100))) : 0;
    els.panel.querySelectorAll('[data-pbar="' + feature + '"]').forEach((bar) => {
      bar.hidden = !total;
      const fill = bar.querySelector(".ttt-pbar-fill");
      if (fill) {
        fill.style.width = (status === "ok" || status === "err" ? 100 : pct) + "%";
        fill.classList.toggle("ttt-pbar-ok", status === "ok");
        fill.classList.toggle("ttt-pbar-err", status === "err");
      }
    });
    schedulePanelSnapshot();
  }

  // ---------- Tra cứu BN đang khám liên đơn vị ----------
  function detectCurrentUnitCodeForSearch() {
    if (state.yearEndOriginUnit) return state.yearEndOriginUnit;
    const headerText = (els.unit && els.unit.textContent) || readUnitName() || "";
    const m = headerText.match(/\b(\d{5})\b/);
    return m ? m[1] : "";
  }
  function setPatientSearchMessage(text, isErr) {
    if (!els.psMessage) return;
    els.psMessage.textContent = text;
    els.psMessage.classList.toggle("ttt-err", Boolean(isErr));
    schedulePanelSnapshot();
  }
  function renderPatientSearchResults(results) {
    if (!els.psResults) return;
    const activeOnly = Boolean(els.psActiveOnly && els.psActiveOnly.checked);
    const list = activeOnly ? (results || []).filter((r) => r.dangKham) : (results || []);
    if (!list.length) {
      els.psResults.innerHTML = '<div class="ttt-ps-empty">' +
        (activeOnly && results && results.length
          ? "Không có lượt nào đang khám / nhập viện (bỏ tích \"Chỉ đang khám/nhập viện\" để xem " + results.length + " lượt đã khám)."
          : "Không tìm thấy lượt tiếp nhận / đang khám nào khớp điều kiện trong khoảng ngày đã chọn.") +
        "</div>";
      schedulePanelSnapshot();
      return;
    }
    const psStatusKey = (r) => {
      const raw = String(r.trangThai || "")
        .replace(/đ/g, "d").replace(/Đ/g, "D")
        .normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
      if (raw.includes("xuat vien") || raw.includes("ra vien")) return "xuatvien";
      if (raw.includes("nhap vien") || raw.includes("dieu tri")) return "nhapvien";
      if (raw.includes("cho kham")) return "chokham";
      if (raw.includes("dang kham")) return "dangkham";
      if (raw.includes("da kham")) return "dakham";
      return r.dangKham ? "dangkham" : "dakham";
    };
    els.psResults.innerHTML = list.map((r) => {
      const stKey = psStatusKey(r);
      const badgeCls = "ttt-ps-badge ttt-ps-st-" + stKey;
      const badgeText = r.trangThai ||
        (stKey === "nhapvien" ? "Đang nhập viện"
          : stKey === "chokham" ? "Chờ khám"
          : stKey === "dangkham" ? "Đang khám"
          : stKey === "xuatvien" ? "Xuất viện" : "Đã khám");
      const typeCls = r.loaiKham === "Nội trú"
        ? "ttt-ps-type ttt-ps-type-noitru"
        : r.loaiKham === "BA Ngoại trú"
          ? "ttt-ps-type ttt-ps-type-bant"
          : "ttt-ps-type ttt-ps-type-ngoaitru";
      const ids = [
        r.maBenhNhan ? "Mã BN: " + r.maBenhNhan : "",
        r.soBenhAn ? "Số BA: " + r.soBenhAn : "",
        r.soTheBhyt ? "BHYT: " + r.soTheBhyt : "",
        r.soCccd ? "CCCD: " + r.soCccd : "",
      ].filter(Boolean).join(" · ");
      const ngayVao = r.ngayTiepNhan || "—";
      const ngayRa = r.ngayRa || (!r.dangKham ? ngayVao.slice(0, 10) : "");
      const dateLine = r.dangKham
        ? 'Ngày vào: <strong>' + esc(ngayVao) + ' —</strong>'
        : 'Ngày vào: <strong>' + esc(ngayVao) + '</strong> · Ra viện: <strong>' + esc(ngayRa || "—") + '</strong>';
      return '<div class="ttt-ps-card ttt-ps-card-' + stKey + '" role="listitem">' +
        '<div class="ttt-ps-card-head">' +
          '<span class="ttt-ps-name">' + esc(r.tenBenhNhan || "(Chưa rõ tên)") + "</span>" +
          '<span class="' + typeCls + '">' + esc(r.loaiKham || "Ngoại trú") + "</span>" +
          '<span class="' + badgeCls + '">' + esc(badgeText) + "</span>" +
        "</div>" +
        '<div class="ttt-ps-row">Đơn vị: <strong>' + esc(r.maDonVi) + " — " + esc(r.tenDonVi) + "</strong></div>" +
        '<div class="ttt-ps-row">' + dateLine + "</div>" +
        '<div class="ttt-ps-row">Phòng: <strong>' + esc(r.phong) + "</strong> · Khoa: <strong>" + esc(r.khoa) + "</strong></div>" +
        (ids ? '<div class="ttt-ps-row">' + esc(ids) + "</div>" : "") +
      "</div>";
    }).join("");
    schedulePanelSnapshot();
  }
  function renderPatientSearchUnitSelect() {
    if (!els.psUnit) return;
    const prev = els.psUnit.value || "";
    const units = (state.paramUnits && state.paramUnits.length)
      ? state.paramUnits.filter((u) => String(u && u.ma || "").trim() && String(u.ma).trim() !== "1")
      : (typeof YEAR_END_UNITS !== "undefined" ? YEAR_END_UNITS : []);
    els.psUnit.innerHTML = '<option value="">Tất cả đơn vị (' + units.length + ' ĐV)</option>' +
      units.map((u) => {
        const ma = String(u.ma || "").trim();
        const ten = String(u.ten || "").trim();
        return '<option value="' + esc(ma) + '">' + esc(ma + (ten ? " — " + ten : "")) + "</option>";
      }).join("");
    if (prev && units.some((u) => String(u.ma || "").trim() === prev)) {
      els.psUnit.value = prev;
    }
    schedulePanelSnapshot();
  }
  function updatePatientSearchDetectedHint() {
    if (!els.psDetected || typeof detectPatientSearchType !== "function") return;
    const q = els.psQuery ? els.psQuery.value : "";
    const d = detectPatientSearchType(q);
    state.psSearchType = d.type || "auto";
    els.psDetected.textContent = d.type ? ("Tự nhận diện: " + d.label) : d.label;
    els.psDetected.className = "ttt-ps-detected" + (d.type ? " ttt-ps-det-" + d.type : "");
    schedulePanelSnapshot();
  }
  async function runPatientSearchFromPanel() {
    if (state.psRunning) return;
    const query = els.psQuery ? els.psQuery.value.trim() : "";
    if (!query) {
      setPatientSearchMessage("Vui lòng nhập Họ tên, Số CCCD (12 số) hoặc Mã thẻ BHYT (15/17 ký tự).", true);
      return;
    }
    updatePatientSearchDetectedHint();
    const detected = typeof detectPatientSearchType === "function"
      ? detectPatientSearchType(query) : { type: "name", label: "Họ tên" };
    const searchType = detected.type || "name";
    const days = els.psDays ? Number(els.psDays.value) : 7;
    const targetUnit = els.psUnit ? els.psUnit.value.trim() : "";
    const onlyOtherUnits = !targetUnit && Boolean(els.psOtherOnly && els.psOtherOnly.checked);
    const currentUnit = detectCurrentUnitCodeForSearch();
    if (!state.paramUnitsLoaded && !state.paramUnitsLoading) {
      await loadParamUnitsList().catch(() => {});
    }
    const allUnits = (state.paramUnits && state.paramUnits.length)
      ? state.paramUnits
      : (typeof YEAR_END_UNITS !== "undefined" ? YEAR_END_UNITS : []);

    state.psRunning = true;
    state.psStopped = false;
    state.psResults = [];
    if (els.psGo) { els.psGo.disabled = true; els.psGo.textContent = "Đang tìm…"; }
    if (els.psStop) els.psStop.disabled = false;
    if (els.psResults) els.psResults.innerHTML = "";
    setProgressBar("patientSearch", 5, 100, "");
    setPatientSearchMessage("Đang tìm kiếm trên hệ thống HIS…");
    if (els.psProgress) els.psProgress.textContent = "Đang khởi tạo tìm kiếm…";
    try {
      if (typeof searchPatientAcrossUnits !== "function") {
        throw new Error("Chưa nạp module tra cứu bệnh nhân. Hãy tải lại tiện ích và F5 trang HIS.");
      }
      const res = await searchPatientAcrossUnits({
        fetchFn: (url, opts) => window.fetch(url, opts),
        origin: window.location.origin,
        searchType,
        query,
        days,
        currentUnit,
        targetUnit,
        onlyOtherUnits,
        units: allUnits,
        isStopped: () => state.psStopped,
        onProgress: (p) => {
          if (!p) return;
          if (p.phase === "lookup" && p.message) {
            if (els.psProgress) els.psProgress.textContent = p.message;
          } else if (p.phase === "history") {
            setProgressBar("patientSearch", p.done, p.total || 1, "");
            if (els.psProgress) {
              els.psProgress.textContent = "Đang kiểm tra lịch sử khám " +
                p.done + "/" + p.total + " BN (" + (p.unitsFound || 0) + " đơn vị)…";
            }
          } else if (p.phase === "units") {
            setProgressBar("patientSearch", p.done, p.total || 1, "");
            if (els.psProgress) {
              els.psProgress.textContent = "Đang lấy chi tiết Phòng/Khoa tại " +
                p.done + "/" + p.total + " đơn vị (tìm thấy " + (p.found || 0) + ")…";
            }
          } else if (p.phase === "scan") {
            setProgressBar("patientSearch", p.done, p.total || 1, "");
            if (els.psProgress) {
              els.psProgress.textContent = "Đang quét qua " +
                p.done + "/" + p.total + " đơn vị (tìm thấy " + (p.found || 0) + ")…";
            }
          }
          schedulePanelSnapshot();
        },
      });
      state.psResults = res.results || [];
      setProgressBar("patientSearch", 1, 1, "ok");
      renderPatientSearchResults(state.psResults);
      const activeCount = state.psResults.filter((r) => r.dangKham).length;
      const summary = (res.stopped ? "Đã dừng — " : "Hoàn tất — ") +
        "Tìm thấy " + state.psResults.length + " lượt tiếp nhận" +
        (activeCount ? " (" + activeCount + " đang khám / nhập viện)" : " (không có lượt đang khám)") +
        (onlyOtherUnits && currentUnit ? " ngoài đơn vị " + currentUnit : "") + ".";
      if (els.psProgress) els.psProgress.textContent = summary;
      if (els.psMessage) {
        els.psMessage.textContent = res.note || "";
        els.psMessage.hidden = !res.note;
        els.psMessage.classList.remove("ttt-err");
      }
    } catch (e) {
      const msg = e && e.message ? e.message : String(e);
      setProgressBar("patientSearch", 1, 1, "err");
      if (els.psProgress) els.psProgress.textContent = "Lỗi: " + msg;
      setPatientSearchMessage(msg, true);
    } finally {
      state.psRunning = false;
      if (els.psGo) { els.psGo.disabled = false; els.psGo.textContent = "Tìm"; }
      if (els.psStop) els.psStop.disabled = true;
      schedulePanelSnapshot();
    }
  }

  // ---------- Thông báo toàn tỉnh (118 đơn vị) ----------
  function setNoticeMessage(text, isErr) {
    if (!els.noticeMessage) return;
    els.noticeMessage.textContent = text;
    els.noticeMessage.classList.toggle("ttt-err", Boolean(isErr));
    schedulePanelSnapshot();
  }
  function renderNoticeList() {
    if (els.noticeLive) {
      if (state.noticeBanner) {
        els.noticeLive.hidden = false;
        els.noticeLive.innerHTML = "<strong>Banner đang chạy trên HIS:</strong> " + esc(state.noticeBanner);
      } else {
        els.noticeLive.hidden = true;
      }
    }
    if (!els.noticeList) return;
    const items = state.noticeActiveList || [];
    if (!items.length) {
      els.noticeList.innerHTML = '<div class="ttt-ps-empty">Hiện không có thông báo toàn tỉnh nào đang hiệu lực.</div>';
      schedulePanelSnapshot();
      return;
    }
    els.noticeList.innerHTML = items.map((n) =>
      '<div class="ttt-ps-card ttt-ps-card-chokham" role="listitem">' +
        '<div class="ttt-ps-card-head">' +
          '<span class="ttt-ps-name">' + esc(n.dvtt) + " — " + esc(n.tenDonVi) + "</span>" +
          '<span class="ttt-ps-badge ttt-ps-st-chokham">' + (n.toanTinh ? "Toàn tỉnh" : "Nội bộ") + " · ID " + esc(n.id) + "</span>" +
        "</div>" +
        '<div class="ttt-ps-row">Hiệu lực: <strong>' + esc(n.fromDate || "—") + " → " + esc(n.toDate || "—") + "</strong>" +
          (n.author ? " · " + esc(n.author) : "") + "</div>" +
        '<div class="ttt-ps-row">' + esc(n.content || "(Trống)") + "</div>" +
      "</div>"
    ).join("");
    schedulePanelSnapshot();
  }
  function getNoticeUnits() {
    return (state.paramUnits && state.paramUnits.length)
      ? state.paramUnits
      : (typeof YEAR_END_UNITS !== "undefined" ? YEAR_END_UNITS : []);
  }
  async function scanNoticesFromPanel() {
    if (state.noticeRunning) return;
    if (typeof scanActiveNoticesAcrossUnits !== "function") return;
    if (!state.paramUnitsLoaded && !state.paramUnitsLoading) {
      await loadParamUnitsList().catch(() => {});
    }
    state.noticeRunning = true;
    if (els.noticePublish) els.noticePublish.disabled = true;
    if (els.noticeExpireBtn) els.noticeExpireBtn.disabled = true;
    setProgressBar("notice", 5, 100, "");
    setNoticeMessage("Đang quét thông báo đang hiệu lực trên 118 đơn vị…");
    try {
      const targetUnit = (els.noticeUnit && els.noticeUnit.value.trim()) ||
        (typeof NOTICE_DEFAULT_UNIT === "string" ? NOTICE_DEFAULT_UNIT : "");
      const [scan, banner] = await Promise.all([
        scanActiveNoticesAcrossUnits({
          fetchFn: (u, o) => window.fetch(u, o),
          origin: window.location.origin,
          targetUnit,
          units: getNoticeUnits(),
          onProgress: (p) => {
            setProgressBar("notice", p.done, p.total || 1, "");
            if (els.noticeProgress) {
              els.noticeProgress.textContent = "Đang quét " + p.done + "/" + p.total +
                " đơn vị (thấy " + p.found + " TB đang hiệu lực)…";
            }
          },
        }),
        fetchLiveNoticeBanner((u, o) => window.fetch(u, o), window.location.origin, targetUnit),
      ]);
      state.noticeActiveList = scan.activeNotices || [];
      state.noticeBanner = banner || "";
      state.noticeLoaded = true;
      setProgressBar("notice", 1, 1, "ok");
      renderNoticeList();
      const summary = "Đã quét " + scan.scannedUnits + " đơn vị: tìm thấy " +
        state.noticeActiveList.length + " thông báo đang hiệu lực.";
      if (els.noticeProgress) els.noticeProgress.textContent = summary;
      setNoticeMessage(summary, false);
    } catch (e) {
      const msg = e && e.message ? e.message : String(e);
      setProgressBar("notice", 1, 1, "err");
      setNoticeMessage("Lỗi quét thông báo: " + msg, true);
    } finally {
      state.noticeRunning = false;
      if (els.noticePublish) els.noticePublish.disabled = false;
      if (els.noticeExpireBtn) els.noticeExpireBtn.disabled = false;
      schedulePanelSnapshot();
    }
  }
  async function expireAllNoticesFromPanel() {
    if (state.noticeRunning) return;
    if (!state.noticeLoaded) await scanNoticesFromPanel();
    const list = state.noticeActiveList || [];
    if (!list.length) {
      setNoticeMessage("Không có thông báo đang hiệu lực nào để tắt.", false);
      return;
    }
    const yesterday = typeof ntYesterdayIso === "function" ? ntYesterdayIso(new Date()) : "n-1";
    if (!window.confirm("Vô hiệu lực " + list.length +
      " thông báo đang chạy (đưa ngày kết thúc về " + yesterday + " và tắt Toàn tỉnh)?")) {
      return;
    }
    state.noticeRunning = true;
    if (els.noticePublish) els.noticePublish.disabled = true;
    if (els.noticeExpireBtn) els.noticeExpireBtn.disabled = true;
    setProgressBar("notice", 0, list.length, "");
    try {
      let ok = 0;
      let fail = 0;
      for (let i = 0; i < list.length; i++) {
        try {
          await expireNotice({
            fetchFn: (u, o) => window.fetch(u, o),
            origin: window.location.origin,
            notice: list[i],
            now: new Date(),
          });
          ok++;
        } catch (_) {
          fail++;
        }
        setProgressBar("notice", i + 1, list.length, fail ? "err" : "");
      }
      addAudit({
        feature: "notice", kind: "action",
        label: "Tắt thông báo cũ (về " + yesterday + ")",
        detail: "Thành công " + ok + "/" + list.length + (fail ? ", lỗi " + fail : ""),
        ok: fail === 0,
      });
      state.noticeRunning = false;
      await scanNoticesFromPanel();
      setNoticeMessage("Đã vô hiệu lực " + ok + "/" + list.length + " thông báo cũ (về ngày " + yesterday + ").", fail > 0);
    } finally {
      state.noticeRunning = false;
      if (els.noticePublish) els.noticePublish.disabled = false;
      if (els.noticeExpireBtn) els.noticeExpireBtn.disabled = false;
      schedulePanelSnapshot();
    }
  }
  async function publishNoticeFromPanel() {
    if (state.noticeRunning) return;
    const content = els.noticeContent ? els.noticeContent.value.trim() : "";
    const fromDate = els.noticeFrom ? els.noticeFrom.value : "";
    const toDate = els.noticeTo ? els.noticeTo.value : "";
    const dvtt = (els.noticeUnit && els.noticeUnit.value.trim()) ||
      (typeof NOTICE_DEFAULT_UNIT === "string" ? NOTICE_DEFAULT_UNIT : "");
    const expireOld = Boolean(!els.noticeExpireOld || els.noticeExpireOld.checked);
    if (!content) {
      setNoticeMessage("Vui lòng nhập nội dung thông báo mới.", true);
      return;
    }
    if (!window.confirm(
      "Đăng thông báo toàn tỉnh (118 đơn vị) tại đơn vị " + dvtt +
      " từ " + fromDate + " đến " + toDate +
      (expireOld ? " và tự vô hiệu lực mọi thông báo cũ về ngày n-1?" : "?"))) {
      return;
    }
    if (!state.paramUnitsLoaded && !state.paramUnitsLoading) {
      await loadParamUnitsList().catch(() => {});
    }
    state.noticeRunning = true;
    if (els.noticePublish) els.noticePublish.disabled = true;
    if (els.noticeExpireBtn) els.noticeExpireBtn.disabled = true;
    setProgressBar("notice", 10, 100, "");
    setNoticeMessage("Đang vô hiệu lực thông báo cũ và cập nhật thông báo mới tại " + dvtt + "…");
    try {
      const res = await publishGlobalNotice({
        fetchFn: (u, o) => window.fetch(u, o),
        origin: window.location.origin,
        dvtt, content, fromDate, toDate,
        expireExisting: expireOld,
        units: getNoticeUnits(),
        now: new Date(),
        onProgress: (p) => {
          setProgressBar("notice", p.done, p.total || 1, "");
          if (els.noticeProgress) {
            els.noticeProgress.textContent = "Đang quét TB cũ " + p.done + "/" + p.total + " đơn vị…";
          }
        },
      });
      addAudit({
        feature: "notice", kind: "action",
        label: (res.mode === "updated" ? "Ghi đè thông báo ID " + res.noticeId : "Thêm mới thông báo") +
          " toàn tỉnh tại " + dvtt,
        detail: "Đã tắt " + res.expired.length + " TB cũ · " + fromDate + " → " + toDate,
        ok: true,
      });
      state.noticeRunning = false;
      await scanNoticesFromPanel();
      setNoticeMessage((res.mode === "updated"
        ? "Đã ghi đè thông báo ID " + res.noticeId + " tại " + dvtt + " (không sinh thêm dòng mới)"
        : "Đã thêm mới thông báo tại " + dvtt) +
        " — hiệu lực toàn tỉnh 118 ĐV" +
        (res.expired.length ? ", đã vô hiệu lực " + res.expired.length + " TB cũ về ngày n-1." : "."), false);
    } catch (e) {
      const msg = e && e.message ? e.message : String(e);
      setProgressBar("notice", 1, 1, "err");
      setNoticeMessage("Lỗi cập nhật thông báo: " + msg, true);
    } finally {
      state.noticeRunning = false;
      if (els.noticePublish) els.noticePublish.disabled = false;
      if (els.noticeExpireBtn) els.noticeExpireBtn.disabled = false;
      schedulePanelSnapshot();
    }
  }

  globalThis.__hisL3VdhToolReconnect = () => {
    try { onSidepanelConnected(); } catch (_) {}
  };
  // ---------- Khởi động ----------
  async function init() {
    // 0.62: tự động chỉ chạy khi Side Panel đang mở/kết nối; chưa mở
    // thì hoãn (autoDeferred) tới khi sidepanel kết nối.
    buildPanel();
    loadAuditLog().catch(() => {});
    installHisNativeAddManufacturerGuard();
    restoreNavState();
    if (pageKind !== "dmdc") restoreDmdcSession();
    if (pageKind !== "ngoaidm") restoreNgoaidmSession();
    setActiveModule(pageKind === "staff" ? "staff"
      : pageKind === "yearend" ? "yearend"
      : ["catalog", "interaction", "dmdc", "ngoaidm", "manufacturer"]
          .includes(pageKind) ? "drug" : state.activeModule);
    if (pageKind === "manufacturer") setDrugFunction("dmdc");
    if (pageKind === "dmdc" && restoreDmdcSession() &&
        state.dmdcPreviewKey) {
      // Vừa chuyển sang DMDC để điền thử: chờ form HIS nạp rồi điền,
      // vẫn không tự lưu/bấm Thêm.
      let tries = 0;
      const timer = setInterval(() => {
        tries++;
        if (document.getElementById("tenthuoc_syt") || tries >= 20) {
          clearInterval(timer);
          fillDmdcFormPreview(state.dmdcPreviewKey);
        }
      }, 500);
    }
    if (pageKind === "ngoaidm" && restoreNgoaidmSession() &&
        state.ngoaidmPreviewKey) {
      let tries = 0;
      const timer = setInterval(() => {
        tries++;
        if (findHisFieldByLabel("Tên vật tư") || tries >= 20) {
          clearInterval(timer);
          fillNgoaidmFormPreview(state.ngoaidmPreviewKey);
        }
      }, 500);
    }
    // Danh sách 103 đơn vị hiện ngay từ dữ liệu nhúng, trước mọi API.
    renderYearEndUnits();
    renderDrugProgress();
    // 0.77: form nhà sản xuất chỉ chạy trong iframe ngầm ẩn; không
    // tự chạy việc, không kéo tab chính, không mở tab nhìn thấy.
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
    const restored = pageKind === "staff" || pageKind === "yearend"
      ? false : await restoreSavedResult();
    if (pageKind !== "staff" && pageKind !== "yearend") {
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
      if (state.panelVisible) {
        setStaffMessage("Đang tự tải danh sách nhân viên…");
        loadStaffList({ auto: true }).catch((err) => setStaffMessage(
          err && err.message ? err.message : String(err), true));
      } else {
        state.autoDeferred = true;
        setStaffMessage("Mở Side Panel để tự tải danh sách nhân viên…");
      }
      renderApiCaptureDiagnostics();
      return;
    }
    if (pageKind === "other") {
      refreshUnitName(12).then((name) => {
        if (!name && els.unit) els.unit.textContent = "Chưa đọc được tên đơn vị";
      }).catch(() => {});
      renderYearEndUnits();
      renderApiCaptureDiagnostics();
      return;
    }
    if (pageKind === "yearend") {
      // Vào chức năng là tự đọc đơn vị gốc, hiện danh sách 103 đơn vị
      // + xem trước; xác nhận một lần mới chạy hàng loạt.
      refreshUnitName(12).then((name) => {
        if (!name && els.unit) els.unit.textContent = "Chưa đọc được tên đơn vị";
      }).catch(() => {});
      if (state.panelVisible) loadYearEnd().catch(() => {});
      else state.autoDeferred = true;
      renderApiCaptureDiagnostics();
      return;
    }
    const deadline = Date.now() + 20000;
    while (Date.now() < deadline) {
      state.unitName = readUnitName() || state.unitName;
      if (state.unitName) els.unit.textContent = state.unitName;
      if (isRecognizedPage() && !state.panelVisible &&
          (pageKind === "catalog" || pageKind === "interaction")) {
        // Chưa mở Side Panel: hoãn tự chạy, không tiêu cờ auto-run.
        state.autoDeferred = true;
        if (pageKind === "interaction") state.drugPageRecognized = true;
        refreshUnitName(12).catch(() => {});
        return;
      }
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
