#!/usr/bin/env node
// Build a single architecture diagram page (one diagram per run, with a read-only D2 source panel)
// The input .d2 may only contain the root board; it can live in the system temp directory and never touches the workspace.
// Usage: node scripts/build.mjs <input.d2> <output.html> [--animated]
//         [--interval 2600] [--duration 400] [--pad 40] (falls back to vars.d2-config.pad)
//         [--theme 0] [--dark-theme 200] [--layout elk|dagre|tala] [--lang xx]
// The page embeds both a static and an animated diagram and opens the static one by default (no flowing lines or icon transfer);
// --animated opens the animated one by default. The page can switch static / animated, SVG / Sketch renderer,
// canvas background presets, node border styles and line styles at any time.
// --layout falls back to vars.d2-config.layout-engine in the .d2, then to elk.
// The receipt reports board size, shape/connection counts, the estimated default "fit width" zoom
// (warns below 45%) and page size.
// The payload's containers list container group classes (base64 of the shape ID) so the page can give
// containers a lighter border when the border style changes.
// Requires @d2lang/d2 (WASM). Prefers node_modules next to this skill; set D2_NODE_MODULES to point at another node_modules directory.
import { createRequire, syncBuiltinESMExports } from 'node:module';
import { webcrypto } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Node 18 does not expose Web Crypto globally; D2's WASM glue requires globalThis.crypto.
if (!globalThis.crypto) globalThis.crypto = webcrypto;

const here = path.dirname(fileURLToPath(import.meta.url));
const skillRoot = path.resolve(here, '..');

// D2 renders in a worker thread, whose globalThis.crypto is also missing on Node 18; preload the polyfill there.
if (Number(process.versions.node.split('.')[0]) < 19) {
  const nodeWorkerThreads = createRequire(import.meta.url)('node:worker_threads');
  const BaseWorker = nodeWorkerThreads.Worker;
  const cryptoShim = path.join(here, 'worker-crypto-polyfill.cjs');
  nodeWorkerThreads.Worker = class WorkerWithCrypto extends BaseWorker {
    constructor(filename, options = {}) {
      super(filename, { ...options, execArgv: [...(options.execArgv || process.execArgv), '--require', cryptoShim] });
    }
  };
  syncBuiltinESMExports();
}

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
    `Cannot find @d2lang/d2 (${lastError?.message || 'not installed'}). Run: cd "${skillRoot}" && npm install`,
  );
}

const USAGE = 'Usage: node scripts/build.mjs <input.d2> <output.html> [--animated] [--interval ms] [--duration ms] [--pad px] [--theme id] [--dark-theme id] [--layout elk|dagre|tala] [--lang xx]';

const VALUE_FLAGS = new Set(['interval', 'duration', 'pad', 'theme', 'dark-theme', 'layout', 'lang']);
const BOOLEAN_FLAGS = new Set(['animated', 'help']);

// Print a CLI error with the usage summary and exit with the conventional argument-error code.
function usageError(message) {
  console.error(message);
  console.error(USAGE);
  process.exit(2);
}

function parseArgs(argv) {
  const positional = [];
  const flags = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '-' || !arg.startsWith('-')) { positional.push(arg); continue; }
    if (!arg.startsWith('--')) usageError(`Unknown option: ${arg}`);
    const eq = arg.indexOf('=');
    const key = eq === -1 ? arg.slice(2) : arg.slice(2, eq);
    const inline = eq === -1 ? undefined : arg.slice(eq + 1);
    if (BOOLEAN_FLAGS.has(key)) {
      if (inline !== undefined) usageError(`Option --${key} does not take a value`);
      flags[key] = true;
    } else if (VALUE_FLAGS.has(key)) {
      let value = inline;
      if (value === undefined) {
        value = argv[i + 1];
        if (value === undefined || value.startsWith('--')) usageError(`Missing value for --${key}`);
        i += 1;
      }
      if (value === '') usageError(`Missing value for --${key}`);
      flags[key] = value;
    } else {
      usageError(`Unknown option: ${arg}`);
    }
  }
  return { positional, flags };
}

function parseIntegerFlag(name, raw, fallback, min = -Infinity) {
  if (raw === undefined) return fallback;
  const value = Number(raw);
  if (!/^-?\d+$/.test(raw) || !Number.isSafeInteger(value) || value < min) {
    usageError(`--${name} must be an integer${min > -Infinity ? ` >= ${min}` : ''} (got "${raw}")`);
  }
  return value;
}

function parseNumberFlag(name, raw, fallback, min = -Infinity) {
  if (raw === undefined) return fallback;
  const value = Number(raw);
  if (!/^-?(?:\d+\.?\d*|\.\d+)$/.test(raw) || !Number.isFinite(value) || value < min) {
    usageError(`--${name} must be a number${min > -Infinity ? ` >= ${min}` : ''} (got "${raw}")`);
  }
  return value;
}

const { positional, flags } = parseArgs(process.argv.slice(2));
if (flags.help) {
  console.log(USAGE);
  process.exit(0);
}
if (positional.length !== 2) {
  usageError(positional.length < 2 ? 'Expected <input.d2> and <output.html>' : `Unexpected argument: ${positional[2]}`);
}
const [inputArg, outputArg] = positional;
const inputPath = path.resolve(inputArg);
const outputPath = path.resolve(outputArg);
const templatePath = path.join(skillRoot, 'assets', 'page.template.html');
const faviconPath = path.join(skillRoot, 'assets', 'favicon.ico');
const interval = parseIntegerFlag('interval', flags.interval, 2600, 1);
const duration = parseIntegerFlag('duration', flags.duration, 400, 1);
const theme = parseIntegerFlag('theme', flags.theme, 0);
const darkTheme = parseIntegerFlag('dark-theme', flags['dark-theme'], 200);
const cliPad = flags.pad === undefined ? undefined : parseNumberFlag('pad', flags.pad, 40, 0);
if (flags.layout !== undefined && !['elk', 'dagre', 'tala'].includes(flags.layout)) {
  usageError(`--layout must be one of elk, dagre, tala (got "${flags.layout}")`);
}
if (flags.lang !== undefined && !/^[A-Za-z]{2,8}(?:-[A-Za-z0-9]{1,8})*$/.test(flags.lang)) {
  usageError(`--lang must be a BCP 47-style language tag such as en, zh-CN, zh-TW, ja, ko or fr (got "${flags.lang}")`);
}
const maxShapesPerBoard = 100;
const maxPageBytes = 4 * 1024 * 1024;
const minReadableZoom = 0.45;
// The page opens the static diagram by default; --animated opens the animated one. Both are always embedded.
const animatedMode = Boolean(flags.animated);

// Estimate the page's default "fit width" zoom at a 1440px-wide viewport (matching the template CSS):
// about 1232px of usable canvas width, capped at 2x; "fit window" also caps height (70vh ~ 630px, up to 1100px for tall diagrams).
function fillZoom(width) {
  return Math.min(2, 1232 / width);
}

// Characters that appear almost exclusively in Traditional or Simplified Chinese, used to pick zh-TW / zh-CN.
const TRADITIONAL_ONLY = '們個來國學實業網頁資庫臺灣體訂單貨運營應統與為於這說時會還間問題導發際務經銷費買賣車東門風雲電語讀寫計機服務';
const SIMPLIFIED_ONLY = '们个来国学实业网资库台湾体订单货运营应统与为于这说时会还间问题导发际务经销费买卖车东门风云电语读写计机服务';

