// Tra cứu bệnh nhân đang khám / tiếp nhận liên đơn vị (cùng hệ thống HIS).
// Hỗ trợ ĐẦY ĐỦ 3 loại hình: Ngoại trú, BA Ngoại trú (BANT), và Nội trú.
// Tìm theo 1 trong 3 điều kiện: Thẻ BHYT, Họ tên, hoặc Số CCCD.
// Không cần chuyển đơn vị phiên làm việc (thaydoidonvi) vì các API
// danhsachlichsukham, dstn_theongay, hienthithongtinbenhnhannoitru_theongay
// nhận tham số dvtt trực tiếp.
;(function () {
"use strict";
const __hisL3ModuleVersion = "0.81.0";
const __hisL3Modules = globalThis.__hisL3VdhToolModules ||
  (globalThis.__hisL3VdhToolModules = {});
if (__hisL3Modules.patientSearch === __hisL3ModuleVersion) return;

const PS_BHYT_PATH = "/web_his/timkiembntheobhyt";
const PS_NAME_PATH = "/web_his/mayte_theohotenbenhnhan";
const PS_HISTORY_PATH = "/web_his/danhsachlichsukham";
const PS_RECEPTION_PATH = "/web_his/dstn_theongay";
const PS_INPATIENT_PATH = "/web_his/hienthithongtinbenhnhannoitru_theongay";
const PS_OUTPATIENT_DETAIL_PATH = "/web_his/ktbk_thongtinhanhchinh";
const PS_API_TIMEOUT_MS = 15000;

const psText = (v) => String(v === null || v === undefined ? "" : v).trim();

function psStripAccents(text) {
  return String(text || "").replace(/đ/g, "d").replace(/Đ/g, "D")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

const psNorm = (s) => psStripAccents(s).toLowerCase()
  .replace(/\s+/g, " ").trim();

const psDigits = (s) => psText(s).replace(/\D/g, "");

// Tự nhận diện loại dữ liệu người dùng nhập:
// - 12 chữ số (hoặc 9 chữ số CMND cũ) -> "cccd"
// - 15 hoặc 17 ký tự (chữ+số, không khoảng trắng, có chữ số) -> "bhyt"
// - Còn lại -> "name" (Họ tên)
function detectPatientSearchType(query) {
  const raw = psText(query);
  if (!raw) return { type: "", label: "Tự nhận diện: Họ tên · CCCD (12 số) · BHYT (15/17 ký tự)" };
  const compact = raw.replace(/\s+/g, "");
  if (/^\d{12}$/.test(compact)) {
    return { type: "cccd", label: "Số CCCD (12 số)" };
  }
  if ((compact.length === 15 || compact.length === 17) &&
      /^[A-Za-z0-9]+$/.test(compact) && /\d/.test(compact)) {
    return { type: "bhyt", label: "Thẻ BHYT (" + compact.length + " ký tự)" };
  }
  if (/^\d{9}$/.test(compact)) {
    return { type: "cccd", label: "Số CMND/CCCD (9 số)" };
  }
  return { type: "name", label: "Họ tên bệnh nhân" };
}

function psConvertArray(arr) {
  return encodeURIComponent(
    (arr || []).map((v) => String(v == null ? "" : v)
      .replace(/```/g, "").replace(/&/g, "+")).join("```")
  );
}

function psRowsOf(data) {
  if (Array.isArray(data)) return data;
  if (data && Array.isArray(data.rows)) return data.rows;
  return [];
}

function psFormatIsoDate(date) {
  const d = date instanceof Date ? date : new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return y + "-" + m + "-" + day;
}

function psDateRangeFromDays(days, now) {
  const end = now instanceof Date ? new Date(now.getTime()) : new Date();
  const n = Math.max(0, Number(days) || 0);
  const start = new Date(end.getTime() - n * 86400000);
  return { fromDate: psFormatIsoDate(start), toDate: psFormatIsoDate(end) };
}

function psVnDateToIso(str) {
  const m = psText(str).match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (!m) return "";
  return m[3] + "-" + m[2].padStart(2, "0") + "-" + m[1].padStart(2, "0");
}

// HIS dstn_theongay trả [] nếu tungay và denngay khác tháng/năm (partition theo tháng).
// Do đó luôn cắt lát theo đúng ranh giới từng tháng lịch (cùng năm & cùng tháng).
function psSplitDateRange(fromDate, toDate) {
  const s = new Date(fromDate + "T00:00:00");
  const e = new Date(toDate + "T00:00:00");
  if (isNaN(s.getTime()) || isNaN(e.getTime()) || s > e) {
    return [{ fromDate, toDate }];
  }
  const chunks = [];
  let cur = new Date(s.getTime());
  while (cur <= e) {
    const monthEnd = new Date(cur.getFullYear(), cur.getMonth() + 1, 0);
    const endChunk = monthEnd < e ? monthEnd : e;
    chunks.push({ fromDate: psFormatIsoDate(cur), toDate: psFormatIsoDate(endChunk) });
    cur = new Date(endChunk.getFullYear(), endChunk.getMonth(), endChunk.getDate() + 1);
  }
  return chunks;
}

function psParseVnDateTime(str) {
  const m = psText(str).match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?/);
  if (!m) return 0;
  return new Date(
    Number(m[3]), Number(m[2]) - 1, Number(m[1]),
    Number(m[4] || 0), Number(m[5] || 0), Number(m[6] || 0)
  ).getTime() || 0;
}

async function psFetchJson(fetchFn, url, timeoutMs) {
  const limit = Number(timeoutMs) > 0 ? Number(timeoutMs) : PS_API_TIMEOUT_MS;
  let timer;
  try {
    const resp = await Promise.race([
      Promise.resolve().then(() => fetchFn(url, { credentials: "include" })),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error("timeout")), limit);
      }),
    ]);
    if (!resp || resp.ok === false || (resp.status && resp.status >= 400)) {
      return null;
    }
    const text = typeof resp.text === "function" ? await resp.text() : psText(resp.text);
    if (!psText(text)) return null;
    try { return JSON.parse(text); } catch (_) { return null; }
  } catch (_) {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function psInferOutpatientDept(phong) {
  const p = psNorm(phong);
  if (!p) return "Khoa Khám bệnh";
  if (p.includes("cap cuu")) return "Khoa Hồi sức cấp cứu";
  if (p.includes("san") || p.includes("phu khoa")) return "Khoa Phụ sản";
  if (p.includes("nhi")) return "Khoa Nhi";
  if (p.includes("yhct") || p.includes("co truyen") || p.includes("phuc hoi")) {
    return "Khoa YHCT - PHCN";
  }
  if (p.includes("rang ham mat") || p.includes("tai mui hong") || p.includes("mat")) {
    return "Khoa Liên chuyên khoa";
  }
  return "Khoa Khám bệnh";
}

function psIsActiveVisit(row) {
  const code = Number(row && row.TRANG_THAI);
  const label = psNorm(row && row.TRANGTHAI);
  // 3 = Đã khám (hoàn tất khám ngoại trú) -> KHÔNG tính là đang khám,
  // vì BN BHYT 100% có TRANG_THAI_THANHTOAN_BN = 0 dù đã có SOPHIEUTHANHTOAN.
  if (code === 3 || label.includes("da kham")) return false;
  if (code === 1 || code === 2 || code === 4 || code === 5 || code === 7) return true;
  if (label.includes("cho kham") || label.includes("dang kham") || label.includes("nhap vien")) {
    return true;
  }
  return false;
}

function psIsActiveInpatient(row) {
  if (!row) return false;
  const ngayRa = psText(row.NGAYRA);
  const tt = psNorm(row.TRANGTHAI);
  if (tt.includes("xuat vien") || tt.includes("ra vien")) return false;
  if (!ngayRa) return true;
  if (tt.includes("dieu tri") || tt.includes("cho") || tt.includes("dang kham")) return true;
  return false;
}

function psBuildUnitNameMap(units) {
  const map = new Map();
  for (const u of units || []) {
    const ma = psText(u && u.ma);
    if (ma) map.set(ma, psText(u.ten));
  }
  return map;
}

function psFormatResultFromReception(row, unitNameMap, inpatientRow) {
  const dvtt = psText(row.DVTT);
  const tenDonVi = (unitNameMap && unitNameMap.get(dvtt)) || psText(row.TEN_DONVI) || dvtt;
  const phong = psText(row.TEN_PHONG_BENH);
  const isInpatient = Number(row.TRANG_THAI) === 7 ||
    psNorm(row.TRANGTHAI).includes("nhap vien") ||
    Boolean(inpatientRow && psText(inpatientRow.KHOA_DIEUTRI));
  const loaiKham = isInpatient ? "Nội trú" : "Ngoại trú";
  const khoa = (inpatientRow && psText(inpatientRow.KHOA_DIEUTRI)) ||
    psInferOutpatientDept(phong);
  const ngayTiepNhan = psText(row.NGAYGIOTIEPNHAN) || psText(row.NGAYTIEPNHAN) ||
    (inpatientRow && psText(inpatientRow.NGAYVAO)) || "";
  const trangThai = isInpatient && inpatientRow && psText(inpatientRow.TRANGTHAI)
    ? psText(inpatientRow.TRANGTHAI)
    : (psText(row.TRANGTHAI) || (isInpatient ? "Nhập viện" : ""));
  const trangThaiThanhToan = psText(row.TRANG_THAI_THANHTOAN_BN_CHU);
  const dangKham = psIsActiveVisit(row) || psIsActiveInpatient(inpatientRow);
  return {
    loaiKham,
    maBenhNhan: psText(row.MA_BENH_NHAN),
    tenBenhNhan: psText(row.TEN_BENH_NHAN).toUpperCase(),
    ngaySinh: psText(row.NGAY_SINH),
    soTheBhyt: psText(row.SO_THE_BHYT).toUpperCase(),
    soCccd: psText(row.CMT_BENHNHAN),
    ngayTiepNhan,
    ngayRa: inpatientRow ? psText(inpatientRow.NGAYRA) : "",
    sortTime: Number(row.THOI_GIAN_TIEP_NHAN) || psParseVnDateTime(ngayTiepNhan),
    phong: phong || (isInpatient ? "Nội trú" : "—"),
    khoa: khoa || "—",
    maDonVi: dvtt,
    tenDonVi,
    trangThai,
    dangKham,
    idTiepNhan: psText(row.ID_TIEPNHAN),
    soVaoVien: psText(row.SOVAOVIEN),
    soBenhAn: inpatientRow ? psText(inpatientRow.SOBENHAN) : "",
  };
}

function psFormatResultFromInpatient(row, dvtt, loaiKham, unitNameMap, fallbackUnitName) {
  const tenDonVi = (unitNameMap && unitNameMap.get(dvtt)) || fallbackUnitName || dvtt;
  const ngayVao = psText(row.NGAYVAO);
  const ngayRa = psText(row.NGAYRA);
  const tt = psText(row.TRANGTHAI) || (ngayRa ? "Xuất viện" : "Đang điều trị");
  const dangKham = psIsActiveInpatient(row);
  return {
    loaiKham, // "Nội trú" | "BA Ngoại trú"
    maBenhNhan: psText(row.MABENHNHAN),
    tenBenhNhan: psText(row.TEN_BENH_NHAN).toUpperCase(),
    ngaySinh: psText(row.NGAY_SINH),
    soTheBhyt: psText(row.SOBAOHIEMYTE).toUpperCase(),
    soCccd: "",
    ngayTiepNhan: ngayVao,
    ngayRa,
    sortTime: psParseVnDateTime(ngayVao),
    phong: loaiKham === "BA Ngoại trú" ? "BA Ngoại trú" : "Nội trú",
    khoa: psText(row.KHOA_DIEUTRI) || "—",
    maDonVi: dvtt,
    tenDonVi,
    trangThai: tt,
    dangKham,
    idTiepNhan: psText(row.SOBENHAN) || (loaiKham + "_" + ngayVao),
    soBenhAn: psText(row.SOBENHAN),
  };
}

// Gọi hienthithongtinbenhnhannoitru_theongay theo loaibc:
// loaibc = "0" -> Nội trú, loaibc = "1" -> BA Ngoại trú (BANT), "-1" -> cả hai.
// Tự chia lát <= 30 ngày nếu khoảng tìm dài (VD 90 ngày).
async function psFetchInpatientByType(fetchFn, origin, dvtt, filterText, fromDate, toDate, loaibc, timeoutMs) {
  const chunks = psSplitDateRange(fromDate, toDate, 30);
  const all = [];
  for (const ch of chunks) {
    const arr = [dvtt, filterText || "", "", "1", ch.fromDate, ch.toDate, String(loaibc)];
    const url = origin + PS_INPATIENT_PATH + "?url=" + psConvertArray(arr) +
      "&rows=500&page=1&_search=false";
    const data = await psFetchJson(fetchFn, url, timeoutMs);
    const rows = psRowsOf(data);
    for (const r of rows) all.push(r);
  }
  return all;
}

async function psFetchReceptionForUnit(fetchFn, origin, dvtt, fromDate, toDate, timeoutMs) {
  const chunks = psSplitDateRange(fromDate, toDate);
  const all = [];
  for (const ch of chunks) {
    const url = origin + PS_RECEPTION_PATH +
      "?tt=8&dvtt=" + encodeURIComponent(dvtt) +
      "&tungay=" + encodeURIComponent(ch.fromDate) +
      "&denngay=" + encodeURIComponent(ch.toDate) +
      "&_search=false&rows=100000&page=1&sidx=&sord=asc";
    const data = await psFetchJson(fetchFn, url, timeoutMs);
    const rows = psRowsOf(data);
    for (const r of rows) all.push(r);
  }
  return all;
}

async function psEnrichVisitsByPatientIds(options) {
  const fetchFn = options.fetchFn;
  const origin = options.origin || "";
  const patientIds = Array.from(new Set((options.patientIds || []).map(psText).filter(Boolean)));
  const fromDate = options.fromDate;
  const toDate = options.toDate;
  const currentUnit = psText(options.currentUnit);
  const targetUnit = psText(options.targetUnit);
  const onlyOtherUnits = Boolean(options.onlyOtherUnits) && !targetUnit;
  const unitNameMap = options.unitNameMap || new Map();
  const timeoutMs = options.timeoutMs;
  const onProgress = typeof options.onProgress === "function" ? options.onProgress : () => {};
  const isStopped = typeof options.isStopped === "function" ? options.isStopped : () => false;

  // Bước 1: danhsachlichsukham lấy tất cả đơn vị (Ngoại trú + BANT + Nội trú)
  const visitsByUnit = new Map();
  const idSet = new Set(patientIds);
  let doneHist = 0;
  const batchSize = 5;
  for (let i = 0; i < patientIds.length; i += batchSize) {
    if (isStopped()) break;
    const chunk = patientIds.slice(i, i + batchSize);
    const lists = await Promise.all(chunk.map((mabn) => {
      const url = origin + PS_HISTORY_PATH +
        "?mabenhnhan=" + encodeURIComponent(mabn) +
        "&tungay=" + encodeURIComponent(fromDate) +
        "&denngay=" + encodeURIComponent(toDate);
      return psFetchJson(fetchFn, url, timeoutMs);
    }));
    for (const data of lists) {
      doneHist++;
      for (const h of psRowsOf(data)) {
        const dvtt = psText(h.DVTT);
        if (!dvtt) continue;
        if (targetUnit && dvtt !== targetUnit) continue;
        if (onlyOtherUnits && currentUnit && dvtt === currentUnit) continue;
        if (!visitsByUnit.has(dvtt)) {
          visitsByUnit.set(dvtt, {
            tenDonVi: psText(h.TEN_DONVI) || unitNameMap.get(dvtt) || dvtt,
            patientIds: new Set(),
            historyRows: [],
          });
        }
        const entry = visitsByUnit.get(dvtt);
        const mabn = psText(h.MA_BENH_NHAN);
        if (mabn) entry.patientIds.add(mabn);
        entry.historyRows.push(h);
      }
    }
    onProgress({
      phase: "history",
      done: doneHist,
      total: patientIds.length,
      unitsFound: visitsByUnit.size,
    });
  }

  // Bước 2: tại từng DVTT, tải song song cả 3 nguồn:
  // (1) Ngoại trú (dstn_theongay)
  // (2) Nội trú (hienthithongtinbenhnhannoitru_theongay loaibc=0)
  // (3) BA Ngoại trú / BANT (hienthithongtinbenhnhannoitru_theongay loaibc=1)
  const dvtts = Array.from(visitsByUnit.keys());
  const results = [];
  const seenKeys = new Set();
  let doneUnits = 0;

  for (const dvtt of dvtts) {
    if (isStopped()) break;
    const entry = visitsByUnit.get(dvtt);
    const unitPatientIds = Array.from(entry.patientIds);
    const filterKey = unitPatientIds.length === 1 ? unitPatientIds[0] : "";
    // Trích đúng từng ngày khám từ danhsachlichsukham để gọi dstn_theongay
    // theo đúng ngày (tránh giới hạn > 31 ngày của HIS và lấy đủ TRANGTHAI/PHONG).
    const exactDays = Array.from(new Set(
      entry.historyRows
        .map((h) => psVnDateToIso(h.THOI_GIAN_TIEP_NHAN || h.NGAY_GIO_KHAM))
        .filter(Boolean)
    ));
    const recPromise = exactDays.length
      ? Promise.all(exactDays.map((isoDay) =>
          psFetchReceptionForUnit(fetchFn, origin, dvtt, isoDay, isoDay, timeoutMs)))
          .then((lists) => lists.flat())
      : psFetchReceptionForUnit(fetchFn, origin, dvtt, fromDate, toDate, timeoutMs);

    const [recRows, noitruRows, bantRows] = await Promise.all([
      recPromise,
      psFetchInpatientByType(fetchFn, origin, dvtt, filterKey, fromDate, toDate, "0", timeoutMs),
      psFetchInpatientByType(fetchFn, origin, dvtt, filterKey, fromDate, toDate, "1", timeoutMs),
    ]);

    const matchedNoitru = noitruRows.filter((r) => idSet.has(psText(r.MABENHNHAN)));
    const matchedBant = bantRows.filter((r) => idSet.has(psText(r.MABENHNHAN)));
    const matchedRec = recRows.filter((r) => idSet.has(psText(r.MA_BENH_NHAN)));

    // 2a. Ghi nhận các đợt Nội trú (ưu tiên hiển thị rõ Khoa điều trị)
    const noitruByBnDate = new Map();
    for (const r of matchedNoitru) {
      const item = psFormatResultFromInpatient(r, dvtt, "Nội trú", unitNameMap, entry.tenDonVi);
      const key = dvtt + "|NOITRU|" + item.maBenhNhan + "|" + (item.soBenhAn || item.ngayTiepNhan);
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);
      results.push(item);
      const dayKey = item.maBenhNhan + "|" + item.ngayTiepNhan.slice(0, 10);
      noitruByBnDate.set(dayKey, item);
    }

    // 2b. Ghi nhận các đợt BA Ngoại trú (BANT)
    for (const r of matchedBant) {
      const item = psFormatResultFromInpatient(r, dvtt, "BA Ngoại trú", unitNameMap, entry.tenDonVi);
      const key = dvtt + "|BANT|" + item.maBenhNhan + "|" + (item.soBenhAn || item.ngayTiepNhan);
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);
      results.push(item);
    }

    // 2c. Ghi nhận các đợt Ngoại trú (nếu đã nhập viện và trùng ngày với Nội trú ở trên thì gộp tên phòng cấp cứu vào bản ghi Nội trú)
    for (const r of matchedRec) {
      const mabn = psText(r.MA_BENH_NHAN);
      const dayKey = mabn + "|" + (psText(r.NGAYTIEPNHAN) || psText(r.NGAYGIOTIEPNHAN)).slice(0, 10);
      const isInpRec = Number(r.TRANG_THAI) === 7 || psNorm(r.TRANGTHAI).includes("nhap vien");
      const linkedNoitru = noitruByBnDate.get(dayKey);
      if (isInpRec && linkedNoitru) {
        if (psText(r.TEN_PHONG_BENH)) linkedNoitru.phong = psText(r.TEN_PHONG_BENH);
        if (psText(r.CMT_BENHNHAN) && !linkedNoitru.soCccd) linkedNoitru.soCccd = psText(r.CMT_BENHNHAN);
        continue;
      }
      const key = dvtt + "|NGOAITRU|" + psText(r.ID_TIEPNHAN) + "|" + mabn;
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);
      const item = psFormatResultFromReception(r, unitNameMap, null);
      if (!item.tenDonVi || item.tenDonVi === dvtt) item.tenDonVi = entry.tenDonVi;
      const histMatch = entry.historyRows.find((h) =>
        psText(h.ID_TIEPNHAN) === psText(r.ID_TIEPNHAN) && psText(h.NGAY_GIO_KHAM)
      );
      if (!item.dangKham && !item.ngayRa && histMatch && psText(histMatch.NGAY_GIO_KHAM)) {
        item.ngayRa = psText(histMatch.NGAY_GIO_KHAM);
      }
      results.push(item);
    }

    // 2d. Fallback nếu cả 3 nguồn trên đều trống nhưng danhsachlichsukham có bản ghi
    if (!matchedRec.length && !matchedNoitru.length && !matchedBant.length) {
      for (const h of entry.historyRows) {
        const key = dvtt + "|LSK|" + psText(h.ID_TIEPNHAN) + "|" + psText(h.MA_BENH_NHAN);
        if (seenKeys.has(key)) continue;
        seenKeys.add(key);
        const isBant = Number(h.BANT) > 0;
        const hasExam = Boolean(psText(h.NGAY_GIO_KHAM) || psText(h.BS_KHAMBENH));
        const hasPaid = Boolean(psText(h.SOPHIEUTHANHTOAN));
        const fallbackStatus = !hasExam
          ? "Chờ khám / Đang khám"
          : (hasPaid ? "Đã khám (Đã thanh toán)" : "Đã khám (Chưa thanh toán)");
        results.push({
          loaiKham: isBant ? "BA Ngoại trú" : "Ngoại trú",
          maBenhNhan: psText(h.MA_BENH_NHAN),
          tenBenhNhan: psText(options.patientNameHint || "").toUpperCase(),
          ngaySinh: "",
          soTheBhyt: psText(options.bhytHint || "").toUpperCase(),
          soCccd: "",
          ngayTiepNhan: psText(h.THOI_GIAN_TIEP_NHAN) || psText(h.NGAY_GIO_KHAM),
          sortTime: Number(h.THOI_GIAN_TN) || 0,
          phong: isBant ? "BA Ngoại trú" : "—",
          khoa: "Khoa Khám bệnh",
          maDonVi: dvtt,
          tenDonVi: entry.tenDonVi,
          trangThai: fallbackStatus,
          trangThaiThanhToan: hasPaid ? "Đã thanh toán" : "Chưa thanh toán",
          dangKham: !hasExam || !hasPaid,
          idTiepNhan: psText(h.ID_TIEPNHAN),
          soBenhAn: "",
        });
      }
    }

    doneUnits++;
    onProgress({
      phase: "units",
      done: doneUnits,
      total: dvtts.length,
      found: results.length,
    });
  }
  return results;
}

