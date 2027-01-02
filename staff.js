// Chống tiêm trùng khi reload/cập nhật addon: bọc IIFE, guard theo
// phiên bản trên globalThis; tiêm lần hai cùng bản bỏ qua, bản mới ghi
// đè lên globalThis mà không khai báo lại const ở phạm vi toàn cục.
;(function () {
"use strict";
const __hisL3ModuleVersion = "0.67.0";
const __hisL3Modules = globalThis.__hisL3VdhToolModules ||
  (globalThis.__hisL3VdhToolModules = {});
if (__hisL3Modules.staff === __hisL3ModuleVersion) return;
// Logic thuần cho module Nhân viên — Reset mật khẩu hàng loạt trên màn
// hình DM - Nhân viên (/web_his/nhanvien): đọc bảng nhân viên từ dữ liệu
// ô đã trích, lọc/tìm kiếm/Check all, nhận diện tài khoản quản trị, khớp
// đúng dòng nhân viên và phân loại hộp thoại HIS sau khi bấm Reset mật
// khẩu. Phần chạm DOM nằm ở content.js. Không lưu mật khẩu ở bất cứ đâu.
"use strict";

function staffStripAccents(text) {
  const strip = typeof stripAccents === "function"
    ? stripAccents : (typeof stripAccentsFallback === "function"
      ? stripAccentsFallback : null);
  if (strip) return strip(String(text || ""));
  return String(text || "").replace(/đ/g, "d").replace(/Đ/g, "D")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

function staffNorm(text) {
  return staffStripAccents(text).toLowerCase().replace(/\s+/g, " ").trim();
}

// Tài khoản quản trị: tên đăng nhập (hoặc họ tên) chứa admin/quản trị/
// administrator/sysadmin/root. Các tài khoản này báo đỏ, Check all không
// tick, muốn reset phải tick riêng, hộp xác nhận phạm vi ghi rõ tài khoản quản trị.
function isAdminAccount(employee) {
  const username = staffNorm(employee && employee.username);
  const name = staffNorm(employee && employee.name);
  const hay = username + " " + name;
  return /(^|[^a-z0-9])(admin|administrator|sysadmin|root)([^a-z0-9]|$)/.test(hay) ||
    hay.includes("quan tri") || hay.includes("quantri");
}

function staffKey(employee) {
  // Bên Nhân viên thường lấy MA_NHANVIEN làm id duy nhất: dùng mã này
  // làm khóa chọn/reset/khớp dòng. SOCMT_NHANVIEN chỉ là tên đăng nhập
  // hiện dưới họ tên, không dùng làm id. Thiếu mã mới fallback họ tên +
  // tên đăng nhập.
  const code = staffNorm(employee && employee.employeeCode);
  if (code) return "ma:" + code;
  return [employee && employee.name, employee && employee.username]
    .map((v) => staffNorm(v)).join("|");
}

// headers: mảng chữ tiêu đề cột; rows: mảng mảng ô {text, checked} hoặc
// chuỗi. Cột theo khảo sát HIS 2026-12-22: Họ tên | Ngày sinh | Số CMT
// (chứa dạng tên đăng nhập) | Số ĐT | Địa chỉ | Nam | Enabled | Trình độ |
// Chức danh | Chức vụ | Chứng chỉ hành nghề. Chỉ lấy Họ tên, tên đăng
// nhập, Enabled, Chức danh, Chức vụ; không lấy ngày sinh/CMT thật/địa chỉ.
function staffHeaderKind(header) {
  const h = staffNorm(header).replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
  if (!h) return "";
  if (h === "ho ten" || h.startsWith("ho ten ") || h.includes("ho va ten") ||
      h === "ten nhan vien" || h.startsWith("ten nhan vien ") ||
      h === "nhan vien" || h === "full name" || h === "fullname") return "name";
  if (h === "so cmt" || h.startsWith("so cmt ") || h.includes("so cmnd") ||
      h === "cmt" || h === "cmnd" || h === "cccd" || h.includes("so cccd") ||
      h.includes("ten dang nhap") || h === "tai khoan" ||
      h.startsWith("tai khoan ") || h === "username" || h === "user name" ||
      h === "user") return "username";
  if (h === "enabled" || h.startsWith("enabled ") || h === "active" ||
      h.includes("kich hoat") || h === "trang thai") return "enabled";
  if (h.includes("ngay sinh")) return "birth";
  if (h === "so dt" || h.includes("dien thoai")) return "phone";
  if (h.includes("dia chi")) return "address";
  if (h.includes("trinh do")) return "level";
  if (h.includes("chuc danh")) return "title";
  if (h.includes("chuc vu")) return "position";
  return "";
}

function mapStaffColumns(headers) {
  const cols = { name: -1, username: -1, enabled: -1, title: -1, position: -1 };
  (headers || []).forEach((header, idx) => {
    const kind = staffHeaderKind(header);
    if (kind in cols && cols[kind] < 0) cols[kind] = idx;
  });
  return cols;
}

function scoreStaffHeaders(headers) {
  const kinds = (headers || []).map(staffHeaderKind);
  let score = 0;
  if (kinds.includes("name")) score += 4;
  if (kinds.includes("username")) score += 4;
  if (kinds.includes("enabled")) score += 3;
  if (kinds.includes("birth")) score += 1;
  if (kinds.includes("phone")) score += 1;
  if (kinds.includes("address")) score += 1;
  if (kinds.includes("level")) score += 1;
  return score;
}

function parseStaffTable(headers, rows) {
  const cols = mapStaffColumns(headers);
  if (cols.name < 0 || cols.username < 0) return null;
  const cellOf = (cells, idx) => {
    if (idx < 0 || !cells || cells[idx] === undefined || cells[idx] === null) {
      return { text: "", checked: null };
    }
    const cell = cells[idx];
    if (typeof cell === "object") {
      return { text: String(cell.text || "").replace(/\s+/g, " ").trim(),
        checked: cell.checked === undefined ? null : !!cell.checked };
    }
    return { text: String(cell).replace(/\s+/g, " ").trim(), checked: null };
  };
  const employees = [];
  let rowIndex = -1;
  for (const cells of rows || []) {
    rowIndex++;
    const name = cellOf(cells, cols.name).text;
    const username = cellOf(cells, cols.username).text;
    if (!name && !username) continue;
    if (staffHeaderKind(name) === "name" ||
        staffHeaderKind(username) === "username") continue;
    if (/loading|khong co du lieu|no records/i.test(staffNorm(name + " " + username))) continue;
    const enabledCell = cellOf(cells, cols.enabled);
    let enabled = null;
    if (enabledCell.checked !== null) enabled = enabledCell.checked;
    else if (enabledCell.text) {
      enabled = ["co", "x", "1", "true", "enabled", "active"]
        .includes(staffNorm(enabledCell.text));
    }
    const employee = {
      name,
      username,
      employeeCode: "",
      enabled,
      title: cellOf(cells, cols.title).text,
      position: cellOf(cells, cols.position).text,
    };
    employee.rowIndex = rowIndex;
    employee.admin = isAdminAccount(employee);
    employee.key = staffKey(employee);
    employees.push(employee);
  }
  // Trùng họ tên + tên đăng nhập: không phân biệt chắc chắn được dòng,
  // đánh dấu để panel khóa chọn và lúc reset dừng người đó.
  const counts = new Map();
  for (const e of employees) counts.set(e.key, (counts.get(e.key) || 0) + 1);
  for (const e of employees) {
    e.duplicate = counts.get(e.key) > 1;
    e.selectable = !!(e.username || e.employeeCode) && !e.duplicate;
  }
  return employees;
}


// HIS jqGrid tách bảng tiêu đề và bảng dữ liệu thành hai <table> riêng,
// hàng lọc nằm dưới tiêu đề. Hàm này nhận mọi bảng đã trích ô, tìm hàng
// tiêu đề Họ tên + Số CMT + Enabled rồi ghép với bảng dữ liệu cho nhiều
// nhân viên nhất, thay vì bắt tiêu đề và dữ liệu cùng một bảng.
const STAFF_KNOWN_HEADERS = ["Họ tên", "Ngày sinh", "Số CMT", "Số ĐT",
  "Địa chỉ", "Nam", "Enabled", "Trình độ", "Chức danh", "Chức vụ",
  "Chứng chỉ hành nghề"];

// Tiêu đề EasyUI/jqGrid có thể dồn mọi nhãn cột vào một ô/div cha, hoặc
// mỗi nhãn nằm trong div con nên snapshot chỉ còn một chuỗi dài. Nếu chuỗi
// chứa đủ Họ tên + Ngày sinh + Số CMT + Enabled thì dùng đúng thứ tự cột
// đã khảo sát trên HIS thật, không đoán thêm cột nào khác.
function expandStaffHeaders(headers) {
  const joined = staffNorm((headers || []).join(" | "));
  const labels = ["ho ten", "ngay sinh", "so cmt", "enabled"];
  if (labels.every((label) => joined.includes(label)) &&
      (headers || []).filter(Boolean).length < 4) {
    return STAFF_KNOWN_HEADERS.slice();
  }
  return headers || [];
}

function validateStaffRows(employees) {
  const list = employees || [];
  if (!list.length) return { ok: false, count: 0, usable: 0 };
  const usable = list.filter((e) =>
    e && e.name && (e.username || e.employeeCode)).length;
  return { ok: usable >= Math.max(1, Math.ceil(list.length * 0.5)),
    count: list.length, usable };
}

function extractStaffFromTables(tables) {
  const list = tables || [];
  let best = null;
  const usernameLike = (v) => /^[a-z0-9][a-z0-9._-]*$/i.test(String(v || "")) &&
    /[a-z]/i.test(String(v || ""));
  list.forEach((headerTable, headerTableIndex) => {
    (headerTable.rows || []).forEach((headerRow, headerRowIndex) => {
      const headers = expandStaffHeaders((headerRow.cells || []).map((c) =>
        typeof c === "object" ? String(c.text || "") : String(c || "")));
      const cols = mapStaffColumns(headers);
      const score = scoreStaffHeaders(headers);
      if (cols.name < 0 || cols.username < 0 || score < 8) return; // Họ tên+Số CMT là đủ, Enabled cộng điểm
      list.forEach((bodyTable, bodyTableIndex) => {
        const rows = bodyTableIndex === headerTableIndex
          ? (bodyTable.rows || []).slice(headerRowIndex + 1)
          : (bodyTable.rows || []);
        const offset = bodyTableIndex === headerTableIndex
          ? headerRowIndex + 1 : 0;
        // Bảng dữ liệu có thể lệch cột so với tiêu đề (cột checkbox/STT
        // dẫn đầu hoặc thiếu cột cuối): thử dịch -2..+2, chọn độ dịch cho
        // nhiều tên đăng nhập đúng dạng nhất.
        for (let shift = -2; shift <= 2; shift++) {
          const usableRows = rows.map((row) => {
            if (row && row.hasTextInput) return [];
            const cells = row.cells || [];
            if (!shift) return cells;
            const shifted = [];
            cells.forEach((cell, i) => { shifted[i + shift] = cell; });
            return shifted;
          });
          const employees = parseStaffTable(headers, usableRows) || [];
          employees.forEach((e) => { e.rowIndex += offset; });
          const good = employees.filter((e) => e.name && usernameLike(e.username)).length;
          const knownEnabled = employees.filter((e) => e.enabled !== null).length;
          const totalScore = score * 1000 + good * 10 + knownEnabled -
            Math.abs(shift) + (bodyTableIndex === headerTableIndex ? 1 : 0);
          if (good > 0 && (!best || totalScore > best.totalScore)) {
            best = { employees, headers, headerTableIndex, headerRowIndex,
              bodyTableIndex, totalScore, columnShift: shift };
          }
        }
      });
    });
  });
  if (best) return best;
  // Fallback cấu trúc ảnh HIS thật 2026-12-22: header có thể không tách
  // thành ô đọc được (diagnostics chỉ thấy form Số CMT | Ngày sinh), trong
  // khi body hiện rõ Họ tên | Ngày sinh | Số CMT | ... | Nam | Enabled.
  // Quét mọi bảng/lưới theo đúng thứ tự cột đã khảo sát, chịu lệch -2..+2;
  // chỉ nhận khi có ít nhất 2 dòng tên + tên đăng nhập đúng dạng, đa số
  // dòng có ngày sinh trống/đúng dạng và checkbox Nam/Enabled đọc được.
  list.forEach((bodyTable, bodyTableIndex) => {
    for (let shift = -2; shift <= 2; shift++) {
      const usableRows = (bodyTable.rows || []).map((row) => {
        if (row && row.hasTextInput) return [];
        const cells = row.cells || [];
        if (!shift) return cells;
        const shifted = [];
        cells.forEach((cell, i) => { shifted[i + shift] = cell; });
        return shifted;
      });
      const employees = parseStaffTable(STAFF_KNOWN_HEADERS, usableRows) || [];
      const goodRows = employees.filter((e) => {
        const cells = usableRows[e.rowIndex] || [];
        const birth = cells[1] && typeof cells[1] === "object"
          ? String(cells[1].text || "") : String(cells[1] || "");
        const nam = cells[5] && typeof cells[5] === "object"
          ? cells[5].checked : null;
        return e.name && /\s/.test(e.name) && usernameLike(e.username) &&
          (!birth || /^\d{1,2}[/-]\d{1,2}[/-]\d{2,4}$/.test(birth.trim())) &&
          (nam !== null && nam !== undefined || e.enabled !== null) &&
          cells.length >= 7;
      });
      if (goodRows.length < 2 || goodRows.length < employees.length * 0.6) continue;
      const totalScore = goodRows.length * 10 - Math.abs(shift);
      if (!best || totalScore > best.totalScore) {
        best = { employees, headers: STAFF_KNOWN_HEADERS.slice(),
          headerTableIndex: bodyTableIndex, headerRowIndex: -1,
          bodyTableIndex, totalScore, columnShift: shift,
          fallbackKnownLayout: true };
      }
    }
  });
  return best;
}

// Chẩn đoán cấu trúc bảng khi không nhận diện được: chỉ số bảng/số dòng/
// tên cột tiêu đề gần nhất, TUYỆT ĐỐI không kèm dữ liệu cá nhân nhân viên.
function staffTableDiagnostics(tables) {
  const list = tables || [];
  const summaries = list.map((table, index) => {
    const rows = table.rows || [];
    let bestHeaders = [];
    let bestScore = -1;
    for (const row of rows) {
      const headers = expandStaffHeaders((row.cells || []).map((c) =>
        typeof c === "object" ? String(c.text || "") : String(c || "")));
      const score = scoreStaffHeaders(headers);
      if (score > bestScore) { bestScore = score; bestHeaders = headers; }
    }
    return { index, kind: table.kind || "table", rowCount: rows.length,
      headers: bestHeaders.filter(Boolean).slice(0, 14), score: bestScore };
  });
  const nearest = summaries.slice().sort((a, b) =>
    b.score - a.score || b.rowCount - a.rowCount)[0] || null;
  return { tableCount: list.length, summaries, nearest };
}
function staffDiagnosticsText(tables) {
  const d = staffTableDiagnostics(tables);
  if (!d.tableCount) return "Chẩn đoán: không thấy bảng/lưới nào trong trang (0 bảng).";
  const parts = d.summaries.slice(0, 6).map((s) =>
    "bảng " + (s.index + 1) + " (" + s.kind + ", " + s.rowCount + " dòng)");
  let text = "Chẩn đoán: thấy " + d.tableCount + " bảng/lưới: " +
    parts.join(", ") + (d.tableCount > 6 ? ", …" : "") + ".";
  if (d.nearest && d.nearest.headers.length) {
    text += " Cột bảng gần nhất (bảng " + (d.nearest.index + 1) + "): " +
      d.nearest.headers.join(" | ") + ".";
  }
  return text;
}

// Lọc theo trạng thái active + tìm kiếm không dấu theo họ tên/tên đăng
// nhập/chức danh/chức vụ. activeOnly=true chỉ giữ Enabled; nhân viên
// không đọc được trạng thái (enabled=null) vẫn hiện để rà tay.
function filterStaff(employees, filters) {
  const f = filters || {};
  const q = staffNorm(f.query || "");
  return (employees || []).filter((e) => {
    if (f.activeOnly && e.enabled === false) return false;
    if (!q) return true;
    return staffNorm([e.name, e.username, e.employeeCode, e.title, e.position].join(" "))
      .includes(q);
  });
}

// Check all theo bộ lọc hiện tại: tick mọi nhân viên chọn được, TRỪ tài
// khoản quản trị (phải tick riêng từng tài khoản). Giữ lựa chọn ngoài
// phạm vi lọc.
function checkAllStaff(filtered, selectedKeys) {
  const next = new Set(selectedKeys || []);
  for (const e of filtered || []) {
    if (e.selectable && !e.admin) next.add(e.key);
  }
  return next;
}

function selectedStaff(employees, selectedKeys) {
  const selected = selectedKeys instanceof Set
    ? selectedKeys : new Set(selectedKeys || []);
  return (employees || []).filter((e) => selected.has(e.key));
}

function countSelectedStaffIn(filtered, selectedKeys) {
  const selected = selectedKeys instanceof Set
    ? selectedKeys : new Set(selectedKeys || []);
  return (filtered || []).filter((e) => selected.has(e.key)).length;
}

// Kế hoạch reset: tách tài khoản quản trị để ghi rõ trong xác nhận phạm vi, đếm nhân
// viên không active để cảnh báo trong xem trước.
function planReset(selected) {
  const rows = selected || [];
  return {
    rows,
    admins: rows.filter((e) => e.admin),
    inactive: rows.filter((e) => e.enabled === false),
  };
}

// Khớp đúng dòng trong bảng HIS theo họ tên + tên đăng nhập tuyệt đối
// (không dấu, không phân biệt hoa thường). Chỉ chọn khi có đúng một
// dòng khớp; trùng hoặc không thấy thì -1 để dừng người đó.
function findStaffRowIndex(employees, employee) {
  const list = employees || [];
  const name = staffNorm(employee && employee.name);
  const username = staffNorm(employee && employee.username);
  const employeeCode = staffNorm(employee && employee.employeeCode);
  const uniqueHit = (predicate) => {
    const hits = [];
    list.forEach((e, idx) => { if (predicate(e)) hits.push(idx); });
    return hits.length === 1 ? hits[0] : -1;
  };
  // MA_NHANVIEN là id duy nhất bên Nhân viên: ưu tiên khớp mã này trước.
  // SOCMT_NHANVIEN là tên đăng nhập cột Số CMT, chỉ dùng khớp phụ khi
  // dòng DOM không mang mã nhân viên.
  if (employeeCode) {
    const byCode = uniqueHit((e) =>
      staffNorm(e.employeeCode) === employeeCode);
    if (byCode >= 0) return byCode;
    if (name) {
      const byNameCode = uniqueHit((e) => staffNorm(e.name) === name &&
        staffNorm(e.employeeCode) === employeeCode);
      if (byNameCode >= 0) return byNameCode;
    }
  }
  if (name && username) {
    const hit = uniqueHit((e) => staffNorm(e.name) === name &&
      staffNorm(e.username) === username);
    if (hit >= 0) return hit;
  }
  if (username) {
    return uniqueHit((e) => staffNorm(e.username) === username);
  }
  return -1;
}


// Kế hoạch lọc bảng nhân viên jqxGrid cuộn ảo: ưu tiên ô lọc Số CMT với
// SOCMT_NHANVIEN (duy nhất hơn họ tên), không có mới lọc Họ tên. inputs là
// mô tả ô lọc {kind} do content.js trích từ DOM, không chứa giá trị ô.
function staffGridFilterPlan(employee, inputs) {
  const list = inputs || [];
  const usernameInput = list.findIndex((input) =>
    input && input.kind === "username");
  if (usernameInput >= 0 && employee && employee.username) {
    return { inputIndex: usernameInput, kind: "username",
      value: String(employee.username),
      label: "lọc ô Số CMT + Enter" };
  }
  const nameInput = list.findIndex((input) => input && input.kind === "name");
  if (nameInput >= 0 && employee && employee.name) {
    return { inputIndex: nameInput, kind: "name",
      value: String(employee.name), label: "lọc ô Họ tên + Enter" };
  }
  return null;
}

// Khớp dòng trong bounddata jqxGrid/jqGrid theo MA_NHANVIEN id trước,
// rồi SOCMT_NHANVIEN + họ tên. Chỉ trả index khi đúng một dòng khớp.
function findStaffBoundRowIndex(rows, employee) {
  const list = rows || [];
  const code = staffNorm(employee && employee.employeeCode);
  const username = staffNorm(employee && employee.username);
  const name = staffNorm(employee && employee.name);
  const valueOf = (row, names) => {
    if (!row || typeof row !== "object") return "";
    for (const key of names) {
      if (row[key] !== null && row[key] !== undefined &&
          String(row[key]).trim() !== "") return staffNorm(row[key]);
    }
    const entries = Object.entries(row);
    for (const key of names) {
      const hit = entries.find(([k, v]) =>
        staffNorm(k).replace(/[^a-z0-9]/g, "") ===
          staffNorm(key).replace(/[^a-z0-9]/g, "") &&
        v !== null && v !== undefined && String(v).trim() !== "");
      if (hit) return staffNorm(hit[1]);
    }
    return "";
  };
  const unique = (predicate) => {
    const hits = [];
    list.forEach((row, index) => { if (predicate(row)) hits.push(index); });
    return hits.length === 1 ? hits[0] : -1;
  };
  if (code) {
    const byCode = unique((row) =>
      valueOf(row, ["MA_NHANVIEN", "MA_NHAN_VIEN", "MANHANVIEN",
        "employeeCode", "id"]) === code);
    if (byCode >= 0) return byCode;
  }
  if (username && name) {
    const hit = unique((row) =>
      valueOf(row, ["SOCMT_NHANVIEN", "SOCMT", "username"]) === username &&
      valueOf(row, ["TEN_NHANVIEN", "HOTEN", "name"]) === name);
    if (hit >= 0) return hit;
  }
  if (username) {
    return unique((row) =>
      valueOf(row, ["SOCMT_NHANVIEN", "SOCMT", "username"]) === username);
  }
  return -1;
}

// Không ghi giá trị mật khẩu mặc định HIS hiện trong hộp thành công vào
// nhật ký/chẩn đoán: bỏ mọi cụm ngoặc/cụm sau "mặc định:".
function sanitizeResetMessage(text) {
  return String(text || "").replace(/\s+/g, " ").trim()
    .replace(/\([^)]*(?:mặc định|mac dinh|password|mật khẩu)[^)]*\)/gi, "")
    .replace(/(?:mặc định|mac dinh)\s*:\s*\S+/gi, "")
    .replace(/\s+/g, " ").replace(/\s+([.,;:])/g, "$1").trim();
}
// API dự phòng đã bắt thật: GET /web_his/reset_matkhau?manv=&maphongban=
// Chỉ dựng URL khi đủ MA_NHANVIEN + MA_PHONGBAN.
// Dòng nhật ký thành công duy nhất theo mẫu người dùng chốt:
// [tài khoản] [Tên nhân viên] Rs mật khẩu thành công.
function staffResetSuccessLogLine(employee) {
  const username = String((employee && employee.username) || "").trim();
  const name = String((employee && employee.name) || "").trim();
  return "[" + username + "] [" + name + "] Rs mật khẩu thành công";
}

// Lỗi reset chỉ hiện một dòng ngắn trong nhật ký, không khung chẩn đoán.
function staffResetErrorLogLine(employee, reason, skipped) {
  const username = String((employee && employee.username) || "").trim();
  const name = String((employee && employee.name) || "").trim();
  let detail = String(reason || "không rõ lý do").replace(/\s+/g, " ").trim();
  if (detail.length > 180) detail = detail.slice(0, 177).trimEnd() + "…";
  return "✗ [" + username + "] [" + name + "] Rs mật khẩu lỗi: " + detail +
    (skipped ? " Bỏ qua người này." : " Đã dừng.");
}

function staffResetApiUrl(employee) {
  const manv = String(employee && employee.employeeCode || "").trim();
  const maphongban = String(employee && employee.departmentCode || "").trim();
  if (!manv || !maphongban) return "";
  const params = new URLSearchParams({ manv, maphongban });
  return "/web_his/reset_matkhau?" + params.toString();
}
// Gọi lại danhsachnhanvien lấy đủ: bỏ loadOnlyEnabledUser (grid chỉ
// active còn 9 dòng) và bỏ lọc phòng ban khoa/maphongban (chọn nhân
// viên thứ nhất HIS chuyển form/grid về phòng ban người đó nên người
// thứ hai khác phòng ban không còn trong bounddata), pagesize lớn.
// Giữ dvtt/username của HIS.
const STAFF_FULL_DROP_PARAMS = ["loadOnlyEnabledUser", "khoa",
  "phongban", "maphongban", "ma_phongban", "maPhongBan",
  "department", "departmentCode"];
function withStaffFullParams(url, body, page, rowsPerPage) {
  const changed = typeof withGridPageParams === "function"
    ? withGridPageParams(url, body, page || 1, rowsPerPage || 1000)
    : { url: String(url || ""), body: String(body || "") };
  let nextUrl = changed.url, nextBody = changed.body;
  try {
    const u = new URL(nextUrl, "https://his.local/");
    STAFF_FULL_DROP_PARAMS.forEach((k) => u.searchParams.delete(k));
    nextUrl = nextUrl.startsWith("http") ? u.href : u.pathname + u.search;
  } catch (_) {}
  if (nextBody) {
    const t = nextBody.trim();
    if (t.startsWith("{")) {
      try { const o=JSON.parse(t); STAFF_FULL_DROP_PARAMS.forEach((k) => delete o[k]); nextBody=JSON.stringify(o); } catch(_){}
    } else if (t.includes("=")) {
      const params=new URLSearchParams(nextBody); STAFF_FULL_DROP_PARAMS.forEach((k) => params.delete(k)); nextBody=params.toString();
    }
  }
  return { url: nextUrl, body: nextBody };
}

// Capture danhsachnhanvien có phải danh sách đầy đủ sau thời điểm since
// không: đúng endpoint, không loadOnlyEnabledUser, số dòng response đạt
// expected (423). Dùng chờ grid nạp lại sau mỗi người reset, khi HIS đã
// lọc grid về phòng ban người vừa chọn.
function staffFullListCaptureRows(capture, expected, since) {
  if (!capture) return 0;
  const url = String(capture.url || "").toLowerCase();
  if (!url.includes("danhsachnhanvien") ||
      url.includes("loadonlyenableduser")) return 0;
  if (since && Number(capture.at || 0) < since) return 0;
  let rows = 0;
  try {
    const parsed = JSON.parse(String(capture.responseText || ""));
    const arrays = [];
    const visit = (v, d) => {
      if (!v || typeof v !== "object" || d > 4) return;
      if (Array.isArray(v)) { arrays.push(v); return; }
      Object.values(v).forEach((c) => visit(c, d + 1));
    };
    visit(parsed, 0);
    rows = arrays.reduce((m, a) => Math.max(m, a.length), 0);
  } catch (_) { return 0; }
  return rows >= Math.max(1, Number(expected) || 1) ? rows : 0;
}

// Phân loại hộp thoại/thông báo HIS sau khi bấm Reset mật khẩu.
// - success: HIS báo đã reset/thành công.
// - error: HIS báo lỗi/không reset được.
// - confirm: hộp xác nhận reset VÀ nhắc đúng họ tên hoặc tên đăng nhập
//   của người đang reset; chỉ khi đó addon mới được bấm xác nhận.
// - unknown: hộp lạ hoặc hộp xác nhận không nhắc đúng người: dừng toàn
//   bộ để kiểm tra, không bấm gì thêm.
function classifyResetDialog(text, employee) {
  const raw = sanitizeResetMessage(text);
  const norm = staffNorm(String(text || ""));
  if (!norm) return { action: "unknown", message: raw };
  const mentionsEmployee = !!employee && (
    (employee.username && norm.includes(staffNorm(employee.username))) ||
    (employee.employeeCode &&
      norm.includes(staffNorm(employee.employeeCode))) ||
    (employee.name && norm.includes(staffNorm(employee.name))));
  const isConfirm = /xac nhan|ban co chac|co muon|dong y/.test(norm) &&
    /mat khau|reset/.test(norm);
  if (isConfirm) {
    return mentionsEmployee
      ? { action: "confirm", message: raw }
      : { action: "unknown", message: raw };
  }
  if (/thanh cong|da reset|reset mat khau thanh|mat khau moi|da cap lai/.test(norm)) {
    return { action: "success", message: raw };
  }
  if (/loi|that bai|khong the|khong thanh cong|khong duoc|chua chon/.test(norm)) {
    return { action: "error", message: raw };
  }
  return { action: "unknown", message: raw };
}

// Nút xác nhận trong hộp thoại HIS: chỉ nhận nhãn rõ ràng.
function isConfirmButtonLabel(label) {
  return ["dong y", "xac nhan", "ok", "yes", "co", "reset", "thuc hien"]
    .includes(staffNorm(label));
}

// Gợi ý nhân viên khi gõ tìm kiếm: khớp không dấu theo họ tên/tên đăng
// nhập, họ tên bắt đầu bằng đoạn chữ đã gõ lên trước. Dropdown hiện kèm
// tên đăng nhập và trạng thái Enabled để chọn đúng người.
function staffSuggestions(employees, query, limit) {
  const q = staffNorm(query || "");
  const max = limit || 30;
  return (employees || [])
    .filter((e) => !q ||
      staffNorm(e.name).includes(q) || staffNorm(e.username).includes(q) ||
      staffNorm(e.employeeCode).includes(q))
    .sort((a, b) => {
      const aStart = q && staffNorm(a.name).startsWith(q) ? 0 : 1;
      const bStart = q && staffNorm(b.name).startsWith(q) ? 0 : 1;
      if (aStart !== bStart) return aStart - bStart;
      return String(a.name).localeCompare(String(b.name), "vi");
    })
    .slice(0, max);
}

// Dòng nhân viên từ API grid: object theo tên trường hoặc cell theo thứ
// tự cột DOM. Chỉ lấy họ tên/tên đăng nhập/Enabled/chức danh/chức vụ.
function staffApiValueText(value) {
  if (value === null || value === undefined) return "";
  if (typeof value === "object") {
    for (const k of ["text","value","label","name","username","userName","code","id"]) {
      if (value[k] !== null && value[k] !== undefined &&
          typeof value[k] !== "object" && String(value[k]).trim() !== "") {
        return String(value[k]).trim();
      }
    }
    return "";
  }
  return String(value).replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
}
function staffFlattenApiObject(row, prefix, out, depth) {
  const result = out || {};
  if (!row || typeof row !== "object" || Array.isArray(row) || (depth || 0) > 3) return result;
  for (const [key, value] of Object.entries(row)) {
    const full = prefix ? prefix + "_" + key : key;
    if (value && typeof value === "object" && !Array.isArray(value) &&
        staffApiValueText(value) === "") {
      staffFlattenApiObject(value, full, result, (depth || 0) + 1);
    } else if (!(full in result)) result[full] = value;
    if (!(key in result)) result[key] = value;
  }
  return result;
}
function staffItemFromApiRow(row, colNames, domCols) {
  let obj = row;
  let cell = null;
  if (Array.isArray(row)) cell = row;
  else if (row && Array.isArray(row.cell)) cell = row.cell;
  else if (row && Array.isArray(row.cells)) cell = row.cells;
  else if (row && Array.isArray(row.values)) cell = row.values;
  if (cell) {
    obj = { id: row && row.id };
    cell.forEach((v, i) => { obj[(colNames && colNames[i]) || ("col" + i)] = v; });
    if (row && !Array.isArray(row)) Object.assign(obj, staffFlattenApiObject(row));
  } else {
    obj = staffFlattenApiObject(row || {});
  }
  const squash = (v) => staffNorm(v).replace(/[^a-z0-9]/g, "");
  const entries = Object.entries(obj || {});
  const headerCols = mapStaffColumns(colNames || []);
  const cols = Object.assign({}, headerCols, domCols || {});
  for (const k of Object.keys(cols)) if (cols[k] === undefined || cols[k] === null) cols[k] = -1;
  const pick = (names, domIdx, patterns) => {
    for (const name of names) {
      const hit = entries.find(([k, v]) => squash(k) === squash(name) &&
        staffApiValueText(v) !== "");
      if (hit) return staffApiValueText(hit[1]);
    }
    for (const pattern of patterns || []) {
      const hit = entries.find(([k, v]) => pattern.test(squash(k)) &&
        staffApiValueText(v) !== "");
      if (hit) return staffApiValueText(hit[1]);
    }
    return cell && domIdx >= 0 && cell[domIdx] !== undefined
      ? staffApiValueText(cell[domIdx]) : "";
  };
  const enabledRaw = pick(["ENABLED","Enabled","ACTIVE","KICHHOAT","KICH_HOAT","TRANGTHAI","TRANG_THAI","ISACTIVE","is_active"], cols.enabled,
    [/enabled$/, /kichhoat$/, /isactive$/, /trangthai$/]);
  let enabled = null;
  if (enabledRaw !== "") {
    enabled = ["1","true","co","x","enabled","active"].includes(staffNorm(enabledRaw));
  } else if (cell && cols.enabled >= 0 && typeof cell[cols.enabled] === "boolean") {
    enabled = cell[cols.enabled];
  }
  const employeeCode = pick(
    ["MA_NHANVIEN","MA_NHAN_VIEN","MANHANVIEN","MA_NV","MANV","STAFF_CODE",
      "EMPLOYEE_CODE","EMPLOYEE_ID","STAFF_ID","NHAN_VIEN_ID","ID",
      "Mã nhân viên"], -1,
    [/manhanvien$/, /manv$/, /staffcode$/, /employeecode$/,
      /employeeid$/, /staffid$/, /nhanvienid$/]);
  let username = pick(
    ["SOCMT_NHANVIEN","SOCMT","SO_CMT","TENDANGNHAP","TEN_DANG_NHAP",
      "TEN_DANG_NHAP_HE_THONG","USERNAME","USER_NAME","TAIKHOAN",
      "TAI_KHOAN","USER","username","LOGIN","LOGIN_NAME","ACCOUNT",
      "ACCOUNT_NAME","Số CMT","Tên đăng nhập","Tài khoản"], cols.username,
    [/socmtnhanvien$/, /tendangnhap$/, /taikhoan$/, /username$/,
      /loginname$/, /accountname$/, /socmt$/]);
  // Ảnh HIS thật 0.27: mã nhân viên số (742016778) từng bị lấy làm tên
  // đăng nhập nên không khớp cột Số CMT (admin_dttphuong__). Nếu giá trị
  // trùng mã nhân viên thì bỏ khỏi username để bù từ SOCMT/DOM.
  if (username && employeeCode &&
      staffNorm(username) === staffNorm(employeeCode)) username = "";
  // Trường thật API /web_his/danhsachnhanvien (Bắt API 2026-12-22):
  // TEN_NHANVIEN, SOCMT_NHANVIEN, MA_NHANVIEN, TEN_CHUCDANH/
  // CHUCDANH_NHANVIEN, TEN_CHUCVU/CHUCVU_NHANVIEN, ENABLED. Không đưa
  // NGAY_SINH/DIACHI_NHANVIEN/SODIENTHOAI_NHANVIEN/MA_SO_BHXH vào panel.
  const employee = {
    name: pick(["TEN_NHANVIEN","HOTEN","HO_TEN","HO VA TEN","TENNHANVIEN",
      "TEN_NHAN_VIEN","NHANVIEN","FULLNAME","FULL_NAME","name","Họ tên",
      "Tên nhân viên"], cols.name,
      [/tennhanvien$/, /hoten$/, /fullname$/]),
    username,
    employeeCode,
    enabled,
    title: pick(["TEN_CHUCDANH","CHUCDANH_NHANVIEN","CHUCDANH","CHUC_DANH",
      "title","Chức danh"], cols.title,
      [/tenchucdanh$/, /chucdanhnhanvien$/, /chucdanh$/]),
    position: pick(["TEN_CHUCVU","CHUCVU_NHANVIEN","CHUCVU","CHUC_VU",
      "position","Chức vụ"], cols.position,
      [/tenchucvu$/, /chucvunhanvien$/, /chucvu$/]),
    departmentCode: pick(["MA_PHONGBAN","MA_PHONG_BAN","MAPHONGBAN",
      "departmentCode"], -1, [/maphongban$/]),
  };
  employee.admin = isAdminAccount(employee);
  employee.key = staffKey(employee);
  return employee;
}
function finalizeStaff(employees) {
  const out = employees || [];
  const counts = new Map();
  for (const e of out) {
    e.key = staffKey(e);
    e.admin = isAdminAccount(e);
    if (e.username || e.employeeCode) {
      counts.set(e.key, (counts.get(e.key) || 0) + 1);
    }
  }
  for (const e of out) {
    e.duplicate = !!(e.username || e.employeeCode) && counts.get(e.key) > 1;
    e.selectable = !!(e.username || e.employeeCode) && !e.duplicate;
  }
  return out;
}
function dedupeStaff(employees) {
  const seen = new Map();
  for (const e of employees || []) {
    if (!e || (!e.name && !e.username && !e.employeeCode)) continue;
    const key = staffKey(e);
    if (!seen.has(key)) seen.set(key, []);
    // MA_NHANVIEN là id duy nhất: cùng mã xuất hiện lại khi gọi API
    // nhiều trang là cùng một người, chỉ giữ một dòng. Thiếu mã mà trùng
    // họ tên + tên đăng nhập thì giữ cả nhóm để khóa chọn vì không chắc.
    if (e.employeeCode && seen.get(key).length) continue;
    seen.get(key).push(e);
  }
  return finalizeStaff(Array.from(seen.values()).flat());
}
// API thiếu tên đăng nhập thì bù từ dòng DOM đang hiện, khớp họ tên duy nhất.
function mergeStaffUsernames(employees, domEmployees) {
  const byName = new Map();
  const byCode = new Map();
  for (const e of domEmployees || []) {
    if (!e || !e.username) continue;
    const nameKey = staffNorm(e.name);
    if (!byName.has(nameKey)) byName.set(nameKey, []);
    byName.get(nameKey).push(e);
    const codeKey = staffNorm(e.employeeCode);
    if (codeKey) {
      if (!byCode.has(codeKey)) byCode.set(codeKey, []);
      byCode.get(codeKey).push(e);
    }
  }
  for (const e of employees || []) {
    if (e.username && e.employeeCode &&
        staffNorm(e.username) === staffNorm(e.employeeCode)) e.username = "";
    if (e.username) continue;
    let hits = e.employeeCode
      ? (byCode.get(staffNorm(e.employeeCode)) || []) : [];
    if (hits.length !== 1) hits = byName.get(staffNorm(e.name)) || [];
    if (hits.length === 1) {
      e.username = hits[0].username;
      if (!e.employeeCode) e.employeeCode = hits[0].employeeCode || "";
      if (!e.title) e.title = hits[0].title || "";
      if (!e.position) e.position = hits[0].position || "";
      if (!e.departmentCode) e.departmentCode = hits[0].departmentCode || "";
      if (e.enabled === null || e.enabled === undefined) e.enabled = hits[0].enabled;
    }
  }
  return finalizeStaff(employees || []);
}
function staffPageInfo(total, page, pageSize) {
  const size = Number.isFinite(pageSize) && pageSize > 0 ? Math.floor(pageSize) : 20;
  const count = Number.isFinite(total) && total > 0 ? Math.floor(total) : 0;
  const totalPages = Math.max(1, Math.ceil(count / size));
  const current = Math.min(totalPages,
    Math.max(1, Number.isFinite(page) ? Math.floor(page) : 1));
  const start = (current - 1) * size;
  return { page: current, totalPages, pageSize: size, start,
    end: Math.min(count, start + size), total: count };
}

// Chẩn đoán Bắt API Nhân viên: chỉ endpoint/method/tên trường/số dòng.
// Tuyệt đối không xuất giá trị dữ liệu cá nhân, query/body value, cookie,
// token, mật khẩu hay header xác thực.
function staffApiMaskPath(pathname) {
  return String(pathname || "/").split("/").map((segment) => {
    const decoded = (() => {
      try { return decodeURIComponent(segment); } catch (_) { return segment; }
    })();
    if (/^\d{5,}$/.test(decoded) || /^[a-z0-9_-]{25,}$/i.test(decoded)) {
      return "{id}";
    }
    return decoded;
  }).join("/") || "/";
}
function staffApiObjectKeys(value, prefix, out, depth) {
  const result = out || new Set();
  if (!value || typeof value !== "object" || (depth || 0) > 3) return result;
  if (Array.isArray(value)) {
    value.slice(0, 20).forEach((item) =>
      staffApiObjectKeys(item, prefix, result, (depth || 0) + 1));
    return result;
  }
  for (const [key, child] of Object.entries(value)) {
    const path = prefix ? prefix + "." + key : key;
    result.add(path);
    if (child && typeof child === "object") {
      staffApiObjectKeys(child, path, result, (depth || 0) + 1);
    }
    if (result.size >= 100) break;
  }
  return result;
}
function staffApiBodyKeys(body) {
  const text = String(body || "").trim();
  if (!text) return [];
  try {
    const parsed = JSON.parse(text);
    return Array.from(staffApiObjectKeys(parsed)).slice(0, 60);
  } catch (_) { /* form encoded bên dưới */ }
  try {
    return Array.from(new Set(Array.from(
      new URLSearchParams(text).keys()))).slice(0, 60);
  } catch (_) { return []; }
}
function staffApiFindRows(value, depth, found) {
  const result = found || [];
  if (!value || typeof value !== "object" || (depth || 0) > 5) return result;
  if (Array.isArray(value)) {
    if (value.some((item) => item && typeof item === "object")) {
      result.push(value);
    }
    value.slice(0, 5).forEach((item) =>
      staffApiFindRows(item, (depth || 0) + 1, result));
    return result;
  }
  for (const child of Object.values(value)) {
    staffApiFindRows(child, (depth || 0) + 1, result);
  }
  return result;
}
function staffApiResponseSummary(responseText) {
  const text = String(responseText || "");
  if (!text) return { format: "trống", topKeys: [], rowCount: 0,
    rowFields: [], totals: [] };
  let parsed = null;
  try { parsed = JSON.parse(text); } catch (_) { parsed = null; }
  if (!parsed || typeof parsed !== "object") {
    const tags = Array.from(new Set(Array.from(
      text.matchAll(/<\/?([a-zA-Z][\w:.-]*)\b/g), (m) => m[1]))).slice(0, 60);
    return { format: tags.length ? "XML/text" : "text", topKeys: tags,
      rowCount: 0, rowFields: [], totals: [] };
  }
  const arrays = staffApiFindRows(parsed)
    .sort((a, b) => b.length - a.length);
  const rows = arrays[0] || [];
  const totals = [];
  const visitTotals = (value, prefix, depth) => {
    if (!value || typeof value !== "object" || Array.isArray(value) ||
        (depth || 0) > 4 || totals.length >= 12) return;
    for (const [key, child] of Object.entries(value)) {
      const path = prefix ? prefix + "." + key : key;
      if (typeof child === "number" &&
          /^(total|records|recordcount|tong|tongso|totalrows|totalrecords)$/i
            .test(key.replace(/[^a-z0-9]/gi, ""))) {
        totals.push(path + "=" + child);
      } else if (child && typeof child === "object") {
        visitTotals(child, path, (depth || 0) + 1);
      }
    }
  };
  visitTotals(parsed, "", 0);
  return {
    format: "JSON",
    topKeys: Array.isArray(parsed) ? ["[array]"] :
      Object.keys(parsed).slice(0, 60),
    rowCount: rows.length,
    rowFields: Array.from(staffApiObjectKeys(rows.slice(0, 20)))
      .slice(0, 100),
    totals,
  };
}
function staffApiDiagnosticsText(captures, options) {
  const list = (captures || []).filter(Boolean);
  const opts = options || {};
  const lines = [
    opts.title || "His L3 - VDH Tool — chẩn đoán Bắt API Nhân viên",
    "Chỉ gồm endpoint/method/tên trường/số dòng; đã che dữ liệu cá nhân, " +
      "query/body value và thông tin xác thực.",
  ];
  if (!list.length) {
    lines.push(opts.emptyText ||
      "Chưa bắt được API grid nhân viên. Addon tự bắt nền khi thao tác.");
    return lines.join("\n");
  }
  const seen = new Set();
  let shown = 0;
  for (const capture of list.slice().reverse()) {
    if (shown >= (opts.limit || 5)) break;
    let endpoint = "";
    let queryKeys = [];
    try {
      const url = new URL(capture.url, "https://his.invalid/");
      endpoint = staffApiMaskPath(url.pathname);
      queryKeys = Array.from(new Set(Array.from(url.searchParams.keys())));
    } catch (_) {
      endpoint = staffApiMaskPath(String(capture.url || "").split("?")[0]);
    }
    const method = String(capture.method || "GET").toUpperCase();
    const dedupeKey = opts.dedupeByEndpoint === false
      ? method + " " + endpoint + " " + Number(capture.at || 0)
      : method + " " + endpoint;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    shown++;
    const response = staffApiResponseSummary(capture.responseText);
    const requestKeys = Array.from(new Set([
      ...queryKeys,
      ...staffApiBodyKeys(capture.body),
      ...Object.keys((capture.gridConfig &&
        capture.gridConfig.postData) || {}),
    ])).map((key) => /token|password|passwd|cookie|authorization|session|secret/i
      .test(key) ? "[trường nhạy cảm]" : key).slice(0, 80);
    lines.push("");
    lines.push(shown + ". " + method + " " + endpoint +
      (capture.status ? " · HTTP " + capture.status : ""));
    if (capture.contentType) {
      lines.push("   Content-Type: " +
        String(capture.contentType).split(";")[0].trim());
    }
    lines.push("   Trường request: " +
      (requestKeys.length ? requestKeys.join(", ") : "(không có)"));
    if (capture.gridConfig) {
      const cfg = capture.gridConfig;
      lines.push("   Grid: datatype=" + (cfg.datatype || "?") +
        ", rowNum=" + (cfg.rowNum || "?") +
        ", colNames=" + ((cfg.colNames || []).filter(Boolean).join(", ") ||
          "(không có)"));
    }
    lines.push("   Response " + response.format + ": khóa gốc=" +
      (response.topKeys.join(", ") || "(không có)") +
      ", dòng trong mảng lớn nhất=" + response.rowCount +
      (response.totals.length ? ", tổng=" + response.totals.join(", ") : ""));
    lines.push("   Trường dòng: " +
      (response.rowFields.length ? response.rowFields.join(", ") : "(không có)"));
  }
  return lines.join("\n");
}

// Khung Bắt API cố định cuối panel: mọi thao tác Nhân viên/Dược tự bắt
// nền, không cần bấm nút Bắt API riêng. Chẩn đoán che dữ liệu cá nhân,
// query/body value và thông tin xác thực như chẩn đoán Nhân viên.
function apiCaptureDiagnosticsText(captures) {
  return staffApiDiagnosticsText(captures, {
    title: "His L3 - VDH Tool — chẩn đoán Bắt API",
    emptyText: "Đang tự bắt API… Thao tác Nhân viên/Dược/Cuối năm, request sẽ tự hiện tại đây.",
    limit: 8,
    dedupeByEndpoint: false,
  });
}

// MD5 thuần JS (RFC 1321, UTF-8) khớp $.md5 của HIS cho POST /web_his/doimatkhauthanhvien.
const STAFF_DEFAULT_RESET_PW = "His@2016";
function staffMd5(input) {
  const bytes = new TextEncoder().encode(String(input === null || input === undefined ? "" : input));
  const bitLen = bytes.length * 8;
  const padLen = ((bytes.length + 8) >>> 6) * 64 + 64;
  const buf = new Uint8Array(padLen);
  buf.set(bytes);
  buf[bytes.length] = 0x80;
  const dv = new DataView(buf.buffer);
  dv.setUint32(padLen - 8, bitLen >>> 0, true);
  dv.setUint32(padLen - 4, Math.floor(bitLen / 0x100000000) >>> 0, true);
  let a0 = 0x67452301, b0 = 0xefcdab89, c0 = 0x98badcfe, d0 = 0x10325476;
  const s = [
    7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
    5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
    4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
    6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21,
  ];
  const K = new Uint32Array(64);
  for (let i = 0; i < 64; i++) K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 0x100000000) >>> 0;
  for (let off = 0; off < padLen; off += 64) {
    const M = new Uint32Array(16);
    for (let j = 0; j < 16; j++) M[j] = dv.getUint32(off + j * 4, true);
    let A = a0, B = b0, C = c0, D = d0;
    for (let i = 0; i < 64; i++) {
      let F, g;
      if (i < 16) { F = (B & C) | ((~B) & D); g = i; }
      else if (i < 32) { F = (D & B) | ((~D) & C); g = (5 * i + 1) % 16; }
      else if (i < 48) { F = B ^ C ^ D; g = (3 * i + 5) % 16; }
      else { F = C ^ (B | (~D)); g = (7 * i) % 16; }
      F = (F + A + K[i] + M[g]) >>> 0;
      A = D; D = C; C = B;
      B = (B + ((F << s[i]) | (F >>> (32 - s[i])))) >>> 0;
    }
    a0 = (a0 + A) >>> 0; b0 = (b0 + B) >>> 0;
    c0 = (c0 + C) >>> 0; d0 = (d0 + D) >>> 0;
  }
  const hex = (n) => {
    let out = "";
    for (let i = 0; i < 4; i++) {
      out += ((n >>> (i * 8)) & 0xff).toString(16).padStart(2, "0");
    }
    return out;
  };
  return hex(a0) + hex(b0) + hex(c0) + hex(d0);
}

