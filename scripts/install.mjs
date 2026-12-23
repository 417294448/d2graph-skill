#!/usr/bin/env node
// Install or link the d2graph-skill Agent Skill for mainstream coding agents and
// harnesses (Claude Code, OpenAI Codex, Cursor, Qoder, TRAE, DeepSeek Harness dsh,
// OpenCode, Gemini CLI, GitHub Copilot, or the shared .agents convention) at user
// or project scope. The repository stays the single source of truth: links point
// back to it, and --copy (or automatic fallback when symlinks are unavailable)
// copies the skill.
// Usage: node scripts/install.mjs [--agent all|claude,codex,cursor,qoder,trae,dsh,opencode,gemini,copilot,shared]
//          [--scope global|project] [--project <dir>] [--copy] [--force]
//          [--from-zip <file>] [--from-release]
//          [--uninstall] [--status] [--doctor] [--dry-run] [--help]
import {
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readlinkSync,
  realpathSync,
  rmSync,
  rmdirSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readZip } from './zip.mjs';

const SKILL_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SKILL_NAME = 'd2graph-skill';
const INSTALL_MARKER = '.d2graph-install.json';
// Permanent GitHub URL that resolves to the d2graph.zip asset of the latest
// stable (non-prerelease) release. Override with D2GRAPH_RELEASE_URL if needed.
const RELEASE_ZIP_URL = 'https://github.com/417294448/d2graph-skill/releases/latest/download/d2graph.zip';
const RELEASE_FETCH_TIMEOUT_MS = 120000;
const MAX_ARCHIVE_BYTES = 200 * 1024 * 1024;

const ALIASES = {
  claudecode: 'claude',
  'claude-code': 'claude',
  anthropic: 'claude',
  openai: 'codex',
  codexcli: 'codex',
  'codex-cli': 'codex',
  traecn: 'trae',
  'trae-cn': 'trae',
  deepseek: 'dsh',
  deepseekharness: 'dsh',
  'deepseek-harness': 'dsh',
  'open-code': 'opencode',
  'gemini-cli': 'gemini',
  geminicli: 'gemini',
  'github-copilot': 'copilot',
  copilotcli: 'copilot',
  'copilot-cli': 'copilot',
  agents: 'shared',
  generic: 'shared',
  'cross-agent': 'shared',
};

// Each entry lists the skills directories for project scope and user scope.
// The skill folder name (d2graph-skill) is appended to every skills directory.
// dsh (DeepSeek Harness) reads its own .dsh/skills plus the shared .agents/skills
// root; OpenCode, Gemini CLI and GitHub Copilot also read .agents/skills in
// addition to their native directories, so `shared` covers any other harness
// that follows the Agent Skills convention.
const AGENTS = {
  claude: { label: 'Claude Code', project: ['.claude/skills'], global: ['~/.claude/skills'] },
  codex: { label: 'OpenAI Codex', project: ['.agents/skills'], global: ['~/.agents/skills'] },
  cursor: { label: 'Cursor', project: ['.cursor/skills'], global: ['~/.cursor/skills'] },
  qoder: { label: 'Qoder', project: ['.qoder/skills'], global: 'qoder' },
  trae: { label: 'TRAE', project: ['.trae/skills'], global: 'trae' },
  dsh: { label: 'DeepSeek Harness (dsh)', project: ['.dsh/skills'], global: 'dsh' },
  opencode: { label: 'OpenCode', project: ['.opencode/skills'], global: ['~/.config/opencode/skills'] },
  gemini: { label: 'Gemini CLI', project: ['.gemini/skills'], global: ['~/.gemini/skills'] },
  copilot: { label: 'GitHub Copilot', project: ['.github/skills'], global: ['~/.copilot/skills'] },
  shared: { label: 'Shared .agents', project: ['.agents/skills'], global: ['~/.agents/skills'] },
};

