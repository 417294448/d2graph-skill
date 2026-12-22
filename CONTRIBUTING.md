# Contributing to d2graph-skill

Thanks for your interest in improving `d2graph-skill`. This project is a portable skill that follows the Agent Skills standard (usable in Claude Code, OpenAI Codex, Cursor, Qoder, TRAE and other compatible agents) that turns one input into one D2 diagram and a single offline HTML page. Contributions of every size are welcome: bug reports, new or improved templates, language support, documentation and translations.

By participating you agree to follow the [Code of Conduct](CODE_OF_CONDUCT.md).

## Ways to contribute

- **Report a bug** using the "Bug report" issue form. Include the `.d2` source (or the template name), the build receipt, your OS, Node.js version and browser.
- **Propose a feature or template** using the "Feature request" issue form. Describe the scenario the diagram answers and an example input.
- **Improve docs or translations.** The README exists in English, Simplified Chinese, Japanese and Korean. English is the source of truth.
- **Send a pull request.** For anything larger than a small fix, open an issue first so we can agree on the approach.

## Development setup

Requirements: Node.js 18+ for building (CI tests Node.js 18, 22 and 24). Node.js 22+ and a local Chrome, Edge or Chromium for the self-test.

```bash
git clone https://github.com/417294448/d2graph-skill.git
cd d2graph-skill
npm install
```

`node_modules/` is git-ignored and not committed, so run `npm install` after cloning; release zips bundle `node_modules/@d2lang/d2`, so extracted copies need no install.

Build a template and open the result:

```bash
node scripts/build.mjs templates/layered.d2 .d2-page/dev/layered.html
```

Run the self-test on a built page:

```bash
node scripts/check.mjs .d2-page/dev/layered.html --out .d2-page/dev/images --screenshot .d2-page/dev/shot.png --anim
```

`.d2-page/` is git-ignored; never commit generated pages or images.

Build and test the release archive:

```bash
node scripts/package.mjs                 # writes dist/d2graph.zip and prints its SHA-256
node scripts/install.mjs --from-zip dist/d2graph.zip --agent all --scope project --project /tmp/d2graph-check
node scripts/install.mjs --doctor --agent all --scope project --project /tmp/d2graph-check
```

The archive keeps the `d2graph-skill/` folder at its root (the layout Claude.ai expects for manual skill upload) and bundles `node_modules/@d2lang/d2`, so an extracted copy builds without `npm install`. The build is reproducible: the same tree always produces identical bytes (timestamps default to a fixed UTC epoch; set `SOURCE_DATE_EPOCH` to override). Never commit `dist/` or the generated zip.

### README samples

The README Samples section is generated from `templates/*.d2` and the localized sources in `examples/samples/`:

```bash
node scripts/samples.mjs                 # all 13 samples
node scripts/samples.mjs --only er,cicd  # a subset
```

For each generated sample the script builds the page, exports the board at @2x on the default canvas and on the Night canvas, writes the preview (downscaled to 1200 px) to `docs/samples/<id>.png`, and cuts a 16:10 card from the region listed in `SAMPLES` to `docs/samples/cards/<id>.png` plus `<id>-dark.png`. Samples marked `dark: false` skip the Night card because that palette leaves their connector label pills unreadable. The `cicd` hero is a curated MLOps sketch export kept in place (`custom: true`), so the script skips it. Update `SAMPLES` when a template's layout or wording changes so the crops stay clean.

### Releases

1. Update `CHANGELOG.md` and the `version` in `package.json`.
2. Commit, then create and push a `v*` tag matching that version, for example `git tag -a v0.2.0 -m "v0.2.0" && git push origin v0.2.0`.
3. `.github/workflows/release.yml` runs on the tag: it checks the tag matches `package.json`, builds `d2graph.zip` twice to verify reproducibility, checks the archive and installer, then creates the GitHub Release with `--generate-notes` and attaches `d2graph.zip`. Tags with a hyphen (for example `v0.3.0-beta.1`) are published as pre-releases and never marked latest.

## Project layout

