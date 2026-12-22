// Chống tiêm trùng khi reload/cập nhật addon: bọc IIFE, guard theo
// phiên bản trên globalThis; tiêm lần hai cùng bản bỏ qua, bản mới ghi
// đè lên globalThis mà không khai báo lại const ở phạm vi toàn cục.
;(function () {
"use strict";
const __hisL3ModuleVersion = "0.51.0";
const __hisL3Modules = globalThis.__hisL3VdhToolModules ||
  (globalThis.__hisL3VdhToolModules = {});
if (__hisL3Modules.matcher === __hisL3ModuleVersion) return;
// Logic khớp tương tác thuốc BYT 5948 với danh mục thuốc của một đơn vị.
// Port từ khop-tuong-tac.py (cùng bảng đồng nghĩa trong synonyms.js).
// Chỉ khẳng định "khớp" khi tên hoạt chất BYT xuất hiện trong cột Hoạt chất
// của danh mục sau chuẩn hóa. Dòng trống hoạt chất mà tên thuốc chứa hoạt
// chất BYT chỉ đưa vào danh sách rà tay. Khớp ngay tại máy, không gửi dữ
// liệu đơn vị đi đâu.
"use strict";

const SYNONYM_KEYS_LONG_FIRST = Object.keys(SYNONYMS).sort((a, b) => b.length - a.length);

function stripAccents(text) {
  return String(text).replace(/đ/g, "d").replace(/Đ/g, "D")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

function normBasic(text) {
  if (text === null || text === undefined) return "";
  let s = stripAccents(String(text)).toLowerCase();
  s = s.replace(/\+\/-/g, " ").replace(/\+/g, " + ").replace(/\//g, " / ");
  s = s.replace(/[^a-z0-9+/]+/g, " ");
  return s.replace(/\s+/g, " ").trim();
}

function removeDosage(s) {
  s = s.replace(/\b\d+(?:[.,]\d+)?\s*(?:mg|mcg|g|ml|l|iu|ui|%|dv|u)\b/g, " ");
  s = s.replace(/\b\d+(?:[.,]\d+)?\b/g, " ");
  const tokens = s.split(/\s+/).filter((t) => t && !STOP_TOKENS.has(t));
  return tokens.join(" ").trim();
}

function escapeRegExp(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function applySynonyms(s) {
  if (!s) return s;
  if (Object.prototype.hasOwnProperty.call(SYNONYMS, s)) return SYNONYMS[s];
  for (const key of SYNONYM_KEYS_LONG_FIRST) {
    if (key.includes(" ") && (" " + s + " ").includes(" " + key + " ")) {
      s = s.replace(new RegExp("\\b" + escapeRegExp(key) + "\\b", "g"), SYNONYMS[key]);
    }
  }
  return s.split(" ").map((t) => SYNONYMS[t] || t).join(" ");
}

function genericVariant(token) {
  let t = token;
  if (t.length <= 4) return t;
  const t2 = t.replace(/y/g, "i");
  const rules = [["ine", "in"], ["ole", "ol"], ["ide", "id"], ["one", "on"],
                 ["ate", "at"], ["ene", "en"], ["ane", "an"]];
  for (const [suf, rep] of rules) {
    if (t2.endsWith(suf) && t2.length > suf.length + 2) {
      return t2.slice(0, t2.length - suf.length) + rep;
    }
  }
  if (t2.endsWith("e") && t2.length > 5) return t2.slice(0, -1);
  return t2;
}

function canonicalPhrase(text) {
  let s = normBasic(text).replace(/\+/g, " ").replace(/\//g, " ");
  s = removeDosage(s);
  s = applySynonyms(s);
  s = s.split(" ").filter(Boolean)
    .map((t) => genericVariant(SYNONYMS[t] || t)).join(" ");
  s = applySynonyms(s);
  const m = s.match(/^(.+) acid$/);
  if (m) s = "acid " + m[1];
  return s.replace(/\s+/g, " ").trim();
}

const SALT_KEEP_WHOLE = new Set([
  "kali clorid", "calci clorid", "calci gluconat",
  "calci glubionat", "natri clorid", "ringer lactat",
]);

function stripSaltSuffix(phrase) {
  let tokens = phrase.split(" ").filter(Boolean);
  if (tokens.length < 2 || SALT_KEEP_WHOLE.has(phrase)) return phrase;
  while (tokens.length >= 2 && SALT_SUFFIXES.includes(tokens[tokens.length - 1])) {
    if (tokens.slice(0, -1).join(" ").length < 4) break;
    tokens = tokens.slice(0, -1);
  }
  return tokens.join(" ");
}

function catalogIngredientText(raw) {
  if (raw === null || raw === undefined) return "";
  let s = String(raw);
  s = s.replace(/\(\s*(?:dưới dạng|duoi dang|tương ứng|tuong ung)[^)]*\)/gi, " ");
  s = s.replace(/\(/g, " ").replace(/\)/g, " ");
  s = normBasic(s);
  s = removeDosage(s);
  s = applySynonyms(s);
  s = s.split(/(\s+|\+|\/)/).map((t) => {
    if (t === "+" || t === "/" || !t || /^\s+$/.test(t)) return t;
    return genericVariant(SYNONYMS[t] || t);
  }).join("");
  s = applySynonyms(s.replace(/\+/g, " ").replace(/\//g, " "));
  s = s.replace(/\b([a-z]+) acid\b/g, "acid $1");
  return s.replace(/\s+/g, " ").trim();
}

function containsPhrase(haystack, phrase) {
  if (!haystack || !phrase) return false;
  return (" " + haystack + " ").includes(" " + phrase + " ");
}

function parseBytIngredient(raw) {
  let text = String(raw || "").trim();
  const notes = [];
  let m = text.match(/\+\s*\/\s*-\s*(.+)$/);
  if (m) {
    notes.push("thành phần tùy chọn theo BYT: " + m[1].trim());
    text = text.slice(0, m.index).trim();
  }
  m = text.match(/\(([^)]*)\)\s*$/);
  if (m) {
    const inside = m[1].trim();
    const base = text.slice(0, m.index).trim();
    const insideNorm = normBasic(inside);
    const baseParts = base.split("/").map((p) => p.trim()).filter(Boolean);
    if (baseParts.some((p) => normBasic(p) === insideNorm)) {
      notes.push("BYT ghi thành phần liên quan: " + inside);
      text = base;
    } else if (/^(2a hoac 2b|2a|2b)$/.test(insideNorm)) {
      text = base;
      notes.push("peginterferon alpha 2a hoặc 2b");
    } else {
      notes.push("điều kiện BYT: " + inside);
      text = base;
    }
  }
  const parts = [];
  for (const p of text.split("/")) {
    if (!p.trim()) continue;
    const canon = canonicalPhrase(p);
    if (canon) parts.push(canon);
  }
  if (!parts.length) parts.push(canonicalPhrase(text));
  return { parts, note: notes.join("; ") };
}

function ingredientVariants(parts) {
  const variants = [parts.slice()];
  const saltless = parts.map(stripSaltSuffix);
  if (saltless.join("|") !== parts.join("|")) variants.push(saltless);
  return variants;
}

function matchIngredient(parts, catalogText) {
  if (!catalogText) return null;
  const variants = ingredientVariants(parts);
  for (let idx = 0; idx < variants.length; idx++) {
    const variant = variants[idx];
    if (variant.every((comp) => containsPhrase(catalogText, comp))) {
      if (variant.length > 1) return "khớp đủ thành phần thuốc phối hợp trong cột Hoạt chất";
      if (idx === 0) return "khớp tên hoạt chất trong cột Hoạt chất";
      return "khớp tên hoạt chất (đã bỏ hậu tố muối) trong cột Hoạt chất";
    }
  }
  return null;
}

function cleanIngredientCell(v) {
  const s = String(v === null || v === undefined ? "" : v).trim();
  return [".", "-", "–", "—"].includes(s) ? "" : s;
}

function prepareCatalog(catalog) {
  return catalog.map((item) => {
    const hoatChat = cleanIngredientCell(item.hoatChat);
    return Object.assign({}, item, {
      hoatChat,
      _hoatChatNorm: catalogIngredientText(hoatChat),
      _tenNorm: catalogIngredientText(item.tenThuoc || ""),
    });
  });
}


// Cột HIS DM_TUONG_TAC_THUOC.TACDUNG tối đa 200 (Network thật 2026-12-22:
// ORA-12899 actual 438 maximum 200). Soạn sẵn tối đa 200 ký tự và đồng
// thời không quá 200 byte UTF-8 để chắc chắn qua Oracle, cắt ở ranh giới
// từ, giữ mức/STT/Quyết định 5948 và hậu quả/xử trí cốt lõi.
const TACDUNG_MAX_CHARS = 200;
const TACDUNG_MAX_BYTES = 200;
function utf8ByteLength(text) {
  const s = String(text || "");
  if (typeof TextEncoder !== "undefined") return new TextEncoder().encode(s).length;
  return unescape(encodeURIComponent(s)).length;
}
function truncateTacDungWords(text, maxBytes) {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  if (utf8ByteLength(clean) <= maxBytes) return clean;
  const ellipsis = "…";
  const budget = Math.max(0, maxBytes - utf8ByteLength(ellipsis));
  let out = "";
  for (const word of clean.split(" ")) {
    const next = out ? out + " " + word : word;
    if (utf8ByteLength(next) > budget) break;
    out = next;
  }
  if (!out) {
    // Từ đầu tiên đã quá dài: cắt theo ký tự nguyên vẹn, không cắt giữa
    // ký tự UTF-8 (Array.from đi theo code point).
    for (const ch of Array.from(clean)) {
      if (utf8ByteLength(out + ch) > budget) break;
      out += ch;
    }
  }
  return out.replace(/[\s,;:.\-]+$/, "") + ellipsis;
}
function buildTacDung(pair) {
  const p = pair || {};
  const prefix = "[" + String(p.muc || "Chống chỉ định").trim() + "] ";
  const suffix = " (Cặp số " + String(p.stt || p.sttByt || "").trim() +
    ", Quyết định 5948/QĐ-BYT)";
  const hauQua = String(p.hauQua || "").replace(/\s+/g, " ").trim();
  const xuTri = String(p.xuTri || "").replace(/\s+/g, " ").trim();
  const labels = "Hậu quả:  Xử trí: ";
  const bodyBudget = TACDUNG_MAX_BYTES - utf8ByteLength(prefix) -
    utf8ByteLength(suffix) - utf8ByteLength(labels);
  let hauBudget = Math.floor(bodyBudget * 0.45);
  let xuBudget = bodyBudget - hauBudget;
  // Phần ngắn nhường ngân sách còn lại cho phần dài.
  if (utf8ByteLength(hauQua) < hauBudget) {
    xuBudget += hauBudget - utf8ByteLength(hauQua);
    hauBudget = utf8ByteLength(hauQua);
  }
  if (utf8ByteLength(xuTri) < xuBudget) {
    hauBudget += xuBudget - utf8ByteLength(xuTri);
    xuBudget = utf8ByteLength(xuTri);
  }
  const text = prefix + "Hậu quả: " + truncateTacDungWords(hauQua, hauBudget) +
    " Xử trí: " + truncateTacDungWords(xuTri, xuBudget) + suffix;
  // Chốt cuối: vẫn quá 200 byte/ký tự thì rút tiếp ở ranh giới từ.
  if (utf8ByteLength(text) <= TACDUNG_MAX_BYTES &&
      Array.from(text).length <= TACDUNG_MAX_CHARS) return text;
  return truncateTacDungWords(text, TACDUNG_MAX_BYTES);
}
function shortenTacDung(text) {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  if (utf8ByteLength(clean) <= TACDUNG_MAX_BYTES &&
      Array.from(clean).length <= TACDUNG_MAX_CHARS) return clean;
  return truncateTacDungWords(clean, TACDUNG_MAX_BYTES);
}

function buildMatches(pairs, catalogRaw) {
  const catalog = prepareCatalog(catalogRaw);
  const ingredientInfo = new Map();
  for (const p of pairs) {
    for (const name of [p.hoatChat1, p.hoatChat2]) {
      if (name && !ingredientInfo.has(name)) {
        ingredientInfo.set(name, parseBytIngredient(name));
      }
    }
  }
  const ingredientRows = new Map();
  for (const [name, info] of ingredientInfo) {
    const rows = [];
    for (const item of catalog) {
      const how = matchIngredient(info.parts, item._hoatChatNorm);
      if (how) rows.push({ item, how });
    }
    ingredientRows.set(name, rows);
  }

  const pairRows = [];
  const pairSummary = [];
  const seen = new Set();
  const selfCombo = [];
  for (const p of pairs) {
    const rows1 = ingredientRows.get(p.hoatChat1) || [];
    const rows2 = ingredientRows.get(p.hoatChat2) || [];
    const codes1 = new Set(rows1.map((r) => r.item.maVt));
    const codes2 = new Set(rows2.map((r) => r.item.maVt));
    const status = codes1.size && codes2.size ? "Có đủ"
      : (codes1.size || codes2.size ? "Chỉ một phía" : "Không có");
    let countPairs = 0;
    for (const r1 of rows1) {
      for (const r2 of rows2) {
        if (r1.item.maVt === r2.item.maVt) {
          selfCombo.push({ stt: p.stt, ing1: p.hoatChat1, ing2: p.hoatChat2, item: r1.item });
          continue;
        }
        const key = p.stt + "|" + r1.item.maVt + "|" + r2.item.maVt;
        if (seen.has(key)) continue;
        seen.add(key);
        countPairs++;
        pairRows.push({
          sttByt: p.stt,
          muc: p.muc,
          hoatChat1: p.hoatChat1,
          maVt1: r1.item.maVt,
          tenThuoc1: r1.item.tenThuoc,
          hoatChatDm1: r1.item.hoatChat,
          hamLuong1: r1.item.hamLuong || "",
          dvt1: r1.item.dvt || "",
          loaiThuoc1: r1.item.loaiThuoc || "",
          hoatChat2: p.hoatChat2,
          maVt2: r2.item.maVt,
          tenThuoc2: r2.item.tenThuoc,
          hoatChatDm2: r2.item.hoatChat,
          hamLuong2: r2.item.hamLuong || "",
          dvt2: r2.item.dvt || "",
          loaiThuoc2: r2.item.loaiThuoc || "",
          coChe: p.coChe,
          hauQua: p.hauQua,
          xuTri: p.xuTri,
          tacDung: buildTacDung(p),
          cachKhop: r1.how === r2.how ? r1.how : r1.how + "; " + r2.how,
        });
      }
    }
    pairSummary.push({
      sttByt: p.stt, hoatChat1: p.hoatChat1, soMaVt1: codes1.size,
      hoatChat2: p.hoatChat2, soMaVt2: codes2.size,
      muc: p.muc, trangThai: status, soCapMaVt: countPairs,
    });
  }
  return { catalog, ingredientInfo, ingredientRows, pairRows, pairSummary, selfCombo };
}

function levenshteinRatio(a, b) {
  const m = a.length, n = b.length;
  if (!m || !n) return 0;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1,
        prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return 1 - prev[n] / Math.max(m, n);
}

function buildReview(pairs, matchResult) {
  const { catalog, ingredientInfo, ingredientRows, selfCombo } = matchResult;
  const review = [];
  const seen = new Set();
  const sttByIngredient = new Map();
  for (const p of pairs) {
    for (const name of [p.hoatChat1, p.hoatChat2]) {
      if (!sttByIngredient.has(name)) sttByIngredient.set(name, []);
      sttByIngredient.get(name).push(p.stt);
    }
  }
  const stts = (name, limit) => {
    const vals = sttByIngredient.get(name) || [];
    const shown = vals.slice(0, limit || 12).join(", ");
    return shown + (vals.length > (limit || 12)
      ? " … (+" + (vals.length - (limit || 12)) + " cặp)" : "");
  };
  function add(item, ingredient, reason, sttText) {
    const key = item.maVt + "|" + ingredient + "|" + reason;
    if (seen.has(key)) return;
    seen.add(key);
    review.push({
      maVt: item.maVt,
      tenThuoc: item.tenThuoc,
      hoatChatDm: item.hoatChat,
      hamLuong: item.hamLuong || "",
      dvt: item.dvt || "",
      hoatChatByt: ingredient,
      lyDo: reason,
      sttByt: sttText || "",
    });
  }

  // 1) Hoạt chất trống nhưng tên thuốc chứa hoạt chất BYT.
  for (const item of catalog) {
    if (item.hoatChat) continue;
    for (const [name, info] of ingredientInfo) {
      if (matchIngredient(info.parts, item._tenNorm)) {
        add(item, name,
          "Hoạt chất trong danh mục để trống, tên thuốc chứa tên hoạt chất BYT — " +
          "nghi ngờ khớp, cần bổ sung hoạt chất/xác nhận trước khi khai",
          stts(name));
      }
    }
  }

  // 2) Đã khớp nhưng có điều kiện BYT / thuốc phối hợp / mô tả dài, gói kit.
  for (const [name, info] of ingredientInfo) {
    for (const { item, how } of ingredientRows.get(name) || []) {
      const reasons = [];
      if (info.note) reasons.push("Đã khớp hoạt chất nhưng cần xác nhận " + info.note);
      if (how.includes("phối hợp")) {
        reasons.push("Thuốc phối hợp nhiều thành phần — xác nhận đủ thành phần theo BYT");
      }
      const raw = item.hoatChat || "";
      if (raw.length > 120 || raw.toLowerCase().includes("túi gồm") ||
          raw.toLowerCase().includes("gồm :")) {
        reasons.push("Cột Hoạt chất là mô tả dài/gói kit — xác nhận đây là thuốc kê đơn, không phải gói vật tư");
      }
      for (const reason of reasons) add(item, name, reason, stts(name));
    }
  }

  // 3) Một mã VT chứa cả hai hoạt chất của một cặp BYT.
  for (const sc of selfCombo) {
    add(sc.item, sc.ing1 + " + " + sc.ing2,
      "Một mã VT chứa cả hai hoạt chất của cặp chống chỉ định — dược lâm sàng xem lại",
      sc.stt);
  }

  // 4) Biến thể tên gần giống hoạt chất BYT nhưng chưa khớp chắc.
  const bytCanonical = new Map();
  for (const [name, info] of ingredientInfo) {
    for (const part of info.parts) {
      if (!bytCanonical.has(part)) bytCanonical.set(part, name);
    }
  }
  const matchedCodes = new Map();
  for (const [name, rows] of ingredientRows) {
    matchedCodes.set(name, new Set(rows.map((r) => r.item.maVt)));
  }
  const candidatesByFirst = new Map();
  for (const cand of bytCanonical.keys()) {
    if (!cand) continue;
    if (!candidatesByFirst.has(cand[0])) candidatesByFirst.set(cand[0], []);
    candidatesByFirst.get(cand[0]).push(cand);
  }
  for (const item of catalog) {
    if (!item.hoatChat) continue;
    for (const comp of item.hoatChat.split(/[+/,;]/)) {
      const canon = stripSaltSuffix(canonicalPhrase(comp));
      if (canon.length < 6 || bytCanonical.has(canon)) continue;
      let best = null, bestRatio = 0;
      for (const cand of candidatesByFirst.get(canon[0]) || []) {
        if (Math.abs(cand.length - canon.length) > 3) continue;
        const ratio = levenshteinRatio(canon, cand);
        if (ratio > bestRatio) { best = cand; bestRatio = ratio; }
      }
      if (best && bestRatio >= 0.88) {
        const ingName = bytCanonical.get(best);
        if ((matchedCodes.get(ingName) || new Set()).has(item.maVt)) continue;
        add(item, ingName,
          "Tên hoạt chất trong danh mục '" + comp.trim() + "' gần giống '" + best +
          "' (giống " + Math.round(bestRatio * 100) + "%) nhưng chưa chắc — xác nhận biến thể tên",
          stts(ingName));
      }
    }
  }

  review.sort((a, b) =>
    a.lyDo.localeCompare(b.lyDo, "vi") ||
    a.hoatChatByt.localeCompare(b.hoatChatByt, "vi") ||
    String(a.maVt).localeCompare(String(b.maVt), "vi", { numeric: true }));
  return review;
}

function summarize(matchResult, review) {
  const { pairRows, pairSummary } = matchResult;
  const conditional = pairRows.filter((r) => r.muc.includes("có điều kiện")).length;
  return {
    capBytDu: pairSummary.filter((s) => s.trangThai === "Có đủ").length,
    capBytMotPhia: pairSummary.filter((s) => s.trangThai === "Chỉ một phía").length,
    capBytKhongCo: pairSummary.filter((s) => s.trangThai === "Không có").length,
    tongCapMaVt: pairRows.length,
    capChongChiDinh: pairRows.length - conditional,
    capCoDieuKien: conditional,
    soMaVtLienQuan: new Set(pairRows.flatMap((r) => [r.maVt1, r.maVt2])).size,
    soRaTay: review.length,
  };
}

// Tách tên đơn vị từ header HIS: "[tài khoản] đăng nhập vào [tên đơn vị]
// Thiết lập Đăng xuất". DOM có thể dính khoảng trắng quanh gạch nối.
function parseUnitName(headerText) {
  // Header thật có thể chỉ còn "... đăng nhập vào PK 1 - Long Hòa - TTYT ..."
  // vì Thiết lập/Đăng xuất nằm ở phần tử riêng, bị panel che hoặc dính chữ.
  // Lấy toàn bộ phần sau cụm, cắt ở mốc giao diện nếu có, không bắt buộc
  // phải thấy Thiết lập/Đăng xuất mới nhận tên đơn vị.
  const text = String(headerText || "").replace(/\s+/g, " ").trim();
  const m = text.match(/(?:đăng nhập vào|dang nhap vao)\s*:?\s*(.+)$/i);
  if (!m) return "";
  let rest = m[1]
    .split(/Thiết lập|Đăng xuất|Thông tin nhân viên|Thông tin dược vật tư|Danh sách nhân viên|Danh sách dược vật tư/i)[0]
    .replace(/[|•·]+/g, " ")
    .replace(/\s*-\s*/g, " - ")
    .replace(/\s+/g, " ")
    .replace(/^[-–—:|]+\s*/, "")
    .replace(/\s*[-–—:|]+$/, "")
    .trim();
  if (rest.length < 3 || rest.length > 180) return "";
  if (/^(thiết lập|đăng xuất)$/i.test(rest)) return "";
  return rest;
}

// jqGrid HIS tách bảng tiêu đề và bảng dữ liệu. Nhận diện cột danh mục
// dược vật tư từ chữ tiêu đề, ghép bảng dữ liệu cho nhiều dòng mã VT nhất.
function catalogHeaderKind(header) {
  const h = stripAccents(String(header || "")).toLowerCase()
    .replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
  if (!h) return "";
  if (h === "ma" || h === "ma vt" || h === "ma thuoc" || h === "mavattu") return "maVt";
  if (h.includes("ten duoc") || h === "ten thuoc" || h === "tenvattu") return "tenThuoc";
  if (h === "hoat chat" || h === "hoatchat") return "hoatChat";
  if (h === "ham luong" || h === "hamluong") return "hamLuong";
  if (h === "dvt" || h.includes("don vi tinh")) return "dvt";
  if (h === "loai thuoc" || h === "loaithuoc") return "loaiThuoc";
  if (h === "tam ngung" || h === "tamngung") return "tamNgung";
  return "";
}
function mapCatalogColumns(headers) {
  const cols = { maVt:-1, tenThuoc:-1, hoatChat:-1, hamLuong:-1, dvt:-1, loaiThuoc:-1, tamNgung:-1 };
  (headers||[]).forEach((header, idx) => {
    const kind = catalogHeaderKind(header);
    if (kind in cols && cols[kind] < 0) cols[kind] = idx;
  });
  return cols;
}

// Chỉ nhận danh mục dược vật tư thật. Grid tương tác thuốc hiện có
// (Tên thuốc / Tên thuốc tương tác / Tác dụng, ví dụ 7 dòng) bị từ chối:
// thiếu mã VT + hoạt chất/loại thuốc theo MAVATTU/TENVATTU/HOATCHAT/
// LOAITHUOC nên không được hiện Lấy DM ✓.
function normalizedFieldName(name) {
  return stripAccents(String(name || "")).toLowerCase().replace(/[^a-z0-9]/g, "");
}
function isInteractionGridData(rows, colNames) {
  const names = new Set((colNames || []).map(normalizedFieldName));
  (rows || []).slice(0, 5).forEach((row) => {
    if (row && typeof row === "object" && !Array.isArray(row)) {
      Object.keys(row).forEach((k) => names.add(normalizedFieldName(k)));
    }
  });
  return names.has("tenthuoctuongtac") || names.has("thuoctuongtac") ||
    names.has("tacdung") || names.has("matuongtacthuoc");
}
function validateCatalogRows(rows, meta) {
  const list = Array.isArray(rows) ? rows : [];
  const fail = (reason) => ({ ok: false, reason, count: list.length });
  if (!list.length) return fail("chưa có dòng danh mục");
  if (meta && isInteractionGridData(meta.rawRows || [], meta.colNames)) {
    return fail("dữ liệu là bảng tương tác thuốc hiện có, không phải DM - Dược - Vật tư");
  }
  const coded = list.filter((r) => r && String(r.maVt || "").trim() &&
    String(r.tenThuoc || "").trim());
  if (coded.length < Math.ceil(list.length * 0.8)) {
    return fail("dòng thiếu mã VT/tên dược vật tư (MAVATTU/TENVATTU)");
  }
  const detailed = list.filter((r) => r &&
    (String(r.hoatChat || "").trim() || String(r.loaiThuoc || "").trim()));
  if (detailed.length < Math.ceil(list.length * 0.3)) {
    return fail("dòng thiếu hoạt chất/loại thuốc (HOATCHAT/LOAITHUOC)");
  }
  const unique = new Set(coded.map((r) => String(r.maVt).trim()));
  if (unique.size < Math.ceil(coded.length * 0.8)) {
    return fail("mã VT trùng bất thường, không phải danh mục dược vật tư");
  }
  return { ok: true, reason: "", count: list.length,
    coded: coded.length, detailed: detailed.length, uniqueCodes: unique.size };
}

function extractCatalogFromTables(tables) {
  const list = tables || [];
  let best = null;
  const cellText = (cell) => {
    if (cell === null || cell === undefined) return "";
    if (typeof cell === "object") {
      const text = String(cell.text || "").replace(/\s+/g, " ").trim();
      if (!text && cell.checked !== null && cell.checked !== undefined) return cell.checked ? "Có" : "";
      return text;
    }
    return String(cell).replace(/\s+/g, " ").trim();
  };
  list.forEach((headerTable, headerTableIndex) => {
    (headerTable.rows || []).forEach((headerRow, headerRowIndex) => {
      const headers = (headerRow.cells || []).map(cellText);
      const cols = mapCatalogColumns(headers);
      const headerNames = headers.map(normalizedFieldName);
      if (headerNames.includes("tenthuoctuongtac") ||
          headerNames.includes("tacdung")) return;
      if (cols.maVt < 0 || cols.tenThuoc < 0 || cols.hoatChat < 0) return;
      if (cols.loaiThuoc < 0 && !(cols.hamLuong >= 0 && cols.dvt >= 0)) return;
      list.forEach((bodyTable, bodyTableIndex) => {
        const offset = bodyTableIndex === headerTableIndex ? headerRowIndex + 1 : 0;
        const rows = (bodyTable.rows || []).slice(offset);
        const items = [];
        rows.forEach((row, i) => {
          if (!row || row.hasTextInput) return;
          const cells = row.cells || [];
          const get = (idx) => idx >= 0 ? cellText(cells[idx]) : "";
          const item = { maVt:get(cols.maVt), tenThuoc:get(cols.tenThuoc),
            hoatChat:get(cols.hoatChat), hamLuong:get(cols.hamLuong),
            dvt:get(cols.dvt), loaiThuoc:get(cols.loaiThuoc),
            tamNgung:get(cols.tamNgung), rowIndex: offset + i };
          if (!item.maVt && !item.tenThuoc) return;
          if (/loading/i.test(item.maVt + " " + item.tenThuoc)) return;
          if (catalogHeaderKind(item.tenThuoc) === "tenThuoc" &&
              catalogHeaderKind(item.hoatChat) === "hoatChat") return;
          items.push(item);
        });
        const coded = items.filter((x) => x.maVt).length;
        const score = coded * 10 + items.length +
          (bodyTableIndex === headerTableIndex ? 1 : 0);
        if (items.length && validateCatalogRows(items).ok &&
            (!best || score > best.score)) {
          best = { rows: items, headers, cols, headerTableIndex,
            headerRowIndex, bodyTableIndex, score };
        }
      });
    });
  });
  return best;
}

// Đọc "Page 1 of 29" và "View 1 - 200 of 5,672" ở chân bảng. jqGrid để
// số trang hiện tại trong ô nhập nên chữ chân bảng có thể chỉ còn
// "Page of 29": currentPage=null là bình thường, không được chờ trang null.
function parsePagination(text) {
  const s = String(text || "");
  const page = s.match(/Page\s*(\d+)?\s*of\s*([\d.,]+)/i);
  const view = s.match(/View\s*([\d.,]+)\s*-\s*([\d.,]+)\s*of\s*([\d.,]+)/i);
  const num = (v) => v ? parseInt(v.replace(/[.,]/g, ""), 10) : null;
  return {
    currentPage: page && page[1] ? parseInt(page[1], 10) : null,
    totalPages: page ? num(page[2]) : null,
    viewFrom: view ? num(view[1]) : null,
    viewTo: view ? num(view[2]) : null,
    totalRows: view ? num(view[3]) : null,
  };
}

// Gom danh mục qua nhiều trang: fetchPage(page) trả về mảng dòng của trang.
// Chống trùng mã VT, báo tiến độ, dừng an toàn khi được yêu cầu.
async function collectPages(fetchPage, totalPages, onProgress, shouldStop) {
  const byCode = new Map();
  let duplicates = 0;
  let pagesRead = 0;
  let stopped = false;
  let error = "";
  let failedPage = null;
  for (let page = 1; page <= totalPages; page++) {
    if (shouldStop && shouldStop()) { stopped = true; break; }
    let rows;
    try {
      rows = await fetchPage(page);
    } catch (e) {
      // Tải thiếu vẫn trả phần đã đọc được kèm bước lỗi, không mất trắng.
      if (shouldStop && shouldStop()) { stopped = true; break; }
      error = e && e.message ? e.message : String(e);
      failedPage = page;
      break;
    }
    pagesRead++;
    for (const row of rows) {
      const code = String(row.maVt || "").trim();
      if (!code && !row.tenThuoc) continue;
      if (code && byCode.has(code)) { duplicates++; continue; }
      byCode.set(code || ("__no_code_" + byCode.size), row);
    }
    if (onProgress) onProgress(page, totalPages, byCode.size);
  }
  return { rows: Array.from(byCode.values()), duplicates, pagesRead, stopped,
    error, failedPage, partial: !!error && byCode.size > 0 };
}

// ----- API grid HIS (bắt request trong phiên đăng nhập) -----
// Response jqGrid thường là JSON {page,total,records,rows:[{id,cell:[...]}]}
// hoặc rows là object theo tên trường. Hàm thuần này tách dòng + tổng số
// để content script gọi lại API lấy đủ trang; không đọc cookie/token.
function parseGridApiResponse(text) {
  let data = text;
  if (typeof text === "string") {
    const trimmed = text.trim();
    if (!trimmed) return null;
    try { data = JSON.parse(trimmed); } catch (_) { return null; }
  }
  if (!data || typeof data !== "object") return null;
  const num = (v) => {
    const n = Number(String(v === null || v === undefined ? "" : v).replace(/[.,]/g, ""));
    return Number.isFinite(n) && n > 0 ? n : null;
  };
  // Response lồng nhau nhiều lớp ({data:{rows:[...]}}, {result:{items}},
  // {d:{...}}): quét sâu tìm mảng dòng khả thi nhất + tổng số ở mọi lớp.
  let best = null;
  let totalRows = null;
  let totalPages = null;
  let page = null;
  const seen = new Set();
  const visit = (node, depth) => {
    if (!node || typeof node !== "object" || depth > 5 || seen.has(node)) return;
    seen.add(node);
    if (Array.isArray(node)) {
      const objects = node.filter((r) => r && typeof r === "object").length;
      if (node.length && objects === node.length) {
        const score = node.length;
        if (!best || score > best.length) best = node;
      }
      node.slice(0, 3).forEach((r) => visit(r, depth + 1));
      return;
    }
    for (const [key, value] of Object.entries(node)) {
      const k = key.toLowerCase().replace(/[^a-z0-9]/g, "");
      if (["records", "totalrecords", "totalrows", "tongso", "tong", "totalcount", "count"].includes(k)) {
        totalRows = num(value) || totalRows; // trường tổng dòng rõ ràng thắng "total"
      } else if (["totalpages", "sotrang"].includes(k)) {
        totalPages = totalPages || num(value);
      } else if (k === "total") {
        // jqGrid: total = số trang; API khác: total = tổng dòng. Phân biệt
        // sau khi biết số dòng mỗi trang ở dưới.
        totalPages = totalPages || num(value);
        totalRows = totalRows || num(value);
      } else if (["page", "trang", "currentpage"].includes(k)) {
        page = page || num(value);
      }
      if (value && typeof value === "object") visit(value, depth + 1);
    }
  };
  visit(data, 0);
  if (!best) return null;
  if (totalPages && totalRows === totalPages && best.length >= totalPages) {
    totalPages = null; // total là tổng dòng, không phải số trang
  }
  if (totalRows && totalPages && totalRows === totalPages &&
      best.length < totalRows && !data.records) {
    // jqGrid chuẩn có records riêng; không có records thì total nhiều khả
    // năng là tổng dòng.
    totalPages = null;
  }
  return { rows: best, page, totalPages, totalRows };
}
function gridRowObject(row, colNames) {
  if (!row || typeof row !== "object") return {};
  if (Array.isArray(row)) {
    const out = {};
    row.forEach((v, i) => { out[(colNames && colNames[i]) || ("col" + i)] = v; });
    return out;
  }
  if (Array.isArray(row.cell)) {
    const out = { id: row.id };
    row.cell.forEach((v, i) => { out[(colNames && colNames[i]) || ("col" + i)] = v; });
    return out;
  }
  return row;
}
function pickField(obj, names) {
  if (!obj) return "";
  const keys = Object.keys(obj);
  for (const name of names) {
    const key = keys.find((k) => k.toLowerCase() === name.toLowerCase());
    if (key && obj[key] !== null && obj[key] !== undefined &&
        String(obj[key]).trim() !== "") return String(obj[key]).trim();
  }
  return "";
}
function catalogItemFromApiRow(row, colNames, domCols) {
  const obj = gridRowObject(row, colNames);
  const cell = Array.isArray(row && row.cell) ? row.cell
    : (Array.isArray(row) ? row : null);
  const byDom = (idx) => cell && idx >= 0 && cell[idx] !== undefined
    ? String(cell[idx]).trim() : "";
  const cols = domCols || {};
  return {
    maVt: pickField(obj, ["MAVATTU","MA_VT","MA_THUOC_BV","maVt","MA"]) || byDom(cols.maVt),
    tenThuoc: pickField(obj, ["TENVATTU","TEN_THUOC","tenThuoc"]) || byDom(cols.tenThuoc),
    hoatChat: pickField(obj, ["HOATCHAT","HOAT_CHAT","hoatChat"]) || byDom(cols.hoatChat),
    hamLuong: pickField(obj, ["HAMLUONG","HAM_LUONG","hamLuong"]) || byDom(cols.hamLuong),
    dvt: pickField(obj, ["DVT","DON_VI_TINH","dvt"]) || byDom(cols.dvt),
    loaiThuoc: pickField(obj, ["LOAITHUOC","LOAI_THUOC","loaiThuoc"]) || byDom(cols.loaiThuoc),
    tamNgung: pickField(obj, ["TAMNGUNG","tamNgung"]) || byDom(cols.tamNgung),
  };
}
// Đổi tham số phân trang grid trong URL hoặc body form/JSON để gọi lại
// API lấy trang tiếp theo cùng phiên đăng nhập. jqGrid dùng page/rows;
// jqxGrid của /web_his/danhsachnhanvien dùng pagenum/pagesize/
// recordstartindex/recordendindex (pagenum tính từ 0).
function withGridPageParams(url, body, page, rowsPerPage) {
  let nextUrl = String(url || "");
  let nextBody = String(body || "");
  const pageNumber = Number.isFinite(page) && page > 0 ? Math.floor(page) : 1;
  const size = Number.isFinite(rowsPerPage) && rowsPerPage > 0
    ? Math.floor(rowsPerPage) : null;
  const setParam = (params, name, value) => {
    if (value === null || value === undefined) return;
    params.set(name, String(value));
  };
  const applyToParams = (params, addGeneric) => {
    const hasJqx = ["pagenum", "pagesize", "recordstartindex",
      "recordendindex"].some((name) => params.has(name));
    if (hasJqx) {
      setParam(params, "pagenum", pageNumber - 1);
      if (size) {
        setParam(params, "pagesize", size);
        setParam(params, "recordstartindex", (pageNumber - 1) * size);
        setParam(params, "recordendindex", pageNumber * size);
      }
      return;
    }
    if (params.has("page") || addGeneric) setParam(params, "page", pageNumber);
    if (size && (params.has("rows") || addGeneric)) {
      setParam(params, "rows", size);
    }
  };
  try {
    const u = new URL(nextUrl, "https://his.local/");
    applyToParams(u.searchParams, !nextBody);
    nextUrl = nextUrl.startsWith("http") ? u.href
      : u.pathname + u.search;
  } catch (_) { /* giữ URL gốc */ }
  if (nextBody) {
    const trimmed = nextBody.trim();
    if (trimmed.startsWith("{")) {
      try {
        const obj = JSON.parse(trimmed);
        const params = new URLSearchParams();
        Object.entries(obj).forEach(([k, v]) => {
          if (v !== null && v !== undefined && typeof v !== "object") {
            params.set(k, String(v));
          }
        });
        applyToParams(params, true);
        params.forEach((value, key) => {
          obj[key] = /^-?\d+$/.test(value) ? Number(value) : value;
        });
        nextBody = JSON.stringify(obj);
      } catch (_) { /* giữ body gốc */ }
    } else if (trimmed.includes("=")) {
      const params = new URLSearchParams(nextBody);
      applyToParams(params, true);
      nextBody = params.toString();
    }
  }
  return { url: nextUrl, body: nextBody };
}

// /web_his/layvattu_hienthi là autocomplete tìm thuốc theo searchTerm
// (bắt thật 2026-12-22: searchTerm khác rỗng trả records=1). Không bao
// giờ nhận response đó làm danh mục: chỉ nhận khi gọi lại cùng phiên với
// searchTerm rỗng, rows lớn, lấy đủ trang và số mã VT duy nhất khớp
// tổng records hàng nghìn.
const CATALOG_MIN_RECORDS = 1000;
function catalogCaptureParams(capture) {
  const params = new URLSearchParams();
  try {
    const u = new URL(String(capture && capture.url || ""), "https://his.local/");
    u.searchParams.forEach((v, k) => params.set(k, v));
  } catch (_) { /* URL lạ: bỏ qua */ }
  const body = String(capture && capture.body || "").trim();
  if (body.startsWith("{")) {
    try {
      Object.entries(JSON.parse(body)).forEach(([k, v]) => {
        if (v !== null && v !== undefined && typeof v !== "object") params.set(k, String(v));
      });
    } catch (_) { /* body không phải JSON */ }
  } else if (body.includes("=")) {
    try { new URLSearchParams(body).forEach((v, k) => params.set(k, v)); } catch (_) {}
  }
  return params;
}
function catalogCapturePath(capture) {
  try {
    return new URL(String(capture && capture.url || ""), "https://his.local/").pathname.toLowerCase();
  } catch (_) { return String(capture && capture.url || "").split("?")[0].toLowerCase(); }
}
function isDrugAutocompleteCapture(capture) {
  return catalogCapturePath(capture).includes("layvattu_hienthi");
}
function catalogCaptureRejectReason(capture, parsed) {
  const params = catalogCaptureParams(capture);
  const searchTerm = String(params.get("searchTerm") || "").trim();
  if (isDrugAutocompleteCapture(capture) && searchTerm) {
    return "autocomplete layvattu_hienthi theo searchTerm, không phải danh mục đầy đủ";
  }
  const records = parsed && parsed.totalRows ? parsed.totalRows : null;
  if (isDrugAutocompleteCapture(capture) &&
      (!records || records < CATALOG_MIN_RECORDS)) {
    return "layvattu_hienthi records=" + (records || 0) +
      " quá nhỏ, không phải danh mục đầy đủ";
  }
  if (records && records < CATALOG_MIN_RECORDS &&
      parsed && parsed.rows && parsed.rows.length >= records) {
    return "records=" + records + " quá nhỏ, không phải danh mục đầy đủ";
  }
  return "";
}
// Gọi lại API danh mục lấy đủ: xóa searchTerm, page/rows lớn. Giữ
// sidx/sord và tham số phiên khác của chính trang HIS.
function withCatalogFullParams(url, body, page, rowsPerPage) {
  const changed = withGridPageParams(url, body, page, rowsPerPage);
  const clearSearch = (params) => {
    if (params.has("searchTerm")) params.set("searchTerm", "");
    if (params.has("_search")) params.set("_search", "false");
    return params;
  };
  let nextUrl = changed.url;
  let nextBody = changed.body;
  try {
    const u = new URL(nextUrl, "https://his.local/");
    clearSearch(u.searchParams);
    nextUrl = nextUrl.startsWith("http") ? u.href : u.pathname + u.search;
  } catch (_) { /* giữ URL */ }
  if (nextBody) {
    const trimmed = nextBody.trim();
    if (trimmed.startsWith("{")) {
      try {
        const obj = JSON.parse(trimmed);
        if ("searchTerm" in obj) obj.searchTerm = "";
        if ("_search" in obj) obj._search = false;
        nextBody = JSON.stringify(obj);
      } catch (_) { /* giữ body */ }
    } else if (trimmed.includes("=")) {
      nextBody = clearSearch(new URLSearchParams(nextBody)).toString();
    }
  }
  return { url: nextUrl, body: nextBody };
}
// Đủ danh mục chỉ khi tổng records hàng nghìn và số mã VT duy nhất gom
// được khớp records (không thiếu). Thiếu thì không hiện Lấy DM ✓.
function validateCatalogCompleteness(rows, totalRows) {
  const list = Array.isArray(rows) ? rows : [];
  const unique = new Set(list.map((r) => String(r && r.maVt || "").trim()).filter(Boolean));
  const total = Number(totalRows) || 0;
  if (!total) return { ok: false, uniqueCodes: unique.size, totalRows: 0,
    reason: "chưa biết tổng records của danh mục" };
  if (total < CATALOG_MIN_RECORDS) return { ok: false,
    uniqueCodes: unique.size, totalRows: total,
    reason: "records=" + total + " quá nhỏ, không phải danh mục đầy đủ" };
  if (unique.size < total) return { ok: false, uniqueCodes: unique.size,
    totalRows: total, reason: "mới gom " + unique.size + "/" + total +
      " mã VT, danh mục chưa đủ" };
  return { ok: true, uniqueCodes: unique.size, totalRows: total, reason: "" };
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    stripAccents, normBasic, canonicalPhrase, catalogIngredientText,
    parseBytIngredient, matchIngredient, buildMatches, buildReview,
    summarize, parseUnitName, parsePagination, collectPages,
    catalogHeaderKind, mapCatalogColumns, extractCatalogFromTables,
    normalizedFieldName, isInteractionGridData, validateCatalogRows,
    parseGridApiResponse, gridRowObject, catalogItemFromApiRow, withGridPageParams,
    CATALOG_MIN_RECORDS, catalogCaptureParams, isDrugAutocompleteCapture,
    catalogCaptureRejectReason, withCatalogFullParams, validateCatalogCompleteness,
    levenshteinRatio, TACDUNG_MAX_CHARS, TACDUNG_MAX_BYTES,
    utf8ByteLength, truncateTacDungWords, buildTacDung, shortenTacDung,
  };
}

Object.assign(globalThis, { SYNONYM_KEYS_LONG_FIRST, stripAccents, normBasic, removeDosage, escapeRegExp, applySynonyms, genericVariant, canonicalPhrase, SALT_KEEP_WHOLE, stripSaltSuffix, catalogIngredientText, containsPhrase, parseBytIngredient, ingredientVariants, matchIngredient, cleanIngredientCell, prepareCatalog, buildMatches, levenshteinRatio, buildReview, summarize, parseUnitName, catalogHeaderKind, mapCatalogColumns, normalizedFieldName, isInteractionGridData, validateCatalogRows, extractCatalogFromTables, parsePagination, collectPages, parseGridApiResponse, gridRowObject, pickField, catalogItemFromApiRow, withGridPageParams, CATALOG_MIN_RECORDS, catalogCaptureParams, catalogCapturePath, isDrugAutocompleteCapture, catalogCaptureRejectReason, withCatalogFullParams, validateCatalogCompleteness, TACDUNG_MAX_CHARS, TACDUNG_MAX_BYTES, utf8ByteLength, truncateTacDungWords, buildTacDung, shortenTacDung });
__hisL3Modules.matcher = __hisL3ModuleVersion;
})();
