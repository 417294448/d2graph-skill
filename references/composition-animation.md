# 单板动画与构建管线

页面同时内嵌静态与动态两份图，默认打开静态图（关掉连线流动与图标传输）；加 `--animated` 时默认打开动态图。页面内可随时切换两种模式。

## 单板动画（D2）

```d2
a -> b: flow { style.animated: true }              # 连线虚线流动
a -> c: icons { icon.style.animated: 2/s }         # 每秒 2 个图标沿连线传输
a -> d: timed { icon.style.animated: 200ms }       # 200ms 走完一次
a -> e: custom { icon.style.animated: 3/s; icon.shape: diamond }  # circle|square|triangle|diamond
```

- `style.animated: true` 也可用于形状（轻微弹跳）。
- `icon.shape` 默认 circle；图标颜色跟随连线 `style.stroke`。
- 自定义图片图标需要内嵌/本地资源（本 skill 不推荐远程 URL）。
- **不使用多画板**：`layers` / `scenarios` / `steps` 在本 skill 中禁止，`build.mjs` 会报错。动态效果来自连线/图标动画，而不是画板切换。

## build.mjs 做了什么

输入单画板 `.d2`（可放在系统临时目录），输出单文件 HTML（**不含源码**）：

1. `d2.validate(source)`：校验语法；有错误直接失败并打印行列。注意它不会拦截 `//`——D2 注释只有 `#`，`// 说明` 会被当成节点，所以编译后还会检查是否有以 `//` 开头的形状，有则直接失败。
2. `d2.compile(source, { layout, target: '*', animateInterval, animateDuration })`（过渡帧必须在编译阶段就带上才会生成；页面要能切到动态图，所以总是带上）。
3. 枚举画板，**要求只有 root 一个**，否则报错退出。普通图在渲染前做两步路由处理：往返两条线先把回程线中段垂直侧移（否则 D2 会把两个方向的标签叠在同一处），再把折线路由转为平滑三次贝塞尔曲线，两点直连使用轻微弧度；保留节点位置、连接端点和路由锚点，已有曲线与时序图消息不改。所有静态、动态及 Sketch 副本使用相同处理；最终需检查曲线是否侵入节点或偏离标签。
4. 渲染两份静态 SVG（浅色 + 深色主题，`scale: 1`、`pad` 统一、`salt` 防止 ID 冲突）用于导出，记录宽高：先在编译结果上关掉 `animated` / `iconAnimation` / `iconShape`，所以导出的 SVG 永远不含动画。
   - 形状数 >100 警告；存在非内嵌 `href` 警告；带标签的连线短于标签所需空间（按主方向取标签高/宽 + 40px）时警告，提示调大容器 `vertical-gap` / `horizontal-gap`。
5. 总是渲染两份嵌入页面的图：带浅色 + 深色主题的静态 SVG（`staticSvg`），以及整段动画 SVG（`animated`，单画板关闭 `animateProgress`，不显示时间轴进度线）；同时渲染导出的动画 SVG（`animatedFile`）。解析时间轴并校验画板在停留点唯一可见。
   - 用同一份编译结果再加 `sketch: true` 渲染 Sketch 版本：每板的 `sketchLight` / `sketchDark` 导出副本、`sketch` 对象（`staticSvg` / `animated` / `animatedFile` / `canvases` / `groups`），Sketch 与 SVG 布局、画布尺寸一致，页面内按 `R` 切换。
   - 所有 SVG 里尺寸接近整张画布的底色矩形会被打上 `data-canvas="1"`，页面切换画布背景时靠它定位。
6. 按画布尺寸估算页面默认"铺满宽度"时的缩放（参照 1440×900 视口，最多放大到 2 倍），低于 45% 打 warning，提示缩短主链。
7. 打包 payload 注入 `assets/page.template.html`：`mode`（`static` / `animated`，页面默认打开哪种）/ `canvases`（SVG 两份图各自的画布尺寸）/ `containers`（容器分组的 class，即有子节点的形状 ID 的 base64，供边框风格区别对待）/ `title` / `description` / `fileName`（取自输出 HTML 文件名，用于下载文件命名）/ 画板（含 `light` / `dark` / `sketchLight` / `sketchDark`）/ `staticSvg` / `animated` / `animatedFile` / `sketch`（Sketch 渲染模式的同款静态、动画、画布尺寸与偏移），**不包含 `.d2` 源码**。内嵌两套渲染会让页面体积约为纯 SVG 时的 3–4 倍，仍受 4 MB 告警约束。

## 页面（模板）行为

