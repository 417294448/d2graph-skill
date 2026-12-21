#!/usr/bin/env node
// Regenerates the README sample images from the sample sources (templates/*.d2 and examples/samples/*.d2).
// For every sample it builds the page, exports the board PNG at @2x on the default canvas and on the Night canvas
// (prefers-color-scheme: dark), then writes:
//   docs/samples/<id>.png             full preview downscaled to a 1200 px box (the click-through target)
//   docs/samples/cards/<id>.png       README card: 16:10 crop of the most striking region (the hero keeps the whole diagram)
//   docs/samples/cards/<id>-dark.png  the same card on the Night canvas, for <picture> in dark mode
// Samples with dark: false skip the Night card: that palette leaves their connector label pills dark-on-dark.
// Usage: node scripts/samples.mjs [--only <id>[,<id>]] [--chrome <path>] [--help]
// Requires Node 22+ (built-in WebSocket and fetch) and a local Chrome / Edge / Chromium.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// crop = [x, y, zoom] in the 1200 px preview box: top-left corner and width of a 16:10 window (590 x 369 at zoom 1)
// on the most striking region of the diagram.
const SAMPLES = [
  // Curated hero (docs/samples/cicd.png + docs/samples/cards/cicd.png): the MLOps sketch export is checked in by hand,
  // so the script keeps it instead of regenerating the cicd sample.
  { id: 'cicd', custom: true },
  { id: 'layered', src: 'templates/layered.d2', crop: [2, 361, 2.0258] }, // whole platform: 01-05 bands, edges framed by the board
  { id: 'microservices', src: 'templates/microservices.d2', crop: [10, 128, 1.511], dark: false }, // 01 gateway tier + 02 core domain matrix
  { id: 'deployment', src: 'examples/samples/deployment.ko.d2', crop: [53, 477, 1.0793], dark: false }, // 03 Kubernetes cluster band, both AZs
  { id: 'data-pipeline', src: 'templates/data-pipeline.d2', crop: [350, 92, 0.8475], dark: false }, // 3 bus computing + 4 layered lakehouse with their gap labels
  { id: 'flowchart', src: 'examples/samples/flowchart.ja.d2', crop: [2, 82, 1.0847], dark: false }, // 01 application and budget check section, complete
  { id: 'swimlane', src: 'templates/swimlane.d2', crop: [254, 104, 1.2] }, // resolution cluster: close ticket, hotfix, postmortem and their notes
  { id: 'sequence', src: 'templates/sequence.d2', crop: [186, 70, 1.15] }, // participant pills + phase 2 steps
  { id: 'state-machine', src: 'templates/state-machine.d2', crop: [20, 420, 1] }, // paid -> shipped -> completed, refund loop
  { id: 'er', src: 'templates/er.d2', crop: [30, 0, 1.228] }, // order_items, orders and products with both N:1 links
  { id: 'mindmap', src: 'examples/samples/mindmap.zh-CN.d2', crop: [12, 379, 1.02] }, // dark center node + colored branches
  { id: 'org-chart', src: 'templates/org-chart.d2', crop: [250, 227, 0.74] }, // Product and Commercial Operations columns with their teams
  { id: 'timeline', src: 'templates/timeline.d2', crop: [16, 86, 1.04], dark: false }, // phase 1 + phase 2: done vs in-progress with both milestones
];

const PREVIEW_BOX = 1200;
const CROP_WIDTH = 590;
const CROP_ASPECT = 16 / 10;
const CARD_MAX_WIDTH = 1000;
const HERO_MAX_WIDTH = 1800;

const USAGE = 'Usage: node scripts/samples.mjs [--only <id>[,<id>]] [--chrome <path>] [--help]';
const VALUE_FLAGS = new Set(['only', 'chrome']);
const BOOLEAN_FLAGS = new Set(['help']);

function fail(message) {
  console.error(`Error: ${message}`);
  console.error(USAGE);
  process.exit(2);
}

function parseArgs(argv) {
  const flags = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '-' || !arg.startsWith('-')) fail(`Unexpected argument: ${arg}`);
    if (!arg.startsWith('--')) fail(`Unknown option: ${arg}`);
    const eq = arg.indexOf('=');
    const key = eq === -1 ? arg.slice(2) : arg.slice(2, eq);
    const inline = eq === -1 ? undefined : arg.slice(eq + 1);
    if (BOOLEAN_FLAGS.has(key)) {
      if (inline !== undefined) fail(`Option --${key} does not take a value`);
      flags[key] = true;
    } else if (VALUE_FLAGS.has(key)) {
      let value = inline;
      if (value === undefined) {
        value = argv[i + 1];
        if (value === undefined || value.startsWith('--')) fail(`Missing value for --${key}`);
        i += 1;
      }
      if (value === '') fail(`Missing value for --${key}`);
      flags[key] = value;
    } else {
      fail(`Unknown option: ${arg}`);
    }
  }
  return { flags };
}

