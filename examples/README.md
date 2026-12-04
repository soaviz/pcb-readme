# Example boards

The files in `pico-ice/` are unmodified copies from
[tinyvision-ai-inc/pico-ice](https://github.com/tinyvision-ai-inc/pico-ice)
(`Board/Rev3/pico-ice.kicad_pcb` and `Board/Rev2/pico-ice.kicad_pcb`, commit `00e1336`),
copyright (c) 2023 tinyVision.ai, used under the MIT licence in `pico-ice/LICENSE`.

They are bundled so the demo and the tests work offline. The other boards in the
web app's gallery are not stored here: they are fetched from their own GitHub
repositories when you open them, and each keeps its own licence.

## Comparing the two revisions

```bash
pcb-readme compare examples/pico-ice/pico-ice.kicad_pcb examples/pico-ice/pico-ice-rev2.kicad_pcb -o review
```

The unedited output is in [`docs/example/review/`](../docs/example/review): `comparison.json`,
`COMPARISON.md` and `overlay-A-B.svg`. See [docs/HARDWARE_REVIEW.md](../docs/HARDWARE_REVIEW.md).