- 布局：顶栏（文件名 + 快捷键）→ 大标题与描述 → 网格画布（图居中，四角裁切标记即导出范围，左上角实时显示画布尺寸与缩放比例）→ 图注与参数表 + 导出列表。
- 画布：底色由画布背景预设决定（浅灰蓝 / 纯白 / 暖米 / 淡青），切换时同步改画布底色矩形、连线标签遮罩（`.fill-N7`）与画布容器底色；导出的 SVG / PNG 也跟随当前预设。竖长图（高 > 宽 × 1.2）允许更高的显示高度。
- 边框风格：十二种预设循环切换——卡片（默认，模板原样：无边框 + 卡片阴影）、白卡（白底、无描边、圆角 6、投影、靛蓝文字）、玻璃（半透明白底 + 1px 白边 + 柔光）、渐变（品牌靛蓝渐变 + 白字）、霓虹（深色卡 + 青色描边 + 发光，导出时发光降级为 1.6px 描边）、极简（保留语义色、去描边去阴影、圆角 8）、线稿（白底黑字 1px 黑边，适合打印）、便签（淡黄便签纸 + 投影）、叠层（卡片背后垫一层错位副本）、线框（1.5px 实线、去阴影）、工程（1px 实线、矩形直角）、草稿（1.5px 虚线、圆角 6）。
  - 需要新增 filter / 渐变时由页面注入 `<defs>`（阴影 `d2-card-shadow`、发光 `d2-card-glow`、渐变 `d2-card-gradient`），导出副本同样带上；滤镜类风格在导出（record=false）时自动降级，避免 Figma / Illustrator 忽略或栅格化；叠层注入的副本标记 `data-b-extra`，切回卡片时移除。
- 画布背景：九种预设——浅灰蓝 / 纯白 / 暖米 / 淡青 / 夜间 / 点阵 / 蓝图 / 渐变 / 透明。夜间会把图内文字与连线提亮、卡片填充压暗（按 HSL 换色，记录 `data-n-fill` / `data-n-stroke` 以便还原）；点阵与蓝图注入 `<pattern>`（`d2-bg-dots` / `d2-bg-grid`），渐变注入 `d2-bg-gradient`，画布矩形引用它们；透明底导出 PNG / GIF 时不填充底色。
  - 边框颜色取节点自己的文字色（`<text fill>`），保留模板语义配色；容器（`payload.containers`）用更细更淡的边框；ER 表头（`.class_header`）与所有连线不受影响。圆角只对矩形有效，云、圆柱、人形等路径形状只改线宽与线型。
  - 页面与导出共用 `paintBorders`：直接改属性与行内样式（不靠 CSS `!important`），导出时用 `DOMParser` 解析副本重画再序列化，SVG / PNG / 动画 SVG 都跟随当前风格，在 Figma / Illustrator 里打开也一致。页面里改之前把原值存进 `data-b-*`，切回卡片原样恢复。
- 划线风格：六种预设循环切换——原样（默认，模板语义：主线实线、异步/事件虚线）、实线、虚线（`10 8`）、点线（`1.5 4`）、主链强调（主线加粗至 1.6 倍、其余变细至 0.6 倍并降到 0.5 透明度）、圆头（`stroke-linecap` / `stroke-linejoin: round`）。
  - 页面与导出共用 `paintLines`：只改 `path.connection` 的虚线、端点、线宽与透明度，不动颜色、箭头与标签；动画流动线（`.animated-connection`）的虚线属于动画本身，保持原样。页面里改之前把原值存进 `data-l-style`，切回原样后恢复；导出用 `lineText` 解析副本重画再序列化，SVG / PNG / 动画 SVG 都跟随当前风格。