async function psEnrichOutpatientDischargeTime(fetchFn, origin, results, timeoutMs) {
  const targets = (results || []).filter((r) =>
    r && !r.dangKham && !psText(r.ngayRa) && psText(r.soVaoVien) && psText(r.maDonVi)
  );
  if (!targets.length) return results;
  const batchSize = 5;
  for (let i = 0; i < targets.length; i += batchSize) {
    const chunk = targets.slice(i, i + batchSize);
    await Promise.all(chunk.map(async (item) => {
      try {
        const url = origin + PS_OUTPATIENT_DETAIL_PATH +
          "?dvtt=" + encodeURIComponent(item.maDonVi) +
          "&sophieu=&sovaovien=" + encodeURIComponent(item.soVaoVien);
        const detail = await psFetchJson(fetchFn, url, timeoutMs);
        if (!detail || typeof detail !== "object") return;
        const gioRa = psText(detail.GIO_HOANTATKHAMBENH) ||
          psText(detail.GIOTHANHTOAN) ||
          psText(detail.GIO_KHAMBENH);
        if (gioRa) {
          const datePart = psText(item.ngayTiepNhan).split(/\s+/)[0] || "";
          item.ngayRa = datePart ? (datePart + " " + gioRa) : gioRa;
        }
      } catch (_) {}
    }));
  }
  return results;
}

