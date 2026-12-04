# Test fixtures

Self-created KiCad board fragments written for these tests. They are not real products and carry no third-party
design. They are released with the project under the MIT licence.

| File | What it exercises |
| --- | --- |
| `legacy-v5.kicad_pcb` | KiCad 5 syntax: `module`, `tstamp`, unquoted net names, a blind via, an unconnected pad (net 0) |
| `named-nets.kicad_pcb` | Newer syntax where tracks and pads name their net directly, a net literally called `5`, duplicate and missing references, an arc, a via without a layers token, a back-side rotated footprint |
| `net-trace.kicad_pcb` | Net Trace with lengths known by hand: a T junction, a via, a half-circle arc, a plated hole with an overlapping surface pad, a track end that stops just short of a pad, a filled zone with a thin pad whose end only touches its edge, an island of the net, a round pad whose square bounding box (but not its copper) holds a track end, and a crossing track of another net |
| `rev-a.kicad_pcb`, `rev-b.kicad_pcb` | Two revisions of one small board: a moved and rotated part, a part moved to the back, a removed part, an added part, re-drawn tracks |
| `rev-c.kicad_pcb` | A third candidate of the same board: a changed value, a changed footprint under the same uuid, a pad moved to a new net, a net routed pad centre to pad centre, a net with no copper, a title block revision |
