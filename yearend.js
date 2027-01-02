// Cuối năm — Tạo quyển số giấy nghỉ ốm hàng loạt (API thật bắt từ HAR
// 31/12/2026 + HAR đổi đơn vị 01/01/2027, xem
// API-QUYEN-GIAY-NGHI-OM.md và API-THIET-LAP-DON-VI.md). Logic thuần +
// trình tự chạy nhận fetchFn tiêm vào để test Node không cần HIS thật.
// Danh sách 103 đơn vị nằm ở yearend-units.js (sinh từ JSON), file này
// chỉ chứa logic, không hardcode mã/tên đơn vị nào.
;(function () {
"use strict";
const __hisL3ModuleVersion = "0.67.0";
const __hisL3Modules = globalThis.__hisL3VdhToolModules ||
  (globalThis.__hisL3VdhToolModules = {});
if (__hisL3Modules.yearend === __hisL3ModuleVersion) return;

const YEAR_END_PARAM_CODES = ["86237", "869994"];
const YEAR_END_BOOKS_PATH = "/web_his/ds_quyenbienlai_giaynghiom_all";
const YEAR_END_ADD_PATH = "/web_his/themquyenbienlai_giaynghiom";
const YEAR_END_UPDATE_PATH = "/web_his/capnhatquyenbienlai_giaynghiom";
const YEAR_END_PARAMS_PATH = "/web_his/danhsachthamsodonvi";
const YEAR_END_PARAM_ADD_PATH = "/web_his/themthamsodonvi";
const YEAR_END_PARAM_SAVE_PATH = "/web_his/suathamsodonvi";
const YEAR_END_PARAM_NAMES = {
  "86237": "Tiền tố seri giấy nghỉ ốm PL7",
  "869994": "Áp dụng sử dụng quyển biên lai nghỉ ốm /dm_laigiaynghiom",
};
const YEAR_END_SWITCH_PATH = "/web_his/thaydoidonvi";
const GCS_BOOKS_PATH = "/web_his/danhsach_quyenchungsinh";
const GCS_ADD_PATH = "/web_his/themquyen_giaychungsinh";
const GCS_UPDATE_PATH = "/web_his/capnhat_giaychungsinh";
const GCT_BOOKS_PATH = "/web_his/dsQuyenChungTu";
const GCT_ADD_PATH = "/web_his/themQuyenChungTu";
const GCT_UPDATE_PATH = "/web_his/capNhatQuyenChungTu";
// 0.61: mọi API có timeout, lật trang tham số có giới hạn cứng —
// bản 0.57 fetch không timeout + lật tối đa 300 trang x 4 lần đọc
// tham số/đơn vị nên kẹt im lặng >90 giây không nhật ký.
const YEAR_END_API_TIMEOUT_MS = 15000;
const YEAR_END_PARAM_MAX_PAGES = 12;

// Tên quyển + ký hiệu TỰ SINH GNO_<năm> / <mã đơn vị>_GNO_<năm>,
// panel không có ô nhập hai trường này, chỉ hiện dòng xem trước tự sinh.
const YEAR_END_DEFAULT_TEMPLATE = {
  tenQuyen: "GNO_{nam}",
  kyHieu: "{ma}_GNO_{nam}",
  soChuSoSau: "6",
  soBatDau: "1",
  soKetThuc: "999999",
  soHienTai: "1",
};

const yeText = (v) => String(v === null || v === undefined ? "" : v).trim();
const yeNum = (v) => {
  const n = Number(yeText(v).replace(/[^\d-]/g, ""));
  return Number.isFinite(n) ? n : 0;
};

function yeStripAccents(text) {
  return String(text || "").replace(/đ/g, "d").replace(/Đ/g, "D")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}
const yeNorm = (s) => yeStripAccents(s).toLowerCase()
  .replace(/\s+/g, " ").trim();

// ---------- Danh sách đơn vị: tìm không dấu + Check all ----------
function normalizeYearEndUnit(unit) {
  const u = unit || {};
  return { ma: yeText(u.ma), ten: yeText(u.ten), tuyen_bv: Number(u.tuyen_bv) || 0 };
}

// Tìm theo mã/tên không dấu: mọi từ khóa phải khớp mã hoặc tên.
// Từ khóa rỗng hiện tất cả; lựa chọn đã check nằm ngoài hàm này nên
// đổi/xóa từ khóa không mất lựa chọn.
function filterYearEndUnits(units, query, route) {
  const r = Number(route) || 0;
  const tokens = yeNorm(query).split(" ").filter(Boolean);
  const list = (units || []).map(normalizeYearEndUnit)
    .filter((u) => u.ma && (!r || u.tuyen_bv === r));
  if (!tokens.length) return list;
  return list.filter((u) => {
    const hay = yeNorm(u.ma + " " + u.ten);
    return tokens.every((t) => hay.includes(t));
  });
}

// Check all chỉ áp dụng tập đơn vị đang hiện theo tìm kiếm; lựa chọn
// ngoài tập hiện tại được giữ nguyên cả khi check lẫn bỏ check.
function applyYearEndCheckAll(selected, visibleUnits, checked) {
  const next = new Set(selected || []);
  for (const u of visibleUnits || []) {
    const ma = yeText(u && u.ma);
    if (!ma) continue;
    if (checked) next.add(ma);
    else next.delete(ma);
  }
  return next;
}

function yearEndCheckAllState(selected, visibleUnits) {
  const set = selected instanceof Set ? selected : new Set(selected || []);
  const visible = (visibleUnits || []).map((u) => yeText(u && u.ma))
    .filter(Boolean);
  const selectedVisible = visible.filter((ma) => set.has(ma)).length;
  return {
    checked: visible.length > 0 && selectedVisible === visible.length,
    indeterminate: selectedVisible > 0 &&
      selectedVisible < visible.length,
    selectedVisible,
    visibleCount: visible.length,
  };
}

// Đơn vị đã chọn theo đúng thứ tự danh sách (thứ tự chạy hàng loạt).
function selectedYearEndUnits(units, selected) {
  const set = selected instanceof Set ? selected : new Set(selected || []);
  return (units || []).map(normalizeYearEndUnit)
    .filter((u) => u.ma && set.has(u.ma));
}

// ---------- Mẫu quyển {ma}/{nam} + kiểm tra ô nhập ----------
// Giá trị thật hiện trên ô nhập panel: Tên GNO_<năm đích>, Ký hiệu
// <mã đơn vị gốc>_GNO_<năm đích>. Chưa đọc được mã gốc thì ký hiệu tạm
// GNO_<năm>; tải xong panel tự điền mã gốc nếu chưa sửa tay.
function defaultYearEndBookFields(year, originUnitCode) {
  const y = yeText(year);
  const ma = yeText(originUnitCode);
  return {
    tenQuyen: "GNO_" + y,
    kyHieu: (ma || "[mã đơn vị]") + "_GNO_" + y,
  };
}

function applyYearEndTemplate(template, unitCode, year) {
  const t = template || {};
  const ma = yeText(unitCode);
  const y = yeText(year);
  const fill = (v) => yeText(v)
    .replace(/\{\s*ma\s*\}/gi, ma || "[mã đơn vị]")
    .replace(/\{\s*nam\s*\}/gi, y);
  // Chưa sửa tay mà ô đang là giá trị thật dạng chuẩn thì tự thay năm
  // cuối tên/ký hiệu và mã đầu ký hiệu theo đơn vị đích + Năm đích.
  // Đã sửa tay mẫu khác thì giữ nguyên, chỉ thay {ma}/{nam} nếu có gõ.
  const tenRaw = yeText(t.tenQuyen);
  const kyRaw = yeText(t.kyHieu);
  const tenQuyen = !t.tenQuyenEdited && /^GNO_\d{4}$/i.test(tenRaw)
    ? "GNO_" + y : fill(tenRaw);
  const kyHieu = !t.kyHieuEdited &&
      /^(?:[^_]+_)?GNO(?:TU)?_\d{4}$/i.test(kyRaw)
    ? (ma || "[mã đơn vị]") + "_GNO_" + y : fill(kyRaw);
  return {
    tenQuyen,
    kyHieu,
    soChuSoSau: yeText(t.soChuSoSau),
    soBatDau: yeText(t.soBatDau),
    soKetThuc: yeText(t.soKetThuc),
    soHienTai: yeText(t.soHienTai),
  };
}

// Kiểm tra ô nhập như form dm_laigiaynghiom: mọi ô (*) bắt buộc,
// ô số phải là số nguyên không âm, bắt đầu <= hiện tại <= kết thúc,
// số kết thúc không dài hơn số chữ số phần đuôi. Sai thì báo rõ từng
// ô và không chạy. Tên/ký hiệu không được chứa dấu ` vì chuỗi gửi đi
// nối 9 trường bằng ```, chứa ` sẽ lệch trường vị trí.
function validateYearEndTemplate(input) {
  const src = input || {};
  const errors = [];
  const err = (field, message) => errors.push({ field, message });
  const yearText = yeText(
    src.targetYear !== undefined ? src.targetYear : src.nam);
  const year = Number(yearText);
  if (!yearText) err("targetYear", "Năm đích (*): chưa nhập.");
  else if (!/^\d+$/.test(yearText) || year < 2000 || year > 2100) {
    err("targetYear",
      "Năm đích (*): phải là năm 2000–2100, đang là \"" + yearText + "\".");
  }
  const textField = (field, label) => {
    const v = yeText(src[field]);
    if (!v) err(field, label + " (*): chưa nhập.");
    else if (v.includes("`")) {
      err(field, label + " (*): không được chứa dấu `.");
    }
    return v;
  };
  // Tên/ký hiệu tự sinh, panel không có ô nhập: thiếu thì dùng mẫu
  // mặc định, chỉ kiểm tra dấu ` nếu caller truyền vào.
  const tenQuyen = yeText(src.tenQuyen) ||
    YEAR_END_DEFAULT_TEMPLATE.tenQuyen;
  const kyHieu = yeText(src.kyHieu) ||
    YEAR_END_DEFAULT_TEMPLATE.kyHieu;
  if (tenQuyen.includes("`")) err("tenQuyen", "Tên quyển: dấu `.");
  if (kyHieu.includes("`")) err("kyHieu", "Ký hiệu quyển: dấu `.");
  const numField = (field, label) => {
    const v = yeText(src[field]);
    if (!v) { err(field, label + " (*): chưa nhập."); return ""; }
    if (!/^\d+$/.test(v)) {
      err(field, label + " (*): phải là số nguyên không âm, đang là \"" +
        v + "\".");
      return "";
    }
    return String(Number(v));
  };
  const soChuSoSau = numField("soChuSoSau", "Số chữ số phần đuôi");
  const soBatDau = numField("soBatDau", "Số bắt đầu");
  const soKetThuc = numField("soKetThuc", "Số kết thúc");
  const soHienTai = numField("soHienTai", "Số hiện tại");
  // 0.79: chỉ chọn 5 hoặc 6 chữ số phần đuôi (mặc định 6 ở panel).
  if (soChuSoSau && !["5", "6"].includes(soChuSoSau)) {
    err("soChuSoSau",
      "Số chữ số phần đuôi (*): chỉ chọn 5 hoặc 6, đang là \"" +
      soChuSoSau + "\".");
  }
  const expectedEnd = soChuSoSau === "5" ? "99999"
    : soChuSoSau === "6" ? "999999" : "";
  if (expectedEnd && soKetThuc && soKetThuc !== expectedEnd) {
    err("soKetThuc", "Số kết thúc (*): chọn " + soChuSoSau +
      " chữ số phần đuôi thì phải là " + expectedEnd +
      " (1–" + expectedEnd + "), đang là " + soKetThuc + ".");
  }
  if (soBatDau && soKetThuc && Number(soBatDau) > Number(soKetThuc)) {
    err("soBatDau", "Số bắt đầu (*): lớn hơn Số kết thúc (" +
      soBatDau + " > " + soKetThuc + ").");
  }
  if (soHienTai && soBatDau && Number(soHienTai) < Number(soBatDau)) {
    err("soHienTai", "Số hiện tại (*): nhỏ hơn Số bắt đầu (" +
      soHienTai + " < " + soBatDau + ").");
  }
  if (soHienTai && soKetThuc && Number(soHienTai) > Number(soKetThuc)) {
    err("soHienTai", "Số hiện tại (*): lớn hơn Số kết thúc (" +
      soHienTai + " > " + soKetThuc + ").");
  }
  if (soKetThuc && soChuSoSau &&
      soKetThuc.length > Number(soChuSoSau)) {
    err("soKetThuc", "Số kết thúc (*): " + soKetThuc + " dài " +
      soKetThuc.length + " chữ số, vượt Số chữ số phần đuôi " +
      soChuSoSau + ".");
  }
  return {
    ok: !errors.length,
    errors,
    value: errors.length ? null : {
      targetYear: year, tenQuyen, kyHieu,
      tenQuyenEdited: !!src.tenQuyenEdited,
      kyHieuEdited: !!src.kyHieuEdited,
      soChuSoSau, soBatDau, soKetThuc, soHienTai,
    },
  };
}

function normalizeYearEndBook(row) {
  const r = row || {};
  return {
    dvtt: yeText(r.DVTT),
    maQuyen: yeText(r.MAQUYEN),
    tenQuyen: yeText(r.TENQUYEN),
    kyHieu: yeText(r.KYHIEUQUYEN),
    ngayTao: yeText(r.NGAYTAO),
    soBatDau: yeText(r.SOBATDAU),
    soKetThuc: yeText(r.SOKETTHUC),
    soHienTai: yeText(r.SOHIENTAI),
    soChuSoSau: yeText(r.SOCHUSOSAU),
    trangThai: yeText(r.TRANGTHAI),
    max1: yeText(r.MAX1),
  };
}

// Mã đơn vị từ DVTT của quyển hiện có, dự phòng tách từ ký hiệu
// "<mã>_GNO_<năm>" (hoặc ký hiệu cũ "<mã>_GNOTU_<năm>");
// không hardcode mã của đơn vị nào.
function yearEndUnitCode(books) {
  for (const b of books || []) {
    if (b.dvtt) return b.dvtt;
  }
  for (const b of books || []) {
    const m = yeText(b.kyHieu).match(/^([^_]+)_GNO/i);
    if (m) return m[1];
  }
  return "";
}

// Kiểm DVTT của danh sách quyển vừa tải có đúng đơn vị vừa đổi sang
// không. Danh sách rỗng (đơn vị chưa có quyển nào, HAR thật đã thấy
// trả 0 dòng) không có DVTT để đối chiếu: vẫn cho tạo mới vì
// thaydoidonvi đã trả SUCCESS, và bước tải lại kiểm chứng sau khi
// thêm sẽ bắt lỗi nếu ngữ cảnh phiên sai. Có dòng mà DVTT sai/trống
// là lỗi đơn vị, bỏ qua không ghi gì.
function verifyYearEndBooksUnit(books, unitCode) {
  const list = books || [];
  if (!list.length) return { ok: true, empty: true, reason: "" };
  const wrong = list.filter((b) => b.dvtt !== yeText(unitCode));
  if (wrong.length) {
    return {
      ok: false, empty: false,
      reason: "Danh sách quyển trả DVTT " +
        (wrong[0].dvtt || "(trống)") + ", không đúng đơn vị " +
        unitCode + " vừa đổi sang",
    };
  }
  return { ok: true, empty: false, reason: "" };
}

// Giá trị tham số = mã đơn vị + năm rút gọn 2 số (mã + 27).
function yearEndParamValue(unitCode, year) {
  return yeText(unitCode) + String(Number(year) % 100).padStart(2, "0");
}

function yearEndTodayText(date) {
  const d = date instanceof Date ? date : new Date(date || Date.now());
  const pad = (n) => String(n).padStart(2, "0");
  return pad(d.getDate()) + "/" + pad(d.getMonth() + 1) + "/" +
    d.getFullYear();
}

// Quyển năm đích: tên/ký hiệu khớp mẫu đã áp cho đơn vị. Ưu tiên dòng
// khớp cả tên lẫn ký hiệu, sau đó mới tới dòng khớp một trong hai.
// Với mẫu mặc định GNO_<năm> / <mã>_GNO_<năm>, vẫn nhận quyển cũ
// GNO <năm> / <mã>_GNOTU_<năm> là quyển năm đích để không tạo trùng.
function findYearEndTargetBook(books, unitCode, year, applied) {
  const ten = yeText(applied && applied.tenQuyen) || ("GNO_" + year);
  const kyHieu = yeText(applied && applied.kyHieu) ||
    (unitCode + "_GNO_" + year);
  const list = books || [];
  const same = (a, b) => yeText(a).toUpperCase() === yeText(b).toUpperCase();
  const exact = list.find((b) => same(b.tenQuyen, ten) &&
      same(b.kyHieu, kyHieu)) ||
    list.find((b) => same(b.tenQuyen, ten) || same(b.kyHieu, kyHieu));
  if (exact) return exact;
  const isDefault = same(ten, "GNO_" + year) &&
    same(kyHieu, unitCode + "_GNO_" + year);
  if (!isDefault) return null;
  const legacyTen = "GNO " + year;
  const legacyKyHieu = unitCode + "_GNOTU_" + year;
  return list.find((b) => same(b.tenQuyen, legacyTen) &&
      same(b.kyHieu, legacyKyHieu)) ||
    list.find((b) => same(b.tenQuyen, legacyTen) ||
      same(b.kyHieu, legacyKyHieu)) || null;
}

// Kế hoạch xem trước cho một đơn vị. params: { "86237": giá trị|null,
// "869994": ... } null = chưa đọc được tham số: chặn, không đoán.
// input.unitCode: mã đơn vị đích (hàng loạt); thiếu thì suy từ DVTT
// danh sách quyển (một đơn vị như 0.52). input.template: mẫu đã qua
// validateYearEndTemplate; thiếu thì dùng mẫu mặc định.
function planYearEndBook(input) {
  const books = (input && input.books) || [];
  const params = (input && input.params) || {};
  const year = Number(input && input.targetYear);
  const today = yeText(input && input.today) || yearEndTodayText();
  const unitCode = yeText(input && input.unitCode) ||
    yearEndUnitCode(books);
  const template = (input && input.template) || YEAR_END_DEFAULT_TEMPLATE;
  const applied = applyYearEndTemplate(template, unitCode, year);
  const plan = {
    year, today, unitCode, books, applied,
    status: "ready", reason: "",
    targetBook: null, newBook: null, oldActive: [],
    paramValue: "", paramChanges: [], paramsUnreadable: [],
  };
  if (!Number.isInteger(year) || year < 2000 || year > 2100) {
    plan.status = "blocked";
    plan.reason = "Năm đích không hợp lệ.";
    return plan;
  }
  if (!unitCode) {
    plan.status = "blocked";
    plan.reason = "Chưa đọc được mã đơn vị từ danh sách quyển (DVTT/ký hiệu trống).";
    return plan;
  }
  plan.paramValue = yearEndParamValue(unitCode, year);
  plan.targetBook = findYearEndTargetBook(books, unitCode, year, applied);
  plan.oldActive = books.filter((b) => b.trangThai === "1" &&
    (!plan.targetBook || b.maQuyen !== plan.targetBook.maQuyen));
  const allowAddMissingParams = !!(input && input.allowAddMissingParams);
  for (const code of YEAR_END_PARAM_CODES) {
    const current = params[code];
    if (current === null || current === undefined) {
      if (allowAddMissingParams) {
        plan.paramChanges.push(
          { code, from: null, to: plan.paramValue, isNew: true });
      } else {
        plan.paramsUnreadable.push(code);
      }
    } else if (yeText(current) !== plan.paramValue) {
      plan.paramChanges.push(
        { code, from: yeText(current), to: plan.paramValue });
    }
  }
  const nextCode = Math.max(0,
    ...books.map((b) => yeNum(b.max1)),
    ...books.map((b) => yeNum(b.maQuyen) + 1));
  plan.newBook = plan.targetBook ? null : {
    dvtt: unitCode,
    maQuyen: String(nextCode || 1),
    tenQuyen: applied.tenQuyen,
    kyHieu: applied.kyHieu,
    ngayTao: today,
    soBatDau: applied.soBatDau,
    soKetThuc: applied.soKetThuc,
    soHienTai: applied.soHienTai,
    soChuSoSau: applied.soChuSoSau,
    trangThai: "1",
    max1: "",
  };
  // Quyển năm đích đã có + đang hoạt động + hai tham số đã đúng thì
  // bỏ qua ghi "đã có", không tạm ngưng/sửa gì thêm ở đơn vị này.
  if (plan.targetBook && plan.targetBook.trangThai === "1" &&
      !plan.paramChanges.length && !plan.paramsUnreadable.length) {
    plan.status = "already";
    plan.reason = "Quyển " + plan.targetBook.tenQuyen +
      " đã có, đang hoạt động, tham số đã đúng " + plan.paramValue +
      " — đã có, không đổi.";
    return plan;
  }
  if (plan.paramsUnreadable.length) {
    plan.status = "blocked";
    plan.reason = "Chưa đọc được tham số " +
      plan.paramsUnreadable.join(", ") +
      " qua danhsachthamsodonvi nên không kiểm chứng được giá trị " +
      "hiện tại; chưa chạy, không đoán giá trị.";
    return plan;
  }
  return plan;
}

// Chuỗi 9 trường vị trí nối bằng ``` đúng thứ tự HAR đã bắt.
function yearEndBookUrlValue(book) {
  return [book.maQuyen, book.tenQuyen, book.soChuSoSau, book.soBatDau,
    book.soKetThuc, book.soHienTai, book.kyHieu, book.ngayTao,
    book.trangThai].join("```");
}

function yearEndApiUrl(origin, path, query) {
  const base = String(origin || "").replace(/\/$/, "");
  const qs = new URLSearchParams(query || {}).toString();
  return base + path + (qs ? "?" + qs : "");
}

async function yearEndFetchText(fetchFn, url, stepLabel, timeoutMs, fetchOpts) {
  const limit = Number(timeoutMs) > 0
    ? Number(timeoutMs) : YEAR_END_API_TIMEOUT_MS;
  let response;
  let timer;
  try {
    response = await Promise.race([
      Promise.resolve().then(() => (fetchOpts ? fetchFn(url, fetchOpts) : fetchFn(url))),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(
          "quá " + Math.round(limit / 1000) +
          " giây không phản hồi (timeout)")), limit);
      }),
    ]);
  } catch (e) {
    throw new Error(stepLabel + ": không gọi được API (" +
      (e && e.message ? e.message : String(e)) + ")");
  } finally {
    if (timer) clearTimeout(timer);
  }
  if (!response || response.ok === false ||
      (response.status && response.status >= 400)) {
    throw new Error(stepLabel + ": API trả lỗi HTTP " +
      (response ? response.status : "?"));
  }
  return typeof response.text === "function"
    ? await response.text() : yeText(response.text);
}

