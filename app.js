/*
 * passgen — PWA-генератор паролей.
 *
 * Режимы:
 *   обычный       — N независимых случайных символов из выбранного набора;
 *                   при включённых галочках гарантируется хотя бы один символ
 *                   из каждой группы (строчные, заглавные, цифры, спецсимволы);
 *   простой (cv)  — пары «согласная+гласная», спецсимвол и три цифры; затем весь пароль
 *                   в нижний регистр, а 1-й и 7-й символы — заглавные;
 *   простой (ru)  — те же слоги, но из русской фонетики латиницей
 *                   («ка-ро-ве» → «karove»): слово читается, а хвост из
 *                   спецсимвола и трёх цифр держит стойкость.
 *
 * ГПСЧ — crypto.getRandomValues с отбраковкой (без смещения по модулю).
 * Настройки хранятся в localStorage.
 */
(() => {
  'use strict';

  /* ------------------------------------------------------------------ */
  /* константы                                                           */
  /* ------------------------------------------------------------------ */

  const GROUPS = {
    lower: 'abcdefghijklmnopqrstuvwxyz',
    upper: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
    digits: '0123456789',
    symbols: '!@#$%^&*()-_=+[]{};:,.<>?/~|'
  };

  const SIMILAR = new Set(['0', '1', 'O', 'l', 'I']);
  const VOWELS = new Set('AEIOUYaeiouy');                       // y — как в оригинале
  const CONSONANTS = new Set('BCDFGHJKLMNPQRSTVWXZbcdfghjklmnpqrstvwxz');

  // Транслитерация русских слогов: согласная + гласная.
  // Каждая русская согласная — ровно одна латинская буква, без диграфов
  // (ч=c, ш=w, щ=x, ж=j, х=h, ц=q вместо ch/sh/shch/zh/kh/ts):
  //   б b, в v, г g, д d, ж j, з z, к k, л l, м m, н n, п p, р r, с s,
  //   т t, ф f, х h, ц q, ч c, ш w, щ x
  const RU_CONSONANTS = ['b', 'v', 'g', 'd', 'j', 'z', 'k', 'l', 'm', 'n', 'p', 'r', 's', 't', 'f', 'h', 'q', 'c', 'w', 'x'];
  const RU_VOWELS = ['a', 'e', 'i', 'o', 'u', 'y', 'yu', 'ya'];
  const RU_SYLLABLES = RU_CONSONANTS.flatMap((c) => RU_VOWELS.map((v) => c + v));

  const STORE_KEY = 'passgen.settings.v2';
  const MIN_LEN = 4;
  const MIN_SIMPLE_LEN = 6;
  const MAX_LEN = 128;

  const DEFAULTS = {
    simple: false,
    syl: 'cv',
    length: 16,
    count: 5,
    lower: true,
    upper: true,
    digits: true,
    symbols: true,
    noSimilar: true,
    noRepeat: false,
    custom: ''
  };

  /* ------------------------------------------------------------------ */
  /* случайность                                                         */
  /* ------------------------------------------------------------------ */

  /** Равномерное целое в [0, max) без смещения по модулю. */
  function randomInt(max) {
    if (!Number.isInteger(max) || max <= 0) {
      throw new Error('пустой набор символов — отметьте группу или впишите свой набор');
    }
    const limit = Math.floor(0x100000000 / max) * max;
    const buffer = new Uint32Array(1);
    let value;
    do {
      crypto.getRandomValues(buffer);
      value = buffer[0];
    } while (value >= limit);
    return value % max;
  }

  const pick = (list) => list[randomInt(list.length)];

  function shuffle(list) {
    for (let i = list.length - 1; i > 0; i--) {
      const j = randomInt(i + 1);
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }

  /* ------------------------------------------------------------------ */
  /* набор символов                                                      */
  /* ------------------------------------------------------------------ */

  function buildCharset(s) {
    const custom = s.custom.trim();
    if (custom) return Array.from(custom);

    let chars = '';
    if (s.lower) chars += GROUPS.lower;
    if (s.upper) chars += GROUPS.upper;
    if (s.digits) chars += GROUPS.digits;
    if (s.symbols) chars += GROUPS.symbols;

    let list = Array.from(chars);
    if (s.noSimilar) list = list.filter((ch) => !SIMILAR.has(ch));
    return list;
  }

  /** Классы символов: строчные, заглавные, цифры и «прочее». */
  function classify(charset) {
    const lower = [];
    const upper = [];
    const digits = [];
    const others = [];
    const vowels = [];
    const consonants = [];

    for (const ch of charset) {
      if (ch >= 'a' && ch <= 'z') {
        lower.push(ch);
        (VOWELS.has(ch) ? vowels : consonants).push(ch);
      } else if (ch >= 'A' && ch <= 'Z') {
        upper.push(ch);
        (VOWELS.has(ch) ? vowels : consonants).push(ch);
      } else if (ch >= '0' && ch <= '9') {
        digits.push(ch);
      } else {
        others.push(ch);
      }
    }
    return { lower, upper, digits, others, vowels, consonants, letters: lower.concat(upper) };
  }

  /* ------------------------------------------------------------------ */
  /* генерация                                                           */
  /* ------------------------------------------------------------------ */

  function passwordRandom(len, charset, s, groups) {
    const pools = [];
    if (!s.custom.trim()) {
      if (s.lower && groups.lower.length) pools.push(groups.lower);
      if (s.upper && groups.upper.length) pools.push(groups.upper);
      if (s.digits && groups.digits.length) pools.push(groups.digits);
      if (s.symbols && groups.others.length) pools.push(groups.others);
    }

    if (s.noRepeat) {
      if (len > charset.length) {
        throw new Error(`«без повторов»: длина ${len} больше набора (${charset.length} символов)`);
      }
      const used = new Set();
      const out = [];
      for (const pool of pools) {
        const available = pool.filter((ch) => !used.has(ch));
        if (!available.length) continue;
        const ch = pick(available);
        out.push(ch);
        used.add(ch);
      }
      while (out.length < len) {
        const ch = pick(charset.filter((c) => !used.has(c)));
        out.push(ch);
        used.add(ch);
      }
      return shuffle(out).join('');
    }

    const out = [];
    if (pools.length && pools.length <= len) {
      for (const pool of pools) out.push(pick(pool));
    }
    while (out.length < len) out.push(pick(charset));
    return shuffle(out).slice(0, len).join('');
  }

  const upperAt = (str, index) => str.slice(0, index) + str[index].toUpperCase() + str.slice(index + 1);

  /** «Упрощённый» режим оригинала: согласная+гласная, спецсимвол, три цифры. */
  function passwordCv(len, groups) {
    if (!groups.consonants.length) throw new Error('простому паролю нужны согласные — включите буквы');
    if (!groups.vowels.length) throw new Error('простому паролю нужны гласные (в наборе их нет)');
    if (!groups.digits.length) throw new Error('простому паролю нужны цифры — три цифры в конце');

    const parts = [];
    const pairs = Math.floor((len - 4) / 2);
    for (let i = 0; i < pairs; i++) {
      parts.push(pick(groups.consonants));
      parts.push(pick(groups.vowels));
    }
    if ((len - 4) % 2 === 1) parts.push(pick(groups.consonants));
    parts.push(groups.others.length ? pick(groups.others) : pick(groups.consonants));
    for (let i = 0; i < 3; i++) parts.push(pick(groups.digits));

    let password = parts.join('').toLowerCase();
    password = upperAt(password, 0);
    if (password.length >= 7) password = upperAt(password, 6);
    return password;
  }

  /** Слоги русской фонетики латиницей: «ка-ро-ве» → «karove». */
  function passwordRu(len, groups, s) {
    const syllables = s.noSimilar
      ? RU_SYLLABLES.filter((syl) => !syl.includes('l'))
      : RU_SYLLABLES;
    if (!syllables.length) throw new Error('нет доступных слогов');

    const tail = [];
    if (groups.others.length) tail.push(pick(groups.others));
    if (groups.digits.length) {
      for (let i = 0; i < 3; i++) tail.push(pick(groups.digits));
    }

    const budget = len - tail.length;
    if (budget < 2) throw new Error('для слогов нужна длина побольше — от 6 символов');

    const chunks = [];
    let length = 0;
    while (length < budget) {
      const syllable = pick(syllables);
      const room = budget - length;
      const piece = room >= syllable.length ? syllable : syllable.slice(0, room);
      chunks.push(piece);
      length += piece.length;
    }

    let password = upperAt((chunks.join('') + tail.join('')).toLowerCase(), 0);
    return password;
  }

  /* ------------------------------------------------------------------ */
  /* состояние и элементы                                                */
  /* ------------------------------------------------------------------ */

  const $ = (id) => document.getElementById(id);
  const ui = {
    simple: $('simple'),
    sylWrap: $('sylWrap'),
    sylHint: $('sylHint'),
    sylBtns: Array.from(document.querySelectorAll('.seg-btn')),
    length: $('length'),
    lenVal: $('lenVal'),
    count: $('count'),
    presets: Array.from(document.querySelectorAll('.chip')),
    lower: $('lower'),
    upper: $('upper'),
    digits: $('digits'),
    symbols: $('symbols'),
    noSimilar: $('noSimilar'),
    noRepeat: $('noRepeat'),
    custom: $('custom'),
    gen: $('gen'),
    copyAll: $('copyAll'),
    install: $('install'),
    out: $('out'),
    meta: $('meta'),
    error: $('error')
  };

  let settings = loadSettings();
  let lastGenerated = [];
  let customTimer = null;
  let toastTimer = null;

  function loadSettings() {
    try {
      return Object.assign({}, DEFAULTS, JSON.parse(localStorage.getItem(STORE_KEY) || '{}'));
    } catch {
      return Object.assign({}, DEFAULTS);
    }
  }

  function saveSettings() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(settings));
    } catch {
      /* приватный режим — не сохраняем */
    }
  }

  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

  function minLength() {
    return settings.simple ? MIN_SIMPLE_LEN : MIN_LEN;
  }

  function syncControls() {
    ui.length.min = String(minLength());
    ui.length.value = String(settings.length);
    ui.lenVal.textContent = String(settings.length);
    ui.count.value = String(settings.count);

    ui.simple.checked = settings.simple;
    ui.sylWrap.classList.toggle('hidden', !settings.simple);

    for (const btn of ui.sylBtns) {
      const active = btn.dataset.syl === settings.syl;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-checked', String(active));
    }

    ui.sylHint.textContent = settings.syl === 'cv'
      ? 'Пары согласная+гласная, один спецсимвол и три цифры. Первый и седьмой символы — заглавные.'
      : 'Слоги русской речи латиницей: «ка-ро-ве» → «karove», «ча-ша» → «cawa». Первая буква заглавная, в конце спецсимвол и три цифры.';

    for (const key of ['lower', 'upper', 'digits', 'symbols', 'noSimilar', 'noRepeat']) {
      ui[key].checked = settings[key];
    }
    ui.noRepeat.disabled = settings.simple;

    ui.custom.value = settings.custom;

    for (const chip of ui.presets) {
      chip.classList.toggle('is-active', Number(chip.dataset.len) === settings.length);
    }
  }

  function showError(message) {
    ui.out.replaceChildren();
    ui.meta.textContent = '';
    lastGenerated = [];
    ui.error.textContent = message;
    ui.error.classList.remove('hidden');
  }

  function makeRow(password) {
    const row = document.createElement('div');
    row.className = 'row';

    const code = document.createElement('code');
    code.textContent = password;
    code.title = 'Нажмите, чтобы скопировать';

    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'copy';
    button.title = 'Копировать';
    button.setAttribute('aria-label', 'Копировать пароль');
    button.innerHTML = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" aria-hidden="true">'
      + '<rect x="9" y="9" width="12" height="12" rx="2.5" stroke="currentColor" stroke-width="1.8"/>'
      + '<path d="M5.5 15H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>'
      + '</svg>';

    const copy = () => copyText(password, button);
    code.addEventListener('click', copy);
    button.addEventListener('click', copy);

    row.append(code, button);
    return row;
  }

  function strengthLabel(bits) {
    if (bits >= 80) return { text: 'отличная', level: 'good' };
    if (bits >= 60) return { text: 'надёжная', level: 'good' };
    if (bits >= 40) return { text: 'средняя', level: 'medium' };
    return { text: 'слабая', level: 'bad' };
  }

  function generate() {
    const charset = buildCharset(settings);
    const groups = classify(charset);
    const result = [];

    try {
      if (settings.length < minLength()) {
        throw new Error(`минимальная длина в этом режиме — ${minLength()} символов`);
      }
      for (let i = 0; i < settings.count; i++) {
        if (!settings.simple) {
          result.push(passwordRandom(settings.length, charset, settings, groups));
        } else if (settings.syl === 'cv') {
          result.push(passwordCv(settings.length, groups));
        } else {
          result.push(passwordRu(settings.length, groups, settings));
        }
      }
    } catch (err) {
      showError(err.message);
      return;
    }

    ui.error.classList.add('hidden');
    ui.out.replaceChildren(...result.map(makeRow));
    lastGenerated = result;

    // Оценка стойкости (энтропия в битах).
    const lg = (n) => (n > 0 ? Math.log2(n) : 0);
    let bits;
    let detail;

    if (!settings.simple) {
      bits = settings.noRepeat
        ? Math.log2((() => { let x = 1; for (let i = 0; i < settings.length; i++) x *= (charset.length - i); return x; })())
        : settings.length * lg(charset.length);
      detail = `алфавит ${charset.length} символов`;
    } else if (settings.syl === 'cv') {
      const pairs = Math.floor((settings.length - 4) / 2);
      bits = pairs * lg(groups.consonants.length * groups.vowels.length)
        + ((settings.length - 4) % 2 ? lg(groups.consonants.length) : 0)
        + lg(groups.others.length || groups.consonants.length)
        + 3 * lg(groups.digits.length);
      detail = 'слоги: согласная+гласная';
    } else {
      const tail = (groups.others.length ? 1 : 0) + (groups.digits.length ? 3 : 0);
      const sylCount = Math.ceil((settings.length - tail) / 2.5);
      bits = sylCount * lg(RU_SYLLABLES.length) + (groups.others.length ? lg(groups.others.length) : 0)
        + (groups.digits.length ? 3 * lg(groups.digits.length) : 0);
      detail = 'слоги: русская фонетика латиницей';
    }

    bits = Math.round(bits);
    const strength = strengthLabel(bits);
    ui.meta.replaceChildren();
    const badge = document.createElement('span');
    badge.className = 'strength ' + strength.level;
    badge.textContent = strength.text;
    ui.meta.append(badge, document.createTextNode(` ≈ ${bits} бит · ${detail}`));
  }

  /* ------------------------------------------------------------------ */
  /* буфер обмена, тосты, установка                                      */
  /* ------------------------------------------------------------------ */

  function toast(message) {
    const el = $('toast');
    el.textContent = message;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 1500);
  }

  async function copyText(text, button) {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const area = document.createElement('textarea');
      area.value = text;
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      try { document.execCommand('copy'); } catch { /* ignore */ }
      area.remove();
    }
    toast('скопировано');
    if (button) {
      button.classList.add('done');
      setTimeout(() => button.classList.remove('done'), 1200);
    }
  }

  let installPrompt = null;

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    installPrompt = event;
    ui.install.classList.remove('hidden');
  });

  ui.install.addEventListener('click', async () => {
    if (!installPrompt) return;
    installPrompt.prompt();
    await installPrompt.userChoice;
    installPrompt = null;
    ui.install.classList.add('hidden');
  });

  window.addEventListener('appinstalled', () => {
    ui.install.classList.add('hidden');
    toast('приложение установлено');
  });

  /* ------------------------------------------------------------------ */
  /* события                                                             */
  /* ------------------------------------------------------------------ */

  ui.simple.addEventListener('change', () => {
    settings.simple = ui.simple.checked;
    if (settings.simple) {
      settings.length = clamp(settings.length, MIN_SIMPLE_LEN, MAX_LEN);
      settings.noRepeat = false;
    }
    saveSettings();
    syncControls();
    generate();
  });

  for (const btn of ui.sylBtns) {
    btn.addEventListener('click', () => {
      settings.syl = btn.dataset.syl;
      saveSettings();
      syncControls();
      generate();
    });
  }

  ui.length.addEventListener('input', () => {
    settings.length = clamp(parseInt(ui.length.value, 10) || MIN_LEN, minLength(), MAX_LEN);
    ui.lenVal.textContent = String(settings.length);
    for (const chip of ui.presets) chip.classList.toggle('is-active', Number(chip.dataset.len) === settings.length);
    saveSettings();
    generate();
  });

  for (const chip of ui.presets) {
    chip.addEventListener('click', () => {
      settings.length = clamp(Number(chip.dataset.len), minLength(), MAX_LEN);
      saveSettings();
      syncControls();
      generate();
    });
  }

  ui.count.addEventListener('change', () => {
    settings.count = clamp(parseInt(ui.count.value, 10) || 1, 1, 50);
    ui.count.value = String(settings.count);
    saveSettings();
    generate();
  });

  for (const key of ['lower', 'upper', 'digits', 'symbols', 'noSimilar', 'noRepeat']) {
    ui[key].addEventListener('change', () => {
      settings[key] = ui[key].checked;
      saveSettings();
      generate();
    });
  }

  ui.custom.addEventListener('input', () => {
    settings.custom = ui.custom.value;
    saveSettings();
    clearTimeout(customTimer);
    customTimer = setTimeout(generate, 220);
  });

  ui.gen.addEventListener('click', generate);

  ui.copyAll.addEventListener('click', () => {
    if (lastGenerated.length) copyText(lastGenerated.join('\n'), null);
  });

  /* ------------------------------------------------------------------ */
  /* service worker                                                      */
  /* ------------------------------------------------------------------ */

  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => { /* офлайн недоступен */ });
    });
  }

  /* ------------------------------------------------------------------ */
  /* старт                                                               */
  /* ------------------------------------------------------------------ */

  if (!window.crypto || !window.crypto.getRandomValues) {
    showError('браузер не предоставляет криптостойкий генератор случайных чисел');
    return;
  }

  settings.length = clamp(settings.length, minLength(), MAX_LEN);
  settings.count = clamp(settings.count, 1, 50);
  syncControls();
  generate();
})();
