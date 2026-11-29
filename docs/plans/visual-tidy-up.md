# Visual tidy-up: calmer colours, fewer words

Set by the owner on 28 November 2026. The mock-ups are on the design canvas
"Training Log tidy-up" (claude.ai, private to the owner): Today, Today on a
rest day, Week, Plan, Edit routine, Timer, and a colours and type sheet.

**Why.** The app works, but it looks home-made: the cream and terracotta
palette is muddy, the post-it notes are fussy, the Timer tiles are uneven,
and almost every screen explains itself in a sentence nobody needs. The aim
is a screen that explains itself: if a button, icon or heading already says
it, the sentence goes.

**Rules for this work**

- Looks only. No change to what is stored, so no new database version.
- Keep the phone's own font (`system-ui`). The mock-ups use Inter, which
  looks almost the same as the iPhone font; loading a web font would break
  "nothing leaves the device".
- Every colour comes from a token in `:root` (light and dark), never a hex
  in a rule. Text keeps a contrast of at least 4.5 : 1.
- Each step is published on its own, so the phone gets better a step at a
  time. Work on `further-development`; merge to `main` to publish.

## Steps

### 1. New colours

- [x] New tokens in `src/styles.css` `:root`, light and dark, from the
  colours sheet: ground `#F4F5F7`, surface `#FFFFFF`, surface-2 `#ECEEF2`,
  ink `#14171C`, muted `#5E6573`, line `#E2E5EA`, done `#1F7A55`; dark ground
  `#0F1114`, surface `#1A1D22`, ink `#F2F3F5`, muted `#9AA1AD`. The accent
  becomes ink (see "Decided by the owner").
- [x] The app icon becomes an ink tile with a white kettlebell; run
  `npm run icons`.
- [x] Replace the 54 hard-coded hex colours in `styles.css` with tokens.
- [x] New space colours in `SPACE_COLORS` (`src/db/schema.ts`): cobalt
  `#3456D1`, teal `#0E8576`, violet `#7A4CC2`, amber `#B4740A`, rose, slate.
  Each has a pale tint for block backgrounds (`color-mix`, no stored value).
- [x] Spaces already on people's phones keep their stored colour. A pure
  `displayColour(stored)` in `src/lib/colours.ts` maps each old palette
  colour to its new partner (terracotta → cobalt, blue → teal, and so on)
  and passes any other colour through. Screens use it wherever they read
  `space.color`. Picking a colour in Spaces saves a new one. Test beside it.
- [x] `theme-color` in `index.html` and `vite.config.ts` follow the new
  ground colours.

Done: no cream or terracotta left anywhere; dark mode still reads well;
`npm test` and `npm run build` pass.

**Built 28 November 2026.** Notes for later steps:

- Old colours map: terracotta → cobalt, blue → teal, purple → violet,
  ochre → amber, grey → slate, green → rose (green now means done). Rose is
  `#C2366B`, slate `#5B6676`.
- Rules read the space colour through `--tone` (fills, borders, icons) and
  `--tone-text` (words). Light mode darkens words a little so teal and amber
  reach 4.5 : 1; dark mode lifts both towards white, as on the colours sheet.
- `--faint` is for chevrons, handles and placeholders only; small labels
  that are read use `--muted`. Done and warning words use `--ok-ink` and
  `--warn-ink`.
- Routes on the map use fixed `--route` colours (cobalt line, green start),
  as the map pictures are light in both modes.
- Every text element on Today, Week, Plan, Review, Timer, Library, Settings,
  Calendar and History was measured in the preview, light and dark: all at
  least 4.5 : 1. The Week post-it notes still exist (step 3 replaces them).


### 2. Today

- [x] A week strip under the date: seven days, today in a filled circle, a
  dot per routine (solid when done, a ring when not). The whole strip opens
  Week. A pure `weekStrip(routines, workouts, monday)` in `src/lib/today.ts`
  gives each day its dots, built on `scheduleWeek`, with tests.
- [x] The "Week" button and the "See the week" link go.
- [x] Cards: icon in a tinted square, the name, and on the right a play
  button (not started), a tick (done) or the in-progress dot. No other text.
