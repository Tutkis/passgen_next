# passgen — 密码生成器（Rust 命令行版）

单个静态二进制文件，无依赖、不联网。五种模式：普通随机密码、三种便于口述
和记忆的「易记」音节密码，以及由词典单词组成的短语密码。

与 Python 版（分支 [`clip`](https://github.com/tutkis/passgen_next/tree/clip)）和
网页版（分支 [`main`](https://github.com/tutkis/passgen_next)）逻辑一致。

**文档：** [English](README.md) · [Русский](README.ru.md)

## 安装

预编译文件在 [Releases](https://github.com/tutkis/passgen_next/releases) 页面：

| 文件 | 平台 |
|---|---|
| `passgen-windows-x86.exe` | Windows，32 位（x86） |
| `passgen-windows-x64.exe` | Windows，64 位 |
| `passgen-linux-x86` | Linux，32 位（静态 musl） |
| `passgen-linux-x64` | Linux，64 位（静态 musl） |

```bash
# Linux
curl -L -o passgen https://github.com/tutkis/passgen_next/releases/latest/download/passgen-linux-x64
chmod +x passgen && sudo mv passgen /usr/local/bin/
```

每个版本附带 `SHA256SUMS.txt`：

```bash
sha256sum -c SHA256SUMS.txt --ignore-missing
```

从源码构建：`cargo build --release`（Rust 1.70+）。不拉取任何 crate，可离线构建；
发布配置使用 `opt-level="z"`、LTO、`strip` 与 `panic="abort"`。

## 快速开始

```bash
passgen                          # 易记密码，18 个字符
passgen -m ru -l 16 -n 5         # 五个俄语音节密码
passgen -m zh -l 16 -n 5         # 五个拼音音节密码
passgen -m random -l 20 -n 3     # 三个随机密码
passgen -m words -w 6            # 六个单词的短语密码
passgen -b 80 -m ru              # 长度自动调到 80 位以上
passgen -m random --no-symbols --no-similar -l 12
passgen -c "abc123" -l 10        # 完全自定义字符集
passgen -s 42 --bits             # 可复现 + 强度
```

```
$ passgen -m zh -n 3
TakunyIngyo|953
QuExiongseN@508
GunniesaIbu(073
```

## 模式

| 模式 | 输出 | 用途 |
|---|---|---|
| `cv`（默认） | 3–7 个字母的分块（「辅音+元音」交替）用 `-`、`.` 或 `_` 连接，每块首字母大写，末尾一个符号和三个数字：`Cuj.Caso:353`；18 字符时是 6+7，再长则增加块数而不是拉长块 | 长但可发音的密码 |
| `ru` | 俄语音节的拉丁转写：「ка-ро-ве」→ `karove`；末尾一个符号和三个数字 | 手输、记忆 |
| `zh` | 拼音音节：「чжун-го」→ `zhongguo`；末尾一个符号和三个数字 | 手输、记忆 |
| `words` | 默认 6 个词典单词用连字符连接，第一个单词和随机部分其余单词首字母大写，末尾一个符号加三个数字：`Slate-Dude-Clock-Bask-Tray-Wheat?928` | 自己输入的短语 |
| `random` | N 个独立随机字符，每个启用的分组至少一个 | 密码管理器、密钥 |

## 选项

| 参数 | 说明 |
|---|---|
| `-m, --mode <cv\|ru\|zh\|random\|words>` | 生成模式，默认 `cv` |
| `-l, --length <N>` | 密码长度，默认 `18` |
| `-n, --count <K>` | 输出多少个密码，默认 `1` |
| `-w, --words <N>` | `words` 模式的单词数，默认 `6` |
| `-b, --min-bits <B>` | 强度不低于 `B` 位：自动挑选长度或单词数并输出估算；`-l` 被忽略 |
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

随机性来自操作系统：Windows 用 `BCryptGenRandom`，其他平台读 `/dev/urandom`，
并做拒绝采样以避免取模偏差。加 `--seed` 时改用确定性 SplitMix64。

## 「易记」模式的原理

1. 字符集分为：元音 `AEIOUYaeiouy`、辅音、数字、其他。
2. `cv` 把字母分成 3–7 个一块（18 字符为 6+7，24 为 6+6+6，40 为五块），
   块内辅音与元音交替，块之间用 `-._` 之一，每块首字母大写，再加一个符号
   和三个数字；`ru` 和 `zh` 改用各自语言的音节表。
3. `cv` 的大写由分块本身决定——每块一个，没有随机大写。`ru`、`zh` 和
   `words` 则把整个密码转小写，再放大写字母：第 1 个字符，加上第 3 位起
   奇数位置上的
   1–2 个随机字母；超过 16 个字符后随机再加 0…N 个，N =（长度 − 16）/ 4，
   即每多四个字符最多加一个大写，位置在允许的位置中随机选（16 字符为
   2–3 个大写，24 字符为 2–5 个）。

4. `words` 模式把同样的思路用在单词边界上：第一个单词首字母大写，再随机加
   一两个单词，超过 16 个字符后再随机加 0…N 个（N =（长度 − 16）/ 4），
   单词中间不放大写，读起来和输入都方便；同一短语内单词不重复。

### 各模式强度

| 模式 | 默认尺寸下的比特 | 来源 |
|---|---|---|
| `random` | 16 字符约 92 | 54 个字符的字母表 |
| `words` | 6 词约 73（每词 10.3 位） | 1295 个英文 / 1024 个俄文单词 |
| `ru` 音节 | 16 字符约 54 | 160 个音节 |
| `zh` 音节 | 16 字符约 47 | 404 个拼音音节 |
| `cv` | 16 字符约 55，18 字符 61 | 20 × 6 字母，3 个分隔符 |

`-b/--min-bits` 按这些公式把目标强度换算成最小长度（或单词数）：
`passgen -b 90 -m words` 得到 8 个单词。

转写规则是每个辅音对应一个拉丁字母，绝不出现双字母组合：
б b、в v、г g、д d、ж j、з z、к k、л l、м m、н n、п p、р r、с s、т t、
ф f、х h、ц q、ч c、ш w、щ x；元音 а a、е e、и i、о o、у u、ы y、ю yu、я ya。

## 退出码

| 码 | 含义 |
|---|---|
| `0` | 成功 |
| `2` | 参数错误——例如易记密码短于 6 个字符，或字符集中缺少辅音、元音、数字 |

## 链接

- Python 版：分支 [`clip`](https://github.com/tutkis/passgen_next/tree/clip)
- 网页版（离线 PWA）：分支 [`main`](https://github.com/tutkis/passgen_next) · [在线](https://tutkis.github.io/passgen_next/)
- Wiki：[tutkis/passgen_next/wiki](https://github.com/tutkis/passgen_next/wiki)
- 原始想法：[realstealer/passgen](https://github.com/realstealer/passgen)

## 许可

[MIT](LICENSE) © 2026 Tutkis
