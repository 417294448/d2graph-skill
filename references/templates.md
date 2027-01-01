# Scenario templates: choosing and adapting

`templates/` contains 13 single-artboard templates. Each one builds out of the box and includes real sample content. The workflow is **pick one → read it → swap in your actual content**, not writing `.d2` from scratch.

## 1. Choosing a template

First decide what question this diagram should answer, then check the table below. When the user explicitly names a diagram type ("draw a sequence diagram", "make a swimlane diagram"), pick it by name directly.

| Template | Question it answers | Typical signals (user wording / input traits) | Layout |
|------|-----------|-------------------------------|------|
| `layered.d2` layered architecture | How many layers the system has, what each layer contains | Overall architecture, tech stack, layering, panorama, "understand in one diagram", trading/middle-platform layering | elk + grid (caller + five capability bands) |
| `microservices.d2` service component architecture | Which services make it up, how requests and data flow | Microservices, system architecture, module relationships, call relationships, code repository structure | tala |
| `deployment.d2` deployment architecture | Where it is deployed, how traffic gets in | Deployment, go-live, K8s, cluster, VPC, data center, network topology, Dockerfile/Helm/Terraform | tala |
| `data-pipeline.d2` data pipeline | Where data comes from, how it is processed, where it lands | ETL, data warehouse, tracking events, log collection, real-time/offline compute, Kafka/Flink/Spark | tala |
| `cicd.d2` CI/CD pipeline | How code goes from commit to production | Pipeline, release process, DevSecOps, GitLab CI/GitHub Actions/Jenkins, GitOps | tala + four-stage grid (dark) |
| `flowchart.d2` business flow | Which stages it moves through, where it branches or loops back | Process, approval, procurement/payment/reimbursement, SOP, steps, if/else logic, incident handling | **tala + four-stage grid** |
| `swimlane.d2` cross-role flow / swimlane | Who owns which steps, where handoffs happen | Swimlane, cross-department, multi-role collaboration, end-to-end process, responsibility split | **dagre + outer grid** |
| `sequence.d2` sequence diagram | In what order participants exchange messages | Sequence, interaction, API call order, login/payment/callback flows, integration guide | sequence-diagram |
| `state-machine.d2` state machine | Which states exist, which events trigger transitions | State, lifecycle, state transitions, status enum fields | **dagre** |
| `er.d2` data model / ER | Which tables, fields, and relationships exist | ER diagram, table structure, database design, schema, migration, ORM models | elk |
| `mindmap.d2` mind map | Which aspects a topic contains | Mind map, brainstorming, organizing, summary, document structure, key points, meeting notes | dagre |
| `org-chart.d2` org chart / hierarchy tree | Who reports to whom, how it is organized | Org chart, team responsibilities, reporting lines, feature module tree, classification hierarchy | tala |
| `timeline.d2` timeline / roadmap | Which stages exist and what each does | Roadmap, milestones, project plan, version planning, phased migration | elk + grid |

**Easily confused cases**

- "Architecture diagram" with no stated perspective: source is a code repository → `microservices`; need to explain tech stack/layers → `layered`; material is mostly deployment config → `deployment`.
- Process with multiple roles where handoffs matter → `swimlane`; single actor or branching decisions matter → `flowchart`.
- Emphasis on "order + request/response" → `sequence`; emphasis on "steps + decisions" → `flowchart`; emphasis on "what state an object is in" → `state-machine`.
- Document organization: clear chronological order → `flowchart` / `timeline`; merely parallel points → `mindmap`.
- Hierarchical ownership relationship (tree) → `org-chart`; parallel layers (no ownership) → `layered`.

**When no template fits**: pick the closest skeleton, keep its classes block and vars structure, and organize the content yourself per `extraction.md` and `d2-syntax.md`; don't force-fit and cause semantic mismatch.

## 2. Adapting a template

1. **Read the chosen template in full.** The "budget" and "adaptation" rules in the file header comments are reference constraints for the sample (they override the generic node budget in SKILL.md), but the sample's counts are not fixed limits — see the next item.
2. **Counts follow the actual scenario; templates are reference only.** Stage/phase count, layer/tier count, branch count, column/row count and node count in a template are sample content. Build the final diagram with the counts the real scenario requires: add, remove, split or merge stage/layer/branch containers and nodes, and update fixed-count settings (`grid-rows`, `grid-columns`, stage colors, container width arithmetic, labels) to match; keep the template's layout engine, palette and classes. Never add or omit real stages/branches just to match the template's sample count.
3. **Copy it to a temporary directory** (`%TEMP%\d2-arch\<slug>.d2` or `$TMPDIR/d2-arch/<slug>.d2`) and edit the copy; don't modify the original files in `templates/`, and don't write the copy into the user's workspace.
4. **Change vars**: replace `title`, `description`, and `data.root` where the template defines them (add `title` / `description` if missing); keep `layout-engine` at the template's original value (`build.mjs` reads it from the compiled `vars.d2-config` when `--layout` is not passed).
5. **Replace the body**: replace all sample nodes with actual content, delete unused sample nodes and connections, and leave no sample business nouns behind.
6. **Keep the template's style blocks**: leave the top-level `style`, the dedicated `classes` (palette / style blocks), and the `theme-overrides` / `dark-theme-overrides` in `vars.d2-config` (where present) untouched, and reference them only via `class:`, keeping styling consistent across diagrams.
7. Before delivery, delete the template instruction comment at the top of the file (the "template / use case / budget / adaptation" block): the build output shows the `.d2` source verbatim in the source panel at the bottom of the page, so viewers would see these adaptation rules written for the AI.

## 3. Unified styling (classes semantics)

The unified `classes` block (used by `state-machine.d2`, `sequence.d2` and `examples/single-arch.d2`; the other 11 templates define dedicated classes — see the Exceptions note below) has these fixed meanings:

| class | Used for | Appearance |
|-------|------|---------|
| `actor` | People, external callers | Light gray-blue person (`#E6EBF1`), dark gray-blue text. **The person head is an ellipse whose width scales with the label; labels longer than 3 CJK characters (or about 7 Latin characters) squash the figure** (reducing `font-size` or specifying `width`/`height` does not help; this has been tested); for longer labels add `shape: rectangle` on that node, keeping the actor colors and rounded corners to turn it into a pill card |
| `entry` | Entry points, gateways, load balancers | White card, radius 6 + shadow, indigo text |
| `core` | Core nodes of this diagram (1–3) | White card, radius 6 + shadow, indigo bold |
| `store` | Databases, caches, object storage | Pale yellow cylinder (`#FFF9C9`), brown-red text. Follows the "global cylinder label rule": keep labels on the straight barrel as much as possible; when fixing `height`, single line ≥92 (recommended 96), two lines ≥112 (recommended 120), +37 per extra line; omitting `height` lets D2 size it automatically and is safest |
| `queue` | Message queues, event buses | Pale orange queue shape (`#FFE7CB`), berry-red text |
| `ext` | Third-party/external systems | Light gray-blue cloud |
| `muted` | Secondary, auxiliary, key points | Light gray-blue pill |
| `start` | Start/end, initial/final state | White ellipse + shadow, indigo text |
| `decision` | Decisions, approvals, gates | Pale pink diamond (`#FFE0F5`), purple text |
| `io` | Input/submission | Pale pink parallelogram |
| `doc` | Documents, deliverables, milestones | Pale yellow page shape |
| `table` | Generic table-like card style (not used by `er.d2`, which defines `tableBlue` / `tableGreen` / `tablePurple` itself) | Light gray-blue fill (`#E6EBF1`), white 1px stroke, radius 12, indigo bold text |
| `main` (connection) | Forward: main path, downstream calls, writes downstream | Indigo thick line (`#6772E5`, 2px) + flow animation |
| `back` (connection) | Reverse: returning results, callbacks, reads from storage/upstream | Teal thick line (`#0E7C86`, 2px); no flow animation |
| `data` (connection) | Data writes/transfers (direction-agnostic data flow) | Purple line (`#7939A8`) + dot transport animation |
| `event` (connection) | Asynchronous events/messages | Berry-red dotted line (`#9E2146`, dash 3) + diamond transport animation |
| `async` (connection) | Async, fallback, weak dependency, notifications | Gray-blue dotted line (`#8A94A6`, dash 3) |
| `warn` (connection) | Errors, failures, rollbacks, cancellations | Red line (`#D14343`) |

Line terminology: a connection is "dotted" when its `stroke-dash` is ≤ 3 and "dashed" when ≥ 4 (e.g. `event` / `async` / `gov_line` / `ops_line` / `loop_line` / `dep_line` / `ext_line` / `warn` in swimlane have dash 3; `branch_line` / `reject_line` / `rollback_line` / `ha_line` / `async_line` / `stream_line` / `alt` / `seq_res` / `seq_async` have dash 4).

The whole diagram uses a light gray-blue canvas (top-level `style`: fill `#F6F9FC`, stroke `#CBD6E0`, radius 12), and nodes use a flat style of white cards + pastel pills; the `theme-overrides` / `dark-theme-overrides` in `vars.d2-config` (where present) bring unclassified nodes, containers, arrows, and tables into one color scheme, keeping both light and dark themes readable — don't delete them when adapting. Categorized nodes are distinguished by fill color (`stroke-width: 0`), and connections set only line color.

Connection class animations are off by default: the page opens with the static diagram by default, with flow and icon transport turned off, and can be switched to animated in the page; building with `--animated` opens animated mode by default. The same page behavior applies to every template below: background, border, and line styles can be switched in the page, and animated mode can export GIF.

