// His L3 - VDH Tool — service worker.
// Content script không được chạm trực tiếp chrome.storage.session (Chrome:
// "Access to storage is not allowed from this context"), nên service worker
// nhận message lưu trữ, mở quyền session cho content script, bấm icon
// addon tắt/mở thẳng sidepanel (không popup) và thao tác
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

// Bấm icon addon: tắt/mở thẳng sidepanel trong tab, không popup trung gian.
// Trang đúng menu mà content script chưa chạy (mở trước khi cài/cập nhật)
// thì tiêm panel bằng quyền activeTab + scripting rồi mở thẳng. File thư
// viện đã bọc IIFE guard theo phiên bản nên tiêm lại không trùng const.
const PANEL_SCRIPT_FILES = [
  "synonyms.js", "data-byt.js", "matcher.js", "update.js", "session.js",
  "form.js", "logo-data.js", "staff.js", "content.js",
];
const handleActionClick =
  typeof createActionClickHandler === "function"
    ? createActionClickHandler({
        sendToggle: (tabId) => chrome.tabs.sendMessage(tabId,
          { type: TOGGLE_PANEL_MESSAGE_TYPE }),
        sendSetVisible: (tabId, visible) => chrome.tabs.sendMessage(tabId,
          { type: SET_PANEL_MESSAGE_TYPE, visible }),
        injectPanel: async (tabId) => {
          try {
            await chrome.scripting.executeScript({
              target: { tabId }, world: "MAIN", files: ["api-hook.js"],
            });
          } catch (_) { /* hook bắt API là phụ, panel vẫn mở được */ }
          try {
            await chrome.scripting.insertCSS({
              target: { tabId }, files: ["panel.css"],
            });
          } catch (_) { /* CSS đã có từ content script thì bỏ qua */ }
          await chrome.scripting.executeScript({
            target: { tabId }, files: PANEL_SCRIPT_FILES,
          });
        },
        setPanelHidden: (hidden) =>
          chrome.storage.local.set({ [PANEL_HIDDEN_KEY]: hidden === true }),
        setStaffAutoRun: () => chrome.storage.session.set({
          [STAFF_AUTO_RUN_KEY]: { at: Date.now() },
        }),
        navigate: (tabId, url) => chrome.tabs.update(tabId, { url }),
        reloadTab: (tabId) => chrome.tabs.reload(tabId),
      })
    : null;
try {
  if (handleActionClick && chrome.action && chrome.action.onClicked) {
    chrome.action.onClicked.addListener((tab) => {
      Promise.resolve()
        .then(() => handleActionClick(tab))
        .catch(() => {});
    });
  }
} catch (_) { /* bỏ qua */ }
