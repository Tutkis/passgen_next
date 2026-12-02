//! passgen — генератор паролей: обычные случайные и «простые» слоговые.
//!
//! Режимы:
//!   cv     — пары «согласная+гласная», спецсимвол и три цифры; заглавные —
//!            1-й символ и 1–2 случайных на нечётных позициях с 3-й
//!            (как в оригинальном passgen.exe);
//!   ru     — слоги русской фонетики латиницей: «ка-ро-ве» -> `karove`;
//!   zh     — слоги пиньинь: «чжун-го» -> `zhongguo`;
//!   random — N независимых случайных символов, по одному из каждой группы.
//!
//! Интерфейс на русском, английском и китайском (`--lang ru|en|zh`).
//! Без `--seed` случайность берётся из ОС (`BCryptGenRandom` / `/dev/urandom`),
//! с `--seed` — детерминированный SplitMix64. Внешних зависимостей нет.

use std::process;

const VERSION: &str = env!("CARGO_PKG_VERSION");

const ASCII_LOWER: &str = "abcdefghijklmnopqrstuvwxyz";
const ASCII_UPPER: &str = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const ASCII_DIGITS: &str = "0123456789";
const ASCII_SYMBOLS: &str = "!@#$%^&*()-_=+[]{};:,.<>?/~|";

const SIMILAR: &str = "0O1lI";
const VOWELS: &str = "AEIOUYaeiouy";

const RU_CONSONANTS: [&str; 20] = [
    "b", "v", "g", "d", "j", "z", "k", "l", "m", "n", "p", "r", "s", "t", "f", "h", "q", "c", "w",
    "x",
];
const RU_VOWELS: [&str; 8] = ["a", "e", "i", "o", "u", "y", "yu", "ya"];

const ZH_SYLLABLE_TEXT: &str = "\
a ai an ang ao ba bai ban bang bao bei ben beng bi bian biao bie bin bing bo bu \
ca cai can cang cao ce cen ceng cha chai chan chang chao che chen cheng chi chong chou \
chu chua chuai chuan chuang chui chun chuo ci cong cou cu cuan cui cun cuo \
da dai dan dang dao de dei deng di dia dian diao die ding diu dong dou du duan dui dun duo \
e ei en eng er fa fan fang fei fen feng fo fou fu \
ga gai gan gang gao ge gei gen geng gong gou gu gua guai guan guang gui gun guo \
ha hai han hang hao he hei hen heng hong hou hu hua huai huan huang hui hun huo \
ji jia jian jiang jiao jie jin jing jiu ju juan jue jun \
ka kai kan kang kao ke ken keng kong kou ku kua kuai kuan kuang kui kun kuo \
la lai lan lang lao le lei leng li lia lian liang liao lie lin ling liu lo long lou lu luan lun luo lv lve \
ma mai man mang mao me mei men meng mi mian miao mie min ming miu mo mou mu \
na nai nan nang nao ne nei nen neng ni nian niang niao nie nin ning niu nong nou nu nuan nuo nv nve \
o ou pa pai pan pang pao pei pen peng pi pian piao pie pin ping po pou pu \
qi qia qian qiang qiao qie qin qing qiu qu quan que qun \
ran rang rao re ren reng ri rong rou ru ruan rui run ruo \
sa sai san sang sao se sen seng sha shai shan shang shao she shei shen sheng shi shou \
shu shua shuai shuan shuang shui shun shuo si song sou su suan sui sun suo \
ta tai tan tang tao te teng ti tian tiao tie ting tong tou tu tuan tui tun tuo \
wa wai wan wang wei wen weng wo wu \
xi xia xian xiang xiao xie xin xing xiong xiu xu xuan xue xun \
ya yan yang yao ye yi yin ying yo yong you yu yuan yue yun \
za zai zan zang zao ze zei zen zeng zha zhai zhan zhang zhao zhe zhen zheng zhi \
zhong zhou zhu zhua zhuai zhuan zhuang zhui zhun zhuo zi zong zou zu zuan zui zun zuo";

// ---------------------------------------------------------------------------
// Язык интерфейса
// ---------------------------------------------------------------------------

#[derive(Clone, Copy, PartialEq, Eq)]
enum Lang {
    Ru,
    En,
    Zh,
}

impl Lang {
    fn from_code(code: &str) -> Option<Lang> {
        match code {
            "ru" => Some(Lang::Ru),
            "en" => Some(Lang::En),
            "zh" => Some(Lang::Zh),
            _ => None,
        }
    }

    fn detect() -> Lang {
        let raw = std::env::var("LC_ALL")
            .or_else(|_| std::env::var("LANG"))
            .unwrap_or_default()
            .to_lowercase();
        if raw.starts_with("ru") {
            Lang::Ru
        } else if raw.starts_with("zh") {
            Lang::Zh
        } else {
            Lang::En
        }
    }

    fn texts(self) -> &'static Texts {
        match self {
            Lang::Ru => &RU,
            Lang::En => &EN,
            Lang::Zh => &ZH,
        }
    }
}

