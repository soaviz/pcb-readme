# Hardware Galaxy: how several boards relate

On the branch `feat/roadmap-build`. Not released. Today this is a command and a library function. There
is no view for it on the web page yet.

```bash
pcb-readme galaxy board-a.kicad_pcb board-b.kicad_pcb board-c.brd -o out
```

writes `galaxy.md` (a table of every pair), `galaxy.svg` (the picture) and `galaxy.json` (the data).
Without `-o` the table is printed.

![Seven boards on a circle. pico-ice and pico2-ice are joined by a thick line marked 25 shared](media/galaxy-example.svg)

The picture above was made from seven open hardware boards in two file formats. The two boards from the
same maker share 25 bill-of-materials lines. Nothing else is close.

## What a relation is

For each pair of boards the tool counts three things, all of them text the designers wrote:

| Measure | Meaning |
| --- | --- |
| Shared BOM lines | The same value text in the same package, for example `0.1u` in `C_0402_1005Metric` |
| Shared footprints | The same footprint name, without the library prefix |
| Shared net names | The same net name. Names that tools generate (`Net-(...)`, `N$1`, `unconnected-...`) are left out |

An edge is drawn between two boards that share at least one BOM line. Its width follows the count.

## What it is not

- **Not proof of a shared design.** `10k` in an 0402 package is on most boards. A high count between two
  boards is a reason to look, not a conclusion.
- **Text is compared as written.** `1k` and `1K` are different lines. `4u7` and `4.7u` are different.
- **No part numbers.** A board file has none. Two parts with the same value and package may be different
  parts.
- **A shared net name says little.** Most boards have a `GND`.

## Layout

Boards sit on a circle. The order is computed from the relations, strongest neighbours first, so the same
boards always give the same picture whatever order they are given in.

## Checked

Unit tests compare every shared line with the two bills of materials it came from, check that the picture
does not depend on input order, and run the command on KiCad and Eagle files together.
