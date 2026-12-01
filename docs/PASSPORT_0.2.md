# Passport format 0.2: what changed and how to move

Format 0.2 is on the branch `feat/roadmap-build`. Released versions of the tool still write 0.1.

Short version: **0.2 only adds things.** Every field of 0.1 is still there with the same meaning. A reader
written for 0.1 keeps working if it ignores fields it does not know and does not insist on
`passport_version` being `"0.1"`.

## Changes

| Field | 0.1 | 0.2 |
| --- | --- | --- |
| `passport_version` | `"0.1"` | `"0.2"` |
| `$schema` | `.../schema/hardware-passport-0.1.json` | `.../schema/hardware-passport-0.2.json` |
| `source.license_in_file` | absent | `null`, or `{ "text", "field" }`: a licence the designer wrote in the board file, as written, and where it was read |
| `source.license` | from the repository or the exporter | the same. When nobody declared one and the board file states one, that text is used, with `stated_by` saying so |
| `schematic` | absent | `null`, or what was read from KiCad schematic files. Required key, may be `null` |
| `bom[].mpns` | absent | present only when a schematic was read: part numbers typed into schematic fields for the references of that line |
| `not_in_this_file` | fixed list | the same list. When a schematic was read, two entries are reworded to say what was and was not read |
| `project.title`, `revision`, `company`, `date` | text variables such as `${TITLE}` were left as written | filled in from the board's own text variables when the file defines them |

The 0.1 schema file stays in the repository. Files that say `"passport_version": "0.1"` remain valid
against it.

## The `schematic` section

Present when schematic files were given: on the command line with `--sch`, automatically when a
`.kicad_sch` with the board's name sits next to it (turn off with `--no-sch`), or through "Add schematic
files" on the web page.

```json
"schematic": {
  "root": "board.kicad_sch",
  "files": [{ "file": "board.kicad_sch", "format_version": "20231120", "placed_symbols": 182, "reached": true, "sha256": "…" }],
  "sheets": [{ "name": "(root)", "file": "board.kicad_sch", "parent": null, "found": true }],
  "missing_files": [],
  "placed_symbols": 182,
  "power_symbols": 75,
  "fields_seen": [{ "name": "MPN", "count": 107 }],
  "components": {
    "count": 101,
    "with_mpn": 101,
    "items": [{
      "ref": "C1", "value": "27p", "footprint": "Capacitor_SMD:C_0402_1005Metric", "lib_id": "Device:C",
      "datasheet": null, "sheets": ["(root)"], "units": 1, "dnp": false, "in_bom": true, "on_board": true,
      "mpn": { "value": "GCM1555C1H270JA16D", "field": "MPN" },
      "manufacturer": { "value": "Murata Electronics", "field": "Manufacturer" },
      "fields": { "MPN": "GCM1555C1H270JA16D", "Manufacturer": "Murata Electronics" }
    }]
  },
  "cross_check": { "matched": 97, "on_board_not_in_schematic": [], "in_schematic_not_on_board": ["LOGO1"], "value_differs": [], "footprint_differs": [] }
}
```

Rules the reader follows:

- **Only sheets and fields are read.** Wires, labels, pin names and schematic nets are not. Nets in the
  passport still come from the board file.
- **A part number is never guessed.** `mpn` is set only when a field with a recognised name holds text:
  `MPN`, `Mfr. Part #`, `Manufacturer Part Number`, `Part Number`, `MP` and close spellings. The field name
  is reported with the value, so a reader can judge it. Designers sometimes type a description into such a
  field. It is reported as typed.
- **Distributor order codes are not part numbers.** `LCSC`, `Digi-Key Part Number` and similar stay in
  `fields`.
- **Library defaults are not read.** Only symbols placed on a sheet count.
- **References** come from each symbol's instance data (KiCad 7 and later), or from the table in the root
  file (KiCad 6). A sheet file used by two sheets gives two sets of references.
- **Power and flag symbols** (references starting with `#`) are counted, not listed.
- **The cross-check reports, it does not judge.** "Value text differs" means the two files hold different
  text, for example `4u7` and `4.7u`.
- **Text variables in the schematic's title block** are defined in the project file, which is not read. They
  stay as written.

## Checked against real projects

| Project | Schematic format | Files | Components | With a part number | Matched to the board |
| --- | --- | --- | --- | --- | --- |
| HackRF One | 20211123 (KiCad 6), three sub-sheets | 4 | 419 | 325 | 418 |
| pico-ice Rev3 | 20230121 (KiCad 7) | 1 | 101 | 101 | 97 |
| 0xCB Helios | 20230121 (KiCad 7) | 1 | 56 | 51 | 56 |
| Corne Cherry | 20230121 (KiCad 7), two sub-sheets in another folder | 3 | 201 | 4 | 178 |
| RP2040 Stamp | 20210406 (early KiCad 6) | 1 | 38 | 0 | 38 |

Small files in formats 20250114 (KiCad 9) and 20260306 (KiCad 10) were also read without error. No large
project in those formats has been tried.

## Not in 0.2

- Schematic wiring, pin names, net names from the schematic
- The project file (`.kicad_pro`) and its text variables
- Any statement about what a part or a sheet is for
