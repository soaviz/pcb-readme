# KiCad file versions: what has been checked

Checked on 2026-12-01 (UTC) on the branch `feat/roadmap-build`. "Checked" means the file was parsed, its
counts were compared with an independent scan of the raw text, and for the boards marked "all scenes" it
was opened in the viewer and in all ten studio scenes in Chromium 153 and Playwright WebKit 26.6 with no
console error.

## Board files (`.kicad_pcb`)

| Format version | Written by | File | Result |
| --- | --- | --- | --- |
| 20171130 | KiCad 5 | RGB OLED Pmod (gallery) | Parsed. All scenes |
| 20210623, 20211014 | KiCad 6 | RP2040 Stamp, HackRF One (gallery) | Parsed. All scenes |
| 20221018 | KiCad 7 | Corne keyboard, 0xCB Helios (gallery) | Parsed. All scenes |
| 20240108 | KiCad 8 | pico-ice Rev3 (bundled), pico2-ice Rev1 | Parsed. All scenes |
| 20241229 | KiCad 9 | pico2-ice Rev2: 124 footprints, 2,189 track segments, 270 vias, 15 zones | Parsed. Counts match the raw text. All scenes |
| 20241229 | KiCad 9 | Three small boards from another project's test suite | Parsed. Counts match |
| 20260206 | KiCad 10 | Three small boards from another project's test suite, without tracks or nets | Parsed. Counts match. See limits |

Sources: `tinyvision-ai-inc/pico2-ice` at commit `45e137e` (MIT), `Bouni/kicad-jlcpcb-tools` at commit
`c33806d` (MIT). These files are not stored in this repository.

### KiCad 9 in detail (pico2-ice Rev2)

- Footprints, segments, arcs and vias: the parser's counts equal a count made by scanning the parenthesis
  structure of the raw text.
- Every track names its net, every via names both end layers, and every footprint carries an id. No
  limitation was reported by the studio model.
- Via Journey drew a span for all 270 vias. Circuit Anatomy separated the four copper layers.
- Compared with Rev1 of the same board, which is a KiCad 8 file: 2,109 track pieces unchanged, 80 added and
  72 removed. The sums equal the segment counts of the two files (2,189 and 2,181).

### Limits

- **KiCad 10**: the only files tried are small test boards with no tracks and no nets, so routing, vias
  and nets in that format are unverified. A top-level `variants` entry in one of them is not read.
- Pad stacks that differ per layer, teardrops and tenting settings are parsed past, not interpreted.
- KiCad 4 and older (`(version 4)` and the pre-S-expression format) have not been tried.

## Schematic files (`.kicad_sch`)

| Format version | Written by | Result |
| --- | --- | --- |
| 20210406, 20211123 | KiCad 6 | Read on four projects, one with three sub-sheets |
| 20230121 | KiCad 7 | Read on three projects, one with sub-sheets in another folder |
| 20231120 | KiCad 8 | Small test file read |
| 20250114 | KiCad 9 | Small test file read |
| 20260306 | KiCad 10 | Small test file read |

Details are in [PASSPORT_0.2.md](PASSPORT_0.2.md). No large schematic in the KiCad 8, 9 or 10 formats has
been tried.

## Reproduce

```bash
git clone --depth 1 https://github.com/tinyvision-ai-inc/pico2-ice
pcb-readme pico2-ice/Board/Rev2/pico2-ice.kicad_pcb -o out
pcb-readme compare pico2-ice/Board/Rev1/pico2-ice.kicad_pcb pico2-ice/Board/Rev2/pico2-ice.kicad_pcb
```
