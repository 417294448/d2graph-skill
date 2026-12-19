#!/usr/bin/env node
// 构建单张架构图页面（每次一张图，产物附只读 D2 源码面板）
// 输入 .d2 只允许 root 一个画板，可放在系统临时目录，不落地到工作区。
// 用法: node scripts/build.mjs <input.d2> <output.html> [--animated]
//         [--interval 2600] [--duration 400] [--pad 40]（不传时读取 vars.d2-config.pad）
//         [--theme 0] [--dark-theme 200] [--layout elk|dagre|tala]
// 页面同时内嵌静态与动态两份图，默认打开静态图（无连线流动、无图标传输）；
// 加 --animated 则默认打开动态图。页面内可随时切换 静态 / 动态、SVG / Sketch 渲染模式、画布背景预设、方框边框风格与连线划线风格。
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

// 去掉 BOM：Windows 工具（PowerShell Set-Content 等）容易写入 BOM，D2 会把首行当成游离节点，
// 表现为形状数暴增、标题回退成文件名。
const source = readFileSync(inputPath, 'utf8').replace(/^\uFEFF/, '');
const template = readFileSync(templatePath, 'utf8');
// 未传 --layout 时沿用 .d2 里 vars.d2-config.layout-engine 的声明（如组织架构模板用 tala、业务流程图模板用 elk），都没有则用 elk。
const declaredLayout = (source.match(/^\s*layout-engine:\s*(elk|dagre|tala)\b/m) || [])[1];
const layout = String(flags.layout ?? declaredLayout ?? 'elk');
// 未传 --pad 时沿用 vars.d2-config.pad（如泳道模板用 24），都没有则用 40。
const declaredPad = (source.match(/^\s*pad:\s*(\d+)\s*$/m) || [])[1];
const pad = Number(flags.pad ?? declaredPad ?? 40);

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

// D2 的注释只有 #。写成 // 不会报错，而是被解析成一个游离节点，悄悄把画布撑宽、形状数变多。
function strayCommentNodes(diagram) {
  return (diagram.shapes || []).map((shape) => shape.id || '').filter((id) => id.trim().startsWith('//'));
}

// 带标签的连线太短时，标签会压在箭头或节点上。按连线主方向取标签在该方向上占用的尺寸
// （竖线看标签高度、横线看标签宽度）估算所需空间，在布局阶段提示调大容器间距。
function crowdedLabels(diagram) {
  const issues = [];
  for (const connection of diagram.connections || []) {
    const points = connection.route || [];
    if (!connection.label || points.length < 2) continue;
    let length = 0;
    for (let i = 1; i < points.length; i += 1) {
      length += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
    }
    const first = points[0];
    const last = points[points.length - 1];
    const vertical = Math.abs(last.y - first.y) >= Math.abs(last.x - first.x);
    const extent = vertical ? (connection.labelHeight || 0) : (connection.labelWidth || 0);
    const need = extent + 40;
    if (length < need) issues.push({ label: connection.label, src: connection.src, dst: connection.dst, length, need });
  }
  return issues;
}

// 识别左到右的简单树形结构（如思维导图）：单一根节点、每条边从左列指向右列、无环无跨层。
// 其他图返回 null，保持原布局与原生连线。
function leftToRightTree(diagram) {
  const shapes = diagram.shapes || [];
  const conns = diagram.connections || [];
  if (shapes.length < 3 || conns.length !== shapes.length - 1) return null;
  if (shapes.some((s) => s.type === 'sequence-diagram' || s.fields || s.methods || s.columns || s.children || s.level > 1)) return null;
  if (conns.some((c) => c.sequenceRole) || diagram.root?.type === 'sequence-diagram') return null;
  for (const c of conns) {
    const src = shapes.find((s) => s.id === c.src);
    const dst = shapes.find((s) => s.id === c.dst);
    if (!src || !dst || c.src === c.dst) return null;
    if (src.pos.x + src.width > dst.pos.x + 0.01) return null;
  }
  const byId = new Map(shapes.map((s) => [s.id, s]));
  if (byId.size !== shapes.length) return null;
  const children = new Map(shapes.map((s) => [s.id, []]));
  const incoming = new Map(shapes.map((s) => [s.id, 0]));
  for (const c of conns) {
    children.get(c.src).push(c.dst);
    incoming.set(c.dst, incoming.get(c.dst) + 1);
  }
  const roots = shapes.filter((s) => incoming.get(s.id) === 0);
  if (roots.length !== 1) return null;
  const depth = new Map([[roots[0].id, 0]]);
  const queue = [roots[0].id];
  while (queue.length) {
    const id = queue.shift();
    for (const child of children.get(id)) {
      if (depth.has(child)) return null;
      depth.set(child, depth.get(id) + 1);
      queue.push(child);
    }
  }
  if (depth.size !== shapes.length) return null;
  return { shapes, conns, byId, depth };
}

// 左到右树形图：把同一层级的卡片左边缘对齐到该层最左位置；连线随后按 D2 原生 dagre 风格重算。
function alignLeftToRightLevels(diagram) {
  const tree = leftToRightTree(diagram);
  if (!tree) return;
  const levelLeft = new Map();
  for (const s of tree.shapes) {
    const d = tree.depth.get(s.id);
    if (!levelLeft.has(d) || s.pos.x < levelLeft.get(d)) levelLeft.set(d, s.pos.x);
  }
  for (const s of tree.shapes) s.pos.x = levelLeft.get(tree.depth.get(s.id));
}

// 按 D2 dagre 原生风格重算左到右树形图的连线：从中线/上下边出发的平滑三次曲线，
// 卡片移动与纵向压缩后仍保持与样例一致的弧度与箭头落点。
function rebuildLeftToRightRoutes(diagram) {
  const tree = leftToRightTree(diagram);
  if (!tree) return;
  for (const c of tree.conns) {
    const s = tree.byId.get(c.src);
    const t = tree.byId.get(c.dst);
    const sx = s.pos.x + s.width / 2;
    const sy = s.pos.y + s.height / 2;
    const tx = t.pos.x + t.width / 2;
    const ty = t.pos.y + t.height / 2;
    const sRight = s.pos.x + s.width;
    const tLeft = t.pos.x;
    if (Math.abs(ty - sy) < 0.5) {
      const gap = tLeft - sRight;
      c.route = [
        { x: sRight, y: sy },
        { x: sRight + gap * 0.47, y: sy },
        { x: tLeft - gap * 0.45, y: ty },
        { x: tLeft, y: ty },
      ];
    } else {
      const dir = ty > sy ? 1 : -1;
      const startY = sy + dir * s.height / 2;
      const startX = sx + 0.65 * (tLeft - sx) * (s.height / 2) / Math.abs(ty - sy);
      c.route = [
        { x: startX, y: startY },
        { x: startX + 0.47 * (tLeft - startX), y: startY + 0.8 * (ty - startY) },
        { x: tLeft - 0.45 * (tLeft - sRight), y: ty },
        { x: tLeft, y: ty },
      ];
    }
    c.isCurve = true;
  }
}

// 分层架构：同一父容器下、竖向排列的各层横向卡片行，共用同一左右边界并保持统一间距；
// 卡片宽度按原比例拉伸铺满（保留相对宽度，文字不溢出），坐标与宽度取整以满足 D2 渲染要求。
function alignLayeredRows(diagram) {
  const shapes = diagram.shapes || [];
  if (!shapes.length) return;
  const hasDescendant = (id) => shapes.some((s) => s.id && s.id.startsWith(`${id}.`));
  const directChildren = (id) => shapes.filter((s) => {
    if (!s.id || !s.id.startsWith(`${id}.`)) return false;
    return !s.id.slice(id.length + 1).includes('.');
  });
  const connected = new Set();
  for (const c of diagram.connections || []) {
    if (c.src) connected.add(c.src);
    if (c.dst) connected.add(c.dst);
  }
  const rows = [];
  for (const container of shapes) {
    if (!container.id || !container.pos || !container.width) continue;
    const kids = directChildren(container.id);
    if (kids.length < 2 || kids.some((k) => hasDescendant(k.id) || connected.has(k.id))) continue;
    if (kids.some((k) => !k.pos || !k.width || !k.height)) continue;
    const centers = kids.map((k) => k.pos.y + k.height / 2);
    if (Math.max(...centers) - Math.min(...centers) > 2) continue;
    rows.push({ container, kids: kids.slice().sort((a, b) => a.pos.x - b.pos.x) });
  }
  const groups = new Map();
  for (const row of rows) {
    const { id } = row.container;
    const parentId = id.includes('.') ? id.slice(0, id.lastIndexOf('.')) : '';
    if (!parentId) continue;
    if (!groups.has(parentId)) groups.set(parentId, []);
    groups.get(parentId).push(row);
  }
  for (const group of groups.values()) {
    if (group.length < 2) continue;
    const base = group[0].container;
    const aligned = group.filter((row) => Math.abs(row.container.pos.x - base.pos.x) <= 2 && Math.abs(row.container.width - base.width) <= 2);
    if (aligned.length < 2) continue;
    const allKids = aligned.flatMap((row) => row.kids);
    const left = Math.min(...allKids.map((k) => k.pos.x));
    const right = Math.max(...allKids.map((k) => k.pos.x + k.width));
    const span = right - left;
    if (span <= 0) continue;
    const gaps = [];
    for (const row of aligned) {
      for (let i = 1; i < row.kids.length; i += 1) {
        const gap = row.kids[i].pos.x - (row.kids[i - 1].pos.x + row.kids[i - 1].width);
        if (Number.isFinite(gap) && gap >= 0) gaps.push(gap);
      }
    }
    if (!gaps.length) continue;
    const gap = Math.floor(Math.min(...gaps));
    for (const row of aligned) {
      const kids = row.kids;
      const available = span - (kids.length - 1) * gap;
      const sumWidth = kids.reduce((sum, k) => sum + k.width, 0);
      if (available <= 0 || sumWidth <= 0) continue;
      const raw = kids.map((k) => (k.width * available) / sumWidth);
      const widths = raw.map((value) => Math.floor(value));
      let remainder = available - widths.reduce((sum, value) => sum + value, 0);
      const middle = (kids.length - 1) / 2;
      const order = raw.map((value, i) => ({ i, frac: value - Math.floor(value) }))
        .sort((a, b) => b.frac - a.frac || Math.abs(a.i - middle) - Math.abs(b.i - middle) || a.i - b.i);
      for (let i = 0; i < remainder; i += 1) widths[order[i % order.length].i] += 1;
      let x = left;
      for (let i = 0; i < kids.length; i += 1) {
        kids[i].width = widths[i];
        kids[i].pos.x = x;
        x += widths[i] + gap;
      }
    }
  }
}

