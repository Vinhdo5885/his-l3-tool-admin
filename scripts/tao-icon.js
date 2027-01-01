// Sinh icons/icon16/32/48/128.png tu logo data URI trong logo-data.js
// (repo khong chua file PNG nhi phan, workflow tu sinh khi dong ZIP).
// Logo goc 48x48: icon48 giu nguyen byte, cac size khac resize bang
// PNG codec thuan Node (zlib), khong can thu vien ngoai.
const fs = require("fs");
const path = require("path");
const zlib = require("zlib");
const dir = process.argv[2] || ".";
const src = fs.readFileSync(path.join(dir, "logo-data.js"), "utf8")
  // logo-data.js noi data URI bang nhieu chuoi "..." + "..." xuong dong.
  .replace(/"\s*\+\s*"/g, "");
const m = src.match(/data:image\/png;base64,([A-Za-z0-9+/=]+)/);
if (!m) { console.error("Khong thay logo data URI"); process.exit(1); }
const buf = Buffer.from(m[1], "base64");

function decodePng(png) {
  const w = png.readUInt32BE(16), h = png.readUInt32BE(20);
  const bitDepth = png[24], colorType = png[25];
  const channels = colorType === 6 ? 4 : colorType === 2 ? 3 : 0;
  if (bitDepth !== 8 || !channels) throw new Error("PNG logo khong phai RGB/RGBA 8-bit");
  const idat = [];
  for (let off = 8; off < png.length;) {
    const len = png.readUInt32BE(off);
    const type = png.toString("ascii", off + 4, off + 8);
    if (type === "IDAT") idat.push(png.subarray(off + 8, off + 8 + len));
    off += 12 + len;
  }
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const stride = w * channels;
  const px = Buffer.alloc(h * stride);
  for (let y = 0; y < h; y++) {
    const filter = raw[y * (stride + 1)];
    const line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    const prev = y ? px.subarray((y - 1) * stride, y * stride) : null;
    const out = px.subarray(y * stride, (y + 1) * stride);
    for (let i = 0; i < stride; i++) {
      const a = i >= channels ? out[i - channels] : 0;
      const b = prev ? prev[i] : 0;
      const c = prev && i >= channels ? prev[i - channels] : 0;
      let v = line[i];
      if (filter === 1) v += a;
      else if (filter === 2) v += b;
      else if (filter === 3) v += (a + b) >> 1;
      else if (filter === 4) {
        const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
        v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      } else if (filter !== 0) throw new Error("PNG filter la: " + filter);
      out[i] = v & 0xff;
    }
  }
  return { w, h, channels, px };
}

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function chunk(type, data) {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, "ascii");
  data.copy(out, 8);
  let crc = 0xffffffff;
  for (let i = 4; i < 8 + data.length; i++)
    crc = crcTable[(crc ^ out[i]) & 0xff] ^ (crc >>> 8);
  out.writeUInt32BE((crc ^ 0xffffffff) >>> 0, 8 + data.length);
  return out;
}
function encodePng(w, h, channels, px) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; ihdr[9] = channels === 4 ? 6 : 2;
  const stride = w * channels;
  const raw = Buffer.alloc(h * (stride + 1));
  for (let y = 0; y < h; y++)
    px.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}
function resize(img, size) {
  const { w, h, channels, px } = img;
  const out = Buffer.alloc(size * size * channels);
  for (let y = 0; y < size; y++) {
    const sy = Math.min(h - 1, Math.max(0, (y + 0.5) * h / size - 0.5));
    const y0 = Math.floor(sy), y1 = Math.min(h - 1, y0 + 1), fy = sy - y0;
    for (let x = 0; x < size; x++) {
      const sx = Math.min(w - 1, Math.max(0, (x + 0.5) * w / size - 0.5));
      const x0 = Math.floor(sx), x1 = Math.min(w - 1, x0 + 1), fx = sx - x0;
      for (let ch = 0; ch < channels; ch++) {
        const p = (xx, yy) => px[(yy * w + xx) * channels + ch];
        const v = p(x0, y0) * (1 - fx) * (1 - fy) + p(x1, y0) * fx * (1 - fy)
          + p(x0, y1) * (1 - fx) * fy + p(x1, y1) * fx * fy;
        out[(y * size + x) * channels + ch] = Math.round(v);
      }
    }
  }
  return encodePng(size, size, channels, out);
}

const img = decodePng(buf);
fs.mkdirSync(path.join(dir, "icons"), { recursive: true });
for (const s of [16, 32, 48, 128]) {
  // icon48 giu nguyen byte logo goc (test doi chieu data URI).
  fs.writeFileSync(path.join(dir, "icons", `icon${s}.png`),
    s === img.w && s === img.h ? buf : resize(img, s));
}
// Workflow chi cp *.js/*.json/*.css/*.md vao dist/pkg, thieu sidepanel.html
// (Side Panel that tu 0.62): tu chep tu thu muc cha khi dong ZIP.
const htmlSrc = path.join(dir, "..", "..", "sidepanel.html");
if (!fs.existsSync(path.join(dir, "sidepanel.html")) && fs.existsSync(htmlSrc))
  fs.copyFileSync(htmlSrc, path.join(dir, "sidepanel.html"));
console.log("Da sinh 4 icon PNG tu logo", img.w + "x" + img.h + ",", buf.length, "byte");
