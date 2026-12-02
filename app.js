/*
 * passgen — PWA-генератор паролей.
 *
 * Режимы:
 *   обычный       — N независимых случайных символов из выбранного набора;
 *                   при включённых галочках гарантируется хотя бы один символ
 *                   из каждой группы (строчные, заглавные, цифры, спецсимволы);
 *   простой (cv)  — пары «согласная+гласная», спецсимвол и три цифры; затем
 *                   весь пароль в нижний регистр, затем заглавные: 1-й символ
 *                   и 1–2 случайных на нечётных позициях с 3-й, плюс по одной
 *                   на каждые 4 символа длины сверх 16;
 *   простой (ru)  — то же, но слогами русской фонетики латиницей: «ка-ро-ве» → «karove»;
 *   простой (zh)  — слогами пиньинь: «чжун-го» → «zhongguo».
 *
 * Интерфейс на русском, английском и китайском; темы светлая и тёмная.
 * ГПСЧ — crypto.getRandomValues с отбраковкой (без смещения по модулю).
 */
(() => {
  'use strict';

  /* ------------------------------------------------------------------ */
  /* наборы символов                                                     */
  /* ------------------------------------------------------------------ */

  const GROUPS = {
    lower: 'abcdefghijklmnopqrstuvwxyz',
    upper: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
    digits: '0123456789',
    symbols: '!@#$%^&*()-_=+[]{};:,.<>?/~|'
  };

  const SIMILAR = new Set(['0', '1', 'O', 'l', 'I']);
  const VOWELS = new Set('AEIOUYaeiouy');

  // Слоги русской фонетики: одна латинская буква на согласную.
  const RU_CONSONANTS = ['b', 'v', 'g', 'd', 'j', 'z', 'k', 'l', 'm', 'n', 'p', 'r', 's', 't', 'f', 'h', 'q', 'c', 'w', 'x'];
  const RU_VOWELS = ['a', 'e', 'i', 'o', 'u', 'y', 'yu', 'ya'];
  const RU_SYLLABLES = RU_CONSONANTS.flatMap((c) => RU_VOWELS.map((v) => c + v));

  // Слоги пиньинь без тонов.
  const ZH_SYLLABLES = (
    'a ai an ang ao ba bai ban bang bao bei ben beng bi bian biao bie bin bing bo bu ' +
    'ca cai can cang cao ce cen ceng cha chai chan chang chao che chen cheng chi chong chou ' +
    'chu chua chuai chuan chuang chui chun chuo ci cong cou cu cuan cui cun cuo ' +
    'da dai dan dang dao de dei deng di dia dian diao die ding diu dong dou du duan dui dun duo ' +
    'e ei en eng er fa fan fang fei fen feng fo fou fu ' +
    'ga gai gan gang gao ge gei gen geng gong gou gu gua guai guan guang gui gun guo ' +
    'ha hai han hang hao he hei hen heng hong hou hu hua huai huan huang hui hun huo ' +
    'ji jia jian jiang jiao jie jin jing jiu ju juan jue jun ' +
    'ka kai kan kang kao ke ken keng kong kou ku kua kuai kuan kuang kui kun kuo ' +
    'la lai lan lang lao le lei leng li lia lian liang liao lie lin ling liu lo long lou lu luan lun luo lv lve ' +
    'ma mai man mang mao me mei men meng mi mian miao mie min ming miu mo mou mu ' +
    'na nai nan nang nao ne nei nen neng ni nian niang niao nie nin ning niu nong nou nu nuan nuo nv nve ' +
    'o ou pa pai pan pang pao pei pen peng pi pian piao pie pin ping po pou pu ' +
    'qi qia qian qiang qiao qie qin qing qiu qu quan que qun ' +
    'ran rang rao re ren reng ri rong rou ru ruan rui run ruo ' +
    'sa sai san sang sao se sen seng sha shai shan shang shao she shei shen sheng shi shou ' +
    'shu shua shuai shuan shuang shui shun shuo si song sou su suan sui sun suo ' +
    'ta tai tan tang tao te teng ti tian tiao tie ting tong tou tu tuan tui tun tuo ' +
    'wa wai wan wang wei wen weng wo wu ' +
    'xi xia xian xiang xiao xie xin xing xiong xiu xu xuan xue xun ' +
    'ya yan yang yao ye yi yin ying yo yong you yu yuan yue yun ' +
    'za zai zan zang zao ze zei zen zeng zha zhai zhan zhang zhao zhe zhen zheng zhi ' +
    'zhong zhou zhu zhua zhuai zhuan zhuang zhui zhun zhuo zi zong zou zu zuan zui zun zuo'
  ).split(' ');

  /* ------------------------------------------------------------------ */
  /* переводы                                                            */
  /* ------------------------------------------------------------------ */

  const I18N = {
    ru: {
      'app.title': 'passgen — генератор паролей',
      'app.subtitle': 'генератор паролей · офлайн · PWA',
      'simple.label': 'Простой пароль',
      'simple.hint': 'слоги — легко продиктовать и запомнить',
      'syl.cv': 'Согласная + гласная',
      'syl.ru': 'Русские слоги',
      'syl.zh': 'Китайские слоги',
      'hint.cv': 'Пары согласная+гласная, один спецсимвол и три цифры. Заглавные — первый символ и 1–2 буквы на нечётных местах.',
      'hint.ru': 'Слоги русской речи латиницей: «ка-ро-ве» → «karove». Первая буква заглавная, в конце спецсимвол и три цифры.',
      'hint.zh': 'Слоги пиньинь: «чжун-го» → «zhongguo». Первая буква заглавная, в конце спецсимвол и три цифры.',
      length: 'Длина пароля',
      count: 'Паролей',
      charset: 'Набор символов',
      'charset.lower': 'Строчные',
      'charset.upper': 'Заглавные',
      'charset.digits': 'Цифры',
      'charset.symbols': 'Спецсимволы',
      noSimilar: 'Без похожих',
      noRepeat: 'Без повторов',
      'noRepeat.hint': 'каждый знак один раз',
      custom: 'Свой набор',
      'custom.hint': 'перекрывает галочки выше',
      'custom.placeholder': 'например: abcdef0123456789_-',
      generate: 'Сгенерировать',
      copyAll: 'Копировать все',
      install: 'Установить',
      'tips.title': 'Что выбрать',
      'tips.1': 'Важные аккаунты — обычный режим, 16+ символов, буквы обоих регистров, цифры и спецсимволы.',
      'tips.2': 'Надо запомнить и набрать вручную — «простой пароль»: слоги читаются как слово, а цифры и символ в конце держат стойкость.',
      'tips.3': 'Не используйте один пароль дважды. Храните пароли в менеджере и включайте двухфакторную аутентификацию.',
      foot: 'Консольные версии — ветки <a href="https://github.com/tutkis/passgen_next/tree/clip">clip</a> (Python) и <a href="https://github.com/tutkis/passgen_next/tree/clir">clir</a> (Rust, готовые сборки). Лицензия MIT.',
      copied: 'скопировано',
      'meta.alphabet': 'алфавит {n} символов',
      'meta.cv': 'слоги: согласная+гласная',
      'meta.ru': 'слоги: русская фонетика',
      'meta.zh': 'слоги: пиньинь',
      'meta.bits': '≈ {bits} бит',
      'strength.weak': 'слабая',
      'strength.medium': 'средняя',
      'strength.good': 'надёжная',
      'strength.excellent': 'отличная',
      'err.emptySet': 'набор символов пуст — отметьте группу или впишите свой набор',
      'err.noRepeatTooLong': '«без повторов»: длина {len} больше набора ({n} символов)',
      'err.minLength': 'минимальная длина в этом режиме — {n} символов',
      'err.noConsonants': 'простому паролю нужны согласные — включите буквы',
      'err.noVowels': 'простому паролю нужны гласные (в наборе их нет)',
      'err.noDigits': 'простому паролю нужны цифры — три цифры в конце',
      'err.noSyllables': 'нет доступных слогов',
      'err.tooShort': 'для слогов нужна длина побольше — от 6 символов',
      'err.noCrypto': 'браузер не предоставляет криптостойкий генератор случайных чисел',
      themeLight: 'Включить светлую тему',
      themeDark: 'Включить тёмную тему',
      langLabel: 'Язык'
    },
    en: {
      'app.title': 'passgen — password generator',
      'app.subtitle': 'password generator · offline · PWA',
      'simple.label': 'Easy-to-remember password',
      'simple.hint': 'syllables — easy to dictate and remember',
      'syl.cv': 'Consonant + vowel',
      'syl.ru': 'Russian syllables',
      'syl.zh': 'Chinese syllables',
      'hint.cv': 'Consonant+vowel pairs, one symbol and three digits. Capitals: the first character and 1–2 letters on odd positions.',
      'hint.ru': 'Russian syllables in Latin letters: “ka-ro-ve” → “karove”. First letter uppercase, then a symbol and three digits.',
      'hint.zh': 'Pinyin syllables: “zhong-guo” → “zhongguo”. First letter uppercase, then a symbol and three digits.',
      length: 'Password length',
      count: 'Passwords',
      charset: 'Character set',
      'charset.lower': 'Lowercase',
      'charset.upper': 'Uppercase',
      'charset.digits': 'Digits',
      'charset.symbols': 'Symbols',
      noSimilar: 'No look-alikes',
      noRepeat: 'No repeats',
      'noRepeat.hint': 'each character once',
      custom: 'Custom set',
      'custom.hint': 'overrides the checkboxes above',
      'custom.placeholder': 'e.g. abcdef0123456789_-',
      generate: 'Generate',
      copyAll: 'Copy all',
      install: 'Install',
      'tips.title': 'What to choose',
      'tips.1': 'Important accounts — use the regular mode, 16+ characters, both letter cases, digits and symbols.',
      'tips.2': 'If you must memorize and type it — use the “easy password”: syllables read like a word, while digits and a symbol keep it strong.',
      'tips.3': 'Never reuse a password. Keep passwords in a manager and turn on two-factor authentication.',
      foot: 'Command-line versions — branches <a href="https://github.com/tutkis/passgen_next/tree/clip">clip</a> (Python) and <a href="https://github.com/tutkis/passgen_next/tree/clir">clir</a> (Rust, prebuilt binaries). MIT license.',
      copied: 'copied',
      'meta.alphabet': 'alphabet of {n} characters',
      'meta.cv': 'syllables: consonant+vowel',
      'meta.ru': 'syllables: Russian phonetics',
      'meta.zh': 'syllables: pinyin',
      'meta.bits': '≈ {bits} bits',
      'strength.weak': 'weak',
      'strength.medium': 'fair',
      'strength.good': 'strong',
      'strength.excellent': 'excellent',
      'err.emptySet': 'the character set is empty — tick a group or enter your own set',
      'err.noRepeatTooLong': '“no repeats”: length {len} exceeds the set ({n} characters)',
      'err.minLength': 'minimum length in this mode is {n} characters',
      'err.noConsonants': 'the easy mode needs consonants — enable letters',
      'err.noVowels': 'the easy mode needs vowels (none in the set)',
      'err.noDigits': 'the easy mode needs digits — three at the end',
      'err.noSyllables': 'no syllables available',
      'err.tooShort': 'syllables need more length — from 6 characters',
      'err.noCrypto': 'this browser provides no cryptographically secure random generator',
      themeLight: 'Switch to light theme',
      themeDark: 'Switch to dark theme',
      langLabel: 'Language'
    },
    zh: {
      'app.title': 'passgen — 密码生成器',
      'app.subtitle': '密码生成器 · 离线 · PWA',
      'simple.label': '易记密码',
      'simple.hint': '音节——便于口述和记忆',
      'syl.cv': '辅音 + 元音',
      'syl.ru': '俄语音节',
      'syl.zh': '中文音节',
      'hint.cv': '辅音+元音成对，加一个符号和三个数字。大写：第 1 个字符和 1–2 个奇数位置上的字母。',
      'hint.ru': '俄语音节的拉丁转写：“ка-ро-ве” → “karove”。首字母大写，末尾一个符号和三个数字。',
      'hint.zh': '拼音音节：“zhong-guo” → “zhongguo”。首字母大写，末尾一个符号和三个数字。',
      length: '密码长度',
      count: '数量',
      charset: '字符集',
      'charset.lower': '小写字母',
      'charset.upper': '大写字母',
      'charset.digits': '数字',
      'charset.symbols': '符号',
      noSimilar: '排除易混字符',
      noRepeat: '不重复',
      'noRepeat.hint': '每个字符只用一次',
      custom: '自定义字符',
      'custom.hint': '覆盖上方勾选项',
      'custom.placeholder': '例如：abcdef0123456789_-',
      generate: '生成',
      copyAll: '全部复制',
      install: '安装',
      'tips.title': '如何选择',
      'tips.1': '重要账号——使用普通模式，16 位以上，大小写字母、数字和符号。',
      'tips.2': '需要记住并手动输入时——用「易记密码」：音节读起来像单词，末尾数字和符号保证强度。',
      'tips.3': '不要重复使用同一个密码。请使用密码管理器并开启双因素认证。',
      foot: '命令行版本：<a href="https://github.com/tutkis/passgen_next/tree/clip">clip</a>（Python）和 <a href="https://github.com/tutkis/passgen_next/tree/clir">clir</a>（Rust，含预编译版本）。MIT 许可。',
      copied: '已复制',
      'meta.alphabet': '字符集 {n} 个字符',
      'meta.cv': '音节：辅音+元音',
      'meta.ru': '音节：俄语发音',
      'meta.zh': '音节：拼音',
      'meta.bits': '≈ {bits} 比特',
      'strength.weak': '弱',
      'strength.medium': '中',
      'strength.good': '强',
      'strength.excellent': '很强',
      'err.emptySet': '字符集为空——请勾选分组或输入自定义字符',
      'err.noRepeatTooLong': '「不重复」：长度 {len} 超过字符集（{n} 个字符）',
      'err.minLength': '该模式的最小长度为 {n} 个字符',
      'err.noConsonants': '易记模式需要辅音——请启用字母',
      'err.noVowels': '易记模式需要元音（字符集中没有）',
      'err.noDigits': '易记模式需要数字——末尾三个数字',
      'err.noSyllables': '没有可用的音节',
      'err.tooShort': '音节模式需要更长——至少 6 个字符',
      'err.noCrypto': '浏览器未提供加密安全的随机数生成器',
      themeLight: '切换到浅色主题',
      themeDark: '切换到深色主题',
      langLabel: '语言'
    }
  };

  const STORE_KEY = 'passgen.settings.v3';
  const MIN_LEN = 4;
  const MIN_SIMPLE_LEN = 6;
  const MAX_LEN = 128;

  const DEFAULTS = {
    lang: null,
    theme: null,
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

  function randomInt(max) {
    if (!Number.isInteger(max) || max <= 0) {
      throw new Error(t('err.emptySet'));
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
    return { lower, upper, digits, others, vowels, consonants };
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
        throw new Error(t('err.noRepeatTooLong', { len, n: charset.length }));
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

  /**
   * Расставляет заглавные: 1-й символ и 1–2 случайных на нечётных позициях
   * (считая с 1, начиная с 3-й), плюс по одной на каждые 4 символа длины
   * сверх 16. Заглавными становятся только буквы.
   */
  function applyCase(password) {
    const chars = password.toLowerCase().split('');
    const candidates = [];
    for (let i = 2; i < chars.length; i += 2) {
      if (/[a-z]/.test(chars[i])) candidates.push(i);
    }
    const bonus = Math.floor(Math.max(chars.length - 16, 0) / 4);
    const extra = 1 + randomInt(2) + bonus;
    const pool = shuffle(candidates);
    for (const index of pool.slice(0, extra)) {
      chars[index] = chars[index].toUpperCase();
    }
    if (chars.length) chars[0] = chars[0].toUpperCase();
    return chars.join('');
  }

  function passwordCv(len, groups) {
    if (!groups.consonants.length) throw new Error(t('err.noConsonants'));
    if (!groups.vowels.length) throw new Error(t('err.noVowels'));
    if (!groups.digits.length) throw new Error(t('err.noDigits'));

    const parts = [];
    const pairs = Math.floor((len - 4) / 2);
    for (let i = 0; i < pairs; i++) {
      parts.push(pick(groups.consonants));
      parts.push(pick(groups.vowels));
    }
    if ((len - 4) % 2 === 1) parts.push(pick(groups.consonants));
    parts.push(groups.others.length ? pick(groups.others) : pick(groups.consonants));
    for (let i = 0; i < 3; i++) parts.push(pick(groups.digits));

    return applyCase(parts.join(''));
  }

  /** Слоговый пароль: слоги + спецсимвол + три цифры. */
  function passwordSyllables(len, groups, syllables) {
    if (!syllables.length) throw new Error(t('err.noSyllables'));

    const tail = [];
    if (groups.others.length) tail.push(pick(groups.others));
    if (groups.digits.length) {
      for (let i = 0; i < 3; i++) tail.push(pick(groups.digits));
    }

    const budget = len - tail.length;
    if (budget < 2) throw new Error(t('err.tooShort'));

    const chunks = [];
    let length = 0;
    while (length < budget) {
      const room = budget - length;
      const fits = syllables.filter((syllable) => syllable.length <= room);
      const piece = fits.length ? pick(fits) : pick(syllables).slice(0, room);
      chunks.push(piece);
      length += piece.length;
    }

    return applyCase(chunks.join('') + tail.join(''));
  }

  /* ------------------------------------------------------------------ */
  /* состояние и DOM                                                     */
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
    error: $('error'),
    lang: $('lang'),
    theme: $('theme'),
    foot: $('footText'),
    toast: $('toast')
  };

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

  function detectLang() {
    const nav = (navigator.language || 'en').toLowerCase();
    if (nav.startsWith('ru')) return 'ru';
    if (nav.startsWith('zh')) return 'zh';
    return 'en';
  }

  function systemTheme() {
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches
      ? 'light'
      : 'dark';
  }

  let settings = loadSettings();
  settings.lang = settings.lang || detectLang();
  settings.theme = settings.theme || systemTheme();

  let lastGenerated = [];
  let customTimer = null;
  let toastTimer = null;

  function t(key, vars) {
    const table = I18N[settings.lang] || I18N.en;
    let text = table[key] || I18N.en[key] || key;
    if (vars) {
      for (const [name, value] of Object.entries(vars)) {
        text = text.replace(new RegExp('\\{' + name + '\\}', 'g'), String(value));
      }
    }
    return text;
  }

  /* ------------------------------------------------------------------ */
  /* язык и тема                                                         */
  /* ------------------------------------------------------------------ */

  function applyLanguage() {
    const htmlLang = settings.lang === 'zh' ? 'zh-CN' : settings.lang;
    document.documentElement.lang = htmlLang;
    document.title = t('app.title');

    for (const node of document.querySelectorAll('[data-i18n]')) {
      node.textContent = t(node.dataset.i18n);
    }
    ui.custom.placeholder = t('custom.placeholder');
    ui.foot.innerHTML = t('foot');
    ui.lang.value = settings.lang;

    const themeKey = settings.theme === 'dark' ? 'themeLight' : 'themeDark';
    ui.theme.setAttribute('aria-label', t(themeKey));
    ui.theme.title = t(themeKey);

    updateSylHint();
  }

  function applyTheme() {
    document.documentElement.dataset.theme = settings.theme;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', settings.theme === 'dark' ? '#0d1117' : '#f5f6fa');
    applyLanguage();
  }

  function updateSylHint() {
    const key = settings.syl === 'cv' ? 'hint.cv' : settings.syl === 'ru' ? 'hint.ru' : 'hint.zh';
    ui.sylHint.textContent = t(key);
  }

  /* ------------------------------------------------------------------ */
  /* отрисовка                                                           */
  /* ------------------------------------------------------------------ */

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

    for (const key of ['lower', 'upper', 'digits', 'symbols', 'noSimilar', 'noRepeat']) {
      ui[key].checked = settings[key];
    }
    ui.noRepeat.disabled = settings.simple;
    ui.custom.value = settings.custom;

    for (const chip of ui.presets) {
      chip.classList.toggle('is-active', Number(chip.dataset.len) === settings.length);
    }
    updateSylHint();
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
    code.title = t('copied');
    code.setAttribute('role', 'button');
    code.tabIndex = 0;

    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'copy';
    button.title = t('copied');
    button.setAttribute('aria-label', t('copied'));
    button.innerHTML = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" aria-hidden="true">'
      + '<rect x="9" y="9" width="12" height="12" rx="2.5" stroke="currentColor" stroke-width="1.8"/>'
      + '<path d="M5.5 15H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>'
      + '</svg>';

    const copy = () => copyText(password, button);
    code.addEventListener('click', copy);
    code.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        copy();
      }
    });
    button.addEventListener('click', copy);

    row.append(code, button);
    return row;
  }

  function strengthInfo(bits) {
    if (bits >= 80) return { text: t('strength.excellent'), level: 'good' };
    if (bits >= 60) return { text: t('strength.good'), level: 'good' };
    if (bits >= 40) return { text: t('strength.medium'), level: 'medium' };
    return { text: t('strength.weak'), level: 'bad' };
  }

  function generate() {
    const charset = buildCharset(settings);
    const groups = classify(charset);
    const result = [];

    try {
      if (settings.length < minLength()) {
        throw new Error(t('err.minLength', { n: minLength() }));
      }
      for (let i = 0; i < settings.count; i++) {
        if (!settings.simple) {
          result.push(passwordRandom(settings.length, charset, settings, groups));
        } else if (settings.syl === 'cv') {
          result.push(passwordCv(settings.length, groups));
        } else if (settings.syl === 'ru') {
          result.push(passwordSyllables(settings.length, groups, RU_SYLLABLES));
        } else {
          const pool = settings.noSimilar
            ? ZH_SYLLABLES.filter((s) => !s.includes('l'))
            : ZH_SYLLABLES;
          result.push(passwordSyllables(settings.length, groups, pool));
        }
      }
    } catch (err) {
      showError(err.message);
      return;
    }

    ui.error.classList.add('hidden');
    ui.out.replaceChildren(...result.map(makeRow));
    lastGenerated = result;

    const lg = (n) => (n > 0 ? Math.log2(n) : 0);
    let bits;
    let detail;

    if (!settings.simple) {
      if (settings.noRepeat) {
        let space = 1;
        for (let i = 0; i < settings.length; i++) space *= Math.max(charset.length - i, 1);
        bits = Math.log2(space);
      } else {
        bits = settings.length * lg(charset.length);
      }
      detail = t('meta.alphabet', { n: charset.length });
    } else if (settings.syl === 'cv') {
      const pairs = Math.floor((settings.length - 4) / 2);
      bits = pairs * lg(groups.consonants.length * groups.vowels.length)
        + ((settings.length - 4) % 2 ? lg(groups.consonants.length) : 0)
        + lg(groups.others.length || groups.consonants.length)
        + 3 * lg(groups.digits.length);
      detail = t('meta.cv');
    } else {
      const pool = settings.syl === 'zh'
        ? (settings.noSimilar ? ZH_SYLLABLES.filter((s) => !s.includes('l')) : ZH_SYLLABLES)
        : RU_SYLLABLES;
      const tail = (groups.others.length ? 1 : 0) + (groups.digits.length ? 3 : 0);
      const perSyllable = settings.syl === 'zh' ? 3.4 : 2.5;
      const count = Math.ceil((settings.length - tail) / perSyllable);
      bits = count * lg(pool.length)
        + (groups.others.length ? lg(groups.others.length) : 0)
        + (groups.digits.length ? 3 * lg(groups.digits.length) : 0);
      detail = t(settings.syl === 'zh' ? 'meta.zh' : 'meta.ru');
    }

    bits = Math.round(bits);
    const strength = strengthInfo(bits);
    ui.meta.replaceChildren();
    const badge = document.createElement('span');
    badge.className = 'strength ' + strength.level;
    badge.textContent = strength.text;
    ui.meta.append(badge, document.createTextNode(` ${t('meta.bits', { bits })} · ${detail}`));
  }

  /* ------------------------------------------------------------------ */
  /* буфер обмена, тосты, установка                                      */
  /* ------------------------------------------------------------------ */

  function toast(message) {
    ui.toast.textContent = message;
    ui.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => ui.toast.classList.remove('show'), 1500);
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
    toast(t('copied'));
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

  ui.lang.addEventListener('change', () => {
    settings.lang = ui.lang.value;
    saveSettings();
    applyLanguage();
    if (lastGenerated.length) generate();
  });

  ui.theme.addEventListener('click', () => {
    settings.theme = settings.theme === 'dark' ? 'light' : 'dark';
    saveSettings();
    applyTheme();
  });

  if (window.matchMedia) {
    const media = window.matchMedia('(prefers-color-scheme: light)');
    media.addEventListener('change', (event) => {
      if (localStorage.getItem(STORE_KEY) && JSON.parse(localStorage.getItem(STORE_KEY)).theme) return;
      settings.theme = event.matches ? 'light' : 'dark';
      applyTheme();
    });
  }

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
    showError(t('err.noCrypto'));
    return;
  }

  settings.length = clamp(settings.length, minLength(), MAX_LEN);
  settings.count = clamp(settings.count, 1, 50);
  applyTheme();
  syncControls();
  generate();
})();
