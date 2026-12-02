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
    symbol, three digits, characters 1 and 7 uppercase;
  - *Russian syllables in Latin letters* — «ка-ро-ве» → `karove`, «ча-ша» →
    `cawa` (one Latin letter per consonant: ч→c, ш→w, щ→x, ж→j, х→h, ц→q);
  - *pinyin syllables* — «чжун-го» → `zhongguo`.
- No look-alikes (`0 O 1 l I`), no repeats, custom character set.
- Strength estimate in bits, length presets, one-click copy.
- Install to the home screen, offline via service worker, settings kept in
  `localStorage`.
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

## Why three branches

One repository, three implementations that must stay in sync.

**For separate branches:**

- Each branch holds only its own stack: no shared `package.json`, no mixed
  build tooling, `main` stays a pure static site that GitHub Pages can serve
  as-is.
- The Pages deployment, the Rust release workflow and the Python script never
  trigger each other — a docs tweak on `main` cannot break a release build.
- Cloning is cheap and focused, and each branch's README describes exactly that
  artifact.

**Against (single branch with subdirectories):**

- One checkout gives all three implementations, one commit updates the shared
  algorithm in one place, and the diff of a cross-cutting change is visible
  together.
- No risk of the branches drifting apart (they already differ in transliteration
  tables and error strings, which has to be kept aligned by hand).
- Issue and PR links point at one tree instead of three; tags could mark
  releases for all variants at once.

**Decision:** keep three branches while the implementations are young and each
one owns its toolchain; move to one tree with `web/`, `python/`, `rust/` once a
shared algorithm module and a single release pipeline are worth the setup cost.

## Links

- Live app: [tutkis.github.io/passgen_next](https://tutkis.github.io/passgen_next/)
- Wiki: [github.com/tutkis/passgen_next/wiki](https://github.com/tutkis/passgen_next/wiki)
- Python CLI: branch [`clip`](https://github.com/tutkis/passgen_next/tree/clip)
- Rust CLI: branch [`clir`](https://github.com/tutkis/passgen_next/tree/clir)
- Original idea: [realstealer/passgen](https://github.com/realstealer/passgen)

## License

[MIT](LICENSE) © 2026 Tutkis
