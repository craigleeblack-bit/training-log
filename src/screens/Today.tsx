import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type Exercise, type Routine, type Space } from '../db/schema';
import type { WeekCell } from '../db/queries';
import { dayMonth, parseIso, weekRangeLabel, weekStart, weekdayIndex, weekdayLong } from '../lib/dates';
import { activityLabel, activityOf, knownActivity, spaceIconOf, type ActivityKey as Activity } from '../lib/activities';
import { oneOffs, sessionPath, todaysCells, weekStrip, type StripDay } from '../lib/today';
import { startWorkout } from '../actions';
import { useToday } from '../useToday';
import { useTrack } from '../trackContext';
import { ActivityIcon, SpaceIcon } from '../icons';
import { Icon, Sheet, useBusy } from '../ui';
import { displayColour } from '../lib/colours';
import { ExercisePicker } from './RoutineEdit';
import { useWide } from '../useWide';

const STATE_WORD: Record<WeekCell['state'], string> = { open: '', done: ', done', skipped: ', skipped', resume: ', in progress' };

/**
 * The "+" sheet: everything off the schedule. A single exercise, or any routine, run once; neither
 * touches the routine or the weekly schedule (that is Plan's job),
 * and a routine on today's schedule counts for today's card (`startWorkout`). Then the gym pass,
 * tracking a route, and each space, which used to be on the Week page.
 */
function OneOffSheet({ spaces, routines, onClose }: { spaces: Space[]; routines: Routine[]; onClose: () => void }) {
  const nav = useNavigate();
  const [picking, setPicking] = useState(false);
  const spaceById = new Map(spaces.map((s) => [s.id, s]));
  const spaceOrder = new Map(spaces.map((s, i) => [s.id, i]));
  // A single exercise on the week is stored as a routine, but it is not listed here: it has its own row.
  const sorted = routines.filter((r) => !r.single).sort(
    (a, b) => (spaceOrder.get(a.spaceId) ?? 99) - (spaceOrder.get(b.spaceId) ?? 99) || a.order - b.order || a.name.localeCompare(b.name),
  );

  // One session per tap, however fast the taps: later ones are ignored while the first saves.
  const { busy, run } = useBusy();
  const go = run(async (start: () => Promise<string>) => {
    const workoutId = await start();
    onClose();
    nav(`/workout/${workoutId}`);
  });
  // A single exercise goes straight to its inputs, skipping the one-item list. Back comes here.
  const goSingle = run(async (exercise: Exercise) => {
    const workoutId = await startWorkout({ exercise });
    const item = (await db.workouts.get(workoutId))?.items[0];
    onClose();
    nav(item ? `/workout/${workoutId}/exercise/${item.id}` : `/workout/${workoutId}`);
  });

  // Choosing the exercise takes the sheet's place; closing it comes back to this sheet.
  if (picking) return <ExercisePicker title="Single exercise" onClose={() => setPicking(false)} onPick={(e) => void goSingle(e)} />;

  return (
    <Sheet title="Something else" onClose={onClose}>
      <p className="sub">Just for today; your plan is unchanged.</p>
      {/* A single exercise goes in the first space, or a new "Home" on a fresh install (startWorkout).
          "Quick session" (an empty session by name) was here until 2 December 2026. */}
      <div className="card flush">
        <button className="row" disabled={busy} onClick={() => setPicking(true)}>
          {Icon.plus}
          <div className="grow">
            <div className="title">Single exercise</div>
          </div>
          {Icon.chevRight}
        </button>
      </div>
      {sorted.length > 0 && (
        <>
          <div className="group-label">Or a routine</div>
          <div className="card flush">
            {sorted.map((r) => {
              const space = spaceById.get(r.spaceId);
              const a = activityOf(undefined, r, { space: space?.name });
              return (
                <button
                  key={r.id}
                  className="row"
                  style={{ ['--space' as string]: displayColour(space?.color) }}
                  disabled={busy}
                  onClick={() => void go(() => startWorkout({ spaceId: r.spaceId, routine: r, activity: a }))}
                >
                  <span className="space-ico">{ActivityIcon[a]}</span>
                  <div className="grow">
                    <div className="title">{r.name}</div>
                    {space && <div className="sub">{space.name}</div>}
                  </div>
                  {Icon.chevRight}
                </button>
              );
            })}
          </div>
        </>
      )}

      {/* Off the schedule altogether (moved here from the Week page, so there is one "+"). */}
      <div className="group-label">More</div>
      <div className="card flush">
        <Link to="/pass" className="row">
          {Icon.pass}
          <div className="grow">
            <div className="title">Gym pass</div>
          </div>
          {Icon.chevRight}
        </Link>
        <Link to="/track/new" className="row">
          {Icon.route}
          <div className="grow">
            <div className="title">Track a run, walk or ride</div>
          </div>
          {Icon.chevRight}
        </Link>
        {spaces.map((s) => (
          <Link key={s.id} to={`/space/${s.id}`} className="row" style={{ ['--space' as string]: displayColour(s.color) }}>
            <span className="space-ico">{SpaceIcon[spaceIconOf(s)]}</span>
            <div className="grow">
              <div className="title">{s.name}</div>
            </div>
            {Icon.chevRight}
          </Link>
        ))}
      </div>
    </Sheet>
  );
}


