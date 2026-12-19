# D2 语法速查与避坑

基于 D2 v0.11.0（`@d2lang/d2` 内置 WASM）。完整文档：https://d2lang.com/tour/intro/

## 形状

```d2
x                          # 节点
pg: PostgreSQL             # key: label
Cloud: 云 {shape: hexagon} # 指定形状（也可写成 Cloud.shape: cloud）
a; b; c                    # 分号：一行多个节点
```

- 默认形状 `rectangle`。
- 常用 `shape`：`rectangle` `square` `page` `parallelogram` `document` `cylinder` `queue` `package` `step` `callout` `stored_data` `person` `diamond` `oval` `circle` `hexagon` `cloud` `text` `image` `sequence-diagram` `sql-table` `class`。
- v0.11 起 `sequence_diagram` / `sql_table` 等下划线写法已废弃（构建会打 warning，D2 1.0 移除），统一用连字符写法。
- `circle`/`square` 保持 1:1 比例。
- `person` 的头部是椭圆、宽度随标签伸缩：标签超过 3 个汉字人形就会被压扁，缩小 `font-size` 或指定 `width`/`height` 都救不回来。标签长就改用 `shape: rectangle`（保留 actor 配色与圆角），或把标签压短。
- `cylinder` 标签全局规则（所有模板都适用，含自带 classes 的例外模板）：文字尽量显示在直筒柱体上，不能压到顶部或底部椭圆。cylinder 的文字定位偏下：顶、底各占固定 `ry = 24` 的椭圆（与宽度无关），直筒「肚子」只有 `height - 48`，D2 还会把文字块相对节点中线整体下移约 13px。显式写小 `height` 会让文案压到底部椭圆：单行需 `≥ 92`（推荐 96）、两行需 `≥ 112`（推荐 120）、三行需 `≥ 149`（之后每多一行 +37，推荐再加 8）；不写 `height` 时 D2 会按文案自动给足高度（单行约 113–118、两行约 129–134），文字自然落在肚子里。模板自带圆柱类（如 `store`、`db_node`）同样遵守；`build.mjs` 会对 `class: store` / `shape: cylinder` 且高度不足的节点打 warning。
- key 不区分大小写；`x` 和 `X` 是同一个节点。

## 连接

```d2
a -> b                 # 单向
a <- b
a <-> b
a -- b                 # 无箭头
a -> b: 标签
a -> b -> c: 标签      # 链式（标签应用到每一段）
a -> b: 标签 {
  style.stroke: red
}
high -> ec2 <- low: 托管   # 多端
```

- 连接必须引用 key，不能引用 label。
- 重复连接是新增多条，不是覆盖。
- 允许环。
- **往返关系优先写两条独立连线**（`a -> b: 请求` 与 `b -> a: 响应`），各标各的方向；`<->` 只在确需合并、或反向线会明显绕行时使用。同一对节点的两条反向线在 D2 原生渲染下标签可能靠得很近或重叠，必要时缩短标签、把说明移进节点第二行，或改用 `<->`。
- 箭头类型：默认 `triangle`，可设 `source-arrowhead` / `target-arrowhead` 的 `shape`：`triangle` `arrow` `diamond` `circle` `box` `cf-one` `cf-many` `cross` 等。
- 引用已有连接：`(a -> b)[0].style.stroke: red`（按创建顺序编号）。
- 连接连到连接（文档 `connecting-to-connections` 的 `(a -> b)[0] -> (c -> d)[0]`、分支挂在连线上）需要更新的 D2 构建；本 skill 内置 WASM v0.11.0 校验会报 `connection missing destination`，不支持。
- 连线样式原生支持：`style.stroke` / `stroke-width` / `stroke-dash`（虚线，渲染为 `stroke-dasharray`），节点可用 `stroke` + `stroke-width` + `border-radius` 画圆角彩色边框；页面里 `E` 切边框风格、`L` 切划线风格。

## 容器与嵌套

```d2
cloud: 云 {
  aws: AWS {
    lb: 负载均衡
    db: 数据库
  }
}
aws.lb -> aws.db
```

- `a.b.c` 引用嵌套节点。
- 子节点可引用父级：`_` 代表父容器。
- 容器支持 `label`、`direction`、`near`、`grid-rows`/`grid-columns` 等。

## 文本与代码块

