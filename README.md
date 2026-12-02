# pcb-readme

**A hardware context compiler for KiCad boards.** It reads a `.kicad_pcb` file and writes the context that people and AI agents need to understand the board: a hardware passport (`hardware.json`), `HARDWARE.md`, `AGENTS.md`, a README, a bill of materials, an interactive view and share cards.

Every value is extracted from the board file. No AI model is used, nothing is inferred, and nothing is uploaded.

**[Open the live demo →](https://pcb-readme.vercel.app/?sample=pico-ice)**

[![test](https://github.com/soaviz/pcb-readme/actions/workflows/test.yml/badge.svg)](https://github.com/soaviz/pcb-readme/actions/workflows/test.yml) [![licence: MIT](https://img.shields.io/badge/licence-MIT-1f8a63)](LICENSE) [![version 0.2.0](https://img.shields.io/badge/version-0.2.0-e2bd62)](CHANGELOG.md)

[![15-second demo: open a board, flip it, read hardware.json and AGENTS.md](docs/media/demo.gif)](https://pcb-readme.vercel.app/?sample=pico-ice)

## Studio preview

On the branch `feat/circuit-awakening-studio`, not on the live site yet. The landing board comes apart as you scroll, and a new Studio mode shows one board in ten ways: as a graph, as separated copper layers, as the exact lines of its `hardware.json`, as a difference between two revisions, as a density map, one via at a time. Pick a part in one scene and it stays picked in the next. Every shape and number still comes from the file, and each scene says what it cannot know. Details: [studio](docs/STUDIO.md) · [QA report](docs/QA_REPORT.md).

![The landing board separates into copper layers and parts as the page scrolls](docs/media/studio/hero-explode.gif)

| | |
| --- | --- |
| ![Hardware Constellation: components and nets as a graph](docs/media/studio/s01-constellation.png) | ![Circuit Anatomy: copper layers pulled apart](docs/media/studio/s02-anatomy.png) |
| ![Physical to Intelligence: a part and its lines in hardware.json](docs/media/studio/s03-intelligence.png) | ![Routing Awakening: track difference between two revisions](docs/media/studio/s04-routing.png) |
| ![Circuit Universe: the assembled board with a part in focus](docs/media/studio/s07-universe.png) | ![Routing Density: track length per square](docs/media/studio/s08-density.png) |

The earlier immersive layer (awakening, Component Focus, Net Pulse, layer stack, Exhibition) is part of the same branch: [interaction spec](docs/INTERACTION_SPEC.md).

## Why

A software repository explains itself: there is a README, and an agent can read the code. A hardware repository holds a binary-looking design file that neither a visitor nor an AI agent can read without KiCad. So people see a photo, and agents guess.

pcb-readme compiles the board file into plain files that live next to it. An agent that reads `hardware.json` knows which pads share a net and where each part sits. `AGENTS.md` tells it what the file cannot know, so it asks instead of inventing a voltage or a part number.

## Works today

Each item below is covered by the tests in `test/`.

| What | Detail |
| --- | --- |
| Interactive board view | Pan, zoom, front and back, layer toggles, hover a part to see what it is |
| Board facts | Size, copper layers, components, nets, pads, via count, routed track length, narrowest track |
| `hardware.json` | Project, source and licence, file hash, layers with track length per layer, vias by size, tracks by width, every net with its pads, every component with position, BOM |
| `HARDWARE.md` | The passport for people |
| `AGENTS.md` | Rules for AI agents: use the recorded facts, do not infer circuit function, voltages or part numbers |
| `README.md`, `BOM.csv`, `board.svg` | Ready to commit. One click downloads everything as a zip |
| Project cards | PNG sized for GitHub (1280×640), X (1200×675), LinkedIn (1200×627) and Threads (1080×1350) |
| Comparison | Two boards side by side: via count and track length first |
| GitHub loading | Paste a repository or file URL. A failed request shows the reason and a retry button |
| Consent declaration | Two separate choices, public listing and AI training, written into the exported files only |
| Command line | The same files from `npx` |
| Immersive view | The board draws itself in on open. Select a part to focus on it, choose one of its nets to light everything the file connects to it, pull the copper layers apart. Connectivity as drawn, not a simulation |
| Engineering view | The plain viewer, with no decorative motion |
| Exhibition mode | A fullscreen presentation that states values read from the file. Sound is off until you turn it on |
| Hardware identity card | One card, PNG or SVG, with the board facts and the SHA-256 of the file as a bar strip |
| Studio, ten scenes | Hardware Constellation, Circuit Anatomy, Physical to Intelligence, Routing Awakening, Placement Evolution, Circuit DNA, Circuit Universe, Routing Density, Via Journey, AI Hardware Exhibition. One selection and one inspector across all of them. See [docs/STUDIO.md](docs/STUDIO.md) |
| Revision comparison on the board | Track pieces added, removed and unchanged between two files, and parts that moved, with the matching rule stated |
| Landing board that comes apart | Scroll, a slider or a button separates the sample board into layers and parts, and puts it back |

| FAQ | Seventeen questions on the landing page, in English and Korean, searchable, readable without script |
| Licence written in the board file | A `LICENSE` text variable or a title block comment is read and reported with where it was found |
| Schematic files | Sheet names and the fields typed into symbols, including manufacturer part numbers with the field they came from. Board and schematic are compared by reference. [Passport 0.2](docs/PASSPORT_0.2.md) |
| Eagle board files | XML `.brd` files from Eagle 6 and later, through the same viewer, passport and scenes. [What is and is not read](docs/EAGLE.md) |
| KiCad 9 | A real KiCad 9 board was run through every view. [File versions checked](docs/KICAD_VERSIONS.md) |
| Re-cut tracks and zone fills | The revision comparison tells copper that was only cut at other points from copper that is new or gone, and compares zone fills per layer |
| Questions for agents | `pcb-readme query` and an MCP server answer lookups from the passport. [Agent query](docs/AGENT_QUERY.md) |
| GitHub Action | Regenerates the passport files on every push, with no diff while the board is unchanged. [Action](docs/GITHUB_ACTION.md) |
| Hardware Galaxy | `pcb-readme galaxy` relates several boards by the BOM lines, footprints and net names they share. Command and library only. [Galaxy](docs/GALAXY.md) |
| Community gallery | A list that owners join by pull request. Empty today. [How to list a board](docs/GALLERY.md) |
| Hardware Intelligence workspace | The Intelligence mode of the board page: an overview with source coverage, a knowledge graph whose every relation names its evidence, a net explorer that keeps shared net names apart from drawn copper, an evidence explorer that points into `hardware.json`, a query console over the MCP tools and design analytics, with one selection shared with the studio and the board view. [Hardware intelligence](docs/HARDWARE_INTELLIGENCE.md) |
| Hardware review of several candidates | `pcb-readme compare a b c -o review` and the Compare section of the Intelligence workspace: component, net, track and via differences, a before/after overlay, a table of figures each marked extracted, measured or estimate, `comparison.json` and `COMPARISON.md` with file hashes and git revisions. Routed length is measured; unrouted connections are a separate straight-line estimate. [Hardware review](docs/HARDWARE_REVIEW.md) |
| Engineering workspace | A fifth mode on the board page with sections for Explore, Understand, Intent, Compare, Review, Connect and Passport, every figure labelled with how it was obtained |
| Schematic wiring | Pins, wires, labels, power symbols and hierarchical sheets joined into nets and set against the board by pads. On two real projects every net matched. Passport 0.3 on request; 0.2 stays the default. [Hardware context](docs/HARDWARE_CONTEXT.md) |
| Design intent | `design-intent.json`: requirements you write, checked against the files as pass, fail, unknown or not applicable, with evidence. `pcb-readme intent` |
| Preflight and imported reports | File-hygiene checks (not a DRC), and DRC and ERC reports written by KiCad, imported as they are. `pcb-readme preflight` |
| EDA adapter registry and placement import | What pcb-readme exchanges with KiCad, Eagle, MODI Factory, Altium, EasyEDA and any placement engine, each marked verified or not. `pcb-readme placement export/import` applies a placement CSV to a copy and compares. No vendor API is integrated. [EDA integration](docs/EDA_INTEGRATION.md) |
| Context for agents | `ai-context.json`: facts, measurements, requirements, imported reports and unknowns, each with its class and evidence. Nine read-only MCP context tools with `pcb-readme mcp --context`. `pcb-readme ci` and an optional check step in the GitHub Action. [Agent infrastructure](docs/AGENT_INFRASTRUCTURE.md) |

Rows from Immersive view to Landing board are on the branch `feat/circuit-awakening-studio`. Rows from FAQ to Community gallery are on `feat/roadmap-build`. The rows Hardware review and Engineering workspace are on `feat/hardware-review`, the three after them on `feat/hardware-context`, Context for agents on `feat/agent-infrastructure`, the adapter registry on `feat/open-core-saas`. None of them is on the live site yet.

## Roadmap: not built

None of this exists yet. It is listed so nobody assumes it does.

- A collection service or a public gallery backend. Today a consent choice is only a line in the file you export. Nothing is sent anywhere. How consent to AI training could work is written up as a [proposal for review](docs/AI_TRAINING_CONSENT_PROPOSAL.md), and nothing in it is built.
- Circuit function. Schematic wiring and pin names are read on `feat/hardware-context`; what a circuit does is not.
- Buses in schematics
- Altium and EasyEDA import
- Design rule checks or any electrical analysis
- AI-written descriptions. If they are ever added, they will be labelled and kept apart from extracted facts.
- A hosted service. Accounts, private cloud projects, credits and billing are designed and built in development mode in a separate private package; none of it is deployed and nothing is for sale. Local features stay free. [Architecture](docs/SAAS_ARCHITECTURE.md)
- A web view for the galaxy of several boards. It is a command today.
- Simulation of any kind. No scene shows current, voltage, heat or timing.

## Use it

### In the browser

1. Open <https://pcb-readme.vercel.app/>.
2. Drop a `.kicad_pcb` file, or paste a GitHub URL (a repository, or a link to the board file). No board at hand? Tap one of the six open hardware boards at the bottom of the page.
3. Download the passport files, the cards, or everything as a zip.

A board that lives on GitHub gets a shareable page with no setup:

```
https://pcb-readme.vercel.app/?src=https://github.com/OWNER/REPO/blob/main/path/to/board.kicad_pcb
```

### On the command line

Requires Node 18 or newer. No install step, no dependencies.

```bash
npx github:soaviz/pcb-readme board.kicad_pcb -o out \
  --repo https://github.com/OWNER/REPO --license CERN-OHL-P-2.0
# writes out/hardware.json, HARDWARE.md, AGENTS.md, BOARD.md, bom.csv, board.svg, card.svg

npx github:soaviz/pcb-readme compare old.kicad_pcb new.kicad_pcb
# prints a Markdown table of what changed

npx github:soaviz/pcb-readme compare a.kicad_pcb b.kicad_pcb c.kicad_pcb -o review
# writes review/comparison.json, COMPARISON.md and overlay SVGs (board.kicad_pcb@v1.0 reads a git revision)

npx github:soaviz/pcb-readme board.kicad_pcb --card threads
# card presets: og, github, x, linkedin, threads
```

[`docs/example/`](docs/example) holds the unedited output for the bundled sample board.

### As a library

```js
import { loadBoard, makePassport, makeAgentsMd, renderSVG } from 'pcb-readme';

const board = loadBoard(kicadPcbText, { filename: 'board.kicad_pcb' });
const passport = makePassport(board, { source: { kind: 'local', file: 'board.kicad_pcb' } });
passport.nets.items[0];      // { name, pad_count, pads: ['U1.3', 'C4.1', ...] }
makeAgentsMd(passport);
renderSVG(board, { side: 'B', theme: 'layers' });
```

## The hardware passport

`hardware.json` follows [`schema/hardware-passport-0.1.json`](schema/hardware-passport-0.1.json) in the released version. The branch `feat/roadmap-build` writes format 0.2, which only adds fields: see the [migration note](docs/PASSPORT_0.2.md).

```json
{
  "passport_version": "0.1",
  "generated": { "tool": "pcb-readme", "method": "Deterministic extraction from the board file. No AI model was used and nothing was inferred." },
  "source": { "repository": "...", "license": { "name": "MIT", "stated_by": "repository" }, "sha256": "..." },
  "board": { "size_mm": { "width": 22.9, "height": 61 }, "copper_layer_count": 4, "layers": [ ... ] },
  "nets": { "declared": 97, "items": [ { "name": "GND", "pad_count": 95, "pads": ["C1.2", "..."] } ] },
  "components": { "count": 97, "items": [ { "ref": "C1", "value": "27p", "x_mm": 75.616, "y_mm": 105.359, "side": "front" } ] },
  "not_in_this_file": [ "The schematic, and what any part of the circuit is for", "..." ],
  "agent_rules": [ "Do not infer circuit function, pin functions, voltages, currents or part numbers. ..." ],
  "consent": { "public_listing": "not_granted", "ai_training": "not_granted" }
}
```

Three design rules:

1. **Extracted, never inferred.** A net named `3V3` is recorded as a net named `3V3`. Its voltage is not in the file, so it is not in the passport.
2. **The gaps are stated.** `not_in_this_file` lists what a board file cannot tell anyone, and `AGENTS.md` repeats it.
3. **Source travels with the data.** Repository, licence as its owner states it, and the SHA-256 of the board file.

## Consent

Publishing a board and offering it as AI training data are different decisions, so they are two separate fields. Both default to `not_granted`. pcb-readme has no backend: ticking a box changes the file you export and does nothing else.

## How it works

`src/core.js` parses the KiCad S-expression format, builds a board model and renders SVG with plain strings. `src/passport.js` turns the model into the passport files. Neither has a dependency, and the same code runs in the browser, in the CLI and in the tests.

Your file never leaves your device. A board opened from a GitHub URL is fetched by your browser straight from GitHub.

## Limits

This is version 0.2. It was built on 30 November and 1 December 2026 with heavy use of AI coding tools.

- **KiCad, and Eagle XML on the preview branch.** Board files written by KiCad 5 to 9 have been rendered and checked. KiCad 10 was tried on small test files only. Altium and EasyEDA files are not read.
- **The board is the source.** The BOM comes from the footprints on the board. A schematic adds sheet names and typed fields, never wiring.
- **A showcase render, not a fabrication preview.** Custom pad shapes are drawn as their bounding shape, zone fills are translucent, and text uses a system font. Do not use the picture to check clearances.
- **Facts are computed from the file.** Track length is the sum of segment and arc centre-line lengths. The tests check the numbers against an independent count on the sample board.

Issues and pull requests are welcome. If a board renders wrong, please open an issue with a link to the file.

## Project documents

[Changelog](CHANGELOG.md) · [Roadmap](ROADMAP.md) · [Architecture](ARCHITECTURE.md) · [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md) · [Brand guide](docs/BRAND.md) · [Immersive design system](docs/IMMERSIVE_DESIGN_SYSTEM.md) · [Interaction spec](docs/INTERACTION_SPEC.md) · [Visualisation architecture](docs/VISUALIZATION_ARCHITECTURE.md) · [Studio](docs/STUDIO.md) · [QA report](docs/QA_REPORT.md) · [Release notes draft](docs/RELEASE_NOTES_DRAFT.md) · [Gallery licence review](docs/THIRD_PARTY_BOARDS.md) · [Hardware intelligence](docs/HARDWARE_INTELLIGENCE.md) · [Hardware review](docs/HARDWARE_REVIEW.md) · [Hardware context](docs/HARDWARE_CONTEXT.md) · [Agent infrastructure](docs/AGENT_INFRASTRUCTURE.md) · [EDA integration](docs/EDA_INTEGRATION.md) · [Open core and cloud architecture](docs/SAAS_ARCHITECTURE.md) · [Implementation plan](docs/IMPLEMENTATION_PLAN.md) · [Security model](docs/SECURITY_MODEL.md) · [Cost control](docs/COST_CONTROL.md) · [Billing specification](docs/BILLING_SPEC.md)

## Development

```bash
git clone https://github.com/soaviz/pcb-readme && cd pcb-readme
npm test                 # 75 unit tests, no dependencies
npm start                # serves the web app on http://localhost:8080
python3 test/e2e.py      # optional: 154 browser checks at four screen widths (needs Playwright)
python3 test/e2e_studio.py           # 137 browser checks for the studio
python3 test/e2e_workspace.py        # browser checks for the engineering workspace
BROWSER=webkit python3 test/e2e.py   # the same checks on Playwright's WebKit build
```

## Credits

The bundled sample is [pico-ice](https://github.com/tinyvision-ai-inc/pico-ice) by tinyVision.ai, MIT licence. See [`examples/README.md`](examples/README.md).

The other gallery boards are fetched live from their own repositories and keep their own licences, shown here as each repository states them. The review behind this table is in [`docs/THIRD_PARTY_BOARDS.md`](docs/THIRD_PARTY_BOARDS.md):

| Board | Repository | Licence |
| --- | --- | --- |
| HackRF One | [greatscottgadgets/hackrf](https://github.com/greatscottgadgets/hackrf) | CERN-OHL-P v2, stated in the board file (the repository's software is GPL-2.0) |
| RP2040 Stamp | [solderparty/rp2040_stamp_hw](https://github.com/solderparty/rp2040_stamp_hw) | CERN OHL v1.2 |
| Corne keyboard | [foostan/crkbd](https://github.com/foostan/crkbd) | MIT and CC BY 4.0 (two licence files) |
| Helios | [0xCB-dev/0xCB-Helios](https://github.com/0xCB-dev/0xCB-Helios) | CERN-OHL-S v2 |
| RGB OLED Pmod | [arturo182/pmod_rgb_oled_0.95in](https://github.com/arturo182/pmod_rgb_oled_0.95in) | CERN OHL v1.2 |

pcb-readme is not affiliated with KiCad or with any of the projects, companies or products it links to.

## Licence

MIT © 2026 Eunkyo Lee. [한국어 안내](README.ko.md)
