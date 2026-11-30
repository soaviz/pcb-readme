# Release notes draft: studio

Draft. Not released. This text is for review and nothing here is on the production site. The branch is
`feat/circuit-awakening-studio`. Version number and date are for the maintainer to set.

## What is new

**Studio: ten ways to read one board.** A new mode on the board page. Pick a part in one scene and it
stays picked in the next.

1. Hardware Constellation: components and nets as a graph
2. Circuit Anatomy: copper layers pulled apart
3. Physical to Intelligence: from a part on the board to its exact lines in `hardware.json`
4. Routing Awakening: tracks revealed, or the track difference between two files
5. Placement Evolution: which parts moved between two files
6. Circuit DNA: a reproducible picture of the board
7. Circuit Universe: the assembled board with every part as a block
8. Routing Density: track length per square of the board
9. Via Journey: each via and the layers the file says it joins
10. AI Hardware Exhibition: a guided run through the scenes

**A landing board that comes apart.** Scroll and the sample board separates into layers and parts.
Scroll back and it goes together.

## What stays the same

- The passport format, every export, the command-line tool and all existing links
- Engineering mode is the plain viewer
- No dependency, no account, no upload. A board file never leaves the device

## What it does not do

- It does not simulate anything. No scene shows current, voltage, heat or timing
- It does not read the schematic or know what a part is for
- The reveal in Routing Awakening is not the order in which the board was routed
- Real Safari, iOS, Android and screen readers have not been checked yet

## Tested

39 unit tests and 258 browser checks pass on Chromium and on Playwright's WebKit build. Six open hardware
boards run through all ten scenes. Details and measured frame times are in [QA_REPORT.md](QA_REPORT.md).

## Before this can be released

- Manual check on Safari for macOS and iOS and on Chrome for Android
- A screen reader pass
- A decision on the two scenes that fall below 60 frames per second on the largest sample board
- Maintainer approval to merge into `main`, which is what publishes the site
