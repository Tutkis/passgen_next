# passgen — password generator (Rust CLI)

[![Release](https://img.shields.io/github/v/release/tutkis/passgen_next?label=release)](https://github.com/tutkis/passgen_next/releases)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

One static binary, no dependencies, no network. Five modes: a regular random
password, three “easy” syllable modes you can dictate over the phone, and a
passphrase built from dictionary words.

Same logic as the Python version (branch [`clip`](https://github.com/tutkis/passgen_next/tree/clip))
and the web version (branch [`main`](https://github.com/tutkis/passgen_next)).

**Docs:** [Русский](README.ru.md) · [中文](README.zh.md)

## Install

Prebuilt binaries are on the [Releases](https://github.com/tutkis/passgen_next/releases) page:

| File | Platform |
|---|---|
| `passgen-windows-x86.exe` | Windows, 32-bit (x86) |
| `passgen-windows-x64.exe` | Windows, 64-bit |
| `passgen-linux-x86` | Linux, 32-bit (static musl) |
| `passgen-linux-x64` | Linux, 64-bit (static musl) |

```bash
# Linux
curl -L -o passgen https://github.com/tutkis/passgen_next/releases/latest/download/passgen-linux-x64
chmod +x passgen && sudo mv passgen /usr/local/bin/

# Windows (PowerShell)
Invoke-WebRequest -Uri https://github.com/tutkis/passgen_next/releases/latest/download/passgen-windows-x86.exe -OutFile passgen.exe
```

Every release ships `SHA256SUMS.txt`:

```bash
sha256sum -c SHA256SUMS.txt --ignore-missing
```

From source: `cargo build --release` (Rust 1.70+). No crates are pulled, so the
build works offline; the release profile uses `opt-level="z"`, LTO, `strip` and
`panic="abort"`.

## Quick start

```bash
passgen                          # easy password, 18 characters
passgen -m ru -l 16 -n 5         # five Russian-syllable passwords
passgen -m zh -l 16 -n 5         # five pinyin-syllable passwords
passgen -m random -l 20 -n 3     # three random passwords
passgen -m words -w 6            # six-word passphrase
passgen -b 80 -m ru              # length fitted to 80 bits or more
passgen -m random --no-symbols --no-similar -l 12
passgen -c "abc123" -l 10        # fully custom character set
passgen -s 42 --bits             # reproducible + strength estimate
```

```
$ passgen -m zh -n 3
TakunyIngyo|953
QuExiongseN@508
GunniesaIbu(073

$ passgen -m words -w 6
Chop-Fresh-Sheet-Dart-Kite-Grave+010
Duo-Trait-Rally-Stuff-Sleet-Dug%258
Slate-Dude-Clock-Bask-Tray-Wheat?928
```

## Modes

| Mode | Output | Use for |
|---|---|---|
| `cv` (default) | chunks of 3–7 consonant+vowel letters joined by `-`, `.` or `_`, each chunk capitalised, then one symbol and three digits: `Cuj.Caso:353`; at 18 characters that is 6+7, and past that more chunks appear instead of longer ones | a long password you can still pronounce |
| `ru` | Russian speech syllables in Latin letters: «ка-ро-ве» → `karove`, «ча-ша» → `cawa`; symbol and three digits at the end | typing by hand |
| `zh` | pinyin syllables: «чжун-го» → `zhongguo`; symbol and three digits at the end | typing by hand |
| `words` | 6 dictionary words by default, hyphen-separated, the first word and a random part of the rest capitalised, symbol + three digits at the end: `Slate-Dude-Clock-Bask-Tray-Wheat?928` | passphrases you type yourself | 
| `random` | N independent random characters, at least one from every enabled group | password managers, keys |

## Options

| Flag | Meaning |
|---|---|
| `-m, --mode <cv\|ru\|zh\|random\|words>` | generation mode, default `cv` |
| `-l, --length <N>` | password length, default `18` |
| `-n, --count <K>` | how many passwords to print, default `1` |
| `-w, --words <N>` | words in `words` mode, default `6` |
| `-b, --min-bits <B>` | keep strength at `B` bits or more: the length (or the word count) is fitted to the result, and the estimate is printed; `-l` is ignored |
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

Randomness comes from the OS: `BCryptGenRandom` on Windows, `/dev/urandom`
elsewhere, with rejection sampling so there is no modulo bias. `--seed`
switches to a deterministic SplitMix64, so the same seed gives the same output.

## How the “easy” modes work

1. The character set is split into classes: vowels `AEIOUYaeiouy`, consonants,
   digits, everything else.
2. `cv` splits the letters into chunks of 3–7 (6+7 at 18 characters, 6+6+6 at
   24, five chunks at 40), alternates consonant and vowel inside a chunk, joins
   the chunks with one of `-._`, capitalises each chunk, then appends one symbol
   and three digits. `ru` and `zh` build syllables from the language tables
   instead.
3. In `cv` the layout itself places the capitals — one per chunk, no random
   ones. In `ru`, `zh` and `words` the password is lowercased, then capitals are
   placed: the first character plus one or two random letters on odd positions
   starting from the third. Beyond 16 characters the count grows by a random
   0…N, where
   N = (length − 16) / 4 — never more than one extra capital per four extra
   characters, and the positions are drawn at random among the allowed ones.

4. `words` mode does the same on word boundaries: the first word starts with a
   capital, one or two more words join it at random, and beyond 16 characters the
   count grows by a random 0…N word starts (N = (length − 16) / 4). The middle of a word is never
   touched, so the phrase stays readable and easy to type. Words never repeat
   inside one passphrase.

### Strength per mode

| Mode | Bits at the default size | Source |
|---|---|---|
| `random` | ~92 at 16 characters | 54-character alphabet |
| `words` | ~73 for 6 words (10,3 bits per word) | 1295 English / 1024 Russian words |
| `ru` syllables | ~54 at 16 characters | 160 syllables |
| `zh` syllables | ~47 at 16 characters | 404 pinyin syllables |
| `cv` | ~55 at 16 characters, 61 at 18 | 20 × 6 letters, 3 separators |

`-b/--min-bits` converts a target into the smallest length (or word count) that
reaches it using these formulas — `passgen -b 90 -m words` gives 8 words.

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

- Python version: branch [`clip`](https://github.com/tutkis/passgen_next/tree/clip)
- Web version (offline PWA): branch [`main`](https://github.com/tutkis/passgen_next) · [live](https://tutkis.github.io/passgen_next/)
- Wiki: [tutkis/passgen_next/wiki](https://github.com/tutkis/passgen_next/wiki)
- Original idea: [realstealer/passgen](https://github.com/realstealer/passgen)

## License

[MIT](LICENSE) © 2026 Tutkis