const DAY_LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

/**
 * The week strip under the date: Monday to Sunday, today in a filled circle, and a dot for each
 * routine on that day (solid when done, a ring when not). The whole strip is one link to Week.
 */
function WeekStrip({ days, today, spaceById }: { days: StripDay[]; today: string; spaceById: Map<string, Space> }) {
  return (
    <Link to="/week" className="week-strip" aria-label={`This week, ${weekRangeLabel(days[0].date)}`}>
      {days.map((d) => (
        <span key={d.date} className={`ws-day${d.date === today ? ' today' : ''}${d.dots.length ? '' : ' ws-rest'}`} aria-hidden="true">
          <span className="ws-letter">{DAY_LETTERS[d.day]}</span>
          <span className="ws-num">{parseIso(d.date).getDate()}</span>
          <span className="ws-dots">
            {d.dots.map((dot) => (
              <span
                key={dot.routineId}
                className={`ws-dot${dot.done ? ' done' : ''}`}
                style={{ ['--space' as string]: displayColour(spaceById.get(dot.spaceId)?.color) }}
              />
            ))}
          </span>
        </span>
      ))}
    </Link>
  );
}

/**
 * What sits on the right of a card: a play button, a tick, or a dash (skipped). In progress keeps
 * the play button with a ring round it in the space's colour (design review, question 4).
 */
function CardMark({ state }: { state: WeekCell['state'] }) {
  if (state === 'done') return <span className="tc-mark done">{Icon.check}</span>;
  if (state === 'skipped') return <span className="tc-mark skipped">{Icon.dash}</span>;
  return <span className={`tc-mark play${state === 'resume' ? ' resume' : ''}`}>{Icon.play}</span>;
}

/**
 * The front page (`/`): today and nothing else. The date and the week strip, one card per routine
 * scheduled today, then today's one-off sessions, then a dashed "+" for another. It moves on by
 * itself at midnight and when the app comes back on screen (`useToday`).
 */
