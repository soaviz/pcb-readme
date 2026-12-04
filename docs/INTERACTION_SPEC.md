# Interaction specification

What each interaction does, what triggers it, how to leave it, and what it does under reduced motion.
Status is given per feature. "Tested" means covered by `test/e2e.py` on Chromium and Playwright WebKit.

## Feature status

| Priority | Feature | Status |
|---|---|---|
| P0 | Cinematic landing page | Built, tested |
| P0 | Circuit Awakening animation | Built, tested |
| P0 | Component Focus | Built, tested |
| P0 | Digital hardware museum (the six gallery boards) | Built, tested |
| P0 | Hardware Identity Card | Built, tested |
| P1 | Net Pulse | Built, tested |
| P1 | Layer stack (exploded layers) | Built, tested |
| P1 | Exhibition Mode | Built, tested |
| P2 | Hardware Galaxy relationship graph across boards | Not built. The studio's Hardware Constellation is a graph inside one board. |
| P2 | Advanced revision visualisation | Built and tested in the studio (Routing Awakening, Placement Evolution). The A/B comparison table is unchanged. See [STUDIO.md](STUDIO.md). |

## Landing page

- The headline "Hardware, decoded.", the subheading and four actions (Upload KiCad PCB, Explore a board,
  View on GitHub, Paste GitHub URL) are in the HTML and usable before any script or drawing loads.
- The hero data is fetched afterwards (`assets/hero/pico-ice.hero.json`, 215 kB) and the board draws
  itself in: outline, copper from the back layer to the front, then pads, then silkscreen. About 4 s.