function findChrome(explicit) {
  if (explicit && existsSync(explicit)) return explicit;
  const home = os.homedir();
  const candidates = [];
  if (process.platform === 'win32') {
    const local = process.env.LOCALAPPDATA || path.join(home, 'AppData', 'Local');
    const playwrightRoot = path.join(local, 'ms-playwright');
    if (existsSync(playwrightRoot)) {
      for (const dir of readdirSync(playwrightRoot)) {
        if (!dir.startsWith('chromium')) continue;
        for (const rel of [['chrome-headless-shell-win64', 'chrome-headless-shell.exe'], ['chrome-win', 'chrome.exe']]) {
          const exe = path.join(playwrightRoot, dir, ...rel);
          if (existsSync(exe)) candidates.push(exe);
        }
      }
    }
    for (const base of [process.env.PROGRAMFILES, process.env['PROGRAMFILES(X86)'], local]) {
      if (!base) continue;
      for (const rel of [['Google', 'Chrome', 'Application', 'chrome.exe'], ['Microsoft', 'Edge', 'Application', 'msedge.exe']]) {
        candidates.push(path.join(base, ...rel));
      }
    }
  } else if (process.platform === 'darwin') {
    candidates.push(
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
      '/Applications/Chromium.app/Contents/MacOS/Chromium',
    );
  } else {
    for (const exe of ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'microsoft-edge']) {
      for (const dir of (process.env.PATH || '').split(path.delimiter)) {
        if (dir) candidates.push(path.join(dir, exe));
      }
    }
  }
  return candidates.find((candidate) => existsSync(candidate)) || null;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const withTimeout = (promise, ms, label) => Promise.race([
  promise,
  new Promise((_, reject) => setTimeout(() => reject(new Error(`${label} timed out after ${ms} ms`)), ms)),
]);

// Runs inside the built page: clicks "PNG @2x", keeps the exported blob and cuts the preview and the card out of it.
const inPage = async ({ crop, hero, previewBox, cropWidth, cropAspect, cardMax, heroMax }) => {
  const captured = [];
  const createObjectURL = URL.createObjectURL.bind(URL);
  URL.createObjectURL = (blob) => { captured.push(blob); return createObjectURL(blob); };
  document.querySelector('[data-act="png2"]').click();
  const deadline = Date.now() + 60000;
  let png = null;
  while (Date.now() < deadline) {
    png = captured.filter((blob) => blob.type === 'image/png').pop() || null;
    if (png) break;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  if (!png) throw new Error(`PNG export did not finish: ${document.getElementById('hint')?.textContent || 'no hint'}`);
  const bitmap = await createImageBitmap(png);
  const toBase64 = (blob) => new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1]);
    reader.readAsDataURL(blob);
  });
  const cut = async (sx, sy, sw, sh, maxWidth) => {
    const scale = Math.min(1, maxWidth / sw);
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(sw * scale);
    canvas.height = Math.round(sh * scale);
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
    return toBase64(await new Promise((resolve) => canvas.toBlob(resolve, 'image/png')));
  };
  const full = (maxWidth) => cut(0, 0, bitmap.width, bitmap.height, maxWidth);
  const previewScale = Math.min(1, previewBox / Math.max(bitmap.width, bitmap.height));
  const preview = await full(Math.round(bitmap.width * previewScale));
  let card;
  if (hero) {
    card = await full(heroMax);
  } else {
    const [x, y, zoom] = crop;
    const k = 1 / previewScale; // export pixels per preview pixel
    const width = cropWidth * zoom * k;
    const height = width / cropAspect;
    card = await cut(Math.round(x * k), Math.round(y * k), Math.round(width), Math.round(height), cardMax);
  }
  return { width: bitmap.width, height: bitmap.height, preview, card };
};

const { flags } = parseArgs(process.argv.slice(2));
if (flags.help) {
  console.log(USAGE);
  process.exit(0);
}
const only = flags.only !== undefined ? new Set(flags.only.split(',').map((id) => id.trim()).filter(Boolean)) : null;
const samples = only ? SAMPLES.filter((sample) => only.has(sample.id)) : SAMPLES;
if (!samples.length) {
  console.error(`No sample matches --only; available: ${SAMPLES.map((sample) => sample.id).join(', ')}`);
  process.exit(2);
}
if (typeof WebSocket === 'undefined' || typeof fetch === 'undefined') {
  console.error(`Node 22 or newer is required (current: ${process.version})`);
  process.exit(2);
}
const explicitChrome = flags.chrome !== undefined ? path.resolve(flags.chrome) : process.env.CHROME_PATH;
if (flags.chrome !== undefined && !existsSync(explicitChrome)) fail(`Chrome not found: ${explicitChrome}`);
const chromePath = findChrome(explicitChrome);
if (!chromePath) {
  console.error('Chrome / Edge not found; pass --chrome <path> or set CHROME_PATH');
  process.exit(2);
}

const outDir = path.join(root, 'docs', 'samples');
const cardDir = path.join(outDir, 'cards');
mkdirSync(cardDir, { recursive: true });
const workDir = mkdtempSync(path.join(os.tmpdir(), 'd2-samples-'));
const port = 9300 + Math.floor(Math.random() * 500);
const child = spawn(chromePath, [
  '--headless', '--disable-gpu', '--no-sandbox', '--hide-scrollbars',
  `--remote-debugging-port=${port}`, `--user-data-dir=${path.join(workDir, 'profile')}`, 'about:blank',
], { stdio: 'ignore' });

