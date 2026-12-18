#!/usr/bin/env node
// 构建单张架构图页面（每次一张图，产物附只读 D2 源码面板）
// 输入 .d2 只允许 root 一个画板，可放在系统临时目录，不落地到工作区。
// 用法: node scripts/build.mjs <input.d2> <output.html> [--animated]
//         [--interval 2600] [--duration 400] [--pad 40]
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

// 去掉 BOM：Windows 工具（PowerShell Set-Content 等）容易写入 BOM，D2 会把首行当成游离节点，
// 表现为形状数暴增、标题回退成文件名。
const source = readFileSync(inputPath, 'utf8').replace(/^\uFEFF/, '');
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

// 同一对节点的往返两条线，D2 会把两个标签挤在同一位置（实测重叠）。把回程线中段沿垂直方向
// 侧移一段，标签随路由分开；端点仍锚在节点上，配合后面的平滑处理呈现为柔和弧线。
function separateOppositePairs(diagram) {
  const list = (diagram.connections || []).filter((c) => (c.route || []).length === 2);
  const done = new Set();
  for (const forward of list) {
    const key = [forward.src, forward.dst].sort().join('|');
    if (done.has(key)) continue;
    const back = list.find((other) => other.src === forward.dst && other.dst === forward.src);
    if (!back) continue;
    done.add(key);
    if (!forward.label && !back.label) continue;
    if (forward.sequenceRole || back.sequenceRole) continue;
    const [a, b] = back.route;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const length = Math.hypot(dx, dy);
    if (length < 80) continue;
    const shift = Math.min(26, length * 0.2);
    const cx = (a.x + b.x) / 2;
    const cy = (a.y + b.y) / 2;
    const nx = -dy / length;
    const ny = dx / length;
    const otherMid = {
      x: (forward.route[0].x + forward.route[1].x) / 2,
      y: (forward.route[0].y + forward.route[1].y) / 2,
    };
    const away = Math.hypot(cx + nx * shift - otherMid.x, cy + ny * shift - otherMid.y)
      >= Math.hypot(cx - nx * shift - otherMid.x, cy - ny * shift - otherMid.y) ? 1 : -1;
    back.route = [a, { x: cx + nx * shift * away, y: cy + ny * shift * away }, b];
  }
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
// 仅适用于各列从左到右排布、连线都指向右侧的画布（如思维导图）；纵向延伸的流程图/组织图等不压缩。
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

// 保留布局引擎的锚点与路由，用三次贝塞尔平滑连接；时序消息、已有曲线与 ER 图保持原样。
// ER 图（sql-table）保留 ELK 原生正交路由，D2 渲染器会输出带圆角的直角折线（L + S）。
function smoothConnections(diagram) {
  if ((diagram.shapes || []).some((shape) => shape.type === 'sequence-diagram' || shape.type === 'sql-table') || diagram.root?.type === 'sequence-diagram') return;
  for (const connection of diagram.connections || []) {
    const points = connection.route || [];
    if (connection.sequenceRole || connection.isCurve || points.length < 2) continue;
    const route = [points[0]];
    if (points.length === 2) {
      const [a, b] = points;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const length = Math.hypot(dx, dy);
      if (!length) continue;
      const bend = Math.min(12, length * 0.08);
      route.push(
        { x: a.x + dx / 3 - dy / length * bend, y: a.y + dy / 3 + dx / length * bend },
        { x: a.x + dx * 2 / 3 - dy / length * bend, y: a.y + dy * 2 / 3 + dx / length * bend },
        b,
      );
    } else {
      const tangents = points.map((point, i) => {
        const before = points[Math.max(0, i - 1)];
        const after = points[Math.min(points.length - 1, i + 1)];
        const length = Math.hypot(after.x - before.x, after.y - before.y);
        const reach = Math.min(
          i ? Math.hypot(point.x - before.x, point.y - before.y) : Infinity,
          i < points.length - 1 ? Math.hypot(after.x - point.x, after.y - point.y) : Infinity,
        ) / 4;
        return length ? { x: (after.x - before.x) / length * reach, y: (after.y - before.y) / length * reach } : { x: 0, y: 0 };
      });
      for (let i = 0; i < points.length - 1; i += 1) {
        const a = points[i];
        const b = points[i + 1];
        route.push(
          { x: a.x + tangents[i].x, y: a.y + tangents[i].y },
          { x: b.x - tangents[i + 1].x, y: b.y - tangents[i + 1].y },
          b,
        );
      }
    }
    connection.route = route;
    connection.isCurve = true;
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
  separateOppositePairs(diagram);
  smoothConnections(diagram);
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
    alignLeftToRightLevels(compiled.diagram);
    compactTallDiagram(compiled.diagram);
    equalizeSiblingGaps(compiled.diagram);
    rebuildLeftToRightRoutes(compiled.diagram);
    separateOppositePairs(compiled.diagram);
    smoothConnections(compiled.diagram);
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

  // 圆柱（cylinder）顶、底各占固定 ry=24 的椭圆，直筒「肚子」只有 height-48；D2 又会把文字块整体下移约 13px，
  // 写死小高度时文字会压到底部椭圆。实测单行需 ≥92、两行需 ≥112、之后每多一行 +37；不写 height 时 D2 自动定高（约 118 / 129）足够安全。
  const cylinderClasses = new Set();
  for (const line of source.split(/\r?\n/)) {
    const match = line.match(/^\s*([\w-]+)\s*:\s*\{[^}]*\bshape:\s*cylinder\b/);
    if (match) cylinderClasses.add(match[1]);
  }
  const shortCylinderNodes = [];
  for (const line of source.split(/\r?\n/)) {
    if (/\bshape:\s*(?!cylinder\b)/.test(line)) continue; // 节点级改成了别的形状
    const usesCylinder = /shape:\s*cylinder\b/.test(line)
      || [...cylinderClasses].some((name) => new RegExp(`\\bclass:\\s*${name}\\b`).test(line));
    if (!usesCylinder) continue;
    const match = line.match(/^\s*[\w.-]+\s*:\s*(.+?)\s*\{([^}]*)\}/);
    if (!match || /[{}]/.test(match[1])) continue; // 跳过 classes 里的类定义行
    const heightMatch = match[2].match(/\bheight:\s*(\d+(?:\.\d+)?)/);
    if (!heightMatch) continue; // 没写 height：D2 自动定高，文字落在肚子里
    const label = match[1].trim().replace(/^["']|["']$/g, '');
    const lineCount = label.split(/\\n/).length;
    const minHeight = lineCount === 1 ? 92 : 37 * lineCount + 38;
    const height = Number(heightMatch[1]);
    if (height < minHeight) {
      shortCylinderNodes.push({
        label: label.replace(/\\n/g, ' '),
        lineCount,
        height,
        minHeight,
        recommended: lineCount === 1 ? 96 : minHeight + 8,
      });
    }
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
