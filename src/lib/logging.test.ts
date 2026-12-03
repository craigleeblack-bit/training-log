import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db, TABLES, type Exercise, type RoutineItem, type Workout } from '../db/schema';
import { complexTotals, describeParts, exerciseHistory, lastTime, loadCount, setVolume, summariseSets } from '../db/queries';
import { workoutLines } from './claude';
import {
  addSet,
  addToRoutine,
  removeFromRoutine,
  routineChoice,
  swapInRoutine,
  dropSlot,
  followOrder,
  followRoutine,
  updateRoutine,
  reorderItems,
  groupItems,
  insertItemAt,
  linkAbove,
  moveItemTo,
  moveItem,
  normaliseGroups,
  parseLadder,
  removeItem,
  removeSet,
  saveSet,
  setsDone,
  swapItem,
  ungroupItems,
  entryId,
  plannedAdded,
} from './logging';
import { BODY_WEIGHT_KEY } from './stats';

const press: Exercise = { id: 'press', name: 'Press', measure: 'weight_reps', links: [] };
const squat: Exercise = { id: 'squat', name: 'Squat', measure: 'weight_reps', links: [] };
const item: RoutineItem = { id: 'i1', exerciseId: 'press', sets: 3, load: '2 × 16 kg' };
const other: RoutineItem = { id: 'i2', exerciseId: 'squat', sets: 2 };

const workout = (over: Partial<Workout> = {}): Workout => ({
  id: 'w1',
  date: '2026-11-24',
  startedAt: 1,
  spaceId: 's1',
  title: 'Strength',
  logStyle: 'sets',
  status: 'in_progress',
  items: [item, other],
  ...over,
});

const reps = async () => (await db.sets.where('workoutId').equals('w1').sortBy('setNo')).map((s) => [s.setNo, s.reps]);

describe('body weight exercises', () => {
  const pullUps: Exercise = { id: 'pu', name: 'Pull-ups', measure: 'reps', links: [] };
  const session = { id: 'bw', date: '2026-11-24', startedAt: 1, spaceId: 's', title: 't', logStyle: 'sets', status: 'in_progress', items: [] } as Workout;
  const item: RoutineItem = { id: 'i', exerciseId: 'pu', sets: 3 };
  const saved = (setNo: number) => db.sets.get(entryId('bw', 'i', setNo));

  it('keeps the body weight of the day with each set, and a later change leaves it alone', async () => {
    await saveSet(session, item, pullUps, 1, { reps: 5, weight: 10 });
    expect((await saved(1))?.bodyWeight).toBeUndefined(); // None set yet.
    await db.settings.put({ key: BODY_WEIGHT_KEY, value: 80 });
    await saveSet(session, item, pullUps, 2, { reps: 5, weight: 10 });
    await db.settings.put({ key: BODY_WEIGHT_KEY, value: 85 });
    await saveSet(session, item, pullUps, 2, { reps: 6 }); // Corrected later.
    expect(await saved(2)).toMatchObject({ reps: 6, weight: 10, bodyWeight: 80 });
    await saveSet(session, item, { ...pullUps, bodyweight: false }, 3, { reps: 5 });
    expect((await saved(3))?.bodyWeight).toBeUndefined();
  });

  it('reads the added weight from the plan', () => {
    expect(['BW + 10 kg', '10 kg', '−20 kg', 'Band -20 kg', '10-15 kg', 'Bodyweight', undefined].map(plannedAdded)).toEqual([10, 10, -20, -20, 10, 0, 0]);
  });
});

beforeEach(async () => {
  for (const t of TABLES) await db.table(t).clear();
  await db.exercises.bulkAdd([press, squat]);
  await db.workouts.add(workout());
});

