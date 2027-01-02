// Chống tiêm trùng khi reload/cập nhật addon: bọc IIFE, guard theo
// phiên bản trên globalThis; tiêm lần hai cùng bản bỏ qua, bản mới ghi
// đè lên globalThis mà không khai báo lại const ở phạm vi toàn cục.
;(function () {
"use strict";
const __hisL3ModuleVersion = "0.79.0";
const __hisL3Modules = globalThis.__hisL3VdhToolModules ||
  (globalThis.__hisL3VdhToolModules = {});
if (__hisL3Modules.session === __hisL3ModuleVersion) return;
// Nhận diện các màn hình HIS và lưu tạm trong phiên trình duyệt cho
// His L3 - VDH Tool: cờ tự chạy khi chuyển từ DM - Tương tác thuốc sang
// DM - Dược - Vật tư, và kết quả gán gần nhất để xem lại mà không lấy lại
// danh mục. Content script không truy cập trực tiếp chrome.storage.session
// (Chrome báo "Access to storage is not allowed from this context" vì mặc
// định chỉ trusted context được dùng), nên mọi get/set/remove đi qua
// service worker bằng chrome.runtime.sendMessage; service worker mới là
// nơi chạm chrome.storage.session và mở quyền cho content script.
"use strict";

const HIS_ROUTES = {
  catalog: "/web_his/duocvattu",
  interaction: "/web_his/dmtuongtacthuoc",
  staff: "/web_his/nhanvien",
  dmdc: "/web_his/dmdc_vattu_soyte",
  ngoaidm: "/web_his/duocvattungoaidm",
  manufacturer: "/web_his/duoc_nhasx",
  yearend: "/web_his/dm_laigiaynghiom",
  params: "/web_his/cauhinhhoadondientu",
  notice: "/web_his/dmthongbao",
};
const AUTO_RUN_KEY = "hisL3ToolAdmin.autoRunCatalog";
const STAFF_AUTO_RUN_KEY = "hisL3ToolAdmin.autoRunStaff";
// Cờ quay về DM - Tương tác thuốc sau khi đã Load DM ở DM - Dược - Vật
// tư: lượt quay về này không tự Load lại (tránh vòng lặp); vào mới qua
// Menu/module thì không có cờ nên tự Load DM một lần.
const INTERACTION_RETURN_KEY = "hisL3ToolAdmin.interactionReturn";
const RESULT_KEY = "hisL3ToolAdmin.lastResult";
const RESULT_META_KEY = "hisL3ToolAdmin.lastResult.meta";
const RESULT_CHUNK_PREFIX = "hisL3ToolAdmin.lastResult.chunk.";
const RESULT_CHUNK_CHARS = 300000;
const WORKFLOW_KEY = "hisL3ToolAdmin.workflow";
const STAFF_API_RELOAD_KEY = "hisL3ToolAdmin.staffApiReload";
const STAFF_API_RELOAD_TTL_MS = 10 * 60 * 1000;
// Hàng chờ Thêm tương tác giữ qua reload một lần khi nút Thêm ẩn/disabled:
// chỉ khóa cặp (STT BYT + mã VT), lựa chọn và số đếm, không dữ liệu bệnh nhân.
const ADD_QUEUE_KEY = "hisL3ToolAdmin.addQueue";
const ADD_QUEUE_TTL_MS = 30 * 60 * 1000;
// Trạng thái tắt/mở sidepanel do người dùng chọn (chrome.storage.local):
// mặc định mở; người dùng tắt thì reload/chuyển trang không tự bật lại,
// bấm icon addon mới mở lại. Không còn popup trung gian.
const PANEL_HIDDEN_KEY = "hisL3VdhTool.panelHidden";
const TOGGLE_PANEL_MESSAGE_TYPE = "his-l3-vdh-tool.toggle-panel";
const SET_PANEL_MESSAGE_TYPE = "his-l3-vdh-tool.set-panel";
const AUTO_RUN_TTL_MS = 10 * 60 * 1000;

// Chỉ nhận route chuẩn một dấu gạch chéo. Dạng // (link ẩn) trả về null để
// addon không chạy và không dùng để vượt phân quyền.
// --- Kênh lưu qua service worker ---
// Content script gửi message; background.js nhận và thao tác
// chrome.storage.session. Chỉ cho phép khóa của chính addon.
const STORAGE_MESSAGE_TYPE = "his-l3-vdh-tool.storage";
const STORAGE_KEY_PREFIXES = ["hisL3ToolAdmin.", "hisL3VdhTool."];

function isAllowedStorageKey(key) {
  return typeof key === "string" && key.length > 0 && key.length < 300 &&
    STORAGE_KEY_PREFIXES.some((prefix) => key.startsWith(prefix));
}
function storageKeysOf(value) {
  if (Array.isArray(value)) return value;
  if (value && typeof value === "object") return Object.keys(value);
  return value === null || value === undefined ? [] : [value];
}

// Phía service worker: trả handler async(message) -> {ok, value|error}.
// Message lạ trả null để listener khác xử lý; khóa ngoài addon bị từ chối.
function createBackgroundStorageHandler(storageArea) {
  return async function handleStorageMessage(message) {
    if (!message || message.type !== STORAGE_MESSAGE_TYPE) return null;
    const op = message.op;
    try {
      if (!storageArea) throw new Error("chrome.storage.session không khả dụng");
      if (op === "get") {
        const keys = storageKeysOf(message.keys);
        if (!keys.length || !keys.every(isAllowedStorageKey)) {
          throw new Error("Khóa lưu trữ không thuộc His L3 - VDH Tool");
        }
        return { ok: true, value: await storageArea.get(message.keys) };
      }
      if (op === "set") {
        const values = message.values;
        const keys = storageKeysOf(values);
        if (!values || typeof values !== "object" || Array.isArray(values) ||
            !keys.length || !keys.every(isAllowedStorageKey)) {
          throw new Error("Khóa lưu trữ không thuộc His L3 - VDH Tool");
        }
        await storageArea.set(values);
        return { ok: true, value: null };
      }
      if (op === "remove") {
        const keys = storageKeysOf(message.keys);
        if (!keys.length || !keys.every(isAllowedStorageKey)) {
          throw new Error("Khóa lưu trữ không thuộc His L3 - VDH Tool");
        }
        await storageArea.remove(message.keys);
        return { ok: true, value: null };
      }
      throw new Error("Thao tác lưu trữ không hỗ trợ: " + String(op || ""));
    } catch (e) {
      return { ok: false, error: e && e.message ? e.message : String(e) };
    }
  };
}

// Phía content script: bọc sendMessage thành storageArea get/set/remove
// cùng giao diện chrome.storage.session để logic cũ dùng nguyên.
function createMessageStorageArea(sendMessage) {
  const call = async (payload) => {
    if (typeof sendMessage !== "function") {
      throw new Error("Không gửi được yêu cầu lưu trữ tới service worker");
    }
    const response = await sendMessage(
      Object.assign({ type: STORAGE_MESSAGE_TYPE }, payload));
    if (!response || response.ok !== true) {
      throw new Error(response && response.error
        ? response.error : "Service worker không trả kết quả lưu trữ");
    }
    return response.value;
  };
  return {
    get: (keys) => call({ op: "get", keys }),
    set: (values) => call({ op: "set", values }),
    remove: (keys) => call({ op: "remove", keys }),
  };
}

function pageKindFromPath(pathname) {
  const path = String(pathname || "");
  // Không chạy dạng // ở 3 route đặc quyền (chống vượt phân quyền).
  if (/^\/web_his\/\/+(?:duocvattu|dmtuongtacthuoc|nhanvien)\/?$/i.test(path)) {
    return null;
  }
  if (/^\/web_his\/duocvattu\/?$/.test(path)) return "catalog";
  if (/^\/web_his\/dmtuongtacthuoc\/?$/.test(path)) return "interaction";
  if (/^\/web_his\/dmdc_vattu_soyte\/?$/.test(path)) return "dmdc";
  if (/^\/web_his\/duocvattungoaidm\/?$/.test(path)) return "ngoaidm";
  if (/^\/web_his\/nhanvien\/?$/.test(path)) return "staff";
  if (/^\/web_his\/dm_laigiaynghiom\/?$/.test(path)) return "yearend";
  if (/^\/web_his\/cauhinhhoadondientu\/?$/.test(path)) return "params";
  if (/^\/web_his\/dmthongbao\/?$/.test(path)) return "notice";
  if (/^\/web_his\/duoc_nhasx\/?$/.test(path)) return "manufacturer";
  // 0.61+: mọi trang HIS còn lại (kể cả /web_his/, menu HIS mở dạng
  // /web_his//tiepnhannhapvien hoặc đường dẫn con) vẫn hiện sidebar (kind "other").
  if (/^\/web_his(\/|$)/i.test(path)) return "other";
  return null;
}

function screenLabel(kind) {
  if (kind === "catalog") return "Đang ở màn hình: DM - Dược - Vật tư";
  if (kind === "interaction") return "Đang ở màn hình: DM - Tương tác thuốc";
  if (kind === "dmdc") return "Đang ở màn hình: DMDC SYT";
  if (kind === "ngoaidm") return "Đang ở màn hình: Dược vật tư ngoài DM BHYT";
  if (kind === "staff") return "Đang ở màn hình: DM - Nhân viên";
  if (kind === "yearend") {
    return "Đang ở màn hình: Quyển lai giấy nghỉ ốm";
  }
  if (kind === "params") {
    return "Đang ở màn hình: Tham số đơn vị (HĐĐT)";
  }
  if (kind === "notice") {
    return "Đang ở màn hình: Danh mục thông báo";
  }
  if (kind === "manufacturer") return "Đang ở màn hình: Nhà sản xuất";
  if (kind === "other") return "Đang ở màn hình HIS";
  return "";
}

// Mặc định sidepanel mở; chỉ ẩn khi người dùng đã tắt (lưu panelHidden=true).
function panelVisibleFromSaved(saved) {
  return !(saved && saved[PANEL_HIDDEN_KEY] === true);
}

// Phân loại tab khi bấm icon addon: đúng menu HIS được hỗ trợ thì
// tắt/mở sidepanel ngay trong tab; trang HIS khác thì mở DM - Nhân viên
// (route chuẩn) để sidepanel hiện ở đó; trang không phải HIS thì không làm gì.
function classifyActionTab(url) {
  let parsed;
  try { parsed = new URL(String(url || "")); } catch (_) {
    return { kind: null, origin: "", isHis: false };
  }
  if (!/^https?:$/.test(parsed.protocol)) {
    return { kind: null, origin: "", isHis: false };
  }
  const kind = pageKindFromPath(parsed.pathname);
  const isHis = parsed.pathname.startsWith("/web_his/") ||
    /(^|\.)vnpthis\.vn$/i.test(parsed.hostname) ||
    /(^|\.)vncare\.vn$/i.test(parsed.hostname);
  return { kind, origin: parsed.origin, isHis };
}

// Logic bấm icon (background.js gắn API Chrome thật vào deps):
// - Đúng menu: gửi lệnh toggle cho content script; chưa có content
//   (trang mở trước khi cài/cập nhật addon) thì tiêm panel rồi mở thẳng.
// - Trang HIS khác: bỏ trạng thái tắt, đặt cờ tự load Nhân viên, chuyển
//   cùng tab sang route chuẩn /web_his/nhanvien, sidepanel tự hiện ở đó.
// - Không phải HIS: không popup, không điều hướng.
function createActionClickHandler(deps) {
  return async function handleActionClick(tab) {
    const info = classifyActionTab(tab && tab.url);
    if (!tab || tab.id === undefined || tab.id === null) {
      return { ok: false, reason: "no-tab" };
    }
    if (info.kind) {
      try {
        const res = await deps.sendToggle(tab.id);
        if (res && res.ok) return { ok: true, visible: res.visible };
        throw new Error("content chưa nhận lệnh toggle");
      } catch (_) {
        try {
          await deps.injectPanel(tab.id);
          const res = await deps.sendSetVisible(tab.id, true);
          return { ok: true, visible: !res || res.visible !== false,
            injected: true };
        } catch (_) {
          // Content cũ mồ côi sau cập nhật addon: tải lại tab một lần để
          // content script bản mới chạy sạch, không ghi lỗi đỏ.
          try {
            if (deps.reloadTab) {
              await deps.reloadTab(tab.id);
              return { ok: true, reloaded: true };
            }
          } catch (_) { /* bỏ qua */ }
          return { ok: false, reason: "inject-failed" };
        }
      }
    }
    if (info.isHis && info.origin) {
      try {
        await deps.setPanelHidden(false);
        await deps.setStaffAutoRun();
        await deps.navigate(tab.id, routeUrl(info.origin, "staff"));
        return { ok: true, navigated: "staff" };
      } catch (_) {
        return { ok: false, reason: "navigate-failed" };
      }
    }
    return { ok: false, reason: "unsupported" };
  };
}

function routeUrl(origin, kind) {
  const route = HIS_ROUTES[kind];
  if (!route) return "";
  return String(origin || "").replace(/\/$/, "") + route;
}

// Cờ tự chạy: đặt trước khi chuyển trang, tới nơi dùng đúng một lần rồi xóa.
function setAutoRun(storage, now) {
  try {
    storage.setItem(AUTO_RUN_KEY, JSON.stringify({ at: now || Date.now() }));
    return true;
  } catch (e) {
    return false;
  }
}

function consumeAutoRun(storage, now) {
  let raw = null;
  try {
    raw = storage.getItem(AUTO_RUN_KEY);
    if (raw !== null && raw !== undefined) storage.removeItem(AUTO_RUN_KEY);
  } catch (e) {
    return false;
  }
  if (!raw) return false;
  try {
    const parsed = JSON.parse(raw);
    const at = Number(parsed && parsed.at);
    if (!at) return false;
    return Math.abs((now || Date.now()) - at) <= AUTO_RUN_TTL_MS;
  } catch (e) {
    return false;
  }
}

function clearAutoRun(storage) {
  try { storage.removeItem(AUTO_RUN_KEY); } catch (e) { /* bỏ qua */ }
}

// Đóng gói kết quả gọn để vừa sessionStorage: bỏ cơ chế/hậu quả/xử trí/
// Tác dụng soạn sẵn (lấy lại từ dữ liệu BYT theo STT khi mở lại).
const PAIR_COMPACT_FIELDS = [
  "sttByt", "muc", "hoatChat1", "maVt1", "tenThuoc1", "hoatChatDm1",
  "hamLuong1", "dvt1", "loaiThuoc1", "hoatChat2", "maVt2", "tenThuoc2", "hoatChatDm2",
  "hamLuong2", "dvt2", "loaiThuoc2", "cachKhop",
];

function packResult(state) {
  return {
    v: 1,
    unitName: state.unitName || "",
    takenAt: state.takenAt ? new Date(state.takenAt).toISOString() : null,
    catalogCount: state.catalogCount !== undefined && state.catalogCount !== null
      ? state.catalogCount : (state.catalog ? state.catalog.length : 0),
    duplicates: state.duplicates || 0,
    summary: state.summary || null,
    review: state.review || [],
    pairRows: (state.pairRows || []).map((row) => {
      const compact = {};
      for (const field of PAIR_COMPACT_FIELDS) compact[field] = row[field] || "";
      return compact;
    }),
  };
}

function unpackResult(data, bytPairs) {
  if (!data || data.v !== 1 || !Array.isArray(data.pairRows) || !data.summary) {
    return null;
  }
  const bytByStt = new Map((bytPairs || []).map((p) => [String(p.stt), p]));
  const pairRows = data.pairRows.map((row) => {
    const byt = bytByStt.get(String(row.sttByt)) || {};
    return Object.assign({}, row, {
      coChe: byt.coChe || "",
      hauQua: byt.hauQua || "",
      xuTri: byt.xuTri || "",
      tacDung: byt.muc
        ? (typeof buildTacDung === "function" ? buildTacDung(byt)
          : "[" + byt.muc + "] Hậu quả: " + byt.hauQua + " Xử trí: " + byt.xuTri +
            " (Cặp số " + byt.stt + ", Quyết định 5948/QĐ-BYT)")
        : "",
    });
  });
  return {
    unitName: data.unitName || "",
    takenAt: data.takenAt ? new Date(data.takenAt) : null,
    catalogCount: data.catalogCount || 0,
    duplicates: data.duplicates || 0,
    summary: data.summary,
    review: Array.isArray(data.review) ? data.review : [],
    pairRows,
  };
}

function saveResult(storage, state) {
  try {
    storage.setItem(RESULT_KEY, JSON.stringify(packResult(state)));
    return true;
  } catch (e) {
    return false;
  }
}

function loadResult(storage, bytPairs) {
  try {
    const raw = storage.getItem(RESULT_KEY);
    if (!raw) return null;
    return unpackResult(JSON.parse(raw), bytPairs);
  } catch (e) {
    return null;
  }
}

// --- Bản bất đồng bộ qua service worker (truyền qua điều hướng cùng tab) ---
// storageArea có get/set/remove trả Promise (kênh message tới service worker).
async function setAutoRunAsync(storageArea, now) {
  try {
    await storageArea.set({ [AUTO_RUN_KEY]: { at: now || Date.now() } });
    return true;
  } catch (e) { return false; }
}

async function consumeAutoRunAsync(storageArea, now) {
  let value = null;
  try {
    const got = await storageArea.get(AUTO_RUN_KEY);
    value = got ? got[AUTO_RUN_KEY] : null;
    if (value !== null && value !== undefined) {
      await storageArea.remove(AUTO_RUN_KEY);
    }
  } catch (e) { return false; }
  const at = Number(value && value.at);
  if (!at) return false;
  return Math.abs((now || Date.now()) - at) <= AUTO_RUN_TTL_MS;
}

async function clearAutoRunAsync(storageArea) {
  try { await storageArea.remove(AUTO_RUN_KEY); } catch (e) { /* bỏ qua */ }
}

// Cờ tự vào DM - Nhân viên: panel/popup đặt trước khi mở tab route chuẩn
// /web_his/nhanvien, tab mới dùng đúng một lần rồi tự load danh sách.
// Vào thẳng route cũng tự load, cờ chỉ ghi nhận ý định mở từ module.
async function setStaffAutoRunAsync(storageArea, now) {
  try {
    await storageArea.set({ [STAFF_AUTO_RUN_KEY]: { at: now || Date.now() } });
    return true;
  } catch (e) { return false; }
}

async function consumeStaffAutoRunAsync(storageArea, now) {
  let value = null;
  try {
    const got = await storageArea.get(STAFF_AUTO_RUN_KEY);
    value = got ? got[STAFF_AUTO_RUN_KEY] : null;
    if (value !== null && value !== undefined) {
      await storageArea.remove(STAFF_AUTO_RUN_KEY);
    }
  } catch (e) { return false; }
  const at = Number(value && value.at);
  if (!at) return false;
  return Math.abs((now || Date.now()) - at) <= AUTO_RUN_TTL_MS;
}

async function clearStaffAutoRunAsync(storageArea) {
  try { await storageArea.remove(STAFF_AUTO_RUN_KEY); } catch (e) { /* bỏ qua */ }
}

// Cờ quay về Tương tác thuốc sau Load DM ở trang dược vật tư: đặt trước
// khi chuyển cùng tab về, trang đích dùng đúng một lần rồi xóa để không
// tự Load lại; hết hạn theo cùng TTL cờ tự chạy.
async function setInteractionReturnAsync(storageArea, now) {
  try {
    await storageArea.set({ [INTERACTION_RETURN_KEY]: { at: now || Date.now() } });
    return true;
  } catch (e) { return false; }
}
async function consumeInteractionReturnAsync(storageArea, now) {
  let value = null;
  try {
    const got = await storageArea.get(INTERACTION_RETURN_KEY);
    value = got ? got[INTERACTION_RETURN_KEY] : null;
    if (value !== null && value !== undefined) {
      await storageArea.remove(INTERACTION_RETURN_KEY);
    }
  } catch (e) { return false; }
  const at = Number(value && value.at);
  if (!at) return false;
  return Math.abs((now || Date.now()) - at) <= AUTO_RUN_TTL_MS;
}
async function clearInteractionReturnAsync(storageArea) {
  try { await storageArea.remove(INTERACTION_RETURN_KEY); } catch (e) { /* bỏ qua */ }
}

// Kết quả 4.576 cặp không ghi một cục qua kênh lưu trữ (dễ vượt
// giới hạn một mục): JSON gọn được chia mảnh 300.000 ký tự, ghi các mảnh
// theo thế hệ mới trước rồi mới ghi meta; đọc ghép đủ mảnh mới mở kết quả.
// Nhờ vậy truyền qua điều hướng cùng một tab vẫn chắc chắn, lỗi ghi báo
// đúng nguyên nhân kèm dung lượng/số mảnh thay vì chỉ trả false.
async function saveResultDetailedAsync(storageArea, state) {
  const packed = packResult(state);
  const json = JSON.stringify(packed);
  const chunks = [];
  for (let i = 0; i < json.length; i += RESULT_CHUNK_CHARS) {
    chunks.push(json.slice(i, i + RESULT_CHUNK_CHARS));
  }
  const generation = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const keys = chunks.map((_, i) => RESULT_CHUNK_PREFIX + generation + "." + i);
  let oldMeta = null;
  try {
    const got = await storageArea.get(RESULT_META_KEY);
    oldMeta = got ? got[RESULT_META_KEY] : null;
    for (let i = 0; i < chunks.length; i++) {
      await storageArea.set({ [keys[i]]: chunks[i] });
    }
    await storageArea.set({ [RESULT_META_KEY]: {
      v: 2, generation, chunks: chunks.length, chars: json.length,
      pairCount: packed.pairRows.length, savedAt: Date.now(),
    } });
    await storageArea.remove(RESULT_KEY).catch(() => {});
    if (oldMeta && oldMeta.generation && oldMeta.chunks) {
      const oldKeys = Array.from({ length: oldMeta.chunks }, (_, i) =>
        RESULT_CHUNK_PREFIX + oldMeta.generation + "." + i);
      await storageArea.remove(oldKeys).catch(() => {});
    }
    return { ok: true, chars: json.length, chunks: chunks.length,
      pairCount: packed.pairRows.length, error: "" };
  } catch (e) {
    await storageArea.remove(keys).catch(() => {});
    return { ok: false, chars: json.length, chunks: chunks.length,
      pairCount: packed.pairRows.length,
      error: e && e.message ? e.message : String(e) };
  }
}

async function saveResultAsync(storageArea, state) {
  return (await saveResultDetailedAsync(storageArea, state)).ok;
}

async function loadResultAsync(storageArea, bytPairs) {
  try {
    const got = await storageArea.get(RESULT_META_KEY);
    const meta = got ? got[RESULT_META_KEY] : null;
    if (meta && meta.v === 2 && meta.generation && meta.chunks) {
      let json = "";
      for (let i = 0; i < meta.chunks; i++) {
        const key = RESULT_CHUNK_PREFIX + meta.generation + "." + i;
        const part = await storageArea.get(key);
        if (!part || typeof part[key] !== "string") return null;
        json += part[key];
      }
      if (meta.chars && json.length !== meta.chars) return null;
      return unpackResult(JSON.parse(json), bytPairs);
    }
    const legacy = await storageArea.get(RESULT_KEY);
    return unpackResult(legacy ? legacy[RESULT_KEY] : null, bytPairs);
  } catch (e) { return null; }
}

// Tiến trình Tương tác thuốc giữ xuyên điều hướng cùng một tab:
// load (Load DM) -> add (Thêm tương tác) -> done (Thành công).
async function saveWorkflowAsync(storageArea, workflow) {
  try {
    await storageArea.set({ [WORKFLOW_KEY]: Object.assign({}, workflow,
      { at: Date.now() }) });
    return true;
  } catch (e) { return false; }
}
async function loadWorkflowAsync(storageArea) {
  try {
    const got = await storageArea.get(WORKFLOW_KEY);
    const wf = got ? got[WORKFLOW_KEY] : null;
    return wf && ["load", "add", "done"].includes(wf.step) ? wf : null;
  } catch (e) { return null; }
}
async function clearWorkflowAsync(storageArea) {
  try { await storageArea.remove(WORKFLOW_KEY); } catch (e) { /* bỏ qua */ }
}


// Hàng chờ Thêm tương tác: lưu lựa chọn + cặp còn lại + số đếm để reload
// trang một lần (nút Thêm ẩn/disabled) rồi tiếp tục đúng cặp đang thêm.
// reloadAttemptedKey ghi cặp đã reload: sau reload nút vẫn ẩn/disabled thì
// dừng, không reload vòng lặp cho cùng một cặp.
function normalizeAddQueue(value, now) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const at = Number(value.at);
  if (!at || Math.abs((now || Date.now()) - at) > ADD_QUEUE_TTL_MS) return null;
  const keys = (list) => Array.from(new Set((Array.isArray(list) ? list : [])
    .map((k) => String(k || "").trim()).filter(Boolean))).slice(0, 10000);
  const queueKeys = keys(value.queueKeys);
  const selectedKeys = keys(value.selectedKeys);
  if (!queueKeys.length) return null;
  const total = Math.max(queueKeys.length,
    Math.floor(Number(value.total) || 0));
  const success = Math.min(total, Math.max(0,
    Math.floor(Number(value.success) || 0)));
  const failed = Math.min(total - success, Math.max(0,
    Math.floor(Number(value.failed) || 0)));
  return { v: 1, at, queueKeys, selectedKeys, total, success, failed,
    currentKey: String(value.currentKey || queueKeys[0] || ""),
    reloadAttemptedKey: String(value.reloadAttemptedKey || "") };
}
async function saveAddQueueAsync(storageArea, queue, now) {
  try {
    const normalized = normalizeAddQueue(Object.assign({}, queue,
      { at: now || Date.now() }), now || Date.now());
    if (!normalized) return false;
    await storageArea.set({ [ADD_QUEUE_KEY]: normalized });
    return true;
  } catch (e) { return false; }
}
async function loadAddQueueAsync(storageArea, now) {
  try {
    const got = await storageArea.get(ADD_QUEUE_KEY);
    const queue = normalizeAddQueue(got ? got[ADD_QUEUE_KEY] : null, now);
    if (!queue && got && got[ADD_QUEUE_KEY]) {
      await storageArea.remove(ADD_QUEUE_KEY).catch(() => {});
    }
    return queue;
  } catch (e) { return null; }
}
async function clearAddQueueAsync(storageArea) {
  try { await storageArea.remove(ADD_QUEUE_KEY); } catch (e) { /* bỏ qua */ }
}

// Cờ tự reload trang Nhân viên đúng một lần để bắt API: sessionStorage
// sống qua reload cùng tab nên không vòng lặp; tải API thành công thì xóa.
function claimStaffApiReload(storage, now) {
  try {
    const raw = storage.getItem(STAFF_API_RELOAD_KEY);
    if (raw) {
      const at = Number(JSON.parse(raw).at);
      if (at && Math.abs((now || Date.now()) - at) <= STAFF_API_RELOAD_TTL_MS) {
        return false;
      }
    }
    storage.setItem(STAFF_API_RELOAD_KEY,
      JSON.stringify({ at: now || Date.now() }));
    return true;
  } catch (e) { return false; }
}
function clearStaffApiReload(storage) {
  try { storage.removeItem(STAFF_API_RELOAD_KEY); } catch (e) { /* bỏ qua */ }
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    HIS_ROUTES, STORAGE_MESSAGE_TYPE, isAllowedStorageKey,
    createBackgroundStorageHandler, createMessageStorageArea,
    AUTO_RUN_KEY, STAFF_AUTO_RUN_KEY, INTERACTION_RETURN_KEY,
    RESULT_KEY, RESULT_META_KEY,
    RESULT_CHUNK_PREFIX, RESULT_CHUNK_CHARS, WORKFLOW_KEY,
    STAFF_API_RELOAD_KEY, ADD_QUEUE_KEY, ADD_QUEUE_TTL_MS, AUTO_RUN_TTL_MS,
    pageKindFromPath, screenLabel, routeUrl,
    setAutoRun, consumeAutoRun, clearAutoRun,
    packResult, unpackResult, saveResult, loadResult,
    setAutoRunAsync, consumeAutoRunAsync, clearAutoRunAsync,
    setStaffAutoRunAsync, consumeStaffAutoRunAsync, clearStaffAutoRunAsync,
    setInteractionReturnAsync, consumeInteractionReturnAsync,
    clearInteractionReturnAsync,
    saveResultAsync, saveResultDetailedAsync, loadResultAsync,
    saveWorkflowAsync, loadWorkflowAsync, clearWorkflowAsync,
    claimStaffApiReload, clearStaffApiReload,
    normalizeAddQueue, saveAddQueueAsync, loadAddQueueAsync, clearAddQueueAsync,
    PANEL_HIDDEN_KEY, TOGGLE_PANEL_MESSAGE_TYPE, SET_PANEL_MESSAGE_TYPE,
    panelVisibleFromSaved, classifyActionTab, createActionClickHandler,
  };
}

