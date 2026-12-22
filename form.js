// Chống tiêm trùng khi reload/cập nhật addon: bọc IIFE, guard theo
// phiên bản trên globalThis; tiêm lần hai cùng bản bỏ qua, bản mới ghi
// đè lên globalThis mà không khai báo lại const ở phạm vi toàn cục.
;(function () {
"use strict";
const __hisL3ModuleVersion = "0.51.0";
const __hisL3Modules = globalThis.__hisL3VdhToolModules ||
  (globalThis.__hisL3VdhToolModules = {});
if (__hisL3Modules.form === __hisL3ModuleVersion) return;
// Logic thuần cho thao tác trên màn hình DM - Tương tác thuốc:
// chọn đúng dòng dropdown theo mã VT, check theo loại thuốc/mức/hoạt chất
// (không check từng dòng cặp) và lập kế hoạch thêm hàng loạt (bỏ qua cặp
// đã có, chống trùng tên).
// Phần chạm DOM nằm ở content.js.
"use strict";

function stripAccentsFallback(text) {
  return String(text).replace(/đ/g, "d").replace(/Đ/g, "D")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

function normNameKey(text) {
  const strip = typeof stripAccents === "function"
    ? stripAccents : stripAccentsFallback;
  return strip(String(text || "")).toLowerCase()
    .replace(/\s+/g, " ").trim();
}

// Khóa cặp theo tên thuốc không thứ tự: bảng Danh sách tương tác thuốc trên
// HIS chỉ hiện tên, không hiện mã VT, nên đối chiếu cặp đã có theo tên.
function pairNameKey(ten1, ten2) {
  return [normNameKey(ten1), normNameKey(ten2)].sort().join(" <-> ");
}

// rows: mảng mảng ô chữ của dropdown (Mã VT | Tên thuốc | Hoạt chất).
// Chỉ chọn khi mã VT khớp tuyệt đối ở một ô riêng, hoặc là token đầu tiên
// của dòng/ô gộp (jqxListBox có thể gộp "5679 Aceclofenac..." vào một div).
// Các phần tử tổ tiên/con cháu cùng một dòng bị trùng chữ ký thì tính một,
// không làm mất dòng đúng; trùng tên khác mã không bao giờ chọn bừa.
function dropdownRowHasCode(cells, maVt) {
  const target = String(maVt || "").trim();
  if (!target) return false;
  return (cells || []).some((cell) => {
    const text = String(cell || "").replace(/\s+/g, " ").trim();
    if (text === target) return true;
    const first = text.split(/[\s|·,;:()\[\]-]+/).filter(Boolean)[0];
    return first === target;
  });
}
function findDropdownRowIndex(rows, maVt) {
  const target = String(maVt || "").trim();
  if (!target) return -1;
  const hits = [];
  const signatures = new Set();
  (rows || []).forEach((cells, idx) => {
    if (!dropdownRowHasCode(cells, target)) return;
    const signature = (cells || []).join(" ")
      .split(/[^a-z0-9]+/i).map((c) => normNameKey(c)).filter(Boolean)
      .sort().join(" ");
    if (signatures.has(signature)) return;
    signatures.add(signature);
    hits.push(idx);
  });
  return hits.length === 1 ? hits[0] : -1;
}

// Menu autocomplete HIS có thể không hiện mã VT trong chữ dòng (chẩn đoán
// 0.41: dropdown 21 dòng, 0 dòng khớp mã VT 4621/4024 trong chữ). Mã VT
// nằm trong dữ liệu ui.item của jQuery UI widget (id/value/label/mã
// thuốc...). Chỉ khớp tuyệt đối: một trường vô hướng của ui.item bằng
// đúng mã VT, hoặc trường mã (id/ma*/code*) chứa mã VT như token riêng.
// Không chọn bừa theo tên trùng.
function autocompleteItemCodeFields(item) {
  const fields = [];
  const visit = (obj, prefix, depth) => {
    if (!obj || typeof obj !== "object" || depth > 1) return;
    for (const key of Object.keys(obj)) {
      const value = obj[key];
      const name = prefix ? prefix + "." + key : key;
      if (value === null || value === undefined) continue;
      if (typeof value === "object") { visit(value, name, depth + 1); continue; }
      fields.push({ name, value: String(value).trim() });
    }
  };
  visit(item, "", 0);
  return fields;
}
function autocompleteItemMatchesCode(item, maVt) {
  const target = String(maVt || "").trim();
  if (!target || !item || typeof item !== "object") return null;
  for (const field of autocompleteItemCodeFields(item)) {
    if (field.value === target) return field.name;
  }
  for (const field of autocompleteItemCodeFields(item)) {
    const leaf = field.name.split(".").pop();
    if (!/^(id|ma|ma_?\w+|code|mathuoc|mavattu)$/i.test(leaf)) continue;
    const tokens = field.value.split(/[\s|·,;:()\[\]-]+/).filter(Boolean);
    if (tokens.includes(target)) return field.name;
  }
  return null;
}
function findAutocompleteItemIndex(items, maVt) {
  const hits = [];
  const signatures = new Set();
  (items || []).forEach((item, idx) => {
    const matchedField = autocompleteItemMatchesCode(item, maVt);
    if (!matchedField) return;
    const signature = autocompleteItemCodeFields(item)
      .map((f) => f.name + "=" + normNameKey(f.value)).sort().join("|");
    if (signatures.has(signature)) return;
    signatures.add(signature);
    hits.push({ idx, matchedField });
  });
  return hits.length === 1 ? hits[0] : { idx: -1, matchedField: "",
    hitCount: hits.length };
}
// Tên trường ui.item thấy được cho chẩn đoán: chỉ tên trường, che giá trị
// nhạy cảm (không đưa giá trị ra chẩn đoán).
function autocompleteItemFieldNames(items) {
  const names = new Set();
  for (const item of items || []) {
    for (const field of autocompleteItemCodeFields(item)) {
      names.add(/token|password|passwd|cookie|authorization|session|secret/i
        .test(field.name) ? "[trường nhạy cảm]" : field.name);
    }
  }
  return Array.from(names).slice(0, 40);
}

// Response autocomplete GET /web_his/layvattu_hienthi?searchTerm=<mã VT>
// trả records=1 với MAVATTU/TENVATTU/HOATCHAT, trong khi ui.item của menu
// không chứa mã VT (chẩn đoán HIS thật 0.42, mã VT 5227). Ánh xạ đúng
// MAVATTU -> TENVATTU của lần tìm hiện tại rồi chọn dòng menu theo tên
// chính xác đó; trùng tên nhiều mã/dòng thì không chọn bừa.
function parseLayVatTuCapture(capture) {
  const url = String(capture && capture.url || "");
  if (!/layvattu_hienthi/i.test(url)) return null;
  let parsed = null;
  try { parsed = JSON.parse(String(capture.responseText || "")); }
  catch (_) { return null; }
  if (!parsed || typeof parsed !== "object") return null;
  const rawRows = Array.isArray(parsed) ? parsed
    : (Array.isArray(parsed.rows) ? parsed.rows
      : (Array.isArray(parsed.data) ? parsed.data : []));
  const pick = (row, names) => {
    for (const name of names) {
      if (row && row[name] !== null && row[name] !== undefined &&
          String(row[name]).trim() !== "") return String(row[name]).trim();
    }
    return "";
  };
  const rows = rawRows.filter((r) => r && typeof r === "object").map((r) => {
    // Giữ mọi trường vô hướng hiển thị được của dòng layvattu_hienthi
    // (trừ trường nhạy cảm) để phân biệt dòng combogrid trùng tên:
    // danh mục có thể có nhiều mã VT cho cùng một loại thuốc, chỉ khác
    // hoạt chất/hàm lượng/ĐVT/hãng/quy cách... Chẩn đoán chỉ ghi tên
    // trường, không ghi các giá trị này.
    const display = {};
    for (const [key, value] of Object.entries(r)) {
      if (value === null || value === undefined || typeof value === "object") continue;
      if (/token|password|passwd|cookie|authorization|session|secret/i.test(key)) continue;
      const text = String(value).trim();
      if (text) display[key] = text;
    }
    return {
      maVt: pick(r, ["MAVATTU", "MA_VATTU", "MATHUOC", "MA_THUOC"]),
      tenThuoc: pick(r, ["TENVATTU", "TEN_VATTU", "TENTHUOC", "TEN_THUOC"]),
      hoatChat: pick(r, ["HOATCHAT", "HOAT_CHAT"]),
      hamLuong: pick(r, ["HAMLUONG", "HAM_LUONG"]),
      dvt: pick(r, ["DVT", "DONVITINH", "DON_VI_TINH"]),
      display,
    };
  }).filter((r) => r.maVt || r.tenThuoc);
  const fields = Array.from(new Set(rawRows.slice(0, 20)
    .flatMap((r) => r && typeof r === "object" ? Object.keys(r) : [])))
    .filter((k) => !/token|password|passwd|cookie|authorization|session|secret/i.test(k))
    .slice(0, 40);
  let searchTerm = "";
  try { searchTerm = new URL(url).searchParams.get("searchTerm") || ""; }
  catch (_) {}
  return { rows, rowCount: rows.length, fields, searchTerm,
    at: Number(capture.at) || 0 };
}
function layVatTuNameForCode(captures, maVt) {
  const target = String(maVt || "").trim();
  const parsed = (captures || []).map(parseLayVatTuCapture).filter(Boolean)
    .sort((a, b) => b.at - a.at);
  const latest = parsed[0] || null;
  for (const capture of parsed) {
    const hits = capture.rows.filter((r) => r.maVt === target && r.tenThuoc);
    if (!hits.length) continue;
    const names = Array.from(new Set(hits.map((r) => normNameKey(r.tenThuoc))));
    const tenThuoc = hits[0].tenThuoc;
    const sameNameOtherCodes = Array.from(new Set(capture.rows
      .filter((r) => normNameKey(r.tenThuoc) === normNameKey(tenThuoc) &&
        r.maVt && r.maVt !== target).map((r) => r.maVt)));
    const signatures = Array.from(new Set(hits.map((r) =>
      JSON.stringify(r.display || {}))));
    return { matched: names.length === 1 && signatures.length === 1,
      tenThuoc: names.length === 1 ? tenThuoc : "",
      hoatChat: hits[0].hoatChat || "", hamLuong: hits[0].hamLuong || "",
      dvt: hits[0].dvt || "", row: hits[0], display: hits[0].display || {},
      rowCount: capture.rowCount,
      fields: capture.fields, searchTerm: capture.searchTerm,
      duplicateName: sameNameOtherCodes.length > 0,
      duplicateCodes: sameNameOtherCodes,
      ambiguous: names.length !== 1 || signatures.length !== 1 ||
        sameNameOtherCodes.length > 0 };
  }
  return { matched: false, tenThuoc: "", hoatChat: "", hamLuong: "",
    dvt: "", row: null, display: {},
    rowCount: latest ? latest.rowCount : 0,
    fields: latest ? latest.fields : [],
    searchTerm: latest ? latest.searchTerm : "",
    duplicateName: false, ambiguous: false };
}
// Dòng menu khớp tên chính xác (chữ dòng hoặc label/value của ui.item).
// Nhiều dòng trùng tên khác chữ ký thì trả idx=-1 để không chọn bừa.
function findAutocompleteNameIndex(rows, tenThuoc) {
  const target = normNameKey(tenThuoc);
  if (!target) return { idx: -1, hitCount: 0 };
  const hits = []; const signatures = new Set();
  (rows || []).forEach((row, idx) => {
    const texts = [];
    if (typeof row === "string") texts.push(row);
    else if (row && typeof row === "object") {
      texts.push(row.text || "", row.label || "", row.value || "");
      if (row.item) texts.push(row.item.label || "", row.item.value || "");
      if (Array.isArray(row.cells)) texts.push(...row.cells);
    }
    const exact = texts.some((t) => normNameKey(t) === target ||
      String(t || "").split(/\t|\n|\s*[|·]\s*/)
        .some((cell) => normNameKey(cell) === target));
    if (!exact) return;
    // Trùng tên nhiều dòng menu là mơ hồ kể cả chữ giống hệt: không gộp
    // chữ ký để chọn bừa một dòng.
    const signature = idx + "|" +
      texts.map((t) => normNameKey(t)).filter(Boolean).sort().join("|");
    if (signatures.has(signature)) return;
    signatures.add(signature); hits.push(idx);
  });
  return { idx: hits.length === 1 ? hits[0] : -1, hitCount: hits.length };
}



// Trùng tên do danh mục: cùng một loại thuốc được thêm nhiều lần, mỗi
// lần một mã VT khác. Phân biệt dòng combogrid bằng TOÀN BỘ ô dòng so
// với dòng layvattu_hienthi của đúng MAVATTU: TENVATTU + HOATCHAT +
// HAMLUONG + DVT + mọi trường hiển thị khác menu có (hãng, số đăng ký,
// quy cách...). Chỉ chọn khi duy nhất một dòng khớp đủ các trường menu
// hiển thị; dòng giống hệt chỉ khác mã VT (menu không hiện mã) thì trả
// duplicateCount + tên trường ô menu cho chẩn đoán, không chọn bừa khi
// chưa rõ HIS lưu mã nào.
const LAY_VAT_TU_FIELD_LABELS = {
  MAVATTU: "Mã VT", MA_VATTU: "Mã VT", MATHUOC: "Mã VT",
  TENVATTU: "Tên thuốc", TEN_VATTU: "Tên thuốc", TENTHUOC: "Tên thuốc",
  HOATCHAT: "Hoạt chất", HOAT_CHAT: "Hoạt chất",
  HAMLUONG: "Hàm lượng", HAM_LUONG: "Hàm lượng",
  DVT: "ĐVT", DONVITINH: "ĐVT", DON_VI_TINH: "ĐVT",
  TEN_HANG_SX: "Hãng sản xuất", TEN_QUOC_GIA: "Quốc gia",
  SOGPDK: "Số GPDK", GHICHUVATTU: "Ghi chú vật tư",
  MABAOCAO: "Mã báo cáo", QUYETDINH: "Quyết định",
  CONGBO_DMDC: "Công bố DMDC", MANHACC: "Mã nhà cung cấp",
  SOLUONG_DMDC: "Số lượng DMDC", DUOCCONLAI: "Được còn lại",
  DONGIA_BV: "Đơn giá BV", DONGIA_BH: "Đơn giá BH",
  MA_GOI_THAU_VT: "Mã gói thầu VT", MA_NHOM_THAU_VT: "Mã nhóm thầu VT",
};
function layVatTuDisplayFields(row) {
  const data = row || {};
  const display = data.display && typeof data.display === "object"
    ? data.display : {};
  const fields = [];
  const seen = new Set();
  const add = (field, value) => {
    const text = String(value === null || value === undefined ? "" : value).trim();
    if (!field || !text || seen.has(field)) return;
    if (/token|password|passwd|cookie|authorization|session|secret/i.test(field)) return;
    seen.add(field);
    fields.push({ field, label: LAY_VAT_TU_FIELD_LABELS[field] || field,
      value: text });
  };
  add("MAVATTU", data.maVt || display.MAVATTU);
  add("TENVATTU", data.tenThuoc || display.TENVATTU);
  add("HOATCHAT", data.hoatChat || display.HOATCHAT);
  add("HAMLUONG", data.hamLuong || display.HAMLUONG);
  add("DVT", data.dvt || display.DVT);
  for (const [field, value] of Object.entries(display)) add(field, value);
  return fields;
}
function normalizeDrugCellValue(value) {
  return normNameKey(value)
    .replace(/(\d)\s*,\s*(\d)/g, "$1.$2")
    .replace(/(\d)(mg|mcg|g|ml|l|iu|ui|mmol|meq)\b/g, "$1 $2")
    .replace(/[^a-z0-9.]+/g, " ")
    .replace(/\s+/g, " ").trim();
}
function drugCellValueMatches(cellValue, expectedValue) {
  const cell = normalizeDrugCellValue(cellValue);
  const expected = normalizeDrugCellValue(expectedValue);
  if (!cell || !expected) return false;
  if (cell === expected) return true;
  // Ô gộp nhiều trường: giá trị kỳ vọng phải là cụm nguyên vẹn trong ô,
  // không khớp một phần của từ/số khác (500 không khớp 5000).
  return (" " + cell + " ").includes(" " + expected + " ");
}
function menuCellFieldToLayVatTuField(name) {
  const key = normNameKey(name).replace(/[^a-z0-9]/g, "");
  const map = {
    mavattu: "MAVATTU", mavt: "MAVATTU", mathuoc: "MAVATTU",
    tenvattu: "TENVATTU", tenthuoc: "TENVATTU",
    hoatchat: "HOATCHAT", hamluong: "HAMLUONG",
    dvt: "DVT", donvitinh: "DVT",
    tenhangsx: "TEN_HANG_SX", hangsx: "TEN_HANG_SX",
    hangsxuat: "TEN_HANG_SX", hangsanxuat: "TEN_HANG_SX",
    tenquocgia: "TEN_QUOC_GIA", quocgia: "TEN_QUOC_GIA",
    sogpdk: "SOGPDK", sodangky: "SOGPDK",
    ghichuvattu: "GHICHUVATTU", ghichu: "GHICHUVATTU",
    mabaocao: "MABAOCAO", quyetdinh: "QUYETDINH",
    congbodmdc: "CONGBO_DMDC", manhacc: "MANHACC",
    soluongdmdc: "SOLUONG_DMDC", duocconlai: "DUOCCONLAI",
    dongiabv: "DONGIA_BV", dongiabh: "DONGIA_BH",
    magoithauvt: "MA_GOI_THAU_VT", manhothauvt: "MA_NHOM_THAU_VT",
    manhomthauvt: "MA_NHOM_THAU_VT",
  };
  return map[key] || "";
}
function findAutocompleteDrugRowIndex(rows, targetRow) {
  const expected = layVatTuDisplayFields(targetRow);
  const nameField = expected.find((f) => f.field === "TENVATTU");
  if (!nameField) return { idx: -1, hitCount: 0, duplicateCount: 0,
    matchedFields: [], menuCellFields: [] };
  const candidates = [];
  const allMenuCellFields = [];
  (rows || []).forEach((row, idx) => {
    const data = row && typeof row === "object" ? row : { text: row };
    const rawCells = Array.isArray(data.cells) ? data.cells : [];
    const cells = rawCells.map((cell, cellIdx) => {
      if (cell && typeof cell === "object") {
        return { text: String(cell.text || ""),
          fieldName: String(cell.field || cell.fieldName || cell.name || "") ||
            (Array.isArray(data.cellFields) ? String(data.cellFields[cellIdx] || "") : "") };
      }
      return { text: String(cell || ""),
        fieldName: Array.isArray(data.cellFields)
          ? String(data.cellFields[cellIdx] || "") : "" };
    });
    if (!cells.length && data.text) cells.push({ text: String(data.text), fieldName: "" });
    const menuCellFields = cells.map((cell, cellIdx) =>
      cell.fieldName || ("ô " + (cellIdx + 1)));
    for (const name of menuCellFields) {
      if (!allMenuCellFields.includes(name)) allMenuCellFields.push(name);
    }
    const itemFields = data.item && typeof data.item === "object"
      ? autocompleteItemCodeFields(data.item) : [];
    const texts = cells.map((c) => c.text).concat(
      [data.text || "", data.label || "", data.value || ""],
      itemFields.filter((f) => /^(label|value)$/i.test(f.name))
        .map((f) => f.value));
    const nameExact = texts.some((t) =>
      normalizeDrugCellValue(t) === normalizeDrugCellValue(nameField.value) ||
      String(t || "").split(/\t|\n|\s*[|·]\s*/)
        .some((cell) => drugCellValueMatches(cell, nameField.value) &&
          normalizeDrugCellValue(cell) === normalizeDrugCellValue(nameField.value)));
    if (!nameExact) return;
    const displayed = new Set();
    cells.forEach((cell) => {
      const field = menuCellFieldToLayVatTuField(cell.fieldName);
      if (field) displayed.add(field);
    });
    itemFields.forEach((f) => {
      const field = menuCellFieldToLayVatTuField(f.name.split(".").pop());
      if (field) displayed.add(field);
    });
    const matchedFields = [];
    const mismatchFields = [];
    for (const field of expected) {
      const cellHit = cells.some((cell) => {
        const cellField = menuCellFieldToLayVatTuField(cell.fieldName);
        // Ô có tên trường rõ thì chỉ so đúng trường đó; ô không tên so
        // toàn bộ chữ ô.
        if (cellField && cellField !== field.field) return false;
        return drugCellValueMatches(cell.text, field.value);
      });
      const itemHit = itemFields.some((f) =>
        menuCellFieldToLayVatTuField(f.name.split(".").pop()) === field.field &&
        drugCellValueMatches(f.value, field.value));
      const textHit = field.field !== "MAVATTU" &&
        drugCellValueMatches(data.text || "", field.value);
      if (cellHit || itemHit || textHit) matchedFields.push(field.field);
      else if (displayed.has(field.field)) mismatchFields.push(field.field);
    }
    candidates.push({ idx, matchedFields, mismatchFields, displayed,
      menuCellFields,
      exactCells: cells.filter((cell) => expected.some((field) =>
        normalizeDrugCellValue(cell.text) ===
          normalizeDrugCellValue(field.value))).length });
  });
  if (!candidates.length) return { idx: -1, hitCount: 0, duplicateCount: 0,
    matchedFields: [], menuCellFields: allMenuCellFields.slice(0, 20) };
  const rank = (c) => [c.matchedFields.length, -c.mismatchFields.length,
    c.exactCells];
  const sorted = candidates.slice().sort((a, b) => {
    const ra = rank(a); const rb = rank(b);
    for (let i = 0; i < ra.length; i++) if (rb[i] !== ra[i]) return rb[i] - ra[i];
    return a.idx - b.idx;
  });
  const top = sorted[0];
  const tied = sorted.filter((c) =>
    JSON.stringify(rank(c)) === JSON.stringify(rank(top)) &&
    JSON.stringify(c.matchedFields.slice().sort()) ===
      JSON.stringify(top.matchedFields.slice().sort()) &&
    JSON.stringify(c.mismatchFields.slice().sort()) ===
      JSON.stringify(top.mismatchFields.slice().sort()));
  // Dòng thắng phải khớp đủ mọi trường menu hiển thị (không mismatch)
  // và hơn hẳn dòng trùng tên còn lại ở trường phân biệt được. Hòa tuyệt
  // đối (giống hệt chỉ khác mã VT mà menu không hiện) thì không chọn.
  const unique = tied.length === 1 && top.mismatchFields.length === 0 &&
    (candidates.length === 1 || top.matchedFields.length > 1);
  return { idx: unique ? top.idx : -1, hitCount: candidates.length,
    duplicateCount: unique ? 0 : tied.length,
    matchedFields: top.matchedFields,
    mismatchFields: top.mismatchFields,
    menuCellFields: Array.from(new Set(tied.flatMap((c) => c.menuCellFields)))
      .slice(0, 20) };
}

// Menu autocomplete HIS thật có thể là bảng/grid dropdown 21 dòng chứ
// không phải ul.ui-autocomplete > li (chẩn đoán 0.43: content thấy 21
// dòng, MAIN world đọc menu 0 dòng). Nhận container dropdown đang hiện
// gần ô thuốc theo vị trí/class/role, đọc dòng bảng/div/li, giữ dòng lá.
function dropdownContainerDescriptor(info) {
  const data = info || {};
  const clean = (v) => String(v || "").replace(/\s+/g, " ").trim()
    .split(" ").filter(Boolean).slice(0, 8)
    .map((part) => /^[a-z0-9_-]{32,}$/i.test(part) ? "[dài]" : part)
    .join(".");
  const tag = String(data.tagName || "div").toLowerCase();
  const id = clean(data.id);
  const cls = clean(data.className);
  return tag + (id ? "#" + id : "") + (cls ? "." + cls : "");
}
function dropdownContainerLooksLike(info) {
  const data = info || {};
  if (!data.visible || data.inPanel || data.containsField) return false;
  if (!data.nearField) return false;
  const marker = [data.id, data.className, data.role]
    .join(" ").toLowerCase();
  if (/(autocomplete|dropdown|listbox|popup|ui-menu|jqx-list)/.test(marker)) {
    return true;
  }
  if (data.position === "absolute" || data.position === "fixed") return true;
  // Bảng/grid tĩnh chèn ngay dưới ô thuốc cũng là menu thật; bảng danh
  // sách tương tác ở xa dưới form không được nhận.
  return !!data.immediatelyBelowField &&
    /^(table|div|ul)$/.test(String(data.tagName || "").toLowerCase());
}
function genericDropdownRows(rows) {
  const list = (rows || []).filter((row) => {
    const text = String(row && row.text || "").replace(/\s+/g, " ").trim();
    if (!text || text.length > 300 || row.hasInput) return false;
    const key = normNameKey(text);
    if (key.includes("ma vt") && key.includes("ten thuoc") &&
        key.includes("hoat chat")) return false;
    return true;
  });
  // Dòng tổ tiên chứa dòng con thì chỉ giữ dòng lá để không đếm trùng.
  return list.filter((row) => !row.containsOtherRow);
}

// Ô thuốc đang tải autocomplete (class cg-loading của HIS hoặc
// ui-autocomplete-loading của jQuery UI): menu lúc này có thể là menu cũ,
// phải chờ hết loading mới đọc menu/kết luận lỗi.
function fieldAutocompleteLoading(className) {
  return /(^|\s)(cg-loading|ui-autocomplete-loading)(\s|$)/.test(
    String(className || ""));
}
// Nút Thêm HIS bị khóa bằng class button_disabled (không chỉ thuộc tính
// disabled): chọn autocomplete xong form mới bật nút, phải chờ hết khóa.
// Lý do loại nút Thêm từng điều kiện, để chẩn đoán ghi rõ thay vì chỉ
// báo "không khả dụng". Class button_shadow (nút bật thật của HIS) và
// value khác dự kiến KHÔNG phải lý do loại: chỉ ẩn/disabled/
// aria-disabled/button_disabled mới khóa nút.
function addButtonRejectionReasons(info) {
  const data = info || {};
  const reasons = [];
  if (data.found === false) reasons.push("không thấy input#them[name=them]");
  if (data.visible === false) reasons.push("nút đang ẩn");
  if (data.disabled) reasons.push("thuộc tính disabled");
  if (String(data.ariaDisabled || "") === "true") {
    reasons.push("aria-disabled=true");
  }
  if (/(^|\s)button_disabled(\s|$)/.test(String(data.className || ""))) {
    reasons.push("class button_disabled");
  }
  return reasons;
}
function addButtonReady(info) {
  return addButtonRejectionReasons(info).length === 0;
}
// Kiểm tra nút Thêm TRƯỚC khi điền mỗi cặp (chốt người dùng): hiện/khả
// dụng mới điền; ẩn/disabled thì reload trang một lần rồi kiểm tra lại;
// đã reload cho cặp này mà vẫn ẩn/disabled thì dừng, không vòng lặp và
// không tự hiện nút (HIS ẩn có thể vì đổi chế độ form Thêm/Sửa).
function addButtonPrecheckDecision(info, reloadAttempted) {
  if (addButtonReady(info)) return "ready";
  return reloadAttempted ? "stop" : "reload";
}
// Chế độ form Tương tác thuốc theo cụm nút them/sua/luu/huy/xoa (0.49,
// chẩn đoán HIS thật: them/sua/xoa disabled, luu/huy button_shadow bật,
// ba ô có giá trị): luu/huy bật + them disabled là form đang ở chế độ
// Lưu/Hủy (đang sửa/lưu bản ghi), chưa điền cặp mới được. Bấm Hủy để về
// chế độ Thêm; Hủy không ăn thì reload một lần theo chốt ẩn thì reload.
// Chỉ điền khi them khả dụng.
function hisFormButtonReady(state) {
  const s = state || {};
  return !!s.found && s.visible !== false && !s.disabled &&
    String(s.ariaDisabled || "") !== "true" &&
    !/(^|\s)button_disabled(\s|$)/.test(String(s.className || ""));
}
function hisFormMode(buttonStates) {
  const byKey = {};
  for (const state of buttonStates || []) {
    if (state && state.key) byKey[state.key] = state;
  }
  if (hisFormButtonReady(byKey.them)) return "add";
  if (hisFormButtonReady(byKey.luu) && hisFormButtonReady(byKey.huy)) {
    return "save-cancel";
  }
  return "unknown";
}
function formModePrecheckDecision(buttonStates, reloadAttempted,
    cancelAttempted) {
  const mode = hisFormMode(buttonStates);
  if (mode === "add") return "ready";
  if (mode === "save-cancel" && !cancelAttempted) return "cancel";
  return reloadAttempted ? "stop" : "reload";
}
// Chẩn đoán chỉ ghi ô có giá trị hay rỗng, không ghi giá trị thật.
function drugFieldValuePresence(values) {
  const data = values || {};
  const label = (v) => String(v === null || v === undefined ? "" : v).trim()
    ? "có" : "rỗng";
  return { field1: label(data.field1), field2: label(data.field2),
    fieldAction: label(data.fieldAction) };
}

// Thứ tự từ khóa điền vào ô thuốc HIS (0.48, người dùng quan sát điền
// tên thuốc nhanh hơn): tên thuốc đầy đủ trước, chạy chữ nhanh từng ký tự, dropdown
// hiện thì chọn đúng mã VT; mã VT/hoạt chất chỉ dự phòng khi tên không
// ra, cuối cùng tên rút gọn.
function drugAutocompleteTerms(tenThuoc, maVt, hoatChat) {
  const name = String(tenThuoc || "").replace(/\s+/g, " ").trim();
  const ingredient = String(hoatChat || "").replace(/\s+/g, " ").trim();
  const withoutBracket = name.replace(/\([^)]*\)/g, " ")
    .replace(/\s+/g, " ").trim();
  const withoutStrength = withoutBracket
    .replace(/\b\d+(?:[.,]\d+)?\s*(?:mg|mcg|g|ml|l|iu|ui|%|mmol|meq)\b.*$/i, "")
    .replace(/[\s\-–—/]+$/, "").trim();
  const firstWords = withoutStrength.split(/\s+/).slice(0, 2).join(" ");
  const terms = [];
  for (const term of [name, String(maVt || "").trim(), ingredient,
      withoutStrength, firstWords]) {
    const text = String(term || "").trim();
    if (text && !terms.some((t) => normNameKey(t) === normNameKey(text))) {
      terms.push(text);
    }
  }
  return terms;
}

// Ô thuốc chỉ coi là đã nhận lựa chọn khi giá trị hiện đúng tên thuốc,
// hoặc widget ghi thêm dấu vết chọn (data-value/aria/hidden đổi, dropdown
// đóng). Chữ vừa gõ còn nguyên mà dropdown vẫn mở thì chưa chắc đã chọn,
// nhất là khi gõ đúng tên đầy đủ.
function selectedDrugValueAccepted(info) {
  const data = info || {};
  const value = normNameKey(data.value);
  const name = normNameKey(data.tenThuoc);
  const term = normNameKey(data.term);
  const code = normNameKey(data.maVt);
  if (!value || value === code) return false;
  if (data.selectionMarkerChanged) return true;
  if (name && value === name && data.dropdownClosed) return true;
  if (name && value !== term &&
      (value.includes(name) || name.includes(value))) return true;
  const ingredient = normNameKey(data.hoatChat);
  if (ingredient && value !== term && value.includes(ingredient)) return true;
  return false;
}

// Lỗi một cặp (dropdown không ra mã VT, ô không nhận, cặp chưa vào bảng)
// thì bỏ qua cặp đó chạy tiếp. Chỉ dừng cả đợt khi hộp HIS lạ/lỗi hệ
// thống/form mất cấu trúc, vì chạy tiếp có thể thao tác sai hàng loạt.
function classifyBulkAddError(error) {
  const message = error && error.message ? error.message : String(error || "");
  if (error && error.fatal === true) return { fatal: true, message };
  if (error && error.fatal === false) return { fatal: false, message };
  const text = normNameKey(message);
  const fatal = /his bao|hop thoai|hop his|loi he thong|phien dang nhap|het phien|khong co quyen|khong tim thay du o|chi them tuong tac duoc o man hinh|khong tim thay nut them kha dung|form his/.test(text);
  return { fatal, message };
}

// Chẩn đoán form Tương tác thuốc khi gán lỗi: chỉ id/name/type/class của
// ô/nút và số dòng dropdown nhìn thấy, không giá trị ô, không dữ liệu
// bệnh nhân, để người dùng bấm icon copy gửi lại sửa đúng cấu trúc.
function drugFormDiagnosticsText(info) {
  const data = info || {};
  const fieldLine = (label, field) => {
    const f = field || {};
    const bits = ["id=" + (f.id || "(không có)"),
      "name=" + (f.name || "(không có)")];
    if (f.type) bits.push("type=" + f.type);
    if (f.className) bits.push("class=" + f.className);
    if (f.placeholder) bits.push("placeholder=" + f.placeholder);
    if (f.ariaLabel) bits.push("aria-label=" + f.ariaLabel);
    return "- " + label + ": " + bits.join(" · ");
  };
  const lines = [
    "His L3 - VDH Tool — chẩn đoán form Tương tác thuốc",
    "Chỉ gồm id/name/type/class của ô/nút, container/số dòng dropdown, endpoint/method/trường request sau bấm Thêm (đã che giá trị) và hộp thoại thấy được; không giá trị ô, không dữ liệu bệnh nhân.",
    "",
    fieldLine("Tên thuốc", data.field1),
    fieldLine("Tên thuốc tương tác", data.field2),
    fieldLine("Tác dụng", data.fieldAction),
    fieldLine("Nút Thêm", data.addButton),
    "- Lý do loại nút Thêm: " + ((data.addButtonReasons || []).length
      ? data.addButtonReasons.join("; ")
      : "không bị loại (button_shadow/value khác dự kiến vẫn chấp nhận)"),
    "- Dropdown nhìn thấy: " +
      Math.max(0, Math.floor(Number(data.dropdownRows) || 0)) + " dòng",
  ];
  if (data.fieldValues) {
    lines.push("- Giá trị ô (chỉ có/rỗng, che giá trị): Tên thuốc " +
      (data.fieldValues.field1 || "rỗng") + " · Tên thuốc tương tác " +
      (data.fieldValues.field2 || "rỗng") + " · Tác dụng " +
      (data.fieldValues.fieldAction || "rỗng"));
  }
  for (const btn of data.buttonStates || []) {
    lines.push("- Nút form " + (btn.key || "?") + " (" +
      (btn.label || "") + "): " + (!btn.found ? "không thấy" :
      "id=" + (btn.id || "(không có)") + " · name=" +
      (btn.name || "(không có)") + " · class=" + (btn.className || "") +
      " · display=" + (btn.display || "") + " · visibility=" +
      (btn.visibility || "") + " · offset=" +
      Math.max(0, Math.floor(Number(btn.offsetWidth) || 0)) + "x" +
      Math.max(0, Math.floor(Number(btn.offsetHeight) || 0)) +
      " · hiện=" + (btn.visible ? "có" : "không") +
      " · disabled=" + (btn.disabled ? "có" : "không")));
  }
  const containers = data.dropdownContainers || [];
  if (containers.length) {
    lines.push("- Container dropdown: " + containers.slice(0, 12)
      .map((c) => (c.selector || dropdownContainerDescriptor(c)) +
        " · " + Math.max(0, Math.floor(Number(c.rowCount) || 0)) + " dòng")
      .join("; "));
  }
  const hidden = data.hiddenFields || [];
  lines.push("- Trường ẩn form#form_kb: " + (hidden.length
    ? hidden.map((h) => "id=" + (h.id || "(không có)") +
        " · name=" + (h.name || "(không có)") +
        (h.changed ? " · đã đổi sau select" : " · chưa đổi") +
        (h.empty ? " · còn trống" : " · có giá trị")).join("; ")
    : "(không có trường ẩn)"));
  for (const attempt of data.selectionAttempts || []) {
    lines.push("- Chọn autocomplete: " + attempt);
  }
  for (const attempt of data.addAttempts || []) {
    lines.push("- Kích hoạt nút Thêm: " + attempt);
  }
  for (const request of data.addRequests || []) {
    lines.push("- Request sau bấm Thêm: " + request);
  }
  if (data.dialogText) {
    lines.push("- Hộp thoại thấy được: " +
      String(data.dialogText).replace(/\s+/g, " ").trim().slice(0, 300));
  }
  if (data.step) lines.push("- Bước lỗi: " + data.step);
  if (data.attempts) lines.push("- Đã thử: " + data.attempts);
  return lines.join("\n");
}

// Chẩn đoán request phát sinh sau bấm Thêm: chỉ endpoint đã che đoạn
// số/token dài, method, HTTP status, tên trường request/response và số
// dòng mảng lớn nhất. Không đưa giá trị query/body/response vào chẩn đoán.
function drugAddMaskPath(pathname) {
  return String(pathname || "").split("/").map((part) => {
    if (/^\d+$/.test(part)) return "[số]";
    if (/^[a-z0-9_-]{24,}$/i.test(part)) return "[token]";
    return part;
  }).join("/");
}
function drugAddRequestKeys(capture, queryKeys) {
  const keys = new Set(queryKeys || []);
  const body = String(capture && capture.body || "").trim();
  if (body) {
    let parsed = null;
    try { parsed = JSON.parse(body); } catch (_) { parsed = null; }
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      Object.keys(parsed).forEach((key) => keys.add(key));
    } else {
      try {
        Array.from(new URLSearchParams(body).keys())
          .forEach((key) => keys.add(key));
      } catch (_) { /* body không phải form encoded */ }
    }
  }
  return Array.from(keys).map((key) =>
    /token|password|passwd|cookie|authorization|session|secret/i.test(key)
      ? "[trường nhạy cảm]" : key).slice(0, 80);
}
function drugAddResponseSummary(responseText) {
  const text = String(responseText || "");
  if (!text) return "response trống";
  let parsed = null;
  try { parsed = JSON.parse(text); } catch (_) { parsed = null; }
  if (!parsed || typeof parsed !== "object") {
    const tags = Array.from(new Set(Array.from(
      text.matchAll(/<\/?([a-zA-Z][\w:.-]*)\b/g), (m) => m[1]))).slice(0, 30);
    return tags.length ? "response XML/text, thẻ=" + tags.join(", ")
      : "response text";
  }
  const arrays = [];
  const visit = (value, depth) => {
    if (!value || typeof value !== "object" || depth > 5) return;
    if (Array.isArray(value)) {
      if (value.some((item) => item && typeof item === "object")) {
        arrays.push(value);
      }
      value.slice(0, 5).forEach((item) => visit(item, depth + 1));
      return;
    }
    Object.values(value).forEach((child) => visit(child, depth + 1));
  };
  visit(parsed, 0);
  arrays.sort((a, b) => b.length - a.length);
  const rows = arrays[0] || [];
  const rowFields = Array.from(new Set(rows.slice(0, 20)
    .flatMap((row) => row && typeof row === "object" ? Object.keys(row) : [])))
    .slice(0, 80);
  return "response JSON, khóa gốc=" +
    (Array.isArray(parsed) ? "[array]" : Object.keys(parsed).slice(0, 40).join(", ")) +
    ", dòng mảng lớn nhất=" + rows.length +
    ", trường dòng=" + (rowFields.join(", ") || "(không có)");
}
function drugAddRequestDiagnostics(captures, since) {
  const lines = [];
  const seen = new Set();
  for (const capture of captures || []) {
    if (!capture || Number(capture.at || 0) < Number(since || 0)) continue;
    let endpoint = "";
    let queryKeys = [];
    try {
      const url = new URL(capture.url, "https://his.invalid/");
      endpoint = drugAddMaskPath(url.pathname);
      queryKeys = Array.from(new Set(Array.from(url.searchParams.keys())));
    } catch (_) {
      endpoint = drugAddMaskPath(String(capture.url || "").split("?")[0]);
    }
    const method = String(capture.method || "GET").toUpperCase();
    const status = capture.status ? " · HTTP " + capture.status : "";
    const key = method + " " + endpoint + status + " " +
      Number(capture.at || 0);
    if (seen.has(key)) continue;
    seen.add(key);
    const requestKeys = drugAddRequestKeys(capture, queryKeys);
    lines.push(method + " " + endpoint + status +
      " · trường request: " +
      (requestKeys.length ? requestKeys.join(", ") : "(không có)") +
      " · " + drugAddResponseSummary(capture.responseText));
    if (lines.length >= 5) break;
  }
  return lines;
}

// Request Thêm tương tác trả HTTP lỗi (>=400, ví dụ 500 khi trường ẩn mã
// thuốc chưa được gán): nhận diện ngay để ghi rõ cặp/lý do, bỏ qua cặp
// sau, tuyệt đối không bấm Thêm lặp lại cặp này.
function drugAddHttpError(captures, since) {
  for (const capture of captures || []) {
    if (!capture || Number(capture.at || 0) < Number(since || 0)) continue;
    const status = Number(capture.status || 0);
    if (status < 400) continue;
    let endpoint = "";
    let queryKeys = [];
    try {
      const url = new URL(capture.url, "https://his.invalid/");
      endpoint = drugAddMaskPath(url.pathname);
      queryKeys = Array.from(new Set(Array.from(url.searchParams.keys())));
    } catch (_) {
      endpoint = drugAddMaskPath(String(capture.url || "").split("?")[0]);
    }
    if (!/themthuoctuongtac|tuongtac/i.test(endpoint)) continue;
    const responseText = String(capture.responseText || "");
    const tooLarge = responseText.match(
      /ORA-12899[^<]{0,220}?TACDUNG[^<]{0,120}?actual:\s*(\d+)[^<]{0,80}?maximum:\s*(\d+)/i);
    const reason = tooLarge
      ? "TACDUNG quá dài (ORA-12899: actual " + tooLarge[1] +
        ", maximum " + tooLarge[2] + ")"
      : (/ORA-12899/i.test(responseText) && /TACDUNG/i.test(responseText)
        ? "TACDUNG quá dài (ORA-12899, tối đa 200)" : "");
    return { status, endpoint, reason,
      method: String(capture.method || "POST").toUpperCase(),
      requestKeys: drugAddRequestKeys(capture, queryKeys) };
  }
  return null;
}

// API thật /web_his/danhSachThuocTuongTac (bắt 2026-12-22): 8 dòng,
// trường ID_TUONGTACTHUOC/TENTHUOC/TENTHUOC_TUONGTAC/TACDUNG/DVTT/
// MATHUOC. Dùng kiểm tra cặp đã có/thêm thành công, bổ sung bảng DOM.
function parseInteractionApiRows(rows) {
  const pick = (row, names) => {
    for (const name of names) {
      const key = Object.keys(row || {}).find((k) =>
        k.toLowerCase() === name.toLowerCase());
      if (key && row[key] !== null && row[key] !== undefined &&
          String(row[key]).trim() !== "") return String(row[key]).trim();
    }
    return "";
  };
  return (rows || []).map((row) => ({
    id: pick(row, ["ID_TUONGTACTHUOC", "ID"]),
    tenThuoc1: pick(row, ["TENTHUOC", "TEN_THUOC"]),
    tenThuoc2: pick(row, ["TENTHUOC_TUONGTAC", "TEN_THUOC_TUONGTAC"]),
    tacDung: pick(row, ["TACDUNG", "TAC_DUNG"]),
    maThuoc: pick(row, ["MATHUOC", "MA_THUOC", "MAVATTU"]),
  })).filter((p) => p.tenThuoc1 && p.tenThuoc2);
}
// Tên thuốc trong bảng HIS có thể bị rút gọn/cắt đuôi so với tên danh mục
// (ảnh HIS thật 0.49: ô hiện ".15 mg" thay cho "Rigevidon 0,03, 0.15 mg").
// Khớp gần chỉ khi một tên chứa trọn tên kia và phần ngắn đủ dài/có số
// hàm lượng, tránh bỏ qua nhầm cặp khác chỉ vì trùng một từ ngắn.
function interactionNameNearMatch(a, b) {
  const x = normNameKey(a).replace(/[,;]+/g, " ").replace(/\s+/g, " ").trim();
  const y = normNameKey(b).replace(/[,;]+/g, " ").replace(/\s+/g, " ").trim();
  if (!x || !y) return false;
  if (x === y) return true;
  const shorter = x.length <= y.length ? x : y;
  const longer = x.length <= y.length ? y : x;
  return shorter.length >= 4 && longer.includes(shorter);
}
function interactionPairMatchesExisting(row, existingPairs) {
  const key = pairNameKey(row && row.tenThuoc1, row && row.tenThuoc2);
  const codes = [row && row.maVt1, row && row.maVt2]
    .map((v) => String(v || "").trim()).filter(Boolean);
  const names = [row && row.tenThuoc1, row && row.tenThuoc2];
  return (existingPairs || []).some((p) => {
    if (pairNameKey(p.tenThuoc1, p.tenThuoc2) === key) return true;
    // Trước thêm kiểm tra danhSachThuocTuongTac/bảng HIS (0.50): tên hai
    // phía khớp gần (kể cả đảo thứ tự) là cặp đã có, bỏ qua tránh POST
    // trùng rồi HIS hiện hộp Cảnh báo "Tương tác thuốc này đã có!".
    if ((interactionNameNearMatch(p.tenThuoc1, names[0]) &&
         interactionNameNearMatch(p.tenThuoc2, names[1])) ||
        (interactionNameNearMatch(p.tenThuoc1, names[1]) &&
         interactionNameNearMatch(p.tenThuoc2, names[0]))) return true;
    const ma = String(p.maThuoc || "").trim();
    if (!ma || !codes.includes(ma)) return false;
    // MATHUOC chỉ một phía: phía còn lại phải khớp tên/khớp gần mới tính
    // đã có.
    return names.some((name) =>
      interactionNameNearMatch(p.tenThuoc1, name) ||
      interactionNameNearMatch(p.tenThuoc2, name));
  });
}

// POST thêm tương tác thành công (HTTP 2xx) sau bấm Thêm.
function drugAddPostOk(captures, since) {
  return (captures || []).some((capture) => {
    if (!capture || Number(capture.at || 0) < Number(since || 0)) return false;
    const status = Number(capture.status || 0);
    if (status < 200 || status >= 300) return false;
    if (String(capture.method || "").toUpperCase() !== "POST") return false;
    let endpoint = "";
    try {
      endpoint = new URL(capture.url, "https://his.invalid/").pathname;
    } catch (_) {
      endpoint = String(capture.url || "").split("?")[0];
    }
    return /themthuoctuongtac/i.test(endpoint);
  });
}
// Kiểm chứng cặp vào bảng (0.49): không chỉ khớp tên chính xác. Chẩn
// đoán HIS thật POST themThuocTuongTac HTTP 200, danhSachThuocTuongTac
// lên 13 dòng nhưng tên trong bảng khác tên gán (trùng tên danh mục)
// nên bản cũ báo chưa thấy cặp. Thành công khi: khớp cặp đã có, hoặc
// POST 200 + số dòng danh sách tăng, hoặc dòng mới có MATHUOC đúng một
// mã VT của cặp kèm tên phía còn lại khớp gần, hoặc dòng mới khớp gần
// tên cả hai thuốc.
function interactionAddVerified(row, beforePairs, afterPairs, postOk) {
  const before = beforePairs || [];
  const after = afterPairs || [];
  if (interactionPairMatchesExisting(row, after)) return true;
  if (postOk && after.length > before.length) return true;
  const fuzzyName = (a, b) => {
    const x = normNameKey(a);
    const y = normNameKey(b);
    return !!x && !!y && (x === y || x.includes(y) || y.includes(x));
  };
  const beforeIds = new Set(before.map((p) => String(p.id || "")).filter(Boolean));
  const beforeKeys = new Set(before.map((p) =>
    pairNameKey(p.tenThuoc1, p.tenThuoc2)));
  const codes = [row && row.maVt1, row && row.maVt2]
    .map((v) => String(v || "").trim()).filter(Boolean);
  return after.some((p) => {
    const isNew = (p.id && !beforeIds.has(String(p.id))) ||
      !beforeKeys.has(pairNameKey(p.tenThuoc1, p.tenThuoc2));
    if (!isNew) return false;
    const ma = String(p.maThuoc || "").trim();
    if (ma && codes.includes(ma) &&
        (fuzzyName(p.tenThuoc1, row.tenThuoc1) ||
         fuzzyName(p.tenThuoc1, row.tenThuoc2) ||
         fuzzyName(p.tenThuoc2, row.tenThuoc1) ||
         fuzzyName(p.tenThuoc2, row.tenThuoc2))) return true;
    return (fuzzyName(p.tenThuoc1, row.tenThuoc1) &&
        fuzzyName(p.tenThuoc2, row.tenThuoc2)) ||
      (fuzzyName(p.tenThuoc1, row.tenThuoc2) &&
        fuzzyName(p.tenThuoc2, row.tenThuoc1));
  });
}

// Lập kế hoạch thêm hàng loạt: bỏ qua cặp đã có trong bảng hiện tại và
// bỏ qua cặp trùng tên trong chính danh sách gán (form HIS chỉ lưu hiện
// tên, thêm trùng tên là trùng cặp nhìn thấy). Không tự chạy gì ở đây.
function planBulkAdd(pairRows, existingPairs) {
  const existingKeys = new Set((existingPairs || [])
    .map((p) => pairNameKey(p.tenThuoc1, p.tenThuoc2)));
  const plannedKeys = new Set();
  const toAdd = [];
  const skippedExisting = [];
  const skippedDuplicateName = [];
  for (const row of pairRows || []) {
    const key = pairNameKey(row.tenThuoc1, row.tenThuoc2);
    if (existingKeys.has(key) || interactionPairMatchesExisting(row, existingPairs)) { skippedExisting.push(row); continue; }
    if (plannedKeys.has(key)) { skippedDuplicateName.push(row); continue; }
    plannedKeys.add(key);
    toAdd.push(row);
  }
  return { toAdd, skippedExisting, skippedDuplicateName };
}

// Khóa duy nhất của một cặp mã VT đã gán, dùng cho checkbox chọn cặp.
function pairRowKey(row) {
  return [row && row.sttByt, row && row.maVt1, row && row.maVt2]
    .map((v) => String(v === null || v === undefined ? "" : v).trim()).join("|");
}

// Các giá trị Loại thuốc xuất hiện trong danh sách cặp (cả hai phía),
// để panel dựng bộ lọc "chọn từ loại". Bỏ giá trị trống.
function pairDrugTypes(pairRows) {
  const seen = new Set();
  for (const row of pairRows || []) {
    for (const value of [row.loaiThuoc1, row.loaiThuoc2]) {
      const text = String(value || "").trim();
      if (text) seen.add(text);
    }
  }
  return Array.from(seen).sort((a, b) => a.localeCompare(b, "vi"));
}

// Danh sách hoạt chất thực tế có trong kết quả gán của đơn vị, kèm số
// cặp chứa hoạt chất đó ở một trong hai phía (cặp chứa cả hai phía cùng
// một hoạt chất chỉ đếm một lần). Dùng cho gợi ý/bộ lọc hoạt chất.
function pairIngredients(pairRows) {
  const byKey = new Map();
  for (const row of pairRows || []) {
    const seenInRow = new Set();
    for (const value of [row.hoatChat1, row.hoatChat2]) {
      const name = String(value || "").trim();
      if (!name) continue;
      const key = normNameKey(name);
      if (seenInRow.has(key)) continue;
      seenInRow.add(key);
      if (!byKey.has(key)) byKey.set(key, { name, count: 0 });
      byKey.get(key).count++;
    }
  }
  return Array.from(byKey.values())
    .sort((a, b) => a.name.localeCompare(b.name, "vi"));
}

// Gợi ý hoạt chất khi gõ: khớp không dấu theo đoạn chữ đã gõ, hoạt chất
// bắt đầu bằng đoạn chữ đó lên trước, sau đó nhiều cặp hơn lên trước.
function ingredientSuggestions(pairRows, query, limit) {
  const q = normNameKey(query || "");
  const max = limit || 12;
  return pairIngredients(pairRows)
    .filter((item) => !q || normNameKey(item.name).includes(q))
    .sort((a, b) => {
      const aStart = q && normNameKey(a.name).startsWith(q) ? 0 : 1;
      const bStart = q && normNameKey(b.name).startsWith(q) ? 0 : 1;
      if (aStart !== bStart) return aStart - bStart;
      if (b.count !== a.count) return b.count - a.count;
      return a.name.localeCompare(b.name, "vi");
    })
    .slice(0, max);
}

// Mục của dropdown gợi ý hoạt chất: luôn có "Tất cả hoạt chất" ở đầu để
// xóa lọc, sau đó là mọi hoạt chất khớp đoạn chữ đang gõ (không dấu) kèm
// số cặp. Chưa gõ gì thì liệt kê toàn bộ hoạt chất có trong kết quả gán
// của đơn vị; dropdown tự cuộn khi danh sách dài.
function ingredientDropdownItems(pairRows, query) {
  const total = (pairRows || []).length;
  const all = { value: "", name: "Tất cả hoạt chất", count: total, all: true };
  const suggestions = ingredientSuggestions(pairRows, query || "",
    Number.MAX_SAFE_INTEGER)
    .map((item) => ({ value: item.name, name: item.name, count: item.count }));
  return [all].concat(suggestions);
}

// Di chuyển mục đang nổi trong dropdown bằng phím lên/xuống: vòng lại đầu
// danh sách khi đi quá cuối và ngược lại. Chưa chọn mục nào (-1) thì phím
// xuống vào mục đầu, phím lên vào mục cuối.
function moveDropdownIndex(current, delta, length) {
  if (!length || length < 1) return -1;
  if (current === null || current === undefined || current < 0) {
    return delta < 0 ? length - 1 : 0;
  }
  return ((current + delta) % length + length) % length;
}

// Lọc cặp theo hoạt chất + mức + loại thuốc + từ khóa tìm kiếm (kết hợp
// được). ingredient: chọn đúng một hoạt chất (khớp tuyệt đối không dấu ở
// một trong hai phía). ingredientQuery: đoạn chữ đang gõ, khớp không dấu
// khi tên hoạt chất một trong hai phía chứa đoạn chữ đó. Loại thuốc khớp
// khi một trong hai thuốc thuộc loại đã chọn. Tìm kiếm chung không dấu
// theo hoạt chất, tên thuốc, mã VT, số cặp BYT.
function filterPairRows(pairRows, filters) {
  const f = filters || {};
  const q = normNameKey(f.query || "");
  const level = String(f.level || "").trim();
  const drugType = String(f.drugType || "").trim();
  const ingredient = normNameKey(f.ingredient || "");
  const ingredientQuery = normNameKey(f.ingredientQuery || "");
  return (pairRows || []).filter((row) => {
    if (level && row.muc !== level) return false;
    if (drugType && String(row.loaiThuoc1 || "").trim() !== drugType &&
        String(row.loaiThuoc2 || "").trim() !== drugType) return false;
    const ingredients = [normNameKey(row.hoatChat1), normNameKey(row.hoatChat2)];
    if (ingredient && !ingredients.includes(ingredient)) return false;
    if (ingredientQuery &&
        !ingredients.some((name) => name.includes(ingredientQuery))) {
      return false;
    }
    if (!q) return true;
    const hay = normNameKey([row.sttByt, row.maVt1, row.tenThuoc1,
      row.hoatChat1, row.hoatChatDm1, row.loaiThuoc1, row.maVt2,
      row.tenThuoc2, row.hoatChat2, row.hoatChatDm2, row.loaiThuoc2]
      .join(" "));
    return hay.includes(q);
  });
}

// Check all: tick mọi cặp đang hiện theo bộ lọc/tìm kiếm hiện tại
// (toàn bộ danh sách lọc được, không chỉ trang phân trang đang xem).
// Lựa chọn đã tick ngoài phạm vi lọc được giữ nguyên.
function checkAllFiltered(filteredRows, selectedKeys) {
  const next = new Set(selectedKeys || []);
  for (const row of filteredRows || []) next.add(pairRowKey(row));
  return next;
}

function selectedPairRows(pairRows, selectedKeys) {
  const selected = selectedKeys instanceof Set
    ? selectedKeys : new Set(selectedKeys || []);
  return (pairRows || []).filter((row) => selected.has(pairRowKey(row)));
}

// Check all ở tiêu đề lưới cặp: áp dụng tập đang hiện theo tìm kiếm
// (toàn bộ tập lọc, không chỉ trang đang xem); bỏ check chỉ bỏ tập đó,
// lựa chọn ngoài tập hiện tại được giữ khi đổi/xóa từ khóa.
function applyPairCheckAll(selectedKeys, filteredRows, checked) {
  const next = new Set(selectedKeys || []);
  for (const row of filteredRows || []) {
    if (checked) next.add(pairRowKey(row));
    else next.delete(pairRowKey(row));
  }
  return next;
}
function pairCheckAllState(selectedKeys, filteredRows) {
  const rows = filteredRows || [];
  if (!rows.length) return "none";
  const selected = selectedKeys instanceof Set
    ? selectedKeys : new Set(selectedKeys || []);
  const checked = rows.filter((row) => selected.has(pairRowKey(row))).length;
  if (!checked) return "none";
  return checked === rows.length ? "all" : "partial";
}

function countSelectedIn(filteredRows, selectedKeys) {
  const selected = selectedKeys instanceof Set
    ? selectedKeys : new Set(selectedKeys || []);
  return (filteredRows || [])
    .filter((row) => selected.has(pairRowKey(row))).length;
}

// Tổng kết tiến trình Thêm theo từng loại thuốc đã check và mức độ:
// cặp hai loại khác nhau ghi nhóm "Loại A + Loại B" để không đếm trùng.
function addProgressByTypeLevel(rows, succeededKeys, failedKeys) {
  const ok = succeededKeys instanceof Set ? succeededKeys : new Set(succeededKeys || []);
  const bad = failedKeys instanceof Set ? failedKeys : new Set(failedKeys || []);
  const groups = new Map();
  for (const row of rows || []) {
    const types = Array.from(new Set([row.loaiThuoc1, row.loaiThuoc2]
      .map((v) => String(v || "").trim()).filter(Boolean))).sort();
    const type = types.length ? types.join(" + ") : "Chưa rõ loại thuốc";
    const level = String(row.muc || "Chưa rõ mức").trim();
    const key = type + "|" + level;
    if (!groups.has(key)) {
      groups.set(key, { type, level, total: 0, success: 0, failed: 0, pending: 0 });
    }
    const g = groups.get(key);
    g.total++;
    if (ok.has(pairRowKey(row))) g.success++;
    else if (bad.has(pairRowKey(row))) g.failed++;
    else g.pending++;
  }
  return Array.from(groups.values()).sort((a, b) =>
    a.type.localeCompare(b.type, "vi") || a.level.localeCompare(b.level, "vi"));
}

// Gợi ý ô tìm kiếm Dược duy nhất: mỗi dòng là một thuốc/mã VT thật trong
// kết quả gán, gồm Mã VT | Tên thuốc | Hoạt chất và số cặp liên quan.
// Gõ không dấu khớp mã VT, tên thuốc hoặc hoạt chất (cả hoạt chất danh
// mục và hoạt chất BYT); mã khớp tuyệt đối/bắt đầu bằng chữ đã gõ lên
// trước, rồi tới nhiều cặp hơn.
function drugSearchSuggestions(pairRows, query, limit) {
  const q = normNameKey(query || "");
  const max = limit || 12;
  const byCode = new Map();
  const addSide = (row, side) => {
    const maVt = String(row["maVt" + side] || "").trim();
    if (!maVt) return;
    if (!byCode.has(maVt)) {
      byCode.set(maVt, {
        maVt,
        tenThuoc: String(row["tenThuoc" + side] || "").trim(),
        hoatChat: String(row["hoatChatDm" + side] ||
          row["hoatChat" + side] || "").trim(),
        hoatChatByt: String(row["hoatChat" + side] || "").trim(),
        count: 0,
      });
    }
    byCode.get(maVt).count++;
  };
  for (const row of pairRows || []) { addSide(row, 1); addSide(row, 2); }
  const rank = (item) => {
    if (!q) return 3;
    const code = normNameKey(item.maVt);
    if (code === q) return 0;
    if (code.startsWith(q) || normNameKey(item.tenThuoc).startsWith(q) ||
        normNameKey(item.hoatChat).startsWith(q) ||
        normNameKey(item.hoatChatByt).startsWith(q)) return 1;
    return 2;
  };
  return Array.from(byCode.values())
    .filter((item) => !q || normNameKey([item.maVt, item.tenThuoc,
      item.hoatChat, item.hoatChatByt].join(" ")).includes(q))
    .sort((a, b) => rank(a) - rank(b) || b.count - a.count ||
      a.tenThuoc.localeCompare(b.tenThuoc, "vi") ||
      a.maVt.localeCompare(b.maVt, "vi", { numeric: true }))
    .slice(0, max);
}

// --- Check theo nhóm: thuốc (mã VT) / loại thuốc / mức / hoạt chất ---
// Không check từng dòng cặp. Trong một nhóm check nhiều mục là hợp (OR);
// check ở nhiều nhóm khác nhau là giao (AND): ví dụ check loại "Thuốc" và
// mức "Chống chỉ định" thì chỉ thêm cặp thuộc loại Thuốc VÀ mức đó. Bấm
// một dòng gợi ý tìm kiếm là check nhóm cặp liên quan mã VT đó. Chưa
// check nhóm nào thì chưa chọn cặp nào.
function pairGroupOptions(pairRows) {
  const types = new Map();
  const levels = new Map();
  const ingredients = new Map();
  const bump = (map, name) => {
    const text = String(name || "").trim();
    if (text) map.set(text, (map.get(text) || 0) + 1);
  };
  for (const row of pairRows || []) {
    for (const t of new Set([row.loaiThuoc1, row.loaiThuoc2]
      .map((v) => String(v || "").trim()).filter(Boolean))) bump(types, t);
    bump(levels, row.muc);
    for (const name of new Set([row.hoatChat1, row.hoatChat2]
      .map((v) => String(v || "").trim()).filter(Boolean))) {
      bump(ingredients, name);
    }
  }
  const list = (map) => Array.from(map.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "vi"));
  return { types: list(types), levels: list(levels),
    ingredients: list(ingredients) };
}

