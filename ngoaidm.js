// His L3 - VDH Tool 0.79 — Thêm Dược vật tư ngoài DM BHYT (module Dược).
// Route /web_his/duocvattungoaidm. HAR 01/01/2027 18:24 bắt API Thêm
// GET themvattungoaidm?url=<20 trường nối ```>&sothau=<số thầu>;
// response "1" = đã tồn tại, "0" = thêm mới (tổng danh sách tăng 1).
// Thêm hàng loạt gọi API trực tiếp; Điền thử vẫn điền form, chưa lưu.
// File mẫu .xlsx 3 sheet: sheet1 DM import (cột bắt buộc ghi * (bắt buộc)),
// sheet2 Loại vật tư, sheet3 Là thuốc; 1 dòng ví dụ (tự bỏ khi import),
// dòng hướng dẫn bắt đầu # (tự bỏ). Import .csv/.xlsx đọc local.
"use strict";
if (typeof globalThis !== "undefined" &&
    globalThis.__hisL3NgoaiDmVersion === "0.79.0") {
  // đã nạp
} else {
if (typeof globalThis !== "undefined") globalThis.__hisL3NgoaiDmVersion = "0.79.0";

// 19 trường form Thông tin dược vật tư (khảo sát thật 01/01/2027).
// required: 6 trường dấu * trên form. Ngoài danh mục khóa đã tích sẵn.
const NGOAIDM_COLUMNS = [
  { key: "tenVatTu", label: "Tên vật tư", required: true, example: "Thuốc ví dụ 10mg" },
  { key: "donViTinh", label: "Đơn vị tính", required: true, example: "Viên" },
  { key: "cachSuDung", label: "Cách sử dụng", required: true, example: "Uống" },
  { key: "donGiaBv", label: "Đơn giá BV", required: true, example: "1000" },
  { key: "nhaSanXuat", label: "Nhà sản xuất", required: true, example: "Tên hãng đúng như danh sách HIS" },
  { key: "nuocSanXuat", label: "Nước sản xuất", required: true, example: "Việt Nam" },
  { key: "loaiVatTu", label: "Loại vật tư", example: "Thuốc Thường" },
  { key: "nhomVatTu", label: "Nhóm vật tư", example: "Thuốc thường" },
  { key: "hoatChat", label: "Hoạt chất", example: "Hoạt chất ví dụ" },
  { key: "hamLuong", label: "Hàm lượng", example: "10mg" },
  { key: "loaiHinh", label: "Loại hình", example: "" },
  { key: "quyCach", label: "Quy cách", example: "Hộp 3 vỉ x 10 viên" },
  { key: "ghiChu", label: "Ghi chú", example: "" },
  { key: "soGiayPhep", label: "Số giấy phép đăng ký", example: "VD-00000-00" },
  { key: "soThau", label: "Số thầu", example: "" },
  { key: "dangThuoc", label: "Dạng thuốc", example: "Viên nén" },
  { key: "laThuoc", label: "Là thuốc", example: "Thuốc tân dược" },
  { key: "tamNgung", label: "Tạm ngưng", example: "Không" },
  { key: "ngoaiDanhMuc", label: "Ngoài danh mục", example: "Có" },
];
const NGOAIDM_REQUIRED = NGOAIDM_COLUMNS.filter((c) => c.required);
// 13 Loại vật tư thật trên form (xác minh từ <select id="MaLoaiVatTu">).
const NGOAIDM_LOAI_VAT_TU_CODES = {
  "Dược liệu YHCTR": "VT",
  "Dịch truyền": "DICHTRUYEN",
  "Hóa chất": "HC",
  "Thuốc Thường": "TH",
  "Thuốc dịch truyền": "ALLTHUOC",
  "Thuốc gây nghiện": "TH_NGHIEN",
  "Thuốc hướng tâm thần (Tiền chất)": "TH_HTT",
  "Vaccin": "Vaccin",
  "Vật tư": "ALLVATTU",
  "Vật tư hóa chất xét nghiệm": "VT_HCXN",
  "Vật tư thay thế": "VT_TT",
  "Vật tư tiêu hao": "VT_TH",
  "Y dụng cụ": "YDC",
};
const NGOAIDM_LOAI_VAT_TU = Object.keys(NGOAIDM_LOAI_VAT_TU_CODES);
// 4 giá trị Là thuốc thật trên form (xác minh từ <select id="lathuoc">).
const NGOAIDM_LA_THUOC_CODES = {
  "Thuốc tân dược": "1",
  "Chế phẩm YHCT": "0",
  "Vị thuốc YHCT": "2",
  "Vật tư y tế": "3",
};
const NGOAIDM_LA_THUOC = Object.keys(NGOAIDM_LA_THUOC_CODES);

function ngoaidmNormHeader(s) {
  return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/gi, "d").toUpperCase().replace(/[^A-Z0-9]/g, "");
}
const NGOAIDM_HEADER_ALIASES = {};
for (const c of NGOAIDM_COLUMNS) {
  NGOAIDM_HEADER_ALIASES[ngoaidmNormHeader(c.label)] = c.key;
  NGOAIDM_HEADER_ALIASES[ngoaidmNormHeader(c.key)] = c.key;
}
Object.assign(NGOAIDM_HEADER_ALIASES, {
  TENVATTU: "tenVatTu", DVT: "donViTinh", DONVITINH: "donViTinh",
  CACHSUDUNG: "cachSuDung", DONGIABV: "donGiaBv", DONGIA: "donGiaBv",
  NHASX: "nhaSanXuat", TENNHASX: "nhaSanXuat", HANGSANXUAT: "nhaSanXuat",
  NUOCSX: "nuocSanXuat", TENNUOCSX: "nuocSanXuat",
  LOAIVATTU: "loaiVatTu", NHOMVATTU: "nhomVatTu", HOATCHAT: "hoatChat",
  HAMLUONG: "hamLuong", LOAIHINH: "loaiHinh", QUYCACH: "quyCach",
  GHICHU: "ghiChu", SOGPDK: "soGiayPhep", SODANGKY: "soGiayPhep",
  SOTHAU: "soThau", DANGTHUOC: "dangThuoc", LATHUOC: "laThuoc",
  TAMNGUNG: "tamNgung", NGOAIDANHMUC: "ngoaiDanhMuc",
  NGOAIDANHMUCBHYT: "ngoaiDanhMuc",
});