struct Texts {
    err_prefix: &'static str,
    warn_prefix: &'static str,
    length_positive: &'static str,
    count_positive: &'static str,
    empty_charset: &'static str,
    min_simple: &'static str,
    no_consonants: &'static str,
    no_vowels: &'static str,
    no_digits: &'static str,
    no_syllables: &'static str,
    too_short: &'static str,
    no_repeat_long: &'static str,
    warn_no_repeat: &'static str,
    bits: &'static str,
    weak: &'static str,
    medium: &'static str,
    good: &'static str,
    excellent: &'static str,
    unknown_param: &'static str,
    unknown_mode: &'static str,
    bad_number: &'static str,
    need_value: &'static str,
    help: &'static str,
}

static RU: Texts = Texts {
    err_prefix: "ошибка: ",
    warn_prefix: "предупреждение: ",
    length_positive: "длина должна быть положительной",
    count_positive: "количество должно быть положительным",
    empty_charset: "набор символов пуст — включите группу или задайте --charset",
    min_simple: "простому паролю нужна длина от {n} символов",
    no_consonants: "в наборе нет согласных — нужны латинские буквы",
    no_vowels: "в наборе нет гласных (AEIOUYaeiouy)",
    no_digits: "в наборе нет цифр — в конце нужны три цифры",
    no_syllables: "нет доступных слогов",
    too_short: "для слогов нужна длина побольше — от {n} символов",
    no_repeat_long: "«без повторов»: длина {len} больше набора ({n} символов)",
    warn_no_repeat: "--no-repeat действует только в режиме random",
    bits: "стойкость: ≈ {bits} бит · {label}",
    weak: "слабая",
    medium: "средняя",
    good: "надёжная",
    excellent: "отличная",
    unknown_param: "неизвестный параметр «{value}» (см. --help)",
    unknown_mode: "неизвестный режим «{value}»: допустимо cv, ru, zh, random",
    bad_number: "ожидалось число, получено «{value}»",
    need_value: "параметру {flag} нужно значение",
    help: "\
passgen — генератор паролей: обычные случайные и «простые» слоговые

Использование:
  passgen [ОПЦИИ]

Режимы:
  -m, --mode <cv|ru|zh|random>  cv — простой пароль как в оригинале (по умолчанию);
                                ru — слоги русской фонетики латиницей;
                                zh — слоги пиньинь;
                                random — обычный случайный набор

Опции:
  -l, --length <N>              длина пароля (по умолчанию 15)
  -n, --count <K>               сколько паролей вывести (по умолчанию 1)
  -c, --charset <CHARS>         свой набор символов; перекрывает галочки групп
      --lower/--no-lower        строчные a-z (по умолчанию да)
      --upper/--no-upper        заглавные A-Z (по умолчанию да)
      --digits/--no-digits      цифры 0-9 (по умолчанию да)
      --symbols/--no-symbols    спецсимволы !@#$ (по умолчанию да)
      --no-similar              исключить похожие 0 O 1 l I
      --no-repeat               не повторять символы внутри пароля (режим random)
  -s, --seed <S>                зерно ГПСЧ для воспроизводимых результатов
      --bits                    оценка стойкости в битах (в stderr)
      --lang <ru|en|zh>         язык интерфейса (по умолчанию по локали)
  -h, --help                    эта справка
  -V, --version                 версия

Примеры:
  passgen                            один простой пароль, 15 символов
  passgen -m ru -l 16 -n 5           пять слоговых паролей «по-русски»
  passgen -m zh -l 16 -n 5           пять слоговых паролей пиньинь
  passgen -m random -l 20 -n 3       три случайных пароля
  passgen -c \"abc123\" -l 10          свой набор символов
  passgen -s 42 --bits               воспроизводимо + стойкость
",
};

static EN: Texts = Texts {
    err_prefix: "error: ",
    warn_prefix: "warning: ",
    length_positive: "length must be positive",
    count_positive: "count must be positive",
    empty_charset: "the character set is empty — enable a group or pass --charset",
    min_simple: "an easy password needs at least {n} characters",
    no_consonants: "no consonants in the set — Latin letters are required",
    no_vowels: "no vowels in the set (AEIOUYaeiouy)",
    no_digits: "no digits in the set — three digits are required at the end",
    no_syllables: "no syllables available",
    too_short: "syllables need more length — from {n} characters",
    no_repeat_long: "“no repeats”: length {len} exceeds the set ({n} characters)",
    warn_no_repeat: "--no-repeat only applies to the random mode",
    bits: "strength: ≈ {bits} bits · {label}",
    weak: "weak",
    medium: "fair",
    good: "strong",
    excellent: "excellent",
    unknown_param: "unknown option “{value}” (see --help)",
    unknown_mode: "unknown mode “{value}”: expected cv, ru, zh or random",
    bad_number: "expected a number, got “{value}”",
    need_value: "option {flag} requires a value",
    help: "\
passgen — password generator: regular random and easy-to-remember syllables

Usage:
  passgen [OPTIONS]

Modes:
  -m, --mode <cv|ru|zh|random>  cv — easy password as in the original (default);
                                ru — Russian syllables in Latin letters;
                                zh — pinyin syllables;
                                random — regular random character set

Options:
  -l, --length <N>              password length (default 15)
  -n, --count <K>               how many passwords to print (default 1)
  -c, --charset <CHARS>         custom character set; overrides group flags
      --lower/--no-lower        lowercase a-z (default yes)
      --upper/--no-upper        uppercase A-Z (default yes)
      --digits/--no-digits      digits 0-9 (default yes)
      --symbols/--no-symbols    symbols !@#$ (default yes)
      --no-similar              drop look-alikes 0 O 1 l I
      --no-repeat               no repeated characters (random mode)
  -s, --seed <S>                PRNG seed for reproducible runs
      --bits                    print the strength estimate (to stderr)
      --lang <ru|en|zh>         interface language (default from the locale)
  -h, --help                    this help
  -V, --version                 version

Examples:
  passgen                            one easy password, 15 characters
  passgen -m ru -l 16 -n 5           five Russian-syllable passwords
  passgen -m zh -l 16 -n 5           five pinyin-syllable passwords
  passgen -m random -l 20 -n 3       three random passwords
  passgen -c \"abc123\" -l 10          custom character set
  passgen -s 42 --bits               reproducible run + strength
",
};

