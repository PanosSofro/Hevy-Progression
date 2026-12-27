# B — direction capsule

## Premise
Separate routine context from signal and read the exercise states as paired groups before reaching the weight comparison.

## Type and license
League Spartan regular and bold, local WOFF2. Primary source: [League of Moveable Type repository](https://github.com/theleagueof/league-spartan). [SIL Open Font License 1.1](https://github.com/theleagueof/league-spartan/blob/master/OFL.txt), copied to `round-1/fonts/licenses/LeagueSpartan-OFL.txt`; no fee, web embedding and redistribution permitted with license. Fallback: system sans-serif.

## Rules
Regular 400 for copy, bold 700 for title, state groups, and comparison; mixed case. Title 56–124px, `-.075em`, `.9` line height, 12ch measure. Main text 18–24px/1.5; states 25–44px/1.18; comparison 26–50px/1.05; header 17px and closing 18px. Use 7vw/8vh outer inset, context title separated by 10vh, then a 0.7/1.3 two-column reading area with 8vw/8vh gaps. State groups occupy opposing columns. Comparison is a broad pair; closing language is right aligned. At 680px, content becomes one column and closing aligns left.

## Palette
Canvas `#d7e3e3`; primary `#18373c` (signal and weight comparison); secondary `#54777a` (window, first state group, after-update label, and closing), about one third of copy.

## Signature and invariants
Preserve the two-column division between context and state, followed by a wide comparison and right-set close. Keep secondary text as a meaningful parallel reading.

## Assumptions and Round 2
No dynamic data is represented. If locked, preserve paired status groups and real current/after values, while introducing actual responsive and keyboard behavior without turning the columns into generic cards.
