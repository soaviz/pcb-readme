# Intelligence architecture

```
EDA input files (KiCad PCB, Eagle XML BRD, KiCad schematic, design-intent.json, KiCad DRC/ERC JSON, candidates)
        │  existing parsers: src/core.js, src/eagle.js, src/schematic.js, src/schematic-nets.js, src/review/reports.js
        ▼
Canonical board + passport (src/passport.js) + board model with entity ids (src/intelligence/board-adapter.js)
        │
        ▼
Hardware Intelligence orchestrator  src/intelligence/orchestrator.js   (lazy, memoised per set of open files)
   ├─ evidence registry      src/intelligence/evidence-registry.js   (new; uses mapEvidence + provenance)
   ├─ knowledge graph        src/intelligence/knowledge-graph.js     (new; ids from board-adapter, Net Trace on request)
   ├─ source coverage        src/intelligence/capabilities.js        (new)
   ├─ design analytics       src/intelligence/analytics.js           (new; uses density.js, net-trace.js)
   ├─ query dispatcher       src/intelligence/query-dispatcher.js    (new; wraps agent/tools.js + query.js)
   ├─ evolution package      src/intelligence/dataset.js             (new)
   └─ reused as they are: intent/intent.js, review/preflight.js, review/review.js, review/compare.js,
      agent/context.js, agent/tools.js, schematic-nets.js
        │
        ▼
Shared state: one selection store (studio/state/selection-store.js) created in app.js and passed to the board
view, the studio and the workspace. Entity ids are board-scoped: component:<index>, net:<name>, via:<n>, layer:<name>.
        │
        ▼
UI: workspace/workspace.js (grouped sections, shared inspector workspace/inspector.js), workspace/tabs/*.js,
landing-intel.js (live landing figures). CLI, MCP and CI are unchanged and use the same pure modules.
```

## Rules the code follows

- The orchestrator and everything under `src/intelligence/` is pure JavaScript: no DOM, no file system, no
  network, no process. The CLI and MCP server keep their Node-only parts in `bin/` and `src/mcp.js`.
- Nothing is parsed twice. A section asks the orchestrator; the orchestrator is rebuilt only when a file is
  added, removed or changes (key: board hash, schematic names, intent text, report hashes, candidate hashes,
  baseline, consent).
- No engine was rewritten. Where a section existed (Intent, Review, Compare, Passport) it is unchanged; Connect
  now takes its context from the orchestrator instead of rebuilding it.
- File text reaches the page only through `textContent` or the existing escaping SVG renderer.

## Reuse map

| Requested | Existing code used | New code |
| --- | --- | --- |
| Overview | passport, board model | `overview` and `coverage` in the orchestrator |
| Knowledge graph | `buildModel` ids, `mapEvidence`, `traceNet` | `knowledge-graph.js` (adjacency index, typed relations, ego graph, export) |
| Evidence explorer | `mapEvidence`, `provenance`, `renderSVG`, selection store | `evidence-registry.js` (pointer resolution and comparison) |
| Query console | `createContextTools`, `QUERY_TOOLS`, `CONTEXT_TOOLS` | `query-dispatcher.js` (schema check, availability, wrapper) |
| Design analytics | `netFigures`, `densityGrid`, `clippedLength`, layer planes | `analytics.js` |
| Design intent, preflight, reports, comparison | unchanged | none |
| Agent connect | `buildContext`, CLI, MCP, `action.yml` | status of what is verified, tool directory |
| Evolution dataset | passport, context, comparison, intent, review | `dataset.js` |
| Studio link | `createStudio`, Intelligence scene | `api.store` so the studio shares the selection |

## Branch audit (2 December 2026)

| Branch | Head | In `feat/open-core-saas`? | Note |
| --- | --- | --- | --- |
| main | 1802f9c | yes | public default branch |
| feat/roadmap-build | 89a6b0f | yes | **this commit is what Production (pcb-readme.vercel.app) serves** |
| feat/net-trace (#4) | 4006ec7 | yes | |
| feat/hardware-review (#5) | 3bb2093 | yes | |
| feat/hardware-context (#6) | dd9a6bc | yes | |
| feat/agent-infrastructure (#7) | 190499c | yes | |
| feat/circuit-awakening-studio (#3) | 1552606 | yes | demo branch, not modified |
| feat/immersive-experience (#2) | 7f90e2a | yes | |
| feat/open-core-saas (#8) | adc6754 | — | base of this work |
| feat/open-hardware-workbench (#1) | 9f7fdb7 | **no**: 2 commits apart (gallery and phone navigation) | not merged here; its changes touch index.html, style.css and e2e.py and need their own reconciliation |

`feat/hardware-intelligence-workspace` starts from `feat/open-core-saas`, the verified branch that holds every
other branch.

**After the audit:** on 4 December 2026 the owner had Production redeployed from this branch (af03522), then
merged #4 to #9 into `main` in order (#2 and #3 closed as merged, their commits being in the stack). `main` is
`c5d8a12` and Vercel deploys it to Production, so the public source and the live site now match. #1 is still open.