static ZH: Texts = Texts {
    err_prefix: "错误：",
    warn_prefix: "警告：",
    length_positive: "长度必须为正数",
    count_positive: "数量必须为正数",
    empty_charset: "字符集为空——请启用分组或指定 --charset",
    min_simple: "易记密码至少需要 {n} 个字符",
    no_consonants: "字符集中没有辅音——需要拉丁字母",
    no_vowels: "字符集中没有元音（AEIOUYaeiouy）",
    no_digits: "字符集中没有数字——末尾需要三个数字",
    no_syllables: "没有可用的音节",
    too_short: "音节模式需要更长——至少 {n} 个字符",
    no_repeat_long: "「不重复」：长度 {len} 超过字符集（{n} 个字符）",
    warn_no_repeat: "--no-repeat 仅适用于 random 模式",
    bits: "强度：约 {bits} 比特 · {label}",
    weak: "弱",
    medium: "中",
    good: "强",
    excellent: "很强",
    unknown_param: "未知参数 “{value}”（见 --help）",
    unknown_mode: "未知模式 “{value}”：可用 cv、ru、zh、random",
    bad_number: "需要数字，得到 “{value}”",
    need_value: "参数 {flag} 需要值",
    help: "\
passgen — 密码生成器：普通随机密码与易记音节密码

用法：
  passgen [选项]

模式：
  -m, --mode <cv|ru|zh|random>  cv —— 与原程序相同的易记密码（默认）；
                                ru —— 俄语音节的拉丁转写；
                                zh —— 拼音音节；
                                random —— 普通随机字符

选项：
  -l, --length <N>              密码长度（默认 15）
  -n, --count <K>               输出多少个密码（默认 1）
  -c, --charset <CHARS>         自定义字符集，覆盖分组开关
      --lower/--no-lower        小写字母 a-z（默认启用）
      --upper/--no-upper        大写字母 A-Z（默认启用）
      --digits/--no-digits      数字 0-9（默认启用）
      --symbols/--no-symbols    符号 !@#$（默认启用）
      --no-similar              排除易混字符 0 O 1 l I
      --no-repeat               密码内字符不重复（random 模式）
  -s, --seed <S>                随机种子，可复现结果
      --bits                    输出强度估算（到 stderr）
      --lang <ru|en|zh>         界面语言（默认跟随系统）
  -h, --help                    帮助
  -V, --version                 版本

示例：
  passgen                           一个易记密码，15 个字符
  passgen -m ru -l 16 -n 5          五个俄语音节密码
  passgen -m zh -l 16 -n 5          五个拼音音节密码
  passgen -m random -l 20 -n 3      三个随机密码
  passgen -c \"abc123\" -l 10          自定义字符集
  passgen -s 42 --bits              可复现 + 强度
",
};

/// Подставляет значения в шаблон вида `{n}`, `{len}`, `{value}`, `{bits}`, `{label}`.
fn fill(template: &str, pairs: &[(&str, &str)]) -> String {
    let mut out = template.to_string();
    for (key, value) in pairs {
        out = out.replace(key, value);
    }
    out
}

// ---------------------------------------------------------------------------
// Генератор случайных чисел
// ---------------------------------------------------------------------------

fn splitmix64(state: &mut u64) -> u64 {
    *state = state.wrapping_add(0x9E37_79B9_7F4A_7C15);
    let mut z = *state;
    z = (z ^ (z >> 30)).wrapping_mul(0xBF58_476D_1CE4_E5B9);
    z = (z ^ (z >> 27)).wrapping_mul(0x94D0_49BB_1331_11EB);
    z ^ (z >> 31)
}

#[cfg(unix)]
fn fill_os(buf: &mut [u8]) {
    use std::io::Read;
    let mut file = std::fs::File::open("/dev/urandom").expect("не удалось открыть /dev/urandom");
    file.read_exact(buf)
        .expect("не удалось прочитать /dev/urandom");
}

#[cfg(windows)]
fn fill_os(buf: &mut [u8]) {
    const BCRYPT_USE_SYSTEM_PREFERRED_RNG: u32 = 0x0000_0002;
    let status = unsafe {
        BCryptGenRandom(
            std::ptr::null_mut(),
            buf.as_mut_ptr(),
            buf.len() as u32,
            BCRYPT_USE_SYSTEM_PREFERRED_RNG,
        )
    };
    assert_eq!(status, 0, "BCryptGenRandom failed");
}

