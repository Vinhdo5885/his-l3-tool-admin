// His L3 - VDH Tool 0.79 — Nhật ký/Log request-response + rollback
// theo tác vụ. Mọi giá trị nhạy cảm (token/cookie/mật khẩu/secret/
// Authorization/session/CCCD/SĐT/email/BHYT) che TRƯỚC khi lưu/hiển
// thị/xuất file. Log lưu bền có giới hạn số dòng + dung lượng.
"use strict";
if (typeof globalThis !== "undefined" &&
    globalThis.__hisL3AuditVersion === "0.79.0") {
  // đã nạp
} else {
if (typeof globalThis !== "undefined") {
  globalThis.__hisL3AuditVersion = "0.79.0";
}

const AUDIT_STORAGE_KEY = "hisL3VdhTool.auditLog.v1";
const AUDIT_LIMITS = { entries: 500, tasks: 60, chars: 1500000,
  fieldChars: 2000, responseChars: 2000 };
const AUDIT_FEATURES = {
  staff: "Nhân viên — Reset mật khẩu",
  interaction: "Dược — Thêm tương tác thuốc",
  dmdc: "Dược — Thêm thuốc DMDC SYT",
  ngoaidm: "Dược — Thêm Dược vật tư ngoài DM BHYT",
  yearend: "Thêm GCS-GCT-GNO — Tạo quyển số hàng loạt",
  params: "Tham số — Thêm / Sửa tham số đơn vị",
  patientSearch: "Tra cứu BN — Tìm BN đang khám liên đơn vị",
  notice: "Thông báo — Đăng & tắt thông báo toàn tỉnh",
  manufacturer: "Dược — Thêm nhà sản xuất",
  his: "HIS (trang tự gọi)",
  rollback: "Rollback",
  system: "Hệ thống",
};
const AUDIT_SENSITIVE_KEY =
  /(pass(word)?|matkhau|pwd|token|cookie|secret|authorization|auth|session|otp|cccd|cmnd|sdt|phone|email|bhyt|api[_-]?key|private|credential)/i;

function auditMask() { return "***đã che***"; }
function auditTruncate(text, max) {
  const s = String(text === null || text === undefined ? "" : text);
  const limit = max || AUDIT_LIMITS.fieldChars;
  return s.length > limit
    ? s.slice(0, limit) + "…(cắt, gốc " + s.length + " ký tự)" : s;
}
// Che theo dạng giá trị trong văn bản tự do (kể cả khóa generic).
function sanitizeAuditText(text, max) {
  let s = String(text === null || text === undefined ? "" : text);
  s = s.replace(/(authorization|cookie|set-cookie)\s*[:=]\s*[^\s;,\n]+/gi,
    "$1=" + auditMask());
  s = s.replace(/\bBearer\s+[A-Za-z0-9._~+/=-]+/g, "Bearer " + auditMask());
  s = s.replace(/([?&](?:token|access_token|refresh_token|password|matkhau|secret|session|auth|otp|api[_-]?key)=)[^&\s]*/gi,
    "$1" + auditMask());
  s = s.replace(/("(?:password|matkhau|token|secret|cookie|authorization|session|otp|api[_-]?key)"\s*:\s*")[^"]*(")/gi,
    "$1" + auditMask() + "$2");
  s = s.replace(/\b\d{12}\b/g, auditMask()); // CCCD 12 số
  s = s.replace(/\b0\d{9}\b/g, auditMask()); // SĐT VN
  s = s.replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g,
    auditMask());
  s = s.replace(/\b[A-Z]{2}\d{13}\b/g, auditMask()); // thẻ BHYT dạng chữ+số
  return auditTruncate(s, max);
}
function sanitizeAuditValue(key, value, max) {
  if (AUDIT_SENSITIVE_KEY.test(String(key || ""))) return auditMask();
  if (value === null || value === undefined) return "";
  if (typeof value === "object") {
    try { return sanitizeAuditText(JSON.stringify(value), max); }
    catch (_) { return auditMask(); }
  }
  return sanitizeAuditText(value, max);
}
function sanitizeAuditUrl(rawUrl) {
  const raw = String(rawUrl || "");
  try {
    const u = new URL(raw, "http://his.local");
    const params = [];
    u.searchParams.forEach((value, key) => {
      params.push(key + "=" + (AUDIT_SENSITIVE_KEY.test(key)
        ? auditMask() : sanitizeAuditText(value, 600)));
    });
    const path = u.pathname;
    return path + (params.length ? "?" + params.join("&") : "");
  } catch (_) {
    return sanitizeAuditText(raw, 800);
  }
}
function sanitizeAuditBody(body) {
  const raw = String(body === null || body === undefined ? "" : body);
  if (!raw) return "";
  const trimmed = raw.trim();
  if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
    try {
      const parsed = JSON.parse(trimmed);
      const walk = (v, key) => {
        if (AUDIT_SENSITIVE_KEY.test(String(key || ""))) return auditMask();
        if (Array.isArray(v)) return v.slice(0, 20).map((x) => walk(x, key));
        if (v && typeof v === "object") {
          const out = {};
          Object.keys(v).slice(0, 60).forEach((k) => { out[k] = walk(v[k], k); });
          return out;
        }
        return typeof v === "string" ? sanitizeAuditText(v, 300) : v;
      };
      return auditTruncate(JSON.stringify(walk(parsed, "")),
        AUDIT_LIMITS.fieldChars);
    } catch (_) { /* rơi xuống dạng text */ }
  }
  if (/(^|&)[^=&]+=/ .test(trimmed)) {
    return auditTruncate(trimmed.split("&").map((pair) => {
      const eq = pair.indexOf("=");
      if (eq < 0) return sanitizeAuditText(pair, 300);
      const key = pair.slice(0, eq);
      let value = pair.slice(eq + 1);
      try { value = decodeURIComponent(value.replace(/\+/g, " ")); }
      catch (_) { /* giữ nguyên */ }
      return key + "=" + (AUDIT_SENSITIVE_KEY.test(key)
        ? auditMask() : sanitizeAuditText(value, 600));
    }).join("&"), AUDIT_LIMITS.fieldChars);
  }
  return sanitizeAuditText(raw, AUDIT_LIMITS.fieldChars);
}
let auditSeq = 0;
function createAuditEntry(input) {
  const e = input || {};
  auditSeq += 1;
  return {
    id: e.id || ("log-" + Date.now().toString(36) + "-" + auditSeq),
    at: e.at || new Date().toISOString(),
    taskId: String(e.taskId || ""),
    feature: String(e.feature || "system"),
    kind: String(e.kind || "request"), // request|action|rollback|system
    label: sanitizeAuditText(e.label || "", 300),
    method: String(e.method || "").toUpperCase(),
    url: e.url ? sanitizeAuditUrl(e.url) : "",
    status: e.status === undefined || e.status === null
      ? null : Number(e.status),
    ok: e.ok === undefined ? null : !!e.ok,
    durationMs: e.durationMs === undefined || e.durationMs === null
      ? null : Math.max(0, Math.round(Number(e.durationMs) || 0)),
    requestBody: sanitizeAuditBody(e.requestBody),
    responseBody: sanitizeAuditText(e.responseBody,
      AUDIT_LIMITS.responseChars),
    detail: sanitizeAuditText(e.detail || "", 1000),
  };
}
function trimAuditEntries(entries, limits) {
  const lim = Object.assign({}, AUDIT_LIMITS, limits || {});
  let list = (Array.isArray(entries) ? entries : []).slice();
  const size = (e) => JSON.stringify(e).length;
  // Quá giới hạn: bỏ request đọc của trang HIS cũ nhất trước, giữ
  // log tác vụ/ghi/rollback để còn tra cứu + rollback.
  const droppable = (e) => e && e.feature === "his" &&
    e.kind === "request" && !e.taskId;
  while (list.length > lim.entries ||
      list.reduce((n, e) => n + size(e), 0) > lim.chars) {
    const idx = list.findIndex(droppable);
    list.splice(idx >= 0 ? idx : 0, 1);
  }
  return list;
}
function trimAuditTasks(tasks, limits) {
  const lim = Object.assign({}, AUDIT_LIMITS, limits || {});
  return (Array.isArray(tasks) ? tasks : []).slice(-lim.tasks);
}
function auditStripAccents(text) {
  return String(text || "").normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D")
    .toLowerCase();
}
function filterAuditEntries(entries, filter) {
  const f = filter || {};
  const q = auditStripAccents(f.query || "").trim();
  return (Array.isArray(entries) ? entries : []).filter((e) => {
    if (f.feature && f.feature !== "all" && e.feature !== f.feature) {
      return false;
    }
    if (f.kind && f.kind !== "all" && e.kind !== f.kind) return false;
    if (f.result === "ok" && e.ok !== true) return false;
    if (f.result === "error" && e.ok !== false) return false;
    if (f.taskId && e.taskId !== f.taskId) return false;
    if (!q) return true;
    const hay = auditStripAccents([e.at, e.feature, e.kind, e.label,
      e.method, e.url, e.status, e.detail, e.requestBody,
      e.responseBody].join(" "));
    return q.split(/\s+/).every((word) => hay.includes(word));
  });
}
function auditEntryDetailText(entry) {
  const e = entry || {};
  return [
    "Thời gian: " + (e.at || ""),
    "Tác vụ: " + (e.taskId || "(không thuộc đợt chạy)"),
    "Chức năng: " + (AUDIT_FEATURES[e.feature] || e.feature || ""),
    "Loại: " + (e.kind || ""),
    "Nội dung: " + (e.label || ""),
    e.method || e.url
      ? "Request: " + [e.method, e.url].filter(Boolean).join(" ") : "",
    e.requestBody ? "Request body: " + e.requestBody : "",
    e.status !== null && e.status !== undefined
      ? "Response HTTP: " + e.status +
        (e.durationMs !== null && e.durationMs !== undefined
          ? " · " + e.durationMs + " ms" : "") : "",
    e.responseBody ? "Response body: " + e.responseBody : "",
    e.detail ? "Chi tiết: " + e.detail : "",
    "Kết quả: " + (e.ok === true ? "Thành công"
      : e.ok === false ? "Lỗi" : "—"),
  ].filter(Boolean).join("\n");
}
function auditCsvCell(value) {
  let s = String(value === null || value === undefined ? "" : value);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return '"' + s.replace(/"/g, '""') + '"';
}
function auditEntriesCsv(entries) {
  const head = ["Thời gian", "Tác vụ", "Chức năng", "Loại", "Nội dung",
    "Method", "URL", "HTTP", "Kết quả", "ms", "Request body",
    "Response body", "Chi tiết"];
  const lines = [head.map(auditCsvCell).join(",")];
  for (const e of entries || []) {
    lines.push([e.at, e.taskId, AUDIT_FEATURES[e.feature] || e.feature,
      e.kind, e.label, e.method, e.url, e.status,
      e.ok === true ? "Thành công" : e.ok === false ? "Lỗi" : "",
      e.durationMs, e.requestBody, e.responseBody, e.detail]
      .map(auditCsvCell).join(","));
  }
  return "\uFEFF" + lines.join("\r\n") + "\r\n";
}
function auditLogFileName(date) {
  const d = date || new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return "His-L3-nhat-ky-" + d.getFullYear() + pad(d.getMonth() + 1) +
    pad(d.getDate()) + "-" + pad(d.getHours()) + pad(d.getMinutes()) +
    pad(d.getSeconds()) + ".csv";
}
// Lý do không rollback được theo chức năng: chỉ rollback khi thao tác
// ngược an toàn + xác định được + có trạng thái trước đã ghi.
function auditRollbackReason(feature) {
  return {
    staff: "Reset mật khẩu không rollback được: mật khẩu cũ không " +
      "được ghi lại (và không được ghi), HIS không có thao tác khôi " +
      "phục mật khẩu cũ. Cần reset lại/đặt mật khẩu mới theo quy trình.",
    interaction: "Thêm cặp tương tác chưa rollback tự động: chưa có " +
      "API xóa cặp đã xác minh từ HAR; nút Xóa trên form cần chọn " +
      "đúng dòng thủ công. Xóa tay trên màn DM - Tương tác thuốc.",
    dmdc: "Thêm thuốc DMDC SYT chưa rollback tự động: chưa có API " +
      "xóa thuốc đã xác minh từ HAR. Xóa/tạm ngưng tay trên màn DMDC SYT.",
    ngoaidm: "Thêm dược vật tư ngoài DM BHYT chưa rollback tự động: " +
      "chưa có API xóa đã xác minh từ HAR. Tạm ngưng tay trên màn " +
      "Dược vật tư ngoài DM BHYT.",
    manufacturer: "Thêm nhà sản xuất chưa rollback tự động: chưa có " +
      "API xóa nhà sản xuất đã xác minh. Tắt Enable tay ở DM Nhà sản xuất.",
  }[feature] || "Thao tác này không có thao tác ngược an toàn xác định được.";
}
// Kế hoạch rollback Cuối năm từ các mục đã ghi trạng thái trước:
// khôi phục tham số, tạm ngưng quyển đích đã kích hoạt/tạo, kích hoạt
// lại quyển cũ đã tạm ngưng. Quyển tạo mới không xóa được (chưa có API
// xóa) nên chỉ tạm ngưng — ghi rõ trong xem trước.
function planYearEndRollback(items) {
  const list = Array.isArray(items) ? items : [];
  const steps = [];
  for (const item of list) {
    if (!item || item.feature !== "yearend" || item.rolledBack) continue;
    const d = item.data || {};
    (d.paramChanges || []).forEach((c) => steps.push({
      type: "param", unitCode: d.unitCode, unitName: d.unitName || "",
      code: c.code, from: c.to, to: c.from,
      label: "[" + d.unitCode + "] Khôi phục tham số " + c.code +
        ": " + c.to + " → " + c.from,
    }));
    if (d.targetBook) steps.push({
      type: "deactivate-target", unitCode: d.unitCode,
      unitName: d.unitName || "", book: d.targetBook,
      created: !!d.created,
      label: "[" + d.unitCode + "] Tạm ngưng quyển đích " +
        (d.targetBook.tenQuyen || "") +
        (d.created ? " (quyển tạo mới không xóa được, chỉ tạm ngưng)" : ""),
    });
    (d.suspendedBooks || []).forEach((book) => steps.push({
      type: "reactivate-old", unitCode: d.unitCode,
      unitName: d.unitName || "", book,
      label: "[" + d.unitCode + "] Kích hoạt lại quyển cũ " +
        (book.tenQuyen || ""),
    }));
  }
  return steps;
}
function auditTaskRollbackSummary(task) {
  const items = (task && task.rollbackItems) || [];
  const pending = items.filter((i) => !i.rolledBack);
  const can = pending.filter((i) => i.canRollback);
  const cannot = pending.filter((i) => !i.canRollback);
  return { total: items.length, pending: pending.length,
    canRollback: can.length, cannotRollback: cannot.length,
    reasons: Array.from(new Set(cannot.map((i) => i.reason)
      .filter(Boolean))) };
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { AUDIT_STORAGE_KEY, AUDIT_LIMITS, AUDIT_FEATURES,
    sanitizeAuditText, sanitizeAuditValue, sanitizeAuditUrl,
    sanitizeAuditBody, createAuditEntry, trimAuditEntries,
    trimAuditTasks, filterAuditEntries, auditEntryDetailText,
    auditEntriesCsv, auditLogFileName, auditRollbackReason,
    planYearEndRollback, auditTaskRollbackSummary };
}
Object.assign(globalThis, { AUDIT_STORAGE_KEY, AUDIT_LIMITS,
  AUDIT_FEATURES, sanitizeAuditText, sanitizeAuditValue,
  sanitizeAuditUrl, sanitizeAuditBody, createAuditEntry,
  trimAuditEntries, trimAuditTasks, filterAuditEntries,
  auditEntryDetailText, auditEntriesCsv, auditLogFileName,
  auditRollbackReason, planYearEndRollback, auditTaskRollbackSummary });
}
