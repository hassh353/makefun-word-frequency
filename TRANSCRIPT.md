# Transcript

Honest summary of how this entry was built and tested in the agent
session. All code and text were written by the agent in-session.

## Brief recap

`main.ts` at the repo root, run as `node main.ts` (Node 22, plain
JavaScript allowed, stdlib only). Read the single `/input/<id>.in`
(ASCII, lowercase `a-z` words separated by space/tab/LF/CR, possibly
in runs and at the edges), write `/output/<id>.out` with the 10 most
frequent words as `<word> <count>` lines, count descending then word
lexicographically ascending; ties at the 10th place take the
lexicographically earlier word; fewer than 10 distinct words writes
them all. Words may be 3000 letters, counts may exceed 131074, and
`constructor` may appear. Hidden tests are 0.8–4 MB with a 1.5 s cap;
fastest CPU wins.

## Version 1: correctness first

- Read the kit examples (`ex1-brief`, `ex2-edges`, `ex3-few`,
  `p1-practice`) and their reference outputs.
- Wrote a straightforward implementation: read the input as a
  `Buffer`, scan bytes, slice each word out with
  `buf.toString("ascii", start, i)`, count in a `Map` (safe for
  `constructor`), sort all entries, take 10.
- Tested by simulating `/input/<id>.in` and `/output/<id>.out`
  locally: all four kit cases matched their references exactly.
- Generated a synthetic ~4 MB skewed input (470,121 words, 4,885
  distinct, Zipf-like weights, mixed separators) with an independent
  Python `Counter` reference: output matched, ~490 ms end-to-end
  including ~130 ms of Node startup on this throttled shared CPU.

## Benchmarking alternatives

Before optimizing, several counting strategies were benchmarked
in-process on the 4 MB file (10 iterations each, same output):

- Map + `buf.toString` slice per word (v1): ~205 ms/iter
- `split(/[^a-z]+/)` + Map: ~153 ms/iter
- `match(/[a-z]+/g)` + Map: ~156 ms/iter
- Decoded-string slice scan + Map: ~114 ms/iter
- `split` + null-prototype object: ~152 ms/iter
- Custom open-addressing hash table over bytes: ~44 ms/iter

The hash table won by ~4.6x over v1 because repeat occurrences never
allocate a string.

## A clustering trap, found and fixed

A stress test with a pathological vocabulary — 639,322 distinct
near-sequential words (`qa`, `qb`, ..., base-26 counter with a `q`
prefix) in 4 MB — exposed a serious flaw in the first hash-table
draft: indexing slots by the low bits of the word hash clustered
those words together and probing degraded toward quadratic
(~16 s/iter). Adding a multiplicative Fibonacci finalizer (top bits
of `hash * 2654435761`) spread them evenly and brought that case to
~112–118 ms/iter, while also being slightly faster on the skewed and
practice inputs than an xor-shift finalizer. FNV-1a beat djb2-style
hashes in the same comparison.

## Version 2: the revision

`main.ts` was then edited to the final design:

- Byte scan with incremental FNV-1a hashing per word.
- Open-addressing table of `(offset, length, count, hash)` typed
  arrays; capacity a power of two near `size/32` (clamped
  1024..262144), doubling past 0.7 load factor; Fibonacci slot index.
- Running top-10 selection instead of a full sort; lexicographic
  tie-breaking by byte comparison; strings materialized only for
  output lines.
- Sentinel separator past the end of the buffer so a final word with
  no trailing whitespace is flushed.

## Testing after the revision

- All four kit examples still match their references exactly.
- Synthetic 4 MB skewed file: matches the Python reference,
  196–252 ms end-to-end over 5 runs (vs ~490 ms for v1).
- Synthetic 4 MB all-unique file (639,322 distinct): matches the
  expected lexicographically-first 10, 284–327 ms end-to-end.
- Edge cases, each checked against an independent Python `Counter`
  reference: `constructor`/`prototype`-like words, a 4-way tie
  exactly at the 10th place, fewer than 10 distinct words with
  whitespace runs everywhere and no trailing separator, a single
  word with no separator, whitespace-only input (empty output),
  3000-letter words with prefix relations, counts of 200000 / 150000
  / 131075, and 13 words all tied at count 1.

Full numbers are in `TEST_RESULTS.md`. No GitHub repo was created and
nothing was submitted as part of building this project folder.
