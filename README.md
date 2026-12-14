# makefun-word-frequency

[![make.fun · u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636.svg)](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)
[![rank](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/hassh353/makefun-word-frequency/rank.svg)](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)
[![reward](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/hassh353/makefun-word-frequency/reward.svg)](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)

Entry for the make.fun bounty **Fastest Top-10 Word Frequency Sprint in
Node**. The program reads the single `/input/<id>.in` file (ASCII,
lowercase `a-z` words separated by whitespace), counts word
frequencies, and writes the 10 most frequent words to
`/output/<id>.out`, one `<word> <count>` per line, ordered by count
descending and then word lexicographically ascending. Ties at the
10th place go to the lexicographically earlier word; with fewer than
10 distinct words, all of them are written.

## Run it

```sh
node main.ts
```

`main.ts` is plain JavaScript (Node 22 runs it directly) and uses only
the standard library (`fs`, `path`). It discovers the `.in` file in
`/input`, creates `/output` if needed, and writes the matching `.out`
file there.

## Approach

Speed is the objective, so the hot path avoids string allocation:

- The input is read once as a `Buffer` and scanned byte by byte. A
  word is a maximal run of bytes in `[a-z]`; every other byte (space,
  tab, LF, CR, runs of them, leading/trailing) is a separator.
- While scanning a word, its FNV-1a hash is accumulated. Words are
  counted in a custom open-addressing hash table whose slots store
  `(offset, length, count, hash)` into the input buffer, so repeat
  occurrences never allocate a string — a slot matches on hash +
  length + byte equality. This also makes words like `constructor`
  trivially safe, keeps counts in an `Int32Array` (counts above
  131074 are fine), and handles 3000-letter words with no special
  case.
- Slot indices use Fibonacci hashing (top bits of `hash * 2654435761`).
  Low bits of the raw hash cluster badly on near-sequential
  vocabularies and degrade probing toward quadratic; the
  multiplicative mix spreads those words evenly. The table starts at
  a power of two near `input_size / 32` slots (clamped to
  1024..262144) and doubles past a 0.7 load factor.
- Instead of sorting every distinct word, a running top 10 is kept:
  entries below the current 10th count are skipped untouched, ties at
  the boundary are resolved by lexicographic byte comparison, and
  strings are materialized only for the at most 10 output lines.

Locally this runs a synthetic 4 MB skewed input in roughly 90 ms of
work (about 220 ms end-to-end including Node startup on a throttled
shared CPU) and a pathological 4 MB all-unique input (639k distinct
words) in about 300 ms end-to-end — well inside the 1.5 s cap. See
`TEST_RESULTS.md` for the full measurements.