> **Exceptions: `mindmap.d2`, `er.d2`, `swimlane.d2`, `org-chart.d2`, `timeline.d2`, `data-pipeline.d2`, `deployment.d2`, `microservices.d2`, `flowchart.d2`, `cicd.d2`, and `layered.d2`** do not use the unified style block above: the mind map follows the reference sample's "dark center + colorful branches" style (no top-level `style`, `theme-overrides`, or connection classes like `main/back`); the ER diagram follows the ER reference style's "light background with colored tables + default blue rounded orthogonal connectors" style (also no top-level `style`, `theme-overrides`, or shared classes); the swimlane diagram keeps the top-level `style` and `theme-overrides` but uses its own zebra-lane and outlined-card classes (`lane_light` / `lane_tint` / `start` / `end` / `core` / `step` / `decision` / `doc` and connections `main` / `alt` / `warn` / `notify`), without shared node classes such as `actor` / `entry` / `store`; the org chart uses enterprise standard styling with its own `ceo_node` / `staff_node` / `vp_base` / `team_group` / `team_card` / `direct_line` / `dotted_line`, does not write `theme-overrides`, and does not use shared node classes; the roadmap uses annual evolution styling with its own `phase_*` / `ms_*` / `node_*` / `axis_*` / `route_*` / `dep_line` / `spacer`, does not write `theme-overrides`, and does not use shared node classes; the data pipeline diagram uses unified batch/stream styling with its own `col_base` / `box_node` / `db_node` / `queue_node` / `lake_bronze` / `lake_silver` / `lake_gold` / `gov_node` and `stream_line` / `batch_line` / `serve_line` / `gov_line`, does not write `theme-overrides`, and does not use shared node classes; the deployment architecture diagram uses enterprise high-availability styling with its own `main_stack` / `tier_*` / `az_box` / `host_node` / `edge_card` / `dmz_card` / `pod_card` / `db_card` / `mq_card` / `ops_card` and `biz_line` / `data_line` / `ha_line` / `ops_line`, does not write `theme-overrides`, and does not use shared node classes; the component architecture diagram uses e-commerce microservice component styling with its own `main_stack` / `tier_edge` / `core_row` / `tier_core` / `tier_data` / `tier_ops` / `edge_card` / `svc_base` / `svc_promo` / `svc_core` / `svc_fulfill` / `svc_fin` / `db_card` / `mq_card` / `ops_card` and `sync_line` / `data_line` / `async_line` / `ext_line`, does not write `theme-overrides`, and does not use shared node classes; the business flow diagram uses enterprise approval four-stage styling with its own `stage_grid` / `stage_1` / `stage_2` / `stage_3` / `stage_4` / `start_node` / `end_node` / `closed_node` / `step_node` / `core_node` / `doc_node` / `warn_node` / `decision_node` and `main_line` / `pass_line` / `branch_line` / `loop_line` / `reject_line`, does not write `theme-overrides`, and does not use shared node classes; the CI/CD pipeline diagram uses dark DevSecOps styling (`theme: 200`, canvas `#0B1120`) with its own `pipeline_stack` / `stages_grid` / `col_base` / `platform_bar` / `card_std` / `card_pill_start` / `card_pill_end` / `card_gate` / `card_store` / `card_rollback` / `card_ops` and `step_line` / `handoff_line` / `rollback_line` / `ops_line`, does not write `theme-overrides`, and does not use shared node classes; the layered architecture diagram uses a "dark caller card + five colored capability bands" style with its own `actor_card` / `platform_box` / `band_slate` / `band_indigo` / `band_teal` / `band_amber` / `card_entry` / `card_core` / `card_muted` / `card_cap` / `card_store` / `card_ext` and `main_line` / `back_line` / `step_line`, with its own palette defined in `classes` (dark caller card, colored bands, semantic card fills/strokes) plus `theme-overrides`. See "Swimlane diagram (swimlane)", "Mind map (mindmap)", "ER diagram (er)", "Org chart (org-chart)", "Timeline / roadmap (timeline)", "Data pipeline diagram (data-pipeline)", "Deployment architecture (deployment)", "Component architecture (microservices)", "Business flow (flowchart)", "CI/CD pipeline diagram (cicd)", and "Layered architecture (layered)" below respectively.

## 4. Verified layout notes