const USAGE = `Usage: node scripts/install.mjs [options]

Install the d2graph-skill Agent Skill for Claude Code, OpenAI Codex, Cursor, Qoder, TRAE,
DeepSeek Harness (dsh), OpenCode, Gemini CLI, GitHub Copilot and other Agent Skills harnesses.

Options:
  --agent <list>       Comma-separated agents: claude, codex, cursor, qoder, trae, dsh,
                       opencode, gemini, copilot, shared, or all (default: all)
  --scope <scope>      global (user-level, default) or project
  --project <dir>      Project directory for --scope project (default: current directory)
  --copy               Copy the skill instead of linking it (default: link, with copy fallback)
  --force              Replace an existing install or another file at the destination
  --from-release       Download d2graph.zip from the latest stable GitHub Release and install it
                       (self-contained copy with @d2lang/d2 bundled; no npm install needed)
  --from-zip <file>    Install from a local d2graph.zip release archive
  --uninstall          Remove installed links / copies created by this script
  --status             Show the current install state for each destination
  --doctor             Check Node.js, bundled @d2lang/d2 and installed copies for --agent/--scope
                       (alias: --check)
  --dry-run            Print what would happen without changing the filesystem
  --help               Show this help

Examples:
  node scripts/install.mjs
  node scripts/install.mjs --agent codex,cursor --scope global
  node scripts/install.mjs --agent all --scope project --project ./my-app
  node scripts/install.mjs --from-release --agent all
  node scripts/install.mjs --from-zip ./d2graph.zip --agent dsh --scope project --project ./my-app
  node scripts/install.mjs --status
  node scripts/install.mjs --doctor --agent codex --scope global
`;

function parseArgs(argv) {
  const opts = {
    agents: ['all'],
    scope: 'global',
    project: process.cwd(),
    copy: false,
    force: false,
    fromZip: null,
    fromRelease: false,
    uninstall: false,
    status: false,
    doctor: false,
    dryRun: false,
    help: false,
  };
  const takeValue = (arg, index) => {
    if (arg.includes('=')) return { value: arg.slice(arg.indexOf('=') + 1), index };
    const value = argv[index + 1];
    if (value === undefined || value.startsWith('-')) fail(`Missing value for ${arg}`);
    return { value, index: index + 1 };
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') opts.help = true;
    else if (arg === '--copy') opts.copy = true;
    else if (arg === '--force' || arg === '-f') opts.force = true;
    else if (arg === '--uninstall') opts.uninstall = true;
    else if (arg === '--status') opts.status = true;
    else if (arg === '--doctor' || arg === '--check') opts.doctor = true;
    else if (arg === '--dry-run') opts.dryRun = true;
    else if (arg === '--from-release') opts.fromRelease = true;
    else if (arg === '--from-zip' || arg.startsWith('--from-zip=')) {
      const { value, index } = takeValue(arg, i);
      i = index;
      opts.fromZip = path.resolve(value);
    }
    else if (arg === '--agent' || arg === '--agents' || arg.startsWith('--agent=') || arg.startsWith('--agents=')) {
      const { value, index } = takeValue(arg, i);
      i = index;
      opts.agents = value.split(',').map((item) => item.trim().toLowerCase()).filter(Boolean);
      if (opts.agents.length === 0) fail('No agent given for --agent');
    } else if (arg === '--scope' || arg.startsWith('--scope=')) {
      const { value, index } = takeValue(arg, i);
      i = index;
      opts.scope = value.toLowerCase();
      if (opts.scope !== 'global' && opts.scope !== 'project') fail('--scope must be "global" or "project"');
    } else if (arg === '--project' || arg.startsWith('--project=')) {
      const { value, index } = takeValue(arg, i);
      i = index;
      opts.project = path.resolve(value);
    } else {
      fail(`Unknown option: ${arg}`);
    }
  }
  return opts;
}

function fail(message) {
  console.error(`Error: ${message}`);
  console.error('Run with --help for usage.');
  process.exit(2);
}

function expandHome(value) {
  if (value === '~') return os.homedir();
  if (value.startsWith('~/') || value.startsWith('~\\')) return path.join(os.homedir(), value.slice(2));
  return value;
}

function displayPath(value) {
  const home = os.homedir();
  const rel = path.relative(home, value);
  if (rel && !rel.startsWith('..') && !path.isAbsolute(rel)) return `~${path.sep}${rel}`;
  return value;
}

function norm(value) {
  const resolved = path.resolve(value);
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
}

