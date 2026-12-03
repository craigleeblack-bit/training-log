# Design review: one look, less on the screen

Planned 1 December 2026, after a fresh-eyes review of the published app
(`main` at `baf456f`) in the preview at 375 px, light and dark. Looks and
layout only: nothing stored changes.

**Why.** The owner's rule: nine visits in ten, the app should show only what
to do on that occasion. Setting up and changing things happens on the
computer. "Discipline is freedom": a quiet, steady screen leaves room for
the parts that need thought. The visual tidy-up (`visual-tidy-up.md`) fixed
the colours and cut the sentences. What is left is that the app still looks
assembled screen by screen rather than designed once.

**Priority.** This is polish. There is no `docs/prd.md` to check tiers
against (see "Ideas noticed"). The nearest core work it jumps ahead of:
trying the 28–30 November work on the phone, and the later exercise-screen
passes in `exercise-screen.md` (rounds done, the current week, the EMOM
dial). The owner decides.

**Before step 1.** Done: the owner tried the published tidy-up on the
phone on 1 December 2026.

## Critique

Screenshots, light and dark, are in the session notes folder (outside the
repository, as they show a local test log).

### What a usual visit shows, and what of it is noise

The usual visit is Today → a routine → an exercise → log the sets → finish.

- **Today:** the day, the week strip, today's card, a "+" and five tabs.
  Good. Noise: the dashed "+" is 63 px tall, over half a card, so it reads
  as a second thing to do. The in-progress state is a 6 px dot where the
  play button was, easy to miss (worse in dark mode).
- **Routine (the session list):** "Strength" and "Garage" chips and a
  "Reorder" button at the top are set-up, not doing. Each row shows only the
  name: what to do (3 × 8 · 12 kg) is one tap further in. Each row and the
  Finish button carry a coloured left stripe, from the old design; nothing
  else in the app uses it now.
- **Exercise:** the weight and reps cards and the "Log 12 × 6 then rest
  1:00" button are right. Noise: the Sets and Rest steppers (set-up, every
  visit), and "Set 1 Now / Next / Next" as three boxes when a line of dots
  or "Set 1 of 3" would say it.
- **Plan, Edit routine, Library, Settings, most of Review:** set-up and
  reading screens. Fine to be fuller, but they set the app's look, so they
  need the same parts as the doing screens.
- **Timer:** the black stopwatch panel is the loudest thing in the app, on
  a screen used now and then (approved on the canvas; left alone here).
  "Countdown" is cramped in its tile.

### Where the look is uneven (measured, not eyeballed)

- **Type:** 27 different text sizes from 11 px to 48 px, and eight weights
  (400 to 700, including 560, 620, 650, 680). Page titles alone come in five
  sizes: Today 33.6, Plan/Timer/Review/Library 30.4, Week 28, Settings 21.6,
  the routine screen 16.
- **Corners:** 13 different radii (9, 10, 11, 12, 14, 16, 18, 20, 22, 24, 26,
  999 px, 50%). Today's card is 24, Week's blocks 16, Plan's pieces 12,
  Timer's list 22, Review's tiles 14.
