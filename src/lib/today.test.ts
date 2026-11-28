import { describe, expect, it } from 'vitest';
import type { Routine, Workout } from '../db/schema';
import { msToMidnight, todaysCells, watchDay, type DayWatchEnv } from './today';

// 28 November 2026 is a Saturday (weekday 5).
const SAT = '2026-11-28';

const routine = (id: string, days: number[], order = 0): Routine => ({
  id,
  spaceId: 's1',
  name: id,
  logStyle: 'sets',
  order,
  days,
  items: [],
});

const workout = (over: Partial<Workout>): Workout => ({
  id: 'w',
  date: SAT,
  startedAt: 1,
  spaceId: 's1',
  title: 'x',
  logStyle: 'sets',
  status: 'in_progress',
  items: [],
  ...over,
});

describe("today's routines", () => {
  it('lists only the routines scheduled for that weekday, in their order', () => {
    const routines = [routine('Weekend run', [5, 6], 2), routine('Strength', [0, 2, 4]), routine('Mobility', [5], 1), routine('Unplanned', [])];
    expect(todaysCells(routines, [], SAT).map((c) => c.routine.id)).toEqual(['Mobility', 'Weekend run']);
    expect(todaysCells(routines, [], '2026-11-27').map((c) => c.routine.id)).toEqual(['Strength']);
  });

  it('ticks a routine done today, and marks one under way', () => {
    const routines = [routine('A', [5]), routine('B', [5], 1)];
    const workouts = [
      workout({ id: 'wa', routineId: 'A', scheduleDay: 5, status: 'done' }),
      workout({ id: 'wb', routineId: 'B', scheduleDay: 5, status: 'in_progress' }),
    ];
    const cells = todaysCells(routines, workouts, SAT);
    expect(cells.map((c) => c.state)).toEqual(['done', 'resume']);
    expect(cells[1].workout?.id).toBe('wb');
  });

  it('does not count last week’s session for today', () => {
    const routines = [routine('A', [5])];
    const lastWeek = workout({ routineId: 'A', scheduleDay: 5, status: 'done', date: '2026-11-21' });
    expect(todaysCells(routines, [lastWeek], SAT)[0].state).toBe('open');
  });

  it('nothing scheduled gives an empty list', () => {
    expect(todaysCells([routine('A', [0])], [], SAT)).toEqual([]);
  });
});

/** A clock, a timer and a screen the test controls. */
function fakeEnv(start: Date) {
  let now = start.getTime();
  let pending: { at: number; fn: () => void; id: number } | undefined;
  let nextId = 1;
  let visible = true;
  const wakers = new Set<() => void>();
  const env: DayWatchEnv = {
    now: () => new Date(now),
    setTimeout: (fn, ms) => {
      pending = { at: now + ms, fn, id: nextId++ };
      return pending.id;
    },
    clearTimeout: (id) => {
      if (pending?.id === id) pending = undefined;
    },
    visible: () => visible,
    onWake: (fn) => {
      wakers.add(fn);
      return () => wakers.delete(fn);
    },
  };
  return {
    env,
    /** Let time pass, firing the timer if it falls due. */
    advance(ms: number) {
      now += ms;
      if (pending && pending.at <= now) {
        const { fn } = pending;
        pending = undefined;
        fn();
      }
    },
    /** Move the clock without firing anything, as a phone asleep overnight does. */
    sleep(ms: number) {
      now += ms;
    },
    wake() {
      visible = true;
      wakers.forEach((fn) => fn());
    },
    hide() {
      visible = false;
      wakers.forEach((fn) => fn());
    },
    get pending() {
      return pending;
    },
    get wakers() {
      return wakers.size;
    },
  };
}

describe('the midnight rollover', () => {
  it('counts to just after the next local midnight', () => {
    expect(msToMidnight(new Date(2026, 10, 28, 23, 59, 0))).toBe(61_000);
    expect(msToMidnight(new Date(2026, 10, 28, 0, 0, 0))).toBe(24 * 3600_000 + 1000);
  });

  it('moves to the new day at midnight, and again the next night', () => {
    const clock = fakeEnv(new Date(2026, 10, 28, 23, 0, 0));
    const days: string[] = [];
    watchDay((d) => days.push(d), clock.env);
    clock.advance(30 * 60_000);
    expect(days).toEqual([]);
    clock.advance(31 * 60_000);
    expect(days).toEqual(['2026-11-29']);
    clock.advance(24 * 3600_000);
    expect(days).toEqual(['2026-11-29', '2026-11-30']);
  });

  it('catches up when the app comes back on screen after the timer missed midnight', () => {
    const clock = fakeEnv(new Date(2026, 10, 28, 22, 0, 0));
    const days: string[] = [];
    watchDay((d) => days.push(d), clock.env);
    clock.sleep(10 * 3600_000); // asleep in a pocket until 8 in the morning
    clock.hide();
    expect(days).toEqual([]); // going off screen does not count
    clock.wake();
    expect(days).toEqual(['2026-11-29']);
    // The timer is re-armed for the coming midnight, not the missed one.
    expect(clock.pending!.at - clock.env.now().getTime()).toBe(msToMidnight(clock.env.now()));
  });

  it('stops watching when asked', () => {
    const clock = fakeEnv(new Date(2026, 10, 28, 23, 0, 0));
    const days: string[] = [];
    const stop = watchDay((d) => days.push(d), clock.env);
    stop();
    expect(clock.pending).toBeUndefined();
    expect(clock.wakers).toBe(0);
    clock.advance(2 * 3600_000);
    expect(days).toEqual([]);
  });
});
