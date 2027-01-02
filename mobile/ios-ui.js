;(function initHisL3IosMobileUi() {
  "use strict";
  if (window.__hisL3VdhIosLoaded) return;
  if (!/\/web_his\//i.test(location.pathname || "")) return;
  window.__hisL3VdhIosLoaded = true;

  const G = globalThis;
  const ORIGIN = location.origin;
  const STORAGE_KEY_ROLLBACK = "his_l3_vdh_ios_param_rollback_v1";
  const STORAGE_KEY_THEME = "his_l3_vdh_ios_theme_v1";

  const esc = (s) => String(s == null ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;")
    .replace(/>/g, "&gt;").replace(/"/g, "&quot;");

  const apiFetch = (url, opts) => {
    const o = Object.assign({ credentials: "same-origin" }, opts || {});
    return window.fetch(url, o);
  };

  function loadStoredRollback() {
    try { return JSON.parse(localStorage.getItem(STORAGE_KEY_ROLLBACK) || "{}"); }
    catch (_) { return {}; }
  }
  function saveStoredRollback(map) {
    try { localStorage.setItem(STORAGE_KEY_ROLLBACK, JSON.stringify(map || {})); }
    catch (_) {}
  }

  // ---------- Shadow DOM Host ----------
  const host = document.createElement("div");
  host.id = "his-l3-vdh-ios-host";
  host.style.cssText = "position:fixed;z-index:2147483647;bottom:0;right:0;pointer-events:none;";
  document.documentElement.appendChild(host);
  const shadow = host.attachShadow({ mode: "open" });

  const CSS = `
    :host { all: initial; font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif; }
    * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
    .ios-wrap {
      --bg: #F4F6FA; --card: #FFFFFF; --text: #111827; --muted: #64748B;
      --border: #DCE3EE; --accent: #0B63C4; --accent-soft: #E8F1FC;
      --ok: #15803D; --ok-soft: #DCFCE7; --warn: #B45309; --warn-soft: #FEF3C7;
      --err: #B42318; --err-soft: #FEE2E2; --slate: #475569; --slate-soft: #E2E8F0;
      color: var(--text); font-size: 14px; line-height: 1.4;
    }
    .ios-wrap.dark {
      --bg: #0F172A; --card: #1E293B; --text: #F1F5F9; --muted: #94A3B8;
      --border: #334155; --accent: #3E9BFF; --accent-soft: #172554;
      --ok: #4ADE80; --ok-soft: #052E16; --warn: #FBBF24; --warn-soft: #451A03;
      --err: #F87171; --err-soft: #450A0A; --slate: #CBD5E1; --slate-soft: #334155;
    }
    .fab {
      pointer-events: auto; position: fixed; right: 14px;
      bottom: calc(16px + env(safe-area-inset-bottom, 0px));
      background: var(--accent); color: #fff; border: none; border-radius: 999px;
      padding: 11px 16px; font-size: 14px; font-weight: 700;
      box-shadow: 0 6px 20px rgba(11,99,196,0.38); cursor: pointer;
      display: flex; align-items: center; gap: 6px;
    }
    .sheet {
      pointer-events: auto; position: fixed; inset: 0; background: var(--bg);
      display: none; flex-direction: column; overflow: hidden;
    }
    .sheet.open { display: flex; }
    .topbar {
      background: var(--card); border-bottom: 1px solid var(--border);
      padding: calc(10px + env(safe-area-inset-top, 0px)) 14px 10px;
      display: flex; align-items: center; justify-content: space-between; gap: 8px;
      flex-shrink: 0;
    }
    .topbar-title { font-weight: 700; font-size: 15px; }
    .topbar-sub { font-size: 11px; color: var(--muted); }
    .icon-btn {
      background: var(--bg); color: var(--text); border: 1px solid var(--border);
      border-radius: 8px; min-width: 36px; height: 36px; font-size: 15px;
      display: inline-flex; align-items: center; justify-content: center; cursor: pointer;
    }
    .body {
      flex: 1; overflow-y: auto; -webkit-overflow-scrolling: touch;
      padding: 12px 12px 20px;
    }
    .tabbar {
      background: var(--card); border-top: 1px solid var(--border);
      padding: 6px 4px calc(6px + env(safe-area-inset-bottom, 0px));
      display: grid; grid-template-columns: repeat(5, 1fr); gap: 2px; flex-shrink: 0;
    }
    .tab-btn {
      background: none; border: none; color: var(--muted); padding: 6px 2px;
      border-radius: 8px; font-size: 11px; font-weight: 600;
      display: flex; flex-direction: column; align-items: center; gap: 2px; cursor: pointer;
    }
    .tab-btn.active { color: var(--accent); background: var(--accent-soft); }
    .tab-ico { font-size: 17px; line-height: 1; }
    .card {
      background: var(--card); border: 1px solid var(--border);
      border-radius: 10px; padding: 12px; margin-bottom: 10px;
    }
    .row { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
    .col { display: flex; flex-direction: column; gap: 6px; }
    label.lbl { font-size: 12px; font-weight: 600; color: var(--muted); display: block; margin-bottom: 3px; }
    input[type="text"], input[type="number"], input[type="date"], select, textarea {
      width: 100%; font-size: 16px;
      padding: 9px 10px; border-radius: 8px; border: 1px solid var(--border);
      background: var(--bg); color: var(--text); outline: none;
    }
    textarea { min-height: 80px; resize: vertical; font-family: inherit; }
    .btn {
      border: 1px solid var(--border); background: var(--card); color: var(--text);
      border-radius: 8px; padding: 10px 14px; font-size: 14px; font-weight: 600;
      cursor: pointer; min-height: 42px;
    }
    .btn-primary { background: var(--accent); color: #fff; border-color: var(--accent); }
    .btn-danger { background: var(--err); color: #fff; border-color: var(--err); }
    .btn-warn { background: var(--warn); color: #fff; border-color: var(--warn); }
    .btn:disabled { opacity: 0.5; cursor: not-allowed; }
    .chip {
      display: inline-block; padding: 3px 8px; border-radius: 999px;
      font-size: 11px; font-weight: 700;
    }
    .chip-blue { background: var(--accent-soft); color: var(--accent); }
    .chip-green { background: var(--ok-soft); color: var(--ok); }
    .chip-amber { background: var(--warn-soft); color: var(--warn); }
    .chip-red { background: var(--err-soft); color: var(--err); }
    .chip-slate { background: var(--slate-soft); color: var(--slate); }
    .prog-track {
      height: 6px; border-radius: 999px; background: var(--border);
      overflow: hidden; margin: 8px 0;
    }
    .prog-bar { height: 100%; background: var(--accent); width: 0%; transition: width .2s; }
    .status-box {
      font-size: 13px; padding: 8px 10px; border-radius: 8px;
      background: var(--bg); border: 1px solid var(--border); margin-top: 8px;
      white-space: pre-wrap; word-break: break-word;
    }
    .list-scroll {
      max-height: 220px; overflow-y: auto; -webkit-overflow-scrolling: touch;
      border: 1px solid var(--border); border-radius: 8px; background: var(--bg);
    }
    .list-item {
      display: flex; align-items: center; gap: 8px; padding: 9px 10px;
      border-bottom: 1px solid var(--border); font-size: 13px;
    }
    .list-item:last-child { border-bottom: none; }
    .list-item input[type="checkbox"] { width: 20px; height: 20px; flex-shrink: 0; }
    .ps-card {
      background: var(--card); border: 1px solid var(--border);
      border-left: 4px solid var(--accent); border-radius: 10px;
      padding: 10px 12px; margin-bottom: 8px;
    }
    .ps-card.ok { border-left-color: var(--ok); }
    .ps-card.red { border-left-color: var(--err); }
    .ps-card.amber { border-left-color: var(--warn); }
    .ps-card.slate { border-left-color: var(--slate); }
    .ps-name { font-weight: 700; font-size: 15px; }
    .ps-meta { font-size: 12px; color: var(--muted); margin-top: 3px; }
    .log-box {
      max-height: 180px; overflow-y: auto; font-family: ui-monospace, monospace;
      font-size: 11px; background: var(--bg); border: 1px solid var(--border);
      border-radius: 8px; padding: 8px; white-space: pre-wrap; margin-top: 8px;
    }
    .chk-row { display: flex; align-items: center; gap: 8px; font-size: 13px; min-height: 36px; }
    .chk-row input[type="checkbox"] { width: 19px; height: 19px; }
  `;

  const wrap = document.createElement("div");
  const savedTheme = localStorage.getItem(STORAGE_KEY_THEME) ||
    (window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
  wrap.className = "ios-wrap" + (savedTheme === "dark" ? " dark" : "");
  shadow.innerHTML = "<style>" + CSS + "</style>";
  shadow.appendChild(wrap);

  wrap.innerHTML = `
    <button class="fab" id="fab">⚡ HIS Tool</button>
    <div class="sheet" id="sheet">
      <div class="topbar">
        <div>
          <div class="topbar-title">His L3 - VDH Tool (iPhone)</div>
          <div class="topbar-sub" id="topSub">${esc(location.host)}</div>
        </div>
        <div class="row">
          <button class="icon-btn" id="btnTheme" title="Sáng/Tối">${savedTheme === "dark" ? "☀️" : "🌙"}</button>
          <button class="icon-btn" id="btnClose" title="Đóng">✕</button>
        </div>
      </div>
      <div class="body" id="body"></div>
      <div class="tabbar" id="tabbar">
        <button class="tab-btn active" data-tab="ps"><span class="tab-ico">🔍</span><span>Tra BN</span></button>
        <button class="tab-btn" data-tab="notice"><span class="tab-ico">🔔</span><span>Thông báo</span></button>
        <button class="tab-btn" data-tab="staff"><span class="tab-ico">👥</span><span>Nhân viên</span></button>
        <button class="tab-btn" data-tab="param"><span class="tab-ico">⚙️</span><span>Tham số</span></button>
        <button class="tab-btn" data-tab="yearend"><span class="tab-ico">📅</span><span>GCS-GNO</span></button>
      </div>
    </div>
  `;

  const $ = (sel) => wrap.querySelector(sel);
  const state = {
    tab: "ps",
    units: [],
    unitsLoaded: false,
    psRunning: false, psStop: false, psResults: [], psStatus: "", psProg: 0, psUnit: "",
    ntRunning: false, ntStatus: "", ntScanned: [],
    stList: [], stSelected: new Set(), stRunning: false, stStatus: "", stLog: [],
    pmSelected: new Set(), pmRunning: false, pmStop: false, pmStatus: "", pmLog: [],
    yeSelected: new Set(), yeRunning: false, yeStop: false, yeStatus: "", yeLog: [],
  };

  async function ensureUnits() {
    if (state.unitsLoaded && state.units.length) return state.units;
    try {
      const live = await G.loadParamUnits(apiFetch, ORIGIN);
      state.units = G.mergeLiveAndStaticUnits(live, G.YEAR_END_UNITS || [], { excludeProvincial: false });
      state.unitsLoaded = true;
    } catch (_) {
      state.units = (G.YEAR_END_UNITS || []).slice();
    }
    $("#topSub").textContent = location.host + " · " + state.units.length + " đơn vị";
    return state.units;
  }

  $("#fab").addEventListener("click", () => {
    $("#sheet").classList.add("open");
    ensureUnits().then(() => {
      if (state.tab === "ps" || state.tab === "param" || state.tab === "yearend" || state.tab === "staff") renderTab();
    });
  });
  $("#btnClose").addEventListener("click", () => $("#sheet").classList.remove("open"));
  $("#btnTheme").addEventListener("click", () => {
    const isDark = wrap.classList.toggle("dark");
    localStorage.setItem(STORAGE_KEY_THEME, isDark ? "dark" : "light");
    $("#btnTheme").textContent = isDark ? "☀️" : "🌙";
  });
  $("#tabbar").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-tab]");
    if (!btn) return;
    state.tab = btn.dataset.tab;
    wrap.querySelectorAll(".tab-btn").forEach((b) => b.classList.toggle("active", b.dataset.tab === state.tab));
    renderTab();
  });

  function psBadgeClass(text, isActive) {
    const t = String(text || "").toLowerCase();
    if (t.includes("điều trị") || t.includes("nhập viện") || t.includes("giường")) return { chip: "chip-red", card: "red" };
    if (t.includes("chờ khám") || t.includes("tiếp nhận")) return { chip: "chip-amber", card: "amber" };
    if (t.includes("đang khám")) return { chip: "chip-blue", card: "" };
    if (t.includes("xuất viện") || t.includes("ra viện")) return { chip: "chip-slate", card: "slate" };
    if (t.includes("đã khám")) return { chip: "chip-green", card: "ok" };
    return isActive ? { chip: "chip-blue", card: "" } : { chip: "chip-green", card: "ok" };
  }

  function renderTab() {
    const body = $("#body");
    if (state.tab === "ps") renderPsTab(body);
    else if (state.tab === "notice") renderNoticeTab(body);
    else if (state.tab === "staff") renderStaffTab(body);
    else if (state.tab === "param") renderParamTab(body);
    else if (state.tab === "yearend") renderYearendTab(body);
  }

  // ==================== 1. TRA CỨU BN ====================
  function renderPsTab(body) {
    const psUnits = state.units.filter((u) => u.ma && u.ma !== "1");
    const unitOpts = '<option value="">Tất cả đơn vị (' + (psUnits.length || "toàn hệ thống") + ')</option>' +
      psUnits.map((u) => '<option value="' + esc(u.ma) + '"' + (state.psUnit === u.ma ? " selected" : "") + '>' + esc(u.ma + (u.ten ? " — " + u.ten : "")) + "</option>").join("");
    body.innerHTML = `
      <div class="card col">
        <label class="lbl">Nhập Họ tên, CCCD (12 số) hoặc Thẻ BHYT (15/17 ký tự)</label>
        <input type="text" id="psQuery" placeholder="VD: NGUYỄN VĂN A hoặc DN479..." autocomplete="off">
        <div id="psDetect" class="chip chip-blue" style="align-self:flex-start;">Tự nhận diện: Họ tên / CCCD / BHYT</div>
        <div>
          <label class="lbl">Đơn vị tra cứu</label>
          <select id="psUnit">${unitOpts}</select>
        </div>
        <div class="row">
          <div style="flex:1;">
            <label class="lbl">Khoảng ngày</label>
            <select id="psDays">
              <option value="7">7 ngày gần nhất</option>
              <option value="30" selected>30 ngày gần nhất</option>
              <option value="60">60 ngày gần nhất</option>
              <option value="90">90 ngày gần nhất</option>
            </select>
          </div>
          <label class="chk-row" style="margin-top:16px;">
            <input type="checkbox" id="psOnlyActive"> Chỉ đang khám/nhập viện
          </label>
        </div>
        <div class="row">
          <button class="btn btn-primary" id="psRun" style="flex:1;" ${state.psRunning ? "disabled" : ""}>🔍 Tìm toàn hệ thống</button>
          <button class="btn btn-danger" id="psStopBtn" ${state.psRunning ? "" : "style='display:none'"}>■ Dừng</button>
        </div>
        <div class="prog-track"><div class="prog-bar" id="psBar" style="width:${state.psProg}%"></div></div>
        <div class="status-box" id="psStatus">${esc(state.psStatus || "Nhập thông tin và bấm Tìm (tìm chính xác trên toàn bộ đơn vị).")}</div>
      </div>
      <div id="psList"></div>
    `;
    const qEl = $("#psQuery");
    $("#psUnit").addEventListener("change", () => { state.psUnit = $("#psUnit").value; });
    qEl.addEventListener("input", () => {
      const det = G.detectPatientSearchType(qEl.value);
      const map = { bhyt: "Thẻ BHYT", cccd: "CCCD / CMND", name: "Họ tên (chính xác)", empty: "Họ tên / CCCD / BHYT" };
      $("#psDetect").textContent = "Tự nhận diện: " + (map[det.type] || det.type);
    });
    const renderCards = () => {
      const listEl = $("#psList");
      if (!listEl) return;
      if (!state.psResults.length) { listEl.innerHTML = ""; return; }
      listEl.innerHTML = state.psResults.map((r) => {
        const st = psBadgeClass(r.trangThaiText, r.dangKham);
        const dateLine = r.dangKham
          ? ("Ngày vào: <b>" + esc(r.ngayTiepNhan || "—") + "</b> —")
          : ("Ngày vào: <b>" + esc(r.ngayTiepNhan || "—") + "</b>" +
              (r.ngayRa ? (" · Ra viện: <b>" + esc(r.ngayRa) + "</b>") : ""));
        const kindBadge = r.loaiKham === "Nội trú"
          ? "<span class='chip chip-red'>Nội trú</span>"
          : (r.loaiKham === "BA Ngoại trú"
            ? "<span class='chip chip-amber'>BA Ngoại trú</span>"
            : "<span class='chip chip-blue'>Ngoại trú</span>");
        return `
          <div class="ps-card ${st.card}">
            <div class="row" style="justify-content:space-between;">
              <div class="ps-name">${esc(r.tenBn || "(Không tên)")}</div>
              <div class="row" style="gap:4px;">${kindBadge}<span class="chip ${st.chip}">${esc(r.trangThaiText || "—")}</span></div>
            </div>
            <div class="ps-meta">Đơn vị: <b>${esc(r.dvtt)}</b>${r.tenDonVi ? " — " + esc(r.tenDonVi) : ""}</div>
            <div class="ps-meta">${dateLine}</div>
            <div class="ps-meta">Phòng: <b>${esc(r.phong || "—")}</b> · Khoa: <b>${esc(r.khoa || "—")}</b></div>
            <div class="ps-meta">Mã BN: ${esc(r.maBn || "—")}${r.bhyt ? " · BHYT: " + esc(r.bhyt) : ""}${r.cccd ? " · CCCD: " + esc(r.cccd) : ""}</div>
          </div>
        `;
      }).join("");
    };
    renderCards();
    $("#psStopBtn").addEventListener("click", () => { state.psStop = true; });
    $("#psRun").addEventListener("click", async () => {
      const q = qEl.value.trim().toUpperCase();
      qEl.value = q;
      const det = G.detectPatientSearchType(q);
      if (det.type === "empty") { state.psStatus = "Vui lòng nhập Họ tên, CCCD hoặc Thẻ BHYT."; renderTab(); return; }
      state.psRunning = true; state.psStop = false; state.psResults = []; state.psProg = 5;
      state.psStatus = "Đang tải danh sách đơn vị…";
      renderTab();
      try {
        const units = await ensureUnits();
        const days = Number($("#psDays").value) || 30;
        const targetUnit = ($("#psUnit") ? $("#psUnit").value : state.psUnit) || "";
        state.psUnit = targetUnit;
        const onlyActive = $("#psOnlyActive").checked;
        const range = G.psDateRangeFromDays(days);
        const res = await G.searchPatientAcrossUnits({
          fetchFn: apiFetch, origin: ORIGIN,
          query: q, searchType: det.type,
          fromDate: range.fromDate, toDate: range.toDate,
          units, targetUnit, onlyActive, onlyOtherUnits: false,
          isStopped: () => state.psStop,
          onProgress: (p) => {
            const pct = p.total ? Math.round((p.done / p.total) * 100) : 10;
            state.psProg = pct;
            state.psStatus = (p.stage || "Đang quét") + " (" + (p.done || 0) + "/" + (p.total || 0) + ")";
            const bar = $("#psBar"), st = $("#psStatus");
            if (bar) bar.style.width = pct + "%";
            if (st) st.textContent = state.psStatus;
          },
        });
        state.psResults = res.results || [];
        state.psProg = 100;
        const activeCnt = state.psResults.filter((x) => x.dangKham).length;
        state.psStatus = (state.psStop ? "Đã dừng — " : "Hoàn tất — ") +
          "Tìm thấy " + state.psResults.length + " lượt" +
          (activeCnt ? (" (" + activeCnt + " đang khám/điều trị)") : "") + ".";
      } catch (err) {
        state.psStatus = "Lỗi: " + (err && err.message ? err.message : String(err));
      } finally {
        state.psRunning = false;
        renderTab();
      }
    });
  }

  // ==================== 2. THÔNG BÁO 118 ĐƠN VỊ ====================
  function renderNoticeTab(body) {
    const today = G.ntFormatIso(new Date());
    const nextMonth = G.ntFormatIso(new Date(Date.now() + 30 * 86400000));
    body.innerHTML = `
      <div class="card col">
        <label class="lbl">Nội dung thông báo toàn tỉnh</label>
        <textarea id="ntContent" placeholder="Nhập nội dung thông báo mới..."></textarea>
        <div class="row">
          <div style="flex:1;"><label class="lbl">Từ ngày</label><input type="date" id="ntFrom" value="${today}"></div>
          <div style="flex:1;"><label class="lbl">Đến ngày</label><input type="date" id="ntTo" value="${nextMonth}"></div>
        </div>
        <div class="row">
          <div style="flex:1;"><label class="lbl">Đơn vị lưu gốc</label><input type="text" id="ntDvtt" value="${esc(G.NOTICE_DEFAULT_UNIT || "74066")}"></div>
          <label class="chk-row" style="margin-top:16px;"><input type="checkbox" id="ntExpire" checked> Vô hiệu lực TB cũ (n-1)</label>
        </div>
        <div class="row">
          <button class="btn" id="ntScan" ${state.ntRunning ? "disabled" : ""}>🔎 Quét TB đang chạy</button>
          <button class="btn btn-primary" id="ntPublish" style="flex:1;" ${state.ntRunning ? "disabled" : ""}>📢 Cập nhật thông báo</button>
        </div>
        <div class="status-box" id="ntStatus">${esc(state.ntStatus || "Quét để xem đơn vị nào đang cài thông báo hiệu lực, hoặc cập nhật thông báo mới.")}</div>
      </div>
      <div id="ntList"></div>
    `;
    const renderScanned = () => {
      const el = $("#ntList");
      if (!el) return;
      el.innerHTML = (state.ntScanned || []).map((n) => `
        <div class="card">
          <div class="row" style="justify-content:space-between;">
            <b>${esc(n.dvtt)}${n.tenDonVi ? " — " + esc(n.tenDonVi) : ""}</b>
            <span class="chip ${n.toanTinh ? "chip-red" : "chip-blue"}">${n.toanTinh ? "Toàn tỉnh" : "Đơn vị"}</span>
          </div>
          <div class="ps-meta">ID: ${esc(n.id)} · ${esc(n.fromDate)} → ${esc(n.toDate)}</div>
          <div style="margin-top:4px;font-size:13px;">${esc(n.content)}</div>
        </div>
      `).join("");
    };
    renderScanned();

    $("#ntScan").addEventListener("click", async () => {
      state.ntRunning = true; state.ntStatus = "Đang quét thông báo trên toàn bộ đơn vị…"; renderTab();
      try {
        const units = await ensureUnits();
        const res = await G.scanActiveNoticesAcrossUnits({
          fetchFn: apiFetch, origin: ORIGIN, units,
          onProgress: (p) => {
            const st = $("#ntStatus");
            if (st) st.textContent = "Đang quét " + p.done + "/" + p.total + " đơn vị…";
          },
        });
        state.ntScanned = res.active || [];
        state.ntStatus = "Tìm thấy " + state.ntScanned.length + " thông báo đang hiệu lực trên " + units.length + " đơn vị.";
      } catch (err) {
        state.ntStatus = "Lỗi: " + (err && err.message ? err.message : String(err));
      } finally { state.ntRunning = false; renderTab(); }
    });

    $("#ntPublish").addEventListener("click", async () => {
      const content = $("#ntContent").value.trim();
      const fromDate = $("#ntFrom").value;
      const toDate = $("#ntTo").value;
      const dvtt = $("#ntDvtt").value.trim() || G.NOTICE_DEFAULT_UNIT || "74066";
      const expireExisting = $("#ntExpire").checked;
      if (!content) { state.ntStatus = "Chưa nhập nội dung thông báo."; renderTab(); return; }
      if (!confirm("Cập nhật thông báo mới tại đơn vị " + dvtt + (expireExisting ? " và vô hiệu lực thông báo cũ về n-1?" : "?"))) return;
      state.ntRunning = true; state.ntStatus = "Đang xử lý cập nhật thông báo…"; renderTab();
      try {
        const units = await ensureUnits();
        const res = await G.publishGlobalNotice({
          fetchFn: apiFetch, origin: ORIGIN, dvtt, content, fromDate, toDate, expireExisting, units,
          onProgress: (p) => { const st = $("#ntStatus"); if (st) st.textContent = p.stage || "Đang chạy…"; },
        });
        state.ntStatus = "Thành công (" + (res.mode === "updated" ? "ghi đè ID " + res.noticeId : "thêm mới") +
          ", đã vô hiệu lực " + (res.expired ? res.expired.length : 0) + " TB cũ).\nBanner hiện tại: " + (res.liveBanner || "(trống)");
      } catch (err) {
        state.ntStatus = "Lỗi: " + (err && err.message ? err.message : String(err));
      } finally { state.ntRunning = false; renderTab(); }
    });
  }

  // ==================== 3. NHÂN VIÊN ====================
  function renderStaffTab(body) {
    const defaultPw = "Vnpt@" + new Date().getFullYear();
    body.innerHTML = `
      <div class="card col">
        <div class="row">
          <div style="flex:1;">
            <label class="lbl">Chuyển nhanh sang đơn vị (tùy chọn)</label>
            <input type="text" id="stUnit" placeholder="VD: 74066 (để trống = đơn vị hiện tại)">
          </div>
          <button class="btn" id="stSwitch" style="margin-top:18px;">Đổi ĐV</button>
        </div>
        <div class="row">
          <button class="btn btn-primary" id="stLoad" style="flex:1;" ${state.stRunning ? "disabled" : ""}>📥 Tải danh sách nhân viên</button>
        </div>
        <input type="text" id="stSearch" placeholder="Tìm tên hoặc tài khoản nhân viên...">
        <label class="lbl">Mật khẩu mới (để trống = His@2016)</label>
        <input type="text" id="stPw" value="${defaultPw}">
        <div class="list-scroll" id="stListBox"></div>
        <div class="row">
          <button class="btn btn-warn" id="stRun" style="flex:1;" ${state.stRunning ? "disabled" : ""}>🔑 Đặt / Reset mật khẩu (${state.stSelected.size})</button>
        </div>
        <div class="status-box" id="stStatus">${esc(state.stStatus || "Bấm Tải danh sách nhân viên để bắt đầu.")}</div>
        ${state.stLog.length ? `<div class="log-box">${esc(state.stLog.join("\n"))}</div>` : ""}
      </div>
    `;
    const renderStaffList = () => {
      const box = $("#stListBox");
      if (!box) return;
      const q = G.staffNorm($("#stSearch").value || "");
      const filtered = state.stList.filter((e) => !q || G.staffNorm(e.name + " " + e.username).includes(q));
      if (!filtered.length) { box.innerHTML = "<div class='list-item' style='color:var(--muted)'>Chưa có dữ liệu.</div>"; return; }
      box.innerHTML = filtered.slice(0, 150).map((e) => {
        const key = G.staffKey(e);
        const checked = state.stSelected.has(key) ? "checked" : "";
        return `<label class="list-item"><input type="checkbox" data-st="${esc(key)}" ${checked}><div><b>${esc(e.name)}</b><div class="ps-meta">${esc(e.username)} · Mã NV: ${esc(e.employeeCode || "—")}</div></div></label>`;
      }).join("");
    };
    renderStaffList();
    $("#stSearch").addEventListener("input", renderStaffList);
    $("#stListBox").addEventListener("change", (e) => {
      const cb = e.target.closest("[data-st]");
      if (!cb) return;
      if (cb.checked) state.stSelected.add(cb.dataset.st);
      else state.stSelected.delete(cb.dataset.st);
      $("#stRun").textContent = "🔑 Đặt / Reset mật khẩu (" + state.stSelected.size + ")";
    });
    $("#stSwitch").addEventListener("click", async () => {
      const ma = $("#stUnit").value.trim();
      if (!ma) return;
      try {
        await G.switchYearEndUnit(apiFetch, ORIGIN, ma);
        state.stStatus = "Đã chuyển phiên sang đơn vị " + ma + ". Bấm Tải danh sách nhân viên.";
        state.stList = []; state.stSelected.clear();
        renderTab();
      } catch (err) { state.stStatus = "Lỗi đổi đơn vị: " + err.message; renderTab(); }
    });
    $("#stLoad").addEventListener("click", async () => {
      state.stRunning = true; state.stStatus = "Đang tải danh sách nhân viên…"; renderTab();
      try {
        const url = ORIGIN + "/web_his/danhsachnhanvien?filterscount=0&groupscount=0&pagenum=0&pagesize=2000&recordstartindex=0&recordendindex=2000&_=" + Date.now();
        const r = await apiFetch(url);
        const j = await r.json();
        const rows = Array.isArray(j) ? j : (j && (j.rows || j.Rows || j.data) || []);
        state.stList = G.dedupeStaff(rows.map((row) => G.staffItemFromApiRow(row)).filter((x) => x && x.username));
        state.stSelected.clear();
        state.stStatus = "Đã tải " + state.stList.length + " nhân viên.";
      } catch (err) {
        state.stStatus = "Lỗi tải nhân viên: " + (err && err.message ? err.message : String(err));
      } finally { state.stRunning = false; renderTab(); }
    });
    $("#stRun").addEventListener("click", async () => {
      const targets = state.stList.filter((e) => state.stSelected.has(G.staffKey(e)));
      if (!targets.length) { state.stStatus = "Chưa chọn nhân viên nào."; renderTab(); return; }
      const customPw = $("#stPw").value.trim();
      const val = G.validateStaffCustomPassword(customPw);
      if (!val.ok) { state.stStatus = val.message; renderTab(); return; }
      if (!confirm("Đặt mật khẩu cho " + targets.length + " tài khoản?")) return;
      state.stRunning = true; state.stLog = []; state.stStatus = "Đang xử lý…"; renderTab();
      let ok = 0, fail = 0;
      for (const emp of targets) {
        try {
          const resetUrl = G.staffResetApiUrl(emp);
          if (!resetUrl) throw new Error("Thiếu mã NV hoặc mã phòng ban");
          const r1 = await apiFetch(ORIGIN + resetUrl);
          if (!r1.ok) throw new Error("reset_matkhau HTTP " + r1.status);
          if (customPw) {
            const bodyStr = G.staffChangePasswordBody(emp.username, customPw);
            const r2 = await apiFetch(ORIGIN + "/web_his/doimatkhauthanhvien", {
              method: "POST",
              headers: { "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8" },
              body: bodyStr,
            });
            if (!r2.ok) throw new Error("doimatkhauthanhvien HTTP " + r2.status);
          }
          ok++;
          state.stLog.push("✓ " + emp.username + " (" + emp.name + ")");
        } catch (err) {
          fail++;
          state.stLog.push("✗ " + emp.username + ": " + (err && err.message ? err.message : String(err)));
        }
      }
      state.stRunning = false;
      state.stStatus = "Xong: Thành công " + ok + ", Lỗi " + fail + ".";
      renderTab();
    });
  }

  // ==================== 4. THAM SỐ ĐƠN VỊ ====================
  function renderParamTab(body) {
    body.innerHTML = `
      <div class="card col">
        <div class="row">
          <div style="flex:1;"><label class="lbl">Mã tham số *</label><input type="text" id="pmCode" placeholder="VD: 86237"></div>
          <div style="flex:1;"><label class="lbl">Giá trị (hỗ trợ {ma}) *</label><input type="text" id="pmVal" placeholder="VD: 1 hoặc {ma}27"></div>
        </div>
        <label class="lbl">Tên tham số (khi thêm mới)</label>
        <input type="text" id="pmName" placeholder="Tên tham số đơn vị">
        <div class="row">
          <input type="text" id="pmSearch" placeholder="Lọc đơn vị..." style="flex:1;">
          <label class="chk-row"><input type="checkbox" id="pmAll"> All</label>
        </div>
        <div class="list-scroll" id="pmUnits"></div>
        <div class="row">
          <button class="btn btn-primary" id="pmRun" style="flex:1;" ${state.pmRunning ? "disabled" : ""}>⚙️ Thêm / Sửa (${state.pmSelected.size})</button>
          <button class="btn btn-warn" id="pmRollback" ${state.pmRunning ? "disabled" : ""}>↩ Rollback</button>
        </div>
        <div class="status-box" id="pmStatus">${esc(state.pmStatus || "Chọn đơn vị và nhập tham số.")}</div>
        ${state.pmLog.length ? `<div class="log-box">${esc(state.pmLog.slice(-40).join("\n"))}</div>` : ""}
      </div>
    `;
    const renderUnitList = () => {
      const box = $("#pmUnits");
      if (!box) return;
      const filtered = G.filterYearEndUnits(state.units, $("#pmSearch").value || "", 0);
      box.innerHTML = filtered.map((u) => {
        const chk = state.pmSelected.has(u.ma) ? "checked" : "";
        return `<label class="list-item"><input type="checkbox" data-pm="${esc(u.ma)}" ${chk}><span><b>${esc(u.ma)}</b> — ${esc(u.ten)}</span></label>`;
      }).join("");
      const st = G.yearEndCheckAllState(state.pmSelected, filtered);
      $("#pmAll").checked = st.checked;
      $("#pmRun").textContent = "⚙️ Thêm / Sửa (" + state.pmSelected.size + ")";
    };
    renderUnitList();
    $("#pmSearch").addEventListener("input", renderUnitList);
    $("#pmAll").addEventListener("change", () => {
      const filtered = G.filterYearEndUnits(state.units, $("#pmSearch").value || "", 0);
      state.pmSelected = G.applyYearEndCheckAll(state.pmSelected, filtered, $("#pmAll").checked);
      renderUnitList();
    });
    $("#pmUnits").addEventListener("change", (e) => {
      const cb = e.target.closest("[data-pm]");
      if (!cb) return;
      if (cb.checked) state.pmSelected.add(cb.dataset.pm);
      else state.pmSelected.delete(cb.dataset.pm);
      renderUnitList();
    });
    $("#pmRun").addEventListener("click", async () => {
      const maThamSo = $("#pmCode").value.trim();
      const tenThamSo = $("#pmName").value.trim();
      const giaTri = $("#pmVal").value.trim();
      const v = G.validateParamInput({ maThamSo, tenThamSo, giaTri });
      if (!v.ok) { state.pmStatus = v.errors.join(" "); renderTab(); return; }
      const units = G.selectedYearEndUnits(state.units, state.pmSelected);
      if (!units.length) { state.pmStatus = "Chưa chọn đơn vị nào."; renderTab(); return; }
      if (!confirm("Thêm/Sửa tham số " + maThamSo + " cho " + units.length + " đơn vị?")) return;
      state.pmRunning = true; state.pmStop = false; state.pmLog = []; state.pmStatus = "Đang chạy…"; renderTab();
      try {
        const res = await G.runParamBulk({
          fetchFn: apiFetch, origin: ORIGIN, units, input: v.value,
          isStopped: () => state.pmStop,
          log: (t) => state.pmLog.push(t),
          onProgress: (c) => { const s = $("#pmStatus"); if (s) s.textContent = "Đang chạy " + c.processed + "/" + c.total; },
        });
        const stored = loadStoredRollback();
        stored[maThamSo] = res.records || [];
        saveStoredRollback(stored);
        state.pmStatus = "Xong: Thêm " + res.added + ", Sửa " + res.updated + ", Giữ nguyên " + res.unchanged + ", Lỗi " + res.failed + ".";
      } catch (err) {
        state.pmStatus = "Lỗi: " + (err && err.message ? err.message : String(err));
      } finally { state.pmRunning = false; renderTab(); }
    });
    $("#pmRollback").addEventListener("click", async () => {
      const maThamSo = $("#pmCode").value.trim();
      if (!maThamSo) { state.pmStatus = "Nhập Mã tham số cần Rollback."; renderTab(); return; }
      const units = G.selectedYearEndUnits(state.units, state.pmSelected);
      if (!units.length) { state.pmStatus = "Chưa chọn đơn vị nào."; renderTab(); return; }
      if (!confirm("Rollback tham số " + maThamSo + " (về giá trị cũ hoặc 0) cho " + units.length + " đơn vị?")) return;
      state.pmRunning = true; state.pmLog = []; state.pmStatus = "Đang Rollback…"; renderTab();
      try {
        const stored = loadStoredRollback();
        const prev = stored[maThamSo] || [];
        const res = await G.runParamRollbackBulk({
          fetchFn: apiFetch, origin: ORIGIN, units, maThamSo, previousRecords: prev,
          log: (t) => state.pmLog.push(t),
        });
        state.pmStatus = "Rollback xong: Thành công " + res.restored + ", Lỗi " + res.failed + ".";
      } catch (err) {
        state.pmStatus = "Lỗi Rollback: " + (err && err.message ? err.message : String(err));
      } finally { state.pmRunning = false; renderTab(); }
    });
  }

  // ==================== 5. THÊM GCS-GCT-GNO ====================
  function renderYearendTab(body) {
    const curYear = new Date().getFullYear();
    body.innerHTML = `
      <div class="card col">
        <div class="row">
          <label class="chk-row"><input type="checkbox" id="yeGno" checked> GNO</label>
          <label class="chk-row"><input type="checkbox" id="yeGcs"> GCS (7 số)</label>
          <label class="chk-row"><input type="checkbox" id="yeGct"> GCT (7 số)</label>
        </div>
        <div class="row">
          <div style="flex:1;"><label class="lbl">Năm đích</label><input type="number" id="yeYear" value="${curYear}"></div>
          <div style="flex:1;"><label class="lbl">Chữ số đuôi GNO</label>
            <select id="yeDigits"><option value="6" selected>6 số (1–999999)</option><option value="5">5 số (1–99999)</option></select>
          </div>
        </div>
        <div class="row">
          <input type="text" id="yeSearch" placeholder="Lọc đơn vị..." style="flex:1;">
          <label class="chk-row"><input type="checkbox" id="yeAll"> All</label>
        </div>
        <div class="list-scroll" id="yeUnits"></div>
        <div class="row">
          <button class="btn btn-primary" id="yeRun" style="flex:1;" ${state.yeRunning ? "disabled" : ""}>📅 Chạy (${state.yeSelected.size} ĐV)</button>
          <button class="btn btn-danger" id="yeStopBtn" ${state.yeRunning ? "" : "style='display:none'"}>■ Dừng</button>
        </div>
        <div class="status-box" id="yeStatus">${esc(state.yeStatus || "Chọn loại quyển, đơn vị và bấm Chạy (tự thêm tham số 86237/869994 nếu thiếu).")}</div>
        ${state.yeLog.length ? `<div class="log-box">${esc(state.yeLog.slice(-40).join("\n"))}</div>` : ""}
      </div>
    `;
    const yeUnitsList = () => state.units.filter((u) => u.ma !== "1");
    const renderUnitList = () => {
      const box = $("#yeUnits");
      if (!box) return;
      const filtered = G.filterYearEndUnits(yeUnitsList(), $("#yeSearch").value || "", 0);
      box.innerHTML = filtered.map((u) => {
        const chk = state.yeSelected.has(u.ma) ? "checked" : "";
        return `<label class="list-item"><input type="checkbox" data-ye="${esc(u.ma)}" ${chk}><span><b>${esc(u.ma)}</b> — ${esc(u.ten)}</span></label>`;
      }).join("");
      const st = G.yearEndCheckAllState(state.yeSelected, filtered);
      $("#yeAll").checked = st.checked;
      $("#yeRun").textContent = "📅 Chạy (" + state.yeSelected.size + " ĐV)";
    };
    renderUnitList();
    $("#yeSearch").addEventListener("input", renderUnitList);
    $("#yeAll").addEventListener("change", () => {
      const filtered = G.filterYearEndUnits(yeUnitsList(), $("#yeSearch").value || "", 0);
      state.yeSelected = G.applyYearEndCheckAll(state.yeSelected, filtered, $("#yeAll").checked);
      renderUnitList();
    });
    $("#yeUnits").addEventListener("change", (e) => {
      const cb = e.target.closest("[data-ye]");
      if (!cb) return;
      if (cb.checked) state.yeSelected.add(cb.dataset.ye);
      else state.yeSelected.delete(cb.dataset.ye);
      renderUnitList();
    });
    $("#yeStopBtn").addEventListener("click", () => { state.yeStop = true; });
    $("#yeRun").addEventListener("click", async () => {
      const bookTypes = { gno: $("#yeGno").checked, gcs: $("#yeGcs").checked, gct: $("#yeGct").checked };
      const targetYear = Number($("#yeYear").value) || curYear;
      const digits = $("#yeDigits").value;
      const units = G.selectedYearEndUnits(yeUnitsList(), state.yeSelected);
      if (!units.length) { state.yeStatus = "Chưa chọn đơn vị nào."; renderTab(); return; }
      if (!confirm("Tạo quyển năm " + targetYear + " cho " + units.length + " đơn vị?")) return;
      state.yeRunning = true; state.yeStop = false; state.yeLog = []; state.yeStatus = "Đang chạy…"; renderTab();
      try {
        const res = await G.runYearEndBulk({
          fetchFn: apiFetch, origin: ORIGIN, units, targetYear,
          template: Object.assign({}, G.YEAR_END_DEFAULT_TEMPLATE, {
            soChuSoSau: digits, soBatDau: "1",
            soKetThuc: digits === "5" ? "99999" : "999999", soHienTai: "1",
          }),
          bookTypes, allowAddMissingParams: true,
          today: G.yearEndTodayText(),
          isStopped: () => state.yeStop,
          log: (t) => state.yeLog.push(t),
          onProgress: (c) => { const s = $("#yeStatus"); if (s) s.textContent = G.yearEndBulkProgressText(c); },
        });
        state.yeStatus = "Xong: Thành công " + res.success + ", Đã có " + res.already + ", Lỗi " + res.failed +
          (res.restored ? " · Đã khôi phục đơn vị gốc " + res.originUnit : "");
      } catch (err) {
        state.yeStatus = "Lỗi: " + (err && err.message ? err.message : String(err));
      } finally { state.yeRunning = false; renderTab(); }
    });
  }

  renderTab();
})();
