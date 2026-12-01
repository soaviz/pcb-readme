# QA report

Branch `feat/circuit-awakening-studio`. Recorded on 2026-11-30 (UTC) in a Linux build container. Every
figure below was measured there. Nothing is estimated, and nothing was measured on a phone or on Safari.

## Net trace and surface finish (`feat/net-trace`), 2026-12-01 UTC

Recorded on a Mac (macOS 26.6.2) with Playwright, headless. Every figure was measured; nothing is estimated.

| Check | Result |
| --- | --- |
| Unit tests (`npm test`) | 85 of 85 pass |
| Application suite (`test/e2e.py`), Chromium 159 | 159 of 159 pass (154 earlier checks unchanged, 5 new) |
| Application suite, Playwright WebKit 27.2 (build 2370) | 159 of 159 pass |
| Studio suite (`test/e2e_studio.py`), Chromium 159 and WebKit 27.2 | 137 of 137 pass on each |

WebKit note: Playwright 1.65.2 ships WebKit build 2388, which on this Mac cannot click anything, not even a
lone button on a blank page, so both suites stop at their first click on the unchanged code too. Build 2370
(Playwright 1.64.1) clicks normally and was used for every WebKit figure here.

### Net trace: two reports checked against the files

- pico-ice GND from U6, U3 pad 19: the F.Cu ground fill reaches into the end of the 0.2 x 0.875 mm pad
  (seven fill vertices lie inside the pad). Real copper; the trace tested only the pad centre.
- HackRF One GND, 92 pads, and 21 nets with one pad each: stacked pads of one footprint (exposed pad with
  plated holes, SMA ground pads with stitching holes, a mounting ring with holes inside) and track ends that
  stop micrometres short of a pad while the track copper overlaps it. Real copper; the trace did not join
  overlapping pads and tested only the centre of a track end.
- After the fix, every net of pico-ice (97) and HackRF One (379) reaches every pad from the first part on
  the net. Nothing reached before is lost. One earlier join was wrong and is gone: a track end 1.13 mm from
  the centre of the 1.7 mm round pad J2-21 (pico-ice) had been joined because the pad was tested as a square.

### Surface finish, one effect at a time

`test/frames_finish.py`. Milliseconds between animation frames: median / 90th percentile, and frames over
33 ms. Two runs per setting, 1440 x 1000. Viewer: focus a part and step to the next six times. Stack: drag
the layer stack round for two seconds. Headless Chromium runs at 60 Hz and headless WebKit here at about
30 Hz, so a cost smaller than one frame does not show; the figures compare settings, not devices.

| Engine | Board | Viewer, none | gloss | metal | depth | lamp | all four | Stack, none | pillars |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Chromium 159 | pico-ice (189 vias) | 16.7 / 16.7, 0 | 16.7 / 16.7, 0 | 16.7 / 16.7, 0 | 16.7 / 16.7, 0 | 16.7 / 16.7, 0 | 16.7 / 16.7, 0 | 16.7 / 16.7, 0 | 16.7 / 16.7, 0 |
| Chromium 159 | HackRF One (498 vias) | 16.7 / 16.7, 3 | 16.7 / 16.7, 1 | 16.7 / 16.7, 3 | 16.7 / 16.7, 1 | 16.7 / 16.7, 2 | 16.7 / 16.7, 1 | 16.7 / 16.7, 1 | see below |
| WebKit 27.2 | pico-ice | 33 / 34, 127 | 33 / 34, 136 | 33 / 34, 136 | 33 / 34, 140 | 33 / 34, 131 | 33 / 34, 132 | 33 / 38, 82 | 33 / 41, 103 |
| WebKit 27.2 | HackRF One | 33 / 34, 128 | 33 / 34, 140 | 33 / 34, 128 | 33 / 37, 167 | 33 / 34, 133 | 33 / 35, 143 | 37 / 46, 204 | see below |

Via barrels on HackRF One, turning the stack:

| Engine | No barrels | Every barrel always drawn | Barrels step aside while moving (shipped) |
| --- | --- | --- | --- |
| Chromium 159 | 16.7 / 16.7, 0 | 16.7 / 50, 158 | 16.7 / 16.7, 3 |
| WebKit 27.2 | 36 / 45, 195 | 42 / 59, 237 | 38 / 50, 218 |

- The cost of barrels is the number of 3D layers: a plain colour or a fixed angle changed nothing
  (Chromium p90 stayed at 50 ms); hiding them restored 16.7 ms. Above 250 vias they are taken out of the
  drawing while the stack turns, opens or changes spacing, and all of them return when it stops.
- At rest every via has its barrel. On pico-ice (189 vias) they stay while turning, at no measured cost.

## Roadmap build (`feat/roadmap-build`), 2026-12-01 UTC

This branch adds the FAQ, schematic reading, passport 0.2, Eagle files, agent queries, the GitHub Action,
the galaxy command, the pull-request gallery, the extended revision comparison and faster turning. The
sections further down describe the studio branch it was built on.

| Check | Result |
| --- | --- |
| Unit tests (`npm test`) | 75 of 75 pass |
| Application suite (`test/e2e.py`), Chromium 153 | 154 of 154 pass |
| Application suite, Playwright WebKit 26.6 | 154 of 154 pass |
| Studio suite (`test/e2e_studio.py`), Chromium 153 | 137 of 137 pass |
| Studio suite, Playwright WebKit 26.6 | 137 of 137 pass |
| Gallery list validator | Passes |
| GitHub Action, run twice in CI on the bundled board | Second run changes no file |
| MCP server driven by the official SDK client 1.32.2 | Connect, list tools, call, failing call, ping, close |

Assertions that changed on purpose: the passport version is now `0.2`, and the routing scene no longer says
"Zone fills are not compared", because they are.

### Turning a view, before and after

Median / 90th percentile milliseconds per frame while the view turns. Headless, 1440 × 1000, 60 frames.
16.7 ms is one frame at 60 Hz.

| Engine | Board | Anatomy before | Anatomy after | Universe before | Universe after |
| --- | --- | --- | --- | --- | --- |
| Chromium 153 | HackRF One (418 parts) | 34.8 / 63.4 | 16.4 / 22.2 | 57.8 / 79.8 | 21.9 / 28.5 |
| Chromium 153 | pico-ice (97 parts) | 18.5 / 29.2 | 16.7 / 17.9 | 24.3 / 33.4 | 16.7 / 21.1 |
| Chromium 153 | pico2-ice (120 parts, KiCad 9) | 28.1 / 35.3 | 16.7 / 19.1 | 22.8 / 33.0 | 16.7 / 18.7 |
| WebKit 26.6 | HackRF One | 146 / 283 | 91 / 213 | 213 / 293 | 105 / 162 |
| WebKit 26.6 | pico-ice | 59 / 102 | 30 / 74 | 83 / 132 | 48 / 105 |
| WebKit 26.6 | pico2-ice | 67 / 124 | 32 / 92 | 81 / 166 | 53 / 145 |

- In Chromium every case now holds 60 frames per second except Universe on HackRF One, at about 46.
- The WebKit build is about twice as fast as before and still far from 60. It renders without a graphics
  card in this container, so this is a lower bound and not a prediction for Safari.
- While a view turns, a picture of each plane is shown under the same transform, and Universe blocks are
  painted on a canvas. A screenshot taken while moving differs from one at rest by about the same amount as
  two screenshots at rest differ from each other (1.3 % against 1.2 % of pixels).

### Real files used on this branch

| Purpose | Files | Where recorded |
| --- | --- | --- |
| KiCad 9 and 10 boards | pico2-ice Rev2, small test boards | [KICAD_VERSIONS.md](KICAD_VERSIONS.md) |
| Schematics | Five projects in KiCad 6 and 7 formats | [PASSPORT_0.2.md](PASSPORT_0.2.md) |
| Eagle boards | Adafruit Feather M0, SparkFun Arduino Pro Mini | [EAGLE.md](EAGLE.md) |
| Galaxy | Seven boards in two formats | [GALAXY.md](GALAXY.md) |

