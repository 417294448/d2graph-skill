---
name: d2-arch-page
description: "把项目源码、文档或系统描述抽成一张动态架构图：单画板、可离线打开的单文件 HTML，连线流动/图标传输等 D2 动画，支持 SVG/PNG（1x/2x/3x）导出与 ZIP 打包。适用于用户要求把项目或文档做成一张架构图/动态图、并需要下载图片的场景。.d2 只是临时中间产物：不落地到工作区，产物页面也不展示源码。"
---

# D2 单张动态架构图

每次只生成**一张图**：把输入（代码仓库、文档、或口述的系统）变成一份单画板 `.d2`（写在系统临时目录），再构建成单文件 HTML：页面内连线流动等动画可播放/暂停，可导出 SVG 与 PNG（1x/2x/3x）以及 ZIP。

渲染使用 `@d2lang/d2`（WASM），不依赖原生 D2 CLI、不需要管理员权限、输出离线自包含。

**两条硬规则**

1. **一张图**：不使用 `layers` / `scenarios` / `steps`，`build.mjs` 检测到多画板会直接报错。想表达另一个视角，就再跑一次流程生成另一张图。
2. **不产出源码**：`.d2` 只写在系统临时目录（`%TEMP%` / `$TMPDIR`），不要写进用户工作区；构建产物不含源码，页面没有源码展示或复制按钮。

## 目录

```
d2-arch-page/
├── SKILL.md                          ← 本文件
├── scripts/
│   ├── build.mjs                     ← 单画板 .d2 → 单文件 HTML（不含源码）
│   └── check.mjs                     ← 无头浏览器自检 + 导出图片落盘
├── assets/page.template.html         ← 页面模板（播放/暂停、下载逻辑、自检钩子）
├── references/
│   ├── extraction.md                 ← 从仓库/文档抽取一张图的节点与连线
│   ├── d2-syntax.md                  ← D2 语法速查与避坑
│   └── composition-animation.md      ← 单板动画规则、构建管线、D2.js 注意事项
├── examples/single-arch.d2           ← 单画板示例
└── node_modules/@d2lang/d2           ← 已安装的 WASM 依赖
```

如果 `node_modules` 缺失，先执行 `cd <本 skill 目录> && npm install`（需要 Node 18+）。也可以用环境变量 `D2_NODE_MODULES` 指向其它已安装 `@d2lang/d2` 的目录。

## 工作流

### 1. 读输入，定这一张图

按输入类型读 `references/extraction.md`：代码仓库看目录结构、入口文件、依赖清单、关键模块的导出与调用关系；文档按标题层级提取主题与关系；口述直接梳理。只读结构，不要逐行读实现。

一张图的预算：

- **8–25 个节点**，容器不超过 3 层嵌套；超过 40 个节点说明视角太大，换一个更聚焦的视角。
- **1–2 条主线**，支线不超过 4–6 条。
- 图要回答一个问题，例如"这个扩展由哪些部分组成、截图数据怎么流转"。

### 2. 在临时目录写 `.d2`

语法与保留字避坑见 `references/d2-syntax.md`，动画与构建管线见 `references/composition-animation.md`。要点：

- `vars.d2-config` 里设置 `layout-engine: elk`、`theme: 0`、`dark-theme: 200`、`title`、`description`。
- 节点用中文/简洁标签，ID 用英文；单个画板不超过 ~100 个形状。
- 需要动效时给关键路径加 `style.animated: true`（连线流动）或 `icon.style.animated: 2/s`（图标沿线传输，可加 `icon.shape: diamond`）。
- 可选：`vars.d2-config.data.root` 写 `"标题|一句话说明"`，页面底部显示这句图注；不写则不显示图注。
- 不要使用远程 URL 图标/图片（离线缺图，PNG 导出也可能失败）。
- 不使用 `layers` / `scenarios` / `steps`。
- 避开保留字做节点 key：`label`、`style`、`icon`、`link`、`tooltip`、`near`、`shape`、`width`、`height`、`class`、`direction` 等。

