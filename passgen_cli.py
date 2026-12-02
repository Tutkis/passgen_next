#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""passgen_cli.py — генератор паролей: обычный и «простой» (слоговый).

Программа выросла из реверса оригинального passgen.exe
(https://github.com/realstealer/passgen). Ниже — что удалось
восстановить из бинарника и что из этого воспроизведено здесь.

=====================================================================
ЧТО БЫЛО ВОССТАНОВЛЕНО ИЗ passgen.exe
=====================================================================
Форма TForm2 («Генератор паролей») содержит:

  * Edit1      — набор символов, по умолчанию
                 "23456789ABCDEFGHKMNPRSTUVWXYZabcdefghikmnprstuvwxyz*-="
                 (исключены похожие 0, 1, I, J, L, O, Q, j, l, o, q);
  * ComboBox1  — длины 6, 8, 10, 15, 30, 48, 64, 128, 256, 512, 1024
                 (по умолчанию 15);
  * CheckBox1  — «Упрощенные пароли», по умолчанию включён;
  * Button1    — «re-gen»: сразу 10 вариантов, клик по варианту копирует его.

Все обработчики (FormCreate, CheckBox1Click, ComboBox1Click, Edit1Change)
сводятся к TForm2.Button1Click @0x61779C, который в цикле вызывает либо
sub_617A74 (упрощённый режим), либо sub_617980 (обычный).

--- Обычный режим (sub_617980 @0x617980) ------------------------------
  для i = 1..N:  пароль += charset[ Random(Length(charset)) ]
  Никакой фильтрации классов и регистра — просто N случайных символов.

--- Упрощённый режим (sub_617A74 @0x617A74) ---------------------------
  Шаг 1. charset разбивается на 4 списка по 256-битным маскам
         (@0x617F30 гласные, @0x617F50 согласные, @0x617F70 цифры),
         четвёртый список — «прочее» (всё, что не попало в маски):

           гласные   : AEIOUYaeiouy
           согласные : BCDFGHJKLMNPQRSTVWXZbcdfghjklmnpqrstvwxz
           цифры     : 0123456789

  Шаг 2. Сборка строго в таком порядке:
           pairs = (N - 4) // 2
           pairs раз: согласная + гласная
           если (N - 4) нечётно: +1 согласная
           +1 символ из «прочего» (если таких нет — согласная)
           +3 случайные цифры
         Итого всегда ровно N символов.

  Шаг 3. Весь пароль в нижний регистр (LowerCase), затем ПЕРВЫЙ и
         СЕДЬМОЙ символы — в верхний (UpCase). Отсюда «фирменный» вид
         ZydaniBaped=926: слог-слово, спецсимвол, три цифры.
         Если длина < 7, седьмого символа нет — второй апкейс не делается
         (в оригинале там читается нулевой терминатор, т.е. баг).

=====================================================================
ЧТО ДОБАВЛЕНО СВЕРХ ОРИГИНАЛА
=====================================================================
  * режим «random» — тот же обычный режим, но с галочками групп символов:
    можно гарантировать хотя бы один символ из каждой выбранной группы
    (строчные, заглавные, цифры, спецсимволы), как в современных
    генераторах;
  * режим «ru» — те же слоги, но из русской фонетики латиницей:
    «ка-ро-ве» -> «karove», «ча-ша» -> «cawa» (каждая согласная —
    одна латинская буква, без диграфов). Слово читается и запоминается,
    а спецсимвол и три цифры в конце держат стойкость;
  * фильтр похожих символов (0 O 1 l I), запрет повторов, свой набор;
  * оценка стойкости в битах (--bits).

=====================================================================
ПРИМЕРЫ
=====================================================================
  python passgen_cli.py                          # простой пароль, 15 символов
  python passgen_cli.py -m ru -l 16 -n 5         # 5 слоговых «русских» паролей
  python passgen_cli.py -m random -l 20 -n 3     # обычные случайные пароли
  python passgen_cli.py -m random --no-symbols --no-similar -l 12
  python passgen_cli.py -c "abc123" -m random -l 10   # полностью свой набор
  python passgen_cli.py -s 42 --bits             # воспроизводимо + стойкость

Коды возврата: 0 — успех, 2 — ошибка в параметрах.
"""

from __future__ import annotations

import argparse
import math
import random
import sys

# ---------------------------------------------------------------------------
# Константы
# ---------------------------------------------------------------------------

# Набор символов по умолчанию — ровно как Edit1.Text в passgen.exe.
DEFAULT_CHARSET = "23456789ABCDEFGHKMNPRSTUVWXYZabcdefghikmnprstuvwxyz*-="

ASCII_LOWER = "abcdefghijklmnopqrstuvwxyz"
ASCII_UPPER = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"
ASCII_DIGITS = "0123456789"
ASCII_SYMBOLS = "!@#$%^&*()-_=+[]{};:,.<>?/~|"

# Символы, которые легко спутать при наборе глазами.
SIMILAR = frozenset("0O1lI")

# Классы символов — ровно как 256-битные маски @0x617F30 / 0x617F50 / 0x617F70.
VOWELS = frozenset("AEIOUYaeiouy")
CONSONANTS = frozenset("BCDFGHJKLMNPQRSTVWXZbcdfghjklmnpqrstvwxz")
DIGITS = frozenset("0123456789")

# Длины из ComboBox1 — подсказка в --help.
PRESET_LENGTHS = (6, 8, 10, 15, 30, 48, 64, 128, 256, 512, 1024)

# Транслитерация русских слогов: согласная + гласная -> латиница.
# Каждая русская согласная — ровно одна латинская буква, без диграфов
# (ч=c, ш=w, щ=x, ж=j, х=h, ц=q вместо ch/sh/shch/zh/kh/ts):
#   б b, в v, г g, д d, ж j, з z, к k, л l, м m, н n, п p, р r, с s,
#   т t, ф f, х h, ц q, ч c, ш w, щ x
RU_CONSONANTS = ("b", "v", "g", "d", "j", "z", "k", "l", "m", "n",
                 "p", "r", "s", "t", "f", "h", "q", "c", "w", "x")
RU_VOWELS = ("a", "e", "i", "o", "u", "y", "yu", "ya")
RU_SYLLABLES = tuple(c + v for c in RU_CONSONANTS for v in RU_VOWELS)


# ---------------------------------------------------------------------------
# Вспомогательное
# ---------------------------------------------------------------------------

def make_rng(seed: int | None):
    """ГПСЧ: с зерном — воспроизводимый Random, без зерна — системный."""
    return random.Random(seed) if seed is not None else random.SystemRandom()


def _lower_ascii(text: str) -> str:
    """LowerCase из System.SysUtils: понижает только латинские A-Z."""
    return "".join(chr(ord(c) + 32) if "A" <= c <= "Z" else c for c in text)


def _upper_ascii_char(ch: str) -> str:
    """UpCase из System.SysUtils: повышает только латинские a-z."""
    return chr(ord(ch) - 32) if "a" <= ch <= "z" else ch


def build_charset(*, lower: bool = True, upper: bool = True, digits: bool = True,
                  symbols: bool = True, no_similar: bool = False,
                  custom: str | None = None) -> str:
    """Собирает набор символов из галочек либо из готовой строки.

    ``custom`` перекрывает галочки: что вписали, из того и генерируем.
    """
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
    """Разбивает набор на классы — как маски в sub_617A74.

    Возвращает словарь с ключами ``lower``, ``upper``, ``digits``,
    ``others`` (всё, что не буква и не цифра), ``vowels``, ``consonants``.
    Порядок символов сохраняется, как в исходной строке.
    """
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


def ru_syllables(no_similar: bool = False) -> tuple[str, ...]:
    """Слоги «ка-ро-ве» латиницей: ``karove``, ``shchukha`` и т.п."""
    if no_similar:
        return tuple(s for s in RU_SYLLABLES if "l" not in s)
    return RU_SYLLABLES


# ---------------------------------------------------------------------------
# Режимы генерации
# ---------------------------------------------------------------------------

def generate_random(length: int, charset: str, rng, *,
                    groups: tuple[str, ...] = (), no_repeat: bool = False) -> str:
    """Обычный режим: ``length`` независимых случайных символов.

    ``groups`` — именованные классы (``lower``, ``upper``, ``digits``,
    ``others``), из каждого в пароль гарантированно попадает хотя бы один
    символ. ``no_repeat`` — не повторять символы внутри пароля.
    """
    if not charset:
        raise ValueError("набор символов пуст — отметьте группу или впишите свой набор")
    if length <= 0:
        raise ValueError("длина должна быть положительной")

    classes = classify(charset)
    pools = [classes[name] for name in groups if classes[name]]

    if no_repeat:
        if length > len(charset):
            raise ValueError(
                f"«без повторов»: длина {length} больше набора ({len(charset)} символов)"
            )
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


def generate_cv(length: int, charset: str, rng) -> str:
    """Упрощённый режим оригинала (sub_617A74): слоги + спецсимвол + 3 цифры.

    Раскладка: ``pairs = (length - 4) // 2`` пар «согласная+гласная»,
    при нечётном остатке одна согласная, один символ из «прочего»
    (или согласная, если прочих нет), три цифры. Затем весь пароль в
    нижний регистр, 1-й и 7-й символы — заглавные.
    """
    if length < 4:
        raise ValueError("упрощённому режиму нужна длина >= 4 (в оригинале минимум 6)")

    classes = classify(charset)
    vowels, consonants = classes["vowels"], classes["consonants"]
    digits, others = classes["digits"], classes["others"]

    if not consonants:
        raise ValueError("в наборе нет согласных — нужны латинские буквы")
    if not vowels:
        raise ValueError("в наборе нет гласных (AEIOUYaeiouy)")
    if not digits:
        raise ValueError("в наборе нет цифр — в конце нужны три цифры")

    parts: list[str] = []
    for _ in range((length - 4) // 2):
        parts.append(rng.choice(consonants))
        parts.append(rng.choice(vowels))
    if (length - 4) % 2:
        parts.append(rng.choice(consonants))
    parts.append(rng.choice(others) if others else rng.choice(consonants))
    parts.extend(rng.choice(digits) for _ in range(3))

    password = _lower_ascii("".join(parts))
    password = _upper_ascii_char(password[0]) + password[1:]
    if len(password) >= 7:
        password = password[:6] + _upper_ascii_char(password[6]) + password[7:]
    return password


def generate_ru(length: int, charset: str, rng, *, no_similar: bool = False) -> str:
    """Слоговый режим на русской фонетике латиницей: «ка-ро-ве» -> «karove».

    Слоги заполняют длину за вычетом хвоста: спецсимвол (если в наборе есть
    «прочие») и три цифры (если есть цифры). Последний слог может обрезаться,
    чтобы длина была ровно ``length``. Первая буква — заглавная.
    """
    syllables = ru_syllables(no_similar)
    if not syllables:
        raise ValueError("нет доступных слогов")

    classes = classify(charset)
    tail: list[str] = []
    if classes["others"]:
        tail.append(rng.choice(classes["others"]))
    if classes["digits"]:
        tail.extend(rng.choice(classes["digits"]) for _ in range(3))

    budget = length - len(tail)
    if budget < 2:
        raise ValueError("для слогов нужна длина побольше — от 6 символов")

    chunks: list[str] = []
    filled = 0
    while filled < budget:
        syllable = rng.choice(syllables)
        room = budget - filled
        piece = syllable if len(syllable) <= room else syllable[:room]
        chunks.append(piece)
        filled += len(piece)

    password = ("".join(chunks) + "".join(tail)).lower()
    return _upper_ascii_char(password[0]) + password[1:]


# ---------------------------------------------------------------------------
# Стойкость
# ---------------------------------------------------------------------------

def entropy_bits(mode: str, length: int, charset: str, *,
                 no_repeat: bool = False, no_similar: bool = False) -> float:
    """Грубая оценка энтропии пароля в битах.

    Для случайного режима — ``length * log2(|алфавит|)`` (при ``no_repeat``
    произведение убывающих размеров); для слоговых режимов — энтропия
    слогов плюс хвост из цифр и спецсимвола.
    """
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

    tail = (1 if classes["others"] else 0) + (3 if classes["digits"] else 0)
    syllable_count = math.ceil(max(length - tail, 0) / 2.5)
    bits = syllable_count * lg(len(ru_syllables(no_similar)))
    bits += lg(len(classes["others"]))
    bits += 3 * lg(len(classes["digits"]))
    return bits


def strength_label(bits: float) -> str:
    """Человеческая оценка стойкости по числу бит."""
    if bits >= 80:
        return "отличная"
    if bits >= 60:
        return "надёжная"
    if bits >= 40:
        return "средняя"
    return "слабая"


# ---------------------------------------------------------------------------
# CLI
# ---------------------------------------------------------------------------

def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="passgen_cli.py",
        description=(
            "Генератор паролей: обычные случайные и «простые» слоговые, "
            "которые легко запомнить. Алгоритм слогового режима восстановлен "
            "из оригинального passgen.exe (github.com/realstealer/passgen)."
        ),
        epilog=(
            "примеры:\n"
            "  passgen_cli.py                        один простой пароль, 15 символов\n"
            "  passgen_cli.py -m ru -l 16 -n 5       пять слоговых паролей «по-русски»\n"
            "  passgen_cli.py -m random -l 20 -n 3   три случайных пароля\n"
            "  passgen_cli.py -m random --no-symbols --no-similar -l 12\n"
            "  passgen_cli.py -c \"abc123\" -l 10      свой набор символов\n"
            "  passgen_cli.py -s 42 --bits           воспроизводимо + стойкость\n"
            "\nнабор символов по умолчанию (как Edit1 в passgen.exe):\n  "
            + DEFAULT_CHARSET
            + "\nдлины из оригинального выпадающего списка: "
            + ", ".join(map(str, PRESET_LENGTHS))
        ),
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )

    parser.add_argument(
        "-m", "--mode", choices=("cv", "ru", "random"), default="cv",
        help="режим: cv — простой пароль как в оригинале (по умолчанию); "
             "ru — слоги русской фонетики латиницей; random — обычный случайный набор",
    )
    parser.add_argument(
        "-l", "--length", type=int, default=15, metavar="N",
        help="длина пароля в символах (по умолчанию 15)",
    )
    parser.add_argument(
        "-n", "--count", type=int, default=1, metavar="K",
        help="сколько паролей вывести (по умолчанию 1)",
    )
    parser.add_argument(
        "-c", "--charset", default=None, metavar="CHARS",
        help="свой набор символов; перекрывает галочки групп",
    )

    groups = parser.add_argument_group("группы символов")
    for name, text in (("lower", "строчные a-z"), ("upper", "заглавные A-Z"),
                       ("digits", "цифры 0-9"), ("symbols", "спецсимволы !@#$")):
        groups.add_argument(
            f"--{name}", action=argparse.BooleanOptionalAction, default=True,
            help=f"использовать {text} (по умолчанию да)",
        )

    parser.add_argument(
        "--no-similar", action="store_true",
        help="исключить похожие символы 0 O 1 l I",
    )
    parser.add_argument(
        "--no-repeat", action="store_true",
        help="не повторять символы внутри пароля (только режим random)",
    )
    parser.add_argument(
        "-s", "--seed", type=int, default=None, metavar="S",
        help="зерно ГПСЧ для воспроизводимых результатов",
    )
    parser.add_argument(
        "--bits", action="store_true",
        help="показать оценку стойкости в битах (в stderr)",
    )
    return parser


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)

    if args.length <= 0:
        print("ошибка: длина должна быть положительной", file=sys.stderr)
        return 2
    if args.count <= 0:
        print("ошибка: количество должно быть положительным", file=sys.stderr)
        return 2

    charset = build_charset(
        lower=args.lower, upper=args.upper, digits=args.digits,
        symbols=args.symbols, no_similar=args.no_similar, custom=args.charset,
    )
    if not charset:
        print("ошибка: набор символов пуст — включите группу или задайте -c",
              file=sys.stderr)
        return 2

    if args.mode in ("cv", "ru") and args.length < 6:
        print("ошибка: простому паролю нужна длина от 6 символов", file=sys.stderr)
        return 2
    if args.no_repeat and args.mode != "random":
        print("предупреждение: --no-repeat действует только в режиме random",
              file=sys.stderr)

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
                    no_repeat=args.no_repeat,
                )
            elif args.mode == "cv":
                password = generate_cv(args.length, charset, rng)
            else:
                password = generate_ru(
                    args.length, charset, rng, no_similar=args.no_similar,
                )
            print(password)
    except ValueError as exc:
        print(f"ошибка: {exc}", file=sys.stderr)
        return 2

    if args.bits:
        bits = entropy_bits(
            args.mode, args.length, charset,
            no_repeat=args.no_repeat, no_similar=args.no_similar,
        )
        print(f"стойкость: ≈ {bits:.0f} бит · {strength_label(bits)}", file=sys.stderr)
    return 0


if __name__ == "__main__":
    sys.exit(main())