async function yearEndFetchJson(fetchFn, url, stepLabel, timeoutMs) {
  const text = await yearEndFetchText(fetchFn, url, stepLabel, timeoutMs);
  if (!yeText(text)) return null;
  try {
    return JSON.parse(text);
  } catch (_) {
    throw new Error(stepLabel + ": API trả dữ liệu không phải JSON");
  }
}

async function yearEndFetchEmpty(fetchFn, url, stepLabel, timeoutMs) {
  await yearEndFetchText(fetchFn, url, stepLabel, timeoutMs);
  return true;
}

// Đổi ngữ cảnh phiên sang đơn vị đích (API thật từ HAR thiết lập đơn
// vị): GET thaydoidonvi?madonvi=<mã>, thành công khi trả SUCCESS.
async function switchYearEndUnit(fetchFn, origin, unitCode, timeoutMs) {
  const ma = yeText(unitCode);
  const text = await yearEndFetchText(fetchFn, yearEndApiUrl(
    origin, YEAR_END_SWITCH_PATH, { madonvi: ma }),
    "Đổi đơn vị " + ma, timeoutMs);
  if (yeText(text).toUpperCase() !== "SUCCESS") {
    throw new Error("Đổi đơn vị " + ma +
      ": thaydoidonvi không trả SUCCESS (đang trả \"" +
      yeText(text).slice(0, 80) + "\")");
  }
  return true;
}