function psSortResults(results) {
  return (results || []).slice().sort((a, b) => {
    if (a.dangKham !== b.dangKham) return a.dangKham ? -1 : 1;
    if (a.sortTime !== b.sortTime) return b.sortTime - a.sortTime;
    return String(b.ngayTiepNhan || "").localeCompare(String(a.ngayTiepNhan || ""));
  });
}

async function searchPatientAcrossUnits(options) {
  const fetchFn = options.fetchFn;
  const origin = options.origin || "";
  const query = psText(options.query);
  if (!query) throw new Error("Vui lòng nhập Họ tên, Số CCCD (12 số) hoặc Thẻ BHYT (15/17 ký tự).");
  const rawType = psText(options.searchType);
  const detected = detectPatientSearchType(query);
  const searchType = (!rawType || rawType === "auto") ? (detected.type || "name") : rawType;
  const range = options.fromDate && options.toDate
    ? { fromDate: options.fromDate, toDate: options.toDate }
    : psDateRangeFromDays(options.days != null ? options.days : 7, options.now);
  const currentUnit = psText(options.currentUnit);
  const targetUnit = psText(options.targetUnit);
  const onlyOtherUnits = Boolean(options.onlyOtherUnits) && !targetUnit;
  const allUnits = (options.units || []).filter((u) => psText(u && u.ma) && psText(u.ma) !== "1");
  const unitNameMap = psBuildUnitNameMap(allUnits);
  const units = targetUnit
    ? [allUnits.find((u) => psText(u.ma) === targetUnit) || { ma: targetUnit, ten: unitNameMap.get(targetUnit) || targetUnit }]
    : allUnits;
  const timeoutMs = options.timeoutMs;
  const onProgress = typeof options.onProgress === "function" ? options.onProgress : () => {};
  const isStopped = typeof options.isStopped === "function" ? options.isStopped : () => false;

  if (searchType === "bhyt") {
    const bhytClean = query.replace(/\s+/g, "").toUpperCase();
    onProgress({ phase: "lookup", message: "Đang tìm BN (Ngoại trú + BANT + Nội trú) theo thẻ BHYT " + bhytClean + "…" });
    const data = await psFetchJson(
      fetchFn,
      origin + PS_BHYT_PATH + "?bhyt=" + encodeURIComponent(bhytClean) + "&mabn=0",
      timeoutMs
    );
    const patients = psRowsOf(data);
    let raw = [];
    if (patients.length) {
      const ids = patients.map((p) => psText(p.MA_BENH_NHAN)).filter(Boolean);
      raw = await psEnrichVisitsByPatientIds({
        fetchFn, origin, patientIds: ids,
        patientNameHint: psText(patients[0].TEN_BENH_NHAN),
        bhytHint: bhytClean,
        fromDate: range.fromDate, toDate: range.toDate,
        currentUnit, targetUnit, onlyOtherUnits, unitNameMap, timeoutMs, onProgress, isStopped,
      });
    }
    // Dự phòng: nếu tra nhanh không ra lượt khám nào, quét trực tiếp toàn bộ 118 đơn vị
    // cả Ngoại trú + Nội trú + BANT khớp mã thẻ BHYT (bắt cả thẻ mới / trùng mã BN).
    if (!raw.length && !isStopped()) {
      const scanUnits = units.filter((u) => {
        const ma = psText(u.ma);
        if (!ma || ma === "1") return false;
        if (onlyOtherUnits && currentUnit && ma === currentUnit) return false;
        return true;
      });
      const seenKeys = new Set();
      const batchSize = 8;
      let done = 0;
      const bhytMatch = (v) => {
        const c = psText(v).replace(/\s+/g, "").toUpperCase();
        return c && c === bhytClean;
      };
      for (let i = 0; i < scanUnits.length; i += batchSize) {
        if (isStopped()) break;
        const batch = scanUnits.slice(i, i + batchSize);
        const batchData = await Promise.all(batch.map(async (u) => {
          const dvtt = psText(u.ma);
          const [recRows, noitruRows, bantRows] = await Promise.all([
            psFetchReceptionForUnit(fetchFn, origin, dvtt, range.fromDate, range.toDate, timeoutMs),
            psFetchInpatientByType(fetchFn, origin, dvtt, bhytClean, range.fromDate, range.toDate, "0", timeoutMs),
            psFetchInpatientByType(fetchFn, origin, dvtt, bhytClean, range.fromDate, range.toDate, "1", timeoutMs),
          ]);
          return { unit: u, dvtt, recRows, noitruRows, bantRows };
        }));
        for (const { unit, dvtt, recRows, noitruRows, bantRows } of batchData) {
          done++;
          const noitruByBnDate = new Map();
          for (const r of noitruRows) {
            if (!bhytMatch(r.SOBAOHIEMYTE)) continue;
            const item = psFormatResultFromInpatient(r, dvtt, "Nội trú", unitNameMap, psText(unit.ten));
            const key = dvtt + "|NOITRU|" + item.maBenhNhan + "|" + (item.soBenhAn || item.ngayTiepNhan);
            if (seenKeys.has(key)) continue;
            seenKeys.add(key);
            raw.push(item);
            noitruByBnDate.set(item.maBenhNhan + "|" + item.ngayTiepNhan.slice(0, 10), item);
          }
          for (const r of bantRows) {
            if (!bhytMatch(r.SOBAOHIEMYTE)) continue;
            const item = psFormatResultFromInpatient(r, dvtt, "BA Ngoại trú", unitNameMap, psText(unit.ten));
            const key = dvtt + "|BANT|" + item.maBenhNhan + "|" + (item.soBenhAn || item.ngayTiepNhan);
            if (seenKeys.has(key)) continue;
            seenKeys.add(key);
            raw.push(item);
          }
          for (const r of recRows) {
            if (!bhytMatch(r.SO_THE_BHYT)) continue;
            const mabn = psText(r.MA_BENH_NHAN);
            const dayKey = mabn + "|" + (psText(r.NGAYTIEPNHAN) || psText(r.NGAYGIOTIEPNHAN)).slice(0, 10);
            const isInpRec = Number(r.TRANG_THAI) === 7 || psNorm(r.TRANGTHAI).includes("nhap vien");
            const linkedNoitru = noitruByBnDate.get(dayKey);
            if (isInpRec && linkedNoitru) {
              if (psText(r.TEN_PHONG_BENH)) linkedNoitru.phong = psText(r.TEN_PHONG_BENH);
              continue;
            }
            const key = dvtt + "|NGOAITRU|" + psText(r.ID_TIEPNHAN) + "|" + mabn;
            if (seenKeys.has(key)) continue;
            seenKeys.add(key);
            const item = psFormatResultFromReception(r, unitNameMap, null);
            if (!item.tenDonVi || item.tenDonVi === dvtt) item.tenDonVi = psText(unit.ten);
            raw.push(item);
          }
        }
        onProgress({ phase: "scan", done, total: scanUnits.length, found: raw.length });
      }
    }
    await psEnrichOutpatientDischargeTime(fetchFn, origin, raw, timeoutMs);
    return { results: psSortResults(raw), searchedPatients: patients.length, stopped: isStopped(), note: "" };
  }

  if (searchType === "name") {
    const targetName = psNorm(query);
    if (!targetName) throw new Error("Vui lòng nhập họ tên bệnh nhân cần tìm.");
    const scanUnits = units.filter((u) => {
      const ma = psText(u.ma);
      if (!ma || ma === "1") return false;
      if (onlyOtherUnits && currentUnit && ma === currentUnit) return false;
      return true;
    });
    if (!scanUnits.length) {
      throw new Error("Chưa có danh sách đơn vị để quét theo họ tên.");
    }
    // Khớp chính xác tuyệt đối họ tên (không phân biệt hoa/thường và dấu)
    const nameMatches = (fullName) => psNorm(fullName) === targetName;
    const results = [];
    const seenKeys = new Set();
    const batchSize = 8;
    let done = 0;
    for (let i = 0; i < scanUnits.length; i += batchSize) {
      if (isStopped()) break;
      const batch = scanUnits.slice(i, i + batchSize);
      const batchData = await Promise.all(batch.map(async (u) => {
        const dvtt = psText(u.ma);
        const [recRows, noitruRows, bantRows] = await Promise.all([
          psFetchReceptionForUnit(fetchFn, origin, dvtt, range.fromDate, range.toDate, timeoutMs),
          psFetchInpatientByType(fetchFn, origin, dvtt, "", range.fromDate, range.toDate, "0", timeoutMs),
          psFetchInpatientByType(fetchFn, origin, dvtt, "", range.fromDate, range.toDate, "1", timeoutMs),
        ]);
        return { unit: u, dvtt, recRows, noitruRows, bantRows };
      }));
      for (const { unit, dvtt, recRows, noitruRows, bantRows } of batchData) {
        done++;
        const noitruByBnDate = new Map();
        for (const r of noitruRows) {
          if (!nameMatches(r.TEN_BENH_NHAN)) continue;
          const item = psFormatResultFromInpatient(r, dvtt, "Nội trú", unitNameMap, psText(unit.ten));
          const key = dvtt + "|NOITRU|" + item.maBenhNhan + "|" + (item.soBenhAn || item.ngayTiepNhan);
          if (seenKeys.has(key)) continue;
          seenKeys.add(key);
          results.push(item);
          noitruByBnDate.set(item.maBenhNhan + "|" + item.ngayTiepNhan.slice(0, 10), item);
        }
        for (const r of bantRows) {
          if (!nameMatches(r.TEN_BENH_NHAN)) continue;
          const item = psFormatResultFromInpatient(r, dvtt, "BA Ngoại trú", unitNameMap, psText(unit.ten));
          const key = dvtt + "|BANT|" + item.maBenhNhan + "|" + (item.soBenhAn || item.ngayTiepNhan);
          if (seenKeys.has(key)) continue;
          seenKeys.add(key);
          results.push(item);
        }
        for (const r of recRows) {
          if (!nameMatches(r.TEN_BENH_NHAN)) continue;
          const mabn = psText(r.MA_BENH_NHAN);
          const dayKey = mabn + "|" + (psText(r.NGAYTIEPNHAN) || psText(r.NGAYGIOTIEPNHAN)).slice(0, 10);
          const isInpRec = Number(r.TRANG_THAI) === 7 || psNorm(r.TRANGTHAI).includes("nhap vien");
          const linkedNoitru = noitruByBnDate.get(dayKey);
          if (isInpRec && linkedNoitru) {
            if (psText(r.TEN_PHONG_BENH)) linkedNoitru.phong = psText(r.TEN_PHONG_BENH);
            if (psText(r.CMT_BENHNHAN) && !linkedNoitru.soCccd) linkedNoitru.soCccd = psText(r.CMT_BENHNHAN);
            continue;
          }
          const key = dvtt + "|NGOAITRU|" + psText(r.ID_TIEPNHAN) + "|" + mabn;
          if (seenKeys.has(key)) continue;
          seenKeys.add(key);
          const item = psFormatResultFromReception(r, unitNameMap, null);
          if (!item.tenDonVi || item.tenDonVi === dvtt) item.tenDonVi = psText(unit.ten);
          results.push(item);
        }
      }
      onProgress({
        phase: "scan",
        done,
        total: scanUnits.length,
        found: results.length,
      });
    }
    await psEnrichOutpatientDischargeTime(fetchFn, origin, results, timeoutMs);
    return {
      results: psSortResults(results),
      searchedUnits: done,
      totalUnits: scanUnits.length,
      stopped: isStopped(),
      note: "",
    };
  }

  // searchType === "cccd": quét song song dstn_theongay để tìm MA_BENH_NHAN khớp CCCD,
  // sau đó tự động tra thêm đầy đủ Nội trú + BA Ngoại trú (BANT) cho các mã BN tìm được!
  const targetDigits = psDigits(query);
  if (targetDigits.length < 6) {
    throw new Error("Số CCCD cần nhập ít nhất 6 chữ số.");
  }
  const scanUnits = units.filter((u) => {
    const ma = psText(u.ma);
    if (!ma || ma === "1") return false;
    if (onlyOtherUnits && currentUnit && ma === currentUnit) return false;
    return true;
  });
  if (!scanUnits.length) {
    throw new Error("Chưa có danh sách đơn vị để quét theo CCCD.");
  }
  const foundPatientIds = new Set();
  const cccdResults = [];
  const seenKeys = new Set();
  const batchSize = 8;
  let done = 0;
  for (let i = 0; i < scanUnits.length; i += batchSize) {
    if (isStopped()) break;
    const batch = scanUnits.slice(i, i + batchSize);
    const batchRows = await Promise.all(batch.map(async (u) => {
      const rows = await psFetchReceptionForUnit(
        fetchFn, origin, psText(u.ma), range.fromDate, range.toDate, timeoutMs);
      return { unit: u, rows };
    }));
    for (const { unit, rows } of batchRows) {
      done++;
      const matched = rows.filter((r) => {
        const c = psDigits(r.CMT_BENHNHAN);
        return c && c === targetDigits;
      });
      for (const r of matched) {
        const dvtt = psText(r.DVTT) || psText(unit.ma);
        const mabn = psText(r.MA_BENH_NHAN);
        if (mabn) foundPatientIds.add(mabn);
        const key = dvtt + "|NGOAITRU|" + psText(r.ID_TIEPNHAN) + "|" + mabn;
        if (seenKeys.has(key)) continue;
        seenKeys.add(key);
        const item = psFormatResultFromReception(r, unitNameMap, null);
        if (!item.tenDonVi || item.tenDonVi === dvtt) item.tenDonVi = psText(unit.ten);
        cccdResults.push(item);
      }
    }
    onProgress({
      phase: "scan",
      done,
      total: scanUnits.length,
      found: cccdResults.length,
    });
  }
  // Nếu tìm thấy mã BN từ CCCD, tra bổ sung đầy đủ cả Nội trú + BANT + Ngoại trú trên toàn hệ thống
  let finalResults = cccdResults;
  if (foundPatientIds.size && !isStopped()) {
    const enriched = await psEnrichVisitsByPatientIds({
      fetchFn, origin, patientIds: Array.from(foundPatientIds),
      fromDate: range.fromDate, toDate: range.toDate,
      currentUnit, targetUnit, onlyOtherUnits, unitNameMap, timeoutMs, onProgress, isStopped,
    });
    if (enriched.length) finalResults = enriched;
  }
  await psEnrichOutpatientDischargeTime(fetchFn, origin, finalResults, timeoutMs);
  return {
    results: psSortResults(finalResults),
    searchedUnits: done,
    totalUnits: scanUnits.length,
    stopped: isStopped(),
    note: "",
  };
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    PS_BHYT_PATH, PS_NAME_PATH, PS_HISTORY_PATH, PS_RECEPTION_PATH, PS_INPATIENT_PATH,
    detectPatientSearchType, psSplitDateRange, psFormatIsoDate, psDateRangeFromDays,
    psInferOutpatientDept, psIsActiveVisit, psIsActiveInpatient,
    psFormatResultFromReception, psFormatResultFromInpatient, psSortResults,
    searchPatientAcrossUnits,
  };
}
Object.assign(globalThis, {
  PS_BHYT_PATH, PS_NAME_PATH, PS_HISTORY_PATH, PS_RECEPTION_PATH, PS_INPATIENT_PATH,
  detectPatientSearchType, psSplitDateRange, psFormatIsoDate, psDateRangeFromDays,
  psInferOutpatientDept, psIsActiveVisit, psIsActiveInpatient,
  psFormatResultFromReception, psFormatResultFromInpatient, psSortResults,
  searchPatientAcrossUnits,
});
__hisL3Modules.patientSearch = __hisL3ModuleVersion;
})();
