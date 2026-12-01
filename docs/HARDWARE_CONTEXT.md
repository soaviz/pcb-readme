# Hardware Context (0.4): wiring, intent, preflight and imported reports

Branch `feat/hardware-context`. Not released, not on the live site.

Four additions, each kept apart from the others and from the facts in the passport:

| What | Class of its output | Module |
| --- | --- | --- |
| Schematic wiring as nets, set against the board | extracted (wiring) and computed (comparison) | [`src/schematic-nets.js`](../src/schematic-nets.js) |
| Design intent: requirements you write, checked against the files | requirement, with extracted or measured evidence | [`src/intent/intent.js`](../src/intent/intent.js) |
| Preflight: completeness and consistency of the files | computed or measured | [`src/review/preflight.js`](../src/review/preflight.js) |
| DRC and ERC reports written by KiCad | imported | [`src/review/reports.js`](../src/review/reports.js) |

None of this is a design rule check, an electrical rules check, a simulation, or placement and routing.

- [Schematic wiring](#schematic-wiring)
- [Passport 0.3 and migration](#passport-03-and-migration)
- [Design intent](#design-intent)
- [Preflight](#preflight)
- [Imported DRC and ERC reports](#imported-drc-and-erc-reports)
- [Command line and browser](#command-line-and-browser)

## Schematic wiring

KiCad 6 and later `.kicad_sch` files. Pins are placed from the symbol definitions embedded in the file
(`lib_symbols`) with the symbol's position, rotation and mirror, then joined:

- points that coincide to 1 µm join: wire ends, pin ends, label anchors, junctions, sheet pins
- a junction, a label or another wire's end lying on the inside of a wire joins it
- local labels join within one sheet instance, and join a global label of the same name on that instance
- global labels, power symbols and hidden power input pins join across the project. `PWR_FLAG` has a power
  output pin and joins nothing
- a hierarchical label joins the sheet pin of the same name on its parent; a sheet file used twice is two
  instances with their own references and local nets
- buses and bus entries are **not read**: a net carried only by a bus is reported as split

A power net is named by the pin name of the power symbol in files up to KiCad 7, and by the symbol's value
from KiCad 8 (format 20231120). The first rule was observed on the two real projects below. The KiCad 8
rule comes from KiCad's documentation and has **not** been checked against a real KiCad 8 project yet.
When the two differ, both are kept as label candidates.

Each schematic net is then set against the board by the pads it holds (`REF.pin` = `REF.pad`):
`same`, `split` (pads on several board nets), `merged` (a board net also holds pads of another schematic
net), `differs`, or `not-on-board`. Names are compared separately and only reported.

**Checked on real projects** (read locally, not stored in this repository):

| Project | Format | Schematic nets | Same pads on the board | Names equal |
| --- | --- | ---: | ---: | ---: |
| HackRF One (greatscottgadgets/hackrf, CERN-OHL-P), 4 sheet instances | KiCad 6 (20211123) | 379 | 379 | 223 of 223 named |
| pico-ice Rev3 (tinyvision-ai-inc/pico-ice, MIT) | KiCad 7 (20230121) | 97 | 97 | 81 of 81 named |

Two rules were added after the first HackRF run disagreed with the board: `PWR_FLAG` must not join (its pin
is a power output), and a local label joins a global label of the same name on the same sheet.

## Passport 0.3 and migration

The default output stays **0.2**: files, scripts and the GitHub Action keep producing exactly what they did.
`--passport-version 0.3` (or `passportVersion: '0.3'` in `makePassport`) writes 0.3, which only adds:

| Field | |
| --- | --- |
| `schematic.wiring` | `nets` (name, how it was named, labels, pins, pin names), `sheet_instances`, `not_read`, `board_mapping` (counts and every net that is not the same), `rule` |
| `migration` | present only on a file upgraded by `migratePassport()` |
| `not_in_this_file[0]` | says the wiring was read as nets of pins, and that this says nothing about what the circuit does |

`migratePassport(p)` upgrades 0.1 and 0.2 files to 0.3 without the design files: added fields are `null`
where they would need those files, and `migration` records the source version. Schema:
[`schema/hardware-passport-0.3.json`](../schema/hardware-passport-0.3.json).

## Design intent

`design-intent.json` holds what a person requires of the board. It is never merged into the passport.
Schema [`schema/design-intent-0.1.json`](../schema/design-intent-0.1.json), `intent_version: "0.1"`.

```json
{
  "intent_version": "0.1",
  "title": "Sensor board intent",
  "board": { "file": "board.kicad_pcb", "sha256": null },
  "requirements": [
    { "id": "fits", "kind": "board_size_max", "width_mm": 50, "height_mm": 25 },
    { "id": "decoupling", "kind": "distance_max", "a": "C1", "b": "U2", "max_mm": 5 },
    { "id": "usb-pair", "kind": "net_length_match", "nets": ["USB_D+", "USB_D-"], "tolerance_mm": 0.5 }
  ],
  "component_constraints": [
    { "id": "connectors", "match": { "ref_prefix": "J" }, "side": "front", "min_edge_clearance_mm": 0.5 }
  ]
}
```

Requirement kinds: `component_present`, `component_side`, `component_rotation`, `component_in_region`,
`edge_clearance_min`, `distance_max`, `distance_min`, `net_routed`, `net_length_max`, `net_length_match`,
`net_width_min`, `net_vias_max`, `net_layers`, `pads_on_net`, `board_size_max`, `copper_layers`,
`part_number_present`. Component constraints match by `refs`, `ref_prefix`, `footprint` (part of the name) or
`value`, and set `side`, `rotation_deg`, `region` or `min_edge_clearance_mm`; each expands to one check per
matched component.

The compiler first checks the file (version, kinds, fields, duplicate ids) and refuses to evaluate an invalid
file. Each check then ends as:

| Status | When |
| --- | --- |
| pass / fail | the files hold enough to decide |
| unknown | they do not: the part or net is missing, a net is only partly routed so its final length is not there yet, part numbers need a schematic that was not given |
| not_applicable | the requirement cannot apply (a net with one pad) |

Every result lists its evidence with the class of each value. `board_matches_intent` compares the SHA-256
the intent names with the board that was checked. Report schema:
[`schema/intent-report-0.1.json`](../schema/intent-report-0.1.json).

![Intent section: requirements with pass, fail and unknown, and the evidence for each](media/review/intent.png)

## Preflight

Twelve checks of the files themselves (P01 outline closed, P02 references present, P03 unique, P04 values,
P05 net numbers resolve, P06 nets with no copper, P07 nets partly joined, P08 zones filled, P09 sizes stated,
P10 parts inside the board, P11 board against schematic components, P12 board against schematic wiring).
Each is `pass`, `finding` or `not_applicable`, with the items found and the method. Not checked: clearances,
annular rings, drill sizes, solder mask, or anything about manufacturability.

## Imported DRC and ERC reports

pcb-readme runs no DRC and no ERC. It imports the JSON reports KiCad writes:

```bash
kicad-cli pcb drc --format json -o drc.json board.kicad_pcb
kicad-cli sch erc --format json -o erc.json board.kicad_sch
```

A report is checked against KiCad's published structure (`drc.v1.json`, `erc.v1.json`: required keys,
severity, coordinate units, item positions and uuids) and refused with every problem listed when it does
not fit. A text `.rpt` report is refused with the command that writes JSON. Findings keep the class
`imported` and are never confirmed or dismissed. A DRC report is linked to the board only by the uuids of
the items it names (footprints, tracks, arcs, vias); its `source` path is reported as written.

The reader was checked on six reports written by KiCad 9.0.5 to 10.0.7 in public repositories (two DRC, four
ERC, up to 33 sheets and 87 violations with exclusions). The fixtures in `test/fixtures/` are written by
hand to the same structure and say so.

![Review section: preflight, wiring against the board, an imported DRC report](media/review/review.png)

## Command line and browser

```bash
pcb-readme board.kicad_pcb --passport-version 0.3 -o out         # passport with schematic wiring
pcb-readme intent board.kicad_pcb --template > design-intent.json
pcb-readme intent board.kicad_pcb design-intent.json -o out       # intent-report.json, INTENT_REPORT.md
pcb-readme preflight board.kicad_pcb --drc drc.json --erc erc.json -o out   # review.json, REVIEW.md
```

`intent` exits with code 2 when a requirement fails, so CI can stop on it. In the browser: Workspace →
**Intent** (open a design-intent.json or download a starting file) and **Review** (preflight, schematic
files, imported reports). Files stay on the device.