export default function Today() {
  const today = useToday();
  // On the phone Settings lives under More; on a wide window it stays here.
  const wide = useWide();
  const { recording } = useTrack();
  const [adding, setAdding] = useState(false);
  const nav = useNavigate();
  // One session per tap on a one-exercise card, however fast the taps.
  const { run } = useBusy();
  const startOnce = run(async (start: () => Promise<void>) => start());

  const data = useLiveQuery(async () => {
    const [spaces, routines, workouts] = await Promise.all([db.spaces.orderBy('order').toArray(), db.routines.toArray(), db.workouts.toArray()]);
    return { spaces, routines, workouts };
  }, []);

  if (!data) return null;
  const { spaces, routines, workouts } = data;
  const spaceById = new Map(spaces.map((s) => [s.id, s]));
  const routineById = new Map(routines.map((r) => [r.id, r]));
  const cells = todaysCells(routines, workouts, today);
  const extras = oneOffs(routines, workouts, today);
  const strip = weekStrip(routines, workouts, weekStart(today));
  // A fresh install: nothing planned and nothing ever logged.
  const firstRun = !routines.length && !workouts.length;

  /** One card: the icon in a tinted square, the name, and its mark on the right. `go` replaces the link. */
  const card = (
    key: string,
    to: string,
    name: string,
    a: Activity,
    state: WeekCell['state'],
    color: string | undefined,
    label: string,
    go?: () => void,
  ) => (
    <Link
      key={key}
      to={to}
      className={`today-card ${state}`}
      style={{ ['--space' as string]: displayColour(color) }}
      aria-label={label}
      onClick={go && ((e) => (e.preventDefault(), go()))}
    >
      <span className="tc-ico">{ActivityIcon[a]}</span>
      <span className="tc-text">
        <b>{name}</b>
        {state === 'resume' && <small>In progress</small>}
      </span>
      <CardMark state={state} />
    </Link>
  );

  return (
    <>
      <header className="header today-head">
        <div className="titles">
          <h1>{weekdayLong(today)}</h1>
          <p className="today-date">{dayMonth(today)}</p>
        </div>
        {wide && (
          <Link to="/settings" className="icon-btn quiet" aria-label="Settings">
            {Icon.settings}
          </Link>
        )}
      </header>
      <main className="content">
        <WeekStrip days={strip} today={today} spaceById={spaceById} />

        <div className="today-cards">
          {cells.map((c) => {
            const space = spaceById.get(c.routine.spaceId);
            const a = activityOf(undefined, c.routine, { space: space?.name });
            // A session already going opens like a one-off; a one-exercise routine not started yet
            // starts on the tap and opens its exercise; anything else shows the routine's list.
            const to = c.workout ? sessionPath(c.workout) : `/day/${today}/${c.routine.id}`;
            const startSole =
              !c.workout && c.routine.items.length === 1
                ? () =>
                    void startOnce(async () => {
                      const id = await startWorkout({ spaceId: c.routine.spaceId, routine: c.routine, activity: a, scheduleDay: weekdayIndex(today) });
                      const w = await db.workouts.get(id);
                      if (w) nav(sessionPath(w));
                    })
                : undefined;
            return card(c.routine.id, to, c.routine.name, a, c.state, space?.color, `${c.routine.name}, ${activityLabel(a)}${STATE_WORD[c.state]}`, startSole);
          })}

          {/* Today's one-offs look the same; a run still being recorded opens its recording. */}
          {extras.map((w) => {
            const space = spaceById.get(w.spaceId);
            const a = knownActivity(w.activity) ?? activityOf({ title: w.title }, routineById.get(w.routineId ?? ''), { space: space?.name });
            const state = w.status === 'done' ? 'done' : 'resume';
            const to = recording?.workoutId === w.id ? `/track/${w.id}` : sessionPath(w);
            return card(w.id, to, w.title, a, state, space?.color, `One-off: ${w.title}, ${activityLabel(a)}${STATE_WORD[state]}`);
          })}

          {/* On a fresh install the rest panel offers the first session instead. */}
          {firstRun ? (
            <button className="today-rest first" onClick={() => setAdding(true)}>
              {Icon.plus}
              <p>Log your first session</p>
            </button>
          ) : (
            !cells.length &&
            !extras.length && (
              <div className="today-rest">
                {ActivityIcon.rest}
                <p>Rest day</p>
              </div>
            )
          )}

          {!firstRun && (
            <button className="today-add" aria-label="Start something else" onClick={() => setAdding(true)}>
              {Icon.plus}
            </button>
          )}
        </div>
      </main>

      {adding && <OneOffSheet spaces={spaces} routines={routines} onClose={() => setAdding(false)} />}
    </>
  );
}
