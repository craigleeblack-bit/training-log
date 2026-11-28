import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { describe, expect, it } from 'vitest';
import { AppDB } from './schema';

/**
 * Nothing in the database's own code may create a programme: not a brand-new database, and not an
 * upgrade of an old one. (The owner kept seeing a programme come back after updates; this rules the
 * upgrades out. See docs/plans/one-off-sessions.md, step 5.)
 */

let n = 0;
const name = () => `programmes-test-${++n}`;

const V1 = {
  spaces: 'id, order',
  exercises: 'id, name',
  routines: 'id, spaceId, order',
  programmes: 'id, spaceId',
  workouts: 'id, date, spaceId, routineId, programmeId, status',
  sets: 'id, workoutId, exerciseId, date',
  notes: 'id, kind, order',
  settings: 'key',
};
const V2 = { exercises: 'id, name, category', timers: 'id, order', passes: 'id, order', tracks: 'id, workoutId, date' };

/** An old database with a little made-up data in it and no programmes. */
async function oldDatabase(dbName: string, version: 1 | 2) {
  const old = new Dexie(dbName);
  old.version(1).stores(V1);
  if (version === 2) old.version(2).stores(V2);
  await old.table('spaces').add({ id: 'home', name: 'Home', color: '#000', order: 0 });
  await old.table('routines').add({ id: 'r1', spaceId: 'home', name: 'Strength', logStyle: 'sets', items: [], order: 0, days: [0] });
  await old.table('workouts').add({
    id: 'w1',
    date: '2026-11-23',
    startedAt: 1,
    spaceId: 'home',
    routineId: 'r1',
    title: 'Strength',
    status: 'done',
    logStyle: 'sets',
    items: [],
  });
  old.close();
}

describe('programmes are never made by the database itself', () => {
  it('a brand-new database has none', async () => {
    const db = new AppDB(name());
    expect(await db.programmes.count()).toBe(0);
    db.close();
  });

  it.each([1, 2] as const)('a version %i database upgraded to the current version gains none', async (version) => {
    const dbName = name();
    await oldDatabase(dbName, version);
    const db = new AppDB(dbName);
    expect(await db.programmes.count()).toBe(0);
    // The rest of the data came through.
    expect(await db.routines.count()).toBe(1);
    expect(await db.workouts.count()).toBe(1);
    db.close();
  });

  it('a deleted programme stays deleted when the database is opened again', async () => {
    const dbName = name();
    const a = new AppDB(dbName);
    await a.programmes.add({ id: 'p1', spaceId: 'home', name: 'Made up', startDate: '2026-11-23', weeks: 4, slots: [], active: true });
    await a.programmes.delete('p1');
    a.close();
    const b = new AppDB(dbName);
    expect(await b.programmes.count()).toBe(0);
    b.close();
  });
});
