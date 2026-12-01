# Visualisation architecture

The immersive layer lives in `viz/`. It sits on top of the existing application and can be removed without
touching the parser, the passport or the exports.

```
src/core.js, src/passport.js      parser, model, SVG renderer, passport      (no DOM, no dependency)
        │
app.js                            the application: loading, viewer, panel, exports
        │  createScene(api)
viz/SceneController.js            the only object app.js talks to
   ├─ viz/PerformanceManager.js   motion tier: full, low, off; tab visibility
   ├─ viz/MotionEngine.js         one requestAnimationFrame loop: tween, loop, wait
   ├─ viz/CameraDirector.js       moves an SVG viewBox
   ├─ viz/InteractionManager.js   pointer and keyboard wiring
   ├─ viz/GeometryAdapter.js      board model to shapes: boxes, nets, layer planes   (no DOM)
   ├─ viz/identity-card.js        identity card SVG                                   (no DOM)
   ├─ viz/finish.js               surface finish: mask sheen, pad metal, via depth, part light, via barrels
   ├─ viz/hero.js                 landing hero
   └─ loaded on first use
        ├─ viz/net-pulse.js
        ├─ viz/exploded.js
        └─ viz/exhibition.js
viz/immersive.css                 all styling of the layer
```

## Modules

| Module | Responsibility | Depends on |
|---|---|---|
| `SceneController` | Owns mode, the awakening, focus, the hooks `onBoard`, `onMount`, `onPick`, `onLeave`, `onLang`. Lazy-loads the three optional modules. | all below |
| `GeometryAdapter` | Pure functions: `components`, `componentBox`, `padPosition`, `netMembers`, `netWave`, `layerPlanes`, `tourStops`, `frameBox`. | nothing |
| `MotionEngine` | `tween`, `loop`, `wait`. Stops its frame loop when the tab is hidden. Under reduced motion a tween jumps to its end state. | `PerformanceManager` |
| `CameraDirector` | `flyTo`, `home`, `drift`, `cancel` on any `[x, y, w, h]` view. Used by the viewer and, with its own view, by the exhibition. | `MotionEngine` |
| `InteractionManager` | Adds listeners to the stage and the mode switch. Does not replace the viewer's own handlers. | nothing |
| `finish` | Adds gradients and a mask sheen to each freshly mounted drawing, and via barrels to the layer stack. Decoration only; CSS applies it in Immersive mode only. `?finish=none` or a list (`gloss,metal,depth,lamp,pillars`) chooses effects. | nothing |
| `PerformanceManager` | Tier from `prefers-reduced-motion`, `deviceMemory`, `hardwareConcurrency`, `saveData`. `?motion=off|low|full` overrides. Writes `data-motion` and `data-hidden` on `<html>` for CSS. | nothing |

## Integration points in the existing code

The audit found five places where the layer could attach without changing behaviour:

| Where in `app.js` | Hook |
|---|---|
| `show()` after the board is mounted | `scene.onBoard()` starts the awakening and refreshes the identity card |
| `mount()` after every re-render (side, theme, A/B) | `scene.onMount()` re-attaches overlays |
| pointer-up on the stage, after the existing highlight | `scene.onPick(ref)` |
| `applyLang()` | `scene.onLang()` |
| the Back button | `scene.onLeave()` |

The scene reads and writes the view through `api.view.get / set / home`, which are the viewer's own
`state.vb` and `applyView()`. The camera is therefore the same viewBox that pan and zoom use.

One change was made to the parser, and it only adds data: each track segment, arc and via now carries the
name of its net (`net`). Output of the CLI and of every export is byte-identical to `main` apart from the
timestamp.

## Rendering choices

- **CSS and SVG only.** Three.js and GSAP were considered and not introduced. The awakening is CSS
  animation on the viewer's own SVG paths (`pathLength="1"` with `stroke-dashoffset`), the camera is a
  viewBox tween, and the layer stack is CSS 3D transforms on per-layer SVGs. None of this needs WebGL, so
  there is no WebGL fallback to maintain. The page gains no runtime dependency.
- **The SVG viewer is the base, not the fallback.** Overlays are appended as one `<g class="viz">` inside
  the viewer's SVG, under the hit targets and in board millimetres. Removing that group restores the plain
  viewer.
- **Lazy loading.** `net-pulse.js`, `exploded.js` and `exhibition.js` are fetched with `import()` the first
  time they are used.
- **The hero is generated, not drawn by hand.** `scripts/build-hero.js` renders the bundled board with
  `renderSVG` and writes the static drawing and the per-layer data for the exploded view. A unit test
  fails if either file differs from that output.
- **The studio builds on this layer.** Its model, scenes and angled renderer are described in
  [STUDIO.md](STUDIO.md).

## Data rules

| Visual | Source in the model |
|---|---|
| Component position and box | footprint `at` and pad geometry |
| Net membership | `net` of pads, segments, arcs, vias |
| Net Pulse timing | distance along drawn tracks from the focused part's pads (`src/intelligence/net-trace.js`), divided by a fixed presentation speed of 30 mm/s; straight-line spread inside filled zones. A net without tracks uses a breadth-first walk over shared track end points |
| Layer planes and totals | `layers` table and per-layer track tallies |
| Exhibition stops | components sorted by pad count |
| Identity card bars | SHA-256 of the file text |

Decoration that carries no data: the hero's lift heights and view angle, the exhibition push-in, the tilt and spacing of the layer
stack, fades, and the surface finish (mask sheen, metal sheen on pads in the drawing's own pad colour, via depth, the light on a
focused part). Via barrels in the layer stack join the planes each via's `layers` names.

## Performance

- Per-track drawing is limited to boards up to 9,000 track pieces on the `full` tier.
- The identity card is shown as an image built from an SVG blob, so the second copy of the board is not
  live DOM.
- The layer stack reuses the nodes of the mounted SVG, one copy per layer, and is torn down on close.
- Animations pause when the tab is hidden (`MotionEngine` stops its loop; CSS animations are paused through
  `html[data-hidden]`).

Measured in headless Chrome on the development machine, not on phones: parse of the 2.3 MB sample about
100 ms; the browser suites (136 application checks and 124 studio checks) pass on Chromium and Playwright WebKit.

## Tests

- `test/viz.test.js`: geometry, net membership, layer planes, camera framing, identity card content and
  hash bars, the hero file, motion tiers.
- `test/e2e.py` section E: landing actions, upload during the entrance animation, awakening, focus,
  keyboard, Net Pulse counts, layer stack, exhibition controls, sound off by default, identity card
  downloads, mode memory, reduced motion, phone layout.

## Not built

Hardware Galaxy (a relationship graph across boards) and advanced revision visualisation. If they are
built, they belong in new lazy modules beside `exhibition.js`, fed by `GeometryAdapter`.
