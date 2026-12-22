# d2graph-skill Arcade 风格产品演示视频（中 / 英）设计

日期：2026-12-22

## 1. 意图

README 顶部的旧版产品介绍视频（`docs/media/` 下 2:12、英文旁白的旧宣传片）不够精细：

- 全程整页全景，没有镜头推近；工具栏、按钮、光标都很小，看不清点了什么。
- 旁白是 edge-tts 合成，句间空白过长（如 18–35 s 几乎无声），Whisper 把 “d2graph” 识别成 “two graph”，品牌名读音不准。
- 没有字幕。

目标：重做两支 **Arcade 产品演示风格**（参考 arcade.software）的宣传片——英文版、中文版，各自带字幕，配科技品牌宣传片感的男声，声音自然流畅。

## 2. 目标 / 非目标 / 反目标

**目标**

- 两支 1920×1080、30 fps 的 MP4：英文旁白 + 英文字幕；中文旁白 + 中文字幕。
- 镜头跟随操作平滑推近 / 拉远，推近后 UI 文字依然锐利。
- 每个功能都是对 `output.html` 的真实操作，不伪造界面。
- 旁白连贯，句间停顿自然（约 0.2–0.5 s），无长空白；品牌名读音正确。
- 制作流程脚本化、可复现：改文案后一条命令重新出片。

**非目标**

- 不重建图：两版都使用现有英文图 `catholic-org-chart/output.html`，页面界面语言保持 English。中英两版的差异只在旁白和字幕。
- 不改 skill 本身的任何功能代码。
- 不引入付费 / 云端 TTS、不引入授权音乐。

**反目标（即使“能跑”也算失败）**

- 推近后画面模糊、字发虚。
- 旁白机械、断句怪、品牌名读错，或声画不同步（旁白说 A，画面在做 B）。
- 背景音乐 / 音效盖过人声。
- 字幕遮挡正在操作的 UI 区域。

## 3. 约束

- 本机工具：ffmpeg 8.1、Python 3.12（edge-tts 7.4、playwright 1.59、moviepy 2.2、faster-whisper 仅有缓存的 `base` 模型）、Node ≥ 18。Hugging Face 不可达；edge-tts 需要访问微软服务（已可用）。
- 字体：`C:\Windows\Fonts\msyh.ttc` / `msyhbd.ttc`（中文）、Segoe UI（英文）。
- **打包范围**：`scripts/package.mjs` 会把 `docs/`、`scripts/` 整个打进 skill zip。因此视频制作工具**不能**放进 `scripts/` 或 `docs/`，统一放在新顶层目录 `video/`（不在 INCLUDE 列表里）。本文档也放在 `video/docs/` 下，避免进入 skill zip。
- 现有 `docs/media/*.mp4` 已被打进 zip；两支新视频合计应控制在约 20 MB 以内（目标单支 ≤ 10 MB）。
- 构建者无法“听”音频，声音质量需要用可度量手段验证（见第 8 节）。

## 4. 方案比较（已选第 3 种）

1. **Playwright `recordVideo` + 后期推近**：最简单，但录制码率低（VP8），推近即糊，违反反目标。排除。
2. **headed 浏览器 + ffmpeg 抓屏（gdigrab）**：帧率高，但清晰度受显示器分辨率限制，推近不锐利；系统光标无法美化。排除。
3. **高分辨率抓帧 + 后期合成（选定）**：Playwright 以 `deviceScaleFactor: 2` 抓帧（视口 1600×900 → 3200×1800 源帧），脚本记录每个动作的时间与坐标（动作日志），后期据此绘制光标与点击光圈、计算平滑推拉镜头、叠加背景 / 窗口框 / 标注 / 字幕。推近到 2× 时源像素仍 ≥ 输出像素，保证锐利。

由用户选定方案 A（Arcade 产品演示风），制作方式由我选定方案 3。

## 5. 设计

### 5.1 目录结构（构建者可微调命名）

