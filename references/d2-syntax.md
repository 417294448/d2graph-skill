# D2 syntax cheat sheet and pitfalls

Based on D2 v0.11.0 (`@d2lang/d2` built-in WASM). Full docs: https://d2lang.com/tour/intro/

## Shapes

```d2
x                          # node
pg: PostgreSQL             # key: label
Cloud: Cloud {shape: hexagon} # specify shape (also Cloud.shape: cloud)
a; b; c                    # semicolon: multiple nodes on one line
```

- Default shape is `rectangle`.
- Common `shape`s: `rectangle` `square` `page` `parallelogram` `document` `cylinder` `queue` `package` `step` `callout` `stored-data` `person` `diamond` `oval` `circle` `hexagon` `cloud` `text` `image` `sequence-diagram` `sql-table` `class`.
- `shape: image` requires an image source: set `icon` or `shape.src` (an inline data URI keeps the page self-contained); otherwise validation fails with `image shape requires "shape.src" or "icon"`.
- Since v0.11, underscored forms like `stored_data` / `sequence_diagram` / `sql_table` are deprecated (validation reports a warning and the build prints it; removed in D2 1.0); use the hyphenated form uniformly.
- `circle`/`square` keep a 1:1 aspect ratio.
- A `person`'s head is an ellipse whose width scales with the label: labels longer than 3 CJK characters (or about 7 Latin characters) squash the figure, and shrinking `font-size` or specifying `width`/`height` can't save it. For long labels, switch to `shape: rectangle` (keeping the actor colors and rounded corners), or shorten the label.
- Global rule for `cylinder` labels (applies to all templates, including exception templates with their own classes): keep text on the straight barrel as much as possible; it must not overlap the top or bottom ellipse. Cylinder text is positioned low: the top and bottom each occupy a fixed `ry = 24` ellipse (independent of width), the straight "belly" is only `height - 48`, and D2 shifts the text block down by about 13px relative to the node centerline. An explicitly small `height` makes text press into the bottom ellipse: a single line needs `≥ 92` (recommended 96), two lines need `≥ 112` (recommended 120), three lines need `≥ 149` (+37 per extra line, recommended +8 more); without `height`, D2 sizes it automatically to fit the text (about 113–118 for one line, 129–134 for two lines), so text naturally sits in the belly. Template-specific cylinder classes (such as `store`, `db_node`) follow the same rule; `build.mjs` warns on `class: store` / `shape: cylinder` nodes whose height is too small.
- Keys are case-insensitive; `x` and `X` are the same node.

## Connections

```d2
a -> b                 # one-way
a <- b
a <-> b
a -- b                 # no arrowhead
a -> b: label
a -> b -> c: label     # chain (label applies to each segment)
a -> b: label {
  style.stroke: red
}
high -> ec2 <- low: managed   # multiple endpoints
```

