import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type Routine, type Space, type Workout } from '../db/schema';
import type { WeekCell } from '../db/queries';
import { longDate } from '../lib/dates';
import { activityLabel, activityOf, knownActivity } from '../lib/activities';
import { oneOffs, todaysCells } from '../lib/today';
import { startWorkout } from '../actions';
import { useToday } from '../useToday';
import { useTrack } from '../trackContext';
import { ActivityIcon } from '../icons';
import { Field, Icon, Page, Sheet } from '../ui';
import { displayColour } from '../lib/colours';

const STATE_WORD: Record<WeekCell['state'], string> = { open: '', done: ', done', skipped: ', skipped', resume: ', in progress' };

/**
 * The "+" sheet: something on the spur of the moment. Any routine, run once, or an empty quick
 * session by name. Neither touches the routine or the weekly schedule (that is Plan's job). A
 * routine that happens to be on today's schedule counts for today's card (`startWorkout`).
 */
function OneOffSheet({ spaces, routines, onClose }: { spaces: Space[]; routines: Routine[]; onClose: () => void }) {
  const nav = useNavigate();
  const [name, setName] = useState('');
  const spaceById = new Map(spaces.map((s) => [s.id, s]));
  const spaceOrder = new Map(spaces.map((s, i) => [s.id, i]));
  const sorted = [...routines].sort(
    (a, b) => (spaceOrder.get(a.spaceId) ?? 99) - (spaceOrder.get(b.spaceId) ?? 99) || a.order - b.order || a.name.localeCompare(b.name),
  );
  // A quick session needs a space to belong to; the first one will do, as on the Week page's sheet.
  const home = spaces[0];

  const go = async (id: Promise<string>) => {
    const workoutId = await id;
    onClose();
    nav(`/workout/${workoutId}`);
  };

  return (
    <Sheet title="One-off session" onClose={onClose}>
      <p className="sub">Just for today. Your plan and next week stay as they are.</p>
      {home && (
        <div className="card stack">
          <Field label="Quick session">
            <input value={name} placeholder="Quick session" onChange={(e) => setName(e.target.value)} />
          </Field>
          <button className="btn primary block" onClick={() => void go(startWorkout({ spaceId: home.id, title: name.trim() || undefined }))}>
            Start
          </button>
        </div>
      )}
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
                  onClick={() => void go(startWorkout({ spaceId: r.spaceId, routine: r, activity: a }))}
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
      {!home && <p className="sub">Add a space in Plan first.</p>}
    </Sheet>
  );
}

/**
 * The front page (`/`): today and nothing else. One large card per routine scheduled today, then
 * today's one-off sessions, then a "+" for another. The rest of the week is one tap away. It moves
 * on by itself at midnight and when the app comes back on screen (`useToday`).
 */
export default function Today() {
  const today = useToday();
  const { recording } = useTrack();
  const [adding, setAdding] = useState(false);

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

  /** A one-off card. A run still being recorded opens its recording; anything else its session. */
  const oneOffCard = (w: Workout) => {
    const space = spaceById.get(w.spaceId);
    const a = knownActivity(w.activity) ?? activityOf({ title: w.title }, routineById.get(w.routineId ?? ''), { space: space?.name });
    const state = w.status === 'done' ? 'done' : 'resume';
    return (
      <Link
        key={w.id}
        to={recording?.workoutId === w.id ? `/track/${w.id}` : `/workout/${w.id}`}
        className={`today-card oneoff ${state}`}
        style={{ ['--space' as string]: displayColour(space?.color) }}
        aria-label={`One-off: ${w.title}, ${activityLabel(a)}${STATE_WORD[state]}`}
      >
        <span className="tc-ico">{ActivityIcon[a]}</span>
        <span className="tc-text">
          <small>One-off</small>
          <b>{w.title}</b>
        </span>
        {state === 'done' && <span className="tc-mark">{Icon.check}</span>}
        {state === 'resume' && (
          <span className="tc-live">
            <span className="live" />
            In progress
          </span>
        )}
      </Link>
    );
  };

  return (
    <Page
      title={longDate(today)}
      actions={
        <Link to="/week" className="btn week-link">
          {Icon.week}
          Week
        </Link>
      }
    >
      {cells.length ? (
        <div className="today-cards">
          {cells.map((c) => {
            const space = spaceById.get(c.routine.spaceId);
            const a = activityOf(undefined, c.routine, { space: space?.name });
            return (
              <Link
                key={c.routine.id}
                to={`/day/${today}/${c.routine.id}`}
                className={`today-card ${c.state}`}
                style={{ ['--space' as string]: displayColour(space?.color) }}
                aria-label={`${c.routine.name}, ${activityLabel(a)}${STATE_WORD[c.state]}`}
              >
                <span className="tc-ico">{ActivityIcon[a]}</span>
                <b>{c.routine.name}</b>
                {c.state === 'done' && <span className="tc-mark">{Icon.check}</span>}
                {c.state === 'skipped' && <span className="tc-mark skipped">{Icon.dash}</span>}
                {c.state === 'resume' && (
                  <span className="tc-live">
                    <span className="live" />
                    In progress
                  </span>
                )}
              </Link>
            );
          })}
        </div>
      ) : (
        <div className="today-none">
          <p>Nothing planned today.</p>
          <Link className="link" to="/week">
            See the week
          </Link>
        </div>
      )}

      {extras.length > 0 && <div className="today-cards oneoffs">{extras.map(oneOffCard)}</div>}

      <button className="today-add" aria-label="Start a one-off session" onClick={() => setAdding(true)}>
        {Icon.plus}
      </button>

      {adding && <OneOffSheet spaces={spaces} routines={routines} onClose={() => setAdding(false)} />}
    </Page>
  );
}
