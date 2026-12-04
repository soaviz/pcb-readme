# Studio: ten scenes over one board

Branch `feat/circuit-awakening-studio`. Not on the production site.

The studio is a fourth mode on the board page, next to Immersive, Engineering and Exhibition. It shows
one loaded board in ten ways. All ten read the same model, share one selection and one inspector, and
state what they can and cannot know. Open it with the Studio button or with
`?sample=pico-ice&mode=studio&scene=anatomy`.

It adds no runtime dependency, no network call, no login and no storage. A board file never leaves the
device.

![Circuit Universe: the assembled board with one part in focus](media/studio/s07-universe.png)

## Contents

- [Structure](#structure)
- [Data contract](#data-contract)
- [The ten scenes](#the-ten-scenes)
- [Landing hero](#landing-hero)
- [Limits](#limits)

## Structure

```
board file ──▶ src/core.js ──▶ board model ──▶ src/intelligence/board-adapter.js ──▶ studio model
                                   │                                                    │
                                   └──▶ src/passport.js ──▶ hardware.json ──▶ evidence map
                                                                                        │
studio/bootstrap.js ── scene list, selection store, inspector, tour ◀───────────────────┘
        │
        └── studio/engine/scene-controller.js ── import() one scene at a time
                    └── studio/scenes/*.js ── mount(root, ctx, signal) → { resize, pause, resume, dispose }
```

| Path | Role |
| --- | --- |
| `src/intelligence/board-adapter.js` | Entity ids, capabilities, limitations, provenance, evidence pointers. No DOM |
| `src/intelligence/topology.js` | Component and net graph, neighbourhoods, seeded force layout |
| `src/intelligence/revision-diff.js` | Track comparison of two files, arc geometry, component matching |
| `src/intelligence/density.js` | Track length per grid cell |
| `src/intelligence/fingerprint.js` | Circuit DNA picture and its metadata |
| `studio/bootstrap.js` | Workspace shell and the context handed to scenes |
| `studio/state/selection-store.js` | One selected entity for all scenes |
| `studio/engine/scene-controller.js` | Loads, mounts and disposes scenes |
| `studio/engine/tour.js` | Guided run through the scenes (AI Hardware Exhibition) |
| `studio/renderers/axo.js` | Angled views drawn as SVG affine transforms |
| `studio/ui/inspector.js` | The shared inspector |
| `studio/scenes/` | One module per scene |
| `studio/workers/graph.worker.js` | Graph layout off the main thread |

**One live scene.** The controller gives each mount a generation number and an `AbortSignal`. A scene that
finishes loading after the person has moved on is thrown away. `dispose` runs once, removes listeners,
stops animation and frees the canvas. `pcbStudioDiagnostics()` in the console reports mounted and
disposed counts, store listeners and running animations. The browser tests read it after thirty scene
switches.

**No WebGL.** An orthographic view of a flat plane is an affine map, so each copper layer is one SVG
group with a `matrix(...)` transform. Anatomy, Universe, Via Journey and the landing hero use this. The
drawings stay vector, and there is no WebGL fallback to maintain.

**A scene that fails stays contained.** The stage shows the error, a retry button and a way back to the
Engineering viewer. The other scenes keep working.

## Data contract

### Entity ids

Ids are scoped to one loaded board. They are not stable across files.

| Kind | Id | Source |
| --- | --- | --- |
| Component | `component:<index>` | Position of the footprint in the file |
| Net | `net:<name>` | Net name as written |
| Via | `via:<index>` | Position of the via in the file |
| Layer | `layer:<name>` | Layer name as written |

Two components can carry the same reference, so the index is the key and the reference is a label.
Matching parts between two revisions is a separate step with its own rules (see Placement Evolution).

### Provenance

Every value the inspector shows carries one of these labels.

| Label | Meaning |
| --- | --- |
| Read from the file | The value is written in the board file |
| Computed | Calculated from file values. The method is stated next to it |
| Not in the file | A board file does not hold this. The value is shown as unknown |
| Illustrative | Drawn for reading: spacing between layers, block heights, the order of a reveal |

### Capabilities and limitations

The model states what this particular file supports. Scenes read these flags and say so when a view is
partial.

| Capability | True when |
| --- | --- |
| `netMembership` | Pads name their nets |
| `trackNets` | Tracks name their nets |
| `viaSpans` / `someViaSpans` | Every via, or at least one, names both end layers |
| `sourceIds` | Footprints carry a uuid or timestamp |
| `outline` | The file has an Edge.Cuts outline |
| `revision` | A second board is loaded for comparison |

Limitation codes with counts: `no-pad-nets`, `no-track-nets`, `via-span-unknown`,
`unresolved-net-tokens`, `duplicate-references`, `outline-approximated`. A net number that the file never
declares is kept as unresolved. It is not given a name.

### Evidence

`stringifyWithPointers` writes `hardware.json` with the same text as `JSON.stringify(value, null, 2)` and
records the line range of every JSON Pointer. `mapEvidence` links each entity to its record with a status
of `exact`, `ambiguous`, `aggregate` or `none`. Physical to Intelligence uses this to highlight the real
lines of the real export.

### Scene module

```js
export async function mount(root, ctx, signal) {
  // ctx: model, board, store, st (text), perf, motion, controls, status, other, passport, evidence, ...
  return { resize() {}, pause() {}, resume() {}, dispose() {} };
}
```

## The ten scenes

| # | Scene | Shows | States plainly |
| --- | --- | --- | --- |
| 01 | Hardware Constellation | Components and nets as one graph. Search, hop limit, hide large nets, list view, SVG and PNG export | The layout is abstract. A line means a pad of the part is on that net, not that copper is routed |
| 02 | Circuit Anatomy | Copper layers pulled apart and turned. Layer switches, three views, export | Spacing is not the board thickness. Component bodies are not drawn, because the file has no 3D models |
| 03 | Physical to Intelligence | The board, the context record and the exact lines of `hardware.json`, `HARDWARE.md` and `AGENTS.md` | Each line is the real export. A match is exact, ambiguous or aggregate, and says which |
| 04 | Routing Awakening | Tracks revealed in order, or the difference between two files: pieces added and removed, copper that was only cut at other points, and zone fills per layer | The reveal is not recorded routing history. Re-cut detection covers straight pieces, not arcs. A different fill outline next to a change is expected |
| 05 | Placement Evolution | Parts that sit somewhere else in a second file, with distance, rotation and side | The straight path is drawn for reading. A move is not evidence of improvement |
| 06 | Circuit DNA | A reproducible picture from the file hash and counts, in three sizes, with JSON metadata | Not a security identifier, not a measurement. The same file and settings give the same picture |
| 07 | Circuit Universe | The assembled board with footprint blocks. Focus any part, step through parts | Blocks mark real footprint extents. Heights are not in the file |
| 08 | Routing Density | Track centre-line length per grid cell, per layer, with CSV and PNG export | Units are mm per mm². Not a thermal, current, voltage or EMC map |
| 09 | Via Journey | One via at a time and the layers the file says it joins, with a table | A span is drawn only when the file names both end layers. Otherwise it reads "Unknown span" |
| 10 | AI Hardware Exhibition | A guided run through the scenes this board supports, with play, step, speed and optional sound | Chapters the board cannot support are skipped, with the reason. Sound is off until turned on |

Density is checked against itself: the sum of all cells is compared with the track length measured on the
segments and arcs, and the difference is printed under the map.

Comparison scenes need a second file. The studio offers the bundled pico-ice Rev2 or any local
`.kicad_pcb`. Parts are paired only on evidence: the same id in both files, or a reference that
is unique in both files with the same footprint name. Anything else is listed and can be paired by hand.

## Landing hero

![The landing board taken apart by scrolling](media/studio/hero-explode.gif)

The landing board comes apart as the page scrolls and goes back together on the way up.

- The hero section is taller than the screen and its content is pinned. Progress from 0 to 1 is the
  scroll position inside that section. The wheel is never captured, so the page scrolls as usual and the
  actions stay clickable.
- Three controls give the same result without scrolling: a take apart / assemble button, a reset
  button and a slider. On a phone the slider and touch scrolling both work.
- The lift is a rule, not a random spread. Copper layers separate in file order. Each part rises by
  `min(16, 0.8 + 2.2 × √pads)` millimetres on the drawing, so parts with more pads rise further.
  References that start with `J` also move outward. Thin lines join each part to where it sits.
- The block height of a part is not in a board file. The labels on the page say what each movement is
  based on.
- The data is generated from the bundled board by `scripts/build-hero.js` into
  `assets/hero/pico-ice.hero.json` (215 kB), fetched after the page is usable. A unit test fails if the
  file is stale. If it cannot be loaded, the static drawing is shown.
- Reduced motion: the board is still and assembled, the section has normal height, and the button
  switches between the two end states at once.

Differences from the proposal that asked for this hero, and why:

| Proposal | Built | Reason |
| --- | --- | --- |
| Three.js | SVG affine transforms | No dependency to ship, vector at any size, no WebGL fallback needed |
| Wheel drives the explode | Page scroll drives it inside a pinned section | Actions are never blocked, and touch works without extra code |
| "Signals" label | "Lines mark where each part sits" | The lines are leaders. Calling them signals would imply electrical behaviour |
| Connectors identified by type | Reference prefix `J` only | The file does not state a part's function |

## Limits

- The studio has been run on six boards (37 to 418 components) in headless Chromium and Playwright's
  WebKit build. Real Safari, iOS, Android and screen readers have not been checked. See
  [QA_REPORT.md](QA_REPORT.md).
- After the change on `feat/roadmap-build`, Anatomy holds 60 frames per second on the largest sample board in
  headless Chromium and Universe reaches about 46. The WebKit build is still well below. Figures are in the QA
  report.
- The graph layout is O(n²) per step. Above 3,000 nodes the scene uses a two-circle layout and says so.
  No real board of that size has been tried.
- Via type is the token written in the file. Blind and buried are not inferred.
- Zone fills are compared between revisions by outline and area. They are not counted in routing density.
- While a view turns, planes are shown as pictures of themselves and may look soft when zoomed in. The vector drawing returns when the view rests.
- Eagle boards have no copper pours and no ids in this tool, so zone comparison and id-based part matching do not apply to them.
- Nothing here simulates a circuit. There is no current, voltage, heat or timing in any scene.
