---
name: d2-arch-page
description: "把项目源码、文档或系统描述画成一张架构图：内置 13 套场景模板（分层架构、服务架构、部署架构、数据管道、CI/CD、流程图、泳道图、时序图、状态机、ER 图、思维导图、组织架构、路线图），按需求匹配模板后填入实际内容。输出单画板、可离线打开的单文件 HTML，支持 SVG、PNG（1x/2x/3x）、WebP @2x、JPG @2x 导出与 ZIP 打包；页面默认打开静态图，页面内可切换静态/动态、SVG/Sketch 渲染模式、画布背景、方框边框风格与连线划线风格，动态模式下还能导出动画 SVG 与循环 GIF 动图（浏览器内逐帧合成，无需原生 CLI），只有用户明确要求动态效果时才加 --animated 让页面默认打开动态图。适用于用户要求把项目或文档做成架构图、流程图、时序图、ER 图、思维导图等并需要下载图片的场景。.d2 只是临时中间产物：不落地到工作区，产物页面也不展示源码。"
---

# D2 单张架构图（场景模板）

每次只生成**一张图**：把输入（代码仓库、文档、或口述的系统）按场景匹配一套内置模板，换成实际内容后得到单画板 `.d2`（写在系统临时目录），再构建成单文件 HTML，可导出 SVG、PNG（1x/2x/3x）、WebP @2x、JPG @2x 以及 ZIP；动态模式下还可导出动画 SVG 与循环 GIF 动图（页面内逐帧合成，最长边 2400px（常见画板保持原尺寸）、约 8fps，跟随当前渲染模式 / 背景 / 边框 / 划线风格）。页面同时内嵌静态与动态两份图，**默认打开静态图**（没有连线流动与图标传输）；页面内可随时切换 静态 / 动态（`M`）、SVG / Sketch 渲染模式（`R`）、画布背景（`B`：浅灰蓝 / 纯白 / 暖米 / 淡青 / 夜间 / 点阵 / 蓝图 / 渐变 / 透明，夜间会自动换色，透明底导出 PNG 不填底色）、方框边框风格（`E`：卡片 / 白卡 / 霓虹 / 极简 / 线稿 / 叠层 / 线框 / 工程 / 草稿；白卡为白底无描边圆角 6 带阴影，霓虹为深色卡 + 青色描边发光（导出降级为较粗描边），极简去描边去阴影，线稿适合打印，叠层在卡片背后垫一层错位副本，导出的 SVG / PNG 跟随当前风格）与连线划线风格（`L`：原样 / 实线 / 虚线 / 点线 / 主链强调 / 圆头，导出同样跟随）。底部控制条直接展示外观四项（背景 / 边框 / 连线 / 渲染），点击各项打开单行二级菜单，点选即生效；快捷键可不打开菜单直接循环切换，完整列表按 `?` 查看。只有用户在需求里明确要求动态效果时，才在构建时加 `--animated`，让页面默认打开动态图。页面默认铺满画布宽度显示（最多放大到 2 倍，纵向超出随页面滚动），按 `0` 在 铺满宽度 / 适应窗口 / 实际尺寸 之间切换。

渲染使用 `@d2lang/d2`（WASM），不依赖原生 D2 CLI、不需要管理员权限、输出离线自包含。页面与导出直接使用 D2 原生渲染结果：连线保持布局引擎（ELK / dagre）的原生路由与锚点，不做曲线平滑或往返线偏移；静态、动态、SVG / Sketch 及导出使用同一路径。时序图消息保持原有直线语义；ER 图（`shape: sql-table`）保持 ELK 原生正交路由，渲染为圆角直角折线；思维导图等左到右树形图仍按构图经验自动对齐/压缩/等距重排并重算连线。

**两条硬规则**

1. **一张图**：不使用 `layers` / `scenarios` / `steps`，`build.mjs` 检测到多画板会直接报错。想表达另一个视角，就再跑一次流程生成另一张图。
2. **源码随产物但不落盘**：`.d2` 只写在系统临时目录（`%TEMP%` / `$TMPDIR`），不要写进用户工作区；构建产物会携带源码，页面底部「D2 源码」面板只读展示原文，可复制 / 下载。页面内改字（`T` 或双击标签）只改内存里的 SVG 文本，**刷新即失效、不会写回文件**；复制 / 下载 `.d2` 时会把当前改字按源码字面形式替换进去。

## 目录

```
d2-arch-page/
├── SKILL.md                          ← 本文件
├── scripts/
│   ├── build.mjs                     ← 单画板 .d2 → 单文件 HTML（附只读源码面板）
│   └── check.mjs                     ← 无头浏览器自检 + 导出图片落盘
├── assets/page.template.html         ← 页面模板（动静态切换、SVG/Sketch 渲染模式、画布背景、边框风格、划线风格、三档缩放、播放/暂停、下载逻辑、GIF 逐帧合成、自检钩子）
├── templates/                        ← 13 套场景模板（单画板 .d2，可直接构建）
│   ├── layered.d2  microservices.d2  deployment.d2  data-pipeline.d2  cicd.d2
│   ├── flowchart.d2  swimlane.d2  sequence.d2  state-machine.d2  er.d2
│   └── mindmap.d2  org-chart.d2  timeline.d2
├── references/
│   ├── templates.md                  ← 模板选择表、改写步骤、统一样式语义
│   ├── extraction.md                 ← 从仓库/文档抽取一张图的节点与连线
│   ├── d2-syntax.md                  ← D2 语法速查与避坑
│   └── composition-animation.md      ← 单板动画规则、构建管线、D2.js 注意事项
├── examples/single-arch.d2           ← 单画板示例
└── node_modules/@d2lang/d2           ← 已安装的 WASM 依赖
```

如果 `node_modules` 缺失，先执行 `cd <本 skill 目录> && npm install`（需要 Node 18+）。也可以用环境变量 `D2_NODE_MODULES` 指向其它已安装 `@d2lang/d2` 的目录。

## 工作流

### 1. 读输入，定这一张图

按输入类型读 `references/extraction.md`：代码仓库先找现成的架构文档（README 的目录说明、AGENTS.md、docs/ 下的架构或流程分析），再看目录结构、入口文件、依赖清单、关键模块的导出与调用关系，图里的数字和名称以代码核实为准；文档按标题层级提取主题与关系；口述直接梳理。只读结构，不要逐行读实现。大仓库先排除 specs/、tests/ 等无关目录，能用子代理时把模块梳理交给子代理，自己读文档，再两边对照。

图要回答一个问题，例如"这个扩展由哪些部分组成、截图数据怎么流转"。通用预算（所选模板文件头另有预算时以模板为准）：

- **8–25 个节点**，容器不超过 3 层嵌套；超过 40 个节点说明视角太大，换一个更聚焦的视角。
- **1–2 条主线**，支线不超过 4–6 条。

### 2. 选模板

读 `references/templates.md`，按"这张图回答什么问题"和用户说法匹配一套模板（用户点名图种时直接选），然后**完整读一遍** `templates/<name>.d2`：文件头注释写明了适用场景、预算和改写规则。