describe('sets in a session', () => {
  it('keeps the bell count beside the per-bell weight', async () => {
    await saveSet(workout(), item, press, 1, { weight: 16, reps: 5 });
    const [s] = await db.sets.toArray();
    expect(s).toMatchObject({ weight: 16, count: 2, reps: 5 });
    expect(setVolume(s)).toBe(160);
    expect(summariseSets([s], 'weight_reps')).toBe('2 × 16 kg × 5');
    expect(loadCount('60 kg')).toBeUndefined();
    expect(loadCount('3 x 10')).toBe(3);
  });

  it('removes a middle set and moves the later ones up', async () => {
    for (const n of [1, 2, 3]) await saveSet(workout(), item, press, n, { weight: 16, reps: n * 10 });
    await removeSet('w1', 'i1', 2);
    expect(await reps()).toEqual([
      [1, 10],
      [2, 30],
    ]);
    expect((await db.sets.toArray()).map((s) => s.id).sort()).toEqual(['w1:i1:1', 'w1:i1:2']);
    expect((await db.workouts.get('w1'))?.items[0].sets).toBe(2);
  });

  it('never drops below one set, and adds from however many are showing', async () => {
    await db.workouts.update('w1', { items: [{ ...item, sets: 1 }, other] });
    await removeSet('w1', 'i1', 1);
    expect((await db.workouts.get('w1'))?.items[0].sets).toBe(1);
    await saveSet(workout(), item, press, 4, { weight: 16, reps: 5 }); // logged past the plan
    await addSet('w1', 'i1');
    expect((await db.workouts.get('w1'))?.items[0].sets).toBe(5);
  });

  it('removes, swaps and reorders exercises without touching the others', async () => {
    await saveSet(workout(), item, press, 1, { weight: 16, reps: 5 });
    await saveSet(workout(), other, squat, 1, { weight: 40, reps: 8 });
    await moveItem('w1', 'i2', -1);
    expect((await db.workouts.get('w1'))?.items.map((i) => i.id)).toEqual(['i2', 'i1']);
    await swapItem('w1', 'i1', 'squat');
    expect((await db.workouts.get('w1'))?.items[1].exerciseId).toBe('squat');
    expect((await db.sets.toArray()).map((s) => s.itemId)).toEqual(['i2']);
    await removeItem('w1', 'i2');
    expect((await db.workouts.get('w1'))?.items.map((i) => i.id)).toEqual(['i1']);
    expect(await db.sets.count()).toBe(0);
  });
});

