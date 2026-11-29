import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db, TABLES, type Routine, type Track } from './db/schema';
import { scheduleWeek } from './db/queries';
import { setItemRest } from './lib/logging';
import { deleteSpace, deleteWorkout, startWorkout } from './actions';

const routine: Routine = {
  id: 'r-mwf',
  spaceId: 's1',
  name: 'Strength',
  logStyle: 'sets',
  order: 0,
  days: [0, 2, 4],
  items: [{ id: 'i1', exerciseId: 'e1', sets: 3, rest: 90 }],
};

// Each test starts from an empty database.
beforeEach(async () => {
  for (const t of TABLES) await db.table(t).clear();
});

describe('starting from a day card', () => {
  it('records the day, and resumes only that day’s unfinished session', async () => {
    await db.routines.put(routine);
    const mon = await startWorkout({ spaceId: 's1', routine, scheduleDay: 0, date: '2026-11-23' });
    expect((await db.workouts.get(mon))?.scheduleDay).toBe(0);
    // The same routine on Wednesday is its own session, not Monday's resumed.
    const wed = await startWorkout({ spaceId: 's1', routine, scheduleDay: 2, date: '2026-11-25' });
    expect(wed).not.toBe(mon);
    expect(await startWorkout({ spaceId: 's1', routine, scheduleDay: 0, date: '2026-11-24' })).toBe(mon);
    // Monday of the next week starts afresh, even with last week's left open.
    expect(await startWorkout({ spaceId: 's1', routine, scheduleDay: 0, date: '2026-11-30' })).not.toBe(mon);

    // Finishing Monday's ticks Monday's card, and only that one.
    await db.workouts.update(mon, { status: 'done' });
    const week = scheduleWeek([routine], await db.workouts.toArray(), '2026-11-23');
    expect(week.map((d) => d.map((c) => c.state))).toEqual([['done'], [], ['resume'], [], ['open'], [], []]);
  });

  it('a routine started elsewhere on one of its days ticks that day’s card', async () => {
    await db.routines.put(routine);
    // Wednesday, from a space or the "+" on Today: no day card given.
    const id = await startWorkout({ spaceId: 's1', routine, date: '2026-11-25' });
    expect((await db.workouts.get(id))?.scheduleDay).toBe(2);
    // Starting it again from the card resumes the same session, rather than making a second.
    expect(await startWorkout({ spaceId: 's1', routine, scheduleDay: 2, date: '2026-11-25' })).toBe(id);
    await db.workouts.update(id, { status: 'done' });
    const week = scheduleWeek([routine], await db.workouts.toArray(), '2026-11-23');
    expect(week[2].map((c) => c.state)).toEqual(['done']);
  });

  it('a routine started on a day it does not repeat on stays a one-off', async () => {
    await db.routines.put(routine);
    const tue = await startWorkout({ spaceId: 's1', routine, date: '2026-11-24' });
    expect((await db.workouts.get(tue))?.scheduleDay).toBeUndefined();
    // A programme session is the programme's, even on a day the routine repeats on.
    const prog = await startWorkout({
      spaceId: 's1',
      routine,
      programme: { id: 'p1', spaceId: 's1', name: 'P', startDate: '2026-11-23', weeks: 4, slots: [], active: true },
      slot: { week: 1, day: 2, title: 'Day' },
      date: '2026-11-25',
    });
    expect((await db.workouts.get(prog))?.scheduleDay).toBeUndefined();
    // Nothing about the routine's schedule changed.
    expect((await db.routines.get(routine.id))?.days).toEqual([0, 2, 4]);
  });

  it('saves a rest change for this session and for next time', async () => {
    await db.routines.put(routine);
    const id = await startWorkout({ spaceId: 's1', routine, scheduleDay: 4, date: '2026-11-27' });
    expect(await setItemRest(id, 'i1', 105)).toBe(true);
    expect((await db.workouts.get(id))?.items[0].rest).toBe(105);
    expect((await db.routines.get(routine.id))?.items[0].rest).toBe(105);
    // An exercise that is only in this session has no routine item to save to.
    await db.workouts.update(id, { items: [...(await db.workouts.get(id))!.items, { id: 'extra', exerciseId: 'e2' }] });
    expect(await setItemRest(id, 'extra', 60)).toBe(false);
  });
});

describe('a double tap on Start', () => {
  it('two starts together for the same routine and day give one session', async () => {
    await db.routines.put(routine);
    const [a, b] = await Promise.all([
      startWorkout({ spaceId: 's1', routine, scheduleDay: 0, date: '2026-11-23' }),
      startWorkout({ spaceId: 's1', routine, scheduleDay: 0, date: '2026-11-23' }),
    ]);
    expect(a).toBe(b);
    expect(await db.workouts.count()).toBe(1);
  });
});

describe('deleting takes the routes too', () => {
  const route = (id: string, workoutId: string): Track => ({
    id,
    workoutId,
    date: '2026-11-25',
    activity: 'walk',
    startedAt: 0,
    segments: [],
    metres: 1000,
    seconds: 600,
    source: 'gps',
  });

  it('deleteWorkout leaves no route behind', async () => {
    const id = await startWorkout({ spaceId: 's1', title: 'Walk', date: '2026-11-25' });
    await db.tracks.bulkAdd([route('t1', id), route('other', 'someone-else')]);
    await deleteWorkout(id);
    expect(await db.workouts.get(id)).toBeUndefined();
    expect((await db.tracks.toArray()).map((t) => t.id)).toEqual(['other']);
  });

  it('deleteSpace leaves no route behind', async () => {
    await db.spaces.add({ id: 's1', name: 'Park', color: 'teal', order: 0 });
    const a = await startWorkout({ spaceId: 's1', title: 'Walk', date: '2026-11-25' });
    const b = await startWorkout({ spaceId: 's2', title: 'Run', date: '2026-11-25' });
    await db.tracks.bulkAdd([route('ta', a), route('tb', b)]);
    await deleteSpace('s1');
    expect((await db.tracks.toArray()).map((t) => t.id)).toEqual(['tb']);
  });
});

describe('the first log on a fresh install', () => {
  it('a start with no spaces makes one "Home" space and one session', async () => {
    const id = await startWorkout({ title: 'Quick session' });
    const spaces = await db.spaces.toArray();
    expect(spaces).toHaveLength(1);
    expect(spaces[0]).toMatchObject({ name: 'Home', icon: 'home', order: 0 });
    expect((await db.workouts.get(id))?.spaceId).toBe(spaces[0].id);

    // A second start uses that space rather than making another.
    const second = await startWorkout({ title: 'Walk' });
    expect(await db.spaces.count()).toBe(1);
    expect((await db.workouts.get(second))?.spaceId).toBe(spaces[0].id);
  });

  it('two first starts at once still make only one space', async () => {
    await Promise.all([startWorkout({ title: 'A' }), startWorkout({ title: 'B' })]);
    expect(await db.spaces.count()).toBe(1);
    expect(await db.workouts.count()).toBe(2);
  });
});