- 一个需求只选一套模板。用户的要求涉及两个视角（如"架构 + 登录时序"）时，分别选模板、各出一张图。
- 没有合适模板时选骨架最接近的一套，保留其统一配色与样式块，正文按通用规则自行组织。
- 在回复里说明选了哪套模板、为什么；用户不认同就换一套。

### 3. 在临时目录写 `.d2`

把模板复制到临时目录，在副本上把示例内容**全部**换成实际内容（改写规则见模板文件头与 `references/templates.md`）。语法与保留字避坑见 `references/d2-syntax.md`，动画与构建管线见 `references/composition-animation.md`。要点：

- 保留模板的顶层 `style`（浅灰蓝画布）、`classes` 统一样式块和 `vars.d2-config` 里的 `theme-overrides` / `dark-theme-overrides`（白卡片、彩色胶囊的扁平配色），节点和连线通过 `class:` 引用；不要残留示例里的业务名词。**例外一：`mindmap.d2`** 不套用统一风格块，改用其自带的样例风格：深色中心主题 `rootTopic` + 每个分支一族彩色卡片（`branchBlue` / `branchGreen` / `branchPurple` / `branchAmber` / `branchTeal`，分支与要点共用同一分支 class），连线只用 `->` 默认箭头，不加任何连线 class/颜色/虚线/动画，也不写顶层 `style` / `theme-overrides`。**例外二：`er.d2`** 参照 arka ER 样例，也不用统一风格块：无顶层 `style`、`theme-overrides` / `dark-theme-overrides` 与共用 classes，改用样例风格的表配色类 `tableBlue` / `tableGreen` / `tablePurple`，按表顺序循环蓝 → 绿 → 紫，画布与连线保持 D2 默认（蓝色 `#0D32B2` / 1.5px）；渲染后由 `build.mjs` 的 `styleErTables` 统一重绘为参考图的「浅色表头 + 白色圆角表体 + 2px 彩色描边 + 黑色文字」。**例外三：`swimlane.d2`** 保留顶层 `style` 与 theme-overrides，但使用泳道专用 classes（`lane_light` / `lane_tint` / `start` / `end` / `core` / `step` / `decision` / `doc` 与连线 `main` / `alt` / `warn` / `notify`），不使用 `actor` / `entry` / `store` 等共用节点类；泳道结构、斑马纹与固定顺序方法见 `references/templates.md`「泳道图（swimlane）：斑马纹泳道与生成规则」。**例外四：`org-chart.d2`** 采用企业标准组织架构风格，不套用统一风格块与 theme-overrides：使用自带的 `ceo_node` / `staff_node` / `vp_base` / `team_group` / `team_card` / `direct_line` / `dotted_line`，深色 CEO 主节点、浅色虚线参谋节点、四个中心按蓝 / 紫 / 绿 / 琥珀着色，团队用 `team_group` 容器竖排白色 `team_card`；顶部保留 `title` markdown 标题块（`near: top-center`、透明无边框）说明实线 / 虚线含义；布局固定 `layout-engine: tala`、`direction: down`、`pad: 32`，直线汇报用 `direct_line`，参谋 / 跨部门协同用 `dotted_line` 并写关系标签。完整规则见 `references/templates.md`「组织架构图（org-chart）：企业标准样式与生成规则」。**例外五：`timeline.d2`** 采用年度产品与技术演进路线图风格，不套用统一风格块与 theme-overrides：使用自带的 `phase_past` / `phase_current` / `phase_future` 阶段容器类、`ms_done` / `ms_now` / `ms_plan` 里程碑椭圆、`node_done` / `node_wip` / `node_plan` 任务卡片，以及 `axis_done` / `axis_wip` / `axis_plan` 顶部时间轴、`route_done` / `route_wip` / `route_plan` 横向演进线和 `dep_line` 跨线依赖；顶部保留 `title` markdown 标题块（`near: top-center`、透明无边框）说明粗轴 / 横线 / 跨线箭头含义；布局固定 `layout-engine: elk`、`direction: right`、`pad: 32`，阶段内用 `grid-rows` 竖排，阶段之间加隐藏的 `q1 -> q2 -> q3 -> q4` `spacer` 连线保持横向顺序。完整规则见 `references/templates.md`「时间线 / 路线图（timeline）：年度路线图样式与生成规则」。**例外六：`data-pipeline.d2`** 采用企业级流批一体数据管道风格，不套用统一风格块与 theme-overrides：使用自带的 `col_base` / `box_node` / `db_node` / `queue_node` / `lake_bronze` / `lake_silver` / `lake_gold` / `gov_node` 节点与 `stream_line`（橙虚线实时流）/ `batch_line`（蓝实线离线批）/ `serve_line`（紫实线服务消费）/ `gov_line`（黄点线治理）连线；`pipeline` 容器按 6 列横排（数据源 → 采集同步 → 总线计算 → 分层湖仓 → 服务引擎 → 业务应用），每列 `grid-rows: 3` 竖排三个节点，底部 `governance` 三列横排调度与治理；顶部保留 `title` markdown 标题块说明四种线；布局固定 `layout-engine: tala`、`direction: down`、`pad: 32`。完整规则见 `references/templates.md`「数据管道图（data-pipeline）：流批一体数据管道样式与生成规则」。**例外七：`deployment.d2`** 采用企业级生产环境高可用部署风格，不套用统一风格块与 theme-overrides：使用自带的 `main_stack` / `tier_edge` / `tier_dmz` / `tier_compute` / `tier_data` / `tier_ops` / `az_box` / `host_node` 容器类与 `edge_card` / `dmz_card` / `pod_card` / `db_card` / `mq_card` / `ops_card` 节点类，以及 `biz_line`（蓝实线业务流）/ `data_line`（青绿实线数据访问）/ `ha_line`（橙虚线高可用心跳）/ `ops_line`（琥珀点线运维）连线；五个平面自上而下为公网边缘、DMZ 负载均衡、K8s 双可用区计算集群、私有数据层、统一运维可观测平面，各层 `width: 1120` 网格排卡片；顶部保留 `title` markdown 标题块；布局固定 `layout-engine: tala`、`direction: down`、`pad: 28`。完整规则见 `references/templates.md`「部署架构图（deployment）：企业级高可用部署样式与生成规则」。**例外八：`microservices.d2`（组件架构图）** 采用电商微服务组件风格，不套用统一风格块与 theme-overrides：使用自带的 `main_stack` / `tier_edge` / `core_row` / `tier_core` / `tier_data` / `tier_ops` 容器类与 `edge_card` / `svc_base` / `svc_promo` / `svc_core` / `svc_fulfill` / `svc_fin` / `db_card` / `mq_card` / `ops_card` 节点类，以及 `sync_line`（蓝实线同步调用）/ `data_line`（青绿实线数据读写）/ `async_line`（橙虚线异步事件）/ `ext_line`（灰点线外部与可观测）连线；四个平面为终端接入与网关、2×4 核心微服务矩阵、存储与事件总线、右侧外部通道与可观测；顶部保留 `title` markdown 标题块；布局固定 `layout-engine: tala`、`direction: right`、`pad: 36`，核心矩阵用 `row_a` / `row_b` 两个行容器规避 grid 格子连边重叠。完整规则见 `references/templates.md`「组件架构图（microservices）：电商微服务组件样式与生成规则」。**例外九：`flowchart.d2`（业务流程图）** 采用企业审批四阶段流程风格，不套用统一风格块与 theme-overrides：外层 `flow` 用 `stage_grid`（`grid-columns: 1` / `grid-rows: 4` / `grid-gap: 44`）把 `p1`–`p4` 四个阶段容器从上到下排开，阶段容器用 `stage_1`–`stage_4`（`direction: right`）让阶段内节点横向展开；节点用 `start_node` 深色起始椭圆 / `end_node` 绿色结束椭圆 / `closed_node` 淡红驳回终止 / `step_node` 常规步骤 / `core_node` 核心步骤 / `doc_node` page 文档 / `warn_node` 异常处理 / `decision_node` 判断菱形；连线用 `main_line`（蓝实线主干）/ `pass_line`（绿实线通过）/ `branch_line`（紫虚线分级分支）/ `loop_line`（橙虚线异常退回闭环）/ `reject_line`（红虚线驳回终止）；顶部保留 `title` markdown 标题块说明五类连线；布局固定 `layout-engine: tala`、`direction: down`、`pad: 36`，起止椭圆类带 `label.near: center-center`。完整规则见 `references/templates.md`「业务流程图（flowchart）：企业审批四阶段样式与生成规则」。**例外十：`cicd.d2`（CI/CD 流水线图）** 采用深色 DevSecOps 工程风（画布 `#0B1120`、`theme: 200`），不套用统一风格块与 theme-overrides：外层 `pipeline` 用 `pipeline_stack`（`direction: down`、透明无边框）上下堆叠 `stages` 与 `platform`；`stages` 用 `stages_grid`（1 行 4 列、`grid-gap: 48`）横排 s1 持续集成 / s2 制品与配置 / s3 预发验证 / s4 生产发布，每个阶段列用 `col_base`（1 列 4 行）竖排节点；节点用 `card_pill_start` / `card_pill_end` / `card_std` / `card_gate` / `card_store` / `card_rollback` / `card_ops`；连线用 `step_line`（蓝实线步进）/ `handoff_line`（绿动效晋级）/ `rollback_line`（红虚线回滚）/ `ops_line`（琥珀点线底座支撑）；`s4` 必须用 2×2 子网格（`grid-rows: 2` / `grid-columns: 2` / `grid-gap: 72`），否则健康与异常两条出边同轴重叠、回滚线穿过全量上线卡片；`platform` 与 `stages` 之间补隐藏边 `stages -> platform {style.opacity: 0}`，固定上下顺序；`platform_bar` 标题放底部（`label.near: bottom-center`），底座卡片按阶段列定宽逐列对齐（`card_ops` 宽 268、最后一个底座节点 `width: 656` 与 s4 同宽）；布局固定 `layout-engine: elk`、`direction: down`、`pad: 36`。完整规则见 `references/templates.md`「CI/CD 流水线图（cicd）：深色 DevSecOps 样式与生成规则」。**例外十一：`layered.d2`（分层架构图）** 采用「深色调用方卡片 + 白色平台盒 + 五条彩色能力带」样式：调用方用 `actor_card`（316×64 深色白字），平台用 `platform_box`（1 列 5 行、`grid-gap: 20`）堆叠 5 条能力带，带类按语义取 `band_slate` 接入 / `band_indigo` 编排与核心交易 / `band_teal` 能力 / `band_amber` 数据与资源，组件类取 `card_entry` / `card_core` / `card_muted` / `card_cap` / `card_store` / `card_ext`；层内宽度按列数配平保证五条带等宽（3 列 316 / 4 列 231 / 5 列 180，总宽均 996）；层间不连线，仅 03 核心交易层五步用 `step_line` 串成链；顶层只保留 `caller -> platform`（`main_line`）与 `platform -> caller`（`back_line`）两条独立往返连线且标签 ≤4 字；配色由 `theme: 0` + `dark-theme: 200` + `theme-overrides` 控制，布局固定 `layout-engine: elk`、`direction: down`、`pad: 36`。完整规则见 `references/templates.md`「分层架构图（layered）：调用方 + 五条能力带样式与生成规则」。
- `vars.d2-config` 里设置 `title`、`description`（`description` 仅作元数据保留在 payload，页面不展示副标题/图注，保持简洁）；`layout-engine` 保持模板原值（泳道、状态机、思维导图为 `dagre`，组织架构、数据管道、部署架构、组件架构、业务流程图、CI/CD 为 `tala`，其余模板为 `elk`；思维导图必须保持 `dagre` 才能得到样例的平滑弧线与默认箭头，改回 `elk` 会变成直角折线；组织架构保持 `tala` 的直角汇报线与参谋虚线，不要改回 `dagre` / `elk`；数据管道保持 `tala` 的六列网格与流批一体连线；部署架构保持 `tala` 的五层平面堆叠、双可用区与 1120 网格间距；组件架构保持 `tala` 的 01 接入 → 02 服务矩阵 → 03 数据层竖向顺序与右侧 ops 竖排，不要改回 `elk`；路线图保持 `elk` + 阶段容器 `grid-rows` 竖排与隐藏 `spacer` 顺序边；业务流程图保持 `tala` + 外层 `stage_grid` 竖排四阶段（四阶段等宽对齐、阶段内回退闭环由 tala 自动排布），不要改回 `elk` / `dagre`；ER 图必须保持 `elk` 的圆角直角折线），`theme: 0`、`dark-theme: 200` 与两段 theme-overrides 不变（思维导图、ER 图、组织架构图、路线图、数据管道、部署架构、组件架构与流程图不写 theme-overrides；组织架构图、路线图与数据管道只保留 `theme: 0` 与 `pad: 32`；部署架构只保留 `theme: 0` 与 `pad: 28`；组件架构与流程图只保留 `theme: 0` 与 `pad: 36`；CI/CD 流水线图为深色主题，用 `theme: 200` 与 `pad: 36`）。
- **思维导图结构规则**：中心主题 1 个 ≤14 字、一级分支 3–6 个、每个分支 2–5 个要点、层级 ≤3、总节点 ≤30；分支与要点标签 ≤12 字（两行用 `\n`）。每个分支一种颜色、分支节点与其要点保持同一 class；同级卡片左对齐、画布过高时纵向压缩、连线按 D2 原生 dagre 风格重算全部由 `build.mjs` 自动完成，不要手写坐标或连线样式。完整规则见 `references/templates.md`「思维导图（mindmap）」。
- **ER 图风格与连线规则**：完全参照 arka ER 样例。表用 `shape: sql-table`，约束用 `primary-key` / `foreign-key` / `unique`；只用参考样例的三种表配色：`tableBlue`、`tableGreen`、`tablePurple`，按表的顺序（或业务链路顺序）依次蓝 → 绿 → 紫循环、相邻表不同色，不要新增橙/青等其他颜色。`.d2` 里按参考写色值（`#eff6ff/#2563eb`、`#f0fdf4/#16a34a`、`#faf5ff/#9333ea`），`build.mjs` 的 `styleErTables` 会在渲染后统一重绘为样例最终观感：表头浅底（`#E5F3FD` / `#E9F6EA` / `#EEE8F7`）、白色表体（`#FFFFFF`）、2px 圆角彩色描边（`#60A5FA` / `#34D399` / `#A78BFA`）、`#E2E8F0` 分隔线与黑色文字；不要手写 SVG 或页内 CSS 覆盖表样式。表格必须保持浅色表体 + 深色文字：不要给表写深色 `style.fill`，页面边框预设（含霓虹深色卡）对表格只重绘主外框描边、表头/分隔线/文字保持原样，避免深底深字不可读。连线只用 `->` 从外键字段指向主键字段，保留 D2 默认 ELK 原生正交路由，由构建输出**圆角直角折线**（`L + S` 折线拐角、`#0D32B2` / 1.5px、三角箭头），不写连线 style / class / 虚线 / route；标签写基数（`N:1` / `1:1`）或简短关系短语，不加动画。布局固定 `layout-engine: elk`、`direction: right`，不要改用 dagre（会变平滑曲线）。不要写顶层 `style` / `theme-overrides` / 共用 classes。完整规则见 `references/templates.md`「ER 图（er）」与 `templates/er.d2` 文件头。
- 节点用中文/简洁标签，ID 用英文；单个画板不超过 ~100 个形状。
- **抽象优先**：节点只写核心名词（服务名 / 步骤名 / 存储名），第二行最多一句限定语（≤10 字）说明它在这张图里的角色；类名、方法名、并发数、超时、字段名、返回格式（base64、JSON 结构）这类实现细节不进图面，需要交代就写进交付说明或图注。连线标签只写流动的东西（2–6 字）。判断标准：读者扫一眼能说出"有哪些角色、谁调谁"，细节留给正文。
- 模板 `classes` 里的动画（`main` / `data` / `event`）不用删：页面默认打开静态图（关掉这些动画），页面内可切到动态图。只有用户明确要求动态效果时，才在第 4 步构建时加 `--animated`，让页面默认打开动态图。
- 可选：`vars.d2-config.data.root` 写 `"标题|一句话说明"`；仅保留在 payload 中，页面不展示图注/副标题，让页面更简洁直观。
- 不要使用远程 URL 图标/图片（离线缺图，PNG 导出也可能失败）。
- 不使用 `layers` / `scenarios` / `steps`。
- 避开保留字做节点 key：`label`、`style`、`icon`、`link`、`tooltip`、`near`、`shape`、`width`、`height`、`class`、`direction` 等。
- **圆柱（`cylinder`）标签全局规则**：所有模板（含思维导图、ER、泳道、组织架构、路线图、数据管道等自带 classes 的例外模板）里的 `cylinder` 节点，标签都要尽量显示在直筒柱体上，不能压到顶部或底部椭圆：优先不写 `height` 让 D2 自动定高；必须写死高度时按 单行 ≥92（推荐 96）、两行 ≥112（推荐 120）、三行 ≥149（推荐 157），每多一行 +37；模板自带的圆柱类（如 `store`、`db_node`）同样遵守这一阈值。构建若报圆柱高度 warning，必须按提示加大 `height` 或删除 `height` 后再交付。