const yeRowsOf = (data) => Array.isArray(data) ? data
  : (data && Array.isArray(data.rows) ? data.rows : []);

// Danh sách quyển: rows lớn trước, còn đủ rows thì lật trang gom duy
// nhất theo MAQUYEN, dừng khi trang rỗng/trùng hết.
async function loadYearEndBooks(fetchFn, origin, opts) {
  const timeoutMs = opts && opts.timeoutMs;
  const byCode = new Map();
  const rowsPerPage = 1000;
  for (let page = 1; page <= 50; page++) {
    const url = yearEndApiUrl(origin, YEAR_END_BOOKS_PATH, {
      _search: "false", nd: String(Date.now()), rows: String(rowsPerPage),
      page: String(page), sidx: "", sord: "asc",
    });
    const data = await yearEndFetchJson(
      fetchFn, url, "Tải danh sách quyển", timeoutMs);
    const rows = yeRowsOf(data).map(normalizeYearEndBook);
    let added = 0;
    for (const b of rows) {
      const key = b.maQuyen || b.kyHieu || b.tenQuyen;
      if (key && !byCode.has(key)) { byCode.set(key, b); added++; }
    }
    if (rows.length < rowsPerPage || !added) break;
  }
  return Array.from(byCode.values());
}

// Tham số 86237/869994: thử rows rất lớn, chưa thấy thì lật trang
// rows=100 tới khi đủ 2 mã, trang rỗng hoặc không thêm mã mới
// (HAR cho thấy server có thể chỉ trả 51 dòng đầu mỗi lần gọi).
async function loadYearEndParams(fetchFn, origin, unitCode, opts) {
  const timeoutMs = opts && opts.timeoutMs;
  const log = opts && typeof opts.log === "function" ? opts.log : null;
  const found = { "86237": null, "869994": null };
  const seenCodes = new Set();
  const collect = (rows) => {
    let added = 0;
    for (const row of rows || []) {
      const code = yeText(row && row.MA_THAMSO);
      if (!code || seenCodes.has(code)) continue;
      seenCodes.add(code);
      added++;
      if (Object.prototype.hasOwnProperty.call(found, code)) {
        found[code] = yeText(row.MOTA_THAMSO);
      }
    }
    return added;
  };
  const done = () => YEAR_END_PARAM_CODES.every((c) => found[c] !== null);
  const call = async (rows, page) => {
    const url = yearEndApiUrl(origin, YEAR_END_PARAMS_PATH, {
      dvtt: unitCode, _search: "false", nd: String(Date.now()),
      rows: String(rows), page: String(page),
      sidx: "MA_THAMSO", sord: "asc",
    });
    const data = await yearEndFetchJson(
      fetchFn, url, "Tải tham số đơn vị", timeoutMs);
    return yeRowsOf(data);
  };
  collect(await call(100000, 1));
  let dupStreak = 0;
  let exhausted = false;
  for (let page = 1; page <= YEAR_END_PARAM_MAX_PAGES && !done(); page++) {
    const rows = await call(100, page);
    if (!rows.length) { exhausted = true; break; }
    // Trang đầu có thể trùng lần gọi rows lớn; 2 trang trùng liên
    // tiếp mới coi như server không lật trang được nữa.
    dupStreak = collect(rows) ? 0 : dupStreak + 1;
    if (dupStreak >= 2) { exhausted = true; break; }
  }
  Object.defineProperty(found, "__complete", {
    value: seenCodes.size > 0 && (done() || exhausted),
    enumerable: false,
  });
  if (!done() && log) {
    log("Chưa đọc được tham số " +
      YEAR_END_PARAM_CODES.filter((c) => found[c] === null).join(", ") +
      " sau tối đa " + (YEAR_END_PARAM_MAX_PAGES + 1) +
      " lần gọi danhsachthamsodonvi (đã thấy " + seenCodes.size +
      " mã tham số).");
  }
  return found;
}