function ngoaidmColumnHeader(c) {
  return c.label + (c.required ? " * (bắt buộc)" : "");
}
function ngoaidmCsvCell(v) {
  let s = String(v === null || v === undefined ? "" : v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return '"' + s.replace(/"/g, '""') + '"';
}
// File mẫu CSV (BOM UTF-8 mở bằng Excel): hướng dẫn #, tiêu đề cột
// bắt buộc có *, 1 dòng VÍ DỤ tự bỏ khi import lại.
function ngoaidmTemplateCsv() {
  const lines = [
    "# File mẫu Thêm Dược vật tư ngoài DM BHYT — His L3 - VDH Tool",
    "# Cột ghi * (bắt buộc) là bắt buộc (6 cột đầu). Xóa dòng VÍ DỤ, điền mỗi dòng một dược vật tư rồi import lại vào addon.",
    "# Nhà sản xuất/Nước sản xuất ghi đúng tên trong danh sách HIS (autocomplete). Là thuốc: Thuốc tân dược / Chế phẩm YHCT / Vị thuốc YHCT / Vật tư y tế. Tạm ngưng/Ngoài danh mục: Có hoặc Không.",
    NGOAIDM_COLUMNS.map((c) =>
      ngoaidmCsvCell(ngoaidmColumnHeader(c))).join(","),
    NGOAIDM_COLUMNS.map((c, i) => ngoaidmCsvCell(i === 0
      ? "VÍ DỤ - XÓA DÒNG NÀY - " + c.example : c.example)).join(","),
  ];
  return "\uFEFF" + lines.join("\r\n") + "\r\n";
}

// 3 sheet file mẫu: sheet1 DM import, sheet2 Loại vật tư, sheet3 Là thuốc.
function ngoaidmTemplateSheets() {
  const guide = [
    "# File mẫu Thêm Dược vật tư ngoài DM BHYT — His L3 - VDH Tool",
    "# Cột ghi * (bắt buộc) là bắt buộc (6 cột đầu). Xóa dòng VÍ DỤ, điền mỗi dòng một dược vật tư rồi import lại vào addon (chỉ đọc sheet này).",
    "# Cột Loại vật tư chọn theo sheet Loại vật tư; cột Là thuốc chọn theo sheet Là thuốc. Nhà sản xuất/Nước sản xuất ghi đúng tên trong danh sách HIS. Tạm ngưng/Ngoài danh mục: Có hoặc Không.",
  ];
  const sheet1 = guide.map((g) => [g]);
  sheet1.push(NGOAIDM_COLUMNS.map(ngoaidmColumnHeader));
  sheet1.push(NGOAIDM_COLUMNS.map((c, i) => i === 0
    ? "VÍ DỤ - XÓA DÒNG NÀY - " + c.example : c.example));
  return [
    { name: "DM import", rows: sheet1 },
    { name: "Loại vật tư", rows: [["Loại vật tư"],
      ...NGOAIDM_LOAI_VAT_TU.map((v) => [v])] },
    { name: "Là thuốc", rows: [["Là thuốc"],
      ...NGOAIDM_LA_THUOC.map((v) => [v])] },
  ];
}
function ngoaidmXmlEscape(v) {
  return String(v === null || v === undefined ? "" : v)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
function ngoaidmColLetter(i) {
  let n = i + 1, out = "";
  while (n > 0) { const m = (n - 1) % 26;
    out = String.fromCharCode(65 + m) + out; n = Math.floor((n - 1) / 26); }
  return out;
}
function ngoaidmSheetXml(sheet, isFirst) {
  const headerRow = isFirst ? 4 : 1;
  const widths = isFirst
    ? NGOAIDM_COLUMNS.map((c) => Math.max(14, c.label.length + 6))
    : [42];
  let xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    '<sheetViews><sheetView workbookViewId="0">' +
    '<pane ySplit="' + headerRow + '" topLeftCell="A' + (headerRow + 1) +
    '" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>' +
    widths.map((w, i) => '<col min="' + (i + 1) + '" max="' + (i + 1) +
      '" width="' + w + '" customWidth="1"/>').join("") +
    '</cols><sheetData>';
  sheet.rows.forEach((row, r) => {
    xml += '<row r="' + (r + 1) + '">';
    row.forEach((v, c) => {
      if (v === "" || v === null || v === undefined) return;
      xml += '<c r="' + ngoaidmColLetter(c) + (r + 1) +
        '" t="inlineStr"' + (r + 1 === headerRow ? ' s="1"' : "") +
        '><is><t xml:space="preserve">' + ngoaidmXmlEscape(v) +
        '</t></is></c>';
    });
    xml += '</row>';
  });
  xml += '</sheetData>';
  if (isFirst) {
    const loaiCol = ngoaidmColLetter(
      NGOAIDM_COLUMNS.findIndex((c) => c.key === "loaiVatTu"));
    const laCol = ngoaidmColLetter(
      NGOAIDM_COLUMNS.findIndex((c) => c.key === "laThuoc"));
    xml += '<dataValidations count="2">' +
      '<dataValidation type="list" allowBlank="1" showDropDown="0" sqref="' +
      loaiCol + '5:' + loaiCol + '500"><formula1>\'Loại vật tư\'!$A$2:$A$' +
      (NGOAIDM_LOAI_VAT_TU.length + 1) + '</formula1></dataValidation>' +
      '<dataValidation type="list" allowBlank="1" showDropDown="0" sqref="' +
      laCol + '5:' + laCol + '500"><formula1>\'Là thuốc\'!$A$2:$A$' +
      (NGOAIDM_LA_THUOC.length + 1) + '</formula1></dataValidation>' +
      '</dataValidations>';
  }
  return xml + '</worksheet>';
}
const NGOAIDM_CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0; }
  return t;
})();
function ngoaidmCrc32(bytes) {
  let c = 0xFFFFFFFF;
  for (const b of bytes) c = NGOAIDM_CRC_TABLE[(c ^ b) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}
// ZIP stored (không nén) đủ cho .xlsx nhỏ, không cần thư viện ngoài.
function ngoaidmZipStored(entries) {
  const enc = new TextEncoder();
  const chunks = [], central = [];
  let offset = 0;
  const u16 = (v) => [v & 255, (v >>> 8) & 255];
  const u32 = (v) => [v & 255, (v >>> 8) & 255, (v >>> 16) & 255,
    (v >>> 24) & 255];
  for (const [name, text] of entries) {
    const nameBytes = enc.encode(name), data = enc.encode(text);
    const crc = ngoaidmCrc32(data);
    const local = new Uint8Array([0x50, 0x4B, 3, 4, ...u16(20), ...u16(0x0800),
      ...u16(0), ...u16(0), ...u16(0x5E21), ...u32(crc),
      ...u32(data.length), ...u32(data.length),
      ...u16(nameBytes.length), ...u16(0), ...nameBytes]);
    chunks.push(local, data);
    central.push(new Uint8Array([0x50, 0x4B, 1, 2, ...u16(20), ...u16(20),
      ...u16(0x0800), ...u16(0), ...u16(0), ...u16(0x5E21), ...u32(crc),
      ...u32(data.length), ...u32(data.length), ...u16(nameBytes.length),
      ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(0),
      ...u32(offset), ...nameBytes]));
    offset += local.length + data.length;
  }
  const centralSize = central.reduce((a, c) => a + c.length, 0);
  const end = new Uint8Array([0x50, 0x4B, 5, 6, ...u16(0), ...u16(0),
    ...u16(entries.length), ...u16(entries.length), ...u32(centralSize),
    ...u32(offset), ...u16(0)]);
  const out = new Uint8Array(offset + centralSize + end.length);
  let pos = 0;
  for (const c of [...chunks, ...central, end]) { out.set(c, pos); pos += c.length; }
  return out;
}
function ngoaidmTemplateXlsx() {
  const sheets = ngoaidmTemplateSheets();
  const decl = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const contentTypes = decl +
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
    sheets.map((_, i) => '<Override PartName="/xl/worksheets/sheet' +
      (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join("") +
    '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>';
  const rels = decl +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>';
  const workbook = decl +
    '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" ' +
    'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>' +
    sheets.map((sh, i) => '<sheet name="' + ngoaidmXmlEscape(sh.name) +
      '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>').join("") +
    '</sheets></workbook>';
  const wbRels = decl +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    sheets.map((_, i) => '<Relationship Id="rId' + (i + 1) +
      '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' +
      (i + 1) + '.xml"/>').join("") +
    '<Relationship Id="rId' + (sheets.length + 1) +
    '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>';
  const styles = decl +
    '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font>' +
    '<font><b/><sz val="11"/><name val="Calibri"/></font></fonts>' +
    '<fills count="3"><fill><patternFill patternType="none"/></fill>' +
    '<fill><patternFill patternType="gray125"/></fill>' +
    '<fill><patternFill patternType="solid"><fgColor rgb="FFD9E2F3"/>' +
    '<bgColor indexed="64"/></patternFill></fill></fills>' +
    '<borders count="1"><border/></borders>' +
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
    '<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
    '<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
  return ngoaidmZipStored([
    ["[Content_Types].xml", contentTypes],
    ["_rels/.rels", rels],
    ["xl/workbook.xml", workbook],
    ["xl/_rels/workbook.xml.rels", wbRels],
    ["xl/styles.xml", styles],
    ...sheets.map((sh, i) =>
      ["xl/worksheets/sheet" + (i + 1) + ".xml",
        ngoaidmSheetXml(sh, i === 0)]),
  ]);
}
function ngoaidmBytesToBase64(bytes) {
  if (typeof Buffer !== "undefined") {
    return Buffer.from(bytes).toString("base64");
  }
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(bin);
}
function ngoaidmParseCsv(text) {
  const src = String(text || "").replace(/^\uFEFF/, "");
  const rows = []; let row = [], cell = "", quoted = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === "," || ch === ";") { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      row.push(cell); cell = ""; rows.push(row); row = [];
    } else cell += ch;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  return rows;
}
function ngoaidmValidateRow(row) {
  const errors = [];
  for (const c of NGOAIDM_REQUIRED) {
    if (!String(row[c.key] || "").trim()) {
      errors.push("Thiếu cột bắt buộc: " + c.label + " *");
    }
  }
  const gia = String(row.donGiaBv || "").replace(/[.\s]/g, "")
    .replace(",", ".");
  if (row.donGiaBv && !(Number(gia) >= 0)) {
    errors.push("Đơn giá BV không phải số: " + row.donGiaBv);
  }
  return errors;
}
function ngoaidmRowsFromArrays(arrays) {
  const raw = (arrays || []).filter((r) => r && r.some((c) =>
    c !== null && c !== undefined && String(c).trim() !== ""));
  const data = raw.filter((r) =>
    !String(r[0] || "").trim().startsWith("#"));
  if (!data.length) throw new Error("File trống");
  const heads = data[0].map((h) =>
    NGOAIDM_HEADER_ALIASES[ngoaidmNormHeader(h).replace(/BATBUOC$/, "")] || "");
  const missingCols = NGOAIDM_REQUIRED.filter((c) => !heads.includes(c.key));
  if (missingCols.length) {
    throw new Error("Thiếu cột bắt buộc trong file: " +
      missingCols.map((c) => c.label + " *").join(", ") +
      " — xuất file mẫu rồi điền theo mẫu");
  }
  const out = [];
  data.slice(1).forEach((r, i) => {
    const first = String(r[heads.indexOf("tenVatTu")] || "").trim();
    if (/^VÍ DỤ|^VI DU/i.test(first.normalize("NFC"))) return;
    const row = { line: i + 2 };
    for (const c of NGOAIDM_COLUMNS) {
      const idx = heads.indexOf(c.key);
      row[c.key] = idx < 0 || r[idx] === null || r[idx] === undefined
        ? "" : String(r[idx]).trim();
    }
    if (!row.ngoaiDanhMuc) row.ngoaiDanhMuc = "Có";
    if (!row.tamNgung) row.tamNgung = "Không";
    row.key = row.line + "|" + row.tenVatTu + "|" + row.soGiayPhep;
    row.errors = ngoaidmValidateRow(row);
    out.push(row);
  });
  if (!out.length) throw new Error("File chưa có dòng dữ liệu nào " +
    "(dòng VÍ DỤ đã tự bỏ)");
  return out;
}
function ngoaidmCounts(rows) {
  return {
    total: (rows || []).length,
    valid: (rows || []).filter((r) => !r.errors || !r.errors.length).length,
    invalid: (rows || []).filter((r) => r.errors && r.errors.length).length,
  };
}
// Giá trị điền form theo nhãn trường (form không có id khảo sát chắc
// chắn nên content tìm ô theo nhãn). Thứ tự: Loại trước Nhóm (Nhóm
// phụ thuộc Loại), autocomplete hãng/nước sau cùng.
function ngoaidmFormValues(row) {
  const order = ["loaiVatTu", "nhomVatTu", "tenVatTu", "donViTinh",
    "cachSuDung", "donGiaBv", "hoatChat", "hamLuong", "loaiHinh",
    "quyCach", "ghiChu", "soGiayPhep", "soThau", "dangThuoc",
    "laThuoc", "nhaSanXuat", "nuocSanXuat"];
  return order.map((k) => {
    const c = NGOAIDM_COLUMNS.find((x) => x.key === k);
    return [k, c.label, row[k] || ""];
  }).filter(([, , v]) => String(v).trim() !== "");
}
function ngoaidmExistingKey(ten, soGiayPhep, hoatChat, hamLuong) {
  const norm = (s) => String(s || "").trim().toLowerCase()
    .replace(/\s+/g, " ");
  return [ten, soGiayPhep, hoatChat, hamLuong].map(norm).join("|");
}
function ngoaidmYesNo(v, fallback) {
  const s = ngoaidmNormHeader(v);
  if (["CO", "1", "TRUE", "X", "YES"].includes(s)) return true;
  if (["KHONG", "0", "FALSE", "NO"].includes(s)) return false;
  return !!fallback;
}

// Payload API Thêm (HAR 18:24 + source HIS): 20 trường nối ``` + sothau riêng.
// codes: {nhom, dvtt, nhaSx, nuocSx, laThuoc} đã tra mã thật.
// HIS: TenVatTu và HoatChat đổi "+" -> "%2B"; DonGia_BV và MaLoaiHinh phải là số.
function ngoaidmNormalizeNumber(v) {
  const s = String(v === null || v === undefined ? "" : v).trim()
    .replace(/\s/g, "");
  if (!s) return "";
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) {
    return s.replace(/\./g, "").replace(",", ".");
  }
  if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) {
    return s.replace(/,/g, "");
  }
  return s.replace(",", ".");
}
function ngoaidmAddPayload(row, codes) {
  const t = (v) => String(v === null || v === undefined ? "" : v).trim()
    .replace(/```/g, "");
  const escPlus = (v) => t(v).replace(/\+/g, "%2B");
  const price = ngoaidmNormalizeNumber(row.donGiaBv);
  const loaiHinhRaw = ngoaidmNormalizeNumber(row.loaiHinh);
  const loaiHinh = /^\d+(\.\d+)?$/.test(loaiHinhRaw) ? loaiHinhRaw : "1";
  const fields = ["0", t(codes.nhom), t(codes.dvtt), escPlus(row.tenVatTu),
    escPlus(row.hoatChat), t(row.hamLuong), t(row.donViTinh), t(row.cachSuDung),
    t(row.ghiChu), price, loaiHinh, t(codes.nhaSx),
    t(codes.nuocSx), "1", ngoaidmYesNo(row.tamNgung, false) ? "true" : "false",
    t(row.soGiayPhep), t(row.quyCach), t(row.dangThuoc), "0",
    t(codes.laThuoc) || "1"];
  return { url: fields.join("```"), sothau: t(row.soThau), fields };
}
function ngoaidmAddResult(text) {
  const v = String(text || "").trim();
  if (v === "0") return "added";
  if (v === "1") return "exists";
  return "unknown";
}
// Đọc .xlsx local (unzip deflate-raw + XML), trả mảng dòng thô.
async function ngoaidmParseXlsx(arrayBuffer) {
  if (typeof dmdcUnzip === "function") { /* dùng chung nếu có */ }
  const dv = new DataView(arrayBuffer);
  const u8 = new Uint8Array(arrayBuffer);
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
    const name = new TextDecoder().decode(u8.slice(off + 46, off + 46 + nameLen));
    const start = localOff + 30 + dv.getUint16(localOff + 26, true) +
      dv.getUint16(localOff + 28, true);
    const comp = u8.slice(start, start + compSize);
    if (method === 0) files[name] = comp;
    else if (method === 8) {
      const stream = new Blob([comp]).stream()
        .pipeThrough(new DecompressionStream("deflate-raw"));
      files[name] = new Uint8Array(await new Response(stream).arrayBuffer());
    }
    off += 46 + nameLen + extraLen + commentLen;
  }
  const dec = (b) => new TextDecoder().decode(b);
  const shared = [];
  if (files["xl/sharedStrings.xml"]) {
    const doc = new DOMParser().parseFromString(
      dec(files["xl/sharedStrings.xml"]), "text/xml");
    doc.querySelectorAll("si").forEach((si) => shared.push(
      [...si.querySelectorAll("t")].map((t) => t.textContent).join("")));
  }
  // Chỉ đọc sheet đầu tiên theo workbook.xml (sheet2/3 là danh sách tra).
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
      const letters = String(c.getAttribute("r") || "")
        .replace(/[^A-Z]/gi, "").toUpperCase();
      let idx = 0;
      for (const ch of letters) idx = idx * 26 + (ch.charCodeAt(0) - 64);
      idx -= 1;
      const t = c.getAttribute("t");
      const v = c.querySelector("v");
      const is = c.querySelector("is t");
      let val = "";
      if (t === "s" && v) val = shared[Number(v.textContent)] || "";
      else if (is) val = is.textContent;
      else if (v) val = v.textContent;
      if (idx >= 0) arr[idx] = val;
    });
    arrays.push(arr);
  });
  return ngoaidmRowsFromArrays(arrays);
}
if (typeof module !== "undefined" && module.exports) {
  module.exports = { NGOAIDM_COLUMNS, NGOAIDM_REQUIRED,
    NGOAIDM_LOAI_VAT_TU, NGOAIDM_LOAI_VAT_TU_CODES,
    NGOAIDM_LA_THUOC, NGOAIDM_LA_THUOC_CODES, ngoaidmColumnHeader,
    ngoaidmTemplateSheets, ngoaidmTemplateXlsx, ngoaidmBytesToBase64,
    ngoaidmTemplateCsv, ngoaidmParseCsv, ngoaidmRowsFromArrays,
    ngoaidmValidateRow, ngoaidmCounts, ngoaidmFormValues,
    ngoaidmExistingKey, ngoaidmYesNo, ngoaidmNormHeader,
    ngoaidmNormalizeNumber, ngoaidmAddPayload, ngoaidmAddResult };
}
Object.assign(globalThis, { NGOAIDM_COLUMNS, NGOAIDM_REQUIRED,
  NGOAIDM_LOAI_VAT_TU, NGOAIDM_LOAI_VAT_TU_CODES,
  NGOAIDM_LA_THUOC, NGOAIDM_LA_THUOC_CODES, ngoaidmColumnHeader,
  ngoaidmTemplateSheets, ngoaidmTemplateXlsx, ngoaidmBytesToBase64,
  ngoaidmTemplateCsv, ngoaidmParseCsv, ngoaidmRowsFromArrays,
  ngoaidmValidateRow, ngoaidmCounts, ngoaidmFormValues,
  ngoaidmExistingKey, ngoaidmYesNo, ngoaidmParseXlsx,
  ngoaidmNormalizeNumber, ngoaidmAddPayload, ngoaidmAddResult });
}
