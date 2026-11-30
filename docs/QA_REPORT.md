# QA report: studio and landing hero

Branch `feat/circuit-awakening-studio`. Recorded on 2026-11-30 (UTC) in a Linux build container. Every
figure below was measured there. Nothing is estimated, and nothing was measured on a phone or on Safari.

## Summary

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
- KiCad 9 and newer board files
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