文件写到系统临时目录，例如 `%TEMP%\d2-arch\<slug>.d2`（Windows）或 `$TMPDIR/d2-arch/<slug>.d2`（macOS / Linux）。

**用文件写入工具直接写 `.d2`**，后续修改也用编辑工具，不要用 heredoc、`sed` 或脚本拼接生成：标签里的 `\n` 换行转义经过 shell 或脚本字符串时容易变成真实换行，标签后半截会变成游离节点，`sed` 的转义也常常匹配不上。

### 4. 构建

在用户工作目录下创建产物目录（例如 `.d2-page/<slug>/`），运行：

```bash
node <skill>/scripts/build.mjs <临时目录/input.d2> <工作区/.d2-page/slug/output.html>
```

可选参数：`--animated`（页面默认打开动态图；不加默认打开静态图，两种模式页面内都能切换）、`--interval ms`（默认 2600，进度循环周期）、`--duration ms`（默认 400，单画板没有过渡帧，仅为兼容保留）、`--pad px`（不传时读取 `.d2` 里的 `pad`，都没有则 40；泳道模板为 24）、`--theme` / `--dark-theme`、`--layout elk|dagre|tala`（不传时读取 `.d2` 里的 `layout-engine`，都没有则用 elk）。

仅对横向铺开的画布（各列从左到右、连线都指向右侧，如思维导图）生效：当节点包围盒高度超过宽度两倍时，构建会自动压缩纵向空白，把卡片之间的空隙压到 8px（卡片尺寸、字号与横向坐标不变），连线路径同步分段平移；纵向延伸的流程图、组织图等不压缩，含容器、表格或时序图的复杂结构也不压缩。左到右的树形结构（如思维导图）会自动把同一层级的卡片左边缘对齐，并按 D2 原生 dagre 风格重算连线曲线（与样例一致：上/下边或右边出发的平滑三次曲线、默认蓝色描边与箭头）。