// Detect the primary language of the diagram text so the diagram (and exported SVG) gets the right `lang`
// and regional glyph forms (e.g. Japanese vs Simplified vs Traditional Chinese kanji).
// Latin-script languages cannot be told apart heuristically: they fall back to `en`, and an explicit
// `lang` (vars.d2-config.data.lang or --lang) overrides the guess. Kanji-only Japanese is also ambiguous and
// falls back to Chinese; include kana (or an explicit `lang`) when the text is Japanese.
function detectLanguage(text) {
  const sample = String(text || '');
  const count = (re) => (sample.match(re) || []).length;
  const han = count(/[\u4E00-\u9FFF\u3400-\u4DBF]/g);
  // U+30FB (middle dot) and U+30FC (prolonged sound mark) are shared punctuation, not kana.
  const kana = count(/[\u3040-\u30FA\u30FD-\u30FF\u31F0-\u31FF\uFF66-\uFF9D]/g);
  const hangul = count(/[\uAC00-\uD7AF\u1100-\u11FF\u3130-\u318F]/g);
  // Kana marks Japanese and Hangul marks Korean over Han characters, but require a meaningful share so a
  // stray kana inside Chinese text does not flip the whole page; Japanese also needs at least two kana.
  if (hangul && hangul * 10 >= han) return 'ko';
  if (kana >= 2 && kana * 10 >= han) return 'ja';
  if (han) {
    const trad = [...sample].filter((ch) => TRADITIONAL_ONLY.includes(ch)).length;
    const simp = [...sample].filter((ch) => SIMPLIFIED_ONLY.includes(ch)).length;
    return trad > simp ? 'zh-TW' : 'zh-CN';
  }
  let best = 'en';
  let bestCount = 0;
  for (const { lang, re } of [
    { lang: 'ru', re: /[\u0400-\u04FF]/g },
    { lang: 'ar', re: /[\u0600-\u06FF]/g },
    { lang: 'he', re: /[\u0590-\u05FF]/g },
    { lang: 'el', re: /[\u0370-\u03FF]/g },
    { lang: 'hi', re: /[\u0900-\u097F]/g },
    { lang: 'th', re: /[\u0E00-\u0E7F]/g },
  ]) {
    const n = count(re);
    if (n > bestCount) { best = lang; bestCount = n; }
  }
  return best;
}

// Collect display text from the compiled diagram (title, description, shape labels, connection labels).
function diagramText(diagram, title, description) {
  const parts = [title, description];
  for (const shape of diagram.shapes || []) if (shape.label) parts.push(String(shape.label));
  for (const connection of diagram.connections || []) if (connection.label) parts.push(String(connection.label));
  return parts.join(' ');
}

if (!(duration < interval)) {
  usageError(`--duration (${duration}) must be smaller than --interval (${interval}) so boards have time to rest`);
}

// Strip the BOM: Windows tools (PowerShell Set-Content, etc.) often add one, and D2 treats the first line
// as a stray node, which blows up the shape count and makes the title fall back to the file name.
let source;
try {
  source = readFileSync(inputPath, 'utf8').replace(/^\uFEFF/, '');
} catch (error) {
  if (error?.code === 'ENOENT') {
    console.error(`Input file not found: ${inputPath}`);
    process.exit(2);
  }
  console.error(`Cannot read input file ${inputPath}: ${error.message}`);
  process.exit(2);
}
let template;
let faviconDataUri;
try {
  template = readFileSync(templatePath, 'utf8');
  faviconDataUri = `data:image/x-icon;base64,${readFileSync(faviconPath).toString('base64')}`;
} catch (error) {
  console.error(`Cannot read page assets from ${path.join(skillRoot, 'assets')}: ${error.message}`);
  process.exit(1);
}
// Layout, pad and language come from the compiled D2 config (vars.d2-config.layout-engine, pad and data.lang);
// CLI flags override the .d2 config, and the skill defaults are layout elk and pad 40.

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

// Read @keyframes from <style>. The same keyframes are redefined in the prefers-reduced-motion block; keep the first one.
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

// Keyframes use steps(1,end), so a percentage value holds until the next keyframe. Return the visible percentage ranges.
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

// In an animated SVG each board is a <g style="animation: d2Transition-..."> group; with animate-duration enabled,
// transition frames are inserted between boards and share the same timeline.
function parseTimeline(svg, boardCount, intervalMs, durationMs) {
  const keyframes = readKeyframes(svg);
  const groups = [...svg.matchAll(/<g style="animation: (d2Transition-[\w-]+) (\d+)ms ([^"]+)"/g)]
    .map((m) => ({
      index: Number(m[1].match(/-(\d+)$/)[1]),
      totalMs: Number(m[2]),
      ranges: visibleRanges(keyframes.get(m[1]) || ''),
    }))
    .sort((a, b) => a.index - b.index);
  if (!groups.length) throw new Error('No boards found in the animated SVG');
  groups.forEach((g, i) => {
    if (g.index !== i) throw new Error('Board keyframe indices are not contiguous');
  });

  const total = boardCount * intervalMs;
  const visibleAt = (g, pct) => g.ranges.some(([a, b]) => pct >= a && pct < b);
  const holdPct = (k) => ((k * intervalMs + (durationMs + intervalMs) / 2) / total) * 100;
  for (let k = 0; k < boardCount; k += 1) {
    const hit = groups.filter((g) => visibleAt(g, holdPct(k)));
    if (hit.length !== 1) throw new Error(`Board ${k + 1} matches ${hit.length} frames on the timeline`);
  }
  for (const g of groups) {
    const longest = g.ranges.reduce((best, r) => (r[1] - r[0] > best[1] - best[0] ? r : best), [0, 0]);
    g.slot = Math.min(boardCount - 1, Math.floor((((longest[0] + longest[1]) / 2) / 100) * boardCount));
  }
  if (groups.some((g) => g.totalMs !== total)) throw new Error('Total animation duration does not match board count x interval');
  return groups;
}

// D2 comments use # only. Writing // does not error; it becomes a stray node that quietly widens the canvas and adds shapes.
function strayCommentNodes(diagram) {
  return (diagram.shapes || []).map((shape) => shape.id || '').filter((id) => id.trim().startsWith('//'));
}

// When a labeled connection is too short its label overlaps the arrow or nodes. Estimate the needed space
// along the connection's main direction (label height for vertical lines, width for horizontal lines)
// and suggest increasing container gaps at layout time.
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

// Detect a simple left-to-right tree (such as a mind map): one root, every edge goes from a left column to a right column, no cycles or skips.
// Other diagrams return null and keep their original layout and native connections.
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

// Left-to-right tree: align cards on the same level to the leftmost x of that level; routes are then rebuilt in D2's native dagre style.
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

