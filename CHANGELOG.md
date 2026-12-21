# Changelog

All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project aims to follow [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added

- `.gitattributes` normalizing text files to LF on every platform.
- `package.json` metadata: `license`, `repository`, `homepage`, `bugs`, `keywords` and `engines` (`node >= 18`).
- CI also builds `examples/samples/*.d2`, checks their detected language, and runs on Node 24.
- Right-to-left diagram languages (`ar`, `he`, `fa`, `ur`) get `dir="rtl"` on the diagram frame, title and exported SVG root.

### Changed

- `node_modules/` is no longer committed; run `npm install` after cloning (release archives still bundle `@d2lang/d2`). `@d2lang/d2` is pinned to exactly `0.4.0`.
- `build.mjs` reads `layout-engine`, `pad` and `data.lang` from D2's parsed config instead of regular expressions over the source, so trailing comments, single-line `vars` blocks and markdown text no longer confuse it.
- Strict command-line parsing in `build.mjs`, `check.mjs`, `samples.mjs` and `package.mjs`: `--flag=value` is supported; unknown options, missing values and invalid numbers exit with code 2 instead of being silently misread.
- The page picks the light or dark diagram variant from the active background preset (Night is dark) instead of the OS preference, so light presets stay light on a dark OS.
- Keyboard shortcuts also work on non-Latin keyboard layouts and no longer fire while a select, contenteditable element or modifier combination has focus.
- The footer generation time is stored as ISO 8601 UTC and shown in the UI language with a time zone.
- Templates use internationally recognizable sample content (for example Visa / Mastercard / PayPal, DHL / FedEx / UPS, Slack / PagerDuty, SOC 2 / ISO 27001, Staging / Cleaned / Curated lakehouse layers, vCPU / GB sizing); every in-diagram H1 now equals `vars.title`; README sample images regenerated.
- Documentation (`SKILL.md`, `references/*.md`, READMEs) aligned with the code: layout engines per template, UI and preset names, shortcuts, warning texts, export formats (single-board pages do not offer ZIP; `check.mjs --out` writes it), Latin equivalents for CJK character limits, and generic examples instead of project-specific leftovers.

### Fixed

- `check.mjs` deletes its temporary browser profile, fails when PNG/ZIP dumps time out, and adds timeouts to browser commands.
- `install.mjs --copy` copies only the skill payload (no `.claude/`, `project/`, `.github/` or stray `.d2` files); release downloads have a timeout and size cap, and ZIP extraction rejects path traversal and oversized entries.
- A diagram title such as `__PAYLOAD__` no longer corrupts the generated page.
- Short Chinese text containing `・` or `ー` is no longer detected as Japanese.
- Animated SVG export now includes in-page text edits; zh / ja / ko tooltips show the current `O` shortcut for Border; signature font presets, Sketch and other remaining UI strings are translated.
- `templates/sequence.d2` no longer renders a stray shape; `templates/flowchart.d2` defines `title` / `description` and keeps decision labels inside the diamond.
- `SECURITY.md` points D2 issues to `d2lang/d2`; `CODE_OF_CONDUCT.md` no longer routes conduct reports through the security advisory form.
- Stacked border in the Sketch renderer: the offset ghost card now composes the base shape's absolute `translate()` transform instead of overwriting it, so ghosts stay behind their own nodes instead of piling up at the canvas origin.
- Animated mode on systems with reduced motion (Windows animation effects off, remote desktop): D2's `@media (prefers-reduced-motion: reduce)` rules that disable connection flow and pause board groups are stripped from the embedded animated SVGs, and explicit Animated / renderer / title switches start playback; static remains the reduced-motion default.
- ER, mind map and org chart templates now have animated flow in Animated mode: relationship lines carry `rel_line`, mind-map links `link_line`, and org-chart reporting lines `direct_line` (`animated: true` only, static appearance unchanged).
- Self-test checks that every `path.animated-connection` flow animation exists and is running in Animated mode (`flow:` record; `check.mjs` fails on `flow:fail`).

## [0.2.0] - 2026-12-20

### Added

- Internationalization: all code comments, CLI messages, page UI, templates and documentation are now in English.
- `README` in English, Simplified Chinese, Japanese and Korean.
- Multilingual input: the skill writes diagram text in the language of the user's request; the build detects the diagram language (`zh-CN` / `zh-TW`, `ja`, `ko`, `ru`, `ar`, `he`, `el`, `hi`, `th`, Latin fallback `en`) and applies it to the diagram frame and exported SVGs, while the page chrome defaults to `lang="en"` and offers an independent four-language UI switcher. Override with `vars.d2-config.data.lang` or `--lang`. Kanji/Hangul in the wide `person` label warning are measured as full-width.
- Multilingual sample sources in `examples/i18n/`.
- Open-source project files: `LICENSE` (MIT), `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `SECURITY.md`, issue and pull request templates, and a CI workflow that builds every template.
- Toolbar "Title" button (and `T`, `?title=0`) to hide the in-diagram title block and legend; page and all exports follow.
- Multi-agent support: the skill now follows the open Agent Skills standard and installs into Claude Code, OpenAI Codex, Cursor, Qoder, TRAE, DeepSeek Harness (dsh), OpenCode, Gemini CLI and GitHub Copilot, or the shared `.agents/skills` convention. Added `scripts/install.mjs` (user/project scope, link with copy fallback, `--status` / `--uninstall` / `--dry-run`), a root `AGENTS.md` guide, and optional Codex metadata in `agents/openai.yaml`.
- Release archive distribution: `scripts/package.mjs` builds `d2graph.zip` reproducibly (root folder `d2graph-skill/` with `@d2lang/d2` bundled, so no `npm install` is needed); `.github/workflows/release.yml` runs on `v*` tags, verifies the archive and installer, and creates the GitHub Release with generated release notes and `d2graph.zip` attached (tags containing a hyphen are published as pre-releases). `scripts/install.mjs` gains `--from-release` and `--from-zip <file>` to install from a release archive, and `scripts/zip.mjs` provides a dependency-free ZIP reader/writer.
- Signature font presets now include Japanese (Gothic / Mincho) and Korean (Gothic / Myeongjo) in addition to Chinese and English.
- Generated pages now link to the GitHub project from the footer next to the build metadata.
- Official d2graph-skill logo in the README files and in the generated page header and footer.
- Generated pages now embed a multi-size `favicon.ico` (16 / 32 / 48 / 64 px) as a data URI so the browser-tab icon works offline in the single-file HTML.
- Four-language top-bar UI switcher (English / Simplified Chinese / Japanese / Korean) for page chrome, tooltips, hints, help and export labels; the choice is remembered per browser, updates `<html lang>`, keeps the diagram / export language independent, and does not translate diagram content.

### Changed

- `SKILL.md` frontmatter `description` trimmed to fit the Agent Skills limit (≤ 1024 characters), and the workflow wording is tool-neutral (path resolution, file tools, shells, browsers, and delivery links that work in every supported agent).
- `flowchart` and `cicd` templates use the `tala` layout engine; flowchart connection classes are animated and stage 04 has its own background color.
- The in-diagram title toggle moved from the "Branding" panel to its own toolbar button.
- Keyboard shortcuts now use direct mnemonics: `A` Static / Animated, `B` Background, `O` Border, `L` Lines, `R` Renderer, `E` Edit text, `T` In-diagram title, `Z` Zoom, `F` Fullscreen, and `P` / `Space` Play / Pause; help sheet, tooltips and docs updated in all four UI languages.
- Sequence diagram template rebuilt on the new `sequence-diagram` syntax with `edge-group` phases, unified participant cards, request/response/self/async message classes and an in-diagram title block.
- The footer links to the GitHub repository through the GitHub mark icon instead of showing the repository URL as text.

### Fixed

- Flowchart stage containers are no longer mistaken for swimlanes.
- `build.mjs` now polyfills `globalThis.crypto` inside D2's worker thread on Node 18, so the Node 18 CI matrix builds every template instead of failing with "globalThis.crypto is not available".
- Language detection now distinguishes Traditional and Simplified Chinese and requires a meaningful kana/Hangul share before switching language.
- A single stray kana no longer flips Chinese diagrams to Japanese.
- Page UI labels, style preset names and character-width guidance now match across code, docs and translations.
- In-diagram markdown title lines are now centered inside their title block (including static, Sketch, dark and animated SVGs).
- Neon border style on sequence diagrams: the title block and phase group backgrounds now keep their original paint, and all participant headers receive the same dark neon card style.
- Widened the Export group labels (Vector / Raster / Animated) so English headings are no longer overlapped by the export buttons.
- The Branding popover no longer overflows in English: the Logo / Signature position label now stacks above the full-width four-corner selector so all buttons stay inside the panel.

## [0.1.0]

### Added

- Initial single-diagram skill: 13 scenario templates, single-file offline HTML page, static and animated modes, SVG and Sketch renderers, exports to SVG, PNG, WebP, JPG, ZIP, animated SVG and GIF.

[Unreleased]: https://github.com/417294448/d2graph-skill/compare/v0.2.0...HEAD
[0.2.0]: https://github.com/417294448/d2graph-skill/releases/tag/v0.2.0