// Kiểm tra độ mạnh mật khẩu theo đúng rule /web_his/doimatkhau.
function validateStaffCustomPassword(pw) {
  const s = String(pw || "");
  if (!s) return { ok: true, empty: true, errors: [] };
  const errors = [];
  if (s.length < 8) errors.push("tối thiểu 8 ký tự");
  if (!/[a-z]/.test(s)) errors.push("có chữ thường");
  if (!/[A-Z]/.test(s)) errors.push("có chữ hoa");
  if (!/[0-9]/.test(s)) errors.push("có chữ số");
  if (!/[^A-Za-z0-9]/.test(s)) errors.push("có ký tự đặc biệt");
  if (s === STAFF_DEFAULT_RESET_PW) {
    errors.push("phải khác mật khẩu mặc định HIS");
  }
  return { ok: !errors.length, empty: false, errors };
}

function staffChangePasswordBody(username, newPassword, oldPassword) {
  const tendn = String(username || "").trim();
  const oldPw = oldPassword !== undefined && oldPassword !== null
    ? String(oldPassword) : STAFF_DEFAULT_RESET_PW;
  return new URLSearchParams({
    tendn,
    matkhaucu: staffMd5(oldPw),
    matkhaumoi: staffMd5(String(newPassword || "")),
  }).toString();
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    staffNorm, isAdminAccount, staffKey, staffHeaderKind, mapStaffColumns,
    scoreStaffHeaders, parseStaffTable, extractStaffFromTables, staffTableDiagnostics,
    staffDiagnosticsText, filterStaff,
    checkAllStaff, selectedStaff, countSelectedStaffIn, planReset,
    findStaffRowIndex, staffGridFilterPlan, findStaffBoundRowIndex,
    classifyResetDialog, isConfirmButtonLabel,
    sanitizeResetMessage, staffResetSuccessLogLine, staffResetErrorLogLine, staffResetApiUrl, withStaffFullParams,
    staffFullListCaptureRows, STAFF_FULL_DROP_PARAMS,
    STAFF_DEFAULT_RESET_PW, staffMd5, validateStaffCustomPassword, staffChangePasswordBody,
    staffSuggestions, staffItemFromApiRow, dedupeStaff, expandStaffHeaders,
    validateStaffRows, STAFF_KNOWN_HEADERS,
    mergeStaffUsernames, staffPageInfo, finalizeStaff,
    staffApiDiagnosticsText, apiCaptureDiagnosticsText, staffApiResponseSummary,
  };
}

