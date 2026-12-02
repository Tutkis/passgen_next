# passgen — генератор паролей (Rust CLI)

Один статический бинарник, без зависимостей и без интернета. Три режима:
обычный случайный и два «простых» слоговых, которые легко продиктовать
и запомнить.

Та же логика, что в Python-версии (ветка [`clip`](https://github.com/tutkis/passgen_next/tree/clip))
и в веб-версии (ветка [`main`](https://github.com/tutkis/passgen_next)).

## Установка

Готовые сборки — в [Releases](../../releases):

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

Из исходников: `cargo build --release` (нужен Rust 1.70+).

## Быстрый старт

```bash
passgen                          # простой пароль, 15 символов
passgen -m ru -l 16 -n 5         # пять слоговых «русских» паролей
passgen -m random -l 20 -n 3     # три случайных пароля
passgen -m random --no-symbols --no-similar -l 12
passgen -c "abc123" -l 10        # полностью свой набор
passgen -s 42 --bits             # воспроизводимо + стойкость в битах
```

```
$ passgen -m ru -n 3
Muhyuryubihy*858
Honufeqyunuc-411
Fazufasipete@669
```

## Режимы

| Режим | Что получается | Для чего |
|---|---|---|
| `cv` (по умолчанию) | пары «согласная+гласная», спецсимвол и три цифры; 1-й и 7-й символы заглавные: `ZydaniBaped=926` | как в оригинальном passgen.exe |
| `ru` | слоги русской речи латиницей: «ка-ро-ве» → `karove`, «ча-ша» → `cawa`; в конце спецсимвол и три цифры | запомнить и набрать вручную |
| `random` | N независимых случайных символов, по одному из каждой выбранной группы | пароли для менеджера паролей |

## Опции

| Ключ | Значение |
|---|---|
| `-m, --mode <cv\|ru\|random>` | режим генерации (по умолчанию `cv`) |
| `-l, --length <N>` | длина пароля (по умолчанию 15) |
| `-n, --count <K>` | сколько паролей вывести (по умолчанию 1) |
| `-c, --charset <CHARS>` | свой набор символов; перекрывает галочки групп |
| `--lower/--no-lower` | строчные `a-z` |
| `--upper/--no-upper` | заглавные `A-Z` |
| `--digits/--no-digits` | цифры `0-9` |
| `--symbols/--no-symbols` | спецсимволы `!@#$…` |
| `--no-similar` | исключить похожие `0 O 1 l I` |
| `--no-repeat` | не повторять символы внутри пароля (режим `random`) |
| `-s, --seed <S>` | зерно ГПСЧ — воспроизводимые серии |
| `--bits` | оценка стойкости в битах (в stderr) |
| `-h, --help` / `-V, --version` | справка и версия |

Без `--seed` случайность берётся из ОС (`BCryptGenRandom` в Windows,
`/dev/urandom` в Linux) с отбраковкой значений — без смещения по модулю.
С `--seed` используется детерминированный SplitMix64.

## Как устроен «простой» режим

1. Набор символов делится на классы: гласные `AEIOUYaeiouy`, согласные, цифры, «прочее».
2. Для `cv` собираются пары «согласная+гласная», затем спецсимвол и три цифры;
   для `ru` — слоги русской фонетики латиницей.
3. Весь пароль в нижний регистр, 1-й (и 7-й для `cv`) символы — заглавные.

Транслитерация по одной букве на согласную: б b, в v, г g, д d, ж j, з z,
к k, л l, м m, н n, п p, р r, с s, т t, ф f, х h, ц q, ч c, ш w, щ x;
гласные: а a, е e, и i, о o, у u, ы y, ю yu, я ya.

## Лицензия

MIT — см. [LICENSE](LICENSE).
