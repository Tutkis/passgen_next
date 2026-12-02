//! passgen — генератор паролей: обычные случайные и «простые» слоговые.
//!
//! Три режима:
//!   cv     — пары «согласная+гласная», спецсимвол и три цифры, 1-й и 7-й
//!            символы заглавные (как в оригинальном passgen.exe);
//!   ru     — слоги русской фонетики латиницей: «ка-ро-ве» -> `karove`,
//!            каждая согласная — одна латинская буква, без диграфов;
//!   random — N независимых случайных символов, по одному из каждой
//!            выбранной группы (строчные, заглавные, цифры, спецсимволы).
//!
//! Без `--seed` случайность берётся из ОС: `BCryptGenRandom` на Windows,
//! `/dev/urandom` на Unix. С `--seed` используется воспроизводимый SplitMix64.
//! Внешних зависимостей нет.

use std::process;

const VERSION: &str = env!("CARGO_PKG_VERSION");

// Набор символов по умолчанию — как Edit1 в оригинальном passgen.exe.
const DEFAULT_CHARSET: &str = "23456789ABCDEFGHKMNPRSTUVWXYZabcdefghikmnprstuvwxyz*-=";

const ASCII_LOWER: &str = "abcdefghijklmnopqrstuvwxyz";
const ASCII_UPPER: &str = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const ASCII_DIGITS: &str = "0123456789";
const ASCII_SYMBOLS: &str = "!@#$%^&*()-_=+[]{};:,.<>?/~|";

// Похожие символы, которые легко спутать при наборе.
const SIMILAR: &str = "0O1lI";

// Классы символов.
const VOWELS: &str = "AEIOUYaeiouy";
const CONSONANTS: &str = "BCDFGHJKLMNPQRSTVWXZbcdfghjklmnpqrstvwxz";

// Транслитерация русских слогов: по одной латинской букве на согласную.
//   б b, в v, г g, д d, ж j, з z, к k, л l, м m, н n, п p, р r, с s,
//   т t, ф f, х h, ц q, ч c, ш w, щ x
const RU_CONSONANTS: [&str; 20] = [
    "b", "v", "g", "d", "j", "z", "k", "l", "m", "n", "p", "r", "s", "t", "f", "h", "q", "c", "w",
    "x",
];
const RU_VOWELS: [&str; 8] = ["a", "e", "i", "o", "u", "y", "yu", "ya"];

const HELP: &str = "\
passgen — генератор паролей: обычные случайные и «простые» слоговые

Использование:
  passgen [ОПЦИИ]

Режимы:
  -m, --mode <cv|ru|random>   cv — простой пароль как в оригинале (по умолчанию);
                              ru — слоги русской фонетики латиницей;
                              random — обычный случайный набор

Опции:
  -l, --length <N>            длина пароля (по умолчанию 15)
  -n, --count <K>             сколько паролей вывести (по умолчанию 1)
  -c, --charset <CHARS>       свой набор символов; перекрывает галочки групп
      --lower/--no-lower      строчные a-z (по умолчанию да)
      --upper/--no-upper      заглавные A-Z (по умолчанию да)
      --digits/--no-digits    цифры 0-9 (по умолчанию да)
      --symbols/--no-symbols  спецсимволы !@#$ (по умолчанию да)
      --no-similar            исключить похожие 0 O 1 l I
      --no-repeat             не повторять символы внутри пароля (режим random)
  -s, --seed <S>              зерно ГПСЧ для воспроизводимых результатов
      --bits                  оценка стойкости в битах (в stderr)
  -h, --help                  эта справка
  -V, --version               версия

Примеры:
  passgen                            один простой пароль, 15 символов
  passgen -m ru -l 16 -n 5           пять слоговых паролей «по-русски»
  passgen -m random -l 20 -n 3       три случайных пароля
  passgen -m random --no-symbols --no-similar -l 12
  passgen -c \"abc123\" -l 10          свой набор символов
  passgen -s 42 --bits               воспроизводимо + стойкость

Набор символов по умолчанию:
  23456789ABCDEFGHKMNPRSTUVWXYZabcdefghikmnprstuvwxyz*-=
";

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
    let mut file =
        std::fs::File::open("/dev/urandom").expect("не удалось открыть /dev/urandom");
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
    assert_eq!(status, 0, "BCryptGenRandom завершился с ошибкой");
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
        assert!(n > 0, "пустой набор символов");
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