构建会打印回执：默认打开的模式、静态与动态两份画布的尺寸、形状/连接数、可读性估算、页面大小、warning。必须处理：

- `[error] ... 校验未通过` → 按行号修 `.d2` 后重跑。
- `每次只生成一张图` → 删掉 `layers` / `scenarios` / `steps`。
- **形状数明显多于你写的节点数**（含容器）→ 两种常见原因：标签里的 `\n` 被写成了真实换行；或用 `//` 写注释（D2 注释只认 `#`，`//` 会变成游离节点）。后者会被脚本直接报错。
- `[error] 检测到 N 个以 // 开头的形状` → 把 `//` 注释改成 `#` 或删除；否则画布会被撑大数倍。
- `[warning] ... 铺满宽度后文字难以阅读` → 按 `references/templates.md`「可读性调整」的顺序处理：先消除绕圈连线，再缩短主链，最后才换方向。
- `[warning] 连线标签「…」所在连线只有 Npx，标签需要约 Mpx` → 相邻卡片间距太小，标签会压在线上：加大所在容器的 `vertical-gap`（建议 64–80）或 `horizontal-gap`（72–96），或缩短标签、把说明移进节点第二行。
- `[warning] ... 形状超过上限` → 简化节点。
- `[warning] ... 非内嵌资源` → 删除/替换远程图标。
- `[warning] ... 人形节点「X」标签约 Npx 宽` → person 形状会被压扁：把标签压到 3 个汉字以内，或在该节点写 `shape: rectangle` 保留 actor 配色改成胶囊卡片。
- `[warning] 圆柱节点「X」N 行文案但 height 只有 H` → 违反「圆柱标签全局规则」： cylinder 顶、底各占固定 `ry = 24` 的椭圆，直筒肚子只有 `height - 48`，文字块又整体下移约 13px，显式高度不足会让文案压到底部椭圆：把 `height` 提到至少 单行 92 / 两行 112 / 三行 149（推荐 96 / 120 / 157，每多一行 +37），或直接删掉 `height` 让 D2 自动定高。
- `[warning] 时序图参与方「X」...` → 表头未使用统一卡片或多行标签：改为 `seq_blue` / `seq_purple` / `seq_orange` / `seq_green` / `seq_teal` / `seq_rose` / `seq_slate` 等 `seq_*` 调色板类（同规格方角卡片：浅色底 + 2px 同色系描边 + 同色系深字、`bold: false` 常规字重，无阴影）并保持单行标签，避免圆柱/人形等形状造成表头高度与顶部基线不齐。
- `[warning] 时序图消息「X」未使用 class: seq_req / seq_res` → 新 `sequence-diagram` 语法默认连线标签是 18px（比表头 16px 还大）且动态无动画：每条消息按请求/返回挂 `class: seq_req`（深蓝实线）或 `class: seq_res`（同色虚线），模板里这两个类已设好 `font-size: 13` 与 `animated: true`，与 arka-diagram 参考样式一致。
- `[warning] 页面超过 4 MB` → 单画板很少触发，通常是节点过多或动画 SVG 过大。

