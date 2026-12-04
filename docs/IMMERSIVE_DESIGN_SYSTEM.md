# Immersive design system: Circuit Awakening

*Every circuit has a story. Reveal yours.*

This document fixes the visual language of the immersive layer. It applies to the landing page, the three
experience modes and the files they export. The engineering viewer keeps its own drawing rules (see
`svgCss()` in `src/core.js`); this system styles what is around and on top of it.

## Principles

1. **The board is the image.** Every large visual is real PCB geometry, drawn by the same renderer that
   produces `board.svg`. There are no stock circuits, no fake holograms, no decorative traces.
2. **One bold thing per screen.** On the landing page it is the board waking up. On the board page it is
   the board. Everything around it stays quiet.
3. **Data and decoration are kept apart.** If a shape or number looks like engineering information, it is
   read from the file. Motion that is only decoration (the turn of the hero board, the slow push-in of the exhibition camera,
   the spacing of the layer stack) is named as such where it appears.
4. **Nothing is inferred.** No voltage, current direction, signal timing, electrical behaviour or component
   function is shown or implied anywhere.
5. **Motion answers the person or marks one moment.** The awakening is the single orchestrated sequence.
   Other motion follows an action: choosing a part, choosing a net, pulling the layers apart.

## Colour tokens

| Token | Hex | Use |
|---|---|---|
| Void | `#050a08` | Page background, exhibition background |
| Panel | `#111815` | Tiles, inputs, the identity card |
| Solder Green | `#0e4a36` | Solder mask in the board drawing |
| Signal Green | `#23936a` | Front copper, small labels in the exhibition, focus rings on hover |
| Copper Gold | `#e2bd62` | Pads, primary action, key figures, the active state |
| Paper | `#eef3ee` | Text, silkscreen |

Supporting values, all derived from the six: line `#1c2722`, soft text `#c9d6cd`, muted text `#93a59b`,
net highlight `#ffe9a8` (Copper Gold lightened so a lit net reads above the pads).

Computed WCAG contrast on Void: Paper 17.7:1, soft text 13.3:1, muted text 7.7:1, Copper Gold 11.1:1,
Signal Green 5.2:1. Text on the Copper Gold button: 10.2:1. Signal Green is used for text only at 16 px and above.

Avoided on purpose: gradient washes as decoration, glass panels, drop shadows under cards, glow effects.
The only gradients are a veil that keeps the headline readable over the hero board and one faint light
above each museum exhibit.

## Typography

One family, **Archivo** (SIL Open Font License 1.1, bundled in `assets/fonts/`, 90 kB, Latin). Its width
axis carries the hierarchy, the way trace width carries meaning on a board:

| Role | Width | Weight | Size |
|---|---|---|---|
| Titles: hero headline, section titles, exhibition captions, focused reference | 125 % (expanded) | 300 to 400 | `clamp(2.5rem, 7.4vw, 6.4rem)` for the headline |
| Reading text, buttons | 100 % | 400 to 650 | 1 rem, line height 1.55 |
| Data labels, counts, the readout, captions | 82 % (condensed) | 500 | 0.8 to 0.9 rem, tabular numerals |

Labels are sentence case. Capitals and letter-spacing are not used for labels. A monospace face appears
only for things that are literally code or identifiers: file names, URLs, net names, layer names, the
SHA-256.

Hangul falls back to the system face (Apple SD Gothic Neo, Malgun Gothic). The Korean headline uses a
smaller size and a taller line height, set in `:lang(ko)`.

## Layout

- The hero is full height and left aligned. The board stands on the right, tilted 17 degrees, and runs off
  the top and bottom of the screen. Scrolling turns it to an angled view and takes it apart. Text never sits on unveiled copper.
- Sections are left aligned to one 1280 px column. The immersive board view widens to 1680 px so the stage
  can use the screen.
- Corners are 4 px on controls and 2 px on the stage. Exhibits in the museum have no box at all: a hairline
  above, the board on the left, a wall label on the right.
- A dotted grid at 20 to 28 px is the only background texture. It is the grid of a layout editor.

## Motion

| Token | Value | Use |
|---|---|---|
| Draw | 950 to 1500 ms, `cubic-bezier(.5, 0, .2, 1)` | Copper being drawn |
| Fade | 350 to 700 ms | Pads, silkscreen, overlays, captions |
| Camera | 700 to 900 ms in the viewer, 1600 ms in the exhibition, ease in-out | Moving the viewBox |
| Net Pulse speed | 30 mm of drawn track per second, linear | Light running along a net's tracks |
| Reveal step | 4 to 40 ms per step, about 1 s in total | Net Pulse on a net without tracks |

Three tiers, chosen by `PerformanceManager`: `full`, `low` (short fades, no per-track drawing, no idle
motion) and `off` (reduced motion: end states only). All animation pauses while the tab is hidden.

## Surface finish

Five effects in `viz/finish.js`, Immersive mode only. None carries data and none states what a board file does not:
the file does not say whether pads are gold or tin, so pads keep the drawing's pad colour with a sheen on it.

| Effect | What it is | Frame time (docs/QA_REPORT.md) |
|---|---|---|
| `gloss` | A soft diagonal sheen on the solder mask, over the near copper and under the bare pads | No change measured |
| `metal` | A light-to-dark gradient in each pad's own colour | No change measured |
| `depth` | Via ring bright at its inner rim, drill hole dark at the centre | WebKit, HackRF One: p90 34 to 37 ms |
| `lamp` | A soft pool of light on the focused part | No change measured |
| `pillars` | A plated barrel per via between the planes it joins in the layer stack | Above 250 vias the barrels step aside while the stack moves and all return when it stops |

`?finish=none` turns all off; `?finish=gloss,lamp` keeps a subset.

## Components

- **Mode switch**: three buttons with `aria-pressed`. Immersive, Engineering, Exhibition.
- **Readout**: one condensed line at the bottom left of the stage. During the awakening it names what is
  appearing with its real count.
- **Focus card**: 2 px Copper Gold rule on the left, reference in the expanded width, facts as a
  definition list, nets as monospace chips.
- **Layer stack**: planes in a CSS 3D stack, legend beside it in reading order.
- **Identity card**: ID-1 card proportions (1012 x 638). The bar strip is the SHA-256 of the file.
- **Exhibition caption**: small label, expanded title, one sentence.

## Writing

Plain verbs, sentence case, no selling. A control says what it does: "Pull layers apart", "Release",
"Open exhibit". Every claim about a board carries its unit or its count. Where the tool cannot know
something, it says so in one sentence: "What this part does is not written in a board file, so it is not
shown."
