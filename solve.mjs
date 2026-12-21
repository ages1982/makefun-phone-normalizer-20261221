// Fastest Phone Normalizer: messy international numbers -> E.164 or INVALID.
//
// One pass over the input bytes, no per-line strings. For each line the
// seven steps of the brief run in order on raw byte values:
//   1. an extension tail (x / ext / ext. / extension / #, then 1-6 digits)
//      is recognised at the first letter or # and dropped, else INVALID;
//   2. the number part keeps digits and at most one leading +, noise
//      (space, tab, hyphen, dot, slash, brackets) is removed, any other
//      character is INVALID;
//   3. the prefix: + as-is, 00 and 011 dropped, another leading 0 is
//      INVALID, ten digits starting 2-9 with no prefix are North American,
//      anything else is read as calling code + national number;
//   4. the calling code must be one of the 46 in the table;
//   5. one trunk 0 after the code is dropped where the table has one;
//   6. the national number must have an allowed length, must not begin
//      with 0 (Italy +39 keeps its 0), and under +1 must begin 2-9;
//   7. the answer is + calling code national number.
//
// The table is packed into one Int32Array: index = code (+100 for two-digit
// codes, +1000 for three-digit codes), value = length bitmask in the high
// bits, bit 1 = has trunk 0, bit 0 = Italy (national number may begin 0).
// Keeping the program in solve.mjs with a one-line main.ts avoids paying
// Node's type-stripping cost on the whole file at every start.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "fs";

// code, trunk (1 = drop one 0), allowed national lengths (bitmask, bit L)
const TABLE = [
  [1, 0, 1 << 10], [20, 1, 0b111 << 8], [27, 1, 1 << 9], [30, 0, 1 << 10],
  [31, 1, 1 << 9], [32, 1, 0b11 << 8], [33, 1, 1 << 9], [34, 0, 1 << 9],
  [39, 0, 0b111111 << 6], [40, 1, 1 << 9], [41, 1, 1 << 9],
  [44, 1, 0b11 << 9], [45, 0, 1 << 8], [46, 1, 0b111 << 7], [47, 0, 1 << 8],
  [48, 0, 1 << 9], [49, 1, 0b111111 << 6], [51, 1, 0b11 << 8],
  [52, 0, 1 << 10], [55, 1, 0b11 << 10], [56, 0, 1 << 9],
  [60, 1, 0b111 << 8], [61, 1, 1 << 9], [64, 1, 0b111 << 8],
  [65, 0, 1 << 8], [66, 1, 0b11 << 8], [81, 1, 0b11 << 9],
  [82, 1, 0b111 << 8], [84, 1, 0b11 << 9], [86, 1, 0b11 << 10],
  [90, 1, 1 << 10], [91, 1, 1 << 10], [92, 1, 0b11 << 9], [94, 1, 1 << 9],
  [212, 1, 1 << 9], [234, 1, (1 << 8) | (1 << 10)], [254, 1, 1 << 9],
  [351, 0, 1 << 9], [353, 1, 0b111 << 7], [380, 1, 1 << 9],
  [420, 0, 1 << 9], [852, 0, 1 << 8], [886, 1, 0b11 << 8],
  [966, 1, 1 << 9], [971, 1, 0b11 << 8], [972, 1, 0b11 << 8],
];
const INFO = new Int32Array(2000);
for (const [code, trunk, mask] of TABLE) {
  const base = code < 10 ? 0 : code < 100 ? 100 : 1000;
  INFO[base + code] = (mask << 2) | (trunk << 1) | (code === 39 ? 1 : 0);
}
const INVALID = [73, 78, 86, 65, 76, 73, 68, 10]; // "INVALID\n"

function solve(input) {
  let out = Buffer.alloc(input.length * 2 + 65536);
  let o = 0;
  const digits = new Uint8Array(64);
  const n = input.length;
  let lineStart = 0;
  while (lineStart < n) {
    let e = input.indexOf(10, lineStart);
    if (e === -1) e = n;
    let end = e;
    if (end > lineStart && input[end - 1] === 13) end--; // CR of a CR LF end
    if (o + 40 > out.length) {
      const bigger = Buffer.alloc(out.length * 2);
      out.copy(bigger);
      out = bigger;
    }
    o = answerLine(input, lineStart, end, digits, out, o);
    lineStart = e + 1;
  }
  return out.subarray(0, o);
}