function groupSelectionSets(selection) {
  const toSet = (v) => new Set(Array.from(v || [])
    .map((x) => String(x || "").trim()).filter(Boolean));
  const sel = selection || {};
  return { types: toSet(sel.types), levels: toSet(sel.levels),
    ingredients: toSet(sel.ingredients), drugs: toSet(sel.drugs) };
}

function pairMatchesGroupSelection(row, selection) {
  const sel = groupSelectionSets(selection);
  if (!sel.types.size && !sel.levels.size && !sel.ingredients.size &&
      !sel.drugs.size) return false;
  if (sel.drugs.size && ![row.maVt1, row.maVt2]
      .some((code) => sel.drugs.has(String(code || "").trim()))) return false;
  if (sel.types.size && ![row.loaiThuoc1, row.loaiThuoc2]
      .some((t) => sel.types.has(String(t || "").trim()))) return false;
  if (sel.levels.size && !sel.levels.has(String(row.muc || "").trim())) {
    return false;
  }
  if (sel.ingredients.size && ![row.hoatChat1, row.hoatChat2]
      .some((n) => sel.ingredients.has(String(n || "").trim()))) return false;
  return true;
}

function selectedPairRowsByGroups(pairRows, selection) {
  return (pairRows || []).filter((row) =>
    pairMatchesGroupSelection(row, selection));
}