#[cfg(windows)]
#[link(name = "bcrypt")]
extern "system" {
    fn BCryptGenRandom(
        h_algorithm: *mut core::ffi::c_void,
        pb_buffer: *mut u8,
        cb_buffer: u32,
        dw_flags: u32,
    ) -> i32;
}

struct Rng {
    state: Option<u64>,
}

impl Rng {
    fn os() -> Self {
        Rng { state: None }
    }

    fn seeded(seed: u64) -> Self {
        Rng { state: Some(seed) }
    }

    fn next_u64(&mut self) -> u64 {
        match self.state {
            Some(ref mut state) => splitmix64(state),
            None => {
                let mut buf = [0u8; 8];
                fill_os(&mut buf);
                u64::from_le_bytes(buf)
            }
        }
    }

    /// Равномерное число в `[0, n)` без смещения по модулю.
    fn below(&mut self, n: u64) -> u64 {
        assert!(n > 0, "empty character set");
        let limit = (u64::MAX / n) * n;
        loop {
            let value = self.next_u64();
            if value < limit {
                return value % n;
            }
        }
    }

    fn choice<'a, T>(&mut self, items: &'a [T]) -> &'a T {
        &items[self.below(items.len() as u64) as usize]
    }

    fn shuffle<T>(&mut self, items: &mut [T]) {
        for i in (1..items.len()).rev() {
            let j = self.below((i + 1) as u64) as usize;
            items.swap(i, j);
        }
    }
}

// ---------------------------------------------------------------------------
// Классы символов
// ---------------------------------------------------------------------------

#[derive(Default)]
struct Classes {
    lower: Vec<char>,
    upper: Vec<char>,
    digits: Vec<char>,
    others: Vec<char>,
    vowels: Vec<char>,
    consonants: Vec<char>,
}

fn classify(charset: &[char]) -> Classes {
    let mut classes = Classes::default();
    for &ch in charset {
        if ch.is_ascii_lowercase() {
            classes.lower.push(ch);
            if VOWELS.contains(ch) {
                classes.vowels.push(ch);
            } else {
                classes.consonants.push(ch);
            }
        } else if ch.is_ascii_uppercase() {
            classes.upper.push(ch);
            if VOWELS.contains(ch) {
                classes.vowels.push(ch);
            } else {
                classes.consonants.push(ch);
            }
        } else if ch.is_ascii_digit() {
            classes.digits.push(ch);
        } else {
            classes.others.push(ch);
        }
    }
    classes
}

fn build_charset(
    lower: bool,
    upper: bool,
    digits: bool,
    symbols: bool,
    no_similar: bool,
    custom: Option<&str>,
) -> Vec<char> {
    if let Some(text) = custom {
        return text.chars().collect();
    }
    let mut charset = String::new();
    if lower {
        charset.push_str(ASCII_LOWER);
    }
    if upper {
        charset.push_str(ASCII_UPPER);
    }
    if digits {
        charset.push_str(ASCII_DIGITS);
    }
    if symbols {
        charset.push_str(ASCII_SYMBOLS);
    }
    charset
        .chars()
        .filter(|ch| !(no_similar && SIMILAR.contains(*ch)))
        .collect()
}

/// Слоги выбранного языка: «ru» — русская фонетика, «zh» — пиньинь.
fn syllable_pool(kind: &str, no_similar: bool) -> Vec<String> {
    let mut out = Vec::new();
    if kind == "zh" {
        for syllable in ZH_SYLLABLE_TEXT.split_whitespace() {
            if no_similar && syllable.contains('l') {
                continue;
            }
            out.push(syllable.to_string());
        }
    } else {
        for consonant in RU_CONSONANTS.iter() {
            for vowel in RU_VOWELS.iter() {
                let syllable = format!("{}{}", consonant, vowel);
                if no_similar && syllable.contains('l') {
                    continue;
                }
                out.push(syllable);
            }
        }
    }
    out
}

// ---------------------------------------------------------------------------
// Режимы генерации
// ---------------------------------------------------------------------------

#[derive(Clone, Copy, PartialEq)]
enum Group {
    Lower,
    Upper,
    Digits,
    Others,
}