### Not verified on this branch

- Everything in "Not verified" below still applies: real Safari, iOS, Android, screen readers, real devices
- The MCP server inside a desktop AI application
- The GitHub Action with `commit: 'true'`, on GitHub Enterprise Server, or on a self-hosted runner
- Eagle boards with inner layers or blind vias, Eagle 8 and 9, Fusion 360 exports
- A full KiCad 10 board, and large schematics in KiCad 8 to 10 formats
- The community gallery with a real entry: the list is empty

## Studio branch summary (`feat/circuit-awakening-studio`)

| Check | Result |
| --- | --- |
| Unit tests (`npm test`) | 39 of 39 pass |
| Application suite (`test/e2e.py`), Chromium 153 | 136 of 136 pass |
| Application suite, Playwright WebKit 26.6 | 136 of 136 pass |
| Studio suite (`test/e2e_studio.py`), Chromium 153 | 124 of 124 pass |
| Studio suite, Playwright WebKit 26.6 | 124 of 124 pass |
| Six gallery boards through all ten scenes | Pass on both engines |
| Console errors during those runs | None |
| Command-line output against 0.2.0 | Identical apart from the timestamp |

Playwright's WebKit build is not Safari. It shares the engine, not the application.

## What the suites cover

- **Parser and model.** Net names on tracks and vias, undeclared net numbers, duplicate references,
  KiCad 5 fixtures, via end layers, arcs.
- **Intelligence modules.** Entity ids, capabilities, limitation counts, evidence pointers against the
  real export, deterministic graph layout, track comparison of pico-ice Rev2 and Rev3 against an
  independent count of the raw text, component matching, density conservation, a reproducible Circuit DNA.
- **Studio.** Each scene mounts, states its limits, reacts to selection, exports what it offers, and is
  usable from the keyboard. Selection survives a scene change and a mode change. A scene that fails to
  load shows an error with a retry. Thirty extra scene switches leave one live scene, no running
  animation and a constant number of listeners.
- **Hostile input.** A fixture puts markup and script into the title, a layer name, references, values, a
  footprint name, an id and net names. All ten scenes and both viewer modes open it. Nothing executes and
  no element is injected.
- **Landing hero.** Progress follows scroll and returns to exactly 0, the slider and button give the same
  value, the actions stay on screen and clickable, the phone layout holds, and reduced motion gives a
  still board with a working toggle.
- **Layout.** No horizontal overflow at 360, 390, 768 and 1440 pixels. Scene list targets are at least
  44 pixels high.

Existing assertions were kept. Two landing-copy assertions in `test/e2e.py` changed because the copy was
changed on request.

## Measured performance

Viewport 1440 × 1000, headless. Board files were served from local copies of the upstream files so the
run does not depend on the network. One board was also loaded live from GitHub. Frame time is the median
and 90th percentile over 45 frames while the view turns. 16.7 ms is one frame at 60 Hz.

### Chromium 153

| Board | Graph nodes | Open (s) | Slowest scene mount (ms) | Constellation (ms) | Anatomy (ms) | Universe (ms) | Via Journey (ms) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| pico-ice | 194 | 0.71 | 237 | 16.7 / 16.8 | 20.8 / 31.4 | 19.6 / 26.7 | 16.7 / 16.8 |
| HackRF One | 816 | 1.45 | 951 | 16.6 / 17.0 | 34.1 / 57.0 | 51.9 / 65.6 | 16.7 / 18.6 |
| RP2040 Stamp | 97 | 0.66 | 184 | 16.7 / 16.8 | 16.6 / 17.4 | 16.7 / 18.3 | 16.7 / 16.9 |
| Corne keyboard | 336 | 1.13 | 342 | 16.7 / 16.8 | 18.0 / 28.5 | 16.9 / 25.1 | 16.7 / 16.9 |
| Helios | 126 | 0.72 | 196 | 16.7 / 16.8 | 16.9 / 22.6 | 16.6 / 18.7 | 16.7 / 17.6 |
| RGB OLED Pmod | 37 | 0.44 | 144 | 16.7 / 16.9 | 16.7 / 17.3 | 16.7 / 16.8 | 16.7 / 17.1 |

