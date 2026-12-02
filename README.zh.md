# passgen — 密码生成器（网页 / PWA）

浏览器里的密码生成器：可离线使用，可安装为应用，不上传任何数据。
没有账号、没有统计、没有网络请求——所有随机性来自 `crypto.getRandomValues`。

**文档：** [English](README.md) · [Русский](README.ru.md) ·
[Wiki](https://github.com/tutkis/passgen_next/wiki)

## 功能

- **随机密码**——最长 128 个字符，字符分组用勾选：小写、大写、数字、符号，
  外加自定义字符集。每个启用的分组至少出现一个字符。
- **易记密码**——便于口述的音节密码：
  - *辅音 + 元音*——原版 `passgen.exe` 算法：成对音节、一个符号、三个数字；
    第 1 个字符与 1–2 个奇数位置上的字母大写；
  - *俄语音节的拉丁转写*——「ка-ро-ве」→ `karove`（每个辅音对应一个拉丁字母：
    ч→c、ш→w、щ→x、ж→j、х→h、ц→q）；
  - *拼音音节*——「чжун-го」→ `zhongguo`；
  - *单词短语*——六个词典单词用 `-` 连接，末尾一个符号和三个数字：
    `Slate-Dude-Clock-Bask-Tray-Wheat?928`（`en` 用 EFF 词表，`ru` 用 1024 个
    高频俄语的同一套拉丁转写）。
- 排除易混字符（`0 O 1 l I`）、不重复、自定义字符集。
- 密码强度（比特）按模式以“词元”计算，而不是按字母；另有 **最低位数** 输入框：
  给定目标后自动匹配长度或单词数。长度预设、一键复制。
- **密码检查**：粘贴任意密码，得到以比特表示的强度以及适用场景——按同样的
  60 / 75 / 90 阈值评估，并考虑词典单词、重复、连续序列和已知泄露密码。
  全部在浏览器内完成。
- 可通过顶栏图标添加到主屏幕，service worker 离线缓存，设置保存在本地。
- 界面三种语言（ru / en / zh），浅色与深色两套主题。

## 安装为应用

打开 [tutkis.github.io/passgen_next](https://tutkis.github.io/passgen_next/)，
在浏览器中选择「安装应用」或「添加到主屏幕」。首次打开后 service worker
会把全部文件放进缓存，断网也能继续用。

## 命令行版本

浏览器之外的相同逻辑：

| 分支 | 语言 | 内容 |
|---|---|---|
| [`clip`](https://github.com/tutkis/passgen_next/tree/clip) | Python 3 | 单个脚本，无依赖 |
| [`clir`](https://github.com/tutkis/passgen_next/tree/clir) | Rust | Windows 与 Linux 静态二进制，[Releases](https://github.com/tutkis/passgen_next/releases) |

## 音节模式的原理

1. 字符集分为：元音 `AEIOUYaeiouy`、辅音、数字、其他。
2. 生成「辅音+元音」对（`cv`）或各语言的音节（`ru`、`zh`）。
3. 末尾追加一个符号和三个数字——主体仍像单词，强度由尾部保证。
4. 大写：第 1 个字符、第 3 位起奇数位置上的 1–2 个随机字母，长度超过 16 后
   随机再加若干个——最多每多 4 个字符加一个（16 字符为 2–3 个大写，24 字符为
   2–5 个）。
5. 单词模式用单词代替音节，只在词首大写，便于阅读和输入。

## 链接

- 在线应用：[tutkis.github.io/passgen_next](https://tutkis.github.io/passgen_next/)
- Wiki：[github.com/tutkis/passgen_next/wiki](https://github.com/tutkis/passgen_next/wiki)
- Python CLI：分支 [`clip`](https://github.com/tutkis/passgen_next/tree/clip)
- Rust CLI：分支 [`clir`](https://github.com/tutkis/passgen_next/tree/clir)
- 原始想法：[realstealer/passgen](https://github.com/realstealer/passgen)

## 许可

[MIT](LICENSE) © 2026 Tutkis
