# Test Results

All tests were run locally by simulating the judge layout: the input
was placed at `/input/<id>.in`, `node main.ts` was executed, and
`/output/<id>.out` was compared byte-for-byte (`diff`) against the
reference. Timings are end-to-end wall clock including Node startup
(~107–162 ms on this throttled shared CPU, measured with
`node -e ''`), so the program's own work is roughly 130 ms less than
the figures below. Local Node is v24; the judge runs Node 22 and the
code uses only long-stable stdlib and language features.

## Kit examples vs reference

Version 1 (Map + slice + full sort):

| Case | Result | Time |
| --- | --- | --- |
| ex1-brief | PASS | 208 ms |
| ex2-edges | PASS | 178 ms |
| ex3-few | PASS | 144 ms |
| p1-practice (1,367,524 B) | PASS | 259 ms |

Version 2 (hash table + top-10 selection, final):

| Case | Result | Time |
| --- | --- | --- |
| ex1-brief | PASS | 183 ms |
| ex2-edges | PASS | 156 ms |
| ex3-few | PASS | 178 ms |
| p1-practice (1,367,524 B) | PASS | 209 ms |

## Synthetic large files

Skewed 4 MB file generated locally (seeded): 4,000,012 bytes,
470,121 words, 4,885 distinct, Zipf-like frequencies, mixed
separators (space, double space, tab, LF, CRLF). Reference top-10
computed independently with Python `collections.Counter`.

- v1: 424–515 ms end-to-end over 5 runs (median ~492 ms), output PASS.
- v2: 196–252 ms end-to-end over 5 runs (median ~220 ms), output PASS.

All-unique 4 MB file (pathological vocabulary): 639,322 distinct
near-sequential words (`q` + base-26 counter), every count 1, so the
answer is the lexicographically first 10.

- v2: 284–327 ms end-to-end over 3 runs, output PASS.
- Note: an early hash-table draft indexed by the low bits of the
  hash and took ~16 s/iter in-process on this input due to slot
  clustering; the Fibonacci finalizer in the final code fixed it
  (~112–118 ms/iter in-process).

In-process strategy benchmark on the skewed 4 MB file (10 iterations
each, identical output): Map+slice ~205 ms/iter, `split`+Map
~153 ms/iter, `match`+Map ~156 ms/iter, string-slice+Map
~114 ms/iter, `split`+object ~152 ms/iter, final hash table
~44 ms/iter. On the practice file the final counting loop runs
~17–18 ms/iter in-process.

## Edge cases

Each case below was checked against an independent Python `Counter`
reference (sort by count desc, word asc, take 10). All PASS.

| Case | Input sketch | Output |
| --- | --- | --- |
| ctor | `constructor` x7, `prototype` x3, `tostring` x3, `hasownproperty` x2, `valueof` x2 | `constructor 7`, `prototype 3`, `tostring 3`, `hasownproperty 2`, `valueof 2` |
| tie10 | 9 words with counts 20..12, then `mz`/`ma`/`mm`/`mb` all x5 | 9 winners, then `ma 5` (lexicographically first of the tie) |
| few | 3 distinct words, tab/CR/LF runs leading, between, no trailing separator | `alpha 3`, `beta 2`, `gamma 1` |
| single | `lonely` with no separator at all | `lonely 1` |
| empty | whitespace only | empty output file |
| longword | 3000-letter word x3, its 2999-`a`+`b` variant x2, 2999-`a` prefix x2 | 3000-`a` word first with count 3, then prefix before `...b` variant at count 2 |
| bigcount | `zz` x200000, `aa` x150000, `mm` x131075 (1.44 MB) | `zz 200000`, `aa 150000`, `mm 131075` |
| alltied | 13 distinct words, each once | lexicographically first 10, each count 1 |

## Conclusion

Correct on all kit examples, synthetic large files, and edge cases.
Worst observed end-to-end time at 4 MB is ~327 ms including Node
startup on a throttled CPU, comfortably inside the 1.5 s cap; the
counting work itself is roughly 90 ms on a skewed 4 MB input and
~180 ms on the pathological all-unique 4 MB input.
