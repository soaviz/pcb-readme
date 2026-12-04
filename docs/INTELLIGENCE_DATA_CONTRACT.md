# Intelligence data contract

Compatible with `ai-context.json` 0.1 and `hardware.json` 0.2/0.3: the same classes, the same JSON Pointers.
No exported schema changed; the records below are what the workspace shows and what the subgraph export writes.

## Classes

| Class | Meaning |
| --- | --- |
| `extracted` | Read from a design file as written |
| `measured` | Computed from drawn geometry by a stated method |
| `estimate` | Straight lines between pad centres; never a routed length |
| `requirement` | Written by a person in `design-intent.json`, with the result of checking it |
| `imported` | Written by another tool (KiCad DRC, ERC); not confirmed by pcb-readme |
| `interpretation` | Written by an AI model with cited evidence; pcb-readme writes none |
| `unknown` | Not in the files that were read |

`board-adapter.js provenance()` uses `observed`, `computed`, `unknown`; they map to `extracted`, `measured`, `unknown`.

## Evidence record

```json
{
  "id": "evidence:component:94:reference",
  "entityId": "component:94",
  "classification": "extracted",
  "field": "reference",
  "value": "U6",
  "unit": null,
  "source": { "document": "hardware.json", "file": "pico-ice.kicad_pcb", "sha256": "71471afa…", "jsonPointer": "/components/items/94/ref" },
  "pointerCheck": "matches",
  "ambiguity": "none",
  "method": "Read from the footprint in the board file.",
  "limitations": []
}
```

- `pointerCheck`: `matches` (value at the pointer was compared and is equal), `differs`, `resolves` (no value to
  compare), `unresolved` (the pointer was removed), `none` (no pointer). Only `matches` means the value was checked.
- `ambiguity`: `none`, `ambiguous` (identical records paired in file order), `aggregate` (the passport records a
  group, such as vias by size). An ambiguous record is shown as such and never chosen automatically.
- `sha256` identifies the bytes of the file. It does not certify the design.

## Knowledge graph

Node types: `board`, `component`, `pad`, `net`, `layer`, `via`, `footprint`, `symbol`, `schematic_net`,
`requirement`, `finding`, `revision`. Ids are board-scoped; the same reference on two boards is two nodes.

| Relation | Class | Added when |
| --- | --- | --- |
| `HAS_COMPONENT`, `HAS_PAD` | extracted | the footprint and pad are in the file |
| `MEMBER_OF_NET` | extracted | the pad or via names the net. Same name only, not copper |
| `COPPER_CONNECTED` | measured | Net Trace finds drawn copper joining the pads (on request, per net) |
| `ON_LAYER` | extracted | the pad layers token names an outer copper layer |
| `SPANS_LAYER` | extracted | the via names both end layers |
| `USES_FOOTPRINT` | extracted | the footprint name |
| `MATCHES_SYMBOL` | extracted | one symbol and one footprint share a reference (never with duplicates) |
| `MAPS_TO_BOARD_NET` | measured | the schematic net holds exactly the pads of the board net |
| `SUBJECT_OF_REQUIREMENT` | requirement | a requirement names the component or net |
| `LINKED_TO_REPORT` | imported | a DRC item's uuid is a footprint or via of this file |
| `CHANGED_IN_REVISION` | measured | the comparison with this board as baseline found a change |

Every edge has `evidenceId`; adding an edge without it, or to a missing node, throws. Evidence is stored once
and cited by id (the requested `SUPPORTED_BY_EVIDENCE` relation is this field, so the graph does not double in size).

## Query console response

```json
{ "status": "ok | not_found | invalid | unavailable | truncated | error", "result": { "…": "the tool's own answer, unchanged" }, "evidence": [ { "document": "hardware.json", "jsonPointer": "/components/items/94", "classification": "extracted" } ], "limitations": [ "…" ] }
```

Arguments must be a JSON object that matches the tool's `inputSchema` (types, `required`, no extra keys,
`minimum`, `enum`), at most 2,000 characters. Answers over 200,000 characters are replaced by a note (existing cap).

## Source coverage

`available`, `partial`, `not_imported`, `unavailable` (the file does not have it), `not_applicable`,
`unsupported` (pcb-readme does not do it: component function, electrical simulation, manufacturability).

## Evolution package

`kind: "pcb-readme hardware evolution package"`, `package_version: "0.1"`: sources, board summary, passport,
comparison, design intent, imported reports, context, `rights` (licence and consent as recorded, with a note that
training consent is separate) and `original_files` (empty unless the person ticks the box).
