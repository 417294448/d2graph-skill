#!/usr/bin/env node
// Headless-browser self-test: opens a built page, verifies per-board PNG exports and ZIP integrity,
// prints the measured default "fit width" zoom, and can write the images to disk.
// The page embeds both a static and an animated diagram; the self-test checks in order:
// in animated mode playback advances and pausing stops every animation (including SMIL icon transfer),
// and every animated-connection flow animation is running; switching back to static leaves no animations behind;
// each canvas background preset changes the fill;
// each border style sets the expected stroke width, dash pattern and shadow, exports follow the current
// style, and switching back to card restores the original; each line style sets the expected connection
// dash pattern, exports follow, and switching back to original restores it;
// GIF export produces GIF89a data with a loop extension; switching the SVG / Sketch renderer applies the
// sketch overlay and stays exportable; the diagram language is applied to the diagram frame and exports
// while the page chrome defaults to lang="en" and can switch UI language independently.
// Usage: node scripts/check.mjs <page.html> [--out <dir>] [--screenshot <png>] [--board <n>]
//                               [--chrome <path>] [--wait <ms>] [--anim]
// Requires Node 22+ (built-in WebSocket and fetch) and a local Chrome / Edge / Chromium.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync, statSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const USAGE = 'Usage: node scripts/check.mjs <page.html> [--out <dir>] [--screenshot <png>] [--board <n>] [--chrome <path>] [--wait <ms>] [--anim]';
const VALUE_FLAGS = new Set(['out', 'screenshot', 'board', 'chrome', 'wait']);
const BOOLEAN_FLAGS = new Set(['anim', 'help']);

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

const { positional, flags } = parseArgs(process.argv.slice(2));
if (flags.help) {
  console.log(USAGE);
  process.exit(0);
}
if (positional.length !== 1) {
  usageError(positional.length < 1 ? 'Expected <page.html>' : `Unexpected argument: ${positional[1]}`);
}
const pageArg = positional[0];
const pagePath = path.resolve(pageArg);
if (!existsSync(pagePath)) {
  console.error(`Page not found: ${pagePath}`);
  process.exit(2);
}
const outDir = flags.out !== undefined ? path.resolve(flags.out) : null;
const screenshotPath = flags.screenshot !== undefined ? path.resolve(flags.screenshot) : null;
const boardParam = flags.board !== undefined ? String(flags.board) : null;
let waitMs = 90000;
if (flags.wait !== undefined) {
  if (!/^\d+$/.test(flags.wait) || !Number.isSafeInteger(Number(flags.wait)) || Number(flags.wait) <= 0) {
    usageError(`--wait must be a positive integer (milliseconds) (got "${flags.wait}")`);
  }
  waitMs = Number(flags.wait);
}
const saveAnim = Boolean(flags.anim);
let explicitChrome = null;
if (flags.chrome !== undefined) {
  explicitChrome = path.resolve(flags.chrome);
  if (!existsSync(explicitChrome)) usageError(`Chrome not found: ${explicitChrome}`);
}

function findChrome() {
  const explicit = explicitChrome || process.env.CHROME_PATH || process.env.BROWSER_PATH;
  if (explicit && existsSync(explicit)) return explicit;
  const home = os.homedir();
  const candidates = [];
  if (process.platform === 'win32') {
    const local = process.env.LOCALAPPDATA || path.join(home, 'AppData', 'Local');
    const playwrightRoot = path.join(local, 'ms-playwright');
    if (existsSync(playwrightRoot)) {
      for (const dir of readdirSync(playwrightRoot)) {
        if (!dir.startsWith('chromium')) continue;
        for (const rel of [
          ['chrome-headless-shell-win64', 'chrome-headless-shell.exe'],
          ['chrome-win', 'chrome.exe'],
        ]) {
          const exe = path.join(playwrightRoot, dir, ...rel);
          if (existsSync(exe)) candidates.push(exe);
        }
      }
    }
    for (const base of [process.env['PROGRAMFILES'], process.env['PROGRAMFILES(X86)'], local]) {
      if (!base) continue;
      for (const rel of [
        ['Google', 'Chrome', 'Application', 'chrome.exe'],
        ['Microsoft', 'Edge', 'Application', 'msedge.exe'],
      ]) candidates.push(path.join(base, ...rel));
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
        if (dir && existsSync(path.join(dir, exe))) candidates.push(path.join(dir, exe));
      }
    }
  }
  return candidates.find((candidate) => existsSync(candidate)) || null;
}