function isInside(child, parent) {
  const rel = path.relative(norm(parent), norm(child));
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

function resolveAgents(list) {
  const keys = list.includes('all') ? Object.keys(AGENTS) : list.map((item) => ALIASES[item] || item);
  const unknown = keys.filter((key) => !AGENTS[key]);
  if (unknown.length) fail(`Unknown agent(s): ${unknown.join(', ')} (valid: ${Object.keys(AGENTS).join(', ')}, all)`);
  return [...new Set(keys)];
}

// Qoder and TRAE ship international (~/.qoder, ~/.trae) and China (~/.qoder-cn,
// ~/.trae-cn) home folders; install into every existing one, or the most likely
// default when neither exists yet.
function variantGlobalDirs(cnFolder, intlFolder) {
  const home = os.homedir();
  const cnHome = path.join(home, cnFolder);
  const intlHome = path.join(home, intlFolder);
  const hasCn = existsSync(cnHome);
  const hasIntl = existsSync(intlHome);
  if (hasCn && hasIntl) return [path.join(cnHome, 'skills'), path.join(intlHome, 'skills')];
  if (hasCn) return [path.join(cnHome, 'skills')];
  if (hasIntl) return [path.join(intlHome, 'skills')];
  return [path.join(process.platform === 'win32' ? cnHome : intlHome, 'skills')];
}

// dsh resolves its home from $DSH_HOME, falling back to ~/.dsh.
function dshGlobalDirs() {
  const dshHome = process.env.DSH_HOME ? path.resolve(process.env.DSH_HOME) : path.join(os.homedir(), '.dsh');
  return [path.join(dshHome, 'skills')];
}

const VARIANT_GLOBALS = {
  qoder: () => variantGlobalDirs('.qoder-cn', '.qoder'),
  trae: () => variantGlobalDirs('.trae-cn', '.trae'),
  dsh: dshGlobalDirs,
};

function destinationsFor(agentKey, opts) {
  const spec = AGENTS[agentKey];
  const roots = opts.scope === 'project'
    ? spec.project.map((rel) => path.resolve(opts.project, rel))
    : (typeof spec.global === 'string' ? VARIANT_GLOBALS[spec.global]() : spec.global.map(expandHome));
  return roots.map((root) => path.join(root, SKILL_NAME));
}

function readMarker(dest) {
  try {
    const data = JSON.parse(readFileSync(path.join(dest, INSTALL_MARKER), 'utf8'));
    return data && data.skill === SKILL_NAME ? data : null;
  } catch {
    return null;
  }
}

function safeRealpath(value) {
  try {
    return norm(realpathSync(value));
  } catch {
    return null;
  }
}

function inspect(dest) {
  let stat;
  try {
    stat = lstatSync(dest);
  } catch {
    return { kind: 'missing' };
  }
  if (stat.isSymbolicLink()) {
    let rawTarget = null;
    try { rawTarget = readlinkSync(dest); } catch { /* ignore */ }
    const resolved = safeRealpath(dest) || (rawTarget ? norm(path.resolve(path.dirname(dest), rawTarget)) : null);
    return { kind: 'link', pointsHere: resolved === norm(SKILL_ROOT) };
  }
  if (stat.isDirectory()) {
    const marker = readMarker(dest);
    if (marker) return { kind: 'copy', source: marker.source, mode: marker.mode || 'copy' };
    if (existsSync(path.join(dest, 'SKILL.md'))) return { kind: 'other-dir', hasSkill: true };
    return { kind: 'empty-dir' };
  }
  return { kind: 'other' };
}

function removeLink(dest) {
  try {
    rmSync(dest, { force: true });
    return;
  } catch {
    // Fall through to unlink / rmdir for Windows junctions.
  }
  try {
    unlinkSync(dest);
  } catch {
    rmdirSync(dest);
  }
}

function removeDestination(dest, info) {
  if (info.kind === 'link') removeLink(dest);
  else if (info.kind === 'copy' || info.kind === 'other-dir') rmSync(dest, { recursive: true, force: true });
  else if (info.kind === 'empty-dir') rmSync(dest, { recursive: true, force: true });
  else if (info.kind === 'other') rmSync(dest, { force: true });
}

// Top-level skill payload entries copied by --copy (kept in sync with scripts/package.mjs),
// plus the bundled dependency so the copy runs offline. Everything else in the repository
// (private/local configs, build output, VCS metadata) stays out of the user's skills directory.
const COPY_INCLUDE = [
  'SKILL.md',
  'AGENTS.md',
  'LICENSE',
  'package.json',
  'package-lock.json',
  'README.md',
  'README.zh-CN.md',
  'README.ja.md',
  'README.ko.md',
  'CHANGELOG.md',
  'llms.txt',
  'CONTRIBUTING.md',
  'CODE_OF_CONDUCT.md',
  'SECURITY.md',
  'agents',
  'assets',
  'docs',
  'examples',
  'references',
  'scripts',
  'templates',
];
const COPY_SKIP_FILES = new Set(['.DS_Store', 'Thumbs.db', 'Desktop.ini', INSTALL_MARKER]);
// README-only media and sample previews are not needed at runtime (kept in sync with scripts/package.mjs).
const COPY_SKIP_DIRS = new Set(['docs/media', 'docs/samples']);
// The browser bundle inlines its own WASM copy and is never loaded by the Node-based build scripts.
const COPY_SKIP_PATHS = new Set(['node_modules/@d2lang/d2/dist/browser/index.js']);
const BUNDLED_DEP = 'node_modules/@d2lang/d2';

function copySkill(dest) {
  mkdirSync(path.dirname(dest), { recursive: true });
  const copyEntry = (source, target) => cpSync(source, target, {
    recursive: true,
    filter: (src) => {
      if (COPY_SKIP_FILES.has(path.basename(src))) return false;
      const relative = path.relative(SKILL_ROOT, src).split(path.sep).join('/');
      return !COPY_SKIP_DIRS.has(relative) && !COPY_SKIP_PATHS.has(relative);
    },
  });
  for (const item of COPY_INCLUDE) {
    const source = path.join(SKILL_ROOT, item);
    if (existsSync(source)) copyEntry(source, path.join(dest, item));
  }
  const depSource = path.join(SKILL_ROOT, ...BUNDLED_DEP.split('/'));
  if (existsSync(depSource)) {
    const depTarget = path.join(dest, ...BUNDLED_DEP.split('/'));
    mkdirSync(path.dirname(depTarget), { recursive: true });
    copyEntry(depSource, depTarget);
  }
  writeFileSync(
    path.join(dest, INSTALL_MARKER),
    `${JSON.stringify({ skill: SKILL_NAME, source: SKILL_ROOT, mode: 'copy', installedAt: new Date().toISOString() }, null, 2)}\n`,
  );
}

function linkSkill(dest) {
  mkdirSync(path.dirname(dest), { recursive: true });
  try {
    symlinkSync(SKILL_ROOT, dest, process.platform === 'win32' ? 'junction' : 'dir');
    return true;
  } catch {
    return false;
  }
}

function installDestination(agentKey, dest, opts) {
  if (isInside(dest, SKILL_ROOT)) {
    return { status: 'skip', message: 'destination is inside the skill repository; use --scope global or another project' };
  }
  const info = inspect(dest);

  if (info.kind === 'link' && info.pointsHere) {
    if (opts.copy && opts.force) {
      if (!opts.dryRun) {
        removeDestination(dest, info);
        copySkill(dest);
      }
      return { status: opts.dryRun ? 'plan' : 'ok', message: opts.dryRun ? 'would replace link with a copy' : 'replaced link with a copy' };
    }
    return { status: 'ok', message: 'already linked' };
  }
  if (info.kind === 'copy' && !opts.force) {
    return { status: 'ok', message: 'already copied (use --force to refresh)' };
  }
  if (info.kind === 'other-dir' && !opts.force) {
    return { status: 'conflict', message: 'another directory with SKILL.md exists here; use --force to replace' };
  }
  if (info.kind === 'link' && !opts.force) {
    return { status: 'conflict', message: 'another link exists here; use --force to replace' };
  }
  if (info.kind === 'other' && !opts.force) {
    return { status: 'conflict', message: 'a file exists at this path; use --force to replace' };
  }

  if (opts.dryRun) {
    return { status: 'plan', message: opts.copy ? 'would copy' : 'would link (or copy if symlinks are unavailable)' };
  }
  if (info.kind !== 'missing') removeDestination(dest, info);

  if (opts.copy) {
    copySkill(dest);
    return { status: 'ok', message: 'copied' };
  }
  if (linkSkill(dest)) return { status: 'ok', message: 'linked' };
  copySkill(dest);
  return { status: 'ok', message: 'copied (symlinks unavailable)' };
}

function uninstallDestination(dest) {
  if (isInside(dest, SKILL_ROOT)) return { status: 'skip', message: 'destination is inside the skill repository' };
  const info = inspect(dest);
  if (info.kind === 'missing') return { status: 'skip', message: 'not installed' };
  if (info.kind === 'link') {
    if (!info.pointsHere) return { status: 'skip', message: 'link points elsewhere; left untouched' };
    removeLink(dest);
    return { status: 'ok', message: 'removed link' };
  }
  if (info.kind === 'copy') {
    rmSync(dest, { recursive: true, force: true });
    return { status: 'ok', message: 'removed copy' };
  }
  return { status: 'skip', message: 'not installed by this script; left untouched' };
}

function dryUninstallDestination(dest) {
  if (isInside(dest, SKILL_ROOT)) return { status: 'skip', message: 'destination is inside the skill repository' };
  const info = inspect(dest);
  if (info.kind === 'missing') return { status: 'skip', message: 'not installed' };
  if (info.kind === 'link' && !info.pointsHere) return { status: 'skip', message: 'link points elsewhere; left untouched' };
  if (info.kind === 'link' || info.kind === 'copy') return { status: 'plan', message: 'would remove' };
  return { status: 'skip', message: 'not installed by this script; left untouched' };
}

function statusDestination(dest) {
  if (isInside(dest, SKILL_ROOT)) return { status: 'skip', message: 'inside the skill repository' };
  const info = inspect(dest);
  if (info.kind === 'missing') return { status: 'skip', message: 'not installed' };
  if (info.kind === 'link') return info.pointsHere ? { status: 'ok', message: 'linked' } : { status: 'warn', message: 'link points elsewhere' };
  if (info.kind === 'copy') return { status: 'ok', message: 'copied' };
  if (info.kind === 'other-dir') return { status: 'warn', message: 'directory with SKILL.md (not installed by this script)' };
  return { status: 'warn', message: 'path exists but is not a skill install' };
}

function hasRuntime(root) {
  return existsSync(path.join(root, ...BUNDLED_DEP.split('/')));
}

function runDoctor(opts) {
  const agents = resolveAgents(opts.agents);
  const scopeLabel = opts.scope === 'project' ? `project: ${opts.project}` : 'global';
  let failures = 0;
  let installed = 0;
  let ready = 0;
  console.log('Doctor');
  const nodeMajor = Number(String(process.versions.node).split('.')[0]);
  if (nodeMajor >= 18) {
    console.log(`  [ok] Node.js v${process.versions.node}`);
  } else {
    console.log(`  [fail] Node.js v${process.versions.node} (requires >= 18)`);
    failures += 1;
  }
  if (existsSync(path.join(SKILL_ROOT, 'SKILL.md'))) {
    console.log(`  [ok] SKILL.md: ${displayPath(SKILL_ROOT)}`);
  } else {
    console.log(`  [fail] SKILL.md missing: ${displayPath(SKILL_ROOT)}`);
    failures += 1;
  }
  const sourceReady = hasRuntime(SKILL_ROOT);
  console.log(`  [${sourceReady ? 'ok' : 'warn'}] @d2lang/d2 in source tree: ${sourceReady ? 'present' : 'missing (run "npm install" here if you link this checkout)'}`);
  console.log(`Installs (${scopeLabel})`);
  const seen = new Set();
  for (const agentKey of agents) {
    for (const dest of destinationsFor(agentKey, opts)) {
      const key = norm(dest);
      if (seen.has(key)) continue;
      seen.add(key);
      const label = AGENTS[agentKey].label;
      if (isInside(dest, SKILL_ROOT)) {
        console.log(`  [skip] ${label}: ${displayPath(dest)} — inside the skill repository`);
        continue;
      }
      const info = inspect(dest);
      if (info.kind === 'missing') {
        console.log(`  [not installed] ${label}: ${displayPath(dest)}`);
        continue;
      }
      if (info.kind === 'link' && !info.pointsHere) {
        console.log(`  [warn] ${label}: ${displayPath(dest)} — link points elsewhere`);
        continue;
      }
      if (info.kind !== 'link' && info.kind !== 'copy') {
        const why = info.kind === 'other-dir'
          ? 'another directory with SKILL.md (not installed by this script)'
          : 'path exists but is not a skill install';
        console.log(`  [warn] ${label}: ${displayPath(dest)} — ${why}`);
        continue;
      }
      installed += 1;
      const root = info.kind === 'link' ? (safeRealpath(dest) || SKILL_ROOT) : dest;
      if (hasRuntime(root)) {
        ready += 1;
        const how = info.kind === 'link' ? 'linked' : `copied${info.source ? ` from ${displayPath(info.source)}` : ''}`;
        console.log(`  [ready] ${label}: ${displayPath(dest)} — ${how}, @d2lang/d2 available`);
      } else {
        failures += 1;
        const hint = info.kind === 'link'
          ? 'run "npm install" in the source tree'
          : 'run "npm install --omit=dev" in the installed folder';
        console.log(`  [fail] ${label}: ${displayPath(dest)} — missing @d2lang/d2 (${hint})`);
      }
    }
  }
  console.log('');
  if (installed === 0) {
    console.log(`Summary: no installation found (${scopeLabel}).`);
  } else {
    const degraded = installed - ready;
    console.log(`Summary: ${ready}/${installed} installed target(s) ready${degraded ? `, ${degraded} need attention` : ''}`);
  }
  if (failures) process.exitCode = 1;
}

function detectArchivePrefix(entries) {
  const prefixes = entries
    .filter((entry) => !entry.directory
      && !entry.name.startsWith('__MACOSX/')
      && (entry.name === 'SKILL.md' || entry.name.endsWith('/SKILL.md')))
    .map((entry) => (entry.name === 'SKILL.md' ? '' : entry.name.slice(0, entry.name.length - 'SKILL.md'.length)));
  if (!prefixes.length) throw new Error('archive does not contain SKILL.md');
  // Shortest prefix wins (a root SKILL.md first), so nested --prefix a/b archives resolve to the payload root.
  prefixes.sort((a, b) => a.length - b.length || (a < b ? -1 : a > b ? 1 : 0));
  return prefixes[0];
}

async function readResponseWithLimit(response, limit) {
  if (!response.body) {
    const buffer = Buffer.from(await response.arrayBuffer());
    if (buffer.length > limit) throw new Error(`archive is too large (${buffer.length} bytes; limit ${limit})`);
    return buffer;
  }
  const reader = response.body.getReader();
  const chunks = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > limit) {
      try { await reader.cancel(); } catch { /* ignore */ }
      throw new Error(`archive is too large (more than ${limit} bytes)`);
    }
    chunks.push(Buffer.from(value));
  }
  return Buffer.concat(chunks);
}

