import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db, TABLES, type Exercise, type Routine, type RoutineItem, type SetEntry, type Workout } from '../db/schema';
import { addExercise, removeExercise, swapExercise } from './logging';

// A made-up routine: a superset of press and row, then squat.
const ex = (id: string, name: string): Exercise => ({ id, name, measure: 'weight_reps', links: [] });
const a: RoutineItem = { id: 'a', exerciseId: 'press', sets: 3, note: 'Slow down', group: 'g0' };
const b: RoutineItem = { id: 'b', exerciseId: 'row', sets: 3, group: 'g0' };
const c: RoutineItem = { id: 'c', exerciseId: 'squat', sets: 4 };

const routine = (over: Partial<Routine> = {}): Routine => ({
  id: 'r1',
  spaceId: 's1',
  name: 'Upper A',
  logStyle: 'sets',
  items: [a, b, c],
  order: 0,
  ...over,
});

const session = (id: string, over: Partial<Workout> = {}): Workout => ({
  id,
  date: '2026-12-01',
  startedAt: 1,
  spaceId: 's1',
  routineId: 'r1',
  title: 'Upper A',
  logStyle: 'sets',
  status: 'in_progress',
  items: [a, b, c],
  ...over,
});

const logged = (workoutId: string, itemId: string, setNo: number): SetEntry => ({
  id: `${workoutId}:${itemId}:${setNo}`,
  workoutId,
  exerciseId: 'press',
  itemId,
  date: '2026-12-01',
  setNo,
  weight: 20,
  reps: 8,
});

const ids = (items?: RoutineItem[]) => items?.map((i) => i.id);
const exercisesOf = (items?: RoutineItem[]) => items?.map((i) => i.exerciseId);

beforeEach(async () => {
  for (const t of TABLES) await db.table(t).clear();
  await db.exercises.bulkAdd([ex('press', 'Press'), ex('row', 'Row'), ex('squat', 'Squat'), ex('lunge', 'Lunge'), ex('curl', 'Curl')]);
  await db.routines.add(routine());
  await db.workouts.add(session('w1'));
});

describe('a routine changed from the day: swap', () => {
  it('"Routine too" changes the routine and this session; the superset stays a superset', async () => {
    expect(await swapExercise('w1', 'a', 'lunge', true)).toBe(true);
    const r = await db.routines.get('r1');
    expect(exercisesOf(r?.items)).toEqual(['lunge', 'row', 'squat']);
    expect(r?.items[0]).toEqual({ id: 'a', exerciseId: 'lunge', sets: 3, group: 'g0' });
    expect(r?.items[1].group).toBe('g0');
    expect(exercisesOf((await db.workouts.get('w1'))?.items)).toEqual(['lunge', 'row', 'squat']);
  });

  it('"Today only" leaves the routine exactly as it was', async () => {
    const before = await db.routines.get('r1');
    expect(await swapExercise('w1', 'a', 'lunge', false)).toBe(false);
    expect(await db.routines.get('r1')).toEqual(before);
    expect(exercisesOf((await db.workouts.get('w1'))?.items)).toEqual(['lunge', 'row', 'squat']);
  });

  it('deletes the sets logged for the old exercise, as now', async () => {
    await db.sets.bulkAdd([logged('w1', 'a', 1), logged('w1', 'c', 1)]);
    await swapExercise('w1', 'a', 'lunge', true);
    expect((await db.sets.toArray()).map((s) => s.itemId)).toEqual(['c']);
  });

  it('renames a single exercise on the week after the new exercise', async () => {
    await db.routines.put(routine({ id: 'r2', name: 'Squat', single: true, items: [c] }));
    await db.workouts.add(session('w2', { routineId: 'r2', title: 'Squat', items: [c] }));
    await swapExercise('w2', 'c', 'lunge', true);
    expect(await db.routines.get('r2')).toMatchObject({ name: 'Lunge', single: true, items: [{ id: 'c', exerciseId: 'lunge' }] });
    expect((await db.workouts.get('w2'))?.title).toBe('Lunge');
  });

  it('another open session of the routine follows; a finished one does not', async () => {
    await db.workouts.bulkAdd([session('other'), session('done', { status: 'done' })]);
    await swapExercise('w1', 'c', 'lunge', true);
    expect(exercisesOf((await db.workouts.get('other'))?.items)).toEqual(['press', 'row', 'lunge']);
    expect(exercisesOf((await db.workouts.get('done'))?.items)).toEqual(['press', 'row', 'squat']);
  });

  it('an exercise added only for today changes today only, even if asked', async () => {
    const { itemId } = await addExercise('w1', 'curl', false);
    const before = await db.routines.get('r1');
    expect(await swapExercise('w1', itemId!, 'lunge', true)).toBe(false);
    expect(await db.routines.get('r1')).toEqual(before);
  });
});

