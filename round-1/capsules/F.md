# F — direction capsule

## Premise

Read the status language as a qualified signal between a routine window and a proposed adjustment. The current and after-update labels receive equal typographic presence, with their alignment supplying the comparison.

## Type source and license

- Aldone regular and bold, bundled as local WOFF2 files.
- Primary source: [Aldone repository](https://github.com/pietrogregorini/aldone).
- License: [SIL Open Font License 1.1](https://github.com/pietrogregorini/aldone/blob/main/OFL.txt), included at `round-1/fonts/licenses/Aldone-OFL.txt`. No font fee; the license permits web embedding and redistribution with the license retained.
- Fallback: system sans-serif. Local font files are included, so the fallback is only for failed or unsupported loading.

## Typographic and spatial rules

- Use regular 400 for supporting and body copy; bold 700 for the large title and action. Keep the supplied mixed case and punctuation.
- Title: 56–118px responsive, tight `-.07em` tracking, `.91` line height, and an 11-character measure. Supporting labels: 16px. Status language: 19–28px, 1.7 line height, up to 54ch. Weight comparison: 31–62px with 1.02 line height. Action: 19px bold.
- Keep the title near the upper middle after a 15vh opening. Set the status paragraph toward the right. Place the two weight labels on one baseline, left and right aligned. Set the final explanatory text in two separated columns; keep the action below them.
- Main inset is 8vw horizontally, 7vh at top, and 12vh at bottom. Major vertical gaps are 15vh, 6vh, 15vh, 13vh, and 8vh according to the HTML. At widths below 650px, use 22px side insets, stack header, weight comparison, and ending copy, and align both weight labels left.

## Flat palette

- Canvas `#35444a`.
- Primary text `#ecece5`: title, comparison labels, and action; roughly one third of visible copy.
- Secondary text `#b3c5c4`: routine window, status language, and explanatory ending; roughly two thirds.
- No tertiary or accent text color.

## Signature relationship and invariants

The high, right-set status statement leads into a widely separated current/after comparison. Preserve that order, the two aligned comparison labels, muted status and explanation, and the bold action below the ending copy. Keep the title dominant without making state labels decorative.

## Assumptions and open risks

The page uses one provisional English copy excerpt and no live values. Actual routine and exercise lengths may change wrapping. Color alone must never convey status in a later interface; pair it with explicit state text and accessible contrast checks.

## Round-two translation

If explicitly locked, carry the typographic hierarchy and status-to-comparison reading order into the real routine review UI. Replace the excerpt with real data and build responsive, keyboard-accessible controls and recovery states around the type. Do not normalize the composition into a generic card grid.