// 泳道图识别：外层容器下的直接子容器为等宽、竖向排列的泳道，泳道内叶子节点之间存在连线。
// 分层架构等图虽然也是等宽容器竖排，但连线只连到容器本身，不会命中这里的叶子连线条件。
// 业务流程图的 stage_grid 四阶段容器在 tala 下同样等宽竖排，但阶段内有多行节点与回退闭环，不按泳道重排。
// CI/CD 流水线的 pipeline_stack 外层上下堆叠 stages 与 platform 两组 4 列网格，形状也是「子容器竖排 + 叶子连线」，同样跳过。
function swimlaneLayout(diagram) {
  const shapes = diagram.shapes || [];
  const conns = diagram.connections || [];
  if (shapes.length < 3 || !conns.length) return null;
  const directChildren = (id) => shapes.filter((s) => s.id && s.id.startsWith(`${id}.`) && !s.id.slice(id.length + 1).includes('.'));
  const hasChild = (id) => shapes.some((s) => s.id && s.id.startsWith(`${id}.`));
  for (const outer of shapes) {
    if (!outer.id || !outer.pos || !outer.width || !outer.height) continue;
    if ((outer.classes || []).includes('stage_grid')) continue;
    if ((outer.classes || []).includes('pipeline_stack')) continue;
    const laneBoxes = directChildren(outer.id).filter((shape) => hasChild(shape.id));
    if (laneBoxes.length < 2) continue;
    const lanes = laneBoxes
      .map((container) => ({ container, leaves: directChildren(container.id).filter((k) => !hasChild(k.id) && k.pos && k.width && k.height) }))
      .filter((lane) => lane.leaves.length);
    if (lanes.length < 2) continue;
    const base = lanes[0].container;
    if (!lanes.every((lane) => Math.abs(lane.container.pos.x - base.pos.x) <= 2 && Math.abs(lane.container.width - base.width) <= 2)) continue;
    const sorted = lanes.slice().sort((a, b) => a.container.pos.y - b.container.pos.y);
    let stacked = true;
    for (let i = 1; i < sorted.length; i += 1) {
      if (sorted[i].container.pos.y < sorted[i - 1].container.pos.y + sorted[i - 1].container.height - 2) {
        stacked = false;
        break;
      }
    }
    if (!stacked) continue;
    const leaves = sorted.flatMap((lane) => lane.leaves);
    const leafIds = new Set(leaves.map((leaf) => leaf.id));
    const connections = conns.filter((c) => leafIds.has(c.src) && leafIds.has(c.dst) && c.src !== c.dst);
    if (!connections.length) continue;
    return { outer, lanes: sorted, leaves, connections };
  }
  return null;
}

