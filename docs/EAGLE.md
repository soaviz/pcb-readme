# Eagle board files

On the branch `feat/roadmap-build`. Not released.

pcb-readme opens Autodesk Eagle board files in XML form (`.brd`, Eagle 6 and later) with the same viewer,
passport, studio scenes, comparison and command line tool as KiCad boards. Eagle was chosen as the first
format beyond KiCad because its board file is plain XML and many open hardware designs use it. Nobody had
asked for a format yet when this was built.

```bash
pcb-readme board.brd -o out
pcb-readme query board.brd connected_components ref=U1
```

## What is read

| Eagle | Becomes |
| --- | --- |
| `<element>` with its package | A component: reference, value, package name, position, rotation, side |
| `<smd>` and `<pad>` in the package | Pads, on the right side after mirroring |
| `<contactref>` in a signal | The net of each pad |
| `<wire>` on layers 1 to 16 in a signal | Track segments. A `curve` becomes an arc of that angle |
| `<via>` | Vias with drill, and the layers of its `extent` |
| Wires and circles on layer 20 (Dimension) | The board outline |
| Package wires on layers 21 and 22 | Silkscreen lines |

Layers 1 and 16 are shown as `F.Cu` and `B.Cu`, inner layers as `In1.Cu` and so on. The passport keeps the
Eagle layer number and name next to each. Eagle's y axis points up and KiCad's points down, so y is
negated on reading.

## What is not read, and how that is shown

- **Diameters left to the design rules.** A via or through-hole pad without a `diameter` has its size
  decided by Eagle's design rules, which are not applied here. The drawing uses a stand-in (drill plus
  0.5 mm for a via, 1.6 times the drill for a pad), the passport reports the diameter as `null`, and the
  inspector counts them.
- **Copper pours.** The file stores the outline of a pour, not the filled copper. Pours are counted and
  not drawn, so zone comparison and zone area do not apply to Eagle boards.
- **Text**, dimensions and documentation layers.
- **Schematics** (`.sch`) and libraries (`.lbr`).
- **Binary board files** from Eagle 5 and earlier. Open and save them in Eagle 6 or later first.
- Attributes on elements, design rules, net classes.

The passport lists these under `source.reader_notes` and names the format in `source.format`.

## Checked

| File | Eagle version | Result |
| --- | --- | --- |
| Adafruit Feather M0 Basic Proto rev C | 6.6.0 | 37 elements, 484 track pieces (1 arc), 99 vias, 86 signals: equal to counts taken from the raw XML. Renders as the board |
| SparkFun Arduino Pro Mini 328 | 6.5.0 | 29 elements, 349 track pieces, 29 vias, 33 signals: equal to the raw counts |
| A fixture written for this project | 7.7.0 syntax | Pad positions under rotation and mirroring, arc geometry, nets, unknown diameters, all ten studio scenes |

Sources: `adafruit/Adafruit-Feather-M0-Basic-Proto-PCB` (CC BY-SA 3.0) and `sparkfun/Arduino_Pro_Mini_328`.
Those files are not stored in this repository.

Not tried: boards with inner layers, blind or buried vias, Eagle 8 and 9 files, Fusion 360 Electronics
exports, panels.
