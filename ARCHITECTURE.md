# Architecture

pcb-readme is a compiler with one input, a KiCad board file, and several outputs. Nothing runs on a server.

```
.kicad_pcb text
      |  parseSexpr()            src/core.js
      v
  S-expression tree
      |  loadBoard()             src/core.js
      v
  board model  ------------------------------+
      |                |                     |
      | renderSVG()    | makePassport()      | makeReadme(), bomCsv(), makeCard(), compareStats()
      v                v                     v
  board.svg       passport object        README.md, BOM.csv, cards
                       |
                       | passportJson(), makeHardwareMd(), makeAgentsMd()     src/passport.js
                       v
              hardware.json, HARDWARE.md, AGENTS.md
```

## Files

| Path | Role |
| --- | --- |
| `src/core.js` | Parser, board model, statistics, bill of materials, SVG renderer, README, cards, comparison |
| `src/passport.js` | Passport object and its three text forms |
| `src/index.js` | Re-exports both modules for library users |
| `app.js`, `index.html`, `style.css` | The web app: loading, viewer, exports, zip writer, English and Korean text |
| `viz/` | Immersive layer on top of the viewer: scene, camera, motion, geometry adapter, exhibition. See [docs/VISUALIZATION_ARCHITECTURE.md](docs/VISUALIZATION_ARCHITECTURE.md) |
| `src/intelligence/` | Studio model over the board model: entity ids, capabilities, evidence, graph, revision comparison, density, Circuit DNA. No DOM |
| `studio/` | Studio mode: ten scenes, selection store, scene controller, inspector, guided run. See [docs/STUDIO.md](docs/STUDIO.md) |
| `scripts/build-hero.js` | Regenerates the landing hero drawing and its exploded-view data from the bundled board |
| `bin/pcb-readme.js` | Command-line tool over the same modules |
| `schema/` | JSON Schema of the passport |
| `test/` | Node unit tests and the Playwright browser suite |
| `examples/` | One bundled board, used by the demo and the tests |

## The board model

`loadBoard()` returns a plain object: footprints with pads and graphics, track segments and arcs, vias, zone fills, the outline, the copper layer table, and derived statistics. Coordinates stay in millimetres as written in the file. KiCad stores pad angles as absolute values, so the renderer subtracts the footprint angle when it places a pad inside a rotated group.

## Decisions

- **No dependencies and no build step.** The same module file is imported by the browser, by Node and by the tests. A contributor can read the whole pipeline in two files.
- **Strings, not a DOM.** The renderer concatenates SVG text. It works in Node without a DOM library and is fast enough for boards with thousands of tracks.
- **Literal colours in SVG.** No CSS variables, so the image looks the same on GitHub, in a browser and in other SVG renderers.
- **The passport never guesses.** Fields hold values from the file or `null`. `not_in_this_file` and `agent_rules` travel inside the document so a reader cannot miss them.
- **Provenance in the data.** Repository, licence as its owner states it, and the SHA-256 of the board file are part of the passport.
- **Consent is data, not a network call.** With no backend, a consent choice can only be a field in the exported file. The interface says so.

## Testing

- `npm test` runs 24 Node tests. Statistics are checked against an independent count of the sample file, and every net pad is checked against the component list.
- `test/e2e.py` runs 123 browser checks at four screen widths in English and Korean. It answers GitHub requests itself, so failure and retry paths are tested without the network.
- CI runs both, and runs the browser suite on Chromium and on Playwright's WebKit build. That is engine coverage. It is not a test on Safari or on an iPhone.

## Known limits

Custom pad shapes are drawn as their bounding shape. Zone fills are drawn translucent. Text uses a system font. The schematic is not read.
