# Extracting nodes and connections for a diagram from input

The goal is not to "draw all the information" but to let **one diagram** answer one question: what this is, what it consists of, and how it flows. Produce only one diagram at a time; don't plan multiple artboards (root/layers/scenarios/steps).

Before extraction, first select a template per `templates.md`: the template determines what to extract (service architecture extracts modules and calls, ER diagrams extract tables and foreign keys, sequence diagrams extract participants and messages, flowcharts extract steps and decisions...); the reading and mapping rules below are generic supplements.

## Budget

The following are generic budgets; when the chosen template's file header specifies a budget, the template takes precedence.

- Nodes per diagram: **8–25**, containers nested no more than 3 levels; if over 40, switch to a more focused perspective.
- Relationships/connections: **1–2 main lines**, branches no more than 4–6.
- Single-board size: the build script warns when a board exceeds 100 shapes.

## Code repository

**Look for existing architecture docs first**

Many repositories already have architecture notes; reading them before reading code saves most of the time:

- `README.md` sections such as "code entry points", "directory overview", "startup and configuration";
- `AGENTS.md`, `CLAUDE.md`, `CONTRIBUTING.md`, `ARCHITECTURE.md`;
- architecture, flow analysis, and data model documents under `docs/` (file names containing architecture / design / flow / analysis or their localized equivalents, e.g. 架构 / 设计 / 流程 / 分析, 設計 / 構成, 아키텍처 / 설계).

Treat docs only as clues: numbers and names appearing in the diagram (coroutine counts, table counts, node counts, API paths, external systems) must be verified in code; when docs and code disagree, code wins, and note it in the reply.

**Large repositories**

When there are many files (e.g. thousands), first exclude directories unrelated to structure: requirement drafts under `specs/`, `tests/`, `.specify/`, `node_modules/`, build outputs, screenshots, etc., and `docs/` except architecture / design / flow notes (read those first). When subagents are available, hand "outline responsibilities by module, dependency direction, main request flow, external systems" to a subagent and require it to report only facts verified in code and mark speculation; read docs yourself in parallel and cross-check the two at the end.

**What to read**

1. Root and 1–2 level directory structure (`Glob` / `LS`), identifying top-level modules.
2. Dependency manifests: `package.json`, `go.mod`, `pyproject.toml`, `Cargo.toml`, `pom.xml`, etc., identifying frameworks and external dependencies.
3. Entry files: `main.*`, `index.*`, `cmd/*`, `app.*`, `server.*`.
4. Exported symbols and import relationships of key modules (`Grep` for import/require/from, or look at route, handler, service registration).
5. Data layer: schema, migrations, ORM models, database access layer (focus here for ER diagrams).
6. Deployment and pipelines: `Dockerfile`, `docker-compose.yml`, Helm/K8s manifests, Terraform, `.github/workflows`, `Jenkinsfile`, `.gitlab-ci.yml` (focus here for deployment and CI/CD diagrams).
7. State and interaction: status/state enum fields, state transition functions (state machines); call order to downstream within route handlers (sequence diagrams).
8. Docs: README, architecture notes under docs/, cross-validated with code.

Don't read implementations line by line; take only "module — responsibility — dependency direction".

**Mapping rules**

- Top-level directory/service → container or main node; one-sentence responsibility as label (e.g. `api: API service`).
- Entry/caller/user → use `shape: person` or `shape: hexagon` to distinguish external roles.
- Data storage → `shape: cylinder`.
- Synchronous calls → `->`; data flows/events → labeled arrows; async/weak dependency → `style.stroke-dash: 3`.
- **Direction is determined by only three things**: who calls whom, who hands data/context to whom, who is whose previous step. Dependency relationships do not change arrow direction; two-way communication (request/response, read/write, SSE) is split into two independent connections, each labeling its own direction, with the `back` class (teal) for the return — don't use `data` / `async` for returns; shared state is a separate node with no connection; startup initialization is not drawn as runtime arrows.

## Abstraction: extract node names first, then connections

The value of a diagram lies in **structure**, not in moving documents onto the canvas. When extracting nodes, contract in three steps:

1. **Keep only roles**: service names, step names, storage names, external system names. Implementation classes (`OrderService`), method names, and config entries (`retry_config`) are not nodes.
2. **Suppress details**: concurrency counts, timeouts, field names, response structures, library versions, language counts — move all parameters off the diagram and into the delivery notes.
3. **At most two lines per node**: line 1 is the core noun, line 2 is a one-phrase qualifier (≤ 10 CJK / about 20 Latin characters) stating the action it performs, e.g. `03 Payment / Fraud screening`. More than two lines means you're still writing a document.

Self-check: hide all connection labels and look only at nodes — can you say "what roles the system consists of"? Then look only at connections — can you say "how the main chain goes, where it returns"? Only when both hold is the abstraction good enough; if readers must read the third line of a node to understand the structure, there is too much detail.

- External systems → separate container or `shape: cloud`.
- When dependencies are too dense, draw only the main path + key edges.
- With a task queue (a message queue, or a database table used as a queue), draw "acceptance" and "execution" as two segments: acceptance → queue → execution; the executor is often in the same process as acceptance, so two containers can distinguish the stages.
- Connections from an external system start from the module that actually calls it; don't emit them all from one "adapter layer" node.

**A typical single diagram**: client/entry → core service → data layer, plus 2–3 key branches (storage, export, external API). Drilling into details doesn't belong in this diagram; when needed, run the process again to generate another diagram.

## Documents

**What to read**

Extract by heading hierarchy: H1 → topic, H2 → subtopic, lists/tables → elements and comparisons, process sections → steps.

**Mapping rules**

- Topic/concept/component → node or container; causality/call → arrow.
- Keep one main line per diagram: the document's topic map (4–8 core concepts + relationships) or one process.

## Titles and captions

- `vars.d2-config.title`: diagram title (page main title).
- `vars.d2-config.description`: one-sentence description (kept only as metadata in the payload; the page doesn't display a subtitle).
- Optional `vars.d2-config.data.root`: `"Title|One-sentence description"` (kept only in the payload; the page doesn't display a caption).

## Animation accents

The page opens with the static diagram by default, and the animations below are hidden by default; you can switch to animated in the page. Only when the user explicitly asks for animated effects and the build adds `--animated` does the page open animated by default. For the static diagram, `style.stroke-dash` is enough to express async/weak relationships.

Add them only where they convey meaning; don't add them to every edge:

- Key main path: `style.animated: true` (connection flow) or `icon.style.animated: 2/s` (icons traveling along the connection).
- Secondary connections: `style.stroke-dash: 3` for async/weak relationships.

## Common mistakes

- Stuffing all details into one diagram, making text tiny and lines messy → switch to a more focused perspective; don't add layers.
- Using `layers` / `scenarios` / `steps` → `build.mjs` errors out immediately.
- Using a direct grid-cell node as a connection endpoint, or writing a container `direction` different from the board → ELK layout chaos.
- Using remote icon URLs → build warning; the offline diagram is missing images and PNG export may fail.
- Using reserved words as node IDs (`label`/`style`/`icon`/`link`/`shape`, etc.) → parsed as properties instead of nodes; validation may not report an error.
- Writing `.d2` into the user's workspace → violates this skill's rule; it should go in the system temp directory.