- 悬浮控制坞：静态 / 动态切换、SVG / Sketch 渲染模式切换、画布背景切换、边框风格切换（按钮图示即当前风格的预览）、划线风格切换、播放/暂停（两套机制一起控制：连线流动 `style.animated` 是 CSS 动画，走 Web Animations API；图标沿线传输 `icon.style.animated` 是 SMIL `<animateMotion>`，不在 `getAnimations()` 里，挂在内层 `svg.d2-svg` 自己的时钟上，须对外层和内层 `<svg>` 都调用 `pauseAnimations()` / `unpauseAnimations()`。自检会断言暂停后两者都停）、铺满宽度（默认，最多放大到 2 倍，纵向超出随页面滚动）/ 适应窗口 / 实际尺寸三档缩放切换（实际尺寸下可拖拽平移）、全屏。单画板时隐藏上一板/下一板、标签页、计数与进度条。
- 渲染模式：页面同时内嵌 SVG 与 Sketch（D2 `sketch: true` 手绘风）两套静态 / 动态图，按 `R` 或控制坞按钮切换；切换时沿用当前 静态/动态 模式并重绑画布、背景、边框、划线风格与导出。Sketch 导出文件名带 `-sketch` 后缀；参数表的"渲染模式"与页脚会显示当前模式。
- 切换模式或渲染模式会整张换图并重绑状态：动画、缩放、播放控件都按新模式重置；静态与动态、SVG 与 Sketch 的画布尺寸可能略有差异，缩放按各自尺寸重算。
- 静态模式（默认打开）：隐藏播放/暂停、进度条与"动画 SVG / GIF 动图"导出行；切到动态模式后显示。
- GIF 导出：动态模式下点击「GIF 动图」，页面把当前动画 SVG 按 8fps 逐帧冻结（CSS 动画用 Web Animations `currentTime`、SMIL 用 `setCurrentTime`，把 `stroke-dashoffset`、`opacity`、`animateMotion` 位移矩阵烘焙进克隆 SVG），每帧画到 canvas 后取像素，经中位切分量化到 256 色、再内嵌的 LZW 编码器写成循环 GIF89a；最长边 2400px（常见画板保持原尺寸），跟随当前渲染模式、画布背景预设、边框与划线风格，导出提示实时显示帧进度（`k/总数`）。全程不依赖网络或原生工具，生成期间临时暂停动画，结束后恢复原来的播放/暂停状态。
- 快捷键：`M` 静态/动态，`R` SVG / Sketch 渲染模式，`B` 画布背景，`E` 边框风格，`L` 划线风格，`Space` 播放/暂停，`0` 切换缩放，`F` 全屏，`←` / `→` 切换画板（多画板时）。
- 图注：`vars.d2-config.data.root` 提供则显示图注，否则用 `description` 作为"关于这张图"；两者都没有则隐藏。
- 下载：导出列表逐行显示格式、实际文件名与像素尺寸——SVG、PNG @1x/2x/3x、动画 SVG、GIF 动图（后两项仅动态模式显示）；另有全部 PNG/ZIP、全部 SVG/ZIP。PNG 由浏览器把 SVG 画到 canvas 导出，填充色取画布背景，主题跟随系统深浅色。
- 视觉：浅色/深色跟随系统；强调色与模板 `main` 主线同色（浅 `#2F6FDE` / 深 `#6E9BFF`）；只用系统字体（SF Pro / PingFang SC / Segoe UI / 微软雅黑），技术数据用等宽字体，完全离线。
- 自检：`?selftest=1` 会切到动态图播放 3.5 秒验证推进与暂停、切回静态图确认没有残留动画、逐个切换画布背景确认底色变化与导出跟随、逐个切换边框风格确认描边与阴影变化、导出跟随且切回卡片后原样恢复、逐个切换划线风格确认连线虚实变化、导出跟随且切回原样后恢复、切换到 Sketch 确认手绘覆盖层生效且动画与导出正常、切回 SVG 确认不残留、用小尺寸少帧合成一次 GIF 校验 GIF89a 头 / 循环扩展 / 结束块，然后导出画板 PNG 与两个 ZIP，并把结果和 base64 写进 DOM 供 `scripts/check.mjs` 收集。
- `prefers-reduced-motion`：不自动播放。

## check.mjs 做了什么

用无头浏览器（Chrome/Edge/Chromium，CDP 协议）打开页面 `?selftest=1`：

- 等待 `#selftest` 出现（默认 90s；`--wait` 可调）；
- **继续等待逐板 PNG 与两个 ZIP 的 base64 全部写入 DOM**（`#selftest` 先于它们出现，早收集会漏文件）；
- 断言：`ready=true`、播放推进（结束时间 > 开始时间）、暂停后 SMIL 时钟不再前进且没有仍在运行的 Web Animation（`pause:ok`）、切回静态图后没有残留动画（`static:ok`）、画布背景预设切换后底色确实变化且导出的 SVG 跟随预设、边框风格切换后描边宽度/虚线/阴影符合预设且导出跟随、切回卡片后无残留（`border:ok`）、划线风格切换后连线虚实符合预设且导出跟随、切回原样后无残留（`line:ok`）、SVG / Sketch 渲染模式切换后手绘覆盖层生效且导出跟随、切回 SVG 无残留（`renderer:ok`）、GIF 合成生成合法的 GIF89a 数据（`gif:ok`）、无浏览器报错/资源加载失败；
- 可选 `--out <dir>`：写入 `<slug>.png`（2x）、`<slug>.svg`，`all-boards@2x.zip`，`--anim` 再写 `*-animated.svg`（页面始终内嵌动画 SVG）；
- 可选 `--screenshot <png>` 截页面图（`--board N` 指定画板）。

## 已知限制与取舍

- 只走 WASM 渲染：能出 SVG / 动画 SVG / PNG / ZIP；**GIF 由页面内逐帧合成**（最长边 2400px（常见画板保持原尺寸）、约 8fps、256 色，体积与清晰度受 GIF 格式限制，首尾循环不一定与各条动画周期严格对齐）；**MP4、WebM、PDF、PPTX、ASCII 需要原生 D2 CLI**，本 skill 不依赖。
- D2 的动画是 alpha 特性，行为可能随版本变化；依赖固定在 package.json 的 `@d2lang/d2`。
- 远程图标/图片会让离线页面缺图，PNG 导出复杂化——优先使用纯形状/颜色。
- 中文字体：D2 内嵌字体不含 CJK，中文标签依赖系统字体渲染，截图/PNG 在不同机器上会有细微差异。
- TALA 布局有随机性，只作为架构类图过宽时的备选；改布局引擎后应重跑 `check.mjs` 并查看完整 PNG，确认缩放提升没有以主链方向混乱或连线绕行增加为代价。