```d2
title: |md
  # 标题
  - 列表
| { near: top-center }

code: |go
  fmt.Println("hi")
|

f: |latex
  \frac{a}{b}
|
```

- Markdown 块默认渲染为文本；要当作节点用：`title.shape: rectangle`。
- 支持 `md`/`markdown`、`tex`/`latex`、`js`、`go`、`py`、`ts`、`rb`，其它语言按纯文本高亮。
- `shape: text` 用于纯文本标题（不画框），常配合 `near: top-center`。
- `\n` 在普通标签里换行。

## 样式

设置在节点、连接或容器上：

```d2
x.style.fill: "#ffe8cc"
x.style.stroke: red
x.style.stroke-width: 2
x.style.stroke-dash: 3       # 0–10
x.style.opacity: 0.25        # 0–1
x.style.border-radius: 8     # 0–20
x.style.font-size: 16        # 8–100
x.style.font-color: red
x.style.bold: true
x.style.italic: true
x.style.underline: true
x.style.shadow: true
x.style.multiple: true       # 叠层效果（存储/页面）
x.style.3d: true             # 仅 rectangle/square
x.style.double-border: true
x.style.fill-pattern: dots   # dots|lines|grain|none
x.style.text-transform: uppercase
x.style.animated: true       # 节点/连线流动动画
x.style.font: mono
```

- 颜色支持 CSS 颜色名、十六进制（hex 要加引号）、部分渐变：`"linear-gradient(#f69d3c, #3f87a6)"`。
- 根级背景/边框：`style.fill`、`style.stroke` 等写在顶层（作用于画布）。
- 全局默认样式用通配：`*.style.fill: white`，或 `*.style.opacity: 0.25`。

## 主题

```d2
vars: {
  d2-config: {
    theme: 0          # 0 = Neutral Default；也支持名称如 "Terminal"
    dark-theme: 200   # 深色主题；页面跟随系统颜色
  }
}
```

- 内置 300+（Terminal 等）和 200 系深色主题；构建脚本默认 theme 0 / dark 200。
- `theme-overrides` 可改主题色（不常用）。

## 类、通配、变量、导入

```d2
classes: {
  hot: { style.fill: "#ffe8cc" }
}
x.class: hot
y.class: [hot; other]      # 多类从左到右应用

# glob：作用于匹配的所有节点
*.style.font-size: 14
*.style.opacity: 0.3        # 批量设置透明度
**.*                         # 递归

# 变量与替换
vars: { color: "#ffe8cc" }
a.style.fill: ${color}

# 导入（WASM 支持通过 fs 映射文件，但本 skill 的单文件构建只读单个 .d2）
# 不建议在页面流程里使用外部导入
```

- 通配可批量修改样式，例如 `*.style.opacity: 0.3` 淡化整图。
- 连接也可用通配修改，但要注意端点引用要写完整 ID。

## 网格

```d2
grid: {
  grid-columns: 2
  grid-gap: 20
  a; b; c; d
}
```

- `grid-rows` / `grid-columns` 控制填充方向（先写的为主方向）。
- `grid-gap` / `horizontal-gap` / `vertical-gap`。容器内相邻节点之间的连线带标签时，`vertical-gap` 取 64–80、`horizontal-gap` 取 72–96；无标签的纯链条才用 20–28。
- 网格内可放容器、sequence diagram 等。
- 网格会按书写顺序摆放子节点；需要固定竖排顺序时用 `grid-rows: N`（N = 子节点数）。
- 不要给网格格子连边，连线只连到网格容器本身。

## 序列图与表格

```d2
orders: {
  shape: sequence-diagram
  client -> api: 下单
  api -> db: 写入
  api -> client: 返回
}

users: {
  shape: sql-table
  id: int {constraint: primary-key}
  email: text {constraint: unique}
}
```

- 序列图内顺序即绘制顺序；不连线的嵌套对象是注释。整张图就是时序图时，把 `shape: sequence-diagram` 写在顶层（见 `templates/sequence.d2`）。
- 时序图参与方表头统一外观（参考 arka-diagram）：用 `templates/sequence.d2` 里的 `seq_*` 调色板类（如 `seq_blue`、`seq_purple`），同规格方角卡片：浅色底 + 2px 同色系描边 + 同色系深色文字、`bold: false` 常规字重，无阴影；标签用单行，避免圆柱/人形等不同高度表头导致顶部不齐。新 `sequence-diagram` 语法默认把连线标签渲染为 18px、表头加粗且无流动动画：消息必须按请求/返回挂 `class: seq_req` / `class: seq_res`（模板已设 `font-size: 13` 与 `animated: true`），标签按 `"1. ..."` 编号，`N7` 用 `#FFFFFF` 保证标签白底衬；`build.mjs` 会对此打 warning。
- `sql-table` 每个字段的值为类型，约束用 `{constraint: primary-key|foreign-key|unique}`（下划线写法已废弃）。
- 连接可指向具体列（ELK/TALA），如 `orders.user_id -> users.id`。

