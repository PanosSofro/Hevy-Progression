# G — direction capsule

## Premise
Read the review as a compact written record: window and signal are indexed first, states are explicit, and the proposed measure follows as a second entry.

## Type and license
OpenMono regular and bold, local TTF. Primary source: [OpenMono repository](https://github.com/anomalyco/openmono). [SIL Open Font License 1.1](https://github.com/anomalyco/openmono/blob/main/OFL.txt), copied to `round-1/fonts/licenses/OpenMono-OFL.txt`; no fee, web embedding and redistribution permitted with license. Fallback: system monospace.

## Rules
Monospaced regular 400 and bold 700; mixed case. Title 35–70px, `-.075em`, 1.04 line height, 17ch. Brand 15px; window 14px/1.8; record text 15–20px/1.6; comparison 19–31px bold/1.25; close 15px/1.75. Max 1120px, 7vh top and 12vh bottom. A top line pairs title with the window; a two-column record follows after 12vh; the weight pair arrives after 10vh. Closing language is right aligned. At 650px, record and measure stack and close returns left.

## Palette
Canvas `#dce5dc`; primary `#273c42`; secondary `#54736c` (identity, window, comparison); accent `#9a5c43` (status list).

## Signature and invariants
Keep the record-like two-column body and the separate, later comparison. Preserve the warm state text as a full group.

## Assumptions and Round 2
The supplied excerpt has no dates or measurements. If locked, allow real numeric values in the comparison without losing alignment or making color the sole state cue.
