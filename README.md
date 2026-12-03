# passgen — password generator (web / PWA)

[![Pages](https://img.shields.io/badge/live-tutkis.github.io%2Fpassgen_next-4f46e5)](https://tutkis.github.io/passgen_next/)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

A password generator that lives in the browser: works offline, installs as an
app, never sends a password anywhere. No accounts, no analytics, no backend —
all randomness comes from `crypto.getRandomValues`. The only network traffic is
loading and updating the app's own files.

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

## Install as an app (PWA)

Open [tutkis.github.io/passgen_next](https://tutkis.github.io/passgen_next/) in
any modern browser. Installing only adds an icon and a window without browser
chrome — the generator itself works in an ordinary tab as well.

| Device | Browser | How to install |
|---|---|---|
| Windows | Chrome, Edge, Brave | install icon at the right of the address bar, or menu → *Cast, save and share* → *Install page as app* |
| Windows | Firefox | not supported — use a Chromium browser or a plain tab |
| macOS | Chrome, Edge, Brave | menu → *Cast, save and share* → *Install page as app…* |
| macOS | Safari 17+ | *File* → *Add to Dock* |
| Linux | Chrome, Chromium, Edge, Brave | install icon in the address bar, or menu → *Install passgen* |
| Android | Chrome, Edge, Samsung Internet | menu → *Add to Home screen* → *Install*; the app also offers an **Install app** icon in its own header |
| Android | Firefox | menu → *Add to Home screen* — a shortcut, it opens in the browser |
| iPhone / iPad | Safari | *Share* → *Add to Home Screen* (iOS installs PWAs from Safari only) |
| iPhone / iPad | Chrome, Firefox | not available on iOS — the button just copies the link |

After the first visit the service worker keeps every file in cache: the app opens
with the network switched off, and the window is the same whether you launched it
from the icon or from a tab. Settings — mode, length, target bits, language,
theme — are stored in `localStorage` on the device, so every browser or profile
starts with its own copy. Nothing is sent anywhere: generation and the password
check run locally.

To update, just open the app — the service worker fetches a new version in the
background and swaps it on the next launch. To remove it, uninstall it like any
other app (or *Uninstall passgen* in the browser's app menu); the site's data
goes away with the browser profile.

## Command-line versions

Same generation logic outside the browser:

| Branch | Language | What you get |
|---|---|---|
| [`clip`](https://github.com/tutkis/passgen_next/tree/clip) | Python 3 | single script, no dependencies |
| [`clir`](https://github.com/tutkis/passgen_next/tree/clir) | Rust | static binaries for Windows and Linux, [Releases](https://github.com/tutkis/passgen_next/releases) |

All three follow the same rules — modes, capitals, entropy model and fitting
limits — written down in [SPEC.md](SPEC.md). Each branch runs its own tests on
push.

## How the syllable modes work

1. The character set is split into classes: vowels `AEIOUYaeiouy`, consonants,
   digits, everything else.
2. In the default `cv` mode the body is cut into chunks of three to seven
   letters that alternate consonant and vowel. The chunks are joined by one of
   `-`, `.`, `_`: the separator shows the boundary, so the password is read and
   typed chunk by chunk.
   A longer password gets **more chunks, not longer ones**: two chunks hold up to
   19 characters, three start at 20, five at 40. One chunk never grows past seven
   letters, and about a quarter of the rows take one extra chunk — they are a
   character longer, since the extra separator costs a character.
3. A symbol and three digits are appended — they carry the strength while the
   body still reads like a word. The default length is 18 characters, which
   lands just above 60 bits; the field length fits itself to the bit target.
4. Capitals: every chunk starts with a capital and there are no other capitals —
   the capital marks the boundary and never turns into a random typo. The `ru`
   and `zh` modes keep the older rule: first character, one or two random letters
   on odd positions from the third, plus extras beyond 16 characters (16 chars →
   2–3 capitals, 24 chars → 2–5).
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
