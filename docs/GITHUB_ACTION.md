# GitHub Action

Keep the passport files next to the board, regenerated on every push that changes it.

```yaml
# .github/workflows/hardware-passport.yml
name: hardware passport
on:
  push:
    paths: ['hardware/board.kicad_pcb']
permissions:
  contents: write
jobs:
  passport:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: soaviz/pcb-readme@main
        with:
          board: hardware/board.kicad_pcb
          out: hardware/passport
          commit: 'true'
```

The action is on the branch `feat/roadmap-build` until it is merged. Until then, replace `@main` with that
branch name.

## Inputs

| Input | Default | Meaning |
| --- | --- | --- |
| `board` | required | Path to the `.kicad_pcb` file |
| `out` | `hardware` | Folder for the generated files |
| `title` | title block or file name | Board title |
| `license` | what the board file says, if anything | Licence of the design, as its owner states it |
| `commit` | `false` | `true` commits and pushes the files when they changed |
| `commit-message` | `Update hardware passport` | Message for that commit |

Output `changed` is `true` when the generated files differ from what is committed.

## What it writes

`hardware.json`, `HARDWARE.md`, `AGENTS.md`, `BOARD.md`, `bom.csv`, `board.svg` and `card.svg`, the same
files as the command line tool.

## Behaviour worth knowing

- **No diff when the board did not change.** The action runs the tool with `--stable`: while the SHA-256 of
  the board file is the same as in the existing `hardware.json`, the recorded time is kept. The source link
  uses the branch name, not the commit.
- **No loop.** A commit pushed with the default `GITHUB_TOKEN` does not start another workflow run.
- **Nothing leaves the runner.** The tool reads the board file and writes files. It makes no network
  request.
- **Without `commit: 'true'`** the files are only written in the workspace. Use the `changed` output to
  fail a pull request whose passport is out of date:

```yaml
      - id: passport
        uses: soaviz/pcb-readme@main
        with: { board: hardware/board.kicad_pcb, out: hardware/passport }
      - if: steps.passport.outputs.changed == 'true'
        run: echo "Run pcb-readme and commit the result" && exit 1
```

## Tested

The repository's own workflow runs the action twice on the bundled board and fails if the second run
changes any file. It has not been tried on GitHub Enterprise Server or on a self-hosted runner.

## Optional check step

On `feat/agent-infrastructure`, `check: true` adds a comparison with a base revision, a design-intent check and the preflight review to the job summary. Off by default. See [AGENT_INFRASTRUCTURE.md](AGENT_INFRASTRUCTURE.md#ci-pcb-readme-ci-and-the-github-action).
