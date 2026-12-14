// Fastest Top-10 Word Frequency Sprint in Node
//
// Reads the single /input/<id>.in file, counts lowercase a-z words
// separated by whitespace, and writes the 10 most frequent words to
// /output/<id>.out as "<word> <count>" lines, ordered by count
// descending and then word lexicographically ascending.
//
// Approach: read the whole input once as a Buffer and scan it byte by
// byte. A word is a maximal run of bytes in [a-z]; every other byte
// (space, tab, LF, CR, ...) is a separator. While scanning a word we
// accumulate its FNV-1a hash, then count it in a custom open-addressing
// hash table whose slots store (offset, length, count, hash) into the
// input buffer. Repeat occurrences therefore never allocate a string:
// a slot matches when hash and length agree and the bytes compare
// equal. That keeps words like "constructor" safe (no object keys are
// involved at all), counts live in an Int32Array (counts above 131074
// are fine), and words thousands of letters long need no special case.
//
// The slot index uses Fibonacci hashing (top bits of hash * 2^32/phi).
// Using the low bits of the raw hash instead clusters badly on
// near-sequential vocabularies and can degrade probing to quadratic;
// the multiplicative mix spreads those words across the table. The
// table starts near input_size/32 slots (clamped) and doubles whenever
// the load factor passes 0.7.
//
// Finally we keep only the running top 10 instead of sorting every
// distinct word: entries below the current 10th count are skipped
// without touching their bytes, ties at the boundary are resolved by
// lexicographic byte comparison, and strings are materialized only
// for the (at most) 10 output lines.

const fs = require("fs");
const path = require("path");

function main() {
  const inputDir = "/input";
  const outputDir = "/output";

  const entries = fs.readdirSync(inputDir);
  let inputName = null;
  for (let i = 0; i < entries.length; i++) {
    if (entries[i].endsWith(".in")) {
      inputName = entries[i];
      break;
    }
  }
  if (inputName === null) {
    throw new Error("no .in file found in /input");
  }
  const id = inputName.slice(0, -3);

  const buf = fs.readFileSync(path.join(inputDir, inputName));
  const n = buf.length;

  // Hash table sizing: a power of two near n/32 slots, clamped so tiny
  // inputs stay tiny and huge ones do not over-allocate up front.
  let cap = 1024;
  while (cap < 262144 && cap * 32 < n) cap *= 2;
  let mask = cap - 1;
  let shift = 32 - Math.log2(cap);
  let growAt = (cap * 0.7) | 0;
  let used = 0;
  let offs = new Int32Array(cap).fill(-1);
  let lens = new Int32Array(cap);
  let cnts = new Int32Array(cap);
  let hashes = new Int32Array(cap);

  let start = -1;
  let h = 0;
  // i runs one past the end with a sentinel separator byte, so a word
  // at the very end of the file is flushed like any other.
  for (let i = 0; i <= n; i++) {
    const c = i < n ? buf[i] : 32;
    if (c >= 97 && c <= 122) {
      if (start < 0) {
        start = i;
        h = 2166136261 | 0; // FNV offset basis
      }
      h = Math.imul(h ^ c, 16777619); // FNV prime
    } else if (start >= 0) {
      const len = i - start;
      let idx = Math.imul(h, 2654435761) >>> shift;
      for (;;) {
        const o = offs[idx];
        if (o < 0) {
          offs[idx] = start;
          lens[idx] = len;
          cnts[idx] = 1;
          hashes[idx] = h;
          if (++used > growAt) {
            const oldOffs = offs;
            const oldLens = lens;
            const oldCnts = cnts;
            const oldHashes = hashes;
            cap *= 2;
            mask = cap - 1;
            shift--;
            growAt = (cap * 0.7) | 0;
            offs = new Int32Array(cap).fill(-1);
            lens = new Int32Array(cap);
            cnts = new Int32Array(cap);
            hashes = new Int32Array(cap);
            for (let k = 0; k < oldOffs.length; k++) {
              if (oldOffs[k] < 0) continue;
              let j = Math.imul(oldHashes[k], 2654435761) >>> shift;
              while (offs[j] >= 0) j = (j + 1) & mask;
              offs[j] = oldOffs[k];
              lens[j] = oldLens[k];
              cnts[j] = oldCnts[k];
              hashes[j] = oldHashes[k];
            }
          }
          break;
        }
        if (hashes[idx] === h && lens[idx] === len) {
          let same = true;
          for (let j = 0; j < len; j++) {
            if (buf[o + j] !== buf[start + j]) {
              same = false;
              break;
            }
          }
          if (same) {
            cnts[idx]++;
            break;
          }
        }
        idx = (idx + 1) & mask;
      }
      start = -1;
    }
  }

  // Lexicographic comparison of two words inside the buffer.
  function cmpWord(o1, l1, o2, l2) {
    const m = l1 < l2 ? l1 : l2;
    for (let j = 0; j < m; j++) {
      const d = buf[o1 + j] - buf[o2 + j];
      if (d !== 0) return d;
    }
    return l1 - l2;
  }

  // Running top 10, kept sorted by count desc, then word asc.
  const topOff = [];
  const topLen = [];
  const topCnt = [];
  for (let i = 0; i < cap; i++) {
    const o = offs[i];
    if (o < 0) continue;
    const cnt = cnts[i];
    const len = lens[i];
    if (topCnt.length === 10) {
      if (cnt < topCnt[9]) continue;
      if (cnt === topCnt[9] && cmpWord(o, len, topOff[9], topLen[9]) > 0) {
        continue;
      }
    }
    let pos = topCnt.length;
    while (
      pos > 0 &&
      (topCnt[pos - 1] < cnt ||
        (topCnt[pos - 1] === cnt &&
          cmpWord(topOff[pos - 1], topLen[pos - 1], o, len) > 0))
    ) {
      pos--;
    }
    topOff.splice(pos, 0, o);
    topLen.splice(pos, 0, len);
    topCnt.splice(pos, 0, cnt);
    if (topOff.length > 10) {
      topOff.length = 10;
      topLen.length = 10;
      topCnt.length = 10;
    }
  }

  let out = "";
  for (let i = 0; i < topOff.length; i++) {
    out += buf.toString("ascii", topOff[i], topOff[i] + topLen[i]);
    out += " " + topCnt[i] + "\n";
  }

  fs.mkdirSync(outputDir, { recursive: true });
  fs.writeFileSync(path.join(outputDir, id + ".out"), out);
}

main();