// Writes one answer line at out[o], returns the new o.
function answerLine(input, s, e, d, out, o) {
  // Step 1: the extension tail, starting at the first letter or #.
  let t = s;
  while (t < e) {
    const c = input[t];
    if (c === 35 || (c >= 65 && c <= 90) || (c >= 97 && c <= 122)) break;
    t++;
  }
  if (t < e) {
    let p = t;
    const c0 = input[t] | 32;
    if (input[t] === 35 || c0 === 120) {
      p = t + 1; // # or x
    } else if (matches(input, t, e, "extension")) {
      p = t + 9;
    } else if (matches(input, t, e, "ext.")) {
      p = t + 4;
    } else if (matches(input, t, e, "ext")) {
      p = t + 3;
    } else {
      return invalid(out, o);
    }
    while (p < e && (input[p] === 32 || input[p] === 9)) p++;
    let extDigits = 0;
    while (p < e && input[p] >= 48 && input[p] <= 57) {
      p++;
      extDigits++;
    }
    while (p < e && (input[p] === 32 || input[p] === 9)) p++;
    if (extDigits < 1 || extDigits > 6 || p !== e) return invalid(out, o);
    e = t;
  }
  // Step 2: digits and at most one +, noise removed, anything else INVALID.
  let nd = 0;
  let plus = false;
  for (let i = s; i < e; i++) {
    const c = input[i];
    if (c >= 48 && c <= 57) {
      d[nd++] = c - 48;
    } else if (c === 43) {
      if (plus || nd > 0) return invalid(out, o);
      plus = true;
    } else if (
      c !== 32 && c !== 9 && c !== 45 && c !== 46 && c !== 47 &&
      c !== 40 && c !== 41
    ) {
      return invalid(out, o);
    }
  }
  if (nd === 0) return invalid(out, o);
  // Step 3: the international prefix, first case that fits.
  let start = 0;
  if (!plus) {
    if (d[0] === 0 && d[1] === 0) {
      start = 2;
    } else if (d[0] === 0 && d[1] === 1 && d[2] === 1) {
      start = 3;
    } else if (d[0] === 0) {
      return invalid(out, o);
    } else if (nd === 10 && d[0] >= 2) {
      out[o++] = 43;
      out[o++] = 49;
      for (let i = 0; i < 10; i++) out[o++] = 48 + d[i];
      out[o++] = 10;
      return o;
    }
  }
  // Step 4: the calling code (no code in the table begins with another).
  const rest = nd - start;
  let codeLen = 0;
  let info = 0;
  if (rest >= 1 && d[start] === 1) {
    codeLen = 1;
    info = INFO[1];
  } else if (rest >= 2) {
    info = INFO[100 + d[start] * 10 + d[start + 1]];
    if (info !== 0) {
      codeLen = 2;
    } else if (rest >= 3) {
      info = INFO[1000 + d[start] * 100 + d[start + 1] * 10 + d[start + 2]];
      if (info !== 0) codeLen = 3;
    }
  }
  if (codeLen === 0) return invalid(out, o);
  // Step 5: drop one trunk 0 where the table gives one.
  let nat = start + codeLen;
  if ((info & 2) !== 0 && nat < nd && d[nat] === 0) nat++;
  // Step 6: national length and first digit.
  const natLen = nd - nat;
  if (natLen > 11 || ((info >> 2) & (1 << natLen)) === 0) {
    return invalid(out, o);
  }
  if (codeLen === 1) {
    if (d[nat] < 2) return invalid(out, o);
  } else if ((info & 1) === 0 && d[nat] === 0) {
    return invalid(out, o);
  }
  // Step 7: + calling code national number (trunk 0 skipped if dropped).
  out[o++] = 43;
  for (let i = start; i < start + codeLen; i++) out[o++] = 48 + d[i];
  for (let i = nat; i < nd; i++) out[o++] = 48 + d[i];
  out[o++] = 10;
  return o;
}

function matches(input, t, e, word) {
  if (t + word.length > e) return false;
  for (let i = 0; i < word.length; i++) {
    const want = word.charCodeAt(i);
    const got = want === 46 ? input[t + i] : input[t + i] | 32;
    if (got !== want) return false;
  }
  return true;
}

function invalid(out, o) {
  for (let i = 0; i < 8; i++) out[o++] = INVALID[i];
  return o;
}

let inputFile;
try {
  inputFile = readdirSync("/input").filter((f) => !f.startsWith("."))[0];
} catch {
  inputFile = undefined;
}
if (inputFile) {
  const answer = solve(readFileSync("/input/" + inputFile));
  mkdirSync("/output", { recursive: true });
  const dot = inputFile.lastIndexOf(".");
  const name = (dot > 0 ? inputFile.slice(0, dot) : inputFile) + ".out";
  writeFileSync("/output/" + name, answer);
} else {
  process.stdout.write(solve(readFileSync(0)));
}