构图经验（实测，详见 `references/templates.md` 第 4、5 节）：

- 画板级 `direction: right` 最稳定；容器内写与画板不同的 `direction` 会被忽略。横向主链超过 5 段会太宽，压缩后仍 ≥ 6 段改 `direction: down`。
- 容器内的链条会按画板方向展开；想让一列节点竖排，就不要在容器内画链式连线，并给容器写 `grid-rows: N` 固定书写顺序（无连线节点 ELK 不保证顺序）。
- **不要给 grid 格子连边**，会打乱整板布局；连线只连到 grid 容器本身。
- 有环（回退、状态往返）的图默认用 dagre（ELK 会把起点排到中间）；业务流程图模板用 tala，回退环收在阶段容器内部，由外层 `stage_grid` 固定四阶段顺序。
- 引擎按拓扑而不是模板名选择：架构、部署、高密度拓扑、端口与 grid 默认用 elk；线性、回退、状态环用 dagre；组织架构、业务流程图、CI/CD 模板固定用 tala。数据管道只有主链明显线性且 ELK 不清晰时才试 dagre；架构类 ELK 过宽且压缩无效时才试 tala。业务流程图模板已固定 `tala` + 四阶段容器 `stage_grid`，不要改回 elk / dagre。切换引擎后必须重跑自检并查看完整 PNG。
- 连线出了容器又回到同一容器、容器级的配置/遥测连线，都会拉出横跨全图的回线：分别用按阶段拆容器、去掉连线来解决。相邻节点之间的往返（请求/响应、读写）则拆成两条独立连线，各标各的方向，回程换用 `data` / `async` class 区分；只有回程线绕行明显或拉宽画布时才合并成 `<->`。
- 节点太多时优先合并标签、缩短边标签，而不是堆画板或堆格子。
- **间距随标签走**：同一列/行里只有部分连线带标签时，整组间距按带标签的那几条来定（`vertical-gap` 64–80、`horizontal-gap` 72–96）。默认的 20–28px 只适合无标签的纯链条，带标签时线太短、字会压在箭头和节点上。构建回执会直接报出过短的带标签连线。
- **箭头方向逐条核**：A → B 只允许三种理由——A 调用 B、A 把数据交给 B、A 是 B 的上一步。依赖关系不等于箭头方向（RuleLoader 提供规则，箭头是 `RuleLoader → planning`）。有来有回的关系拆成两条独立连线、各写各的方向（`请求` / `JSON · SSE`），不要用 `<->` 把两个方向压缩成一条；共享状态单独成节点不连线；启动期关系写进文字，不画运行时箭头。细则见 `references/templates.md`「连线方向」。
- **颜色只表达方向**：顺向（推进、向下游调用、写入下游）统一 `main` 靛蓝；逆向（返回、回传、读回）统一 `back` 青绿；旁路（启动供给、能力依赖、平台同步）统一 `async` 灰虚线。同一方向出现两种颜色、或同一颜色横跨顺向与逆向，都算配色错误；用方向配色时不要再混入 `data` 紫色。细则见 `references/templates.md`「连线颜色」。
- 思维导图（左到右树形图）中，同一父节点下的子节点上下间距必须一致；不要手写坐标或依赖 D2 原始间距（偶数个子节点时父卡片落在中间空隙会把中间间距撑大），`build.mjs` 会在布局后按组内平均间距取整（D2 要求整数坐标）等距重排并重算连线。同类卡片统一宽高与内边距，间距采用一致节奏。
- 分层架构图中，同一父容器下各层的卡片行必须最左侧对齐、最右侧对齐、中间卡片间距均匀；`build.mjs` 的 `alignLayeredRows` 会自动按原比例拉伸卡片铺满共同左右边界并统一间距（无需手工凑各层总宽），带连线的卡片行不改写。
- 泳道图使用外层 `swimlanes` 容器（`grid-rows: N`、`grid-columns: 1`、`grid-gap: 0`）按书写顺序固定从上到下的泳道，泳道子容器交替 `lane_light` / `lane_tint`（斑马纹），`direction: right` 写在泳道类里并加 `label.near: top-left` 让泳道名贴左上；泳道内无可见连线的节点用 `style.opacity: 0` 隐藏连线固定左右顺序（否则 dagre 可能叠放或颠倒），跨泳道用 `泳道.节点` 引用；节点用 `start` / `end` / `core` / `step` / `decision` / `doc`，连线用 `main` / `alt` / `warn` / `notify`。可见连线由 `build.mjs` 的 `routeSwimlaneOrthogonal` 自动重算：先让同一泳道卡片垂直中心对齐泳道中线、把跨泳道水平投影重叠的卡片按竖列水平居中对齐；只有一条可见连线的卡片优先从边中点 / 椭圆极点 / 菱形顶点接入（走不通才回退其它边界端口），再由正交路由生成避开卡片的圆角直角折线（能拉直线就用直线，菱形优先从空闲顶点出入，折线少拐弯、不交叉不共点，绕成 Z / U 形的在满足 15°–75°、不压卡片、不交叉、端点不拥挤时改为斜直线并保留，不必强行改成圆角直角折线，标签自动避开泳道名与卡片；由 D2 原生渲染圆角与箭头；隐藏连线不重算），不要手写 `route`。画布顶部保留模板的 `header` 标题块（markdown、`near: top-center`、透明无边框：一级标题 + `→` 串起的主线摘要），与 `vars.title` 一致；起止椭圆标签 ≤ 6 字，避免椭圆被撑大。完整规则见 `references/templates.md`「泳道图（swimlane）」。
- 组织架构图使用企业标准样式：`ceo_node` 深色主节点 → `vp_base` 各中心（按蓝 / 紫 / 绿 / 琥珀分色）→ `team_group` 浅色虚线容器（`grid-columns: 1` 让团队卡片竖排）→ `team_card` 白色圆角卡片；参谋 / PMO 用 `staff_node` 并由 `dotted_line` 从 CEO 连出，直线汇报用 `direct_line`，连线只表达汇报 / 从属关系；顶部用 `title` markdown 标题块说明实线与虚线含义，布局固定 `tala` + `direction: down`，所有卡片两行标签（名称 / 负责人·职责或人数）。完整规则见 `references/templates.md`「组织架构图（org-chart）：企业标准样式与生成规则」。
- 时间线 / 路线图采用年度演进样式：四阶段 `q1..q4` 横向排开，状态类 `phase_past` / `phase_current` / `phase_future`；阶段内 `grid-rows: 4` 让里程碑 `ms_*` 与三条演进线 `prod` / `tech` / `biz`（状态类 `node_done` / `node_wip` / `node_plan`）竖排；顶部 `q1.ms -> q2.ms -> ...` 用 `axis_done` / `axis_wip` / `axis_plan` 形成时间轴，同线跨阶段用 `route_done` / `route_wip` / `route_plan`，跨线前置依赖用 `dep_line` 橙色虚线；阶段之间必须加隐藏的 `q1 -> q2 -> q3 -> q4`（`class: spacer`）固定横向顺序，阶段内不要写 `ms -> prod -> tech -> biz` 的隐藏链（容器 `direction: down` 会被画板 `direction: right` 覆盖，节点横排会把画布撑到数千像素），顶部 `title` markdown 标题块说明三类视觉元素。完整规则见 `references/templates.md`「时间线 / 路线图（timeline）：年度路线图样式与生成规则」。
- 状态机图统一使用黑色起点与黑色终点：`begin: "" {class: start_dot; width: 18; height: 18}`、`end: "" {class: end_dot; width: 20; height: 20}`（黑色圆形，终点双环）；业务状态用默认矩形、核心状态用 `core`，不要给业务状态挂 `start` 椭圆；黑色起点用 `main` 连到首个业务状态（标签写触发事件），末状态或多个业务终态用 `main` 汇入同一个黑色终点。完整规则见 `references/templates.md`「状态机图（state-machine）：统一黑色起止点与生成规则」。
- 数据管道图采用流批一体样式：外层 `pipeline` 用 `grid-rows: 1` / `grid-columns: 6` 横排六列（数据源、采集同步、总线计算、分层湖仓、服务引擎、业务应用），每列 `col_base` 用 `grid-rows: 3` 竖排三个节点；橙虚线 `stream_line` 表示秒级实时流，蓝实线 `batch_line` 表示 T+1 离线批处理，紫实线 `serve_line` 表示数据服务与消费，黄点线 `gov_line` 表示调度与治理；湖仓用 `stored-data`（`lake_bronze` / `lake_silver` / `lake_gold`），消息总线用 `queue`（`queue_node`），数据库用 `cylinder`（`db_node`，`height: 112` 让两行标签显示在柱体上、不压到底部椭圆）；列内有带标签连线时把该列 `grid-gap` 调到 64 防止标签压线；底部 `governance` 三列横排治理节点并由 compute / lakehouse 用 `gov_line` 连入，不要写 `source-arrowhead.shape: triangle` / `target-arrowhead.shape: none`（D2 会告警）。完整规则见 `references/templates.md`「数据管道图（data-pipeline）：流批一体数据管道样式与生成规则」。
- 部署架构图采用高可用生产部署样式：`main_plane` 用 `main_stack` 竖向堆叠五层（`tier_edge` 公网边缘、`tier_dmz` 双机负载均衡、`tier_compute` 双可用区 K8s 集群、`tier_data` 数据存储、`tier_ops` 运维可观测），每层 `width: 1120`、用 `grid-columns` 排卡片；计算层 `az_box` 内两台 `host_node`、每台两个 `pod_card`；蓝色 `biz_line` 业务流量、青绿 `data_line` 数据访问、橙色虚线 `ha_line` 心跳/复制、琥珀点线 `ops_line` 运维；`db_card` 三行标签用 `height: 157`；带标签的短间距要加大：`tier_edge` 104、`tier_dmz` 110、`az_box` 64，`host_node` 内 Pod 间与主从库间不写标签。完整规则见 `references/templates.md`「部署架构图（deployment）：企业级高可用部署样式与生成规则」。
- 组件架构图采用电商微服务组件样式：`main_stack` 竖向堆叠 `tier_edge` 终端接入与网关（4 列）、`tier_core` 核心微服务 2×4 矩阵、`tier_data` 存储与事件总线（4 列），`tier_ops` 外部通道与可观测在右侧竖排；核心矩阵用 `row_a` / `row_b` 两个 `core_row` 行容器承载服务节点，规避 D2 grid 格子不能连边（直接 8 节点网格会重叠）；行内依赖标签保持 2 字（算价 / 核销 / 预占 / 收单 / 发货 / 入账），grid-gap 80、容器 width 1272；`db_card` 两行标签用 height 120；蓝 `sync_line` 同步调用、青绿 `data_line` 数据读写、橙虚线 `async_line` 异步事件、灰点线 `ext_line` 外部与可观测；固定 `layout-engine: tala`、`direction: right`、`pad: 36`。完整规则见 `references/templates.md`「组件架构图（microservices）：电商微服务组件样式与生成规则」。
- 业务流程图采用企业审批四阶段样式：外层 `flow` 用 `stage_grid`（`grid-columns: 1` / `grid-rows: 4` / `grid-gap: 44`）把 `p1`–`p4` 四个阶段容器从上到下排开，阶段容器用 `stage_1`–`stage_4`（浅灰 / 浅蓝 / 浅青 / 浅琥珀，相邻阶段底色不同，`direction: right`）让阶段内节点横向展开；节点用 `start_node` 深色起始椭圆、`end_node` 绿色结束椭圆、`closed_node` 淡红驳回终止椭圆、`step_node` 白色步骤卡、`core_node` 靛蓝核心步骤、`doc_node` 淡黄 page 文档、`warn_node` 橙色异常处理、`decision_node` 紫色判断菱形（标签以"？"结尾）；连线用 `main_line` 蓝实线主干、`pass_line` 绿实线校验通过、`branch_line` 紫虚线分级分支、`loop_line` 橙虚线异常退回闭环、`reject_line` 红虚线驳回终止；判断出边必须带标签（是/否 + 条件），阶段内回退闭环写在阶段容器内，跨阶段主链用 `pass_line` 连到下一阶段入口节点；顶部保留 `title` markdown 标题块说明五类连线；固定 `layout-engine: tala`、`theme: 0`、`direction: down`、`pad: 36`（起止椭圆类带 `label.near: center-center`，防止 tala 把标签挪到椭圆外）。完整规则见 `references/templates.md`「业务流程图（flowchart）：企业审批四阶段样式与生成规则」。
- CI/CD 流水线图采用深色 DevSecOps 样式：外层 `pipeline` 用 `pipeline_stack`（`direction: down`、透明无边框）把 `stages` 与 `platform` 上下堆叠，并在两者之间补隐藏边 `stages -> platform {style.opacity: 0}`（固定底座在下方）；`stages` 用 `stages_grid`（1 行 4 列、`grid-gap: 48`）横排 s1 持续集成 / s2 制品与配置 / s3 预发验证 / s4 生产发布，每列用 `col_base`（1 列 4 行）竖排；s4 生产发布必须用 2×2 子网格（`grid-rows: 2` / `grid-columns: 2` / `grid-gap: 72`），第一行金丝雀灰度 → SLO 巡检、第二行全量上线 / 异常回滚由巡检分出，单列 4 行会让健康与异常两条出边同轴重叠、回滚线穿过全量上线卡片；`platform` 用 `platform_bar`（4 列虚线深色条，标题 `label.near: bottom-center`）承接四个阶段的 `ops_line`，底座卡片按阶段列定宽逐列对齐（`card_ops` 268、末个底座节点 `width: 656`），运维线从列中心垂直落下；画布为深色（`#0B1120`、`theme: 200`），固定 `layout-engine: tala`、`direction: down`、`pad: 36`。完整规则见 `references/templates.md`「CI/CD 流水线图（cicd）：深色 DevSecOps 样式与生成规则」。
- 图片复刻优先保留原图的列序、分组和相对位置；同类卡片统一宽高与内边距，间距采用一致节奏。不要为了上下对齐把内容很少的可见容器拉成通高空框；需要固定列序时可用透明外层承接 grid 拉伸，让内部可见分组按内容收紧。对齐与填充度必须查看完整 PNG，不能只看自检通过。
- **时序图参与方表头与标注（参考 arka-diagram 风格）**：顶层写 `shape: sequence-diagram`，参与方按出场顺序选 `seq_blue` / `seq_purple` / `seq_orange` / `seq_green` / `seq_teal` / `seq_rose` / `seq_slate` 调色板类——同一规格方角卡片，浅色底 + 2px 同色系描边 + 同色系深色文字、常规字重（`bold: false`），无阴影，只靠颜色区分参与方；生命线自动沿用对应描边色；标签保持单行。新语法默认把连线标签渲染成 18px 且动态无动画，必须用 `class: seq_req`（默认深蓝实线）与 `class: seq_res`（同色虚线，返回/回调），两个类带 `font-size: 13` 与 `animated: true`，标签字号与参考图一致并在动态模式下沿箭头流动；标签按 `"1. ..."` 编号。`N7` 保持 `#FFFFFF` 让标签底衬是白底而非画布色。不要用圆柱、人形、云等不同高度形状做表头。

