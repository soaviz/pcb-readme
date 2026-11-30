# Brand guide

Version 0.1, December 2026. English is the primary language of the brand. Korean is supported in the product.

## Names

| Name | Status | Use it for |
| --- | --- | --- |
| **pcb-readme** | Fixed | The repository, the package, the command and the live site. Always lower case, with the hyphen. |
| **Hardware Passport** | Candidate product brand | Today it names the output format: "a hardware passport", `hardware.json`. It may become the product name later. |
| **hardware context compiler** | Category description | Explaining what the tool is. Lower case, never as a name. |

Until a product name is decided: no repository rename, no domain purchase, no claim of a trademark, and no logo that replaces the current mark. A name search and a trademark search have not been done.

## One-line description

> pcb-readme compiles a KiCad board into context that people and AI agents can read.

Longer form:

> An open source hardware context compiler. It reads a KiCad board file and writes a hardware passport (`hardware.json`), `HARDWARE.md`, `AGENTS.md`, a README, a bill of materials and share cards. Every value is extracted from the file. Nothing is inferred and nothing is uploaded.

Tagline in the product: **Every board deserves a README.**

## Voice

- Say what the tool does with a number or a file name. "Writes `hardware.json` with every net and its pads", not "unlocks hardware intelligence".
- State limits in the same breath as features.
- Never claim users, stars, partners, benchmarks or speed that have not been measured and published.
- "Extracted, never inferred" is the promise. Do not describe any output as AI-generated, because none is.

## Logo

Files are in [`assets/brand/`](../assets/brand).

| File | Use |
| --- | --- |
| `logo-mark.svg`, `logo-mark-512.png` | Square mark: avatars, favicon, app icon |
| `logo-wordmark.svg` | Mark and name, on dark backgrounds |
| `logo-wordmark-on-light.svg` | Mark and name, on light backgrounds |

The mark is a board with one routed track between two pads. Keep clear space of one pad diameter around it. Do not recolour, rotate, outline or stretch it, and do not place it on a busy photo.

## Colour

| Token | Hex | Use |
| --- | --- | --- |
| Solder mask | `#0e4a36` | Board fill, mark background |
| Copper green | `#23936a` | Tracks, links, section labels |
| Pad gold | `#e2bd62` | Primary buttons, key numbers |
| Bench black | `#0a0e0c` | Page background |
| Panel | `#111815` | Cards and panels |
| Paper | `#eef3ee` | Text on dark |
| Muted | `#8fa398` | Secondary text |

Gold is for one primary action per view and for numbers that matter. It is not a background colour.

## Type

System UI sans-serif for text, system monospace for labels, file names and data. No web fonts are loaded, so the product works offline.

## Images

Use real product screens. The bundled pico-ice board (MIT) is the default subject for marketing images. Name the board and its authors when another design is shown.
