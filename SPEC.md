# Algorithm specification

The project ships the same generator three times — the web app on `main`, the
Python CLI on `clip` and the Rust CLI on `clir`. This file is the contract they
all follow; when a rule changes, it changes here first and then in every branch.

## Modes

| Mode | Body | Tail | CLI flag |
|---|---|---|---|
| `random` | `length` independent draws from the character set | — | `-m random` |
| `cv` | chunks of 3–7 consonant+vowel letters joined by one of `-` `.` `_`; the chunk count grows with length, a quarter of the rows take one chunk more | one symbol + three digits | `-m cv` |
| `ru` | Russian syllables in Latin letters (`ka-ro-ve` → `karove`) | one symbol + three digits | `-m ru` |
| `zh` | pinyin syllables without tones | one symbol + three digits | `-m zh` |
| `words` | dictionary words joined with `-` | one symbol + three digits | `-m words -w N` |

Minimum length for the syllable modes is 6, for `random` it is 4. The word
phrase needs at least two words.

## Character set

1. A custom set replaces the built-in groups. Duplicates are dropped
   (`aaaab` is the alphabet `{a, b}`), so entropy is counted over two symbols.
2. `noSimilar` removes `0 O 1 l I` from the set, from the custom set as well.
3. In the syllable modes `noSimilar` drops every syllable containing `l`
   (`ru` keeps 152 of 160, pinyin loses the `l…` syllables).
4. The random mode guarantees at least one character from every enabled group
   when there are enough positions; the custom set is used as is.

## Capitals

- `cv` mode: only the first letter of each chunk is capitalised. The capital
  marks the boundary the same way the separator does and never turns into a
  random typo; the chunk letters stay lowercase.
- `ru` and `zh` modes: lowercase body, then the first character and one or two
  random letters on odd positions starting from the third are uppercased; beyond
  16 characters a random number of extra capitals is added — never more than one
  per four extra characters (16 chars → 2–3 capitals, 24 → 2–5).
- Word mode: only word starts are capitalised, the first word always, the rest
  at random, so the phrase stays readable.

## Syllables

Syllables are drawn uniformly from those that fit into the remaining budget.
The budget is never padded by cutting a syllable: a one-character remainder is
filled with a single vowel, so `ru` passwords never end a body with a lone
consonant that is not in the table.

## Strength estimate

Bits are counted per token, not per character, over the same distribution the
generator draws from:

| Mode | Entropy |
|---|---|
| `random` | `log2` of the number of strings of that length where each enabled group appears at least once (inclusion–exclusion); with `noRepeat` — falling factorial over the unique alphabet |
| `cv` | per chunk `floor(size / 2) × log2(consonants × vowels)` + one consonant for an odd size, plus `log2(3)` per separator, the symbol and `3 × log2(digits)`; letter pools are counted in one case only — capitals are fixed by position and add no entropy |
| `ru`, `zh` | `(budget / average syllable length) × log2(pool)` + one vowel if the remainder is one character + tail |
| `words` | arrangements of `N` words out of the pool (repeats allowed only when `N` exceeds the pool) + tail |

Repeated characters, look-alike filtering and the syllable pool size all enter
the formula, so a narrower set or a shorter pool lowers the estimate.

## Fitting to a target

`min bits` (CLI: `-b/--min-bits`) turns the estimate around: the length or the
word count is chosen as the smallest value that reaches the target.

- Length is capped at 128 characters in the web app and 1024 in the CLIs.
- Word count is capped at 12 everywhere.
- When the target is out of reach the tool says so — the interface marks the
  result "the most these settings allow", the CLIs print a warning — instead of
  claiming success.

## Thresholds

The 60 / 75 / 90 bit marks are this project's own model, not a standard:
60 — online account with throttled attempts, 75 — mail and banking, 90 — if the
password hash may leak and be attacked offline. NIST SP 800-63B-4 does not set
entropy thresholds; it requires a 15-character minimum for single-factor
passwords and forbids composition rules.

## Password check (web app)

The checker is a browser-side heuristic, not a breach-database lookup: it tries
to split the password into dictionary words (EFF short list for `en`, the 1024
most frequent Russian words for `ru`), prices pronounceable runs at ~3.5 bits
per character, counts digits and symbols by class, subtracts repeats and
character sequences and caps known passwords at 12 bits. The interface states
that the result is approximate.

## Network

Nothing about the password leaves the device: generation, the estimate and the
check are local. The only traffic is the app fetching and updating its own files
through the service worker.

## Conformance checks

Both CLIs and the web app carry tests for the rules above:

- length is exact, no repeats when `noRepeat` is on, every enabled group appears;
- duplicates are dropped from a custom set and `noSimilar` applies to it;
- `ru` syllables never end the body with a cut syllable;
- guaranteed groups cost less than the full alphabet, but by less than a bit;
- `fit` reaches the target and reports honestly when it cannot;
- word phrases keep the first word capitalised and every word comes from the pool.