```
video/
  docs/                      本设计文档、后续计划
  source/output.html         从 catholic-org-chart/ 复制的源页面（提交入库，保证可复现）
  source/logo.svg            品牌章节使用的 logo（取自 assets/logo.svg）
  script/storyboard.json     章节、操作步骤、镜头目标、中英旁白与字幕文案（单一数据源）
  record.py                  Playwright 驱动页面，输出源帧 + 动作日志
  voice.py                   edge-tts 逐句合成 + 后处理，输出每句音频与时长
  sound.py                   程序化生成底乐与音效
  compose.py                 合成画面（镜头、光标、窗口框、标注、字幕）+ 混音 → MP4 + SRT
  build.py / README.md       一条命令出两版；说明如何改文案重建
  .cache/                    中间产物（gitignore）
```

### 5.2 时间轴驱动

- `storyboard.json` 为每章列出：操作步骤、镜头目标区域、英文与中文旁白（按句）、屏幕标注短语。
- 先跑 `voice.py` 得到每句的实际时长，再据此为**每种语言**生成章节时长（旁白时长 + 前后留白），`record.py` 按该语言的时间表执行操作。也就是说中英两版**各录一次**画面，操作顺序相同，节奏跟随各自旁白。这样保证“旁白说到哪，画面做到哪”。
- 操作的关键动作（点击、出现面板）应落在对应句子开始后约 0.3–0.6 s。

### 5.3 画面

- **舞台**：1920×1080 输出。底层为深色科技渐变背景（与 d2graph 品牌紫 `#6D5EF6` 一系，带轻微缓动光斑），中间是圆角 16 px、带柔和阴影的“浏览器窗口”框，窗口内是页面画面。窗口顶栏可简化为三个圆点 + 文件名 `output.html`。
- **镜头**：全景时窗口约占画面 86% 宽；推近时以动作目标区域为中心，缩放 1.0–2.0×，使用 ease-in-out（≈0.6–0.9 s）过渡；每章结束前回到中景或全景。镜头不得在旁白一句中途无故漂移。
- **光标**：后期绘制矢量光标（白色带细描边与阴影，约 28 px，随镜头缩放适度变化），沿贝塞尔曲线移动；点击时出现品牌紫光圈扩散（≈350 ms）并轻微下压。
- **标注**：每章在目标附近出现一个短语气泡（如 “SVG ↔ Sketch”、“Live styling”），淡入 + 轻微上移，最多同时 1 个，不遮挡目标。
- **章节角标**：左上角小标签 `01 / 10` + 章节名（英文版英文、中文版中文），切章时滑入。
- **片头**（约 4 s）：logo + “d2graph-skill” 字标在深色背景上浮现，随后窗口从下方升入并展示整图。
- **片尾**（约 6 s）：“Clarity, delivered.” / “清晰，即刻呈现。”，下方 `github.com/417294448/d2graph-skill`，以及 “13 templates · One offline HTML · Built for your coding agent”（中文版对应译文）。

### 5.4 抓帧

- 要求：在有运动的片段（面板展开、主题切换、Animated 模式的连线流动），有效帧率 ≥ 24 fps；静止段可复用最后一帧。
- 页面动画是 CSS keyframes（`dashdraw`、`pop-in` 等），可用 CDP `Animation.setPlaybackRate` 放慢全部动画、按慢速逐帧截图后再按真实时间重采样，以换取 2× 分辨率下的平滑帧。具体用 CDP screencast、逐帧截图还是放慢播放速率，由构建者按实测效果决定，只需满足上面的帧率与清晰度要求。
- 页面本身不显示光标（光标全部后期绘制）；需隐藏页面里可能出现的 hover 提示时机不当的情况，保证 hover 态与后期光标位置一致（真实 mouse.move 到同一坐标）。

### 5.5 声音

- **配音**：edge-tts 逐句合成。
  - 英文：`en-US-AndrewMultilingualNeural`；中文：`zh-CN-YunyangNeural`。语速 / 音高起始值约 `rate=-4%`、`pitch=-2Hz`，构建者可按第 8 节指标微调。
  - 品牌名：TTS 文本中写作 “D-two graph skill” / 中文 “D2 Graph Skill”，字幕中统一显示 `d2graph-skill`。其他需要特殊读法的词（SVG、PNG、D2）同理在 TTS 文本里处理。
  - 后处理（ffmpeg）：去首尾静音、轻度 EQ（低频略增厚、去 200–300 Hz 浑浊）、轻压缩、整体响度归一到约 -16 LUFS，峰值 ≤ -1 dBTP。不加明显混响。