async function loadArchive(opts) {
  if (opts.fromZip && opts.fromRelease) fail('Use either --from-zip or --from-release, not both');
  if (opts.fromZip) {
    if (!existsSync(opts.fromZip)) fail(`Release zip not found: ${opts.fromZip}`);
    try {
      const entries = readZip(readFileSync(opts.fromZip));
      return { entries, prefix: detectArchivePrefix(entries), source: opts.fromZip };
    } catch (error) {
      fail(`Invalid release zip ${opts.fromZip}: ${error.message}`);
    }
  }
  const url = process.env.D2GRAPH_RELEASE_URL || RELEASE_ZIP_URL;
  if (opts.dryRun) return { entries: null, prefix: '', source: url };
  let buffer;
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(RELEASE_FETCH_TIMEOUT_MS) });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const declaredLength = Number(response.headers.get('content-length') || 0);
    if (declaredLength > MAX_ARCHIVE_BYTES) throw new Error(`archive is too large (${declaredLength} bytes; limit ${MAX_ARCHIVE_BYTES})`);
    buffer = await readResponseWithLimit(response, MAX_ARCHIVE_BYTES);
  } catch (error) {
    fail(`Cannot download release archive from ${url}: ${error.message}`);
  }
  try {
    const entries = readZip(buffer);
    return { entries, prefix: detectArchivePrefix(entries), source: url };
  } catch (error) {
    fail(`Downloaded archive from ${url} is invalid: ${error.message}`);
  }
}

