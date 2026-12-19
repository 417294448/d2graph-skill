# Changelog

All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project aims to follow [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added

- Internationalization: all code comments, CLI messages, page UI, templates and documentation are now in English.
- `README` in English, Simplified Chinese, Japanese and Korean.
- Multilingual input: the skill writes diagram text in the language of the user's request; the build detects the diagram language (`zh-CN` / `zh-TW`, `ja`, `ko`, `ru`, `ar`, `he`, `el`, `hi`, `th`, Latin fallback `en`) and applies it to the diagram frame and exported SVGs, while the page chrome keeps `lang="en"`. Override with `vars.d2-config.data.lang` or `--lang`. Kanji/Hangul in the wide `person` label warning are measured as full-width.
- Multilingual sample sources in `examples/i18n/`.
- Open-source project files: `LICENSE` (MIT), `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `SECURITY.md`, issue and pull request templates, and a CI workflow that builds every template.
- Toolbar "Title" button (and `H`, `?title=0`) to hide the in-diagram title block and legend; page and all exports follow.

### Changed

- `flowchart` and `cicd` templates use the `tala` layout engine; flowchart connection classes are animated and stage 04 has its own background color.
- The in-diagram title toggle moved from the "Branding" panel to its own toolbar button.

### Fixed

- Flowchart stage containers are no longer mistaken for swimlanes.
- Language detection now distinguishes Traditional and Simplified Chinese and requires a meaningful kana/Hangul share before switching language.
- A single stray kana no longer flips Chinese diagrams to Japanese.
- Page UI labels, style preset names and character-width guidance now match across code, docs and translations.
- Signature font presets now include Japanese (Gothic / Mincho) and Korean (Gothic / Myeongjo) in addition to Chinese and English.
- Sequence diagram template rebuilt on the new `sequence-diagram` syntax with `edge-group` phases, unified participant cards, request/response/self/async message classes and an in-diagram title block.

## [0.1.0]

- Initial single-diagram skill: 13 scenario templates, single-file offline HTML page, static and animated modes, SVG and Sketch renderers, exports to SVG, PNG, WebP, JPG, ZIP, animated SVG and GIF.