| Path | Purpose |
|---|---|
| `SKILL.md` | Skill entry point and workflow read by the assistant (Agent Skills standard) |
| `AGENTS.md` | Short repository guide for coding agents |
| `agents/openai.yaml` | Optional Codex UI metadata |
| `scripts/build.mjs` | `.d2` to single-file HTML, post-processing of layouts and routes |
| `scripts/check.mjs` | Headless-browser self-test and image export |
| `scripts/samples.mjs` | Regenerates the README sample previews and cards |
| `scripts/install.mjs` | Install / link the skill for all supported agents, or install from a release zip |
| `scripts/package.mjs` | Build the `d2graph.zip` release asset (bundles `@d2lang/d2`) |
| `scripts/zip.mjs` | Dependency-free ZIP reader/writer shared by `package.mjs` and `install.mjs` |
| `assets/page.template.html` | The page shell, UI and in-page self-test hook |
| `templates/*.d2` | The 13 scenario templates |
| `references/*.md` | Template selection, extraction, D2 syntax, animation and pipeline notes |
| `examples/` | Single-artboard example and multilingual samples |
| `examples/samples/` | Localized sample sources (`ja` / `zh-CN` / `ko`) shown as README cards |
| `docs/samples/` | README sample previews and 16:10 cards, including the dark-mode variants |

## Guidelines

### Language

All code comments, commit messages, documentation and English UI source strings are written in **English**. The page template also carries translations for the four UI languages (English / Simplified Chinese / Japanese / Korean); when adding or changing a visible UI string, add it to all four dictionaries in `assets/page.template.html` and keep the self-test language check green. The README has translations; if you change `README.md`, update the translated READMEs or note in your pull request which ones are outdated so maintainers and translators can follow up.

Diagram content in `templates/` is English sample text. At run time the skill writes diagram text in the language of the user's request, so templates must not depend on English wording (for example, do not detect nodes by their label text).

### Templates

- A template must be a single artboard (`layers`, `scenarios` and `steps` are rejected by the build).
- Keep the header comment accurate: when to use it, node budget and rewrite rules. Diagram text follows the language of the request (see `SKILL.md`), so templates must not depend on English wording.
- Keep label lines within the card width. D2 does not wrap text; a CJK character is about twice as wide as a Latin character.
- Before opening a pull request, build the template, check the shape and connection counts, and look at the page. If the default fit-width zoom drops below 45% the receipt warns you.
- Do not rename ids or classes that `build.mjs` relies on (for example the `stage_grid` class in `flowchart.d2`, or the top-level `title` / `header` markdown block used by the title toggle) without updating the build script and the self-test.

### Scripts and page

- Keep `build.mjs` dependency-free apart from `@d2lang/d2`, and keep `install.mjs`, `package.mjs` and `zip.mjs` dependency-free.
- Keep `SKILL.md` frontmatter within the Agent Skills spec (`name` ≤ 64 chars, `description` ≤ 1024 chars) and keep the workflow tool-neutral so every supported agent can follow it.
- The page must stay a single offline file: no CDN links, no network requests.
- If you add a page feature, extend the in-page self-test and the parser in `check.mjs` so regressions are caught.
- The page and every export (SVG, PNG, WebP, JPG, animated SVG, GIF, and the `check.mjs --out` ZIP bundle) must agree about what the user sees.

### Commits and pull requests

- Use focused commits with a clear subject in the imperative mood, for example `fix: keep swimlane header out of lane detection`.
- Fill in the pull request template: what changed, why, how you tested it (templates built, self-test output), and screenshots for visual changes.
- Do not include generated output, `node_modules`, or temporary `.d2` files.

## Adding or updating a translation

1. Copy `README.md` to `README.<language-code>.md` (use the BCP 47 code, e.g. `README.fr.md`).
2. Translate the text, keep headings, links and code blocks aligned with the English version.
3. Add the language to the switcher line at the top of every README.
4. Mention the new file in your pull request.

## Reporting security issues

Please do not file public issues for vulnerabilities. See [SECURITY.md](SECURITY.md).

## License

By contributing you agree that your contributions are licensed under the [MIT License](LICENSE).
