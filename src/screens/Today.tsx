import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/schema';
import type { WeekCell } from '../db/queries';
import { longDate } from '../lib/dates';
import { activityLabel, activityOf } from '../lib/activities';
import { todaysCells } from '../lib/today';
import { useToday } from '../useToday';
import { ActivityIcon } from '../icons';
import { Icon, Page } from '../ui';

const STATE_WORD: Record<WeekCell['state'], string> = { open: '', done: ', done', skipped: ', skipped', resume: ', in progress' };

/**
 * The front page (`/`): today and nothing else. One large card per routine scheduled today;
 * the rest of the week is one tap away. It moves on by itself at midnight and when the app
 * comes back on screen (`useToday`).
 */
export default function Today() {
  const today = useToday();

  const data = useLiveQuery(async () => {
    const [spaces, routines, workouts] = await Promise.all([db.spaces.toArray(), db.routines.toArray(), db.workouts.toArray()]);
    return { spaces, routines, workouts };
  }, []);

  if (!data) return null;
  const { spaces, routines, workouts } = data;
  const spaceById = new Map(spaces.map((s) => [s.id, s]));
  const cells = todaysCells(routines, workouts, today);
  // A session started from somewhere other than a card (a space, a programme) can still be resumed.
  const onCards = new Set(cells.flatMap((c) => (c.workout ? [c.workout.id] : [])));
  const resume = workouts
    .filter((w) => w.status === 'in_progress' && !onCards.has(w.id))
    .sort((a, b) => b.startedAt - a.startedAt)[0];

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
      {resume && (
        <Link to={`/workout/${resume.id}`} className="resume-bar" style={{ ['--space' as string]: spaceById.get(resume.spaceId)?.color }}>
          <span className="live" />
          <span className="grow">
            Resume <b>{resume.title}</b>
          </span>
          {Icon.chevRight}
        </Link>
      )}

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
                style={{ ['--space' as string]: space?.color }}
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
    </Page>
  );
}
