# Roadmap

Targets, not promises. Nothing below exists yet unless it is marked done. "Done on `feat/roadmap-build`" means built and tested on that branch, not released. What works today is listed in the [README](README.md#works-today).

## Next 30 days: make 0.2 dependable

- Fix rendering and counting bugs reported against real boards
- Done on `feat/roadmap-build`: read the licence a designer writes into the board file
- Done on `feat/roadmap-build`: KiCad 9 checked on a real board. KiCad 10 on small test files only. See [docs/KICAD_VERSIONS.md](docs/KICAD_VERSIONS.md). Next: a full KiCad 10 board
- Manual test on Safari for macOS and iOS, results recorded in the repository
- Studio preview (`feat/circuit-awakening-studio`): device checks on Safari, iOS and Android, a screen reader pass, and a decision on merging. Built and tested on the branch, not released. See [docs/QA_REPORT.md](docs/QA_REPORT.md)
- Done on `feat/roadmap-build`: faster turning in Circuit Anatomy and Circuit Universe, measured before and after. 60 frames per second in headless Chromium except Universe on the largest board. The WebKit build is still below. See [docs/QA_REPORT.md](docs/QA_REPORT.md)
- Done on `feat/roadmap-build`: GitHub Action that regenerates the passport files on every push

## Days 31 to 60: more of the design

- Done on `feat/roadmap-build`: read the schematic (`.kicad_sch`) for sheet names, symbol fields and typed part numbers. Next: schematic wiring and pin names
- Done on `feat/roadmap-build`: passport format 0.2, with a [migration note](docs/PASSPORT_0.2.md)
- Revision comparison drawn on the board: built on the studio branch (tracks and placement). Zone fills and tracks re-cut at other points are now compared on `feat/roadmap-build`. Next: arcs that were re-cut
- Done on `feat/roadmap-build`: Via Journey and Circuit Anatomy checked against a KiCad 9 file
- Hardware Galaxy: built as a command and a library on `feat/roadmap-build`. Next: a view on the web page
- Done on `feat/roadmap-build`: `pcb-readme query` and an MCP server. See [docs/AGENT_QUERY.md](docs/AGENT_QUERY.md)

## Days 61 to 90: sharing

- Done on `feat/roadmap-build`: opt-in gallery joined by pull request. The list is empty until an owner adds a board. See [docs/GALLERY.md](docs/GALLERY.md)
- Written, open for comment: [a proposal](docs/AI_TRAINING_CONSENT_PROPOSAL.md) for how consent to AI training could be collected and audited. No collection will be built before it has been reviewed in public.
- Done on `feat/roadmap-build`: Eagle XML board files. Nobody had asked for a format yet, so the choice was made by what is readable and common. Next format: by request

## 0.3 to 0.5: review, context and agent infrastructure

Vendor-neutral: KiCad and Eagle files today, other tools only through documented file formats. No placement or routing is planned.

- Done on `feat/hardware-review`: 0.3 Hardware Review. Two or more candidates, component and net diff, overlay, figures classed extracted, measured or estimate, `comparison.json` with hashes and git revisions. See [docs/HARDWARE_REVIEW.md](docs/HARDWARE_REVIEW.md)
- Done on `feat/hardware-context`: 0.4 Hardware Context. Schematic wiring and its mapping to the board (checked on two real projects), passport 0.3 on request with migration, `design-intent.json` with a compiler, preflight checks, imported KiCad DRC and ERC reports. See [docs/HARDWARE_CONTEXT.md](docs/HARDWARE_CONTEXT.md). Next: buses, a real KiCad 8 and 10 project for the wiring check
- Done on `feat/agent-infrastructure`: 0.5 Agent infrastructure. Evidence-linked `ai-context.json`, nine read-only MCP context tools, `pcb-readme ci` and an optional check step in the Action. See [docs/AGENT_INFRASTRUCTURE.md](docs/AGENT_INFRASTRUCTURE.md)

## Open core and cloud

- Done on `feat/open-core-saas`: EDA adapter registry and generic placement import. See [docs/EDA_INTEGRATION.md](docs/EDA_INTEGRATION.md)
- Built in development mode, not deployed: a private cloud package with accounts, organizations, credits, a billing adapter and cost guards. Waiting for the owner's decisions listed in [docs/IMPLEMENTATION_PLAN.md](docs/IMPLEMENTATION_PLAN.md#blockers-cannot-be-done-without-the-owner-or-an-external-party). Local tools stay free

## Not planned

- Design rule checks, simulation or electrical analysis. No studio scene will show current, voltage, heat or timing. Reports made by KiCad's own checks may be imported and shown as such
- Automatic placement or routing
- AI-written descriptions mixed with extracted facts
- Any data collection without explicit, separate consent
