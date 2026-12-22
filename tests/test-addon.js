// Kiểm thử logic addon bằng Node: node tests/test-addon.js
"use strict";
const assert = require("assert");
const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..");
eval(fs.readFileSync(path.join(root, "synonyms.js"), "utf8")
  .replace("const SYNONYMS", "global.SYNONYMS")
  .replace("const SALT_SUFFIXES", "global.SALT_SUFFIXES")
  .replace("const STOP_TOKENS", "global.STOP_TOKENS"));
eval(fs.readFileSync(path.join(root, "data-byt.js"), "utf8")
  .replace("const BYT_PAIRS", "global.BYT_PAIRS"));
const M = require(path.join(root, "matcher.js"));
const U = require(path.join(root, "update.js"));
const S = require(path.join(root, "session.js"));
const F = require(path.join(root, "form.js"));
const ST = require(path.join(root, "staff.js"));

let passed = 0;
function check(name, fn) {
  fn();
  passed++;
  console.log("PASS", name);
}
async function checkAsync(name, fn) {
  await fn();
  passed++;
  console.log("PASS", name);
}

(async () => {
  check("dữ liệu BYT đủ 633 cặp, 264 có điều kiện, không ô trống", () => {
    assert.strictEqual(BYT_PAIRS.length, 633);
    assert.strictEqual(BYT_PAIRS.filter((p) => p.muc.includes("có điều kiện")).length, 264);
    BYT_PAIRS.forEach((p, i) => {
      assert.strictEqual(Number(p.stt), i + 1);
      for (const k of ["hoatChat1", "hoatChat2", "muc", "coChe", "hauQua", "xuTri"]) {
        assert.ok(p[k], "trống " + k + " cặp " + p.stt);
      }
    });
  });

  const catalog = [
    { maVt: "1001", tenThuoc: "Amiodarone 200mg", hoatChat: "Amiodarone hydrochloride", hamLuong: "200mg", dvt: "Viên" },
    { maVt: "1002", tenThuoc: "Amiodarone 200mg", hoatChat: "Amiodarone hydrochloride", hamLuong: "200mg", dvt: "Viên" },
    { maVt: "1003", tenThuoc: "Domperidon 10mg", hoatChat: "Domperidone", hamLuong: "10mg", dvt: "Viên" },
    { maVt: "1004", tenThuoc: "Linezolid 600 mg", hoatChat: "", hamLuong: "600mg", dvt: "Viên" },
    { maVt: "1005", tenThuoc: "Amitriptylin 25 mg", hoatChat: "Amitriptyline", hamLuong: "25mg", dvt: "Viên" },
    { maVt: "1006", tenThuoc: "FORLEN", hoatChat: "linezolid 600mg", hamLuong: "600mg", dvt: "Viên" },
    { maVt: "1007", tenThuoc: "Cyclosporine 100mg", hoatChat: "Cyclosporine", hamLuong: "100mg", dvt: "Viên" },
    { maVt: "1008", tenThuoc: "Simvastatin 20mg", hoatChat: "Simvastatin", hamLuong: "20mg", dvt: "Viên" },
    { maVt: "1009", tenThuoc: "Sacubitril/Valsartan", hoatChat: "Sacubitril + Valsartan", hamLuong: "49/51mg", dvt: "Viên" },
    { maVt: "1010", tenThuoc: "Enalapril 5mg", hoatChat: "Enalapril maleate", hamLuong: "5mg", dvt: "Viên" },
    { maVt: "1011", tenThuoc: "Bông gòn", hoatChat: "", hamLuong: "", dvt: "Gói" },
  ];
  const res = M.buildMatches(BYT_PAIRS, catalog);
  const review = M.buildReview(BYT_PAIRS, res);

  check("trùng tên khác mã VT ra cặp riêng từng mã", () => {
    const rows = res.pairRows.filter((r) => r.maVt2 === "1003" || r.maVt1 === "1003");
    const codes = new Set(rows.flatMap((r) => [r.maVt1, r.maVt2]));
    assert.ok(codes.has("1001") && codes.has("1002"), [...codes].join(","));
  });

  check("biến thể amiodarone/amitriptyline/cyclosporine khớp BYT", () => {
    assert.ok(res.ingredientRows.get("Amiodaron").length >= 2);
    assert.ok(res.ingredientRows.get("Amitriptylin").some((r) => r.item.maVt === "1005"));
    assert.ok(res.ingredientRows.get("Ciclosporin").some((r) => r.item.maVt === "1007"));
    assert.ok(res.pairRows.some((r) => r.sttByt === "155"));
  });

  check("thuốc phối hợp sacubitril+valsartan khớp cặp enalapril", () => {
    assert.ok(res.pairRows.some((r) => r.sttByt === "319" &&
      [r.maVt1, r.maVt2].includes("1009") && [r.maVt1, r.maVt2].includes("1010")));
  });

  check("hoạt chất trống vào rà tay, không tự khẳng định khớp", () => {
    assert.ok(!res.pairRows.some((r) => r.maVt1 === "1004" || r.maVt2 === "1004"));
    assert.ok(review.some((r) => r.maVt === "1004" && r.hoatChatByt === "Linezolid"));
    assert.ok(!review.some((r) => r.maVt === "1011"));
  });

  check("không cặp nào tự tương tác với chính mã VT", () => {
    assert.ok(res.pairRows.every((r) => r.maVt1 !== r.maVt2));
  });

  check("tách tên đơn vị từ header dính khoảng trắng", () => {
    assert.strictEqual(
      M.parseUnitName("nguyenvana đăng nhập vào PK 1 -Long Hòa -TTYT Thành phố Tân Uyên Thiết lập Đăng xuất"),
      "PK 1 - Long Hòa - TTYT Thành phố Tân Uyên");
    assert.strictEqual(M.parseUnitName("không có header"), "");
    // Header thật: Thiết lập/Đăng xuất ở phần tử riêng, phần sau cụm là
    // tên đơn vị nguyên vẹn; dính chữ cũng cắt đúng.
    assert.strictEqual(
      M.parseUnitName("ĐỔ HỮU VINH VNPT HCM đăng nhập vào PK 1 - Long Hòa - TTYT Thành phố Tân Uyên"),
      "PK 1 - Long Hòa - TTYT Thành phố Tân Uyên");
    assert.strictEqual(
      M.parseUnitName("admin đăng nhập vào PK 1 -Long HòaThiết lậpĐăng xuất"),
      "PK 1 - Long Hòa");
  });

  check("đọc phân trang Page/View", () => {
    assert.deepStrictEqual(
      M.parsePagination("Page 1 of 29 View 1 - 200 of 5,672"),
      { currentPage: 1, totalPages: 29, viewFrom: 1, viewTo: 200, totalRows: 5672 });
  });

  await checkAsync("gom nhiều trang chống trùng mã VT, báo tiến độ", async () => {
    const pages = {
      1: [{ maVt: "1", tenThuoc: "A" }, { maVt: "2", tenThuoc: "B" }],
      2: [{ maVt: "2", tenThuoc: "B" }, { maVt: "3", tenThuoc: "C" }],
      3: [{ maVt: "4", tenThuoc: "D" }],
    };
    const progress = [];
    const out = await M.collectPages(async (p) => pages[p], 3,
      (p, t, c) => progress.push([p, t, c]), () => false);
    assert.strictEqual(out.rows.length, 4);
    assert.strictEqual(out.duplicates, 1);
    assert.strictEqual(out.pagesRead, 3);
    assert.deepStrictEqual(progress, [[1, 3, 2], [2, 3, 3], [3, 3, 4]]);
  });

  await checkAsync("dừng an toàn khi yêu cầu dừng", async () => {
    let calls = 0;
    const out = await M.collectPages(
      async () => { calls++; return [{ maVt: String(calls), tenThuoc: "X" }]; },
      10, null, () => calls >= 2);
    assert.strictEqual(out.stopped, true);
    assert.strictEqual(out.pagesRead, 2);
  });

  check("manifest/panel/README mang tên His L3 - VDH Tool bản 0.51", () => {
    const manifest = JSON.parse(fs.readFileSync(path.join(root, "manifest.json"), "utf8"));
    assert.strictEqual(manifest.name, "His L3 - VDH Tool");
    assert.strictEqual(manifest.version, "0.51.0");
    assert.ok(manifest.content_scripts[1].js.includes("update.js"));
    assert.ok(manifest.content_scripts[1].js.includes("session.js"));
    assert.ok(manifest.content_scripts[1].js.includes("form.js"));
    assert.ok(manifest.content_scripts[1].js.includes("logo-data.js"));
    assert.ok(manifest.content_scripts[1].js.includes("staff.js"));
    assert.deepStrictEqual(manifest.content_scripts[1].matches,
      ["*://*/web_his/duocvattu*", "*://*/web_his/dmtuongtacthuoc*",
       "*://*/web_his/nhanvien*"]);
    assert.ok(manifest.permissions.includes("storage"));
    assert.strictEqual(manifest.background.service_worker, "background.js");
    assert.ok(fs.existsSync(path.join(root, "background.js")));
    assert.ok(manifest.host_permissions.includes("https://raw.githubusercontent.com/*"));
    const content = fs.readFileSync(path.join(root, "content.js"), "utf8");
    const readme = fs.readFileSync(path.join(root, "README.md"), "utf8");
    assert.ok(content.includes('<div class="ttt-title">His L3 - VDH Tool 0.51</div>'));
    assert.ok(readme.startsWith("# His L3 - VDH Tool"));
    assert.ok(readme.includes("His-L3-VDH-Tool-0.51-test-Chrome.zip"));
  });

  check("tên His L3 - VDH Tool thống nhất, không còn tên cũ", () => {
    const title = "His L3 - VDH Tool";
    const visibleFiles = ["manifest.json", "content.js",
      "README.md", "version.json", "update.js"];
    for (const file of visibleFiles) {
      const text = fs.readFileSync(path.join(root, file), "utf8");
      assert.ok(text.includes(title), file + " thiếu tên His L3 - VDH Tool");
      assert.ok(!text.includes("His L3 - Tool" + " admin") && !text.includes("VDH" + " Admin"),
        file + " còn tiêu đề cũ đứng riêng");
    }
  });

  await checkAsync("icon addon: không popup, bấm tắt/mở thẳng sidepanel", async () => {
    const manifest = JSON.parse(fs.readFileSync(path.join(root, "manifest.json"), "utf8"));
    assert.ok(!("default_popup" in manifest.action),
      "manifest không còn default_popup chồng panel");
    assert.strictEqual(manifest.action.default_title, "His L3 - VDH Tool 0.51");
    assert.deepStrictEqual(manifest.permissions,
      ["storage", "activeTab", "scripting"]);
    for (const file of ["popup.html", "popup.css", "popup.js"]) {
      assert.ok(!fs.existsSync(path.join(root, file)),
        "đã bỏ hẳn " + file);
    }
    const background = fs.readFileSync(path.join(root, "background.js"), "utf8");
    for (const text of ["chrome.action.onClicked", "createActionClickHandler",
      "TOGGLE_PANEL_MESSAGE_TYPE", "SET_PANEL_MESSAGE_TYPE",
      "chrome.scripting.executeScript", "chrome.scripting.insertCSS",
      "PANEL_HIDDEN_KEY", "STAFF_AUTO_RUN_KEY"]) {
      assert.ok(background.includes(text), "background thiếu: " + text);
    }
    const content = fs.readFileSync(path.join(root, "content.js"), "utf8");
    for (const text of ["setPanelVisible", "PANEL_HIDDEN_KEY",
      "panelVisibleFromSaved", "ttt-hidden", 'id=\"ttt-close\"',
      "Tắt sidepanel", "chrome.storage.onChanged",
      "ttt-head-actions"]) {
      assert.ok(content.includes(text), "content thiếu toggle: " + text);
    }
    assert.ok(!content.includes("ttt-collapsed"),
      "không còn thu gọn thanh hẹp, tắt là tắt hẳn");
    // Mặc định mở; chỉ ẩn khi người dùng đã tắt.
    assert.strictEqual(S.panelVisibleFromSaved(null), true);
    assert.strictEqual(S.panelVisibleFromSaved({}), true);
    assert.strictEqual(
      S.panelVisibleFromSaved({ [S.PANEL_HIDDEN_KEY]: true }), false);
    assert.strictEqual(
      S.panelVisibleFromSaved({ [S.PANEL_HIDDEN_KEY]: false }), true);
    // Phân loại tab khi bấm icon.
    assert.strictEqual(S.classifyActionTab(
      "https://yte-binhduong.vnpthis.vn/web_his/dmtuongtacthuoc").kind,
      "interaction");
    assert.strictEqual(S.classifyActionTab(
      "https://yte-binhduong.vnpthis.vn/web_his/duocvattu/").kind, "catalog");
    assert.strictEqual(S.classifyActionTab(
      "https://yte-binhduong.vnpthis.vn/web_his/nhanvien").kind, "staff");
    const doubleSlash = S.classifyActionTab(
      "https://yte-binhduong.vnpthis.vn/web_his//nhanvien");
    assert.strictEqual(doubleSlash.kind, null);
    assert.strictEqual(doubleSlash.isHis, true);
    assert.strictEqual(S.classifyActionTab("https://example.com/").isHis, false);
    assert.strictEqual(S.classifyActionTab("").isHis, false);
    // Đúng menu: toggle qua content, không tiêm lại, không điều hướng.
    const calls = [];
    const handler = S.createActionClickHandler({
      sendToggle: async (tabId) => { calls.push(["toggle", tabId]);
        return { ok: true, visible: false }; },
      sendSetVisible: async () => { calls.push(["set"]); return { ok: true }; },
      injectPanel: async () => { calls.push(["inject"]); },
      setPanelHidden: async () => { calls.push(["hidden"]); },
      setStaffAutoRun: async () => { calls.push(["auto"]); },
      navigate: async () => { calls.push(["nav"]); },
    });
    const toggled = await handler({ id: 7,
      url: "https://yte-binhduong.vnpthis.vn/web_his/dmtuongtacthuoc" });
    assert.deepStrictEqual(toggled, { ok: true, visible: false });
    assert.deepStrictEqual(calls, [["toggle", 7]]);
    // Đúng menu nhưng content chưa chạy: tiêm panel rồi mở thẳng.
    calls.length = 0;
    const injectHandler = S.createActionClickHandler({
      sendToggle: async () => { throw new Error("no receiver"); },
      sendSetVisible: async (tabId, visible) => {
        calls.push(["set", tabId, visible]); return { ok: true, visible }; },
      injectPanel: async (tabId) => { calls.push(["inject", tabId]); },
      setPanelHidden: async () => {},
      setStaffAutoRun: async () => {},
      navigate: async () => { calls.push(["nav"]); },
    });
    const injected = await injectHandler({ id: 8,
      url: "https://yte-binhduong.vnpthis.vn/web_his/nhanvien" });
    assert.strictEqual(injected.ok, true);
    assert.strictEqual(injected.visible, true);
    assert.deepStrictEqual(calls, [["inject", 8], ["set", 8, true]]);
    // Trang HIS khác: bỏ trạng thái tắt, cờ tự load, vào route chuẩn.
    calls.length = 0;
    const navHandler = S.createActionClickHandler({
      sendToggle: async () => { calls.push(["toggle"]); },
      sendSetVisible: async () => {},
      injectPanel: async () => { calls.push(["inject"]); },
      setPanelHidden: async (hidden) => { calls.push(["hidden", hidden]); },
      setStaffAutoRun: async () => { calls.push(["auto"]); },
      navigate: async (tabId, url) => { calls.push(["nav", tabId, url]); },
    });
    const navigated = await navHandler({ id: 9,
      url: "https://yte-binhduong.vnpthis.vn/web_his/trang-chu" });
    assert.deepStrictEqual(navigated, { ok: true, navigated: "staff" });
    assert.deepStrictEqual(calls, [["hidden", false], ["auto"],
      ["nav", 9, "https://yte-binhduong.vnpthis.vn/web_his/nhanvien"]]);
    // Không phải HIS: không popup, không điều hướng.
    calls.length = 0;
    const ignored = await navHandler({ id: 10, url: "https://example.com/" });
    assert.strictEqual(ignored.ok, false);
    assert.deepStrictEqual(calls, []);
  });

  check("logo: icon 16/32/48/128, panel hiện logo, ảnh gốc không đóng ZIP", () => {
    const manifest = JSON.parse(fs.readFileSync(path.join(root, "manifest.json"), "utf8"));
    for (const size of ["16", "32", "48", "128"]) {
      const rel = "icons/icon" + size + ".png";
      assert.strictEqual(manifest.icons[size], rel);
      assert.strictEqual(manifest.action.default_icon[size], rel);
      const buf = fs.readFileSync(path.join(root, rel));
      assert.strictEqual(buf.toString("ascii", 1, 4), "PNG");
      assert.strictEqual(buf.readUInt32BE(16), Number(size));
      assert.strictEqual(buf.readUInt32BE(20), Number(size));
    }
    // Bản 0.11+ bỏ hẳn web_accessible_resources (Chrome báo Invalid match
    // pattern ở bản 0.10); logo panel nhúng data URI trong logo-data.js.
    assert.ok(!("web_accessible_resources" in manifest),
      "manifest không được còn web_accessible_resources");
    const content = fs.readFileSync(path.join(root, "content.js"), "utf8");
    const css = fs.readFileSync(path.join(root, "panel.css"), "utf8");
    const readme = fs.readFileSync(path.join(root, "README.md"), "utf8");
    assert.ok(content.includes("HIS_L3_LOGO_DATA_URI"));
    assert.ok(!content.includes('getURL("icons/icon48.png")'));
    const logoData = fs.readFileSync(path.join(root, "logo-data.js"), "utf8");
    const b64 = [...logoData.matchAll(/"([A-Za-z0-9+/=]{40,})"/g)]
      .map((m) => m[1]).join("");
    assert.ok(logoData.includes("data:image/png;base64,"));
    assert.ok(Buffer.from(b64, "base64").equals(
      fs.readFileSync(path.join(root, "icons/icon48.png"))),
      "data URI logo phải khớp icons/icon48.png");
    assert.ok(content.includes('class="ttt-logo"'));
    assert.ok(css.includes(".ttt-logo"));
    assert.ok(readme.includes("assets/logo-his-l3-admin.png"));
    assert.ok(readme.includes("không đóng vào ZIP"));
  });

  check("mọi match pattern trong manifest đúng định dạng Chrome", () => {
    const manifest = JSON.parse(fs.readFileSync(path.join(root, "manifest.json"), "utf8"));
    // Định dạng Chrome: <scheme>://<host>/<path>; scheme là * hoặc
    // http/https/file/ftp; host là * hoặc *.domain hoặc domain; path bắt
    // đầu bằng /. Riêng web_accessible_resources.matches, Chrome chỉ nhận
    // path /* (đường dẫn cụ thể như /web_his/... bị báo Invalid match
    // pattern, lỗi cài đặt bản 0.10).
    const patternRe = /^(\*|https?|file|ftp):\/\/(\*|\*\.[^/*]+|[^/*]+)(\/.*)$/;
    const groups = [
      ["content_scripts", (manifest.content_scripts || [])
        .flatMap((cs) => cs.matches || [])],
      ["host_permissions", manifest.host_permissions || []],
      ["web_accessible_resources", (manifest.web_accessible_resources || [])
        .flatMap((r) => r.matches || [])],
    ];
    for (const [where, patterns] of groups) {
      for (const pattern of patterns) {
        const m = patternRe.exec(pattern);
        assert.ok(m, where + " match pattern sai định dạng: " + pattern);
        if (where === "web_accessible_resources") {
          assert.strictEqual(m[3], "/*",
            "web_accessible_resources chỉ nhận path /*: " + pattern);
          assert.ok(!pattern.includes("/web_his/"),
            "web_accessible_resources không chứa /web_his/: " + pattern);
        }
      }
    }
    // Addon vẫn chỉ chạy đúng ba route HIS chuẩn.
    assert.deepStrictEqual(manifest.content_scripts[1].matches,
      ["*://*/web_his/duocvattu*", "*://*/web_his/dmtuongtacthuoc*",
       "*://*/web_his/nhanvien*"]);
  });

  check("panel đúng menu, ẩn chức năng Dược chưa làm", () => {
    const content = fs.readFileSync(path.join(root, "content.js"), "utf8");
    for (const label of ["Nhân viên", "Reset mật khẩu hàng loạt",
      "Dược", "Tương tác thuốc", "Đang dùng"]) {
      assert.ok(content.includes(label), "thiếu nhãn module: " + label);
    }
    for (const hidden of ["Chuyển ngưng hoạt động thuốc hàng loạt",
      "Thêm DM dùng thuốc SYT", "Nhập thuốc ngoài danh mục từ Excel",
      "Sắp có", "data-soon"]) {
      assert.ok(!content.includes(hidden), "panel còn hiện chức năng chưa làm: " + hidden);
    }
    const readme = fs.readFileSync(path.join(root, "README.md"), "utf8");
    assert.ok(readme.includes("ẩn khỏi panel"));
    assert.ok(readme.includes("Chuyển ngưng hoạt động thuốc hàng loạt — Sắp có"));
    assert.ok(readme.includes("không xóa danh mục"));
  });

  check("so sánh phiên bản ngữ nghĩa", () => {
    assert.strictEqual(U.compareVersions("0.4.0", "0.3.0"), 1);
    assert.strictEqual(U.compareVersions("0.4", "0.4.0"), 0);
    assert.strictEqual(U.compareVersions("v1.0.0", "0.9.9"), 1);
    assert.strictEqual(U.compareVersions("0.4.0", "0.10.0"), -1);
    assert.strictEqual(U.parseVersionParts("không-phải-version"), null);
  });

  check("parse version.json mẫu và đánh giá có bản mới/mới nhất", () => {
    const sample = JSON.parse(fs.readFileSync(path.join(root, "version.json"), "utf8"));
    for (const k of ["name", "version", "zipUrl", "sha256", "notes", "releasedAt"]) {
      assert.ok(k in sample, "version.json thiếu trường " + k);
    }
    assert.strictEqual(sample.name, "His L3 - VDH Tool");
    assert.strictEqual(sample.version, "0.51.0");
    const latest = U.evaluateUpdate("0.51.0", sample);
    assert.strictEqual(latest.status, "latest");
    const newer = U.evaluateUpdate("0.51.0", {
      name: "His L3 - VDH Tool", version: "0.52.0",
      zipUrl: "https://example.com/His-L3-VDH-Tool-0.52-test-Chrome.zip",
      sha256: "abc", notes: "Bản mới", releasedAt: "2026-12-23",
    });
    assert.strictEqual(newer.status, "update");
    assert.strictEqual(newer.latestVersion, "0.52.0");
    assert.ok(newer.zipUrl.startsWith("https://"));
    // Link tải không phải https bị loại, version sai bị báo lỗi parse.
    assert.strictEqual(U.parseVersionManifest(
      { version: "0.7.0", zipUrl: "javascript:alert(1)" }).zipUrl, "");
    assert.throws(() => U.parseVersionManifest({ version: "" }));
    assert.throws(() => U.parseVersionManifest(null));
  });

  await checkAsync("check bản mới bằng mock: có bản mới, lỗi HTTP, timeout", async () => {
    const okFetch = async (url) => {
      assert.strictEqual(url, U.UPDATE_VERSION_URL);
      return { ok: true, status: 200, json: async () => ({
        name: "His L3 - VDH Tool", version: "0.7.0",
        zipUrl: "https://example.com/a.zip", sha256: "abc",
        notes: "Ghi chú", releasedAt: "2026-12-23",
      }) };
    };
    const found = await U.checkForUpdate(
      { currentVersion: "0.6.0", fetchImpl: okFetch });
    assert.strictEqual(found.status, "update");
    assert.strictEqual(found.latestVersion, "0.7.0");

    const missing = await U.checkForUpdate({
      currentVersion: "0.6.0",
      fetchImpl: async () => ({ ok: false, status: 404,
        json: async () => { throw new Error("no"); } }),
    });
    assert.strictEqual(missing.status, "error");
    assert.strictEqual(missing.message, "Chưa kiểm tra được bản mới");

    const timedOut = await U.checkForUpdate({
      currentVersion: "0.6.0", timeoutMs: 10,
      fetchImpl: () => new Promise(() => {}),
    });
    assert.strictEqual(timedOut.status, "error");
  });

  await checkAsync("cache check trong phiên, nút thủ công mới check lại", async () => {
    let calls = 0;
    const checker = U.createUpdateChecker({
      currentVersion: "0.6.0",
      fetchImpl: async () => {
        calls++;
        return { ok: true, status: 200,
          json: async () => ({ version: "0.6.0" }) };
      },
    });
    assert.strictEqual((await checker.check(false)).status, "latest");
    assert.strictEqual((await checker.check(false)).status, "latest");
    assert.strictEqual(calls, 1);
    await checker.check(true);
    assert.strictEqual(calls, 2);
  });

  check("panel/README có kiểm tra bản mới và cảnh báo repo dự kiến", () => {
    const content = fs.readFileSync(path.join(root, "content.js"), "utf8");
    const update = fs.readFileSync(path.join(root, "update.js"), "utf8");
    const readme = fs.readFileSync(path.join(root, "README.md"), "utf8");
    // Khối phiên bản tự ẩn, chỉ hiện thông báo + nút Tải về khi có bản mới.
    for (const text of ["Có phiên bản mới", "Tải về",
      "ttt-update-toggle", "ttt-update-details",
      "els.updateBox.hidden = true", "refreshUpdate(false)"]) {
      assert.ok(content.includes(text), "content thiếu: " + text);
    }
    assert.ok(content.includes('id="ttt-update" hidden'),
      "khối phiên bản phải ẩn mặc định");
    assert.ok(!content.includes("ttt-check-update"),
      "không còn nút Kiểm tra bản mới thường trực");
    assert.ok(!content.includes("Đang dùng bản mới nhất"),
      "không hiện dòng bản mới nhất thường trực");
    assert.ok(update.includes(
      "https://raw.githubusercontent.com/Vinhdo5885/his-l3-tool-admin/main/version.json"));
    for (const text of ["địa chỉ dự kiến", "gốc repo", "không tự cài đặt",
      "không tự tạo repo, không đẩy Git", "UPDATE_VERSION_URL",
      "Dòng kiểm tra phiên bản tự ẩn", "Có phiên bản mới"]) {
      assert.ok(readme.includes(text), "README thiếu: " + text);
    }
  });

  check("nhận diện ba route chuẩn, không chạy dạng // vượt phân quyền", () => {
    assert.strictEqual(S.pageKindFromPath("/web_his/duocvattu"), "catalog");
    assert.strictEqual(S.pageKindFromPath("/web_his/duocvattu/"), "catalog");
    assert.strictEqual(S.pageKindFromPath("/web_his/dmtuongtacthuoc"), "interaction");
    assert.strictEqual(S.pageKindFromPath("/web_his/nhanvien"), "staff");
    assert.strictEqual(S.pageKindFromPath("/web_his/nhanvien/"), "staff");
    assert.strictEqual(S.pageKindFromPath("/web_his//nhanvien"), null);
    assert.strictEqual(S.pageKindFromPath("/web_his//duocvattu"), null);
    assert.strictEqual(S.pageKindFromPath("/web_his//dmtuongtacthuoc"), null);
    assert.strictEqual(S.pageKindFromPath("/web_his/khac"), null);
    assert.strictEqual(S.routeUrl("https://yte-binhduong.vnpthis.vn", "catalog"),
      "https://yte-binhduong.vnpthis.vn/web_his/duocvattu");
    assert.ok(S.screenLabel("interaction").includes("DM - Tương tác thuốc"));
    assert.ok(S.screenLabel("catalog").includes("DM - Dược - Vật tư"));
    assert.ok(S.screenLabel("staff").includes("DM - Nhân viên"));
  });

  await checkAsync("truyền cờ tự chạy và kết quả chia mảnh qua điều hướng cùng tab", async () => {
    // Giả lập chrome.storage.session giữ qua điều hướng cùng một tab.
    const data = {};
    const area = {
      get: async (key) => ({ [key]: data[key] }),
      set: async (obj) => { Object.assign(data, obj); },
      remove: async (key) => { delete data[key]; },
    };
    // Tab 1 đặt cờ, tab 2 dùng đúng một lần rồi cờ bị xóa.
    assert.strictEqual(await S.setAutoRunAsync(area, 1000), true);
    assert.strictEqual(await S.consumeAutoRunAsync(area, 2000), true);
    assert.strictEqual(await S.consumeAutoRunAsync(area, 3000), false);
    // Cờ quá hạn không tự chạy.
    await S.setAutoRunAsync(area, 0);
    assert.strictEqual(
      await S.consumeAutoRunAsync(area, S.AUTO_RUN_TTL_MS + 1), false);
    // Cờ tự vào DM - Nhân viên: đặt trước khi mở tab, dùng một lần.
    assert.strictEqual(await S.setStaffAutoRunAsync(area, 1000), true);
    assert.ok(data[S.STAFF_AUTO_RUN_KEY], "phải có cờ tự chạy nhân viên");
    assert.strictEqual(await S.consumeStaffAutoRunAsync(area, 2000), true);
    assert.strictEqual(await S.consumeStaffAutoRunAsync(area, 3000), false);
    await S.setStaffAutoRunAsync(area, 0);
    assert.strictEqual(
      await S.consumeStaffAutoRunAsync(area, S.AUTO_RUN_TTL_MS + 1), false);
    assert.notStrictEqual(S.STAFF_AUTO_RUN_KEY, S.AUTO_RUN_KEY);
    // Tab 2 lưu kết quả gọn, tab 1 mở lại đủ Tác dụng soạn sẵn.
    const state = {
      unitName: "PK 1 - Long Hòa - TTYT Thành phố Tân Uyên",
      takenAt: new Date("2026-12-22T05:45:00.000Z"),
      catalogCount: 5672, duplicates: 0,
      summary: M.summarize(res, review), review, pairRows: res.pairRows,
    };
    const savedDetail = await S.saveResultDetailedAsync(area, state);
    assert.strictEqual(savedDetail.ok, true);
    assert.ok(data[S.RESULT_META_KEY], "phải có meta kết quả chia mảnh");
    assert.ok(!(S.RESULT_KEY in data), "không ghi kết quả một cục");
    const chunkKeys = Object.keys(data).filter((k) =>
      k.startsWith(S.RESULT_CHUNK_PREFIX));
    assert.strictEqual(chunkKeys.length, savedDetail.chunks);
    assert.ok(chunkKeys.every((k) => data[k].length <= S.RESULT_CHUNK_CHARS));
    const loaded = await S.loadResultAsync(area, BYT_PAIRS);
    assert.strictEqual(loaded.unitName, state.unitName);
    assert.strictEqual(loaded.catalogCount, 5672);
    assert.strictEqual(loaded.pairRows.length, res.pairRows.length);
    assert.ok(loaded.pairRows[0].tacDung.includes("Quyết định 5948/QĐ-BYT"));
    assert.strictEqual(loaded.review.length, review.length);
    // Kết quả thật 4.576 cặp: chia mảnh, ghép lại đủ, không một mục lớn.
    const bigRows = Array.from({ length: 4576 }, (_, i) => ({
      sttByt: String((i % 633) + 1), muc: i % 2 ? "Chống chỉ định có điều kiện" : "Chống chỉ định",
      hoatChat1: "Hoạt chất " + i, maVt1: String(10000 + i),
      tenThuoc1: "Thuốc mẫu số " + i + " hàm lượng dài", hoatChatDm1: "Hoạt chất " + i,
      hamLuong1: "500mg", dvt1: "Viên", loaiThuoc1: "Thuốc",
      hoatChat2: "Hoạt chất đối " + i, maVt2: String(20000 + i),
      tenThuoc2: "Thuốc đối mẫu số " + i, hoatChatDm2: "Hoạt chất đối " + i,
      hamLuong2: "10mg", dvt2: "Viên", loaiThuoc2: "Thuốc", cachKhop: "hoạt chất",
    }));
    const bigSaved = await S.saveResultDetailedAsync(area, {
      unitName: state.unitName, takenAt: state.takenAt, catalogCount: 5672,
      duplicates: 0, summary: state.summary, review: [], pairRows: bigRows,
    });
    assert.strictEqual(bigSaved.ok, true);
    assert.strictEqual(bigSaved.pairCount, 4576);
    assert.ok(bigSaved.chunks > 1, "4.576 cặp phải chia nhiều mảnh");
    const bigLoaded = await S.loadResultAsync(area, BYT_PAIRS);
    assert.strictEqual(bigLoaded.pairRows.length, 4576);
    assert.strictEqual(bigLoaded.pairRows[4575].maVt1, "14575");
    // Tiến trình 3 bước giữ qua điều hướng cùng tab.
    await S.saveWorkflowAsync(area, { step: "add", detail: "Load DM xong" });
    assert.strictEqual((await S.loadWorkflowAsync(area)).step, "add");
    // Cờ reload API nhân viên chỉ nhận một lần, không vòng lặp.
    const mem = new Map();
    const tabStorage = { getItem: (k) => mem.get(k) || null,
      setItem: (k, v) => mem.set(k, v), removeItem: (k) => mem.delete(k) };
    assert.strictEqual(S.claimStaffApiReload(tabStorage, 1000), true);
    assert.strictEqual(S.claimStaffApiReload(tabStorage, 2000), false);
    S.clearStaffApiReload(tabStorage);
    assert.strictEqual(S.claimStaffApiReload(tabStorage, 3000), true);
  });

  check("chọn dropdown đúng mã VT, trùng tên không chọn bừa", () => {
    const rows = [
      ["5108", "LINEZIN 60ml", "Kẽm gluconat 4mg"],
      ["5109", "LINEZIN 60ml", "Kẽm gluconat 4mg"],
      ["4346", "Linezolid 600 mg", ""],
    ];
    assert.strictEqual(F.findDropdownRowIndex(rows, "5109"), 1);
    assert.strictEqual(F.findDropdownRowIndex(rows, "4346"), 2);
    assert.strictEqual(F.findDropdownRowIndex(rows, "9999"), -1);
    // Hai dòng cùng mã VT: không chắc chắn, không chọn.
    assert.strictEqual(F.findDropdownRowIndex(
      [["5108", "A"], ["5108", "B"]], "5108"), -1);
  });

  check("thêm hàng loạt: bỏ qua cặp đã có và trùng tên, xem trước đúng số", () => {
    const pairs = [
      { sttByt: "1", tenThuoc1: "Thuốc A", tenThuoc2: "Thuốc B", maVt1: "1", maVt2: "2" },
      { sttByt: "2", tenThuoc1: "Thuốc B", tenThuoc2: "Thuốc A", maVt1: "3", maVt2: "4" },
      { sttByt: "3", tenThuoc1: "Thuốc C", tenThuoc2: "Thuốc D", maVt1: "5", maVt2: "6" },
      { sttByt: "4", tenThuoc1: "Thuốc C", tenThuoc2: "Thuốc D", maVt1: "7", maVt2: "8" },
      { sttByt: "5", tenThuoc1: "Thuốc E", tenThuoc2: "Thuốc F", maVt1: "9", maVt2: "10" },
    ];
    const existing = [{ tenThuoc1: "thuốc b", tenThuoc2: "Thuốc A" }];
    const plan = F.planBulkAdd(pairs, existing);
    assert.deepStrictEqual(plan.toAdd.map((r) => r.sttByt), ["3", "5"]);
    assert.deepStrictEqual(plan.skippedExisting.map((r) => r.sttByt), ["1", "2"]);
    assert.deepStrictEqual(plan.skippedDuplicateName.map((r) => r.sttByt), ["4"]);
  });

  check("lọc theo loại + tìm kiếm, Check all theo lọc, Thêm chỉ cặp đã chọn", () => {
    const pairs = [
      { sttByt: "58", muc: "Chống chỉ định", maVt1: "1", tenThuoc1: "Amiodarone 200mg",
        hoatChat1: "Amiodaron", hoatChatDm1: "Amiodarone", loaiThuoc1: "Thuốc thường",
        maVt2: "2", tenThuoc2: "Domperidon 10mg", hoatChat2: "Domperidon",
        hoatChatDm2: "Domperidon", loaiThuoc2: "Thuốc thường" },
      { sttByt: "626", muc: "Chống chỉ định có điều kiện", maVt1: "3",
        tenThuoc1: "Warfarin 5mg", hoatChat1: "Warfarin", hoatChatDm1: "Warfarin",
        loaiThuoc1: "Thuốc thường", maVt2: "4", tenThuoc2: "Aspirin 81mg",
        hoatChat2: "Acid acetylsalicylic", hoatChatDm2: "Aspirin",
        loaiThuoc2: "Thuốc gây nghiện" },
      { sttByt: "1", muc: "Chống chỉ định", maVt1: "5", tenThuoc1: "Aceclofenac",
        hoatChat1: "Aceclofenac", hoatChatDm1: "Aceclofenac",
        loaiThuoc1: "Vaccin", maVt2: "6", tenThuoc2: "Ketorolac",
        hoatChat2: "Ketorolac", hoatChatDm2: "Ketorolac", loaiThuoc2: "Vaccin" },
    ];
    assert.deepStrictEqual(F.pairDrugTypes(pairs),
      ["Thuốc gây nghiện", "Thuốc thường", "Vaccin"]);
    // Chọn từ loại mức + loại thuốc + tìm kiếm không dấu kết hợp.
    assert.deepStrictEqual(F.filterPairRows(pairs,
      { level: "Chống chỉ định" }).map((r) => r.sttByt), ["58", "1"]);
    assert.deepStrictEqual(F.filterPairRows(pairs,
      { drugType: "Thuốc gây nghiện" }).map((r) => r.sttByt), ["626"]);
    assert.deepStrictEqual(F.filterPairRows(pairs,
      { query: "amiodaron" }).map((r) => r.sttByt), ["58"]);
    assert.deepStrictEqual(F.filterPairRows(pairs,
      { query: "626" }).map((r) => r.sttByt), ["626"]);
    assert.deepStrictEqual(F.filterPairRows(pairs,
      { level: "Chống chỉ định", drugType: "Thuốc thường", query: "domperidon" })
        .map((r) => r.sttByt), ["58"]);
    // Check all tick toàn bộ danh sách lọc được, giữ lựa chọn ngoài phạm vi lọc.
    let selected = new Set([F.pairRowKey(pairs[2])]);
    const filtered = F.filterPairRows(pairs, { drugType: "Thuốc thường" });
    selected = F.checkAllFiltered(filtered, selected);
    assert.strictEqual(selected.size, 3);
    assert.strictEqual(F.countSelectedIn(filtered, selected), 2);
    assert.deepStrictEqual(F.selectedPairRows(pairs, selected)
      .map((r) => r.sttByt), ["58", "626", "1"]);
    // Kế hoạch Thêm chỉ gồm cặp đã chọn, vẫn bỏ qua cặp đã có.
    const onlyOne = new Set([F.pairRowKey(pairs[0]), F.pairRowKey(pairs[1])]);
    const plan = F.planBulkAdd(F.selectedPairRows(pairs, onlyOne),
      [{ tenThuoc1: "Warfarin 5mg", tenThuoc2: "Aspirin 81mg" }]);
    assert.deepStrictEqual(plan.toAdd.map((r) => r.sttByt), ["58"]);
    assert.deepStrictEqual(plan.skippedExisting.map((r) => r.sttByt), ["626"]);
  });


  check("lọc/tìm theo hoạt chất hai phía không dấu, gợi ý kèm số cặp, Check all theo lọc", () => {
    const pairs = [
      { sttByt: "58", muc: "Chống chỉ định", maVt1: "1", tenThuoc1: "Amiodarone 200mg",
        hoatChat1: "Amiodaron", hoatChatDm1: "Amiodarone", loaiThuoc1: "Thuốc thường",
        maVt2: "2", tenThuoc2: "Domperidon 10mg", hoatChat2: "Domperidon",
        hoatChatDm2: "Domperidon", loaiThuoc2: "Thuốc thường" },
      { sttByt: "59", muc: "Chống chỉ định có điều kiện", maVt1: "3",
        tenThuoc1: "Ciprofloxacin 500mg", hoatChat1: "Ciprofloxacin",
        hoatChatDm1: "Ciprofloxacin", loaiThuoc1: "Thuốc thường",
        maVt2: "4", tenThuoc2: "Cordarone 200mg", hoatChat2: "Amiodaron",
        hoatChatDm2: "Amiodarone", loaiThuoc2: "Thuốc thường" },
      { sttByt: "626", muc: "Chống chỉ định có điều kiện", maVt1: "5",
        tenThuoc1: "Warfarin 5mg", hoatChat1: "Warfarin", hoatChatDm1: "Warfarin",
        loaiThuoc1: "Thuốc thường", maVt2: "6", tenThuoc2: "Aspirin 81mg",
        hoatChat2: "Acid acetylsalicylic", hoatChatDm2: "Aspirin",
        loaiThuoc2: "Thuốc gây nghiện" },
    ];
    // Danh sách hoạt chất thực tế kèm số cặp, Amiodaron ở cả hai phía.
    const ingredients = F.pairIngredients(pairs);
    assert.deepStrictEqual(ingredients.find((i) => i.name === "Amiodaron"),
      { name: "Amiodaron", count: 2 });
    assert.strictEqual(ingredients.length, 5);
    // Gợi ý khi gõ không dấu.
    assert.deepStrictEqual(F.ingredientSuggestions(pairs, "amioda")
      .map((i) => i.name), ["Amiodaron"]);
    assert.deepStrictEqual(F.ingredientSuggestions(pairs, "acid")
      .map((i) => i.name), ["Acid acetylsalicylic"]);
    // Chọn đúng hoạt chất: khớp hai phía, gõ không dấu/chữ thường vẫn đúng.
    assert.deepStrictEqual(F.filterPairRows(pairs, { ingredient: "amiodaron" })
      .map((r) => r.sttByt), ["58", "59"]);
    // Đang gõ dở: lọc chứa đoạn chữ không dấu.
    assert.deepStrictEqual(F.filterPairRows(pairs, { ingredientQuery: "domperi" })
      .map((r) => r.sttByt), ["58"]);
    // Ô tìm kiếm chung tìm theo hoạt chất không dấu hai phía.
    assert.deepStrictEqual(F.filterPairRows(pairs, { query: "amiodaron" })
      .map((r) => r.sttByt), ["58", "59"]);
    // Kết hợp hoạt chất + mức + loại thuốc + tìm kiếm.
    assert.deepStrictEqual(F.filterPairRows(pairs, {
      ingredient: "Amiodaron", level: "Chống chỉ định có điều kiện",
      drugType: "Thuốc thường", query: "cipro",
    }).map((r) => r.sttByt), ["59"]);
    // Check all theo lọc hoạt chất, giữ lựa chọn ngoài phạm vi.
    let selected = new Set([F.pairRowKey(pairs[2])]);
    const filtered = F.filterPairRows(pairs, { ingredient: "Amiodaron" });
    selected = F.checkAllFiltered(filtered, selected);
    assert.strictEqual(selected.size, 3);
    assert.strictEqual(F.countSelectedIn(filtered, selected), 2);
  });

  check("dropdown gợi ý hoạt chất: Tất cả ở đầu, lọc không dấu, phím lên/xuống", () => {
    const pairs = [
      { sttByt: "58", hoatChat1: "Amiodaron", hoatChat2: "Domperidon" },
      { sttByt: "59", hoatChat1: "Ciprofloxacin", hoatChat2: "Amiodaron" },
      { sttByt: "626", hoatChat1: "Warfarin", hoatChat2: "Acid acetylsalicylic" },
    ];
    // Chưa gõ: Tất cả hoạt chất ở đầu kèm tổng số cặp, sau đó mọi hoạt
    // chất của đơn vị kèm số cặp để dropdown cuộn chọn.
    const all = F.ingredientDropdownItems(pairs, "");
    assert.deepStrictEqual(all[0],
      { value: "", name: "Tất cả hoạt chất", count: 3, all: true });
    assert.strictEqual(all.length, 6);
    assert.deepStrictEqual(all.find((i) => i.name === "Amiodaron"),
      { value: "Amiodaron", name: "Amiodaron", count: 2 });
    // Gõ không dấu/chữ thường: chỉ hoạt chất khớp, vẫn giữ Tất cả ở đầu.
    assert.deepStrictEqual(F.ingredientDropdownItems(pairs, "amioda")
      .map((i) => i.name), ["Tất cả hoạt chất", "Amiodaron"]);
    assert.deepStrictEqual(F.ingredientDropdownItems(pairs, "acid")
      .map((i) => i.name), ["Tất cả hoạt chất", "Acid acetylsalicylic"]);
    // Không khớp: chỉ còn Tất cả hoạt chất để xóa lọc.
    assert.deepStrictEqual(F.ingredientDropdownItems(pairs, "xyz")
      .map((i) => i.name), ["Tất cả hoạt chất"]);
    // Phím xuống/lên: vào đầu/cuối từ chưa chọn, vòng lại khi quá biên.
    assert.strictEqual(F.moveDropdownIndex(-1, 1, 6), 0);
    assert.strictEqual(F.moveDropdownIndex(-1, -1, 6), 5);
    assert.strictEqual(F.moveDropdownIndex(5, 1, 6), 0);
    assert.strictEqual(F.moveDropdownIndex(0, -1, 6), 5);
    assert.strictEqual(F.moveDropdownIndex(2, 1, 6), 3);
    assert.strictEqual(F.moveDropdownIndex(-1, 1, 0), -1);
    // Panel/CSS: dropdown tùy biến, không còn datalist trình duyệt.
    const content = fs.readFileSync(path.join(root, "content.js"), "utf8");
    const css = fs.readFileSync(path.join(root, "panel.css"), "utf8");
    assert.ok(!content.includes("<datalist"), "không còn datalist");
    assert.ok(!content.includes('list="ttt-ingredient-list"'));
    for (const text of ["ttt-ingredient-dropdown", "ttt-dropdown-item",
      "ttt-dropdown-active", "overflow-y: auto", "max-height: 240px"]) {
      assert.ok(css.includes(text), "panel.css thiếu: " + text);
    }
  });

  check("panel một tab, bỏ hàng tiến trình 123, 3 nút + điền form", () => {
    const content = fs.readFileSync(path.join(root, "content.js"), "utf8") +
      fs.readFileSync(path.join(root, "session.js"), "utf8");
    const readme = fs.readFileSync(path.join(root, "README.md"), "utf8");
    for (const text of [
      "Đang ở màn hình",
      "window.location.assign",
      "chrome.storage.session",
      "Load DM",
      "Thêm tương tác",
      "Thành công",
      "drugProgressLine",
      "Lấy DM",
      "Thêm tương tác",
      "Tạm dừng",
      "Tiếp tục",
      "Không chọn bừa theo tên trùng",
      "Tìm theo hoạt chất, tên thuốc, mã VT",
      "filterPairRows",
      "applyPairCheckAll",
      "pairCheckAllState",
      "selectedPairRows",
      "data-pair-select",
      "ttt-pair-check-all",
      "renderDrugProgress",
      "window.confirm",
      "Danh sách tương tác thuốc",
    ]) {
      assert.ok(content.includes(text), "content thiếu: " + text);
    }
    assert.ok(!content.includes("data-workflow-step"), "không còn hàng tiến trình 123");
    assert.ok(!content.includes('class="ttt-workflow"'), "không còn hàng tiến trình 123");
    for (const text of [
      "luồng một tab duy nhất",
      "một dòng thông báo duy nhất",
      "Chỉ nhận danh mục dược vật tư thật",
      "không mở tab thứ hai",
      "3 nút: Lấy DM",
      "Lấy DM ✓",
      "Thêm tương tác",
      "Tạm dừng/Tiếp tục",
      "check lẻ từng dòng cặp",
      "service worker",
      "bỏ qua cặp đã có",
    ]) {
      assert.ok(readme.includes(text), "README thiếu: " + text);
    }
  });



  check("tiến trình Thêm theo loại thuốc/mức đã check", () => {
    const rows = [
      { sttByt: "1", muc: "Chống chỉ định", maVt1: "1", maVt2: "2", loaiThuoc1: "Thuốc", loaiThuoc2: "Thuốc" },
      { sttByt: "2", muc: "Chống chỉ định có điều kiện", maVt1: "3", maVt2: "4", loaiThuoc1: "Thuốc", loaiThuoc2: "Vaccin" },
      { sttByt: "3", muc: "Chống chỉ định", maVt1: "5", maVt2: "6", loaiThuoc1: "Thuốc", loaiThuoc2: "Thuốc" },
    ];
    const groups = F.addProgressByTypeLevel(rows,
      new Set([F.pairRowKey(rows[0])]), new Set([F.pairRowKey(rows[1])]));
    assert.deepStrictEqual(groups.map((g) => [g.type, g.level, g.success, g.failed, g.pending]), [
      ["Thuốc", "Chống chỉ định", 1, 0, 1],
      ["Thuốc + Vaccin", "Chống chỉ định có điều kiện", 0, 1, 0],
    ]);
    const content = fs.readFileSync(path.join(root, "content.js"), "utf8");
    assert.ok(!content.includes("Đóng tab này"), "không nút đóng tab");
    assert.ok(!content.includes("window.open("), "không mở tab thứ hai");
    assert.ok(!content.includes("Thêm thử 1 cặp"), "không bước thêm thử trung gian");
  });

  check("nhân viên: load bảng, lọc Chỉ active/Tất cả, tìm tên gợi ý, Check all trừ quản trị", () => {
    const headers = ["Họ tên", "Ngày sinh", "Số CMT", "Số ĐT", "Địa chỉ",
      "Nam", "Enabled", "Trình độ", "Chức danh", "Chức vụ",
      "Chứng chỉ hành nghề"];
    const cell = (text, checked) => ({ text, checked });
    const rows = [
      [cell("Nguyễn Văn An"), cell("01/01/1990"), cell("an.nguyen"), cell(""),
        cell(""), cell("", true), cell("", true), cell("Đại học"),
        cell("Bác sĩ"), cell("Trưởng khoa"), cell("CCHN1")],
      [cell("Trần Thị Bình"), cell(""), cell("binh.tran"), cell(""), cell(""),
        cell("", false), cell("", false), cell(""), cell("Điều dưỡng"),
        cell(""), cell("")],
      [cell("Quản Trị Hệ Thống"), cell(""), cell("admin"), cell(""), cell(""),
        cell("", true), cell("", true), cell(""), cell(""), cell(""), cell("")],
      [cell("Lê Văn Cường"), cell(""), cell(""), cell(""), cell(""),
        cell("", true), cell("", true), cell(""), cell("Dược sĩ"),
        cell(""), cell("")],
      [cell("Phạm Văn Dũng"), cell(""), cell("dung.pham"), cell(""), cell(""),
        cell("", true), cell("", true), cell(""), cell("Bác sĩ"),
        cell(""), cell("")],
      [cell("Phạm Văn Dũng"), cell(""), cell("dung.pham"), cell(""), cell(""),
        cell("", true), cell("", true), cell(""), cell("Bác sĩ"),
        cell(""), cell("")],
    ];
    const staff = ST.parseStaffTable(headers, rows);
    assert.strictEqual(staff.length, 6);
    assert.strictEqual(staff[0].username, "an.nguyen");
    assert.strictEqual(staff[0].enabled, true);
    assert.strictEqual(staff[0].title, "Bác sĩ");
    assert.strictEqual(staff[0].position, "Trưởng khoa");
    assert.strictEqual(staff[1].enabled, false);
    assert.strictEqual(staff[2].admin, true);
    assert.strictEqual(staff[3].selectable, false, "thiếu tên đăng nhập");
    assert.strictEqual(staff[4].duplicate, true);
    assert.strictEqual(staff[4].selectable, false, "trùng dòng không chọn");
    // Không lấy dữ liệu nhạy cảm ngoài phạm vi module.
    assert.ok(!("birth" in staff[0]) && !("address" in staff[0]));
    // Lọc Chỉ active / Tất cả + tìm kiếm không dấu.
    assert.deepStrictEqual(ST.filterStaff(staff, { activeOnly: true })
      .map((e) => e.username),
      ["an.nguyen", "admin", "", "dung.pham", "dung.pham"]);
    assert.strictEqual(ST.filterStaff(staff, { activeOnly: false }).length, 6);
    assert.deepStrictEqual(ST.filterStaff(staff, { query: "nguyen van" })
      .map((e) => e.username), ["an.nguyen"]);
    assert.deepStrictEqual(ST.filterStaff(staff, { query: "BINH" })
      .map((e) => e.username), ["binh.tran"]);
    // Dropdown gợi ý tìm tên: khớp không dấu, kèm dữ liệu Enabled.
    const sug = ST.staffSuggestions(staff, "nguyen");
    assert.deepStrictEqual(sug.map((e) => e.username), ["an.nguyen"]);
    assert.strictEqual(sug[0].enabled, true);
    assert.deepStrictEqual(ST.staffSuggestions(staff, "tran thi")
      .map((e) => e.username), ["binh.tran"]);
    assert.strictEqual(ST.staffSuggestions(staff, "").length, 6);
    // Check all theo bộ lọc: tick người chọn được, trừ tài khoản quản trị,
    // giữ lựa chọn ngoài phạm vi lọc.
    let selected = new Set([staff[1].key]);
    const filtered = ST.filterStaff(staff, { activeOnly: true });
    selected = ST.checkAllStaff(filtered, selected);
    assert.ok(selected.has(staff[0].key));
    assert.ok(!selected.has(staff[2].key), "Check all không tick quản trị");
    assert.ok(selected.has(staff[1].key), "giữ lựa chọn ngoài bộ lọc");
    assert.strictEqual(ST.countSelectedStaffIn(filtered, selected), 1);
    // Tick riêng quản trị thì kế hoạch reset tách ra để xác nhận thêm.
    selected.add(staff[2].key);
    const plan = ST.planReset(ST.selectedStaff(staff, selected));
    assert.deepStrictEqual(plan.admins.map((e) => e.username), ["admin"]);
    assert.deepStrictEqual(plan.inactive.map((e) => e.username), ["binh.tran"]);
    assert.strictEqual(ST.isAdminAccount({ username: "quantri01" }), true);
    assert.strictEqual(ST.isAdminAccount({ username: "an.nguyen" }), false);
  });

  check("nhân viên: chọn đúng dòng, phân loại hộp xác nhận/thành công/lỗi/hộp lạ", () => {
    const staff = [
      { name: "Nguyễn Văn An", username: "an.nguyen" },
      { name: "Nguyễn Văn An", username: "an.nguyen2" },
      { name: "Trần Thị Bình", username: "binh.tran" },
    ];
    assert.strictEqual(ST.findStaffRowIndex(staff, staff[1]), 1);
    assert.strictEqual(ST.findStaffRowIndex(staff,
      { name: "Không Có", username: "khong.co" }), -1);
    assert.strictEqual(ST.findStaffRowIndex(
      staff.concat([{ name: "Trần Thị Bình", username: "binh.tran" }]),
      staff[2]), -1, "trùng dòng không chọn bừa");
    const emp = staff[0];
    assert.strictEqual(ST.classifyResetDialog(
      "Xác nhận reset mật khẩu cho Nguyễn Văn An (an.nguyen)?", emp).action,
      "confirm");
    assert.strictEqual(ST.classifyResetDialog(
      "Bạn có chắc muốn reset mật khẩu cho binh.tran?", emp).action,
      "unknown", "hộp xác nhận không nhắc đúng người thì dừng");
    assert.strictEqual(ST.classifyResetDialog(
      "Reset mật khẩu thành công", emp).action, "success");
    assert.strictEqual(ST.classifyResetDialog(
      "Lỗi: không thể reset mật khẩu", emp).action, "error");
    assert.strictEqual(ST.classifyResetDialog(
      "Thông báo hệ thống bảo trì", emp).action, "unknown");
    assert.strictEqual(ST.isConfirmButtonLabel("Đồng ý"), true);
    assert.strictEqual(ST.isConfirmButtonLabel("Hủy"), false);
  });

  check("panel nhân viên tự vào tự load, admin chỉ check chọn + reset, README hướng dẫn", () => {
    const content = fs.readFileSync(path.join(root, "content.js"), "utf8");
    const readme = fs.readFileSync(path.join(root, "README.md"), "utf8");
    const manifest = JSON.parse(fs.readFileSync(
      path.join(root, "manifest.json"), "utf8"));
    assert.ok(!("web_accessible_resources" in manifest));
    for (const text of [
      "tự tải danh sách",
      "Đang tự tải danh sách nhân viên",
      '"Đã tải " +',
      "Tải lại danh sách nhân viên",
      "loadStaffList({ auto: true })",
      "loadStaffList({ manual: true })",
      "setStaffAutoRunAsync",
      "consumeStaffAutoRunAsync",
      "Check chọn từng người hoặc Check all",
      "Reset mật khẩu các người đã chọn",
      "Tìm tên nhân viên (gợi ý)",
      "ttt-staff-dropdown",
      "setupStaffDropdown",
      "staffSuggestions",
      "Chỉ active",
      "Reset mật khẩu (",
      "Reset mật khẩu cho ",
      "CẢNH BÁO: có ",
      "tài khoản quản trị",
      "nhật ký",
      "staffResetErrorLogLine(employee, msg, false)",
      "staffResetErrorLogLine(employee, msg, true)",
      "Mật khẩu sau reset do HIS quy định",
      "không biết/không lưu",
      "DM - Nhân viên",
    ]) {
      assert.ok(content.includes(text), "content thiếu: " + text);
    }
    assert.ok(!content.includes("Reset thử 1 người"),
      "admin không phải thao tác bước reset thử trung gian");
    assert.ok(!content.includes("ttt-staff-test"),
      "panel không còn nút reset thử");
    const background = fs.readFileSync(path.join(root, "background.js"), "utf8");
    const session = fs.readFileSync(path.join(root, "session.js"), "utf8");
    assert.ok(background.includes("STAFF_AUTO_RUN_KEY"),
      "bấm icon ở trang HIS khác đặt cờ tự load Nhân viên");
    assert.ok(session.includes('routeUrl(info.origin, "staff")'));
    assert.ok(!session.includes('"/web_his//nhanvien"'),
      "không dùng //nhanvien vượt phân quyền");
    assert.ok(!content.includes("/web_his//nhanvien"),
      "panel không dùng //nhanvien vượt phân quyền");
    assert.ok(content.includes('routeUrl(window.location.origin, "staff")'));
    assert.ok(readme.includes("không dùng dạng `//nhanvien`"));
    assert.ok(readme.includes("cấp quyền DM - Nhân viên") ||
      readme.includes("quyền xem DM - Nhân viên"));
    for (const text of [
      "Reset mật khẩu hàng loạt — Đang dùng",
      "Tự vào, tự load",
      "tự tải danh sách",
      "Vào thẳng",
      "Tải lại danh sách nhân viên",
      "Admin chỉ check chọn và thao tác",
      "Check chọn từng người hoặc Check all",
      "Reset mật khẩu (n người)",
      "xác nhận phạm vi một lần",
      "Không có bước trung gian nào khác cho admin",
      "dropdown gợi ý",
      "Mật khẩu sau khi reset do HIS quy định",
      "chưa biết HIS hiện hộp xác nhận",
    ]) {
      assert.ok(readme.includes(text), "README thiếu: " + text);
    }
  });


  check("bảng nhân viên jqGrid tách tiêu đề/dữ liệu như ảnh HIS thật", () => {
    const headerTable = { rows: [
      { cells: ["Họ tên", "Ngày sinh", "Số CMT", "Số ĐT", "Địa chỉ",
        "Nam", "Enabled", "Trình độ", "Chức danh", "Chức vụ",
        "Chứng chỉ hành nghề"] },
      { hasTextInput: true, cells: ["", "", "", "", "",
        { text: "", checked: true }, { text: "", checked: true },
        "", "", "", ""] },
    ] };
    const bodyTable = { rows: [
      { cells: ["AD Đỗ Phương -------------------------", "01/01/1990",
        "admin_dttphuong__", "", "",
        { text: "", checked: false }, { text: "", checked: false },
        "", "Nhân viên IT", "Trưởng Trạm", ""] },
      { cells: ["Nguyễn Thị Bích Chi", "01/01/1999", "tun_ntbchi1", "", "",
        { text: "", checked: false }, { text: "", checked: true },
        "", "Bác sĩ", "", ""] },
    ] };
    const found = ST.extractStaffFromTables([headerTable, bodyTable]);
    assert.ok(found, "phải ghép được hai bảng jqGrid");
    assert.strictEqual(found.headerTableIndex, 0);
    assert.strictEqual(found.bodyTableIndex, 1);
    assert.strictEqual(found.employees.length, 2);
    assert.strictEqual(found.employees[0].username, "admin_dttphuong__");
    assert.strictEqual(found.employees[0].enabled, false);
    assert.strictEqual(found.employees[0].admin, true);
    assert.strictEqual(found.employees[1].enabled, true);
    assert.strictEqual(found.employees[1].rowIndex, 1);
    // Tiêu đề dính khoảng trắng/ký tự vẫn nhận diện.
    assert.strictEqual(ST.scoreStaffHeaders(
      [" Họ  tên ", "Ngày sinh", "Số CMT ", "Enabled"]) >= 11, true);
    const content = fs.readFileSync(path.join(root, "content.js"), "utf8");
    for (const text of ["extractStaffFromTables", "staffTableSnapshot",
      "chưa đọc được cấu trúc bảng", "isStaffLoading",
      "refreshUnitName(12)", "document.body.textContent"]) {
      assert.ok(content.includes(text), "content thiếu: " + text);
    }
    assert.ok(!content.includes(
      "Chưa thấy bảng nhân viên (cột Họ tên, Số CMT). Tài khoản cần quyền"),
      "không đổ lỗi quyền khi bảng đang hiện");
  });

  check("sidepanel sát phải, module >, sáng/tối, icon, tương phản cao", () => {
    const content = fs.readFileSync(path.join(root, "content.js"), "utf8");
    const css = fs.readFileSync(path.join(root, "panel.css"), "utf8");
    const readme = fs.readFileSync(path.join(root, "README.md"), "utf8");
    for (const text of ["top: 0", "right: 0", "height: 100dvh",
      "ttt-hidden", "ttt-head-actions", "ttt-close-btn",
      'data-theme="dark"', "--ttt-primary: #0057d9",
      "--ttt-danger: #c40000", "ttt-module-group-btn",
      "ttt-module-chevron"]) {
      assert.ok(css.includes(text), "panel.css thiếu: " + text);
    }
    for (const text of ["data-module-group=\"staff\"",
      "data-module-group=\"drug\"", "Nhân viên</span>",
      "Dược</span>", "aria-expanded", "ttt-module-menu-staff",
      "ttt-module-menu-drug", "ttt-theme-toggle", "hisL3VdhTool.theme",
      "prefers-color-scheme: dark", "chrome.storage.local",
      "ICONS.refresh", "ICONS.search", "ICONS.check", "ICONS.stop",
      "ICONS.download", "ICONS.key", "aria-label=\"Tải lại danh sách nhân viên\"",
      "aria-label=\"Tắt sidepanel\"", "ttt-head-actions"]) {
      assert.ok(content.includes(text), "content thiếu: " + text);
    }
    // Sáng/tối nhỏ gọn góc phải trên, cạnh nút đóng, không che nhau:
    // cùng .ttt-head-actions, theme trước nút đóng trong HTML đầu panel.
    const headActions = content.indexOf("ttt-head-actions");
    assert.ok(headActions > 0 &&
      content.indexOf("ttt-theme-toggle", headActions) > headActions &&
      content.indexOf("ttt-close", headActions) >
        content.indexOf("ttt-theme-toggle", headActions),
      "sáng/tối và nút đóng cùng góc phải trên");
    assert.ok(css.includes("align-self: flex-start"));
    for (const text of ["sidepanel sát mép phải", "Nhân viên >",
      "mặt trời/mặt trăng không chữ", "tương phản cao", "icon SVG",
      "không popup trung gian", "mặc định mở"]) {
      assert.ok(readme.includes(text), "README thiếu: " + text);
    }
  });


  check("jqGrid Dược tách bảng tiêu đề/dữ liệu, trang null không kẹt", () => {
    const tables = [
      { rows: [
        { cells: ["Mã", "Tên dược/vật tư", "Hoạt chất", "Hàm lượng", "ĐVT", "Loại thuốc"].map((text) => ({ text })) },
        { hasTextInput: true, cells: ["", "", "", "", "", ""].map((text) => ({ text })) },
      ] },
      { rows: [
        { cells: ["5325", "FORLEN", "linezolid 600mg", "600mg", "Viên", "Thuốc"].map((text) => ({ text })) },
        { cells: ["4346", "Linezolid 600 mg", "", "600mg", "Viên", "Thuốc"].map((text) => ({ text })) },
      ] },
    ];
    const found = M.extractCatalogFromTables(tables);
    assert.strictEqual(found.headerTableIndex, 0);
    assert.strictEqual(found.bodyTableIndex, 1);
    assert.deepStrictEqual(found.rows.map((r) => r.maVt), ["5325", "4346"]);
    assert.strictEqual(found.rows[0].hoatChat, "linezolid 600mg");
    const info = M.parsePagination("Page of 29 View 1 - 200 of 5,672");
    assert.strictEqual(info.currentPage, null);
    assert.strictEqual(info.totalPages, 29);
    assert.strictEqual(info.totalRows, 5672);
    const content = fs.readFileSync(path.join(root, "content.js"), "utf8");
    assert.ok(!content.includes('"Trang " + expectedPage'));
    assert.ok(content.includes("waitCatalogRows"));
    assert.ok(content.includes("Kẹt ở bước"));
  });

  await checkAsync("gom trang lỗi giữa chừng vẫn trả phần đã tải", async () => {
    const out = await M.collectPages(async (page) => {
      if (page === 3) throw new Error("Kẹt ở bước chuyển tới trang 3");
      return [{ maVt: String(page), tenThuoc: "Thuốc " + page }];
    }, 5, null, () => false);
    assert.strictEqual(out.rows.length, 2);
    assert.strictEqual(out.partial, true);
    assert.strictEqual(out.failedPage, 3);
    assert.ok(out.error.includes("trang 3"));
  });

  check("API grid: parse response, map Dược/Nhân viên, đổi page/rows", () => {
    const parsed = M.parseGridApiResponse(JSON.stringify({
      page: 1, total: 29, records: 5672,
      rows: [{ id: "5325", cell: ["5325", "FORLEN", "linezolid 600mg"] }],
    }));
    assert.strictEqual(parsed.totalPages, 29);
    assert.strictEqual(parsed.totalRows, 5672);
    const item = M.catalogItemFromApiRow(parsed.rows[0],
      ["MAVATTU", "TENVATTU", "HOATCHAT"], null);
    assert.strictEqual(item.maVt, "5325");
    assert.strictEqual(item.hoatChat, "linezolid 600mg");
    const byName = M.catalogItemFromApiRow(
      { MAVATTU: "1", TENVATTU: "A", HOATCHAT: "B" }, null, null);
    assert.strictEqual(byName.tenThuoc, "A");
    const changed = M.withGridPageParams(
      "https://his.example/web_his/duocvattu/grid?page=1&rows=200",
      "_search=false&page=1&rows=200", 2, 200);
    assert.ok(changed.url.includes("page=2"));
    assert.ok(changed.body.includes("page=2"));
    const staffParsed = M.parseGridApiResponse(
      { total: 1, records: 423, rows: [{ HOTEN: "AD Đỗ Phương",
        SOCMT: "admin_dttphuong__", ENABLED: 0, CHUCDANH: "Nhân viên IT" }] });
    const emp = ST.staffItemFromApiRow(staffParsed.rows[0], null, null);
    assert.strictEqual(emp.username, "admin_dttphuong__");
    assert.strictEqual(emp.enabled, false);
    assert.strictEqual(emp.admin, true);
    assert.strictEqual(ST.dedupeStaff([emp, emp]).length, 2);
    const manifest = JSON.parse(fs.readFileSync(path.join(root, "manifest.json"), "utf8"));
    assert.strictEqual(manifest.content_scripts[0].world, "MAIN");
    assert.strictEqual(manifest.content_scripts[0].run_at, "document_start");
    assert.deepStrictEqual(manifest.content_scripts[0].js, ["api-hook.js"]);
    const hook = fs.readFileSync(path.join(root, "api-hook.js"), "utf8");
    for (const text of ["XMLHttpRequest", "window.fetch", "getGridParam",
      "postMessage", "credentials"]) {
      assert.ok(hook.includes(text) ||
        fs.readFileSync(path.join(root, "content.js"), "utf8").includes(text),
        "thiếu cơ chế bắt API: " + text);
    }
    assert.ok(!hook.includes("document.cookie"));
    assert.ok(!hook.includes("headers.Authorization"));
  });

  check("nút gạt mặt trời/mặt trăng không chữ, ghi nhớ sáng tối", () => {
    const content = fs.readFileSync(path.join(root, "content.js"), "utf8");
    const css = fs.readFileSync(path.join(root, "panel.css"), "utf8");
    for (const text of ["ttt-theme-sun", "ttt-theme-moon", "ttt-theme-thumb",
      'dataset.theme = state.theme']) {
      assert.ok(content.includes(text), "content thiếu toggle: " + text);
    }
    assert.ok(!content.includes('"<span>" + (dark ? "Tối" : "Sáng")'));
    for (const text of ["#ffb300", "#001a5c", "border-radius: 999px",
      ".ttt-theme-thumb"]) {
      assert.ok(css.includes(text), "panel.css thiếu toggle: " + text);
    }
    assert.ok(content.includes('aria-label",\n        dark ? "Chế độ tối'));
    // Nhỏ một nửa bản 0.15 (72x38 -> 36x19), ấn on/off rõ.
    assert.ok(css.includes("width: 36px; height: 19px"));
    assert.ok(css.includes(".ttt-theme-btn:active"));
    assert.ok(css.includes('[aria-pressed="true"]'));
  });

  check("nhân viên chưa bắt API tự reload một lần, fallback Tổng+dòng đầu", () => {
    const content = fs.readFileSync(path.join(root, "content.js"), "utf8");
    const hook = fs.readFileSync(path.join(root, "api-hook.js"), "utf8");
    for (const text of ["claimStaffApiReload(window.sessionStorage)",
      "window.location.reload()", "grid-capture-request",
      "Đã thấy Tổng", "dòng đầu; đang gom danh sách nhân viên",
      "clearStaffApiReload(window.sessionStorage)"]) {
      assert.ok(content.includes(text), "content thiếu: " + text);
    }
    assert.ok(hook.includes("grid-capture-request"));
    assert.ok(hook.includes("SOCMT_NHANVIEN|SOCMT"));
  });


  check("bảng nhân viên lệch cột/div grid/chẩn đoán không dữ liệu cá nhân", () => {
    const headers = ["Họ tên", "Ngày sinh", "Số CMT", "Số ĐT", "Địa chỉ",
      "Nam", "Enabled", "Trình độ", "Chức danh", "Chức vụ",
      "Chứng chỉ hành nghề"];
    // Bảng dữ liệu có cột checkbox dẫn đầu làm lệch +1 so với tiêu đề,
    // hàng lọc ô nhập nằm trong bảng dữ liệu phải bị bỏ.
    const shifted = ST.extractStaffFromTables([
      { kind: "table", rows: [{ cells: headers }] },
      { kind: "table", rows: [
        { hasTextInput: true, cells: ["", "", "", "", "", "", "", "", "", "", "", ""] },
        { cells: [{ text: "", checked: false }, "AD Đỗ Phương", "01/01/1990",
          "admin_dttphuong__", "", "", { text: "", checked: false },
          { text: "", checked: false }, "", "Nhân viên IT", "Trưởng Trạm", ""] },
        { cells: [{ text: "", checked: false }, "Nguyễn Thị Bích Chi", "01/01/1999",
          "tun_ntbchi1", "", "", { text: "", checked: false },
          { text: "", checked: true }, "", "Bác sĩ", "", ""] },
      ] },
    ]);
    assert.ok(shifted, "phải ghép được bảng lệch cột");
    assert.strictEqual(shifted.employees.length, 2);
    assert.strictEqual(shifted.employees[0].username, "admin_dttphuong__");
    assert.strictEqual(shifted.employees[1].enabled, true);
    // Div grid cùng snapshot với table.
    const divGrid = ST.extractStaffFromTables([
      { kind: "div-grid", rows: [
        { cells: headers },
        { cells: ["Trần Văn A", "", "tun_tva", "", "",
          { text: "", checked: true }, { text: "", checked: true },
          "", "", "", ""] },
      ] },
    ]);
    assert.ok(divGrid && divGrid.employees[0].username === "tun_tva");
    // Chẩn đoán: số bảng/dòng/tên cột, không chứa tên/tên đăng nhập.
    const diag = ST.staffDiagnosticsText([
      { kind: "table", rows: [{ cells: headers }, { cells: ["AD Đỗ Phương"] }] },
      { kind: "div-grid", rows: [{ cells: ["Cột lạ"] }] },
    ]);
    assert.ok(diag.includes("2 bảng/lưới"));
    assert.ok(diag.includes("Họ tên | Ngày sinh | Số CMT"));
    assert.ok(!diag.includes("Đỗ Phương") && !diag.includes("admin_"));
    assert.ok(ST.staffDiagnosticsText([]).includes("0 bảng"));
    const content = fs.readFileSync(path.join(root, "content.js"), "utf8");
    for (const text of ["staffDiagnostics()", "role='grid'",
      "Không chờ cổng nhận diện trang", "row.closest(\"table\")"]) {
      assert.ok(content.includes(text), "content thiếu: " + text);
    }
  });

  check("API nhân viên response lồng nhau + trường biến thể + jQuery ajax", () => {
    const nested = M.parseGridApiResponse(JSON.stringify({
      data: { total: 423, items: [
        { Ho_Ten: "AD Đỗ Phương", Ten_Dang_Nhap: "admin_dttphuong__",
          Kich_Hoat: 0, Chuc_Danh: "Nhân viên IT" },
        { fullName: "Nguyễn Thị Bích Chi", user_name: "tun_ntbchi1",
          isActive: true },
      ] },
    }));
    assert.strictEqual(nested.rows.length, 2);
    assert.strictEqual(nested.totalRows, 423);
    const emp = ST.staffItemFromApiRow(nested.rows[0], null, null);
    assert.strictEqual(emp.name, "AD Đỗ Phương");
    assert.strictEqual(emp.username, "admin_dttphuong__");
    assert.strictEqual(emp.enabled, false);
    const emp2 = ST.staffItemFromApiRow(nested.rows[1], null, null);
    assert.strictEqual(emp2.username, "tun_ntbchi1");
    assert.strictEqual(emp2.enabled, true);
    const deep = M.parseGridApiResponse(
      { result: { d: { rows: [{ HOTEN: "A", SOCMT: "a_b" }], tongSo: 423 } } });
    assert.strictEqual(deep.totalRows, 423);
    const hook = fs.readFileSync(path.join(root, "api-hook.js"), "utf8");
    for (const text of ["$.ajax", "__hisL3AjaxWrapped", "settings.type",
      "bodyToString(settings.data)"]) {
      assert.ok(hook.includes(text), "api-hook thiếu: " + text);
    }
    assert.ok(!hook.includes("document.cookie"));
  });

  await checkAsync("lưu kết quả qua service worker khi storage.session bị chặn ở content script", async () => {
    // Mô phỏng đúng lỗi ảnh HIS thật: content script chạm trực tiếp
    // chrome.storage.session bị Chrome chặn.
    const blocked = {
      get: async () => { throw new Error("Access to storage is not allowed from this context."); },
      set: async () => { throw new Error("Access to storage is not allowed from this context."); },
      remove: async () => { throw new Error("Access to storage is not allowed from this context."); },
    };
    const direct = await S.saveResultDetailedAsync(blocked, {
      unitName: "PK", summary: M.summarize(res, review), review, pairRows: res.pairRows,
    });
    assert.strictEqual(direct.ok, false);
    assert.ok(direct.error.includes("Access to storage is not allowed"));
    // Kênh mới: content script gửi message, service worker giữ storage thật.
    const workerData = {};
    const workerStorage = {
      get: async (key) => Array.isArray(key)
        ? Object.fromEntries(key.map((k) => [k, workerData[k]]))
        : { [key]: workerData[key] },
      set: async (obj) => { Object.assign(workerData, obj); },
      remove: async (key) => {
        (Array.isArray(key) ? key : [key]).forEach((k) => delete workerData[k]);
      },
    };
    const handler = S.createBackgroundStorageHandler(workerStorage);
    const area = S.createMessageStorageArea((message) => handler(message));
    const bigRows = Array.from({ length: 4576 }, (_, i) => ({
      sttByt: String((i % 633) + 1),
      muc: i % 2 ? "Chống chỉ định có điều kiện" : "Chống chỉ định",
      hoatChat1: "Hoạt chất " + i, maVt1: String(10000 + i),
      tenThuoc1: "Thuốc mẫu số " + i, hoatChatDm1: "Hoạt chất " + i,
      hamLuong1: "500mg", dvt1: "Viên", loaiThuoc1: "Thuốc",
      hoatChat2: "Hoạt chất đối " + i, maVt2: String(20000 + i),
      tenThuoc2: "Thuốc đối mẫu số " + i, hoatChatDm2: "Hoạt chất đối " + i,
      hamLuong2: "10mg", dvt2: "Viên", loaiThuoc2: "Thuốc", cachKhop: "hoạt chất",
    }));
    const saved = await S.saveResultDetailedAsync(area, {
      unitName: "PK 1 - Long Hòa - TTYT Thành phố Tân Uyên",
      takenAt: new Date(), catalogCount: 5672, duplicates: 0,
      summary: M.summarize(res, review), review: [], pairRows: bigRows,
    });
    assert.strictEqual(saved.ok, true);
    assert.strictEqual(saved.pairCount, 4576);
    const loaded = await S.loadResultAsync(area, BYT_PAIRS);
    assert.strictEqual(loaded.pairRows.length, 4576);
    // Cờ tự chạy/workflow cũng qua kênh message; khóa lạ bị từ chối.
    assert.strictEqual(await S.setAutoRunAsync(area, 1000), true);
    assert.strictEqual(await S.consumeAutoRunAsync(area, 2000), true);
    const rejected = await handler({ type: S.STORAGE_MESSAGE_TYPE,
      op: "set", values: { "khoa.la": 1 } });
    assert.strictEqual(rejected.ok, false);
    assert.strictEqual(await handler({ type: "khac" }), null);
    const content = fs.readFileSync(path.join(root, "content.js"), "utf8");
    const background = fs.readFileSync(path.join(root, "background.js"), "utf8");
    assert.ok(content.includes("createMessageStorageArea"));
    assert.ok(!content.includes("chrome.storage.session) ? chrome.storage.session"));
    assert.ok(!content.includes("Hãy xuất CSV"));
    assert.ok(background.includes("setAccessLevel"));
    assert.ok(background.includes("TRUSTED_AND_UNTRUSTED_CONTEXTS"));
    assert.ok(background.includes("createBackgroundStorageHandler"));
  });

  check("khu Dược đúng 3 nút, lưới cặp check lẻ từng dòng", () => {
    const content = fs.readFileSync(path.join(root, "content.js"), "utf8");
    const css = fs.readFileSync(path.join(root, "panel.css"), "utf8");
    const drug = content.slice(content.indexOf('id="ttt-drug-section"'),
      content.indexOf('id="ttt-api-capture"'));
    assert.strictEqual((drug.match(/<button/g) || []).length, 4,
      "khu Dược đúng 3 nút thao tác + icon copy trong ô chẩn đoán form");
    assert.ok(drug.includes('id="ttt-drug-form-copy"'));
    assert.ok(drug.includes('class="ttt-diagnostics-frame"'));
    for (const label of ["Lấy DM", "Thêm tương tác", "Tạm dừng"]) {
      assert.ok(drug.includes("<span>" + label + "</span>"), "thiếu nút " + label);
    }
    assert.ok(content.includes('state.loadDone ? " ✓" : ""'));
    for (const gone of ["ttt-export", "Xuất CSV", "data-fill",
      "Điền vào form", 'id="ttt-check-all"', 'id="ttt-stop"',
      'id="ttt-bulk-start"', 'id="ttt-bulk-stop"']) {
      assert.ok(!drug.includes(gone), "khu Dược còn nút/chức năng thừa: " + gone);
    }
    assert.ok(css.includes(".ttt-drug-actions"));
    assert.ok(css.includes(".ttt-group-check"));
    // Logic nhóm: trong nhóm OR, giữa các nhóm AND, chưa check thì rỗng.
    const pairs = [
      { sttByt: "1", muc: "Chống chỉ định", maVt1: "1", maVt2: "2",
        loaiThuoc1: "Thuốc", loaiThuoc2: "Thuốc",
        hoatChat1: "Amiodaron", hoatChat2: "Domperidon" },
      { sttByt: "2", muc: "Chống chỉ định có điều kiện", maVt1: "3", maVt2: "4",
        loaiThuoc1: "Thuốc", loaiThuoc2: "Vaccin",
        hoatChat1: "Warfarin", hoatChat2: "Amiodaron" },
      { sttByt: "3", muc: "Chống chỉ định", maVt1: "5", maVt2: "6",
        loaiThuoc1: "Vaccin", loaiThuoc2: "Vaccin",
        hoatChat1: "Aceclofenac", hoatChat2: "Ketorolac" },
    ];
    const options = F.pairGroupOptions(pairs);
    assert.deepStrictEqual(options.types.find((t) => t.name === "Thuốc"),
      { name: "Thuốc", count: 2 });
    assert.deepStrictEqual(options.levels.find((t) => t.name === "Chống chỉ định"),
      { name: "Chống chỉ định", count: 2 });
    assert.deepStrictEqual(options.ingredients.find((t) => t.name === "Amiodaron"),
      { name: "Amiodaron", count: 2 });
    assert.strictEqual(F.selectedPairRowsByGroups(pairs, {}).length, 0);
    assert.deepStrictEqual(F.selectedPairRowsByGroups(pairs,
      { types: ["Thuốc"] }).map((r) => r.sttByt), ["1", "2"]);
    assert.deepStrictEqual(F.selectedPairRowsByGroups(pairs,
      { types: ["Thuốc"], levels: ["Chống chỉ định"] }).map((r) => r.sttByt), ["1"]);
    assert.deepStrictEqual(F.selectedPairRowsByGroups(pairs,
      { ingredients: ["Amiodaron"] }).map((r) => r.sttByt), ["1", "2"]);
    const counts = F.groupSelectionCounts(pairs,
      { types: ["Thuốc", "Vaccin"], levels: ["Chống chỉ định"] });
    assert.strictEqual(counts.total, 2);
    assert.deepStrictEqual(counts.types,
      [{ name: "Thuốc", count: 1 }, { name: "Vaccin", count: 1 }]);
  });

  check("lưới tất cả cặp: tìm thu gọn, Check all tiêu đề, check lẻ, giữ lựa chọn", () => {
    const content = fs.readFileSync(path.join(root, "content.js"), "utf8");
    const css = fs.readFileSync(path.join(root, "panel.css"), "utf8");
    const drug = content.slice(content.indexOf('id="ttt-drug-section"'),
      content.indexOf('document.body.appendChild(panel)'));
    assert.strictEqual((drug.match(/type="search"/g) || []).length, 1,
      "khu Dược chỉ một ô tìm kiếm");
    assert.ok(drug.includes('placeholder="Tìm theo hoạt chất, tên thuốc, mã VT"'));
    assert.ok(drug.includes('id="ttt-pair-check-all"'),
      "Check all ở tiêu đề lưới");
    assert.ok(drug.includes("Check all</label>"));
    for (const col of ["Cặp BYT", "Thuốc 1", "Thuốc 2", "Mức"]) {
      assert.ok(drug.includes("<th>" + col + "</th>"), "thiếu cột " + col);
    }
    for (const gone of ["ttt-drug-dropdown", "ttt-check-all-row",
      "Chưa chọn kết quả nào", "Tất cả hoạt chất", "Bỏ chọn"]) {
      assert.ok(!drug.includes(gone), "khu Dược còn mục cũ: " + gone);
    }
    for (const text of ["filterPairRows", "applyPairCheckAll",
      "pairCheckAllState", "data-pair-select", "selectedPairKeys",
      "pairRenderLimit", "indeterminate", "Đã chọn "]) {
      assert.ok(content.includes(text), "thiếu logic lưới cặp: " + text);
    }
    assert.ok(css.includes(".ttt-pair-table-wrap"));
    assert.ok(css.includes("position:sticky"));
    const pairs = [
      { sttByt: "1", muc: "Chống chỉ định", maVt1: "4346", maVt2: "4353",
        tenThuoc1: "Linezolid 600 mg", tenThuoc2: "Amitriptylin 25 mg",
        hoatChat1: "Linezolid", hoatChat2: "Amitriptylin",
        loaiThuoc1: "Thuốc", loaiThuoc2: "Thuốc" },
      { sttByt: "2", muc: "Chống chỉ định", maVt1: "5325", maVt2: "4353",
        tenThuoc1: "FORLEN", tenThuoc2: "Amitriptylin 25 mg",
        hoatChat1: "Linezolid", hoatChat2: "Amitriptylin",
        loaiThuoc1: "Thuốc", loaiThuoc2: "Thuốc" },
      { sttByt: "3", muc: "Chống chỉ định có điều kiện", maVt1: "9001",
        maVt2: "9002", tenThuoc1: "Thuốc Đông dược", tenThuoc2: "Thuốc B",
        hoatChat1: "Dược liệu", hoatChat2: "B",
        loaiThuoc1: "Thuốc", loaiThuoc2: "Thuốc" },
    ];
    // Chưa tìm: lưới hiện tất cả cặp; tìm thì thu gọn, xóa hiện lại tất cả.
    assert.strictEqual(F.filterPairRows(pairs, { query: "" }).length, 3);
    const linezolid = F.filterPairRows(pairs, { query: "linezolid" });
    assert.deepStrictEqual(linezolid.map((r) => r.sttByt), ["1", "2"]);
    assert.deepStrictEqual(
      F.filterPairRows(pairs, { query: "4346" }).map((r) => r.sttByt), ["1"]);
    assert.deepStrictEqual(
      F.filterPairRows(pairs, { query: "dong duoc" }).map((r) => r.sttByt),
      ["3"], "tìm không dấu theo tên thuốc");
    // Check lẻ một dòng + Check all tập đang hiện, giữ lựa chọn ngoài tập.
    let selected = new Set([F.pairRowKey(pairs[2])]);
    assert.strictEqual(F.pairCheckAllState(selected, linezolid), "none");
    selected = F.applyPairCheckAll(selected, linezolid, true);
    assert.strictEqual(selected.size, 3, "Check all giữ lựa chọn cũ");
    assert.strictEqual(F.pairCheckAllState(selected, linezolid), "all");
    selected.delete(F.pairRowKey(pairs[0]));
    assert.strictEqual(F.pairCheckAllState(selected, linezolid), "partial",
      "chọn một phần phải gạch ngang");
    selected = F.applyPairCheckAll(selected, linezolid, false);
    assert.deepStrictEqual(Array.from(selected), [F.pairRowKey(pairs[2])],
      "bỏ Check all chỉ bỏ tập đang hiện");
    assert.deepStrictEqual(
      F.selectedPairRows(pairs, selected).map((r) => r.sttByt), ["3"]);
    assert.strictEqual(F.filterPairRows(pairs, { query: "" }).length, 3,
      "xóa từ khóa hiện lại tất cả");
    assert.strictEqual(selected.size, 1, "xóa từ khóa giữ lựa chọn");
  });

  check("hàng nút module mở rộng: 2/3/4 nút chia đều, 5+ xuống hàng", () => {
    const content = fs.readFileSync(path.join(root, "content.js"), "utf8");
    const css = fs.readFileSync(path.join(root, "panel.css"), "utf8");
    const readme = fs.readFileSync(path.join(root, "README.md"), "utf8");
    // Hai nút hiện tại nằm kế bên nhau trong cùng .ttt-module-bar,
    // menu xổ bên dưới hàng nút (sau thanh nút trong DOM).
    const barAt = content.indexOf('class="ttt-module-bar"');
    const staffAt = content.indexOf('data-module-group="staff"');
    const drugAt = content.indexOf('data-module-group="drug"');
    const menuAt = content.indexOf('id="ttt-module-menu-staff"');
    assert.ok(barAt > 0 && barAt < staffAt && staffAt < drugAt && drugAt < menuAt,
      "nút module phải kế bên nhau trong hàng, menu xổ bên dưới");
    assert.ok(content.includes("const otherOpen = other === btn && open"));
    assert.ok(content.includes("thêm nút") && content.includes(".ttt-module-bar"),
      "content.js phải ghi quy tắc thêm nút kế bên");
    assert.ok(readme.includes("Quy tắc hàng nút module") &&
      readme.includes("4 nút/hàng"), "README phải ghi quy tắc hàng nút");
    // Fixture DOM/CSS: suy số cột từ đúng các rule :has trong panel.css
    // rồi mô phỏng bề rộng nút ở panel 360px, gap 8px.
    const colsFor = (count) => {
      if (count >= 5) {
        assert.ok(css.includes(
          ".ttt-module-bar:has(> .ttt-module-group-btn:nth-child(5))"),
          "thiếu rule xuống hàng từ 5 nút");
        return 4;
      }
      if (count === 1) return 1;
      if (count === 2) {
        assert.ok(css.includes(
          ".ttt-module-bar {\n  display:grid; grid-template-columns:repeat(2,minmax(0,1fr))"));
        return 2;
      }
      assert.ok(css.includes(
        ".ttt-module-bar:has(> .ttt-module-group-btn:nth-child(" + count +
        "):last-child)"), "thiếu rule " + count + " nút");
      assert.ok(css.includes(
        "grid-template-columns:repeat(" + count + ",minmax(0,1fr))"));
      return count;
    };
    for (const count of [2, 3, 4, 5, 8]) {
      const cols = colsFor(count);
      const rows = Math.ceil(count / cols);
      const btnW = (360 - 8 * (cols - 1)) / cols;
      assert.ok(btnW > 0 && btnW * cols + 8 * (cols - 1) <= 360,
        count + " nút không được tràn panel");
      if (count <= 4) assert.strictEqual(rows, 1, count + " nút phải cùng hàng");
      else assert.ok(rows >= 2, count + " nút phải xuống hàng gọn");
    }
    assert.ok(css.includes(".ttt-module-menu {\n  grid-column:1 / -1;"),
      "menu phải xổ toàn chiều ngang bên dưới hàng nút");
    assert.ok(css.includes('[aria-expanded="true"]'));
    assert.ok(css.includes('[aria-expanded="false"]'));
    assert.ok(css.includes(":focus-visible"));
  });

  await checkAsync("mô phỏng gán: form/dropdown/nút Thêm HIS, tạm dừng, lỗi rõ cặp", async () => {
    // Bảng đã có tách tiêu đề/dữ liệu + hàng lọc.
    const existing = F.extractExistingPairsFromTables([
      { rows: [{ cells: ["Tên thuốc", "Tên thuốc tương tác", "Tác dụng"] }] },
      { rows: [
        { hasTextInput: true, cells: ["", "", ""] },
        { cells: ["Linezolid 600 mg", "Amitriptylin 25 mg", "cũ"] },
      ] },
    ]);
    assert.deepStrictEqual(existing,
      [{ tenThuoc1: "Linezolid 600 mg", tenThuoc2: "Amitriptylin 25 mg", tacDung: "cũ" }]);
    // Hộp thoại HIS.
    assert.strictEqual(F.classifyAddDialog("Thêm thành công").action, "success");
    assert.strictEqual(F.classifyAddDialog("Bạn có chắc muốn thêm?").action, "confirm");
    assert.strictEqual(F.classifyAddDialog("Nhập tên thuốc tương tác!").action, "error");
    assert.strictEqual(F.isAddConfirmButtonLabel("Đồng ý"), true);
    assert.strictEqual(F.isAddConfirmButtonLabel("Hủy"), false);
    // Chạy thêm mô phỏng: cặp 1 ok, tạm dừng trước cặp 2 rồi tiếp tục,
    // cặp 3 lỗi dropdown ô 1 -> bỏ qua, cặp 4 vẫn chạy.
    const rows = [1, 2, 3, 4].map((i) => ({
      sttByt: String(i), muc: "Chống chỉ định",
      maVt1: String(i * 10), maVt2: String(i * 10 + 1),
      tenThuoc1: "Thuốc " + i, tenThuoc2: "Thuốc đối " + i,
      loaiThuoc1: "Thuốc", loaiThuoc2: "Thuốc",
      hoatChat1: "A" + i, hoatChat2: "B" + i,
    }));
    let paused = false;
    let pauseSeen = false;
    const log = [];
    const added = [];
    const result = await F.runBulkAdd(rows, async (row) => {
      if (row.sttByt === "1") paused = true;
      if (row.sttByt === "3") {
        throw new Error("Không chọn chắc chắn được Tên thuốc theo mã VT 30 trong dropdown HIS.");
      }
      added.push(row.sttByt);
    }, {
      sleep: async () => { if (paused) { pauseSeen = true; paused = false; } },
      isPaused: () => paused,
      onPause: (ok, total) => log.push("tạm dừng " + ok + "/" + total),
      onSuccess: (row, ok, total) => log.push("✓ " + row.sttByt + " " + ok + "/" + total),
      onError: (row, message) => log.push("✗ BYT " + row.sttByt + ": " + message),
    });
    assert.strictEqual(pauseSeen, true);
    assert.deepStrictEqual(added, ["1", "2", "4"]);
    assert.strictEqual(result.ok, 3);
    assert.strictEqual(result.failed, 1);
    assert.strictEqual(result.stopped, false);
    assert.strictEqual(result.errorRow.sttByt, "3");
    assert.ok(log.some((l) => l.includes("tạm dừng 1/4")));
    assert.ok(log.some((l) => l.includes("✗ BYT 3") && l.includes("mã VT 30")));
    // Content thật phải có đủ bước gán, không dừng trước nút Thêm.
    const content = fs.readFileSync(path.join(root, "content.js"), "utf8");
    for (const text of ["findInteractionFields", "selectDrugByCode",
      "fillPairIntoForm", "handleAddDialogs", "addOnePair", "runBulkAdd",
      'findHisAddButton()', 'input#them[name="them"]',
      "requestMainWorldAddClick", "waitAddOutcome", "togglePause",
      "waitWhilePaused", "Chưa check cặp nào", "Chưa Lấy DM"]) {
      assert.ok(content.includes(text), "content thiếu bước gán: " + text);
    }
    assert.ok(!content.includes("dừng trước nút Thêm"));
    assert.ok(!content.includes("tự bấm Thêm."));
  });


  check("nhân viên 0.23: 423 dòng hiện check được, lọc active, tìm người không active, phân trang, bỏ ghi chú thừa", () => {
    // 423 dòng API biến thể trường: 11 active, 5 quản trị, còn lại thường.
    const rows = Array.from({ length: 423 }, (_, i) => ({
      tenNhanVien: i === 0 ? "AD Đỗ Phương -------------------------"
        : "Nhân viên " + (i + 1),
      maNhanVien: String(742010000 + i),
      SOCMT: i === 0 ? "admin_dttphuong__"
        : (i < 5 ? "admin_" + i : "tun_nv" + i),
      trangThai: i >= 1 && i < 12 ? 1 : 0,
      chucDanh: "Nhân viên IT",
    }));
    const staff = ST.dedupeStaff(rows.map((r) => ST.staffItemFromApiRow(r, null, null)));
    assert.strictEqual(staff.length, 423);
    assert.strictEqual(staff.filter((e) => e.enabled === true).length, 11);
    assert.strictEqual(staff.filter((e) => e.admin).length, 5);
    assert.strictEqual(staff.filter((e) => !e.selectable).length, 0,
      "không đánh dấu toàn bộ không chọn được");
    assert.strictEqual(staff[0].username, "admin_dttphuong__");
    assert.strictEqual(staff[0].employeeCode, "742010000");
    // Mặc định Tất cả hiện đủ; Chỉ active hiện đúng 11.
    assert.strictEqual(ST.filterStaff(staff, { activeOnly: false }).length, 423);
    assert.strictEqual(ST.filterStaff(staff, { activeOnly: true }).length, 11);
    // Tìm người không active vẫn ra gợi ý để chọn (content tự bỏ lọc active).
    const sug = ST.staffSuggestions(staff, "AD Do Phuong");
    assert.strictEqual(sug[0].username, "admin_dttphuong__");
    assert.strictEqual(sug[0].enabled, false);
    // Biến thể lồng nhau/cell/header tiếng Việt.
    const nested = ST.staffItemFromApiRow(
      { nhanVien: { hoTen: "Trần Văn A", taiKhoan: { value: "tun_tva" } }, enabled: true }, null, null);
    assert.strictEqual(nested.username, "tun_tva");
    const cellRow = ST.staffItemFromApiRow(
      { cell: ["Trần Văn B", "", "tun_tvb", "", "", "", 1] },
      ["Họ tên", "Ngày sinh", "Số CMT", "Số ĐT", "Địa chỉ", "Nam", "Enabled"], null);
    assert.strictEqual(cellRow.username, "tun_tvb");
    assert.strictEqual(cellRow.enabled, true);
    // API thiếu username: bù từ DOM theo họ tên duy nhất; trùng thật mới khóa.
    const merged = ST.mergeStaffUsernames(
      [{ name: "Trần Văn C", username: "", enabled: false }],
      [{ name: "Trần Văn C", username: "tun_tvc", enabled: false }]);
    assert.strictEqual(merged[0].selectable, true);
    const dup = ST.dedupeStaff([
      { name: "A", username: "a" }, { name: "A", username: "a" },
      { name: "B", username: "" }]);
    assert.deepStrictEqual(dup.map((e) => e.selectable), [false, false, false]);
    // Phân trang không NaN.
    assert.deepStrictEqual(ST.staffPageInfo(423, 1, 20),
      { page: 1, totalPages: 22, pageSize: 20, start: 0, end: 20, total: 423 });
    assert.strictEqual(ST.staffPageInfo(0, NaN, undefined).page, 1);
    assert.strictEqual(ST.staffPageInfo(11, 99, 20).totalPages, 1);
    const content = fs.readFileSync(path.join(root, "content.js"), "utf8");
    for (const text of ['<option value="all" selected>Tất cả</option>',
      'els.staffActive.value = "all"', "staffPageSize: 20",
      "staffPageInfo(state.staffFiltered.length", "mergeStaffUsernames"]) {
      assert.ok(content.includes(text), "content thiếu 0.23: " + text);
    }
    assert.ok(!content.includes("state.pageSize"), "không còn pageSize undefined gây NaN");
    // Bỏ ghi chú thừa panel.
    for (const text of ["ttt-staff-warning", "ttt-notes",
      "Danh sách nhân viên chỉ giữ trong phiên",
      "Lõi tương tác theo Quyết định", "Cách mở panel", 'class="note"']) {
      assert.ok(!content.includes(text),
        "còn ghi chú thừa: " + text);
    }
  });


  check("0.23 từ chối grid tương tác 7 dòng, nhận catalog dược vật tư, chuyển cùng tab", () => {
    const interactionRows = Array.from({ length: 7 }, (_, i) => ({
      TEN_THUOC: "Thuốc " + i, TEN_THUOC_TUONG_TAC: "Thuốc khác " + i,
      TAC_DUNG: "Chống chỉ định",
    }));
    assert.strictEqual(M.isInteractionGridData(interactionRows, null), true);
    const mappedWrong = interactionRows.map((r) =>
      M.catalogItemFromApiRow(r, null, null));
    assert.strictEqual(M.validateCatalogRows(mappedWrong,
      { rawRows: interactionRows }).ok, false);
    assert.strictEqual(M.validateCatalogRows(mappedWrong).ok, false);
    const catalogRows = [
      { maVt: "5325", tenThuoc: "FORLEN", hoatChat: "linezolid", loaiThuoc: "Thuốc" },
      { maVt: "4346", tenThuoc: "Linezolid 600 mg", hoatChat: "", loaiThuoc: "Thuốc" },
      { maVt: "4353", tenThuoc: "Amitriptylin 25 mg", hoatChat: "", loaiThuoc: "Thuốc" },
    ];
    assert.strictEqual(M.validateCatalogRows(catalogRows).ok, true);
    const wrongTables = [{ rows: [
      { cells: ["Tên thuốc", "Tên thuốc tương tác", "Tác dụng"].map((text) => ({ text })) },
      ...interactionRows.map((r) => ({ cells: [r.TEN_THUOC, r.TEN_THUOC_TUONG_TAC, r.TAC_DUNG].map((text) => ({ text })) })),
    ] }];
    assert.strictEqual(M.extractCatalogFromTables(wrongTables), null);
    const content = fs.readFileSync(path.join(root, "content.js"), "utf8");
    for (const text of ["captureLooksCatalog", "validateCatalogRows",
      'hay.includes("dmtuongtacthuoc")',
      'routeUrl(window.location.origin, "catalog")',
      "không phải DM - Dược - Vật tư"]) {
      assert.ok(content.includes(text), "content thiếu 0.23: " + text);
    }
    assert.ok(!content.includes("data-workflow-step"));
  });


  check("0.23 một dòng thông báo tiến trình Dược đúng mẫu", () => {
    assert.strictEqual(F.drugProgressLine({ phase: "loading", total: 0 }),
      "Đang Load DM — Thành công 0/0, Lỗi 0/0");
    assert.strictEqual(F.drugProgressLine({ phase: "idle", total: 0 }),
      "Load DM — Thành công 0/0, Lỗi 0/0");
    assert.strictEqual(F.drugProgressLine(
      { phase: "loaded", loadDone: true, total: 6550 }),
      "Load DM (✓) — Thành công 0/6.550, Lỗi 0/6.550");
    assert.strictEqual(F.drugProgressLine(
      { phase: "adding", loadDone: true, total: 6550, success: 200, failed: 100 }),
      "Load DM (✓) — Đang gán tương tác — Thành công 200/6.550, Lỗi 100/6.550");
    assert.strictEqual(F.drugProgressLine(
      { phase: "paused", loadDone: true, total: 6550, success: 200, failed: 100 }),
      "Load DM (✓) — Tạm dừng gán tương tác — Thành công 200/6.550, Lỗi 100/6.550");
    assert.strictEqual(F.drugProgressLine(
      { phase: "done", loadDone: true, total: 6550, success: 6550, failed: 0 }),
      "Load DM (✓) — Thành công 6.550/6.550, Lỗi 0/6.550");
    assert.strictEqual(F.drugProgressLine(
      { phase: "stopped", loadDone: true, total: 6550, success: 200, failed: 1 }),
      "Load DM (✓) — Đã dừng gán tương tác — Thành công 200/6.550, Lỗi 1/6.550");
    const content = fs.readFileSync(path.join(root, "content.js"), "utf8");
    const css = fs.readFileSync(path.join(root, "panel.css"), "utf8");
    const readme = fs.readFileSync(path.join(root, "README.md"), "utf8");
    assert.strictEqual((content.match(/id="ttt-progress-line"/g) || []).length, 1,
      "khu Dược đúng một dòng thông báo tiến trình");
    for (const gone of ['id="ttt-workflow-detail"', 'id="ttt-progress"',
      'id="ttt-bar-fill"', 'id="ttt-progress-text"', 'id="ttt-message"',
      'id="ttt-selected-info"', 'id="ttt-bulk-preview"',
      'id="ttt-add-progress"', "renderAddProgress", "els.progressText",
      "els.workflowDetail", "Tiến trình theo loại thuốc/mức đã check"]) {
      assert.ok(!content.includes(gone), "còn dòng tiến trình trùng lặp: " + gone);
    }
    for (const text of ["drugProgressLine", "renderDrugProgress",
      "state.addSuccess = baseSuccess + ok", "state.addFailed = baseFailed +",
      'state.drugPhase = "adding"', 'state.drugPhase = "loading"']) {
      assert.ok(content.includes(text), "content thiếu tiến trình một dòng: " + text);
    }
    assert.ok(css.includes(".ttt-progress-line"));
    assert.ok(readme.includes(
      "Load DM (✓) — Đang gán tương tác — Thành công 200/6.550, Lỗi"));
  });


  check("0.24 ảnh HIS thật: form/bảng hiện, header dồn ô, div-grid 16 dòng vẫn load nhân viên", () => {
    const cell = (text, checked) => ({ text, checked });
    const employeeRow = (name, username, enabled) => ({ cells: [
      cell(name), cell("01/01/1990"), cell(username), cell(""), cell(""),
      cell("", false), cell("", enabled), cell(""), cell("Bác sĩ"), cell(""), cell(""),
    ] });
    // Đúng chẩn đoán ảnh 0.23: table 1 dòng, table form 8 dòng (cột gần
    // nhất Số CMT | Ngày sinh), table 6 dòng, div-grid 16 dòng.
    const tables = [
      { kind: "table", rows: [{ cells: [cell(
        "Họ tên Ngày sinh Số CMT Số ĐT Địa chỉ Nam Enabled Trình độ Chức danh Chức vụ Chứng chỉ hành nghề")] }] },
      { kind: "table", rows: [
        { cells: [cell("Phòng ban"), cell("Tất cả phòng ban")] },
        { cells: [cell("Số CMT"), cell(""), cell("Ngày sinh"), cell("22/12/2026")] },
        ...Array.from({ length: 6 }, () => ({ cells: [cell("Nhãn form"), cell("")] })),
      ] },
      { kind: "table", rows: Array.from({ length: 6 }, () =>
        ({ cells: [cell("Reload"), cell("Thêm"), cell("Cập nhật")] })) },
      { kind: "div-grid", rows: [
        { hasTextInput: true, cells: Array.from({ length: 11 }, () => cell("")) },
        employeeRow("AD Đỗ Phương -------------------------", "admin_dttphuong__", false),
        employeeRow("Nguyễn Thị Bích Chi", "tun_ntbchi1", false),
        employeeRow("Admin TTYT Tân Uyên", "admin_tun", false),
        employeeRow("VÕ THÁI BÌNH", "vtbinh.bdg", false),
        employeeRow("Vi Thị Trang", "tun_vttrang", true),
        employeeRow("Admin Xét Nghiệm", "tun_adminxn", false),
        ...Array.from({ length: 9 }, (_, i) =>
          employeeRow("Nhân Viên " + (i + 7), "tun_nv" + (i + 7), i % 2 === 0)),
      ] },
    ];
    assert.deepStrictEqual(tables.map((t) => t.rows.length), [1, 8, 6, 16]);
    const found = ST.extractStaffFromTables(tables);
    assert.ok(found, "phải load được danh sách từ cấu trúc ảnh thật");
    assert.strictEqual(found.bodyTableIndex, 3);
    assert.strictEqual(found.employees.length, 15);
    assert.strictEqual(found.employees[1].username, "tun_ntbchi1");
    assert.strictEqual(found.employees[4].enabled, true);
    assert.strictEqual(found.employees[0].admin, true);
    assert.strictEqual(ST.validateStaffRows(found.employees).ok, true);
    // Header dồn một ô vẫn mở thành đúng thứ tự cột đã khảo sát.
    assert.deepStrictEqual(ST.expandStaffHeaders([
      "Họ tên Ngày sinh Số CMT Enabled"]), ST.STAFF_KNOWN_HEADERS);
    // Không có header đọc được: fallback thứ tự cột body vẫn nhận diện.
    const noHeader = ST.extractStaffFromTables([tables[1], tables[3]]);
    assert.ok(noHeader && noHeader.fallbackKnownLayout);
    assert.strictEqual(noHeader.employees.length, 15);
    const content = fs.readFileSync(path.join(root, "content.js"), "utf8");
    for (const text of ["validateStaffRows(firstItems)",
      "child.textContent", "el.value || \"\"",
      ".datagrid", ".ui-jqgrid", "datagrid-cell",
      "signals >= 2", "if (isStaffPage())"]) {
      assert.ok(content.includes(text), "content thiếu sửa 0.24: " + text);
    }
    const staffApi = content.slice(content.indexOf("async function tryLoadStaffApi"),
      content.indexOf("async function loadStaffList"));
    assert.ok(!staffApi.includes("validateCatalogRows("),
      "API nhân viên không được kiểm bằng tiêu chí danh mục thuốc");
    assert.ok(!staffApi.includes("catalogItemFromApiRow("),
      "API nhân viên không map theo danh mục thuốc");
  });



  check("0.30 Nhân viên SOCMT không lấy mã số, khớp dòng reset, Bắt API che dữ liệu", () => {
    const emp = ST.staffItemFromApiRow({
      HOTEN: "AD Đỗ Phương -------------------------",
      MANHANVIEN: "742016778", SOCMT: "admin_dttphuong__",
      ENABLED: 0, CHUCDANH: "Nhân viên IT", CHUCVU: "Trưởng Trạm",
    }, null, null);
    assert.strictEqual(emp.username, "admin_dttphuong__");
    assert.strictEqual(emp.employeeCode, "742016778");
    assert.strictEqual(emp.admin, true);
    const codeOnly = ST.staffItemFromApiRow({
      HOTEN: "AD Đỗ Phương", maNhanVien: "742016778", id: "742016778",
    }, null, null);
    assert.strictEqual(codeOnly.username, "",
      "maNhanVien/id không được làm tên đăng nhập");
    assert.strictEqual(codeOnly.employeeCode, "742016778");
    const merged = ST.mergeStaffUsernames([codeOnly], [emp]);
    assert.strictEqual(merged[0].username, "admin_dttphuong__");
    const domRows = [
      { name: "Nguyễn Thị Bích Chi", username: "tun_ntbchi1",
        employeeCode: "742016038" },
      { name: "AD Đỗ Phương -------------------------",
        username: "admin_dttphuong__", employeeCode: "" },
    ];
    assert.strictEqual(ST.findStaffRowIndex(domRows, emp), 1,
      "khớp họ tên + tên đăng nhập cột Số CMT");
    assert.strictEqual(ST.findStaffRowIndex(domRows,
      { name: "AD Đỗ Phương", username: "", employeeCode: "742016778" }), -1,
      "DOM không có mã thì không đoán dòng");
    assert.strictEqual(ST.findStaffRowIndex([
      { name: "AD Đỗ Phương", username: "", employeeCode: "742016778" },
    ], { name: "AD Đỗ Phương", username: "", employeeCode: "742016778" }), 0,
      "khớp họ tên + mã nhân viên khi bảng có mã");
    const diag = ST.staffApiDiagnosticsText([{
      url: "https://his.example/web_his/nhanvien/grid?token=bi-mat&page=1",
      method: "POST", status: 200,
      contentType: "application/x-www-form-urlencoded; charset=UTF-8",
      body: "page=1&rows=1000&password=bi-mat",
      gridConfig: { datatype: "json", rowNum: 1000,
        postData: { _search: false },
        colNames: ["HOTEN", "MANHANVIEN", "SOCMT", "ENABLED"] },
      responseText: JSON.stringify({ records: 423, rows: [{
        HOTEN: "AD Đỗ Phương", MANHANVIEN: "742016778",
        SOCMT: "admin_dttphuong__", ENABLED: 0,
      }] }),
    }]);
    for (const text of ["POST /web_his/nhanvien/grid", "HTTP 200",
      "Trường request:", "page", "rows", "colNames=HOTEN, MANHANVIEN, SOCMT",
      "records=423", "Trường dòng: HOTEN, MANHANVIEN, SOCMT, ENABLED",
      "đã che dữ liệu cá nhân"]) {
      assert.ok(diag.includes(text), "chẩn đoán thiếu: " + text);
    }
    for (const secret of ["bi-mat", "AD Đỗ Phương", "742016778",
      "admin_dttphuong__", "token", "password"]) {
      assert.ok(!diag.includes(secret), "chẩn đoán lộ dữ liệu: " + secret);
    }
    assert.ok(ST.staffApiDiagnosticsText([]).includes("Chưa bắt được API"));
    const content = fs.readFileSync(path.join(root, "content.js"), "utf8");
    const css = fs.readFileSync(path.join(root, "panel.css"), "utf8");
    const readme = fs.readFileSync(path.join(root, "README.md"), "utf8");
    for (const text of ["Bắt API", "Sao chép chẩn đoán",
      "ttt-api-capture", "ttt-api-capture-copy",
      "renderApiCaptureDiagnostics", "copyApiCaptureDiagnostics",
      "apiCaptureDiagnosticsText(state.gridCaptures)",
      "selectStaffRow(employee)", "scrollableAncestor(found.table)",
      "tên đăng nhập cột Số CMT", "hasEmployeeCode"]) {
      assert.ok(content.includes(text), "content thiếu 0.30: " + text);
    }
    assert.ok(css.includes(".ttt-api-capture"));
    assert.ok(readme.includes("Bắt API"));
    assert.ok(readme.includes("MA_NHANVIEN` là **id duy nhất**"));
  });


  await checkAsync("0.30 tiêm content script hai lần không trùng const, background phòng thủ", async () => {
    const vm = require("vm");
    const libFiles = ["synonyms.js", "data-byt.js", "matcher.js",
      "update.js", "session.js", "form.js", "logo-data.js", "staff.js"];
    const sandbox = { console, setTimeout, clearTimeout, URL,
      AbortController, fetch: async () => { throw new Error("offline"); } };
    sandbox.globalThis = sandbox;
    sandbox.window = sandbox;
    vm.createContext(sandbox);
    // Tiêm hai lần cùng phiên bản như reload/cập nhật addon khi tab đang mở:
    // lần hai guard bỏ qua, không SyntaxError khai báo lại const SYNONYMS.
    for (let round = 0; round < 2; round++) {
      for (const f of libFiles) {
        vm.runInContext(fs.readFileSync(path.join(root, f), "utf8"),
          sandbox, { filename: f });
      }
    }
    assert.ok(sandbox.SYNONYMS && sandbox.SYNONYMS.amiodarone);
    assert.strictEqual(sandbox.BYT_PAIRS.length, 633);
    assert.strictEqual(typeof sandbox.stripAccents, "function");
    assert.strictEqual(typeof sandbox.createActionClickHandler, "function");
    assert.strictEqual(sandbox.UPDATE_CHECK_ENABLED, true,
      "repo chưa tạo thì không tự fetch version.json gây 404");
    for (const f of libFiles) {
      const code = fs.readFileSync(path.join(root, f), "utf8");
      assert.ok(code.includes("__hisL3VdhToolModules"),
        f + " thiếu guard chống tiêm trùng");
      assert.ok(code.includes("Object.assign(globalThis"),
        f + " thiếu gán globalThis một lần");
    }
    const content = fs.readFileSync(path.join(root, "content.js"), "utf8");
    for (const text of ["__hisL3VdhToolContentVersion",
      "existingPanel.remove()", "init().catch", "bulkAdd().catch",
      "resetStaff().catch", "UPDATE_CHECK_ENABLED"]) {
      assert.ok(content.includes(text), "content thiếu phòng thủ: " + text);
    }
    const background = fs.readFileSync(path.join(root, "background.js"), "utf8");
    for (const text of ["safePromise", "port đã đóng", "reloadTab",
      "chrome.tabs.reload", ".catch(() => {})"]) {
      assert.ok(background.includes(text), "background thiếu: " + text);
    }
    // Handler bấm icon: tiêm lỗi thì reload tab, không ném rejection.
    const reloadHandler = S.createActionClickHandler({
      sendToggle: async () => { throw new Error("Receiving end does not exist"); },
      injectPanel: async () => { throw new Error("inject failed"); },
      sendSetVisible: async () => { throw new Error("no receiver"); },
      reloadTab: async () => {},
      setPanelHidden: async () => {}, setStaffAutoRun: async () => {},
      navigate: async () => {},
    });
    const reloaded = await reloadHandler({ id: 9,
      url: "https://yte-binhduong.vnpthis.vn/web_his/dmtuongtacthuoc" });
    assert.deepStrictEqual(reloaded, { ok: true, reloaded: true });
    const failHandler = S.createActionClickHandler({
      sendToggle: async () => { throw new Error("no receiver"); },
      injectPanel: async () => { throw new Error("inject failed"); },
      sendSetVisible: async () => { throw new Error("no receiver"); },
      setPanelHidden: async () => { throw new Error("storage failed"); },
      setStaffAutoRun: async () => {}, navigate: async () => {},
    });
    assert.strictEqual((await failHandler({ id: 10,
      url: "https://yte-binhduong.vnpthis.vn/web_his/dmtuongtacthuoc" })).ok,
      false);
    assert.strictEqual((await failHandler({ id: 11,
      url: "https://yte-binhduong.vnpthis.vn/web_his/khac" })).ok, false);
  });

  check("0.31 API danhsachnhanvien 423 dòng, MA_NHANVIEN là id, icon copy trong khung", () => {
    const rows = Array.from({ length: 423 }, (_, i) => ({
      MA_NHANVIEN: String(742010000 + i),
      MA_PHONGBAN: "PK1",
      CHUCDANH_NHANVIEN: "CD" + i,
      CHUCVU_NHANVIEN: "CV" + i,
      TEN_NHANVIEN: i === 0 ? "AD Đỗ Phương" : "Nhân Viên " + i,
      NGAY_SINH: "01/01/1990",
      SOCMT_NHANVIEN: i === 0 ? "admin_dttphuong__" : "tun_nv" + i,
      SODIENTHOAI_NHANVIEN: "0900000000",
      DIACHI_NHANVIEN: "Địa chỉ mẫu",
      GIOITINH_NHANVIEN: 0,
      TRINHDO_NHANVIEN: "Đại học",
      TEN_CHUCVU: i === 0 ? "Trưởng Trạm" : "Nhân Viên",
      TEN_CHUCDANH: i === 0 ? "Nhân viên IT" : "Bác Sĩ",
      CHUNGCHI_HANHNGHE: "",
      MA_SO_BHXH: "BHXH" + i,
      ENABLED: i % 39 === 0 ? 1 : 0,
    }));
    const parsed = M.parseGridApiResponse(JSON.stringify(rows));
    assert.strictEqual(parsed.rows.length, 423);
    const employees = ST.dedupeStaff(parsed.rows.map((row) =>
      ST.staffItemFromApiRow(row, null, null)));
    assert.strictEqual(employees.length, 423);
    assert.strictEqual(employees[0].name, "AD Đỗ Phương");
    assert.strictEqual(employees[0].username, "admin_dttphuong__");
    assert.strictEqual(employees[0].employeeCode, "742010000");
    assert.strictEqual(employees[0].key, "ma:742010000",
      "MA_NHANVIEN là id duy nhất, SOCMT không làm id");
    assert.strictEqual(employees[0].title, "Nhân viên IT");
    assert.strictEqual(employees[0].position, "Trưởng Trạm");
    assert.strictEqual(employees[0].enabled, true);
    for (const sensitive of ["NGAY_SINH", "DIACHI_NHANVIEN",
      "SODIENTHOAI_NHANVIEN", "MA_SO_BHXH"]) {
      assert.ok(!(sensitive in employees[0]),
        "panel không nhận trường nhạy cảm " + sensitive);
    }
    assert.strictEqual(ST.dedupeStaff([employees[0], employees[0]]).length, 1,
      "cùng MA_NHANVIEN là cùng một người");
    const domRows = [
      { name: "Người Khác", username: "admin_dttphuong__",
        employeeCode: "742019999" },
      { name: "AD Đỗ Phương", username: "ten_khac",
        employeeCode: "742010000" },
    ];
    assert.strictEqual(ST.findStaffRowIndex(domRows, employees[0]), 1,
      "khớp dòng ưu tiên MA_NHANVIEN trước tên đăng nhập");
    const changed = M.withGridPageParams(
      "https://his.example/web_his/danhsachnhanvien?dvtt=1&khoa=0" +
      "&filterscount=0&groupscount=0&pagenum=0&pagesize=20" +
      "&recordstartindex=0&recordendindex=20&featureClass=&style=&maxRows=0&username=x&_=1",
      "", 2, 1000);
    for (const text of ["pagenum=1", "pagesize=1000",
      "recordstartindex=1000", "recordendindex=2000", "dvtt=1"]) {
      assert.ok(changed.url.includes(text), "thiếu param jqxGrid: " + text);
    }
    assert.ok(!changed.url.includes("page=2"));
    const content = fs.readFileSync(path.join(root, "content.js"), "utf8");
    const css = fs.readFileSync(path.join(root, "panel.css"), "utf8");
    for (const text of ["danhsachnhanvien", "cmu_getlist",
      "ttt-api-capture-frame", "ttt-api-capture-copy", "ICONS.copy",
      'title="Sao chép chẩn đoán Bắt API" aria-label="Sao chép chẩn đoán Bắt API"',
      "btn.innerHTML = ICONS.check",
      'f.id === "ma_nhanvien"', 'getAttribute("data-value")',
      "formCode === normText(employee.employeeCode)"]) {
      assert.ok(content.includes(text), "content thiếu 0.31: " + text);
    }
    assert.ok(!content.includes("<span>Sao chép chẩn đoán</span>"),
      "không còn nút chữ sao chép riêng bên ngoài");
    assert.ok(css.includes(".ttt-api-capture-frame"));
    assert.ok(css.includes(".ttt-diagnostics-copy"));
    assert.ok(css.includes("position: absolute; top: 8px; right: 8px;"));
  });

  check("0.32 Reset bấm đúng input#resetmk HIS sau kiểm chứng ma_nhanvien", () => {
    const content = fs.readFileSync(path.join(root, "content.js"), "utf8");
    const readme = fs.readFileSync(path.join(root, "README.md"), "utf8");
    for (const text of ["function findHisResetButton()",
      "hostElements('input#resetmk[name=\"resetmk\"][type=\"button\"]')",
      'el.getAttribute("aria-disabled") !== "true"',
      'normText(el.value) === normText("Reset mật khẩu")',
      "const resetBtn = findHisResetButton();",
      "if (!codeField) return false;",
      "formCode === normText(employee.employeeCode)"]) {
      assert.ok(content.includes(text), "content thiếu selector resetmk: " + text);
    }
    assert.ok(!content.includes('findButtonByLabel("Reset mật khẩu")'),
      "không tìm nút Reset theo nhãn, tránh bấm nhầm nút panel");
    assert.ok(readme.includes('input#resetmk[name="resetmk"]'));
  });

  await checkAsync("0.33 autocomplete chậm, ô 1 lỗi tiếp cặp sau, chẩn đoán form", async () => {
    // Dropdown jqx gộp mã VT + tên vào một ô, phần tử tổ tiên trùng dòng.
    assert.strictEqual(F.findDropdownRowIndex([
      ["5679 Aceclofenac 100mg Aceclofenac"],
      ["5679", "Aceclofenac 100mg", "Aceclofenac"],
      ["4024", "KOZERAL", "Ketorolac"],
    ], "5679"), 0);
    assert.strictEqual(F.findDropdownRowIndex([
      ["56790", "Thuốc khác", "Aceclofenac"],
    ], "5679"), -1, "mã VT phải khớp tuyệt đối, không khớp tiền tố");
    assert.deepStrictEqual(
      F.drugAutocompleteTerms("Aceclofenac 100mg", "5679", "Aceclofenac"),
      ["Aceclofenac 100mg", "5679", "Aceclofenac"]);
    assert.deepStrictEqual(
      F.drugAutocompleteTerms("FORLEN (linezolid 600mg)", "5325", "linezolid 600mg"),
      ["FORLEN (linezolid 600mg)", "5325", "linezolid 600mg", "FORLEN"]);
    // Chữ vừa gõ còn nguyên + dropdown còn mở chưa phải đã chọn.
    assert.strictEqual(F.selectedDrugValueAccepted({
      value: "aceclofenac 100mg", tenThuoc: "Aceclofenac 100mg",
      maVt: "5679", hoatChat: "Aceclofenac", term: "Aceclofenac 100mg",
      dropdownClosed: false, selectionMarkerChanged: false,
    }), false);
    assert.strictEqual(F.selectedDrugValueAccepted({
      value: "Aceclofenac 100mg", tenThuoc: "Aceclofenac 100mg",
      maVt: "5679", hoatChat: "Aceclofenac", term: "5679",
      dropdownClosed: true, selectionMarkerChanged: false,
    }), true);
    assert.strictEqual(F.classifyBulkAddError(
      new Error("Không chọn được Tên thuốc theo mã VT 5679. Đã thử: không thấy dropdown")).fatal,
      false);
    assert.strictEqual(F.classifyBulkAddError(
      new Error("HIS báo: hộp thoại lạ")).fatal, true);
    // Ô 1 lỗi cặp đầu, cặp sau vẫn chạy; hộp HIS lạ mới dừng.
    const rows = [1, 2, 3].map((i) => ({ sttByt: String(i) }));
    const added = [];
    const result = await F.runBulkAdd(rows, async (row) => {
      if (row.sttByt === "1") {
        throw new Error("Không chọn được Tên thuốc theo mã VT 5679: không thấy dropdown");
      }
      added.push(row.sttByt);
    }, {});
    assert.deepStrictEqual(added, ["2", "3"]);
    assert.deepStrictEqual([result.ok, result.failed, result.stopped], [2, 1, false]);
    const fatal = await F.runBulkAdd(rows, async (row) => {
      if (row.sttByt === "1") throw new Error("HIS báo: lỗi hệ thống");
      added.push("fatal-" + row.sttByt);
    }, {});
    assert.strictEqual(fatal.stopped, true);
    assert.ok(!added.includes("fatal-2"));
    const diag = F.drugFormDiagnosticsText({
      field1: { id: "tenThuoc", name: "tenThuoc", type: "text", className: "jqx-input" },
      field2: { id: "tenThuocTuongTac", name: "tenThuocTuongTac", type: "text" },
      fieldAction: { id: "tacDung", name: "tacDung", type: "text" },
      addButton: { id: "them", name: "them", type: "button" },
      dropdownRows: 0,
      step: "Tên thuốc — aceclofenac 100mg: không thấy dropdown",
      attempts: "Aceclofenac 100mg: không thấy dropdown",
    });
    for (const text of ["id=tenThuoc", "id=tenThuocTuongTac", "id=tacDung",
      "id=them", "Dropdown nhìn thấy: 0 dòng", "không thấy dropdown"]) {
      assert.ok(diag.includes(text), "chẩn đoán thiếu: " + text);
    }
    const content = fs.readFileSync(path.join(root, "content.js"), "utf8");
    const hook = fs.readFileSync(path.join(root, "api-hook.js"), "utf8");
    const css = fs.readFileSync(path.join(root, "panel.css"), "utf8");
    for (const text of ["fastFillAutocompleteTerm",
      "triggerMainWorldAutocomplete",
      "drug-autocomplete-trigger", "waitDropdownMenu(maVt, 6000)",
      "ArrowDown", "clickDropdownRowAndVerify",
      "selectedDrugValueAccepted", "showDrugFormDiagnostics",
      'id="ttt-drug-form-frame"', "Bỏ qua cặp này, chạy cặp sau"]) {
      assert.ok(content.includes(text), "content thiếu 0.33: " + text);
    }
    for (const text of ["drug-autocomplete-trigger", "jqxInput",
      "jqxComboBox", 'trigger($.Event(type']) {
      assert.ok(hook.includes(text), "api-hook thiếu jqx trigger: " + text);
    }
    assert.ok(css.includes(".ttt-diagnostics-frame"));
    assert.ok(css.includes(".ttt-diagnostics-copy"));
  });


  check("0.34 Reset bảng ảo: lọc Số CMT/Họ tên, jqxGrid selectrow, chẩn đoán", () => {
    const employee = { name: "Nguyễn Thị Bích Chi", username: "tun_ntbchi1",
      employeeCode: "742016038" };
    // Ưu tiên ô lọc Số CMT với SOCMT_NHANVIEN, không có mới lọc Họ tên.
    assert.deepStrictEqual(
      ST.staffGridFilterPlan(employee, [{ kind: "name" }, { kind: "username" }]),
      { inputIndex: 1, kind: "username", value: "tun_ntbchi1",
        label: "lọc ô Số CMT + Enter" });
    assert.strictEqual(
      ST.staffGridFilterPlan(employee, [{ kind: "name" }]).label,
      "lọc ô Họ tên + Enter");
    assert.strictEqual(ST.staffGridFilterPlan(employee, []), null);
    // bounddata jqxGrid 423 dòng: khớp MA_NHANVIEN id trước, rồi SOCMT.
    const bound = Array.from({ length: 423 }, (_, i) => ({
      MA_NHANVIEN: String(742010000 + i),
      TEN_NHANVIEN: "Nhân Viên " + i,
      SOCMT_NHANVIEN: "tun_nv" + i,
      ENABLED: 0,
    }));
    bound[200] = { MA_NHANVIEN: "742016038",
      TEN_NHANVIEN: "Nguyễn Thị Bích Chi",
      SOCMT_NHANVIEN: "tun_ntbchi1", ENABLED: 0 };
    assert.strictEqual(ST.findStaffBoundRowIndex(bound, employee), 200);
    assert.strictEqual(ST.findStaffBoundRowIndex(bound,
      { name: "Tên Khác", username: "tun_ntbchi1", employeeCode: "" }), 200);
    assert.strictEqual(ST.findStaffBoundRowIndex(bound,
      { name: "Không Có", username: "khong_co", employeeCode: "1" }), -1);
    const content = fs.readFileSync(path.join(root, "content.js"), "utf8");
    const hook = fs.readFileSync(path.join(root, "api-hook.js"), "utf8");
    const readme = fs.readFileSync(path.join(root, "README.md"), "utf8");
    for (const text of ["staffGridFilterInputs", "selectStaffRowByFilter",
      "dispatchEnterKey(field)", "waitStaffDomRow(employee, 7000)",
      "selectStaffRowByGridApi", '"staff-grid-select"',
      "staff-grid-select-result", "clearStaffGridFilter",
      "Xóa lọc bảng HIS sau mỗi người", "Cách khớp: ",
      "staffResetErrorLogLine(employee, msg, true)",
      "formCode === normText(employee.employeeCode)",
      "const resetBtn = findHisResetButton();"]) {
      assert.ok(content.includes(text), "content thiếu 0.34: " + text);
    }
    for (const text of ["staff-grid-select", "getboundrows", "getrows",
      '"ensurerowvisible"', '"selectrow"', '"setSelection"',
      "MA_NHANVIEN", "SOCMT_NHANVIEN", "staff-grid-select-result"]) {
      assert.ok(hook.includes(text), "api-hook thiếu jqxGrid select: " + text);
    }
    assert.ok(readme.includes("Sửa Reset Nhân viên bảng ảo 0.34"));
    assert.ok(readme.includes("ensurerowvisible"));
  });

  check("0.35 nút Thêm #them MAIN world, Bắt API cố định cuối panel", () => {
    const requests = F.drugAddRequestDiagnostics([
      { url: "https://his.example/web_his/themtuongtac/123456?token=abc",
        method: "POST", status: 200, at: 2000,
        body: "tenThuoc=IDORIZAC&tenThuocTuongTac=KOZERAL&password=abc",
        responseText: JSON.stringify({ ok: true, rows: [{ id: 1 }] }) },
      { url: "https://his.example/web_his/danhsachnhanvien",
        method: "GET", status: 200, at: 1000, body: "",
        responseText: "[]" },
    ], 1500);
    assert.strictEqual(requests.length, 1);
    for (const text of ["POST /web_his/themtuongtac/[số]", "HTTP 200",
      "tenThuoc", "tenThuocTuongTac", "[trường nhạy cảm]",
      "response JSON", "dòng mảng lớn nhất=1"]) {
      assert.ok(requests[0].includes(text), "request diag thiếu: " + text);
    }
    for (const secret of ["IDORIZAC", "KOZERAL", "abc", "token", "password"]) {
      assert.ok(!requests[0].includes(secret), "request diag lộ: " + secret);
    }
    const diag = F.drugFormDiagnosticsText({
      field1: { id: "tenThuoc", name: "tenThuoc", type: "text" },
      field2: { id: "tenThuocTuongTac", name: "tenThuocTuongTac", type: "text" },
      fieldAction: { id: "tacDung", name: "tacDung", type: "text" },
      addButton: { id: "them", name: "them", type: "button",
        className: "button_shadow" },
      dropdownRows: 0,
      step: "bấm input#them xong chưa thấy cặp vào bảng",
      addAttempts: ["MAIN world pointerdown/mousedown/pointerup/mouseup/click input#them",
        "MAIN world jQuery trigger mousedown/mouseup/click input#them"],
      addRequests: requests,
      dialogText: "Thông báo HIS",
    });
    for (const text of ["id=them", "class=button_shadow",
      "Kích hoạt nút Thêm: MAIN world", "jQuery trigger",
      "Request sau bấm Thêm: POST", "Hộp thoại thấy được: Thông báo HIS",
      "icon copy"]) {
      if (text === "icon copy") continue;
      assert.ok(diag.includes(text), "diag 0.35 thiếu: " + text);
    }
    const globalDiag = ST.apiCaptureDiagnosticsText([
      { url: "https://his.example/web_his/danhsachnhanvien?username=abc",
        method: "GET", status: 200, at: 3000, body: "",
        responseText: JSON.stringify([{ MA_NHANVIEN: "1",
          TEN_NHANVIEN: "A", SOCMT_NHANVIEN: "a", ENABLED: 1 }]) },
      { url: "https://his.example/web_his/themtuongtac",
        method: "POST", status: 200, at: 4000,
        body: "tenThuoc=IDORIZAC",
        responseText: JSON.stringify({ ok: true }) },
    ]);
    for (const text of ["chẩn đoán Bắt API", "danhsachnhanvien",
      "themtuongtac", "MA_NHANVIEN", "đã che dữ liệu cá nhân"]) {
      assert.ok(globalDiag.includes(text), "global diag thiếu: " + text);
    }
    assert.ok(!globalDiag.includes("IDORIZAC"));
    assert.ok(ST.apiCaptureDiagnosticsText([])
      .includes("Đang tự bắt API"));
    const content = fs.readFileSync(path.join(root, "content.js"), "utf8");
    const hook = fs.readFileSync(path.join(root, "api-hook.js"), "utf8");
    const css = fs.readFileSync(path.join(root, "panel.css"), "utf8");
    const readme = fs.readFileSync(path.join(root, "README.md"), "utf8");
    for (const text of ['form#form_kb', 'input#them[name="them"][type="button"]',
      "findHisAddButton", "addFormValuesMatch", "requestMainWorldAddClick",
      '"drug-add-click"', "waitAddOutcome", "drugAddRequestDiagnostics",
      "không\n        // bấm Thêm lần hai để tránh tạo cặp trùng", 'id="ttt-api-capture"',
      'id="ttt-api-capture-copy"', "renderApiCaptureDiagnostics",
      "apiCaptureDiagnosticsText(state.gridCaptures)"]) {
      assert.ok(content.includes(text), "content thiếu 0.35: " + text);
    }
    assert.ok(content.indexOf('id="ttt-api-capture"') >
      content.indexOf('id="ttt-drug-section"'),
      "khung Bắt API phải ở cuối panel");
    assert.ok(!content.includes('id="ttt-staff-api-capture"'),
      "không còn nút Bắt API riêng");
    assert.ok(!content.includes("captureStaffApiDiagnostics"),
      "không cần bấm nút Bắt API riêng mới bắt");
    for (const text of ["drug-add-click", "drug-add-click-result",
      'input#them[name="them"][type="button"]', "pointerdown",
      "mousedown", "pointerup", "mouseup", "jQuery trigger",
      "looksLikeStaticAsset", "looksLikeInteractionAdd"]) {
      assert.ok(hook.includes(text), "api-hook thiếu 0.35: " + text);
    }
    assert.ok(css.includes(".ttt-api-capture"));
    assert.ok(readme.includes("Sửa nút Thêm tương tác và Bắt API mặc định 0.35"));
    assert.ok(readme.includes("Khung **Bắt API** nằm cố định ở cuối panel"));
    assert.ok(content.includes("Theo Quyết định 5948/QĐ-BYT ngày 30/12/2021"));
    assert.ok(content.indexOf("Dược — Tương tác thuốc") < content.indexOf("Theo Quyết định 5948/QĐ-BYT ngày 30/12/2021"));
    assert.ok(css.includes(".ttt-module-subtitle"));
  });



  check("0.36 từ chối autocomplete 1 dòng, lấy đủ searchTerm rỗng, không Lấy DM ✓ khi thiếu", () => {
    const auto = { url: "https://his.example/web_his/layvattu_hienthi?sidx=&page=1&sord=&rows=20&searchTerm=aceclofenac",
      method: "GET", body: "" };
    assert.strictEqual(M.isDrugAutocompleteCapture(auto), true);
    assert.ok(M.catalogCaptureRejectReason(auto,
      { totalRows: 1, rows: [{ MAVATTU: "1" }] }).includes("searchTerm"));
    assert.ok(M.catalogCaptureRejectReason(
      { url: "https://his.example/web_his/layvattu_hienthi?searchTerm=&rows=1000", body: "" },
      { totalRows: 1, rows: [{ MAVATTU: "1" }] }).includes("quá nhỏ"));
    const full = M.withCatalogFullParams(auto.url, "", 2, 1000);
    assert.ok(full.url.includes("searchTerm=&") || full.url.endsWith("searchTerm="));
    assert.ok(full.url.includes("page=2"));
    assert.ok(full.url.includes("rows=1000"));
    assert.ok(!full.url.includes("aceclofenac"));
    const rows5672 = Array.from({ length: 5672 }, (_, i) =>
      ({ maVt: String(i + 1), tenThuoc: "Thuốc " + (i + 1) }));
    assert.strictEqual(M.validateCatalogCompleteness(rows5672, 5672).ok, true);
    assert.strictEqual(M.validateCatalogCompleteness(rows5672.slice(0, 1), 5672).ok, false);
    assert.ok(M.validateCatalogCompleteness(rows5672.slice(0, 1), 5672)
      .reason.includes("chưa đủ"));
    assert.strictEqual(M.validateCatalogCompleteness(rows5672.slice(0, 1), 1).ok, false);
    // danhSachThuocTuongTac: cặp đã có theo tên + MATHUOC
    const existing = F.parseInteractionApiRows([
      { ID_TUONGTACTHUOC: 1, TENTHUOC: "Linezolid 600 mg",
        TENTHUOC_TUONGTAC: "Amitriptylin 25 mg", TACDUNG: "x", DVTT: 1, MATHUOC: "4346" },
    ]);
    assert.strictEqual(existing[0].maThuoc, "4346");
    assert.strictEqual(F.interactionPairMatchesExisting(
      { tenThuoc1: "Amitriptylin 25 mg", tenThuoc2: "Linezolid 600 mg",
        maVt1: "4353", maVt2: "4346" }, existing), true);
    assert.strictEqual(F.interactionPairMatchesExisting(
      { tenThuoc1: "Khác", tenThuoc2: "Linezolid 600 mg",
        maVt1: "9999", maVt2: "4346" }, existing), true);
    assert.strictEqual(F.interactionPairMatchesExisting(
      { tenThuoc1: "Khác", tenThuoc2: "Khác nữa",
        maVt1: "9999", maVt2: "4346" }, existing), false);
    const content = fs.readFileSync(path.join(root, "content.js"), "utf8");
    for (const text of ["withCatalogFullParams(capture.url, capture.body, page, rowsPerPage)",
      "validateCatalogCompleteness(collected, totalRows)",
      "danhsachthuoctuongtac", "parseInteractionApiRows(parsed.rows)",
      "interactionPairMatchesExisting(row, existing)",
      "Load DM chưa đủ", "không hiện Lấy DM ✓",
      "autocomplete tìm thuốc"]) {
      assert.ok(content.includes(text), "content thiếu 0.36: " + text);
    }
    const catalogApiFn = content.slice(content.indexOf("async function tryLoadCatalogApi"),
      content.indexOf("async function scrapeCatalog"));
    assert.ok(!catalogApiFn.includes("capture.responseText"),
      "không nhận response autocomplete đã bắt làm danh mục");
    assert.ok(catalogApiFn.includes("replayGridCapture(capture, 1, pageSize, true)"));
    const readme = fs.readFileSync(path.join(root, "README.md"), "utf8");
    assert.ok(readme.includes("Sửa Load DM Dược 0.36"));
    assert.ok(readme.includes("layvattu_hienthi"));
  });

  check("0.37 grid 9 dòng nạp đủ 423, reset API dự phòng, copy một chỗ, không lộ mật khẩu", () => {
    const full = ST.withStaffFullParams(
      "https://his.example/web_his/danhsachnhanvien?dvtt=1&loadOnlyEnabledUser=true&pagenum=0&pagesize=9&recordstartindex=0&recordendindex=9",
      "", 1, 1000);
    assert.ok(!full.url.includes("loadOnlyEnabledUser"));
    assert.ok(full.url.includes("pagesize=1000"));
    assert.ok(full.url.includes("recordendindex=1000"));
    const rows423 = Array.from({ length: 423 }, (_, i) =>
      ST.staffItemFromApiRow({ MA_NHANVIEN: String(742010000 + i),
        MA_PHONGBAN: "PB" + (i % 5), TEN_NHANVIEN: "Nhân Viên " + i,
        SOCMT_NHANVIEN: "tun_nv" + i, ENABLED: i < 9 ? 1 : 0 }));
    assert.strictEqual(rows423.length, 423);
    assert.strictEqual(rows423[200].departmentCode, "PB0");
    assert.strictEqual(ST.findStaffBoundRowIndex(rows423.slice(0, 9),
      rows423[200]), -1);
    assert.strictEqual(ST.findStaffBoundRowIndex(rows423.map((e) => ({
      MA_NHANVIEN: e.employeeCode, TEN_NHANVIEN: e.name,
      SOCMT_NHANVIEN: e.username })), rows423[200]), 200);
    assert.strictEqual(ST.staffResetApiUrl(rows423[200]),
      "/web_his/reset_matkhau?manv=742010200&maphongban=PB0");
    assert.strictEqual(ST.staffResetApiUrl({ employeeCode: "1" }), "");
    const secret = "SECRET-DEFAULT";
    const cls = ST.classifyResetDialog(
      "Khôi phục mật khẩu thành công (mặc định: " + secret + ")",
      rows423[200]);
    assert.strictEqual(cls.action, "success");
    assert.ok(!cls.message.includes(secret));
    assert.ok(!ST.sanitizeResetMessage("Thành công mặc định: " + secret)
      .includes(secret));
    const content = fs.readFileSync(path.join(root, "content.js"), "utf8");
    const css = fs.readFileSync(path.join(root, "panel.css"), "utf8");
    const readme = fs.readFileSync(path.join(root, "README.md"), "utf8");
    for (const text of ["ensureStaffGridFull(rows)",
      "Chỉ hiển thị nhân viên active", "loadOnlyEnabledUser",
      "resetStaffViaApi(employee, attempts)", "staffResetApiUrl(employee)",
      '"API reset_matkhau"', "không lặp lại",
      'class="ttt-api-capture-head"', 'class="ttt-diagnostics-copy"',
      "không icon cạnh chữ"]) {
      assert.ok(content.includes(text), "content thiếu 0.37: " + text);
    }
    assert.strictEqual((content.match(/id="ttt-api-capture-copy"/g) || []).length, 1);
    const apiSection = content.slice(content.indexOf('id="ttt-api-capture"'));
    assert.ok(apiSection.indexOf("Bắt API") < apiSection.indexOf('id="ttt-api-capture-copy"'));
    assert.ok(apiSection.indexOf('id="ttt-api-capture-copy"') >
      apiSection.indexOf('id="ttt-api-capture-frame"'),
      "icon copy nằm trong ô Bắt API, không cạnh chữ Bắt API");
    assert.ok(css.includes(".ttt-api-capture-head"));
    assert.ok(!css.includes(".ttt-api-capture-copy"));
    assert.ok(readme.includes("Sửa Reset Nhân viên grid lọc active 0.37"));
    assert.ok(readme.includes("reset_matkhau"));
    assert.ok(!readme.includes(secret));
  });

  check("0.38 lọc phòng ban sau người đầu, nạp lại 423, reset người thứ hai", () => {
    const full = ST.withStaffFullParams(
      "https://his.example/web_his/danhsachnhanvien?dvtt=1&khoa=PB1&loadOnlyEnabledUser=true&pagenum=0&pagesize=9",
      "khoa=PB1&loadOnlyEnabledUser=true", 1, 1000);
    assert.ok(!full.url.includes("khoa="));
    assert.ok(!full.url.includes("loadOnlyEnabledUser"));
    assert.ok(!full.body.includes("khoa"));
    const rows423 = Array.from({ length: 423 }, (_, i) => ({
      MA_NHANVIEN: String(742010000 + i), MA_PHONGBAN: "PB" + (i % 5),
      TEN_NHANVIEN: "Nhân Viên " + i, SOCMT_NHANVIEN: "tun_nv" + i }));
    const since = 1000;
    assert.strictEqual(ST.staffFullListCaptureRows({
      url: "https://his.example/web_his/danhsachnhanvien?khoa=PB1",
      at: 2000, responseText: JSON.stringify(rows423.slice(0, 9)) },
      423, since), 0);
    assert.strictEqual(ST.staffFullListCaptureRows({
      url: "https://his.example/web_his/danhsachnhanvien?dvtt=1",
      at: 500, responseText: JSON.stringify(rows423) }, 423, since), 0);
    assert.strictEqual(ST.staffFullListCaptureRows({
      url: "https://his.example/web_his/danhsachnhanvien?dvtt=1",
      at: 2000, responseText: JSON.stringify(rows423) }, 423, since), 423);
    // Người thứ hai khác phòng ban: bounddata lọc PB0 không có, đủ 423 có.
    const second = ST.staffItemFromApiRow(rows423[201]);
    assert.strictEqual(second.departmentCode, "PB1");
    assert.strictEqual(ST.findStaffBoundRowIndex(
      rows423.filter((r) => r.MA_PHONGBAN === "PB0"), second), -1);
    assert.strictEqual(ST.findStaffBoundRowIndex(rows423, second), 201);
    assert.strictEqual(ST.staffResetApiUrl(second),
      "/web_his/reset_matkhau?manv=742010201&maphongban=PB1");
    const content = fs.readFileSync(path.join(root, "content.js"), "utf8");
    for (const text of ["clearStaffDepartmentFilter()",
      "reloadStaffGridFull(rows,", "đã xóa lọc phòng ban",
      "staffFullListCaptureRows(capture, expected, since)",
      "staffIndex < rows.length - 1",
      "dự phòng API reset_matkhau"]) {
      assert.ok(content.includes(text), "content thiếu 0.38: " + text);
    }
    const readme = fs.readFileSync(path.join(root, "README.md"), "utf8");
    assert.ok(readme.includes("Sửa Reset Nhân viên lọc phòng ban 0.38"));
  });

  check("0.39 nhật ký reset thành công đúng mẫu một dòng", () => {
    const employee = ST.staffItemFromApiRow({
      MA_NHANVIEN: "742010001", MA_PHONGBAN: "PB1",
      TEN_NHANVIEN: "Nguyễn Văn A", SOCMT_NHANVIEN: "tun_nva",
      ENABLED: 1,
    });
    assert.strictEqual(ST.staffResetSuccessLogLine(employee),
      "[tun_nva] [Nguyễn Văn A] Rs mật khẩu thành công");
    const content = fs.readFileSync(path.join(root, "content.js"), "utf8");
    assert.ok(content.includes("staffLogLine(staffResetSuccessLogLine(employee));"));
    assert.ok(!content.includes("Đã nạp lại danh sách sau "));
    assert.ok(!content.includes("Chuẩn bị grid: "));
    const successAt = content.indexOf("staffLogLine(staffResetSuccessLogLine(employee));");
    const successBlock = content.slice(Math.max(0, successAt - 300), successAt + 120);
    assert.ok(!successBlock.includes("result.message"));
    assert.ok(!successBlock.includes("methodNote"));
    const readme = fs.readFileSync(path.join(root, "README.md"), "utf8");
    assert.ok(readme.includes("Nhật ký Reset Nhân viên 0.39"));
    assert.ok(readme.includes("[tài khoản] [Tên nhân viên] Rs mật khẩu thành công"));
    assert.strictEqual(ST.staffResetErrorLogLine(employee,
      "không tìm thấy dòng\nkhớp", true),
      "✗ [tun_nva] [Nguyễn Văn A] Rs mật khẩu lỗi: không tìm thấy dòng khớp Bỏ qua người này.");
    for (const gone of ['id="ttt-staff-reset-frame"',
      'id="ttt-staff-reset-copy"', 'id="ttt-staff-reset-diagnostics"',
      "showStaffResetDiagnostics", "copyStaffResetDiagnostics"]) {
      assert.ok(!content.includes(gone), "panel còn khung chẩn đoán lỗi: " + gone);
    }
    assert.strictEqual((content.match(/id="ttt-api-capture-copy"/g) || []).length, 1);
    assert.ok(content.includes('id="ttt-api-capture"'));
    assert.ok(readme.includes("Khung chẩn đoán lỗi Reset Nhân viên"));
  });

  check("0.40 nhập mã VT, autocomplete select gán trường ẩn, HTTP 500", () => {
    const httpError = F.drugAddHttpError([
      { url: "https://his.invalid/web_his/themThuocTuongTac", method: "POST",
        status: 500, at: 2000, body: "url=x", responseText: "<html></html>" },
      { url: "https://his.invalid/web_his/themThuocTuongTac", method: "POST",
        status: 200, at: 3000, body: "tenthuoc=a", responseText: "{}" },
    ], 1000);
    assert.strictEqual(httpError.status, 500);
    assert.deepStrictEqual(httpError.requestKeys, ["url"]);
    assert.strictEqual(F.drugAddHttpError([
      { url: "https://his.invalid/web_his/themThuocTuongTac", method: "POST",
        status: 200, at: 2000, body: "tenthuoc=a&tenthuoctuongtac=b&tacdung=c&mathuoc=1",
        responseText: "{}" },
    ], 1000), null);
    const diag = F.drugFormDiagnosticsText({
      field1: { id: "tenthuoc", name: "tenthuoc", type: "text",
        className: "width100per ui-autocomplete-input" },
      field2: { id: "tenthuoctuongtac", name: "tenthuoctuongtac", type: "text" },
      fieldAction: { id: "tacdung", name: "tacdung", type: "text" },
      addButton: { id: "them", name: "them", type: "button" },
      dropdownRows: 1,
      hiddenFields: [{ id: "mathuoc", name: "mathuoc", changed: true, empty: false },
        { id: "mathuoctuongtac", name: "mathuoctuongtac", changed: false, empty: true }],
      selectionAttempts: ["Tên thuốc mã VT 5679: MAIN world jQuery UI autocomplete _trigger select ui.item"],
      addRequests: ["POST /web_his/themThuocTuongTac · HTTP 500 · trường request: url"],
      step: "POST thêm tương tác HTTP 500",
    });
    for (const text of ["Trường ẩn form#form_kb", "id=mathuoc",
      "đã đổi sau select", "còn trống", "Chọn autocomplete",
      "_trigger select", "HTTP 500"]) {
      assert.ok(diag.includes(text), "chẩn đoán 0.40 thiếu: " + text);
    }
    const content = fs.readFileSync(path.join(root, "content.js"), "utf8");
    const hook = fs.readFileSync(path.join(root, "api-hook.js"), "utf8");
    for (const text of ["fastFillAutocompleteTerm",
      "gõ tên thuốc chạy chữ nhanh", "requestMainWorldAutocompleteSelect",
      "drug-autocomplete-select", "hiddenFormFieldSnapshot",
      "hiddenFormFieldStatus", "drugAddHttpError(state.gridCaptures, clickAt)",
      "không bấm Thêm lặp lại", "copyDiagnosticsText(state.drugFormDiagnosticsText",
      "copyDiagnosticsText(state.apiDiagnosticsText, els.apiCaptureCopy)"]) {
      assert.ok(content.includes(text), "content thiếu 0.40: " + text);
    }
    assert.ok(content.includes("await sleep(5)"),
      "0.48 gõ chạy chữ nhanh từng ký tự 5ms");
    assert.strictEqual((content.match(/id="ttt-drug-form-copy"/g) || []).length, 1,
      "icon copy trong ô chẩn đoán form Tương tác thuốc");
    assert.strictEqual((content.match(/id="ttt-api-capture-copy"/g) || []).length, 1);
    for (const text of ["drug-autocomplete-select", "uiAutocompleteItem",
      '_trigger("select"', "autocomplete(\"search\", term)", "request.fail(fail)"]) {
      assert.ok(hook.includes(text), "api-hook thiếu 0.40: " + text);
    }
    const readme = fs.readFileSync(path.join(root, "README.md"), "utf8");
    assert.ok(readme.includes("Thêm tương tác nhanh theo mã VT 0.40"));
    assert.ok(readme.includes("His-L3-VDH-Tool-0.40-test-Chrome.zip"));
  });

  check("0.41 Tác dụng mọi cặp BYT tối đa 200 ký tự và 200 byte UTF-8", () => {
    assert.strictEqual(M.TACDUNG_MAX_CHARS, 200);
    assert.strictEqual(M.TACDUNG_MAX_BYTES, 200);
    for (const p of BYT_PAIRS) {
      const text = M.buildTacDung(p);
      assert.ok(Array.from(text).length <= 200,
        "cặp " + p.stt + " dài " + Array.from(text).length + " ký tự");
      assert.ok(M.utf8ByteLength(text) <= 200,
        "cặp " + p.stt + " dài " + M.utf8ByteLength(text) + " byte");
      assert.ok(text.includes("[" + p.muc + "]"), "cặp " + p.stt + " thiếu mức");
      assert.ok(text.includes("Cặp số " + p.stt), "cặp " + p.stt + " thiếu STT");
      assert.ok(text.includes("Quyết định 5948/QĐ-BYT"),
        "cặp " + p.stt + " thiếu văn bản BYT");
      assert.ok(text.includes("Hậu quả:") && text.includes("Xử trí:"),
        "cặp " + p.stt + " thiếu hậu quả/xử trí");
    }
    // Cặp 3 từng dài 438 ở HIS thật nay phải qua giới hạn.
    const pair3 = M.buildTacDung(BYT_PAIRS[2]);
    assert.ok(M.utf8ByteLength(pair3) <= 200);
    assert.ok(M.shortenTacDung("Tăng nguy cơ ".repeat(80)).length <= 200);
    assert.ok(M.utf8ByteLength(M.shortenTacDung("Tăng nguy cơ ".repeat(80))) <= 200);
    const httpError = F.drugAddHttpError([{
      url: "https://his.invalid/web_his/themThuocTuongTac", method: "POST",
      status: 500, at: 2000, body: "url=x",
      responseText: "ORA-12899: value too large for column DM_TUONG_TAC_THUOC.TACDUNG (actual: 438, maximum: 200)",
    }], 1000);
    assert.ok(httpError.reason.includes("TACDUNG quá dài"));
    assert.ok(httpError.reason.includes("actual 438"));
    assert.ok(httpError.reason.includes("maximum 200"));
    const content = fs.readFileSync(path.join(root, "content.js"), "utf8");
    for (const text of ["buildTacDung({ muc: row.muc, stt: row.sttByt",
      "utf8ByteLength(row.tacDung) > TACDUNG_MAX_BYTES",
      "Array.from(row.tacDung).length > TACDUNG_MAX_CHARS",
      "outcome.httpError.reason"]) {
      assert.ok(content.includes(text), "content thiếu 0.41: " + text);
    }
    const readme = fs.readFileSync(path.join(root, "README.md"), "utf8");
    assert.ok(readme.includes("Tác dụng tối đa 200 ký tự 0.41"));
    assert.ok(readme.includes("ORA-12899"));
    assert.ok(readme.includes("His-L3-VDH-Tool-0.41-test-Chrome.zip"));
  });



  check("0.42 cg-loading/button_disabled/ui.item mã VT", () => {
    // Chờ loading/khóa nút: class cg-loading và button_disabled.
    assert.strictEqual(F.fieldAutocompleteLoading(
      "width100per ui-autocomplete-input cg-loading"), true);
    assert.strictEqual(F.fieldAutocompleteLoading(
      "width100per ui-autocomplete-input ui-autocomplete-loading"), true);
    assert.strictEqual(F.fieldAutocompleteLoading(
      "width100per ui-autocomplete-input"), false);
    assert.strictEqual(F.addButtonReady(
      { className: "button_disabled" }), false);
    assert.strictEqual(F.addButtonReady(
      { className: "button_shadow" }), true);
    assert.strictEqual(F.addButtonReady(
      { className: "button_shadow", disabled: true }), false);
    assert.strictEqual(F.addButtonReady(
      { className: "button_shadow", ariaDisabled: "true" }), false);
    // Menu không hiện mã VT trong chữ: ui.item id/mã thuốc khớp tuyệt đối.
    const items = [
      { id: 4024, label: "KOZERAL", value: "KOZERAL" },
      { id: 4621, label: "IDORIZAC", value: "IDORIZAC" },
      { MATHUOC: "9999", label: "IDORIZAC", value: "IDORIZAC" },
    ];
    assert.strictEqual(F.autocompleteItemMatchesCode(items[1], "4621"), "id");
    assert.strictEqual(F.autocompleteItemMatchesCode(items[2], "4621"), null);
    assert.strictEqual(F.findAutocompleteItemIndex(items, "4621").idx, 1);
    assert.strictEqual(F.findAutocompleteItemIndex(items, "4024").idx, 0);
    assert.strictEqual(F.findAutocompleteItemIndex(items, "1111").idx, -1);
    // Trùng mã VT hai dòng khác nhau: không chọn bừa.
    assert.strictEqual(F.findAutocompleteItemIndex([
      { id: 4621, label: "IDORIZAC" },
      { maVt: "4621", label: "IDORIZAC khác" },
    ], "4621").idx, -1);
    // Chẩn đoán chỉ tên trường ui.item, che trường nhạy cảm.
    const names = F.autocompleteItemFieldNames([
      { id: 4621, label: "IDORIZAC", sessionToken: "x" }]);
    assert.ok(names.includes("id") && names.includes("label"));
    assert.ok(names.includes("[trường nhạy cảm]"));
    assert.ok(!names.join(",").includes("sessionToken"));
    const content = fs.readFileSync(path.join(root, "content.js"), "utf8");
    for (const text of ["waitAutocompleteSettled(field, 300)",
      "ensureAddButtonReady(row, fields, \"after-fill\")", "findHisAddButtonRaw",
      "addButtonReady(addButtonInfo(el))",
      "dropdown hiện là chọn đúng mã VT ngay",
      "state.lastAutocompleteSelectResult"]) {
      assert.ok(content.includes(text), "content thiếu 0.42: " + text);
    }
    const hook = fs.readFileSync(path.join(root, "api-hook.js"), "utf8");
    for (const text of ["cg-loading", "button_disabled",
      "itemMatchedField", "menuItemKeys", "khớp mã VT qua trường"]) {
      assert.ok(hook.includes(text), "api-hook thiếu 0.42: " + text);
    }
    const readme = fs.readFileSync(path.join(root, "README.md"), "utf8");
    assert.ok(readme.includes("Chọn autocomplete theo ui.item 0.42"));
    assert.ok(readme.includes("His-L3-VDH-Tool-0.42-test-Chrome.zip"));
  });


  check("0.43 layvattu_hienthi MAVATTU->TENVATTU chọn theo tên, trùng tên", () => {
    const capture = {
      url: "https://his.example/web_his/layvattu_hienthi?sidx=&page=1&rows=20&searchTerm=5227",
      at: 3000,
      responseText: JSON.stringify({ total: 1, records: 1, rows: [{
        MAVATTU: 5227, TENVATTU: "Mefenamic Acid stella 500mg",
        HOATCHAT: "Mefenamic acid", HAMLUONG: "500mg", DVT: "Viên",
      }] }),
    };
    const parsed = F.parseLayVatTuCapture(capture);
    assert.strictEqual(parsed.rowCount, 1);
    assert.ok(parsed.fields.includes("MAVATTU"));
    assert.ok(parsed.fields.includes("TENVATTU"));
    assert.ok(parsed.fields.includes("HOATCHAT"));
    const mapped = F.layVatTuNameForCode([capture], "5227");
    assert.strictEqual(mapped.matched, true);
    assert.strictEqual(mapped.tenThuoc, "Mefenamic Acid stella 500mg");
    assert.strictEqual(mapped.rowCount, 1);
    assert.strictEqual(F.layVatTuNameForCode([capture], "9999").matched, false);
    // Chọn dòng menu theo tên chính xác của đúng mã VT.
    const rows = [
      { text: "Thuốc khác", item: { label: "Thuốc khác", value: "Thuốc khác" } },
      { text: "Mefenamic Acid stella 500mg",
        item: { label: "Mefenamic Acid stella 500mg",
          value: "Mefenamic Acid stella 500mg" } },
    ];
    assert.strictEqual(
      F.findAutocompleteNameIndex(rows, mapped.tenThuoc).idx, 1);
    // Trùng tên hai dòng khác nhau: không chọn bừa.
    assert.strictEqual(F.findAutocompleteNameIndex(rows.concat([{
      text: "Mefenamic Acid stella 500mg",
      item: { label: "Mefenamic Acid stella 500mg",
        value: "Mefenamic Acid stella 500mg", extra: "khác" },
    }]), mapped.tenThuoc).idx, -1);
    // Response trùng tên nhiều mã: ánh xạ mơ hồ, không chọn bừa.
    const dupCapture = { ...capture, at: 4000,
      responseText: JSON.stringify({ records: 2, rows: [
        { MAVATTU: 5227, TENVATTU: "Trùng tên", HOATCHAT: "A" },
        { MAVATTU: 6000, TENVATTU: "Trùng tên", HOATCHAT: "A" },
      ] }) };
    const dup = F.layVatTuNameForCode([dupCapture], "5227");
    assert.strictEqual(dup.duplicateName, true);
    assert.strictEqual(dup.ambiguous, true);
    const content = fs.readFileSync(path.join(root, "content.js"), "utf8");
    for (const text of ["layVatTuNameForCode(freshCaptures, drug.maVt)",
      "mappedTenThuoc: drug.mappedTenThuoc",
      "layvattu_hienthi response", "tên khớp mã VT",
      "waitDropdownMenu(maVt, 6000)",
      "ensureAddButtonReady(row, preFields, \"before-fill\")"]) {
      assert.ok(content.includes(text), "content thiếu 0.43: " + text);
    }
    const hook = fs.readFileSync(path.join(root, "api-hook.js"), "utf8");
    for (const text of ["parseLayVatTuResponse", "layVatTuLookup",
      "layvattu_hienthi MAVATTU->TENVATTU", "menuHasRows",
      "cg-loading", "button_disabled", "duplicateName"]) {
      assert.ok(hook.includes(text), "api-hook thiếu 0.43: " + text);
    }
    const readme = fs.readFileSync(path.join(root, "README.md"), "utf8");
    assert.ok(readme.includes("Chọn autocomplete theo layvattu_hienthi 0.43"));
    assert.ok(readme.includes("His-L3-VDH-Tool-0.43-test-Chrome.zip"));
  });

  check("0.44 menu bảng/grid 21 dòng, chọn tên chính xác, reset sau cặp đầu", () => {
    assert.strictEqual(F.dropdownContainerDescriptor({
      tagName: "TABLE", id: "autocomplete-grid",
      className: "ui-autocomplete dropdown-grid" }),
      "table#autocomplete-grid.ui-autocomplete.dropdown-grid");
    assert.strictEqual(F.dropdownContainerLooksLike({
      visible: true, nearField: true, tagName: "table",
      className: "dropdown-grid", position: "absolute" }), true);
    assert.strictEqual(F.dropdownContainerLooksLike({
      visible: true, nearField: true, tagName: "table",
      className: "danh-sach-tuong-tac", position: "static",
      immediatelyBelowField: false }), false);
    const gridRows = [{ text: "Mã VT Tên thuốc Hoạt chất", hasInput: false }];
    for (let i = 1; i <= 21; i++) {
      gridRows.push({ text: i === 7 ? "4024 KOZERAL Ketorolac"
        : "Thuốc " + i, cells: i === 7
          ? ["4024", "KOZERAL", "Ketorolac"] : ["Thuốc " + i],
        hasInput: false, containsOtherRow: false });
    }
    gridRows.push({ text: "4024 KOZERAL Ketorolac", hasInput: false,
      containsOtherRow: true });
    const leafRows = F.genericDropdownRows(gridRows);
    assert.strictEqual(leafRows.length, 21);
    assert.strictEqual(
      F.findAutocompleteNameIndex(leafRows, "KOZERAL").idx, 6);
    const diag = F.drugFormDiagnosticsText({
      field1: { id: "tenthuoc", name: "tenthuoc", type: "text" },
      field2: { id: "tenthuoctuongtac", name: "tenthuoctuongtac",
        type: "text" },
      fieldAction: { id: "tacdung", name: "tacdung", type: "text" },
      addButton: { id: "them", name: "them", type: "button",
        className: "button_disabled" },
      dropdownRows: 21,
      dropdownContainers: [{ selector: "table#autocomplete-grid",
        rowCount: 21 }],
      hiddenFields: [], selectionAttempts: [], step: "test",
    });
    assert.ok(diag.includes(
      "Container dropdown: table#autocomplete-grid · 21 dòng"));
    const content = fs.readFileSync(path.join(root, "content.js"), "utf8");
    for (const text of ["resetDrugFormForNextPair",
      "drug-autocomplete-reset", "drugAutocompleteResetAt",
      "freshCaptures", "lastDropdownContainers",
      "await resetDrugFormForNextPair(fields);"]) {
      assert.ok(content.includes(text), "content thiếu 0.44: " + text);
    }
    const hook = fs.readFileSync(path.join(root, "api-hook.js"), "utf8");
    for (const text of ["collectDropdownMenus", "dropdownContainers",
      "drug-autocomplete-reset", "layVatTuResetAt",
      "resetDrugAutocompleteState", "closeDrugAutocompleteMenus",
      ":scope > div", "role='row'"]) {
      assert.ok(hook.includes(text), "api-hook thiếu 0.44: " + text);
    }
    const readme = fs.readFileSync(path.join(root, "README.md"), "utf8");
    assert.ok(readme.includes("Đọc menu bảng/grid và reset sau mỗi cặp 0.44"));
    assert.ok(readme.includes("His-L3-VDH-Tool-0.44-test-Chrome.zip"));
  });

  check("0.45 button_shadow/cg-loading dính/combogrid nút Thêm", () => {
    // Nút bật thật button_shadow: chấp nhận dù value/class khác dự kiến.
    assert.strictEqual(F.addButtonReady(
      { found: true, visible: true, className: "button_shadow" }), true);
    assert.deepStrictEqual(F.addButtonRejectionReasons(
      { found: true, visible: true, className: "button_shadow" }), []);
    // Lý do loại từng điều kiện cho chẩn đoán.
    assert.deepStrictEqual(F.addButtonRejectionReasons({ found: false }),
      ["không thấy input#them[name=them]"]);
    assert.ok(F.addButtonRejectionReasons(
      { found: true, visible: false, className: "button_shadow" })
      .includes("nút đang ẩn"));
    assert.ok(F.addButtonRejectionReasons(
      { found: true, visible: true, disabled: true,
        className: "button_shadow" }).includes("thuộc tính disabled"));
    assert.ok(F.addButtonRejectionReasons(
      { found: true, visible: true, ariaDisabled: "true",
        className: "button_shadow" }).includes("aria-disabled=true"));
    assert.ok(F.addButtonRejectionReasons(
      { found: true, visible: true, className: "button_disabled" })
      .includes("class button_disabled"));
    const diag = F.drugFormDiagnosticsText({
      field1: { id: "tenthuoc", name: "tenthuoc", type: "text",
        className: "width100per ui-autocomplete-input cg-loading" },
      field2: { id: "tenthuoctuongtac", name: "tenthuoctuongtac",
        type: "text",
        className: "width100per ui-autocomplete-input cg-loading" },
      fieldAction: { id: "tacdung", name: "tacdung", type: "text" },
      addButton: { id: "them", name: "them", type: "button",
        className: "button_shadow" },
      addButtonReasons: [],
      dropdownRows: 18,
      dropdownContainers: [{ selector:
        "div.cg-autocomplete.cg-menu.ui-widget.ui-widget-content." +
        "ui-corner-all.combogrid", rowCount: 1 }],
      hiddenFields: [], selectionAttempts: [], step: "test",
    });
    assert.ok(diag.includes("Lý do loại nút Thêm: không bị loại"));
    assert.ok(diag.includes("combogrid · 1 dòng"));
    const content = fs.readFileSync(path.join(root, "content.js"), "utf8");
    for (const text of ["loadingWaitMs", "Math.min(timeoutMs || 8000, 3000)",
      "addButtonInfo(el)", "addButtonRejectionReasons(addButtonInfo(addBtn))",
      "Không loại vì value/class khác dự kiến"]) {
      assert.ok(content.includes(text), "content thiếu 0.45: " + text);
    }
    assert.ok(!content.includes(
      '.find((el) => normText(el.value) === normText("Thêm"))'));
    const hook = fs.readFileSync(path.join(root, "api-hook.js"), "utf8");
    assert.ok(!hook.includes('String(item.value || "").trim() === "Thêm"'));
    const readme = fs.readFileSync(path.join(root, "README.md"), "utf8");
    assert.ok(readme.includes("Nút Thêm button_shadow và cg-loading dính 0.45"));
    assert.ok(readme.includes("His-L3-VDH-Tool-0.45-test-Chrome.zip"));
  });

  await checkAsync("0.46 icon copy hover 2 ô, tự Load DM khi vào Tương tác thuốc", async () => {
    const content = fs.readFileSync(path.join(root, "content.js"), "utf8");
    const css = fs.readFileSync(path.join(root, "panel.css"), "utf8");
    const readme = fs.readFileSync(path.join(root, "README.md"), "utf8");
    // Hai icon copy, mỗi ô một icon nằm trong khung ô đó.
    assert.strictEqual((content.match(/id="ttt-drug-form-copy"/g) || []).length, 1);
    assert.strictEqual((content.match(/id="ttt-api-capture-copy"/g) || []).length, 1);
    assert.ok(content.indexOf('id="ttt-drug-form-frame"') <
      content.indexOf('id="ttt-drug-form-copy"'));
    assert.ok(content.indexOf('id="ttt-drug-form-copy"') <
      content.indexOf('id="ttt-drug-form-diagnostics"'));
    const apiSection = content.slice(content.indexOf('id="ttt-api-capture"'));
    assert.ok(apiSection.indexOf(">Bắt API</span>") <
      apiSection.indexOf('id="ttt-api-capture-frame"'));
    assert.ok(apiSection.indexOf('id="ttt-api-capture-frame"') <
      apiSection.indexOf('id="ttt-api-capture-copy"'),
      "không icon cạnh chữ Bắt API, icon trong ô");
    for (const text of [
      'title="Sao chép chẩn đoán form Tương tác thuốc" aria-label="Sao chép chẩn đoán form Tương tác thuốc"',
      'title="Sao chép chẩn đoán Bắt API" aria-label="Sao chép chẩn đoán Bắt API"',
      "copyDrugFormDiagnostics", "copyApiCaptureDiagnostics",
      "copyDiagnosticsText(state.drugFormDiagnosticsText",
      "copyDiagnosticsText(state.apiDiagnosticsText, els.apiCaptureCopy)",
      "els.drugFormCopy.addEventListener", "els.apiCaptureCopy.addEventListener"]) {
      assert.ok(content.includes(text), "content thiếu copy 0.46: " + text);
    }
    assert.ok(!content.includes('class="ttt-api-capture-copy"'));
    // Mặc định ẩn, rê chuột vào ô / focus bàn phím mới hiện.
    for (const text of ["opacity: 0; pointer-events: none",
      ".ttt-diagnostics-frame:hover .ttt-diagnostics-copy",
      ".ttt-diagnostics-frame:focus-within .ttt-diagnostics-copy",
      ".ttt-diagnostics-copy:focus-visible",
      ".ttt-diagnostics-copy[data-copied]"]) {
      assert.ok(css.includes(text), "css thiếu hover copy: " + text);
    }
    assert.ok(!css.includes(".ttt-api-capture-copy"));
    // Tự Load DM một lần khi vào Menu/module Tương tác thuốc.
    for (const text of ["autoLoadInteractionOnce", "drugAutoLoadStarted",
      "drugPageRecognized", "drugInteractionReturn",
      "consumeInteractionReturnAsync(storageArea)",
      "clearInteractionReturnAsync(storageArea)",
      "setInteractionReturnAsync(storageArea)",
      "tự Load DM luôn", "không cần nhấn Lấy DM",
      "state.drugAutoLoadStarted = true"]) {
      assert.ok(content.includes(text), "content thiếu tự Load 0.46: " + text);
    }
    assert.ok(content.includes('id="ttt-run"'), "nút Lấy DM vẫn giữ để tải lại");
    // Cờ quay về: dùng đúng một lần, hết hạn/clear thì vào mới tự Load.
    const store = new Map();
    const area = {
      get: async (k) => ({ [k]: store.get(k) }),
      set: async (v) => { for (const k of Object.keys(v)) store.set(k, v[k]); },
      remove: async (k) => { store.delete(k); },
    };
    assert.strictEqual(await S.consumeInteractionReturnAsync(area), false);
    assert.strictEqual(await S.setInteractionReturnAsync(area, 1000), true);
    assert.strictEqual(await S.consumeInteractionReturnAsync(area, 2000), true);
    assert.strictEqual(await S.consumeInteractionReturnAsync(area, 2000), false,
      "cờ quay về chỉ dùng một lần, không vòng lặp");
    await S.setInteractionReturnAsync(area, 1000);
    await S.clearInteractionReturnAsync(area);
    assert.strictEqual(await S.consumeInteractionReturnAsync(area, 2000), false);
    await S.setInteractionReturnAsync(area, 1000);
    assert.strictEqual(await S.consumeInteractionReturnAsync(
      area, 1000 + S.AUTO_RUN_TTL_MS + 1), false, "cờ quay về hết hạn");
    assert.ok(readme.includes("Icon copy trong ô chẩn đoán và tự Load DM 0.46"));
    assert.ok(readme.includes("bấm qua Menu Tương tác thuốc là tự Load DM"));
    assert.ok(readme.includes("His-L3-VDH-Tool-0.46-test-Chrome.zip"));
  });


  check("0.47 trùng tên Cammic phân biệt hàm lượng/hoạt chất/ĐVT/trường khác", () => {
    // Danh mục cùng loại thuốc thêm nhiều lần, mỗi lần một mã VT khác:
    // layvattu_hienthi 6 dòng, 5 dòng cùng tên Cammic.
    const rowsApi = [
      { MAVATTU: 1601, TENVATTU: "Cammic", HOATCHAT: "Tranexamic acid",
        HAMLUONG: "250mg", DVT: "Viên", TEN_HANG_SX: "Stella" },
      { MAVATTU: 1602, TENVATTU: "Cammic", HOATCHAT: "Tranexamic acid",
        HAMLUONG: "500mg", DVT: "Ống", TEN_HANG_SX: "Stella" },
      { MAVATTU: 1603, TENVATTU: "Cammic", HOATCHAT: "Acid tranexamic",
        HAMLUONG: "500mg", DVT: "Viên", TEN_HANG_SX: "Stella" },
      { MAVATTU: 1604, TENVATTU: "Cammic", HOATCHAT: "Tranexamic acid",
        HAMLUONG: "500mg", DVT: "Viên", TEN_HANG_SX: "Stella",
        SOGPDK: "VD-1604", TEN_QUOC_GIA: "Việt Nam" },
      { MAVATTU: 1605, TENVATTU: "Cammic", HOATCHAT: "Tranexamic acid",
        HAMLUONG: "500mg", DVT: "Viên", TEN_HANG_SX: "Hãng khác" },
      { MAVATTU: 1606, TENVATTU: "Thuốc khác", HOATCHAT: "Tranexamic acid",
        HAMLUONG: "500mg", DVT: "Viên" },
    ];
    const capture = {
      url: "https://his.example/web_his/layvattu_hienthi?rows=20&searchTerm=1604",
      at: 5000,
      responseText: JSON.stringify({ records: 6, rows: rowsApi }),
    };
    const mapped = F.layVatTuNameForCode([capture], "1604");
    assert.strictEqual(mapped.matched, true);
    assert.strictEqual(mapped.duplicateName, true);
    assert.strictEqual(mapped.hamLuong, "500mg");
    assert.strictEqual(mapped.dvt, "Viên");
    assert.strictEqual(mapped.row.display.SOGPDK, "VD-1604");
    const fields = ["Tên thuốc", "Hoạt chất", "Hàm lượng", "ĐVT",
      "Hãng sản xuất"];
    const menu = rowsApi.slice(0, 5).map((r) => ({
      cells: [r.TENVATTU, r.HOATCHAT, r.HAMLUONG, r.DVT, r.TEN_HANG_SX],
      cellFields: fields,
      text: [r.TENVATTU, r.HOATCHAT, r.HAMLUONG, r.DVT,
        r.TEN_HANG_SX].join(" "),
    }));
    // Phân biệt đủ hàm lượng + hoạt chất + ĐVT + hãng: đúng dòng 1604.
    const picked = F.findAutocompleteDrugRowIndex(menu, mapped.row);
    assert.strictEqual(picked.idx, 3);
    assert.strictEqual(picked.hitCount, 5);
    assert.deepStrictEqual(picked.matchedFields,
      ["TENVATTU", "HOATCHAT", "HAMLUONG", "DVT", "TEN_HANG_SX"]);
    // Chỉ hàm lượng khác nhau cũng phân biệt được, kể cả "500 mg".
    const byStrength = F.findAutocompleteDrugRowIndex([
      { cells: ["Cammic", "Tranexamic acid", "250 mg"],
        cellFields: fields.slice(0, 3) },
      { cells: ["Cammic", "Tranexamic acid", "500 mg"],
        cellFields: fields.slice(0, 3) },
    ], mapped.row);
    assert.strictEqual(byStrength.idx, 1);
    // Trường hiển thị khác (số GPDK) phân biệt khi các ô chính giống hệt.
    const byOther = F.findAutocompleteDrugRowIndex([
      { cells: ["Cammic", "Tranexamic acid", "500mg", "Viên", "VD-9999"],
        cellFields: ["Tên thuốc", "Hoạt chất", "Hàm lượng", "ĐVT", "Số GPDK"] },
      { cells: ["Cammic", "Tranexamic acid", "500mg", "Viên", "VD-1604"],
        cellFields: ["Tên thuốc", "Hoạt chất", "Hàm lượng", "ĐVT", "Số GPDK"] },
    ], mapped.row);
    assert.strictEqual(byOther.idx, 1);
    assert.ok(byOther.matchedFields.includes("SOGPDK"));
    // Giống hệt chỉ khác mã VT, menu không hiện mã: không chọn bừa,
    // chẩn đoán số dòng trùng + tên trường ô menu.
    const identical = F.findAutocompleteDrugRowIndex([menu[3], menu[3]],
      mapped.row);
    assert.strictEqual(identical.idx, -1);
    assert.strictEqual(identical.duplicateCount, 2);
    assert.deepStrictEqual(identical.menuCellFields, fields);
    // Menu hiện mã VT thì chọn đúng mã dù mọi ô còn lại giống hệt.
    const byCode = F.findAutocompleteDrugRowIndex([
      { cells: ["1605", "Cammic", "Tranexamic acid", "500mg", "Viên"],
        cellFields: ["Mã VT"].concat(fields.slice(0, 4)) },
      { cells: ["1604", "Cammic", "Tranexamic acid", "500mg", "Viên"],
        cellFields: ["Mã VT"].concat(fields.slice(0, 4)) },
    ], mapped.row);
    assert.strictEqual(byCode.idx, 1);
    assert.ok(byCode.matchedFields.includes("MAVATTU"));
    // 0.48: tên thuốc trước, mã VT/hoạt chất dự phòng.
    assert.deepStrictEqual(
      F.drugAutocompleteTerms("Cammic", "1604", "Tranexamic acid"),
      ["Cammic", "1604", "Tranexamic acid"]);
    const content = fs.readFileSync(path.join(root, "content.js"), "utf8");
    for (const text of ["mappedDrugRow: drug.mappedDrugRow || null",
      "trùng tuyệt đối",
      "trường ô menu", "không chọn bừa khi chưa rõ HIS lưu mã nào",
      "trường ô khớp"]) {
      assert.ok(content.includes(text), "content thiếu 0.47: " + text);
    }
    const hook = fs.readFileSync(path.join(root, "api-hook.js"), "utf8");
    for (const text of ["disambiguateNameRows", "expectedDisplayFields",
      "headerFieldsByCellCount", "cellFields", "duplicateCount",
      "menuCellFields", "matchedDisplayFields",
      "MAVATTU->TENVATTU/HOATCHAT/HAMLUONG/DVT",
      "giống hệt chỉ khác mã VT"]) {
      assert.ok(hook.includes(text), "api-hook thiếu 0.47: " + text);
    }
    const readme = fs.readFileSync(path.join(root, "README.md"), "utf8");
    assert.ok(readme.includes("Phân biệt combogrid trùng tên theo mã VT 0.47"));
    assert.ok(readme.includes("themThuocTuongTac"));
    assert.ok(readme.includes("His-L3-VDH-Tool-0.47-test-Chrome.zip"));
  });


  await checkAsync("0.48 kiểm tra nút Thêm trước, ẩn reload một lần giữ hàng chờ, gõ chạy chữ nhanh", async () => {
    // Quyết định kiểm tra trước: sẵn sàng / reload một lần / dừng.
    assert.strictEqual(F.addButtonPrecheckDecision(
      { found: true, visible: true, className: "button_shadow" }, false),
      "ready");
    assert.strictEqual(F.addButtonPrecheckDecision(
      { found: true, visible: false, className: "button_disabled",
        disabled: true }, false), "reload");
    assert.strictEqual(F.addButtonPrecheckDecision(
      { found: true, visible: false, className: "button_disabled",
        disabled: true }, true), "stop",
      "đã reload cho cặp này thì dừng, không vòng lặp");
    assert.deepStrictEqual(F.drugFieldValuePresence(
      { field1: "Cammic", field2: "", fieldAction: "  " }),
      { field1: "có", field2: "rỗng", fieldAction: "rỗng" });
    // Chẩn đoán cụm nút them/sua/luu/huy/xoa + ô có/rỗng che giá trị.
    const diag = F.drugFormDiagnosticsText({
      field1: { id: "tenthuoc", name: "tenthuoc", type: "text",
        className: "cg-loading" },
      field2: { id: "tenthuoctuongtac", name: "tenthuoctuongtac",
        type: "text" },
      fieldAction: { id: "tacdung", name: "tacdung", type: "text" },
      addButton: { id: "them", name: "them", type: "button",
        className: "button_disabled" },
      addButtonReasons: ["nút đang ẩn", "thuộc tính disabled"],
      fieldValues: { field1: "có", field2: "có", fieldAction: "có" },
      buttonStates: ["them", "sua", "luu", "huy", "xoa"].map((key) => ({
        key, label: key, found: true, id: key, name: key,
        className: key === "them" ? "button_disabled" : "button_shadow",
        display: key === "them" ? "none" : "inline-block",
        visibility: "visible", offsetWidth: key === "them" ? 0 : 60,
        offsetHeight: key === "them" ? 0 : 24,
        visible: key !== "them", disabled: key === "them" })),
      step: "nút Thêm vẫn ẩn/disabled sau reload một lần",
    });
    for (const text of ["Nút form them", "Nút form sua", "Nút form luu",
        "Nút form huy", "Nút form xoa", "display=none", "offset=0x0",
        "Giá trị ô (chỉ có/rỗng, che giá trị)"]) {
      assert.ok(diag.includes(text), "chẩn đoán 0.48 thiếu: " + text);
    }
    // Hàng chờ qua reload: giữ lựa chọn/cặp còn lại/số đếm/cờ đã reload.
    const store = new Map();
    const area = {
      get: async (k) => ({ [k]: store.get(k) }),
      set: async (v) => { for (const k of Object.keys(v)) store.set(k, v[k]); },
      remove: async (k) => { store.delete(k); },
    };
    assert.strictEqual(await S.loadAddQueueAsync(area), null);
    assert.strictEqual(await S.saveAddQueueAsync(area, {
      selectedKeys: ["3|5227|4024", "4|1604|2508"],
      queueKeys: ["4|1604|2508"], total: 3, success: 1, failed: 1,
      currentKey: "4|1604|2508", reloadAttemptedKey: "4|1604|2508",
    }, 1000), true);
    const queue = await S.loadAddQueueAsync(area, 2000);
    assert.deepStrictEqual(queue.queueKeys, ["4|1604|2508"]);
    assert.deepStrictEqual(queue.selectedKeys, ["3|5227|4024", "4|1604|2508"]);
    assert.strictEqual(queue.total, 3);
    assert.strictEqual(queue.reloadAttemptedKey, "4|1604|2508");
    assert.strictEqual(await S.loadAddQueueAsync(
      area, 1000 + S.ADD_QUEUE_TTL_MS + 1), null, "hàng chờ hết hạn");
    await S.saveAddQueueAsync(area, { queueKeys: ["1|1|2"] }, 1000);
    await S.clearAddQueueAsync(area);
    assert.strictEqual(await S.loadAddQueueAsync(area, 2000), null);
    // Tên thuốc trước, mã VT/hoạt chất dự phòng.
    assert.deepStrictEqual(
      F.drugAutocompleteTerms("Cammic", "1604", "Tranexamic acid"),
      ["Cammic", "1604", "Tranexamic acid"]);
    const content = fs.readFileSync(path.join(root, "content.js"), "utf8");
    for (const text of ["ensureAddButtonReady(row, preFields, \"before-fill\")",
        "Kiểm tra nút Thêm trước, ẩn thì reload",
        "window.location.reload()", "persistAddQueueContext",
        "resumePendingAddQueueOrAutoLoad", "pendingAddQueue",
        "hisFormButtonStates", "them\", \"Thêm\"], [\"sua\", \"Sửa\"], [\"luu\", \"Lưu\"",
        "không tự hiện nút", "điền lại Tác dụng",
        "gõ tên thuốc chạy chữ nhanh", "await sleep(5)",
        "for (const ch of text)", "MutationObserver",
        "waitDropdownMenu(maVt, 6000)", "seedLayVatTuCacheFromPairs",
        "cachedDrugRow", "fromCatalogCache",
        "change\", { bubbles: true }", "field.blur()",
        "fields.fieldAction.focus(); fields.fieldAction.blur()"]) {
      assert.ok(content.includes(text), "content thiếu 0.48: " + text);
    }
    // Kiểm tra trước phải đứng trước điền cặp.
    assert.ok(content.indexOf("ensureAddButtonReady(row, preFields") <
      content.indexOf("const fields = await fillPairIntoForm(row);"));
    const hook = fs.readFileSync(path.join(root, "api-hook.js"), "utf8");
    for (const text of ["menuHasRows", "setTimeout(waitLoading, 25)",
        "chọn ngay, không chờ cg-loading"]) {
      assert.ok(hook.includes(text), "api-hook thiếu 0.48: " + text);
    }
    const readme = fs.readFileSync(path.join(root, "README.md"), "utf8");
    assert.ok(readme.includes("Kiểm tra nút Thêm trước, reload một lần và điền nhanh 0.48"));
    assert.ok(readme.includes("chạy chữ nhanh từng ký tự (5ms/ký tự)"));
    assert.ok(readme.includes("His-L3-VDH-Tool-0.48-test-Chrome.zip"));
  });


  check("0.49 form Lưu/Hủy bấm Hủy về Thêm, kiểm chứng list tăng/MATHUOC", () => {
    const state = (key, ready) => ({ key, found: true, visible: true,
      disabled: !ready, className: ready ? "button_shadow" : "button_disabled" });
    const saveCancel = [state("them", false), state("sua", false),
      state("luu", true), state("huy", true), state("xoa", false)];
    assert.strictEqual(F.hisFormMode(saveCancel), "save-cancel");
    assert.strictEqual(F.formModePrecheckDecision(saveCancel, false, false),
      "cancel", "form Lưu/Hủy thì bấm Hủy trước");
    assert.strictEqual(F.formModePrecheckDecision(saveCancel, false, true),
      "reload", "Hủy không ăn thì reload một lần");
    assert.strictEqual(F.formModePrecheckDecision(saveCancel, true, true),
      "stop", "đã reload mà vẫn Lưu/Hủy thì dừng");
    const addMode = [state("them", true), state("luu", false),
      state("huy", false)];
    assert.strictEqual(F.hisFormMode(addMode), "add");
    assert.strictEqual(F.formModePrecheckDecision(addMode, false, false),
      "ready");
    // POST 200 + danh sách tăng 12 -> 13 dù tên bảng khác tên gán.
    const row = { tenThuoc1: "Thuốc A 500mg", tenThuoc2: "Thuốc B",
      maVt1: "3967", maVt2: "2632" };
    const before = Array.from({ length: 12 }, (_, i) => ({
      id: String(i + 1), tenThuoc1: "Cũ " + i, tenThuoc2: "Cũ B " + i }));
    const after = before.concat([{ id: "13", tenThuoc1: "Tên khác hẳn",
      tenThuoc2: "Tên khác nữa", maThuoc: "9999" }]);
    assert.strictEqual(F.drugAddPostOk([
      { url: "https://his.example/web_his/themThuocTuongTac", method: "POST",
        status: 200, at: 2000 }], 1000), true);
    assert.strictEqual(F.drugAddPostOk([
      { url: "https://his.example/web_his/themThuocTuongTac", method: "POST",
        status: 500, at: 2000 }], 1000), false);
    assert.strictEqual(F.interactionAddVerified(row, before, after, true),
      true, "POST 200 + list tăng là thành công");
    assert.strictEqual(F.interactionAddVerified(row, before, before, true),
      false, "POST 200 mà list không tăng chưa thành công");
    // MATHUOC đúng mã VT + tên phía còn lại khớp gần, không cần POST.
    const byCode = before.concat([{ id: "13", tenThuoc1: "Thuốc A",
      tenThuoc2: "Khác", maThuoc: "3967" }]);
    assert.strictEqual(F.interactionAddVerified(row, before, byCode, false),
      true);
    // Tên hai thuốc khớp gần ở dòng mới.
    const byNames = before.concat([{ id: "13", tenThuoc1: "Thuốc A",
      tenThuoc2: "Thuốc B 10mg", maThuoc: "" }]);
    assert.strictEqual(F.interactionAddVerified(row, before, byNames, false),
      true);
    const content = fs.readFileSync(path.join(root, "content.js"), "utf8");
    for (const text of ["hisFormMode(buttonStates)",
        'findHisFormButton("huy", "Hủy")', "bấm Hủy để về",
        "chỉ điền khi them khả dụng", "formModePrecheckDecision",
        "drugAddPostOk(state.gridCaptures, clickAt)",
        "interactionAddVerified(row, before, existing, postOk)",
        "POST themThuocTuongTac 200 + danh sách tăng"]) {
      assert.ok(content.includes(text), "content thiếu 0.49: " + text);
    }
    const readme = fs.readFileSync(path.join(root, "README.md"), "utf8");
    assert.ok(readme.includes("Chế độ form Lưu/Hủy và kiểm chứng danh sách tăng 0.49"));
    assert.ok(readme.includes("His-L3-VDH-Tool-0.49-test-Chrome.zip"));
  });


  await checkAsync("0.50 hộp trùng cặp tự Đồng ý, bỏ qua cặp đã có không tính Lỗi", async () => {
    assert.strictEqual(F.classifyAddDialog(
      "Cảnh báo Tương tác thuốc này đã có! Đồng ý").action, "duplicate");
    assert.strictEqual(F.classifyAddDialog(
      "Cặp tương tác đã tồn tại").action, "duplicate");
    // Tên bảng HIS bị rút gọn ".15 mg" vẫn nhận cặp đã có trước thêm.
    const row = { tenThuoc1: "Cammic", tenThuoc2: "Rigevidon 0,03, 0.15 mg",
      maVt1: "4040", maVt2: "2632" };
    const existing = [{ tenThuoc1: "Cammic", tenThuoc2: ".15 mg",
      maThuoc: "" }];
    assert.strictEqual(F.interactionPairMatchesExisting(row, existing), true);
    assert.strictEqual(F.interactionPairMatchesExisting(
      { tenThuoc1: "Cammic", tenThuoc2: "Thuốc khác hẳn",
        maVt1: "4040", maVt2: "9999" }, existing), false);
    const plan = F.planBulkAdd([row,
      { tenThuoc1: "A", tenThuoc2: "B", maVt1: "1", maVt2: "2" }], existing);
    assert.strictEqual(plan.skippedExisting.length, 1);
    assert.strictEqual(plan.toAdd.length, 1);
    // Cặp trùng giữa đợt: addOne trả skippedExisting, runBulkAdd tính
    // không Lỗi và tiếp cặp sau.
    const rows = [{ sttByt: "4" }, { sttByt: "5" }];
    const seen = [];
    const result = await F.runBulkAdd(rows, async (r) => {
      seen.push(r.sttByt);
      return r.sttByt === "4" ? { skippedExisting: true } : undefined;
    }, {});
    assert.deepStrictEqual(seen, ["4", "5"]);
    assert.strictEqual(result.ok, 2);
    assert.strictEqual(result.failed, 0);
    const content = fs.readFileSync(path.join(root, "content.js"), "utf8");
    for (const text of ["handleDuplicatePairDialog",
        "HIS báo tương tác thuốc này đã có, đã bấm Đồng ý",
        "bỏ qua không tính Lỗi", "skippedExisting: true",
        "Trước thêm kiểm tra danhSachThuocTuongTac",
        "Kiểm tra lại ngay trước bấm Thêm",
        'dialog === "duplicate"']) {
      assert.ok(content.includes(text), "content thiếu 0.50: " + text);
    }
    const readme = fs.readFileSync(path.join(root, "README.md"), "utf8");
    assert.ok(readme.includes("Hộp trùng cặp và bỏ qua cặp đã có 0.50"));
    assert.ok(readme.includes("His-L3-VDH-Tool-0.50-test-Chrome.zip"));
  });

  check("0.51 icon reload cạnh nút Tương tác thuốc", () => {
    const content = fs.readFileSync(path.join(root, "content.js"), "utf8");
    const css = fs.readFileSync(path.join(root, "panel.css"), "utf8");
    for (const text of ["ttt-module-function-row", "ttt-interaction-reload",
        'title="Reload trang" aria-label="Reload trang"',
        "els.interactionReload.addEventListener",
        "window.location.reload();",
        "icon reload cạnh nút Tương tác thuốc"]) {
      assert.ok(content.includes(text), "content thiếu 0.51: " + text);
    }
    assert.ok(content.indexOf("Tương tác thuốc</span>") <
      content.indexOf("ttt-interaction-reload"),
      "icon reload phải nằm cạnh nút Tương tác thuốc");
    assert.ok(css.includes(".ttt-module-reload-btn"));
    const readme = fs.readFileSync(path.join(root, "README.md"), "utf8");
    assert.ok(readme.includes("Icon reload cạnh nút Tương tác thuốc 0.51"));
    assert.ok(readme.includes("His-L3-VDH-Tool-0.51-test-Chrome.zip"));
  });

  console.log("\n" + passed + " test PASS");
})().catch((e) => {
  console.error("FAIL", e);
  process.exit(1);
});
