#!/usr/bin/env node
// 无头浏览器自检：打开构建好的页面，验证播放推进行为、逐板 PNG 导出、ZIP 完整性，并可把图片落盘。
// 用法: node scripts/check.mjs <page.html> [--out <dir>] [--screenshot <png>] [--board <n>]
//                              [--chrome <path>] [--wait <ms>] [--anim]
// 依赖: Node 22+（内置 WebSocket 与 fetch）和本机已安装的 Chrome / Edge / Chromium。
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, writeFileSync, statSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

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

const { positional, flags } = parseArgs(process.argv.slice(2));
const pageArg = positional[0];
if (!pageArg || flags.help) {
  console.error('用法: node scripts/check.mjs <page.html> [--out <dir>] [--screenshot <png>] [--board <n>] [--chrome <path>] [--wait ms] [--anim]');
  process.exit(flags.help ? 0 : 2);
}
const pagePath = path.resolve(pageArg);
if (!existsSync(pagePath)) {
  console.error(`页面不存在: ${pagePath}`);
  process.exit(2);
}
const outDir = typeof flags.out === 'string' ? path.resolve(flags.out) : null;
const screenshotPath = typeof flags.screenshot === 'string' ? path.resolve(flags.screenshot) : null;
const boardParam = flags.board !== undefined ? String(flags.board) : null;
const waitMs = Number(flags['wait'] ?? 90000);
const saveAnim = Boolean(flags.anim);

function findChrome() {
  const explicit = flags.chrome || process.env.CHROME_PATH || process.env.BROWSER_PATH;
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

(async () => {
  if (typeof WebSocket === 'undefined' || typeof fetch === 'undefined') {
    throw new Error(`需要 Node 22 及以上版本（当前 ${process.version}）`);
  }
  const chromePath = findChrome();
  if (!chromePath) throw new Error('找不到 Chrome / Edge，可用 --chrome <path> 或环境变量 CHROME_PATH 指定');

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
      } catch { /* 还没启动好 */ }
    }
    if (!target) throw new Error('浏览器调试端口未就绪');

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
    const send = (method, params = {}) => new Promise((resolve) => {
      const id = ++nextId;
      pending.set(id, resolve);
      ws.send(JSON.stringify({ id, method, params }));
    });
    const evaluate = async (expression) => {
      const res = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
      if (res.result?.exceptionDetails) {
        throw new Error(`页面脚本异常: ${res.result.exceptionDetails.exception?.description || res.result.exceptionDetails.text}`);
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
    if (!selftest) throw new Error(`等待自检结果超时（${waitMs}ms）`);
    if (selftest.startsWith('SELFTEST FAILED')) throw new Error(`页面自检失败: ${selftest}`);

    // #selftest 先于逐板 PNG / ZIP 的 base64 写入 DOM；等它们全部就绪再收集，否则 --out 会漏掉 PNG 和 PNG ZIP。
    const boardTotal = await evaluate(`JSON.parse(document.getElementById('payload').textContent).boards.length`);
    const dumpsDeadline = Date.now() + 60000;
    while (Date.now() < dumpsDeadline) {
      const dumpsReady = await evaluate(`(() => {
        const pngs = [...document.querySelectorAll('pre[id^="selftest-png-"]')];
        return pngs.length === ${boardTotal}
          && pngs.every((el) => el.textContent.length > 0)
          && (document.getElementById('selftest-zip-svg')?.textContent || '').length > 0
          && (document.getElementById('selftest-zip-png')?.textContent || '').length > 0;
      })()`);
      if (dumpsReady) break;
      await sleep(250);
    }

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
        play: play?.textContent,
        tab: cur?.textContent,
        counter: document.getElementById('counter')?.textContent,
        anims: document.getAnimations().length,
      };
    })()`);

    const playMatch = selftest.match(/play:(\d+)->(\d+)@board(\d+)@playing(\w+)/);
    const problems = [];
    if (!/ready=true/.test(selftest)) problems.push('播放器未就绪（时间轴动画数量与画板不一致）');
    if (!playMatch) problems.push('缺少播放推进记录');
    else if (Number(playMatch[2]) <= Number(playMatch[1])) problems.push(`播放没有推进（${playMatch[1]} -> ${playMatch[2]}）`);
    if (logs.length) problems.push(`页面报错: ${logs.join(' | ')}`);

    if (outDir) {
      mkdirSync(outDir, { recursive: true });
      let index = 0;
      for (const slug of state.slugs) {
        const b64 = state.png[`selftest-png-${index}`];
        if (b64) writeFileSync(path.join(outDir, `${slug}.png`), Buffer.from(b64, 'base64'));
        index += 1;
      }
      if (state.zipSvg) {
        for (const file of parseStoredZip(Buffer.from(state.zipSvg, 'base64'))) {
          writeFileSync(path.join(outDir, file.name), file.data);
        }
      }
      if (state.zipPng && state.slugs.length) {
        writeFileSync(path.join(outDir, 'all-boards@2x.zip'), Buffer.from(state.zipPng, 'base64'));
      }
      if (saveAnim && state.animatedFile) {
        const name = pagePath.split(path.sep).pop().replace(/\.html?$/i, '');
        writeFileSync(path.join(outDir, `${name}-animated.svg`), state.animatedFile);
      }
    }

    if (screenshotPath) {
      mkdirSync(path.dirname(screenshotPath), { recursive: true });
      const shotUrl = boardParam ? `${baseUrl}?board=${encodeURIComponent(boardParam)}` : baseUrl;
      await send('Page.navigate', { url: shotUrl });
      await sleep(1800);
      const shot = await send('Page.captureScreenshot', { format: 'png' });
      writeFileSync(screenshotPath, Buffer.from(shot.result.data, 'base64'));
    }

    console.log(`自检: ${problems.length ? '失败' : '通过'}`);
    console.log(`  ${selftest.replace(/\s+/g, ' ').slice(0, 400)}`);
    console.log(`  页面状态: 按钮=${state.play} 当前标签=${state.tab} 页码=${state.counter} 动画数=${state.anims}`);
    if (outDir) console.log(`  已导出: ${outDir}（${state.slugs.length} 张 PNG + SVG，${saveAnim ? '含动画 SVG，' : ''}all-boards@2x.zip）`);
    if (screenshotPath) console.log(`  截图: ${screenshotPath}（${statSync(screenshotPath).size} 字节）`);
    if (problems.length) {
      for (const p of problems) console.error(`  - ${p}`);
      exitCode = 1;
    }
  } catch (error) {
    console.error(`自检失败: ${error.message}`);
    exitCode = 1;
  } finally {
    try { ws?.close(); } catch { /* 忽略 */ }
    try { child.kill(); } catch { /* 忽略 */ }
  }
  process.exit(exitCode);
})();