fn generate_random(
    length: usize,
    charset: &[char],
    rng: &mut Rng,
    groups: &[Group],
    no_repeat: bool,
    lang: Lang,
) -> Result<String, String> {
    let t = lang.texts();
    if charset.is_empty() {
        return Err(t.empty_charset.to_string());
    }
    if length == 0 {
        return Err(t.length_positive.to_string());
    }

    let classes = classify(charset);
    let mut pools: Vec<&Vec<char>> = Vec::new();
    for group in groups {
        let pool = match group {
            Group::Lower => &classes.lower,
            Group::Upper => &classes.upper,
            Group::Digits => &classes.digits,
            Group::Others => &classes.others,
        };
        if !pool.is_empty() {
            pools.push(pool);
        }
    }

    if no_repeat {
        if length > charset.len() {
            return Err(fill(
                t.no_repeat_long,
                &[("{len}", &length.to_string()), ("{n}", &charset.len().to_string())],
            ));
        }
        let mut used: Vec<char> = Vec::new();
        let mut result: Vec<char> = Vec::new();
        for pool in &pools {
            let available: Vec<char> = pool
                .iter()
                .copied()
                .filter(|ch| !used.contains(ch))
                .collect();
            if available.is_empty() {
                continue;
            }
            let ch = *rng.choice(&available);
            result.push(ch);
            used.push(ch);
        }
        while result.len() < length {
            let available: Vec<char> = charset
                .iter()
                .copied()
                .filter(|ch| !used.contains(ch))
                .collect();
            if available.is_empty() {
                return Err(t.empty_charset.to_string());
            }
            let ch = *rng.choice(&available);
            result.push(ch);
            used.push(ch);
        }
        rng.shuffle(&mut result);
        return Ok(result.into_iter().collect());
    }

    let mut result: Vec<char> = Vec::new();
    if !pools.is_empty() && pools.len() <= length {
        for pool in &pools {
            result.push(*rng.choice(pool));
        }
    }
    while result.len() < length {
        result.push(*rng.choice(charset));
    }
    rng.shuffle(&mut result);
    result.truncate(length);
    Ok(result.into_iter().collect())
}


/// Заглавные: 1-й символ и 1–2 случайных на нечётных позициях (1-based, с 3-й),
/// плюс по одной на каждые 4 символа длины сверх 16. Заглавными становятся
/// только буквы: спецсимволы и цифры в конце остаются как есть.
fn apply_case(password: &str, rng: &mut Rng) -> String {
    let mut chars: Vec<char> = password.to_lowercase().chars().collect();
    let candidates: Vec<usize> = (2..chars.len())
        .step_by(2)
        .filter(|&index| chars[index].is_ascii_alphabetic())
        .collect();
    let bonus = chars.len().saturating_sub(16) / 4;
    let extra = 1 + rng.below(2) as usize + bonus;
    let mut picked = candidates;
    rng.shuffle(&mut picked);
    for index in picked.into_iter().take(extra) {
        chars[index] = chars[index].to_ascii_uppercase();
    }
    if let Some(first) = chars.first_mut() {
        *first = first.to_ascii_uppercase();
    }
    chars.into_iter().collect()
}

fn generate_cv(
    length: usize,
    charset: &[char],
    rng: &mut Rng,
    lang: Lang,
) -> Result<String, String> {
    let t = lang.texts();
    if length < 4 {
        return Err(fill(t.min_simple, &[("{n}", "6")]));
    }
    let classes = classify(charset);
    if classes.consonants.is_empty() {
        return Err(t.no_consonants.to_string());
    }
    if classes.vowels.is_empty() {
        return Err(t.no_vowels.to_string());
    }
    if classes.digits.is_empty() {
        return Err(t.no_digits.to_string());
    }

    let mut parts: Vec<char> = Vec::with_capacity(length);
    for _ in 0..(length - 4) / 2 {
        parts.push(*rng.choice(&classes.consonants));
        parts.push(*rng.choice(&classes.vowels));
    }
    if (length - 4) % 2 == 1 {
        parts.push(*rng.choice(&classes.consonants));
    }
    if classes.others.is_empty() {
        parts.push(*rng.choice(&classes.consonants));
    } else {
        parts.push(*rng.choice(&classes.others));
    }
    for _ in 0..3 {
        parts.push(*rng.choice(&classes.digits));
    }

    Ok(apply_case(&parts.iter().collect::<String>(), rng))
}

fn generate_syllables(
    length: usize,
    charset: &[char],
    rng: &mut Rng,
    kind: &str,
    no_similar: bool,
    lang: Lang,
) -> Result<String, String> {
    let t = lang.texts();
    let pool = syllable_pool(kind, no_similar);
    if pool.is_empty() {
        return Err(t.no_syllables.to_string());
    }
    let classes = classify(charset);

    let mut tail = String::new();
    if !classes.others.is_empty() {
        tail.push(*rng.choice(&classes.others));
    }
    if !classes.digits.is_empty() {
        for _ in 0..3 {
            tail.push(*rng.choice(&classes.digits));
        }
    }
    let tail_len = tail.chars().count();
    if length <= tail_len + 1 {
        return Err(fill(t.too_short, &[("{n}", "6")]));
    }

    let budget = length - tail_len;
    let mut body = String::new();
    let mut guard = 0usize;
    while body.chars().count() < budget {
        guard += 1;
        if guard > 10_000 {
            return Err(t.no_syllables.to_string());
        }
        let room = budget - body.chars().count();
        let fits: Vec<&String> = pool
            .iter()
            .filter(|syllable| syllable.chars().count() <= room)
            .collect();
        if fits.is_empty() {
            // Остаток в один символ — режем слог (для ru это возможно).
            let syllable = rng.choice(&pool).clone();
            body.extend(syllable.chars().take(room));
        } else {
            body.push_str(rng.choice(&fits));
        }
    }

    Ok(apply_case(&format!("{}{}", body, tail), rng))
}

// ---------------------------------------------------------------------------
// Стойкость
// ---------------------------------------------------------------------------

fn log2(value: f64) -> f64 {
    if value > 0.0 {
        value.log2()
    } else {
        0.0
    }
}