// Trình tự một đơn vị (ngữ cảnh phiên đã ở đúng đơn vị đó): tạm ngưng
// quyển cũ đang hoạt động khác → kích hoạt quyển năm đích đã có chưa
// hoạt động (giữ nguyên giá trị cũ, chỉ đổi TRANGTHAI=1, không áp số
// ô nhập) hoặc thêm mới theo mẫu → sửa tham số sai → tải lại danh
// sách + tham số kiểm chứng mới tính thành công.
async function runYearEndBook(options) {
  const fetchFn = options.fetchFn;
  const origin = options.origin || "";
  const log = typeof options.log === "function" ? options.log : () => {};
  const year = Number(options.targetYear);
  const template = options.template || YEAR_END_DEFAULT_TEMPLATE;
  const expectedUnit = yeText(options.unitCode);
  const timeoutMs = options.timeoutMs;
  const yeOpts = { timeoutMs, log };
  const suspended = [];
  const paramFixed = [];
  let action = "";
  // 0.79 rollback: ghi trạng thái TRƯỚC từng bước ghi đã kiểm chứng,
  // phát ngay qua onRollbackItem (lỗi giữa chừng vẫn rollback được
  // phần đã ghi). Chỉ quyển/tham số có thao tác ngược xác định.
  const onRollbackItem = typeof options.onRollbackItem === "function"
    ? options.onRollbackItem : null;
  const rollbackData = { unitCode: expectedUnit || "",
    unitName: options.unitName || "",
    soChuSoSau: yeText(template.soChuSoSau) || "6",
    soBatDau: yeText(template.soBatDau) || "1",
    soKetThuc: yeText(template.soKetThuc) || "999999",
    suspendedBooks: [],
    targetBook: null, created: false, paramChanges: [] };
  const emitRollback = () => {
    if (!onRollbackItem) return;
    if (!rollbackData.suspendedBooks.length &&
        !rollbackData.targetBook && !rollbackData.paramChanges.length) return;
    try {
      onRollbackItem({ key: "yearend-" + rollbackData.unitCode,
        feature: "yearend", canRollback: true,
        label: "[" + rollbackData.unitCode + "] Quyển/tham số năm " + year +
        " · " + rollbackData.soChuSoSau + " chữ số đuôi (" +
        rollbackData.soBatDau + "–" + rollbackData.soKetThuc + ")",
        data: JSON.parse(JSON.stringify(rollbackData)) });
    } catch (_) { /* ghi rollback không được phá luồng chính */ }
  };

  const loadBooksChecked = async () => {
    const list = await loadYearEndBooks(fetchFn, origin, yeOpts);
    if (expectedUnit) {
      const check = verifyYearEndBooksUnit(list, expectedUnit);
      if (!check.ok) throw new Error(check.reason + ", bỏ qua đơn vị này.");
    }
    return list;
  };

  log("Đang tải danh sách quyển…");
  let books = Array.isArray(options.initialBooks)
    ? options.initialBooks : await loadBooksChecked();
  const unitCode = expectedUnit || yearEndUnitCode(books);
  rollbackData.unitCode = unitCode;
  if (!unitCode) {
    throw new Error("Tải danh sách quyển: chưa đọc được mã đơn vị " +
      "từ DVTT/ký hiệu quyển.");
  }
  log("Đang tải tham số 86237/869994…");
  let params = await loadYearEndParams(fetchFn, origin, unitCode, yeOpts);
  const canAddMissingParams = !!(options.allowAddMissingParams &&
    params && params.__complete);
  let plan = planYearEndBook({ books, params, targetYear: year,
    today: options.today, unitCode, template,
    allowAddMissingParams: canAddMissingParams });
  if (plan.status === "already") {
    log(plan.reason);
    return { status: "already", action: "already", plan, books, params,
      suspended, paramFixed };
  }
  if (plan.status === "blocked") throw new Error(plan.reason);

  for (const old of plan.oldActive) {
    log("Đang tạm ngưng quyển cũ " + old.tenQuyen + "…");
    const book = Object.assign({}, old, { trangThai: "0" });
    await yearEndFetchEmpty(fetchFn, yearEndApiUrl(
      origin, YEAR_END_UPDATE_PATH,
      { url: yearEndBookUrlValue(book) }),
      "Tạm ngưng quyển cũ " + old.tenQuyen, timeoutMs);
    books = await loadBooksChecked();
    const check = books.find((b) => b.maQuyen === old.maQuyen);
    if (!check || check.trangThai !== "0") {
      throw new Error("Tạm ngưng quyển cũ " + old.tenQuyen +
        ": tải lại danh sách chưa thấy TRANGTHAI=0, dừng tại bước này.");
    }
    suspended.push(old.tenQuyen);
    rollbackData.suspendedBooks.push(
      Object.assign({}, old, { trangThai: "1" }));
    emitRollback();
    log("Đã tạm ngưng quyển cũ " + old.tenQuyen + ".");
  }

  plan = planYearEndBook({ books, params, targetYear: year,
    today: options.today, unitCode, template,
    allowAddMissingParams: canAddMissingParams });
  if (plan.status === "blocked") throw new Error(plan.reason);
  if (plan.targetBook && plan.targetBook.trangThai !== "1") {
    const activated = Object.assign(
      {}, plan.targetBook, { trangThai: "1" });
    log("Đang kích hoạt quyển " + activated.tenQuyen + "…");
    await yearEndFetchEmpty(fetchFn, yearEndApiUrl(
      origin, YEAR_END_UPDATE_PATH,
      { url: yearEndBookUrlValue(activated) }),
      "Kích hoạt quyển " + activated.tenQuyen, timeoutMs);
    action = "activated";
    log("Đã kích hoạt quyển " + activated.tenQuyen +
      " (giữ nguyên giá trị cũ, không áp số ô nhập).");
  } else if (!plan.targetBook) {
    log("Đang thêm quyển mới " + plan.newBook.tenQuyen + "…");
    await yearEndFetchEmpty(fetchFn, yearEndApiUrl(
      origin, YEAR_END_ADD_PATH,
      { url: yearEndBookUrlValue(plan.newBook) }),
      "Thêm quyển mới " + plan.newBook.tenQuyen, timeoutMs);
    action = "created";
    log("Đã thêm quyển mới " + plan.newBook.tenQuyen +
      " (" + plan.newBook.kyHieu + ").");
  } else {
    action = "already-active";
  }
  books = await loadBooksChecked();
  const target = findYearEndTargetBook(
    books, unitCode, year, plan.applied);
  if (!target || target.trangThai !== "1") {
    throw new Error("Thêm quyển " + plan.applied.tenQuyen +
      ": tải lại danh sách chưa thấy quyển đang hoạt động, " +
      "dừng tại bước này.");
  }
  if (action === "created" || action === "activated") {
    rollbackData.targetBook = Object.assign({}, target);
    rollbackData.created = action === "created";
    emitRollback();
  }
  const stillActiveOld = books.filter((b) => b.trangThai === "1" &&
    b.maQuyen !== target.maQuyen);
  if (stillActiveOld.length) {
    throw new Error("Kiểm chứng quyển: còn quyển cũ đang hoạt động (" +
      stillActiveOld.map((b) => b.tenQuyen).join(", ") + "), dừng.");
  }

  plan = planYearEndBook({ books, params, targetYear: year,
    today: options.today, unitCode, template,
    allowAddMissingParams: canAddMissingParams });
  if (plan.status === "blocked") throw new Error(plan.reason);
  for (const change of plan.paramChanges) {
    if (change.isNew) {
      const paramName = YEAR_END_PARAM_NAMES[change.code] ||
        ("Tham số GNO " + change.code);
      const addUrl = String(origin || "").replace(/\/$/, "") +
        YEAR_END_PARAM_ADD_PATH + "?url=" +
        yeConvertArray([unitCode, change.to, paramName, change.code]);
      await yearEndFetchEmpty(fetchFn, addUrl,
        "Thêm mới tham số " + change.code, timeoutMs);
      paramFixed.push(change.code);
      rollbackData.paramChanges.push(
        { code: change.code, from: "0", to: change.to });
      emitRollback();
      log("Đơn vị chưa có tham số " + change.code +
        " → đã tự thêm mới = " + change.to + ".");
    } else {
      await yearEndFetchEmpty(fetchFn, yearEndApiUrl(
        origin, YEAR_END_PARAM_SAVE_PATH,
        { url: [unitCode, change.to, change.code].join("```") }),
        "Sửa tham số " + change.code, timeoutMs);
      paramFixed.push(change.code);
      rollbackData.paramChanges.push(
        { code: change.code, from: change.from, to: change.to });
      emitRollback();
      log("Đã sửa tham số " + change.code + ": " +
        change.from + " → " + change.to + ".");
    }
  }
  // Kiểm chứng cuối: tải lại cả danh sách quyển lẫn tham số.
  books = await loadBooksChecked();
  const finalTarget = findYearEndTargetBook(
    books, unitCode, year, plan.applied);
  if (!finalTarget || finalTarget.trangThai !== "1") {
    throw new Error("Kiểm chứng cuối: chưa thấy quyển " +
      plan.applied.tenQuyen + " đang hoạt động, dừng tại bước này.");
  }
  log("Đang tải lại tham số kiểm chứng…");
  params = await loadYearEndParams(fetchFn, origin, unitCode, yeOpts);
  for (const code of YEAR_END_PARAM_CODES) {
    if (params[code] !== plan.paramValue) {
      throw new Error("Sửa tham số " + code +
        ": tải lại chưa thấy giá trị " + plan.paramValue +
        " (đang là " + (params[code] === null
          ? "chưa đọc được" : params[code]) + "), dừng tại bước này.");
    }
  }
  log("Thành công: quyển " + finalTarget.tenQuyen +
    " đang hoạt động, tham số " +
    YEAR_END_PARAM_CODES.join("/") + " = " + plan.paramValue + ".");
  return { status: "done", action, plan, books, params,
    suspended, paramFixed, rollbackData };
}

