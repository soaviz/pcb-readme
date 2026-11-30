# Roadmap

Targets, not promises. Nothing below exists yet unless it is marked done. What works today is listed in the [README](README.md#works-today).

## Next 30 days: make 0.2 dependable

- Fix rendering and counting bugs reported against real boards
- Read the licence that a designer writes into the board file's title block
- Check KiCad 9 format files and state the result
- Manual test on Safari for macOS and iOS, results recorded in the repository
- Studio preview (`feat/circuit-awakening-studio`): device checks on Safari, iOS and Android, a screen reader pass, and a decision on merging. Built and tested on the branch, not released. See [docs/QA_REPORT.md](docs/QA_REPORT.md)
- Faster turning in Circuit Anatomy and Circuit Universe on large boards, measured before and after
- GitHub Action that regenerates the passport files on every push

## Days 31 to 60: more of the design

- Read the schematic (`.kicad_sch`): sheet names, symbol fields, manufacturer part numbers typed by the designer
- Passport format 0.2, with a migration note
- Revision comparison drawn on the board: built on the studio branch (tracks and placement). Next: zone fills, and matching tracks that were re-drawn in different pieces
- Via Journey and Circuit Anatomy checked against KiCad 9 files
- Hardware Galaxy: a relationship graph across boards. Not started.
- A documented way for an agent to query the passport (a small MCP server or CLI subcommand)

## Days 61 to 90: sharing

- Opt-in public gallery, joined by pull request, with the licence stated by the owner
- A written proposal for how consent to AI training could be collected and audited. No collection will be built before that proposal has been reviewed in public.
- First import path for one non-KiCad format, chosen by what users ask for

## Not planned

- Design rule checks, simulation or electrical analysis. No studio scene will show current, voltage, heat or timing
- AI-written descriptions mixed with extracted facts
- Any data collection without explicit, separate consent
