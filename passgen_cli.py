#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""passgen_cli.py — генератор паролей: обычный и «простые» слоговые.

Три режима: random (N случайных символов), cv (пары «согласная+гласная»,
как в оригинальном passgen.exe), ru и zh — слоги русской фонетики и пиньинь
латиницей. Интерфейс на русском, английском и китайском (--lang).

Алгоритм cv восстановлен из оригинального passgen.exe
(https://github.com/realstealer/passgen):

  * Edit1 — набор символов "23456789ABCDEFGHKMNPRSTUVWXYZabcdefghikmnprstuvwxyz*-=";
  * ComboBox1 — длины 6, 8, 10, 15, 30, 48, 64, 128, 256, 512, 1024 (по умолчанию 15);
  * CheckBox1 — «Упрощенные пароли», включён; Button1 «re-gen» выдаёт 10 вариантов.

  Обычный режим (sub_617980): пароль += charset[Random(Length(charset))], N раз.

  Упрощённый режим (sub_617A74): набор делится масками на гласные
  (AEIOUYaeiouy), согласные, цифры и «прочее»; собираются pairs=(N-4)//2 пар
  «согласная+гласная», при нечётном остатке — одна согласная, затем один символ
  из «прочего» (или согласная) и три цифры. Всё в нижний регистр, затем
  заглавными становятся 1-й символ и 1–2 случайных на нечётных позициях
  начиная с 3-й, плюс по одной на каждые 4 символа длины сверх 16.

Сверх оригинала: галочки групп символов, фильтр похожих (0 O 1 l I), запрет
повторов, свой набор, seed, слоги ru/zh и оценка стойкости в битах.

Коды возврата: 0 — успех, 2 — ошибка в параметрах.
"""

from __future__ import annotations

import argparse
import math
import os
import random
import sys

# ---------------------------------------------------------------------------
# Наборы символов
# ---------------------------------------------------------------------------

DEFAULT_CHARSET = "23456789ABCDEFGHKMNPRSTUVWXYZabcdefghikmnprstuvwxyz*-="

ASCII_LOWER = "abcdefghijklmnopqrstuvwxyz"
ASCII_UPPER = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"
ASCII_DIGITS = "0123456789"
ASCII_SYMBOLS = "!@#$%^&*()-_=+[]{};:,.<>?/~|"

SIMILAR = frozenset("0O1lI")
VOWELS = frozenset("AEIOUYaeiouy")

PRESET_LENGTHS = (6, 8, 10, 15, 30, 48, 64, 128, 256, 512, 1024)

# Русские слоги: одна латинская буква на согласную.
RU_CONSONANTS = ("b", "v", "g", "d", "j", "z", "k", "l", "m", "n",
                 "p", "r", "s", "t", "f", "h", "q", "c", "w", "x")
RU_VOWELS = ("a", "e", "i", "o", "u", "y", "yu", "ya")
RU_SYLLABLES = tuple(c + v for c in RU_CONSONANTS for v in RU_VOWELS)

# Слоги пиньинь без тонов.
ZH_SYLLABLES = tuple("""
a ai an ang ao ba bai ban bang bao bei ben beng bi bian biao bie bin bing bo bu
ca cai can cang cao ce cen ceng cha chai chan chang chao che chen cheng chi chong chou
chu chua chuai chuan chuang chui chun chuo ci cong cou cu cuan cui cun cuo
da dai dan dang dao de dei deng di dia dian diao die ding diu dong dou du duan dui dun duo
e ei en eng er fa fan fang fei fen feng fo fou fu
ga gai gan gang gao ge gei gen geng gong gou gu gua guai guan guang gui gun guo
ha hai han hang hao he hei hen heng hong hou hu hua huai huan huang hui hun huo
ji jia jian jiang jiao jie jin jing jiu ju juan jue jun
ka kai kan kang kao ke ken keng kong kou ku kua kuai kuan kuang kui kun kuo
la lai lan lang lao le lei leng li lia lian liang liao lie lin ling liu lo long lou lu luan lun luo lv lve
ma mai man mang mao me mei men meng mi mian miao mie min ming miu mo mou mu
na nai nan nang nao ne nei nen neng ni nian niang niao nie nin ning niu nong nou nu nuan nuo nv nve
o ou pa pai pan pang pao pei pen peng pi pian piao pie pin ping po pou pu
qi qia qian qiang qiao qie qin qing qiu qu quan que qun
ran rang rao re ren reng ri rong rou ru ruan rui run ruo
sa sai san sang sao se sen seng sha shai shan shang shao she shei shen sheng shi shou
shu shua shuai shuan shuang shui shun shuo si song sou su suan sui sun suo
ta tai tan tang tao te teng ti tian tiao tie ting tong tou tu tuan tui tun tuo
wa wai wan wang wei wen weng wo wu
xi xia xian xiang xiao xie xin xing xiong xiu xu xuan xue xun
ya yan yang yao ye yi yin ying yo yong you yu yuan yue yun
za zai zan zang zao ze zei zen zeng zha zhai zhan zhang zhao zhe zhen zheng zhi
zhong zhou zhu zhua zhuai zhuan zhuang zhui zhun zhuo zi zong zou zu zuan zui zun zuo
""".split())

LANGS = ("ru", "en", "zh")

# ---------------------------------------------------------------------------
# Тексты интерфейса
# ---------------------------------------------------------------------------

HELP_HEAD = {
    "ru": "passgen — генератор паролей: обычные случайные и «простые» слоговые",
    "en": "passgen — password generator: regular random and easy-to-remember syllables",
    "zh": "passgen — 密码生成器：普通随机密码与易记音节密码",
}

HELP_BODY = {
    "ru": """Использование:
  passgen_cli.py [ОПЦИИ]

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
  -V, --version                 версия""",
    "en": """Usage:
  passgen_cli.py [OPTIONS]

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
  -V, --version                 version""",
    "zh": """用法：
  passgen_cli.py [选项]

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
  -V, --version                 版本""",
}

HELP_TAIL = {
    "ru": """Примеры:
  passgen_cli.py                        один простой пароль, 15 символов
  passgen_cli.py -m ru -l 16 -n 5       пять слоговых паролей «по-русски»
  passgen_cli.py -m zh -l 16 -n 5       пять слоговых паролей пиньинь
  passgen_cli.py -m random -l 20 -n 3   три случайных пароля
  passgen_cli.py -c "abc123" -l 10      свой набор символов
  passgen_cli.py -s 42 --bits           воспроизводимо + стойкость

Набор символов по умолчанию:
  {charset}
Длины из оригинального списка: {lengths}""",
    "en": """Examples:
  passgen_cli.py                        one easy password, 15 characters
  passgen_cli.py -m ru -l 16 -n 5       five Russian-syllable passwords
  passgen_cli.py -m zh -l 16 -n 5       five pinyin-syllable passwords
  passgen_cli.py -m random -l 20 -n 3   three random passwords
  passgen_cli.py -c "abc123" -l 10      custom character set
  passgen_cli.py -s 42 --bits           reproducible run + strength

Default character set:
  {charset}
Lengths from the original drop-down: {lengths}""",
    "zh": """示例：
  passgen_cli.py                        一个易记密码，15 个字符
  passgen_cli.py -m ru -l 16 -n 5       五个俄语音节密码
  passgen_cli.py -m zh -l 16 -n 5       五个拼音音节密码
  passgen_cli.py -m random -l 20 -n 3   三个随机密码
  passgen_cli.py -c "abc123" -l 10      自定义字符集
  passgen_cli.py -s 42 --bits           可复现 + 强度

默认字符集：
  {charset}
原程序的长度列表：{lengths}""",
}

STR = {
    "ru": {
        "err_prefix": "ошибка: ",
        "warn_prefix": "предупреждение: ",
        "length_positive": "длина должна быть положительной",
        "count_positive": "количество должно быть положительным",
        "empty_charset": "набор символов пуст — включите группу или задайте --charset",
        "min_simple": "простому паролю нужна длина от {n} символов",
        "no_consonants": "в наборе нет согласных — нужны латинские буквы",
        "no_vowels": "в наборе нет гласных (AEIOUYaeiouy)",
        "no_digits": "в наборе нет цифр — в конце нужны три цифры",
        "no_syllables": "нет доступных слогов",
        "too_short": "для слогов нужна длина побольше — от {n} символов",
        "no_repeat_long": "«без повторов»: длина {length} больше набора ({n} символов)",
        "warn_no_repeat": "--no-repeat действует только в режиме random",
        "bits": "стойкость: ≈ {bits} бит · {label}",
        "weak": "слабая",
        "medium": "средняя",
        "good": "надёжная",
        "excellent": "отличная",
    },
    "en": {
        "err_prefix": "error: ",
        "warn_prefix": "warning: ",
        "length_positive": "length must be positive",
        "count_positive": "count must be positive",
        "empty_charset": "the character set is empty — enable a group or pass --charset",
        "min_simple": "an easy password needs at least {n} characters",
        "no_consonants": "no consonants in the set — Latin letters are required",
        "no_vowels": "no vowels in the set (AEIOUYaeiouy)",
        "no_digits": "no digits in the set — three digits are required at the end",
        "no_syllables": "no syllables available",
        "too_short": "syllables need more length — from {n} characters",
        "no_repeat_long": "“no repeats”: length {length} exceeds the set ({n} characters)",
        "warn_no_repeat": "--no-repeat only applies to the random mode",
        "bits": "strength: ≈ {bits} bits · {label}",
        "weak": "weak",
        "medium": "fair",
        "good": "strong",
        "excellent": "excellent",
    },
    "zh": {
        "err_prefix": "错误：",
        "warn_prefix": "警告：",
        "length_positive": "长度必须为正数",
        "count_positive": "数量必须为正数",
        "empty_charset": "字符集为空——请启用分组或指定 --charset",
        "min_simple": "易记密码至少需要 {n} 个字符",
        "no_consonants": "字符集中没有辅音——需要拉丁字母",
        "no_vowels": "字符集中没有元音（AEIOUYaeiouy）",
        "no_digits": "字符集中没有数字——末尾需要三个数字",
        "no_syllables": "没有可用的音节",
        "too_short": "音节模式需要更长——至少 {n} 个字符",
        "no_repeat_long": "「不重复」：长度 {length} 超过字符集（{n} 个字符）",
        "warn_no_repeat": "--no-repeat 仅适用于 random 模式",
        "bits": "强度：约 {bits} 比特 · {label}",
        "weak": "弱",
        "medium": "中",
        "good": "强",
        "excellent": "很强",
    },
}

VERSION = "0.3.0"


def msg(lang: str, key: str, **kwargs) -> str:
    """Строка интерфейса на выбранном языке."""
    text = STR[lang].get(key) or STR["en"].get(key) or key
    return text.format(**kwargs) if kwargs else text


def detect_lang() -> str:
    """Язык интерфейса по локали (ru/zh, иначе английский)."""
    raw = " ".join(
        filter(None, (os.environ.get("LC_ALL"), os.environ.get("LANG"),
                      os.environ.get("LANGUAGE")))
    ).lower()
    if not raw:
        try:
            import locale
            raw = (locale.getlocale()[0] or "").lower()
        except Exception:  # noqa: BLE001 — локаль может быть недоступна
            raw = ""
    if raw.startswith("ru") or "russian" in raw:
        return "ru"
    if raw.startswith("zh") or "chinese" in raw:
        return "zh"
    return "en"


# ---------------------------------------------------------------------------
# Случайность и наборы
# ---------------------------------------------------------------------------

def make_rng(seed: int | None):
    """ГПСЧ: с зерном — воспроизводимый Random, без зерна — системный."""
    return random.Random(seed) if seed is not None else random.SystemRandom()


def build_charset(*, lower: bool = True, upper: bool = True, digits: bool = True,
                  symbols: bool = True, no_similar: bool = False,
                  custom: str | None = None) -> str:
    if custom:
        return custom
    charset = ""
    if lower:
        charset += ASCII_LOWER
    if upper:
        charset += ASCII_UPPER
    if digits:
        charset += ASCII_DIGITS
    if symbols:
        charset += ASCII_SYMBOLS
    if no_similar:
        charset = "".join(ch for ch in charset if ch not in SIMILAR)
    return charset


def classify(charset: str) -> dict[str, list[str]]:
    """Классы символов: строчные, заглавные, цифры, прочее, гласные, согласные."""
    classes: dict[str, list[str]] = {
        "lower": [], "upper": [], "digits": [], "others": [],
        "vowels": [], "consonants": [],
    }
    for ch in charset:
        if "a" <= ch <= "z":
            classes["lower"].append(ch)
            (classes["vowels"] if ch in VOWELS else classes["consonants"]).append(ch)
        elif "A" <= ch <= "Z":
            classes["upper"].append(ch)
            (classes["vowels"] if ch in VOWELS else classes["consonants"]).append(ch)
        elif "0" <= ch <= "9":
            classes["digits"].append(ch)
        else:
            classes["others"].append(ch)
    return classes


def syllable_pool(kind: str, no_similar: bool) -> tuple[str, ...]:
    """Слоги выбранного языка; с no_similar убираем «l» (похожа на 1)."""
    pool = ZH_SYLLABLES if kind == "zh" else RU_SYLLABLES
    if no_similar:
        return tuple(s for s in pool if "l" not in s)
    return pool


# ---------------------------------------------------------------------------
# Генерация
# ---------------------------------------------------------------------------

def generate_random(length: int, charset: str, rng, *, groups: tuple[str, ...] = (),
                    no_repeat: bool = False, lang: str = "ru") -> str:
    if not charset:
        raise ValueError(msg(lang, "empty_charset"))
    if length <= 0:
        raise ValueError(msg(lang, "length_positive"))

    classes = classify(charset)
    pools = [classes[name] for name in groups if classes[name]]

    if no_repeat:
        if length > len(charset):
            raise ValueError(msg(lang, "no_repeat_long", length=length, n=len(charset)))
        used: set[str] = set()
        result: list[str] = []
        for pool in pools:
            available = [ch for ch in pool if ch not in used]
            if not available:
                continue
            ch = rng.choice(available)
            result.append(ch)
            used.add(ch)
        while len(result) < length:
            ch = rng.choice([c for c in charset if c not in used])
            result.append(ch)
            used.add(ch)
        rng.shuffle(result)
        return "".join(result)

    result = []
    if pools and len(pools) <= length:
        result.extend(rng.choice(pool) for pool in pools)
    result.extend(rng.choice(charset) for _ in range(length - len(result)))
    rng.shuffle(result)
    return "".join(result[:length])


def apply_case(password: str, rng) -> str:
    """Расставляет заглавные: 1-й символ и 1–2 случайных на нечётных позициях
    (считая с 1, начиная с 3-й), плюс по одной на каждые 4 символа длины сверх 16.

    Позиции нумеруются с нуля: подходящие индексы — чётные, начиная с 2
    (1-based 3, 5, 7, …). Заглавными становятся только буквы.
    """
    chars = list(password.lower())
    candidates = [i for i in range(2, len(chars), 2) if chars[i].isalpha()]
    extra = rng.randint(1, 2) + max(0, (len(chars) - 16) // 4)
    for index in rng.sample(candidates, min(extra, len(candidates))):
        chars[index] = chars[index].upper()
    chars[0] = chars[0].upper()
    return "".join(chars)


def generate_cv(length: int, charset: str, rng, *, lang: str = "ru") -> str:
    """Упрощённый режим оригинала: пары, спецсимвол, три цифры."""
    if length < 4:
        raise ValueError(msg(lang, "min_simple", n=6))

    classes = classify(charset)
    vowels, consonants = classes["vowels"], classes["consonants"]
    digits, others = classes["digits"], classes["others"]

    if not consonants:
        raise ValueError(msg(lang, "no_consonants"))
    if not vowels:
        raise ValueError(msg(lang, "no_vowels"))
    if not digits:
        raise ValueError(msg(lang, "no_digits"))

    parts: list[str] = []
    for _ in range((length - 4) // 2):
        parts.append(rng.choice(consonants))
        parts.append(rng.choice(vowels))
    if (length - 4) % 2:
        parts.append(rng.choice(consonants))
    parts.append(rng.choice(others) if others else rng.choice(consonants))
    parts.extend(rng.choice(digits) for _ in range(3))

    return apply_case("".join(parts), rng)


def generate_syllables(length: int, charset: str, rng, *, kind: str = "ru",
                       no_similar: bool = False, lang: str = "ru") -> str:
    """Слоговый пароль: слоги + спецсимвол + три цифры."""
    syllables = syllable_pool(kind, no_similar)
    if not syllables:
        raise ValueError(msg(lang, "no_syllables"))

    classes = classify(charset)
    tail: list[str] = []
    if classes["others"]:
        tail.append(rng.choice(classes["others"]))
    if classes["digits"]:
        tail.extend(rng.choice(classes["digits"]) for _ in range(3))

    budget = length - len(tail)
    if budget < 2:
        raise ValueError(msg(lang, "too_short", n=6))

    chunks: list[str] = []
    filled = 0
    while filled < budget:
        room = budget - filled
        fits = [s for s in syllables if len(s) <= room]
        if fits:
            piece = rng.choice(fits)
        else:  # остаток в один символ — режем слог (для ru это возможно)
            piece = rng.choice(syllables)[:room]
        chunks.append(piece)
        filled += len(piece)

    return apply_case("".join(chunks) + "".join(tail), rng)


# ---------------------------------------------------------------------------
# Стойкость
# ---------------------------------------------------------------------------

def entropy_bits(mode: str, length: int, charset: str, *, no_repeat: bool = False,
                 no_similar: bool = False) -> float:
    classes = classify(charset)
    lg = lambda n: math.log2(n) if n > 0 else 0.0  # noqa: E731

    if mode == "random":
        if not charset:
            return 0.0
        if no_repeat:
            return sum(lg(max(len(charset) - i, 1)) for i in range(length))
        return length * lg(len(charset))

    if mode == "cv":
        pairs = max((length - 4) // 2, 0)
        bits = pairs * lg(len(classes["consonants"]) * len(classes["vowels"]))
        if (length - 4) % 2:
            bits += lg(len(classes["consonants"]))
        bits += lg(len(classes["others"]) or len(classes["consonants"]))
        bits += 3 * lg(len(classes["digits"]))
        return bits

    kind = "zh" if mode == "zh" else "ru"
    tail = (1 if classes["others"] else 0) + (3 if classes["digits"] else 0)
    per_syllable = 3.4 if kind == "zh" else 2.5
    count = math.ceil(max(length - tail, 0) / per_syllable)
    bits = count * lg(len(syllable_pool(kind, no_similar)))
    bits += lg(len(classes["others"]))
    bits += 3 * lg(len(classes["digits"]))
    return bits


def strength_label(bits: float, lang: str = "ru") -> str:
    if bits >= 80:
        return msg(lang, "excellent")
    if bits >= 60:
        return msg(lang, "good")
    if bits >= 40:
        return msg(lang, "medium")
    return msg(lang, "weak")


# ---------------------------------------------------------------------------
# CLI
# ---------------------------------------------------------------------------

def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="passgen_cli.py", add_help=False)
    parser.add_argument("-m", "--mode", choices=("cv", "ru", "zh", "random"), default="cv")
    parser.add_argument("-l", "--length", type=int, default=15, metavar="N")
    parser.add_argument("-n", "--count", type=int, default=1, metavar="K")
    parser.add_argument("-c", "--charset", default=None, metavar="CHARS")
    for name in ("lower", "upper", "digits", "symbols"):
        parser.add_argument(f"--{name}", action=argparse.BooleanOptionalAction,
                            default=True)
    parser.add_argument("--no-similar", action="store_true")
    parser.add_argument("--no-repeat", action="store_true")
    parser.add_argument("-s", "--seed", type=int, default=None, metavar="S")
    parser.add_argument("--bits", action="store_true")
    parser.add_argument("--lang", choices=LANGS, default=None)
    parser.add_argument("-h", "--help", action="store_true")
    parser.add_argument("-V", "--version", action="store_true")
    return parser


def print_help(lang: str) -> None:
    lengths = ", ".join(map(str, PRESET_LENGTHS))
    print(HELP_HEAD[lang])
    print()
    print(HELP_BODY[lang])
    print()
    print(HELP_TAIL[lang].format(charset=DEFAULT_CHARSET, lengths=lengths))


def main(argv: list[str] | None = None) -> int:
    argv = list(sys.argv[1:] if argv is None else argv)
    lang = detect_lang()

    # Язык нужен до разбора остальных аргументов — ищем его вручную.
    for index, arg in enumerate(argv):
        if arg == "--lang" and index + 1 < len(argv) and argv[index + 1] in LANGS:
            lang = argv[index + 1]
        elif arg.startswith("--lang=") and arg.split("=", 1)[1] in LANGS:
            lang = arg.split("=", 1)[1]

    parser = build_parser()
    if "-h" in argv or "--help" in argv:
        print_help(lang)
        return 0
    if "-V" in argv or "--version" in argv:
        print(f"passgen_cli.py {VERSION}")
        return 0

    args = parser.parse_args(argv)
    if args.lang:
        lang = args.lang

    if args.length <= 0:
        print(msg(lang, "err_prefix") + msg(lang, "length_positive"), file=sys.stderr)
        return 2
    if args.count <= 0:
        print(msg(lang, "err_prefix") + msg(lang, "count_positive"), file=sys.stderr)
        return 2

    charset = build_charset(
        lower=args.lower, upper=args.upper, digits=args.digits,
        symbols=args.symbols, no_similar=args.no_similar, custom=args.charset,
    )
    if not charset:
        print(msg(lang, "err_prefix") + msg(lang, "empty_charset"), file=sys.stderr)
        return 2

    if args.mode != "random" and args.length < 6:
        print(msg(lang, "err_prefix") + msg(lang, "min_simple", n=6), file=sys.stderr)
        return 2
    if args.no_repeat and args.mode != "random":
        print(msg(lang, "warn_prefix") + msg(lang, "warn_no_repeat"), file=sys.stderr)

    rng = make_rng(args.seed)
    groups = tuple(
        name for name in ("lower", "upper", "digits", "others")
        if getattr(args, "symbols" if name == "others" else name, True)
    )

    try:
        for _ in range(args.count):
            if args.mode == "random":
                password = generate_random(
                    args.length, charset, rng, groups=groups,
                    no_repeat=args.no_repeat, lang=lang,
                )
            elif args.mode == "cv":
                password = generate_cv(args.length, charset, rng, lang=lang)
            else:
                password = generate_syllables(
                    args.length, charset, rng, kind=args.mode,
                    no_similar=args.no_similar, lang=lang,
                )
            print(password)
    except ValueError as exc:
        print(msg(lang, "err_prefix") + str(exc), file=sys.stderr)
        return 2

    if args.bits:
        bits = entropy_bits(
            args.mode, args.length, charset,
            no_repeat=args.no_repeat, no_similar=args.no_similar,
        )
        print(msg(lang, "bits", bits=round(bits),
                  label=strength_label(bits, lang)), file=sys.stderr)
    return 0


if __name__ == "__main__":
    sys.exit(main())
