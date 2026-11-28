import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db, TABLES, type Exercise, type TimerPreset } from '../db/schema';
import { attachTimer, createTimerFor } from '../actions';
import { attachedTimer, startPreset, timerTap, type TimerStarter } from './exerciseTimer';
import { buildPhases, type Phase, type TimerSpec } from './timer';

const plank: Exercise = { id: 'plank', name: 'Plank', measure: 'time', links: [] };
const tabata: TimerPreset = { id: 't1', name: 'Tabata', spec: { mode: 'intervals', work: 20, rest: 10, rounds: 8 }, order: 0 };
const minute: TimerPreset = { id: 't2', name: 'One minute', spec: { mode: 'countdown', seconds: 60 }, order: 1 };

/** Stands in for the running timer, remembering what it was asked to start. */
function fakeTimer() {
  const started: { phases: Phase[]; name: string; spec?: TimerSpec }[] = [];
  const timer: TimerStarter = { start: (phases, name, spec) => started.push({ phases, name, spec }) };
  return { timer, started };
}

describe('the exercise timer, worked out', () => {
  it('finds the attached timer', () => {
    expect(attachedTimer({ timerId: 't2' }, [tabata, minute])).toBe(minute);
  });

  it('with none attached, a tap makes a new one named after the exercise', () => {
    expect(attachedTimer(plank, [tabata])).toBeUndefined();
    expect(timerTap(plank, [tabata])).toEqual({ kind: 'new', name: 'Plank' });
  });

  it('a deleted timer counts as none, and does not crash', () => {
    const dangling = { ...plank, timerId: 'gone' };
    expect(attachedTimer(dangling, [tabata])).toBeUndefined();
    expect(timerTap(dangling, [])).toEqual({ kind: 'new', name: 'Plank' });
  });

  it('with one attached, a tap starts it as the Timer tab would', () => {
    const tap = timerTap({ ...plank, timerId: 't1' }, [tabata, minute]);
    expect(tap).toEqual({ kind: 'start', preset: tabata });
    const { timer, started } = fakeTimer();
    if (tap.kind === 'start') startPreset(timer, tap.preset, 5);
    expect(started).toEqual([{ phases: buildPhases(tabata.spec, 5), name: 'Tabata', spec: tabata.spec }]);
    expect(started[0].phases[0].kind).toBe('prep');
  });
});

describe('attaching and detaching', () => {
  beforeEach(async () => {
    for (const t of TABLES) await db.table(t).clear();
    await db.exercises.add(plank);
    await db.timers.bulkAdd([tabata, minute]);
  });

  it('attaches a saved timer, changes it, and detaches it without deleting it', async () => {
    await attachTimer('plank', 't1');
    expect((await db.exercises.get('plank'))?.timerId).toBe('t1');
    await attachTimer('plank', 't2');
    expect((await db.exercises.get('plank'))?.timerId).toBe('t2');
    await attachTimer('plank', undefined);
    const ex = await db.exercises.get('plank');
    expect(ex && 'timerId' in ex).toBe(false);
    expect(await db.timers.count()).toBe(2);
  });

  it('makes a new timer for the exercise, at the end of the list, and attaches it', async () => {
    const spec: TimerSpec = { mode: 'countdown', seconds: 45 };
    const made = await createTimerFor('plank', 'Plank', spec);
    expect(made).toMatchObject({ name: 'Plank', spec, order: 2 });
    expect(await db.timers.get(made.id)).toEqual(made);
    const ex = await db.exercises.get('plank');
    expect(ex?.timerId).toBe(made.id);
    // The next tap starts it directly.
    expect(timerTap(ex!, await db.timers.toArray())).toEqual({ kind: 'start', preset: made });
  });

  it('a timer deleted after attaching leaves the exercise as if it had none', async () => {
    await attachTimer('plank', 't1');
    await db.timers.delete('t1');
    const ex = await db.exercises.get('plank');
    expect(timerTap(ex!, await db.timers.toArray())).toEqual({ kind: 'new', name: 'Plank' });
  });
});