- **Use dagre for graphs with cycles**: state machines, swimlanes. When ELK encounters cycles it places the start in the middle and scrambles role order; the business flow template uses tala, with return loops contained inside stage containers and the outer `stage_grid` fixing the four-stage order.
- **Use grid for vertical stacks that need a fixed order**: ELK does not guarantee written order for unconnected nodes inside a container; write `grid-rows: N` (N = number of child nodes) on the container to stack them vertically in written order.
- **Keep person node labels within 3 CJK characters (or about 7 Latin characters)**: the person shape's head is an ellipse whose width follows the label, so a long label produces a flattened look of "flat head + short body". When the label doesn't fit, write `shape: rectangle` to keep actor colors and turn it into a pill card (`build.mjs` warns on hand-written `class: actor` / `shape: person` nodes whose labels are too wide).
- **Global rule for cylinder (`cylinder`) labels — applies to all templates**: whether using the unified `store` class or the dedicated cylinder classes (`db_node` in data-pipeline, `db_card` in deployment and microservices), `cylinder` node labels should stay on the straight barrel as much as possible, never overlapping the top or bottom ellipse. The top and bottom of a cylinder each occupy a fixed `ry = 24` ellipse, leaving only `height - 48` for the barrel, and D2 shifts the text block down by about 13px; with an insufficient explicit height even a single line hits the bottom ellipse. **Prefer omitting `height`; letting D2 size it automatically is most reliable** (about 113–118 for one line, 129–134 for two lines); when you must fix the height, use single line ≥92 (recommended 96), two lines ≥112 (recommended 120), three lines ≥149 (recommended 157), +37 per extra line. Template-specific cylinder classes follow the same rule; for example, the data pipeline's `db_node` uses `height: 112`. `build.mjs` warns on cylinder nodes whose height is too small; when it appears, fix it (increase `height` or remove `height`) before delivery.
- **Layered diagram bands must be equal width, card rows left/right aligned with even spacing**: card rows within the same parent container are automatically unified by `build.mjs`'s `alignLayeredRows` for left/right bounds and gaps — using the union's leftmost/rightmost edges as common bounds, the current minimum gap as the uniform gap, and stretching card widths proportionally to fill (preserving relative widths so text doesn't overflow), then recomputing x coordinates after integer rounding. Hand-written `width` only needs to control the relative widths of cards in the same layer (recommended: uniform width within a layer); there's no need to calculate each layer's total width precisely; rows with connections are not rewritten. This is how `templates/layered.d2` works.
- **Do not use a node that is itself a direct grid cell as a connection endpoint**: it breaks the whole-board layout; connect to the grid container, to nodes nested inside container cells (e.g. `p1.budget_gate -> p2.sourcing`), or wrap connected nodes in row containers (like the microservices `core_row`s).
- **Sequence diagram**: write `shape: sequence-diagram` at the top level; do not write `direction` / grid / nested containers, except phase groups which use `shape: edge-group` (`class: seq_group`, e.g. `init` / `trade` / `deliver`). Participant headers uniformly use the `seq_*` card classes (`seq_caller` for the dark business caller, then `seq_purple` / `seq_rose` / `seq_orange` / `seq_green` / `seq_teal` / `seq_slate`): same-spec rounded rectangle cards (2px stroke, 8px radius, 13px regular text, no shadow), distinguished by fill / font color only; lifelines inherit the stroke color; keep labels single-line to avoid uneven heights. Messages must carry a message class: `seq_req` (indigo solid request), `seq_res` (teal dashed return/callback with arrowhead), `seq_self` (orange solid self-call) or `seq_async` (indigo dashed, animated async push such as ERP sync); the new syntax renders message labels at 18px by default and bolds headers, and per-connection `style.*` / `class:` do work, but these classes keep all message labels at 13px with the template colors defined in one place. Number labels as `"1. ..."`; the title block uses markdown `||md` with `near: top-center` and `vars.title` matches the title; keep `N7` `#FFFFFF` for a white label background; activation chains use `participant.method` (e.g. `order_svc.active`). `build.mjs` warns on participants without `seq_*` cards or with multi-line labels, and on messages lacking a `seq_*` message class.
- **ER diagram**: `shape: sql-table`, constraints `primary-key` / `foreign-key` / `unique`; connect foreign-key fields to primary-key fields. For colors, connections, and layout rules, see "ER diagram (er): reference style and generation rules" below.
- **Swimlane diagram**: use an outer container with `grid-rows: N`, `grid-columns: 1` to pin each lane to one row from top to bottom, with `direction: right` inside each lane; when there are no visible connections within a lane, use hidden connections with `style.opacity: 0` to fix left-to-right order. Rules and styling are in "Swimlane diagram (swimlane): zebra lanes and generation rules" below.

### Swimlane diagram (swimlane): zebra lanes and generation rules

The swimlane diagram uses its own lane-specific `classes` (see `templates/swimlane.d2`) and no longer applies the unified white-card classes; the top-level `style` and `theme-overrides` are kept, the canvas is still light gray-blue, and `vars.d2-config.pad: 24` (`build.mjs` reads it when `--pad` is not passed).

**Structure and styling**

- At the top of the canvas, write a `header` title block: markdown `|md`, `near: top-center`, `style: {fill: transparent; stroke-width: 0}`; the H1 is the diagram name (may include an English name), and the next line chains a main-line summary with `→` (≤ 60 CJK or about 120 Latin characters). Keep `vars.title` consistent with the header title so exported PNG / SVG carry the title and summary and can be understood when forwarded on their own.
- Outer container `swimlanes`: `label: ""`, `grid-rows: N` (N = number of lanes), `grid-columns: 1`, `grid-gap: 0`, white background + `#CBD6E0` 2px stroke, radius 10; each lane is a direct child container, ordered top to bottom as written.
- Lanes alternate `class: lane_light` (white) and `class: lane_tint` (`#F6F9FC` tint) for zebra stripes; `direction: right` is written inside both lane classes so nodes in a lane line up left to right. Give each lane `label.near: top-left` so the lane name sits at the top-left corner (avoiding overlap with centered connection labels); write labels as numbered role names like `"1. Support Team"` (≤ 8 CJK or about 16 Latin characters).
- Nodes: `start` / `end` are ellipses (`end` has a pale teal fill), `core` is a white card with a 2px indigo stroke (key step), `step` is a white card with a light gray stroke (regular step), `decision` is a pink diamond, `doc` is a pale yellow page (deliverable/retrospective). Put at most 1 decision diamond per lane. Keep `start` / `end` ellipse labels ≤ 6 CJK (about 12 Latin) characters: ellipses scale with text, and long labels like "Sync recovery and close ticket" create a giant ellipse filling half a lane.
- Connections: `main` solid indigo = forward main flow; `alt` dashed purple = alternative branch (e.g. "No", "Unpaid"); `warn` dotted red = exception fallback/escalation; `notify` solid teal = notification closure after recovery or completion. Connection labels carry step numbers (`1.`, `2.`, `3a.`, `3b.`); keep labels short at each handoff — overly long ones trigger the short labeled-connection warning in `build.mjs` (`Connection with label "…" is only Npx long but the label needs about Mpx`).

**Layout notes**

- **Fix lane top-to-bottom order**: the outer grid stacks lanes vertically in written order, so dagre cannot scramble role order; the outer container unifies each lane's width.
- **Fix left-to-right order within a lane**: if two nodes in the same lane have no visible connection, write a hidden connection `a -> b: {style.opacity: 0}` (e.g. `order -> receive`, `report -> close`), otherwise dagre may overlap or invert the two unconnected nodes; hidden connections are not displayed and do not participate in page animation, but still count toward the connection count in the build receipt.
- **Cross-lane connections**: reference directly with `lane.node` (e.g. `customer.report -> sre.triage`); only draw genuinely cross-role handoffs, and don't add long sentence labels to every edge.
- **Card alignment**: before recomputing connections, `routeSwimlaneOrthogonal` unifies card positions — ① cards within the same lane are aligned vertically to the lane's centerline (dagre may push individual cards off-center due to connections/labels, e.g. "Hotfix / degrade & throttle"); ② cards in different lanes whose horizontal projections overlap by at least 25% of the narrower card width are treated as the same column, and each card's horizontal center is aligned to the center of the column's left/right union; this only applies when cards remain inside their lanes and don't conflict with other cards in the same lane, otherwise that column is skipped.
- **Single connection attached at center**: cards with only one visible connection (hidden connections with `style.opacity: 0` don't count) prefer centered anchor points as candidate ports: midpoints of the four sides for rectangles/pages, top/bottom/left/right poles for ellipses, four vertices for diamonds; only when centered anchors don't work does it fall back to full boundary ports. This keeps single-connection cards from attaching to an ellipse's slanted edge or a page corner; multiple connections still spread ports per the rules below.
- **Connection routing**: D2's native dagre outputs only curves/slanted lines; `build.mjs`'s `routeSwimlaneOrthogonal` recognizes swimlane diagrams of the form "equal-width lane containers stacked vertically + leaf-node connections inside lanes" and recomputes visible connections as orthogonal polylines avoiding cards on a sparse orthogonal grid, distributing ports along the actual boundaries of rectangles/diamonds/ellipses with automatic coaxial alignment, by priority: ① **straight lines first** — when two ports face each other and a horizontal/vertical line doesn't cross cards, doesn't cross other lines, doesn't hug lines, and doesn't crowd ports, use the straight line directly; ② **diamonds prefer vertices** — slanted-edge ports incur extra penalty, and when the vertex on the same side is free, adding two more bends is also penalized; only when the vertex is occupied (e.g. 5 lines crowding one diamond) does it attach to a slanted edge; ③ **minimum bends on polylines** — the cost function penalizes bends (each bend ≈ an extra 60px), crossings and passing over other arrowheads (≈ 260px each), shared endpoints (more than crossings), adjacent endpoints (< 28px), collinearity and tight parallel runs (spacing < 16px), and "short hooks" that bend within 30px of leaving a port; ④ **straighten extra detours** — when more than two bends remain (Z / U shapes) and the two shapes can be connected directly, switch to a slanted straight line starting from a diamond vertex / edge midpoint (skip ones deviating less than 15° from horizontal/vertical so they don't look misdrawn). Each connection's own start/end shapes also block according to their real outlines, so it won't go out and loop back through itself. Routing tries multiple orderings (written order, reverse, short-first, long-first, busy-node-first, rotating the lead line) each with a greedy pass + up to 3 rounds of rip-up and reroute, keeping the lowest total-cost set for the whole diagram, avoiding local optima where "A yields an endpoint so B can switch". Then connection labels are tried in order at 50% / 40% / 60% / 30% / 70% / 20% / 80% of the path, taking the first position that doesn't overlap lane names, cards, or other labels (`UNLOCKED_MIDDLE` + `labelPercentage`). Finally, it hands an orthogonal `route` without `isCurve` to D2's native renderer to draw rounded corners and arrowheads. Hidden connections with `style.opacity: 0` are left as-is and not recomputed; don't hand-write `route` in `.d2`.
- **Keep slanted straight lines**: when `straightenDetours` straightens extra detours (Z / U shapes), it only accepts slanted lines of 15°–75°, which must not overlap other cards, cross other connections, or crowd endpoints; short branch slants meeting these conditions (such as the template's 3b No branch) are kept as-is, without forcing them into rounded orthogonal polylines — forcing orthogonal adds at least two bends, makes the path about 40% longer, and tends to squeeze labels; only when the conditions aren't met does it remain an orthogonal polyline.
- **Limitations**: dagre lays out each lane container independently, so nodes at the same time step in different lanes aren't guaranteed to align into a strict horizontal grid; ensure the top-to-bottom lane order and left-to-right step order first, then inspect the full PNG to adjust node order and hidden connections so the main chain spreads left to right as much as possible. For complex flows needing strict time-column alignment, switch to the `flowchart` template.

### Mind map (mindmap): sample style and generation rules

The mind map follows its reference sample style completely; it does not use the unified white-card/pill palette of other templates, and does not apply connection classes like `main` / `back`.

**Structure budget**

- 1 central topic + 3–6 first-level branches, each branch with 2–5 second-level points; depth ≤ 3, total nodes ≤ 30.
- Central topic ≤ 14 CJK (about 28 Latin) characters; branch and point labels ≤ 12 CJK (about 24 Latin) characters; for two lines use `\n` explicitly.
- Merge deeper content into point labels or produce another mind map; don't add a third level of points.

**Visuals and styling (matching the sample item by item)**

| Element | Rule |
|------|------|
| Central topic | `class: rootTopic`: `fill/stroke #0f172a`, `border-radius 14`, 2px stroke, white text |
| Branch palette | `branchBlue`: `#eff6ff / #2563eb / #1e3a8a`; `branchGreen`: `#f0fdf4 / #16a34a / #14532d`; `branchPurple`: `#faf5ff / #9333ea / #581c87` (background / stroke / text color in order) |
| Branches 4–6 | Follow the same pattern with `branchAmber`: `#fffbeb / #d97706 / #78350f`; `branchTeal`: `#f0fdfa / #0d9488 / #115e59`; branches and their points share one branch class; don't mix light and dark branch palettes |
| Card shape | Radius 10, 2px stroke; a branch node and all its points carry the branch's class; **do not** use `muted` / `core` or other classes |
| Connections | Only `->` (center → branch, branch → point), every edge carrying `class: link_line` (`style.animated: true` only); no other connection classes, colors, or dashes — static mode keeps D2 native defaults: `#0D32B2`, `1.5px`, default filled triangle arrowhead; Animated mode flows along the links |
| Layout | `direction: right`; `vars.d2-config.layout-engine: dagre` (matches the sample's D2 default layout, connections are smooth arcs; switching back to elk produces orthogonal polylines, inconsistent with the sample) |
| Child spacing | **Child spacing under the same parent must be uniform**; do not hand-write coordinates or rely on D2's raw spacing (with an even number of children the parent card lands in the middle gap and stretches the middle gap); `build.mjs` automatically re-spaces them evenly |
| Canvas and theme | Don't write top-level `style` or `theme-overrides`; the canvas keeps D2's default white background (`#FFFFFF`); the page's default Mist preset paints `#F6F9FC` |
| `vars` | Keep only `layout-engine`, `title`, `description`, `data.root` |

**Build-time automatic processing (done uniformly by `build.mjs`; do not hand-write in `.d2`)**

- **Same-level left alignment**: recognizes tree structures with "single root + every level pointing left to right + acyclic", aligning same-level card left edges to the leftmost position in that level.
- **Compress excess height**: applies only to horizontally-spread canvases (columns left to right, all connections pointing right, such as mind maps); when the overall bounding box of all nodes is taller than twice its width, compress vertical whitespace between cards to 8px; card sizes, font sizes, and horizontal coordinates stay unchanged. Vertically extending flowcharts, org charts, etc. are not compressed.
- **Even child spacing**: in left-to-right trees, children under the same parent are re-laid out within the group at the average spacing, keeping the group's top/bottom bounds and center unchanged; spacing is floored to integer pixels (D2 rendering requires integer coordinates) so all gaps within a group are exactly equal. This avoids an even child count leaving the parent card stuck in the middle gap and stretching the middle spacing; connections are recomputed afterward, with no hand-written coordinates needed.
- **Connection recomputation in D2's native dagre style**: after alignment and compression, each connection is rebuilt using D2 dagre's curve formula: same-row links start at the source card's right-edge midpoint, links to another row start at an offset point on the source card's top/bottom edge, and all end at the midpoint of the target card's left edge (smooth cubic Bézier curves); line width, color, and arrowhead keep D2 defaults, keeping curvature and attachment points consistent with the sample.
- The above processing only applies to simple tree structures; complex diagrams with containers, tables, sequence diagrams, etc. are not compressed or recomputed.

**Self-check and delivery**

- After building, look at the full PNG: the central topic is a dark block, each branch has a color family, cards of the same level share a left vertical line, connections are default blue smooth arcs, no crossings or overlaps.

### ER diagram (er): reference style and generation rules

The ER diagram follows the ER reference style completely: **light table header + white rounded table body + 2px colored stroke + default blue rounded orthogonal connectors**. It does not use other templates' unified white-card style block, nor write top-level `style`, `theme-overrides`, or connection classes like `main/back`.

**Tables and colors**

| Color class | `fill` / `stroke` written in `.d2` | Final appearance: header background / 2px stroke color |
|---|---|---|
| `tableBlue` | `#eff6ff` / `#2563eb` | `#E5F3FD` / `#60A5FA` |
| `tableGreen` | `#f0fdf4` / `#16a34a` | `#E9F6EA` / `#34D399` |
| `tablePurple` | `#faf5ff` / `#9333ea` | `#EEE8F7` / `#A78BFA` |

- Use only these three color schemes from the reference sample; don't add orange, teal, red, or other colors.
- All tables use `shape: sql-table`, with constraints `primary-key` / `foreign-key` / `unique`; give each table one of `tableBlue` / `tableGreen` / `tablePurple`, cycling blue → green → purple in declaration order (or business chain order), with adjacent tables in different colors — don't pile multiple tables into one color by business domain.
- D2's native `sql-table` treats `style.fill` as the header and border color and `style.stroke` as the table body color, so direct rendering gives highly saturated table bodies. `build.mjs`'s `styleErTables` repaints uniformly after rendering: table body `#FFFFFF`, header using the light color from the table above, 2px outer frame in the corresponding stroke color with 8px radius, row separators `#E2E8F0` 1px, and all in-table text (header / fields / types / PK·FK·UNQ) uniformly `#000000`; connection label text `#475569`. Don't hand-write SVG, in-page CSS, or extra shadows/gradients to override table styling.
- **Tables must stay "light body + dark text"**: readability of table text depends on a light background — don't write a dark `style.fill` on tables in `.d2` or rely on page border presets to change the table body. Page border presets (including neon dark cards) only repaint the main outer frame stroke for `sql-table` (in sketch mode the outer frame = the background block before the header plus the sketch stroke line), leaving header, row separators, and text colors unchanged, avoiding unreadable dark-on-dark. Any new custom border preset must likewise skip table fill and text color overrides; table text color is attached to the class after rendering, so changing text color requires inline styles (writing only the `fill` attribute will be overridden by the class CSS).
- Table budget: 3–8 tables, 3–8 fields per table (primary keys, foreign keys, and the fields that best convey meaning); write fields as `field name: type`.

**Connections and layout**

- Connections use only `->`, from foreign-key fields to referenced primary-key fields; keep D2 defaults: ELK native orthogonal routing (the build doesn't rewrite connections), rendered as **rounded orthogonal polylines** (horizontal/vertical routing, small rounded corners, arrowhead landing on the referenced field row, color `#0D32B2`, `1.5px`, filled triangle arrowhead).
- Connection labels state cardinality (`N:1`, `1:1`) or a short relationship phrase (e.g. "owns", "details"). Every connection carries `class: rel_line` (`style.animated: true` only, so Animated mode flows along the relationships without changing the static look); don't write other `style` / `class` / dashes / hand-written `route` on connections in `.d2`.
- Layout is fixed to `layout-engine: elk`, `direction: right`; don't change to dagre (which yields smooth curves), and don't apply top-level `style` or `theme-overrides` (which turns connections gray-blue and changes the canvas style).

**Self-check and delivery**

- After building, look at the full PNG: each table has a light header + white rounded body, 2px colored stroke, light gray separators, black text; connections are default blue rounded orthogonal polylines without crossing table bodies or overlapping text.

### Org chart (org-chart): enterprise standard style and generation rules

The org chart uses the enterprise standard style of "dark CEO + colored centers + light dashed team containers": **a dark top-level CEO node, four centers colored blue / purple / green / amber, teams stacked vertically in light dashed `team_group` containers with white `team_card`s, and staff/PMO as light gray dashed `staff_node`s connected from the CEO with dashed lines**. It does not apply other templates' unified white-card style block, nor write `theme-overrides` or connection classes like `main/back`.

**Nodes and colors**

- Top-level `ceo_node`: dark background `#1E293B`, bold white text, two lines: `Role (English abbreviation)` + `Name · core responsibility`.
- Center nodes `vp_base`: override the same class per business with light background + same-hue stroke and text (template examples: blue `#EFF6FF/#2563EB/#1E40AF`, purple `#F5F3FF/#7C3AED/#5B21B6`, green `#ECFDF5/#059669/#065F46`, amber `#FFFBEB/#D97706/#92400E`); each center keeps one color family.
- Staff / PMO / cross-functional coordination roles use `staff_node`: light gray background `#F1F5F9` + dashed stroke, not part of solid-line reporting.
- Team container `team_group`: light background + same-hue dashed stroke, `grid-columns: 1` + `grid-gap: 10` to stack inner team cards top to bottom; container background and stroke use the center's light color family (examples: `#F0F7FF/#BFDBFE`, etc.).
- Team card `team_card`: white rounded card, stroke one shade darker in the same family; two-line label `Team name` + `Responsibility / headcount`.
- Uniform `style`: canvas light gray-blue `#F8FAFC` + `#E2E8F0` stroke; don't switch to other templates' canvas style.

**Connections and layout**

- Fixed `layout-engine: tala`, `direction: down`, `pad: 32` (keeps orthogonal reporting lines and dashed staff lines; don't switch back to `dagre` / `elk`).
- Solid reporting uses `direct_line` (`#64748B`, 2px, `animated: true` so Animated mode flows down the reporting lines): `ceo -> each center`, `each center -> its team_group`; connections only draw reporting / ownership relationships.
- Staff / cross-functional collaboration uses `dotted_line`: `ceo -> pmo`, etc., with relationship labels (e.g. "Staff support"); don't hand-write lateral collaboration lines.
- Keep the `title` markdown title block at the top (`near: top-center`, transparent, no border): H1 is the diagram name (may include an English name); the next line explains "Solid lines: direct reporting | Dashed lines: staff support".
- Hierarchy budget: CEO → center / staff → `team_group` container → team card, 4 levels total; 2–6 direct centers under the CEO, 2–5 teams per center, ≤ 26 shapes total (including title block and containers).

**Self-check and delivery**

- After building, look at the full PNG: dark CEO block centered, each center's colors systematic, team cards stacked in their own color-family dashed containers, staff dashed lines not crossing cards, connection labels unobstructed.

### Timeline / roadmap (timeline): annual roadmap style and generation rules

The roadmap uses the annual roadmap style of "time milestone axis + three evolution lines + cross-line dependencies": **four phases laid out horizontally, a thick top axis showing milestones, three lines evolving top to bottom within each phase, solid/dashed paths across phases on the same line, and orange dotted arrows for cross-line prerequisite dependencies**. It does not apply other templates' unified white-card style block, nor write `theme-overrides` or connection classes like `main/back`.

**Phases and nodes**

| Element | class | Meaning |
|---|---|---|
| Phase container | `phase_past` / `phase_current` / `phase_future` | Completed light gray dashed; current in-progress light blue solid with shadow; planned / future white dashed |
| Milestone | `ms_done` / `ms_now` / `ms_plan` | Green completed ellipse, blue current bold ellipse, white outlined planned ellipse |
| Track node | `node_done` / `node_wip` / `node_plan` | Light green completed card, white card with blue border for current, light gray dotted planned card |

- One container per phase `q1` .. `q4`, label formatted `Phase N · Qx (month range) [status]`; inside the container, `ms` + 3 track nodes (e.g. `prod` / `tech` / `biz`, replaceable with the three tracks relevant to the business) each with two-line labels: `[Track] Item` + `owner / output`.
- Milestone labels are two lines: `● / ▶ / ○ / ★ + month milestone` + `version / theme`; connect milestones with `axis_done` (green, 4px), `axis_wip` (blue, 4px animated), `axis_plan` (gray, 3px dashed), labeled `Qx → Qy theme`.
- Same-line cross-phase connections `q1.prod -> q2.prod`, etc., use `route_done` (solid green), `route_wip` (solid blue animated), `route_plan` (dashed gray); labels 2–6 CJK (about 4–12 Latin) characters.
- Cross-line dependencies `q1.tech -> q2.prod`, etc., use `dep_line` (orange dotted), only forward dependencies, with labels explaining the dependency (e.g. "Cloud enables billing").
- Keep the `title` markdown title block at the top (`near: top-center`, transparent, no border): H1 is the diagram name (may include an English name); the next line explains "Top thick axis: time milestones | Horizontal solid/dashed lines: track evolution | Cross-track arrows: dependency unlocks".

**Layout and fixed order**

- Fixed `layout-engine: elk`, `direction: right`, `pad: 32`.
- Each phase container writes `grid-rows: 4` (= 1 milestone + 3 track nodes) so nodes stack vertically; **do not** write a hidden chain like `ms -> prod -> tech -> biz` and rely on `direction: down`: under built-in D2 v0.11.0 the container direction is overridden by the artboard's `direction: right`, and horizontal nodes stretch the canvas beyond 5000px with zoom dropping to around 20%.
- Between phases, explicitly add hidden connections `q1 -> q2`, `q2 -> q3`, `q3 -> q4` (`class: spacer`, `style.opacity: 0`) to fix horizontal order; without these container-level connections, only cross-phase connections between inner nodes would stack the phase containers vertically.
- Budget: 3–5 phases, 1 milestone + 3 track nodes per phase (track count fixed at 3), ≤ 26 shapes total (including title block and containers).

**Self-check and delivery**

- After building, look at the full PNG: four phases laid out horizontally, milestones and three lines aligned vertically within each phase, top timeline axis colors continuous, same-line connections not crossing nodes, cross-line dependencies clear and not overlapping text.

### State machine (state-machine): unified black start/end dots and generation rules

The state machine diagram keeps the unified color classes and top-level `style`, but uses a **unified black start / black end**, no longer using white `start` ellipses to represent business states.

- Start class `start_dot`: `shape: circle`, `fill: "#111827"`, `stroke: "#111827"`, `stroke-width: 2`; node written `begin: "" {class: start_dot; width: 18; height: 18}` (empty-label solid black circle).
- End class `end_dot`: adds `double-border: true` on top of `start_dot`; node written `end: "" {class: end_dot; width: 20; height: 20}` (black double-ring circle, slightly larger than the start).
- Business states use the default rectangle, key states use `class: core`; the initial business state and final states also use the default rectangle and no longer carry `class: start`.
- The black start connects to the first business state with `main`, labeled with the trigger event (e.g. "Place order", "Device admitted"); terminal states connect to the black end with `main` (e.g. "Process ended", "Retired"). With multiple business final states, each connects into the same black end with `main`.
- Other rules unchanged: fixed `layout-engine: dagre`, `direction: down`; each transition carries an event label (starts with a verb, ≤ 8 CJK or about 16 Latin characters); normal main path `main`, error/cancel `warn`, automatic/scheduled `async`; state keys use English, labels follow the language of the request; total states (including `begin` / `end`) 4–12, transitions ≤ 18.

### Data pipeline diagram (data-pipeline): unified batch/stream pipeline style and generation rules

The data pipeline diagram uses the "six-column layering + bottom governance plane" unified batch/stream lakehouse style: **the top title explains the four link colors, six stage columns run left to right, three nodes per column stack vertically, real-time stream and offline batch run in parallel, and the bottom governance plane handles scheduling, lineage, and quality auditing**. It does not apply other templates' unified white-card style block, nor write `theme-overrides`.

**Columns and nodes**

| Column container | Meaning | Nodes (example) |
|---|---|---|
| `sources` | Data sources (gray-blue dashed) | External APIs and files, core business database, client tracking logs |
| `ingestion` | Ingestion & sync (orange) | Offline data sync, change data capture, log collection agent |
| `compute` | Bus compute (blue) | Offline batch compute engine, distributed message bus, real-time stream compute engine |
| `lakehouse` | Layered lakehouse (green) | Staging / Bronze, Cleaned / Silver, Curated / Gold |
| `serving` | Serving engine (purple) | Fast analytics engine, feature & vector store, unified data service |
| `apps` | Business applications (purple) | BI dashboards & big screens, AI & risk inference, business outreach & operations |

- Each column uses `col_base` (`grid-columns: 1`, `grid-rows: 3`, `grid-gap: 28`) to stack 3 nodes; when a column's node count differs, adjust that column's `grid-rows` accordingly.
- Node classes: `box_node` (regular processing/application rectangle), `db_node` (database cylinder, `height: 112` keeps two-line labels on the barrel instead of the bottom ellipse), `queue_node` (message queue Kafka), `lake_bronze` / `lake_silver` / `lake_gold` (`stored-data` layered lakehouse, pale yellow / light gray / amber), `gov_node` (governance plane card).
- When nodes within a column have labeled connections (`compute`'s kafka → spark / flink, `lakehouse`'s bronze → silver → gold), write `grid-gap: 64` on that column container to avoid labels pressing on lines; keep 28 for unlabeled columns.
- Use `stored-data` instead of the deprecated `stored_data`; governance connections use plain `->` arrows — don't write `source-arrowhead.shape: triangle` / `target-arrowhead.shape: none` (D2 warns and the direction becomes ambiguous).

**Connections and layout**

- Connection semantics fixed: orange dashed `stream_line` = real-time streaming (second-level, flow animation); blue solid `batch_line` = offline batch processing (T+1); purple solid `serve_line` = data serving and consumption; amber dotted `gov_line` = scheduling and data governance.
- The outer `pipeline` container writes `grid-rows: 1`, `grid-columns: 6`, `grid-gap: 52`, transparent without border; the bottom `governance` container writes `grid-rows: 1`, `grid-columns: 3`, `grid-gap: 20`, connected from `compute` / `lakehouse` via `gov_line` into airflow / catalog / dq.
- Keep the `title` markdown title block at the top (`near: top-center`, transparent, no border): H1 is the diagram name (may include an English name); the next line reads "Orange dashed: real-time streaming (seconds) | Blue solid: offline batch (T+1) | Purple solid: data serving & consumption | Amber dotted: scheduling & data governance".
- Fixed `layout-engine: tala`, `direction: down`, `pad: 32`; tala handles tidy arrangement of the six column containers and the bottom governance plane.
- Budget: 6 columns × 3 nodes + 3 governance nodes, about 30 shapes total; when a stage isn't needed, delete the whole column and adjust `pipeline`'s `grid-columns` accordingly.

**Self-check and delivery**

- After building, look at the full PNG: six columns aligned horizontally, three nodes stacked vertically per column, real-time stream and offline batch colors clear, governance connections landing on the bottom governance plane, no labels pressing on lines.

### Deployment architecture (deployment): enterprise high-availability deployment style and generation rules

The deployment architecture diagram uses the "four stacked layers + Multi-AZ dual-active + separate ops plane below" enterprise high-availability style: **the top title explains the dual-active disaster-recovery theme, five `width: 1120` planes align top to bottom (01–04 stacked inside `main_plane`, 05 `ops_plane` below it), each layer arranges cards with grid, and blue business flow, teal data access, orange dashed heartbeat/replication, and amber dotted ops connections are clearly distinguished**. It does not apply other templates' unified white-card style block, nor write `theme-overrides`.

**Five planes and nodes**

| Plane | Container class | Content |
|---|---|---|
| 01 Public network & edge access | `tier_edge` (3 columns) | End-user traffic, CDN & WAF, smart DNS |
| 02 DMZ boundary load balancing | `tier_dmz` (2 columns) | Primary LB-01 (AZ-1), standby LB-02 (AZ-2) |
| 03 Core business compute cluster | `tier_compute` (2 columns) | `az_box` availability zones A/B, each with 2 `host_node`s, each with 2 `pod_card`s |
| 04 Private data storage & middleware | `tier_data` (4 columns) | Redis Cluster, MySQL Primary, MySQL Replica, Kafka Cluster |
| 05 Unified ops & observability plane | `tier_ops` (4 columns) | Bastion & key management, image & config service, logging & tracing, full-stack monitoring & alerts |

- Node classes: `edge_card` / `dmz_card` / `pod_card` / `ops_card` rectangles, `db_card` cylinder, `mq_card` queue; card labels use two to three lines "name + spec/port".
- `main_plane` uses `main_stack` (`direction: down`, transparent, no border) to stack layers 01–04 vertically; `ops_plane` sits independently at the bottom; container classes come with `width: 1120` and `grid-columns` / `grid-rows` / `grid-gap`.
- `db_card` three-line labels must obey the "global cylinder label rule", using `height: 157` (recommended); for two-line labels drop to 112 (recommended 120).

**Connections and spacing**

- Line semantics: `biz_line` solid blue business traffic (HTTPS origin fetch, AZ traffic), `data_line` solid teal data access (cache, primary/replica DB, messages), `ha_line` dashed orange heartbeat and primary-replica replication (`animated: true`), `ops_line` dotted amber ops and monitoring (SSH, image config, logs, Metrics).
- Reserve enough spacing for labels to avoid `build.mjs` short-connection warnings: `tier_edge`'s `grid-gap: 104` fits "HTTPS :443" / "Resolve"; `tier_dmz`'s `grid-gap: 110` fits "Heartbeat"; `az_box`'s `grid-gap: 64` fits "Service routing".
- Inside `host_node`, `ing1 → gw1`, `ord1 → pay1`, and `db_master → db_slave` have no connection labels (cards already note HTTP/gRPC ports, and the orange dashed line expresses primary-replica replication); a 20px gap can't fit text labels, and adding them presses on lines and triggers warnings.
- Keep the `title` markdown title block at the top (`near: top-center`, `fill: transparent`, `stroke-width: 0`): H1 is the diagram name; the next line is a summary like "Multi-AZ Active-Active DR · Layered Network Isolation · Unified Ops & Observability"; `vars.title` matches the title.
- Fixed `layout-engine: tala`, `theme: 0`, `direction: down`, `pad: 28`; budget about 34 shapes / 23 connections, readability zoom about 76%.
- Self-check and delivery: after building, look at the full PNG and confirm five layers align horizontally, dual availability zones are symmetric, cylinder labels sit on the barrel, and ops dotted lines don't cross business labels; deliver after self-check passes.

### Component architecture (microservices): e-commerce microservice component style and generation rules

The component architecture diagram uses the "four planes + 2×4 core service matrix + right-side support column" e-commerce microservice component style: **the top title explains the four connection semantics, the main stack top to bottom is the access layer, core service matrix, and storage & event bus, while external channels and the observability plane stack vertically on the right**. It does not apply other templates' unified white-card style block, nor write `theme-overrides`.

**Four planes**

| Plane | Container class | Content |
|---|---|---|
| 01 Terminal access & unified gateway | `tier_edge` (4 columns horizontal) | Omnichannel terminals, unified API gateway, e-commerce BFF, open & callback gateway |
| 02 Core e-commerce microservice cluster | `tier_core` (2 rows, 4 services per row) | Row A: user / marketing / order / logistics; Row B: product / inventory / payment / finance |
| 03 Data persistence & async event bus | `tier_data` (4 columns horizontal) | Redis cache, sharded MySQL, Kafka event bus, TiDB ledger DB |
| 04 External channels & cross-cutting support | `tier_ops` (1 column × 4 rows, vertical on the right) | Observability platform, third-party logistics gateway, third-party payment channel, unified message outreach |

- Node classes: `edge_card` access card, `svc_base` (blue) / `svc_promo` (purple) / `svc_core` (indigo bold) / `svc_fulfill` (teal) / `svc_fin` (orange) business services, `db_card` cylinder, `mq_card` queue, `ops_card` support card.
- `db_card` two-line labels obey the "global cylinder label rule"; use `height: 120` (the domain template's original 76 presses into the bottom ellipse and triggers a build warning).
- Connection semantics: `sync_line` solid blue synchronous RPC / HTTP, `data_line` solid teal data storage reads/writes, `async_line` dashed orange async domain events (`animated: true`), `ext_line` dotted gray external ecosystem & observability.

**Layout and grid handling**

- Fixed `layout-engine: tala`, `theme: 0`, `direction: right`, `pad: 36`. The `main_stack` container (`class: main_stack`, `direction: down`, transparent, no border) stacks 01–03 vertically; ELK reverses the order of 01–03 and puts the ops plane below the main stack, so the template uses tala — don't switch back to ELK.
- **The core 2×4 matrix cannot be a single 8-node grid**: do not use nodes that are themselves direct grid cells as connection endpoints — a single 8-node grid makes them overlap and only show half. Instead put `row_a` and `row_b` `core_row` row containers (`grid-columns: 4`, `grid-rows: 1`, `grid-gap: 80`, `label: ""`) inside `tier_core` (`grid-rows: 2`, `grid-columns: 1`, `grid-gap: 16`), and place service nodes inside the row containers; write intra-row and cross-row connections in the `core` container scope, referencing paths like `row_a.order_svc`, `row_b.pay_svc`. Write full paths for cross-layer connections, e.g. `edge.api_gw -> core.row_a.user_svc`, `core.row_b.inv_svc -> data.mysql`.
- **Spacing and labels**: D2's `grid-gap` also becomes padding outside the grid, so increasing the gap inflates container width and height together. Use uniformly `grid-gap: 80` + `width: 1272` (4×210 cards + 3×80 inner gaps + 2×96 side margins, where 96 = 80 grid-gap outer pad + 16; the same 1272 comes from `tier_core`'s 1240-wide `core_row` plus 2×16 grid-gap padding); keep intra-row dependency labels within ≤ 2 CJK (about 7 Latin) characters (the template uses `Price` / `Apply` / `Reserve` / `Acquire` / `Ship` / `Post`) so they fit in the 80px gap. If you need longer labels, increase gap / card size accordingly and rerun the build to confirm no short-connection warnings.
- `tier_ops` keeps `grid-columns: 1`, `grid-rows: 4`, `grid-gap: 44`; external connections start from the actual caller (`logistics_svc → ext_logistics`, `pay_svc → pay_channel`, `kafka → notify_center`) — don't aggregate them into an adapter layer.
- Keep the `title` markdown title block at the top (`near: top-center`, transparent, no border): H1 is the diagram name (may include an English name); the next line explains the four line semantics; `vars.title` matches the title.
- Budget about 28 shapes / 19 connections, canvas about 1931×1590, readability zoom about 64%. After building, look at the full PNG: confirm all 2×4 services are visible without overlap, 03 is below 02, 04 is on the right, and cylinder labels sit on the barrel.

### Business flow (flowchart): enterprise approval four-stage style and generation rules

The business flow diagram uses the "enterprise standard approval + four-stage vertical progression" style: **the top title explains the five connection semantics, four stage containers are arranged top to bottom, nodes within each stage spread left to right, orange dotted lines form return loops inside a stage, and green solid lines connect to the next stage's entry**. It does not apply other templates' unified white-card style block, nor write `theme-overrides`.

**Four stages**

| Stage | Container class | Typical content |
|---|---|---|
| 01 Request initiation & budget pre-review | `stage_1` (light gray `#F1F5F9`) | Start → fill request → department pre-review → budget decision → budget revision return |
| 02 Sourcing & compliance approval | `stage_2` (light blue `#F4F8FF`) | Sourcing comparison → amount tiering → standard approval / large-amount countersign → final approval decision → reject & close |
| 03 Contract procurement & goods acceptance | `stage_3` (light teal `#F0FDFA`) | Issue purchase order (doc) → supplier confirmation → delivery registration → QC decision → exception return/exchange |
| 04 Finance reconciliation & settlement archive | `stage_4` (light amber `#FFFBEB`) | Three-way match reconciliation (core) → invoice consistency decision → discrepancy hold → settlement payment → archive & end |

- Node classes: `start_node` dark start ellipse (`#1E293B` white text), `end_node` green end ellipse (`#059669` white text), `closed_node` pale red rejected-terminal ellipse (`#FEF2F2` red border, red text), `step_node` white step card, `core_node` indigo core step (2px bold stroke), `doc_node` pale yellow `page` output document, `warn_node` orange exception-handling card, `decision_node` purple decision diamond (labels end with "?", `label.near: center-center`), `flow_wrap` transparent 1×1 zero-gap grid cell wrapper that keeps p1 cards at their natural height.
- Connection semantics: `main_line` solid blue main flow, `pass_line` solid green validation passed, `branch_line` dashed purple tiered branch, `loop_line` dotted orange exception return loop, `reject_line` dashed red reject & terminate; outgoing edges of decision nodes must carry labels (`No: ...` / `Yes: ...` + condition description). All five connection classes have `animated: true` (the page opens static by default; in animated mode they flow along arrows); don't delete this when adapting, otherwise animated mode has no connection animation at all.

**Layout and connection handling**

- Fixed `layout-engine: tala`, `theme: 0`, `pad: 36`, `direction: down`. The outer `flow` container carries `stage_grid` (`grid-columns: 1`, `grid-rows: 4`, `grid-gap: 44`, transparent, no border) to lay out the four stage containers `p1`–`p4` top to bottom in written order.
- Stage 1 (`p1`) uses a 4×2 grid (`grid-columns: 4`, `grid-rows: 2`, `horizontal-gap: 188`, `vertical-gap: 80`) with transparent `spacer` cells so its layout spreads across the full stage width: row 1 holds `w_start → w_apply → w_dept_review → w_budget_gate` left to right, and row 2 places `w_budget_fix` directly below `w_dept_review`. Grid cells fill column by column, so keep the written order (col 1: `w_start`, spacer; col 2: `w_apply`, spacer; col 3: `w_dept_review`, `w_budget_fix`; col 4: `w_budget_gate`, spacer). `stage_1` therefore has no `direction`.
- **Unified two-row loop layout**: every stage with an in-stage loop-back uses the same 4×2 grid pattern as p1 — main chain and decision stay on row 1, and the loop handler card sits directly below its return-target card on row 2 (`p1` `w_budget_fix` below `w_dept_review`; `p3` `w_return_handle` below `w_delivery`; `p4` `w_dispute` below `w_reconcile`). The loop return edge runs vertically back into the target card's bottom edge; non-loop reject/pass branches stay on row 1. Keep matching spacer cells (col 1: `w_start`, spacer; col 2: `w_apply`, spacer; col 3: `w_dept_review`, `w_budget_fix`; col 4: `w_budget_gate`, spacer; `p3` col 3 holds `w_delivery` / `w_return_handle`; `p4` col 1 holds `w_reconcile` / `w_dispute`). Loop-grid stages use `horizontal-gap: 130` (p1 keeps `188` in the reference sample) and remove `direction: right` from `stage_3` / `stage_4`; stages without a loop or stacked branch (sample `p2`) keep `direction: right`.
- **No grid-cell stretching**: every card inside any grid stage sits inside a transparent `flow_wrap` container (`grid-columns: 1`, `grid-rows: 1`, `grid-gap: 0`, class `flow_wrap`). The outer grid pins each wrapper cell, while the inner card keeps its declared natural height (`step_node` 78, `start_node` 64, `warn_node` 76, `doc_node` 82, only the decision diamond stays 116) instead of being stretched to the row's tallest item; don't remove the wrappers or their 1×1 zero-gap settings (a default container has 60px padding and would inflate the stage). Edges to wrapped cards use the inner card paths (`w_start.start`, `w_budget_gate.budget_gate`, `w_return_handle.return_handle`, …).
- **Counts follow the actual scenario (templates are reference only)**: the sample's four stages/five columns and node counts are not limits; add or remove stage containers `pN`/classes and update `stage_grid`'s `grid-rows` to the real stage count (reuse `stage_1`–`stage_4` colors cyclically if more stages), and add/remove branches/nodes per the real process.
- Intra-stage return loops (insufficient budget return to adjust, QC exception redelivery, invoice discrepancy re-reconcile) are written inside the stage container and isolated by it; under tala the stage containers align at equal width, and every loop stage uses the two-row grid pattern above (dedicated small vertical loop in the second row) instead of letting tala scatter the handler card to the right. Don't switch back to `elk` / `dagre`.
- tala moves labels that don't fit inside an ellipse's inscribed area outside the shape (`OUTSIDE_TOP_CENTER`), so `start_node` / `end_node` / `closed_node` / `decision_node` hard-code `label.near: center-center`; don't delete them when adapting.
- Under tala, `p1`–`p4` are equal-width and vertical, shaped like the swimlane diagram; `build.mjs`'s swimlane detection skips outer containers carrying `stage_grid` (flowchart) or `pipeline_stack` (CI/CD), so it won't reroute cards and connections as a swimlane.
- Inter-stage main chain uses `pass_line` from decision nodes to the next stage's entry node (e.g. `p1.w_budget_gate.budget_gate -> p2.sourcing`, `p2.approve_gate -> p3.w_po_doc.po_doc`, `p3.w_qc_gate.qc_gate -> p4.w_reconcile.reconcile`), with labels like "Yes: To sourcing". `build.mjs`'s `routeFlowchartStageLinks` routes the stage-1 → stage-2 link right → down → left → down: from the stage-1 decision's right vertex to the stage's right margin, down across the gap between stages, left to the stage-2 entry card's center, then down into its top edge; when the stage-2 entry card already has an outgoing route exiting through its top edge (tala does this when a stage-2 back-loop offsets the entry card below the main row), the link instead runs down stage 2's left margin and enters the entry card's left edge to avoid overlapping that outgoing route; later stage links (stage 2 → 3, 3 → 4, …) keep their tala route unless they cross another inter-stage link, in which case `build.mjs` reroutes them orthogonally from the source top edge via the source stage's right margin and the next gap into the target top edge; no connection `route` needs to be written in the `.d2`.
- `build.mjs`'s `centerFlowchartGridCards` centers each leaf card vertically inside its `flow_wrap` cell across all grid stages (row-1 cards in the same grid share a horizontal centerline) and shifts attached connection route endpoints; `alignFlowchartColumns` then snaps all stages into shared vertical columns so upper/lower cards line up across stages: leaf card centers within 80px across stages 2–4 form a column and move to its median center, then stage 1's four columns snap to the first four shared columns (start, first step, review/loop, decision); transparent spacers are ignored and attached connection routes are updated; keep loop-grid `horizontal-gap` near 130 so their columns stay in the same clustering bands as the flow-stage columns; don't hand-tune coordinates.
- Keep the `title` markdown title block at the top (`near: top-center`, transparent, no border): H1 is the diagram name (may include an English name); the next line explains the five connection semantics; `vars.title` matches the title.
- Budget about 50 shapes (including 15 hidden `flow_wrap` containers + 9 hidden spacers) / 24 connections, canvas about 2000×2120, readability zoom about 62%; after building and self-checking, inspect the full PNG to confirm four stages top to bottom, every loop stage in its 4×2 layout (row 1 main chain, row 2 loop card directly below the return target: p1 `budget_fix` below `dept_review`, p3 `return_handle` below `delivery`, p4 `dispute` below `reconcile`), all grid cards at their natural heights (78/64/76/82, only the 116px diamond taller) and vertically aligned with shared columns (the fifth column is reserved for later-stage exception nodes such as rejected), no overlapping connections or labels.
- Label length follows the aligned column spacing: after `alignFlowchartColumns`, adjacent labeled columns are roughly 110–150px apart depending on stage column count, so keep edge labels short (template uses `Auto check`; Japanese sample uses `照合開始`); longer labels trigger the too-short labeled connection warning instead of widening the grid and breaking column alignment.

### CI/CD pipeline diagram (cicd): dark DevSecOps style and generation rules

The CI/CD pipeline uses the dark engineering style (Midnight Engineering) of "four stages on top + platform base below": **canvas `#0B1120`, stage columns `#111827`, cards `#1E293B`, light text; the top title explains the four connection semantics**. It has its own dedicated classes, doesn't write `theme-overrides`, and doesn't use the shared white-card classes.

**Structure and styling**

| Block | Container class | Content |
|---|---|---|
| Outer | `pipeline_stack` (`direction: down`, transparent, no border) | Stacks `stages` and `platform` |
| Stages 01–04 | `stages_grid` (1 row, 4 columns, `grid-gap: 48`) | s1 continuous integration, s2 artifacts & config, s3 staging verification, s4 production release |
| Each stage column | `col_base` (1 column, 4 rows, `grid-gap: 24`) | 4 nodes per stage; use `style.stroke` / `style.font-color` for the stage color |
| 05 Platform base | `platform_bar` (1 row, 4 columns, dashed dark bar) | Secrets & signing center, cluster audit & policy, on-demand load-test pool, full-stack monitoring & alerts |

- Node classes: `card_pill_start` blue start pill (source commit), `card_pill_end` green end pill (full rollout), `card_std` regular step, `card_gate` amber gate (starts with ◆), `card_store` purple artifact (starts with [Artifact]), `card_rollback` red dashed rollback (starts with ↺), `card_ops` base card.
- Connection semantics: `step_line` solid blue in-stage step, `handoff_line` animated green cross-stage promotion (`animated: true`), `rollback_line` dashed red SLO exception rollback, `ops_line` dotted amber platform support.

**Layout notes**

- Fixed `layout-engine: tala`, `theme: 200`, `pad: 36`, `direction: down`. Under tala the three cross-stage `handoff_line`s use orthogonal polylines and don't cross cards (ELK draws slanted lines crossing the 02/03 column cards); don't switch back to `elk`.
- **The platform base must sink to the bottom**: `platform` and `stages` are siblings under `pipeline_stack`, plus a hidden edge `stages -> platform: {style.opacity: 0}`. With only the four `ops_line`s, the layout engine may place the base to the right of the canvas, with four ops lines crossing stage columns 03/04 horizontally. The hidden edge doesn't participate in page animation.
- **Base aligns column by column with stage columns**: `card_ops` is 268 wide (= s1–s3 stage column width: card 220 + padding on both sides), the last base node writes `width: 656` separately (= s4 two-column subgrid width), and `platform_bar`'s `grid-gap: 48` matches `stages_grid`; this makes the base the same width as the stage area, with the four `ops_line`s dropping vertically from each column center onto the base card directly below. With default 242-wide base cards, tala narrows the base and pushes it left, leaving a gap under column 04. Adjust both widths when changing stage card width or the s4 grid.
- **Put the base title at the bottom**: `platform_bar` writes `label.near: bottom-center`. With the title at the top, the four vertical ops lines would cross the title text.
- **Use a 2×2 subgrid for the production release column**: `s4` overrides `grid-rows: 2`, `grid-columns: 2`, `grid-gap: 72`, and the four cards fill in written order into row 1 "Canary Progressive Rollout → Automated SLO Checks" and row 2 "Full Production Rollout / Auto-rollback in Seconds". With a single column of 4 rows, the `Healthy` and `Error` outgoing edges share one vertical axis, labels stack on the middle card, and the rollback line crosses the full-rollout card; `grid-gap` needs to be ≥ 72 to fit the `Healthy` / `Error` labels (24px without labels isn't enough and triggers short-connection warnings).
- Keep the `title` markdown title block at the top (`near: top-center`, transparent, no border): H1 is the diagram name (may include an English name); the next line explains the four connection semantics; `vars.title` matches the title.
- Budget about 28 shapes / 20 connections, canvas about 1896×1169, readability zoom about 65%; after building and self-checking, inspect the full PNG to confirm four stages horizontal, production column branches non-overlapping, base cards aligned with stage columns, and four ops lines vertical without crossing stage columns.

### Layered architecture (layered): caller + five capability bands style and generation rules

The layered architecture uses the "dark caller card + white platform box + five colored capability bands" style: **canvas `#F6F9FC`, platform box `#FFFFFF`, capability bands colored by semantics (slate / indigo / teal / amber), component cards white with thin strokes**, with its own palette defined in `classes` and `vars`'s `theme: 0` + `dark-theme: 200` + `theme-overrides`.

**Structure and styling**

| Block | Container class | Content |
|---|---|---|
| Caller | `actor_card` (316×64, dark background white text) | Business-side caller, outside the platform box |
| Platform box | `platform_box` (1 column, 5 rows, `grid-gap: 20`, white background with shadow) | Stacks 5 capability bands top to bottom |
| 01 Access & integration | `band_slate` (3 columns) | Request intake / flow registration / result callback |
| 02 Orchestration layer | `band_indigo` (3 columns) | TradeOrchestrator / StateMachineService / TradeContext |
| 03 Core trading layer | `band_indigo` (5 columns) | Validation & auth → pricing & fees → resource reservation → persistence & payment → fulfillment dispatch |
| 04 Capability layer | `band_teal` (4 columns) | Risk control / pricing / distributed transactions / message outreach |
| 05 Data & infrastructure | `band_amber` (3 columns) | Primary trade DB / distributed cache / external ecosystem gateway |

**Layout notes**

- Balance width per layer by column count so all five bands are equal width: 3 columns `316×3 + 24×2 = 996`, 4 columns `231×4 + 24×3 = 996`, 5 columns `180×5 + 24×4 = 996`; when changing column counts, recompute card widths for the same total width — don't just change `grid-columns`.
- Don't draw connections between layers (connecting grid cells disrupts layout); layering is expressed by vertical order; the only exception is the five-step pipeline in the 03 core trading layer, chained with `step_line` and labeled `01`–`05`.
- At the top level keep only `caller -> platform` (`main_line`) and `platform -> caller` (`back_line`) as two independent round-trip connections; bidirectional arrows are forbidden; **both labels must be ≤ 4 CJK (about 8 Latin) characters** (the template uses "Request" and "Response") — long labels overlap at the same horizontal position; ELK places the round-trip lines side by side within about 90px, so anything over that width will overlap.
- Choose component classes by semantics: `card_entry` regular entry, `card_core` key step (bold), `card_muted` auxiliary component, `card_cap` capability engine (teal stroke), `card_store` data storage (amber), `card_ext` external ecosystem (dashed).
- Keep the `title` markdown title block at the top (`near: top-center`, transparent, no border): H1 is the diagram name; the next line describes the request flow; `vars.title` matches the title.
- Budget about 26 shapes / 6 connections, canvas about 1260×1190, readability zoom about 98%; after building and self-checking, inspect the full PNG to confirm the five bands align left/right, pipeline numbers are consecutive, and the two round-trip connection labels don't overlap.

### Connection colors: unify by direction, not by business name

Connection colors in a diagram express only **direction/role**, not specific business meaning. The same direction must use the same color; otherwise readers split one chain into several.

1. **Forward → `main` (solid indigo)**: advancing along the flow, initiating calls downstream, writing to downstream storage. Calls that "ask downstream for data", such as evidence retrieval or document lookup, also count as forward.
2. **Reverse → `back` (solid teal)**: returning results, sending data back, reading back from storage or upstream. Return lines always use this one color — never one purple and one gray.
3. **Side channel → `async` (dotted gray-blue)**: relationships parallel to the main chain that aren't sequential steps, such as startup provisioning (rules, config), capability dependencies (LLM, templates), and external platform sync.
4. **`event` / `warn` only when semantics truly require them** (event-driven, failure rollback); if used, use them consistently as a class; do not use them to convey "direction".

How to check: group the diagram's connections by color; if a color appears in both forward and reverse directions, the color scheme is wrong; if one direction appears in two colors, it is also wrong.

`data` remains reserved for "direction-agnostic pure data flow" (such as data movement in a pipeline); once a diagram uses directional colors, don't mix in `data`, otherwise purple would represent both forward and reverse at once.

### Connection direction: orient by call and data flow

Arrow direction has only three valid justifications; don't draw by "what looks natural". After writing each connection, self-check: **A → B holds because A calls B, A hands data to B, or A is the previous step before B.**

1. **Call relationship**: caller → callee (whoever initiates the call in code; the arrow points to the callee). Place clients, tools, and external service nodes on the callee side. Example: `service_a → shared_store → service_b`.
2. **Data / context flow**: producer → consumer. Inputs that are "read", such as config, rules, and prompts, have arrows from provider to consumer — not reversed as "the consumer fetches". Example: a rule source provides rules, so the arrow is `RuleSource → planner` (labeled "available rules"), not `planner → RuleSource`.
3. **Execution order (flow / state)**: previous step → next step; step numbers must match arrow direction.

Common pitfalls and how to handle them:

- **Dependency ≠ direction**: when a node "depends on" a data source, the arrow still follows the actual data flow. Reversing it reads as "downstream writes upstream".
- **Return traffic** (return values, callbacks, SSE, responses) is by default **split into two independent connections**: one outbound, one return, each with its own directional label (`Request` / `JSON / SSE`), instead of packing both directions into one label with `<->`. Page and export use D2 native routing directly; the build does not offset or smooth round-trip lines — labels on two opposite connections between the same pair of nodes may sit very close or overlap; when necessary, shorten labels, move explanations into the node's second line, or switch to `<->`; to make direction recognizable at a glance, use the `back` class for return lines (teal, see "Connection colors" above), keeping labels to a single line and ≤ 6 CJK (about 12 Latin) characters. Only fall back to `<->` when the return line spans multiple nodes, detours noticeably, or widens the canvas.
- **Shared context / shared state** (e.g. session state) is not a step in the flow: put it in a separate "Shared context" node with no arrow, and label it "read/written by all nodes, not part of sequencing", so it isn't mistaken for the next step.
- **Startup relationships** (initialization, config loading, dependency injection): don't draw runtime arrows; write them into the "startup/initialization" node's text, or draw only "initialization provides data to whom".
- **Container-level connections express only "the whole and the outside"**: whenever a specific node is involved, connect the specific node (`assessor → engine.input` is better than `assessor → engine`), otherwise readers don't know which one is actually called.
- **Both directions need labels**: each line labels only its own direction (`Request`, `JSON / SSE`, `Write state`, `Read state`); don't label only one and leave readers guessing the other.
- When an external system has write actions (push, sync), keep a one-way arrow and label it `async`; don't merge it with reads into a bidirectional pair.

### Engine selection: templates fix their engine; other diagrams choose by topology

- **Fixed by template**: `tala` — `data-pipeline`, `deployment`, `microservices`, `org-chart`, `flowchart`, `cicd`; `elk` — `layered`, `er`, `timeline`, `sequence` (the `sequence-diagram` shape ignores the layout engine); `dagre` — `swimlane`, `state-machine`, `mindmap` (matching the sample's smooth arcs). Keep each template's engine: `tala` keeps the org chart's orthogonal reporting lines and horizontal centers, the data pipeline's six-column grid and bottom governance plane, deployment's stacked planes / dual AZs / 1120 grid spacing, the microservice 01 → 02 → 03 order with ops stacked on the right, the flowchart's four equal-width vertical stages with intra-stage loops, and CI/CD's four-stage layout, orthogonal delivery lines and column-aligned base; `elk` keeps the layered architecture, the ER rounded right-angle polylines, and the timeline's horizontal phases with `grid-rows` stacking and hidden `spacer` order edges; `dagre` keeps swimlane and state-machine ordering. Don't switch these templates back. TALA is random but won't change the tree hierarchy, six-column grid, stack order or 2×4 service matrix; after changes you still need to rerun self-check and inspect the full PNG.
- **Other architecture-type diagrams may try `--layout tala` as a readability fallback**: when ELK is too wide and compressing the main chain and removing loop-back lines still doesn't help, try `--layout tala`; it is random and may change main-chain direction or add detours. For non-template-default linear pipeline diagrams that are unclear under ELK, try `--layout dagre`. After any switch rerun `check.mjs` and inspect the full PNG.
- **Sequence diagrams**: the top-level `shape: sequence-diagram` rules take precedence; don't apply ordinary topology rules.

## Readability tuning

The "readability" line in `build.mjs`'s receipt is the estimated zoom when the page's default "fit width" is used (up to 2× enlargement); below 45% it emits a warning, and `check.mjs` also prints the measured value. Each extra layer in D2's ELK (each extra segment on the main chain) widens the diagram by roughly 450px; at a 1440px-wide viewport a horizontal main chain of more than 5 segments shrinks below 40% and text becomes unreadable. Adjust in the order below, changing only one class of problem per round, then rebuild and inspect the screenshot again.

**First eliminate loop-back connections** (they blow up the canvas and push nodes into wrong positions):

1. **Connections that leave a container and return to the same container** (e.g. `service_a -> shared_store -> service_b`): ELK treats this as a cycle, puts intermediate nodes last, and pulls a return line across the whole diagram. Split containers by stage, such as "sync acceptance" and "background execution", to make the flow unidirectional.
2. **Draw return traffic as its own reverse line** (e.g. SSE pushed back to the frontend): write two independent connections, each labeled with its own direction (`Command` / `SSE`), using the `back` class for the return; merge into `<->` only when the reverse line detours noticeably or widens the canvas.
3. **Container-level config and telemetry connections** (`config_center -> api`, `api -> telemetry`): remove the connections and put them into a "configuration & observability" container as background nodes.

**Then shorten the main chain**:

4. Merge adjacent nodes within the same synchronous step (e.g. "API layer" and "command acceptance").
5. Remove hub nodes that only relay (e.g. a small adapter layer): draw directly which external system is called by whom, and put the adapter layer into the external container's label (`External services (via adapter layer)`). This also makes the call relationship visible.
6. Express the executor as a container label (e.g. "Background execution (background worker in the same process)") instead of occupying a separate layer.
7. Connection labels state only what flows, 2–6 CJK (about 4–12 Latin) characters (`enqueue`, `claim`, `create · report`); move explanatory text into the node's second line. Longer labels mean larger layer spacing.

**Switch direction last**: if the compressed main chain still has ≥ 6 segments, change to `direction: down`. A tall diagram gets a taller display height on the page, and about 6 segments can usually reach above 60%.

**Delete details first, then discuss layout**:

8. When a diagram is too dense and text too small, the first reaction should not be switching engines but deleting details inside nodes: class names, concurrency counts, timeouts, field names, and response structures should not appear on the diagram. Nodes keep "core noun + one qualifier" (≤ 10 CJK, about 20 Latin characters), connection labels 2–6 CJK (about 4–12 Latin) characters. After deleting, the canvas usually shrinks and zoom improves, easing layout problems naturally. See "Abstraction" in `extraction.md` for the three-step node extraction self-check.

**Leave space in gaps for labels**:

9. When adjacent nodes (vertically or horizontally) have a labeled connection between them, container-level gaps must reserve room for the label: `vertical-gap` **64–80**, `horizontal-gap` **72–96**; other unlabeled chains in the same container share this gap — better a slightly looser column than labels pressed onto arrows.
10. When a label doesn't fit, prefer shortening the label (2–6 CJK / about 4–12 Latin characters) or moving the explanation into the node's second line, and only then increasing the gap; an overly large gap scatters the whole column and loses the block feel.
11. `build.mjs` warns on "labeled but too-short" connections: `[warning] Connection with label "…" is only Npx long but the label needs about Mpx: increase vertical-gap / horizontal-gap of the container between src -> dst (unlabeled connections can keep smaller gaps), or shorten the label`. Required space is the label dimension along the connection's main direction (height for vertical lines, width for horizontal lines) plus 40px of margin; when you see this warning, increase the corresponding container's gap as suggested — don't ignore it.

**Switching engines is a fallback**: when architecture-type ELK is too wide, try `--layout tala`; for non-template-default linear pipeline diagrams that are unclear under ELK, try `--layout dagre`. Any switch must rerun `check.mjs` and inspect the full PNG, also checking zoom, main chain direction, container nesting, and connection detours — don't compare only canvas size or zoom percentage.

**Details**:

- `shape: person` size varies with label width; write short names only on person nodes (`Customer`), and put actions on connection labels.
- When a connection crosses a container title, add `label.near: bottom-center` on that container to move the title to the bottom.
- If the shape count in the build receipt is significantly higher than the number of nodes you wrote, it is usually because `\n` in a label was written as a real newline, turning the remainder of the label into stray nodes (see step 4 "Build" in SKILL.md).
