// His L3 - VDH Tool 0.69 — Thêm thuốc vào DMDC SYT (module Dược).
// 0.69 sửa ánh xạ theo kiểm chứng thật Nghệ mật ong: Đóng gói←QUY_CACH,
// Quyết định←TT_THAU nguyên chuỗi, Công bố←năm trong TT_THAU,
// Mã quyết định=0, Đơn giá thông tư←DON_GIA_BH.
// Import Excel ánh xạ đọc local trong Side Panel, không gửi file đi.
// Phân loại: MA_THUOC bắt đầu "05" = thuốc YHCT, còn lại Tân dược.
// API theo HAR người dùng gửi 01/01/2027 (xem API-DMDC-SYT.md).
"use strict";
if (typeof globalThis !== "undefined" &&
    globalThis.__hisL3DmdcVersion === "0.69.0") {
  // đã nạp
} else {
if (typeof globalThis !== "undefined") globalThis.__hisL3DmdcVersion = "0.69.0";
const __hisL3ModuleVersion = "0.69.0";

function dmdcClassify(code) {
  const c = String(code || "").trim();
  if (!c) return "";
  return c.startsWith("05") ? "YHCT" : "TAN_DUOC";
}
function dmdcRowsFromArrays(arrays) {
  const rows = (arrays || []).filter((r) => r && r.some((c) =>
    c !== null && c !== undefined && String(c).trim() !== ""));
  if (!rows.length) throw new Error("File Excel trống");
  const heads = rows[0].map((h) => String(h || "").trim().toUpperCase());
  const need = ["MA_THUOC", "TEN_THUOC", "TEN_HOAT_CHAT", "DON_VI_TINH",
    "HAM_LUONG", "DUONG_DUNG", "MA_DUONG_DUNG", "SO_DANG_KY",
    "SO_LUONG", "DON_GIA", "DON_GIA_BH", "QUY_CACH", "TT_THAU",
    "NHA_SX", "NUOC_SX"];
  const idx = {};
  for (const n of need) {
    idx[n] = heads.indexOf(n);
    if (idx[n] < 0) throw new Error("Thiếu cột " + n + " trong file ánh xạ");
  }
  const out = [];
  rows.slice(1).forEach((r, i) => {
    // Giữ nguyên tuyệt đối từng ký tự từ file ánh xạ (không trim khoảng trắng
    // hay xóa xuống dòng) để khớp 100% dữ liệu Cổng Giám định BHXH.
    const get = (n) => r[idx[n]] === null || r[idx[n]] === undefined
      ? "" : String(r[idx[n]]);
    const code = get("MA_THUOC");
    out.push({
      key: i + "|" + code + "|" + get("SO_DANG_KY"),
      line: i + 2,
      maThuoc: code, tenThuoc: get("TEN_THUOC"),
      hoatChat: get("TEN_HOAT_CHAT"), dvt: get("DON_VI_TINH"),
      hamLuong: get("HAM_LUONG"), duongDung: get("DUONG_DUNG"),
      maDuongDung: get("MA_DUONG_DUNG"), soDangKy: get("SO_DANG_KY"),
      soLuong: get("SO_LUONG"), donGia: get("DON_GIA"),
      donGiaBh: get("DON_GIA_BH"), quyCach: get("QUY_CACH"),
      ttThau: get("TT_THAU"),
      nhaSx: get("NHA_SX"), nuocSx: get("NUOC_SX"),
      loai: dmdcClassify(code),
    });
  });
  return out;
}
function dmdcCounts(rows) {
  const codes = (rows || []).map((r) => r.maThuoc).filter(Boolean);
  const dup = [...new Set(codes.filter((c, i) => codes.indexOf(c) !== i))];
  return {
    total: (rows || []).length,
    yhct: (rows || []).filter((r) => r.loai === "YHCT").length,
    tanDuoc: (rows || []).filter((r) => r.loai === "TAN_DUOC").length,
    missing: (rows || []).filter((r) => !r.maThuoc).length,
    duplicates: dup,
  };
}
// Công bố = năm (đoạn 4 số) trong TT_THAU, vd
// "45/QĐ-BV;G3;N3;2026;79" -> "2026" (kiểm chứng thật Nghệ mật ong).
function dmdcCongBo(ttThau) {
  const seg = String(ttThau || "").split(";").map((x) => x.trim())
    .find((x) => /^\d{4}$/.test(x));
  if (seg) return seg;
  const m = String(ttThau || "").match(/\b(?:19|20)\d{2}\b/);
  return m ? m[0] : "";
}
// Trường 13 = combobox Tân dược/YHCT: 0 = YHCT, 1 = Tân dược,
// 2 = Vị thuốc YHCT, 3 = Vật tư (xác minh từ <select id="lathuoc_syt">).
// Trường 4 = HOACHAT_THEO_SDK: YHCT bị disable nên gửi "0", Tân dược bắt buộc
// nhập hoạt chất. HIS đổi "+" -> "U002B" ở cả 4 trường [0],[3],[4],[5] rồi
// POST url=<encodeURIComponent(convertArray(str))> (double-encode qua $.post).
function dmdcEscapePlus(v) {
  return String(v === null || v === undefined ? "" : v).replace(/\+/g, "U002B");
}
function dmdcPayloadParts(row, maHangSx, maNuocSx) {
  const isYhct = row.loai === "YHCT";
  return [
    dmdcEscapePlus(row.tenThuoc), row.soDangKy, row.maThuoc,
    dmdcEscapePlus(row.hoatChat),
    isYhct ? "0" : dmdcEscapePlus(row.hoatChat),
    dmdcEscapePlus(row.hamLuong),
    row.maDuongDung, row.duongDung, String(maHangSx), row.nhaSx,
    String(maNuocSx), row.nuocSx, row.quyCach || "0",
    isYhct ? "0" : "1", dmdcCongBo(row.ttThau),
    row.donGia || "0", row.donGiaBh || "0", row.dvt, row.ttThau || "",
    row.soLuong || "0", "0",
  ];
}
function dmdcEncodePayload(parts) {
  const joined = (parts || []).map((p) =>
    String(p === null || p === undefined ? "" : p)
      .replace(/```/g, "").replace(/&/g, "+")).join("```");
  return encodeURIComponent(joined);
}
function dmdcPostBody(parts) {
  return new URLSearchParams({ url: dmdcEncodePayload(parts) }).toString();
}
// Điền thử vào form HIS dmdc_vattu_soyte (id trường xác minh từ DOM thật),
// KHÔNG lưu: người dùng thấy đúng mới bấm Thêm.
// YHCT (lathuoc_syt=0): #hoatchatsdk_syt bị HIS disable nên để "0".
function dmdcFormValues(row) {
  const isYhct = row && row.loai === "YHCT";
  return [
    ["tenthuoc_syt", "Tên thuốc/vật tư", row.tenThuoc],
    ["sdk_syt", "Số đăng ký", row.soDangKy],
    ["mahoatchat_syt", "Mã hoạt chất", row.maThuoc],
    ["hoatchat_syt", "Hoạt chất", row.hoatChat],
    ["hoatchatsdk_syt", "Hoạt chất theo SDK", isYhct ? "0" : row.hoatChat],
    ["hamluong_syt", "Hàm lượng", row.hamLuong],
    ["maduongdung_syt", "Mã đường dùng", row.maDuongDung],
    ["duongdung_syt", "Đường dùng", row.duongDung],
    ["tenhsx_syt", "Hãng sản xuất", row.nhaSx],
    ["tennsx_syt", "Nước sản xuất", row.nuocSx],
    ["dgoi_syt", "Đóng gói", row.quyCach || "0"],
    ["congbo_syt", "Công bố", dmdcCongBo(row.ttThau)],
    ["dongia_syt", "Đơn giá", row.donGia || "0"],
    ["dongiatt_syt", "Đơn giá thông tư", row.donGiaBh || "0"],
    ["donvitinh_syt", "Đơn vị tính", row.dvt],
    ["quyetdinh_syt", "Quyết định", row.ttThau || ""],
    ["soluong_syt", "Số lượng", row.soLuong || "0"],
    ["maquyetdinh_syt", "Mã quyết định", "0"],
  ];
}
function dmdcLoaiLabel(row) {
  return row && row.loai === "YHCT" ? "Thuốc YHCT" : "Thuốc tân dược";
}
function dmdcExistingKey(maHoatChat, soDangKy, tenThuoc) {
  return [maHoatChat, soDangKy, tenThuoc]
    .map((s) => String(s || "").trim().toLowerCase()).join("|");
}
// Khóa đối chiếu ĐẦY ĐỦ mọi trường trên form DMDC SYT: chỉ coi là trùng
// khi toàn bộ trường đều giống hệt nhau; chỉ cần khác 1 trường (hoạt chất,
// hàm lượng, hãng SX, nước SX, đơn giá, quyết định, công bố...) là thêm mới.
function dmdcFullRowKey(src, lathuocOverride) {
  const r = src || {};
  const norm = (v) => String(v === null || v === undefined ? "" : v)
    .trim().replace(/\s+/g, " ").toLowerCase();
  const num = (v) => {
    const s = norm(v);
    if (!s) return "0";
    const n = Number(s.replace(/,/g, ""));
    return Number.isFinite(n) ? String(n) : s;
  };
  const isApi = "MAHOATCHAT" in r || "TENTHUOC" in r || "SO_DANGKY" in r;
  if (isApi) {
    return [
      norm(lathuocOverride !== undefined ? lathuocOverride : ""),
      norm(r.MAHOATCHAT),
      norm(r.SO_DANGKY),
      norm(r.TENTHUOC),
      norm(r.HOATCHAT),
      norm(r.HAMLUONG),
      norm(r.MADUONGDUNG),
      norm(r.DUONGDUNG || r.DUONGDUONG),
      norm(r.DVT),
      norm(r.DONGGOI || "0"),
      norm(r.HANG_SANXUAT),
      norm(r.NUOC_SANXUAT),
      num(r.DONGIA),
      num(r.DONGIA_TT),
      num(r.SOLUONG),
      norm(r.QUYETDINH),
      norm(r.CONGBO),
    ].join("|");
  }
  const loaiCode = lathuocOverride !== undefined
    ? String(lathuocOverride) : (r.loai === "YHCT" ? "0" : "1");
  return [
    norm(loaiCode),
    norm(r.maThuoc),
    norm(r.soDangKy),
    norm(r.tenThuoc),
    norm(r.hoatChat),
    norm(r.hamLuong),
    norm(r.maDuongDung),
    norm(r.duongDung),
    norm(r.dvt),
    norm(r.quyCach || "0"),
    norm(r.nhaSx),
    norm(r.nuocSx),
    num(r.donGia),
    num(r.donGiaBh),
    num(r.soLuong),
    norm(r.ttThau),
    norm(dmdcCongBo(r.ttThau)),
  ].join("|");
}
// --- Đọc .xlsx local không thư viện: unzip (deflate-raw) + XML ---
async function dmdcUnzip(buf) {
  const dv = new DataView(buf); const u8 = new Uint8Array(buf);
  let eocd = -1;
  for (let i = u8.length - 22; i >= 0; i--) {
    if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error("File không phải .xlsx hợp lệ");
  const count = dv.getUint16(eocd + 10, true);
  let off = dv.getUint32(eocd + 16, true);
  const files = {};
  for (let n = 0; n < count; n++) {
    if (dv.getUint32(off, true) !== 0x02014b50) break;
    const method = dv.getUint16(off + 10, true);
    const compSize = dv.getUint32(off + 20, true);
    const nameLen = dv.getUint16(off + 28, true);
    const extraLen = dv.getUint16(off + 30, true);
    const commentLen = dv.getUint16(off + 32, true);
    const localOff = dv.getUint32(off + 42, true);
    const name = new TextDecoder().decode(
      u8.slice(off + 46, off + 46 + nameLen));
    const lNameLen = dv.getUint16(localOff + 26, true);
    const lExtraLen = dv.getUint16(localOff + 28, true);
    const start = localOff + 30 + lNameLen + lExtraLen;
    const comp = u8.slice(start, start + compSize);
    if (method === 0) files[name] = comp;
    else if (method === 8) {
      const stream = new Blob([comp]).stream()
        .pipeThrough(new DecompressionStream("deflate-raw"));
      files[name] = new Uint8Array(await new Response(stream).arrayBuffer());
    }
    off += 46 + nameLen + extraLen + commentLen;
  }
  return files;
}
function dmdcColIndex(ref) {
  const letters = String(ref || "").replace(/[^A-Z]/gi, "").toUpperCase();
  let n = 0;
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}
async function dmdcParseXlsx(arrayBuffer) {
  const files = await dmdcUnzip(arrayBuffer);
  const dec = (b) => new TextDecoder().decode(b);
  const shared = [];
  if (files["xl/sharedStrings.xml"]) {
    const doc = new DOMParser().parseFromString(
      dec(files["xl/sharedStrings.xml"]), "text/xml");
    doc.querySelectorAll("si").forEach((si) => {
      shared.push([...si.querySelectorAll("t")]
        .map((t) => t.textContent).join(""));
    });
  }
  // 0.74: sheet đầu tiên theo workbook.xml (tên file sheet nội bộ
  // không luôn là sheet1.xml khi Excel lưu lại).
  let sheetName = "";
  try {
    const wb = new DOMParser().parseFromString(
      dec(files["xl/workbook.xml"]), "text/xml");
    const first = wb.querySelector("sheets sheet");
    const rid = first && (first.getAttribute("r:id") ||
      first.getAttributeNS(
        "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
        "id"));
    const relDoc = new DOMParser().parseFromString(
      dec(files["xl/_rels/workbook.xml.rels"]), "text/xml");
    relDoc.querySelectorAll("Relationship").forEach((rel) => {
      if (rel.getAttribute("Id") === rid) {
        let target = String(rel.getAttribute("Target") || "")
          .replace(/^\//, "");
        if (!target.startsWith("xl/")) target = "xl/" + target;
        sheetName = target;
      }
    });
  } catch (_) { sheetName = ""; }
  if (!sheetName || !files[sheetName]) {
    sheetName = Object.keys(files)
      .find((n) => /^xl\/worksheets\/sheet1\.xml$/.test(n)) ||
      Object.keys(files).find((n) => /^xl\/worksheets\/.+\.xml$/.test(n));
  }
  if (!sheetName) throw new Error("Không thấy sheet dữ liệu trong file");
  const doc = new DOMParser().parseFromString(dec(files[sheetName]), "text/xml");
  const arrays = [];
  doc.querySelectorAll("sheetData row").forEach((rowEl) => {
    const arr = [];
    rowEl.querySelectorAll("c").forEach((c) => {
      const i = dmdcColIndex(c.getAttribute("r"));
      const t = c.getAttribute("t");
      const v = c.querySelector("v");
      const is = c.querySelector("is t");
      let val = "";
      if (t === "s" && v) val = shared[Number(v.textContent)] || "";
      else if (is) val = is.textContent;
      else if (v) val = v.textContent;
      if (i >= 0) arr[i] = val;
    });
    arrays.push(arr);
  });
  return dmdcRowsFromArrays(arrays);
}
if (typeof module !== "undefined" && module.exports) {
  module.exports = { dmdcClassify, dmdcRowsFromArrays, dmdcCounts,
    dmdcEscapePlus, dmdcPayloadParts, dmdcEncodePayload, dmdcPostBody,
    dmdcExistingKey, dmdcFullRowKey, dmdcColIndex,
    dmdcCongBo, dmdcFormValues, dmdcLoaiLabel };
}
Object.assign(globalThis, { dmdcClassify, dmdcRowsFromArrays, dmdcCounts,
  dmdcEscapePlus, dmdcPayloadParts, dmdcEncodePayload, dmdcPostBody,
  dmdcExistingKey, dmdcFullRowKey, dmdcParseXlsx,
  dmdcCongBo, dmdcFormValues, dmdcLoaiLabel });
}
