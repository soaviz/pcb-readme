# EDA integration and the adapter SDK

pcb-readme sits beside design tools, not in place of them. It does not place or route. The exchange is
file-based first:

```
hardware file ─▶ context compiler (passport, wiring, preflight)
             ─▶ design intent (design-intent.json, written by a person)
             ─▶ external EDA or placement engine (any vendor, run by the person)
             ─▶ result import (board file, or a placement CSV)
             ─▶ independent comparison (comparison.json, overlay)  ─▶ hardware passport of the result
```

## Adapter capability registry

`src/adapters/registry.js` (`pcb-readme adapters` prints it). Every entry states supported formats, import and
export capabilities, authentication, API availability, verification status and known limits. A format is
`verified` only when files written by the tool were read in tests or checks; `format-documented` when the
format is known from documentation but no such file is in the tests; `unverified` otherwise.

| Adapter | Import | Export | API | Verification |
| --- | --- | --- | --- | --- |
| KiCad | `.kicad_pcb`, `.kicad_sch`, DRC/ERC JSON; position CSV (documented) | context files | none used | verified on real files |
| Eagle | `.brd` XML | — | none | verified |
| MODI Factory | generic placement CSV, if the tool exports one | `design-intent.json`, `hardware.json` | **none verified; no integration exists** | unverified |
| Altium | — | — | none verified | not read; manual route only |
| EasyEDA | — | — | none verified | not read; manual route only |
| Generic placement | CSV: Ref, X, Y, Rotation, Side | same CSV | none | verified by round trip |

No authenticated interface is scraped and no private endpoint is used. A direct MODI Factory integration will be
listed only after an official API or export format is confirmed with the vendor.

## Generic placement import

```bash
pcb-readme placement export board.kicad_pcb > placement.csv        # current positions
# ... another engine or a person writes new positions ...
pcb-readme placement import board.kicad_pcb result.csv -o result   # comparison.json, COMPARISON.md, overlay, placement-import.json
pcb-readme placement import board.kicad_pcb kicad-pos.csv --y-axis up --origin 100,150
```

Columns are found by name (Ref/Reference/Designator, X/PosX, Y/PosY, Rotation/Rot, Side/Layer). The Y axis and
origin are stated by the user: a KiCad position file measures Y upwards from an origin the designer chose. The
positions are applied to a copy; references that are not on the board, references that are duplicated on the
board and side changes are reported, never guessed. Tracks are not moved, so the comparison of a placement
result relies on placement estimates, which are labelled as estimates. Tests: `test/adapters.test.js`.

## Writing a new adapter

1. Add an entry to `ADAPTERS` with every field; `validateAdapter` must return no problem (test E01).
2. A reader returns the same board model as `loadBoard` (see `src/eagle.js`, registered with `registerReader`).
3. Mark the status honestly and add a fixture you are allowed to publish; third-party design files stay out
   of the repository unless their licence allows it.
4. Anything a format cannot carry is reported as unknown in the passport (`reader_notes`), not filled in.

## Enterprise integration interface

For contracts that need a vendor API: an adapter gains `authentication` (`oauth2`, `api_key`), and its calls run
only in the cloud worker with per-organization credentials stored server-side, scoped API keys, request limits
and audit entries. None exists today.
