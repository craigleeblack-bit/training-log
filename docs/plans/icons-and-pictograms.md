# Icons and pictograms

Started 28 November 2026.

## Why

- On the phone the home-screen icon reads as a plain red circle: the handle
  of the kettlebell is a hairline and vanishes at phone size.
- `index.html` has no `apple-touch-icon`, so an iPhone may show a screenshot
  or a plain tile.
- The small drawings in `src/icons.tsx` are uneven. The kettlebell is the
  worst, and the figures (run, swim, yoga) are weak.

## Choices

- **Open-licence set: Tabler Icons** (MIT). It is drawn on the same 24 grid
  with round 2-unit strokes, so its paths sit beside ours (drawn at 1.8)
  without looking foreign, and it has running, walking, swimming, yoga,
  stretching, cycling and barbell figures. Phosphor (also MIT) was the other
  candidate, but it is drawn on a 256 grid with its own stroke weights, so it
  would need scaling and would look heavier.
- Paths are copied into `src/icons.tsx` by hand. No package, nothing loaded
  over the network at run time. The licence and credit go in
  `THIRD_PARTY.md`.
- Anything Tabler lacks (kettlebell, rowing, climbing and most of the
  exercise movements) is drawn by hand to the same grid, using the same kind
  of figure: a round head of radius 2 and limbs as single strokes.

## Steps

1. [x] **Plan** — this file.
2. [x] **App icon** — redraw `public/icon.svg` as one bold kettlebell (thick
   handle, solid body, no fine detail). `npm run icons` also writes a 180 px
   `apple-touch-icon.png` (full bleed, no transparency), linked from
   `index.html`. The maskable icon is full bleed with the artwork inside the
   central safe zone (a circle of 40% radius).
   *Done when:* rendered at 60, 120 and 180 px it still reads as a
   kettlebell, and the built `dist/manifest.webmanifest` lists every icon.
3. [x] **Activity and space icons** — every key in `ACTIVITIES` and
   `SPACE_ICONS` reviewed; weak ones replaced with Tabler paths or redrawn.
   *Done when:* the existing "drawing for every key" test still passes and
   the gallery looks even.
4. [x] **Exercise pictures** — a bank in `src/icons.tsx` (squat, hinge,
   press, row, pull-up, push-up, lunge, carry, swing, curl, plank, stretch,
   run, jump, and a general fallback); `EXERCISE_PICTURES` and
   `guessExercisePicture(name, category)` in `src/lib/activities.ts` with a
   test; an optional `Exercise.picture` (optional and unindexed, so no new
   database version) and a picker for it on the exercise's edit screen.
   *Done when:* the guesser's test passes and the picker saves a choice.
5. [x] **Gallery check** — a temporary route showing every icon at 22 px and
   48 px in light and dark; screenshot it, fix anything unclear, then remove
   the route before committing.
6. [x] **Finish** — `npm test` and `npm run build` pass, `THIRD_PARTY.md`
   and a README line added, `STATUS.md` updated, branch committed and pushed.

## How it went

- App icon: a cream kettlebell on the terracotta tile (the app's own red).
  Four colourings were compared at 60, 120 and 180 px; all read, and this
  one stands out best on a home screen. Checked under a round mask with the
  safe zone drawn on.
- From Tabler: barbell, run, walk, trekking, bike, swimming, yoga,
  stretching, karate, ball-football, music, snowboarding, skateboarding,
  golf, moon; and for spaces home, building-warehouse, pool, trees, mountain,
  beach, luggage.
- Drawn by hand: the kettlebell, rowing machine, climber, lotus (studio),
  and every exercise picture except run and stretch. Bodyweight and core now
  use the push-up and plank pictures.
- Kept as they were: HIIT, racket, other, gym, park, track, court, and the
  timer icons. They already read well at 22 px.
- Fixed after the gallery check: push-up and plank were too thin until they
  got a floor line; the old studio mat looked like a toggle switch; the row
  was cluttered, so it became a standing cable row; the swing looked like
  the curl until it got a real kettlebell.

## Left out

- Any change to how screens are laid out.
- Showing the exercise pictures on the routine and exercise screens: that is
  the next piece of work. This one only makes the bank, the guess and the
  override.