## 定位、手绘、交互

- `near`：标题/图例/说明放到画布边（`top-center`、`bottom-center`、`left-center` 等）或放到另一个节点旁（TALA）。
- TALA 支持 `top` / `left` 锁定位置；本 skill 默认用 ELK 更稳定。
- 布局引擎：`elk` 用于架构、部署、高密度拓扑、字段级端口、容器与 grid，以及 CI/CD 流水线模板（四阶段 grid + 平台底座，模板已固定）；`dagre` 用于线性步骤、条件分支、回退、状态机与泳道；`tala` 用于组织架构、数据管道、部署架构、组件架构与业务流程图模板（模板已固定），其他架构类图仅在过宽时作为备选，有随机性且可能改变主链方向。在 `vars.d2-config.layout-engine` 声明即可，`build.mjs` 未传 `--layout` 时会读取它。
- 不要为了统一而改模板默认引擎：非模板默认的线性流水线类图仅在主链明显线性且 ELK 不清晰时试 Dagre；架构类仅在简化结构后仍过宽时试 TALA。切换后必须重跑 `check.mjs` 并查看完整 PNG。
- `sketch`（手绘）由构建脚本以渲染选项同时预渲染 SVG / Sketch 两套图，页面内按 `R` 切换，无需在 `.d2` 中配置。
- `tooltip` / `link` 用于交互，但导出 PNG 时 tooltip 会变为附录编号；页面导出场景里非必要不要用。

## 构图关键字

本 skill 每次只生成一张图：**不要使用 `layers` / `scenarios` / `steps`**，`build.mjs` 检测到多画板会直接报错。D2 的多画板能力与本流程无关，这里不展开。

## 保留字避坑（重要）

以下词不能直接当作节点 key（会被解析为属性，或与连接语法冲突）：

`label` `style` `icon` `link` `tooltip` `near` `shape` `width` `height` `class` `direction` `top` `left` `grid-rows` `grid-columns` `grid-gap` `horizontal-gap` `vertical-gap` `source-arrowhead` `target-arrowhead` `constraint` `layers` `scenarios` `steps` `classes` `vars` 等。

- 若确实需要同名节点，用引号包起来或换 ID（如 `mcp_icon`），label 显示中文/原文。
- `.d2` 里 `icon: xxx` 即使 xxx 不是 URL，也会被当作图片路径；浏览器会请求这个路径，页面自检会报缺资源。构建脚本也会警告非内嵌资源。

## 常见写法陷阱

- **文件不要带 BOM**：PowerShell `Set-Content` 等工具会写入 BOM，D2 会把首行 `vars:` 解析成游离节点，表现为形状数暴增、标题回退成文件名。`build.mjs` 读取时会自动去掉 BOM，但用其它工具校验时仍会踩坑。
- **注释只有 `#`**：`//` 不是注释，`// 说明文字` 会被当成一个节点，导致形状数暴增、画布异常变宽（实测 4 列图被撑到 8000px+ 宽）。`build.mjs` 检到以 `//` 开头的形状会直接报错。
- hex 颜色必须加引号：`style.fill: "#ffe8cc"`（否则 `#` 后面被当作注释）。
- 连接标签里的 `#` 也要处理（用引号或避开）。
- 节点 key 支持空格（`a shape`），但为避免引用歧义，建议用英文 ID + 中文 label。
- 覆盖样式时节点路径要写完整（嵌套节点用 `a.b.c.style.fill`）；引用已有连接用 `(a -> b)[0]`，即使只有一条也要写 `[0]`。
- `*.style.opacity: 0.3` 会作用于所有当前作用域节点；要排除某节点需显式再设 `1`。
- 修改节点的 fill 会覆盖主题色；改回时可用 `style.fill: transparent` 或重置为具体颜色。