// Tìm kiếm Dược: chưa nhập từ khóa thì không có danh sách mặc định.
// Check all chỉ áp dụng tập kết quả đang hiển thị; lựa chọn ngoài tập
// hiện tại luôn được giữ khi đổi/xóa từ khóa.
function drugSearchResults(pairRows, query, limit) {
  if (!String(query || "").trim()) return [];
  return drugSearchSuggestions(pairRows, query, limit || 30);
}
function applyDrugSearchCheckAll(selected, results, checked) {
  const next = new Set(Array.from(selected || [])
    .map((x) => String(x || "").trim()).filter(Boolean));
  for (const item of results || []) {
    const code = String(item && item.maVt || "").trim();
    if (!code) continue;
    if (checked) next.add(code); else next.delete(code);
  }
  return next;
}
function drugSearchCheckAllState(selected, results) {
  const codes = (results || []).map((item) =>
    String(item && item.maVt || "").trim()).filter(Boolean);
  if (!codes.length) return "none";
  const sel = new Set(Array.from(selected || [])
    .map((x) => String(x || "").trim()).filter(Boolean));
  const checked = codes.filter((code) => sel.has(code)).length;
  if (!checked) return "none";
  return checked === codes.length ? "all" : "partial";
}

// Một dòng Check all nằm trên cùng danh sách dòng check: check vào là
// check mọi dòng thuốc gợi ý/loại thuốc/mức/hoạt chất, bỏ check là tắt
// hết. Trạng thái một phần khi đã check một số dòng nhưng chưa đủ mọi
// dòng, để panel hiện dấu gạch ngang (indeterminate) trên ô Check all.
function allGroupCheckValues(pairRows) {
  const options = pairGroupOptions(pairRows);
  return {
    types: options.types.map((item) => item.name),
    levels: options.levels.map((item) => item.name),
    ingredients: options.ingredients.map((item) => item.name),
    drugs: drugSearchSuggestions(pairRows, "", Number.MAX_SAFE_INTEGER)
      .map((item) => item.maVt),
  };
}
function applyCheckAllGroups(pairRows, checked) {
  const values = checked ? allGroupCheckValues(pairRows)
    : { types: [], levels: [], ingredients: [], drugs: [] };
  return { types: new Set(values.types), levels: new Set(values.levels),
    ingredients: new Set(values.ingredients), drugs: new Set(values.drugs) };
}
function checkAllGroupsState(pairRows, selection) {
  const values = allGroupCheckValues(pairRows);
  const sel = groupSelectionSets(selection);
  let total = 0;
  let checked = 0;
  for (const group of ["types", "levels", "ingredients", "drugs"]) {
    total += values[group].length;
    checked += values[group].filter((value) => sel[group].has(value)).length;
  }
  if (!total || !checked) return "none";
  return checked === total ? "all" : "partial";
}