- Connections must reference keys, not labels.
- Duplicate connections add multiple connections instead of overwriting.
- Cycles are allowed.
- **Prefer two independent connections for round trips** (`a -> b: Request` and `b -> a: Response`), each labeling its own direction; use `<->` only when they truly must be merged, or when the reverse line would detour noticeably. Two opposite lines between the same pair of nodes may have labels very close or overlapping under D2 native rendering; when necessary, shorten labels, move explanations into the node's second line, or switch to `<->`.
- Arrowhead types: default `triangle`; you can set `shape` on `source-arrowhead` / `target-arrowhead`: `triangle` `arrow` `diamond` `circle` `box` `cf-one` `cf-many` `cross`, etc.
- Referencing an existing connection: `(a -> b)[0].style.stroke: red` (numbered by creation order).
- Connection to connection (the docs' `connecting-to-connections` case `(a -> b)[0] -> (c -> d)[0]`, branches attached to a connection) needs a newer D2 build; this skill's built-in WASM v0.11.0 validation reports `unexpected text after map key` and does not support it.
- Connection styling is natively supported: `style.stroke` / `stroke-width` / `stroke-dash` (dashed, rendered as `stroke-dasharray`); nodes can use `stroke` + `stroke-width` + `border-radius` to draw rounded colored borders; in the page, `O` switches border style and `L` switches line style.

## Containers and nesting

```d2
cloud: Cloud {
  aws: AWS {
    lb: Load balancer
    db: Database
  }
}
aws.lb -> aws.db
```

- `a.b.c` references nested nodes.
- In D2 v0.11 the `_` parent shorthand does not work inside a container (`db -> _` fails validation with `field key must contain more than underscores`); reference the parent by its full id from outside the container instead, e.g. `cloud: Cloud { db: Database }` then `cloud.db -> cloud`.
- Containers support `label`, `direction`, `near`, `grid-rows`/`grid-columns`, etc.

## Text and code blocks

```d2
title: |md
  # Title
  - List
| { near: top-center }

code: |go
  fmt.Println("hi")
|

f: |latex
  \frac{a}{b}
|
```

- Markdown blocks render as text by default; to use one as a node: `title.shape: rectangle`.
- Supports `md`/`markdown`, `tex`/`latex`, `js`, `go`, `py`, `ts`, `rb`; other languages highlight as plain text.
- `shape: text` is for plain-text titles (no frame), often paired with `near: top-center`.
- `\n` breaks lines in ordinary labels.

## Styles

Set on nodes, connections, or containers:

```d2
x.style.fill: "#ffe8cc"
x.style.stroke: red
x.style.stroke-width: 2
x.style.stroke-dash: 3       # 0–10
x.style.opacity: 0.25        # 0–1
x.style.border-radius: 8     # ≥ 0 (no upper bound; the rendered radius is still limited by the shape height)
x.style.font-size: 16        # 8–100
x.style.font-color: red
x.style.bold: true
x.style.italic: true
x.style.underline: true
x.style.shadow: true
x.style.multiple: true       # stacked effect (storage/page)
x.style.3d: true             # rectangle/square/hexagon only
x.style.double-border: true
x.style.fill-pattern: dots   # dots|lines|grain|paper|none
x.style.text-transform: uppercase
x.style.animated: true       # node/connection flow animation
x.style.font: mono
```

- Colors support CSS color names, hex (hex must be quoted), and some gradients: `"linear-gradient(#f69d3c, #3f87a6)"`.
- Root-level background/border: `style.fill`, `style.stroke`, etc. written at top level (applies to the canvas).
- Global default styles via globs: `*.style.fill: white`, or `*.style.opacity: 0.25`.

## Themes

```d2
vars: {
  d2-config: {
    theme: 0          # 0 = Neutral Default; names like "Terminal" also work
    dark-theme: 200   # dark theme; the page follows the system color scheme
  }
}
```

- Built-in 300+ themes (Terminal, etc.) and 200-series dark themes; the build script defaults to theme 0 / dark 200.
- `theme-overrides` can change theme colors (rarely used).

## Classes, globs, variables, imports

```d2
classes: {
  hot: { style.fill: "#ffe8cc" }
}
x.class: hot
y.class: [hot; other]      # multiple classes applied left to right

# glob: applies to all matching nodes
*.style.font-size: 14
*.style.opacity: 0.3        # batch-set opacity
**.*                         # recursive

# variables and substitution
vars: { color: "#ffe8cc" }
a.style.fill: ${color}

# imports (WASM supports mapping files via fs, but this skill's single-file build only reads a single .d2)
# external imports are not recommended in the page workflow
```

- Globs can batch-modify styles, e.g. `*.style.opacity: 0.3` dims the whole diagram.
- Connections can also be modified via globs, but endpoint references must use full IDs.

## Grids

```d2
grid: {
  grid-columns: 2
  grid-gap: 20
  a; b; c; d
}
```

- `grid-rows` / `grid-columns` control fill direction (whichever is written first is the main direction).
- `grid-gap` / `horizontal-gap` / `vertical-gap`. When connections between adjacent nodes inside a container carry labels, use `vertical-gap` 64–80 and `horizontal-gap` 72–96; only unlabeled pure chains use 20–28.
- Grids can contain containers, sequence diagrams, etc.
- Grids place children in written order; to fix vertical order, use `grid-rows: N` (N = number of child nodes).
- Skill layout convention (not a D2 parser restriction): avoid using a node that is itself a direct grid cell as a connection endpoint (it breaks the layout); connect to the grid container, to nodes nested inside container cells, or wrap connected nodes in row containers.

## Sequence diagrams and tables

```d2
orders: {
  shape: sequence-diagram
  client -> api: Place order
  api -> db: Write
  api -> client: Return
}

users: {
  shape: sql-table
  id: int {constraint: primary-key}
  email: text {constraint: unique}
}
```

- Order within a sequence diagram is drawing order; nested objects without connections are notes. When the whole diagram is a sequence diagram, write `shape: sequence-diagram` at the top level (see `templates/sequence.d2`). The legacy `sequence_diagram` shape is deprecated and will be removed in D2 1.0; group phases with containers that set `shape: edge-group` (the template uses `class: seq_group`).
- Participant headers in sequence diagrams share a uniform appearance: use the `seq_*` card classes in `templates/sequence.d2` (`seq_caller`, `seq_purple`, `seq_rose`, `seq_orange`, `seq_green`, `seq_teal`, `seq_slate`), same-spec rounded rectangle cards (2px stroke, 8px radius, 13px regular text, no shadow), distinguished by fill / font color only; use single-line labels to avoid uneven top alignment from different header heights (cylinder/person, etc.). The new `sequence-diagram` syntax renders connection labels at 18px by default and bolds headers; per-connection `style.*` and `class:` do work on messages, but the reason to use the `seq_*` message classes is to keep all message labels at 13px with the template colors defined in one place: give messages `class: seq_req` (indigo solid), `class: seq_res` (teal dashed return with arrowhead), `class: seq_self` (orange self-call) or `class: seq_async` (indigo dashed, animated async push); the template classes set 13px labels and the template colors, number labels as `"1. ..."`, and use `#FFFFFF` for `N7` to guarantee a white label background. `build.mjs` warns when a message has no `seq_*` class and when top-level participants are not single-line `seq_*` card classes.
- Each field value in `sql-table` is its type; constraints use `{constraint: primary-key|foreign-key|unique}` (the underscore form is deprecated).
- Connections can point to specific columns (ELK/TALA), e.g. `orders.user_id -> users.id`.

## Positioning, sketch, interaction

- `near`: place titles/legends/notes at canvas edges (`top-center`, `bottom-center`, `left-center`, etc.) or next to another node (TALA).
- TALA supports `top` / `left` to lock positions; this skill defaults to ELK for stability.
- Layout engines: `elk` is for architecture, deployment, high-density topology, field-level ports, containers and grids; `dagre` is for linear steps, conditional branches, fallbacks, state machines, and swimlanes; `tala` is for the org-chart, data-pipeline, deployment, microservices, flowchart and CI/CD templates (fixed in the templates; CI/CD keeps its four-stage grid plus platform base), and is only a fallback for other architecture diagrams when too wide — it is random and may change main chain direction. Declare it in `vars.d2-config.layout-engine`; `build.mjs` reads it when `--layout` is not passed.
- Don't change a template's default engine just for consistency: for non-template-default linear pipeline diagrams, try Dagre only when the main chain is clearly linear and ELK is unclear; for architecture diagrams, try TALA only when it's still too wide after simplifying the structure. After switching, you must rerun `check.mjs` and inspect the full PNG.
- `sketch` (hand-drawn) is pre-rendered by the build script as both SVG / Sketch versions at once using render options; switch with `R` in the page, no `.d2` configuration needed.
- `tooltip` / `link` are for interaction: D2 renders a tooltip as an SVG `<title>` plus a small icon on the shape. This pipeline never enables `forceAppendix` (no `force-appendix`), so tooltips do not become a numbered appendix; tooltip text never rasterizes into PNG / WebP / JPG. Avoid relying on them in page-export scenarios unless necessary.

## Composition keywords

This skill generates only one diagram at a time: **do not use `layers` / `scenarios` / `steps`**; `build.mjs` errors out immediately when multi-artboard syntax is detected. D2's multi-artboard capability is unrelated to this workflow and is not covered here.

## Reserved-word pitfalls (important)

The following words cannot be used directly as node keys (they are parsed as properties, or conflict with connection syntax):

`label` `style` `icon` `link` `tooltip` `near` `shape` `width` `height` `class` `direction` `top` `left` `grid-rows` `grid-columns` `grid-gap` `horizontal-gap` `vertical-gap` `source-arrowhead` `target-arrowhead` `constraint` `layers` `scenarios` `steps` `classes` `vars`, etc.

- If you really need a node with that name, quote it or change the ID (e.g. `mcp_icon`), and let the label show the localized text.
- In `.d2`, `icon: xxx` is treated as an image path even if xxx isn't a URL; the browser will request that path, and the page self-check reports missing resources. The build script also warns about non-embedded resources.

## Common syntax pitfalls

- **Do not include a BOM in the file**: tools like PowerShell `Set-Content` write a BOM, and D2 parses the first line `vars:` as a stray node, causing a shape count explosion and the title falling back to the filename. `build.mjs` strips the BOM automatically when reading, but other validation tools still trip on it.
- **Comments are `#` only**: `//` is not a comment; `// explanatory text` is treated as a node, causing a shape count explosion and an abnormally wide canvas (measured: a 4-column diagram stretched beyond 8000px wide). `build.mjs` errors out directly if it detects a shape starting with `//`.
- Hex colors must be quoted: `style.fill: "#ffe8cc"` (otherwise everything after `#` is treated as a comment).
- Handle `#` inside connection labels too (quote it or avoid it).
- Node keys support spaces (`a shape`), but to avoid reference ambiguity, prefer English IDs + labels in the language of the request.
- When overriding styles, write node paths in full (nested nodes use `a.b.c.style.fill`); reference existing connections with `(a -> b)[0]` — even if there's only one, write `[0]`.
- `*.style.opacity: 0.3` applies to all nodes in the current scope; to exclude a node, explicitly set it back to `1`.
- Changing a node's fill overrides the theme color; to revert, use `style.fill: transparent` or reset to a specific color.

## Multilingual text

- `.d2` files are UTF-8; labels may use any script (Chinese, Japanese, Korean, Cyrillic, Greek, Arabic, Hebrew, etc.). Write diagram text in the language of the user's request unless asked otherwise.
- Use ASCII identifiers for node keys and classes (`user`, `order_service`), and put the localized words in labels. This keeps references, globs and `--layout` patterns predictable.
- **Fonts**: the page adds no web fonts of its own (page chrome uses system font stacks). D2 embeds a Latin subset of Source Sans Pro in each rendered SVG but no CJK glyphs, so non-Latin text falls back to the system fonts of the machine opening the page. PNG and GIF exports may therefore differ slightly between machines; SVG keeps the text and stays portable.
- **Full-width widths**: CJK and Hangul characters are roughly twice as wide as Latin letters. Size node `width`/`height` for them when you pre-size cards; `build.mjs` counts CJK and Hangul characters as full-width in its wide `person` label warning (other label sizes are measured by D2 itself).
- **Diagram language**: `build.mjs` detects the diagram language from the diagram text and applies it to the diagram frame and exported SVGs. The page chrome defaults to English (`<html lang="en">`) and can be switched between English, Simplified Chinese, Japanese and Korean from the top bar; switching only translates page UI, never the diagram content, and updates `<html lang>` for the page while `#frame` keeps the diagram language. Detection returns `zh-CN` or `zh-TW` (by Traditional vs Simplified character counts), `ja`, `ko`, `ru`, `ar`, `he`, `el`, `hi`, `th`, or falls back to `en` for Latin-script text (other Cyrillic languages such as Ukrainian or Serbian also resolve to `ru` unless overridden). Kana selects Japanese and Hangul selects Korean over Han characters, but a stray kana inside Chinese text needs a meaningful share to flip the page: Japanese needs at least two kana (the shared middle dot `・` U+30FB and prolonged sound mark `ー` U+30FC are excluded) and at least 1/10 of the Han count, and Hangul likewise needs at least 1/10 of the Han count. For ambiguous cases (Latin-script languages other than English, kanji-only Japanese without kana) set `lang` explicitly via `vars.d2-config.data.lang` (for example `data: { lang: fr }`) or `--lang fr`.
- **Right-to-left scripts** (Arabic, Hebrew; RTL diagram languages `ar`, `he`, `fa`, `ur`): the page sets `dir="rtl"` on the diagram frame, title, and exported SVG root. D2's layout does not re-order or shape runs for bidi. Keep RTL labels short (ideally a single line or a single word with numbers/identifiers), and avoid mixing RTL text with long Latin sequences in one label; put longer explanations in the delivery notes instead.
- **Output paths stay ASCII**: workspace folder and file names should use an English kebab-case slug (for example `order-flow`, `architecture-overview`), so they are safe on every file system and shell.
