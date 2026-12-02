# Changelog

All notable changes to this project are recorded here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses [Semantic Versioning](https://semver.org/). While the version is below 1.0, the hardware passport format may change between minor versions.

## [Unreleased]

### Added on `feat/hardware-intelligence-workspace`
- Hardware Intelligence workspace (the board page's Intelligence mode, formerly Workspace): sections grouped as Explore, Intelligence, Validate, Compare, Connect, Create and Export, opening on an Overview with source coverage instead of a score; a knowledge graph whose every relation names its evidence; a net explorer that keeps shared net names apart from drawn copper; an evidence explorer; a query console over the read-only MCP tools; design analytics. One selection is shared by the board view, the studio and the workspace, and one inspector shows every evidence record of the selection. [docs/HARDWARE_INTELLIGENCE.md](docs/HARDWARE_INTELLIGENCE.md)
- Pure modules in `src/intelligence/`: `orchestrator.js`, `evidence-registry.js` (JSON Pointers resolved and compared with `hardware.json`), `knowledge-graph.js`, `capabilities.js`, `analytics.js`, `query-dispatcher.js`, `dataset.js`.
- Landing page: new subheading, an Open Intelligence Workspace button and four sections whose figures are computed live from the bundled board.
- Tests: `test/evidence-registry.test.js`, `test/intelligence-workspace.test.js` (17), `test/e2e_intelligence.py` (59 checks); CI runs the workspace and intelligence browser suites on Chromium and WebKit.

### Changed on `feat/hardware-intelligence-workspace`
- The workspace opens on Intelligence → Overview. The Connect section runs the MCP server from a local checkout and states that the context tools are not on `main` yet and that no client connection was tested.

### Added on `feat/open-core-saas`
- The live site's address is now https://pcb-readme.vercel.app/ in the README files, `package.json`, the social preview image and the example output. Schema identifiers keep their `soaviz.github.io` URLs, since every passport already written names them.
- EDA adapter registry (`src/adapters/registry.js`, `pcb-readme adapters`): formats, import and export capabilities, authentication, API availability, verification status and limits for KiCad, Eagle, MODI Factory (unverified, no integration), Altium and EasyEDA (not read) and a generic placement engine.
- Generic placement exchange (`src/adapters/placement.js`, `pcb-readme placement export/import`): positions from a CSV applied to a copy of the board and compared with the original; duplicate and unknown references are refused, not guessed; tracks are not moved.
- Documents for the open core and the cloud: `docs/SAAS_ARCHITECTURE.md` (rewritten), `docs/IMPLEMENTATION_PLAN.md`, `docs/SECURITY_MODEL.md`, `docs/COST_CONTROL.md`, `docs/BILLING_SPEC.md`, `docs/EDA_INTEGRATION.md` and `implementation-state.json`. The cloud control plane itself is in a separate private package and is not deployed.
- `test/adapters.test.js` (5 tests).

### Added on `feat/agent-infrastructure` (0.5, Agent Infrastructure)
- `src/agent/context.js`: evidence-linked `ai-context.json` and `AI_CONTEXT.md` (`schema/ai-context-0.1.json`). Facts carry JSON Pointers into hardware.json; measurements their method; requirements, imported reports, comparisons and unknowns their own lists. `addInterpretation()` accepts an AI statement only with a model and evidence ids present in the file.
- `src/agent/tools.js`: nine read-only MCP context tools (`trace_net`, `get_schematic_context`, `get_design_intent`, `compare_candidates`, `compare_revisions`, `get_drc_report`, `get_erc_report`, `get_evidence`, `export_hardware_context`), on with `pcb-readme mcp --context`. No tool takes a path; answers are capped. Without the flag the server is unchanged. The server tells agents that file text is data, not instructions.
- `pcb-readme context` and `pcb-readme ci` (comparison with a git revision, intent check, review; exit code 2 on a failed requirement).
- GitHub Action: optional `check` step with `compare-base`, `intent`, `drc-report`, `erc-report`, `fail-on-intent`; output `intent-failures`. Off by default.
- Workspace section Connect: the context for agents built from everything open, MCP, CLI and Action snippets with the real file names, and a plain statement of local mode.
- `test/agent.test.js` (6 tests, including the Action's check script run as written); 5 more browser checks.

### Added on `feat/hardware-context` (0.4, Hardware Context)
- `src/schematic-nets.js`: schematic wiring of KiCad 6+ projects as nets (pins placed from embedded symbol definitions with rotation and mirror, wires, junctions, local, global and hierarchical labels, power symbols, hidden power input pins, sheet instances), and `mapSchematicToBoard` (same, split, merged, differs, not on board). Checked on HackRF One (379 of 379 nets) and pico-ice Rev3 (97 of 97). Buses are not read.
- Passport 0.3 (`schema/hardware-passport-0.3.json`) with `schematic.wiring`, written only with `--passport-version 0.3`. 0.2 stays the default. `migratePassport()` upgrades 0.1 and 0.2 files and records that it did.
- Design Intent Compiler (`src/intent/intent.js`, `schema/design-intent-0.1.json`, `schema/intent-report-0.1.json`): 17 requirement kinds and component constraints, validated before evaluation, each result pass, fail, unknown or not applicable with classed evidence. `pcb-readme intent`, exit code 2 on a failure, `--template`.
- Preflight (`src/review/preflight.js`): twelve file-hygiene checks. Not a design rule check.
- Import of KiCad DRC and ERC JSON reports (`src/review/reports.js`), checked against KiCad's published structure and linked to the board by uuid; `review.json` (`schema/review-0.1.json`) and `REVIEW.md`. `pcb-readme preflight --drc --erc`.
- The parser records every zone definition, filled or not (`board.zoneDefs`).
- Workspace sections Intent and Review. New modules are exported from `src/index.js`.
- Fixtures `wired-*.kicad_sch`, `wired-board.kicad_pcb`, `wired-drc.json`, `wired-erc.json`, `wired-intent.json`; `test/context.test.js` (12 tests); 14 more browser checks.

### Added on `feat/hardware-review` (0.3, Hardware Review)
- `src/review/compare.js`: comparison of two or more candidate boards. A table of figures, each classed extracted, measured or estimate with its method. Routed track length is measured from drawn copper; a per-net Euclidean minimum spanning tree of pad centres is reported separately as a placement estimate, also for the nets that have no copper yet. Nets joined by drawn copper are counted with Net Trace started from one pad.
- Component-level diff (reference, value, footprint, movement, rotation, side, pad nets) and net-level diff (pads joined and left as `REF.pad`, new and gone nets, same pads under another name), on top of the existing component pairing and track, via and zone comparison.
- `src/review/overlay.js`: before/after overlay SVG. The earlier file is dashed, the later solid, changed parts boxed, with a legend.
- `comparison.json` (`schema/hardware-comparison-0.1.json`) and `COMPARISON.md`. Each candidate records the SHA-256 and size of the file and, from the command line, what git says about it.
- `pcb-readme compare` takes more than two boards and `--json`, `-o`, `--baseline`, `--align`, `--nets`, `--no-connectivity`. A board named `path@revision` is read from git. `compare a b` with no option prints the same table as before.
- `src/hash.js`: synchronous SHA-256 in plain JavaScript, checked against node:crypto.
- Engineering workspace: a fifth mode on the board page (`?mode=workspace&tab=…`) with Explore, Understand, Compare and Passport sections. `workspace/`.
- Fixture `test/fixtures/rev-c.kicad_pcb` (a third candidate), `test/review.test.js` (13 tests), `test/e2e_workspace.py` (browser checks), `docs/HARDWARE_REVIEW.md`.

Branches `feat/immersive-experience`, `feat/circuit-awakening-studio` and `feat/roadmap-build`. Not on the production site.

### Added
- Net Trace (`src/intelligence/net-trace.js`): distance along the drawn copper of one net from one component. Tracks, vias, pads and filled zones join where their copper outlines overlap. Net Pulse uses it: light runs along the real tracks at one fixed speed and pads light when it arrives. The stage says it shows connectivity, not current direction or magnitude.
- Surface finish in Immersive mode (`viz/finish.js`): solder mask sheen, a metal sheen on pads in their drawn colour, via depth, a light on the focused part and via barrels in the layer stack. Each effect measured for frame time; `?finish=` chooses them.
- FAQ on the landing page, linked from the top bar: seventeen questions in English and Korean, search, categories, a link per question. The answers are in the page before any script runs.
- Schematic reading (`.kicad_sch`): sheets, symbol fields and typed manufacturer part numbers, with a cross-check against the board. `--sch` and `--no-sch` on the command line, "Add schematic files" on the page.
- Passport format 0.2: `schematic`, `bom[].mpns`, `source.license_in_file`, `source.format`, `source.reader_notes`. Additive. `schema/hardware-passport-0.2.json`.
- Eagle board files in XML form (`.brd`) are read into the same model. Sizes that Eagle leaves to its design rules are reported as unknown.
- A licence written in the board file is read, with where it was found. Board text variables fill the title block.
- `pcb-readme query` and `pcb-readme mcp`: lookups over a passport for people and for agents.
- `pcb-readme galaxy`: relations between several boards by shared BOM lines, footprints and net names.
- GitHub Action (`action.yml`) and `--stable`, which keeps the recorded time while the board file is unchanged.
- Revision comparison: tracks that were only cut at other points are told apart from new and removed copper, and zone fills are compared per layer.
- Community gallery joined by pull request (`gallery/community.json`, empty), its validator and template, and a consent proposal for review.
- KiCad 9 checked on a real board, KiCad 10 on small test files: `docs/KICAD_VERSIONS.md`.
- Studio mode with ten scenes over one board: Hardware Constellation, Circuit Anatomy, Physical to Intelligence, Routing Awakening, Placement Evolution, Circuit DNA, Circuit Universe, Routing Density, Via Journey and AI Hardware Exhibition. One selection and one inspector are shared by all scenes. `?mode=studio&scene=<id>`.
- `src/intelligence/`: board-scoped entity ids, capabilities and limitations per file, provenance labels, JSON Pointer evidence into the real `hardware.json`, component and net graph, track comparison of two files, component matching, routing density grid, Circuit DNA.
- Revision comparison on the board, using the bundled pico-ice Rev2 or any second local file.
- Landing board that comes apart on scroll, with a slider, a toggle and a reset. Generated from the bundled board by `scripts/build-hero.js`.
- The parser records ids, raw net tokens and via end layers. Undeclared net numbers are kept as unresolved.
- Test fixtures for KiCad 5 syntax, named nets, two revisions and hostile strings. 15 more unit tests and a second browser suite, `test/e2e_studio.py`, with 124 checks.
- Documents: `docs/STUDIO.md`, `docs/QA_REPORT.md`, `docs/RELEASE_NOTES_DRAFT.md`.
- Immersive layer "Circuit Awakening" in `viz/`: landing hero drawn from the bundled board, awakening sequence on open, Component Focus, Net Pulse, layer stack, Exhibition Mode, Hardware Identity Card.
- Three modes on the board page: Immersive, Engineering and Exhibition. Engineering is the 0.2.0 viewer.
- `?mode=immersive|engineering` and `?motion=off|low|full` URL parameters.
- Archivo typeface, bundled under the SIL Open Font License.
- The parser records the net of every track segment, arc and via.
- 8 unit tests and 47 browser checks for the new layer.

### Changed
- Circuit Anatomy and Circuit Universe turn faster: a picture stands in for each plane while the view moves, and Universe blocks are painted on a canvas. Vector drawings return at rest.
- The landing page lists of what works and what is not built follow the new features.
- Landing headline is now "Hardware, decoded." The actions are Upload KiCad PCB, Explore a board, View on GitHub and Paste GitHub URL.
- Layer names from a board file are escaped in generated markup.
- CI runs both browser suites on `main` and on `feat/**` branches.
- Landing page: new headline, four primary actions, the gallery presented as a museum of six exhibits. All six boards, their repositories and licences are unchanged.
- Picking a part scrolls the BOM inside its own table and no longer moves the page.
- Downloaded blob URLs are kept for 60 seconds instead of 2.
- Leaving the exhibition or the guided run before fullscreen has started no longer leaves the page in fullscreen behind a hidden element.
- The landing board returns to exactly its assembled state after a smooth scroll back. A sub-pixel skip could leave it a fraction short.

### Unchanged
- Passport format 0.1, every export, the command-line tool and all existing URLs. CLI output is byte-identical to 0.2.0 apart from the timestamp.

## [0.2.0] - 2026-12-01

### Added
- Hardware passport: `hardware.json` with project, source and licence, file hash, copper layers, vias by size, tracks by width, every net with its pads, every component with its position, and the bill of materials.
- JSON Schema for the passport at `schema/hardware-passport-0.1.json`.
- `HARDWARE.md` and `AGENTS.md` exports. `AGENTS.md` tells AI agents to use the recorded facts and not to infer circuit function, voltages or part numbers.
- "Download all" as one zip, written in the browser with no dependency.
- Project cards sized for GitHub, X, LinkedIn and Threads.
- Consent declaration with two independent fields, public listing and AI training. They are written into the exported files only. There is no collection service.
- Gallery of six open hardware boards, each with its repository and licence.
- Error panel for failed GitHub requests, with the reason, a retry button and a bundled fallback.
- "Works today" and "Roadmap: not built" sections in the app and the README.
- Browser test suite (`test/e2e.py`), runnable on Chromium and on Playwright's WebKit build, and a CI workflow.
- Project documents: contributing guide, security policy, architecture notes, roadmap, brand guide and a licence review of the gallery boards.

### Changed
- The README now describes the project as a hardware context compiler.
- Stated KiCad support corrected to the formats that were actually checked: KiCad 5, 6, 7 and 8.
- The HackRF One gallery entry now shows the licence stated in the board file, CERN-OHL-P v2.

## [0.1.0] - 2026-11-30

### Added
- Parser for KiCad `.kicad_pcb` files and an SVG renderer, with no dependencies.
- Interactive board view: pan, zoom, front and back, layer toggles, part lookup.
- Board facts, bill of materials, README generator and a share card.
- Comparison of two boards by via count and track length.
- Loading from a GitHub repository or file URL.
- Command-line tool and English and Korean interface.

[0.2.0]: https://github.com/soaviz/pcb-readme/compare/3432cce...v0.2.0
[0.1.0]: https://github.com/soaviz/pcb-readme/commit/3432cce