// Số cặp đã chọn theo từng mục đã check, để hiện cạnh ô check và báo
// tiến trình Thành công theo từng loại/mức/hoạt chất.
function groupSelectionCounts(pairRows, selection) {
  const sel = groupSelectionSets(selection);
  const chosen = selectedPairRowsByGroups(pairRows, sel);
  const countFor = (names, pick) => Array.from(names).map((name) => ({
    name,
    count: chosen.filter((row) => pick(row).includes(name)).length,
  })).sort((a, b) => a.name.localeCompare(b.name, "vi"));
  const drugNames = new Map();
  for (const row of pairRows || []) {
    for (const side of [1, 2]) {
      const code = String(row["maVt" + side] || "").trim();
      if (code && sel.drugs.has(code) && !drugNames.has(code)) {
        drugNames.set(code, code + " | " +
          String(row["tenThuoc" + side] || "").trim());
      }
    }
  }
  return {
    total: chosen.length,
    drugs: countFor(sel.drugs, (r) => [r.maVt1, r.maVt2]
      .map((v) => String(v || "").trim()))
      .map((item) => ({ name: drugNames.get(item.name) || item.name,
        maVt: item.name, count: item.count })),
    types: countFor(sel.types, (r) => [r.loaiThuoc1, r.loaiThuoc2]
      .map((v) => String(v || "").trim())),
    levels: countFor(sel.levels, (r) => [String(r.muc || "").trim()]),
    ingredients: countFor(sel.ingredients, (r) => [r.hoatChat1, r.hoatChat2]
      .map((v) => String(v || "").trim())),
  };
}

