# passgen — password generator (Python CLI)

[![Python](https://img.shields.io/badge/python-3.10%2B-blue)](https://www.python.org/)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

One run, one or a few passwords. Five modes: a regular random password, three
“easy” syllable modes you can dictate over the phone and still remember, and a
dictionary passphrase that is easiest of all to memorise.

The `cv` mode grew out of the original
[passgen.exe](https://github.com/realstealer/passgen): chunks instead of one long
run of pairs, and the number of chunks grows with the length. Addresses, masks
and the whole reconstruction of the original are documented in the
`passgen_cli.py` docstring.

Requirements: Python 3.10+ and the standard library — nothing else.

**Docs:** [Русский](README.ru.md) · [中文](README.zh.md)

## Quick start

```bash
python passgen_cli.py                          # easy password, 15 characters
python passgen_cli.py -m ru -l 16 -n 5         # five Russian-syllable passwords
python passgen_cli.py -m zh -l 16 -n 5         # five pinyin-syllable passwords
python passgen_cli.py -m random -l 20 -n 3     # three random passwords
python passgen_cli.py -m random --no-symbols --no-similar -l 12
python passgen_cli.py -c "abc123" -l 10        # fully custom character set
python passgen_cli.py -m words -w 6            # six-word passphrase
python passgen_cli.py -b 80 -m ru              # length fitted to reach 80 bits
python passgen_cli.py -s 42 --bits             # reproducible + strength in bits
```

```
$ python passgen_cli.py -m ru -n 3
DeMuhyavyaS&835
XesyZoqulod_127
SefityDijyU@207
```

## Modes

| Mode | Output | Use for |
|---|---|---|
| `cv` (default) | chunks of 3–7 consonant+vowel letters joined by `-`, `.` or `_`, each chunk capitalised, then one symbol and three digits: `Cyjeco_Munodoc^997`; at 18 characters that is 6+7, and past that more chunks appear instead of longer ones | a long password you can still pronounce |
| `ru` | Russian speech syllables in Latin letters: «ка-ро-ве» → `karove`, «ча-ша» → `cawa`; symbol and three digits at the end | typing by hand |
| `zh` | pinyin syllables: «чжун-го» → `zhongguo`; symbol and three digits at the end | typing by hand |
| `words` | six dictionary words by default (`-w`), hyphen-separated, first word and a random part of the rest capitalised, symbol and three digits at the end: `Slate-Dude-Clock-Bask-Tray-Wheat?928` | passphrases you type yourself |
| `random` | N independent random characters, at least one from every enabled group | password managers, keys |

## Options

| Flag | Meaning |
|---|---|
| `-m, --mode <cv\|ru\|zh\|words\|random>` | generation mode, default `cv` |
| `-l, --length <N>` | password length, default `15` |
| `-n, --count <K>` | how many passwords to print, default `1` |
| `-w, --words <N>` | words in a passphrase, default `6` (`words` only) |
| `-b, --min-bits <B>` | fit the length (or word count) to reach at least `B` bits |
| `-c, --charset <CHARS>` | custom character set; overrides the group flags |
| `--lower` / `--no-lower` | lowercase `a-z`, default on |
| `--upper` / `--no-upper` | uppercase `A-Z`, default on |
| `--digits` / `--no-digits` | digits `0-9`, default on |
| `--symbols` / `--no-symbols` | symbols `!@#$…`, default on |
| `--no-similar` | drop look-alikes `0 O 1 l I` (`l` is dropped from syllables too) |
| `--no-repeat` | no repeated characters inside a password (`random` only) |
| `-s, --seed <S>` | PRNG seed for reproducible output |
| `--bits` | print the strength estimate to stderr |
| `--lang <ru\|en\|zh>` | interface language, default from the locale |
| `-h, --help` | full help text in the selected language |
| `-V, --version` | version |

Randomness comes from `random.SystemRandom` (the OS CSPRNG); `--seed` switches
to a deterministic `random.Random`, so the same seed gives the same passwords.

## How the “easy” modes work

1. The character set is split into classes: vowels `AEIOUYaeiouy`, consonants,
   digits, everything else.
2. `cv` splits the letters into chunks of 3–7 (6+7 at 18 characters, 6+6+6 at
   24, five chunks at 40), alternates consonant and vowel inside a chunk, joins
   the chunks with one of `-._`, capitalises each chunk, then appends one symbol
   and three digits. `ru` and `zh` draw syllables from the language tables
   instead.
3. In `cv` the layout itself places the capitals — one per chunk, no random
   ones. In `ru`, `zh` and `words` the password is lowercased, then capital
   letters are placed: the first character, one or two random letters on odd
   positions starting from the third, plus a random 0…N more beyond 16
   characters, where N = (length − 16) / 4 — at 16 characters that gives 2–3
   capitals, at 24 anywhere from 2 to 5. The word mode applies the same rule on
   word boundaries and never inside a word.
4. `-b/--min-bits` inverts the strength estimate: the smallest length (or word
   count) that reaches the target is found and used, and an explicit `-l` is
   ignored on that path.

Transliteration uses exactly one Latin letter per consonant, so no digraphs
ever appear: б b, в v, г g, д d, ж j, з z, к k, л l, м m, н n, п p, р r, с s,
т t, ф f, х h, ц q, ч c, ш w, щ x; vowels а a, е e, и i, о o, у u, ы y, ю yu,
я ya.

## Exit codes

| Code | Meaning |
|---|---|
| `0` | success |
| `2` | bad arguments — e.g. an easy password shorter than 6 characters, or a set without consonants, vowels or digits |

## Links

- Rust version (static binaries): branch [`clir`](https://github.com/tutkis/passgen_next/tree/clir)
- Web version (offline PWA): branch [`main`](https://github.com/tutkis/passgen_next) · [live](https://tutkis.github.io/passgen_next/)
- Wiki: [tutkis/passgen_next/wiki](https://github.com/tutkis/passgen_next/wiki)
- Original idea: [realstealer/passgen](https://github.com/realstealer/passgen)

## License

[MIT](LICENSE) © 2026 Tutkis
