import { describe, expect, it } from 'vitest';
import type { Routine, Workout } from '../db/schema';
import { msToMidnight, oneOffs, sessionPath, todaysCells, watchDay, weekStrip, type DayWatchEnv } from './today';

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

describe("today's one-off sessions", () => {
  const routines = [routine('A', [5]), routine('Mon', [0]), routine('Spare', [])];

  it('lists sessions started today that no card counts, oldest first', () => {
    const workouts = [
      workout({ id: 'card', routineId: 'A', scheduleDay: 5, status: 'done', startedAt: 1 }),
      workout({ id: 'run', title: 'Run', startedAt: 5 }),
      workout({ id: 'spare', routineId: 'Spare', status: 'done', startedAt: 3 }),
      workout({ id: 'prog', programmeId: 'p1', slotKey: '1-5', startedAt: 4 }),
      workout({ id: 'skipped', title: 'Quick session', status: 'skipped', startedAt: 6 }),
    ];
    expect(oneOffs(routines, workouts, SAT).map((w) => w.id)).toEqual(['spare', 'prog', 'run']);
  });

  it('leaves out a session dated today that ticks an earlier day of the week', () => {
    // Monday's card, logged late on Saturday.
    const late = workout({ id: 'late', routineId: 'Mon', scheduleDay: 0, status: 'done' });
    expect(oneOffs(routines, [late], SAT)).toEqual([]);
  });

  it('shows a second run of a card already done, so it is not hidden', () => {
    const workouts = [
      workout({ id: 'first', routineId: 'A', scheduleDay: 5, status: 'done', startedAt: 1 }),
      workout({ id: 'again', routineId: 'A', scheduleDay: 5, status: 'in_progress', startedAt: 2 }),
    ];
    expect(oneOffs(routines, workouts, SAT).map((w) => w.id)).toEqual(['again']);
  });

  it('belongs to its own day only', () => {
    const friday = workout({ id: 'fri', title: 'Run', date: '2026-11-27' });
    expect(oneOffs(routines, [friday], SAT)).toEqual([]);
    // …and nothing about it reaches next week's schedule.
    expect(oneOffs(routines, [friday], '2026-12-04')).toEqual([]);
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

describe('the week strip', () => {
  // The week of Monday 23 November 2026.
  const MON = '2026-11-23';

  it('gives seven days, Monday to Sunday, with their dates', () => {
    const strip = weekStrip([], [], MON);
    expect(strip.map((d) => d.date)).toEqual(['2026-11-23', '2026-11-24', '2026-11-25', '2026-11-26', '2026-11-27', '2026-11-28', '2026-11-29']);
    expect(strip.map((d) => d.day)).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(strip.every((d) => d.dots.length === 0)).toBe(true);
  });

  it('puts a dot on each day a routine repeats on, in the routines’ order', () => {
    const routines = [routine('Run', [1, 5], 1), routine('Strength', [0, 3]), routine('Core', [5]), routine('Unplanned', [])];
    const strip = weekStrip(routines, [], MON);
    expect(strip.map((d) => d.dots.map((x) => x.routineId))).toEqual([['Strength'], ['Run'], [], ['Strength'], [], ['Core', 'Run'], []]);
    expect(strip[0].dots[0].spaceId).toBe('s1');
  });

  it('a dot is solid (done) only for a finished session; in progress and skipped stay rings', () => {
    const routines = [routine('A', [5]), routine('B', [5], 1), routine('C', [5], 2), routine('D', [5], 3)];
    const workouts = [
      workout({ id: 'wa', routineId: 'A', scheduleDay: 5, status: 'done' }),
      workout({ id: 'wb', routineId: 'B', scheduleDay: 5, status: 'in_progress' }),
      workout({ id: 'wc', routineId: 'C', scheduleDay: 5, status: 'skipped' }),
    ];
    const dots = weekStrip(routines, workouts, MON)[5].dots;
    expect(dots.map((x) => [x.state, x.done])).toEqual([
      ['done', true],
      ['resume', false],
      ['skipped', false],
      ['open', false],
    ]);
  });

  it('matches the Week page: a session counts for the day it was started from, and only in its own week', () => {
    const routines = [routine('A', [0, 3])];
    const workouts = [
      // Monday's session, done on Tuesday: Monday's dot fills, Thursday's does not.
      workout({ id: 'w1', routineId: 'A', scheduleDay: 0, status: 'done', date: '2026-11-24' }),
      // Last week's Thursday does not count this week.
      workout({ id: 'w2', routineId: 'A', scheduleDay: 3, status: 'done', date: '2026-11-19' }),
    ];
    const strip = weekStrip(routines, workouts, MON);
    expect(strip[0].dots[0].done).toBe(true);
    expect(strip[3].dots[0].done).toBe(false);
  });
});

describe('sessionPath', () => {
  const item = (id: string) => ({ id, exerciseId: 'e-' + id, sets: 3 });
  it('goes straight to the exercise of a one-exercise session', () => {
    expect(sessionPath({ id: 'w1', items: [item('a')] })).toBe('/workout/w1/exercise/a');
  });
  it('shows the list for more than one exercise, or none', () => {
    expect(sessionPath({ id: 'w1', items: [item('a'), item('b')] })).toBe('/workout/w1');
    expect(sessionPath({ id: 'w1', items: [] })).toBe('/workout/w1');
  });
});
