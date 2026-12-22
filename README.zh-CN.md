<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/logo-dark.svg">
  <img src="assets/logo.svg" alt="d2graph-skill 标志" width="290">
</picture>

**把代码仓库、文档或口述的系统，画成一张图，输出可离线打开的单文件 HTML。**

[English](README.md) | 简体中文 | [日本語](README.ja.md) | [한국어](README.ko.md)

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Node](https://img.shields.io/badge/node-%3E%3D18-brightgreen.svg)](#安装)
[![Renderer: D2 (WASM)](https://img.shields.io/badge/renderer-D2%20WASM-6C5CE7.svg)](https://d2lang.com)
[![PRs welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](CONTRIBUTING.md)

</div>

`d2graph-skill` 是一个遵循 [Agent Skills](https://agentskills.io) 标准的可移植 skill，支持 [Claude Code](https://claude.com/claude-code)、[OpenAI Codex](https://developers.openai.com/codex/)、[Cursor](https://cursor.com)、[Qoder](https://qoder.com)、[TRAE](https://www.trae.ai) 以及 [DeepSeek Harness（dsh）](https://dshai.org)、OpenCode、Gemini CLI、GitHub Copilot 等编程智能体 harness，以及任何能加载 `SKILL.md` 的编程智能体。用任意语言描述一个系统，或指向一个代码仓库、一份文档，它会从 13 套内置场景模板中选择一套，画出**一张**图。产物是自包含、可离线打开的 HTML 页面，支持导出 SVG、PNG、WebP、JPG、动画 SVG 和 GIF（命令行自检可另外将全部画板打包为 ZIP）。

渲染使用 [`@d2lang/d2`](https://www.npmjs.com/package/@d2lang/d2)（WASM），无需安装原生 D2 CLI，也不需要管理员权限。`.d2` 源码只是临时中间产物，保存在系统临时目录；生成的页面写入工作区的 `.d2-page/<slug>/` 目录。页面把 `.d2` 源码嵌入只读源码面板，可复制或下载；页面内的改字也会同步到复制/下载的内容中。

## 产品介绍视频

https://github.com/user-attachments/assets/03fd0fd1-5fef-487b-a0d0-7cfd11aae39a

**[观看产品介绍视频](docs/media/d2graph-skill-arcade-zh.mp4)** · 1 分 4 秒 · 中文配音 · 中文字幕 · 1080p

通过真实操作了解样式切换、SVG / Sketch 渲染、连线动画、文字编辑、品牌标识，以及图片和 D2 源码导出。可直接播放上方视频；若当前查看器不支持内嵌播放，可下载 MP4 观看。

## 目录

- [特性](#特性)
- [模板](#模板)
- [样例展示](#样例展示)
- [安装](#安装)
- [使用](#使用)
- [多语言输入](#多语言输入)
- [生成页面](#生成页面)
- [目录结构](#目录结构)
- [限制](#限制)
- [参与贡献](#参与贡献)
- [许可证](#许可证)
- [致谢](#致谢)

## 特性

- **13 套场景模板**：每套都是可直接构建的 `.d2` 文件，文件头写明适用场景、节点预算和改写规则。
- **任意输入语言**：可用中文、日语、韩语、英语或其他语言提需求或提供材料，图中文字跟随请求语言。详见[多语言输入](#多语言输入)。
- **一次一张图**：单画板、单文件 HTML、完全离线可用。
- **静态与动态内嵌**：页面默认打开静态图，按 `A` 切换，按 `Space` / `P` 播放或暂停；构建时加 `--animated` 可直接以动态图打开（连线流动、图标传输）。
- **可交互的外观**：SVG / Sketch（手绘）渲染器、9 种画布背景、9 种节点边框风格、6 种连线风格、三档缩放、全屏、页面内改字、Logo 与签名（品牌），以及图内标题显示开关。
- **四种语言的页面界面**：可在顶部栏将页面界面（按钮、提示、帮助与导出标签）切换为 English、简体中文、日本語、한국어；图面内容不会被翻译。
- **所见即所得的导出**：SVG、PNG @1x/@2x/@3x、WebP @2x、JPG @2x；动态模式下另有动画 SVG 与循环 GIF（浏览器内逐帧合成，无需原生工具）。
- **自动排版优化**：思维导图、泳道图与分层架构行会自动对齐、等距排布并重算连线。
- **内置自检**：用无头浏览器验证全部导出与模式；加 `--out` 或 `--screenshot` 可将结果写入磁盘（`--out` 会输出每个画板的 PNG、SVG 以及包含全部画板的 ZIP 包）。

## 模板

| 类别 | 模板 |
|---|---|
| 技术架构 | 分层架构 `layered`、服务组件架构 `microservices`、部署架构 `deployment`、数据管道 `data-pipeline`、CI/CD `cicd` |
| 流程与交互 | 业务流程图 `flowchart`、泳道图 `swimlane`、时序图 `sequence`、状态机 `state-machine` |
| 数据与结构 | ER 图 `er`、思维导图 `mindmap`、组织架构 `org-chart`、路线图 `timeline` |

模板选择方法见 [references/templates.md](references/templates.md)。

## 样例展示

下面 12 张卡片由内置模板（及对应的本地化示例输入）导出，各截取模板最有代表性的 16:10 区域；主图是人工维护的精选 CI/CD 样例，在 Sketch 渲染器下绘制，并非由模板生成。标有 日本語、简体中文 或 한국어 的卡片使用对应语言的示例输入。点击任意图片可查看更大的预览 PNG（缩小到 1200 px）；深色模式下，支持的卡片会切换为夜空（Night）画布版本。

<p align="center">
  <a href="docs/samples/cicd.png"><img src="docs/samples/cards/cicd.png" alt="AI 模型发布 CI/CD 流水线蓝图（Sketch 渲染）" width="860"></a><br>
  <sub><b>CI/CD 流水线</b> · <code>cicd</code> · Sketch</sub>
</p>

### 技术架构

<table>
  <tr>
    <td align="center"><a href="docs/samples/layered.png"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/samples/cards/layered-dark.png"><img src="docs/samples/cards/layered.png" alt="分层架构样例" width="400"></picture></a><br><sub><b>分层架构</b> · <code>layered</code></sub></td>
    <td align="center"><a href="docs/samples/microservices.png"><img src="docs/samples/cards/microservices.png" alt="微服务架构样例" width="400"></a><br><sub><b>微服务架构</b> · <code>microservices</code></sub></td>
  </tr>
  <tr>
    <td align="center"><a href="docs/samples/deployment.png"><img src="docs/samples/cards/deployment.png" alt="部署架构样例" width="400"></a><br><sub><b>部署架构</b> · <code>deployment</code> · 한국어</sub></td>
    <td align="center"><a href="docs/samples/data-pipeline.png"><img src="docs/samples/cards/data-pipeline.png" alt="数据管道样例" width="400"></a><br><sub><b>数据管道</b> · <code>data-pipeline</code></sub></td>
  </tr>
</table>

### 流程与交互

<table>
  <tr>
    <td align="center"><a href="docs/samples/flowchart.png"><img src="docs/samples/cards/flowchart.png" alt="业务流程图样例" width="400"></a><br><sub><b>业务流程图</b> · <code>flowchart</code> · 日本語</sub></td>
    <td align="center"><a href="docs/samples/swimlane.png"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/samples/cards/swimlane-dark.png"><img src="docs/samples/cards/swimlane.png" alt="泳道图样例" width="400"></picture></a><br><sub><b>泳道图</b> · <code>swimlane</code></sub></td>
  </tr>
  <tr>
    <td align="center"><a href="docs/samples/sequence.png"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/samples/cards/sequence-dark.png"><img src="docs/samples/cards/sequence.png" alt="时序图样例" width="400"></picture></a><br><sub><b>时序图</b> · <code>sequence</code></sub></td>
    <td align="center"><a href="docs/samples/state-machine.png"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/samples/cards/state-machine-dark.png"><img src="docs/samples/cards/state-machine.png" alt="状态机样例" width="400"></picture></a><br><sub><b>状态机</b> · <code>state-machine</code></sub></td>
  </tr>
</table>

### 数据与结构

<table>
  <tr>
    <td align="center"><a href="docs/samples/er.png"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/samples/cards/er-dark.png"><img src="docs/samples/cards/er.png" alt="ER 图样例" width="400"></picture></a><br><sub><b>ER 图</b> · <code>er</code></sub></td>
    <td align="center"><a href="docs/samples/mindmap.png"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/samples/cards/mindmap-dark.png"><img src="docs/samples/cards/mindmap.png" alt="思维导图样例" width="400"></picture></a><br><sub><b>思维导图</b> · <code>mindmap</code> · 简体中文</sub></td>
  </tr>
  <tr>
    <td align="center"><a href="docs/samples/org-chart.png"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/samples/cards/org-chart-dark.png"><img src="docs/samples/cards/org-chart.png" alt="组织架构样例" width="400"></picture></a><br><sub><b>组织架构</b> · <code>org-chart</code></sub></td>
    <td align="center"><a href="docs/samples/timeline.png"><img src="docs/samples/cards/timeline.png" alt="路线图样例" width="400"></a><br><sub><b>路线图</b> · <code>timeline</code></sub></td>
  </tr>
</table>

## 安装

**环境要求**：Node.js 18 或更高版本（CI 在 Node.js 18、22 和 24 上测试）。Release zip 已内置 `@d2lang/d2`（无需 `npm install`）；自检另需 Node.js 22+ 与本机 Chrome、Edge 或 Chromium。

### 交给 AI 智能体一键安装

把下面这句话粘贴给 Claude Code、Codex、Cursor、TRAE 或其他受支持的编程智能体：

```text
帮我安装 d2graph-skill，阅读 https://raw.githubusercontent.com/417294448/d2graph-skill/main/llms.txt
```

智能体会先确认全局或项目级范围与目标智能体，安装内置 `@d2lang/d2` 的自包含副本，再用 `node scripts/install.mjs --doctor` 自检。

### 方式一：下载 Release zip

从 [最新稳定版 GitHub Release](https://github.com/417294448/d2graph-skill/releases) 下载 [`d2graph.zip`](https://github.com/417294448/d2graph-skill/releases/latest/download/d2graph.zip)。压缩包内是可直接使用的 `d2graph-skill/` 技能文件夹：

- **Claude.ai**：在 Claude.ai 的 Skills 设置中上传 `d2graph.zip`（当前步骤见 [Use Skills in Claude](https://support.claude.com/en/articles/12512180-use-skills-in-claude)）。
- **任意编程智能体**：将压缩包解压到下方表格对应的技能目录，例如 `unzip d2graph.zip -d ~/.claude/skills` 会得到 `~/.claude/skills/d2graph-skill/`。
- **从 Release 压缩包安装到所有智能体**（在仓库或已解压的副本中执行）：`node scripts/install.mjs --from-release` 下载最新压缩包并安装自包含副本；`--from-zip ./d2graph.zip` 安装本地压缩包；加 `--force` 覆盖已有安装。

### 方式二：克隆并链接

```bash
git clone https://github.com/417294448/d2graph-skill.git
cd d2graph-skill
npm install
```

`node_modules/` 不在仓库中提交；`npm install` 会安装 `@d2lang/d2`（固定为 0.4.0）。

使用内置安装脚本为各编程智能体安装技能：

```bash
# 用户级安装（所有项目可用），覆盖全部受支持的智能体
node scripts/install.mjs

# 也可以指定部分智能体 / 项目级安装（在项目内创建各智能体的技能目录）
node scripts/install.mjs --agent codex,cursor --scope global
node scripts/install.mjs --agent all --scope project --project /path/to/your-project

# 查看、自检或卸载
node scripts/install.mjs --status
node scripts/install.mjs --doctor
node scripts/install.mjs --uninstall --agent all
```

安装脚本默认把仓库软链接到各智能体的技能目录（不支持符号链接时自动改为复制）；可用 `--copy`、`--force`、`--dry-run` 控制行为。也可以手动复制或软链接到下表路径。

| 智能体 / harness | 项目级 | 用户级 |
|---|---|---|
| Claude Code | `.claude/skills/d2graph-skill/` | `~/.claude/skills/d2graph-skill/` |
| OpenAI Codex | `.agents/skills/d2graph-skill/` | `~/.agents/skills/d2graph-skill/` |
| Cursor | `.cursor/skills/d2graph-skill/` | `~/.cursor/skills/d2graph-skill/` |
| Qoder | `.qoder/skills/d2graph-skill/` | `~/.qoder/skills/` 或 `~/.qoder-cn/skills/` |
| TRAE | `.trae/skills/d2graph-skill/` | `~/.trae/skills/` 或 `~/.trae-cn/skills/` |
| DeepSeek Harness（dsh） | `.dsh/skills/d2graph-skill/` | `$DSH_HOME/skills/`（默认 `~/.dsh/skills/`） |
| OpenCode | `.opencode/skills/d2graph-skill/` | `~/.config/opencode/skills/d2graph-skill/` |
| Gemini CLI | `.gemini/skills/d2graph-skill/` | `~/.gemini/skills/d2graph-skill/` |
| GitHub Copilot | `.github/skills/d2graph-skill/` | `~/.copilot/skills/d2graph-skill/` |
| 共享 `.agents`（其他 harness） | `.agents/skills/d2graph-skill/` | `~/.agents/skills/d2graph-skill/` |

dsh、OpenCode、Gemini CLI 和 GitHub Copilot 同时会扫描共享的 `.agents/skills/` 目录，因此执行一次 `--agent codex` 或 `--agent shared` 即可被它们共同识别。其他能从自定义目录读取 `SKILL.md` 的 harness 可以直接指向本目录，或按 [AGENTS.md](AGENTS.md) 直接调用命令行脚本。

安装后新开一个智能体会话，用自然语言说“把这个项目画成架构图”“给登录流程画个时序图”即可（Codex 也可以用 `$d2graph-skill` 显式调用）。完整工作流见 [SKILL.md](SKILL.md)，本仓库的智能体简明指南见 [AGENTS.md](AGENTS.md)。

## 使用

### 作为 skill 使用

直接用任意语言和你的编程智能体对话。要求画架构图、流程图、时序图、ER 图、思维导图等时都会触发该 skill：读取输入、选择模板、把 `.d2` 写到临时目录、构建页面到工作区 `.d2-page/<slug>/`，并告知 HTML 的位置。

### 命令行

```bash
# 构建：单画板 .d2 → 单文件 HTML
# （默认打开静态图；加 --animated 默认打开动态图；
#  不传 --layout 时读取 .d2 中声明的 layout-engine，否则使用 elk）
node scripts/build.mjs <input.d2> <output.html>

# 自检：验证导出、播放/暂停、静态/动态、SVG / Sketch、
# 背景、边框、连线风格与 GIF 合成，并将图片写入磁盘
node scripts/check.mjs <output.html> --out <images-dir> --screenshot <shot.png> --anim
```

| 选项 | 说明 |
|---|---|
| `build.mjs --animated` | 页面默认打开动态图 |
| `build.mjs --lang <code>` | 显式指定图面语言（覆盖自动检测；也可写 `vars.d2-config.data.lang`） |
| `build.mjs --layout <engine>` | 覆盖布局引擎：`elk`、`dagre` 或 `tala` |
| `build.mjs --pad <px>` | 画布边距（默认读取 `.d2` 中的 `pad`，否则为 40） |
| `build.mjs --theme <id>` / `--dark-theme <id>` | 亮色图与深色图的 D2 主题 id |
| `build.mjs --interval <ms>` / `--duration <ms>` | 动画时间参数（默认 2600 ms / 400 ms） |
| `check.mjs --out <dir>` | 导出画板 PNG、SVG、动画 SVG（需 `--anim`）与 ZIP 包到指定目录 |
| `check.mjs --screenshot <file>` / `--board <n>` | 截取页面截图 / 指定要捕获的画板 |
| `check.mjs --chrome <path>` | 自检使用的浏览器可执行文件（也可用环境变量 `CHROME_PATH` 或 `BROWSER_PATH`；否则自动查找 Chrome、Edge 或 Chromium） |
| `check.mjs --wait <ms>` | 等待页面内自检结果的超时时间（默认 90000 ms） |

试一下：

```bash
node scripts/build.mjs templates/microservices.d2 .d2-page/demo/demo.html
node scripts/build.mjs examples/i18n/hello.zh-CN.d2 .d2-page/demo/hello-zh.html
```

构建输出会给出画板尺寸、形状 / 连接数，以及默认“铺满宽度”（Fit width）缩放比例的估算。低于 45% 说明图太宽、文字难以阅读，调整办法见 [references/templates.md](references/templates.md) 中的 “Readability tuning”。

## 多语言输入

输入和输出两端都不限制语言：

- **你用任何语言提问**，助手用你的语言回复。
- **图中文字跟随请求语言**：标题、节点标签、连线标签和图例都使用你所用的语言，除非你另行指定。代码标识符、产品名和缩写保持源文件中的写法。
- **全程 Unicode**：`.d2` 文件为 UTF-8；中文、日文、韩文、西里尔文、希腊文等由打开页面的机器上的系统字体渲染。构建时会检测图面语言（`zh-CN` / `zh-TW`、`ja`、`ko`、`ru`、`ar`、`he`、`el`、`hi`、`th`；无法区分具体语种的拉丁字母文字按 `en` 处理，俄语以外的西里尔文字按 `ru` 处理），并应用到图面容器和导出的 SVG，让汉字使用正确的地区字形。启发式无法区分的文字（例如法语、纯汉字日文）可通过 `vars.d2-config.data.lang` 或 `--lang` 显式指定。
- **输出路径保持 ASCII**：工作区目录和文件名使用英文 kebab-case slug，在任何文件系统上都安全。
- **从右到左的文字**（阿拉伯语、希伯来语）不会被 D2 布局重新排序，标签请尽量简短。详见 [references/d2-syntax.md](references/d2-syntax.md)。

多语言示例源文件位于 [`examples/i18n/`](examples/i18n/)。

## 生成页面

- 网格画布，裁切标记标出导出范围，左上角显示画布尺寸（Canvas）与缩放比例（Zoom）。
- `静态` / `动态`（Static / Animated）切换（`A`）与画布背景（`B`）：`雾灰`（Mist）、`纯白`（White）、`暖沙`（Sand）、`薄荷`（Mint）、`夜空`（Night）、`圆点`（Dots）、`蓝图`（Blueprint）、`渐变`（Gradient）、`透明`（Transparent）。`夜空` 跟随系统深色模式；`透明` 导出 PNG / WebP 时不填底色，JPG 始终不透明。
- 节点边框风格（`O`）：`卡片`（Card）、`白色卡片`（White card）、`霓虹`（Neon）、`扁平`（Flat）、`描边`（Outline）、`叠层`（Stacked）、`线框`（Wireframe）、`蓝图`（Blueprint）、`草稿`（Draft）。
- 渲染器（`R`，Renderer）：`SVG` 或 `Sketch`。构建时两份都会预渲染，页面内切换即时生效，导出跟随当前选择（Sketch 文件名带 `-sketch` 后缀）。
- 连线风格（`L`，Lines）：`原始`（Original）、`实线`（Solid）、`虚线`（Dashed）、`点线`（Dotted）、`主路径`（Main path）、`圆头`（Round），导出同样跟随。
- 品牌（底部控制条 `品牌`，Branding）：上传 Logo（150×40 内等比缩放）、填写签名（20px，15 种字体风格，覆盖中文、日文、韩文与英文，使用 Windows 与 macOS 系统字体），Logo 与签名各选一个角固定；导出会带上。设置保存在浏览器 localStorage。
- 图内标题开关（底部控制条 `标题`，Title，或按 `T`；URL 加 `?title=0` 打开即隐藏）：隐藏模板顶部的标题块与图例并裁掉顶部留白，页面与所有导出保持一致。没有图内标题的模板（ER 图、思维导图、状态机）不显示该按钮。
- 改字（`E`，Edit text，或双击标签）：直接修改节点和连线文字。改动只保存在内存，刷新即失效；源码面板的 `复制`（Copy）或 `下载 .d2`（Download .d2）会包含当前改动。
- 导出分组：`矢量`（Vector，SVG）、`位图`（Raster，PNG @1x/@2x/@3x、WebP @2x、JPG @2x）、`动态`（Animated，动画 SVG、GIF；仅动态模式显示，大画板最长边 2400px，约 8fps）。
- 底部控制条：`播放`（Play，仅动态模式显示）｜`静态` / `动态`（Static / Animated）｜`背景`（Background）、`边框`（Border）、`连线`（Lines）、`渲染器`（Renderer）、`编辑文字`（Edit text）、`标题`（Title）、`品牌`（Branding）（窄屏下折叠为一个 `外观`（Appearance）按钮）｜`视图`（View）按钮，点击弹出包含 `铺满宽度`（Fit width）、`适应窗口`（Fit window）、`实际尺寸`（Actual size）与 `全屏`（Fullscreen）的面板。按 `?` 打开快捷键表（`A` 静态/动态、`B` 背景、`O` 边框、`L` 连线、`R` 渲染器、`E` 编辑文字、`T` 图内标题、`Z` 缩放、`F` 全屏、`P` / `Space` 播放/暂停）；手机上浮层变为底部面板。
- 页面底部有 `D2 源码`（D2 source）面板，提供 `复制`（Copy）与 `下载 .d2`（Download .d2）；页脚显示生成时间（按页面语言本地化并带时区）、D2 版本、布局引擎，以及指向项目 GitHub 仓库的图标链接。
- 明暗主题跟随系统；界面文字颜色按默认浅色纸面与画布上的 WCAG AA 对比度选定。

## 目录结构

```text
SKILL.md                    skill 入口与工作流（Agent Skills 标准）
AGENTS.md                   面向编程智能体的仓库指南
llms.txt                    供 AI 智能体读取的一句话安装说明
agents/openai.yaml          Codex 可选的界面元数据
scripts/build.mjs           .d2 -> 单文件 HTML
scripts/check.mjs           无头浏览器自检与图片导出
scripts/samples.mjs         重新生成 README 样例预览图与卡片
scripts/install.mjs         为所有受支持的智能体安装 / 链接技能、从 Release 压缩包安装或用 --doctor 自检
scripts/package.mjs         构建 d2graph.zip Release 资产（内置 @d2lang/d2）
scripts/zip.mjs             package.mjs 与 install.mjs 共用的零依赖 ZIP 读写模块
assets/page.template.html   页面模板
assets/logo*.svg  favicon.ico 官方 Logo（浅色 / 深色）与页面图标
templates/                  13 套场景模板
references/                 模板选择、信息抽取、D2 语法、动画与构建管线
examples/single-arch.d2     单画板示例
examples/i18n/              多语言示例源文件（en / zh-CN / ja / ko）
examples/samples/           README 卡片使用的本地化样例源文件（ja / zh-CN / ko）
docs/samples/               README 样例预览图与卡片（含可用的 Night 版本）
.github/                    issue / PR 模板、CI 工作流与 Release 资产工作流
README.{zh-CN,ja,ko}.md     README 翻译（以英文版为准）
CHANGELOG.md  CONTRIBUTING.md  CODE_OF_CONDUCT.md  SECURITY.md  LICENSE
```

## 限制

- 仅使用 WASM 渲染器。页面可导出 SVG、动画 SVG、PNG、WebP 与 JPG；GIF 由页面内逐帧合成（256 色、最长边 2400px、约 8fps），体积与清晰度受格式限制。包含全部画板的 ZIP 包仅由命令行自检（`check.mjs --out`）写出。MP4、PDF、PPTX 需使用原生 D2 CLI。
- D2 动画仍为 alpha 特性，因此 `@d2lang/d2` 在 `package.json` 中锁定为精确版本（`0.4.0`）。
- 中日韩等非拉丁文字依赖系统字体，不同机器导出的 PNG / GIF 可能有细微差异。
- 语言检测基于启发式：拉丁字母语言默认 `en`，非俄语西里尔文字默认 `ru`，纯汉字日文会被判为中文；必要时请用 `vars.d2-config.data.lang` 或 `--lang` 指定。
- 签名预设覆盖中文、英文、日文与韩文，其他文字使用系统字体回退。
- 生成页面的界面默认英文，可在顶部栏切换为简体中文、日文或韩文（按浏览器记住选择）；切换仅影响页面界面，不改变图面内容。

## 参与贡献

欢迎贡献模板、语言支持、问题报告、文档与翻译。提交前请先阅读 [CONTRIBUTING.md](CONTRIBUTING.md) 与[行为准则](CODE_OF_CONDUCT.md)。安全问题请按 [SECURITY.md](SECURITY.md) 报告，版本记录见 [CHANGELOG.md](CHANGELOG.md)。

## 许可证

[MIT](LICENSE)。`@d2lang/d2` 与 D2 使用各自的许可证（MPL-2.0），安装后见 `node_modules/@d2lang/d2/LICENSE.txt`。

## 致谢

基于 Terrastruct 的 [D2](https://d2lang.com) 构建。
