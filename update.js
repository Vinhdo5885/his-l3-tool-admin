// Chống tiêm trùng khi reload/cập nhật addon: bọc IIFE, guard theo
// phiên bản trên globalThis; tiêm lần hai cùng bản bỏ qua, bản mới ghi
// đè lên globalThis mà không khai báo lại const ở phạm vi toàn cục.
;(function () {
"use strict";
const __hisL3ModuleVersion = "0.51.0";
const __hisL3Modules = globalThis.__hisL3VdhToolModules ||
  (globalThis.__hisL3VdhToolModules = {});
if (__hisL3Modules.update === __hisL3ModuleVersion) return;
// Tự động kiểm tra phiên bản mới của His L3 - VDH Tool trên Git.
// Chỉ đọc file version.json công khai, so sánh với phiên bản đang chạy và
// thông báo + đưa link tải ZIP. Không tự cài đặt thay người dùng, không gửi
// dữ liệu đơn vị đi đâu; lỗi mạng/repo chưa có không chặn chức năng Dược.
"use strict";

// Địa chỉ dự kiến của repo phát hành. Chỉ hoạt động khi repo được tạo, đẩy
// version.json lên gốc repo và người dùng duyệt; đổi địa chỉ tại hằng số này.
const UPDATE_VERSION_URL =
  "https://raw.githubusercontent.com/Vinhdo5885/his-l3-tool-admin/main/version.json";
const UPDATE_CHECK_TIMEOUT_MS = 8000;
// Repo phát hành công khai Vinhdo5885/his-l3-tool-admin đã có
// version.json ở gốc main: tự fetch để báo bản mới.
const UPDATE_CHECK_ENABLED = true;

function parseVersionParts(version) {
  const text = String(version === null || version === undefined ? "" : version)
    .trim().replace(/^v/i, "");
  if (!text) return null;
  const parts = text.split(".");
  const numbers = [];
  for (const part of parts) {
    const match = part.match(/^(\d+)/);
    if (!match) return null;
    numbers.push(Number(match[1]));
  }
  return numbers.length ? numbers : null;
}

function compareVersions(a, b) {
  const left = parseVersionParts(a);
  const right = parseVersionParts(b);
  if (!left || !right) {
    throw new Error("Không đọc được số phiên bản: " + a + " / " + b);
  }
  const length = Math.max(left.length, right.length);
  for (let i = 0; i < length; i++) {
    const diff = (left[i] || 0) - (right[i] || 0);
    if (diff !== 0) return diff > 0 ? 1 : -1;
  }
  return 0;
}

function cleanUpdateText(value) {
  return typeof value === "string" ? value.trim() : "";
}

function parseVersionManifest(data) {
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new Error("version.json không đúng định dạng.");
  }
  const version = cleanUpdateText(data.version);
  if (!parseVersionParts(version)) {
    throw new Error("version.json thiếu số phiên bản hợp lệ.");
  }
  let zipUrl = cleanUpdateText(data.zipUrl);
  // Chỉ nhận link tải https để tránh link lạ bị chèn vào panel.
  if (zipUrl && !/^https:\/\//i.test(zipUrl)) zipUrl = "";
  return {
    name: cleanUpdateText(data.name) || "His L3 - VDH Tool",
    version,
    zipUrl,
    sha256: cleanUpdateText(data.sha256),
    notes: cleanUpdateText(data.notes),
    releasedAt: cleanUpdateText(data.releasedAt),
  };
}

function evaluateUpdate(currentVersion, manifestData) {
  const manifest = parseVersionManifest(manifestData);
  const hasUpdate = compareVersions(manifest.version, currentVersion) > 0;
  return {
    status: hasUpdate ? "update" : "latest",
    currentVersion: String(currentVersion),
    latestVersion: manifest.version,
    name: manifest.name,
    zipUrl: manifest.zipUrl,
    sha256: manifest.sha256,
    notes: manifest.notes,
    releasedAt: manifest.releasedAt,
  };
}

async function checkForUpdate(options) {
  const opts = options || {};
  const currentVersion = opts.currentVersion;
  const url = opts.url || UPDATE_VERSION_URL;
  const timeoutMs = opts.timeoutMs || UPDATE_CHECK_TIMEOUT_MS;
  const fetchImpl = opts.fetchImpl ||
    (typeof fetch !== "undefined" ? fetch : null);
  try {
    if (!fetchImpl) throw new Error("Trình duyệt không hỗ trợ fetch.");
    if (!parseVersionParts(currentVersion)) {
      throw new Error("Không đọc được phiên bản đang chạy.");
    }
    const controller = typeof AbortController !== "undefined"
      ? new AbortController() : null;
    let timer = null;
    const timeout = new Promise((_, reject) => {
      timer = setTimeout(() => {
        if (controller) controller.abort();
        reject(new Error("Kiểm tra bản mới quá thời gian chờ."));
      }, timeoutMs);
    });
    let response;
    try {
      response = await Promise.race([
        fetchImpl(url, {
          cache: "no-store",
          signal: controller ? controller.signal : undefined,
        }),
        timeout,
      ]);
    } finally {
      if (timer) clearTimeout(timer);
    }
    if (!response || !response.ok) {
      throw new Error("Không tải được version.json" +
        (response && response.status ? " (HTTP " + response.status + ")" : "") + ".");
    }
    const data = await response.json();
    return evaluateUpdate(currentVersion, data);
  } catch (e) {
    return {
      status: "error",
      currentVersion: String(currentVersion || ""),
      latestVersion: "",
      name: "His L3 - VDH Tool",
      zipUrl: "",
      sha256: "",
      notes: "",
      releasedAt: "",
      message: "Chưa kiểm tra được bản mới",
      detail: e && e.message ? e.message : String(e),
    };
  }
}

// Cache trong phiên: mở/vẽ lại panel nhiều lần không fetch dồn dập.
// Bấm nút thủ công (force=true) mới kiểm tra lại.
function createUpdateChecker(options) {
  const opts = options || {};
  let cached = null;
  let inflight = null;
  return {
    check(force) {
      if (cached && !force) return Promise.resolve(cached);
      if (inflight) return inflight;
      inflight = checkForUpdate(opts).then((result) => {
        cached = result;
        inflight = null;
        return result;
      });
      return inflight;
    },
    cachedResult() {
      return cached;
    },
  };
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    UPDATE_VERSION_URL,
    UPDATE_CHECK_TIMEOUT_MS,
    UPDATE_CHECK_ENABLED,
    parseVersionParts,
    compareVersions,
    parseVersionManifest,
    evaluateUpdate,
    checkForUpdate,
    createUpdateChecker,
  };
}

Object.assign(globalThis, { UPDATE_VERSION_URL, UPDATE_CHECK_TIMEOUT_MS, UPDATE_CHECK_ENABLED, parseVersionParts, compareVersions, cleanUpdateText, parseVersionManifest, evaluateUpdate, checkForUpdate, createUpdateChecker });
__hisL3Modules.update = __hisL3ModuleVersion;
})();