// Bảng Danh sách tương tác thuốc HIS có thể tách bảng tiêu đề/bảng dữ liệu
// như các grid khác. Snapshot thuần: [{rows:[{cells:[chữ], hasTextInput}]}].
function extractExistingPairsFromTables(tables) {
  const list = tables || [];
  const cellText = (cell) => String(
    cell && typeof cell === "object" ? (cell.text || "") : (cell || ""))
    .replace(/\s+/g, " ").trim();
  let best = [];
  list.forEach((headerTable, headerTableIndex) => {
    (headerTable.rows || []).forEach((headerRow, headerRowIndex) => {
      const headers = (headerRow.cells || []).map((c) => normNameKey(cellText(c)));
      const nameIdx = headers.indexOf("ten thuoc");
      const pairIdx = headers.indexOf("ten thuoc tuong tac");
      if (nameIdx < 0 || pairIdx < 0) return;
      const actionIdx = headers.indexOf("tac dung");
      list.forEach((bodyTable, bodyTableIndex) => {
        const offset = bodyTableIndex === headerTableIndex ? headerRowIndex + 1 : 0;
        const pairs = [];
        for (const row of (bodyTable.rows || []).slice(offset)) {
          if (!row || row.hasTextInput) continue;
          const cells = (row.cells || []).map(cellText);
          const tenThuoc1 = cells[nameIdx] || "";
          const tenThuoc2 = cells[pairIdx] || "";
          if (!tenThuoc1 || !tenThuoc2) continue;
          if (normNameKey(tenThuoc1) === "ten thuoc") continue;
          pairs.push({ tenThuoc1, tenThuoc2,
            tacDung: actionIdx >= 0 ? (cells[actionIdx] || "") : "" });
        }
        if (pairs.length > best.length) best = pairs;
      });
    });
  });
  return best;
}