### 5. 自检与看图迭代

```bash
node <skill>/scripts/check.mjs <output.html> --out <images-dir> --screenshot <shot.png> --anim
```

`check.mjs` 需要 Node 22+ 和本机 Chrome/Edge/Chromium（自动探测 playwright 的 chromium、系统 Chrome/Edge；也可 `--chrome <path>` 或 `CHROME_PATH`）。

它会验证：

- 页面脚本无报错、无资源加载失败；
- `?selftest=1` 自检结果：画板能导出 2x PNG、两个 ZIP 已生成；切到动态图后验证时间轴动画数就绪、播放确实推进、暂停后连线流动与图标传输都停止；切回静态图后没有残留动画；画布背景预设逐个切换后底色确实变化，导出的 SVG 跟随当前背景；边框风格逐个切换后描边宽度、虚线、阴影符合预设，导出跟随当前风格，切回卡片后原样恢复；划线风格逐个切换后连线虚线符合预设，导出跟随，切回原样后恢复；SVG / Sketch 渲染模式切换后手绘覆盖层生效、页面与导出跟随且切回 SVG 不残留；图内标题隐藏后标题组消失、画布按构建裁剪量缩小（页面 / 导出 / 动画 SVG / PNG / Sketch / 动态一致），显示后完全恢复（回执单独打印「图内标题」一行，无标题块的图为「无」）；GIF 合成（小尺寸少帧）生成带 `GIF89a` 头、循环扩展与结束块的完整数据；
- 打印 1440×1000 视口下默认"铺满宽度"的实测缩放（看图迭代时以它为准，低于 45% 文字难以阅读）；
- 等逐板 PNG 与 ZIP 的 base64 全部写入 DOM 后才收集（早收集会漏文件）；
- 默认不通过就退出码 1 并打印问题。

