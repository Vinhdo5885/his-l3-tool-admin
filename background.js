// His L3 - VDH Tool — service worker.
// Content script không được chạm trực tiếp chrome.storage.session (Chrome:
// "Access to storage is not allowed from this context"), nên service worker
// nhận message lưu trữ, mở quyền session cho content script, mở
// Chrome Side Panel thật khi bấm icon và thao tác
// chrome.storage.session thay. Chỉ khóa của chính addon mới được xử lý.
// Mọi đường lỗi đều bắt tại chỗ để không ghi lỗi đỏ vào trang Lỗi.
"use strict";

try {
  importScripts("session.js");
} catch (_) { /* session.js lỗi thì các guard bên dưới tự tắt tính năng */ }

function safePromise(value) {
  try {
    return Promise.resolve(value).catch(() => null);
  } catch (_) {
    return Promise.resolve(null);
  }
}

function openSessionStorageAccess() {
  try {
    if (typeof chrome !== "undefined" && chrome.storage &&
        chrome.storage.session &&
        typeof chrome.storage.session.setAccessLevel === "function") {
      return safePromise(chrome.storage.session.setAccessLevel({
        accessLevel: "TRUSTED_AND_UNTRUSTED_CONTEXTS",
      }));
    }
  } catch (_) { /* kênh message bên dưới vẫn là đường chính */ }
  return Promise.resolve(null);
}
openSessionStorageAccess();
try {
  if (chrome.runtime && chrome.runtime.onInstalled) {
    chrome.runtime.onInstalled.addListener(() => {
      openSessionStorageAccess();
    });
  }
  if (chrome.runtime && chrome.runtime.onStartup) {
    chrome.runtime.onStartup.addListener(() => {
      openSessionStorageAccess();
    });
  }
} catch (_) { /* bỏ qua */ }

const handleStorageMessage =
  typeof createBackgroundStorageHandler === "function"
    ? createBackgroundStorageHandler(
        typeof chrome !== "undefined" && chrome.storage &&
          chrome.storage.session ? chrome.storage.session : null)
    : null;

try {
  if (chrome.runtime && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
      const reply = (payload) => {
        try { sendResponse(payload); } catch (_) { /* port đã đóng */ }
      };
      try {
        if (!message || typeof STORAGE_MESSAGE_TYPE === "undefined" ||
            message.type !== STORAGE_MESSAGE_TYPE || !handleStorageMessage) {
          return false;
        }
        // Chỉ nhận từ chính addon (content script của extension này).
        if (sender && sender.id && chrome.runtime.id &&
            sender.id !== chrome.runtime.id) {
          reply({ ok: false,
            error: "Nguồn gửi không thuộc His L3 - VDH Tool" });
          return false;
        }
        Promise.resolve()
          .then(() => handleStorageMessage(message))
          .then(reply, (e) => {
            reply({ ok: false,
              error: e && e.message ? e.message : String(e) });
          })
          .catch(() => {});
        return true; // trả lời bất đồng bộ
      } catch (e) {
        reply({ ok: false, error: e && e.message ? e.message : String(e) });
        return false;
      }
    });
  }
} catch (_) { /* bỏ qua */ }

// 0.75: bấm icon addon mở Side Panel thật VÀ tự gắn cầu nối vào tab
// HIS hiện tại ngay trong cú bấm (activeTab), kể cả tab mở trước khi
// cài/cập nhật addon — không bắt người dùng tải lại trang (F5).
// openPanelOnActionClick phải tắt thì action.onClicked mới chạy.
try {
  if (chrome.sidePanel && chrome.sidePanel.setPanelBehavior) {
    const done = chrome.sidePanel.setPanelBehavior(
      { openPanelOnActionClick: false });
    if (done && done.catch) done.catch(() => {});
  }
} catch (_) { /* Chrome cũ không có sidePanel: bỏ qua */ }

// Tab HIS mở trước khi cài/cập nhật addon chưa có content cầu nối:
// sidepanel nhờ tiêm lại (api-hook MAIN world + thư viện + content).
const PANEL_SCRIPT_FILES = [
  "synonyms.js", "data-byt.js", "matcher.js", "update.js", "session.js",
  "form.js", "logo-data.js", "staff.js", "yearend-units.js",
  "yearend.js", "dmdc.js", "ngoaidm.js", "param.js", "patient-search.js",
  "notice.js", "progress.js", "audit.js", "content.js",
];
async function injectBridge(tabId) {
  try {
    await chrome.scripting.executeScript({
      target: { tabId }, world: "MAIN", files: ["api-hook.js"],
    });
  } catch (_) { /* hook bắt API là phụ */ }
  await chrome.scripting.executeScript({
    target: { tabId }, files: PANEL_SCRIPT_FILES,
  });
}
// Tự gắn cầu nối vào mọi tab HIS đang mở khi cài mới / Reload tiện ích
// để người dùng bật Side Panel là hiện giao diện ngay, không phải F5.
async function injectOpenHisTabs() {
  try {
    if (!chrome.tabs || !chrome.tabs.query) return;
    const tabs = await chrome.tabs.query({ url: "*://*/web_his/*" });
    for (const tab of tabs || []) {
      if (tab && tab.id !== undefined) {
        injectBridge(tab.id).catch(() => {});
      }
    }
  } catch (_) { /* bỏ qua */ }
}
try {
  if (chrome.runtime && chrome.runtime.onInstalled) {
    chrome.runtime.onInstalled.addListener(() => {
      injectOpenHisTabs();
    });
  }
} catch (_) { /* bỏ qua */ }
try {
  if (chrome.action && chrome.action.onClicked) {
    chrome.action.onClicked.addListener((tab) => {
      if (!tab || tab.id === undefined) return;
      // Mở panel trong cùng cử chỉ bấm icon (user gesture).
      try {
        const opened = chrome.sidePanel && chrome.sidePanel.open
          ? chrome.sidePanel.open({ tabId: tab.id }) : null;
        if (opened && opened.catch) opened.catch(() => {});
      } catch (_) { /* panel có thể đã mở */ }
      if (/\/web_his\//.test(tab.url || "")) {
        injectBridge(tab.id).then(() => {
          try {
            chrome.tabs.sendMessage(tab.id, {
              type: "his-l3-vdh-tool.sidepanel-connect",
            }).catch(() => {});
          } catch (_) {}
        }).catch(() => {});
      }
    });
  }
} catch (_) { /* bỏ qua */ }
try {
  if (chrome.runtime && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
      if (!message ||
          message.type !== "his-l3-vdh-tool.inject-bridge" ||
          message.tabId === undefined || message.tabId === null) {
        return false;
      }
      if (sender && sender.id && chrome.runtime.id &&
          sender.id !== chrome.runtime.id) return false;
      (async () => {
        await injectBridge(message.tabId);
        sendResponse({ ok: true });
      })().catch((e) => {
        try {
          sendResponse({ ok: false,
            error: e && e.message ? e.message : String(e) });
        } catch (_) { /* port đã đóng */ }
      });
      return true;
    });
  }
} catch (_) { /* bỏ qua */ }