- Scrolling takes the board apart and scrolling back assembles it. A slider, a toggle and a reset do the
  same. The wheel is not captured and the actions are never covered. Rules and limits:
  [STUDIO.md, Landing hero](STUDIO.md#landing-hero).
- A file dropped anywhere on the page opens at once, during the animation or after it.
- Reduced motion: the assembled board is shown still, and the toggle switches between the two end states.

## Modes

| Mode | What changes |
|---|---|
| Immersive (default) | Wide stage, awakening on open, Component Focus, Net Pulse, layer stack. The facts panel flows below the stage. |
| Engineering | The viewer as it was in 0.2.0: sticky viewer beside the panel, pan, zoom, layers, hover lookup. No awakening, no camera moves, no overlays. |
| Exhibition | Fullscreen presentation. Opens on top of the current mode and returns to it. |

The choice between Immersive and Engineering is remembered in `localStorage` (`pcb-readme:mode`) and can
be set with `?mode=immersive` or `?mode=engineering`. Nothing else is stored.

## Circuit Awakening

- Trigger: a board opens in Immersive mode, or the person switches to Immersive mode.
- Sequence: outline, each copper layer in stack order from the far side to the near side, pads and vias,
  silkscreen. The readout names each step with its real count, for example "In2.Cu, 273 track segments".
- Duration: about 3 s for a four-layer board.
- It never blocks. Every control is live from the first frame. A pointer press, a wheel event or a view
  key on the stage ends the sequence at once and shows the finished drawing.
- The camera does not move during the awakening, so Fit and saved links behave as before.
- Boards with more than 9,000 track pieces, and devices on the `low` tier, fade the copper in instead of
  drawing it. Reduced motion skips the sequence.
- Afterwards no animation attribute is left on the drawing, so exports are unaffected.

## Component Focus

- Trigger: click or tap a part, click a BOM row, or press `.` / `]` (next) and `,` / `[` (previous) on the
  board view.
- Result: the camera flies to the part (850 ms), everything else is dimmed, and a card shows reference,
  side, value, footprint, pad count, net count and the nets on its pads.
- The card also says what is not known: the function of a part is not in a board file.
- Leave: Escape on the board view, the Release button, or a click on empty board. The camera returns home.
- Panning or zooming by hand during a camera move cancels the move and hands over control.
- Reduced motion: the view cuts to the part without a flight.

## Net Pulse

- Trigger: choose a net chip in the focus card. Choose it again to turn it off.
- Result: every track segment, via and pad that the file assigns to that net is lit. Light starts at the
  focused part's pads and runs along the drawn tracks at one presentation speed, 30 mm of track per second,
  the same on every board. Each stretch of track is drawn from the end the light enters, at the moment it
  gets there; pads and vias light when it arrives. The card states the counts.
- The distances come from `src/intelligence/net-trace.js`: tracks joined where their copper overlaps
  (track ends, pads, vias, pads stacked on each other), vias across the layers they span, filled zones
  wherever their filled outline touches. Inside a zone there is no track, so the light spreads in a straight
  line from where it entered.
- This shows connectivity as drawn in the file. It is not an electrical simulation. There is no direction,
  no current, no voltage and no timing in it. The card says so, and while the net is lit the stage reads
  "Connectivity, not current direction or magnitude" (Korean: "연결 표시입니다. 전류의 방향이나 크기가
  아닙니다"). The speed is a presentation choice and says nothing about signals.
- Copper of the net that the drawn copper does not join to the focused part stays dim, and the card says
  how many pads that is. Nothing is joined that the geometry does not join.
- A net without tracks (or a file whose tracks carry no net names) falls back to the earlier reveal:
  pieces appear in steps away from the part, in about one second.
- `low` tier: each stretch fades in when the light reaches it, zones fade in when it enters them.
  Reduced motion: the whole lit net appears at once.

## Layer stack

- Trigger: "Pull layers apart" in Immersive mode. The same button closes it.
- Result: one plane per copper layer, in the order the file lists them, with pads, vias and silkscreen on
  the outer planes. A legend gives each layer's type, track segment count, track length and filled zones.
- Controls: drag to turn, arrow keys to turn, `0` to reset, a Separation slider, legend buttons to
  isolate one layer.
- The spacing is exaggerated for reading. The note beside the stack says so and gives the board thickness
  from the file when there is one.
- Built with CSS 3D transforms on SVG. It does not use WebGL.

## Exhibition Mode

- Trigger: the Exhibition button. The browser is asked for fullscreen; where that is refused (for example
  Safari on iPhone) the exhibition fills the window instead.
- Sequence of nine captions, each a value from the file: title and source, outline size, copper layers
  with their track lengths, component counts, the three parts with the most pads, nets and vias, and
  provenance with the start of the file hash. Then it loops.
- Camera: 1.6 s moves between stops and a slow push-in while a caption is held (decoration).
- Controls: Pause / Play, Previous, Next, Restart, Sound, Exit.
- Keys: Space or `k` play and pause, left and right arrows step, `r` restart, `m` sound, Escape exit.
  Tab stays inside the controls. Focus returns to the mode switch on exit.
- Sound is off by default. It is generated in the browser (three quiet oscillators), starts only from the
  Sound button, is suspended while the tab is hidden, and stops on exit and when turned off.
- Reduced motion: the exhibition opens paused and steps by hand, with cuts instead of camera moves.

## Hardware Identity Card

- Always present in the facts panel. Fields: title, size, copper layers, components, nets, vias, track
  length, source repository, licence as stated, the date it was read, and the SHA-256 of the file.
- The bar strip encodes the 256 bits of that hash, most significant bit first.
- Downloads: PNG at 2024 x 1276 and SVG.

## Keyboard summary

| Where | Keys |
|---|---|
| Board view | Arrows pan, `+` `-` zoom, `0` fit, `.` `,` step through components, Escape release |
| Layer stack | Arrows turn, `0` reset |
| Exhibition | Space, arrows, `r`, `m`, Escape |

All controls are native buttons, inputs and links, reachable with Tab, with a visible focus outline.

## Not verified

- Real Safari on macOS and iOS, and Android Chrome. The browser suite runs on Chromium and on Playwright's
  WebKit build, which is not Safari.
- Screen reader behaviour has been designed for (labels, pressed states, live regions) but not tested with
  VoiceOver, NVDA or TalkBack.
- Frame rate on low-powered phones has not been measured on real devices.