- **Padding:** cards use 14/14, 16/16, 18/18, 20/16 and 14/18.
- **Headers:** five patterns (Today's own, Week's own, `Page` large,
  `Page` with back, the session screens' own).
- **Cards:** at least five looks for "a thing in a box": Today's large
  card, Week's outlined block, Plan's tinted piece, grouped rows (Timer,
  Library, Plan's spaces), and the striped session rows.
- **The cause:** colours are tokens (the tidy-up did that), but sizes are
  not. `styles.css` is 5,081 lines with 168 `font-size` and 129
  `border-radius` values typed by hand, so each screen drifted on its own.

### The post-it notes

There are no post-its left in the published app: Week became rows on 29
November and the last post-it rules went with them. If the phone still
shows post-its, it is on an old copy (reopen the app once).

What makes Three Hats' notes look neater is not the post-it idea. It is
that every note has the same anatomy (a small tag line, a 16 px title, a
13 px muted line, a meta row) at fixed gaps, and its colour is three tokens
(fill, edge, ink), so the text is tinted to match the paper. The lesson for
this app: one note style with a fixed anatomy, and sizes from a scale.

## The design system

All in one new file, `src/tokens.css`, imported before `styles.css`, light
and dark. Screens use the tokens and a handful of shared classes; no px
values for type, spacing or corners in rules.

**Type** (the phone's own font, as now). Three weights only: 400, 600, 700.

| Token | Size / weight | For |
|---|---|---|
| `--text-display` | 34 / 700 | the one thing on a doing screen: Today's day, the exercise name |
| `--text-title` | 28 / 700 | tab titles (Plan, Timer, Review, Library) and Week |
| `--text-heading` | 20 / 600 | sub-page titles (Settings, a space, the routine screen) |
| `--text-body` | 16 / 400, 600 for names | rows, card titles, buttons |
| `--text-small` | 14 / 400 | second lines, notes |
| `--text-label` | 12 / 600, capitals | section labels, day letters |
| `--text-number` | 48 / 600 | stepper values, the stopwatch |

**Spacing**, on a 4 px grid: `--sp-1` 4, `--sp-2` 8, `--sp-3` 12,
`--sp-4` 16, `--sp-5` 24, `--sp-6` 32. The page gutter is 16; cards pad 16;
cards sit 12 apart; sections 24 apart; a section label sits 8 above its card.

**Corners:** `--r-sm` 8 (small buttons, chips' insides), `--r-md` 12 (rows
on their own, inputs, Plan's pieces), `--r-lg` 16 (cards, sheets),
`--r-pill` 999. Circles stay 50%.

**One card** (`.card`): surface on the ground, `--r-lg`, 16 padding, no
border, the existing hairline shadow in light and none in dark. A space's
colour shows through its icon tile only, never a stripe. A **list card**
(`.list`) is the same card holding rows: 52 px minimum, 12 × 16 padding,
hairline dividers, chevron or action on the right.

**One note** (`.note`): for anything that is information rather than an
action: Library notes, the "needs kit" warning, Form lines, empty states,
Week's "Rest". `--surface-2` fill (or the warning tint), `--r-md`, 12 × 16
padding, an optional 20 px icon on the left in `--muted`, `--text-small`.
No border, shadow or tilt. A note with a title uses `--text-body` 600 for
it, 4 px above the line.

**Buttons:** primary (ink fill, 52 px tall, `--r-md`), secondary (surface,
hairline edge), quiet (text only), icon button (44 px). The dashed "+" slot
is 48 px tall.

## Steps

Each step is checked in the preview at 375 px, light and dark, against the
step's own screenshots from before; then `npm test` and `npm run build`;
then published on its own and tried by the owner on the phone.

### 1. Tokens and shared parts

- [x] `src/tokens.css` with the scales above, light and dark; imported first.
- [x] `.card`, `.list`, `.note`, `.section-label` and the four buttons
  rebuilt on the tokens in `styles.css`; `Page` in `src/ui.tsx` gives the
  two header patterns (tab title; back + heading + actions).
- [x] A measuring script in the session notes (not the repo) that lists the
  text sizes, weights and radii in use on a screen.

Done: nothing looks broken anywhere; the measure on Today and Plan shows
only scale values for the parts rebuilt.

*Built 1 December 2026.* Notes for the later steps:

- `tokens.css` is pulled in by an `@import` at the top of `styles.css`, so
  it always comes first. Its only light/dark difference is the warning
  note's wash; every size is the same in both modes.
- `Page` picks the header from `back`: none gives the tab title
  (`.header.tab-head`), one gives back + heading (`.header.sub-head`). The
  `large` prop does nothing now; take it off Plan, Timer, Review and
  Library in the sweep. Icon buttons at either end of a `Page` header sit
  8 px into the gutter so their icons line up with the page's text.
- New in `ui.tsx`: `Note` (icon, optional title, `warn`). `SectionTitle`
  now draws `.section-label`; `.section-title` stays as an alias for
  Calendar and History, which write it by hand.
- `.list` leaves out the routine screen's root, whose classes are
  "session list"; drop that word there in step 3.
- `.row` (rows in a flush card) now has the list row's measurements, and
  `.btn` is 52 tall (it was 46), so buttons and rows on most screens grew
  a few px. `.btn.quiet` is the new name for `.btn.ghost`.
- `.records-card` (new bests at the end of a session) keeps its own green
  edge, since `.card` has no border now. Step 3 decides whether it stays.
- `--radius` (14) is still used by older rules; the sweep replaces it.
- Measured at 375 px: Plan's title is 28/700 and its labels 12/600, on the
  scale; what is left off it there is Plan's own pieces (step 4) and the
  tab bar's 11.2 px labels (step 2). Today uses none of the shared parts
  yet (its own header, card and strip: step 3).

### 2. Tab bar: Today, Timer, More

- [x] On the phone, the bottom bar is Today, Timer, More. More is a page
  (`/more`) listing Plan, Review, Library and Settings as a `.list`; those
  screens show More as the active tab.
- [x] Settings leaves Today's header (it is under More), so the header is
  the day and the date only.
- [x] The wide workspace (960 px and up) keeps its tabs as now (decided
  here, not by the owner: setting up happens there).

Done: three tabs on the phone; every screen still reachable in two taps.

**Built 1 December 2026.** `PHONE_TABS` and `WIDE_TABS` in `src/App.tsx` (the
bar picks by `useWide`; `--tabs` sets its columns); `src/screens/More.tsx`
for `/more`. Tab labels now use `--text-label`. Plan, Review and Library
keep their tab titles with no back arrow, as More stays lit on them. On a
wide window `/more` still works and Library is lit for it. Checked in the
preview at 375 px, light and dark, and at 1200 px.

### 3. The doing screens: Today, the routine, the exercise

- [x] Today: the card and the strip on the tokens; "+" slot 48 px; a clearer
  in-progress state (see question 4).
  *Built 2 December 2026.* Day in `--text-display`, card names in
  `--text-heading`, the strip's numbers in `--text-small`; cards and the
  strip on `--r-lg` and `--sp-4`, icon tiles 56 px on `--r-md`. In
  progress: the play button stays, ringed in the space's colour, with "In
  progress" under the name (the old 6 px dot is gone). Checked at 375 px,
  light and dark.
- [x] Routine screen: `--text-heading` title; the chips and Reorder go
  behind "⋯"; stripes gone; rows stay picture and name only, as a `.list`
  (question 2).
  *Built 2 December 2026.* Small decisions: the "⋯" now shows before a
  session has started too (what it is and where, and "Reorder
  exercises"); with a session it adds that line and a Reorder button.
  While reordering, "Done" takes the "⋯" place in the header. A finished
  session's "Done Wed 2 Dec" (or "Coming up" for a later day) stays on
  screen as a small line under the title, since it is not set-up.
  Exercises on their own share one list card; a superset or circuit gets
  its own card under a "Superset"/"Circuit" label. `Block` and `Pips`
  (`ui.tsx`) and the `.block*`, `.day-act` rules are gone; the root class
  is `session routine`, so `.list` no longer needs `:not(.session)`. The
  session screens' gutters are now the page's 16 px.
- [x] Exercise screen, "reps hero" (question 3), top to bottom: back and ⓘ;
  the name in `--text-display`; the sets as dots (done filled, to do as
  rings); reps as the one large number (`--text-number` or bigger) with
  large − and + either side and "reps" under it; weight as a smaller line,
  "− 12 kg +", with smaller buttons; one Log button at the bottom.
  Everything else (number of sets, rest, the note, the timer, "Last time",
  Finish exercise) moves under ⓘ or comes after Log. Both values start from
  last time, so most sets are one tap on Log. Exercises without weight or
  reps (time, distance, tick-off) get the same order: the value that
  changes most is the large one. Check each kind in the preview.
  *Built 2 December 2026.* Small decisions, made here:
  - The large number is reps (or rounds); for time and distance it is the
    time or the metres, with the weight (distance) as the small line. It
    is 72 px, a new `--text-hero` token used only here ("or bigger"). It
    sits in the middle of the free space, nearer the thumb.
  - The header is back and ⓘ only; a superset's "Superset, 1 of 2" is a
    small line in it. The session's name is no longer shown there.
    *Changed 2 December 2026, the owner's word after publishing:* an
    attached timer (an EMOM) must not be hidden under ⓘ, so an exercise
    with one keeps its one-tap timer button in the header, beside ⓘ.
    Choosing a format on the screen itself is for `exercise-methods.md`.
  - Beside the dots, "Set 2 of 3" in `--text-small` (", left" with
    sides, "· editing" for a logged set), since dots alone don't say
    which set is next. Tapping a dot picks that set, as the tiles did.
  - Under ⓘ, in order: what it is, Last time, "Same as last time, every
    set", Sets and Rest, the note, the timer (with a new Start/Show
    button, as the header's timer button is gone in set-by-set mode),
    then the cues, video and details. The sheet opens during a rest too.
  - The Log button says "Log" (or "Update set 2"), with what follows on
    its right ("then rest 1:00"). Its words come from `logLabel` in
    `SessionFlow.tsx`, so `rest-timer.md` step 2 changes one function.
  - The weight line is `LineStepper`, so `body-weight.md` can change its
    words. Left/Right chips stay under the dots for exercises done a side
    at a time.
  - Tick-off sessions keep their own screen (target tiles, timer card);
    only the name moved to `--text-display`. Their header keeps the
    session name and timer button.
  Checked at 375 px, light and dark: weight × reps, reps only in a
  superset, time, distance with weight, a side at a time, tick-off; Log
  and the rest that follows; the ⓘ sheet during a rest; a changed weight
  kept after leaving and coming back, and carried to the next set; a
  one-exercise session opened from Today and finished by "Finish
  exercise". Measured: type 14/16/20/34/72, weights 400/600/700, corners
  8/12/50%.

Done: on a usual visit each screen shows only what to do. Owner tries a
whole session on the phone.

*Overlaps (2 December 2026):* the Log button says "Rest" (`rest-timer.md`), the weight line "Body weight + 0 kg" (`body-weight.md`), and the screen by method (`exercise-methods.md`, which waits for this step).

### 4. Week and Plan

- [x] Week: `--text-title` header; day labels line up with the middle of
  their block; Rest as a `.note`-styled line.
- [x] Plan: pieces on `--r-md`; "Programmes" under its own label rather
  than "Routines"; the space rows as a `.list`.
- [x] Edit routine: the "needs kit" warning as a warning `.note`.

*Built 3 December 2026.* Week's whole section is on the tokens: the title
28/700, the range and half-width names 14, blocks on `--r-lg`. Each row
centres its day label (`align-items: center`), so the label sits on the
middle of its block however tall the block grows; the date always takes a
30 px circle, filled only for today. Rest is a grey note strip (`--surface-2`,
`--r-md`, 12 × 16, 20 px icon), one per empty day. Plan on the phone:
pieces and the week card on the tokens; the space folds keep their unfold
behaviour but now use the list card's measurements (52 px rows, 12 × 16,
hairlines between). Programmes left the folds for a section of their own
(label with a "+", then a `.list` of programmes with progress or
"Active"; with none, a note: "Optional: a plan that changes week by
week."). The wide workspace is unchanged (out of scope). Edit routine's
kit warning is `Note warn` with the info icon, on the phone and in the wide
workspace; `.kit-warning` is gone. Checked at 375 px, light and dark
(Week, Plan with a space open and with and without a programme, Edit
routine with a missing-kit exercise) and the warning at 1200 px; 323 tests
and the build pass.

### 5. Timer, Review, Library, Settings

- [x] Timer: saved timers as a `.list`; "New" tiles fit their labels.
- [x] Review: stat tiles on one grid with no orphan; a stat with no data
  ("–") is left out.
- [x] Library: notes and empty states as `.note`.
- [x] Settings: `--text-heading` title; cards on the tokens.

*Built 3 December 2026.* Small decisions:
- **Timer:** the saved timers keep their own markup (a row with an edit
  button and a play button) but take the list card's measurements (52 px
  rows, 12 × 16, hairlines in `--line`). The New tiles are two to a row
  with the icon beside the label, at body size, so "Countdown" fits on any
  phone; the small-phone shrink rule is gone.
- **Review:** Average RPE and Volume lifted are left out when there is
  nothing behind them (Distance already was). Any odd last tile spans the
  row (`.stat-grid > .stat:last-child:nth-child(odd)`), so no lone tile.
  Tiles are cards now (shadow, no border), values 20/700, labels 14.
- **Library:** an empty "My notes" is a note saying what goes there, not
  an empty card; "Books and resources" ends with one info note (with the
  "list books" hint while there are none). A note's own page shows its
  text in a `.note` box, at body size since it is read in full. The
  `Note` component is imported as `InfoNote` there, as the database has
  a `Note` type.
- **Settings:** the title and cards were already on the tokens (step 1).
  What was off-scale on it were shared form parts, now on the tokens
  everywhere: field labels 14/600, inputs and number fields `--r-md`
  with body-size text (number fields 600), the unit 12, badges 12/600.
  The Rest alarm test card is left alone (it is temporary); its `.seg`
  buttons are for the sweep.
Checked at 375 px, light and dark: Timer with a saved timer, Review (four
tiles, no "–"), Library empty and with a note, a note's page, Settings top
and bottom (measured: type 12/14/16/20, weights 400/600, corners 8/12/16/
pill, outside the alarm card); 323 tests and the build pass.

### 6. Sweep

- [x] Every remaining `font-size`, `border-radius` and padding in px in
  `styles.css` either uses a token or carries a comment saying why not.
- [x] Contrast check, light and dark, every text at least 4.5 : 1, as in the
  tidy-up.

Done: the measure on every main screen shows at most the seven type sizes,
three weights and four radii.

*Built 3 December 2026.* Small decisions:
- **Dead rules removed first** (40 rules, about 270 lines): the old hero,
  ticks, slots, set rows, checklist and others that no screen uses.
- **The mapping**, applied by a script over the whole file. Type: under
  13 px to `--text-label`, to 15 to `--text-small`, to 18 to `--text-body`,
  to 24 to `--text-heading`, to 32 to `--text-title`, 40 to 48 to
  `--text-number`. Weights: 400 and 500 to 400 (the name in Edit
  routine's list to 600, as names are elsewhere); 560 to 650 to 600; 680
  to 750 to 700. Corners: 3 px or less to `--r-pill` (thin bars), 8 to 9
  to `--r-sm`, 10 to 14 to `--r-md`, 16 to 26 to `--r-lg` (buttons
  `--r-md`), 99 and 999 to `--r-pill`. Padding, each px value: up to 5 to
  `--sp-1`, 6 to 8 to `--sp-2`, 10 to 13 to `--sp-3`, 14 to 18 to
  `--sp-4`, 20 to 26 to `--sp-5`, 28 to 32 to `--sp-6`. So some notes and
  bars are a few px roomier (10 became 12, 14 became 16).
- **Kept off the scale, each with a comment:** the three clocks that grow
  with the screen (timer, rest ring, a route's big number), a grouped
  item's 4 px corner, and paddings that line things up (room for a
  unit, a bullet indent, the tab bar's room, the wide editor's foot).
- `--radius` is gone; the `large` prop on `Page` is gone; the `.seg`
  buttons are on the tokens (`--r-sm` inside `--r-md`, small text).

Checked at 375 px, light and dark, by a measure over 18 screens (Today,
Week, Plan, Review, Timer, Library, Settings, Exercises, an exercise,
the routine, Edit routine, a space, History, Calendar, More, Passes, a
day): type 12/14/16/20/28/34/48 (and the reps hero, 72), weights
400/600/700, corners 8/12/16/pill and circles; every text at least
4.5 : 1 in both modes. 323 tests and the build pass.

## How it's checked

- Each step: before and after screenshots at 375 px, light and dark; the
  measuring script; `npm test`; `npm run build`.
- No new automated tests: this is looks only. If step 3's target line
  needs new logic, it goes in `src/lib` with a test.
- The real check is the owner on the phone after each published step. What
  should feel different: the screens look like one app; a usual visit shows
  less, and nothing needed is further away.
- A step isn't done while a check it touches fails, unless the owner
  accepts that in writing in `STATUS.md`.

## Design questions (the owner's call)

Asked one at a time, with mock-ups; answers recorded here.

1. **How far should the phone go towards "do only"?** *Answered 1
   December 2026:* the phone's tab bar shows **Today, Timer, More**; More
   holds Plan, Review, Library and Settings. On the phone, adding and
   editing exercises is mostly for impromptu sessions; routines are
   secondary there and mostly edited on the computer. (Step 2 below. The
   owner's note on routines changing from the day's session is under
   "Ideas noticed": it is logging behaviour, not looks.)
2. **What each row on the routine screen shows.** *Answered:* names only.
   Doing one exercise, the others' numbers are noise; the list is for
   picking the next one.
3. **The exercise screen's order of importance.** *Answered:* "reps hero".
   The owner's reasoning: reps are what change most, so they are
   privileged; weight next; sets rarely change, so they are smallest. The
   screen should be as minimal as possible, focused on the one exercise.
4. **In progress on Today's card.** *Answered:* the play button stays,
   with a ring round it in the space's colour, and "In progress" in
   `--text-small` `--muted` under the name.

All four questions are answered (1 December 2026).

## Out of scope

- Colours, the app icon and the font (settled in the tidy-up).
- The wide Plan workspace's layout.
- Review's chart layouts (they pick up the tokens only).
- New features. The Timer's dark panel and Today's large weekday stay as
  approved on the canvas.

## Ideas noticed

- **Core:** there is no `docs/prd.md`. "The phone is for doing, the
  computer is for setting up" is a product rule worth writing into one,
  with the tiers, before more passes like this.
- **Core (the owner's words, 1 December 2026):** routines are changed by
  the day's session. Small differences carry forward on their own (do
  different reps, and next time shows what you did). A more structured
  change asks "Make this change to the routine?". Today the exercise screen
  writes sets, reps, load, rest and the note back to the routine without
  asking, so this changes how logging works (`src/lib/logging.ts`). It
  needs its own plan, and deciding which changes count as "structured".
  *Planned:* `routine-from-day.md` (only swap, add and remove ask).
- **Later:** splitting `styles.css` (5,081 lines) into one file per screen.