Object.assign(globalThis, { HIS_ROUTES, AUTO_RUN_KEY, STAFF_AUTO_RUN_KEY, INTERACTION_RETURN_KEY, RESULT_KEY, RESULT_META_KEY, RESULT_CHUNK_PREFIX, RESULT_CHUNK_CHARS, WORKFLOW_KEY, STAFF_API_RELOAD_KEY, STAFF_API_RELOAD_TTL_MS, PANEL_HIDDEN_KEY, TOGGLE_PANEL_MESSAGE_TYPE, SET_PANEL_MESSAGE_TYPE, AUTO_RUN_TTL_MS, STORAGE_MESSAGE_TYPE, STORAGE_KEY_PREFIXES, isAllowedStorageKey, storageKeysOf, createBackgroundStorageHandler, createMessageStorageArea, pageKindFromPath, screenLabel, panelVisibleFromSaved, classifyActionTab, createActionClickHandler, routeUrl, setAutoRun, consumeAutoRun, clearAutoRun, PAIR_COMPACT_FIELDS, packResult, unpackResult, saveResult, loadResult, setAutoRunAsync, consumeAutoRunAsync, clearAutoRunAsync, setStaffAutoRunAsync, consumeStaffAutoRunAsync, clearStaffAutoRunAsync, setInteractionReturnAsync, consumeInteractionReturnAsync, clearInteractionReturnAsync, saveResultDetailedAsync, saveResultAsync, loadResultAsync, saveWorkflowAsync, loadWorkflowAsync, clearWorkflowAsync, claimStaffApiReload, clearStaffApiReload, normalizeAddQueue, saveAddQueueAsync, loadAddQueueAsync, clearAddQueueAsync });
__hisL3Modules.session = __hisL3ModuleVersion;
})();