// 泳道图连线：dagre 原生只给曲线/斜直线；D2 渲染器对无 isCurve 的正交折线会按 ELK 原生圆角直角折线绘制。
// 这里在稀疏正交网格上为每条可见跨节点连线做带拐弯代价的最短路，避开卡片（留 12px 间距）并限制在外层容器内。
// 同一形状的多条连线按端口使用次数加罚，尽量从不同边/不同顶点进出，避免共线重叠与标签叠在一起。
function routeSwimlaneOrthogonal(diagram) {
  const swim = swimlaneLayout(diagram);
  if (!swim) return;
  const { outer, lanes, leaves, connections } = swim;
  const PAD = 12;
  const MARGIN = 8;
  const BEND = 60; // 每次拐弯约等于多走 60px：宁可稍绕远也少拐弯
  // 共用端点比交叉更难读（看上去像一条线拐弯接着走），罚分高于 CROSS_PENALTY；
  // 这样拆线重布时先让出端点的线会暂时交叉，下一轮交叉方再自行绕开，逐步收敛到既不共点也不交叉的布局。
  const PORT_PENALTY = 320;
  const NEAR_PORT = 28; // 同一形状上两端口相距不足该值时按半个端口罚分，避免几条线挤在一个顶点附近
  const OVERLAP_PENALTY = 2.5;
  const NEAR_GAP = 16;
  const NEAR_PENALTY = 1.5;
  const CROSS_PENALTY = 260; // 每穿过一条已布连线的代价，约等于多绕 260px
  // 菱形从斜边中段出入的代价：顶点空闲时多绕约 100px 也优先走顶点；但不值得为接顶点多拐两次弯（2×BEND），
  // 顶点被占或要多拐弯时仍接斜边（如同一行的直线接入）。
  const DIAMOND_EDGE_PENALTY = 100;
  const REROUTE_PASSES = 3;
  const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]]; // 上、右、下、左
  const OPP = [2, 3, 0, 1];
  const inner = {
    left: Math.round(outer.pos.x + MARGIN),
    right: Math.round(outer.pos.x + outer.width - MARGIN),
    top: Math.round(outer.pos.y + MARGIN),
    bottom: Math.round(outer.pos.y + outer.height - MARGIN),
  };
  const rectOf = (shape) => ({
    left: Math.round(shape.pos.x),
    top: Math.round(shape.pos.y),
    right: Math.round(shape.pos.x + shape.width),
    bottom: Math.round(shape.pos.y + shape.height),
  });
  // 泳道卡片对齐：
  // 1) 同一泳道内的卡片垂直中心对齐到泳道中线（dagre 会因连线/标签把个别卡片顶偏，如热修复卡片）；
  // 2) 跨泳道且水平投影明显重叠的卡片视为一列，尽量把这一列的卡片水平中心对齐到该列并集的中心。
  const alignSwimlaneCards = () => {
    const laneOf = new Map();
    for (const lane of lanes) {
      const laneTop = Math.round(lane.container.pos.y);
      const laneBottom = Math.round(lane.container.pos.y + lane.container.height);
      const centerY = (laneTop + laneBottom) / 2;
      for (const leaf of lane.leaves) {
        laneOf.set(leaf.id, lane);
        const nextY = Math.round(centerY - leaf.height / 2);
        leaf.pos.y = Math.max(laneTop, Math.min(laneBottom - leaf.height, nextY));
      }
    }
    const parent = new Map(leaves.map((leaf) => [leaf.id, leaf.id]));
    const find = (id) => {
      let cur = id;
      while (parent.get(cur) !== cur) {
        parent.set(cur, parent.get(parent.get(cur)));
        cur = parent.get(cur);
      }
      return cur;
    };
    const union = (a, b) => {
      const ra = find(a);
      const rb = find(b);
      if (ra !== rb) parent.set(ra, rb);
    };
    for (let i = 0; i < leaves.length; i += 1) {
      const a = leaves[i];
      const ar = rectOf(a);
      for (let j = i + 1; j < leaves.length; j += 1) {
        const b = leaves[j];
        if (laneOf.get(a.id) === laneOf.get(b.id)) continue;
        const br = rectOf(b);
        const overlap = Math.min(ar.right, br.right) - Math.max(ar.left, br.left);
        if (overlap <= 0 || overlap < 0.25 * Math.min(ar.right - ar.left, br.right - br.left)) continue;
        union(a.id, b.id);
      }
    }
    const groups = new Map();
    for (const leaf of leaves) {
      const root = find(leaf.id);
      if (!groups.has(root)) groups.set(root, []);
      groups.get(root).push(leaf);
    }
    for (const group of groups.values()) {
      if (group.length < 2) continue;
      if (new Set(group.map((leaf) => laneOf.get(leaf.id))).size < 2) continue;
      const rects = group.map((leaf) => rectOf(leaf));
      const minLeft = Math.min(...rects.map((r) => r.left));
      const maxRight = Math.max(...rects.map((r) => r.right));
      const centerX = (minLeft + maxRight) / 2;
      const moves = group.map((leaf) => ({ leaf, x: Math.round(centerX - leaf.width / 2) }));
      if (moves.every(({ leaf, x }) => x === Math.round(leaf.pos.x))) continue;
      const boundsOk = moves.every(({ leaf, x }) => {
        const lane = laneOf.get(leaf.id);
        return x >= lane.container.pos.x + 16 && x + leaf.width <= lane.container.pos.x + lane.container.width - 16;
      });
      if (!boundsOk) continue;
      const nextX = new Map(leaves.map((leaf) => [leaf.id, leaf.pos.x]));
      for (const { leaf, x } of moves) nextX.set(leaf.id, x);
      let crowded = false;
      for (const lane of lanes) {
        const row = lane.leaves
          .map((leaf) => ({ left: nextX.get(leaf.id), right: nextX.get(leaf.id) + leaf.width }))
          .sort((a, b) => a.left - b.left);
        for (let i = 1; i < row.length; i += 1) {
          if (row[i].left < row[i - 1].right + 8) {
            crowded = true;
            break;
          }
        }
        if (crowded) break;
      }
      if (crowded) continue;
      for (const { leaf, x } of moves) leaf.pos.x = x;
    }
  };
  alignSwimlaneCards();
  const shapeById = new Map(leaves.map((shape) => [shape.id, shape]));
  const usedPorts = new Map(); // 形状 id → 已被其它连线占用的端点坐标
  const usedSegments = [];
  const isDiamondVertex = (shape, port) => {
    const r = rectOf(shape);
    const cx = Math.round((r.left + r.right) / 2);
    const cy = Math.round((r.top + r.bottom) / 2);
    return (Math.abs(port.x - cx) <= 1 && (Math.abs(port.y - r.top) <= 1 || Math.abs(port.y - r.bottom) <= 1))
      || (Math.abs(port.y - cy) <= 1 && (Math.abs(port.x - r.left) <= 1 || Math.abs(port.x - r.right) <= 1));
  };
  const vertexOnSide = (shape, dir) => {
    const r = rectOf(shape);
    const cx = Math.round((r.left + r.right) / 2);
    const cy = Math.round((r.top + r.bottom) / 2);
    return [{ x: cx, y: r.top }, { x: r.right, y: cy }, { x: cx, y: r.bottom }, { x: r.left, y: cy }][dir];
  };
  // dir 为端口所在一侧（0 上 1 右 2 下 3 左）。菱形斜边端口在同侧顶点还空着时再加两次拐弯的代价：
  // 宁可绕成 Z 形去接顶点（随后由 straightenDetours 拉成斜直线），也不让箭头扎在斜边上。
  const portCost = (shape, port, dir) => {
    let cost = crowdCost(shape, port);
    if (shape.type === 'diamond' && !isDiamondVertex(shape, port)) {
      cost += DIAMOND_EDGE_PENALTY;
      if (dir !== undefined && crowdCost(shape, vertexOnSide(shape, dir)) === 0) cost += 2 * BEND;
    }
    return cost;
  };
  const crowdCost = (shape, port) => {
    let cost = 0;
    for (const used of usedPorts.get(shape.id) || []) {
      const d = Math.abs(used.x - port.x) + Math.abs(used.y - port.y);
      if (d < 1) cost += PORT_PENALTY;
      else if (d < NEAR_PORT) cost += PORT_PENALTY / 2;
    }
    return cost;
  };
  // 统计一步网格移动穿过了几条已布连线：交点落在本步终点（不含起点）才计数，连续走过网格节点时每个交点只算一次；
  // 只碰到对方端点（共用端口、T 形接入）不算交叉。
  const crossings = (x1, y1, x2, y2) => {
    let count = 0;
    // 从其它连线的端点（箭头尖 / 出发点）上经过，比交叉更难辨认，同样计一次
    for (const ends of usedPorts.values()) {
      for (const p of ends) {
        const passes = x1 === x2
          ? Math.abs(p.x - x1) <= 4 && (y1 < y2 ? p.y > y1 && p.y <= y2 : p.y < y1 && p.y >= y2)
          : Math.abs(p.y - y1) <= 4 && (x1 < x2 ? p.x > x1 && p.x <= x2 : p.x < x1 && p.x >= x2);
        if (passes) count += 1;
      }
    }
    for (const seg of usedSegments) {
      if (x1 === x2 && seg.y1 === seg.y2) {
        const crossed = y1 < y2 ? seg.y1 > y1 && seg.y1 <= y2 : seg.y1 < y1 && seg.y1 >= y2;
        if (crossed && x1 > Math.min(seg.x1, seg.x2) && x1 < Math.max(seg.x1, seg.x2)) count += 1;
      } else if (y1 === y2 && seg.x1 === seg.x2) {
        const crossed = x1 < x2 ? seg.x1 > x1 && seg.x1 <= x2 : seg.x1 < x1 && seg.x1 >= x2;
        if (crossed && y1 > Math.min(seg.y1, seg.y2) && y1 < Math.max(seg.y1, seg.y2)) count += 1;
      }
    }
    return count;
  };
  // 与已布连线同向且贴得太近的长度代价：完全共线按 OVERLAP_PENALTY，间距不足 NEAR_GAP 的平行段按 NEAR_PENALTY，
  // 否则两条线几像素间距并行时肉眼像一条粗线，标签也会叠在一起。
  const overlapCost = (x1, y1, x2, y2) => {
    let total = 0;
    for (const seg of usedSegments) {
      let offset;
      let lo;
      let hi;
      if (x1 === x2 && seg.x1 === seg.x2) {
        offset = Math.abs(x1 - seg.x1);
        lo = Math.max(Math.min(y1, y2), Math.min(seg.y1, seg.y2));
        hi = Math.min(Math.max(y1, y2), Math.max(seg.y1, seg.y2));
      } else if (y1 === y2 && seg.y1 === seg.y2) {
        offset = Math.abs(y1 - seg.y1);
        lo = Math.max(Math.min(x1, x2), Math.min(seg.x1, seg.x2));
        hi = Math.min(Math.max(x1, x2), Math.max(seg.x1, seg.x2));
      } else continue;
      if (offset >= NEAR_GAP || hi <= lo) continue;
      total += (hi - lo) * (offset === 0 ? OVERLAP_PENALTY : NEAR_PENALTY);
    }
    return total;
  };
  const boundaryY = (shape, rect, x, side) => {
    const cx = (rect.left + rect.right) / 2;
    const cy = (rect.top + rect.bottom) / 2;
    const rx = (rect.right - rect.left) / 2;
    const ry = (rect.bottom - rect.top) / 2;
    if (shape.type === 'diamond') {
      const hh = ry * (1 - Math.min(1, Math.abs(x - cx) / rx));
      return side === 0 ? cy - hh : cy + hh;
    }
    if (shape.type === 'oval') {
      const t = Math.min(1, Math.abs(x - cx) / rx);
      const hh = ry * Math.sqrt(Math.max(0, 1 - t * t));
      return side === 0 ? cy - hh : cy + hh;
    }
    return side === 0 ? rect.top : rect.bottom;
  };
  const boundaryX = (shape, rect, y, side) => {
    const cx = (rect.left + rect.right) / 2;
    const cy = (rect.top + rect.bottom) / 2;
    const rx = (rect.right - rect.left) / 2;
    const ry = (rect.bottom - rect.top) / 2;
    if (shape.type === 'diamond') {
      const hw = rx * (1 - Math.min(1, Math.abs(y - cy) / ry));
      return side === 3 ? cx - hw : cx + hw;
    }
    if (shape.type === 'oval') {
      const t = Math.min(1, Math.abs(y - cy) / ry);
      const hw = rx * Math.sqrt(Math.max(0, 1 - t * t));
      return side === 3 ? cx - hw : cx + hw;
    }
    return side === 3 ? rect.left : rect.right;
  };
  const portsOf = (shape, rect) => {
    const ports = [];
    for (const fraction of [0.25, 0.5, 0.75]) {
      const x = Math.round(rect.left + (rect.right - rect.left) * fraction);
      ports.push({ x, y: Math.round(boundaryY(shape, rect, x, 0)), dir: 0 });
      ports.push({ x, y: Math.round(boundaryY(shape, rect, x, 2)), dir: 2 });
      const y = Math.round(rect.top + (rect.bottom - rect.top) * fraction);
      ports.push({ x: Math.round(boundaryX(shape, rect, y, 3)), y, dir: 3 });
      ports.push({ x: Math.round(boundaryX(shape, rect, y, 1)), y, dir: 1 });
    }
    return ports;
  };
  // 四边中点 / 菱形四顶点：只有一条可见连线时优先用这些居中锚点（矩形/页面=边中点，菱形=顶点，椭圆=上下左右极点）。
  const centerPorts = (shape, rect) => {
    const cx = Math.round((rect.left + rect.right) / 2);
    const cy = Math.round((rect.top + rect.bottom) / 2);
    return [
      { x: cx, y: Math.round(boundaryY(shape, rect, cx, 0)), dir: 0 },
      { x: Math.round(boundaryX(shape, rect, cy, 1)), y: cy, dir: 1 },
      { x: cx, y: Math.round(boundaryY(shape, rect, cx, 2)), dir: 2 },
      { x: Math.round(boundaryX(shape, rect, cy, 3)), y: cy, dir: 3 },
    ];
  };
  const dedupePorts = (ports) => {
    const seen = new Set();
    return ports.filter((port) => {
      const key = `${port.x},${port.y},${port.dir}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  };
  const visible = connections.filter((c) => c.opacity !== 0 && shapeById.has(c.src) && shapeById.has(c.dst));
  const visibleDegree = new Map();
  for (const c of visible) {
    visibleDegree.set(c.src, (visibleDegree.get(c.src) || 0) + 1);
    visibleDegree.set(c.dst, (visibleDegree.get(c.dst) || 0) + 1);
  }
  // 在当前 usedPorts / usedSegments（其它连线）条件下为一条连线求最优折线，求不出时返回 null。
  // relaxed=false 时，只有一条可见连线的卡片只用四边中点/菱形顶点；走不通再 relaxed=true 放开全部边界端口。
  const routeOne = (connection, relaxed = false) => {
    const src = shapeById.get(connection.src);
    const dst = shapeById.get(connection.dst);
    const srcRect = rectOf(src);
    const dstRect = rectOf(dst);
    const singleSrc = !relaxed && visibleDegree.get(src.id) === 1;
    const singleDst = !relaxed && visibleDegree.get(dst.id) === 1;
    const srcBase = singleSrc ? centerPorts(src, srcRect) : portsOf(src, srcRect);
    const dstBase = singleDst ? centerPorts(dst, dstRect) : portsOf(dst, dstRect);
    const srcPorts = srcBase.slice();
    const dstPorts = dstBase.slice();
    // 端口沿形状边界分布（菱形/椭圆按实际轮廓计算），并可滑动到对方端口坐标，保证同轴对齐、避免几像素的微小折角。
    if (!singleSrc) {
      for (const port of dstBase) {
        if (port.dir === 0 || port.dir === 2) {
          if (port.x > srcRect.left + 1 && port.x < srcRect.right - 1) {
            srcPorts.push({ x: port.x, y: Math.round(boundaryY(src, srcRect, port.x, 0)), dir: 0 });
            srcPorts.push({ x: port.x, y: Math.round(boundaryY(src, srcRect, port.x, 2)), dir: 2 });
          }
        } else if (port.y > srcRect.top + 1 && port.y < srcRect.bottom - 1) {
          srcPorts.push({ x: Math.round(boundaryX(src, srcRect, port.y, 3)), y: port.y, dir: 3 });
          srcPorts.push({ x: Math.round(boundaryX(src, srcRect, port.y, 1)), y: port.y, dir: 1 });
        }
      }
    }
    if (!singleDst) {
      for (const port of srcBase) {
        if (port.dir === 0 || port.dir === 2) {
          if (port.x > dstRect.left + 1 && port.x < dstRect.right - 1) {
            dstPorts.push({ x: port.x, y: Math.round(boundaryY(dst, dstRect, port.x, 0)), dir: 0 });
            dstPorts.push({ x: port.x, y: Math.round(boundaryY(dst, dstRect, port.x, 2)), dir: 2 });
          }
        } else if (port.y > dstRect.top + 1 && port.y < dstRect.bottom - 1) {
          dstPorts.push({ x: Math.round(boundaryX(dst, dstRect, port.y, 3)), y: port.y, dir: 3 });
          dstPorts.push({ x: Math.round(boundaryX(dst, dstRect, port.y, 1)), y: port.y, dir: 1 });
        }
      }
    }
    const srcList = dedupePorts(srcPorts);
    const dstList = dedupePorts(dstPorts);
    // 只避开其他卡片：源/目标形状内部由“第一步向外＋末步向内”约束，形状轮廓（菱形/椭圆）本身不按外接矩形阻挡。
    const obstacles = leaves
      .filter((shape) => shape !== src && shape !== dst)
      .map((shape) => {
        const rect = rectOf(shape);
        return { left: rect.left - PAD, top: rect.top - PAD, right: rect.right + PAD, bottom: rect.bottom + PAD };
      });
    // 源/目标形状按真实轮廓（菱形/椭圆/矩形）阻挡：端口在轮廓上，第一步向外、末步向内不受影响，
    // 但不允许走出去再折回来穿过自身。
    const own = [src, dst].map((shape) => ({ shape, rect: rectOf(shape) }));
    const throughOwn = (x1, y1, x2, y2) => own.some(({ shape, rect }) => {
      if (x1 === x2) {
        if (x1 <= rect.left + 1 || x1 >= rect.right - 1) return false;
        const top = boundaryY(shape, rect, x1, 0);
        const bottom = boundaryY(shape, rect, x1, 2);
        return Math.min(Math.max(y1, y2), bottom - 1) - Math.max(Math.min(y1, y2), top + 1) > 0;
      }
      if (y1 <= rect.top + 1 || y1 >= rect.bottom - 1) return false;
      const left = boundaryX(shape, rect, y1, 3);
      const right = boundaryX(shape, rect, y1, 1);
      return Math.min(Math.max(x1, x2), right - 1) - Math.max(Math.min(x1, x2), left + 1) > 0;
    });
    const blocked = (x1, y1, x2, y2) => {
      if (throughOwn(x1, y1, x2, y2)) return true;
      for (const rect of obstacles) {
        if (x1 === x2) {
          const x = x1;
          const lo = Math.min(y1, y2);
          const hi = Math.max(y1, y2);
          if (x > rect.left + 0.01 && x < rect.right - 0.01 && hi > rect.top + 0.01 && lo < rect.bottom - 0.01) return true;
        } else {
          const y = y1;
          const lo = Math.min(x1, x2);
          const hi = Math.max(x1, x2);
          if (y > rect.top + 0.01 && y < rect.bottom - 0.01 && hi > rect.left + 0.01 && lo < rect.right - 0.01) return true;
        }
      }
      return false;
    };
    // 直线优先：两端口正对、能用一条水平/竖直线连上，且不压卡片、不交叉、不贴线、不挤端口时直接用直线，
    // 不再为了接菱形顶点绕弯；多条可行时取最短，同长时优先菱形顶点。
    // 例外：菱形这一侧的顶点还空着时不接斜边（箭头扎在斜边上别扭），交给折线 / 斜直线去接顶点。
    const skipsFreeVertex = (shape, port) => shape.type === 'diamond' && !isDiamondVertex(shape, port)
      && crowdCost(shape, vertexOnSide(shape, port.dir)) === 0;
    let straight = null;
    for (const a of srcList) {
      for (const b of dstList) {
        if (b.dir !== OPP[a.dir]) continue;
        const [ux, uy] = DIRS[a.dir];
        const along = (b.x - a.x) * ux + (b.y - a.y) * uy;
        if (along <= 0 || (ux === 0 ? a.x !== b.x : a.y !== b.y)) continue;
        if (blocked(a.x, a.y, b.x, b.y) || crowdCost(src, a) || crowdCost(dst, b)) continue;
        if (skipsFreeVertex(src, a) || skipsFreeVertex(dst, b)) continue;
        if (crossings(a.x, a.y, b.x, b.y) || overlapCost(a.x, a.y, b.x, b.y)) continue;
        const edgeEnds = (src.type === 'diamond' && !isDiamondVertex(src, a) ? 1 : 0)
          + (dst.type === 'diamond' && !isDiamondVertex(dst, b) ? 1 : 0);
        const score = along + edgeEnds * 0.5;
        if (!straight || score < straight.score) straight = { a, b, score };
      }
    }
    if (straight) return [{ x: straight.a.x, y: straight.a.y }, { x: straight.b.x, y: straight.b.y }];
    const xsSet = new Set([inner.left, inner.right]);
    const ysSet = new Set([inner.top, inner.bottom]);
    const addX = (v) => { if (v >= inner.left && v <= inner.right) xsSet.add(v); };
    const addY = (v) => { if (v >= inner.top && v <= inner.bottom) ysSet.add(v); };
    for (const port of [...srcList, ...dstList]) {
      addX(Math.round(port.x));
      addY(Math.round(port.y));
    }
    for (const shape of leaves) {
      const r = rectOf(shape);
      for (const v of [r.left - PAD, r.left, r.right, r.right + PAD, Math.round((r.left + r.right) / 2)]) addX(v);
      for (const v of [r.top - PAD, r.top, r.bottom, r.bottom + PAD, Math.round((r.top + r.bottom) / 2)]) addY(v);
    }
    for (const lane of lanes) {
      addY(Math.round(lane.container.pos.y));
      addY(Math.round(lane.container.pos.y + lane.container.height));
    }
    for (const v of [outer.pos.x, outer.pos.x + outer.width]) {
      addX(Math.round(v));
      addX(Math.round(v - PAD));
      addX(Math.round(v + PAD));
    }
    for (const v of [outer.pos.y, outer.pos.y + outer.height]) {
      addY(Math.round(v));
      addY(Math.round(v - PAD));
      addY(Math.round(v + PAD));
    }
    // 把端口附近可转向的坐标补进网格（端口 ±PAD），保证第一步能沿外法线走出。
    for (const port of [...srcList, ...dstList]) {
      addX(Math.round(port.x - PAD));
      addX(Math.round(port.x + PAD));
      addY(Math.round(port.y - PAD));
      addY(Math.round(port.y + PAD));
    }
    const xs = [...xsSet].sort((a, b) => a - b);
    const ys = [...ysSet].sort((a, b) => a - b);
    const xi = new Map(xs.map((v, i) => [v, i]));
    const yi = new Map(ys.map((v, i) => [v, i]));
    const nx = xs.length;
    const ny = ys.length;
    if (nx < 2 || ny < 2) return !relaxed && (singleSrc || singleDst) ? routeOne(connection, true) : null;
    const totalStates = nx * ny * 4;
    const dist = new Float64Array(totalStates).fill(Infinity);
    const parent = new Int32Array(totalStates).fill(-1);
    const startStates = new Set();
    const targetPorts = new Map();
    for (const port of dstList) {
      const ix = xi.get(port.x);
      const iy = yi.get(port.y);
      if (ix === undefined || iy === undefined) continue;
      const key = (ix * ny + iy) * 4 + OPP[port.dir];
      targetPorts.set(key, portCost(dst, port, port.dir));
    }
    const heap = [];
    const push = (cost, state) => {
      heap.push([cost, state]);
      let i = heap.length - 1;
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (heap[p][0] <= heap[i][0]) break;
        [heap[p], heap[i]] = [heap[i], heap[p]];
        i = p;
      }
    };
    const pop = () => {
      const top = heap[0];
      const last = heap.pop();
      if (heap.length) {
        heap[0] = last;
        let i = 0;
        for (;;) {
          const l = i * 2 + 1;
          const r = l + 1;
          let m = i;
          if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
          if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
          if (m === i) break;
          [heap[m], heap[i]] = [heap[i], heap[m]];
          i = m;
        }
      }
      return top;
    };
    for (const port of srcList) {
      const ix = xi.get(port.x);
      const iy = yi.get(port.y);
      if (ix === undefined || iy === undefined) continue;
      const state = (ix * ny + iy) * 4 + port.dir;
      const startCost = portCost(src, port, port.dir);
      if (startCost < dist[state]) {
        dist[state] = startCost;
        startStates.add(state);
        push(startCost, state);
      }
    }
    let goalState = -1;
    while (heap.length) {
      const [cost, state] = pop();
      if (cost > dist[state]) continue;
      const dir = state % 4;
      const cell = (state - dir) / 4;
      const ix = Math.floor(cell / ny);
      const iy = cell % ny;
      if (targetPorts.has(state)) {
        goalState = state;
        break;
      }
      const isStart = startStates.has(state);
      for (let nd = 0; nd < 4; nd += 1) {
        if (nd === OPP[dir]) continue;
        if (isStart && nd !== dir) continue;
        const nix = ix + DIRS[nd][0];
        const niy = iy + DIRS[nd][1];
        if (nix < 0 || niy < 0 || nix >= nx || niy >= ny) continue;
        const x1 = xs[ix];
        const y1 = ys[iy];
        const x2 = xs[nix];
        const y2 = ys[niy];
        if (!blocked(x1, y1, x2, y2)) {
          const nextState = (nix * ny + niy) * 4 + nd;
          let nextCost = cost + Math.abs(x2 - x1) + Math.abs(y2 - y1) + (nd === dir ? 0 : BEND)
            + overlapCost(x1, y1, x2, y2) + crossings(x1, y1, x2, y2) * CROSS_PENALTY;
          if (targetPorts.has(nextState)) nextCost += targetPorts.get(nextState);
          if (nextCost < dist[nextState]) {
            dist[nextState] = nextCost;
            parent[nextState] = state;
            push(nextCost, nextState);
          }
        }
      }
    }
    if (goalState < 0) return !relaxed && (singleSrc || singleDst) ? routeOne(connection, true) : null;
    const raw = [];
    for (let state = goalState; state >= 0; state = parent[state]) {
      const dir = state % 4;
      const cell = (state - dir) / 4;
      const ix = Math.floor(cell / ny);
      const iy = cell % ny;
      raw.push({ x: xs[ix], y: ys[iy] });
    }
    raw.reverse();
    const points = [];
    for (const point of raw) {
      if (points.length && points[points.length - 1].x === point.x && points[points.length - 1].y === point.y) continue;
      while (points.length >= 2) {
        const a = points[points.length - 2];
        const b = points[points.length - 1];
        const collinear = (a.x === b.x && b.x === point.x) || (a.y === b.y && b.y === point.y);
        if (!collinear) break;
        points.pop();
      }
      points.push(point);
    }
    return points.length < 2 ? null : points;
  };

  // 正交折线拐了两次以上（Z / U 形）而两形状之间能直接拉线时，改用一条直线：直线更直观，不必绕行。
  // 端点只取外接框四边中点（即菱形顶点、矩形/椭圆边中点），直线须沿外法线一侧离开起点、从外侧进入终点；
  // 不压其它卡片（含 PAD 间距）、不与其它连线相交、不与其它连线共用或贴近端点，多组可行时取最短。
  const segmentsCross = (a, b, c, d) => {
    const side = (p, q, r) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
    const d1 = side(c, d, a);
    const d2 = side(c, d, b);
    const d3 = side(a, b, c);
    const d4 = side(a, b, d);
    return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
  };
  const hitsRect = (a, b, rect) => { // Liang–Barsky 裁剪：线段与矩形有正长度交集即算压到
    let t0 = 0;
    let t1 = 1;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    for (const [p, q] of [[-dx, a.x - rect.left], [dx, rect.right - a.x], [-dy, a.y - rect.top], [dy, rect.bottom - a.y]]) {
      if (p === 0) {
        if (q < 0) return false;
        continue;
      }
      const t = q / p;
      if (p < 0) {
        if (t > t1) return false;
        if (t > t0) t0 = t;
      } else {
        if (t < t0) return false;
        if (t < t1) t1 = t;
      }
    }
    return t1 - t0 > 1e-6;
  };
  const anchorsOf = (shape) => {
    const r = rectOf(shape);
    const cx = Math.round((r.left + r.right) / 2);
    const cy = Math.round((r.top + r.bottom) / 2);
    return [
      { x: cx, y: r.top, nx: 0, ny: -1 },
      { x: r.right, y: cy, nx: 1, ny: 0 },
      { x: cx, y: r.bottom, nx: 0, ny: 1 },
      { x: r.left, y: cy, nx: -1, ny: 0 },
    ];
  };
  const straightenDetours = (all) => {
    for (const [connection, points] of all) {
      if (points.length < 4) continue; // 直线与 L 形已是最少拐弯
      const src = shapeById.get(connection.src);
      const dst = shapeById.get(connection.dst);
      const others = [];
      const otherEnds = [];
      for (const [other, pts] of all) {
        if (other === connection) continue;
        for (let i = 1; i < pts.length; i += 1) others.push([pts[i - 1], pts[i]]);
        otherEnds.push(pts[0], pts[pts.length - 1]);
      }
      const obstacles = leaves.filter((shape) => shape !== src && shape !== dst).map((shape) => {
        const r = rectOf(shape);
        return { left: r.left - PAD, top: r.top - PAD, right: r.right + PAD, bottom: r.bottom + PAD };
      });
      const crowded = (p) => otherEnds.some((q) => Math.abs(q.x - p.x) + Math.abs(q.y - p.y) < NEAR_PORT);
      let best = null;
      for (const a of anchorsOf(src)) {
        if (crowded(a)) continue;
        for (const b of anchorsOf(dst)) {
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          if (dx * a.nx + dy * a.ny <= 0 || dx * b.nx + dy * b.ny >= 0) continue;
          // 偏离水平/竖直不足 15° 的斜线像没画正，宁可保留折线
          const angle = Math.atan2(Math.abs(dy), Math.abs(dx)) * 180 / Math.PI;
          if (angle < 15 || angle > 75) continue;
          if (crowded(b)) continue;
          if (obstacles.some((rect) => hitsRect(a, b, rect))) continue;
          if (others.some(([p, q]) => segmentsCross(a, b, p, q))) continue;
          const length = Math.hypot(dx, dy);
          if (!best || length < best.length) best = { a, b, length };
        }
      }
      if (best) all.set(connection, [{ x: best.a.x, y: best.a.y }, { x: best.b.x, y: best.b.y }]);
    }
  };

  const occupy = (connection, points) => {
    for (const [id, point] of [[connection.src, points[0]], [connection.dst, points[points.length - 1]]]) {
      if (!usedPorts.has(id)) usedPorts.set(id, []);
      usedPorts.get(id).push(point);
    }
    for (let i = 1; i < points.length; i += 1) {
      usedSegments.push({ x1: points[i - 1].x, y1: points[i - 1].y, x2: points[i].x, y2: points[i].y });
    }
  };
  const occupyOthers = (all, skip) => {
    usedPorts.clear();
    usedSegments.length = 0;
    for (const [other, points] of all) if (other !== skip) occupy(other, points);
  };
  // 按给定顺序贪心布一遍，再逐条拆掉重布（此时其它连线都已就位），先布的线也能避开后布的线，
  // 直到一轮内没有变化或达到 REROUTE_PASSES 轮。
  const samePath = (a, b) => a.length === b.length && a.every((p, i) => p.x === b[i].x && p.y === b[i].y);
  const solve = (order) => {
    const all = new Map();
    usedPorts.clear();
    usedSegments.length = 0;
    for (const connection of order) {
      const points = routeOne(connection);
      if (!points) continue;
      all.set(connection, points);
      occupy(connection, points);
    }
    for (let pass = 0; pass < REROUTE_PASSES; pass += 1) {
      let changed = false;
      for (const connection of all.keys()) {
        occupyOthers(all, connection);
        const points = routeOne(connection);
        if (points && !samePath(points, all.get(connection))) {
          all.set(connection, points);
          changed = true;
        }
      }
      if (!changed) break;
    }
    return all;
  };
  // 全图总代价：每条线在其它线都就位时的长度 + 拐弯 + 端口 + 交叉 + 贴线，与单条布线的代价函数一致；布不出的线重罚。
  const MIN_LEG = 30;
  const legLength = (a, b) => Math.abs(b.x - a.x) + Math.abs(b.y - a.y);
  const totalCost = (all) => {
    let total = (visible.length - all.size) * 1e6;
    for (const [connection, points] of all) {
      occupyOthers(all, connection);
      // 出端口没走几步就拐弯的「短钩」像画错了，按两次拐弯计罚
      const n = points.length;
      if (n > 2) {
        if (legLength(points[0], points[1]) < MIN_LEG) total += 2 * BEND;
        if (legLength(points[n - 2], points[n - 1]) < MIN_LEG) total += 2 * BEND;
      }
      // 端口所在一侧由首段离开方向 / 末段到达方向推出（到达方向的反向即终点所在侧）
      const dirOf = (a, b) => (b.x > a.x ? 1 : b.x < a.x ? 3 : b.y > a.y ? 2 : 0);
      total += (points.length - 2) * BEND
        + portCost(shapeById.get(connection.src), points[0], dirOf(points[0], points[1]))
        + portCost(shapeById.get(connection.dst), points[n - 1], OPP[dirOf(points[n - 2], points[n - 1])]);
      for (let i = 1; i < points.length; i += 1) {
        const a = points[i - 1];
        const b = points[i];
        total += Math.abs(b.x - a.x) + Math.abs(b.y - a.y) + overlapCost(a.x, a.y, b.x, b.y) + crossings(a.x, a.y, b.x, b.y) * CROSS_PENALTY;
      }
    }
    return total;
  };
  // 拆线重布只能逐条调整，像「A 让出端点、B 换过去」这种要两条线配合的改动容易卡在局部最优：
  // 换几种布线顺序各求一次，取全图总代价最低的一套。
  const centerGap = (c) => {
    const a = rectOf(shapeById.get(c.src));
    const b = rectOf(shapeById.get(c.dst));
    return Math.abs(a.left + a.right - b.left - b.right) + Math.abs(a.top + a.bottom - b.top - b.bottom);
  };
  const degree = new Map();
  for (const c of visible) for (const id of [c.src, c.dst]) degree.set(id, (degree.get(id) || 0) + 1);
  const busiest = (c) => Math.max(degree.get(c.src), degree.get(c.dst));
  const orders = [
    visible,
    visible.slice().reverse(),
    visible.slice().sort((a, b) => centerGap(a) - centerGap(b)),
    visible.slice().sort((a, b) => centerGap(b) - centerGap(a)),
    visible.slice().sort((a, b) => busiest(b) - busiest(a)),
    ...visible.map((first) => [first, ...visible.filter((c) => c !== first)]),
  ];
  let routes = null;
  let bestCost = Infinity;
  for (const order of orders) {
    const candidate = solve(order);
    const cost = totalCost(candidate);
    if (cost < bestCost) {
      bestCost = cost;
      routes = candidate;
    }
  }
  if (!routes) return;
  straightenDetours(routes);
  for (const [connection, points] of routes) {
    connection.route = points;
    delete connection.isCurve;
  }
  placeSwimlaneLabels(lanes, leaves, routes);
}

// 泳道连线标签默认落在路径中点，左列的跨泳道竖线中点常好压在下一条泳道左上角的泳道名上。
// 依次尝试沿路径的若干比例位置，取第一个不压泳道名、卡片与已放标签的位置（D2 的 UNLOCKED_MIDDLE + labelPercentage）；
// 都有冲突时取重叠面积最小的位置。
function placeSwimlaneLabels(lanes, leaves, routes) {
  const CANDIDATES = [0.5, 0.4, 0.6, 0.3, 0.7, 0.2, 0.8];
  const blockers = [];
  for (const { container } of lanes) {
    if (!container.label || !container.labelWidth) continue;
    blockers.push({
      left: container.pos.x,
      top: container.pos.y,
      right: container.pos.x + container.labelWidth + 16,
      bottom: container.pos.y + (container.labelHeight || 0) + 14,
    });
  }
  for (const shape of leaves) {
    blockers.push({ left: shape.pos.x, top: shape.pos.y, right: shape.pos.x + shape.width, bottom: shape.pos.y + shape.height });
  }
  const overlapArea = (a, b) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left))
    * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
  const pointAt = (points, distance) => {
    let left = distance;
    for (let i = 1; i < points.length; i += 1) {
      const a = points[i - 1];
      const b = points[i];
      const length = Math.hypot(b.x - a.x, b.y - a.y);
      if (left <= length || i === points.length - 1) {
        const t = length ? Math.min(1, left / length) : 0;
        return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
      }
      left -= length;
    }
    return points[0];
  };
  for (const [connection, points] of routes) {
    if (!connection.label || !connection.labelWidth) continue;
    const total = points.slice(1).reduce((sum, p, i) => sum + Math.hypot(p.x - points[i].x, p.y - points[i].y), 0);
    const halfW = connection.labelWidth / 2 + 4;
    const halfH = (connection.labelHeight || 0) / 2 + 3;
    let best = null;
    for (const fraction of CANDIDATES) {
      const center = pointAt(points, total * fraction);
      const box = { left: center.x - halfW, right: center.x + halfW, top: center.y - halfH, bottom: center.y + halfH };
      const area = blockers.reduce((sum, rect) => sum + overlapArea(box, rect), 0);
      if (!best || area < best.area) best = { fraction, box, area };
      if (area === 0) break;
    }
    if (best.fraction !== 0.5) {
      connection.labelPosition = 'UNLOCKED_MIDDLE';
      connection.labelPercentage = best.fraction;
    }
    blockers.push(best.box);
  }
}

// 左到右树形图：同一父节点的子节点在一组内等距重排（保持整组顶/底边界与中心不变）。
// D2 dagre 在子节点数为偶数时，父卡片会落在中间空隙里，导致中间间距被撑大；这里按组内平均间距统一。
function equalizeSiblingGaps(diagram) {
  const tree = leftToRightTree(diagram);
  if (!tree) return;
  const children = new Map();
  for (const c of tree.conns) {
    if (!children.has(c.src)) children.set(c.src, []);
    children.get(c.src).push(c.dst);
  }
  for (const ids of children.values()) {
    const kids = [...new Set(ids)].map((id) => tree.byId.get(id)).filter(Boolean)
      .sort((a, b) => a.pos.y - b.pos.y);
    if (kids.length < 3) continue;
    const top = kids[0].pos.y;
    const last = kids[kids.length - 1];
    const bottom = last.pos.y + last.height;
    const totalHeight = kids.reduce((sum, kid) => sum + kid.height, 0);
    // D2 渲染要求节点坐标为整数，向下取整保证组内间距完全相等，且不超出原组边界。
    const gap = Math.floor((bottom - top - totalHeight) / (kids.length - 1));
    if (!Number.isFinite(gap) || gap < 0) continue;
    let y = top;
    for (const kid of kids) {
      kid.pos.y = y;
      y += kid.height + gap;
    }
  }
}

// 横向铺开的画布过高（节点包围盒高度 > 2×宽度）时压缩纵向空白：把节点之间空出来的纵向带压到 MIN_TALL_GAP，
// 卡片本身、字号与横向坐标保持不变；连线路径按同一分段映射同步平移，箭头仍贴合节点边缘。
// 仅适用于各列从左到右排布、连线都指向右侧的画布（如思维导图）；纵向延伸的业务流程图/组织图等不压缩。
// 含容器/表格/时序图等复杂结构时不做，避免破坏嵌套或生命线布局。
const MIN_TALL_GAP = 8;
function compactTallDiagram(diagram) {
  const shapes = diagram.shapes || [];
  if (shapes.length < 2) return;
  if (shapes.some((s) => s.type === 'sequence-diagram' || s.fields || s.methods || s.columns || s.children || s.level > 1)) return;
  const conns = diagram.connections || [];
  if (conns.some((c) => c.sequenceRole) || diagram.root?.type === 'sequence-diagram') return;
  if (!conns.length) return;
  const byId = new Map(shapes.map((s) => [s.id, s]));
  for (const c of conns) {
    const src = byId.get(c.src);
    const dst = byId.get(c.dst);
    if (!src || !dst || src.pos.x + src.width > dst.pos.x + 0.01) return;
  }
  const ys = shapes.map((s) => {
    const y = Number(s.pos?.y) || 0;
    return [y, y + (Number(s.height) || 0)];
  });
  const xs = shapes.map((s) => {
    const x = Number(s.pos?.x) || 0;
    return [x, x + (Number(s.width) || 0)];
  });
  const top = Math.min(...ys.map((b) => b[0]));
  const bottom = Math.max(...ys.map((b) => b[1]));
  const left = Math.min(...xs.map((b) => b[0]));
  const right = Math.max(...xs.map((b) => b[1]));
  const width = right - left;
  const height = bottom - top;
  if (!width || !height || height <= width * 2) return;
  const bands = ys.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const merged = [];
  for (const [a, b] of bands) {
    const last = merged[merged.length - 1];
    if (last && a <= last[1] + 0.01) last[1] = Math.max(last[1], b);
    else merged.push([a, b]);
  }
  const gaps = [];
  for (let i = 1; i < merged.length; i += 1) {
    const from = merged[i - 1][1];
    const to = merged[i][0];
    if (to - from > MIN_TALL_GAP) gaps.push({ from, to, cut: to - from - MIN_TALL_GAP });
  }
  if (!gaps.length) return;
  const mapY = (y) => {
    let cut = 0;
    for (const g of gaps) {
      if (y <= g.from) break;
      if (y >= g.to) cut += g.cut;
      else cut += ((y - g.from) / (g.to - g.from)) * g.cut;
    }
    return y - cut;
  };
  for (const shape of shapes) {
    if (shape.pos) shape.pos.y = mapY(shape.pos.y);
  }
  for (const connection of diagram.connections || []) {
    for (const point of connection.route || []) point.y = mapY(point.y);
  }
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

// 图内标题块：位于全部内容上方、不连线的顶层 markdown 文本（模板里 near: top-center 的 title / header）。
function titleShapes(diagram) {
  const shapes = diagram.shapes || [];
  const linked = new Set((diagram.connections || []).flatMap((c) => [c.src, c.dst]));
  const candidates = shapes.filter((s) => s.level === 1 && s.language === 'markdown' && s.pos && !linked.has(s.id));
  const rest = shapes.filter((s) => s.pos && !candidates.includes(s));
  if (!candidates.length || !rest.length) return [];
  const contentTop = Math.min(...rest.map((s) => s.pos.y));
  return candidates.filter((s) => s.pos.y + s.height <= contentTop);
}

// 页面可隐藏图内标题并裁掉它占的留白：去掉标题块再渲染一次，直接取 D2 自己算出的新 viewBox，
// 与原 viewBox 的差值就是裁剪量（不自己推算包围盒，避免与 D2 的边界规则不一致）。
async function measureTitleBlock(still, renderSvg) {
  const shapes = titleShapes(still);
  if (!shapes.length) return null;
  const ids = new Set(shapes.map((s) => s.id));
  const innerBox = (svg) => ((svg.match(/<svg\b[^>]*class="[^"]*\bd2-svg\b[^"]*"[^>]*>/) || [''])[0].match(/viewBox="([^"]+)"/) || [])[1]?.split(/\s+/).map(Number);
  const full = innerBox(await renderSvg(still));
  const cropped = innerBox(await renderSvg({ ...still, shapes: still.shapes.filter((s) => !ids.has(s.id)) }));
  if (!full || !cropped || full.length !== 4 || cropped.length !== 4) return null;
  const [dx, dy, dw, dh] = cropped.map((value, i) => value - full[i]);
  if (dh >= 0 && dw >= 0) return null;
  return { classes: [...ids].map((id) => Buffer.from(id).toString('base64')), dx, dy, dw, dh };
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

// ER 图（sql-table）按参考样例重新上色：D2 原生 sql-table 会把 fill 当作表头/边框、stroke 当作表体，
// 直接套用浅底 + 彩色描边的样式会得到高饱和表体。这里在渲染后统一改写：
// 白底圆角表体 + 浅色表头 + 2px 彩色描边 + 浅灰分隔线 + 深色文字。
const ER_TABLE_STYLES = {
  tableBlue: { border: '#60A5FA', header: '#E5F3FD' },
  tableGreen: { border: '#34D399', header: '#E9F6EA' },
  tablePurple: { border: '#A78BFA', header: '#EEE8F7' },
};

function styleErTables(svg) {
  if (!/table(?:Blue|Green|Purple)/.test(svg)) return svg;
  const out = svg.replace(/<g class="([^"]*)"[^>]*>\s*(<g class="shape">)([\s\S]*?)(<\/g>\s*<\/g>)/g, (match, cls, shapeOpen, inner, close) => {
    const palette = cls.split(/\s+/).map((name) => ER_TABLE_STYLES[name]).find(Boolean);
    if (!palette) return match;
    let body = inner;
    // 表体外框：白底、彩色 2px 描边、8px 圆角
    body = body.replace(
      /<rect x="([^"]+)" y="([^"]+)" width="([^"]+)" height="([^"]+)" stroke="[^"]*" fill="[^"]*" class="shape" style="stroke-width:2;"\/>/g,
      (_, x, y, width, height) => `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="8" fill="#FFFFFF" stroke="${palette.border}" class="shape" style="stroke-width:2;"/>`,
    );
    // 表头：浅色填充，只圆上两个角（向内缩 1px 以免盖住描边）
    body = body.replace(
      /<rect x="([^"]+)" y="([^"]+)" width="([^"]+)" height="([^"]+)" fill="[^"]*" class="class_header"\/>/g,
      (_, x, y, width, height) => {
        const X = Number(x) + 1;
        const Y = Number(y) + 1;
        const W = Number(width) - 2;
        const H = Number(height) - 1;
        const R = 7;
        return `<path d="M ${X + R} ${Y} H ${X + W - R} Q ${X + W} ${Y} ${X + W} ${Y + R} V ${Y + H} H ${X} V ${Y + R} Q ${X} ${Y} ${X + R} ${Y} Z" fill="${palette.header}" class="class_header"/>`;
      },
    );
    // 行分隔线：浅灰 1px，左右各缩 1px
    body = body.replace(
      /<line x1="([^"]+)" x2="([^"]+)" y1="([^"]+)" y2="([^"]+)" stroke="[^"]*" style="stroke-width:2"\/>/g,
      (_, x1, x2, y1, y2) => `<line x1="${Number(x1) + 1}" x2="${Number(x2) - 1}" y1="${y1}" y2="${y2}" stroke="#E2E8F0" style="stroke-width:1"/>`,
    );
    // 表内文字统一深色：表头标题、字段名、字段类型、主外键标记
    body = body.replace(
      /<text ([^>]*?)fill="[^"]*" class="text" style="([^"]*)">/g,
      '<text $1fill="#000000" class="text" style="$2">',
    );
    body = body.replace(/<text ([^>]*?)class="text fill-(?:B2|N2|AA2)"/g, '<text $1class="text" fill="#000000"');
    return `<g class="${cls}">${shapeOpen}${body}${close}`;
  });
  // 连线标签：深灰蓝文字（参考样例的标签文字色），遮罩仍由 D2 生成
  return out.replace(/class="text fill-N2"/g, 'class="text" fill="#475569"');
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
  const stray = strayCommentNodes(diagram);
  if (stray.length) {
    throw new Error(`检测到 ${stray.length} 个以 // 开头的形状：D2 注释只用 #，// 会被解析成游离节点（示例: ${stray[0]}）。请把这些行改成 # 注释或删除后重跑`);
  }
  const crowded = crowdedLabels(diagram);
  alignLeftToRightLevels(diagram);
  compactTallDiagram(diagram);
  equalizeSiblingGaps(diagram);
  rebuildLeftToRightRoutes(diagram);
  alignLayeredRows(diagram);
  routeSwimlaneOrthogonal(diagram);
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

  let titleBlock = null;
  for (const [index, board] of boards.entries()) {
    const cap = parseCaption(captions[board.path === '' ? 'root' : board.path]);
    board.name = cap.name || board.rawName || (board.path === '' ? '总览' : board.path);
    board.caption = cap.caption;
    board.slug = slug(board.path, index);

    const compiled = await d2.compile(source, { layout, target: board.path });
    alignLeftToRightLevels(compiled.diagram);
    compactTallDiagram(compiled.diagram);
    equalizeSiblingGaps(compiled.diagram);
    rebuildLeftToRightRoutes(compiled.diagram);
    alignLayeredRows(compiled.diagram);
    routeSwimlaneOrthogonal(compiled.diagram);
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
    board.light = styleErTables(tagCanvas(await d2.render(still, { ...base, themeID: theme, darkThemeID: null })));
    board.dark = styleErTables(tagCanvas(await d2.render(still, { ...base, themeID: darkTheme, darkThemeID: null })));
    // 静态图直接嵌入页面：浅色与深色主题都在里面，跟随系统配色。
    board.page = styleErTables(tagCanvas(await d2.render(still, { ...base, themeID: theme, darkThemeID: darkTheme })));
    // Sketch 渲染只影响笔画与填充画法，布局和画布尺寸不变；页面内切到 Sketch 时使用这些副本。
    board.sketchLight = styleErTables(tagCanvas(await d2.render(still, { ...base, themeID: theme, darkThemeID: null, sketch: true })));
    board.sketchDark = styleErTables(tagCanvas(await d2.render(still, { ...base, themeID: darkTheme, darkThemeID: null, sketch: true })));
    board.sketchPage = styleErTables(tagCanvas(await d2.render(still, { ...base, themeID: theme, darkThemeID: darkTheme, sketch: true })));
    const size = board.light.match(/<svg[^>]*\swidth="(\d+)"\sheight="(\d+)"/);
    board.width = size ? Number(size[1]) : 0;
    board.height = size ? Number(size[2]) : 0;
    if (index === 0) titleBlock = await measureTitleBlock(still, (diagramOf) => d2.render(diagramOf, { ...base, themeID: theme, darkThemeID: null }));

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
  const animatedSvg = styleErTables(tagCanvas(await d2.render(diagram, { ...animatedBase, noXMLTag: true })));
  const animatedFile = styleErTables(tagCanvas(await d2.render(diagram, { ...animatedBase, noXMLTag: false })));
  const sketchAnimatedBase = { ...animatedBase, sketch: true };
  const sketchAnimatedSvg = styleErTables(tagCanvas(await d2.render(diagram, { ...sketchAnimatedBase, noXMLTag: true })));
  const sketchAnimatedFile = styleErTables(tagCanvas(await d2.render(diagram, { ...sketchAnimatedBase, noXMLTag: false })));
  const staticSvg = boards[0].page;
  const sketchStaticSvg = boards[0].sketchPage;

  const canvasOf = (svg) => (svg.match(/<svg[^>]*viewBox="0 0 (\d+) (\d+)"/) || []).slice(1).map(Number);
  const staticCanvas = canvasOf(staticSvg);
  const animatedCanvas = canvasOf(animatedSvg);
  const sketchStaticCanvas = canvasOf(sketchStaticSvg);
  const sketchAnimatedCanvas = canvasOf(sketchAnimatedSvg);
  if ([staticCanvas, animatedCanvas, sketchStaticCanvas, sketchAnimatedCanvas].some((box) => box.length !== 2)) {
    throw new Error('无法读取画布尺寸');
  }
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
  const sketchFrames = parseTimeline(sketchAnimatedSvg, boards.length, interval, duration);
  const sketchGroups = sketchFrames.map((g) => {
    const board = boards[g.slot];
    return { slot: g.slot, dx: Math.round((sketchAnimatedCanvas[0] - board.width) / 2), dy: Math.round((sketchAnimatedCanvas[1] - board.height) / 2) };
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
    boards: boards.map(({ path: boardPath, kind, name, caption, slug: fileSlug, width, height, light, dark, sketchLight, sketchDark }) => ({
      path: boardPath, kind, name, caption, slug: fileSlug, width, height, light, dark, sketchLight, sketchDark,
    })),
    groups,
    containers,
    // 图内标题块的 class 与隐藏后 viewBox 的变化量；没有标题块时为 null，页面不显示开关。
    titleBlock,
    staticSvg,
    animated: animatedSvg,
    animatedFile,
    // 页面底部的「D2 源码」折叠面板用：只读展示 + 一键复制，不参与渲染。
    source,
    sketch: {
      canvases: {
        static: { width: sketchStaticCanvas[0], height: sketchStaticCanvas[1] },
        animated: { width: sketchAnimatedCanvas[0], height: sketchAnimatedCanvas[1] },
      },
      groups: sketchGroups,
      staticSvg: sketchStaticSvg,
      animated: sketchAnimatedSvg,
      animatedFile: sketchAnimatedFile,
    },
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
  console.log(`  模式: 默认打开${animatedMode ? '动态（--animated）' : '静态（默认）'}，页面内可切换 静态 / 动态、SVG / Sketch 与画布背景`);
  console.log(`  画板: ${boards.length} 个，布局 ${layout}，D2 ${d2Version}`);
  if (titleBlock) console.log(`  图内标题: 可用工具栏「标题」按钮隐藏（隐藏后画布 ${staticCanvas[0] + titleBlock.dw}x${staticCanvas[1] + titleBlock.dh}）`);
  for (const b of boards) {
    console.log(`    ${b.slug.padEnd(40)} ${b.width}x${b.height}  ${b.shapes} 形状 / ${b.connections} 连接  ${b.name}`);
  }
  console.log(`  画布: 静态 ${staticCanvas[0]}x${staticCanvas[1]}，动态 ${animatedCanvas[0]}x${animatedCanvas[1]}（SVG / Sketch 同尺寸）`);
  console.log(`  动画: ${frameCount} 个画面（过渡帧 ${tweenFrames} 个），播放间隔 ${interval}ms，过渡 ${duration}ms，时间轴 ${(boards.length * interval) / 1000}s`);
  console.log(`  过渡帧分布: ${framesPerSlot.join(' / ')}`);
  console.log(`  页面: ${kb(pageBytes)}`);
  const zoom = fillZoom(canvas[0]);
  console.log(`  可读性: 默认铺满宽度时约缩放到 ${Math.round(zoom * 100)}%（参照 1440×900 视口）`);
  for (const issue of crowded.slice(0, 8)) {
    console.log(`[warning] 连线标签「${issue.label}」所在连线只有 ${Math.round(issue.length)}px，标签需要约 ${Math.round(issue.need)}px：把 ${issue.src} → ${issue.dst} 之间的容器 vertical-gap / horizontal-gap 调大（无标签连线可保持较小间距），或缩短标签`); 
  }
  if (crowded.length > 8) console.log(`[warning] 另有 ${crowded.length - 8} 条带标签的连线过短，同样需要加大容器间距`);

  // 人形（person）节点的头部是椭圆，宽度随标签伸缩：标签太宽会把人形压扁（缩小字号、指定宽高都无效）。
  const widePersonNodes = [];
  for (const line of source.split(/\r?\n/)) {
    if (!/class:\s*actor\b|shape:\s*person\b/.test(line)) continue;
    if (/shape:\s*rectangle\b/.test(line)) continue; // 节点级已覆盖成胶囊卡片
    const match = line.match(/^\s*[\w.-]+\s*:\s*(.+?)\s*\{/);
    if (!match || /[{}]/.test(match[1])) continue; // 跳过 classes 里的类定义行
    const label = match[1].trim().replace(/^["']|["']$/g, '');
    const width = Math.max(...label.split(/\\n/).map((part) => [...part].reduce(
      (sum, ch) => sum + (/[\u2E80-\u9FFF\uFF00-\uFFEF]/.test(ch) ? 16 : 8), 0)));
    if (width > 56) widePersonNodes.push({ label: label.replace(/\\n/g, ' '), width });
  }
  for (const node of widePersonNodes.slice(0, 6)) {
    console.log(`[warning] 人形节点「${node.label}」标签约 ${node.width}px 宽，会把 person 形状压扁：把标签压到 3 个汉字以内，或在该节点上写 shape: rectangle 保留 actor 配色改成胶囊卡片`);
  }

  // 圆柱（cylinder）标签全局规则（适用于所有模板，含自带 classes 的例外模板）：标签要落在直筒柱体上，不压顶部/底部椭圆。
  // cylinder 顶、底各占固定 ry=24 的椭圆，直筒「肚子」只有 height-48；D2 又会把文字块整体下移约 13px，
  // 写死小高度时文字会压到底部椭圆。实测单行需 ≥92、两行需 ≥112、之后每多一行 +37；不写 height 时 D2 自动定高（约 118 / 129）足够安全。
  const sourceLines = source.split(/\r?\n/);
  const braceDelta = (text) => {
    let n = 0;
    for (const ch of text) { if (ch === '{') n++; else if (ch === '}') n--; }
    return n;
  };
  // 收集 classes 块中所有 shape: cylinder 的类（支持单行类和多行类，如 data-pipeline 的 db_node），记录类默认 height。
  const cylinderClasses = new Map(); // 类名 -> height | null
  const classLines = new Array(sourceLines.length).fill(false);
  let classesStart = -1;
  let inClasses = false;
  let classesDepth = 0;
  for (let i = 0; i < sourceLines.length; i++) {
    const line = sourceLines[i];
    if (!inClasses) {
      if (/^\s*classes\s*:\s*\{/.test(line)) {
        inClasses = true;
        classesStart = i;
        classesDepth = braceDelta(line);
        if (classesDepth <= 0) {
          inClasses = false;
          classLines[i] = true;
        }
      }
      continue;
    }
    const entry = classesDepth === 1 && line.match(/^\s*([\w-]+)\s*:\s*\{/);
    if (entry) {
      const name = entry[1];
      const delta = braceDelta(line);
      if (delta === 0) {
        // 单行类定义（如 store: {shape: cylinder; ...}）
        const body = line.slice(line.indexOf('{') + 1);
        if (/\bshape:\s*cylinder\b/.test(body)) {
          const hm = body.match(/\bheight:\s*(\d+(?:\.\d+)?)/);
          cylinderClasses.set(name, hm ? Number(hm[1]) : null);
        }
      } else {
        // 多行类定义：收集整块直到回到 classes 块内的深度
        let d = classesDepth + delta;
        const block = [line];
        let j = i + 1;
        while (j < sourceLines.length && d > classesDepth) {
          block.push(sourceLines[j]);
          d += braceDelta(sourceLines[j]);
          j++;
        }
        const body = block.join('\n');
        if (/^\s*shape:\s*cylinder\b/m.test(body)) {
          const hm = body.match(/^\s*height:\s*(\d+(?:\.\d+)?)/m);
          cylinderClasses.set(name, hm ? Number(hm[1]) : null);
        }
        i = j - 1;
      }
      continue;
    }
    classesDepth += braceDelta(line);
    if (classesDepth <= 0) {
      inClasses = false;
      if (classesStart >= 0) {
        for (let k = classesStart; k <= i; k++) classLines[k] = true;
        classesStart = -1;
      }
    }
  }
  const shortCylinderNodes = [];
  const inspectCylinderNode = (rawLabel, body) => {
    if (/\bshape:\s*(?!cylinder\b)/.test(body)) return; // 节点级改成了别的形状
    const classNames = [...body.matchAll(/\bclass:\s*([\w-]+)\b/g)].map((m) => m[1]);
    const usesCylinder = /shape:\s*cylinder\b/.test(body)
      || classNames.some((name) => cylinderClasses.has(name));
    if (!usesCylinder) return;
    const nodeHeight = body.match(/\bheight:\s*(\d+(?:\.\d+)?)/);
    let height = nodeHeight ? Number(nodeHeight[1]) : null;
    if (height == null) {
      const withHeight = classNames.find((name) => cylinderClasses.get(name) != null);
      if (withHeight) height = cylinderClasses.get(withHeight);
    }
    if (height == null) return; // 没写 height（或类里也没写）：D2 自动定高，文字落在肚子里
    const label = rawLabel.trim().replace(/^["']|["']$/g, '');
    const lineCount = label.split(/\\n/).length;
    const minHeight = lineCount === 1 ? 92 : 37 * lineCount + 38;
    if (height < minHeight) {
      shortCylinderNodes.push({
        label: label.replace(/\\n/g, ' '),
        lineCount,
        height,
        minHeight,
        recommended: lineCount === 1 ? 96 : minHeight + 8,
      });
    }
  };
  for (let i = 0; i < sourceLines.length; i++) {
    if (classLines[i]) continue;
    const line = sourceLines[i];
    // 单行节点：key: "label" {class: ...}
    const single = line.match(/^\s*[\w.-]+\s*:\s*(.+?)\s*\{([^}]*)\}/);
    if (single && !/[{}]/.test(single[1]) && !/\{\s*$/.test(line)) {
      inspectCylinderNode(single[1], single[2]);
      continue;
    }
    // 多行节点：key: "label" { 换行后写 class / height / style ... }
    if (!/\{\s*$/.test(line)) continue;
    const open = line.match(/^\s*[\w.-]+\s*:\s*(.+?)\s*\{\s*$/);
    if (!open || /[{}]/.test(open[1])) continue;
    const props = [];
    let d = braceDelta(line);
    let j = i + 1;
    while (j < sourceLines.length && d > 0) {
      const l = sourceLines[j];
      if (d === 1 && !/[{}]/.test(l)) props.push(l); // 只取节点直属属性，排除 style 与子节点
      d += braceDelta(l);
      j++;
    }
    inspectCylinderNode(open[1], props.join('\n'));
  }
  for (const node of shortCylinderNodes.slice(0, 6)) {
    console.log(`[warning] 圆柱节点「${node.label}」${node.lineCount} 行文案但 height 只有 ${node.height}，文字会压到圆柱底部椭圆：把 height 提到至少 ${node.minHeight}（推荐 ${node.recommended}），或删掉 height 让 D2 自动定高`);
  }
  if (shortCylinderNodes.length > 6) console.log(`[warning] 另有 ${shortCylinderNodes.length - 6} 个圆柱节点高度不足，同样需要加大 height`);

  // 时序图参与方表头是生命线列名：统一用 seq_* 调色板类（templates/sequence.d2，参考 arka-diagram 风格：
  // 浅色底 + 2px 同色系描边 + 同色系深色文字的方角卡片），只用颜色区分参与方、标签保持单行；
  // 圆柱/人形/云等不同高度形状会让表头顶部基线错位。
  if (/\bshape:\s*sequence[-_]diagram\b/.test(source)) {
    const badSeqHeaders = [];
    for (const line of source.split(/\r?\n/)) {
      if (!line || /^\s/.test(line) || /^\s*#/.test(line)) continue; // 只看顶层声明
      if (/->|<->|<-|--/.test(line)) continue; // 跳过消息行
      if (/^(vars|classes|style|shape|direction|grid|layers|scenarios)\b/.test(line)) continue;
      const match = line.match(/^([\w.-]+)\s*:\s*(.+?)(?:\s*\{([^}]*)\})?\s*$/);
      if (!match || /[{}]/.test(match[2])) continue;
      const label = match[2].trim().replace(/^["']|["']$/g, '');
      if (!label) continue;
      const attrs = match[3] || '';
      const hasSeqCard = /\bclass:\s*\[[^\]]*\bseq(?:_\w+)?\b[^\]]*\]/.test(attrs)
        || /\bclass:\s*seq(?:_\w+)?\b/.test(attrs)
        || /\bshape:\s*rectangle\b/.test(attrs);
      const multiline = /\\n/.test(label);
      if (!hasSeqCard || multiline) {
        badSeqHeaders.push({ label: label.replace(/\\n/g, ' '), hasSeqCard, multiline });
      }
    }
    for (const node of badSeqHeaders.slice(0, 6)) {
      const reason = !node.hasSeqCard
        ? '表头未使用统一卡片：改为 class: seq_blue / seq_purple 等 seq_* 调色板类（同规格方角卡片：浅色底 + 2px 同色描边 + 同色深字）'
        : '表头标签用了多行：改为单行标签';
      console.log(`[warning] 时序图参与方「${node.label}」${reason}`);
    }
    if (badSeqHeaders.length > 6) console.log(`[warning] 另有 ${badSeqHeaders.length - 6} 个时序图参与方表头不符合统一卡片规则`);

    // 新时序图语法默认把连线标签放大到 18px（比表头 16px 还大）且不动画；seq_req / seq_res 负责把标签压回参考的 13px 并补流动动画。
    const rawSeqMessages = [];
    for (const line of source.split(/\r?\n/)) {
      if (!line || /^\s/.test(line) || /^\s*#/.test(line)) continue;
      if (!/->|<->|<-|--/.test(line)) continue;
      const match = line.match(/^(?:[\w.-]+\s*(?:->|<->|<-|--)\s*[\w.-]+\s*:\s*)(.+)$/);
      if (!match) continue;
      const body = match[1];
      const attrs = (body.match(/\{([^}]*)\}\s*$/) || [])[1] || '';
      if (!/\bclass:\s*(?:seq_req|seq_res)\b/.test(attrs) && !/\bclass:\s*\[[^\]]*\bseq_(?:req|res)\b[^\]]*\]/.test(attrs)) {
        const trimmed = body.trim();
        let label;
        if (trimmed.startsWith('"')) {
          const end = trimmed.indexOf('"', 1);
          label = end > 0 ? trimmed.slice(1, end) : trimmed.replace(/^"|"$/g, '');
        } else {
          label = trimmed.replace(/\s*\{[^{}]*\}\s*$/, '').replace(/\s*\{\s*$/, '').trim();
        }
        rawSeqMessages.push(label);
      }
    }
    for (const label of rawSeqMessages.slice(0, 6)) {
      console.log(`[warning] 时序图消息「${label}」未使用 class: seq_req / seq_res：新语法默认 18px 标签且动态模式无流动动画，请挂上这两个类（13px 标签、深蓝实线 / 虚线）`);
    }
    if (rawSeqMessages.length > 6) console.log(`[warning] 另有 ${rawSeqMessages.length - 6} 条时序图消息未使用 seq_req / seq_res`);
  }
  if (zoom < minReadableZoom) {
    console.log(`[warning] 画布 ${canvas[0]}×${canvas[1]} 铺满宽度后文字难以阅读：缩短主链（合并同步步骤、去掉中转节点、把连线标签的说明移进节点），主链仍 ≥ 6 段时改用 direction: down；调整办法见 references/templates.md「可读性调整」`);
  }
  if (pageBytes > maxPageBytes) {
    console.log('[warning] 页面超过 4 MB，主要是过渡帧与 SVG / Sketch 内嵌图占体积；可减小 --duration，或减少会触发过渡的画板');
  }
} catch (error) {
  console.error(`构建失败: ${error.message}`);
  exitCode = 1;
} finally {
  await d2.dispose();
}
process.exit(exitCode);