- **底乐**：Python/numpy 程序化生成低调的科技氛围音（长音 pad + 柔和脉冲，约 100 BPM），片头有一次上扬、片尾收束。旁白出现时侧链压低（ducking）约 8–10 dB。底乐文件做成可替换：以后放入授权音乐即可覆盖。
- **音效**：点击音（短促柔和）、转场 whoosh（滤波噪声扫频）、片头 logo 出现时的低频 hit。音量明显低于人声。

### 5.6 字幕

- 烧录进画面，同时输出 `.srt`（与 MP4 同名）。
- 位置：画面底部居中，半透明深色圆角底板，白字；英文 Segoe UI Semibold ~40 px，中文微软雅黑 Bold ~42 px；单行为主，最多两行；中文每行 ≤ 18 字，英文 ≤ 42 字符。
- 时间：与对应旁白句对齐（取自 voice.py 实际时长），提前 ≤ 0.1 s 出现。
- 若当前镜头的操作区落在字幕区域，镜头构图上移避让（字幕位置固定，不移动字幕）。

### 5.7 章节与旁白（初稿，目标总长约 90–100 s）

| # | 章节（EN / ZH） | 画面操作 | EN 旁白 | ZH 旁白 |
|---|---|---|---|---|
| 0 | 片头 | logo 浮现 → 窗口升入，整图全景 | Complex systems. Clear stories. This is d2graph-skill. | 复杂系统，一图讲清。这就是 d2graph-skill。 |
| 1 | One page / 一页即全部 | 缓慢推近图中心再拉回，顶栏 `output.html` 高亮 | One diagram. One self-contained HTML page. Works completely offline. | 一张图，一个独立的 HTML 页面，完全离线可用。 |
| 2 | Canvas / 画布 | Background 切换到深色，再切回 | Switch the canvas from clean light to bold dark, in a single click. | 一键切换画布，从清爽浅色到深邃暗色。 |
| 3 | Renderer / 渲染 | Renderer SVG → Sketch，推近看手绘线条 | Want personality? Flip to hand-drawn sketch. The structure stays exact. | 想要个性？切换手绘风格，结构丝毫不变。 |
| 4 | Styling / 样式 | Border 选一个预设、Lines 换线型，实时变化 | Restyle every card and every connection, and watch it update live. | 卡片边框、连线样式，随心调整，实时生效。 |
| 5 | Motion / 动效 | Static → Animated，推近看连线流动，暂停 / 播放 | Turn on motion. Connections flow, so your story unfolds at your pace. | 开启动效，连线流动起来，按你的节奏讲述。 |
| 6 | Edit / 编辑 | Edit text，点一个标签改字，布局不动 | Fix a label right inside the diagram. The layout holds. | 直接在图上修改文字，布局纹丝不动。 |
| 7 | Branding / 品牌 | Branding 面板：上传 logo、填签名、选位置 | Add your logo and signature. Every export carries your name. | 加上你的 logo 和签名，每次导出都带着你的品牌。 |
| 8 | Focus / 专注 | Title 隐藏、Fit 切换 | Hide the title, fit the canvas, and present without distraction. | 隐藏标题，适配画布，专注呈现。 |
| 9 | Export / 导出 | 推近 Export 区：PNG @2x、SVG、Animated SVG 依次点 | Export crisp PNG, vector SVG, or animated SVG, exactly what you see. | 高清 PNG、矢量 SVG、动画 SVG，所见即所得。 |
| 10 | Source / 源码 | 展开 D2 source，推近代码，点下载 | And the D2 source travels with the page, edits included. | D2 源码随页面同行，连你的修改也一并保留。 |
| 11 | 片尾 | 拉远全景 → 片尾卡 | Thirteen templates. One offline page. Built for your coding agent. d2graph-skill. Clarity, delivered. | 十三套模板，一个离线页面，为你的编程助手而生。d2graph-skill，清晰，即刻呈现。 |

文案可在实现中润色，但需保持：短句、口语化、每章 1–2 句、品牌名首尾各出现一次。

### 5.8 页面状态在章节间的去留

页面是单页累积状态（已实测：文本编辑、logo、签名在渲染器 / 模式切换和重挂载后都会保留，并进入导出与 D2 源码）。规则：

