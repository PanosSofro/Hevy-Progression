# Evidence available for Round 1

## Subject and audience

Hevy progression is an authenticated companion for a lifter reviewing an existing Hevy routine. It interprets logged working sets over a chosen analysis window, summarizes exercise progress states, recommends routine changes, and supports restoring a saved routine state. The user needs to understand evidence, uncertainty, and the difference between current and proposed working weights before applying a change.

## Evidence boundary

Allowed evidence: the project brief; current application copy and behavior in `app/progression-dashboard.tsx`; existing project implementation and documentation; official font source repositories and their license files for technical availability and licensing only.

Prohibited evidence: contemporary visual references, design galleries, UI kits, token libraries, icon sets, and other designers' solutions. The earlier VengeanceUI link is context only; no specific visual trait is carried forward.

## Observed language and behavior

The interface names the routine, analysis window, exercise review, and five possible states: progressing, plateau, deload candidate, try new weight, and not enough data. A suggestion compares current working weight with the value after an update. Applying suggestions changes an existing routine; a restore point supports recovery. Insufficient data is a real state and must remain visible as uncertainty.

## Round-one working copy

The same supplied interface copy is used in each direction:

- Hevy progression
- Routine
- Analysis window
- Last 6 weeks
- Strength signal
- Exercise review
- Suggested changes from your logged working sets.
- Progressing
- Plateau
- Deload candidate
- Try new weight
- Not enough data
- Current working weight
- After update
- How recommendations work
- Update routine: increase load
- Routine restore point
- Restore saved state

This is an excerpt for typographic comparison, not a complete screen. Data-dependent routine names, exercises, weights, dates, counts, and recommendations are omitted because no specific user data was supplied. The displayed action copy is taken from the current UI.

## Fixed boundaries and unresolved details

Preserve the copy verbatim, legibility, uncertainty state, and the distinction between current and post-update values. The ten HTML pages are isolated typographic studies; they are not production screens, and their text grouping does not imply a final interaction model. Responsive behavior uses a simple narrow-screen reflow. Keyboard and interaction behavior belong to the later implementation, not these static studies.

## Internal premise

Treat progression as a reading of a changing signal: observed work, a current state, a proposed adjustment, and a recoverable change. Let each direction independently decide which relationship carries the reading.
