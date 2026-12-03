# passgen — 密码生成器（网页 / PWA）

浏览器里的密码生成器：可离线使用，可安装为应用，密码从不上传。
没有账号、没有统计、没有服务器——所有随机性来自 `crypto.getRandomValues`。
唯一的网络流量是加载和更新应用自身的文件。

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

## 安装为应用（PWA）

用任意现代浏览器打开 [tutkis.github.io/passgen_next](https://tutkis.github.io/passgen_next/)。
安装只会添加一个图标和一个没有地址栏的窗口——生成器在普通标签页里同样可用。

| 设备 | 浏览器 | 安装方式 |
|---|---|---|
| Windows | Chrome、Edge、Brave | 地址栏右侧的安装图标，或菜单 → *投放、保存和共享* → *将网页作为应用安装* |
| Windows | Firefox | 不支持，请用 Chromium 内核浏览器或直接在标签页使用 |
| macOS | Chrome、Edge、Brave | 菜单 → *投放、保存和共享* → *将网页作为应用安装…* |
| macOS | Safari 17+ | *文件* → *添加到程序坞* |
| Linux | Chrome、Chromium、Edge、Brave | 地址栏安装图标，或菜单 → *安装 passgen* |
| Android | Chrome、Edge、Samsung Internet | 菜单 → *添加到主屏幕* → *安装*；应用标题栏里也有**安装**图标 |
| Android | Firefox | 菜单 → *添加到主屏幕*，这只是快捷方式，会在浏览器里打开 |
| iPhone / iPad | Safari | *分享* → *添加到主屏幕*（iOS 只能用 Safari 安装 PWA） |
| iPhone / iPad | Chrome、Firefox | iOS 不支持安装，按钮只会复制链接 |

首次打开后 service worker 会把所有文件放进缓存：断网也能启动，从图标或标签页
打开的窗口完全一致。设置（模式、长度、目标比特、语言、主题）保存在设备的
`localStorage` 里，每个浏览器或配置文件各有一份。生成与密码检查都在本地完成，
不会上传任何内容。

更新是自动的：下次启动时 service worker 会拉取新版本。卸载与普通应用相同——
通过浏览器菜单里的「卸载 passgen」或系统设置；站点数据随浏览器配置文件一起删除。

## 命令行版本

浏览器之外的相同逻辑：

| 分支 | 语言 | 内容 |
|---|---|---|
| [`clip`](https://github.com/tutkis/passgen_next/tree/clip) | Python 3 | 单个脚本，无依赖 |
| [`clir`](https://github.com/tutkis/passgen_next/tree/clir) | Rust | Windows 与 Linux 静态二进制，[Releases](https://github.com/tutkis/passgen_next/releases) |

三个实现遵循同一套规则——模式、大小写、强度模型与长度拟合——写在
[SPEC.md](SPEC.md) 里。每个分支在 push 时运行自己的测试。

## 音节模式的原理

1. 字符集分为：元音 `AEIOUYaeiouy`、辅音、数字、其他。
2. 默认模式（`cv`）把主体切成每段 3–7 个字母的分块，辅音与元音交替。分块之间
   用 `-`、`.`、`_` 中的一个连接：分隔符标出边界，密码可以一块一块地读和输入。
   密码变长时**增加分块数，而不是拉长分块**：两段最多到 19 个字符，20 个字符起
   三段，40 个字符起五段。单段不超过 7 个字母；约四分之一的条目会多一段——它们
   长一个字符，因为多出的分隔符本身占一个字符。
3. 末尾追加一个符号和三个数字——主体仍像单词，强度由尾部保证。默认长度 18 个
   字符，略高于 60 位；长度会按位数目标自动匹配。
4. 大写：每个分块以大写开头，其余不再大写——大写标出边界，不会被当成随机的
   磕碰。`ru`、`zh` 模式保留旧规则：第 1 个字符、第 3 位起奇数位置上的 1–2 个
   随机字母，长度超过 16 后随机再加若干个（16 字符为 2–3 个大写，24 字符为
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