// Phân loại hộp thoại HIS sau khi bấm Thêm: thành công thì đóng, xác nhận
// thêm/lưu thì bấm đồng ý, lỗi/cảnh báo chặn thì dừng và báo rõ, hộp lạ
// cũng dừng để kiểm tra (không im lặng chạy tiếp).
function classifyAddDialog(text) {
  const t = normNameKey(text);
  if (!t) return { action: "none" };
  // Hộp trùng cặp HIS thật 0.50: Cảnh báo "Tương tác thuốc này đã có!"
  // nút Đồng ý. Đây không phải lỗi: tự bấm Đồng ý, tính cặp đã có/bỏ
  // qua không tính Lỗi, tiếp cặp sau.
  if (/tuong tac thuoc nay da co|tuong tac.*da co|cap.*da co|da ton tai|trung cap|trung tuong tac/.test(t)) {
    return { action: "duplicate" };
  }
  if (/thanh cong|da them|da luu|luu thanh cong/.test(t)) {
    return { action: "success" };
  }
  if (/ban co chac|co chac chan|xac nhan.*(them|luu)|muon (them|luu)/.test(t)) {
    return { action: "confirm" };
  }
  if (/loi|khong the|khong duoc|chua nhap|nhap ten|da ton tai|trung/.test(t)) {
    return { action: "error" };
  }
  if (/canh bao|thong bao|chu y/.test(t)) return { action: "unknown" };
  return { action: "unknown" };
}