fn entropy_bits(
    mode: &str,
    length: usize,
    charset: &[char],
    no_repeat: bool,
    no_similar: bool,
) -> f64 {
    let classes = classify(charset);
    match mode {
        "random" => {
            if charset.is_empty() {
                return 0.0;
            }
            if no_repeat {
                let mut bits = 0.0;
                for i in 0..length {
                    let remaining = charset.len().saturating_sub(i).max(1) as f64;
                    bits += log2(remaining);
                }
                bits
            } else {
                length as f64 * log2(charset.len() as f64)
            }
        }
        "cv" => {
            let pairs = (length.saturating_sub(4)) / 2;
            let mut bits =
                pairs as f64 * log2(classes.consonants.len() as f64 * classes.vowels.len() as f64);
            if (length.saturating_sub(4)) % 2 == 1 {
                bits += log2(classes.consonants.len() as f64);
            }
            let specials = if classes.others.is_empty() {
                classes.consonants.len()
            } else {
                classes.others.len()
            };
            bits += log2(specials as f64);
            bits += 3.0 * log2(classes.digits.len() as f64);
            bits
        }
        _ => {
            let tail = if classes.others.is_empty() { 0 } else { 1 }
                + if classes.digits.is_empty() { 0 } else { 3 };
            let per_syllable = if mode == "zh" { 3.4 } else { 2.5 };
            let count = ((length.saturating_sub(tail)) as f64 / per_syllable).ceil();
            let mut bits = count * log2(syllable_pool(mode, no_similar).len() as f64);
            bits += log2(classes.others.len() as f64);
            bits += 3.0 * log2(classes.digits.len() as f64);
            bits
        }
    }
}

fn strength_label(bits: f64, lang: Lang) -> &'static str {
    let t = lang.texts();
    if bits >= 80.0 {
        t.excellent
    } else if bits >= 60.0 {
        t.good
    } else if bits >= 40.0 {
        t.medium
    } else {
        t.weak
    }
}

// ---------------------------------------------------------------------------
// Разбор аргументов
// ---------------------------------------------------------------------------

struct Options {
    mode: String,
    length: usize,
    count: usize,
    charset: Option<String>,
    lower: bool,
    upper: bool,
    digits: bool,
    symbols: bool,
    no_similar: bool,
    no_repeat: bool,
    seed: Option<u64>,
    bits: bool,
    lang: Lang,
}

enum Parsed {
    Run(Options),
    Help,
    Version,
}

fn scan_lang(argv: &[String]) -> Option<Lang> {
    let mut index = 0;
    while index < argv.len() {
        let arg = argv[index].as_str();
        if arg == "--lang" {
            if let Some(value) = argv.get(index + 1) {
                return Lang::from_code(value);
            }
        } else if let Some(value) = arg.strip_prefix("--lang=") {
            return Lang::from_code(value);
        }
        index += 1;
    }
    None
}

fn take_value(
    argv: &[String],
    index: &mut usize,
    inline: Option<&str>,
    flag: &str,
    lang: Lang,
) -> Result<String, String> {
    if let Some(value) = inline {
        return Ok(value.to_string());
    }
    *index += 1;
    match argv.get(*index) {
        Some(value) => Ok(value.clone()),
        None => Err(fill(lang.texts().need_value, &[("{flag}", flag)])),
    }
}

fn parse_args(argv: &[String], lang: Lang) -> Result<Parsed, String> {
    let t = lang.texts();
    let mut options = Options {
        mode: "cv".to_string(),
        length: 15,
        count: 1,
        charset: None,
        lower: true,
        upper: true,
        digits: true,
        symbols: true,
        no_similar: false,
        no_repeat: false,
        seed: None,
        bits: false,
        lang,
    };

    let mut index = 0;
    while index < argv.len() {
        let raw = argv[index].clone();
        let (flag, inline): (&str, Option<&str>) = match raw.split_once('=') {
            Some((name, value)) if name.starts_with("--") => (name, Some(value)),
            _ => (raw.as_str(), None),
        };

        match flag {
            "-h" | "--help" => return Ok(Parsed::Help),
            "-V" | "--version" => return Ok(Parsed::Version),
            "-m" | "--mode" => {
                let value = take_value(argv, &mut index, inline, flag, lang)?;
                match value.as_str() {
                    "cv" | "ru" | "zh" | "random" => options.mode = value,
                    _ => {
                        return Err(fill(t.unknown_mode, &[("{value}", value.as_str())]))
                    }
                }
            }
            "-l" | "--length" => {
                let value = take_value(argv, &mut index, inline, flag, lang)?;
                options.length = value
                    .parse::<usize>()
                    .map_err(|_| fill(t.bad_number, &[("{value}", value.as_str())]))?;
            }
            "-n" | "--count" => {
                let value = take_value(argv, &mut index, inline, flag, lang)?;
                options.count = value
                    .parse::<usize>()
                    .map_err(|_| fill(t.bad_number, &[("{value}", value.as_str())]))?;
            }
            "-c" | "--charset" => {
                options.charset = Some(take_value(argv, &mut index, inline, flag, lang)?);
            }
            "--lower" => options.lower = true,
            "--no-lower" => options.lower = false,
            "--upper" => options.upper = true,
            "--no-upper" => options.upper = false,
            "--digits" => options.digits = true,
            "--no-digits" => options.digits = false,
            "--symbols" => options.symbols = true,
            "--no-symbols" => options.symbols = false,
            "--no-similar" => options.no_similar = true,
            "--no-repeat" => options.no_repeat = true,
            "-s" | "--seed" => {
                let value = take_value(argv, &mut index, inline, flag, lang)?;
                options.seed = Some(
                    value
                        .parse::<u64>()
                        .map_err(|_| fill(t.bad_number, &[("{value}", value.as_str())]))?,
                );
            }
            "--bits" => options.bits = true,
            "--lang" => {
                let value = take_value(argv, &mut index, inline, flag, lang)?;
                match Lang::from_code(&value) {
                    Some(parsed) => options.lang = parsed,
                    None => {
                        return Err(fill(t.unknown_param, &[("{value}", value.as_str())]))
                    }
                }
            }
            other => return Err(fill(t.unknown_param, &[("{value}", other)])),
        }
        index += 1;
    }
    Ok(Parsed::Run(options))
}

