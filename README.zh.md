# passgen — 密码生成器（网页 / PWA）

浏览器里的密码生成器：可离线使用，可安装为应用，不上传任何数据。
没有账号、没有统计、没有网络请求——所有随机性来自 `crypto.getRandomValues`。

**文档：** [English](README.md) · [Русский](README.ru.md) ·
[Wiki](https://github.com/tutkis/passgen_next/wiki)

## 功能

- **随机密码**——最长 128 个字符，字符分组用勾选：小写、大写、数字、符号，
  外加自定义字符集。每个启用的分组至少出现一个字符。
- **易记密码**——便于口述的音节密码：
  - *辅音 + 元音*——原版 `passgen.exe` 算法：成对音节、一个符号、三个数字，
    第 1 与第 7 个字符大写；
  - *俄语音节的拉丁转写*——「ка-ро-ве」→ `karove`（每个辅音对应一个拉丁字母：
    ч→c、ш→w、щ→x、ж→j、х→h、ц→q）；
  - *拼音音节*——「чжун-го」→ `zhongguo`。
- 排除易混字符（`0 O 1 l I`）、不重复、自定义字符集。
- 密码强度（比特）、长度预设、一键复制。
- 可添加到主屏幕，service worker 离线缓存，设置保存在本地。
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

## 为什么分三个分支

同一个仓库，三套实现，逻辑必须保持一致。

**分分支的理由：**

- 每个分支只有自己的技术栈：没有共享的 `package.json` 和混杂的构建工具，
  `main` 保持为 GitHub Pages 可原样托管的静态站点。
- Pages 部署、Rust 发布工作流与 Python 脚本互不触发：改 `main` 上的文档
  不会破坏发布构建。
- 克隆更小更专注，每个分支的 README 只描述该分支的产物。

**反对（单分支 + 子目录）：**

- 一次检出即可得到三套实现，一处算法改动可同时生效，跨实现改动的差异一目了然。
- 不会出现分支漂移（目前转写表和错误文案需要手工同步）。
- issue 与 PR 指向同一棵树，一个标签就能标记所有变体的发布。

**结论：** 现阶段保留三个分支——实现还年轻，各自拥有独立工具链；等共享算法
模块与统一发布流水线的收益超过改造成本时，再合并为 `web/`、`python/`、`rust/`
的单棵树。

## 链接

- 在线应用：[tutkis.github.io/passgen_next](https://tutkis.github.io/passgen_next/)
- Wiki：[github.com/tutkis/passgen_next/wiki](https://github.com/tutkis/passgen_next/wiki)
- Python CLI：分支 [`clip`](https://github.com/tutkis/passgen_next/tree/clip)
- Rust CLI：分支 [`clir`](https://github.com/tutkis/passgen_next/tree/clir)
- 原始想法：[realstealer/passgen](https://github.com/realstealer/passgen)

## 许可

[MIT](LICENSE) © 2026 Tutkis