describe('workout structures', () => {
  const items = (groups: (string | undefined)[]): RoutineItem[] =>
    groups.map((group, n) => ({ id: `i${n}`, exerciseId: 'press', ...(group ? { group } : {}) }));
  const groupsOf = (list: RoutineItem[]) => list.map((i) => i.group);

  it('keeps a superset to neighbours, and drops a group of one', () => {
    expect(groupsOf(normaliseGroups(items(['a', 'a', undefined, 'a'])))).toEqual(['g0', 'g0', undefined, undefined]);
    expect(groupsOf(normaliseGroups(items(['a', 'b', 'b'])))).toEqual([undefined, 'g1', 'g1']);
  });

  it('links an exercise to the one above and splits it off again', () => {
    const linked = linkAbove(items([undefined, undefined, undefined]), 1, true);
    expect(groupsOf(linked)).toEqual(['g0', 'g0', undefined]);
    const three = linkAbove(linked, 2, true);
    expect(groupsOf(three)).toEqual(['g0', 'g0', 'g0']);
    expect(groupsOf(linkAbove(three, 1, false))).toEqual([undefined, 'g1', 'g1']);
    expect(groupsOf(linkAbove(linked, 1, false))).toEqual([undefined, undefined, undefined]);
  });

  it('makes chosen rows one superset, pulling scattered ones together', () => {
    const ids = (list: RoutineItem[]) => list.map((i) => i.id);
    const next = groupItems(items([undefined, undefined, undefined]), ['i0', 'i1']);
    expect(groupsOf(next)).toEqual(['g0', 'g0', undefined]);
    const scattered = groupItems(items([undefined, undefined, undefined, undefined]), ['i1', 'i3']);
    expect(ids(scattered)).toEqual(['i0', 'i1', 'i3', 'i2']);
    expect(groupsOf(scattered)).toEqual([undefined, 'g1', 'g1', undefined]);
    // One row alone is not a superset.
    expect(groupItems(items([undefined, undefined]), ['i1'])).toEqual(items([undefined, undefined]));
  });

  it('joins a row onto an existing superset, bringing the whole superset', () => {
    const list = items(['a', 'a', undefined, undefined]);
    const next = groupItems(list, ['i1', 'i3']);
    expect(next.map((i) => i.id)).toEqual(['i0', 'i1', 'i3', 'i2']);
    expect(groupsOf(next)).toEqual(['g0', 'g0', 'g0', undefined]);
  });

  it('moves a row to a gap, joining a superset it lands inside', () => {
    const ids = (list: RoutineItem[]) => list.map((i) => i.id);
    const plain = items([undefined, undefined, undefined]);
    expect(ids(moveItemTo(plain, 'i0', 3))).toEqual(['i1', 'i2', 'i0']);
    expect(ids(moveItemTo(plain, 'i2', 0))).toEqual(['i2', 'i0', 'i1']);
    expect(ids(moveItemTo(plain, 'i1', 1))).toEqual(['i0', 'i1', 'i2']);
    // Into the middle of a superset: it joins.
    const into = moveItemTo(items([undefined, 'a', 'a']), 'i0', 2);
    expect(ids(into)).toEqual(['i1', 'i0', 'i2']);
    expect(groupsOf(into)).toEqual(['g0', 'g0', 'g0']);
    // Reordered within its own superset, it stays in it; dragged away, it leaves.
    expect(groupsOf(moveItemTo(items(['a', 'a', undefined]), 'i1', 0))).toEqual(['g0', 'g0', undefined]);
    expect(groupsOf(moveItemTo(items(['a', 'a', 'a', undefined]), 'i0', 4))).toEqual(['g0', 'g0', undefined, undefined]);
    // A new exercise dropped between two of a superset joins it too.
    const added = insertItemAt(items(['a', 'a']), { id: 'new', exerciseId: 'press' }, 1);
    expect(groupsOf(added)).toEqual(['g0', 'g0', 'g0']);
  });

  it('splits rows out, keeping the rest of the group together', () => {
    const circuit = items(['a', 'a', 'a', undefined]);
    const split = ungroupItems(circuit, ['i1']);
    expect(split.map((i) => i.id)).toEqual(['i0', 'i2', 'i1', 'i3']);
    expect(groupsOf(split)).toEqual(['g0', 'g0', undefined, undefined]);
    expect(groupsOf(ungroupItems(items(['a', 'a']), ['i0']))).toEqual([undefined, undefined]);
  });

  it('reads a ladder, and nothing else as one', () => {
    expect(parseLadder('1, 2, 3, 4, 5')).toEqual([1, 2, 3, 4, 5]);
    expect(parseLadder('5-3-2')).toEqual([5, 3, 2]);
    expect(parseLadder('8')).toBeUndefined();
    expect(parseLadder('light, heavy')).toBeUndefined();
  });

  it('counts a set as done only when both sides are, and summarises left / right', async () => {
    const sided: RoutineItem = { ...item, load: '16 kg', eachSide: true, sets: 2 };
    await saveSet(workout(), sided, press, 1, { weight: 16, reps: 8 }, 'L');
    let entries = await db.sets.toArray();
    expect(setsDone(sided, entries)).toBe(0);
    await saveSet(workout(), sided, press, 1, { weight: 16, reps: 7 }, 'R');
    await saveSet(workout(), sided, press, 2, { weight: 16, reps: 8 }, 'L');
    entries = await db.sets.toArray();
    expect(setsDone(sided, entries)).toBe(1);
    expect(entries.map((e) => e.id).sort()).toEqual(['w1:i1:1:L', 'w1:i1:1:R', 'w1:i1:2:L']);
    expect(summariseSets(entries, 'weight_reps')).toBe('16 kg × 8/7, 8/– (L/R)');
  });

  it('adds up what the rounds of a complex come to', () => {
    const parts = [
      { name: 'Double clean', reps: 2 },
      { name: 'Double press', reps: 1 },
      { name: 'Front squat', reps: 3 },
    ];
    expect(describeParts(parts)).toBe('2 double clean, 1 double press, 3 front squat');
    expect(complexTotals(parts, 7)).toBe('14 double clean, 7 double press, 21 front squat');
  });
});

