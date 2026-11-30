# Founder portfolio: pcb-readme

Eunkyo Lee, solo founder. Updated 2026-12-01. Every statement here can be checked against the public repository. This document reports no user numbers, star counts, partnerships or performance figures, because none have been measured and published.

## Summary

pcb-readme is an open source hardware context compiler. It reads a KiCad board file and writes a hardware passport (`hardware.json`), `HARDWARE.md`, `AGENTS.md`, a README, a bill of materials, an interactive view and share cards. Values are extracted from the file. Nothing is inferred and nothing is uploaded.

| | |
| --- | --- |
| Live product | <https://soaviz.github.io/pcb-readme/> |
| Repository | <https://github.com/soaviz/pcb-readme> (MIT) |
| Current version | 0.2.0 |
| My role | Product definition, scope, verification criteria, release. Code was written with AI coding tools, and the README says so. |

## What is built

Each item works on the live site today and is covered by a test.

- Parser for KiCad `.kicad_pcb` files and an SVG renderer, with no dependencies
- Interactive board view: pan, zoom, front and back, layer toggles, part lookup
- Board facts computed from the file: size, layers, components, nets, pads, vias, track length
- Hardware passport `hardware.json` with a published JSON Schema: source and licence, file hash, layers, vias by size, tracks by width, every net with its pads, every component with its position, bill of materials
- `HARDWARE.md` and `AGENTS.md`. The second tells AI agents not to infer circuit function, voltages or part numbers
- Exports as single files or one zip, written in the browser
- Project cards sized for GitHub, X, LinkedIn and Threads
- Comparison of two boards by via count and track length
- Loading from GitHub with a reason and a retry on failure
- Two independent consent fields, recorded only in the exported file
- Gallery of six open hardware boards with source and licence
- Command-line tool, English and Korean interface

## Technical structure

One input, several outputs, no server. `src/core.js` parses the S-expression format, builds a board model and renders SVG as text. `src/passport.js` turns the model into the passport files. The browser app, the command-line tool and the tests import the same two modules. Details are in [ARCHITECTURE.md](../ARCHITECTURE.md).

Design choices I made and can defend:

1. **Extracted, never inferred.** A net named `3V3` is recorded as a net named `3V3`. Its voltage is not in the file, so it is not in the passport.
2. **The gaps are part of the data.** `not_in_this_file` and `agent_rules` travel inside `hardware.json`.
3. **Provenance travels with the data.** Repository, licence as the owner states it, SHA-256 of the board file.
4. **No fake collection.** There is no backend, so consent is a field in the exported file and the interface says nothing is sent.

## Release history

Times are UTC as recorded by git. Korean time is nine hours ahead.

| Commit | Time (UTC) | What shipped |
| --- | --- | --- |
| `3432cce` | 2026-11-30 14:51 | 0.1.0: parser, renderer, viewer, README, BOM, share card, comparison, CLI |
| `6f1fe51` | 2026-11-30 15:20 | Gallery of six open hardware boards |
| `52518e1` | 2026-11-30 15:34 | 0.2.0: hardware passport, AGENTS.md, platform cards, consent, error retry |
| `04fa4a4` | 2026-11-30 15:42 | Project documents, brand assets, WebKit run, CI |
| `5569cc0` | 2026-11-30 15:44 | Demo GIF, screenshots, social preview |

Deployment is GitHub Pages from the `main` branch.

## Test results

Results as of 2026-12-01. Commands are in the README.

| Check | Result | Where it ran |
| --- | --- | --- |
| Unit tests | 16 of 16 pass | Local, and GitHub Actions |
| Browser checks, Chromium | 76 of 76 pass | Local against a local server, local against the live site, and GitHub Actions |
| Browser checks, WebKit engine | 76 of 76 pass | Local (Playwright WebKit 26.6), and GitHub Actions |
| Passport schema validation | 7 of 7 boards valid | Local, with a JSON Schema validator |
| Statistics | Track count, via count and track length match an independent count of the sample file | Unit test |
| Offline bundle | Sample, comparison and local files work with the network blocked | Local |

Not verified:

- Safari on macOS and Safari on an iPhone. The WebKit result above is Playwright's WebKit build on Linux, not Apple's browser.
- Any physical phone. Mobile results come from emulated screen sizes.
- KiCad 9 format files.
- Real GitHub failures. The failure and retry tests answer GitHub requests inside the test.

## Where it sits among other tools

Descriptions of other projects are my reading of their public documentation in late 2026. Check each project before quoting this.

| Kind of tool | Examples | What they are for | What pcb-readme adds |
| --- | --- | --- | --- |
| Board viewers | KiCanvas, KiCad's own viewer | Looking at a design | Files that stay in the repository and can be read without a viewer |
| Interactive BOM generators | InteractiveHtmlBom | Assembly help | A machine-readable description of the whole board |
| Documentation automation | KiBot, kicad-cli | Fabrication and documentation outputs in CI | No KiCad install needed. Runs in a browser |
| Agent connectors | KiCad MCP servers | Letting an agent operate KiCad | A static context file an agent can read with no tool running, plus rules that stop it guessing |

The focus that I have not seen elsewhere is the combination: a provenance-carrying passport, an explicit list of what the file cannot say, and agent rules generated together. I have not done an exhaustive survey, so I do not claim to be first.

## Next 90 days

Targets, not promises. The full list is in [ROADMAP.md](../ROADMAP.md).

- Days 1 to 30: fix bugs from real boards, read the licence in the title block, check KiCad 9 files, manual Safari and iPhone tests, GitHub Action
- Days 31 to 60: read the schematic, passport format 0.2, visual revision comparison, an agent query interface
- Days 61 to 90: opt-in gallery by pull request, a public proposal for auditable AI-training consent before any collection is built, first non-KiCad import

## How to check this document

Clone the repository and run `npm test` and `python3 test/e2e.py`. Open the Actions tab for the CI runs. Open the live site and export `hardware.json` for the sample board.
