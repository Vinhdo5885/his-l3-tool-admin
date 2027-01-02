// His L3 - VDH Tool 0.79 — Chrome Side Panel thật, Titanium Admin 2.0.
// UI render trong panel của Chrome (không overlay che trang HIS).
// Content script ở tab HIS giữ cây panel + mọi luồng thao tác HIS;
// sidepanel nhận snapshot, render, và gửi sự kiện người dùng về tab.
"use strict";

(function () {
  const SNAPSHOT_TYPE = "his-l3-vdh-tool.sidepanel-snapshot";
  const EVENT_TYPE = "his-l3-vdh-tool.sidepanel-event";
  const CONNECT_TYPE = "his-l3-vdh-tool.sidepanel-connect";
  const CLOSE_TYPE = "his-l3-vdh-tool.sidepanel-close";
  const COPY_TYPE = "his-l3-vdh-tool.sidepanel-copy";
  const INJECT_TYPE = "his-l3-vdh-tool.inject-bridge";
  const DMDC_IMPORT_TYPE = "his-l3-vdh-tool.dmdc-import";
  const NGOAIDM_IMPORT_TYPE = "his-l3-vdh-tool.ngoaidm-import";
  const PARAM_IMPORT_TYPE = "his-l3-vdh-tool.param-import";
  const DOWNLOAD_TYPE = "his-l3-vdh-tool.download-file";
  const root = document.getElementById("ttt-sidepanel-root");
  let activeTabId = null;
  let lastSnapshotAt = 0;
  // 0.74 sửa import không hoạt động: heartbeat 2,5 giây từng render
  // lại toàn bộ DOM, thay input file đang mở hộp chọn file -> input
  // bị tách khỏi cây, sự kiện change không còn nổi lên root, import
  // mất lặng. Nay: snapshot trùng thì bỏ render; đang chọn file thì
  // hoãn render tới khi chọn/hủy xong.
  let lastSnapshotKey = "";
  let filePickerOpen = false;
  let queuedSnapshot = null;
  let filePickerFocusTimer = null;
  let isComposing = false;
  let typingPauseTimer = null;
  let typingPaused = false;
  const logLengths = {};

  function flushQueuedSnapshot() {
    if (filePickerOpen || isComposing || typingPaused) return;
    if (queuedSnapshot) {
      const snap = queuedSnapshot; queuedSnapshot = null;
      renderSnapshot(snap);
    }
  }
  function holdRenderWhileTyping() {
    typingPaused = true;
    if (typingPauseTimer) clearTimeout(typingPauseTimer);
    typingPauseTimer = setTimeout(() => {
      typingPaused = false;
      typingPauseTimer = null;
      flushQueuedSnapshot();
    }, 500);
  }

  function panelEl() { return root.querySelector("#ttt-panel"); }
  function pathOf(el) {
    const panel = panelEl();
    if (!panel || !el || el === panel) return [];
    const path = [];
    let node = el;
    while (node && node !== panel) {
      const parent = node.parentElement;
      if (!parent) return null;
      path.unshift(Array.prototype.indexOf.call(parent.children, node));
      node = parent;
    }
    return node === panel ? path : null;
  }
  async function sendToTab(message) {
    if (activeTabId === null || activeTabId === undefined) return null;
    try {
      return await chrome.tabs.sendMessage(activeTabId, message);
    } catch (_) { return null; }
  }
  function forward(eventType, el, extra) {
    const path = pathOf(el);
    if (!path) return;
    sendToTab({ type: EVENT_TYPE,
      payload: Object.assign({ eventType, path }, extra || {}) });
  }
  function preserveScroll() {
    const saved = {};
    root.querySelectorAll(
      ".ttt-body, .ttt-drawer-body, .ttt-yearend-units")
      .forEach((el) => {
      const key = el.id || el.className;
      saved[key] = el.scrollTop;
    });
    return saved;
  }
  function renderSnapshot(snapshot) {
    if (!snapshot || !snapshot.html) return;
    lastSnapshotAt = Date.now();
    const key = snapshot.html + "\u0000" +
      JSON.stringify(snapshot.fields || []);
    if (key === lastSnapshotKey && panelEl()) return;
    if (filePickerOpen || isComposing || typingPaused) {
      queuedSnapshot = snapshot;
      return;
    }
    lastSnapshotKey = key;
    const focused = document.activeElement;
    const focusId = focused && focused.id ? focused.id : "";
    const focusValue = focused && "value" in focused
      ? focused.value : undefined;
    const selStart = focused && focused.selectionStart;
    const selEnd = focused && focused.selectionEnd;
    const scrolls = preserveScroll();
    root.innerHTML = snapshot.html;
    const panel = panelEl();
    if (!panel) return;
    const logo = panel.querySelector(".ttt-logo");
    if (logo && typeof HIS_L3_LOGO_DATA_URI !== "undefined") {
      logo.src = HIS_L3_LOGO_DATA_URI;
    }
    const fields = panel.querySelectorAll("input, select, textarea");
    (snapshot.fields || []).forEach((f) => {
      const el = fields[f.i];
      if (!el) return;
      if (el.type === "file") { el.disabled = !!f.disabled; return; }
      if (el.id !== focusId) el.value = f.value;
      el.checked = !!f.checked;
      el.indeterminate = !!f.indeterminate;
      el.disabled = !!f.disabled;
    });
    root.querySelectorAll(
      ".ttt-body, .ttt-drawer-body, .ttt-yearend-units")
      .forEach((el) => {
      const key = el.id || el.className;
      if (scrolls[key]) el.scrollTop = scrolls[key];
    });
    // Nhật ký/lỗi trong drawer dài thêm thì cuộn drawer xuống dòng mới.
    const drawerBody = root.querySelector(".ttt-drawer-body");
    if (drawerBody) {
      const len = (drawerBody.textContent || "").length;
      if (len > (logLengths.drawer || 0) &&
          !root.querySelector("#ttt-drawer[hidden]")) {
        drawerBody.scrollTop = drawerBody.scrollHeight;
      }
      logLengths.drawer = len;
    }
    if (focusId) {
      const el = document.getElementById(focusId);
      if (el) {
        el.focus();
        if (focusValue !== undefined && "value" in el &&
            el.type !== "checkbox") el.value = focusValue;
        try {
          if (selStart !== null && selStart !== undefined &&
              el.setSelectionRange) el.setSelectionRange(selStart, selEnd);
        } catch (_) { /* ô số/search không hỗ trợ chọn chữ */ }
      }
    }
  }
  function showStatus(text) {
    if (panelEl()) return;
    root.innerHTML = '<div id="ttt-sidepanel-status"></div>';
    root.firstChild.textContent = text;
  }
  function finishFilePicker() {
    filePickerOpen = false;
    if (filePickerFocusTimer) {
      clearTimeout(filePickerFocusTimer); filePickerFocusTimer = null;
    }
    if (queuedSnapshot) {
      const snap = queuedSnapshot; queuedSnapshot = null;
      renderSnapshot(snap);
    }
  }
  // Gửi kết quả import về tab HIS; tab vừa tự điều hướng/chưa nạp
  // xong content script thì chờ gửi lại thay vì mất lặng.
  async function sendImport(type, payload) {
    for (let attempt = 0; attempt < 24; attempt++) {
      const res = await sendToTab({ type, payload });
      if (res && res.ok) return true;
      await new Promise((r) => setTimeout(r, 500));
      if (attempt === 3) connectActiveTab();
    }
    return false;
  }
  let connecting = false;
  async function connectActiveTab() {
    if (connecting) return;
    connecting = true;
    try {
      await _connectActiveTabInner();
    } finally {
      connecting = false;
    }
  }
  async function _connectActiveTabInner() {
    let tab = null;
    try {
      const tabs = await chrome.tabs.query(
        { active: true, currentWindow: true });
      tab = tabs && tabs[0];
    } catch (_) { /* bỏ qua */ }
    if (!tab || tab.id === undefined) {
      showStatus("Chưa thấy tab đang mở. Mở trang HIS rồi bấm lại " +
        "icon His L3 - VDH Tool.");
      return;
    }
    activeTabId = tab.id;
    const url = tab.url || "";
    if (!/\/web_his\//.test(url)) {
      showStatus("Tab hiện tại không phải trang HIS (/web_his/). " +
        "Chuyển sang tab HIS rồi panel tự kết nối.");
      return;
    }
    let res = await sendToTab({ type: CONNECT_TYPE });
    if (res && res.snapshot) renderSnapshot(res.snapshot);
    // 0.75+: tab mở trước khi cài/cập nhật addon chưa có content script:
    // tự tiêm cầu nối + kết nối lại ngay (không bắt tải lại trang F5).
    let lastInjectErr = "";
    for (let attempt = 0; attempt < 6 && (!res || !res.ok || !panelEl()); attempt++) {
      showStatus("Đang gắn vào trang HIS hiện tại…");
      try {
        const inj = await chrome.runtime.sendMessage(
          { type: INJECT_TYPE, tabId: activeTabId });
        if (inj && inj.ok === false && inj.error) lastInjectErr = inj.error;
      } catch (e) {
        lastInjectErr = e && e.message ? e.message : String(e);
      }
      await new Promise((r) => setTimeout(r, 250));
      res = await sendToTab({ type: CONNECT_TYPE });
      if (res && res.snapshot) renderSnapshot(res.snapshot);
    }
    if (!panelEl() && (!res || !res.ok)) {
      showStatus("Chưa gắn được vào tab HIS" +
        (lastInjectErr ? " (" + lastInjectErr + ")" : "") +
        ". Hãy bấm lại icon His L3 - VDH Tool hoặc F5 tab HIS.");
    }
  }
  chrome.runtime.onMessage.addListener((message, sender) => {
    if (!message) return false;
    if (message.type === SNAPSHOT_TYPE) {
      if (sender && sender.tab && activeTabId !== null &&
          sender.tab.id !== activeTabId) return false;
      if (sender && sender.tab) activeTabId = sender.tab.id;
      renderSnapshot(message.snapshot);
      return false;
    }
    if (message.type === CLOSE_TYPE) {
      window.close();
      return false;
    }
    if (message.type === DOWNLOAD_TYPE &&
        (message.text || message.base64)) {
      // Xuất file lỗi CSV/file mẫu xlsx: tải trong Side Panel.
      try {
        const data = message.base64
          ? Uint8Array.from(atob(message.base64), (c) => c.charCodeAt(0))
          : message.text;
        const url = URL.createObjectURL(new Blob([data],
          { type: message.mime || "text/csv;charset=utf-8" }));
        const a = document.createElement("a");
        a.href = url;
        a.download = message.filename || "His-L3-loi.csv";
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
      } catch (_) { /* content đã dự phòng tải từ trang HIS */ }
      return false;
    }
    if (message.type === COPY_TYPE && message.text) {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(message.text).catch(() => {});
      }
      return false;
    }
    return false;
  });
  root.addEventListener("click", (e) => {
    const el = e.target.closest("button, a, label, input, select, [data-dmdc-preview], [data-ngoaidm-preview]");
    if (!el) return;
    if (el.id === "ttt-close") { window.close(); return; }
    if (el.tagName === "A" && el.getAttribute("href") &&
        el.getAttribute("href") !== "#") return; // link tải bản mới
    if (el.tagName === "LABEL" && ["ttt-dmdc-file", "ttt-ngoaidm-file", "ttt-param-import-backup"].includes(el.getAttribute("for"))) {
      filePickerOpen = true; return;
    }
    if (el.id === "ttt-dmdc-file" || el.id === "ttt-ngoaidm-file" || el.id === "ttt-param-import-backup") {
      filePickerOpen = true; return;
    }
    e.preventDefault();
    // 0.78: click tên thuốc gửi thẳng khóa dòng về tab HIS.
    if (el.hasAttribute("data-dmdc-preview")) {
      sendToTab({ type: EVENT_TYPE, payload: { eventType: "click",
        previewKind: "dmdc",
        previewKey: el.getAttribute("data-dmdc-preview") } });
      return;
    }
    if (el.hasAttribute("data-ngoaidm-preview")) {
      sendToTab({ type: EVENT_TYPE, payload: { eventType: "click",
        previewKind: "ngoaidm",
        previewKey: el.getAttribute("data-ngoaidm-preview") } });
      return;
    }
    // Nếu người dùng bấm nút trong khi vừa gõ chữ, xả trạng thái gõ ngay
    // để snapshot kết quả (VD bấm nút Tìm) được vẽ tức thì.
    if (el.tagName === "BUTTON") {
      isComposing = false;
      typingPaused = false;
      if (typingPauseTimer) { clearTimeout(typingPauseTimer); typingPauseTimer = null; }
    }
    forward("click", el);
  });
  root.addEventListener("compositionstart", () => {
    isComposing = true;
  });
  root.addEventListener("compositionend", (e) => {
    isComposing = false;
    const el = e.target;
    if (el && "value" in el && el.type !== "checkbox" && el.type !== "radio" && el.type !== "file") {
      holdRenderWhileTyping();
      forward("input", el, { value: el.value });
    } else {
      flushQueuedSnapshot();
    }
  });
  root.addEventListener("input", (e) => {
    const el = e.target;
    if (el.type === "checkbox" || el.type === "radio" ||
        el.type === "file") return;
    // Bảo vệ bộ gõ tiếng Việt (Telex/VNI/macOS IME): hoãn dựng lại
    // root.innerHTML trong lúc đang gõ để không cắt dấu / mất tổ hợp phím.
    holdRenderWhileTyping();
    if (e.isComposing || isComposing) return;
    forward("input", el, { value: el.value });
  });
  root.addEventListener("change", async (e) => {
    const el = e.target;
    if (el.id === "ttt-param-import-backup" && el.files && el.files[0]) {
      const file = el.files[0];
      el.value = "";
      finishFilePicker();
      try {
        const parsed = JSON.parse(await file.text());
        await sendImport(PARAM_IMPORT_TYPE, {
          items: Array.isArray(parsed && parsed.items) ? parsed.items : [],
          fileName: file.name,
        });
      } catch (err) {
        await sendImport(PARAM_IMPORT_TYPE, {
          error: err && err.message ? err.message : String(err),
        });
      }
      return;
    }
    if (el.id === "ttt-ngoaidm-file" && el.files && el.files[0]) {
      const file = el.files[0];
      el.value = ""; // chọn lại cùng file vẫn kích hoạt change
      finishFilePicker();
      try {
        const rows = /\.csv$/i.test(file.name)
          ? ngoaidmRowsFromArrays(ngoaidmParseCsv(await file.text()))
          : await ngoaidmParseXlsx(await file.arrayBuffer());
        await sendImport(NGOAIDM_IMPORT_TYPE,
          { rows, fileName: file.name });
      } catch (err) {
        await sendImport(NGOAIDM_IMPORT_TYPE, {
          error: err && err.message ? err.message : String(err) });
      }
      return;
    }
    if (el.id === "ttt-dmdc-file" && el.files && el.files[0]) {
      const file = el.files[0];
      el.value = "";
      finishFilePicker();
      try {
        const rows = await dmdcParseXlsx(await file.arrayBuffer());
        await sendImport(DMDC_IMPORT_TYPE,
          { rows, fileName: file.name });
      } catch (err) {
        await sendImport(DMDC_IMPORT_TYPE, {
          error: err && err.message ? err.message : String(err) });
      }
      return;
    }
    if (el.type === "checkbox" || el.type === "radio") return;
    forward("change", el, { value: el.value });
  });
  root.addEventListener("cancel", (e) => {
    if (e.target && e.target.type === "file") finishFilePicker();
  }, true);
  window.addEventListener("focus", () => {
    if (!filePickerOpen) return;
    // Hủy chọn file: một số Chrome không phát cancel; chờ change
    // (nếu có) rồi mới mở lại render.
    if (filePickerFocusTimer) clearTimeout(filePickerFocusTimer);
    filePickerFocusTimer = setTimeout(finishFilePicker, 700);
  });
  root.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      const drawer = root.querySelector("#ttt-drawer");
      const close = root.querySelector("#ttt-drawer-close");
      if (drawer && !drawer.hidden && close) {
        e.preventDefault();
        forward("click", close);
        return;
      }
    }
    if (e.target.id === "ttt-staff-search" || e.target.id === "ttt-ps-query") {
      if (e.key === "Enter") {
        isComposing = false;
        typingPaused = false;
        if (typingPauseTimer) { clearTimeout(typingPauseTimer); typingPauseTimer = null; }
      }
      forward("keydown", e.target, { key: e.key, value: e.target.value });
    }
  });
  root.addEventListener("mousedown", (e) => {
    const el = e.target.closest("[data-staff-dropdown-index]");
    if (el) { e.preventDefault(); forward("mousedown", el); }
  });
  root.addEventListener("mouseover", (e) => {
    const el = e.target.closest("[data-staff-dropdown-index]");
    if (el) forward("mouseover", el);
  });
  root.addEventListener("focusin", (e) => {
    if (e.target.id === "ttt-staff-search") forward("focus", e.target);
  });
  root.addEventListener("focusout", (e) => {
    if (e.target.id === "ttt-staff-search") forward("focusout", e.target);
  });
  root.addEventListener("scroll", (e) => {
    const el = e.target;
    if (el && el.classList &&
        el.classList.contains("ttt-pair-table-wrap")) {
      forward("scroll", el, { scrollTop: el.scrollTop,
        clientHeight: el.clientHeight, scrollHeight: el.scrollHeight });
    }
  }, true);
  if (chrome.tabs && chrome.tabs.onActivated) {
    chrome.tabs.onActivated.addListener(() => connectActiveTab());
  }
  if (chrome.tabs && chrome.tabs.onUpdated) {
    chrome.tabs.onUpdated.addListener((tabId, info) => {
      if (tabId === activeTabId && info.status === "complete") {
        setTimeout(connectActiveTab, 400);
      }
    });
  }
  connectActiveTab();
  setInterval(async () => {
    // Heartbeat giữ trạng thái Side Panel đang mở ở tab HIS; snapshot
    // cũ quá lâu hoặc chưa dựng panel thì kết nối lại ngay.
    const res = await sendToTab({ type: CONNECT_TYPE });
    if (res && res.snapshot && !panelEl()) renderSnapshot(res.snapshot);
    if (!panelEl() || Date.now() - lastSnapshotAt > 6000) connectActiveTab();
  }, 2000);
})();
