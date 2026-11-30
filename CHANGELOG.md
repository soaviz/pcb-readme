# Changelog

All notable changes to this project are recorded here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses [Semantic Versioning](https://semver.org/). While the version is below 1.0, the hardware passport format may change between minor versions.

## [Unreleased]

Branches `feat/immersive-experience` and `feat/circuit-awakening-studio`. Not on the production site.

### Added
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
