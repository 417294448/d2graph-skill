#!/usr/bin/env node
// Install or link the d2graph-skill Agent Skill for mainstream coding agents and
// harnesses (Claude Code, OpenAI Codex, Cursor, Qoder, TRAE, DeepSeek Harness dsh,
// OpenCode, Gemini CLI, GitHub Copilot, or the shared .agents convention) at user
// or project scope. The repository stays the single source of truth: links point
// back to it, and --copy (or automatic fallback when symlinks are unavailable)
// copies the skill.
// Usage: node scripts/install.mjs [--agent all|claude,codex,cursor,qoder,trae,dsh,opencode,gemini,copilot,shared]
//          [--scope global|project] [--project <dir>] [--copy] [--force]
//          [--uninstall] [--status] [--dry-run] [--help]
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

const SKILL_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SKILL_NAME = 'd2graph-skill';
const INSTALL_MARKER = '.d2graph-install.json';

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
  --uninstall          Remove installed links / copies created by this script
  --status             Show the current install state for each destination
  --dry-run            Print what would happen without changing the filesystem
  --help               Show this help

Examples:
  node scripts/install.mjs
  node scripts/install.mjs --agent codex,cursor --scope global
  node scripts/install.mjs --agent all --scope project --project ./my-app
  node scripts/install.mjs --status
`;

function parseArgs(argv) {
  const opts = {
    agents: ['all'],
    scope: 'global',
    project: process.cwd(),
    copy: false,
    force: false,
    uninstall: false,
    status: false,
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
    else if (arg === '--dry-run') opts.dryRun = true;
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

const COPY_SKIP_TOP = new Set(['.git', '.d2-page', '.screenshots']);

function copySkill(dest) {
  mkdirSync(path.dirname(dest), { recursive: true });
  cpSync(SKILL_ROOT, dest, {
    recursive: true,
    filter: (src) => {
      const rel = path.relative(SKILL_ROOT, src);
      if (!rel) return true;
      return !COPY_SKIP_TOP.has(rel.split(path.sep)[0]);
    },
  });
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
  if (info.kind === 'copy' && !opts.copy && !opts.force) {
    return { status: 'ok', message: 'already copied (use --force to refresh)' };
  }
  if (info.kind === 'copy' && opts.copy && !opts.force) {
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

function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    console.log(USAGE);
    return;
  }
  if (!existsSync(path.join(SKILL_ROOT, 'SKILL.md'))) fail(`SKILL.md not found in skill root: ${SKILL_ROOT}`);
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
      else result = installDestination(agentKey, dest, opts);
      rows.push({ agentKey, dest, ...result });
    }
  }

  const labels = { ok: '[ok]', plan: '[plan]', skip: '[skip]', conflict: '[conflict]', warn: '[warn]' };
  const mode = opts.status ? 'Status' : opts.uninstall ? 'Uninstall' : opts.dryRun ? 'Dry run' : 'Install';
  console.log(`${mode} (${opts.scope}${opts.scope === 'project' ? `: ${opts.project}` : ''})`);
  for (const row of rows) {
    console.log(`  ${labels[row.status] || row.status} ${AGENTS[row.agentKey].label}: ${displayPath(row.dest)} — ${row.message}`);
  }

  if (!opts.status && !opts.uninstall) {
    const installed = rows.filter((row) => row.status === 'ok' || row.status === 'plan');
    if (installed.length) {
      const depsReady = existsSync(path.join(SKILL_ROOT, 'node_modules', '@d2lang', 'd2'));
      console.log('');
      if (!depsReady) console.log(`Next: run "npm install" in ${displayPath(SKILL_ROOT)} (or in each copied skill folder) so @d2lang/d2 is available.`);
      console.log('Next: start a new agent session so it discovers the skill, then ask for a diagram in natural language.');
    }
  }
  if (rows.some((row) => row.status === 'conflict')) process.exitCode = 1;
}

main();
