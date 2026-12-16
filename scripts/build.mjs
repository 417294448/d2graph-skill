#!/usr/bin/env node
// 构建单张架构图页面（每次一张图，产物不含 D2 源码）
// 输入 .d2 只允许 root 一个画板，可放在系统临时目录，不落地到工作区。
// 用法: node scripts/build.mjs <input.d2> <output.html> [--animated]
//         [--interval 2600] [--duration 400] [--pad 40]
//         [--theme 0] [--dark-theme 200] [--layout elk|dagre|tala]
// 页面同时内嵌静态与动态两份图，默认打开静态图（无连线流动、无图标传输）；
// 加 --animated 则默认打开动态图。页面内可随时切换 静态 / 动态、画布背景预设、方框边框风格与连线划线风格。
// --layout 不传时读取 .d2 里 vars.d2-config.layout-engine，都没有则用 elk。
// 回执包含画板尺寸、形状/连接数、页面默认"铺满宽度"缩放估算（低于 45% 告警）与页面大小。
// payload 里的 containers 列出容器分组的 class（形状 ID 的 base64），页面切换边框风格时给容器更轻的边框。
// 依赖: @d2lang/d2 (WASM)。优先使用本 skill 目录下的 node_modules；
//       也可用环境变量 D2_NODE_MODULES 指向其它 node_modules 目录。
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const skillRoot = path.resolve(here, '..');

function loadD2() {
  const bases = [];
  if (process.env.D2_NODE_MODULES) bases.push(path.join(process.env.D2_NODE_MODULES, 'noop.cjs'));
  bases.push(fileURLToPath(import.meta.url));
  let lastError;
  for (const base of bases) {
    try {
      const requireFrom = createRequire(base);
      return requireFrom('@d2lang/d2').D2;
    } catch (error) {
      lastError = error;
    }
  }
  throw new Error(
    `找不到 @d2lang/d2（${lastError?.message || '未安装'}）。请先执行: cd "${skillRoot}" && npm install`,
  );
}

function parseArgs(argv) {
  const positional = [];
  const flags = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg.startsWith('--')) {
      const key = arg.slice(2);
      const next = argv[i + 1];
      if (next === undefined || next.startsWith('--')) flags[key] = true;
      else { flags[key] = next; i += 1; }
    } else positional.push(arg);
  }
  return { positional, flags };
}

const USAGE = '用法: node scripts/build.mjs <input.d2> <output.html> [--animated] [--interval ms] [--duration ms] [--pad px] [--theme id] [--dark-theme id] [--layout elk|dagre|tala]';

const { positional, flags } = parseArgs(process.argv.slice(2));
const [inputArg, outputArg] = positional;
if (!inputArg || !outputArg || flags.help) {
  console.error(USAGE);
  process.exit(flags.help ? 0 : 2);
}

const inputPath = path.resolve(inputArg);
const outputPath = path.resolve(outputArg);
const templatePath = path.join(skillRoot, 'assets', 'page.template.html');
const interval = Number(flags.interval ?? 2600);
const duration = Number(flags.duration ?? 400);
const pad = Number(flags.pad ?? 40);
const theme = Number(flags.theme ?? 0);
const darkTheme = Number(flags['dark-theme'] ?? 200);
const maxShapesPerBoard = 100;
const maxPageBytes = 4 * 1024 * 1024;
const minReadableZoom = 0.45;
// 页面默认打开静态图；--animated 让页面默认打开动态图。两种图始终都内嵌。
const animatedMode = Boolean(flags.animated);

// 参照 1440×900 视口估算页面默认"铺满宽度"时的缩放（与模板 CSS 一致）：
// 画布可用宽约 1232px，最多放大到 2 倍；"适应窗口"模式另有高度上限（70vh≈630px，竖长图放宽到 1100px）。
function fillZoom(width) {
  return Math.min(2, 1232 / width);
}

if (!Number.isFinite(interval) || interval <= 0) {
  console.error('--interval 必须是正数（毫秒）');
  process.exit(2);
}
if (!(duration >= 0 && duration < interval)) {
  console.error(`--duration (${duration}) 必须小于 --interval (${interval})，否则画板没有停留时间`);
  process.exit(2);
}