`--out` 会把画板导出为 `<slug>.png`（2x）、`<slug>.svg`、`all-boards@2x.zip`；加 `--anim` 额外保存 `<name>-animated.svg`（页面始终内嵌动画 SVG）。`--screenshot` 截一张页面图，`--board N` 指定截哪个画板（单画板时固定为 1）。

如果自检失败，优先检查：校验是否通过、页面是否引用了外部资源、浏览器路径是否可用。

**看图迭代**：自检通过只说明页面能用，不说明图好读。草稿阶段每次构建后跑 `check.mjs <output.html> --screenshot <shot.png>`，打开截图看一遍，再按问题改 `.d2` 重建。第一稿一般要改 2–4 轮，每轮只改一类问题。达到以下标准再做最终导出：

- `check.mjs` 打印的"铺满宽度缩放"不低于 45%，节点文字在截图里能看清；
- 没有横跨全图、绕回起点的连线；
- 连线不穿过节点或容器标题，标签不互相遮挡；
- 主线从起点到终点能一眼读出来，节点没有被挤到违背流向的位置。

草稿放在临时目录；满意后再构建到工作区的 `.d2-page/<slug>/`，并带上 `--out`、`--screenshot`、`--anim` 做最终导出，最后看一眼导出的 PNG。

### 6. 交付

在回复里：

- 用 `computer://` 链接给页面 HTML；一句话说明这张图画的视角，以及用了哪套模板。偏离模板的地方（如横向改纵向）说明原因。说明页面默认打开静态图（默认）还是动态图（用户要求时），以及页面内可切换 静态 / 动态、SVG / Sketch 渲染模式、画布背景、边框风格与划线风格；需要动图时提示动态模式下可导出循环 GIF。
- 用几句话说明图里的主线和关键结论，以及信息来源（读了哪些文档、哪些数字在代码里核实过）。
- 说明这张图没有覆盖的内容，并建议可以另出的图（例如架构图之外的时序图、状态机、ER 图），由用户决定是否继续。
- 列出导出的图片目录（如果跑了 `--out`）。
- 说明验证情况：自动检查通过与否、默认铺满宽度缩放；是否做了视觉检查（只有真正打开/截图看过才能说看过）。
- 说明限制：只支持 WASM 能力（SVG/PNG/ZIP、动画 SVG）；GIF 由页面内逐帧合成（最长边 2400px（常见画板保持原尺寸）、约 8fps、256 色，体积与清晰度受 GIF 格式限制）；MP4/PDF/PPTX 需要原生 D2 CLI；动画在 D2 中仍是 alpha，已固定 `@d2lang/d2` 版本。

