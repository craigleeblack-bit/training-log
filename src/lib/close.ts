import type { AppDB, SetEntry, Workout } from '../db/schema';
import { hasValue } from '../db/queries';
import { parseIso } from './dates';
import { isUntimed } from './track';

/**
 * Whether a session holds anything worth keeping: a set with a value, a ticked exercise, a route,
 * a time, an effort score, a back note or a note. A session with none of these is empty.
 */
export function hasActivity(w: Workout, sets: SetEntry[], trackCount: number): boolean {
  return (
    sets.some(hasValue) ||
    (w.checked ?? []).length > 0 ||
    trackCount > 0 ||
    w.minutes != null ||
    w.rpe != null ||
    !!w.backResponse?.trim() ||
    !!w.notes?.trim()
  );
}

/**
 * Close sessions left open from an earlier day. One with anything in it (see `hasActivity`)
 * becomes done, and so ticks its card, with its time estimated from its route or from when its
 * sets were logged; one with nothing in it is removed. Sessions begun today are left alone even
 * when they are for an earlier date, so logging a past week's session is never cut short.
 *
 * `keep` lists sessions not to touch at all, such as the one a route is still being recorded
 * for (a run across midnight is open from an earlier day).
 *
 * The same run removes routes whose session no longer exists, so Running matches the log.
 *
 * Safe to run any number of times, on any number of devices: it only ever moves a session from
 * in progress to done, or removes one that has nothing in it.
 */
export async function closeStaleWorkouts(
  db: AppDB,
  today: string,
  opts: { keep?: string[] } = {},
): Promise<{ closed: string[]; removed: string[] }> {
  const startOfToday = parseIso(today).getTime();
  const keep = new Set(opts.keep ?? []);
  return db.transaction('rw', db.workouts, db.sets, db.tracks, async () => {
    const open = await db.workouts.where('status').equals('in_progress').toArray();
    const stale = open.filter((w) => w.date < today && w.startedAt < startOfToday && !keep.has(w.id));
    const closed: string[] = [];
    const removed: string[] = [];
    for (const w of stale) {
      const sets = (await db.sets.where('workoutId').equals(w.id).toArray()).filter(hasValue);
      const tracks = await db.tracks.where('workoutId').equals(w.id).toArray();
      if (!hasActivity(w, sets, tracks.length)) {
        await db.sets.where('workoutId').equals(w.id).delete();
        await db.workouts.delete(w.id);
        removed.push(w.id);
        continue;
      }
      const changes: Partial<Workout> = { status: 'done', autoClosed: true };
      if (w.minutes == null) {
        // A route knows how long it took, the same rule as when a route is saved; one without
        // times in it says nothing.
        const seconds = tracks.filter((t) => !isUntimed(t)).reduce((sum, t) => sum + (t.seconds || 0), 0);
        const last = Math.max(0, ...sets.map((s) => s.at ?? 0));
        const minutes = Math.round((last - w.startedAt) / 60000);
        if (seconds >= 30) changes.minutes = Math.max(1, Math.round(seconds / 60));
        // Only a believable length: a set edited days later says nothing about the session.
        else if (last && minutes >= 1 && minutes <= 240) changes.minutes = minutes;
      }
      await db.workouts.update(w.id, changes);
      closed.push(w.id);
    }

    // Routes cut off from their session (deleted before routes went with it) are removed.
    const ids = new Set(await db.workouts.toCollection().primaryKeys());
    await db.tracks.filter((t) => !ids.has(t.workoutId)).delete();

    return { closed, removed };
  });
}
