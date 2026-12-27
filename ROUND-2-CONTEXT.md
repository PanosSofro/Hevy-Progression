# Round 2 context — F locked

## Human decision

The human explicitly locked direction F on 2026-12-27. This capsule and constitution govern the production UI work until the human reopens the direction.

## Subject and premise

Hevy progression helps a lifter read logged working-set trends for an existing Hevy routine, understand possible routine changes, and recover the saved routine state. Read the status language as a qualified signal between a routine window and a proposed adjustment. The current and after-update labels receive equal typographic presence, with their alignment supplying the comparison.

## Evidence boundary

Use the real app behavior and copy in this repository, real user routine data returned by the existing API, and the locked F capsule. The earlier VengeanceUI repository is context only; it contributes no trait. No contemporary visual references or external design systems informed this implementation. Do not invent personal, training, or performance data.

## Typography and font status

- Family: Aldone by Pietro Gregorini; regular and bold WOFF2 files from the primary [Aldone repository](https://github.com/pietrogregorini/aldone).
- License: SIL Open Font License 1.1, copied to `app/fonts/OFL-Aldone.txt`; no fee. The license permits web embedding and redistribution with the license retained. The official source contains the license.
- English Latin UI content. The supplied font files and glyph coverage have not been independently audited beyond the included working copy. System sans-serif is the fallback.
- Supporting/body copy uses 400; main signal title and primary action use 700. Preserve mixed case and punctuation. Main title is 56–118px responsive, `-.07em` letter spacing, `.91` line height, and an 11ch measure. Status language is 19–28px, line height 1.7, max 54ch. Current/after values are 31–62px with 1.02 line height. Small labels are 16px; primary action 19px bold.
- Use tabular numerals for measured values. Keep user exercise and routine names in their supplied case; wrap long names instead of truncating information. No added display face, icon font, or decorative ligatures.
- Next.js loads the local regular and bold files with `next/font/local`, `display: swap`, and CSS fallback.

## Color and state

- Canvas: `#35444a`.
- Primary text: `#ecece5` for dominant headings, primary labels, values, and action.
- Secondary text: `#b3c5c4` for context, state language, explanatory copy, metadata, and secondary actions.
- These are the only authored text colors. Status must always have a visible text label and count where applicable; color never carries status by itself. Maintain readable text and control contrast when introducing any necessary control state.

## Composition and spatial law

- Use one continuous page field with open spacing, not a repeating card grid.
- Start with app identity and connection context, then the selected routine and analysis window. The “Strength signal” title leads to a right-set status summary. Keep status text before the exercise review and its proposed change.
- In each exercise, place current working weight and after-update value as an equal, aligned pair. Explanation and restore/recovery language follow the comparison. Place the primary routine action after its supporting context.
- Main page insets derive from 8vw horizontal, 7vh top, 12vh bottom, with an 8vw minimum governed by narrow-screen adaptation. Direction F's vertical pauses (15vh, 6vh, 15vh, 13vh, 8vh) inform the main reading groups; real content may shorten them to keep related controls connected.
- Let dynamic routine and exercise text wrap naturally. On narrow screens, stack header, weight pair, explanatory groups, and actions in the same reading order. Never hide values, labels, warnings, or recovery information.

## Interaction, accessibility, and recovery

- Keep native semantic headings, sections, labels, selects, buttons, and links. Preserve keyboard access, logical focus order, visible focus, and accessible names.
- Controls may use the smallest functional edge treatment needed to show their boundaries and states. Do not add decorative borders, cards, shadows, ornament, imagery, or motion to create character.
- Keep existing confirmation dialogs for routine updates and restore actions. Destructive or overwriting work requires clear confirmation and retains the existing restore point behavior.
- Respect reduced motion. Do not add motion for decoration. Keep error, empty, loading, disabled, success, and restore states understandable without relying on color.
- The app is for training guidance based on logged sets, not medical assessment. Preserve the existing explanation.

## Locked traits

The signal title is dominant; a right-set status reading follows; current and after-update values have equal typographic presence; explanatory text is muted; the action follows context; composition is open and asymmetrical; the two-color relationship remains stable.

## Permitted variation

Routine and exercise names, numeric values, text length, available status groups, responsive stacking, loading and error content, and necessary control states may vary with real data and viewport. Preserve hierarchy and reading order while fitting content.

## Prohibited mutations

Do not normalize this into a generic analytics dashboard, repeated status cards, decorative signal rails, accent-colored badges, gradients, shadows, arbitrary highlighted words, or a new type/palette system. Do not let color alone encode status. Do not invent data or remove the user’s ability to confirm or restore a routine change.

## Open risks and proof status

Dynamic names and user-entered copy may exceed provisional measures. Contrast and glyph coverage require review against real longest content and supported user settings. This document records the locked direction; the production UI is not yet human-approved or frozen. Do not create the post-approval `STYLEGUIDE.html` until the human accepts the rebuilt interface and its generation rules.