describe('history', () => {
  it('only counts finished sessions', async () => {
    await db.workouts.bulkAdd([
      workout({ id: 'done', date: '2026-11-10', status: 'done' }),
      workout({ id: 'skipped', date: '2026-11-17', status: 'skipped' }),
      workout({ id: 'open', date: '2026-11-20' }),
    ]);
    const set = (workoutId: string, date: string, n: number) => ({
      id: workoutId,
      workoutId,
      exerciseId: 'press',
      date,
      setNo: 1,
      reps: n,
      weight: 16,
    });
    await db.sets.bulkAdd([set('done', '2026-11-10', 5), set('skipped', '2026-11-17', 6), set('open', '2026-11-20', 7)]);
    expect((await lastTime(db, 'press', { workoutId: 'w1' }))?.workoutId).toBe('done');
    expect((await exerciseHistory(db, press)).map((h) => h.workoutId)).toEqual(['done']);
  });
});

describe('Claude export', () => {
  it('says which exercises of a tick-off session were done', async () => {
    const w = workout({ logStyle: 'session', status: 'done', checked: ['i2'] });
    const lines = await workoutLines(db, w);
    expect(lines).toContain('- [ ] Press');
    expect(lines).toContain('- [x] Squat');
  });
});

describe('reordering the routine screen', () => {
  const a: RoutineItem = { id: 'a', exerciseId: 'press' };
  const b: RoutineItem = { id: 'b', exerciseId: 'squat' };
  const c: RoutineItem = { id: 'c', exerciseId: 'press' };
  const d: RoutineItem = { id: 'd', exerciseId: 'squat' };
  const ids = (items: RoutineItem[] | undefined) => items?.map((i) => i.id);

  it('drops a row above or below the middle of the one under the pointer', () => {
    const rows = [
      { top: 0, height: 60 },
      { top: 68, height: 60 },
      { top: 136, height: 60 },
    ];
    expect(dropSlot(10, rows)).toBe(0);
    expect(dropSlot(40, rows)).toBe(1);
    expect(dropSlot(100, rows)).toBe(2);
    expect(dropSlot(180, rows)).toBe(3);
    expect(dropSlot(500, rows)).toBe(3);
  });

  it('copies one list’s order to another that has an exercise of its own', () => {
    // The session dropped b and added x just for today; the routine still has b.
    const session = [c, { id: 'x', exerciseId: 'squat' }, a];
    expect(ids(followOrder([a, b, c], session))).toEqual(['c', 'b', 'a']);
    expect(ids(followOrder([a, b, c], [a, b, c]))).toEqual(['a', 'b', 'c']);
  });

  it('takes the superset from the new order', () => {
    const order = [
      { ...a, group: 'g0' },
      { ...c, group: 'g0' },
      b,
    ];
    const out = followOrder([a, b, c], order);
    expect(ids(out)).toEqual(['a', 'c', 'b']);
    expect(out[0].group).toBe(out[1].group);
    expect(out[0].group).toBeDefined();
    expect(out[2].group).toBeUndefined();
  });

  it('saves a new order to the routine alone when no session is open', async () => {
    await db.routines.add({ id: 'r', spaceId: 's1', name: 'R', logStyle: 'sets', order: 0, items: [a, b, c, d] });
    await reorderItems({ routineId: 'r' }, 'd', 0);
    expect(ids((await db.routines.get('r'))?.items)).toEqual(['d', 'a', 'b', 'c']);
    // Down one, as the Move down button does: to the gap after the next row.
    await reorderItems({ routineId: 'r' }, 'a', 3);
    expect(ids((await db.routines.get('r'))?.items)).toEqual(['d', 'b', 'a', 'c']);
  });

  it('saves to the open session and its routine, so next week keeps it too', async () => {
    await db.routines.add({ id: 'r', spaceId: 's1', name: 'R', logStyle: 'sets', order: 0, items: [a, b, c] });
    await db.workouts.put(workout({ routineId: 'r', items: [a, b, c, { id: 'x', exerciseId: 'squat' }] }));
    await reorderItems({ workoutId: 'w1', routineId: 'r' }, 'c', 0);
    expect(ids((await db.workouts.get('w1'))?.items)).toEqual(['c', 'a', 'b', 'x']);
    expect(ids((await db.routines.get('r'))?.items)).toEqual(['c', 'a', 'b']);
    // Back where it was: nothing lost from either list.
    await reorderItems({ workoutId: 'w1', routineId: 'r' }, 'c', 3);
    expect(ids((await db.workouts.get('w1'))?.items)).toEqual(['a', 'b', 'c', 'x']);
    expect(ids((await db.routines.get('r'))?.items)).toEqual(['a', 'b', 'c']);
  });
});