Object.assign(globalThis, { staffStripAccents, staffNorm, isAdminAccount, staffKey, staffHeaderKind, mapStaffColumns, scoreStaffHeaders, parseStaffTable, STAFF_KNOWN_HEADERS, expandStaffHeaders, validateStaffRows, extractStaffFromTables, staffTableDiagnostics, staffDiagnosticsText, filterStaff, checkAllStaff, selectedStaff, countSelectedStaffIn, planReset, findStaffRowIndex, staffGridFilterPlan, findStaffBoundRowIndex,
    classifyResetDialog, isConfirmButtonLabel,
    sanitizeResetMessage, staffResetSuccessLogLine, staffResetErrorLogLine, staffResetApiUrl, withStaffFullParams,
    staffFullListCaptureRows, STAFF_FULL_DROP_PARAMS,
    STAFF_DEFAULT_RESET_PW, staffMd5, validateStaffCustomPassword, staffChangePasswordBody,
    staffSuggestions, staffApiValueText, staffFlattenApiObject, staffItemFromApiRow, finalizeStaff, dedupeStaff, mergeStaffUsernames, staffPageInfo, staffApiMaskPath, staffApiObjectKeys, staffApiBodyKeys, staffApiFindRows, staffApiResponseSummary, staffApiDiagnosticsText, apiCaptureDiagnosticsText });
__hisL3Modules.staff = __hisL3ModuleVersion;
})();