fn ru_syllables(no_similar: bool) -> Vec<String> {
    let mut out = Vec::with_capacity(RU_CONSONANTS.len() * RU_VOWELS.len());
    for consonant in RU_CONSONANTS.iter() {
        for vowel in RU_VOWELS.iter() {
            let syllable = format!("{}{}", consonant, vowel);
            if no_similar && syllable.contains('l') {
                continue;
            }
            out.push(syllable);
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
) -> Result<String, String> {
    if charset.is_empty() {
        return Err("набор символов пуст — отметьте группу или впишите свой набор".into());
    }
    if length == 0 {
        return Err("длина должна быть положительной".into());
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
            return Err(format!(
                "«без повторов»: длина {} больше набора ({} символов)",
                length,
                charset.len()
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
                return Err("не хватает уникальных символов в наборе".into());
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

fn generate_cv(length: usize, charset: &[char], rng: &mut Rng) -> Result<String, String> {
    if length < 4 {
        return Err("упрощённому режиму нужна длина >= 4 (в оригинале минимум 6)".into());
    }
    let classes = classify(charset);
    if classes.consonants.is_empty() {
        return Err("в наборе нет согласных — нужны латинские буквы".into());
    }
    if classes.vowels.is_empty() {
        return Err("в наборе нет гласных (AEIOUYaeiouy)".into());
    }
    if classes.digits.is_empty() {
        return Err("в наборе нет цифр — в конце нужны три цифры".into());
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

    let mut password: Vec<char> = parts.iter().map(|ch| ch.to_ascii_lowercase()).collect();
    password[0] = password[0].to_ascii_uppercase();
    if password.len() >= 7 {
        password[6] = password[6].to_ascii_uppercase();
    }
    Ok(password.into_iter().collect())
}

fn generate_ru(
    length: usize,
    charset: &[char],
    rng: &mut Rng,
    no_similar: bool,
) -> Result<String, String> {
    let syllables = ru_syllables(no_similar);
    if syllables.is_empty() {
        return Err("нет доступных слогов".into());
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
        return Err("для слогов нужна длина побольше — от 6 символов".into());
    }

    let budget = length - tail_len;
    let mut body = String::new();
    let mut guard = 0usize;
    while body.chars().count() < budget {
        guard += 1;
        if guard > 10_000 {
            return Err("не удалось собрать слоговое слово нужной длины".into());
        }
        let syllable = rng.choice(&syllables).clone();
        let room = budget - body.chars().count();
        if syllable.chars().count() <= room {
            body.push_str(&syllable);
        } else {
            body.extend(syllable.chars().take(room));
        }
    }

    let combined = format!("{}{}", body, tail).to_lowercase();
    let mut chars: Vec<char> = combined.chars().collect();
    chars[0] = chars[0].to_ascii_uppercase();
    Ok(chars.into_iter().collect())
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

fn entropy_bits(mode: &str, length: usize, charset: &[char], no_repeat: bool, no_similar: bool) -> f64 {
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
            let mut bits = pairs as f64
                * log2(classes.consonants.len() as f64 * classes.vowels.len() as f64);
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
            let syllable_count = ((length.saturating_sub(tail)) as f64 / 2.5).ceil();
            let mut bits = syllable_count * log2(ru_syllables(no_similar).len() as f64);
            bits += log2(classes.others.len() as f64);
            bits += 3.0 * log2(classes.digits.len() as f64);
            bits
        }
    }
}

fn strength_label(bits: f64) -> &'static str {
    if bits >= 80.0 {
        "отличная"
    } else if bits >= 60.0 {
        "надёжная"
    } else if bits >= 40.0 {
        "средняя"
    } else {
        "слабая"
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
}

enum Parsed {
    Run(Options),
    Help,
    Version,
}

fn take_value(
    argv: &[String],
    index: &mut usize,
    inline: Option<&str>,
    flag: &str,
) -> Result<String, String> {
    if let Some(value) = inline {
        return Ok(value.to_string());
    }
    *index += 1;
    match argv.get(*index) {
        Some(value) => Ok(value.clone()),
        None => Err(format!("параметру {} нужно значение", flag)),
    }
}

fn parse_args(argv: &[String]) -> Result<Parsed, String> {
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
                let value = take_value(argv, &mut index, inline, flag)?;
                match value.as_str() {
                    "cv" | "ru" | "random" => options.mode = value,
                    _ => {
                        return Err(format!(
                            "неизвестный режим «{}»: допустимо cv, ru, random",
                            value
                        ))
                    }
                }
            }
            "-l" | "--length" => {
                let value = take_value(argv, &mut index, inline, flag)?;
                options.length = value
                    .parse::<usize>()
                    .map_err(|_| format!("длина должна быть числом, получено «{}»", value))?;
            }
            "-n" | "--count" => {
                let value = take_value(argv, &mut index, inline, flag)?;
                options.count = value
                    .parse::<usize>()
                    .map_err(|_| format!("количество должно быть числом, получено «{}»", value))?;
            }
            "-c" | "--charset" => {
                options.charset = Some(take_value(argv, &mut index, inline, flag)?);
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
                let value = take_value(argv, &mut index, inline, flag)?;
                options.seed = Some(
                    value
                        .parse::<u64>()
                        .map_err(|_| format!("зерно должно быть числом, получено «{}»", value))?,
                );
            }
            "--bits" => options.bits = true,
            other => return Err(format!("неизвестный параметр «{}» (см. --help)", other)),
        }
        index += 1;
    }
    Ok(Parsed::Run(options))
}

// ---------------------------------------------------------------------------
// Точка входа
// ---------------------------------------------------------------------------

fn run() -> Result<(), (String, i32)> {
    let argv: Vec<String> = std::env::args().skip(1).collect();

    let options = match parse_args(&argv) {
        Ok(Parsed::Help) => {
            print!("{}", HELP);
            return Ok(());
        }
        Ok(Parsed::Version) => {
            println!("passgen {}", VERSION);
            return Ok(());
        }
        Ok(Parsed::Run(options)) => options,
        Err(message) => return Err((message, 2)),
    };

    if options.length == 0 {
        return Err(("длина должна быть положительной".to_string(), 2));
    }
    if options.count == 0 {
        return Err(("количество должно быть положительным".to_string(), 2));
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
        return Err((
            "набор символов пуст — включите группу или задайте --charset".to_string(),
            2,
        ));
    }

    if (options.mode == "cv" || options.mode == "ru") && options.length < 6 {
        return Err((
            "простому паролю нужна длина от 6 символов".to_string(),
            2,
        ));
    }
    if options.no_repeat && options.mode != "random" {
        eprintln!("предупреждение: --no-repeat действует только в режиме random");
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
            ),
            "cv" => generate_cv(options.length, &charset, &mut rng),
            _ => generate_ru(options.length, &charset, &mut rng, options.no_similar),
        };
        match password {
            Ok(value) => println!("{}", value),
            Err(message) => return Err((message, 2)),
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
        eprintln!("стойкость: ≈ {:.0} бит · {}", bits, strength_label(bits));
    }
    Ok(())
}

fn main() {
    match run() {
        Ok(()) => {}
        Err((message, code)) => {
            eprintln!("ошибка: {}", message);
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
                let password = generate_cv(length, &charset, &mut rng).unwrap();
                assert_eq!(password.chars().count(), length, "длина {}", length);
                let chars: Vec<char> = password.chars().collect();
                assert!(chars[0].is_ascii_uppercase(), "1-й символ заглавный");
                if length >= 7 {
                    assert!(chars[6].is_ascii_uppercase(), "7-й символ заглавный");
                }
            }
        }
    }

    #[test]
    fn cv_tail_is_special_plus_digits() {
        let charset = charset_default();
        let mut rng = Rng::seeded(7);
        let password = generate_cv(15, &charset, &mut rng).unwrap();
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
            let password = generate_ru(16, &charset, &mut rng, false).unwrap();
            let lower = password.to_lowercase();
            for bad in ["hh", "sh", "ch", "zh", "kh", "ts"] {
                assert!(!lower.contains(bad), "диграф {} в {}", bad, password);
            }
            assert_eq!(password.chars().count(), 16);
        }
    }

    #[test]
    fn random_respects_groups_and_uniqueness() {
        let charset = charset_default();
        let mut rng = Rng::seeded(3);
        let groups = vec![Group::Lower, Group::Upper, Group::Digits, Group::Others];
        for _ in 0..100 {
            let password = generate_random(16, &charset, &mut rng, &groups, false).unwrap();
            assert_eq!(password.chars().count(), 16);
            assert!(password.chars().any(|c| c.is_ascii_lowercase()));
            assert!(password.chars().any(|c| c.is_ascii_uppercase()));
            assert!(password.chars().any(|c| c.is_ascii_digit()));
            assert!(password.chars().any(|c| !c.is_ascii_alphanumeric()));
        }

        let unique = generate_random(10, &charset, &mut rng, &groups, true).unwrap();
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
        let a = generate_random(20, &charset, &mut first, &[], false).unwrap();
        let b = generate_random(20, &charset, &mut second, &[], false).unwrap();
        assert_eq!(a, b);
    }

    #[test]
    fn no_repeat_rejects_too_long() {
        let mut rng = Rng::seeded(1);
        let err = generate_random(10, &['a', 'b', 'c'], &mut rng, &[], true).unwrap_err();
        assert!(err.contains("больше набора"));
    }
}