describe('a routine changed from the day: add', () => {
  it('"Routine too" puts it at the end of the session and after the exercise it follows in the routine', async () => {
    // Today the squat was taken out, so the new exercise follows the row in the session.
    await removeExercise('w1', 'c', false);
    const { itemId, routine: changed } = await addExercise('w1', 'curl', true);
    expect(changed).toBe(true);
    expect(ids((await db.workouts.get('w1'))?.items)).toEqual(['a', 'b', itemId]);
    const r = await db.routines.get('r1');
    expect(ids(r?.items)).toEqual(['a', 'b', itemId, 'c']);
    expect(r?.items.map((i) => i.group)).toEqual(['g0', 'g0', undefined, undefined]);
  });

  it('"Today only" leaves the routine exactly as it was', async () => {
    const before = await db.routines.get('r1');
    const { routine: changed } = await addExercise('w1', 'curl', false);
    expect(changed).toBe(false);
    expect(await db.routines.get('r1')).toEqual(before);
    expect(exercisesOf((await db.workouts.get('w1'))?.items)).toEqual(['press', 'row', 'squat', 'curl']);
  });

  it('another open session of the routine follows; a finished one does not', async () => {
    await db.workouts.bulkAdd([session('other'), session('done', { status: 'done' })]);
    await addExercise('w1', 'curl', true);
    expect(exercisesOf((await db.workouts.get('other'))?.items)).toEqual(['press', 'row', 'squat', 'curl']);
    expect(exercisesOf((await db.workouts.get('done'))?.items)).toEqual(['press', 'row', 'squat']);
  });

  it('a session with no routine just adds for today', async () => {
    await db.workouts.add(session('quick', { routineId: undefined, title: 'Quick', items: [] }));
    const before = await db.routines.toArray();
    expect((await addExercise('quick', 'curl', true)).routine).toBe(false);
    expect(await db.routines.toArray()).toEqual(before);
    expect(exercisesOf((await db.workouts.get('quick'))?.items)).toEqual(['curl']);
  });
});

describe('a routine changed from the day: remove', () => {
  it('"Routine too" takes it out of both; a superset left with one dissolves cleanly', async () => {
    expect(await removeExercise('w1', 'b', true)).toBe(true);
    const r = await db.routines.get('r1');
    expect(ids(r?.items)).toEqual(['a', 'c']);
    expect(r?.items[0].group).toBeUndefined();
    const w = await db.workouts.get('w1');
    expect(ids(w?.items)).toEqual(['a', 'c']);
    expect(w?.items[0].group).toBeUndefined();
  });

  it('"Today only" leaves the routine exactly as it was', async () => {
    const before = await db.routines.get('r1');
    expect(await removeExercise('w1', 'b', false)).toBe(false);
    expect(await db.routines.get('r1')).toEqual(before);
    expect(ids((await db.workouts.get('w1'))?.items)).toEqual(['a', 'c']);
  });

  it('deletes the sets logged for it, as now', async () => {
    await db.sets.bulkAdd([logged('w1', 'b', 1), logged('w1', 'c', 1)]);
    await removeExercise('w1', 'b', true);
    expect((await db.sets.toArray()).map((s) => s.itemId)).toEqual(['c']);
  });

  it('refuses to empty a routine, or to take the exercise off a single', async () => {
    await db.routines.put(routine({ id: 'r2', items: [c] }));
    await db.routines.put(routine({ id: 'r3', name: 'Squat', single: true, items: [c] }));
    await db.workouts.bulkAdd([session('w2', { routineId: 'r2', items: [c] }), session('w3', { routineId: 'r3', items: [c] })]);
    expect(await removeExercise('w2', 'c', true)).toBe(false);
    expect(await removeExercise('w3', 'c', true)).toBe(false);
    expect(ids((await db.routines.get('r2'))?.items)).toEqual(['c']);
    expect(ids((await db.routines.get('r3'))?.items)).toEqual(['c']);
  });

  it('another open session of the routine follows; a finished one does not', async () => {
    await db.workouts.bulkAdd([session('other'), session('done', { status: 'done' })]);
    await removeExercise('w1', 'c', true);
    expect(ids((await db.workouts.get('other'))?.items)).toEqual(['a', 'b']);
    expect(ids((await db.workouts.get('done'))?.items)).toEqual(['a', 'b', 'c']);
  });
});
