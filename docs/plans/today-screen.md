# Today as the front page, and a quiet exercise list

Set by the owner on 28 November 2026.

**Why.** Nine times out of ten the app is opened to see what today's session
is. So: open the app, see today, tap it, tap an exercise, log it. Everything
else is one tap away, not on the screen.

## Steps

### 1. Today is the front page

- [x] Pure helper `todaysCells(routines, workouts, today)` in `src/lib/today.ts`:
  today's column of `scheduleWeek`, so the ticks mean exactly what the Week
  page's ticks mean.
- [x] The midnight-and-wake-up check moves out of `useToday` into
  `watchDay()` in `src/lib/today.ts`, so it can be tested with fake timers.
  `useToday` keeps working the same way for the Week page.
- [x] `src/screens/Today.tsx` at `/`: the date as a quiet heading, a clear
  "Week" link, then one large card per routine scheduled today (big activity
  icon, name, a tick when done, a pulsing dot when in progress). Nothing
  planned → "Nothing planned today" and a link to the week. A session started
  from a space today still shows a Resume bar.
- [x] The old front page (`Home.tsx`) becomes `Week.tsx` at `/week`, unchanged
  apart from its title and a back arrow to Today.
- [x] The first tab is called "Today"; it stays lit on `/week` and `/day/...`.

Done: the app opens on Today; tapping a card opens `/day/:date/:routineId`.

### 2. The routine screen: names and pictures only

- [x] Each row shows the exercise's pictogram (`pictureOf` + `ExercisePicture`)
  and its name. The tick for a finished exercise stays; the "last time" lines,
  set pips and targets go.
- [x] A quiet "Reorder" button switches the list to reorder mode: a drag
  handle on each row (pointer events, so touch and mouse both work; the
  handle alone has `touch-action: none`) and Move up / Move down buttons.
  Taps on rows do nothing in that mode, so a tap never becomes a drag.
- [x] The order is worked out with `moveItemTo` from `src/lib/logging.ts`, the
  same function the Plan workspace's drag uses, and saved by a new
  `reorderItems()` to the routine (future weeks) and to the open session, if
  there is one. A new pure `followOrder()` applies one order to the other
  list, which may have exercises the other lacks.
- [x] The drop position uses the same rule as the Plan workspace (above or
  below the middle of a row), moved into `dropSlot()` so both can share it.

Why not the Plan workspace's drag code as it is: it uses the browser's
built-in drag and drop, which phones do not start from a touch. Pointer events
work for both.

### 3. The exercise screen

- [x] "Last time" (date and sets) shows under the exercise name, not only in
  the ⓘ sheet. "Same as last time" stays as a one-tap button.
- [x] `Exercise.timerId?: string`, optional and unindexed (no new database
  version), pointing at a saved timer.
- [x] A timer button in the exercise screen's header:
  - attached → starts that timer at once through the timer context, the way
    the Timer tab does (same get-ready countdown);
  - none, or the timer was deleted → opens the Timer tab's own new-timer form
    (`Builder`, now exported), named after the exercise; Save (or Start)
    creates the timer and attaches it.
- [x] "Timer" in the ⓘ sheet (and under the tick-off view) shows the attached
  timer with Change (pick another saved one, or make a new one) and Detach.
- [x] Pure helpers in `src/lib/exerciseTimer.ts`; database changes
  (`attachTimer`, `createTimerFor`) in `src/actions.ts`.
- [x] Added while checking: the session screens cover the floating timer
  pill, so a timer started there ran out of sight. A slim timer bar
  (`TimerBar`) now shows it inside the routine and exercise screens; tap it
  for the Timer tab, × to stop. The timer button waits until the saved
  timers have loaded, so a quick tap never offers a new timer by mistake.
- [x] Passes and Track, reached from the Week page's +, go back to the Week
  page.

## Tests

- [x] Choosing today's routines; the midnight rollover and the wake-up check.
- [x] Reorder: `followOrder`, `dropSlot`, and `reorderItems` saving to the
  routine and the session.
- [x] Timer: attach, start, detach, and a deleted (dangling) timer.

## Checked at 375 px

- [x] Opens on Today with only the day's card(s).
- [x] The card opens a bare list of names and pictures.
- [x] Reordering works and survives a reload (mouse drag, Move down, and a
  scripted touch drag; not yet with a real finger on a phone).
- [x] Tapping an exercise shows the inputs.
- [x] The timer button attaches and starts a timer; a second visit starts it
  directly.

## Left out on purpose

- Plan, Review and Library screens.
- Any data change beyond `Exercise.timerId`.
- Reordering in the session's ⋯ sheet stays as it was (session only).
