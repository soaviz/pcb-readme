# Intelligence QA report

Branch `feat/hardware-intelligence-workspace`, 2 December 2026, macOS, Node 25, Playwright 1.65.2 (Chromium)
and 1.64.1 (WebKit build 2370; 1.65.2's WebKit cannot click on this Mac).

## Results

| Suite | Chromium | WebKit |
| --- | --- | --- |
| `npm test` (unit, Node) | 138 / 138 (121 before, 17 new) | — |
| `test/e2e_intelligence.py` (new, demonstration flow) | 59 / 59 | 59 / 59 |
| `test/e2e_workspace.py` | 46 / 46 | 46 / 46 |
| `test/e2e.py` (landing, board page) | 159 / 159 | 159 / 159 |
| `test/e2e_studio.py` (ten scenes) | 137 / 137 | 137 / 137 |

CI now runs `e2e_workspace.py` and `e2e_intelligence.py` on both engines as well. GitHub CI results for the
pushed commit are in the branch's checks; the numbers above are local runs.

### Assertions changed, and why

No assertion was removed or loosened. Two were changed to the new behaviour the brief asked for:

- `e2e_workspace.py` W02 opened the workspace and expected the Explore section. The workspace now opens on
  Intelligence → Overview, so the test clicks Explore first and checks the same facts.
- `e2e.py` checked the old subheading ("AI-readable context"). It now checks the new one
  ("evidence-linked context for humans and AI agents").

## What the tests cover

| Area | Where |
| --- | --- |
| Existing parser, CLI, Eagle reader, studio scenes | unchanged suites above |
| Evidence pointers resolve and match the passport, for every component of pico-ice | E02, I06 |
| Unresolved or differing pointers are never marked as matching | E03 |
| Identical footprints are paired in order and marked ambiguous | E04 |
| Graph identity: the same ids as the board model, scoped to one board | IW03 |
| Net membership is not copper; copper relations are measured and only on request | IW04, I04 |
| Duplicate references are never matched to a schematic symbol | IW06 |
| Schematic, requirements, imported reports in the graph with their own classes | IW07, I09 |
| Missing source data: coverage says not imported, tools say what they need | IW02, IW09, I07 |
| Query input validation: types, extra keys, length, non-JSON, unknown tools | IW09, I07 |
| Imported report handling, revision comparison | IW07, IW11, I09, I10 |
| Keyboard (arrow keys across groups), Korean labels | IK |
| Phone width 360 px for every new section; existing sections still fit | IM, W08, W12, W13 |
| Hostile file names stay text; no request leaves the page | IS |
| Landing figures computed live; sections hidden while a board is open | IL |

## Performance (Node, this Mac)

| Board | Parse | Passport | Model | Graph | Analytics | Context | Graph size | Evidence records | Pointer failures |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| pico-ice, 97 parts | 47 ms | 6 ms | 4 ms | 5 ms | 48 ms | 66 ms | 867 nodes, 2,551 relations | 2,529 | 0 |
| HackRF One, 418 parts (checked locally, not in the repository) | 46 ms | 9 ms | 11 ms | 14 ms | 162 ms | 234 ms | 3,003 nodes, 8,536 relations | 9,880 | 0 |

Browser: from navigation to the overview being ready, 0.26–0.63 s on Chromium for pico-ice. Every component
of the twelve test fixtures was also run through the registry: no pointer differs or fails to resolve.

## Security review

| Risk | Treatment |
| --- | --- |
| HTML or SVG injection from file text | All file text goes through `textContent`, attributes through `setAttribute`, the board through the existing escaping renderer; IS test with `hostile.kicad_pcb` |
| Arbitrary code or command execution | No `eval`, `Function` or dynamic import from input; the query console calls a fixed tool list; arguments are JSON checked against each schema |
| Arbitrary file access | No tool takes a path; extra keys such as `path` are refused |
| Large inputs | Arguments capped at 2,000 characters; answers capped at 200,000 characters; graph views capped per node with a "more not drawn" note |
| Prompt injection | Context rules and the console note say file text is data; interpretations are never written by pcb-readme |
| Data leaving the device | No upload, no analytics; the landing demo fetches only the bundled sample from the same origin; IS test checks requests |
| Unknown values filled in | Unknown fields stay `unknown`; no default is shown as a measurement |
| Hash read as proof | The inspector and documents say SHA-256 identifies bytes and does not certify a design |

## Not verified

- A real MCP client (Claude Code or another) connected to the context tools. The server's stdio protocol is
  tested by `test/query.test.js`; a client session is not.
- The Vercel Preview was built from commit `53fa3b2` (state READY). It is protected by Vercel Authentication,
  so its pages were not fetched; the same commit was tested locally.
- Screen readers beyond the automated keyboard and label checks.
- Boards larger than HackRF One.
