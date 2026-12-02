# passgen — 密码生成器（Python 命令行版）

一次运行，输出一个或多个密码。五种模式：普通随机密码、三种便于口述和记忆的
「易记」音节密码，以及最容易记住的单词短语。

`cv` 算法复现原版 [passgen.exe](https://github.com/realstealer/passgen)；
地址、掩码与完整还原过程写在 `passgen_cli.py` 的 docstring 中。

只需要 Python 3.10+ 与标准库。

**文档：** [English](README.md) · [Русский](README.ru.md)

## 快速开始

```bash
python passgen_cli.py                          # 易记密码，15 个字符
python passgen_cli.py -m ru -l 16 -n 5         # 五个俄语音节密码
python passgen_cli.py -m zh -l 16 -n 5         # 五个拼音音节密码
python passgen_cli.py -m random -l 20 -n 3     # 三个随机密码
python passgen_cli.py -m random --no-symbols --no-similar -l 12
python passgen_cli.py -c "abc123" -l 10        # 完全自定义字符集
python passgen_cli.py -m words -w 6            # 六个单词的短语
python passgen_cli.py -b 80 -m ru              # 长度自动匹配到 80 位
python passgen_cli.py -s 42 --bits             # 可复现 + 强度
```

```
$ python passgen_cli.py -m zh -n 3
KuifAnqunkui=915
SuchanChenta|740
PenduichUaNo}319
```

## 模式

| 模式 | 输出 | 用途 |
|---|---|---|
| `cv`（默认） | 「辅音+元音」对，一个符号，三个数字；第 1 个字符大写，另有 1–2 个随机字母在第 3 位起的奇数位置大写：`QyfuKahuvoh~624` | 与原版 passgen.exe 一致 |
| `ru` | 俄语音节的拉丁转写：「ка-ро-ве」→ `karove`；末尾一个符号和三个数字 | 手输、记忆 |
| `zh` | 拼音音节：「чжун-го」→ `zhongguo`；末尾一个符号和三个数字 | 手输、记忆 |
| `words` | 默认 6 个词典单词（`-w`）用连字符连接，第一个单词和随机部分其余单词首字母大写，末尾一个符号和三个数字：`Slate-Dude-Clock-Bask-Tray-Wheat?928` | 自己输入的短语 |
| `random` | N 个独立随机字符，每个启用的分组至少一个 | 密码管理器、密钥 |

## 选项

| 参数 | 说明 |
|---|---|
| `-m, --mode <cv\|ru\|zh\|words\|random>` | 生成模式，默认 `cv` |
| `-l, --length <N>` | 密码长度，默认 `15` |
| `-n, --count <K>` | 输出多少个密码，默认 `1` |
| `-w, --words <N>` | 短语中的单词数，默认 `6`（仅 `words`） |
| `-b, --min-bits <B>` | 自动匹配长度或单词数，达到至少 `B` 位 |
| `-c, --charset <CHARS>` | 自定义字符集，覆盖分组开关 |
| `--lower` / `--no-lower` | 小写 `a-z`，默认启用 |
| `--upper` / `--no-upper` | 大写 `A-Z`，默认启用 |
| `--digits` / `--no-digits` | 数字 `0-9`，默认启用 |
| `--symbols` / `--no-symbols` | 符号 `!@#$…`，默认启用 |
| `--no-similar` | 排除易混字符 `0 O 1 l I`（音节中去掉 `l`） |
| `--no-repeat` | 密码内字符不重复（仅 `random`） |
| `-s, --seed <S>` | 随机种子，可复现结果 |
| `--bits` | 输出强度估算（到 stderr） |
| `--lang <ru\|en\|zh>` | 界面语言，默认跟随系统 |
| `-h, --help` | 所选语言的完整帮助 |
| `-V, --version` | 版本 |

不加 `--seed` 时随机性来自 `random.SystemRandom`（系统 CSPRNG）；加 `--seed`
改用确定性的 `random.Random`，相同种子得到相同密码。

## 「易记」模式的原理

1. 字符集分为：元音 `AEIOUYaeiouy`、辅音、数字、其他。
2. `cv` 生成「辅音+元音」对，再加一个符号和三个数字；`ru` 和 `zh` 改用
   各自语言的音节表。
3. 整个密码转小写，再放大写字母：第 1 个字符、第 3 位起奇数位置上的 1–2 个
   随机字母，长度超过 16 后再随机加 0…N 个，N =（长度 − 16）/ 4（16 字符为
   2–3 个大写，24 字符为 2–5 个）。`words` 模式在单词边界上用同一规则，词中
   不放大写。
4. `-b/--min-bits` 把强度估算反过来用：自动找出能达到目标的最小长度（或单词
   数）并使用它，此时显式给出的 `-l` 会被忽略。

转写规则是每个辅音对应一个拉丁字母，绝不出现双字母组合：б b、в v、г g、д d、
ж j、з z、к k、л l、м m、н n、п p、р r、с s、т t、ф f、х h、ц q、ч c、ш w、
щ x；元音 а a、е e、и i、о o、у u、ы y、ю yu、я ya。

## 退出码

| 码 | 含义 |
|---|---|
| `0` | 成功 |
| `2` | 参数错误——例如易记密码短于 6 个字符，或字符集中缺少辅音、元音、数字 |

## 链接

- Rust 版（静态二进制）：分支 [`clir`](https://github.com/tutkis/passgen_next/tree/clir)
- 网页版（离线 PWA）：分支 [`main`](https://github.com/tutkis/passgen_next) · [在线](https://tutkis.github.io/passgen_next/)
- Wiki：[tutkis/passgen_next/wiki](https://github.com/tutkis/passgen_next/wiki)
- 原始想法：[realstealer/passgen](https://github.com/realstealer/passgen)

## 许可

[MIT](LICENSE) © 2026 Tutkis