describe('routine edits reaching a session already open', () => {
  const a: RoutineItem = { id: 'a', exerciseId: 'press', sets: 3 };
  const b: RoutineItem = { id: 'b', exerciseId: 'squat', sets: 2 };
  const c: RoutineItem = { id: 'c', exerciseId: 'pull', sets: 3 };
  const before = { name: 'Strength B', logStyle: 'session' as const, items: [a, b, c] };
  const session = { title: 'Strength B', logStyle: 'session' as const, items: [a, b, c] };

  it('takes out an exercise removed from the routine, and follows the new name', () => {
    const next = followRoutine(session, before, { ...before, name: 'B', items: [a, b] }, new Set());
    expect(next.title).toBe('B');
    expect(next.items.map((i) => i.id)).toEqual(['a', 'b']);
  });

  it('keeps a removed exercise that already has something logged or ticked', () => {
    const next = followRoutine(session, before, { ...before, items: [a, b] }, new Set(['c']));
    expect(next.items.map((i) => i.id)).toEqual(['a', 'b', 'c']);
  });

  it('adds a new exercise after the one before it', () => {
    const d: RoutineItem = { id: 'd', exerciseId: 'row', sets: 3 };
    const next = followRoutine(session, before, { ...before, items: [a, d, b, c] }, new Set());
    expect(next.items.map((i) => i.id)).toEqual(['a', 'd', 'b', 'c']);
  });

  it('takes an edited plan, but not over a change made just for today', () => {
    const swapped = { ...b, exerciseId: 'lunge' };
    const today = { ...session, items: [a, swapped, c] };
    const next = followRoutine(today, before, { ...before, items: [{ ...a, sets: 5 }, { ...b, sets: 4 }, c] }, new Set());
    expect(next.items.find((i) => i.id === 'a')?.sets).toBe(5);
    expect(next.items.find((i) => i.id === 'b')).toEqual(swapped);
  });

  it('leaves alone what the edit did not touch: a removal or order just for today, a session name', () => {
    const today = { title: 'Monday extra', logStyle: 'session' as const, items: [c, a] };
    const next = followRoutine(today, before, { ...before, name: 'B', items: [a, b, { ...c, sets: 4 }] }, new Set());
    expect(next.title).toBe('Monday extra');
    expect(next.items.map((i) => i.id)).toEqual(['c', 'a']);
  });

  it('follows a new order', () => {
    const next = followRoutine(session, before, { ...before, items: [c, a, b] }, new Set());
    expect(next.items.map((i) => i.id)).toEqual(['c', 'a', 'b']);
  });

  it('updates open sessions in the database, never finished ones', async () => {
    await db.routines.add({ id: 'r1', spaceId: 's1', name: 'Strength B', logStyle: 'sets', items: [item, other], order: 0 });
    await db.workouts.bulkAdd([
      workout({ id: 'open', routineId: 'r1', title: 'Strength B' }),
      workout({ id: 'done', routineId: 'r1', title: 'Strength B', status: 'done' }),
    ]);
    await updateRoutine('r1', { name: 'B', items: [item] });
    expect((await db.workouts.get('open'))?.items.map((i) => i.id)).toEqual(['i1']);
    expect((await db.workouts.get('open'))?.title).toBe('B');
    expect((await db.workouts.get('done'))?.items.map((i) => i.id)).toEqual(['i1', 'i2']);
    expect((await db.workouts.get('done'))?.title).toBe('Strength B');
  });
});

