# pcb-readme

**Every board deserves a README.** Turn any KiCad board into an interactive showcase page, a README, a bill of materials and a share card. It runs in your browser, has no dependencies, and uploads nothing.

**[Open the live demo →](https://soaviz.github.io/pcb-readme/?sample=pico-ice)**

[![pcb-readme showing the pico-ice board](docs/screenshot.png)](https://soaviz.github.io/pcb-readme/?sample=pico-ice)

## Why

Open hardware repositories usually show a photo, or nothing. To look at the actual board you have to install KiCad and open the file. Software projects get a rendered README for free. Boards should too.

pcb-readme reads the `.kicad_pcb` file directly and gives you:

- **An interactive board view.** Pan, zoom, flip to the back, toggle layers, hover a part to see what it is.
- **Board facts.** Size, copper layers, components, nets, pads, via count, routed track length, narrowest track.
- **A bill of materials**, grouped by value and package, linked to the parts on the board.
- **A README.md** with the board image, facts table and BOM, ready to paste.
- **A share card** (1200 × 630 PNG) for social posts and link previews.
- **A comparison** between two boards: two revisions, or a hand-routed and an auto-routed version of the same design. Via count and track length are the first two rows.

## Use it

### In the browser

1. Open <https://soaviz.github.io/pcb-readme/>.
2. Drop a `.kicad_pcb` file, or paste a GitHub URL (a repository, or a link to the board file). No board at hand? Tap one of the six open hardware boards at the bottom of the page.
3. Copy the README, download the SVG, the share card or the BOM.

A board that lives on GitHub gets a shareable page with no setup:

```
https://soaviz.github.io/pcb-readme/?src=https://github.com/OWNER/REPO/blob/main/path/to/board.kicad_pcb
```

Add a badge to your own README:

```markdown
[![Interactive board view](https://img.shields.io/badge/PCB-interactive%20view-1f8a63)](https://soaviz.github.io/pcb-readme/?src=YOUR_BOARD_URL)
```

### On the command line

Requires Node 18 or newer. No install step, no dependencies.

```bash
npx github:soaviz/pcb-readme path/to/board.kicad_pcb -o out
# writes out/board.svg, out/card.svg, out/BOARD.md, out/bom.csv

npx github:soaviz/pcb-readme compare old.kicad_pcb new.kicad_pcb
# prints a Markdown table of what changed

npx github:soaviz/pcb-readme board.kicad_pcb --json
# prints the board facts and BOM as JSON
```

[`docs/example/`](docs/example) holds the unedited output for the bundled sample board.

### As a library

```js
import { loadBoard, renderSVG, makeReadme } from 'pcb-readme';

const board = loadBoard(kicadPcbText, { filename: 'board.kicad_pcb' });
board.stats;                              // { vias, trackLength, layers, ... }
renderSVG(board, { side: 'B', theme: 'layers' });
makeReadme(board);
```

## How it works

`src/core.js` is one file with no dependencies. It parses the KiCad S-expression format, builds a small board model, and renders SVG with plain strings. The same file runs in the browser and in Node, so the web app, the CLI and the tests share every line of the parser and renderer.

Your file never leaves your device. A board opened from a GitHub URL is fetched by your browser straight from GitHub.

## What it does not do yet

This is version 0.1. It was built in a day, with heavy use of AI coding tools, and it is honest about its edges:

- **KiCad only.** `.kicad_pcb` files from KiCad 5 to 9 are tested. No Altium, Eagle or EasyEDA import.
- **Board only.** The schematic is not read. The BOM comes from the footprints on the board.
- **A showcase render, not a fabrication preview.** Custom pad shapes are drawn as their bounding shape, zone fills are translucent, and text uses a system font instead of the KiCad stroke font. Do not use the picture to check clearances.
- **Facts are computed from the file.** Track length is the sum of segment and arc centre-line lengths. Via count is every `via` entry. The tests check these numbers against an independent count on the sample board.
- **No design rule check and no electrical analysis.**

## Roadmap

- A GitHub Action that regenerates `BOARD.md` and `board.svg` on every push
- A public gallery that boards join by pull request, with the licence stated by the owner
- Revision comparison as an overlay on the board, not only a table
- Schematic-aware BOM (manufacturer part numbers, DNP)
- More input formats

Issues and pull requests are welcome. If a board renders wrong, please open an issue with a link to the file.

## Development

```bash
git clone https://github.com/soaviz/pcb-readme && cd pcb-readme
npm test          # node --test, no dependencies
npm start         # serves the web app on http://localhost:8080
```

## Credits

The bundled sample is [pico-ice](https://github.com/tinyvision-ai-inc/pico-ice) by tinyVision.ai, MIT licence. See [`examples/README.md`](examples/README.md). The other gallery boards are fetched live from their own repositories and keep their own licences.

pcb-readme is not affiliated with KiCad or with any of the projects or products it links to.

## Licence

MIT © 2026 Eunkyo Lee. [한국어 안내](README.ko.md)
