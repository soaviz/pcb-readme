# Roadmap

Targets, not promises. Nothing below exists yet unless it is marked done. What works today is listed in the [README](README.md#works-today).

## Next iteration for open hardware maintainers

1. **Keep documentation current.** Let maintainers point CI at a board and publish a passport as a build artifact with read-only repository access. Verify on a repository with multiple boards and preserve hand-written README content.
2. **Review a hardware change.** Extend the two-board comparison with added, removed and moved references. Test against two known revisions and give every reported change a link to the component.
3. **Extend format support using real requests.** Choose the next importer based on public sample files and maintainer issues. Document the fields each format can supply and keep unavailable values explicit.

Evaluate adoption with public signals: independent repositories using the viewer badge, accepted board contributions, and stars over time. Track each separately. No visitor analytics are required.

## Next 30 days: make 0.2 dependable

- Fix rendering and counting bugs reported against real boards
- Read the licence that a designer writes into the board file's title block
- Check KiCad 9 format files and state the result
- Manual test on Safari for macOS and iOS, results recorded in the repository
- GitHub Action that regenerates the passport files on every push

## Days 31 to 60: more of the design

- Read the schematic (`.kicad_sch`): sheet names, symbol fields, manufacturer part numbers typed by the designer
- Passport format 0.2, with a migration note
- Revision comparison drawn on the board, not only as a table
- A documented way for an agent to query the passport (a small MCP server or CLI subcommand)

## Days 61 to 90: sharing

- Opt-in public gallery, joined by pull request, with the licence stated by the owner
- A written proposal for how consent to AI training could be collected and audited. No collection will be built before that proposal has been reviewed in public.
- First import path for one non-KiCad format, chosen by what users ask for

## Not planned

- Design rule checks, simulation or electrical analysis
- AI-written descriptions mixed with extracted facts
- Any data collection without explicit, separate consent