function isAddConfirmButtonLabel(label) {
  return ["dong y", "ok", "yes", "xac nhan", "them", "luu", "co"]
    .includes(normNameKey(label));
}

// Một dòng thông báo tiến trình Dược duy nhất, cập nhật tại chỗ:
// "Load DM (✓) — Đang gán tương tác — Thành công 200/6.550, Lỗi 100/6.550".
// Tổng số là số cặp đã check sẽ thêm; trước khi Load xong hiện trạng
// thái đang load ngắn trong cùng dòng này.
function formatViCount(value) {
  const n = Math.max(0, Math.floor(Number(value) || 0));
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}
function drugProgressLine(progress) {
  const p = progress || {};
  const total = Math.max(0, Math.floor(Number(p.total) || 0));
  const success = Math.min(total, Math.max(0, Math.floor(Number(p.success) || 0)));
  const failed = Math.min(total, Math.max(0, Math.floor(Number(p.failed) || 0)));
  const counts = "Thành công " + formatViCount(success) + "/" +
    formatViCount(total) + ", Lỗi " + formatViCount(failed) + "/" +
    formatViCount(total);
  if (p.phase === "loading") return "Đang Load DM — " + counts;
  if (!p.loadDone && p.phase !== "loaded" && p.phase !== "adding" &&
      p.phase !== "paused" && p.phase !== "done" && p.phase !== "stopped") {
    return "Load DM — " + counts;
  }
  if (p.phase === "adding") {
    return "Load DM (✓) — Đang gán tương tác — " + counts;
  }
  if (p.phase === "paused") {
    return "Load DM (✓) — Tạm dừng gán tương tác — " + counts;
  }
  if (p.phase === "stopped") {
    return "Load DM (✓) — Đã dừng gán tương tác — " + counts;
  }
  return "Load DM (✓) — " + counts;
}

