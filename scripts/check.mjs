#!/usr/bin/env node
// 无头浏览器自检：打开构建好的页面，验证逐板 PNG 导出与 ZIP 完整性，打印默认"铺满宽度"缩放的实测值，
// 并可把图片落盘。页面同时内嵌静态与动态两份图，自检会依次验证：
// 动态模式下播放推进、暂停后所有动画（含 SMIL 图标传输）停止；切回静态后没有残留动画；
// 画布背景预设逐个切换后底色确实变化；边框风格逐个切换后描边宽度、虚线、阴影符合预设，
// 导出跟随当前风格，切回卡片后原样恢复；划线风格逐个切换后连线虚线符合预设，导出跟随，切回原样后恢复；
// GIF 导出能生成带循环扩展的 GIF89a 数据；SVG / Sketch 渲染模式动态切换后手绘覆盖层生效且可导出。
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
        play: play?.textContent.replace(/\s+/g, ' ').trim(),
        tab: cur?.textContent,
        counter: document.getElementById('counter')?.textContent,
        zoom: document.getElementById('r-zoom')?.textContent || '',
        anims: document.getAnimations().length,
      };
    })()`);

    const initialMode = (selftest.match(/initial=(\w+)/) || [])[1] || 'unknown';
    const problems = [];
    if (!/ready=true/.test(selftest)) problems.push('动态模式播放器未就绪（时间轴动画数量与画板不一致）');
    const playMatch = selftest.match(/play:(\d+)->(\d+)@board(\d+)@playing(\w+)/);
    if (!playMatch) problems.push('缺少播放推进记录');
    else if (Number(playMatch[2]) <= Number(playMatch[1])) problems.push(`播放没有推进（${playMatch[1]} -> ${playMatch[2]}）`);
    const pauseMatch = selftest.match(/pause:(ok|fail)\(([^)]*)\)/);
    if (!pauseMatch) problems.push('缺少暂停检查记录');
    else if (pauseMatch[1] !== 'ok') problems.push(`暂停后仍有动画在走（${pauseMatch[2]}）`);
    const staticMatch = selftest.match(/static:(ok|fail)\(([^)]*)\)/);
    if (!staticMatch) problems.push('缺少静态模式检查记录');
    else if (staticMatch[1] !== 'ok') problems.push(`静态模式仍有动画（${staticMatch[2]}）`);
    const bgMatch = selftest.match(/bg:\[([^\]]*)\]/);
    if (!bgMatch) problems.push('缺少画布背景检查记录');
    else {
      const fills = bgMatch[1].split(/\s+/).filter(Boolean).map((item) => item.split(':')[1]);
      // 透明预设的 fill 是 none，pattern / 渐变预设是 url(#...)，都属于生效值。
      if (fills.length < 2) problems.push(`画布背景预设未生效（${bgMatch[1]}）`);
      else if (new Set(fills).size < 2) problems.push(`画布背景预设颜色没有变化（${bgMatch[1]}）`);
    }
    const exportMatch = selftest.match(/export:(#[0-9A-Fa-f]{6}|none)/);
    if (!exportMatch || exportMatch[1] === 'none') problems.push('导出的 SVG 没有跟随画布背景预设');
    const borderMatch = selftest.match(/border:(ok|fail)\(([^)]*)\)/);
    if (!borderMatch) problems.push('缺少边框风格检查记录');
    else if (borderMatch[1] !== 'ok') problems.push(`边框风格切换或导出未生效（${borderMatch[2]}）`);
    const uiMatch = selftest.match(/ui:(ok|fail)\(([^)]*)\)/);
    if (!uiMatch) problems.push('缺少外观 / 视图浮层与快捷键速查卡的交互检查记录');
    else if (uiMatch[1] !== 'ok') problems.push(`浮层交互未生效（${uiMatch[2]}）`);
    const lineMatch = selftest.match(/line:(ok|fail)\(([^)]*)\)/);
    if (!lineMatch) problems.push('缺少划线风格检查记录');
    else if (lineMatch[1] !== 'ok') problems.push(`划线风格切换或导出未生效（${lineMatch[2]}）`);
    const gifMatch = selftest.match(/gif:(ok|fail)\(([^)]*)\)/);
    if (!gifMatch) problems.push('缺少 GIF 导出检查记录');
    else if (gifMatch[1] !== 'ok') problems.push(`GIF 导出未生效（${gifMatch[2]}）`);
    const formatMatch = selftest.match(/formats:(ok|fail)\(([^)]*)\)/);
    if (!formatMatch) problems.push('缺少 WebP / JPG 导出检查记录');
    else if (formatMatch[1] !== 'ok') problems.push(`WebP / JPG 导出未生效（${formatMatch[2]}）`);
    const rendererMatch = selftest.match(/renderer:(ok|fail)\(([^)]*)\)/);
    if (!rendererMatch) problems.push('缺少渲染模式检查记录');
    else if (rendererMatch[1] !== 'ok') problems.push(`SVG / Sketch 渲染模式切换未生效（${rendererMatch[2]}）`);
    const sourceMatch = selftest.match(/source:(ok|fail|none)/);
    if (!sourceMatch) problems.push('缺少 D2 源码面板检查记录');
    else if (sourceMatch[1] === 'fail') problems.push('D2 源码面板内容与 payload 不一致');
    const editMatch = selftest.match(/edit:(ok|fail)\(([^)]*)\)/);
    if (!editMatch) problems.push('缺少改字检查记录');
    else if (editMatch[1] !== 'ok') problems.push(`改字未同步到页面 / 导出 / 源码（${editMatch[2]}）`);
    const brandMatch = selftest.match(/brand:(ok|fail)\(([^)]*)\)/);
    if (!brandMatch) problems.push('缺少标识（Logo / 签名）检查记录');
    else if (brandMatch[1] !== 'ok') problems.push(`标识未同步到页面 / 导出（${brandMatch[2]}）`);
    const titleMatch = selftest.match(/title:(ok|fail|none)(?:\(([^)]*)\))?/);
    if (!titleMatch) problems.push('缺少图内标题检查记录');
    else if (titleMatch[1] === 'fail') problems.push(`图内标题隐藏 / 恢复未同步到页面 / 导出（${titleMatch[2]}）`);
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
    if (saveAnim && !state.animatedFile) console.log('  提示: 页面里没有动画 SVG，已忽略 --anim');

    if (screenshotPath) {
      mkdirSync(path.dirname(screenshotPath), { recursive: true });
      const shotUrl = boardParam ? `${baseUrl}?board=${encodeURIComponent(boardParam)}` : baseUrl;
      await send('Page.navigate', { url: shotUrl });
      await sleep(1800);
      const shot = await send('Page.captureScreenshot', { format: 'png' });
      writeFileSync(screenshotPath, Buffer.from(shot.result.data, 'base64'));
    }

    console.log(`自检: ${problems.length ? '失败' : '通过'}`);
    console.log(`  模式: 默认打开${initialMode === 'animated' ? '动态' : '静态'}，页面内可切换 静态 / 动态、SVG / Sketch 与画布背景`);
    console.log(`  ${selftest.replace(/\s+/g, ' ').slice(0, 400)}`);
    console.log(`  页面状态: 按钮=${state.play} 当前标签=${state.tab} 页码=${state.counter} 动画数=${state.anims}`);
    const titleState = (selftest.match(/title:(ok|fail|none)(?:\(([^)]*)\))?/) || [])[1];
    if (titleState) console.log(`  图内标题: ${titleState === 'none' ? '无（不显示开关）' : `可隐藏，隐藏 / 恢复检查${titleState === 'ok' ? '通过' : '失败'}`}`);
    if (state.zoom) console.log(`  铺满宽度缩放:${state.zoom}（1440×1000 视口实测，低于 45% 时文字难以阅读）`);
    if (outDir) console.log(`  已导出: ${outDir}（${state.slugs.length} 张 PNG + SVG，${saveAnim && state.animatedFile ? '含动画 SVG，' : ''}all-boards@2x.zip）`);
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