function parseStoredZip(buffer) {
  const files = [];
  let offset = 0;
  const view = new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength);
  while (offset + 30 <= buffer.length && view.getUint32(offset, true) === 0x04034b50) {
    const size = view.getUint32(offset + 18, true);
    const nameLength = view.getUint16(offset + 26, true);
    const extraLength = view.getUint16(offset + 28, true);
    const name = buffer.subarray(offset + 30, offset + 30 + nameLength).toString('utf8');
    const start = offset + 30 + nameLength + extraLength;
    files.push({ name, data: buffer.subarray(start, start + size) });
    offset = start + size;
  }
  return files;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Bound every CDP round trip so a hung browser cannot block the self-test forever.
const CDP_TIMEOUT_MS = 60000;
const withTimeout = (promise, ms, label) => {
  let timer;
  return Promise.race([
    promise,
    new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms} ms`)), ms); }),
  ]).finally(() => clearTimeout(timer));
};

(async () => {
  if (typeof WebSocket === 'undefined' || typeof fetch === 'undefined') {
    throw new Error(`Node 22 or newer is required (current: ${process.version})`);
  }
  const chromePath = findChrome();
  if (!chromePath) throw new Error('Chrome / Edge not found; pass --chrome <path> or set CHROME_PATH');

  const port = 9300 + Math.floor(Math.random() * 500);
  const profileDir = path.join(os.tmpdir(), `d2-check-${process.pid}-${Date.now()}`);
  const child = spawn(chromePath, [
    '--headless', '--disable-gpu', '--no-sandbox', '--hide-scrollbars',
    `--remote-debugging-port=${port}`, `--user-data-dir=${profileDir}`, 'about:blank',
  ], { stdio: 'ignore' });

  let ws;
  let exitCode = 0;
  try {
    let target;
    for (let i = 0; i < 80 && !target; i += 1) {
      await sleep(150);
      try {
        const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
        target = list.find((t) => t.type === 'page');
      } catch { /* not ready yet */ }
    }
    if (!target) throw new Error('Browser debugging port is not ready');

    ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
    let nextId = 0;
    const pending = new Map();
    const logs = [];
    ws.onmessage = (event) => {
      const msg = JSON.parse(event.data);
      if (msg.id && pending.has(msg.id)) {
        pending.get(msg.id)(msg);
        pending.delete(msg.id);
      } else if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error') {
        logs.push(`${msg.params.entry.text} ${msg.params.entry.url || ''}`.trim());
      } else if (msg.method === 'Runtime.exceptionThrown') {
        const d = msg.params.exceptionDetails;
        logs.push(`exception: ${d.exception?.description || d.text}`);
      }
    };
    ws.onclose = () => {
      for (const resolve of pending.values()) resolve({ result: { exceptionDetails: { text: 'browser connection closed' } } });
      pending.clear();
    };
    const send = (method, params = {}, timeoutMs = CDP_TIMEOUT_MS) => {
      const id = ++nextId;
      const reply = new Promise((resolve) => { pending.set(id, resolve); });
      ws.send(JSON.stringify({ id, method, params }));
      return withTimeout(reply, timeoutMs, `CDP ${method}`);
    };
    const evaluate = async (expression) => {
      const res = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
      if (res.result?.exceptionDetails) {
        throw new Error(`Page script error: ${res.result.exceptionDetails.exception?.description || res.result.exceptionDetails.text}`);
      }
      return res.result?.result?.value;
    };

    await send('Page.enable');
    await send('Runtime.enable');
    await send('Log.enable');
    await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });

    const baseUrl = pathToFileURL(pagePath).href;
    const testUrl = `${baseUrl}?selftest=1`;
    await send('Page.navigate', { url: testUrl });

    let selftest = null;
    const deadline = Date.now() + waitMs;
    while (Date.now() < deadline) {
      await sleep(500);
      selftest = await evaluate(`document.getElementById('selftest')?.textContent || null`);
      if (selftest) break;
    }
    if (!selftest) throw new Error(`Timed out waiting for the self-test result (${waitMs}ms)`);
    if (selftest.startsWith('SELFTEST FAILED')) throw new Error(`Page self-test failed: ${selftest}`);

    // #selftest is written to the DOM before the per-board PNG / ZIP base64 dumps; wait for them all, or --out misses PNGs and the PNG ZIP.
    const problems = [];
    const boardTotal = await evaluate(`JSON.parse(document.getElementById('payload').textContent).boards.length`);
    const dumpsDeadline = Date.now() + 60000;
    let dumpsReady = false;
    while (Date.now() < dumpsDeadline) {
      dumpsReady = await evaluate(`(() => {
        const pngs = [...document.querySelectorAll('pre[id^="selftest-png-"]')];
        return pngs.length === ${boardTotal}
          && pngs.every((el) => el.textContent.length > 0)
          && (document.getElementById('selftest-zip-svg')?.textContent || '').length > 0
          && (document.getElementById('selftest-zip-png')?.textContent || '').length > 0;
      })()`);
      if (dumpsReady) break;
      await sleep(250);
    }
    if (!dumpsReady) problems.push('timed out waiting for the per-board PNG / ZIP export dumps (60s)');

    const state = await evaluate(`(() => {
      const payload = JSON.parse(document.getElementById('payload').textContent);
      const dumps = {};
      for (const pre of document.querySelectorAll('pre[id^="selftest-png-"]')) dumps[pre.id] = pre.textContent;
      const play = document.getElementById('play');
      const cur = document.querySelector('.tab[aria-current="true"]');
      return {
        slugs: payload.boards.map((b) => b.slug),
        animatedFile: payload.animatedFile,
        png: dumps,
        zipSvg: document.getElementById('selftest-zip-svg')?.textContent || '',
        zipPng: document.getElementById('selftest-zip-png')?.textContent || '',
        play: play?.textContent.replace(/\s+/g, ' ').trim(),
        tab: cur?.textContent,
        counter: document.getElementById('counter')?.textContent,
        zoom: document.getElementById('r-zoom')?.textContent || '',
        anims: document.getAnimations().length,
      };
    })()`);

    const initialMode = (selftest.match(/initial=(\w+)/) || [])[1] || 'unknown';
    if (!/ready=true/.test(selftest)) problems.push('animated-mode player is not ready (timeline animation count differs from board count)');
    const playMatch = selftest.match(/play:(\d+)->(\d+)@board(\d+)@playing(\w+)/);
    if (!playMatch) problems.push('missing playback-advance record');
    else if (Number(playMatch[2]) <= Number(playMatch[1])) problems.push(`playback did not advance (${playMatch[1]} -> ${playMatch[2]})`);
    const pauseMatch = selftest.match(/pause:(ok|fail)\(([^)]*)\)/);
    if (!pauseMatch) problems.push('missing pause check record');
    else if (pauseMatch[1] !== 'ok') problems.push(`animations still running after pause (${pauseMatch[2]})`);
    if (playMatch) {
      const flowMatch = selftest.match(/flow:(ok|fail|none)\(([^)]*)\)/);
      if (!flowMatch) problems.push('missing connection flow check record');
      else if (flowMatch[1] === 'fail') problems.push(`animated connection flow is not running in animated mode (${flowMatch[2]})`);
    }
    const staticMatch = selftest.match(/static:(ok|fail)\(([^)]*)\)/);
    if (!staticMatch) problems.push('missing static-mode check record');
    else if (staticMatch[1] !== 'ok') problems.push(`static mode still has animations (${staticMatch[2]})`);
    const langMatch = selftest.match(/lang:(ok|fail)\(([^)]*)\)/);
    if (!langMatch) problems.push('missing diagram language check record');
    else if (langMatch[1] !== 'ok') problems.push(`diagram language is not applied to the frame and exports (${langMatch[2]})`);
    const htmlLang = await evaluate(`document.documentElement.lang`);
    if (htmlLang !== 'en') problems.push(`page chrome language should default to English after self-test, got <html lang="${htmlLang}">`);
    const i18nMatch = selftest.match(/i18n:(ok|fail)\(([^)]*)\)/);
    if (!i18nMatch) problems.push('missing UI language switch check record');
    else if (i18nMatch[1] !== 'ok') problems.push(`UI language switch had no effect (${i18nMatch[2]})`);
    const bgMatch = selftest.match(/bg:\[([^\]]*)\]/);
    if (!bgMatch) problems.push('missing canvas background check record');
    else {
      const fills = bgMatch[1].split(/\s+/).filter(Boolean).map((item) => item.split(':')[1]);
      // The transparent preset uses fill none; pattern / gradient presets use url(#...); all are valid effective values.
      if (fills.length < 2) problems.push(`canvas background preset had no effect (${bgMatch[1]})`);
      else if (new Set(fills).size < 2) problems.push(`canvas background preset did not change the color (${bgMatch[1]})`);
    }
    const exportMatch = selftest.match(/export:(#[0-9A-Fa-f]{6}|none)/);
    if (!exportMatch || exportMatch[1] === 'none') problems.push('exported SVG did not follow the canvas background preset');
    const borderMatch = selftest.match(/border:(ok|fail)\(([^)]*)\)/);
    if (!borderMatch) problems.push('missing border style check record');
    else if (borderMatch[1] !== 'ok') problems.push(`border style switch or export had no effect (${borderMatch[2]})`);
    const uiMatch = selftest.match(/ui:(ok|fail)\(([^)]*)\)/);
    if (!uiMatch) problems.push('missing appearance / view popover and shortcut sheet check record');
    else if (uiMatch[1] !== 'ok') problems.push(`popover interaction had no effect (${uiMatch[2]})`);
    const lineMatch = selftest.match(/line:(ok|fail)\(([^)]*)\)/);
    if (!lineMatch) problems.push('missing line style check record');
    else if (lineMatch[1] !== 'ok') problems.push(`line style switch or export had no effect (${lineMatch[2]})`);
    const gifMatch = selftest.match(/gif:(ok|fail)\(([^)]*)\)/);
    if (!gifMatch) problems.push('missing GIF export check record');
    else if (gifMatch[1] !== 'ok') problems.push(`GIF export had no effect (${gifMatch[2]})`);
    const formatMatch = selftest.match(/formats:(ok|fail)\(([^)]*)\)/);
    if (!formatMatch) problems.push('missing WebP / JPG export check record');
    else if (formatMatch[1] !== 'ok') problems.push(`WebP / JPG export had no effect (${formatMatch[2]})`);
    const rendererMatch = selftest.match(/renderer:(ok|fail)\(([^)]*)\)/);
    if (!rendererMatch) problems.push('missing renderer check record');
    else if (rendererMatch[1] !== 'ok') problems.push(`SVG / Sketch renderer switch had no effect (${rendererMatch[2]})`);
    const sourceMatch = selftest.match(/source:(ok|fail|none)/);
    if (!sourceMatch) problems.push('missing D2 source panel check record');
    else if (sourceMatch[1] === 'fail') problems.push('D2 source panel content does not match the payload');
    const editMatch = selftest.match(/edit:(ok|fail)\(([^)]*)\)/);
    if (!editMatch) problems.push('missing text edit check record');
    else if (editMatch[1] !== 'ok') problems.push(`text edit did not propagate to page / export / source (${editMatch[2]})`);
    const brandMatch = selftest.match(/brand:(ok|fail)\(([^)]*)\)/);
    if (!brandMatch) problems.push('missing branding (logo / signature) check record');
    else if (brandMatch[1] !== 'ok') problems.push(`branding did not propagate to page / export (${brandMatch[2]})`);
    const titleMatch = selftest.match(/title:(ok|fail|none)(?:\(([^)]*)\))?/);
    if (!titleMatch) problems.push('missing in-diagram title check record');
    else if (titleMatch[1] === 'fail') problems.push(`in-diagram title hide / restore did not propagate to page / export (${titleMatch[2]})`);
    if (logs.length) problems.push(`page errors: ${logs.join(' | ')}`);

    // Verify every export dump arrived before writing or reporting counts.
    const pngDumps = state.slugs.map((slug, index) => ({ slug, b64: state.png[`selftest-png-${index}`] || '' }));
    const missingPngs = pngDumps.filter((item) => !item.b64);
    if (missingPngs.length) problems.push(`missing PNG export dump for ${missingPngs.length} of ${pngDumps.length} board(s): ${missingPngs.map((item) => item.slug).join(', ')}`);
    let svgZipFiles = [];
    if (state.zipSvg) {
      try {
        svgZipFiles = parseStoredZip(Buffer.from(state.zipSvg, 'base64'));
      } catch (error) {
        problems.push(`exported SVG ZIP could not be read: ${error.message}`);
      }
    }
    if (!svgZipFiles.length) problems.push('missing exported SVG ZIP dump');
    if (!state.zipPng || !state.slugs.length) problems.push('missing exported PNG ZIP dump');

    const written = [];
    if (outDir) {
      mkdirSync(outDir, { recursive: true });
      for (const { slug, b64 } of pngDumps) {
        if (!b64) continue;
        const file = path.join(outDir, `${slug}.png`);
        writeFileSync(file, Buffer.from(b64, 'base64'));
        written.push(file);
      }
      for (const file of svgZipFiles) {
        const target = path.join(outDir, file.name);
        writeFileSync(target, file.data);
        written.push(target);
      }
      if (state.zipPng && state.slugs.length) {
        const target = path.join(outDir, 'all-boards@2x.zip');
        writeFileSync(target, Buffer.from(state.zipPng, 'base64'));
        written.push(target);
      }
      if (saveAnim && state.animatedFile) {
        const name = pagePath.split(path.sep).pop().replace(/\.html?$/i, '');
        const target = path.join(outDir, `${name}-animated.svg`);
        writeFileSync(target, state.animatedFile);
        written.push(target);
      }
      const expectedFiles = pngDumps.length + svgZipFiles.length + (state.zipPng && state.slugs.length ? 1 : 0) + (saveAnim && state.animatedFile ? 1 : 0);
      const allWritten = written.length === expectedFiles && written.every((file) => existsSync(file) && statSync(file).size > 0);
      if (!allWritten) problems.push(`wrote ${written.length} of ${expectedFiles} expected file(s) to ${outDir}; some exports are missing or empty`);
    }
    if (saveAnim && !state.animatedFile) console.log('  Note: the page has no animated SVG; ignoring --anim');

    if (screenshotPath) {
      mkdirSync(path.dirname(screenshotPath), { recursive: true });
      const shotUrl = boardParam ? `${baseUrl}?board=${encodeURIComponent(boardParam)}` : baseUrl;
      await send('Page.navigate', { url: shotUrl });
      await sleep(1800);
      const shot = await send('Page.captureScreenshot', { format: 'png' });
      writeFileSync(screenshotPath, Buffer.from(shot.result.data, 'base64'));
    }

    console.log(`Self-test: ${problems.length ? 'FAILED' : 'PASSED'}`);
    console.log(`  Mode: opens ${initialMode === 'animated' ? 'animated' : 'static'} by default; the page can switch static / animated, SVG / Sketch and canvas background`);
    console.log(`  ${selftest.replace(/\s+/g, ' ').slice(0, 400)}`);
    console.log(`  Page state: button=${state.play} current tab=${state.tab} page=${state.counter} animations=${state.anims}`);
    const titleState = (selftest.match(/title:(ok|fail|none)(?:\(([^)]*)\))?/) || [])[1];
    if (titleState) console.log(`  In-diagram title: ${titleState === 'none' ? 'none (no toggle shown)' : `hideable, hide / restore check ${titleState === 'ok' ? 'passed' : 'failed'}`}`);
    if (state.zoom) console.log(`  Fit-width zoom: ${state.zoom} (measured at a 1440px-wide viewport; text is hard to read below 45%)`);
    if (outDir) console.log(`  Exported: ${outDir} (${written.length} files: ${state.slugs.length} PNG + SVG, ${saveAnim && state.animatedFile ? 'including animated SVG, ' : ''}all-boards@2x.zip)`);
    if (screenshotPath) console.log(`  Screenshot: ${screenshotPath} (${statSync(screenshotPath).size} bytes)`);
    if (problems.length) {
      for (const p of problems) console.error(`  - ${p}`);
      exitCode = 1;
    }
  } catch (error) {
    console.error(`Self-test failed: ${error.message}`);
    exitCode = 1;
  } finally {
    try { ws?.close(); } catch { /* ignore */ }
    try {
      if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
      else child.kill();
    } catch { /* ignore */ }
    // Remove the temporary Chrome profile; on Windows retry while the killed browser releases its file locks.
    for (let attempt = 0; attempt < 5; attempt += 1) {
      try {
        rmSync(profileDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 });
        break;
      } catch {
        await sleep(300);
      }
    }
  }
  process.exit(exitCode);
})();