// ---------------------------------------------------------------------------
// Точка входа
// ---------------------------------------------------------------------------

/// Ошибка с префиксом на языке интерфейса: возвращается как (текст, код).
fn fail(lang: Lang, message: String) -> (String, i32) {
    (format!("{}{}", lang.texts().err_prefix, message), 2)
}

fn run() -> Result<(), (String, i32)> {
    let argv: Vec<String> = std::env::args().skip(1).collect();
    let lang = scan_lang(&argv).unwrap_or_else(Lang::detect);

    let options = match parse_args(&argv, lang) {
        Ok(Parsed::Help) => {
            print!("{}", lang.texts().help);
            return Ok(());
        }
        Ok(Parsed::Version) => {
            println!("passgen {}", VERSION);
            return Ok(());
        }
        Ok(Parsed::Run(options)) => options,
        Err(message) => return Err(fail(lang, message)),
    };

    let t = options.lang.texts();
    let lang = options.lang;

    if options.length == 0 {
        return Err(fail(lang, t.length_positive.to_string()));
    }
    if options.count == 0 {
        return Err(fail(lang, t.count_positive.to_string()));
    }

    let charset = build_charset(
        options.lower,
        options.upper,
        options.digits,
        options.symbols,
        options.no_similar,
        options.charset.as_deref(),
    );
    if charset.is_empty() {
        return Err(fail(lang, t.empty_charset.to_string()));
    }

    if options.mode != "random" && options.length < 6 {
        return Err(fail(lang, fill(t.min_simple, &[("{n}", "6")])));
    }
    if options.no_repeat && options.mode != "random" {
        eprintln!("{}{}", t.warn_prefix, t.warn_no_repeat);
    }

    let mut rng = match options.seed {
        Some(seed) => Rng::seeded(seed),
        None => Rng::os(),
    };

    let mut groups: Vec<Group> = Vec::new();
    if options.lower {
        groups.push(Group::Lower);
    }
    if options.upper {
        groups.push(Group::Upper);
    }
    if options.digits {
        groups.push(Group::Digits);
    }
    if options.symbols {
        groups.push(Group::Others);
    }

    for _ in 0..options.count {
        let password = match options.mode.as_str() {
            "random" => generate_random(
                options.length,
                &charset,
                &mut rng,
                &groups,
                options.no_repeat,
                lang,
            ),
            "cv" => generate_cv(options.length, &charset, &mut rng, lang),
            kind => generate_syllables(
                options.length,
                &charset,
                &mut rng,
                kind,
                options.no_similar,
                lang,
            ),
        };
        match password {
            Ok(value) => println!("{}", value),
            Err(message) => return Err(fail(lang, message)),
        }
    }

    if options.bits {
        let bits = entropy_bits(
            &options.mode,
            options.length,
            &charset,
            options.no_repeat,
            options.no_similar,
        );
        eprintln!(
            "{}",
            fill(
                t.bits,
                &[
                    ("{bits}", &format!("{:.0}", bits)),
                    ("{label}", strength_label(bits, lang)),
                ],
            )
        );
    }
    Ok(())
}

fn main() {
    match run() {
        Ok(()) => {}
        Err((message, code)) => {
            eprintln!("{}", message);
            process::exit(code);
        }
    }
}

// ---------------------------------------------------------------------------
// Тесты
// ---------------------------------------------------------------------------

#[cfg(test)]
mod tests {
    use super::*;

    fn charset_default() -> Vec<char> {
        build_charset(true, true, true, true, false, None)
    }

    #[test]
    fn cv_has_exact_length_and_case_positions() {
        let charset = charset_default();
        for length in [6usize, 7, 8, 15, 30, 128] {
            let mut rng = Rng::seeded(42);
            for _ in 0..50 {
                let password = generate_cv(length, &charset, &mut rng, Lang::Ru).unwrap();
                assert_eq!(password.chars().count(), length, "длина {}", length);
                let chars: Vec<char> = password.chars().collect();
                assert!(chars[0].is_ascii_uppercase(), "1-й символ заглавный");
                for (index, ch) in chars.iter().enumerate() {
                    if ch.is_ascii_uppercase() {
                        assert_eq!(index % 2, 0, "заглавная на чётной позиции: {}", password);

                    }
                }
            }
        }
    }

