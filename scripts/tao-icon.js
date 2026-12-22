// Sinh icons/icon16/32/48/128.png tu logo data URI trong logo-data.js
// (repo khong chua file PNG nhi phan, workflow tu sinh khi dong ZIP).
const fs = require("fs");
const path = require("path");
const dir = process.argv[2] || ".";
const src = fs.readFileSync(path.join(dir, "logo-data.js"), "utf8");
const m = src.match(/data:image\/png;base64,([A-Za-z0-9+/=]+)/);
if (!m) { console.error("Khong thay logo data URI"); process.exit(1); }
const buf = Buffer.from(m[1], "base64");
fs.mkdirSync(path.join(dir, "icons"), { recursive: true });
for (const s of [16, 32, 48, 128]) {
  fs.writeFileSync(path.join(dir, "icons", `icon${s}.png`), buf);
}
console.log("Da sinh 4 icon PNG,", buf.length, "byte");
