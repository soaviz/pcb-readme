# Hardware Review (0.3): comparing candidate boards

Branch `feat/hardware-review`. Not released, not on the live site.

Compare two or more board files: revisions of one design, or alternative layouts of the same circuit. The
comparison says what each file contains and how the files differ. It does not say which candidate is
better, why something changed, or whether any board works. It is not a design rule check, and it does not
place or route anything.

- [Three kinds of number](#three-kinds-of-number)
- [Command line](#command-line)
- [In the browser](#in-the-browser)
- [What is compared](#what-is-compared)
- [comparison.json](#comparisonjson)
- [Provenance](#provenance)
- [Limits](#limits)

## Three kinds of number

Every figure carries one class, in the JSON, in `COMPARISON.md` and on the page. They are never added
together or shown in one cell.

| Class | Meaning | Examples |
| --- | --- | --- |
| extracted | Read from the file as written, or counted from what it contains | components, vias, copper layers, thickness, narrowest track |
| measured | Computed from geometry drawn in the file, with the method stated | routed track length (sum of centre lines), board extent, filled zone area, nets whose drawn copper joins every pad |
| estimate | Computed from pad positions as if each connection were a straight line | placement estimate: Euclidean minimum spanning tree of pad centres, per net |

**Routed against unrouted.** "Routed track length" is only the copper drawn in the file. The placement
estimate is a separate figure for every net, routed or not, and "Placement estimate, nets with no copper"
adds it up for the nets that have no track, via or zone fill at all. A board in mid-layout therefore shows
how much is drawn (measured) and how much is left in straight lines (estimate), never one number made of
both.

**Joined by drawn copper** uses [Net Trace](../src/intelligence/net-trace.js), started from one pad of the
net: tracks, arcs, vias, pads and stored zone fills join where their copper outlines overlap. A net is
`joined` when every pad is reached, `partial` when copper leaves pads unjoined, `none` when nothing joins.
Zone fills are read as stored: a file saved without refilling may show a net as not joined.

## Command line

```bash
# the original two-board table, unchanged
pcb-readme compare old.kicad_pcb new.kicad_pcb

# a review of three candidates, written to a folder
pcb-readme compare rev-a.kicad_pcb rev-b.kicad_pcb rev-c.kicad_pcb -o review
#   review/comparison.json   review/COMPARISON.md   review/overlay-A-B.svg   review/overlay-A-C.svg

# two revisions straight from git, as JSON on stdout
pcb-readme compare board.kicad_pcb@v1.0 board.kicad_pcb@HEAD --json
```

| Option | |
| --- | --- |
| `--json` | Print comparison.json instead of Markdown |
| `-o <dir>` | Write comparison.json, COMPARISON.md and one overlay SVG per candidate |
| `--baseline <n>` | The board the others are compared with, counted from 1. Default 1 |
| `--align file\|bbox-min` | `file` compares coordinates as written. `bbox-min` puts the corners of the bounding boxes on top of each other |
| `--nets` | Add per-net figures for every candidate to the JSON |
| `--no-connectivity` | Skip the copper join check. The three "nets joined" figures become `null`, not 0 |
| `--generated-at <t>` | Record this time, for byte-identical output |

`compare a b` with no option prints exactly what it printed in 0.2, so scripts that use it keep working.

## In the browser

Board page → **Workspace** → **Compare**. The loaded board is candidate A. Add any number of local
`.kicad_pcb` or `.brd` files, or the bundled second revision of the sample. Pick the baseline. The page
shows the candidate table with the class of each figure, one block of differences per candidate, the
overlay, and buttons for `comparison.json`, `COMPARISON.md` and the overlay SVG. The files are read in the
browser and never leave the device.

![Compare section with the bundled pico-ice revisions](media/review/compare.png)

## What is compared

| Level | How |
| --- | --- |
| Components | Paired only on evidence: the same source uuid, or a reference unique in both files with the same footprint name ([revision-diff.js](../src/intelligence/revision-diff.js)). A pair reports reference, value and footprint text changes, movement (dx, dy, distance), rotation, side, and every pad whose net changed. Unpaired parts are listed as added, removed, or ambiguous with the reason |
| Nets | Sets of pads written `REF.pad`. A pad of a paired component carries the later reference, so a renamed reference is not a net change. A net present in both files is compared by its pads. A net that disappeared under one name and appeared under another with exactly the same pads is listed under `same_pads_other_name`; it is not called a rename |
| Tracks | Segments and arcs by layer, width, end points (either order) and net. Copper that was only cut at other points is told apart from new and removed copper |
| Vias | Position, size, drill and layer span |
| Zones | Filled polygons by layer, net and outline |
| Routing per net | Measured routed length, vias and copper status before and after, with the placement estimate beside it |

Not compared geometrically: pad shapes, text, silkscreen and other graphics.

## comparison.json

Schema: [`schema/hardware-comparison-0.1.json`](../schema/hardware-comparison-0.1.json). Version field
`comparison_version: "0.1"`. Top level:

| Key | |
| --- | --- |
| `candidates[]` | `id` (A, B, …), `label`, `source` (file, sha256, bytes, git), `revision` (title block, format version, generator), `metrics` |
| `metric_definitions[]` | key, label, unit, class and method of every figure |
| `value_classes` | what extracted, measured and estimate mean |
| `baseline`, `diffs[]` | one diff per non-baseline candidate: `alignment`, `components`, `nets`, `routing` |
| `identical_files` | pairs of candidates whose files have the same SHA-256 |
| `limits` | what the comparison cannot say |
| `candidate_nets` | with `--nets`: per-net pads, routed figures, copper status and estimate |

The same files and `--generated-at` give the same bytes.

## Provenance

Each candidate records the SHA-256 and size of the exact bytes compared. From the command line it also
records what git says about the file: for `path@revision`, the revision as typed, the commit it resolved to
and its date; for a file on disk inside a repository, the commit checked out, the last commit that touched
the file and whether the file has uncommitted changes. The title block revision is reported as the designer
typed it and is not checked against git.

## Limits

- A difference is what two files say. It is not a judgement about which candidate is better or correct.
- Placement estimates ignore layers, keep-outs, design rules and the order of connections.
- Joined by drawn copper is geometry, not a design rule check: it says nothing about clearance, current or signal quality.
- File coordinates are compared as written unless `--align bbox-min` is given. Nothing checks that two files share an origin.
- The copper join check runs Net Trace once per net. On the 97-net sample board a two-candidate comparison takes about 0.3 s in Node.
