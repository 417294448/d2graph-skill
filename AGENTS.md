# d2graph-skill — agent guide

This repository is a portable skill that follows the Agent Skills standard. It turns a codebase, document, or system description into **one** D2 diagram (13 scenario templates) delivered as a self-contained, offline single-file HTML page with SVG / PNG / WebP / JPG / animated SVG / GIF export (the `check.mjs --out` self-test can additionally save a ZIP bundle of the boards). It works in Claude Code, OpenAI Codex, Cursor, Qoder, TRAE, DeepSeek Harness (dsh), OpenCode, Gemini CLI, GitHub Copilot and other compatible agents and harnesses; the entry point is `SKILL.md`.

## Using the skill

- **Full workflow:** read [SKILL.md](SKILL.md). It covers input extraction, template selection, writing the temporary `.d2`, building the HTML page, the browser self-test, and delivery.
- **Install for your agents:** `node scripts/install.mjs` links or copies this skill to every supported agent at user scope. Useful options:
  - `--agent claude,codex,cursor,qoder,trae,dsh,opencode,gemini,copilot,shared` (default `all`), `--scope global|project`, `--project <dir>`
  - `--copy` (copy instead of link), `--force` (replace), `--uninstall`, `--status`, `--doctor`, `--dry-run`
  - `--doctor` checks Node.js, the bundled `@d2lang/d2` runtime and the ready state of installed copies for `--agent` / `--scope`
  - `--from-release` installs the latest stable `d2graph.zip` asset from GitHub Releases; `--from-zip <file>` installs a local release archive (both install self-contained copies with `@d2lang/d2` bundled)
  - One-prompt installation for AI agents lives in `llms.txt` (linked from the README Installation section)
- **Release zip:** [`d2graph.zip`](https://github.com/417294448/d2graph-skill/releases/latest/download/d2graph.zip) on the latest stable GitHub Release contains the `d2graph-skill/` folder with `@d2lang/d2` bundled. Build it locally with `node scripts/package.mjs` (default output `dist/d2graph.zip`, reproducible, SHA-256 printed). `.github/workflows/release.yml` runs on `v*` tags matching `package.json`, verifies the archive and installer, and publishes the GitHub Release with generated notes and `d2graph.zip` attached (tags with a hyphen are pre-releases).
- **Dependencies:** Node.js 18+ and `npm install` in this directory (`node_modules/` is not committed; `@d2lang/d2` WASM is pinned to an exact version in `package.json`, currently 0.4.0); the release zip already bundles it. The self-test `scripts/check.mjs` additionally needs Node.js 22+ and a local Chrome, Edge or Chromium.
- **Direct CLI:** `node scripts/build.mjs <input.d2> <output.html>` and `node scripts/check.mjs <output.html> --out <dir> --screenshot <shot.png> --anim`.

## Repository rules

- `SKILL.md` is the single source of truth for the workflow; `templates/*.d2` define the visual styles; `assets/page.template.html` is the page shell; `references/*.md` hold detailed rules. Keep them in sync when changing behavior.
- `.d2` intermediates belong in the system temp directory, never in the workspace; generated pages and exports go to `.d2-page/<slug>/` (git-ignored).
- Keep each skill's frontmatter `name` / `description` within the Agent Skills limits (name ≤ 64 chars, description ≤ 1024 chars).
- The release archive must keep the `d2graph-skill/` folder as its zip root (Claude.ai upload layout) and bundle `node_modules/@d2lang/d2` so extracted copies work without `npm install`.
- Write code comments, docs and commit messages in English; update `README.md` and the translated READMEs together.
