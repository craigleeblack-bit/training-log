import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { AppDB, type SetEntry, type Track, type Workout } from './schema';
import {
  describePlan,
  exportBackup,
  importBackup,
  restorePlan,
  restorePointDb,
  restorePointSavedAt,
  undoRestore,
  validateBackup,
  type Backup,
} from './backup';

let n = 0;
const freshDb = () => new AppDB(`backup-test-${++n}`);

const workout = (id: string): Workout => ({
  id,
  date: '2026-11-23',
  startedAt: 0,
  spaceId: 's1',
  title: 'Strength',
  logStyle: 'sets',
  status: 'done',
  items: [],
});
const set = (id: string, workoutId: string): SetEntry => ({ id, workoutId, exerciseId: 'e1', date: '2026-11-23', setNo: 1, reps: 5 });
const route = (id: string, workoutId: string): Track => ({
  id,
  workoutId,
  date: '2026-11-23',
  activity: 'run',
  startedAt: 0,
  segments: [],
  metres: 3000,
  seconds: 900,
  source: 'gps',
});

/** A backup file holding only the sections given, as an older or partial file would. */
const file = (data: Partial<Backup['data']>): Backup => ({ app: 'training-log', version: 2, exportedAt: '2026-11-28T10:00:00Z', data } as Backup);

/** A device with two sessions, a set and a route. */
async function filled(): Promise<AppDB> {
  const db = freshDb();
  await db.spaces.add({ id: 's1', name: 'Home', color: '#000', icon: 'home', order: 0 });
  await db.workouts.bulkAdd([workout('w1'), workout('w2')]);
  await db.sets.add(set('x1', 'w1'));
  await db.tracks.add(route('t1', 'w2'));
  return db;
}

beforeEach(async () => {
  await restorePointDb.points.clear();
});

describe('what a restore replaces', () => {
  it('a notes-only file in replace mode keeps the sessions and routes', async () => {
    const db = await filled();
    await importBackup(db, file({ notes: [{ id: 'n1', kind: 'note', title: 'Hello', body: '', order: 0 }] }), 'replace');
    expect(await db.workouts.count()).toBe(2);
    expect(await db.sets.count()).toBe(1);
    expect(await db.tracks.count()).toBe(1);
    expect(await db.notes.count()).toBe(1);
  });

  it('a file with sessions replaces the sets and routes too, even when it has none', async () => {
    const db = await filled();
    await importBackup(db, file({ workouts: [workout('w9')] }), 'replace');
    expect((await db.workouts.toArray()).map((w) => w.id)).toEqual(['w9']);
    expect(await db.sets.count()).toBe(0);
    expect(await db.tracks.count()).toBe(0);
    // Spaces were not in the file, so they stay.
    expect(await db.spaces.count()).toBe(1);
  });

  it('says what it will do in short lines', () => {
    const plan = restorePlan(file({ workouts: [workout('w9')], tracks: [route('t9', 'w9')] }), 'replace', { workoutIds: [] });
    expect(plan.replace).toEqual(['workouts', 'sets', 'tracks']);
    expect(describePlan(plan)).toBe(
      'Replaces: sessions (1), sets (0), routes (1).\nKeeps: spaces, exercises, routines, programmes, notes, settings, timers, passes.',
    );
    // A section empty both here and in the file is left out.
    expect(describePlan(plan, { workouts: 4, sets: 0, tracks: 0 }).split('\n')[0]).toBe('Replaces: sessions (1), routes (1).');
  });

  it('merge lets sets point at sessions already on the device', () => {
    const plan = restorePlan(file({ sets: [set('x2', 'w1')] }), 'merge', { workoutIds: ['w1'] });
    expect(plan.merge).toEqual(['sets']);
    expect(plan.counts.sets).toBe(1);
  });

  it('leaves out routes cut off from their session', () => {
    const plan = restorePlan(file({ workouts: [workout('w1')], tracks: [route('t1', 'w1'), route('lost', 'gone')] }), 'replace', {
      workoutIds: [],
    });
    expect((plan.rows.tracks as Track[]).map((t) => t.id)).toEqual(['t1']);
  });
});

describe('refusing a damaged file', () => {
  it('names the damaged section in plain words', () => {
    expect(() => validateBackup(file({ workouts: [{ id: 'w1', date: '2026-11-23' } as unknown as Workout] }))).toThrow(
      "The backup's sessions are damaged.",
    );
    expect(() => validateBackup(file({ tracks: [{ id: 't1', workoutId: 'w1' } as unknown as Track] }))).toThrow(
      "The backup's routes are damaged.",
    );
    expect(() => validateBackup(file({ settings: [{ value: 1 }] as never }))).toThrow("The backup's settings are damaged.");
    expect(() => validateBackup(file({ spaces: ['Home'] as never }))).toThrow("The backup's spaces are damaged.");
  });

  it('refuses a damaged row, and writes nothing', async () => {
    const db = await filled();
    const before = await exportBackup(db);
    await expect(importBackup(db, file({ workouts: [workout('w9')], sets: [{ id: 'x', workoutId: 'w9' } as never] }))).rejects.toThrow(
      "The backup's sets are damaged.",
    );
    expect((await exportBackup(db)).data).toEqual(before.data);
    expect(await restorePointSavedAt()).toBeUndefined();
  });

  it('refuses sets that point at a session that will not exist, and writes nothing', async () => {
    const db = await filled();
    const before = await exportBackup(db);
    await expect(importBackup(db, file({ workouts: [workout('w9')], sets: [set('x9', 'w1')] }), 'replace')).rejects.toThrow(
      "The backup's sets are damaged.",
    );
    expect((await exportBackup(db)).data).toEqual(before.data);
  });
});

describe('undoing a restore', () => {
  it('brings back the exact earlier data, then forgets the restore point', async () => {
    const db = await filled();
    await db.settings.put({ key: 'distanceUnit', value: 'mi' });
    const before = await exportBackup(db);

    await importBackup(db, file({ workouts: [workout('w9')], settings: [] }), 'replace');
    expect(await db.workouts.count()).toBe(1);
    expect(await restorePointSavedAt()).toBeDefined();

    expect(await undoRestore(db)).toBe(true);
    expect((await exportBackup(db)).data).toEqual(before.data);
    expect(await restorePointSavedAt()).toBeUndefined();
    // Nothing left to undo.
    expect(await undoRestore(db)).toBe(false);
  });

  it('a new restore writes over the restore point', async () => {
    const db = await filled();
    await importBackup(db, file({ notes: [] }), 'replace');
    await db.workouts.add(workout('w3'));
    await importBackup(db, file({ notes: [] }), 'replace');
    await undoRestore(db);
    // Back to just before the second restore, with w3 in it.
    expect((await db.workouts.toArray()).map((w) => w.id).sort()).toEqual(['w1', 'w2', 'w3']);
  });
});
