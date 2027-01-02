// Quản lý Thông báo toàn tỉnh (118 đơn vị) cho His L3 - VDH Tool.
// API xác minh trực tiếp từ /web_his/dmthongbao:
// - GET  /web_his/danhsachthongbao?dvtt=<dvtt>&rows=100&page=1&_search=false
// - GET  /web_his/themthongbao?url=<convertArray([ngayBD, ngayKT, noiDung, dvtt, nguoiTao, tbLeTet, toanTinh, "0"])>
// - GET  /web_his/suathongbao?url=<convertArray([id, ngayBD, ngayKT, noiDung, dvtt, nguoiTao, tbLeTet, toanTinh, "0"])>
// - POST /web_his/thongbao_select (body: dvtt=<dvtt>) -> chuỗi thông báo đang chạy thực tế trên HIS.
;(function () {
"use strict";
const __hisL3ModuleVersion = "0.82.0";
const __hisL3Modules = globalThis.__hisL3VdhToolModules ||
  (globalThis.__hisL3VdhToolModules = {});
if (__hisL3Modules.notice === __hisL3ModuleVersion) return;

const NOTICE_LIST_PATH = "/web_his/danhsachthongbao";
const NOTICE_ADD_PATH = "/web_his/themthongbao";
const NOTICE_UPDATE_PATH = "/web_his/suathongbao";
const NOTICE_ACTIVE_PATH = "/web_his/thongbao_select";
const NOTICE_DEFAULT_UNIT = "74066";
const NOTICE_TIMEOUT_MS = 15000;

const ntText = (v) => String(v === null || v === undefined ? "" : v).trim();

function ntConvertArray(arr) {
  return encodeURIComponent(
    (arr || []).map((v) => String(v == null ? "" : v)
      .replace(/```/g, "").replace(/&/g, "+")).join("```")
  );
}

function ntFormatIso(date) {
  const d = date instanceof Date ? date : new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return y + "-" + m + "-" + day;
}

function ntYesterdayIso(now) {
  const d = now instanceof Date ? new Date(now.getTime()) : new Date();
  d.setDate(d.getDate() - 1);
  return ntFormatIso(d);
}

function ntVnToIso(str) {
  const s = ntText(str);
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (!m) return "";
  return m[3] + "-" + m[2].padStart(2, "0") + "-" + m[1].padStart(2, "0");
}

function ntIsActiveNotice(row, now) {
  if (!row) return false;
  const todayIso = ntFormatIso(now);
  const startIso = ntVnToIso(row.NGAYGIO_BATDAU);
  const endIso = ntVnToIso(row.NGAYGIO_KETTHUC);
  if (startIso && startIso > todayIso) return false;
  if (endIso && endIso < todayIso) return false;
  return true;
}

async function ntFetchText(fetchFn, url, opts, timeoutMs) {
  const limit = Number(timeoutMs) > 0 ? Number(timeoutMs) : NOTICE_TIMEOUT_MS;
  let timer;
  try {
    const resp = await Promise.race([
      Promise.resolve().then(() => fetchFn(url, Object.assign({ credentials: "include" }, opts || {}))),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error("timeout")), limit);
      }),
    ]);
    if (!resp || resp.ok === false || (resp.status && resp.status >= 400)) {
      throw new Error("HTTP " + (resp ? resp.status : "?"));
    }
    return typeof resp.text === "function" ? await resp.text() : ntText(resp.text);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function ntFetchJsonSafe(fetchFn, url, timeoutMs) {
  try {
    const text = await ntFetchText(fetchFn, url, null, timeoutMs);
    if (!ntText(text)) return [];
    const data = JSON.parse(text);
    return Array.isArray(data) ? data : (data && Array.isArray(data.rows) ? data.rows : []);
  } catch (_) {
    return [];
  }
}

function noticeAddUrl(origin, opts) {
  const arr = [
    ntVnToIso(opts.fromDate),
    ntVnToIso(opts.toDate),
    ntText(opts.content),
    ntText(opts.dvtt) || NOTICE_DEFAULT_UNIT,
    ntText(opts.author) || "Admin HIS",
    opts.tbLeTet ? "1" : "0",
    opts.toanTinh === false ? "0" : "1",
    "0",
  ];
  return (origin || "") + NOTICE_ADD_PATH + "?url=" + ntConvertArray(arr);
}

function noticeUpdateUrl(origin, opts) {
  const arr = [
    ntText(opts.id),
    ntVnToIso(opts.fromDate),
    ntVnToIso(opts.toDate),
    ntText(opts.content),
    ntText(opts.dvtt),
    ntText(opts.author) || "Admin HIS",
    opts.tbLeTet ? "1" : "0",
    opts.toanTinh ? "1" : "0",
    "0",
  ];
  return (origin || "") + NOTICE_UPDATE_PATH + "?url=" + ntConvertArray(arr);
}

// Quét song song tất cả các đơn vị để tìm mọi thông báo đang hiệu lực toàn tỉnh
// (và cả thông báo nội bộ còn hạn ở đơn vị đích).
async function scanActiveNoticesAcrossUnits(options) {
  const fetchFn = options.fetchFn;
  const origin = options.origin || "";
  const targetUnit = ntText(options.targetUnit) || NOTICE_DEFAULT_UNIT;
  const units = (options.units || []).filter((u) => ntText(u && u.ma) && ntText(u.ma) !== "1");
  const now = options.now instanceof Date ? options.now : new Date();
  const timeoutMs = options.timeoutMs;
  const onProgress = typeof options.onProgress === "function" ? options.onProgress : () => {};
  const isStopped = typeof options.isStopped === "function" ? options.isStopped : () => false;

  const activeNotices = [];
  const batchSize = 15;
  let done = 0;
  for (let i = 0; i < units.length; i += batchSize) {
    if (isStopped()) break;
    const batch = units.slice(i, i + batchSize);
    const lists = await Promise.all(batch.map(async (u) => {
      const ma = ntText(u.ma);
      const url = origin + NOTICE_LIST_PATH + "?dvtt=" + encodeURIComponent(ma) +
        "&rows=100&page=1&_search=false";
      const rows = await ntFetchJsonSafe(fetchFn, url, timeoutMs);
      return { unit: u, ma, rows };
    }));
    for (const { unit, ma, rows } of lists) {
      done++;
      for (const row of rows) {
        const isGlobal = Number(row.TOANTINH) === 1;
        const isTarget = ma === targetUnit;
        if (!ntIsActiveNotice(row, now)) continue;
        if (!isGlobal && !isTarget) continue;
        activeNotices.push({
          id: ntText(row.ID),
          dvtt: ntText(row.DVTT) || ma,
          tenDonVi: ntText(unit.ten) || ma,
          content: ntText(row.NOIDUNG),
          author: ntText(row.NGUOITHONGBAO),
          fromDate: ntText(row.NGAYGIO_BATDAU),
          toDate: ntText(row.NGAYGIO_KETTHUC),
          fromIso: ntVnToIso(row.NGAYGIO_BATDAU),
          toIso: ntVnToIso(row.NGAYGIO_KETTHUC),
          tbLeTet: Number(row.TBNGAYLETET) === 1,
          toanTinh: isGlobal,
        });
      }
    }
    onProgress({ done, total: units.length, found: activeNotices.length });
  }
  return { activeNotices, scannedUnits: done, totalUnits: units.length };
}

// Vô hiệu lực 1 thông báo hiện hữu bằng cách đưa NGAYGIO_KETTHUC về ngày n-1
// (nếu NGAYGIO_BATDAU > n-1 thì đưa cả NGAYGIO_BATDAU về n-1) và đặt TOANTINH = 0.
async function expireNotice(options) {
  const fetchFn = options.fetchFn;
  const origin = options.origin || "";
  const notice = options.notice;
  const yesterday = ntYesterdayIso(options.now);
  const startIso = (notice.fromIso && notice.fromIso <= yesterday)
    ? notice.fromIso : yesterday;
  const url = noticeUpdateUrl(origin, {
    id: notice.id,
    fromDate: startIso,
    toDate: yesterday,
    content: notice.content,
    dvtt: notice.dvtt,
    author: notice.author || options.author || "Admin HIS",
    tbLeTet: false,
    toanTinh: false,
  });
  await ntFetchText(fetchFn, url, null, options.timeoutMs);
  return { id: notice.id, dvtt: notice.dvtt, expiredTo: yesterday };
}

async function fetchLiveNoticeBanner(fetchFn, origin, dvtt, timeoutMs) {
  try {
    const text = await ntFetchText(fetchFn, (origin || "") + NOTICE_ACTIVE_PATH, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8" },
      body: "dvtt=" + encodeURIComponent(ntText(dvtt) || NOTICE_DEFAULT_UNIT),
    }, timeoutMs);
    return ntText(text);
  } catch (_) {
    return "";
  }
}

// Quy trình đầy đủ:
// 1. Đọc danh sách thông báo hiện có tại đơn vị đích (74066) để tìm dòng có thể ghi đè (tránh sinh dòng rác).
// 2. Quét vô hiệu lực mọi TB đang chạy khác trên 118 đơn vị (đưa về ngày n-1, TOANTINH=0).
// 3. Nếu đơn vị đích đã có dòng -> ghi đè bằng suathongbao (TOANTINH=1); chưa có -> themthongbao.
// 4. Kiểm chứng lại banner thực tế bằng POST /web_his/thongbao_select.
async function publishGlobalNotice(options) {
  const fetchFn = options.fetchFn;
  const origin = options.origin || "";
  const dvtt = ntText(options.dvtt) || NOTICE_DEFAULT_UNIT;
  const content = ntText(options.content);
  const fromDate = ntVnToIso(options.fromDate);
  const toDate = ntVnToIso(options.toDate);
  if (!content) throw new Error("Vui lòng nhập nội dung thông báo.");
  if (!fromDate || !toDate) throw new Error("Vui lòng chọn đầy đủ Từ ngày và Đến ngày.");
  if (fromDate > toDate) throw new Error("Từ ngày không được lớn hơn Đến ngày.");

  const targetListUrl = origin + NOTICE_LIST_PATH + "?dvtt=" +
    encodeURIComponent(dvtt) + "&rows=100&page=1&_search=false";
  const targetRows = await ntFetchJsonSafe(fetchFn, targetListUrl, options.timeoutMs);
  const reusableRow = targetRows.length
    ? (targetRows.find((r) => Number(r.TOANTINH) === 1 && ntIsActiveNotice(r, options.now)) ||
       targetRows[targetRows.length - 1])
    : null;
  const reuseId = reusableRow ? ntText(reusableRow.ID) : "";

  const expired = [];
  const expireErrors = [];
  if (options.expireExisting !== false) {
    const existing = Array.isArray(options.existingNotices)
      ? options.existingNotices
      : (await scanActiveNoticesAcrossUnits(Object.assign({}, options, { targetUnit: dvtt }))).activeNotices;
    for (const n of existing) {
      if (reuseId && ntText(n.dvtt) === dvtt && ntText(n.id) === reuseId) continue;
      try {
        const res = await expireNotice({
          fetchFn, origin, notice: n, now: options.now,
          author: options.author, timeoutMs: options.timeoutMs,
        });
        expired.push(res);
      } catch (e) {
        expireErrors.push({ dvtt: n.dvtt, id: n.id, reason: e && e.message ? e.message : String(e) });
      }
    }
  }

  let mode = "created";
  if (reuseId) {
    const updUrl = noticeUpdateUrl(origin, {
      id: reuseId,
      fromDate, toDate, content, dvtt,
      author: options.author || "Admin HIS",
      tbLeTet: Boolean(options.tbLeTet),
      toanTinh: true,
    });
    await ntFetchText(fetchFn, updUrl, null, options.timeoutMs);
    mode = "updated";
  } else {
    const addUrl = noticeAddUrl(origin, {
      fromDate, toDate, content, dvtt,
      author: options.author || "Admin HIS",
      tbLeTet: Boolean(options.tbLeTet),
      toanTinh: true,
    });
    await ntFetchText(fetchFn, addUrl, null, options.timeoutMs);
  }
  const liveBanner = await fetchLiveNoticeBanner(fetchFn, origin, dvtt, options.timeoutMs);
  return { dvtt, fromDate, toDate, content, mode, noticeId: reuseId, expired, expireErrors, liveBanner };
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    NOTICE_LIST_PATH, NOTICE_ADD_PATH, NOTICE_UPDATE_PATH, NOTICE_ACTIVE_PATH,
    NOTICE_DEFAULT_UNIT, ntFormatIso, ntYesterdayIso, ntVnToIso, ntIsActiveNotice,
    noticeAddUrl, noticeUpdateUrl, scanActiveNoticesAcrossUnits,
    expireNotice, fetchLiveNoticeBanner, publishGlobalNotice,
  };
}
Object.assign(globalThis, {
  NOTICE_LIST_PATH, NOTICE_ADD_PATH, NOTICE_UPDATE_PATH, NOTICE_ACTIVE_PATH,
  NOTICE_DEFAULT_UNIT, ntFormatIso, ntYesterdayIso, ntVnToIso, ntIsActiveNotice,
  noticeAddUrl, noticeUpdateUrl, scanActiveNoticesAcrossUnits,
  expireNotice, fetchLiveNoticeBanner, publishGlobalNotice,
});
__hisL3Modules.notice = __hisL3ModuleVersion;
})();
