# d2graph-skill

一个 Claude Code skill（`d2-arch-page`）：把代码仓库、文档或口述的系统画成**一张**图，输出可离线打开的单文件 HTML，支持导出 SVG、PNG（1x/2x/3x）和 ZIP。页面同时内嵌静态与动态两份图，默认打开静态图，页面内可切换 静态 / 动态（`M`）、SVG / Sketch 渲染模式（`R`）、画布背景（`B`）、方框边框风格（`E`）与连线划线风格（`L`：原样 / 实线 / 虚线 / 点线）；用户明确要求动态效果时，构建加 `--animated` 让页面默认打开动态图（连线流动 / 图标传输动画），动态模式下还可导出动画 SVG 与循环 GIF 动图（页面内逐帧合成，无需原生 D2 CLI）。

渲染用 `@d2lang/d2`（WASM），不需要安装原生 D2 CLI，也不需要管理员权限。`.d2` 只是临时中间产物，写在系统临时目录、不进你的项目；产物页面底部附只读源码面板，可复制 / 下载。

## 内置 13 套场景模板

| 类别 | 模板 |
|---|---|
| 技术架构 | 分层架构 `layered`、服务组件架构 `microservices`、部署架构 `deployment`、数据管道 `data-pipeline`、CI/CD `cicd` |
| 流程与交互 | 业务流程图 `flowchart`、泳道图 `swimlane`、时序图 `sequence`、状态机 `state-machine` |
| 数据与结构 | ER 图 `er`、思维导图 `mindmap`、组织架构 `org-chart`、路线图 `timeline` |

每套都是能直接构建的 `.d2`，文件头写明适用场景、节点预算和改写规则；如何按需求选模板见 [references/templates.md](references/templates.md)。

## 安装

需要 Node 18+（自检脚本需要 Node 22+ 和本机 Chrome / Edge / Chromium）。

```bash
npm install
```

把本目录放到（或软链接到）Claude Code 的 skills 目录，例如 `~/.claude/skills/d2-arch-page`，之后对 Claude 说"把这个项目画成架构图""给登录流程画个时序图"即可触发。完整工作流见 [SKILL.md](SKILL.md)。

## 手动使用

```bash
# 构建：单画板 .d2 → 单文件 HTML（默认打开静态图；加 --animated 默认打开动态图；--layout 不传时读取 .d2 里的 layout-engine）
node scripts/build.mjs <input.d2> <output.html>

# 自检：导出是否正常，并检查动态播放/暂停、静态无残留动画、SVG / Sketch 渲染模式、画布背景、边框风格、划线风格与 GIF 合成，同时把图片落盘
node scripts/check.mjs <output.html> --out <images-dir> --screenshot <shot.png> --anim
```

构建回执会给出页面默认"铺满宽度"时的缩放估算（最多放大到 2 倍），低于 45% 说明图太宽、文字难以阅读，调整办法见 [references/templates.md](references/templates.md) 的「可读性调整」。

试一下：

```bash
node scripts/build.mjs templates/microservices.d2 .d2-page/demo/demo.html
```

## 产物页面

- 网格画布，裁切角标标出导出范围，左上角显示画布尺寸与缩放比例；
- 静态 / 动态切换（`M`）与画布背景预设切换（`B`：浅灰蓝 / 纯白 / 暖米 / 淡青 / 夜间 / 点阵 / 蓝图 / 渐变 / 透明）。夜间会把图内文字与连线提亮、卡片填充压暗，系统深色时默认使用；点阵与蓝图注入 pattern，渐变注入 gradient；透明底导出 PNG 不填底色。导出的 SVG / PNG 跟随当前背景；
- 方框边框风格切换（`E`：卡片 / 白卡 / 极简 / 线稿 / 线框 / 工程 / 草稿）：白卡把节点统一成白底、无描边、圆角 6、带阴影、靛蓝文字；极简保留语义色但去描边去阴影；线稿为白底黑字 1px 黑边，适合打印。其余风格沿用各节点的语义颜色，容器更轻。导出的 SVG / PNG / 动画 SVG / GIF 跟随当前风格，在 Figma、Illustrator 里打开也一致；
- 渲染模式动态切换（`R`：SVG / Sketch 手绘）：构建时同时预渲染 SVG 与 Sketch 两份静态 / 动态图，页面内即时切换，导出跟随当前渲染模式（Sketch 导出的文件名带 `-sketch` 后缀）；
- 连线划线风格切换（`L`：原样 / 实线 / 虚线 / 点线 / 主链强调 / 圆头）：原样保留模板语义（主线实线、异步/事件虚线），其余档位统一改写连线虚线；主链强调把主线加粗、其余变细变淡；圆头把端点改为圆角。导出同样跟随；
- 动态模式下可导出循环 GIF 动图：页面内把动画 SVG 逐帧冻结、画到 canvas 并用内嵌的调色板 / LZW 编码器合成 GIF（最长边 2400px（常见画板保持原尺寸）、约 8fps，进度显示在导出提示里），同样跟随当前渲染模式、背景、边框与划线风格；
- 底部控制条四组：播放（动态模式）｜ `静态｜动态` ｜ 外观四项（背景、边框、连线、渲染直接显示当前状态预览，点击各项打开单行二级菜单；1120px 以下只留预览图标，1024px 以下收为单个“外观”入口）、改字 ｜ 视图（铺满宽度 / 适应窗口 / 实际尺寸 + 全屏，二级菜单单行排列）；按 `?` 打开快捷键速查卡；手机上浮层改为底部面板；
- 系统深色时画布默认用"夜间"；文字对比度达到 WCAG AA；
- 导出列表直接显示文件名和像素尺寸；浅色 / 深色跟随系统。
- 页面底部「D2 源码」折叠面板：只读展示 `.d2` 原文，可复制 / 下载。
- 改字（`T` 或双击标签）：在页面里直接改节点与连线文字，实时生效并跟随导出；改动只存在内存，刷新即失效，不会写回文件——复制 / 下载 `.d2` 时会把当前改字写回源码。

## 目录

```
SKILL.md                  skill 入口与工作流
scripts/build.mjs         .d2 → 单文件 HTML
scripts/check.mjs         无头浏览器自检 + 导出图片
assets/page.template.html 产物页面模板
templates/                13 套场景模板
references/               模板选择、抽取方法、D2 语法、动画与构建管线
examples/single-arch.d2   单画板示例
```

## 限制

只走 WASM 渲染：能出 SVG、动画 SVG、PNG、ZIP；GIF 由页面内逐帧合成（最长边 2400px（常见画板保持原尺寸）、约 8fps、256 色，体积和清晰度受 GIF 格式限制）；MP4、PDF、PPTX 需要原生 D2 CLI。D2 的动画仍是 alpha 特性，`@d2lang/d2` 版本已在 `package-lock.json` 中锁定。中文依赖系统字体渲染，不同机器上的 PNG / GIF 会有细微差异。