let ws;
let exitCode = 0;
try {
  let target;
  for (let i = 0; i < 80 && !target; i += 1) {
    await sleep(150);
    try {
      const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      target = list.find((item) => item.type === 'page');
    } catch { /* not ready yet */ }
  }
  if (!target) throw new Error('Browser debugging port is not ready');

  ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  let nextId = 0;
  const pending = new Map();
  ws.onmessage = (event) => {
    const msg = JSON.parse(event.data);
    if (msg.id && pending.has(msg.id)) {
      pending.get(msg.id)(msg);
      pending.delete(msg.id);
    }
  };
  ws.onclose = () => {
    for (const resolve of pending.values()) resolve({ result: { exceptionDetails: { text: 'browser connection closed' } } });
    pending.clear();
  };
  const send = (method, params = {}) => new Promise((resolve) => {
    const id = ++nextId;
    pending.set(id, resolve);
    ws.send(JSON.stringify({ id, method, params }));
  });
  const evaluate = async (expression) => {
    const res = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (res.result?.exceptionDetails) {
      throw new Error(`Page script error: ${res.result.exceptionDetails.exception?.description || res.result.exceptionDetails.text}`);
    }
    return res.result?.result?.value;
  };

  await send('Page.enable');
  await send('Runtime.enable');

  const exportBoard = async (url, scheme, sample) => {
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: scheme }] });
    await send('Page.navigate', { url: scheme === 'dark' && sample.darkQuery ? `${url}${sample.darkQuery}` : url });
    const readyBy = Date.now() + 30000;
    for (;;) {
      if (Date.now() > readyBy) throw new Error(`${sample.id}: the page did not load`);
      try {
        const ready = await evaluate(`document.readyState === 'complete' && !!document.getElementById('payload') && !!document.querySelector('[data-act="png2"]')`);
        if (ready) break;
      } catch { /* execution context not ready yet */ }
      await sleep(100);
    }
    return evaluate(`(${inPage.toString()})(${JSON.stringify({
      crop: sample.crop || null,
      hero: Boolean(sample.hero),
      previewBox: PREVIEW_BOX,
      cropWidth: CROP_WIDTH,
      cropAspect: CROP_ASPECT,
      cardMax: CARD_MAX_WIDTH,
      heroMax: HERO_MAX_WIDTH,
    })})`);
  };

  for (const sample of samples) {
    if (sample.custom) {
      console.log(`${sample.id.padEnd(14)} curated hero kept (docs/samples/${sample.id}.png, docs/samples/cards/${sample.id}.png)`);
      continue;
    }
    const page = path.join(workDir, `${sample.id}.html`);
    const built = spawnSync(process.execPath, [path.join(root, 'scripts', 'build.mjs'), path.join(root, sample.src), page], { cwd: root, encoding: 'utf8' });
    if (built.status !== 0) throw new Error(`build failed for ${sample.id}:\n${built.stdout || ''}${built.stderr || ''}`);
    const url = pathToFileURL(page).href;
    const light = await withTimeout(exportBoard(url, 'light', sample), 120000, `${sample.id} (light)`);
    writeFileSync(path.join(outDir, `${sample.id}.png`), Buffer.from(light.preview, 'base64'));
    writeFileSync(path.join(cardDir, `${sample.id}.png`), Buffer.from(light.card, 'base64'));
    if (sample.dark === false) {
      rmSync(path.join(cardDir, `${sample.id}-dark.png`), { force: true });
      console.log(`${sample.id.padEnd(14)} board ${light.width}x${light.height}  preview ${Math.round(light.preview.length * 0.75 / 1024)} KB  card ${Math.round(light.card.length * 0.75 / 1024)} KB  dark skipped`);
      continue;
    }
    const dark = await withTimeout(exportBoard(url, 'dark', sample), 120000, `${sample.id} (dark)`);
    writeFileSync(path.join(cardDir, `${sample.id}-dark.png`), Buffer.from(dark.card, 'base64'));
    console.log(`${sample.id.padEnd(14)} board ${light.width}x${light.height}  preview ${Math.round(light.preview.length * 0.75 / 1024)} KB  card ${Math.round(light.card.length * 0.75 / 1024)} KB  card-dark ${Math.round(dark.card.length * 0.75 / 1024)} KB`);
  }
  console.log(`Wrote ${samples.length} sample(s) to ${path.relative(root, outDir)} and ${path.relative(root, cardDir)}`);
} catch (error) {
  console.error(`Sample export failed: ${error.message}`);
  exitCode = 1;
} finally {
  try { ws?.close(); } catch { /* ignore */ }
  if (process.platform === 'win32') {
    try { spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' }); } catch { /* ignore */ }
  } else {
    try { child.kill(); } catch { /* ignore */ }
  }
  try { rmSync(workDir, { recursive: true, force: true }); } catch { /* ignore */ }
}
process.exit(exitCode);
