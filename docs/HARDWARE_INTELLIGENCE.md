# Hardware Intelligence workspace

**The evidence layer for hardware AI.** Hardware, decoded. Extracted, never inferred.

The Intelligence workspace is the board page's `Intelligence` mode (`?mode=workspace`). It does not add another
viewer. It joins the engines that already existed into one place where a board can be understood, explored,
compared, traced to its evidence and handed to AI agents. The Immersive, Engineering, Exhibition and Studio
modes are unchanged and are one click away.

![Evidence explorer](media/intelligence/evidence-explorer.png)

A 27-second recording of the demonstration flow: [`media/intelligence/demo-30s.mp4`](media/intelligence/demo-30s.mp4).

## Sections

| Group | Section | What it answers |
| --- | --- | --- |
| Explore | Explore, Understand | The board as read from the file; links to the board viewer, studio, exhibition and the hardware museum (gallery) |
| Intelligence | Overview | Figures with class and passport field; **source coverage** (what is loaded, what is not, what is not supported). No score |
| | Knowledge graph | Components, pads, nets, layers, vias, footprints, schematic symbols and nets, requirements, report findings and revisions as one graph; every relation names its evidence |
| | Net explorer | Which pads share a net name (extracted) and, separately, which of them drawn copper joins (measured, Net Trace) |
| | Evidence explorer | Entity list, board drawing and the record in `hardware.json`; selecting either side selects the other |
| | Query console | The read-only MCP tools, run here, with schema-checked arguments; answers wrapped as `{status, result, evidence, limitations}` |
| | Design analytics | Components by footprint and side, placement cells, length per layer, track widths, length per net (with the straight-line estimate in its own column), vias, track length per area, a region you type |
| Validate | Design intent, Preflight and reports | Unchanged engines: requirements checked as pass, fail, unknown or not applicable; file-hygiene checks; KiCad DRC and ERC reports as KiCad wrote them |
| Compare | Revisions and candidates | Unchanged: two or more boards, component, net, routing, via and zone differences, overlay, `comparison.json` |
| Connect | AI context and MCP | `ai-context.json`, `AI_CONTEXT.md`, the MCP configuration for a local checkout, the tool directory, CLI and Action; what is verified and what is not |
| Create | Create | Circuit DNA, exhibition, an SVG identity card, the studio scenes |
| Export | Hardware passport, All exports | Every file, built from the same orchestrator; a local evolution package |

The inspector on the right is shared by every section, the studio and the board view: a part focused in the
board view is selected here, and a part selected here opens in the studio's Intelligence scene or is focused in
the board view with one button.

## Demonstration flow (tested)

1. Open the bundled pico-ice board (`Open Intelligence Workspace` on the landing page).
2. Overview: 97 components, 97 nets with pads, 455 pads, 189 vias, 4 copper layers, 2,289.4 mm routed, coverage.
3. Knowledge graph: search `U6`; 867 nodes and 2,551 relations for this board.
4. Net explorer: `/ICE_SCK`, 6 pads with the net name, 6 of 6 reached by drawn copper from J3.
5. The board drawing in the evidence explorer and the inspector's locator highlight the part; `Show on board` focuses it in the board view.
6. The inspector shows each field, its class, `hardware.json#/components/items/94/ref` and "value at pointer matches".
7. `Query` runs `get_component {"ref": "U6"}` with the same answer an agent gets over MCP.
8. A design intent, schematic files, KiCad reports and a second board are added; coverage and the graph follow.
9. Results keep their classes: requirement, imported, measured.
10. `ai-context.json`, `comparison.json` and the evolution package are downloaded.
11. The MCP configuration names the files; the section says the client connection is not tested.

Every step is a check in `test/e2e_intelligence.py`, run on Chromium and WebKit.

## What it does not do

- It does not judge a design. There is no quality score, no ranking of candidates, no DRC or ERC of its own,
  no electrical, thermal or signal analysis. Track length per area is not heat or risk.
- A shared net name is never shown as a drawn connection. Copper connectivity is measured on request (Net Trace)
  and drawn as its own relation.
- No natural-language box and no AI model. The query console takes a tool name and JSON arguments only.
- The browser does not start an MCP server. The MCP tools for context are on the development branches; `main`
  and any release do not have them yet, so the configuration runs a local checkout.
- Nothing is uploaded. Supabase and the cloud package are not dependencies of this workspace.

See [INTELLIGENCE_ARCHITECTURE.md](INTELLIGENCE_ARCHITECTURE.md), [INTELLIGENCE_DATA_CONTRACT.md](INTELLIGENCE_DATA_CONTRACT.md)
and [INTELLIGENCE_QA_REPORT.md](INTELLIGENCE_QA_REPORT.md).
