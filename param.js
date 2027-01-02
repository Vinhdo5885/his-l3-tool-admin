// His L3 - VDH Tool 0.79 — Tham số đơn vị (Thêm / Sửa hàng loạt & Rollback).
// API xác minh trực tiếp từ source HIS /web_his/cauhinhhoadondientu &
// /web_his/thietlapdonvi:
// - GET /web_his/thietlapdonvi -> <select id="donvi_tl"> (danh sách đơn vị sống)
// - GET /web_his/danhsachthamsodonvi?dvtt=<dvtt>&_search=false&rows=100000&page=1&sidx=MA_THAMSO&sord=asc
// - GET /web_his/themthamsodonvi?url=<convertArray([dvtt, motathamso, tenthamso, mathamso])>
// - GET /web_his/suathamsodonvi?url=<convertArray([dvtt, motathamso, mathamso])>
// Rollback:
// - Đơn vị đã SỬA -> khôi phục về oldValue (giá trị trước khi sửa).
// - Đơn vị đã THÊM MỚI (hoặc không có oldValue) -> đặt giá trị = "0" để tắt
//   (HIS không có API xóa tham số).
;(function () {
"use strict";
const __hisL3ModuleVersion = "0.79.0";
const __hisL3Modules = globalThis.__hisL3VdhToolModules ||
  (globalThis.__hisL3VdhToolModules = {});
if (__hisL3Modules.params === __hisL3ModuleVersion) return;

const PARAM_LIST_PATH = "/web_his/danhsachthamsodonvi";
const PARAM_ADD_PATH = "/web_his/themthamsodonvi";
const PARAM_UPDATE_PATH = "/web_his/suathamsodonvi";
const PARAM_UNITS_PATH = "/web_his/thietlapdonvi";
const PARAM_API_TIMEOUT_MS = 15000;
const EXCLUDED_UNIT_CODES = new Set([
  "1",     // Sở y tế tỉnh Bình Dương
  "74169", // Phòng khám đa khoa Đại Minh Phước
  "74002", // BV YHCT
  "74004", // BV Phụ Sản Nhi Bình Dương
  "74007", // TTCS SKSS Bình Dương
  "74028", // TTYT Dĩ An
  "74115", // Bệnh viện ĐK Cao su Dầu Tiếng
  "74149", // Phòng Khám Đa Khoa Ngọc Hồng
  "74211", // Phòng khám đa khoa Bạch Đằng
  "74988", // Phòng khám đa khoa Sài Gòn - Tân Bình
  "74996", // TRUNG TÂM KIỂM SOÁT BỆNH TẬT TỈNH BÌNH DƯƠNG
  "82023", // Bệnh viện Đa Khoa Khu Vực Gò Công - Test
  "96014", // BVĐK Trần Văn Thời
]);

function filterAllowedAddonUnits(units) {
  return (units || []).filter((u) => {
    const ma = pText(u && u.ma);
    return ma && !EXCLUDED_UNIT_CODES.has(ma);
  });
}

const pText = (v) => String(v === null || v === undefined ? "" : v).trim();

// Giống hệt hàm convertArray(arr) gốc của VNPT HIS.
function paramConvertArray(arr) {
  if (!Array.isArray(arr) || !arr.length) return "";
  const clean = (v) => String(v === null || v === undefined ? "" : v)
    .replace(/```/g, "").replace(/&/g, "+");
  return encodeURIComponent(arr.map(clean).join("```"));
}

function paramApiBase(origin) {
  return String(origin || "").replace(/\/$/, "");
}

function paramListUrl(origin, dvtt) {
  const qs = new URLSearchParams({
    dvtt: pText(dvtt),
    _search: "false",
    nd: String(Date.now()),
    rows: "100000",
    page: "1",
    sidx: "MA_THAMSO",
    sord: "asc",
  }).toString();
  return paramApiBase(origin) + PARAM_LIST_PATH + "?" + qs;
}

function paramAddUrl(origin, dvtt, giaTri, tenThamSo, maThamSo) {
  const encoded = paramConvertArray([
    pText(dvtt), pText(giaTri), pText(tenThamSo), pText(maThamSo),
  ]);
  return paramApiBase(origin) + PARAM_ADD_PATH + "?url=" + encoded;
}

function paramUpdateUrl(origin, dvtt, giaTri, maThamSo) {
  const encoded = paramConvertArray([
    pText(dvtt), pText(giaTri), pText(maThamSo),
  ]);
  return paramApiBase(origin) + PARAM_UPDATE_PATH + "?url=" + encoded;
}

// Trích danh sách đơn vị từ HTML /web_his/thietlapdonvi (<select id="donvi_tl">).
function parseUnitsFromThietLapHtml(html) {
  const src = String(html || "");
  if (!src) return [];
  if (typeof DOMParser !== "undefined") {
    try {
      const doc = new DOMParser().parseFromString(src, "text/html");
      const sel = doc.querySelector("#donvi_tl");
      if (sel) {
        const out = [];
        const seen = new Set();
        for (const opt of sel.options) {
          const ma = pText(opt.value);
          const ten = pText(opt.textContent);
          if (!ma || ma === "-1" || seen.has(ma)) continue;
          seen.add(ma);
          out.push({ ma, ten });
        }
        return out;
      }
    } catch (_) { /* fallback regex */ }
  }
  const selMatch = src.match(
    /<select[^>]*id=["']donvi_tl["'][^>]*>([\s\S]*?)<\/select>/i);
  if (!selMatch) return [];
  const out = [];
  const seen = new Set();
  const re = /<option[^>]*value=["']([^"']*)["'][^>]*>([\s\S]*?)<\/option>/gi;
  let m;
  while ((m = re.exec(selMatch[1])) !== null) {
    const ma = pText(m[1]);
    const ten = pText(m[2].replace(/<[^>]*>/g, ""));
    if (!ma || ma === "-1" || seen.has(ma)) continue;
    seen.add(ma);
    out.push({ ma, ten });
  }
  return out;
}

// Gộp danh sách đơn vị sống từ /web_his/thietlapdonvi (118 đơn vị) với
// danh sách tĩnh (YEAR_END_UNITS) để giữ thông tin tuyen_bv cho bộ lọc
// tuyến. excludeProvincial=true bỏ mã "1" (cấp Sở Y tế) khi tạo quyển GNO.
function mergeLiveAndStaticUnits(liveUnits, staticUnits, opts) {
  const excludeProvincial = !!(opts && opts.excludeProvincial);
  const staticByMa = new Map();
  for (const u of staticUnits || []) {
    const ma = pText(u && u.ma);
    if (ma) staticByMa.set(ma, u);
  }
  const source = Array.isArray(liveUnits) && liveUnits.length
    ? liveUnits : (staticUnits || []);
  const out = [];
  const seen = new Set();
  for (const u of source) {
    const ma = pText(u && u.ma);
    if (!ma || seen.has(ma)) continue;
    if (excludeProvincial && ma === "1") continue;
    seen.add(ma);
    const st = staticByMa.get(ma);
    out.push({
      ma,
      ten: pText(u && u.ten) || (st ? pText(st.ten) : ""),
      tuyen_bv: Number((u && u.tuyen_bv) || (st && st.tuyen_bv) || 0),
    });
  }
  return out;
}

function validateParamInput(input) {
  const src = input || {};
  const maThamSo = pText(src.maThamSo);
  const tenThamSo = pText(src.tenThamSo);
  const giaTri = pText(src.giaTri);
  const errors = [];
  if (!maThamSo) errors.push("Chưa nhập Mã tham số.");
  else if (maThamSo.includes("`")) errors.push("Mã tham số không được chứa dấu `.");
  if (tenThamSo.includes("`")) errors.push("Tên tham số không được chứa dấu `.");
  if (giaTri.includes("`")) errors.push("Giá trị không được chứa dấu `.");
  return {
    ok: !errors.length,
    errors,
    value: errors.length ? null : { maThamSo, tenThamSo, giaTri },
  };
}

// Hỗ trợ biến {ma} trong giá trị nếu người dùng muốn sinh theo mã đơn vị
// (vd "{ma}27" -> "7406627"). Không có {ma} thì giữ nguyên giá trị.
function applyParamValueTemplate(giaTri, dvtt) {
  return pText(giaTri).replace(/\{\s*ma\s*\}/gi, pText(dvtt));
}

async function paramFetchText(fetchFn, url, stepLabel, timeoutMs) {
  const limit = Number(timeoutMs) > 0 ? Number(timeoutMs) : PARAM_API_TIMEOUT_MS;
  let timer = null;
  let response;
  try {
    response = await Promise.race([
      Promise.resolve().then(() => fetchFn(url)),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(
          "quá " + Math.round(limit / 1000) + " giây không phản hồi (timeout)")),
          limit);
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
    ? await response.text() : pText(response.text);
}

async function loadParamUnits(fetchFn, origin, timeoutMs) {
  const html = await paramFetchText(
    fetchFn, paramApiBase(origin) + PARAM_UNITS_PATH,
    "Tải danh sách đơn vị", timeoutMs);
  return filterAllowedAddonUnits(parseUnitsFromThietLapHtml(html));
}

function normalizeUnitParamRow(row) {
  const r = row || {};
  return {
    maThamSo: pText(r.MA_THAMSO),
    tenThamSo: pText(r.TEN_THAMSO),
    giaTri: pText(r.MOTA_THAMSO),
    dvtt: pText(r.DVTT),
  };
}

async function loadUnitParams(fetchFn, origin, dvtt, timeoutMs) {
  const text = await paramFetchText(
    fetchFn, paramListUrl(origin, dvtt),
    "Tải tham số đơn vị " + dvtt, timeoutMs);
  if (!pText(text)) return [];
  let parsed;
  try { parsed = JSON.parse(text); }
  catch (_) {
    throw new Error("Tải tham số đơn vị " + dvtt + ": API không trả JSON");
  }
  const rows = Array.isArray(parsed) ? parsed
    : (parsed && Array.isArray(parsed.rows) ? parsed.rows : []);
  return rows.filter((r) => r && typeof r === "object")
    .map(normalizeUnitParamRow)
    .filter((r) => r.maThamSo);
}

function findUnitParam(rows, maThamSo) {
  const code = pText(maThamSo);
  if (!code) return null;
  return (rows || []).find((r) => pText(r.maThamSo) === code) || null;
}

// Xác định giá trị mục tiêu khi Rollback:
// - Đã có oldValue (đơn vị từng sửa) -> trả về oldValue.
// - Không có oldValue (đơn vị vừa thêm mới hoặc rollback trực tiếp) -> "0".
function paramRollbackTargetValue(record) {
  if (record && record.action === "updated" &&
      record.oldValue !== null && record.oldValue !== undefined) {
    return String(record.oldValue);
  }
  return "0";
}

function planParamRollback(items) {
  const list = Array.isArray(items) ? items : [];
  const steps = [];
  for (const item of list) {
    if (!item || item.feature !== "params" || item.rolledBack) continue;
    const d = item.data || {};
    const to = paramRollbackTargetValue(d);
    const isCreated = d.action === "created" || d.oldValue === null ||
      d.oldValue === undefined;
    steps.push({
      type: "param-rollback",
      dvtt: pText(d.dvtt),
      tenDonVi: pText(d.tenDonVi),
      maThamSo: pText(d.maThamSo),
      tenThamSo: pText(d.tenThamSo),
      action: d.action || (isCreated ? "created" : "updated"),
      from: d.newValue === undefined || d.newValue === null ? "" : String(d.newValue),
      to,
      label: "[" + pText(d.dvtt) + "] Tham số " + pText(d.maThamSo) + ": " +
        (isCreated ? "mới thêm → đặt về 0 để tắt" : (d.newValue + " → " + to)),
    });
  }
  return steps;
}

// Thêm mới (nếu chưa có) hoặc Sửa (nếu đã có) tham số cho 1 đơn vị.
async function upsertUnitParam(options) {
  const fetchFn = options.fetchFn;
  const origin = options.origin || "";
  const unit = options.unit || {};
  const dvtt = pText(unit.ma || options.dvtt);
  const tenDonVi = pText(unit.ten || options.tenDonVi);
  const maThamSo = pText(options.maThamSo);
  const tenThamSo = pText(options.tenThamSo);
  const newValue = applyParamValueTemplate(options.giaTri, dvtt);
  const timeoutMs = options.timeoutMs;
  const log = typeof options.log === "function" ? options.log : () => {};
  const onRollbackItem = typeof options.onRollbackItem === "function"
    ? options.onRollbackItem : null;

  const beforeRows = await loadUnitParams(fetchFn, origin, dvtt, timeoutMs);
  const existing = findUnitParam(beforeRows, maThamSo);

  if (existing) {
    if (existing.giaTri === newValue) {
      log("[" + dvtt + "] Tham số " + maThamSo + " đã là \"" + newValue +
        "\" — bỏ qua.");
      return {
        status: "already", action: "already", dvtt, tenDonVi, maThamSo,
        tenThamSo: existing.tenThamSo || tenThamSo,
        oldValue: existing.giaTri, newValue,
      };
    }
    await paramFetchText(
      fetchFn, paramUpdateUrl(origin, dvtt, newValue, maThamSo),
      "Sửa tham số " + maThamSo + " đơn vị " + dvtt, timeoutMs);
    const afterRows = await loadUnitParams(fetchFn, origin, dvtt, timeoutMs);
    const after = findUnitParam(afterRows, maThamSo);
    if (!after || after.giaTri !== newValue) {
      throw new Error("Sửa tham số " + maThamSo + " đơn vị " + dvtt +
        ": đọc lại chưa thấy giá trị \"" + newValue + "\" (đang là \"" +
        (after ? after.giaTri : "chưa có") + "\").");
    }
    const record = {
      dvtt, tenDonVi, maThamSo,
      tenThamSo: existing.tenThamSo || tenThamSo,
      action: "updated", oldValue: existing.giaTri, newValue,
    };
    if (onRollbackItem) {
      onRollbackItem({
        key: "param-" + dvtt + "-" + maThamSo,
        feature: "params",
        canRollback: true,
        label: "[" + dvtt + "] Sửa tham số " + maThamSo + ": " +
          existing.giaTri + " → " + newValue,
        data: record,
      });
    }
    log("[" + dvtt + (tenDonVi ? " - " + tenDonVi : "") + "] Sửa tham số " +
      maThamSo + (record.tenThamSo ? " (" + record.tenThamSo + ")" : "") +
      ": cũ \"" + existing.giaTri + "\" → mới \"" + newValue + "\".");
    return Object.assign({ status: "done" }, record);
  }

  if (!tenThamSo) {
    throw new Error("Đơn vị " + dvtt + " chưa có tham số " + maThamSo +
      " nhưng chưa nhập Tên tham số để thêm mới.");
  }
  await paramFetchText(
    fetchFn, paramAddUrl(origin, dvtt, newValue, tenThamSo, maThamSo),
    "Thêm tham số " + maThamSo + " đơn vị " + dvtt, timeoutMs);
  const afterRows = await loadUnitParams(fetchFn, origin, dvtt, timeoutMs);
  const after = findUnitParam(afterRows, maThamSo);
  if (!after || after.giaTri !== newValue) {
    throw new Error("Thêm tham số " + maThamSo + " đơn vị " + dvtt +
      ": đọc lại chưa thấy tham số với giá trị \"" + newValue + "\".");
  }
  const record = {
    dvtt, tenDonVi, maThamSo, tenThamSo: after.tenThamSo || tenThamSo,
    action: "created", oldValue: null, newValue,
  };
  if (onRollbackItem) {
    onRollbackItem({
      key: "param-" + dvtt + "-" + maThamSo,
      feature: "params",
      canRollback: true,
      label: "[" + dvtt + "] Thêm mới tham số " + maThamSo + " = " + newValue +
        " (Rollback → 0)",
      data: record,
    });
  }
  log("[" + dvtt + (tenDonVi ? " - " + tenDonVi : "") + "] Thêm mới tham số " +
    maThamSo + (record.tenThamSo ? " (" + record.tenThamSo + ")" : "") +
    ": cũ \"(chưa có)\" → mới \"" + newValue + "\".");
  return Object.assign({ status: "done" }, record);
}

// Rollback 1 đơn vị: có oldValue thì khôi phục về oldValue; không có (mới thêm
// hoặc tắt trực tiếp) thì đưa về "0".
async function rollbackUnitParam(options) {
  const fetchFn = options.fetchFn;
  const origin = options.origin || "";
  const dvtt = pText(options.dvtt);
  const maThamSo = pText(options.maThamSo);
  const targetValue = paramRollbackTargetValue(options);
  const expectedCurrent = options.newValue !== undefined && options.newValue !== null
    ? String(options.newValue) : null;
  const force = !!options.force;
  const timeoutMs = options.timeoutMs;
  const log = typeof options.log === "function" ? options.log : () => {};

  const beforeRows = await loadUnitParams(fetchFn, origin, dvtt, timeoutMs);
  const current = findUnitParam(beforeRows, maThamSo);
  if (!current) {
    log("[" + dvtt + "] Không có tham số " + maThamSo + " — bỏ qua.");
    return { status: "missing", dvtt, maThamSo, targetValue };
  }
  if (current.giaTri === targetValue) {
    log("[" + dvtt + "] Tham số " + maThamSo + " đã là \"" + targetValue +
      "\" — bỏ qua.");
    return { status: "already", dvtt, maThamSo, targetValue };
  }
  if (!force && expectedCurrent !== null && current.giaTri !== expectedCurrent) {
    throw new Error("[" + dvtt + "] Tham số " + maThamSo + " hiện là \"" +
      current.giaTri + "\", khác giá trị sau chạy \"" + expectedCurrent +
      "\" — xung đột, bỏ qua không ghi đè.");
  }
  await paramFetchText(
    fetchFn, paramUpdateUrl(origin, dvtt, targetValue, maThamSo),
    "Rollback tham số " + maThamSo + " đơn vị " + dvtt, timeoutMs);
  const afterRows = await loadUnitParams(fetchFn, origin, dvtt, timeoutMs);
  const after = findUnitParam(afterRows, maThamSo);
  if (!after || after.giaTri !== targetValue) {
    throw new Error("[" + dvtt + "] Rollback tham số " + maThamSo +
      ": đọc lại chưa thấy \"" + targetValue + "\".");
  }
  log("[" + dvtt + "] Rollback tham số " + maThamSo + ": " +
    current.giaTri + " → " + targetValue + ".");
  return {
    status: "done", dvtt, maThamSo, from: current.giaTri, to: targetValue,
  };
}

// Chạy hàng loạt Thêm / Sửa tham số cho danh sách đơn vị đã chọn.
async function runParamBulk(options) {
  const fetchFn = options.fetchFn;
  const origin = options.origin || "";
  const units = (options.units || []).filter((u) => u && pText(u.ma));
  const check = validateParamInput(options);
  if (!check.ok) throw new Error(check.errors.join(" "));
  if (!units.length) throw new Error("Chưa chọn đơn vị nào.");
  const log = typeof options.log === "function" ? options.log : () => {};
  const onProgress = typeof options.onProgress === "function"
    ? options.onProgress : () => {};
  const isPaused = typeof options.isPaused === "function"
    ? options.isPaused : () => false;
  const isStopped = typeof options.isStopped === "function"
    ? options.isStopped : () => false;
  const sleepFn = typeof options.sleepFn === "function"
    ? options.sleepFn : (ms) => new Promise((r) => setTimeout(r, ms));

  const counts = {
    created: 0, updated: 0, already: 0, failed: 0, total: units.length,
  };
  const results = [];
  let stopped = false;
  for (const unit of units) {
    while (isPaused() && !isStopped()) await sleepFn(300);
    if (isStopped()) { stopped = true; break; }
    onProgress(Object.assign({}, counts,
      { processed: results.length, current: unit }));
    try {
      const res = await upsertUnitParam({
        fetchFn, origin, unit,
        maThamSo: check.value.maThamSo,
        tenThamSo: check.value.tenThamSo,
        giaTri: check.value.giaTri,
        timeoutMs: options.timeoutMs,
        log,
        onRollbackItem: options.onRollbackItem,
      });
      if (res.action === "created") counts.created++;
      else if (res.action === "updated") counts.updated++;
      else counts.already++;
      results.push(res);
    } catch (e) {
      counts.failed++;
      const reason = e && e.message ? e.message : String(e);
      log("✗ [" + unit.ma + "] " + (unit.ten || "") + " — Lỗi: " + reason);
      results.push({
        status: "error", dvtt: unit.ma, tenDonVi: unit.ten || "",
        maThamSo: check.value.maThamSo, reason,
      });
    }
    onProgress(Object.assign({}, counts,
      { processed: results.length, current: unit }));
  }
  onProgress(Object.assign({}, counts,
    { processed: results.length, current: null }));
  return Object.assign({}, counts, {
    success: counts.created + counts.updated,
    processed: results.length,
    stopped,
    results,
  });
}

// Rollback hàng loạt theo danh sách đơn vị + lịch sử oldValue (nếu có).
// Đơn vị nào có bản ghi updated -> về oldValue; đơn vị nào mới thêm hoặc
// không có bản ghi lịch sử -> đặt về "0".
async function runParamRollbackBulk(options) {
  const fetchFn = options.fetchFn;
  const origin = options.origin || "";
  const units = (options.units || []).filter((u) => u && pText(u.ma));
  const maThamSo = pText(options.maThamSo);
  if (!maThamSo) throw new Error("Chưa nhập Mã tham số để Rollback.");
  if (!units.length) throw new Error("Chưa chọn đơn vị nào để Rollback.");
  const historyByUnit = options.historyByUnit || {};
  const force = options.force !== undefined ? !!options.force : true;
  const log = typeof options.log === "function" ? options.log : () => {};
  const onProgress = typeof options.onProgress === "function"
    ? options.onProgress : () => {};
  const isPaused = typeof options.isPaused === "function"
    ? options.isPaused : () => false;
  const isStopped = typeof options.isStopped === "function"
    ? options.isStopped : () => false;
  const sleepFn = typeof options.sleepFn === "function"
    ? options.sleepFn : (ms) => new Promise((r) => setTimeout(r, ms));

  const counts = {
    restored: 0, zeroed: 0, already: 0, missing: 0, failed: 0,
    total: units.length,
  };
  const results = [];
  let stopped = false;
  for (const unit of units) {
    while (isPaused() && !isStopped()) await sleepFn(300);
    if (isStopped()) { stopped = true; break; }
    onProgress(Object.assign({}, counts,
      { processed: results.length, current: unit }));
    const hist = historyByUnit[pText(unit.ma)] || null;
    try {
      const res = await rollbackUnitParam({
        fetchFn, origin,
        dvtt: unit.ma,
        maThamSo,
        action: hist ? hist.action : "created",
        oldValue: hist ? hist.oldValue : null,
        newValue: hist ? hist.newValue : null,
        force,
        timeoutMs: options.timeoutMs,
        log,
      });
      if (res.status === "done") {
        if (hist && hist.action === "updated" &&
            hist.oldValue !== null && hist.oldValue !== undefined) {
          counts.restored++;
        } else {
          counts.zeroed++;
        }
      } else if (res.status === "already") counts.already++;
      else if (res.status === "missing") counts.missing++;
      results.push(res);
    } catch (e) {
      counts.failed++;
      const reason = e && e.message ? e.message : String(e);
      log("✗ [" + unit.ma + "] " + (unit.ten || "") + " — Rollback lỗi: " + reason);
      results.push({
        status: "error", dvtt: unit.ma, tenDonVi: unit.ten || "",
        maThamSo, reason,
      });
    }
    onProgress(Object.assign({}, counts,
      { processed: results.length, current: unit }));
  }
  onProgress(Object.assign({}, counts,
    { processed: results.length, current: null }));
  return Object.assign({}, counts, {
    success: counts.restored + counts.zeroed,
    processed: results.length,
    stopped,
    results,
  });
}

// Trích bản ghi sửa/thêm tham số gần nhất cho từng đơn vị từ lịch sử
// auditTasks (chrome.storage.local) và backup đã nạp (nếu có).
// Nếu truyền maThamSoFilter thì ưu tiên lọc theo mã tham số đó.
function paramLastChangesByUnit(auditTasks, importedHistory, maThamSoFilter) {
  const filterCode = pText(maThamSoFilter);
  const byUnit = {};
  const put = (d, at, rolledBack, rolledBackAt, rolledBackTo) => {
    if (!d) return;
    const dvtt = pText(d.dvtt);
    const maThamSo = pText(d.maThamSo);
    if (!dvtt || !maThamSo) return;
    if (filterCode && maThamSo !== filterCode) return;
    const ts = pText(rolledBackAt || at || d.at);
    const prev = byUnit[dvtt];
    if (prev && prev.at && ts && prev.at > ts) return;
    byUnit[dvtt] = {
      dvtt,
      tenDonVi: pText(d.tenDonVi),
      maThamSo,
      tenThamSo: pText(d.tenThamSo),
      action: d.action || (d.oldValue === null || d.oldValue === undefined
        ? "created" : "updated"),
      oldValue: d.oldValue === undefined ? null : d.oldValue,
      newValue: d.newValue === undefined || d.newValue === null
        ? "" : String(d.newValue),
      at: ts,
      rolledBack: !!rolledBack,
      rolledBackTo: rolledBackTo !== undefined && rolledBackTo !== null
        ? String(rolledBackTo) : (rolledBack ? paramRollbackTargetValue(d) : ""),
    };
  };
  for (const task of auditTasks || []) {
    if (!task || task.feature !== "params") continue;
    for (const item of task.rollbackItems || []) {
      if (!item || !item.data) continue;
      put(item.data, item.at || task.startedAt, item.rolledBack,
        item.rolledBackAt, item.rolledBackTo);
    }
  }
  const imp = importedHistory || {};
  for (const code of Object.keys(imp)) {
    if (filterCode && pText(code) !== filterCode) continue;
    const map = imp[code] || {};
    for (const dvtt of Object.keys(map)) {
      if (!byUnit[pText(dvtt)]) put(map[dvtt], map[dvtt].at || "", false);
    }
  }
  return byUnit;
}

function formatParamShortTime(iso) {
  const s = pText(iso);
  if (!s) return "";
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return s.slice(0, 16).replace("T", " ");
  const pad = (n) => String(n).padStart(2, "0");
  return pad(d.getHours()) + ":" + pad(d.getMinutes()) + " " +
    pad(d.getDate()) + "/" + pad(d.getMonth() + 1);
}

function formatParamLastChange(rec) {
  if (!rec) return "";
  const time = formatParamShortTime(rec.at);
  const oldText = rec.oldValue === null || rec.oldValue === undefined
    ? "(chưa có)" : String(rec.oldValue);
  const namePart = rec.tenThamSo ? " (" + rec.tenThamSo + ")" : "";
  const base = "Lần cuối" + (time ? " " + time : "") + ": Tham số " +
    rec.maThamSo + namePart + " · cũ \"" + oldText + "\" → mới \"" +
    rec.newValue + "\"";
  return rec.rolledBack
    ? base + " · Đã Rollback → \"" + rec.rolledBackTo + "\""
    : base;
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    PARAM_LIST_PATH, PARAM_ADD_PATH, PARAM_UPDATE_PATH, PARAM_UNITS_PATH,
    PARAM_API_TIMEOUT_MS, paramConvertArray, paramListUrl, paramAddUrl,
    paramUpdateUrl, parseUnitsFromThietLapHtml, mergeLiveAndStaticUnits,
    validateParamInput,
    applyParamValueTemplate, loadParamUnits, normalizeUnitParamRow,
    loadUnitParams, findUnitParam, paramRollbackTargetValue,
    planParamRollback, upsertUnitParam, rollbackUnitParam,
    runParamBulk, runParamRollbackBulk,
    paramLastChangesByUnit, formatParamShortTime, formatParamLastChange,
  };
}
Object.assign(globalThis, {
  PARAM_LIST_PATH, PARAM_ADD_PATH, PARAM_UPDATE_PATH, PARAM_UNITS_PATH,
  PARAM_API_TIMEOUT_MS, EXCLUDED_UNIT_CODES, filterAllowedAddonUnits,
  paramConvertArray, paramListUrl, paramAddUrl,
  paramUpdateUrl, parseUnitsFromThietLapHtml, mergeLiveAndStaticUnits,
  validateParamInput,
  applyParamValueTemplate, loadParamUnits, normalizeUnitParamRow,
  loadUnitParams, findUnitParam, paramRollbackTargetValue,
  planParamRollback, upsertUnitParam, rollbackUnitParam,
  runParamBulk, runParamRollbackBulk,
  paramLastChangesByUnit, formatParamShortTime, formatParamLastChange,
});
__hisL3Modules.params = __hisL3ModuleVersion;
})();