- [x] Nothing planned: one grey "Rest day" panel with the rest icon.
- [x] The "+" becomes a dashed full-width slot under the cards.
- [x] Settings moves here, as a quiet icon top right.
- [x] Find out why "See the week" showed nothing on the phone. Likely the
  Week page saying "Nothing repeats yet" when no routine has days set;
  otherwise a real bug, to fix here.

Done: Today matches the canvas board; tapping the strip opens Week.

**Built 28 November 2026.** Notes for later steps:

- `weekStrip` returns each day's date and a dot per routine (`spaceId`,
  `state`, `done`); the screen colours the dots. Only finished sessions fill
  a dot; in progress and skipped stay rings. One-offs get no dot.
- Today draws its own header (weekday large, "28 November" under it, the
  Settings icon) instead of `Page`, so the date can be two lines. New date
  helpers `weekdayLong` and `dayMonth` in `src/lib/dates.ts`, tested.
- One-off cards now look exactly like the scheduled ones (no "One-off"
  label; the screen reader still hears it). The Rest day panel shows only
  when there are no cards and no one-offs.
- Avoid the class name `empty` inside new components: a global `.empty`
  rule (padding, centred text) already exists in `styles.css`.
- "See the week showed nothing": not a code bug. With no routine set to
  repeat, Week shows only "Nothing repeats yet…" under a large heading,
  which reads as an empty page. Programmes never appear on Week either. For
  step 3: when nothing repeats, still show the seven days as Rest rows with
  one short line pointing to Plan.
- Week still has its own Settings button and "+" sheet; step 3 removes them.
- Measured in the preview: every text on Today at least 5.4 : 1 in light,
  6.5 : 1 in dark.

### 3. Week

- [x] The post-it notes become straight blocks, one row per day: day name and
  date on the left, the space's tint behind each routine, a tick when done,
  a dashed outline when skipped, the in-progress dot. No tilt, no folded
  corner, no shadow.
- [x] Rest days are a quiet line: the rest icon and "Rest".
- [x] The Week "+" sheet (gym pass, track a route, a space) moves into
  Today's "+" sheet, so there is one "+" for everything. Week keeps only
  back and the two week arrows; Settings has moved to Today.

Done: Week matches the canvas board; nothing on Week is lost, only moved.

**Built 29 November 2026.** Notes for later steps:

- As on the canvas board, a block is tinted only once it is done; still to
  do (and in progress) it is the surface with a 1.5px outline in its space's
  colour; skipped is a grey dashed outline. Two or more routines on a day sit
  two to a row, names stopping at two lines (the full name is in the label).
- Week draws its own header (back, "Week" with the range under it, the two
  arrows in one pill) instead of `Page`, like Today. Classes: `week-head`,
  `week-arrows`, `wk-row`, `wk-date`, `wk-block`, `wk-rest-line`.
- The wide-screen seven-column week is gone: Week is the same rows on every
  width.
- Nothing set to repeat: the seven days show as Rest, under one line "Choose
  the days a routine repeats on in Plan."
- Today's "+" sheet is now titled "Something else" (button label "Start
  something else"). Under the quick session and routines, a "More" group
  holds Gym pass, Track a run, walk or ride, and each space, moved from Week
  with their sub-lines unchanged (step 7 can judge those).
- Measured in the preview: every text on Week at least 5.37 : 1 in light,
  7.27 : 1 in dark.

### 4. Plan

- [x] The sentence under the heading goes ("What the Week screen shows…").
- [x] The week as jigsaw pieces: each day a grey label piece, each routine a
  tinted piece with a small round tab that plugs into the piece before it.
  An empty day is one dashed "+" piece; a day with routines ends in a small
  dashed "+". Tapping a routine opens the move sheet as now.
- [x] Routines are folded into their spaces: one row per space (icon, name,
  how many routines). Tap to open it; one open at a time. Inside: each
  routine with its days ("Mon", "Thu"), then a dashed "+" that makes a new
  routine already in that space, so "Where does it happen?" is not asked.
- [x] Programmes become one folded row the same way.
- [x] The move sheet loses "On Monday, every week."

Done: Plan matches the canvas board on a phone. The wide workspace (960px and
over) only gets the new colours.

**Built 29 November 2026.** Notes for later steps:

- The phone and the wide workspace now draw different bodies in
  `src/screens/Plan.tsx`: the phone gets `JigsawWeek` and `FoldedLists`; the
  workspace (`embedded`) keeps the old week list, routine list,
  `SpacesSection` and programme list. Only the sentence went from both. The
  sheets (move, add to a day, pick a space) are shared.
- Classes: `jig-week`, `jig-day`, `jig-label`, `jig-run`, `jig-piece`,
  `jig-tab`, `jig-add` (`.wide` on an empty day); `fold-list`, `fold`,
  `fold-head`, `fold-ico` (`.plain` for grey), `fold-body`, `fold-item`,
  `fi-name`, `fi-meta`, `fold-tail`, `fold-add`, `fold-space`. A piece's tint
  is `--tint` (tone 13% into surface), shared by the piece and its tab.
- A day with three or more routines wraps onto a second line (two pieces to
  a line), the day label stretching beside both, instead of squeezing names
  to nothing. Not on the canvas, which only shows two.
- Which fold is open is kept in memory while the app is open, so coming
  back from a routine finds the same space open. Nothing is stored. All
  start closed (the canvas shows Gym open only to show the idea).
- The canvas has no Spaces section, so its jobs moved: an open space ends
  with its dashed "+" and a small "⋯" square that opens the space's own
  page (kit, colour, sessions, delete); "New space" is a last grey row in the
  card. Routines whose space has gone show under a grey "No space" fold. The
  "last trained" line on the old space cards is gone from the phone Plan.
- Programmes fold shows each programme with "Active" (green) or "2 of 12";
  its "+" still asks which space when there is more than one. "Where does it
  happen?" stays in that sheet and in "New routine on Mondays" (step 7 can
  judge it).
- Measured in the preview: every text on Plan at least 5.37 : 1 in light,
  6.5 : 1 in dark. Not tried with a real finger.

### 5. Edit routine

- [x] "Repeats on" is the seven day buttons only; both sentences under them
  go. Selected days are filled ink.
- [x] The "Shown on the Week screen" / "Guessed from the name" hint goes.
- [x] Space becomes a row of chips instead of a drop-down; Logging style a
  two-part switch (Sets | Whole session).
- [x] The routine's icon sits beside its name at the top.

Done: Edit routine matches the canvas board; no sentence explains a control.

**Built 29 November 2026.** Notes for later steps:

- The phone screen (`src/screens/RoutineEdit.tsx`) draws its own header:
  back on the left, "⋯" on the right, no "Edit routine" title. Under it the
  icon in a tinted square (tap it for a sheet of icons) beside the name as a
  large input, then one card with Space, Repeats on and Logging.
- Space chips: the chosen one is filled with `--tone-text` and lettered in
  `--accent-ink`, so all six colours pass in both modes (lowest 5.71 : 1,
  amber in light). Day buttons are round, filled ink when on. The switch
  is `.seg` (two buttons, the chosen one raised), free for Timer to reuse.
- Exercises are rows of picture, name and summary ("3 × 10") with a dashed
  "+" under them. The up and down arrows are gone from the rows: "Reorder
  exercises" in the "⋯" sheet (two or more exercises) shows them, with Done
  at the bottom. Duplicate and Delete also moved into that sheet. A row
  short of kit keeps its amber edge and says "Needs …" on the right; the
  warning line above the list stays.
- "Description / prescription" stays, as a field under the exercises (not
  on the canvas; step 7 can judge its label).
- The wide workspace keeps its layout, but its settings use the same new
  controls (space chips, round days, the switch) and lost the same
  sentences. Its Activity picker stays as a field there.
- Classes: `re-head`, `re-title`, `re-ico`, `re-name`, `re-settings`,
  `re-spaces`, `re-space`, `re-days`, `re-day`, `re-style`, `seg`,
  `re-list`, `re-row`, `re-open`, `re-ex`, `re-meta`, `re-tail`, `re-add`.
- Measured in the preview: every text at least 5.37 : 1 in light, 6.5 : 1
  in dark. Reorder, the "⋯" sheet and the icon sheet were tried there.

### 6. Timer

- [x] Top: a ready stopwatch, a dark panel with `0:00.0` and a round start
  button. One tap starts it, as now.
