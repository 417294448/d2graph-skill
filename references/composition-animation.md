# 单板动画与构建管线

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

输入单画板 `.d2`（可放在系统临时目录），输出单文件 HTML（内嵌画板、动画 SVG、播放器脚本，**不含源码**）：

1. `d2.validate(source)`：校验语法；有错误直接失败并打印行列。
2. `d2.compile(source, { layout, target: '*', animateInterval, animateDuration })`。
3. 枚举画板，**要求只有 root 一个**，否则报错退出。
4. 渲染两份静态 SVG（浅色 + 深色主题，`scale: 1`、`pad` 统一、`salt` 防止 ID 冲突），记录宽高。
   - 形状数 >100 警告；存在非内嵌 `href` 警告。
5. 渲染整段动画 SVG（单画板关闭 `animateProgress`，不显示时间轴进度线），解析时间轴并校验画板在停留点唯一可见。
6. 打包 payload 注入 `assets/page.template.html`：`title` / `description` / `fileName`（取自输出 HTML 文件名，用于下载文件命名）/ 画板 / 动画，**不包含 `.d2` 源码**。

## 页面（模板）行为

- 播放/暂停：控制连线流动、图标传输等循环动画（Web Animations API）。单画板时隐藏上一板/下一板、标签页、计数与进度条。
- 图注：`vars.d2-config.data.root` 提供则显示，否则隐藏图注卡片。
- 下载：当前画板 SVG / PNG 1x/2x/3x；全部 PNG/ZIP；全部 SVG/ZIP；动画 SVG。PNG 由浏览器把 SVG 画到 canvas 导出，填充色取舞台背景，主题跟随系统深浅色。
- 自检：`?selftest=1` 会播放 3.5 秒验证推进、导出画板 PNG 与两个 ZIP，并把结果和 base64 写进 DOM 供 `scripts/check.mjs` 收集。
- `prefers-reduced-motion`：不自动播放。

## check.mjs 做了什么

用无头浏览器（Chrome/Edge/Chromium，CDP 协议）打开页面 `?selftest=1`：

- 等待 `#selftest` 出现（默认 90s；`--wait` 可调）；
- **继续等待逐板 PNG 与两个 ZIP 的 base64 全部写入 DOM**（`#selftest` 先于它们出现，早收集会漏文件）；
- 断言：`ready=true`、播放推进（结束时间 > 开始时间）、无浏览器报错/资源加载失败；
- 可选 `--out <dir>`：写入 `<slug>.png`（2x）、`<slug>.svg`，`all-boards@2x.zip`，`--anim` 再写 `*-animated.svg`；
- 可选 `--screenshot <png>` 截页面图（`--board N` 指定画板）。

## 已知限制与取舍

- 只走 WASM 渲染：能出 SVG / 动画 SVG / PNG / ZIP；**GIF、MP4、WebM、PDF、PPTX、ASCII 需要原生 D2 CLI**，本 skill 不依赖。
- D2 的动画是 alpha 特性，行为可能随版本变化；依赖固定在 package.json 的 `@d2lang/d2`。
- 远程图标/图片会让离线页面缺图，PNG 导出复杂化——优先使用纯形状/颜色。
- 中文字体：D2 内嵌字体不含 CJK，中文标签依赖系统字体渲染，截图/PNG 在不同机器上会有细微差异。
- TALA 布局有随机性，改布局引擎后应重跑 `check.mjs` 确认。
