# d2graph-skill — agent guide

This repository is a portable Agent Skill that turns a codebase, document, or system description into **one** D2 diagram (13 scenario templates) delivered as a self-contained, offline single-file HTML page with SVG / PNG / WebP / JPG / animated SVG / GIF / ZIP export. It follows the open Agent Skills standard (`SKILL.md`) and works in Claude Code, OpenAI Codex, Cursor, Qoder, TRAE, DeepSeek Harness (dsh), OpenCode, Gemini CLI, GitHub Copilot and other compatible agents and harnesses.

## Using the skill

- **Full workflow:** read [SKILL.md](SKILL.md). It covers input extraction, template selection, writing the temporary `.d2`, building the HTML page, the browser self-test, and delivery.
- **Install for your agents:** `node scripts/install.mjs` links or copies this skill to every supported agent at user scope. Useful options:
  - `--agent claude,codex,cursor,qoder,trae,dsh,opencode,gemini,copilot,shared` (default `all`), `--scope global|project`, `--project <dir>`
  - `--copy` (copy instead of link), `--force` (replace), `--uninstall`, `--status`, `--dry-run`
- **Dependencies:** Node.js 18+ and `npm install` in this directory (`@d2lang/d2` WASM). The self-test `scripts/check.mjs` additionally needs Node.js 22+ and a local Chrome, Edge or Chromium.
- **Direct CLI:** `node scripts/build.mjs <input.d2> <output.html>` and `node scripts/check.mjs <output.html> --out <dir> --screenshot <shot.png> --anim`.

## Repository rules

- `SKILL.md` is the single source of truth for the workflow; `templates/*.d2` define the visual styles; `assets/page.template.html` is the page shell; `references/*.md` hold detailed rules. Keep them in sync when changing behavior.
- `.d2` intermediates belong in the system temp directory, never in the workspace; generated pages and exports go to `.d2-page/<slug>/` (git-ignored).
- Keep each skill's frontmatter `name` / `description` within the Agent Skills limits (name ≤ 64 chars, description ≤ 1024 chars).
- Write code comments, docs and commit messages in English; update `README.md` and the translated READMEs together.