- [x] Then "Saved": every saved timer as a row (kind icon, name, a short
  summary such as "20s on · 10s off · ×8") with its own play button, so a
  saved timer is one tap, not two. Tapping the row edits it.
- [x] Then "New": four equal tiles (Intervals, EMOM, AMRAP, Countdown) that
  open the new-timer form for that kind. The kind sheet goes.
- [x] Sentences go: "Tap a kind of timer…", "Tap one to start it…", and the
  stopwatch and AMRAP explanations on the running screen.

Done: Timer matches the canvas board.

**Built 29 November 2026.** Notes for later steps:

- The summary on each row comes from a new pure `shortSpec(spec)` in
  `src/lib/timer.ts`, tested in the new `src/lib/timer.test.ts`: "20s on ·
  10s off · ×8", "EMOM · 12 min" (every 60s) or "EMOM · every 1:30 · ×8",
  "AMRAP · 10 min", "Countdown · 1:30". `describeSpec` is unchanged and still
  used in the new-timer form and on the exercise screens.
- The whole stopwatch panel is one button ("Start stopwatch"). It stays
  dark in both modes through three new tokens: `--panel`, `--on-panel`,
  `--panel-muted` (dark mode: a raised grey, `#24282f`, with light text).
- Reordering saved timers, which lived in the kind sheet, is now a
  "Reorder" link beside "Saved" (two or more timers), with arrows on the
  rows and "Done". It reorders the whole list, not one kind at a time.
  Duplicate and Delete stay in the edit form, as before.
- The two explanations were in the new-timer form, not the running screen:
  the stopwatch one ("Counts up from zero…") and the AMRAP one ("As many
  rounds as possible…"). Both are gone. The options sheet's sentences and
  "N left in total" on the running screen stay for step 7.
- The "New" tile icons are ink (the accent), not the canvas's cobalt, as
  cobalt belongs to spaces. Labels shrink a little below 360px so
  "Countdown" fits.
- Old classes `timer-kinds`, `timer-kind`, `tk-ico`, `tk-text` are gone; new
  ones are `sw-panel`, `sw-text`, `sw-label`, `sw-clock`, `sw-go`,
  `saved-timers`, `st-row`, `st-open`, `st-ico`, `st-text`, `st-play`,
  `new-timers`, `nt-tile`.
- Measured in the preview: every text at least 5.37 : 1 in light, 6.5 : 1
  in dark. Play on a row, the stopwatch panel, Reorder and edit were tried
  there.

### 7. Sweep the rest for words

- [x] List every helper sentence left in `src/screens` (about 100 `sub`
  paragraphs and hints today) with a suggestion for each: cut, shorten or
  keep. A lower-model subagent can make the list; the main model checks it.
  Done 29 November 2026: `docs/plans/word-sweep.md`, 79 numbered changes
  and about 75 kept.
- [x] The owner picks; then make the cuts.
- [x] Keep: warnings (kit a space does not have), empty states that say what
  to do next, and anything about where data goes.

Done: the owner has been through the list and the agreed cuts are in.

**Built 29 November 2026.** The owner chose all 79 changes in
`docs/plans/word-sweep.md`. A Sonnet subagent made the edits in 21 files
under `src/screens`; every changed line was read on Opus. Beyond the words:
the space-picking sheet in Plan is now titled "Which space?"; the toasts
that only repeated what the screen shows are gone (routine moved, timer
saved, pass saved, route added, weeks copied, and so on); a pass with no
note shows nothing under its code. No test asserted on the old text.

## Decided by the owner (28 November 2026)

- **App icon: ink.** An ink tile (`#14171C`) with the kettlebell in white,
  in `public/icon.svg`, then `npm run icons`. Part of step 1.
- **Accent: ink.** Selected chips, today's date and primary buttons are ink
  (white on dark in dark mode); space colours do the rest. No separate brand
  colour; links use ink with an underline.

## Left out on purpose

- No change to stored data or the database.
- No new font.
- The wide Plan workspace keeps its layout (colours only).
- Review's charts keep their layout; they pick up the new tokens.
- The exercise and routine-running screens keep their layout; they get the
  new colours in step 1 and their sentences in step 7.