describe('a routine changed from the day: the pure helpers', () => {
  // A made-up routine: a superset of a and b, then c and d.
  const a: RoutineItem = { id: 'a', exerciseId: 'press', sets: 3, reps: '8–12', load: '16 kg', rest: 90, note: 'Slow down', group: 'g0' };
  const b: RoutineItem = { id: 'b', exerciseId: 'row', sets: 3, group: 'g0' };
  const c: RoutineItem = { id: 'c', exerciseId: 'squat', sets: 4 };
  const d: RoutineItem = { id: 'd', exerciseId: 'plank', sets: 2 };
  const routine = [a, b, c, d];

  it('a swap keeps the place, sets, reps, load, rest and superset, and clears the note', () => {
    const next = swapInRoutine(routine, 'a', 'lunge');
    expect(next.map((i) => i.id)).toEqual(['a', 'b', 'c', 'd']);
    expect(next[0]).toEqual({ id: 'a', exerciseId: 'lunge', sets: 3, reps: '8–12', load: '16 kg', rest: 90, group: 'g0' });
    expect(next[1].group).toBe('g0');
  });

  it('an add goes after the exercise it follows in the session, never inside a superset', () => {
    const n: RoutineItem = { id: 'n', exerciseId: 'curl', sets: 3, group: 'x' };
    expect(addToRoutine(routine, [a, b, c, n, d], n).map((i) => i.id)).toEqual(['a', 'b', 'c', 'n', 'd']);
    // Following the first of a superset, it lands after the whole superset, which stays whole.
    const next = addToRoutine(routine, [a, n, b, c, d], n);
    expect(next.map((i) => i.id)).toEqual(['a', 'b', 'n', 'c', 'd']);
    expect(next.map((i) => i.group)).toEqual(['g0', 'g0', undefined, undefined, undefined]);
  });

  it('an add skips exercises the routine does not have, and goes at the end when nothing comes before it', () => {
    const today: RoutineItem = { id: 't', exerciseId: 'dip', sets: 3 };
    const n: RoutineItem = { id: 'n', exerciseId: 'curl', sets: 3 };
    expect(addToRoutine(routine, [a, b, c, today, n, d], n).map((i) => i.id)).toEqual(['a', 'b', 'c', 'n', 'd']);
    expect(addToRoutine(routine, [n, a, b], n).map((i) => i.id)).toEqual(['a', 'b', 'c', 'd', 'n']);
  });

  it('a removal dissolves a superset left with one exercise, and refuses to empty the routine', () => {
    const next = removeFromRoutine(routine, 'b');
    expect(next?.map((i) => i.id)).toEqual(['a', 'c', 'd']);
    expect(next?.[0].group).toBeUndefined();
    expect(removeFromRoutine([c], 'c')).toBeUndefined();
  });

  describe('when "Routine too" is offered', () => {
    const r = { id: 'r1', items: routine };
    const open = { routineId: 'r1', status: 'in_progress' as const };

    it('for a swap, add or remove of an exercise in the routine, while the session is open', () => {
      expect(routineChoice(open, r, 'a', 'swap')).toBe(true);
      expect(routineChoice(open, r, undefined, 'add')).toBe(true);
      expect(routineChoice(open, r, 'c', 'remove')).toBe(true);
    });

    it('never for a session with no routine, nor for an exercise added just for today', () => {
      expect(routineChoice({ status: 'in_progress' }, undefined, 'a', 'swap')).toBe(false);
      expect(routineChoice({ status: 'in_progress' }, undefined, undefined, 'add')).toBe(false);
      expect(routineChoice(open, r, 'today-only', 'swap')).toBe(false);
      expect(routineChoice(open, r, 'today-only', 'remove')).toBe(false);
    });

    it('not for a finished session, nor removing the last exercise', () => {
      expect(routineChoice({ ...open, status: 'done' }, r, 'a', 'swap')).toBe(false);
      expect(routineChoice(open, { id: 'r1', items: [c] }, 'c', 'remove')).toBe(false);
    });

    it('for a single exercise on the week, a swap only', () => {
      const single = { id: 'r1', items: [c], single: true };
      expect(routineChoice(open, single, 'c', 'swap')).toBe(true);
      expect(routineChoice(open, single, undefined, 'add')).toBe(false);
      expect(routineChoice(open, single, 'c', 'remove')).toBe(false);
    });
  });
});
