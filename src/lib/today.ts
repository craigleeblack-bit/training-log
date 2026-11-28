import type { Routine, Workout } from '../db/schema';
import { scheduleWeek, type WeekCell } from '../db/queries';
import { isoDate, weekStart, weekdayIndex } from './dates';

/**
 * The routines scheduled for one day, each with its state (open, done, in progress, skipped).
 * It is that day's column of the Week page, so a tick here means exactly what a tick there means.
 */
export function todaysCells(routines: Routine[], workouts: Workout[], today: string): WeekCell[] {
  return scheduleWeek(routines, workouts, weekStart(today))[weekdayIndex(today)] ?? [];
}

/**
 * Today's one-off sessions: anything started today (from a space, a programme, a run recording,
 * the "+" on Today) that is not the session behind one of this week's cards. In progress or
 * finished, oldest first; a skipped session is left out. They belong to today only, so they never
 * show on another day or in another week.
 */
export function oneOffs(routines: Routine[], workouts: Workout[], today: string): Workout[] {
  const onCards = new Set(
    scheduleWeek(routines, workouts, weekStart(today))
      .flat()
      .flatMap((c) => (c.workout ? [c.workout.id] : [])),
  );
  return workouts
    .filter((w) => w.date === today && w.status !== 'skipped' && !onCards.has(w.id))
    .sort((a, b) => a.startedAt - b.startedAt);
}

/** Milliseconds from `now` until just after the next local midnight. */
export function msToMidnight(now: Date): number {
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 1);
  return midnight.getTime() - now.getTime();
}

/** What `watchDay` needs from the browser, so a test can hand it stand-ins. */
export interface DayWatchEnv {
  now: () => Date;
  setTimeout: (fn: () => void, ms: number) => unknown;
  clearTimeout: (id: unknown) => void;
  /** Whether the app is on screen. */
  visible: () => boolean;
  /** Listen for the app coming back on screen; gives back a function that stops listening. */
  onWake: (fn: () => void) => () => void;
}

/** The real browser. */
export const browserDayEnv = (): DayWatchEnv => ({
  now: () => new Date(),
  setTimeout: (fn, ms) => window.setTimeout(fn, ms),
  clearTimeout: (id) => window.clearTimeout(id as number),
  visible: () => document.visibilityState === 'visible',
  onWake: (fn) => {
    document.addEventListener('visibilitychange', fn);
    window.addEventListener('focus', fn);
    return () => {
      document.removeEventListener('visibilitychange', fn);
      window.removeEventListener('focus', fn);
    };
  },
});

/**
 * Tell `onDay` the date whenever it may have changed: at local midnight, and when the app comes
 * back on screen (a phone asleep overnight may never fire the midnight timer). Gives back a
 * function that stops watching.
 */
export function watchDay(onDay: (iso: string) => void, env: DayWatchEnv = browserDayEnv()): () => void {
  let timer: unknown;
  const check = () => onDay(isoDate(env.now()));
  const arm = () => {
    env.clearTimeout(timer);
    timer = env.setTimeout(() => {
      check();
      arm();
    }, msToMidnight(env.now()));
  };
  const wake = () => {
    if (!env.visible()) return;
    check();
    arm();
  };
  arm();
  const stop = env.onWake(wake);
  return () => {
    env.clearTimeout(timer);
    stop();
  };
}
