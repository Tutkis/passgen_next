# passgen — password generator (web / PWA)

[![Pages](https://img.shields.io/badge/live-tutkis.github.io%2Fpassgen_next-4f46e5)](https://tutkis.github.io/passgen_next/)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

A password generator that lives in the browser: works offline, installs as an
app, sends nothing anywhere. No accounts, no analytics, no network requests —
all randomness comes from `crypto.getRandomValues`.

**Docs:** [Русский](README.ru.md) · [中文](README.zh.md) ·
[Wiki](https://github.com/tutkis/passgen_next/wiki)

## Features

- **Random passwords** — up to 128 characters, character groups as checkboxes:
  lowercase, uppercase, digits, symbols, plus a custom set. At least one
  character from every enabled group is guaranteed.
- **Easy-to-remember passwords** — syllables you can dictate over the phone:
  - *consonant + vowel* — the original `passgen.exe` algorithm: pairs, one
    symbol, three digits; the first character and 1–2 letters on odd positions
    are uppercase;
  - *Russian syllables in Latin letters* — «ка-ро-ве» → `karove`, «ча-ша» →
    `cawa` (one Latin letter per consonant: ч→c, ш→w, щ→x, ж→j, х→h, ц→q);
  - *pinyin syllables* — «чжун-го» → `zhongguo`;
  - *word passphrase* — six dictionary words joined with `-`, a symbol and
    three digits at the end: `Slate-Dude-Clock-Bask-Tray-Wheat?928`
    (EFF short list for `en`, the 1024 most frequent Russian words in the same
    Latin spelling for `ru`).
- No look-alikes (`0 O 1 l I`), no repeats, custom character set.
- Strength estimate in bits — counted per mode, by tokens rather than letters —
  and a **min bits** field: give the target and the length or word count is
  fitted to reach it. Length presets, one-click copy.
- **Password check**: paste any password and get its strength in bits plus what
  it is good for — ranked against the same 60 / 75 / 90 thresholds, with
  dictionary words, repeats, sequences and known-password lists taken into
  account. Runs entirely in the browser.
- Install to the home screen straight from the header icon, offline via service
  worker, settings kept in `localStorage`.
- Three interface languages (ru / en / zh) and light / dark themes.

## Install as an app

Open [tutkis.github.io/passgen_next](https://tutkis.github.io/passgen_next/) and
use the browser's “Install app” / “Add to Home Screen”. After the first visit
the service worker serves the whole thing from cache, so it keeps working with
the network switched off.

## Command-line versions

Same generation logic outside the browser:

| Branch | Language | What you get |
|---|---|---|
| [`clip`](https://github.com/tutkis/passgen_next/tree/clip) | Python 3 | single script, no dependencies |
| [`clir`](https://github.com/tutkis/passgen_next/tree/clir) | Rust | static binaries for Windows and Linux, [Releases](https://github.com/tutkis/passgen_next/releases) |

## How the syllable modes work

1. The character set is split into classes: vowels `AEIOUYaeiouy`, consonants,
   digits, everything else.
2. Pairs of consonant+vowel (`cv`) or language syllables (`ru`, `zh`) are drawn.
3. A symbol and three digits are appended — they carry the strength while the
   body still reads like a word.
4. Capitals: the first character, one or two random letters on odd positions
   from the third, plus a random number of extra capitals beyond 16 characters —
   never more than one per four extra characters (16 chars → 2–3 capitals,
   24 chars → 2–5).
5. The word mode picks words instead of syllables and capitalises word starts
   only, so the phrase stays easy to read and type.

## Links

- Live app: [tutkis.github.io/passgen_next](https://tutkis.github.io/passgen_next/)
- Wiki: [github.com/tutkis/passgen_next/wiki](https://github.com/tutkis/passgen_next/wiki)
- Python CLI: branch [`clip`](https://github.com/tutkis/passgen_next/tree/clip)
- Rust CLI: branch [`clir`](https://github.com/tutkis/passgen_next/tree/clir)
- Original idea: [realstealer/passgen](https://github.com/realstealer/passgen)

## License

[MIT](LICENSE) © 2026 Tutkis