// ---------- Giấy chứng sinh (GCS) & Giấy báo tử / chứng tử (GCT) ----------
function yePad7(val) {
  const digits = yeText(val).replace(/\D/g, "");
  if (!digits) return "";
  return digits.length >= 7 ? digits.slice(-7) : digits.padStart(7, "0");
}

function yeConvertArray(arr) {
  return encodeURIComponent(
    (arr || []).map((v) => String(v == null ? "" : v)
      .replace(/```/g, "").replace(/&/g, "+")).join("```")
  );
}

function yePostFormText(fetchFn, url, body, label, timeoutMs) {
  return yearEndFetchText(fetchFn, url, label, timeoutMs, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8" },
    body,
  });
}

function normalizeGcsBook(row) {
  const r = row || {};
  return {
    dvtt: yeText(r.DVTT),
    maQuyen: yeText(r.MAQUYEN),
    tenQuyen: yeText(r.TENQUYENCHUNGSINH || r.TENQUYEN),
    hoatDong: yeText(r.HOATDONG) === "1" ? "1" : "0",
    soBatDau: yePad7(r.SOBATDAU),
    soKetThuc: yePad7(r.SOKETTHUC),
    soHienTai: yePad7(r.SOHIENTAI),
  };
}

function normalizeGctBook(row) {
  const r = row || {};
  return {
    dvtt: yeText(r.DVTT),
    maQuyen: yeText(r.MAQUYEN),
    tenQuyen: yeText(r.TENQUYEN),
    hoatDong: yeText(r.HOATDONG) === "1" ? "1" : "0",
    soBatDau: yePad7(r.SOBATDAU),
    soKetThuc: yePad7(r.SOKETTHUC),
    soHienTai: yePad7(r.SOHIENTAI),
  };
}

function renderBookNameTemplate(tpl, unitCode, year, fallbackPrefix) {
  const y = yeText(year);
  const ma = yeText(unitCode);
  const raw = yeText(tpl) || (fallbackPrefix + "{nam}");
  return raw.replace(/\{nam\}/gi, y).replace(/\{ma\}/gi, ma);
}

async function loadGcsBooks(fetchFn, origin, timeoutMs) {
  const url = yearEndApiUrl(origin, GCS_BOOKS_PATH, {
    _search: "false", nd: String(Date.now()), rows: "1000", page: "1",
    sidx: "", sord: "asc",
  });
  const data = await yearEndFetchJson(fetchFn, url, "Tải DS quyển GCS", timeoutMs);
  return yeRowsOf(data).map(normalizeGcsBook);
}

async function loadGctBooks(fetchFn, origin, timeoutMs) {
  const url = yearEndApiUrl(origin, GCT_BOOKS_PATH, {
    _search: "false", nd: String(Date.now()), rows: "1000", page: "1",
    sidx: "", sord: "asc",
  });
  const data = await yearEndFetchJson(fetchFn, url, "Tải DS quyển GCT", timeoutMs);
  return yeRowsOf(data).map(normalizeGctBook);
}

async function runGcsForUnit(options) {
  const fetchFn = options.fetchFn;
  const origin = options.origin || "";
  const unitCode = yeText(options.unitCode);
  const year = yeText(options.targetYear);
  const cfg = options.gcsConfig || {};
  const log = typeof options.log === "function" ? options.log : () => {};
  const timeoutMs = options.timeoutMs;
  const tenQuyen = renderBookNameTemplate(cfg.tenQuyen, unitCode, year, "GiayChungSinh");
  const soBatDau = yePad7(cfg.soBatDau || "0000001");
  const soKetThuc = yePad7(cfg.soKetThuc || "0099999");
  const soHienTai = yePad7(cfg.soHienTai || soBatDau);
  if (soBatDau.length !== 7 || soKetThuc.length !== 7 || soHienTai.length !== 7) {
    throw new Error("GCS: Số bắt đầu/kết thúc/hiện tại phải đủ 7 chữ số");
  }
  const books = await loadGcsBooks(fetchFn, origin, timeoutMs);
  const check = verifyYearEndBooksUnit(books, unitCode);
  if (!check.ok) throw new Error("GCS: " + check.reason);
  const existing = books.find((b) => yeNorm(b.tenQuyen) === yeNorm(tenQuyen));
  let action = "already";
  if (existing && existing.hoatDong === "1") {
    log("GCS: Đã có quyển " + existing.tenQuyen + " đang hoạt động.");
    return { status: "already", action: "already", tenQuyen: existing.tenQuyen };
  }
  if (cfg.suspendOld !== false) {
    for (const old of books) {
      if (old.hoatDong !== "1") continue;
      if (existing && old.maQuyen === existing.maQuyen) continue;
      const arr = [old.maQuyen, old.tenQuyen, old.soBatDau, old.soKetThuc, old.soHienTai, "0", "0"];
      const body = new URLSearchParams({ url: yeConvertArray(arr) }).toString();
      const resp = await yePostFormText(fetchFn, origin + GCS_UPDATE_PATH, body, "Tạm ngưng GCS " + old.tenQuyen, timeoutMs);
      if (yeText(resp) === "1") {
        log("GCS: Đã tạm ngưng quyển cũ " + old.tenQuyen + ".");
      } else {
        log("GCS: Bỏ qua tạm ngưng " + old.tenQuyen + " (quyển đã sử dụng hoặc bị khóa).");
      }
    }
  }
  if (existing) {
    const arr = [existing.maQuyen, existing.tenQuyen, existing.soBatDau, existing.soKetThuc, existing.soHienTai, "1", "0"];
    const body = new URLSearchParams({ url: yeConvertArray(arr) }).toString();
    const resp = await yePostFormText(fetchFn, origin + GCS_UPDATE_PATH, body, "Kích hoạt GCS " + existing.tenQuyen, timeoutMs);
    if (yeText(resp) !== "1") {
      throw new Error("GCS: Không kích hoạt được quyển " + existing.tenQuyen + " (trả: " + yeText(resp) + ")");
    }
    action = "activated";
    log("GCS: Đã kích hoạt lại quyển " + existing.tenQuyen + ".");
  } else {
    const arr = [tenQuyen, soBatDau, soKetThuc, soHienTai, "1", "0"];
    const body = new URLSearchParams({ url: yeConvertArray(arr) }).toString();
    const resp = await yePostFormText(fetchFn, origin + GCS_ADD_PATH, body, "Thêm GCS " + tenQuyen, timeoutMs);
    if (yeText(resp) !== "0") {
      throw new Error("GCS: Thêm quyển " + tenQuyen + " thất bại (trả: " + yeText(resp) + ")");
    }
    action = "created";
    log("GCS: Đã thêm mới quyển " + tenQuyen + " (" + soBatDau + "–" + soKetThuc + ").");
  }
  return { status: "done", action, tenQuyen };
}

async function runGctForUnit(options) {
  const fetchFn = options.fetchFn;
  const origin = options.origin || "";
  const unitCode = yeText(options.unitCode);
  const year = yeText(options.targetYear);
  const cfg = options.gctConfig || {};
  const log = typeof options.log === "function" ? options.log : () => {};
  const timeoutMs = options.timeoutMs;
  const tenQuyen = renderBookNameTemplate(cfg.tenQuyen, unitCode, year, "BaoTu");
  const soBatDau = yePad7(cfg.soBatDau || "0000001");
  const soKetThuc = yePad7(cfg.soKetThuc || "0099999");
  const soHienTai = yePad7(cfg.soHienTai || soBatDau);
  const books = await loadGctBooks(fetchFn, origin, timeoutMs);
  const check = verifyYearEndBooksUnit(books, unitCode);
  if (!check.ok) throw new Error("GCT: " + check.reason);
  const existing = books.find((b) => yeNorm(b.tenQuyen) === yeNorm(tenQuyen));
  let action = "already";
  if (existing && existing.hoatDong === "1") {
    log("GCT: Đã có quyển " + existing.tenQuyen + " đang hoạt động.");
    return { status: "already", action: "already", tenQuyen: existing.tenQuyen };
  }
  if (cfg.suspendOld !== false) {
    for (const old of books) {
      if (old.hoatDong !== "1") continue;
      if (existing && old.maQuyen === existing.maQuyen) continue;
      const updUrl = yearEndApiUrl(origin, GCT_UPDATE_PATH, {
        maQuyen: old.maQuyen, tenQuyen: old.tenQuyen,
        soBatDau: old.soBatDau, soKetThuc: old.soKetThuc,
        soHienTai: old.soHienTai, hoatDong: "0",
      });
      await yearEndFetchText(fetchFn, updUrl, "Tạm ngưng GCT " + old.tenQuyen, timeoutMs, {
        method: "POST",
        headers: { "Content-Type": "application/json; charset=utf-8" },
      });
      log("GCT: Đã tạm ngưng quyển cũ " + old.tenQuyen + ".");
    }
  }
  if (existing) {
    const updUrl = yearEndApiUrl(origin, GCT_UPDATE_PATH, {
      maQuyen: existing.maQuyen, tenQuyen: existing.tenQuyen,
      soBatDau: existing.soBatDau, soKetThuc: existing.soKetThuc,
      soHienTai: existing.soHienTai, hoatDong: "1",
    });
    const resp = await yearEndFetchText(fetchFn, updUrl, "Kích hoạt GCT " + existing.tenQuyen, timeoutMs, {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
    });
    if (/lỗi|thất bại|không thành công/i.test(resp)) {
      throw new Error("GCT: Kích hoạt " + existing.tenQuyen + " lỗi: " + yeText(resp));
    }
    action = "activated";
    log("GCT: Đã kích hoạt lại quyển " + existing.tenQuyen + ".");
  } else {
    const addUrl = yearEndApiUrl(origin, GCT_ADD_PATH, {
      tenQuyen, soBatDau, soKetThuc, soHienTai, hoatDong: "1",
    });
    const resp = await yearEndFetchText(fetchFn, addUrl, "Thêm GCT " + tenQuyen, timeoutMs, {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
    });
    if (/lỗi|thất bại|không thành công|tồn tại/i.test(resp)) {
      throw new Error("GCT: Thêm " + tenQuyen + " lỗi: " + yeText(resp));
    }
    action = "created";
    log("GCT: Đã thêm mới quyển " + tenQuyen + " (" + soBatDau + "–" + soKetThuc + ").");
  }
  return { status: "done", action, tenQuyen };
}

// Một đơn vị trong hàng loạt: đổi đơn vị (kiểm SUCCESS) → kiểm DVTT
// danh sách quyển đúng mã → chạy trình tự một đơn vị (GNO / GCS / GCT).
async function runYearEndUnit(options) {
  const unit = normalizeYearEndUnit(options.unit);
  const log = typeof options.log === "function" ? options.log : () => {};
  const types = Object.assign({ gno: true, gcs: false, gct: false }, options.bookTypes || {});
  log("Đang đổi sang đơn vị " + unit.ma + "…");
  await switchYearEndUnit(options.fetchFn, options.origin || "", unit.ma,
    options.timeoutMs);
  let gnoRes = null;
  let gcsRes = null;
  let gctRes = null;
  if (types.gno) {
    log("Đang tải danh sách quyển GNO của " + unit.ma + "…");
    const books = await loadYearEndBooks(
      options.fetchFn, options.origin || "",
      { timeoutMs: options.timeoutMs, log });
    const check = verifyYearEndBooksUnit(books, unit.ma);
    if (!check.ok) throw new Error(check.reason + ", bỏ qua đơn vị này.");
    gnoRes = await runYearEndBook({
      fetchFn: options.fetchFn, origin: options.origin || "",
      targetYear: options.targetYear, template: options.template,
      today: options.today, unitCode: unit.ma, unitName: unit.ten,
      log: options.log, onRollbackItem: options.onRollbackItem,
      timeoutMs: options.timeoutMs, initialBooks: books,
      allowAddMissingParams: !!options.allowAddMissingParams,
    });
  }
  if (types.gcs) {
    gcsRes = await runGcsForUnit({
      fetchFn: options.fetchFn, origin: options.origin || "",
      unitCode: unit.ma, targetYear: options.targetYear,
      gcsConfig: options.gcsConfig, log, timeoutMs: options.timeoutMs,
    });
  }
  if (types.gct) {
    gctRes = await runGctForUnit({
      fetchFn: options.fetchFn, origin: options.origin || "",
      unitCode: unit.ma, targetYear: options.targetYear,
      gctConfig: options.gctConfig, log, timeoutMs: options.timeoutMs,
    });
  }
  // Giữ nguyên format trả về khi chỉ chạy GNO (tương thích 100% test cũ).
  if (types.gno && !types.gcs && !types.gct) return gnoRes;
  const sub = [
    gnoRes ? { kind: "GNO", res: gnoRes } : null,
    gcsRes ? { kind: "GCS", res: gcsRes } : null,
    gctRes ? { kind: "GCT", res: gctRes } : null,
  ].filter(Boolean);
  const allAlready = sub.length > 0 && sub.every((s) => s.res.status === "already");
  return {
    status: allAlready ? "already" : "done",
    action: allAlready ? "already" : "multi",
    gno: gnoRes, gcs: gcsRes, gct: gctRes,
    plan: gnoRes ? gnoRes.plan : null,
    suspended: gnoRes ? gnoRes.suspended : [],
    paramFixed: gnoRes ? gnoRes.paramFixed : [],
    summaryParts: sub.map((s) => {
      const r = s.res;
      if (s.kind === "GNO") {
        if (r.status === "already") return "GNO đã có";
        return "GNO " + (r.action === "activated" ? "kích hoạt" : "tạo mới") +
          " " + (r.plan && r.plan.applied ? r.plan.applied.tenQuyen : "");
      }
      return s.kind + " " + (r.status === "already" ? "đã có"
        : (r.action === "activated" ? "kích hoạt" : "tạo mới")) + " " + r.tenQuyen;
    }),
  };
}

function yearEndBulkProgressText(counts) {
  const c = counts || {};
  const processed = c.processed !== undefined ? c.processed
    : (c.success || 0) + (c.already || 0) + (c.failed || 0);
  let text = "Đang chạy " + processed + "/" + (c.total || 0) +
    " — Thành công " + (c.success || 0) + ", Đã có " +
    (c.already || 0) + ", Lỗi " + (c.failed || 0);
  if (c.current && c.current.ma) {
    text += " · Đang xử lý " + c.current.ma +
      (c.current.ten ? " — " + c.current.ten : "");
  }
  if (c.lastError && c.lastError.ma) {
    text += " · Lỗi gần nhất: " + c.lastError.ma +
      (c.lastError.ten ? " — " + c.lastError.ten : "") +
      (c.lastError.reason ? ": " + c.lastError.reason : "");
  }
  return text;
}
function yearEndErrorLogLine(unit, reason) {
  const u = normalizeYearEndUnit(unit);
  return "[" + u.ma + "] [" + u.ten + "] — Lỗi: " + reason;
}

function yearEndUnitLogLine(unit, status, detail) {
  const u = normalizeYearEndUnit(unit);
  return u.ma + " — " + u.ten + ": " + status +
    (detail ? " (" + detail + ")" : "");
}

// Hàng loạt theo thứ tự đơn vị đã chọn. Trước chạy đọc đơn vị gốc từ
// DVTT danh sách quyển của phiên hiện tại; không đọc được thì báo rõ
// và không chạy (không đổi đơn vị mù, vì không biết đường khôi phục).
// Xong — kể cả lỗi từng đơn vị hay dừng hẳn — đều khôi phục
// thaydoidonvi về đơn vị gốc và ghi nhật ký. Tạm dừng/Tiếp tục và
// Dừng hẳn xét giữa các đơn vị qua isPaused/isStopped.
async function runYearEndBulk(options) {
  const fetchFn = options.fetchFn;
  const origin = options.origin || "";
  const log = typeof options.log === "function" ? options.log : () => {};
  const onProgress = typeof options.onProgress === "function"
    ? options.onProgress : () => {};
  const isPaused = typeof options.isPaused === "function"
    ? options.isPaused : () => false;
  const isStopped = typeof options.isStopped === "function"
    ? options.isStopped : () => false;
  const sleepFn = typeof options.sleepFn === "function"
    ? options.sleepFn
    : (ms) => new Promise((r) => setTimeout(r, ms));
  const units = (options.units || []).map(normalizeYearEndUnit)
    .filter((u) => u.ma);
  const bookTypes = Object.assign({ gno: true, gcs: false, gct: false }, options.bookTypes || {});
  if (!bookTypes.gno && !bookTypes.gcs && !bookTypes.gct) {
    throw new Error("Chưa chọn loại quyển nào (GCS, GCT hoặc GNO).");
  }
  const validation = validateYearEndTemplate(Object.assign(
    bookTypes.gno ? {} : YEAR_END_DEFAULT_TEMPLATE,
    options.template || {},
    { targetYear: options.targetYear }));
  if (!validation.ok) {
    throw new Error(validation.errors.map((e) => e.message).join(" "));
  }
  if (!units.length) {
    throw new Error("Chưa chọn đơn vị nào, chưa chạy.");
  }
  const template = validation.value;
  const year = validation.value.targetYear;

  log("Bắt đầu: đọc đơn vị gốc…");
  let originUnit = "";
  let originDvtts = [];
  if (bookTypes.gno) {
    const originBooks = await loadYearEndBooks(fetchFn, origin,
      { timeoutMs: options.timeoutMs, log });
    originUnit = yearEndUnitCode(originBooks);
    originDvtts = Array.from(new Set(
      originBooks.map((b) => b.dvtt).filter(Boolean)));
  } else {
    try {
      const b = bookTypes.gct
        ? await loadGctBooks(fetchFn, origin, options.timeoutMs)
        : await loadGcsBooks(fetchFn, origin, options.timeoutMs);
      originUnit = yearEndUnitCode(b);
      originDvtts = Array.from(new Set(b.map((x) => x.dvtt).filter(Boolean)));
    } catch (_) {}
    if (!originUnit && options.originUnit) {
      originUnit = yeText(options.originUnit);
      originDvtts = [originUnit];
    }
  }
  if (!originUnit || originDvtts.length > 1) {
    throw new Error("Chưa đọc được đơn vị gốc từ DVTT danh sách quyển " +
      "của phiên hiện tại nên không chạy hàng loạt (không đổi đơn vị " +
      "mù vì không biết đường khôi phục). Hãy Thiết lập sang một đơn " +
      "vị đã có quyển, tải lại rồi chạy.");
  }
  log("Đơn vị gốc " + originUnit +
    ": chạy xong sẽ khôi phục về đơn vị này.");

  const counts = { success: 0, already: 0, failed: 0, total: units.length };
  let lastError = null;
  const results = [];
  let stopped = false;
  let switched = false;
  let restoreError = "";
  try {
    for (const unit of units) {
      while (isPaused() && !isStopped()) await sleepFn(300);
      if (isStopped()) { stopped = true; break; }
      switched = true;
      log(yearEndUnitLogLine(unit, "đang chạy…"));
      onProgress(Object.assign({}, counts,
        { processed: results.length, current: unit, lastError }));
      try {
        const result = await runYearEndUnit({
          fetchFn, origin, unit, targetYear: year, template,
          bookTypes, gcsConfig: options.gcsConfig, gctConfig: options.gctConfig,
          today: options.today, timeoutMs: options.timeoutMs,
          onRollbackItem: options.onRollbackItem,
          allowAddMissingParams: !!options.allowAddMissingParams,
          // Nhật ký từng bước hiện ngay, không nuốt vào mảng chờ xong.
          log: (t) => log(unit.ma + ": " + t),
        });
        if (result.status === "already") {
          counts.already++;
          const detailTxt = result.summaryParts && result.summaryParts.length
            ? result.summaryParts.join("; ")
            : (result.plan.targetBook.tenQuyen + ", tham số " +
                result.plan.paramValue);
          const line = yearEndUnitLogLine(unit, "đã có", detailTxt);
          results.push({ ma: unit.ma, ten: unit.ten,
            status: "already", detail: line });
          log(line);
        } else {
          counts.success++;
          let detailTxt;
          if (result.summaryParts && result.summaryParts.length) {
            detailTxt = result.summaryParts.join("; ");
          } else {
            const parts = [
              result.action === "activated"
                ? "kích hoạt quyển đã có " + result.plan.applied.tenQuyen +
                  " (giữ nguyên giá trị cũ, không áp số ô nhập)"
                : result.action === "created"
                  ? "tạo mới " + result.plan.applied.tenQuyen + " (" +
                    result.plan.applied.kyHieu + ")"
                  : "quyển " + result.plan.applied.tenQuyen +
                    " đã hoạt động",
            ];
            if (result.suspended.length) {
              parts.push("tạm ngưng " + result.suspended.join(", "));
            }
            if (result.paramFixed.length) {
              parts.push("sửa tham số " + result.paramFixed.join("/") +
                " = " + result.plan.paramValue);
            }
            detailTxt = parts.join("; ");
          }
          const line = yearEndUnitLogLine(unit, "thành công", detailTxt);
          results.push({ ma: unit.ma, ten: unit.ten,
            status: "done", detail: line });
          log(line);
        }
      } catch (e) {
        counts.failed++;
        const reason = e && e.message ? e.message : String(e);
        const line = yearEndErrorLogLine(unit, reason);
        lastError = { ma: unit.ma, ten: unit.ten, reason };
        results.push({ ma: unit.ma, ten: unit.ten,
          status: "error", detail: line, reason });
        log(line, { kind: "error", unit, reason });
      }
      onProgress(Object.assign({}, counts,
        { processed: results.length, current: unit, lastError }));
    }
    if (stopped) {
      log("Đã dừng: còn " + (units.length - results.length) +
        " đơn vị chưa chạy.");
    }
  } finally {
    if (switched) {
      try {
        log("Đang khôi phục đơn vị gốc " + originUnit + "…");
        await switchYearEndUnit(fetchFn, origin, originUnit,
          options.timeoutMs);
        log("Đã khôi phục đơn vị gốc " + originUnit + ".");
      } catch (e) {
        restoreError = e && e.message ? e.message : String(e);
        log("Lỗi khôi phục đơn vị gốc " + originUnit + ": " +
          restoreError + " — hãy Thiết lập thủ công về " +
          originUnit + ".");
      }
    }
  }
  onProgress(Object.assign({}, counts,
    { processed: results.length, current: null, lastError }));
  return {
    success: counts.success, already: counts.already,
    failed: counts.failed, total: counts.total,
    processed: results.length,
    remaining: units.length - results.length,
    stopped, results, originUnit,
    // Chưa đổi đơn vị lần nào (dừng trước đơn vị đầu) thì phiên vẫn
    // ở đơn vị gốc, coi như đã khôi phục.
    restored: !switched || !restoreError,
    restoreError,
  };
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    YEAR_END_PARAM_CODES, YEAR_END_BOOKS_PATH, YEAR_END_ADD_PATH,
    YEAR_END_UPDATE_PATH, YEAR_END_PARAMS_PATH,
    YEAR_END_PARAM_SAVE_PATH, YEAR_END_SWITCH_PATH,
    GCS_BOOKS_PATH, GCS_ADD_PATH, GCS_UPDATE_PATH,
    GCT_BOOKS_PATH, GCT_ADD_PATH, GCT_UPDATE_PATH,
    YEAR_END_API_TIMEOUT_MS, YEAR_END_PARAM_MAX_PAGES,
    YEAR_END_DEFAULT_TEMPLATE, normalizeYearEndUnit,
    filterYearEndUnits, applyYearEndCheckAll, yearEndCheckAllState,
    selectedYearEndUnits, defaultYearEndBookFields, applyYearEndTemplate,
    validateYearEndTemplate, normalizeYearEndBook, yearEndUnitCode,
    verifyYearEndBooksUnit, yearEndParamValue, yearEndTodayText,
    findYearEndTargetBook, planYearEndBook, yearEndBookUrlValue,
    yearEndApiUrl, switchYearEndUnit, loadYearEndBooks,
    loadYearEndParams, runYearEndBook, runYearEndUnit,
    yePad7, yeConvertArray, normalizeGcsBook, normalizeGctBook,
    loadGcsBooks, loadGctBooks, runGcsForUnit, runGctForUnit,
    yearEndBulkProgressText, yearEndUnitLogLine, yearEndErrorLogLine, runYearEndBulk,
  };
}
Object.assign(globalThis, {
  YEAR_END_PARAM_CODES, YEAR_END_DEFAULT_TEMPLATE,
  GCS_BOOKS_PATH, GCS_ADD_PATH, GCS_UPDATE_PATH,
  GCT_BOOKS_PATH, GCT_ADD_PATH, GCT_UPDATE_PATH,
  normalizeYearEndUnit, filterYearEndUnits, applyYearEndCheckAll,
  yearEndCheckAllState, selectedYearEndUnits, defaultYearEndBookFields, applyYearEndTemplate,
  validateYearEndTemplate, normalizeYearEndBook, yearEndUnitCode,
  verifyYearEndBooksUnit, yearEndParamValue, yearEndTodayText,
  findYearEndTargetBook, planYearEndBook, yearEndBookUrlValue,
  switchYearEndUnit, loadYearEndBooks, loadYearEndParams,
  runYearEndBook, runYearEndUnit, yePad7, yeConvertArray,
  normalizeGcsBook, normalizeGctBook, loadGcsBooks, loadGctBooks,
  runGcsForUnit, runGctForUnit,
  yearEndBulkProgressText, yearEndErrorLogLine,
  yearEndUnitLogLine, runYearEndBulk,
});
__hisL3Modules.yearend = __hisL3ModuleVersion;
})();