    #[test]
    fn capitals_follow_the_rule() {
        let charset = charset_default();
        for (length, low, high) in [(16usize, 2usize, 3usize), (20, 3, 4), (24, 4, 5)] {
            let mut rng = Rng::seeded(9);
            for _ in 0..200 {
                let password =
                    generate_syllables(length, &charset, &mut rng, "zh", false, Lang::Zh).unwrap();
                let chars: Vec<char> = password.chars().collect();
                assert!(chars[0].is_ascii_uppercase());
                let upper = chars.iter().filter(|ch| ch.is_ascii_uppercase()).count();
                assert!(
                    (low..=high).contains(&upper),
                    "{}: {} заглавных в {}",
                    length,
                    upper,
                    password
                );
                for (index, ch) in chars.iter().enumerate() {
                    if ch.is_ascii_uppercase() {
                        assert_eq!(index % 2, 0, "чётная позиция: {}", password);
                    }
                }
            }
        }
    }

    #[test]
    fn cv_tail_is_special_plus_digits() {
        let charset = charset_default();
        let mut rng = Rng::seeded(7);
        let password = generate_cv(15, &charset, &mut rng, Lang::En).unwrap();
        let chars: Vec<char> = password.chars().collect();
        assert!(ASCII_DIGITS.contains(chars[14]) && ASCII_DIGITS.contains(chars[13]));
        assert!(ASCII_DIGITS.contains(chars[12]));
        assert!(ASCII_SYMBOLS.contains(chars[11]));
    }

    #[test]
    fn ru_has_no_digraphs() {
        let charset = charset_default();
        let mut rng = Rng::seeded(1);
        for _ in 0..200 {
            let password =
                generate_syllables(16, &charset, &mut rng, "ru", false, Lang::Ru).unwrap();
            let lower = password.to_lowercase();
            for bad in ["hh", "sh", "ch", "zh", "kh", "ts"] {
                assert!(!lower.contains(bad), "диграф {} в {}", bad, password);
            }
            assert_eq!(password.chars().count(), 16);
        }
    }

    #[test]
    fn zh_syllables_look_like_pinyin() {
        let charset = charset_default();
        let mut rng = Rng::seeded(11);
        let password =
            generate_syllables(16, &charset, &mut rng, "zh", false, Lang::Zh).unwrap();
        assert_eq!(password.chars().count(), 16);
        let lower = password.to_lowercase();
        assert!(lower.chars().any(|c| c.is_ascii_alphabetic()));
        assert!(password.chars().next().unwrap().is_ascii_uppercase());
    }

    #[test]
    fn random_respects_groups_and_uniqueness() {
        let charset = charset_default();
        let mut rng = Rng::seeded(3);
        let groups = vec![Group::Lower, Group::Upper, Group::Digits, Group::Others];
        for _ in 0..100 {
            let password =
                generate_random(16, &charset, &mut rng, &groups, false, Lang::Ru).unwrap();
            assert_eq!(password.chars().count(), 16);
            assert!(password.chars().any(|c| c.is_ascii_lowercase()));
            assert!(password.chars().any(|c| c.is_ascii_uppercase()));
            assert!(password.chars().any(|c| c.is_ascii_digit()));
            assert!(password.chars().any(|c| !c.is_ascii_alphanumeric()));
        }

        let unique = generate_random(10, &charset, &mut rng, &groups, true, Lang::Ru).unwrap();
        let mut chars: Vec<char> = unique.chars().collect();
        let total = chars.len();
        chars.sort_unstable();
        chars.dedup();
        assert_eq!(chars.len(), total, "символы не должны повторяться");
    }

    #[test]
    fn seeded_runs_are_reproducible() {
        let charset = charset_default();
        let mut first = Rng::seeded(12345);
        let mut second = Rng::seeded(12345);
        let a = generate_random(20, &charset, &mut first, &[], false, Lang::Ru).unwrap();
        let b = generate_random(20, &charset, &mut second, &[], false, Lang::Ru).unwrap();
        assert_eq!(a, b);
    }

    #[test]
    fn no_repeat_rejects_too_long() {
        let mut rng = Rng::seeded(1);
        let err = generate_random(10, &['a', 'b', 'c'], &mut rng, &[], true, Lang::Ru)
            .unwrap_err();
        assert!(err.contains("больше набора"));
    }

    #[test]
    fn zh_body_ends_with_a_whole_syllable() {
        let charset = charset_default();
        let mut rng = Rng::seeded(5);
        for _ in 0..200 {
            let password =
                generate_syllables(16, &charset, &mut rng, "zh", false, Lang::Zh).unwrap();
            let body: String = password.chars().take(password.chars().count() - 4).collect();
            assert!(!body.ends_with('h'), "обрубок слога: {}", password);
        }
    }

    #[test]
    fn messages_follow_language() {
        assert_eq!(Lang::Ru.texts().weak, "слабая");
        assert_eq!(Lang::En.texts().weak, "weak");
        assert_eq!(Lang::Zh.texts().weak, "弱");
        assert_eq!(fill("{n}!", &[("{n}", "5")]), "5!");
    }
}
