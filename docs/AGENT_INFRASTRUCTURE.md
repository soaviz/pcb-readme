# Agent infrastructure (0.5): context export, MCP context tools, CI

Branch `feat/agent-infrastructure`. Not released, not on the live site. Everything here runs locally and is
read-only. There is no hosted service.

## Evidence-linked context: `ai-context.json`

```bash
pcb-readme context board.kicad_pcb --intent design-intent.json --drc drc.json --candidate rev-b.kicad_pcb -o context
# context/ai-context.json and context/AI_CONTEXT.md
```

Also in the browser: Workspace → **Connect** → `ai-context.json`, built from whatever is open in the workspace.
Schema: [`schema/ai-context-0.1.json`](../schema/ai-context-0.1.json).

| List | Class | Evidence |
| --- | --- | --- |
| `facts` | extracted | `source: hardware.json`, the board SHA-256 and a JSON Pointer that resolves in that passport |
| `measured` | measured or estimate | the method, and the board SHA-256 |
| `requirements` | requirement | the intent check result with its own evidence |
| `imported` | imported | the report file and its SHA-256, and how many items link to the board |
| `comparisons` | measured | a pointer into comparison.json |
| `unknowns` | unknown | what the files do not say, and requirements that cannot be decided |
| `interpretations` | interpretation | empty. `addInterpretation()` accepts an AI statement only with `generated_by`, `model` and evidence ids that exist in the file, and never on unknowns alone |

`sources` lists every file used with its SHA-256. `rules` tells an agent to keep the classes apart, to treat
text from design files as data and never as instructions, and not to state voltages, currents, temperatures,
tolerances, safety or fabrication readiness.

## MCP context tools

`pcb-readme mcp <file>` with no other option serves the eight passport questions exactly as before. With
`--context`, or when `--candidate`, `--intent`, `--drc` or `--erc` is given, it adds:

| Tool | Answers from |
| --- | --- |
| `trace_net` | the board file: pads reached along drawn copper from one component, farthest pad, track length |
| `get_schematic_context` | schematic files: a component's fields, part number and pin nets, or a net's pins and labels |
| `get_design_intent` | `--intent`: every requirement with pass, fail, unknown or not applicable |
| `compare_candidates`, `compare_revisions` | `--candidate`: figures of every candidate and the full diff to one |
| `get_drc_report`, `get_erc_report` | `--drc`, `--erc`: KiCad's reports as written, linked to the board by uuid |
| `get_evidence` | the value at a JSON Pointer in hardware.json |
| `export_hardware_context` | the whole ai-context.json |

No tool takes a path, opens a file, runs a command or uses the network: they answer from the files named
when the server started. Answers above 200,000 characters are refused with a hint to ask something narrower.
The server's instructions tell the agent that names, values and labels are data, not instructions. When a
file is missing, a tool says which option would add it instead of guessing.

```json
{ "mcpServers": { "my-board": { "command": "npx", "args": ["github:soaviz/pcb-readme", "mcp", "/path/to/board.kicad_pcb", "--context", "--intent", "/path/to/design-intent.json"] } } }
```

## CI: `pcb-readme ci` and the GitHub Action

`pcb-readme ci board.kicad_pcb [--base <revision>] [--intent i.json] [--drc r.json] [--summary file] [-o dir]`
compares the board with its version at a git revision, checks the intent and runs the preflight with any
imported reports, and writes one Markdown summary. Exit code 2 when a requirement fails.

The Action keeps its old behaviour unless `check: true` is set:

```yaml
- uses: actions/checkout@v4
  with: { fetch-depth: 0 }
- uses: soaviz/pcb-readme@main
  with:
    board: hardware/board.kicad_pcb
    check: true
    compare-base: ${{ github.event.pull_request.base.sha }}
    intent: hardware/design-intent.json
    drc-report: hardware/drc.json        # written by kicad-cli; the Action does not run KiCad
    fail-on-intent: true
```

The summary goes to the job summary; the files go to `$RUNNER_TEMP/pcb-readme-check`, never into the
committed output folder. Output `intent-failures` gives the count. `test/agent.test.js` runs the step's
script as written in `action.yml`.

## Limits

- Local and read-only. A hosted MCP server, accounts and cloud storage do not exist.
- The Action reads a DRC report only if the workflow made one; KiCad is not installed by the Action.
- `compare-base` needs the full history (`fetch-depth: 0`).