// Chạy thêm từng cặp: tạm dừng/tiếp tục được giữa các cặp. Lỗi riêng một
// cặp ghi nhật ký rõ cặp + lý do rồi bỏ qua chạy cặp sau; chỉ hộp HIS
// lạ/lỗi hệ thống (classifyBulkAddError fatal) mới dừng cả đợt.
// addOne(row) do content.js cấp (điền form, bấm Thêm HIS, kiểm tra bảng).
async function runBulkAdd(rows, addOne, hooks) {
  const h = hooks || {};
  const sleep = h.sleep || ((ms) => new Promise((r) => setTimeout(r, ms)));
  const list = rows || [];
  let ok = 0;
  let failed = 0;
  let pausedOnce = false;
  let lastErrorRow = null;
  let lastError = "";
  for (const row of list) {
    while (h.isPaused && h.isPaused()) {
      if (!pausedOnce && h.onPause) await h.onPause(ok, list.length);
      pausedOnce = true;
      await sleep(h.pausePollMs || 300);
    }
    pausedOnce = false;
    try {
      const addResult = await addOne(row);
      ok++;
      if (h.onSuccess) await h.onSuccess(row, ok, list.length, failed,
        addResult);
    } catch (e) {
      failed++;
      const classified = classifyBulkAddError(e);
      lastErrorRow = row;
      lastError = classified.message;
      if (h.onError) {
        await h.onError(row, classified.message, ok, list.length, failed,
          classified.fatal);
      }
      if (classified.fatal) {
        return { ok, failed, total: list.length, stopped: true,
          errorRow: row, error: classified.message };
      }
    }
  }
  return { ok, failed, total: list.length, stopped: false,
    errorRow: lastErrorRow, error: lastError };
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { normNameKey, pairNameKey, dropdownRowHasCode, findDropdownRowIndex,
    drugAutocompleteTerms, selectedDrugValueAccepted, classifyBulkAddError,
    autocompleteItemCodeFields, autocompleteItemMatchesCode,
    findAutocompleteItemIndex, autocompleteItemFieldNames,
    parseLayVatTuCapture, layVatTuNameForCode, findAutocompleteNameIndex,
    layVatTuDisplayFields, normalizeDrugCellValue, drugCellValueMatches,
    menuCellFieldToLayVatTuField, findAutocompleteDrugRowIndex,
    dropdownContainerDescriptor, dropdownContainerLooksLike,
    genericDropdownRows, fieldAutocompleteLoading, addButtonReady, addButtonRejectionReasons, addButtonPrecheckDecision, hisFormButtonReady, hisFormMode, formModePrecheckDecision, drugFieldValuePresence,
    drugFormDiagnosticsText, drugAddRequestDiagnostics, drugAddHttpError, parseInteractionApiRows,
    interactionNameNearMatch, interactionPairMatchesExisting, drugAddPostOk, interactionAddVerified, planBulkAdd,
    pairRowKey, pairDrugTypes, pairIngredients, ingredientSuggestions,
    ingredientDropdownItems, moveDropdownIndex,
    filterPairRows, checkAllFiltered, applyPairCheckAll, pairCheckAllState,
    selectedPairRows, countSelectedIn,
    addProgressByTypeLevel, drugSearchSuggestions, pairGroupOptions, pairMatchesGroupSelection,
    selectedPairRowsByGroups, groupSelectionCounts, allGroupCheckValues,
    applyCheckAllGroups, checkAllGroupsState, drugSearchResults,
    applyDrugSearchCheckAll, drugSearchCheckAllState,
    extractExistingPairsFromTables, classifyAddDialog,
    isAddConfirmButtonLabel, runBulkAdd, formatViCount, drugProgressLine };
}

Object.assign(globalThis, { stripAccentsFallback, normNameKey, pairNameKey, dropdownRowHasCode, findDropdownRowIndex, drugAutocompleteTerms, selectedDrugValueAccepted, classifyBulkAddError, autocompleteItemCodeFields, autocompleteItemMatchesCode, findAutocompleteItemIndex, autocompleteItemFieldNames, parseLayVatTuCapture, layVatTuNameForCode, findAutocompleteNameIndex,
    layVatTuDisplayFields, normalizeDrugCellValue, drugCellValueMatches,
    menuCellFieldToLayVatTuField, findAutocompleteDrugRowIndex, dropdownContainerDescriptor,
    dropdownContainerLooksLike, genericDropdownRows, fieldAutocompleteLoading, addButtonReady, addButtonRejectionReasons, addButtonPrecheckDecision, hisFormButtonReady, hisFormMode, formModePrecheckDecision, drugFieldValuePresence, drugFormDiagnosticsText, drugAddRequestDiagnostics, drugAddHttpError, parseInteractionApiRows,
    interactionNameNearMatch, interactionPairMatchesExisting, drugAddPostOk, interactionAddVerified, planBulkAdd, pairRowKey, pairDrugTypes, pairIngredients, ingredientSuggestions, ingredientDropdownItems, moveDropdownIndex, filterPairRows, checkAllFiltered, selectedPairRows, applyPairCheckAll, pairCheckAllState, countSelectedIn, addProgressByTypeLevel, drugSearchSuggestions, pairGroupOptions, groupSelectionSets, pairMatchesGroupSelection, selectedPairRowsByGroups, drugSearchResults, applyDrugSearchCheckAll, drugSearchCheckAllState, allGroupCheckValues, applyCheckAllGroups, checkAllGroupsState, groupSelectionCounts, extractExistingPairsFromTables, classifyAddDialog, isAddConfirmButtonLabel, formatViCount, drugProgressLine, runBulkAdd });
__hisL3Modules.form = __hisL3ModuleVersion;
})();
