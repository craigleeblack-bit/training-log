# Exercise screen, tick-off sessions

Decided 28 November 2026. The owner found the exercise screen for a tick-off
session (no typed sets) hard to read: three loose paragraphs spread down the
page, a huge "Watch video" panel, and no clear sign of what kind of work it
is (EMOM, rounds). The agreed look is the "Before you start" board of the
design canvas "Exercise screen redesign" (owner's claude.ai artifacts). This
plan builds a first pass of it; the owner will refine it as they use it.

## What it shows, top to bottom

1. The name, with small labels under it: the timer's kind and size
   ("EMOM · 10 rounds") and the load ("2 × 16 kg").
2. The target. A week-by-week target such as `W1 5 · W2 5 then 6 · W3 8`
   becomes a row of tiles, one per week. Anything else is one large line.
3. "Each round": a note written as `2 cleans → 1 press → 3 front squats`
   becomes a tile per movement, the count large. Any other note stays text.
4. The timer as a card: name, what it does, a round start button and
   "Change timer". No timer: an "Add a timer" row.
5. "Form": the exercise's cues as short lines, in a section that folds.
   A sentence that only repeats the round is left out.
6. "Watch video" as a slim row, not a panel.
7. "Finish exercise", as now.

## Steps

- [x] Pure helpers in `src/lib/prescription.ts` with tests: `weekTargets`,
  `roundParts`, `cueLines`, `timerLabel`.
- [x] Rebuild the tick-off branch of `ExerciseFlow` in
  `src/screens/SessionFlow.tsx`; new rules in `src/styles.css` using the
  colour tokens, so light and dark both work.
- [x] `npm test`, `npm run build`, look at it in the preview, light and dark.

Done: the screen reads top to bottom with no big gaps; tests and build pass.

## Left out on purpose (later passes)

- **Rounds done.** The design has tap-to-tick round buttons. Saving them
  needs a decision on how rounds are stored and shown in History, so not yet.
- **Which week it is.** A routine does not know which week of a block you
  are in, so no week is highlighted.
- **The running EMOM dial** (the second design board). The Timer tab and the
  timer bar already show the round; a dial is a later pass.
- **Set-by-set exercises** (typed sets) keep their current screen.
- **Edits to a routine not reaching a session already open** (the pull-ups
  report): a separate fix, next.
