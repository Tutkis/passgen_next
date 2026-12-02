# passgen — генератор паролей (Rust CLI)

Один статический бинарник, без зависимостей и без интернета. Четыре режима:
обычный случайный и три «простых» слоговых, которые легко продиктовать
по телефону и запомнить.

Та же логика, что в Python-версии (ветка [`clip`](https://github.com/tutkis/passgen_next/tree/clip))
и в веб-версии (ветка [`main`](https://github.com/tutkis/passgen_next)).

**Документация:** [English](README.md) · [中文](README.zh.md)

## Установка

Готовые сборки — на странице [Releases](https://github.com/tutkis/passgen_next/releases):

| Файл | Платформа |
|---|---|
| `passgen-windows-x86.exe` | Windows, 32-бит (x86) |
| `passgen-windows-x64.exe` | Windows, 64-бит |
| `passgen-linux-x86` | Linux, 32-бит (статический musl) |
| `passgen-linux-x64` | Linux, 64-бит (статический musl) |

```bash
# Linux
curl -L -o passgen https://github.com/tutkis/passgen_next/releases/latest/download/passgen-linux-x64
chmod +x passgen && sudo mv passgen /usr/local/bin/

# Windows (PowerShell)
Invoke-WebRequest -Uri https://github.com/tutkis/passgen_next/releases/latest/download/passgen-windows-x86.exe -OutFile passgen.exe
```

К релизу прилагается `SHA256SUMS.txt`:

```bash
sha256sum -c SHA256SUMS.txt --ignore-missing
```

Из исходников: `cargo build --release` (Rust 1.70+). Внешних крейтов нет,
сборка проходит офлайн; профиль релиза — `opt-level="z"`, LTO, `strip`,
`panic="abort"`.

## Быстрый старт

```bash
passgen                          # простой пароль, 15 символов
passgen -m ru -l 16 -n 5         # пять слоговых «русских» паролей
passgen -m zh -l 16 -n 5         # пять слоговых паролей пиньинь
passgen -m random -l 20 -n 3     # три случайных пароля
passgen -m random --no-symbols --no-similar -l 12
passgen -c "abc123" -l 10        # полностью свой набор
passgen -s 42 --bits             # воспроизводимо + стойкость в битах
```

```
$ passgen -m ru -n 3
ZekyalyufuP+343
FyulOpuxyuB)196
KemyarijizE>912
```

## Режимы

| Режим | Что получается | Для чего |
|---|---|---|
| `cv` (по умолчанию) | пары «согласная+гласная», спецсимвол и три цифры; 1-й символ заглавный и ещё 1–2 случайных на нечётных позициях с 3-й: `QyfuKahuvoh~624` | как в оригинальном passgen.exe |
| `ru` | слоги русской речи латиницей: «ка-ро-ве» → `karove`, «ча-ша» → `cawa`; в конце спецсимвол и три цифры | набрать вручную, запомнить |
| `zh` | слоги пиньинь: «чжун-го» → `zhongguo`; в конце спецсимвол и три цифры | набрать вручную, запомнить |
| `random` | N независимых случайных символов, по одному из каждой выбранной группы | менеджер паролей, ключи |

## Опции

| Ключ | Значение |
|---|---|
| `-m, --mode <cv\|ru\|zh\|random>` | режим генерации (по умолчанию `cv`) |
| `-l, --length <N>` | длина пароля (по умолчанию 15) |
| `-n, --count <K>` | сколько паролей вывести (по умолчанию 1) |
| `-c, --charset <CHARS>` | свой набор символов; перекрывает галочки групп |
| `--lower` / `--no-lower` | строчные `a-z`, по умолчанию включены |
| `--upper` / `--no-upper` | заглавные `A-Z`, по умолчанию включены |
| `--digits` / `--no-digits` | цифры `0-9`, по умолчанию включены |
| `--symbols` / `--no-symbols` | спецсимволы `!@#$…`, по умолчанию включены |
| `--no-similar` | исключить похожие `0 O 1 l I` (из слогов убирается `l`) |
| `--no-repeat` | не повторять символы внутри пароля (только `random`) |
| `-s, --seed <S>` | зерно ГПСЧ — воспроизводимые серии |
| `--bits` | оценка стойкости в битах (в stderr) |
| `--lang <ru\|en\|zh>` | язык интерфейса (по умолчанию по локали) |
| `-h, --help` | справка на выбранном языке |
| `-V, --version` | версия |

Без `--seed` случайность берётся из ОС (`BCryptGenRandom` в Windows,
`/dev/urandom` в Linux) с отбраковкой значений — без смещения по модулю.
С `--seed` используется детерминированный SplitMix64.

## Как устроены «простые» режимы

1. Набор символов делится на классы: гласные `AEIOUYaeiouy`, согласные,
   цифры, «прочее».
2. `cv` собирает пары «согласная+гласная», затем спецсимвол и три цифры;
   `ru` и `zh` берут слоги из языковых таблиц.
3. Весь пароль в нижний регистр, затем расставляются заглавные: 1-й символ,
   1–2 случайных на нечётных позициях начиная с 3-й и ещё по одной на каждые
   4 символа длины сверх 16 (при 16 символах это 2–3 заглавных, при 24 — 4–5).

Транслитерация — строго одна латинская буква на согласную, диграфов нет:
б b, в v, г g, д d, ж j, з z, к k, л l, м m, н n, п p, р r, с s, т t, ф f,
х h, ц q, ч c, ш w, щ x; гласные а a, е e, и i, о o, у u, ы y, ю yu, я ya.

## Коды возврата

| Код | Значение |
|---|---|
| `0` | успех |
| `2` | ошибка в параметрах — например, простой пароль короче 6 символов или набор без согласных, гласных, цифр |

## Ссылки

- Python-версия: ветка [`clip`](https://github.com/tutkis/passgen_next/tree/clip)
- Веб-версия (офлайн-PWA): ветка [`main`](https://github.com/tutkis/passgen_next) · [сайт](https://tutkis.github.io/passgen_next/)
- Вики: [tutkis/passgen_next/wiki](https://github.com/tutkis/passgen_next/wiki)
- Оригинальная идея: [realstealer/passgen](https://github.com/realstealer/passgen)

## Лицензия

[MIT](LICENSE) © 2026 Tutkis
