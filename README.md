<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/logo-dark.svg">
  <img src="assets/logo.svg" alt="d2graph-skill logo" width="290">
</picture>

**Turn a codebase, a document, or a verbal description into one architecture diagram, delivered as a single offline HTML page.**

English | [简体中文](README.zh-CN.md) | [日本語](README.ja.md) | [한국어](README.ko.md)

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Node](https://img.shields.io/badge/node-%3E%3D18-brightgreen.svg)](#installation)
[![Renderer: D2 (WASM)](https://img.shields.io/badge/renderer-D2%20WASM-6C5CE7.svg)](https://d2lang.com)
[![PRs welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](CONTRIBUTING.md)

</div>

`d2graph-skill` is a portable skill that follows the [Agent Skills](https://agentskills.io) standard for [Claude Code](https://claude.com/claude-code), [OpenAI Codex](https://developers.openai.com/codex/), [Cursor](https://cursor.com), [Qoder](https://qoder.com), [TRAE](https://www.trae.ai) and coding-agent harnesses such as [DeepSeek Harness (dsh)](https://dshai.org), OpenCode, Gemini CLI and GitHub Copilot — plus any other coding agent that loads `SKILL.md`. Describe a system in any language, or point it at a repository or a document, and it draws **one** diagram from 13 built-in scenario templates. The result is a self-contained, offline HTML page that exports SVG, PNG, WebP, JPG, animated SVG and GIF (the command-line self-test can additionally save the boards as a ZIP bundle).

Rendering uses [`@d2lang/d2`](https://www.npmjs.com/package/@d2lang/d2) (WASM); neither the native D2 CLI nor administrator rights are required. The `.d2` source is a temporary intermediate kept in the system temp directory, and the generated page is written to `.d2-page/<slug>/` in your workspace. The page embeds the `.d2` source in a read-only source panel for copying or downloading; in-page text edits are included.

## Product video

https://github.com/user-attachments/assets/d0d8f029-2b6d-4460-913c-ab5466b22572

**[Watch the product tour](docs/media/d2graph-skill-arcade-en.mp4)** · 1 min 12 sec · English narration · subtitles · 1080p

See real interactions: change styles, switch SVG / Sketch, animate connections, edit labels, add branding, and export images and D2 source. Play the video above, or download the MP4 if your viewer does not support inline playback.

## Table of Contents

- [Features](#features)
- [Templates](#templates)
- [Samples](#samples)
- [Installation](#installation)
- [Usage](#usage)
- [Multilingual input](#multilingual-input)
- [The generated page](#the-generated-page)
- [Project layout](#project-layout)
- [Limitations](#limitations)
- [Contributing](#contributing)
- [License](#license)
- [Acknowledgements](#acknowledgements)

## Features

- **13 scenario templates** — buildable `.d2` files, each with a header that states when to use it, the node budget and the rewrite rules.
- **Any input language** — request or source material in Chinese, Japanese, Korean, English or another language; diagram text follows the language of the request. See [Multilingual input](#multilingual-input).
- **One diagram per run** — single artboard, single HTML file, fully offline.
- **Static and animated versions** — both embedded. The page opens static by default; switch with `A`, play or pause with `Space` / `P`, or build with `--animated` to open the animated diagram (flowing lines and icon transfer).
- **Interactive appearance** — SVG or Sketch (hand-drawn) renderer, 9 canvas backgrounds, 9 node border styles, 6 line styles, three zoom modes, fullscreen, in-page text editing, Logo and signature branding, and an in-diagram title toggle.
- **Four-language page UI** — switch page chrome (buttons, tooltips, hints, help, export labels) between English, Simplified Chinese, Japanese and Korean from the top bar; the diagram content itself is not translated.
- **Exports that match the page** — SVG, PNG @1x/@2x/@3x, WebP @2x, JPG @2x; in animated mode also animated SVG and looping GIF (composed in the browser, no native tools).
- **Auto layout polish** — mind maps, swimlanes and layered rows are aligned, evenly spaced and re-routed automatically.
- **Built-in self-test** — drives a headless browser through every export and mode; add `--out` or `--screenshot` to save the results to disk (`--out` writes each board's PNG and SVG plus a ZIP bundle of all boards).

## Templates

| Category | Templates |
|---|---|
| Technical architecture | Layered `layered`, service components `microservices`, deployment `deployment`, data pipeline `data-pipeline`, CI/CD `cicd` |
| Process and interaction | Business flowchart `flowchart`, swimlane `swimlane`, sequence `sequence`, state machine `state-machine` |
| Data and structure | ER diagram `er`, mind map `mindmap`, org chart `org-chart`, roadmap `timeline` |

For help choosing a template, see [references/templates.md](references/templates.md).

## Samples

The 12 cards below are exported from the built-in templates (and their localized sample inputs), each cropped to the most distinctive 16:10 region of its template; the hero is a curated CI/CD sample kept by hand in the Sketch renderer, not a template build. Cards tagged 日本語, 简体中文 or 한국어 use localized sample inputs. Click any image for a larger preview PNG (downscaled to 1200 px); dark mode switches the cards that support it to the Night canvas.

<p align="center">
  <a href="docs/samples/cicd.png"><img src="docs/samples/cards/cicd.png" alt="AI model release CI/CD pipeline blueprint (Sketch renderer)" width="860"></a><br>
  <sub><b>CI/CD pipeline</b> · <code>cicd</code> · Sketch</sub>
</p>

### Technical architecture

<table>
  <tr>
    <td align="center"><a href="docs/samples/layered.png"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/samples/cards/layered-dark.png"><img src="docs/samples/cards/layered.png" alt="Layered architecture sample" width="400"></picture></a><br><sub><b>Layered architecture</b> · <code>layered</code></sub></td>
    <td align="center"><a href="docs/samples/microservices.png"><img src="docs/samples/cards/microservices.png" alt="Microservices architecture sample" width="400"></a><br><sub><b>Microservices architecture</b> · <code>microservices</code></sub></td>
  </tr>
  <tr>
    <td align="center"><a href="docs/samples/deployment.png"><img src="docs/samples/cards/deployment.png" alt="Deployment architecture sample" width="400"></a><br><sub><b>Deployment architecture</b> · <code>deployment</code> · 한국어</sub></td>
    <td align="center"><a href="docs/samples/data-pipeline.png"><img src="docs/samples/cards/data-pipeline.png" alt="Data pipeline sample" width="400"></a><br><sub><b>Data pipeline</b> · <code>data-pipeline</code></sub></td>
  </tr>
</table>

### Process and interaction

<table>
  <tr>
    <td align="center"><a href="docs/samples/flowchart.png"><img src="docs/samples/cards/flowchart.png" alt="Business flowchart sample" width="400"></a><br><sub><b>Business flowchart</b> · <code>flowchart</code> · 日本語</sub></td>
    <td align="center"><a href="docs/samples/swimlane.png"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/samples/cards/swimlane-dark.png"><img src="docs/samples/cards/swimlane.png" alt="Swimlane sample" width="400"></picture></a><br><sub><b>Swimlane</b> · <code>swimlane</code></sub></td>
  </tr>
  <tr>
    <td align="center"><a href="docs/samples/sequence.png"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/samples/cards/sequence-dark.png"><img src="docs/samples/cards/sequence.png" alt="Sequence diagram sample" width="400"></picture></a><br><sub><b>Sequence diagram</b> · <code>sequence</code></sub></td>
    <td align="center"><a href="docs/samples/state-machine.png"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/samples/cards/state-machine-dark.png"><img src="docs/samples/cards/state-machine.png" alt="State machine sample" width="400"></picture></a><br><sub><b>State machine</b> · <code>state-machine</code></sub></td>
  </tr>
</table>

### Data and structure

<table>
  <tr>
    <td align="center"><a href="docs/samples/er.png"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/samples/cards/er-dark.png"><img src="docs/samples/cards/er.png" alt="ER diagram sample" width="400"></picture></a><br><sub><b>ER diagram</b> · <code>er</code></sub></td>
    <td align="center"><a href="docs/samples/mindmap.png"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/samples/cards/mindmap-dark.png"><img src="docs/samples/cards/mindmap.png" alt="Mind map sample" width="400"></picture></a><br><sub><b>Mind map</b> · <code>mindmap</code> · 简体中文</sub></td>
  </tr>
  <tr>
    <td align="center"><a href="docs/samples/org-chart.png"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/samples/cards/org-chart-dark.png"><img src="docs/samples/cards/org-chart.png" alt="Org chart sample" width="400"></picture></a><br><sub><b>Org chart</b> · <code>org-chart</code></sub></td>
    <td align="center"><a href="docs/samples/timeline.png"><img src="docs/samples/cards/timeline.png" alt="Roadmap sample" width="400"></a><br><sub><b>Roadmap</b> · <code>timeline</code></sub></td>
  </tr>
</table>

## Installation

**Requirements:** Node.js 18 or newer (CI tests Node.js 18, 22 and 24). The release zip already bundles `@d2lang/d2` (no `npm install`); the self-test additionally needs Node.js 22+ and a local Chrome, Edge or Chromium.

### Quick install with an AI agent

Paste this into Claude Code, Codex, Cursor, TRAE or any supported agent:

```text
Install d2graph-skill for me by reading https://raw.githubusercontent.com/417294448/d2graph-skill/main/llms.txt
```

The agent confirms global or project scope and the target agents, installs a self-contained copy with `@d2lang/d2` bundled, then verifies it with `node scripts/install.mjs --doctor`.

### Option 1: download the release zip

Download [`d2graph.zip`](https://github.com/417294448/d2graph-skill/releases/latest/download/d2graph.zip) from the [latest stable GitHub Release](https://github.com/417294448/d2graph-skill/releases). The archive contains the ready-to-use `d2graph-skill/` skill folder:

- **Claude.ai**: upload `d2graph.zip` in Claude.ai's Skills settings; see [Use Skills in Claude](https://support.claude.com/en/articles/12512180-use-skills-in-claude) for the current steps.
- **Any coding agent**: extract the archive into the agent's skills directory from the table below, for example `unzip d2graph.zip -d ~/.claude/skills` creates `~/.claude/skills/d2graph-skill/`.
- **Install the release archive to every agent at once** (run from a clone or extracted copy): `node scripts/install.mjs --from-release` downloads the latest zip and installs a self-contained copy; `--from-zip ./d2graph.zip` uses a local archive; add `--force` to replace an existing install.

### Option 2: clone and link

```bash
git clone https://github.com/417294448/d2graph-skill.git
cd d2graph-skill
npm install
```

`node_modules/` is not committed; `npm install` fetches `@d2lang/d2` (pinned to 0.4.0).

Install the skill for your coding agents with the built-in installer:

```bash
# User-level (all projects) for every supported agent
node scripts/install.mjs

# Or a subset / project level (creates the agent skill directories in your project)
node scripts/install.mjs --agent codex,cursor --scope global
node scripts/install.mjs --agent all --scope project --project /path/to/your-project

# Inspect, verify or remove installs
node scripts/install.mjs --status
node scripts/install.mjs --doctor
node scripts/install.mjs --uninstall --agent all
```

The installer symlinks the repository into each agent's skill directory and falls back to a copy when symlinks are unavailable; use `--copy`, `--force` or `--dry-run` as needed. You can also copy or symlink it manually to the paths below.

| Agent / harness | Project-level | User-level |
|---|---|---|
| Claude Code | `.claude/skills/d2graph-skill/` | `~/.claude/skills/d2graph-skill/` |
| OpenAI Codex | `.agents/skills/d2graph-skill/` | `~/.agents/skills/d2graph-skill/` |
| Cursor | `.cursor/skills/d2graph-skill/` | `~/.cursor/skills/d2graph-skill/` |
| Qoder | `.qoder/skills/d2graph-skill/` | `~/.qoder/skills/` or `~/.qoder-cn/skills/` |
| TRAE | `.trae/skills/d2graph-skill/` | `~/.trae/skills/` or `~/.trae-cn/skills/` |
| DeepSeek Harness (dsh) | `.dsh/skills/d2graph-skill/` | `$DSH_HOME/skills/` (default `~/.dsh/skills/`) |
| OpenCode | `.opencode/skills/d2graph-skill/` | `~/.config/opencode/skills/d2graph-skill/` |
| Gemini CLI | `.gemini/skills/d2graph-skill/` | `~/.gemini/skills/d2graph-skill/` |
| GitHub Copilot | `.github/skills/d2graph-skill/` | `~/.copilot/skills/d2graph-skill/` |
| Shared `.agents` (other harnesses) | `.agents/skills/d2graph-skill/` | `~/.agents/skills/d2graph-skill/` |

dsh, OpenCode, Gemini CLI and GitHub Copilot also discover the shared `.agents/skills/` location, so one `--agent codex` or `--agent shared` install is picked up by all of them. Any other harness that reads `SKILL.md` from a custom directory can be pointed at this folder, or simply follow [AGENTS.md](AGENTS.md) and run the CLI scripts.

Start a new session in the agent and ask in natural language, such as "draw this project as an architecture diagram" or "draw a sequence diagram for the login flow" (Codex can also invoke it explicitly with `$d2graph-skill`). The full workflow is documented in [SKILL.md](SKILL.md); [AGENTS.md](AGENTS.md) is the short guide for agents working in this repository.

## Usage

### As a skill

Talk to your coding agent in any language. Requests for an architecture diagram, flowchart, sequence diagram, ER diagram, mind map and so on trigger the skill: it reads your input, selects a template, writes the `.d2` to the temp directory, builds the page into `.d2-page/<slug>/`, and tells you where the HTML file is.

### From the command line

```bash
# Build: single-artboard .d2 -> single-file HTML
# (opens static by default; add --animated to open animated;
#  without --layout the layout-engine declared in the .d2 is used, otherwise elk)
node scripts/build.mjs <input.d2> <output.html>

# Self-test: verifies exports, play/pause, static/animated, SVG/Sketch,
# backgrounds, borders, line styles and GIF composition, and writes images to disk
node scripts/check.mjs <output.html> --out <images-dir> --screenshot <shot.png> --anim
```

| Option | Description |
|---|---|
| `build.mjs --animated` | Open the page on the animated diagram by default |
| `build.mjs --lang <code>` | Explicit diagram language (overrides detection; also `vars.d2-config.data.lang`) |
| `build.mjs --layout <engine>` | Override the layout engine: `elk`, `dagre` or `tala` |
| `build.mjs --pad <px>` | Canvas padding (defaults to `pad` in the `.d2`, otherwise 40) |
| `build.mjs --theme <id>` / `--dark-theme <id>` | D2 theme ids for light and dark diagrams |
| `build.mjs --interval <ms>` / `--duration <ms>` | Animation timing (defaults: 2600 ms / 400 ms) |
| `check.mjs --out <dir>` | Export board PNG, SVG, animated SVG (`--anim`) and ZIP bundle to a directory |
| `check.mjs --screenshot <file>` / `--board <n>` | Capture a page screenshot / choose the board to capture |
| `check.mjs --chrome <path>` | Browser executable for the self-test (also `CHROME_PATH` or `BROWSER_PATH`; otherwise Chrome, Edge or Chromium is auto-detected) |
| `check.mjs --wait <ms>` | Timeout for the in-page self-test result (default 90000 ms) |

Try it:

```bash
node scripts/build.mjs templates/microservices.d2 .d2-page/demo/demo.html
node scripts/build.mjs examples/i18n/hello.ja.d2 .d2-page/demo/hello-ja.html
```

The build receipt reports the artboard size, shape and connection counts, and an estimate of the default "Fit width" zoom. Below 45% the diagram is too wide to read; see "Readability tuning" in [references/templates.md](references/templates.md).

## Multilingual input

The skill is language-agnostic on both sides:

- **You write in any language.** The assistant replies in your language.
- **Diagram text follows your request.** Titles, node labels, connection labels and legends use the language you wrote in, unless you ask for another one. Code identifiers, product names and acronyms stay as they appear in the source.
- **Unicode throughout.** `.d2` files are UTF-8; Chinese, Japanese, Korean, Cyrillic, Greek and other scripts render with the system fonts of the machine that opens the page. The build detects the diagram language (`zh-CN` / `zh-TW`, `ja`, `ko`, `ru`, `ar`, `he`, `el`, `hi`, `th`; other Latin-script text defaults to `en`, non-Russian Cyrillic to `ru`) and applies it to the diagram frame and exported SVGs so Han characters use the right regional glyphs. For ambiguous text (for example French or kanji-only Japanese), set `lang` with `vars.d2-config.data.lang` or `--lang`.
- **ASCII output paths.** The workspace folder and file names use an English kebab-case slug, so they are safe on every file system.
- **Right-to-left scripts** (Arabic, Hebrew) are not re-ordered by D2's layout; keep those labels short. Details are in [references/d2-syntax.md](references/d2-syntax.md).

Sample sources in several languages live in [`examples/i18n/`](examples/i18n/).

## The generated page

- Grid canvas with crop marks showing the export area; canvas size and zoom in the top-left corner.
- `Static` / `Animated` switch (`A`) and canvas background (`B`): `Mist`, `White`, `Sand`, `Mint`, `Night`, `Dots`, `Blueprint`, `Gradient`, `Transparent`. `Night` follows the system dark mode; `Transparent` leaves PNG and WebP unfilled while JPG is always opaque.
- Node border styles (`O`): `Card`, `White card`, `Neon`, `Flat`, `Outline`, `Stacked`, `Wireframe`, `Blueprint`, `Draft`.
- Renderer (`R`): `SVG` or `Sketch`. Both are pre-rendered at build time, switching is instant, and exports follow the current choice (Sketch files use a `-sketch` suffix).
- Line styles (`L`): `Original`, `Solid`, `Dashed`, `Dotted`, `Main path`, `Round`. Exports follow.
- Branding (dock `Branding`): upload a Logo (fitted within 150×40) and enter a signature (20px, 15 font styles covering Chinese, Japanese, Korean and English with Windows and macOS system font stacks), each pinned to a corner. Exports include them; settings are stored in localStorage.
- In-diagram title toggle (dock `Title`, or `T`; `?title=0` in the URL opens it hidden): hides the template's title block and legend and trims the blank space, consistently across the page and every export. Not shown for templates without an in-diagram title (ER diagram, mind map, state machine).
- Text editing (`E` or double-click a label): edit node and connection text in place. Changes live in memory only and are lost on refresh; `Copy` or `Download .d2` in the source panel includes them.
- Export groups: `Vector` (SVG), `Raster` (PNG @1x/@2x/@3x, WebP @2x, JPG @2x) and `Animated` (Animated SVG, GIF; animated mode only, longest side 2400px for large boards, about 8 fps).
- Bottom dock: `Play` (animated mode only) | `Static` / `Animated` | `Background`, `Border`, `Lines`, `Renderer`, `Edit text`, `Title`, `Branding` (on narrow screens these collapse into one `Appearance` button) | `View`, which opens a popover with `Fit width`, `Fit window`, `Actual size` and `Fullscreen`. Press `?` for the shortcut sheet (`A` Static/Animated, `B` Background, `O` Border, `L` Lines, `R` Renderer, `E` Edit text, `T` In-diagram title, `Z` Zoom, `F` Fullscreen, `P` / `Space` Play/Pause); on phones the panels become bottom sheets.
- A `D2 source` panel at the bottom with `Copy` and `Download .d2`; the footer shows the generation time (localized, with time zone), D2 version, layout engine and a GitHub icon link to the project.
- Light and dark themes follow the system; the UI text colors are chosen for WCAG AA contrast on the default light paper and canvas.

## Project layout

```text
SKILL.md                    skill entry point and workflow (Agent Skills standard)
AGENTS.md                   repository guide for coding agents
llms.txt                    one-prompt installation guide read by AI agents
agents/openai.yaml          optional Codex UI metadata
scripts/build.mjs           .d2 -> single-file HTML
scripts/check.mjs           headless-browser self-test and image export
scripts/samples.mjs         regenerate the README sample previews and cards
scripts/install.mjs         install / link the skill for all supported agents, install from a release zip, or run --doctor checks
scripts/package.mjs         build the d2graph.zip release asset (bundles @d2lang/d2)
scripts/zip.mjs             dependency-free ZIP reader/writer used by package.mjs and install.mjs
assets/page.template.html   page template
assets/logo*.svg  favicon.ico official logo (light / dark) and page favicon
templates/                  13 scenario templates
references/                 template selection, extraction, D2 syntax, animation and build pipeline
examples/single-arch.d2     single-artboard example
examples/i18n/              multilingual sample sources (en / zh-CN / ja / ko)
examples/samples/           localized sample sources shown as README cards (ja / zh-CN / ko)
docs/samples/               README sample previews and cards (Night variants where available)
.github/                    issue / PR templates, CI workflow and release-asset workflow
README.{zh-CN,ja,ko}.md     README translations (English is the source of truth)
CHANGELOG.md  CONTRIBUTING.md  CODE_OF_CONDUCT.md  SECURITY.md  LICENSE
```

## Limitations

- Only the WASM renderer is available. Exports are SVG, animated SVG, PNG, WebP and JPG; GIF is composited in the page (256 colors, longest side 2400px, about 8 fps), so its size and sharpness are bounded by the format. A ZIP bundle of the boards is written only by the command-line self-test (`check.mjs --out`). MP4, PDF and PPTX require the native D2 CLI.
- D2 animation is still an alpha feature, so `@d2lang/d2` is pinned to an exact version (`0.4.0`) in `package.json`.
- CJK and other non-Latin text uses system fonts, so PNG and GIF exports may differ slightly between machines.
- Language detection is heuristic: Latin-script languages default to `en`, non-Russian Cyrillic to `ru`, and kanji-only Japanese is reported as Chinese. Set `vars.d2-config.data.lang` or `--lang` when it matters.
- Signature font presets cover Chinese, English, Japanese and Korean; other scripts use the system fallback.
- The generated page UI defaults to English and can be switched to Simplified Chinese, Japanese or Korean in the top bar (remembered per browser); switching changes only page chrome, not diagram content.

## Contributing

Contributions are welcome: templates, language support, bug reports, documentation and translations. Please read [CONTRIBUTING.md](CONTRIBUTING.md) and the [Code of Conduct](CODE_OF_CONDUCT.md) first. Report security issues as described in [SECURITY.md](SECURITY.md); release notes live in [CHANGELOG.md](CHANGELOG.md).

## License

[MIT](LICENSE). `@d2lang/d2` and D2 are distributed under their own licenses (MPL-2.0); see `node_modules/@d2lang/d2/LICENSE.txt` after installing.

## Acknowledgements

Built on [D2](https://d2lang.com) by Terrastruct.
