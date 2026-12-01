# Asking a passport questions

Two ways for an AI agent, or a person at a terminal, to look things up in a hardware passport without
reading the whole `hardware.json`. Both use the same eight questions and return JSON. Every answer names the
passport fields it was read from and repeats the limits that apply. Nothing is inferred, and no model runs.

On the branch `feat/roadmap-build`. Not released.

## The questions

| Question | Arguments | Answer |
| --- | --- | --- |
| `board_summary` | none | Size, layers, counts, licence, source |
| `get_component` | `ref` | Value, footprint, position, side, and the nets its pads are on |
| `get_net` | `name` | Every pad on the net, grouped by component |
| `connected_components` | `ref`, `max_net_pads` (default 12) | Components sharing a net with it, per net. Larger nets are named, not expanded |
| `find_components` | `value`, `footprint`, `ref_prefix`, `side` | Components matching the filters |
| `list_nets` | `contains`, `min_pads` | Net names with pad counts |
| `bom` | none | Bill of materials as in the passport |
| `limits` | none | What the passport cannot tell you, and the rules for agents |

A shared net means the pads carry the same net name in the board file. It says nothing about signal
direction, voltage, current or what the circuit does.

## Command line

```bash
pcb-readme query hardware.json board_summary
pcb-readme query hardware.json get_component ref=U6
pcb-readme query board.kicad_pcb connected_components ref=U6 max_net_pads=20
pcb-readme query hardware.json find_components value=100n side=front
```

The file may be a `hardware.json` or a `.kicad_pcb`. A board file is compiled on the spot.

## MCP server

With `--context` the server adds nine read-only context tools: see [AGENT_INFRASTRUCTURE.md](AGENT_INFRASTRUCTURE.md). Without it, nothing below changes.

```bash
pcb-readme mcp hardware.json
```

A Model Context Protocol server on stdin and stdout, with the questions above as tools. Example client
configuration:

```json
{
  "mcpServers": {
    "my-board": { "command": "npx", "args": ["github:soaviz/pcb-readme#feat/roadmap-build", "mcp", "/path/to/hardware.json"] }
  }
}
```

- Protocol revisions with the `initialize` handshake are supported: 2024-11-05, 2025-03-26, 2025-06-18 and
  2025-11-25.
- The later revision without a handshake (`server/discover`, per-request metadata) is not implemented. Such
  a request gets "method not found", which that revision defines as the signal to fall back to `initialize`.
- Tools only. No resources, prompts, sampling or network access. The server reads one file at start.
- A wrong argument comes back as a tool result with `isError: true` and a message the model can act on.

## Tested

- Unit tests compare the answers with the board model and cover the handshake, tool calls and error paths.
- The server was driven over stdio by the official MCP TypeScript SDK client, version 1.32.2: connect, list
  tools, call a tool, a failing call, ping, close.
- Not tried inside a desktop AI application.
