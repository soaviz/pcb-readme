# Contributing

Thanks for looking. Bug reports with a link to a board file are the most useful contribution right now.

## Report a board that renders or counts wrong

Open an issue with:

1. A link to the `.kicad_pcb` file, or the file attached. Say which licence it is under.
2. The KiCad version that wrote it.
3. What is wrong: a screenshot next to KiCad's own view, or the number you expected.

## Three rules for code

1. **Extracted, never inferred.** A value in `hardware.json` must come from the board file or from something the user typed. If the file does not record a fact, the passport says so. Pull requests that guess (a voltage from a net name, a part number from a value) will be declined.
2. **No dependencies.** `src/` runs in the browser and in Node with nothing installed. Keep it that way.
3. **A test for every fact.** A new field in the passport needs a test that checks it against the sample board.

## Run it

```bash
npm test                      # 16 unit tests
npm start                     # http://localhost:8080
python3 test/e2e.py           # browser checks, needs Python Playwright
BROWSER=webkit python3 test/e2e.py
```

## Add a board to the gallery

The gallery only links to boards whose owner states an open licence. A pull request must include the repository URL, the path of the board file, the licence with a link to where the owner states it, and an entry in `docs/THIRD_PARTY_BOARDS.md`.

Add the record to `src/gallery.js` and its board thumbnail to `assets/thumbs/<id>.png`. Use a stable ID, source file URL, English and Korean descriptions, and the layer, part and via counts shown when you open the board. Verify the new entry via `?board=<id>` before submitting your PR. The board stays in its upstream repository.

## Style

Plain JavaScript modules, two-space indent, no build step. User-facing text exists in English and Korean in `app.js`.

## Licence

By contributing you agree that your contribution is released under the MIT licence of this project.
