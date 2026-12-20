# Changelog

All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project aims to follow [Semantic Versioning](https://semver.org/).

## [0.2.0] - 2026-12-20

### Added

- Internationalization: all code comments, CLI messages, page UI, templates and documentation are now in English.
- `README` in English, Simplified Chinese, Japanese and Korean.
- Multilingual input: the skill writes diagram text in the language of the user's request; the build detects the diagram language (`zh-CN` / `zh-TW`, `ja`, `ko`, `ru`, `ar`, `he`, `el`, `hi`, `th`, Latin fallback `en`) and applies it to the diagram frame and exported SVGs, while the page chrome defaults to `lang="en"` and offers an independent four-language UI switcher. Override with `vars.d2-config.data.lang` or `--lang`. Kanji/Hangul in the wide `person` label warning are measured as full-width.
- Multilingual sample sources in `examples/i18n/`.
- Open-source project files: `LICENSE` (MIT), `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `SECURITY.md`, issue and pull request templates, and a CI workflow that builds every template.
- Toolbar "Title" button (and `H`, `?title=0`) to hide the in-diagram title block and legend; page and all exports follow.
- Multi-agent support: the skill now follows the open Agent Skills standard and installs into Claude Code, OpenAI Codex, Cursor, Qoder, TRAE, DeepSeek Harness (dsh), OpenCode, Gemini CLI and GitHub Copilot, or the shared `.agents/skills` convention. Added `scripts/install.mjs` (user/project scope, link with copy fallback, `--status` / `--uninstall` / `--dry-run`), a root `AGENTS.md` guide, and optional Codex metadata in `agents/openai.yaml`.
- Release archive distribution: `scripts/package.mjs` builds `d2graph.zip` reproducibly (root folder `d2graph-skill/` with `@d2lang/d2` bundled, so no `npm install` is needed); `.github/workflows/release.yml` runs on `v*` tags, verifies the archive and installer, and creates the GitHub Release with generated release notes and `d2graph.zip` attached (tags containing a hyphen are published as pre-releases). `scripts/install.mjs` gains `--from-release` and `--from-zip <file>` to install from a release archive, and `scripts/zip.mjs` provides a dependency-free ZIP reader/writer.

### Changed

- `SKILL.md` frontmatter `description` trimmed to fit the Agent Skills limit (≤ 1024 characters), and the workflow wording is tool-neutral (path resolution, file tools, shells, browsers, and delivery links that work in every supported agent).
- `flowchart` and `cicd` templates use the `tala` layout engine; flowchart connection classes are animated and stage 04 has its own background color.
- The in-diagram title toggle moved from the "Branding" panel to its own toolbar button.
- Keyboard shortcuts now use direct mnemonics: `A` Static / Animated, `B` Background, `O` Border, `L` Lines, `R` Renderer, `E` Edit text, `T` In-diagram title, `Z` Zoom, `F` Fullscreen, and `P` / `Space` Play / Pause; help sheet, tooltips and docs updated in all four UI languages.

### Fixed

- Flowchart stage containers are no longer mistaken for swimlanes.
- `build.mjs` now polyfills `globalThis.crypto` inside D2's worker thread on Node 18, so the Node 18 CI matrix builds every template instead of failing with "globalThis.crypto is not available".
- Language detection now distinguishes Traditional and Simplified Chinese and requires a meaningful kana/Hangul share before switching language.
- A single stray kana no longer flips Chinese diagrams to Japanese.
- Page UI labels, style preset names and character-width guidance now match across code, docs and translations.
- Signature font presets now include Japanese (Gothic / Mincho) and Korean (Gothic / Myeongjo) in addition to Chinese and English.
- Sequence diagram template rebuilt on the new `sequence-diagram` syntax with `edge-group` phases, unified participant cards, request/response/self/async message classes and an in-diagram title block.
- Generated pages now link to the GitHub project from the footer next to the build metadata.
- Added the official d2graph-skill logo to the README files and to the generated page header and footer.
- Generated pages now embed a multi-size `favicon.ico` (16 / 32 / 48 / 64 px) as a data URI so the browser-tab icon works offline in the single-file HTML.
- The footer links to the GitHub repository through the GitHub mark icon instead of showing the repository URL as text.
- In-diagram markdown title lines are now centered inside their title block (including static, Sketch, dark and animated SVGs).
- Fixed the Neon border style on sequence diagrams: the title block and phase group backgrounds now keep their original paint, and all participant headers receive the same dark neon card style.
- Widened the Export group labels (Vector / Raster / Animated) so English headings are no longer overlapped by the export buttons.
- Added a four-language top-bar UI switcher (English / Simplified Chinese / Japanese / Korean) for page chrome, tooltips, hints, help and export labels; the choice is remembered per browser, updates `<html lang>`, keeps the diagram / export language independent, and does not translate diagram content.
- Fixed the Branding popover overflowing in English: the Logo / Signature position label now stacks above the full-width four-corner selector so all buttons stay inside the panel.

## [0.1.0]

- Initial single-diagram skill: 13 scenario templates, single-file offline HTML page, static and animated modes, SVG and Sketch renderers, exports to SVG, PNG, WebP, JPG, ZIP, animated SVG and GIF.
