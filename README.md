# pcb-readme

**Turn a KiCad PCB into documentation you can commit.** Open a board to inspect its layout, find a component or compare revisions. Export a board drawing, BOM and hardware passport for the next person working on your design. Local files are processed on your device.

[Try a real board](https://soaviz.github.io/pcb-readme/?sample=pico-ice) · [Compare two revisions](https://soaviz.github.io/pcb-readme/?sample=pico-ice&vs=1) · [See the generated files](docs/example/) · [한국어](README.ko.md)

[![test](https://github.com/soaviz/pcb-readme/actions/workflows/test.yml/badge.svg)](https://github.com/soaviz/pcb-readme/actions/workflows/test.yml) [![licence: MIT](https://img.shields.io/badge/licence-MIT-1f8a63)](LICENSE) [![version 0.2.0](https://img.shields.io/badge/version-0.2.0-e2bd62)](CHANGELOG.md)

[![15-second demo: open a board, flip it, read hardware.json and AGENTS.md](docs/media/demo.gif)](https://soaviz.github.io/pcb-readme/?sample=pico-ice)

## Put a viewer in your own README

Open your public GitHub board URL, then choose **Copy Markdown** under **Add a board viewer to your README**. Paste the badge into an existing README. It links directly to your interactive board and does not replace your documentation. For a board that only exists on your device, download the ZIP and commit the files you want to share.

Here is a working example for pico-ice:

[![View PCB](assets/view-pcb.svg)](https://soaviz.github.io/pcb-readme/?sample=pico-ice)

[Contribute another board to the gallery](CONTRIBUTING.md#add-a-board-to-the-gallery).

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

## Roadmap: not built

None of this exists yet. It is listed so nobody assumes it does.

- A collection service or a public gallery backend. Today a consent choice is only a line in the file you export. Nothing is sent anywhere.
- Schematic reading: circuit function, pin names, manufacturer part numbers
- Altium, Eagle and EasyEDA import
- Design rule checks or any electrical analysis
- A GitHub Action that regenerates the files on every push
- AI-written descriptions. If they are ever added, they will be labelled and kept apart from extracted facts.

## Use it

### In the browser

1. Open <https://soaviz.github.io/pcb-readme/>.
2. Drop a `.kicad_pcb` file, or paste a GitHub URL (a repository, or a link to the board file). No board at hand? Tap one of the six open hardware boards at the bottom of the page.
3. Download the passport files, the cards, or everything as a zip.

A board that lives on GitHub gets a shareable page with no setup:

```
https://soaviz.github.io/pcb-readme/?src=https://github.com/OWNER/REPO/blob/main/path/to/board.kicad_pcb
```

### On the command line

Requires Node 18 or newer. No install step, no dependencies.

```bash
npx github:soaviz/pcb-readme board.kicad_pcb -o out \
  --repo https://github.com/OWNER/REPO --license CERN-OHL-P-2.0
# writes out/hardware.json, HARDWARE.md, AGENTS.md, BOARD.md, bom.csv, board.svg, card.svg

npx github:soaviz/pcb-readme compare old.kicad_pcb new.kicad_pcb
# prints a Markdown table of what changed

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

`hardware.json` follows [`schema/hardware-passport-0.1.json`](schema/hardware-passport-0.1.json). The format is version 0.1 and may change.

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

- **KiCad only.** Board files in the formats written by KiCad 5, 6, 7 and 8 have been rendered and checked. Newer formats are untested.
- **Board only.** The schematic is not read. The BOM comes from the footprints on the board.
- **A showcase render, not a fabrication preview.** Custom pad shapes are drawn as their bounding shape, zone fills are translucent, and text uses a system font. Do not use the picture to check clearances.
- **Facts are computed from the file.** Track length is the sum of segment and arc centre-line lengths. The tests check the numbers against an independent count on the sample board.

Issues and pull requests are welcome. If a board renders wrong, please open an issue with a link to the file.

## Project documents

[Changelog](CHANGELOG.md) · [Roadmap](ROADMAP.md) · [Architecture](ARCHITECTURE.md) · [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md) · [Brand guide](docs/BRAND.md) · [Gallery licence review](docs/THIRD_PARTY_BOARDS.md)

## Development

```bash
git clone https://github.com/soaviz/pcb-readme && cd pcb-readme
npm test                 # 16 unit tests, no dependencies
npm start                # serves the web app on http://localhost:8080
python3 test/e2e.py      # optional: browser checks at four screen widths (needs Playwright)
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
