#!/usr/bin/env node
// Build standalone Userscript (.user.js) cho iPhone Safari (app Userscripts)
"use strict";
const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const outDir = path.join(root, "dist");
const outFile = path.join(outDir, "his-l3-vdh-tool-ios.user.js");

const CORE_FILES = [
  "yearend-units.js",
  "param.js",
  "staff.js",
  "yearend.js",
  "patient-search.js",
  "notice.js",
];

const header = `// ==UserScript==
// @name         His L3 - VDH Tool (iPhone Safari)
// @namespace    https://github.com/Vinhdo5885/his-l3-tool-admin
// @version      0.79.1
// @description  Công cụ quản trị VNPT HIS L2/L3 trên iPhone Safari: Tra cứu BN liên đơn vị, Thông báo 118 đơn vị, Nhân viên, Tham số đơn vị, Thêm GCS-GCT-GNO.
// @match        *://*.vnpthis.vn/web_his/*
// @match        *://*/web_his/*
// @run-at       document-idle
// @grant        none
// ==/UserScript==

`;

const parts = CORE_FILES.map((file) => {
  const src = fs.readFileSync(path.join(root, file), "utf8");
  return `// ----- BEGIN ${file} -----\n${src}\n// ----- END ${file} -----`;
});
parts.push(
  "// ----- BEGIN mobile/ios-ui.js -----\n" +
  fs.readFileSync(path.join(root, "mobile/ios-ui.js"), "utf8") +
  "\n// ----- END mobile/ios-ui.js -----"
);

fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(outFile, header + parts.join("\n\n") + "\n", "utf8");
const stat = fs.statSync(outFile);
console.log("Built iOS userscript:", outFile, Math.round(stat.size / 1024) + " KB");
