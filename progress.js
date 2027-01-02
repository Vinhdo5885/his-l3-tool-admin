// His L3 - VDH Tool 0.79 — tiến trình + xuất file lỗi dùng chung
// mọi chức năng: Nhân viên reset, Dược tương tác, Dược DMDC SYT,
// Cuối năm quyển. File lỗi CSV (BOM UTF-8, mở bằng Excel) gồm
// dòng/mục lỗi + lý do từng dòng.
"use strict";
if (typeof globalThis !== "undefined" &&
    globalThis.__hisL3ProgressVersion === "0.79.0") {
  // đã nạp
} else {
if (typeof globalThis !== "undefined") {
  globalThis.__hisL3ProgressVersion = "0.79.0";
}

const RUN_FEATURES = {
  staff: "Nhân viên — Reset mật khẩu",
  interaction: "Dược — Thêm tương tác thuốc",
  dmdc: "Dược — Thêm thuốc DMDC SYT",
  ngoaidm: "Dược — Thêm Dược vật tư ngoài DM BHYT",
  yearend: "Cuối năm — Tạo quyển số giấy nghỉ ốm",
  params: "Tham số — Thêm / Sửa tham số đơn vị",
};

function createRunProgress(feature, total) {
  return {
    feature: feature || "",
    label: RUN_FEATURES[feature] || String(feature || ""),
    total: Math.max(0, Math.floor(Number(total) || 0)),
    done: 0, success: 0, already: 0, failed: 0,
    running: false, stopped: false, finished: false,
    current: "", errors: [], startedAt: "", finishedAt: "",
  };
}
function runProgressText(run) {
  const r = run || createRunProgress("", 0);
  const fmt = (n) => Number(n || 0).toLocaleString("vi-VN");
  const head = r.finished
    ? (r.stopped ? "Đã dừng" : "Xong")
    : r.running ? "Đang chạy" : "Chưa chạy";
  let text = head + " " + fmt(r.done) + "/" + fmt(r.total) +
    " — Thành công " + fmt(r.success) +
    (r.already ? ", Đã có " + fmt(r.already) : "") +
    ", Lỗi " + fmt(r.failed);
  if (r.running && r.current) text += " · Đang xử lý " + r.current;
  return text;
}
function addRunError(run, entry) {
  const e = entry || {};
  run.errors.push({
    feature: run.label,
    item: String(e.item || ""),
    code: String(e.code || ""),
    name: String(e.name || ""),
    reason: String(e.reason || "Không rõ lý do"),
    detail: String(e.detail || ""),
    at: e.at || new Date().toISOString(),
  });
  return run.errors.length;
}
function csvCell(value) {
  let s = String(value === null || value === undefined ? "" : value);
  // Chống CSV injection khi mở Excel: ô bắt đầu = + - @ thêm dấu '.
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return '"' + s.replace(/"/g, '""') + '"';
}
function runErrorsCsv(runs) {
  const list = (Array.isArray(runs) ? runs : [runs]).filter(Boolean);
  const head = ["Chức năng", "Dòng/Mục lỗi", "Mã", "Tên",
    "Lý do lỗi", "Chi tiết", "Thời gian"];
  const lines = [head.map(csvCell).join(",")];
  for (const run of list) {
    for (const e of run.errors || []) {
      lines.push([e.feature || run.label, e.item, e.code, e.name,
        e.reason, e.detail, e.at].map(csvCell).join(","));
    }
  }
  // BOM để Excel đọc đúng tiếng Việt.
  return "\uFEFF" + lines.join("\r\n") + "\r\n";
}
function runErrorFileName(feature, date) {
  const d = date || new Date();
  const pad = (n) => String(n).padStart(2, "0");
  const stamp = d.getFullYear() + pad(d.getMonth() + 1) +
    pad(d.getDate()) + "-" + pad(d.getHours()) + pad(d.getMinutes()) +
    pad(d.getSeconds());
  const slug = { staff: "nhan-vien-reset", interaction: "duoc-tuong-tac",
    dmdc: "duoc-dmdc-syt", ngoaidm: "duoc-vat-tu-ngoai-dm", yearend: "cuoi-nam-quyen",
    params: "tham-so-don-vi", all: "tat-ca" }[feature] || "loi";
  return "His-L3-loi-" + slug + "-" + stamp + ".csv";
}
function runErrorCount(runs) {
  return (Array.isArray(runs) ? runs : [runs]).filter(Boolean)
    .reduce((n, r) => n + (r.errors ? r.errors.length : 0), 0);
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { RUN_FEATURES, createRunProgress, runProgressText,
    addRunError, csvCell, runErrorsCsv, runErrorFileName, runErrorCount };
}
Object.assign(globalThis, { RUN_FEATURES, createRunProgress,
  runProgressText, addRunError, csvCell, runErrorsCsv,
  runErrorFileName, runErrorCount });
}
