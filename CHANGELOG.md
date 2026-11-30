# Changelog

All notable changes to this project are recorded here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses [Semantic Versioning](https://semver.org/). While the version is below 1.0, the hardware passport format may change between minor versions.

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