- **演示完即复原**：第 2 章深色背景 → 切回浅色；第 3 章 Sketch → 切回 SVG；第 4 章边框 / 线型 → 恢复默认（可用 `look-reset`）；第 5 章 Animated → 回到 Static；第 8 章隐藏标题 → 章末恢复标题，Fit 恢复默认。复原动作在旁白结束后、转场前快速完成，镜头可在拉远过程中带过。
- **刻意保留到片尾**：第 6 章的文本编辑、第 7 章的 logo 与签名——第 9 章导出与第 10 章源码要体现它们（“edits included”“carries your name”）。
- 因此第 9 章导出的是默认 SVG 渲染、静态模式（PNG @2x、SVG），外加 Animated SVG；片尾全景是带标题、带品牌、带编辑的默认浅色图。
- **第 6 章改字**：编辑不重排布局，改动需与原文长度相近。改虚线连线标签 “Advisory support” → “Advisory & synod support”（中性、长度相近；中英两版相同）。
- **第 7 章签名**：两版都填 “Made with d2graph-skill”，logo 用 `assets/logo.svg`，位置选右下。

### 5.9 产出与仓库改动

- `docs/media/d2graph-skill-arcade-en.mp4`、`docs/media/d2graph-skill-arcade-zh.mp4`，及同名 `.srt`。
- 海报图：`docs/media/product-tour.jpg`（英文版关键帧重新生成）与 `docs/media/product-tour-zh.jpg`。
- README：`README.zh-CN.md` 指向中文版（时长、“中文配音 · 中文字幕”）；`README.md`、`README.ja.md`、`README.ko.md` 指向英文版并更新时长与描述（“English narration · subtitles”，日 / 韩对应翻译）。
- 删除 `docs/media/` 下的旧版英文宣传片（被新版取代，避免 zip 体积膨胀）。
- `.gitignore` 增加 `video/.cache/`。
- `CHANGELOG.md` 记一条 docs 变更。
- `catholic-org-chart/` 原目录不动（用户的未跟踪目录），制作使用 `video/source/` 中的副本。
- **Git**：先出两版成片 + contact sheet 给用户目检，确认后在当前分支 `main` 本地提交；**不推送**，推送另行确认。

## 6. 我替你做的决定（可推翻）

- 两版画面都用英文页面与英文图，中文版仅旁白与字幕为中文。（依据你“只需字幕中文”的回复）
- 时长从 2:12 压到约 90–100 s。
- 声音：Andrew（英）/ Yunyang（中）；程序生成底乐与音效，可替换。
- 字幕烧录 + 附 SRT。
- 新视频取代并删除旧视频；海报图分中英两张。
- 工具放 `video/`，不进 skill zip。
- 章节间状态：演示完即复原，仅文本编辑与品牌保留到片尾（5.8）。
- 改字示例：“Advisory support” → “Advisory & synod support”；签名 “Made with d2graph-skill”，右下。
- 目检通过后本地提交到 `main`，不推送。

## 7. 留给构建者

- 抓帧技术细节（screencast / 逐帧截图 / 放慢动画速率）。
- 镜头缩放倍率、缓动曲线、光标造型的具体数值。
- 底乐的具体音色与和声。
- 编码参数（H.264 high、CRF/码率、AAC 192 kbps 等），满足体积目标即可。
- 文案措辞的微调。

## 8. 验收

- **清晰度**：抽查推近最深的 3 帧，UI 文字边缘锐利（无明显放大糊化）。
- **同步**：每章关键动作发生在对应旁白句时间窗内；用 faster-whisper `base` 转写成片，文本与文案一致，“d2graph” 被识别为 “D2 graph”/“D-two graph” 而非 “two graph”。
- **停顿**：`silencedetect`（-35 dB, 0.9 s）在旁白区间内不应检出长于 0.9 s 的人声空白（章节转场除外，且转场空白 ≤ 1.2 s）。
- **响度**：成片整体约 -16 LUFS（±1），真峰值 ≤ -1 dBTP；旁白段中底乐比人声低至少 12 dB。
- **字幕**：SRT 与烧录字幕一致；不遮挡当时的操作目标；无溢出。
- **体积**：单支 ≤ 10 MB（如做不到，说明原因与实际大小）。
- **可复现**：`python video/build.py` 能从零重新生成两支视频。
- 生成一张两版的关键帧拼图（contact sheet）供用户目检。