文件写到系统临时目录，例如 `%TEMP%\d2-arch\<slug>.d2`（Windows）或 `$TMPDIR/d2-arch/<slug>.d2`（macOS / Linux）。

### 3. 构建

在用户工作目录下创建产物目录（例如 `.d2-page/<slug>/`），运行：

```bash
node <skill>/scripts/build.mjs <临时目录/input.d2> <工作区/.d2-page/slug/output.html>
```

可选参数：`--interval ms`（默认 2600，进度循环周期）、`--duration ms`（默认 400，单画板没有过渡帧，仅为兼容保留）、`--pad px`（默认 40）、`--theme` / `--dark-theme`、`--layout elk|dagre|tala`。

构建会打印回执：画板尺寸、页面大小、warning。必须处理：

- `[error] ... 校验未通过` → 按行号修 `.d2` 后重跑。
- `每次只生成一张图` → 删掉 `layers` / `scenarios` / `steps`。
- `[warning] ... 形状超过上限` → 简化节点。
- `[warning] ... 非内嵌资源` → 删除/替换远程图标。
- `[warning] 页面超过 4 MB` → 单画板很少触发，通常是节点过多或动画 SVG 过大。

ELK 构图经验（实测）：

- 画板级 `direction: right` 最稳定；容器内写与画板不同的 `direction` 会被忽略。
- 容器内的链条会按画板方向展开；想让一列节点竖排，就不要在容器内画链式连线（无连线的节点会竖向堆叠）。
- **不要给 grid 格子连边**，会打乱整板布局。
- 节点太多时优先合并标签、缩短边标签，而不是堆画板或堆格子。

### 4. 自检

```bash
node <skill>/scripts/check.mjs <output.html> --out <images-dir> --screenshot <shot.png> --anim
```

`check.mjs` 需要 Node 22+ 和本机 Chrome/Edge/Chromium（自动探测 playwright 的 chromium、系统 Chrome/Edge；也可 `--chrome <path>` 或 `CHROME_PATH`）。

它会验证：

- 页面脚本无报错、无资源加载失败；
- `?selftest=1` 自检结果：时间轴动画数就绪、播放确实推进、画板能导出 2x PNG、两个 ZIP 已生成；
- 等逐板 PNG 与 ZIP 的 base64 全部写入 DOM 后才收集（早收集会漏文件）；
- 默认不通过就退出码 1 并打印问题。

`--out` 会把画板导出为 `<slug>.png`（2x）、`<slug>.svg`、`all-boards@2x.zip`；加 `--anim` 额外保存 `<name>-animated.svg`。`--screenshot` 截一张页面图，`--board N` 指定截哪个画板（单画板时固定为 1）。

如果自检失败，优先检查：校验是否通过、页面是否引用了外部资源、浏览器路径是否可用。

### 5. 交付

在回复里：

- 用 `computer://` 链接给页面 HTML；一句话说明这张图画的视角。
- 列出导出的图片目录（如果跑了 `--out`）。
- 说明验证情况：自动检查通过与否；是否做了视觉检查（只有真正打开/截图看过才能说看过）。
- 说明限制：只支持 WASM 能力（SVG/PNG/ZIP、动画 SVG）；GIF/MP4/PDF/PPTX 需要原生 D2 CLI；动画在 D2 中仍是 alpha，已固定 `@d2lang/d2` 版本。

不要粘贴大段 `.d2` 源码到回复里；产物页面也不含源码。

## 常见决策

- **用户要"动态效果"**：用 `style.animated` 或 `icon.style.animated` 给关键路径加流动即可，页面的播放/暂停按钮控制这些动画。
- **中文内容**：中文标签没问题，字体回退到系统字体；跨机器像素会略有差异（内嵌字体不含 CJK）。标签尽量短（D2 不做自动换行，可用 `\n` 手动换行）。
- **输入很大**：一张图只讲一个视角；需要别的视角时再生成另一张图，不要堆在一张图里。