不要粘贴大段 `.d2` 源码到回复里；产物页面底部的源码面板默认折叠，只读展示。

## 常见决策

- **用户要"动态效果"**：构建时加 `--animated`，页面默认打开动态图，模板里的连线 class（`main` 流动、`data` 圆点传输、`event` 菱形传输）生效，播放/暂停按钮控制它们；导出的 SVG / PNG 仍是静态图，动画另存为动画 SVG；动态模式下还可导出循环 GIF 动图（页面内逐帧合成，最长边 2400px（常见画板保持原尺寸）、约 8fps）。用户没提动态效果就不要加，默认打开静态图（页面内仍可手动切到动态）。
- **用户嫌图太小、缩在画布中间**：默认就是铺满宽度（最多放大到 2 倍），不用改 `.d2`。很窄的图会停在 2 倍封顶；要严格铺满，把 `assets/page.template.html` 里 `.stage[data-zoom="fill"] .frame` 的倍数从 2 调大。
- **用户想在导出图里加公司 Logo / 个人签名**：不用改 `.d2`，页面工具栏「标识」里上传图片、填签名并各选四角之一，导出的 SVG / PNG / 动画 SVG / GIF 都会带上；Logo 固定在 150×40 内等比缩放、签名固定 20px，设置存在浏览器 localStorage，不进文件。签名可在「字体」下拉里选风格：中文 黑体 / 宋体 / 楷体 / 行楷 / 隶书 / 手写，英文 优雅花体 / 书法斜体 / 手写签名 / 笔刷 / 随手写。每种风格一条同时覆盖 Windows 与 macOS 的系统字体栈（不内嵌字体文件），页面打开时实测本机命中哪个字体并写在选项后面，本机一个都没有的风格标「本机缺失」并禁用；macOS 的楷体 / 行楷 / 隶书 / 手写需在「字体册」下载，Windows 上的部分英文花体随 Office 安装。PNG / GIF 按本机字体栅格化，导出的 SVG 在没有该字体的电脑上会回退。需要调整尺寸时改 `assets/page.template.html` 里的 `BRAND` 常量，增减字体预设改 `SIGN_FONTS`。
- **用户想要不带标题的图（插进 PPT / 文档，自带图题）**：不用改 `.d2` 重建。点页面工具栏的「标题」按钮（或按 `H`），模板顶部的 markdown 标题块连同图例行一起隐藏，并裁掉顶部留白，导出的 SVG / PNG / WebP / JPG / 动画 SVG / GIF 都跟随；分享时可在链接后加 `?title=0` 打开即隐藏。状态不保存、不改源码。识别规则：顶层、不连线、整块位于全部内容上方的 markdown 文本（模板里 `near: top-center` 的 `title` / `header`）；构建回执会打印「图内标题: 可用工具栏「标题」按钮隐藏」及隐藏后的画布尺寸。
- **用户想要别的方框风格**（线框、直角、虚线草稿、霓虹、叠层等）：不用改 `.d2`，页面里按 `E` 切换，导出的图跟随当前风格。卡片（默认）就是模板原样。要新增预设，在 `assets/page.template.html` 的 `BORDERS` 里加一项（`node` / `container` 各写线宽、可选 `dash`、`radius`、`opacity`、`fill`、`fontColor`、`shadow`、`glow`、`exportWidth`、`stacked`），自检会自动覆盖新预设。
- **用户想要 D2 文档图示那种彩色圆角描边 / 虚线连线**：不用改 `.d2`。圆角彩色边框用 `E` 切到「线框」（或「草稿」虚线边框）；连线虚实按 `L` 循环 原样 / 实线 / 虚线 / 点线，导出的 SVG / PNG 跟随当前风格。也可在 `.d2` 里用 D2 原生 `style.stroke` / `stroke-width` / `border-radius` / `stroke-dash` 写死在模板或 class 上（渲染器原生支持）；但文档 `connecting-to-connections` 里"连线连到连线"的新语法需要更新的 D2 构建，内置 WASM v0.11.0 不支持。
- **用户要思维导图 / 脑图 / 文档结构梳理**：固定用 `mindmap.d2`，完全沿用其样例风格与结构预算——深色中心块 + 彩色分支卡片（蓝/绿/紫，第 4–6 个分支用琥珀/青），分支与要点同色同 class，`direction: right` + `layout-engine: dagre`，连线仅用 `->` 默认箭头（`#0D32B2` / `1.5px`），不引入统一样式块或连线 class；同级卡片左对齐、过高画布纵向压缩、原生曲线重算由构建自动处理。细则见 `references/templates.md`「思维导图（mindmap）」。
- **用户要 ER 图 / 数据模型**：固定用 `er.d2`，沿用 arka ER 样例风格——表按声明顺序在 `tableBlue` → `tableGreen` → `tablePurple` 三色间循环着色（相邻表不同色，只用参考样例这三色），最终观感为浅色表头 + 白色圆角表体 + 2px 彩色描边（蓝 `#60A5FA` / 绿 `#34D399` / 紫 `#A78BFA`）+ 黑色文字，由构建的 `styleErTables` 自动重绘；不写顶层 `style` / `theme-overrides` / 共用 classes。表格必须保持浅色表体 + 深色文字（不给表写深色 `style.fill`；页面边框预设对表格只描主外框，深底深字不可读的问题已在页面侧规避）。连线从外键字段指向被引用主键字段，标签写基数（`N:1` / `1:1`）或简短关系短语；连线保持 ELK 原生**圆角直角折线**（构建不做额外平滑，`L + S` 折线拐角、默认蓝色 `#0D32B2` / 1.5px 与三角箭头），布局 `layout-engine: elk`、`direction: right`，不给连线加样式或手写 route。细则见 `references/templates.md`「ER 图（er）」。
- **用户只说"画张图"没说图种**：按输入类型默认——代码仓库用 `microservices`，文档用 `mindmap`，描述步骤的用 `flowchart`；在回复里说明并提示可换其它模板。
- **想新增模板**：照现有模板的格式写（文件头注释 + 统一 classes 块 + 示例内容），能用 `build.mjs` 与 `check.mjs` 跑通后，在 `references/templates.md` 的选择表里加一行。
- **中文内容**：中文标签没问题，字体回退到系统字体；跨机器像素会略有差异（内嵌字体不含 CJK）。标签尽量短（D2 不做自动换行，可用 `\n` 手动换行）。
- **输入很大**：一张图只讲一个视角；需要别的视角时再生成另一张图，不要堆在一张图里。
