# Gallery boards: source and licence review

Reviewed on 2026-12-01 from each repository's default branch. This is a good-faith reading by the maintainer. It is not legal advice. If you own one of these designs and want a change, open an issue.

| Board | Repository | What this project stores | Licence and where it is stated | Scope note |
| --- | --- | --- | --- | --- |
| pico-ice | [tinyvision-ai-inc/pico-ice](https://github.com/tinyvision-ai-inc/pico-ice) | Two board files (Rev2, Rev3) in `examples/`, one thumbnail | MIT, `LICENSE` at the repository root | One licence file for the whole repository. The README lists an OSHWA certification. The licence text is copied to `examples/pico-ice/LICENSE`. |
| HackRF One | [greatscottgadgets/hackrf](https://github.com/greatscottgadgets/hackrf) | One thumbnail | CERN-OHL-P v2, stated in the title block of the board file | The repository's `COPYING` file is GPL-2.0 and covers the software. The gallery shows the hardware licence from the board file. |
| RP2040 Stamp | [solderparty/rp2040_stamp_hw](https://github.com/solderparty/rp2040_stamp_hw) | One thumbnail | CERN OHL v1.2, `LICENSE.md` | Hardware-only repository with a single licence file. |
| Corne keyboard | [foostan/crkbd](https://github.com/foostan/crkbd) | One thumbnail | `LICENSE_MIT` and `LICENSE_CC` (CC BY 4.0) | The repository does not say which file covers the PCB. Both ask for attribution, which is given. Shown as "MIT and CC BY 4.0 (two licence files)". |
| Helios | [0xCB-dev/0xCB-Helios](https://github.com/0xCB-dev/0xCB-Helios) | One thumbnail | CERN-OHL-S v2, `LICENSE.svg` badge, OSHWA certified | Strongly reciprocal licence. The design files are not copied here. |
| RGB OLED Pmod | [arturo182/pmod_rgb_oled_0.95in](https://github.com/arturo182/pmod_rgb_oled_0.95in) | One thumbnail | CERN OHL v1.2, `LICENSE` | The README places the documentation under CC BY-SA 4.0. |

## How the boards are used

- Only pico-ice is stored in this repository. The other five are fetched by the visitor's browser from the owner's repository when a card is opened.
- Each thumbnail is a rendering made by this tool. Every card names the repository and the licence and links to both.
- Marketing images and the demo recording use pico-ice.

## Open question

Whether a small rendered thumbnail counts as a derived work under the reciprocal licences (CERN OHL v1.2, CERN-OHL-S v2) has not been reviewed by a lawyer. The mitigation is attribution, a link to the source and removal on request.