// Rebuild left-to-right tree connections in D2's native dagre style: smooth cubic curves starting from the
// midline or the top/bottom edges, keeping the sample's curvature and arrow landing after card moves and vertical compaction.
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
    // Two rows whose centers sit within one card's vertical span are effectively level: route them along the
    // midline from the source's right edge. Using a bare 0.5px test here would push a nearly-level edge (common
    // after compaction, e.g. a branch aligned with the root) into the top/bottom-edge branch below, producing an
    // awkward curve that leaves the top edge only to dip back to the target.
    if (Math.abs(ty - sy) <= s.height / 2) {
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
      // Keep the departure point on the source's top/bottom edge between its center and right edge. When two
      // connected rows are only slightly offset, the raw offset divides by a near-zero dy and overshoots past the
      // source's right edge, so the curve sweeps back across the card and crosses its label; clamp to sRight.
      const startX = Math.min(sRight, sx + 0.65 * (tLeft - sx) * (s.height / 2) / Math.abs(ty - sy));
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

// Layered architecture: horizontal card rows under the same parent container share the same left/right bounds and even gaps;
// card widths stretch proportionally to fill (preserving relative widths so text does not overflow), with integer
// coordinates and widths to satisfy D2 rendering.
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

// Swimlane detection: direct child containers of an outer container are equal-width lanes stacked vertically,
// with connections between leaf nodes inside the lanes. Layered diagrams also stack equal-width containers,
// but their connections attach to containers themselves, so they do not meet the leaf-connection condition.
// The four stage_grid containers of the flowchart are also equal-width and stacked under tala, but contain
// multiple rows and loops, so they are not re-laid out as swimlanes. The CI/CD pipeline_stack outer container
// stacks stages and platform 4-column grids; that is the same vertical-child-container shape, so skip it too.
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

// Swimlane connections: dagre only produces curves or diagonals; the D2 renderer draws non-curved orthogonal
// polylines the way ELK does (rounded right angles). Here each visible node-to-node connection is routed as a
// shortest path on a sparse orthogonal grid with bend costs, avoiding cards (12px keep-out) inside the outer container.
// Multiple connections on the same shape pay per port reuse so they leave and enter from different sides or vertices,
// avoiding overlaps and stacked labels.
function routeSwimlaneOrthogonal(diagram) {
  const swim = swimlaneLayout(diagram);
  if (!swim) return;
  const { outer, lanes, leaves, connections } = swim;
  const PAD = 12;
  const MARGIN = 8;
  const BEND = 60; // each bend costs about 60px of extra length: prefer a longer detour to an extra bend
  // A shared endpoint reads worse than a crossing (it looks like one line bending into another), so its penalty
  // exceeds CROSS_PENALTY. During rerouting, the line that yields an endpoint first may temporarily cross;
  // the crossing line detours in the next pass, converging to a layout with neither shared points nor crossings.
  const PORT_PENALTY = 320;
  const NEAR_PORT = 28; // two ports closer than this on one shape pay half a port penalty, keeping lines from bunching at a vertex
  const OVERLAP_PENALTY = 2.5;
  const NEAR_GAP = 16;
  const NEAR_PENALTY = 1.5;
  const CROSS_PENALTY = 260; // cost of crossing an existing connection, about 260px of detour
  // Cost of entering or leaving a diamond on a slanted edge: when a vertex is free, take a ~100px detour to use it,
  // but not worth two extra bends (2*BEND); when the vertex is taken or would cost extra bends, still use the edge
  // (e.g. a straight attachment on the same row).
  const DIAMOND_EDGE_PENALTY = 100;
  const REROUTE_PASSES = 3;
  const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]]; // up, right, down, left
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
  // Swimlane card alignment:
  // 1) Center cards vertically on the lane's midline (dagre can push a card off-center because of connections or labels).
  // 2) Cards in different lanes whose horizontal projections clearly overlap form a column; center them horizontally
  //    on the union of that column.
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
  const usedPorts = new Map(); // shape id -> endpoint coordinates already used by other connections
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
  // dir is the side the port sits on (0 top, 1 right, 2 bottom, 3 left). A diamond edge port whose side's vertex
  // is still free pays two extra bends: take a Z-shaped detour to the vertex (later straightened by
  // straightenDetours) rather than an arrow stuck on a slanted edge.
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
  // Count how many existing connections a grid step crosses: a crossing counts when it lands on the step's
  // destination (not its start), so walking across a grid node counts each crossing once; touching another
  // connection's endpoint (shared port, T-junction) does not count as a crossing.
  const crossings = (x1, y1, x2, y2) => {
    let count = 0;
    // Passing over another connection's endpoint (arrow tip / start point) is harder to read than a crossing, so count it too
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
  // Length cost for running in the same direction too close to an existing connection: collinear overlap pays
  // OVERLAP_PENALTY, parallel segments closer than NEAR_GAP pay NEAR_PENALTY; otherwise two lines a few pixels
  // apart read as one thick line and their labels stack.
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
  // Midpoints of the four sides / four diamond vertices: a card with a single visible connection prefers these centered anchors (rect/page = side midpoint, diamond = vertex, oval = top/bottom/left/right extreme).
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
  // Find the best route for one connection given the current usedPorts / usedSegments (other connections); returns null if none.
  // With relaxed=false, cards with a single visible connection only use side midpoints / diamond vertices; if that
  // fails, relaxed=true opens up all boundary ports.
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
    // Ports lie along the shape boundary (computed from the real contour for diamonds/ovals) and can slide to the
    // opposite port's coordinate, keeping them axis-aligned and avoiding tiny few-pixel jogs.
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
    // Only avoid other cards: the source/target interior is constrained by "first step outward, last step inward";
    // their contours (diamond/oval) are not treated as blocking rectangles.
    const obstacles = leaves
      .filter((shape) => shape !== src && shape !== dst)
      .map((shape) => {
        const rect = rectOf(shape);
        return { left: rect.left - PAD, top: rect.top - PAD, right: rect.right + PAD, bottom: rect.bottom + PAD };
      });
    // Source/target shapes block by their real contour (diamond/oval/rect): ports sit on the contour so the
    // first step outward and last step inward are unaffected, but a route may not leave and loop back through them.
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
    // Straight lines first: when two ports face each other and a horizontal/vertical line connects them without
    // crossing cards, other connections, running alongside them or crowding ports, use it directly instead of
    // detouring to a diamond vertex; pick the shortest, preferring diamond vertices on ties.
    // Exception: do not use a diamond's slanted edge while its vertex on that side is free (an arrow on a slant
    // looks wrong); let the routed polyline / diagonal reach the vertex instead.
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
    // Add turnable coordinates near each port (port +/- PAD) to the grid so the first step can leave along the outward normal.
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

  // When an orthogonal route bends two or more times (Z / U shape) but a straight line fits between the shapes,
  // switch to the straight line: it reads better than a detour. Endpoints use only the four side midpoints
  // (diamond vertices, rectangle/oval side midpoints); the line must leave the start along its outward normal
  // and enter the target from outside. It must not cross other cards (including PAD), cross other connections,
  // or share / come close to their endpoints; among candidates pick the shortest.
  const segmentsCross = (a, b, c, d) => {
    const side = (p, q, r) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
    const d1 = side(c, d, a);
    const d2 = side(c, d, b);
    const d3 = side(a, b, c);
    const d4 = side(a, b, d);
    return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
  };
  const hitsRect = (a, b, rect) => { // Liang–Barsky clip: a positive-length intersection with the rect counts as hitting it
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
      if (points.length < 4) continue; // straight lines and L shapes already have the fewest bends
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
          // A diagonal less than 15 degrees off horizontal/vertical looks crooked; prefer keeping the routed polyline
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
  // Route greedily in the given order, then rip up and reroute one connection at a time (with all others in place)
  // so early lines can also avoid later ones, until a pass changes nothing or REROUTE_PASSES passes are done.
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
  // Total diagram cost: each line's length + bends + ports + crossings + close-running cost with all other lines
  // in place, matching the per-line cost function; unroutable lines get a large penalty.
  const MIN_LEG = 30;
  const legLength = (a, b) => Math.abs(b.x - a.x) + Math.abs(b.y - a.y);
  const totalCost = (all) => {
    let total = (visible.length - all.size) * 1e6;
    for (const [connection, points] of all) {
      occupyOthers(all, connection);
      // A short hook that bends right after leaving a port looks like a mistake; charge it as two bends
      const n = points.length;
      if (n > 2) {
        if (legLength(points[0], points[1]) < MIN_LEG) total += 2 * BEND;
        if (legLength(points[n - 2], points[n - 1]) < MIN_LEG) total += 2 * BEND;
      }
      // The port's side follows from the first segment's leaving direction / the last segment's arriving direction
      // (the reverse of the arriving direction is the destination side)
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
  // Rip-up and reroute adjusts one line at a time, so changes that need two lines to cooperate (A frees an
  // endpoint, B moves onto it) get stuck in a local optimum; solve with several ordering strategies and keep the lowest total cost.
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

// Flowchart: stage 1 wraps each card in a transparent 1×1 zero-gap grid container (`flow_wrap`) so the outer
// 4×2 grid no longer stretches cards to the row height (the decision diamond's 116px). D2 still pins the wrapper
// to the cell and draws the leaf card at the cell top-left; center each card vertically inside its wrapper and
// shift attached connection route endpoints so row-1 arrows stay horizontal.
function centerFlowchartGridCards(diagram) {
  const shapes = diagram.shapes || [];
  const conns = diagram.connections || [];
  const flow = shapes.find((shape) => (shape.classes || []).includes('stage_grid') && shape.id);
  if (!flow || !flow.pos) return;
  const wrappers = shapes.filter((shape) => (shape.classes || []).includes('flow_wrap') && shape.pos && shape.width && shape.height);
  if (!wrappers.length) return;
  const moved = new Map();
  for (const wrap of wrappers) {
    const cards = shapes.filter((shape) => {
      if (!shape.id || !shape.id.startsWith(`${wrap.id}.`)) return false;
      if (!shape.pos || !shape.width || !shape.height || shape.width <= 2) return false;
      return !shapes.some((other) => other.id && other.id.startsWith(`${shape.id}.`));
    });
    for (const card of cards) {
      const targetY = Math.round(wrap.pos.y + (wrap.height - card.height) / 2);
      if (targetY !== card.pos.y) {
        moved.set(card.id, { oldY: card.pos.y, height: card.height, width: card.width });
        card.pos.y = targetY;
      }
    }
  }
  if (!moved.size) return;
  const byId = new Map(shapes.map((shape) => [shape.id, shape]));
  const endpointY = (point, shape, oldY, height, width) => {
    const oldLeft = shape.pos.x;
    const oldRight = oldLeft + width;
    const oldTop = oldY;
    const oldBottom = oldY + height;
    const newTop = shape.pos.y;
    const newBottom = shape.pos.y + shape.height;
    const nearSide = Math.abs(point.x - oldLeft) <= 1 || Math.abs(point.x - oldRight) <= 1;
    const nearTopBottom = Math.abs(point.y - oldTop) <= 1 || Math.abs(point.y - oldBottom) <= 1;
    if (nearSide) return newTop + (newBottom - newTop) / 2;
    if (nearTopBottom) return point.y <= oldTop + height / 2 ? newTop : newBottom;
    return point.y + (shape.pos.y - oldY);
  };
  for (const c of conns) {
    const srcInfo = moved.get(c.src);
    const dstInfo = moved.get(c.dst);
    if ((!srcInfo && !dstInfo) || !Array.isArray(c.route) || c.route.length < 2) continue;
    const src = byId.get(c.src);
    const dst = byId.get(c.dst);
    if (!src || !dst || !src.pos || !dst.pos) continue;
    const pts = c.route.map((point) => ({ x: point.x, y: point.y }));
    const n = pts.length;
    if (srcInfo) pts[0].y = endpointY(pts[0], src, srcInfo.oldY, srcInfo.height, srcInfo.width);
    if (dstInfo) pts[n - 1].y = endpointY(pts[n - 1], dst, dstInfo.oldY, dstInfo.height, dstInfo.width);
    const leadingHorizontal = n > 2 && Math.abs(pts[0].y - pts[1].y) <= 0.5;
    const trailingHorizontal = n > 2 && Math.abs(pts[n - 1].y - pts[n - 2].y) <= 0.5;
    if (leadingHorizontal && srcInfo) pts[1].y = pts[0].y;
    if (trailingHorizontal && dstInfo) pts[n - 2].y = pts[n - 1].y;
    c.route = pts;
    delete c.isCurve;
  }
}

// Flowchart: stages drift horizontally because tala spaces each stage independently. Group leaf cards whose
// centers are within COLUMN_TOLERANCE across stages 2-4 into shared columns, snap each group to its median
// center, then snap stage 1's columns to the first shared columns (stage 1 has the same left-side main columns:
// start, first step, review/loop, decision). Leaf cards inside flow_wrap grid cells are found recursively;
// transparent spacers are ignored. Move the cards horizontally and update attached connection routes.
// Y coordinates were already centered inside their cells by centerFlowchartGridCards.
function alignFlowchartColumns(diagram) {
  const COLUMN_TOLERANCE = 80;
  const COLUMN_SNAP_TOLERANCE = 4;
  const shapes = diagram.shapes || [];
  const conns = diagram.connections || [];
  const flow = shapes.find((shape) => (shape.classes || []).includes('stage_grid') && shape.id);
  if (!flow || !flow.pos || !flow.width) return;
  const directChildren = (id) => shapes.filter((shape) => {
    if (!shape.id || !shape.id.startsWith(`${id}.`)) return false;
    return !shape.id.slice(id.length + 1).includes('.');
  });
  const stages = directChildren(flow.id)
    .filter((shape) => shape.pos && shape.width && shape.height)
    .sort((a, b) => a.pos.y - b.pos.y);
  if (stages.length < 2) return;
  const leavesOf = (stage) => shapes.filter((shape) => {
    if (!shape.id || !shape.id.startsWith(`${stage.id}.`)) return false;
    if (!shape.pos || !shape.width || !shape.height || shape.width <= 2) return false;
    if ((shape.classes || []).includes('spacer')) return false;
    return !shapes.some((other) => other.id && other.id.startsWith(`${shape.id}.`));
  });
  const leaves = stages.slice(1).flatMap(leavesOf);
  if (!leaves.length) return;
  const entries = leaves.map((shape) => ({ shape, center: shape.pos.x + shape.width / 2 }));
  entries.sort((a, b) => a.center - b.center);
  const clusters = [];
  for (const entry of entries) {
    const last = clusters[clusters.length - 1];
    if (last && entry.center - last[last.length - 1].center <= COLUMN_TOLERANCE) last.push(entry);
    else clusters.push([entry]);
  }
  const moved = new Map();
  const moveTo = (shape, target) => {
    const oldX = shape.pos.x;
    const nextX = Math.round(target - shape.width / 2);
    if (nextX !== oldX) {
      moved.set(shape.id, { oldX, width: shape.width });
      shape.pos.x = nextX;
    }
  };
  const targets = clusters.map((cluster) => {
    const sorted = cluster.map((entry) => entry.center).sort((a, b) => a - b);
    const median = sorted.length % 2
      ? sorted[(sorted.length - 1) / 2]
      : (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2;
    return Math.round(median);
  });
  clusters.forEach((cluster, index) => {
    for (const { shape } of cluster) moveTo(shape, targets[index]);
  });
  const p1Columns = [];
  for (const shape of leavesOf(stages[0]).sort((a, b) => (a.pos.x + a.width / 2) - (b.pos.x + b.width / 2))) {
    const center = shape.pos.x + shape.width / 2;
    const last = p1Columns[p1Columns.length - 1];
    if (last && Math.abs(center - last.center) <= COLUMN_SNAP_TOLERANCE) last.shapes.push(shape);
    else p1Columns.push({ center, shapes: [shape] });
  }
  p1Columns.forEach((column, index) => {
    if (index >= targets.length) return;
    for (const shape of column.shapes) moveTo(shape, targets[index]);
  });
  if (!moved.size) return;
  const byId = new Map(shapes.map((shape) => [shape.id, shape]));
  const centerX = (shape) => shape.pos.x + shape.width / 2;
  const endpointX = (point, next, shape, oldX, width, isStart) => {
    const oldCenter = oldX + width / 2;
    const oldLeft = oldX;
    const oldRight = oldX + width;
    const newCenter = centerX(shape);
    const newLeft = shape.pos.x;
    const newRight = shape.pos.x + shape.width;
    const diagonal = isStart ? Math.abs(point.x - next.x) > 0.5 && Math.abs(point.y - next.y) > 0.5 : Math.abs(point.x - next.x) > 0.5 && Math.abs(point.y - next.y) > 0.5;
    if (diagonal) {
      if (Math.abs(point.x - oldCenter) <= 1) return newCenter;
      if (Math.abs(point.x - oldLeft) <= 1) return newLeft;
      if (Math.abs(point.x - oldRight) <= 1) return newRight;
      return point.x + (shape.pos.x - oldX);
    }
    const vertical = Math.abs(point.x - next.x) <= 0.5;
    if (vertical) return newCenter;
    if (isStart) return next.x > point.x ? newRight : newLeft;
    return point.x > next.x ? newLeft : newRight;
  };
  for (const c of conns) {
    const srcInfo = moved.get(c.src);
    const dstInfo = moved.get(c.dst);
    if ((!srcInfo && !dstInfo) || !Array.isArray(c.route) || c.route.length < 2) continue;
    const src = byId.get(c.src);
    const dst = byId.get(c.dst);
    if (!src || !dst || !src.pos || !dst.pos) continue;
    const pts = c.route.map((point) => ({ x: point.x, y: point.y }));
    const n = pts.length;
    const firstOldX = srcInfo ? srcInfo.oldX : src.pos.x;
    const firstWidth = srcInfo ? srcInfo.width : src.width;
    const lastOldX = dstInfo ? dstInfo.oldX : dst.pos.x;
    const lastWidth = dstInfo ? dstInfo.width : dst.width;
    const startX = endpointX(pts[0], pts[1], src, firstOldX, firstWidth, true);
    const endX = endpointX(pts[n - 1], pts[n - 2], dst, lastOldX, lastWidth, false);
    const leadingVertical = n > 2 && Math.abs(pts[0].x - pts[1].x) <= 0.5;
    const trailingVertical = n > 2 && Math.abs(pts[n - 1].x - pts[n - 2].x) <= 0.5;
    pts[0].x = startX;
    pts[n - 1].x = endX;
    if (leadingVertical) pts[1].x = startX;
    if (trailingVertical) pts[n - 2].x = endX;
    c.route = pts;
    delete c.isCurve;
  }
}

// Flowchart: the pass link from stage 1 to stage 2 runs right -> down -> left -> down so it leaves the stage-1
// decision from its right vertex, follows the stage's right margin, crosses the gap between the two stages and
// drops into the stage-2 entry card from above (tala otherwise wraps the link up and around the stage top).
// If stage 2's entry card has an outgoing route that exits through its top edge (tala does this when a stage-2
// back-loop offsets the entry card below the main row), a top entry would overlap that route; in that case
// enter through the entry card's left edge instead, running down stage 2's left margin to the card center.
function routeFlowchartStageLinks(diagram) {
  const shapes = diagram.shapes || [];
  const conns = diagram.connections || [];
  const flow = shapes.find((shape) => (shape.classes || []).includes('stage_grid') && shape.id);
  if (!flow || !flow.pos || !flow.width) return;
  const directChildren = (id) => shapes.filter((shape) => {
    if (!shape.id || !shape.id.startsWith(`${id}.`)) return false;
    return !shape.id.slice(id.length + 1).includes('.');
  });
  const stages = directChildren(flow.id)
    .filter((shape) => shape.pos && shape.width && shape.height)
    .sort((a, b) => a.pos.y - b.pos.y);
  if (stages.length < 2) return;
  const [p1, p2] = stages;
  const inStage = (id, stage) => typeof id === 'string' && id.startsWith(`${stage.id}.`);
  const byId = new Map(shapes.map((shape) => [shape.id, shape]));
  for (const c of conns) {
    if (!inStage(c.src, p1) || !inStage(c.dst, p2)) continue;
    const src = byId.get(c.src);
    const dst = byId.get(c.dst);
    if (!src?.pos || !src.width || !src.height || !dst?.pos || !dst.width || !dst.height) continue;
    const start = { x: src.pos.x + src.width, y: Math.round(src.pos.y + src.height / 2) };
    const corridorX = Math.round(p1.pos.x + p1.width - 36);
    const laneY = Math.round((p1.pos.y + p1.height + p2.pos.y) / 2);
    const entryHasTopOutgoing = conns.some((other) => {
      if (other === c || other.src !== c.dst || !Array.isArray(other.route) || other.route.length < 2) return false;
      const first = other.route[0];
      const second = other.route[1];
      return Math.abs(first.y - dst.pos.y) <= 2 && second.y < first.y - 1;
    });
    if (entryHasTopOutgoing) {
      const marginX = Math.round(Math.max(p2.pos.x + 16, dst.pos.x - 28));
      const entryY = Math.round(dst.pos.y + dst.height / 2);
      c.route = [
        start,
        { x: corridorX, y: start.y },
        { x: corridorX, y: laneY },
        { x: marginX, y: laneY },
        { x: marginX, y: entryY },
        { x: dst.pos.x, y: entryY },
      ];
    } else {
      const endX = Math.round(dst.pos.x + dst.width / 2);
      const endY = Math.round(dst.pos.y);
      c.route = [
        start,
        { x: corridorX, y: start.y },
        { x: corridorX, y: laneY },
        { x: endX, y: laneY },
        { x: endX, y: endY },
      ];
    }
    delete c.isCurve;
  }
  // Later consecutive stage links are left as tala routes unless they cross another inter-stage link (for example
  // a stage-2 back-loop can make tala wrap the stage-2 → stage-3 route over the gap above stage 2 and across
  // the stage-1 → stage-2 corridor). In that case reroute the link orthogonally: leave the source top edge,
  // take a shelf above the source row to the stage's right margin, drop to the gap before the next stage, run
  // left along that gap, then enter the target top edge.
  const stageIndexOf = (id) => stages.findIndex((stage) => inStage(id, stage));
  const links = conns.filter((c) => {
    if (!Array.isArray(c.route) || c.route.length < 2) return false;
    const si = stageIndexOf(c.src);
    return si >= 0 && stageIndexOf(c.dst) === si + 1;
  });
  const EPS = 0.5;
  const cross = (a, b, p) => (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
  const onSegment = (a, b, p) => p.x >= Math.min(a.x, b.x) - EPS && p.x <= Math.max(a.x, b.x) + EPS
    && p.y >= Math.min(a.y, b.y) - EPS && p.y <= Math.max(a.y, b.y) + EPS;
  const segmentsIntersect = (a, b, c, d) => {
    const d1 = cross(a, b, c);
    const d2 = cross(a, b, d);
    const d3 = cross(c, d, a);
    const d4 = cross(c, d, b);
    if (((d1 > EPS && d2 < -EPS) || (d1 < -EPS && d2 > EPS))
      && ((d3 > EPS && d4 < -EPS) || (d3 < -EPS && d4 > EPS))) return true;
    if (Math.abs(d1) <= EPS && onSegment(a, b, c)) return true;
    if (Math.abs(d2) <= EPS && onSegment(a, b, d)) return true;
    if (Math.abs(d3) <= EPS && onSegment(c, d, a)) return true;
    if (Math.abs(d4) <= EPS && onSegment(c, d, b)) return true;
    return false;
  };
  const routesIntersect = (ra, rb) => {
    for (let i = 1; i < ra.length; i += 1) {
      for (let j = 1; j < rb.length; j += 1) {
        if (segmentsIntersect(ra[i - 1], ra[i], rb[j - 1], rb[j])) return true;
      }
    }
    return false;
  };
  for (const c of links) {
    const si = stageIndexOf(c.src);
    if (si === 0) continue;
    if (!links.some((other) => other !== c && routesIntersect(c.route, other.route))) continue;
    const src = byId.get(c.src);
    const dst = byId.get(c.dst);
    if (!src?.pos || !src.width || !src.height || !dst?.pos || !dst.width || !dst.height) continue;
    const stage = stages[si];
    const next = stages[si + 1];
    const startX = Math.round(src.pos.x + src.width / 2);
    const startY = Math.round(src.pos.y);
    const shelfY = Math.round(Math.max(stage.pos.y + 24, src.pos.y - 20));
    const corridorX = Math.round(stage.pos.x + stage.width - 20);
    const laneY = Math.round((stage.pos.y + stage.height + next.pos.y) / 2);
    const endX = Math.round(dst.pos.x + dst.width / 2);
    const endY = Math.round(dst.pos.y);
    c.route = [
      { x: startX, y: startY },
      { x: startX, y: shelfY },
      { x: corridorX, y: shelfY },
      { x: corridorX, y: laneY },
      { x: endX, y: laneY },
      { x: endX, y: endY },
    ];
    delete c.isCurve;
  }
}

// Swimlane connection labels default to the path midpoint, which for a vertical line in the left column often
// lands on the next lane's top-left name. Try several fractional positions along the path and take the first
// that overlaps no lane name, card or already placed label (D2's UNLOCKED_MIDDLE + labelPercentage); if all
// conflict, take the one with the smallest overlap area.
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

// Left-to-right tree: space siblings under the same parent evenly, keeping the group's top/bottom bounds and center.
// With an even number of children D2 dagre places the parent in the middle gap and stretches that gap;
// this normalizes all gaps in the group to their average.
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
    // D2 rendering requires integer node coordinates; flooring keeps every gap equal without exceeding the original bounds.
    const gap = Math.floor((bottom - top - totalHeight) / (kids.length - 1));
    if (!Number.isFinite(gap) || gap < 0) continue;
    let y = top;
    for (const kid of kids) {
      kid.pos.y = y;
      y += kid.height + gap;
    }
  }
}

// When a horizontally spread canvas is too tall (node bounding box height > 2x width), compact the vertical gaps
// between nodes down to MIN_TALL_GAP while cards, font sizes and x coordinates stay unchanged; connection routes
// shift with the same piecewise mapping so arrows stay on node edges.
// Applies only to canvases with left-to-right columns and rightward connections (such as mind maps); tall
// flowcharts / org charts are not compacted, nor are containers, tables or sequence diagrams.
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

// Static diagram: turn off connection flow and icon transfer after compiling so the SVG has no CSS keyframes or SMIL.
// Remove iconShape too, or D2 leaves an isolated static icon in the middle of the connection.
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

// In-diagram title block: unconnected top-level markdown text above all content (the title / header near: top-center in templates).
function titleShapes(diagram) {
  const shapes = diagram.shapes || [];
  const linked = new Set((diagram.connections || []).flatMap((c) => [c.src, c.dst]));
  const candidates = shapes.filter((s) => s.level === 1 && s.language === 'markdown' && s.pos && !linked.has(s.id));
  const rest = shapes.filter((s) => s.pos && !candidates.includes(s));
  if (!candidates.length || !rest.length) return [];
  const contentTop = Math.min(...rest.map((s) => s.pos.y));
  return candidates.filter((s) => s.pos.y + s.height <= contentTop);
}

// D2's native markdown keeps every line at x=0 even with near: top-center, so the H1 sits flush left under the
// wider subtitle. Center each text line inside the title markdown block (identical width) so the title is truly
// centered on the canvas; applies to static, dark, Sketch and animated SVGs alike.
function centerTitleBlock(svg, titleClasses) {
  if (!titleClasses?.length) return svg;
  let out = svg;
  for (const cls of titleClasses) {
    const escaped = cls.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`(<g class="${escaped}"[^>]*>[\\s\\S]*?<svg\\b[^>]*\\bwidth="([0-9.]+)"[^>]*>[\\s\\S]*?<g class="md md-native">)([\\s\\S]*?)(<\\/g>\\s*<\\/svg>)`);
    out = out.replace(re, (match, open, width, body, close) => {
      const cx = (Number(width) / 2).toFixed(1).replace(/\.0$/, '');
      const centered = body.replace(/<text\b([^>]*)>/g, (tag, attrs) => {
        const rest = attrs.replace(/\s(?:x|text-anchor)="[^"]*"/g, '');
        return `<text x="${cx}" text-anchor="middle"${rest}>`;
      });
      return open + centered + close;
    });
  }
  return out;
}

// The page can hide the in-diagram title and trim its whitespace: render once without the title block and take
// D2's own new viewBox; the difference from the original viewBox is the crop (no hand-rolled bounding box math).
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

// Tag the canvas background rect with data-canvas="1" so the page can find it when switching canvas backgrounds.
// Only rects close to the full canvas size count, so tables and nodes are not touched.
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

// D2's animated SVGs embed `@media (prefers-reduced-motion: reduce)` rules that remove the connection flow animation
// and force the board groups paused. The static diagram is the reduced-motion default; Animated mode is an explicit
// user choice (and the exported animated SVG / GIF are explicit exports), so drop those rules: otherwise systems with
// animations disabled (Windows animation effects off, remote desktop, accessibility settings) get a dead Animated mode.
function stripReducedMotion(svg) {
  let out = svg;
  for (;;) {
    const match = /@media[^{]*prefers-reduced-motion\s*:\s*reduce[^{]*\{/.exec(out);
    if (!match) break;
    let depth = 0;
    let end = -1;
    for (let i = match.index + match[0].length - 1; i < out.length; i += 1) {
      if (out[i] === '{') depth += 1;
      else if (out[i] === '}') {
        depth -= 1;
        if (depth === 0) { end = i; break; }
      }
    }
    if (end < 0) break;
    out = out.slice(0, match.index) + out.slice(end + 1);
  }
  return out;
}

// Recolor ER diagrams (sql-table) to the reference look: native D2 sql-table treats fill as header/border and
// stroke as table body, so light fills with colored strokes produce saturated bodies. Rewrite after rendering:
// white rounded table body + light header + 2px colored stroke + light grey divider lines + dark text.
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
    // Table body frame: white fill, 2px colored stroke, 8px radius
    body = body.replace(
      /<rect x="([^"]+)" y="([^"]+)" width="([^"]+)" height="([^"]+)" stroke="[^"]*" fill="[^"]*" class="shape" style="stroke-width:2;"\/>/g,
      (_, x, y, width, height) => `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="8" fill="#FFFFFF" stroke="${palette.border}" class="shape" style="stroke-width:2;"/>`,
    );
    // Table header: light fill, top corners rounded only (inset 1px so it does not cover the stroke)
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
    // Row divider lines: light grey 1px, inset 1px on both sides
    body = body.replace(
      /<line x1="([^"]+)" x2="([^"]+)" y1="([^"]+)" y2="([^"]+)" stroke="[^"]*" style="stroke-width:2"\/>/g,
      (_, x1, x2, y1, y2) => `<line x1="${Number(x1) + 1}" x2="${Number(x2) - 1}" y1="${y1}" y2="${y2}" stroke="#E2E8F0" style="stroke-width:1"/>`,
    );
    // Table text is uniformly dark: header title, field names, field types, PK/FK markers
    body = body.replace(
      /<text ([^>]*?)fill="[^"]*" class="text" style="([^"]*)">/g,
      '<text $1fill="#000000" class="text" style="$2">',
    );
    body = body.replace(/<text ([^>]*?)class="text fill-(?:B2|N2|AA2)"/g, '<text $1class="text" fill="#000000"');
    return `<g class="${cls}">${shapeOpen}${body}${close}`;
  });
  // Connection labels: dark slate text (the reference label color); masks are still generated by D2
  return out.replace(/class="text fill-N2"/g, 'class="text" fill="#475569"');
}

let D2;
try {
  D2 = loadD2();
} catch (error) {
  console.error(`Cannot load @d2lang/d2: run "npm install" in ${skillRoot} or set D2_NODE_MODULES`);
  console.error(error.message);
  process.exit(1);
}
const d2 = new D2();
let exitCode = 0;
try {
  const report = await d2.validate(source);
  for (const d of report.diagnostics || []) {
    console.log(`[${d.severity}] ${d.file}:${d.line}:${d.column} ${d.message}`);
  }
  if (!report.valid) throw new Error('D2 source validation failed; fix the errors above first');

  // Transition frames only exist when animate-duration is passed at compile time; the page can switch to
  // animated mode, so always pass it. Without --layout, D2 honors vars.d2-config.layout-engine; when the .d2
  // declares none, D2's default is dagre, so recompile with the skill default (elk).
  const compileBase = { target: '*', animateInterval: interval, animateDuration: duration };
  let root;
  let layout;
  if (flags.layout) {
    layout = flags.layout;
    root = await d2.compile(source, { ...compileBase, layout });
  } else {
    root = await d2.compile(source, compileBase);
    const declaredLayout = root.diagram.config?.layoutEngine;
    layout = ['elk', 'dagre', 'tala'].includes(declaredLayout) ? declaredLayout : 'elk';
    if (declaredLayout !== layout) root = await d2.compile(source, { ...compileBase, layout });
  }
  const { diagram, renderOptions } = root;
  // Without --pad, use vars.d2-config.pad (e.g. the swimlane template uses 24), else 40.
  const declaredPadValue = diagram.config?.pad;
  const declaredPad = typeof declaredPadValue === 'number' && Number.isFinite(declaredPadValue) && declaredPadValue >= 0
    ? declaredPadValue
    : undefined;
  const pad = cliPad ?? declaredPad ?? 40;
  const stray = strayCommentNodes(diagram);
  if (stray.length) {
    throw new Error(`Found ${stray.length} shapes starting with //: D2 comments use # only, // becomes a stray node (example: ${stray[0]}). Change those lines to # comments or remove them and rerun`);
  }
  alignLeftToRightLevels(diagram);
  compactTallDiagram(diagram);
  equalizeSiblingGaps(diagram);
  rebuildLeftToRightRoutes(diagram);
  alignLayeredRows(diagram);
  routeSwimlaneOrthogonal(diagram);
  centerFlowchartGridCards(diagram);
  alignFlowchartColumns(diagram);
  routeFlowchartStageLinks(diagram);
  const crowded = crowdedLabels(diagram);
  const boards = collectBoards(diagram, [], 'root', []);
  if (boards.length !== 1) {
    const extra = boards.slice(1).map((b) => b.path).join(', ');
    throw new Error(`This skill produces one diagram per run, but found ${boards.length} boards (${extra}). Remove the layers / scenarios / steps declarations and keep only root.`);
  }
  // Containers (shapes with children) are flat sibling groups in the SVG just like nodes and cannot be told
  // apart with CSS; group classes are base64 of the shape ID, so list container group classes and give
  // containers a lighter border when the border style changes.
  const shapeIds = (diagram.shapes || []).map((shape) => shape.id).filter(Boolean);
  const shapesById = new Map((diagram.shapes || []).filter((shape) => shape.id).map((shape) => [shape.id, shape]));
  const containers = shapeIds
    .filter((id) => shapeIds.some((other) => other.startsWith(`${id}.`)))
    .filter((id) => !((shapesById.get(id)?.classes || []).includes('flow_wrap')))
    .map((id) => Buffer.from(id).toString('base64'));
  const captions = diagram.config?.data || {};
  const title = String(diagram.config?.title || path.basename(inputPath, path.extname(inputPath)));
  const description = String(diagram.config?.description || '');

  let titleBlock = null;
  for (const [index, board] of boards.entries()) {
    const cap = parseCaption(captions[board.path === '' ? 'root' : board.path]);
    board.name = cap.name || board.rawName || (board.path === '' ? 'Overview' : board.path);
    board.caption = cap.caption;
    board.slug = slug(board.path, index);

    const compiled = await d2.compile(source, { layout, target: board.path });
    alignLeftToRightLevels(compiled.diagram);
    compactTallDiagram(compiled.diagram);
    equalizeSiblingGaps(compiled.diagram);
    rebuildLeftToRightRoutes(compiled.diagram);
    alignLayeredRows(compiled.diagram);
    routeSwimlaneOrthogonal(compiled.diagram);
    centerFlowchartGridCards(compiled.diagram);
    alignFlowchartColumns(compiled.diagram);
    routeFlowchartStageLinks(compiled.diagram);
    // Exported SVG / PNG are always static; animation exists only when the page switches to animated mode and in the animated SVG.
    const still = freeze(compiled.diagram);
    const titleClasses = titleShapes(still).map((shape) => Buffer.from(shape.id).toString('base64'));
    const polish = (svg) => centerTitleBlock(styleErTables(tagCanvas(svg)), titleClasses);
    const base = {
      ...compiled.renderOptions,
      scale: 1,
      pad,
      animateInterval: 0,
      animateProgress: false,
      noXMLTag: true,
      salt: `s${index}`,
    };
    board.light = polish(await d2.render(still, { ...base, themeID: theme, darkThemeID: null }));
    board.dark = polish(await d2.render(still, { ...base, themeID: darkTheme, darkThemeID: null }));
    // The static diagram is embedded directly: both light and dark themes are included and follow the system theme.
    board.page = polish(await d2.render(still, { ...base, themeID: theme, darkThemeID: darkTheme }));
    // Sketch rendering only changes stroke and fill style; layout and canvas size stay the same. The page uses these copies when switched to Sketch.
    board.sketchLight = polish(await d2.render(still, { ...base, themeID: theme, darkThemeID: null, sketch: true }));
    board.sketchDark = polish(await d2.render(still, { ...base, themeID: darkTheme, darkThemeID: null, sketch: true }));
    board.sketchPage = polish(await d2.render(still, { ...base, themeID: theme, darkThemeID: darkTheme, sketch: true }));
    const size = board.light.match(/<svg[^>]*\swidth="(\d+)"\sheight="(\d+)"/);
    board.width = size ? Number(size[1]) : 0;
    board.height = size ? Number(size[2]) : 0;
    if (index === 0) titleBlock = await measureTitleBlock(still, (diagramOf) => d2.render(diagramOf, { ...base, themeID: theme, darkThemeID: null }));

    if (board.shapes > maxShapesPerBoard) {
      console.log(`[warning] ${board.path || 'root'} has ${board.shapes} shapes, above the recommended limit of ${maxShapesPerBoard}; simplify the diagram or pick a narrower perspective`);
    }
    const external = [...board.light.matchAll(/(?:xlink:)?href="([^"]+)"/g)]
      .map((match) => match[1])
      .filter((value) => !value.startsWith('data:') && !value.startsWith('#'));
    if (external.length) {
      console.log(`[warning] ${board.path || 'root'} references non-embedded resources; the offline page will miss them and PNG export may fail: ${[...new Set(external)].join(', ')}`);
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
    // A single board has no board switching, so D2's timeline progress line is visual noise; turn it off.
    animateProgress: boards.length > 1,
  };
  const animatedTitleClasses = titleShapes(freeze(diagram)).map((shape) => Buffer.from(shape.id).toString('base64'));
  const polishAnimated = (svg) => stripReducedMotion(centerTitleBlock(styleErTables(tagCanvas(svg)), animatedTitleClasses));
  const animatedSvg = polishAnimated(await d2.render(diagram, { ...animatedBase, noXMLTag: true }));
  const animatedFile = polishAnimated(await d2.render(diagram, { ...animatedBase, noXMLTag: false }));
  const sketchAnimatedBase = { ...animatedBase, sketch: true };
  const sketchAnimatedSvg = stripReducedMotion(styleErTables(tagCanvas(await d2.render(diagram, { ...sketchAnimatedBase, noXMLTag: true }))));
  const sketchAnimatedFile = stripReducedMotion(styleErTables(tagCanvas(await d2.render(diagram, { ...sketchAnimatedBase, noXMLTag: false }))));
  const staticSvg = boards[0].page;
  const sketchStaticSvg = boards[0].sketchPage;

  const canvasOf = (svg) => (svg.match(/<svg[^>]*viewBox="0 0 (\d+) (\d+)"/) || []).slice(1).map(Number);
  const staticCanvas = canvasOf(staticSvg);
  const animatedCanvas = canvasOf(animatedSvg);
  const sketchStaticCanvas = canvasOf(sketchStaticSvg);
  const sketchAnimatedCanvas = canvasOf(sketchAnimatedSvg);
  if ([staticCanvas, animatedCanvas, sketchStaticCanvas, sketchAnimatedCanvas].some((box) => box.length !== 2)) {
    throw new Error('Could not read the canvas size');
  }
  const canvas = animatedMode ? animatedCanvas : staticCanvas;

  // D2 puts all boards in the top-left corner of one shared canvas. The page centers each board;
  // boards connected by transition frames must share the same offset or the content jumps during transitions.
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

  // Diagram language: explicit `--lang` / vars.d2-config.data.lang wins, otherwise detect from the diagram text.
  // It is applied to the diagram frame and exported SVGs (so Han characters use the right regional glyph forms)
  // while the page chrome defaults to `<html lang="en">` and offers a four-language UI switcher.
  const declaredLangValue = diagram.config?.data?.lang;
  const declaredLang = declaredLangValue == null ? '' : String(declaredLangValue).trim();
  const requestedLang = String(typeof flags.lang === 'string' ? flags.lang : declaredLang).trim();
  if (requestedLang && !/^[A-Za-z]{2,8}(?:-[A-Za-z0-9]{1,8})*$/.test(requestedLang)) {
    throw new Error(`Invalid lang code "${requestedLang}": use a BCP 47-style tag such as en, zh-CN, zh-TW, ja, ko or fr`);
  }
  const explicitLang = requestedLang || null;
  const diagramLang = explicitLang || detectLanguage(diagramText(diagram, title, description));
  // ISO 8601 UTC timestamp; the page template formats it per UI language.
  const generatedAt = new Date().toISOString();

  const payload = {
    mode: animatedMode ? 'animated' : 'static',
    lang: diagramLang,
    title,
    description,
    fileName: path.basename(outputPath, path.extname(outputPath)),
    generatedAt,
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
    // In-diagram title block classes and viewBox delta when hidden; null when there is no title block, and the page hides the toggle.
    titleBlock,
    staticSvg,
    animated: animatedSvg,
    animatedFile,
    // Used by the "D2 source" panel at the bottom of the page: read-only display + one-click copy; not rendered.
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
  if (!template.includes('__PAYLOAD__') || !template.includes('__TITLE__') || !template.includes('__FAVICON__')) throw new Error('Template is missing the __TITLE__ / __FAVICON__ / __PAYLOAD__ placeholders');
  // Single-pass replacement: a replacement value containing another placeholder (e.g. a title of "__PAYLOAD__") is kept verbatim.
  const placeholderValues = {
    TITLE: title.replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch])),
    FAVICON: faviconDataUri,
    PAYLOAD: json,
  };
  const html = template.replace(/__(TITLE|FAVICON|PAYLOAD)__/g, (match, key) => placeholderValues[key]);

  mkdirSync(path.dirname(outputPath), { recursive: true });
  writeFileSync(outputPath, html);

  const pageBytes = Buffer.byteLength(html);
  const kb = (n) => `${(n / 1024).toFixed(1)} KB`;
  console.log(`Generated ${outputPath}`);
  console.log(`  Title: ${title}`);
  console.log(`  Language: ${diagramLang}${explicitLang ? ' (explicit)' : ' (detected)'} — applied to the diagram frame and exported SVGs; page UI defaults to English and can switch among en / zh-CN / ja / ko`);
  console.log(`  Mode: opens ${animatedMode ? 'animated by default (--animated)' : 'static by default'}; the page can switch static / animated, SVG / Sketch and canvas background`);
  console.log(`  Boards: ${boards.length}, layout ${layout}, D2 ${d2Version}`);
  if (titleBlock) console.log(`  In-diagram title: hide it with the toolbar "Title" button (hidden canvas ${staticCanvas[0] + titleBlock.dw}x${staticCanvas[1] + titleBlock.dh})`);
  else console.log('  In-diagram title: none');
  for (const b of boards) {
    console.log(`    ${b.slug.padEnd(40)} ${b.width}x${b.height}  ${b.shapes} shapes / ${b.connections} connections  ${b.name}`);
  }
  console.log(`  Canvas: static ${staticCanvas[0]}x${staticCanvas[1]}, animated ${animatedCanvas[0]}x${animatedCanvas[1]} (SVG / Sketch same size)`);
  console.log(`  Animation: ${frameCount} frames (${tweenFrames} transition frames), interval ${interval}ms, transition ${duration}ms, timeline ${(boards.length * interval) / 1000}s`);
  console.log(`  Frames per slot: ${framesPerSlot.join(' / ')}`);
  console.log(`  Page: ${kb(pageBytes)}`);
  const zoom = fillZoom(canvas[0]);
  console.log(`  Readability: about ${Math.round(zoom * 100)}% at default fit width (measured at a 1440px-wide viewport)`);
  for (const issue of crowded.slice(0, 8)) {
    console.log(`[warning] Connection with label "${issue.label}" is only ${Math.round(issue.length)}px long but the label needs about ${Math.round(issue.need)}px: increase vertical-gap / horizontal-gap of the container between ${issue.src} -> ${issue.dst} (unlabeled connections can keep smaller gaps), or shorten the label`);
  }
  if (crowded.length > 8) console.log(`[warning] ${crowded.length - 8} more labeled connections are too short and need larger container gaps`);

  // A person node's head is an oval that stretches with its label: a wide label squashes the figure (font size and fixed width/height do not help).
  const widePersonNodes = [];
  for (const line of source.split(/\r?\n/)) {
    if (!/class:\s*actor\b|shape:\s*person\b/.test(line)) continue;
    if (/shape:\s*rectangle\b/.test(line)) continue; // node-level override to a capsule card
    const match = line.match(/^\s*[\w.-]+\s*:\s*(.+?)\s*\{/);
    if (!match || /[{}]/.test(match[1])) continue; // skip class definition lines in classes
    const label = match[1].trim().replace(/^["']|["']$/g, '');
    const width = Math.max(...label.split(/\\n/).map((part) => [...part].reduce(
      (sum, ch) => sum + (/[\u2E80-\u9FFF\uAC00-\uD7AF\u1100-\u11FF\u3130-\u318F\uFF00-\uFFEF]/.test(ch) ? 16 : 8), 0)));
    if (width > 56) widePersonNodes.push({ label: label.replace(/\\n/g, ' '), width });
  }
  for (const node of widePersonNodes.slice(0, 6)) {
    console.log(`[warning] Person node "${node.label}" has a label about ${node.width}px wide, which squashes the person shape: keep the label to about 3 CJK characters (about 7 Latin characters), or add shape: rectangle on the node to keep the actor colors as a capsule card`);
  }

  // Global cylinder label rules (all templates, including templates with their own classes): labels must sit
  // on the straight barrel, not on the top/bottom ellipses. Each ellipse takes a fixed ry=24, so the barrel is
  // height-48; D2 also shifts the text block down by about 13px. Measured minimums: 92 for one line, 112 for
  // two lines, +37 per extra line; omitting height lets D2 auto-size (about 118 / 129), which is safe.
  const sourceLines = source.split(/\r?\n/);
  const braceDelta = (text) => {
    let n = 0;
    for (const ch of text) { if (ch === '{') n++; else if (ch === '}') n--; }
    return n;
  };
  // Collect every shape: cylinder class in the classes block (single-line and multi-line classes such as data-pipeline's db_node) and record its default height.
  const cylinderClasses = new Map(); // class name -> height | null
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
        // Single-line class definition (e.g. store: {shape: cylinder; ...})
        const body = line.slice(line.indexOf('{') + 1);
        if (/\bshape:\s*cylinder\b/.test(body)) {
          const hm = body.match(/\bheight:\s*(\d+(?:\.\d+)?)/);
          cylinderClasses.set(name, hm ? Number(hm[1]) : null);
        }
      } else {
        // Multi-line class definition: collect the whole block down to the classes block's inner depth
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
    if (/\bshape:\s*(?!cylinder\b)/.test(body)) return; // node overrides the shape to something else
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
    if (height == null) return; // no height (nor on its class): D2 auto-sizes and text sits in the barrel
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
    // Single-line node: key: "label" {class: ...}
    const single = line.match(/^\s*[\w.-]+\s*:\s*(.+?)\s*\{([^}]*)\}/);
    if (single && !/[{}]/.test(single[1]) && !/\{\s*$/.test(line)) {
      inspectCylinderNode(single[1], single[2]);
      continue;
    }
    // Multi-line node: key: "label" { newline then class / height / style ... }
    if (!/\{\s*$/.test(line)) continue;
    const open = line.match(/^\s*[\w.-]+\s*:\s*(.+?)\s*\{\s*$/);
    if (!open || /[{}]/.test(open[1])) continue;
    const props = [];
    let d = braceDelta(line);
    let j = i + 1;
    while (j < sourceLines.length && d > 0) {
      const l = sourceLines[j];
      if (d === 1 && !/[{}]/.test(l)) props.push(l); // direct node properties only, excluding style and children
      d += braceDelta(l);
      j++;
    }
    inspectCylinderNode(open[1], props.join('\n'));
  }
  for (const node of shortCylinderNodes.slice(0, 6)) {
    console.log(`[warning] Cylinder node "${node.label}" has ${node.lineCount} line(s) of text but height only ${node.height}, so text overlaps the bottom ellipse: raise height to at least ${node.minHeight} (recommended ${node.recommended}), or remove height and let D2 auto-size`);
  }
  if (shortCylinderNodes.length > 6) console.log(`[warning] ${shortCylinderNodes.length - 6} more cylinder nodes are too short and also need a larger height`);

  // Sequence diagram participant headers are the lifeline column names: use the seq_* card classes
  // (templates/sequence.d2: same-spec rounded rectangle cards with 2px border, 8px radius, 13px regular text and
  // no shadow). Fill and font color alone distinguish participants and labels stay on one line; cylinders,
  // people or clouds have different heights and knock the header baselines out of line.
  if (/\bshape:\s*sequence[-_]diagram\b/.test(source)) {
    const badSeqHeaders = [];
    for (const line of source.split(/\r?\n/)) {
      if (!line || /^\s/.test(line) || /^\s*#/.test(line)) continue; // top-level declarations only
      if (/->|<->|<-|--/.test(line)) continue; // skip message lines
      if (/^(vars|classes|style|shape|direction|grid|layers|scenarios|title|header)\b/.test(line)) continue;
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
        ? 'header does not use the shared card style: use a seq_* card class such as class: seq_caller / seq_purple (same-spec rounded rectangle: 2px border, 8px radius, 13px regular text, no shadow)'
        : 'header label wraps to multiple lines: use a single-line label';
      console.log(`[warning] Sequence participant "${node.label}": ${reason}`);
    }
    if (badSeqHeaders.length > 6) console.log(`[warning] ${badSeqHeaders.length - 6} more sequence participant headers do not follow the shared card rule`);

    // The newer sequence syntax enlarges connection labels to 18px by default (larger than the 16px headers) and
    // has no per-connection styling; seq_req / seq_res / seq_self / seq_async bring labels back to 13px and give
    // each message kind its color, dash and (for seq_async) flow animation. Messages may live inside edge-group phases.
    const rawSeqMessages = [];
    for (const line of source.split(/\r?\n/)) {
      if (!line || /^\s*#/.test(line)) continue;
      if (!/->|<->|<-|--/.test(line)) continue;
      const match = line.match(/^\s*(?:[\w.-]+\s*(?:->|<->|<-|--)\s*[\w.-]+\s*:\s*)(.+)$/);
      if (!match) continue;
      const body = match[1];
      const attrs = (body.match(/\{([^}]*)\}\s*$/) || [])[1] || '';
      if (!/\bclass:\s*(?:seq_req|seq_res|seq_self|seq_async)\b/.test(attrs) && !/\bclass:\s*\[[^\]]*\bseq_(?:req|res|self|async)\b[^\]]*\]/.test(attrs)) {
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
      console.log(`[warning] Sequence message "${label}" does not use a seq_* message class: add class: seq_req (indigo solid), seq_res (teal dashed return), seq_self (orange self-call) or seq_async (indigo dashed async); these keep 13px labels and the template colors`);
    }
    if (rawSeqMessages.length > 6) console.log(`[warning] ${rawSeqMessages.length - 6} more sequence messages do not use a seq_* message class`);
  }
  if (zoom < minReadableZoom) {
    console.log(`[warning] Canvas ${canvas[0]}x${canvas[1]} becomes hard to read at fit width: shorten the main path (merge synchronous steps, drop relay nodes, move connection-label explanations into nodes), or use direction: down when the main path still has >= 6 segments; see "Readability tuning" in references/templates.md`);
  }
  if (pageBytes > maxPageBytes) {
    console.log('[warning] Page exceeds 4 MB; transition frames and embedded SVG / Sketch copies take the space. Reduce --duration or the boards that trigger transitions');
  }
} catch (error) {
  console.error(`Build failed: ${error.message}`);
  exitCode = 1;
} finally {
  await d2.dispose();
}
process.exit(exitCode);
