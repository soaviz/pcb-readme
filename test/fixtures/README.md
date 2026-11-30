# Test fixtures

Self-created KiCad board fragments written for these tests. They are not real products and carry no third-party
design. They are released with the project under the MIT licence.

| File | What it exercises |
| --- | --- |
| `legacy-v5.kicad_pcb` | KiCad 5 syntax: `module`, `tstamp`, unquoted net names, a blind via, an unconnected pad (net 0) |
| `named-nets.kicad_pcb` | Newer syntax where tracks and pads name their net directly, a net literally called `5`, duplicate and missing references, an arc, a via without a layers token, a back-side rotated footprint |
| `rev-a.kicad_pcb`, `rev-b.kicad_pcb` | Two revisions of one small board: a moved and rotated part, a part moved to the back, a removed part, an added part, re-drawn tracks |
