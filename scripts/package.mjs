#!/usr/bin/env node
// Build the release zip asset (d2graph.zip) for GitHub Releases.
// The archive contains the skill folder at its root (d2graph-skill/SKILL.md,
// the layout Claude.ai expects for skill uploads) with @d2lang/d2 bundled so
// the extracted skill runs offline without `npm install`.
// Usage: node scripts/package.mjs [--out dist/d2graph.zip] [--prefix d2graph-skill]
//          [--no-deps] [--help]
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createZip } from './zip.mjs';

const SKILL_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const USAGE = 'Usage: node scripts/package.mjs [--out dist/d2graph.zip] [--prefix d2graph-skill] [--no-deps] [--help]';

function fail(message) {
  console.error(`Error: ${message}`);
  console.error(USAGE);
  process.exit(2);
}

function parseArgs(argv) {
  const opts = { out: path.join(SKILL_ROOT, 'dist', 'd2graph.zip'), prefix: 'd2graph-skill', deps: true, help: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const takeValue = () => {
      let value;
      if (arg.includes('=')) value = arg.slice(arg.indexOf('=') + 1);
      else {
        value = argv[i + 1];
        if (value === undefined || value.startsWith('--')) fail(`Missing value for ${arg}`);
        i += 1;
      }
      if (value === '') fail(`Missing value for ${arg}`);
      return value;
    };
    if (arg === '--help' || arg === '-h') opts.help = true;
    else if (arg === '--no-deps') opts.deps = false;
    else if (arg === '--out' || arg.startsWith('--out=')) opts.out = path.resolve(takeValue());
    else if (arg === '--prefix' || arg.startsWith('--prefix=')) opts.prefix = takeValue().replace(/^[/\\]+|[/\\]+$/g, '');
    else fail(`Unknown option: ${arg}`);
  }
  if (!opts.prefix) fail('--prefix must not be empty');
  return opts;
}

const SKIP_FILES = new Set(['.DS_Store', 'Thumbs.db', 'Desktop.ini', '.d2graph-install.json']);
// README-only media and sample previews are not needed at runtime and would bloat the archive.
const SKIP_DIRS = new Set(['docs/media', 'docs/samples']);
// The browser bundle inlines its own WASM copy and is never loaded by the Node-based build scripts.
const SKIP_PATHS = new Set(['node_modules/@d2lang/d2/dist/browser/index.js']);
const INCLUDE = [
  'SKILL.md',
  'AGENTS.md',
  'LICENSE',
  'llms.txt',
  'package.json',
  'package-lock.json',
  'README.md',
  'README.zh-CN.md',
  'README.ja.md',
  'README.ko.md',
  'CHANGELOG.md',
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
const BUNDLED_DEP = 'node_modules/@d2lang/d2';

function collect(absolute, relative, files) {
  if (SKIP_FILES.has(path.basename(absolute)) || SKIP_DIRS.has(relative) || SKIP_PATHS.has(relative)) return;
  const stat = statSync(absolute);
  if (stat.isDirectory()) {
    const children = readdirSync(absolute).sort();
    for (const child of children) collect(path.join(absolute, child), relative ? `${relative}/${child}` : child, files);
    return;
  }
  if (stat.isFile()) files.push({ relative, absolute });
}

// Reproducible timestamps: SOURCE_DATE_EPOCH (seconds) or a fixed UTC epoch.
function archiveTimestamp() {
  const epoch = Number(process.env.SOURCE_DATE_EPOCH);
  const date = Number.isFinite(epoch) && epoch > 0 ? new Date(epoch * 1000) : new Date(Date.UTC(2020, 0, 1));
  return date;
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    console.log(USAGE);
    return;
  }
  if (!existsSync(path.join(SKILL_ROOT, 'SKILL.md'))) fail(`SKILL.md not found in skill root: ${SKILL_ROOT}`);

  const files = [];
  for (const item of INCLUDE) {
    const absolute = path.join(SKILL_ROOT, item);
    if (existsSync(absolute)) collect(absolute, item, files);
  }
  if (opts.deps) {
    const depPath = path.join(SKILL_ROOT, ...BUNDLED_DEP.split('/'));
    if (!existsSync(depPath)) {
      fail(`Bundled dependency ${BUNDLED_DEP} is missing; run "npm install" in ${SKILL_ROOT} first (or pass --no-deps)`);
    }
    collect(depPath, BUNDLED_DEP, files);
  }

  files.sort((a, b) => (a.relative < b.relative ? -1 : a.relative > b.relative ? 1 : 0));
  const directories = new Set([`${opts.prefix}/`]);
  for (const file of files) {
    const parts = file.relative.split('/');
    for (let i = 1; i < parts.length; i += 1) directories.add(`${opts.prefix}/${parts.slice(0, i).join('/')}/`);
  }

  const timestamp = archiveTimestamp();
  const entries = [
    ...[...directories].sort().map((name) => ({ name, directory: true, mtime: timestamp })),
    ...files.map((file) => ({
      name: `${opts.prefix}/${file.relative}`,
      data: readFileSync(file.absolute),
      mtime: timestamp,
    })),
  ];
  entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));

  const archive = createZip(entries);
  mkdirSync(path.dirname(opts.out), { recursive: true });
  writeFileSync(opts.out, archive);
  const rawBytes = files.reduce((sum, file) => sum + statSync(file.absolute).size, 0);
  const checksum = createHash('sha256').update(archive).digest('hex');
  console.log(`Generated ${opts.out}`);
  console.log(`  Archive root: ${opts.prefix}/ (SKILL.md at ${opts.prefix}/SKILL.md)`);
  console.log(`  Files: ${files.length}, directories: ${directories.size}`);
  console.log(`  Uncompressed: ${(rawBytes / 1024 / 1024).toFixed(2)} MB, zip: ${(archive.length / 1024 / 1024).toFixed(2)} MB`);
  console.log(`  Bundled ${BUNDLED_DEP}: ${opts.deps ? 'yes' : 'no'}`);
  console.log(`  SHA-256: ${checksum}`);
}

try {
  main();
} catch (error) {
  console.error(`Error: ${error.message}`);
  process.exit(1);
}