function extractArchive(dest, archive) {
  mkdirSync(dest, { recursive: true });
  for (const entry of archive.entries) {
    if (entry.directory) continue;
    if (archive.prefix) {
      if (!entry.name.startsWith(archive.prefix)) continue;
    }
    const relative = archive.prefix ? entry.name.slice(archive.prefix.length) : entry.name;
    if (!relative || relative.startsWith('/') || relative.split('/').includes('..') || relative === INSTALL_MARKER) continue;
    const target = path.join(dest, ...relative.split('/'));
    if (!isInside(target, dest)) continue;
    mkdirSync(path.dirname(target), { recursive: true });
    writeFileSync(target, entry.data);
  }
  writeFileSync(
    path.join(dest, INSTALL_MARKER),
    `${JSON.stringify({ skill: SKILL_NAME, source: archive.source, mode: 'release', installedAt: new Date().toISOString() }, null, 2)}\n`,
  );
}

function installFromArchive(dest, archive, opts) {
  if (isInside(dest, SKILL_ROOT)) {
    return { status: 'skip', message: 'destination is inside the skill repository; use --scope global or another project' };
  }
  const info = inspect(dest);
  const replaceable = info.kind === 'copy' || (info.kind === 'link' && info.pointsHere);
  if (replaceable && !opts.force) {
    return { status: 'ok', message: 'already installed (use --force to reinstall)' };
  }
  if (info.kind !== 'missing' && info.kind !== 'empty-dir' && !replaceable && !opts.force) {
    const message = info.kind === 'other-dir'
      ? 'another directory with SKILL.md exists here; use --force to replace'
      : info.kind === 'link'
        ? 'another link exists here; use --force to replace'
        : 'a file exists at this path; use --force to replace';
    return { status: 'conflict', message };
  }
  if (opts.dryRun) {
    return { status: 'plan', message: 'would install from release archive' };
  }
  if (info.kind !== 'missing') removeDestination(dest, info);
  extractArchive(dest, archive);
  return { status: 'ok', message: 'installed from release archive' };
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    console.log(USAGE);
    return;
  }
  if (!existsSync(path.join(SKILL_ROOT, 'SKILL.md'))) fail(`SKILL.md not found in skill root: ${SKILL_ROOT}`);
  const archiveMode = Boolean(opts.fromZip || opts.fromRelease);
  if (archiveMode && (opts.status || opts.uninstall || opts.doctor)) {
    fail('--from-zip / --from-release cannot be combined with --status, --uninstall or --doctor');
  }
  if (opts.doctor && (opts.status || opts.uninstall || opts.dryRun)) {
    fail('--doctor cannot be combined with --status, --uninstall or --dry-run');
  }
  if (opts.doctor) {
    runDoctor(opts);
    return;
  }
  const archive = archiveMode ? await loadArchive(opts) : null;
  const agents = resolveAgents(opts.agents);
  const rows = [];
  const seen = new Set();
  for (const agentKey of agents) {
    for (const dest of destinationsFor(agentKey, opts)) {
      const key = norm(dest);
      if (seen.has(key)) continue;
      seen.add(key);
      let result;
      if (opts.status) result = statusDestination(dest);
      else if (opts.uninstall) result = opts.dryRun ? dryUninstallDestination(dest) : uninstallDestination(dest);
      else if (archiveMode) result = installFromArchive(dest, archive, opts);
      else result = installDestination(agentKey, dest, opts);
      rows.push({ agentKey, dest, ...result });
    }
  }

  const labels = { ok: '[ok]', plan: '[plan]', skip: '[skip]', conflict: '[conflict]', warn: '[warn]' };
  const mode = opts.status ? 'Status' : opts.uninstall ? 'Uninstall' : opts.dryRun ? 'Dry run' : 'Install';
  console.log(`${mode} (${opts.scope}${opts.scope === 'project' ? `: ${opts.project}` : ''})`);
  if (archiveMode) console.log(`  Archive: ${displayPath(archive.source)}`);
  for (const row of rows) {
    console.log(`  ${labels[row.status] || row.status} ${AGENTS[row.agentKey].label}: ${displayPath(row.dest)} — ${row.message}`);
  }

  if (!opts.status && !opts.uninstall) {
    const installed = rows.filter((row) => row.status === 'ok' || row.status === 'plan');
    if (installed.length) {
      const depsReady = archiveMode || existsSync(path.join(SKILL_ROOT, 'node_modules', '@d2lang', 'd2'));
      console.log('');
      if (!depsReady) console.log(`Next: run "npm install" in ${displayPath(SKILL_ROOT)} (or in each copied skill folder) so @d2lang/d2 is available.`);
      console.log('Next: start a new agent session so it discovers the skill, then ask for a diagram in natural language.');
    }
  }
  if (rows.some((row) => row.status === 'conflict')) process.exitCode = 1;
}

main().catch((error) => {
  console.error(`Error: ${error.message}`);
  process.exitCode = 1;
});