### Playwright WebKit 26.6

| Board | Open (s) | Slowest scene mount (ms) | Constellation (ms) | Anatomy (ms) | Universe (ms) | Via Journey (ms) |
| --- | --- | --- | --- | --- | --- | --- |
| pico-ice | 0.96 | 404 | 16 / 17 | 47 / 83 | 79 / 129 | 17 / 38 |
| HackRF One | 1.61 | 1042 | 16 / 17 | 120 / 212 | 157 / 206 | 19 / 32 |
| RP2040 Stamp | 0.74 | 262 | 16 / 17 | 28 / 34 | 42 / 54 | 20 / 43 |
| Corne keyboard | 1.42 | 442 | 16 / 17 | 40 / 83 | 40 / 51 | 18 / 37 |
| Helios | 0.76 | 267 | 16 / 17 | 24 / 28 | 42 / 49 | 19 / 37 |
| RGB OLED Pmod | 0.61 | 275 | 16 / 17 | 18 / 30 | 23 / 36 | 17 / 29 |

### Reading the figures

- The two canvas scenes, Constellation and Via Journey, hold 60 frames per second on every board in
  Chromium.
- Anatomy and Universe turn large SVG planes. In Chromium they hold or nearly hold 60 frames per second
  on five boards and drop to about 20 to 30 on HackRF One. In the WebKit build they are slower on every
  board and reach about 6 to 8 frames per second on HackRF One. The 60 frames per second target is not
  met for these two scenes.
- The WebKit build runs without a graphics card in this container, so its figures are a lower bound, not
  a prediction for Safari on a Mac or an iPhone.
- While a view turns, zone fills and silkscreen are hidden and drawn again when it stops. That is the
  optimisation already applied.

## Security and data review

- Every `innerHTML` sink receives markup built by this project. Strings from a board file reach markup
  only through escaping functions, and everything else is written with `textContent`. Layer names were
  found unescaped in generated markup during this review and fixed.
- The studio adds no network request. `fetch` is used for the bundled sample, the hero data and the
  GitHub loading that existed before.
- No upload, analytics, login or database. The only stored value is the existing mode preference in
  `localStorage`.
- No secrets and no private material in the branch.
- Licences: no runtime dependency. Archivo is under the SIL Open Font License. The bundled board is
  pico-ice, MIT. Test fixtures were written for this project. The other gallery boards are fetched from
  their own repositories and are not redistributed.

## Not verified

- Safari on macOS and iOS, Chrome on Android, Firefox
- Screen readers: VoiceOver, NVDA, TalkBack
- Frame rates on real devices
- KiCad 10 board files with tracks and nets (KiCad 9 is covered on the roadmap branch, above)
- Boards above 418 components, and graphs above 3,000 nodes
- Colour contrast measured with a tool on every state

## Known issues

- Chrome drops a download when more than ten start within about a second from one page. The browser suite
  used to click that fast and lost the eleventh download in roughly one run in six. The page was doing
  the right thing, so the suite now waits 300 ms before each download. A person cannot trigger this by
  hand.
- The landing board could stop a fraction short of assembled after a smooth scroll back. Found by the
  reset check, fixed, and covered by a new check.
- Leaving the exhibition before its fullscreen request resolved left a hidden element in fullscreen, and
  the page could not be clicked. Found by CI on a newer Chromium (159), reproduced locally by delaying the
  request, fixed in the exhibition and in the studio's guided run, and covered by two new checks.
- A track that is re-drawn in different pieces counts as removed and added. The scene says so.

## Run it

```bash
npm test
npm start                                   # http://localhost:8080
python3 test/e2e.py http://localhost:8080/
python3 test/e2e_studio.py http://localhost:8080/
BROWSER=webkit python3 test/e2e_studio.py http://localhost:8080/
```