const source = readFileSync(inputPath, 'utf8');
const template = readFileSync(templatePath, 'utf8');
// 未传 --layout 时沿用 .d2 里 vars.d2-config.layout-engine 的声明（如流程图模板用 dagre），都没有则用 elk。
const declaredLayout = (source.match(/^\s*layout-engine:\s*(elk|dagre|tala)\b/m) || [])[1];
const layout = String(flags.layout ?? declaredLayout ?? 'elk');

function collectBoards(board, parts, kind, out) {
  out.push({
    path: parts.join('.'),
    kind,
    rawName: board.name,
    shapes: (board.shapes || []).length,
    connections: (board.connections || []).length,
  });
  for (const group of ['layers', 'scenarios', 'steps']) {
    for (const child of board[group] || []) collectBoards(child, [...parts, group, child.name], group, out);
  }
  return out;
}

function parseCaption(value) {
  if (typeof value !== 'string') return { name: '', caption: '' };
  const cut = value.indexOf('|');
  return cut === -1
    ? { name: value.trim(), caption: '' }
    : { name: value.slice(0, cut).trim(), caption: value.slice(cut + 1).trim() };
}

function slug(boardPath, index) {
  const base = boardPath === '' ? 'root' : boardPath.replace(/\./g, '-');
  return `${String(index + 1).padStart(2, '0')}-${base}`;
}

// 读取 <style> 里的 @keyframes。同名关键帧会在 prefers-reduced-motion 块里再定义一次，只取第一次出现的。
function readKeyframes(svg) {
  const style = (svg.match(/<style[\s\S]*?<\/style>/) || [''])[0];
  const map = new Map();
  const re = /@keyframes\s+([\w-]+)\s*\{/g;
  let match;
  while ((match = re.exec(style))) {
    let depth = 1;
    let i = re.lastIndex;
    while (i < style.length && depth > 0) {
      const ch = style[i];
      if (ch === '{') depth += 1;
      else if (ch === '}') depth -= 1;
      i += 1;
    }
    if (!map.has(match[1])) map.set(match[1], style.slice(re.lastIndex, i - 1));
  }
  return map;
}

// 关键帧用 steps(1,end)，某个百分比的值保持到下一个关键帧。返回画面可见的百分比区间。
function visibleRanges(body) {
  const stops = [];
  for (const m of body.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const visible = /clip-path:\s*none|opacity:\s*1(?!\d)/.test(m[2]);
    for (const selector of m[1].split(',')) {
      const pct = Number(selector.trim().replace('%', ''));
      if (Number.isFinite(pct)) stops.push({ pct, visible });
    }
  }
  stops.sort((a, b) => a.pct - b.pct);
  const ranges = [];
  for (let i = 0; i < stops.length; i += 1) {
    if (!stops[i].visible) continue;
    const end = i + 1 < stops.length ? stops[i + 1].pct : 100;
    if (end > stops[i].pct) ranges.push([stops[i].pct, end]);
  }
  return ranges;
}

// 动画 SVG 里每个画板是一组 <g style="animation: d2Transition-…">；开启 animate-duration 后，
// 画板之间会插入若干过渡帧，它们共用同一条时间轴。
function parseTimeline(svg, boardCount, intervalMs, durationMs) {
  const keyframes = readKeyframes(svg);
  const groups = [...svg.matchAll(/<g style="animation: (d2Transition-[\w-]+) (\d+)ms ([^"]+)"/g)]
    .map((m) => ({
      index: Number(m[1].match(/-(\d+)$/)[1]),
      totalMs: Number(m[2]),
      ranges: visibleRanges(keyframes.get(m[1]) || ''),
    }))
    .sort((a, b) => a.index - b.index);
  if (!groups.length) throw new Error('动画 SVG 里没有找到画板');
  groups.forEach((g, i) => {
    if (g.index !== i) throw new Error('画板关键帧序号不连续');
  });

  const total = boardCount * intervalMs;
  const visibleAt = (g, pct) => g.ranges.some(([a, b]) => pct >= a && pct < b);
  const holdPct = (k) => ((k * intervalMs + (durationMs + intervalMs) / 2) / total) * 100;
  for (let k = 0; k < boardCount; k += 1) {
    const hit = groups.filter((g) => visibleAt(g, holdPct(k)));
    if (hit.length !== 1) throw new Error(`画板 ${k + 1} 在时间轴上匹配到 ${hit.length} 个画面`);
  }
  for (const g of groups) {
    const longest = g.ranges.reduce((best, r) => (r[1] - r[0] > best[1] - best[0] ? r : best), [0, 0]);
    g.slot = Math.min(boardCount - 1, Math.floor((((longest[0] + longest[1]) / 2) / 100) * boardCount));
  }
  if (groups.some((g) => g.totalMs !== total)) throw new Error('动画总时长与 画板数 × 间隔 不一致');
  return groups;
}

// 静态图：编译后关掉连线流动与图标传输，渲染出的 SVG 不含 CSS 关键帧与 SMIL。
// iconShape 也要一起去掉，否则 D2 会在连线中间留一个孤立的静态图标。
function freeze(diagram) {
  const still = JSON.parse(JSON.stringify(diagram));
  for (const shape of still.shapes || []) shape.animated = false;
  for (const connection of still.connections || []) {
    connection.animated = false;
    delete connection.iconAnimation;
    delete connection.iconShape;
  }
  if (still.root) still.root.animated = false;
  return still;
}

// 给画布底色矩形打上 data-canvas="1"，页面切换画布背景时靠它定位。
// 只有尺寸接近整张画布的矩形才是画布底色，避免误伤表格、节点等形状。
function tagCanvas(svg) {
  const box = (svg.match(/<svg[^>]*viewBox="0 0 (\d+) (\d+)"/) || []).slice(1).map(Number);
  if (box.length !== 2) return svg;
  let done = false;
  return svg.replace(/<rect\b[^>]*>/g, (tag) => {
    if (done) return tag;
    const width = Number((tag.match(/\bwidth="([^"]+)"/) || [])[1]);
    const height = Number((tag.match(/\bheight="([^"]+)"/) || [])[1]);
    if (!width || !height || width < box[0] * 0.8 || height < box[1] * 0.8) return tag;
    done = true;
    return tag.replace(/^<rect\b/, '<rect data-canvas="1"');
  });
}

const D2 = loadD2();
const d2 = new D2();
let exitCode = 0;
try {
  const report = await d2.validate(source);
  for (const d of report.diagnostics || []) {
    console.log(`[${d.severity}] ${d.file}:${d.line}:${d.column} ${d.message}`);
  }
  if (!report.valid) throw new Error('D2 源码校验未通过，先修复上面的错误');

  // 过渡帧必须在 compile 阶段就带上 animate-duration 才会生成；页面要能切到动态，所以总是带上。
  const root = await d2.compile(source, { layout, target: '*', animateInterval: interval, animateDuration: duration });
  const { diagram, renderOptions } = root;
  const boards = collectBoards(diagram, [], 'root', []);
  if (boards.length !== 1) {
    const extra = boards.slice(1).map((b) => b.path).join(', ');
    throw new Error(`本 skill 每次只生成一张图，检测到 ${boards.length} 个画板（${extra}）。请删除 layers / scenarios / steps 声明，只保留 root。`);
  }
  // 容器（有子节点的形状）在 SVG 里和普通节点是平铺的兄弟分组，单靠 CSS 分不出来；
  // 分组 class 是形状 ID 的 base64，列出容器的分组 class，页面切换边框风格时给容器更轻的边框。
  const shapeIds = (diagram.shapes || []).map((shape) => shape.id).filter(Boolean);
  const containers = shapeIds
    .filter((id) => shapeIds.some((other) => other.startsWith(`${id}.`)))
    .map((id) => Buffer.from(id).toString('base64'));
  const captions = diagram.config?.data || {};
  const title = String(diagram.config?.title || path.basename(inputPath, path.extname(inputPath)));
  const description = String(diagram.config?.description || '');

  for (const [index, board] of boards.entries()) {
    const cap = parseCaption(captions[board.path === '' ? 'root' : board.path]);
    board.name = cap.name || board.rawName || (board.path === '' ? '总览' : board.path);
    board.caption = cap.caption;
    board.slug = slug(board.path, index);

    const compiled = await d2.compile(source, { layout, target: board.path });
    // 导出的 SVG / PNG 始终是静态图；动画只存在于页面切到动态模式时与动画 SVG 里。
    const still = freeze(compiled.diagram);
    const base = {
      ...compiled.renderOptions,
      scale: 1,
      pad,
      animateInterval: 0,
      animateProgress: false,
      noXMLTag: true,
      salt: `s${index}`,
    };
    board.light = tagCanvas(await d2.render(still, { ...base, themeID: theme, darkThemeID: null }));
    board.dark = tagCanvas(await d2.render(still, { ...base, themeID: darkTheme, darkThemeID: null }));
    // 静态图直接嵌入页面：浅色与深色主题都在里面，跟随系统配色。
    board.page = tagCanvas(await d2.render(still, { ...base, themeID: theme, darkThemeID: darkTheme }));
    const size = board.light.match(/<svg[^>]*\swidth="(\d+)"\sheight="(\d+)"/);
    board.width = size ? Number(size[1]) : 0;
    board.height = size ? Number(size[2]) : 0;

    if (board.shapes > maxShapesPerBoard) {
      console.log(`[warning] ${board.path || 'root'} 有 ${board.shapes} 个形状，超过建议上限 ${maxShapesPerBoard}，考虑拆成多个画板`);
    }
    const external = [...board.light.matchAll(/(?:xlink:)?href="([^"]+)"/g)]
      .map((match) => match[1])
      .filter((value) => !value.startsWith('data:') && !value.startsWith('#'));
    if (external.length) {
      console.log(`[warning] ${board.path || 'root'} 引用了非内嵌资源，页面离线会缺图，PNG 导出可能失败: ${[...new Set(external)].join(', ')}`);
    }
  }

  const animatedBase = {
    ...renderOptions,
    themeID: theme,
    darkThemeID: darkTheme,
    target: '*',
    pad,
    animateInterval: interval,
    animateDuration: duration,
    // 单画板没有画板切换，D2 的时间轴进度线只是视觉噪声，关闭。
    animateProgress: boards.length > 1,
  };
  const animatedSvg = tagCanvas(await d2.render(diagram, { ...animatedBase, noXMLTag: true }));
  const animatedFile = tagCanvas(await d2.render(diagram, { ...animatedBase, noXMLTag: false }));
  const staticSvg = boards[0].page;

  const canvasOf = (svg) => (svg.match(/<svg[^>]*viewBox="0 0 (\d+) (\d+)"/) || []).slice(1).map(Number);
  const staticCanvas = canvasOf(staticSvg);
  const animatedCanvas = canvasOf(animatedSvg);
  if (staticCanvas.length !== 2 || animatedCanvas.length !== 2) throw new Error('无法读取画布尺寸');
  const canvas = animatedMode ? animatedCanvas : staticCanvas;

  // D2 把所有画板放在一张共享画布的左上角。页面里把每个画板居中；
  // 有过渡帧相连的画板必须用同一个偏移，否则过渡时内容会跳。
  const frames = parseTimeline(animatedSvg, boards.length, interval, duration);
  const frameCount = frames.length;
  const tweenFrames = frames.length - boards.length;
  const framesPerSlot = boards.map((_, k) => frames.filter((g) => g.slot === k).length);
  const chainOf = [0];
  for (let k = 1; k < boards.length; k += 1) chainOf.push(framesPerSlot[k] > 1 ? chainOf[k - 1] : chainOf[k - 1] + 1);
  const chainSize = new Map();
  boards.forEach((board, k) => {
    const size = chainSize.get(chainOf[k]) || { width: 0, height: 0 };
    chainSize.set(chainOf[k], { width: Math.max(size.width, board.width), height: Math.max(size.height, board.height) });
  });
  const groups = frames.map((g) => {
    const size = chainSize.get(chainOf[g.slot]);
    return { slot: g.slot, dx: Math.round((animatedCanvas[0] - size.width) / 2), dy: Math.round((animatedCanvas[1] - size.height) / 2) };
  });

  const d2Version = (animatedSvg.match(/d2Version="([^"]+)"/) || animatedSvg.match(/data-d2-version="([^"]+)"/) || [])[1] || 'unknown';

  const payload = {
    mode: animatedMode ? 'animated' : 'static',
    title,
    description,
    fileName: path.basename(outputPath, path.extname(outputPath)),
    generatedAt: new Date().toLocaleString('zh-CN', { hour12: false }),
    d2Version,
    layout,
    interval,
    duration,
    canvas: { width: canvas[0], height: canvas[1] },
    canvases: {
      static: { width: staticCanvas[0], height: staticCanvas[1] },
      animated: { width: animatedCanvas[0], height: animatedCanvas[1] },
    },
    boards: boards.map(({ path: boardPath, kind, name, caption, slug: fileSlug, width, height, light, dark }) => ({
      path: boardPath, kind, name, caption, slug: fileSlug, width, height, light, dark,
    })),
    groups,
    containers,
    staticSvg,
    animated: animatedSvg,
    animatedFile,
  };

  const json = JSON.stringify(payload)
    .replace(/</g, '\\u003c')
    .replace(/[\u2028\u2029]/g, (ch) => (ch === '\u2028' ? '\\u2028' : '\\u2029'));
  if (!template.includes('__PAYLOAD__') || !template.includes('__TITLE__')) throw new Error('模板缺少 __TITLE__ / __PAYLOAD__ 占位符');
  const html = template
    .replace('__TITLE__', () => title.replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch])))
    .replace('__PAYLOAD__', () => json);

  mkdirSync(path.dirname(outputPath), { recursive: true });
  writeFileSync(outputPath, html);

  const pageBytes = Buffer.byteLength(html);
  const kb = (n) => `${(n / 1024).toFixed(1)} KB`;
  console.log(`已生成 ${outputPath}`);
  console.log(`  标题: ${title}`);
  console.log(`  模式: 默认打开${animatedMode ? '动态（--animated）' : '静态（默认）'}，页面内可切换 静态 / 动态 与画布背景`);
  console.log(`  画板: ${boards.length} 个，布局 ${layout}，D2 ${d2Version}`);
  for (const b of boards) {
    console.log(`    ${b.slug.padEnd(40)} ${b.width}x${b.height}  ${b.shapes} 形状 / ${b.connections} 连接  ${b.name}`);
  }
  console.log(`  画布: 静态 ${staticCanvas[0]}x${staticCanvas[1]}，动态 ${animatedCanvas[0]}x${animatedCanvas[1]}`);
  console.log(`  动画: ${frameCount} 个画面（过渡帧 ${tweenFrames} 个），播放间隔 ${interval}ms，过渡 ${duration}ms，时间轴 ${(boards.length * interval) / 1000}s`);
  console.log(`  过渡帧分布: ${framesPerSlot.join(' / ')}`);
  console.log(`  页面: ${kb(pageBytes)}`);
  const zoom = fillZoom(canvas[0]);
  console.log(`  可读性: 默认铺满宽度时约缩放到 ${Math.round(zoom * 100)}%（参照 1440×900 视口）`);
  if (zoom < minReadableZoom) {
    console.log(`[warning] 画布 ${canvas[0]}×${canvas[1]} 铺满宽度后文字难以阅读：缩短主链（合并同步步骤、去掉中转节点、把连线标签的说明移进节点），主链仍 ≥ 6 段时改用 direction: down；调整办法见 references/templates.md「可读性调整」`);
  }
  if (pageBytes > maxPageBytes) {
    console.log('[warning] 页面超过 4 MB，主要是过渡帧与内嵌图占体积；可减小 --duration，或减少会触发过渡的画板');
  }
} catch (error) {
  console.error(`构建失败: ${error.message}`);
  exitCode = 1;
} finally {
  await d2.dispose();
}
process.exit(exitCode);
