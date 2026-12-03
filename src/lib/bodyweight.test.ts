import { describe, expect, it } from 'vitest';
import type { Exercise, SetEntry } from '../db/schema';
import { setsLine, setVolume } from '../db/queries';
import { effectiveLoad, guessBodyweight, shownAs, usesBodyWeight } from './bodyweight';
import { loggedLine } from './method';
import { metricsFor, metricValue, newRecords, records } from './stats';

const set = (setNo: number, reps: number, weight?: number, over: Partial<SetEntry> = {}): SetEntry => ({
  id: `s${setNo}`,
  workoutId: 'w',
  exerciseId: 'pu',
  date: '2026-11-24',
  setNo,
  reps,
  ...(weight != null ? { weight } : {}),
  ...over,
});
const pullUps: Exercise = { id: 'pu', name: 'Pull-ups', measure: 'reps', links: [] };

describe('which exercises use body weight', () => {
  it('guesses from the name', () => {
    expect(['Pull-ups', 'Chin up', 'Push-ups', 'Press-up', 'Weighted dips'].every(guessBodyweight)).toBe(true);
    expect(['Bench press', 'Dip machine', 'Plank', 'Goblet squat', 'Scapular push-ups'].some(guessBodyweight)).toBe(false);
  });

  it('goes by the choice first, and only for reps', () => {
    expect(usesBodyWeight(pullUps)).toBe(true);
    expect(usesBodyWeight({ ...pullUps, bodyweight: false })).toBe(false);
    expect(usesBodyWeight({ name: 'Lunge', measure: 'weight_reps', bodyweight: true })).toBe(true);
    expect(usesBodyWeight({ ...pullUps, measure: 'time', bodyweight: true })).toBe(false);
    expect(shownAs(pullUps)).toBe('bodyweight');
  });
});

describe('what a set lifted', () => {
  it('uses the body weight saved with the set, else the setting', () => {
    expect(effectiveLoad({ weight: 10, bodyWeight: 80 }, 90)).toBe(90);
    expect(effectiveLoad({ weight: 10 }, 90)).toBe(100);
    expect(effectiveLoad({ weight: -20, bodyWeight: 80 })).toBe(60);
    expect(effectiveLoad({ weight: 10 })).toBeUndefined();
  });

  it('charts a workload that a later setting does not change, and old sets by the setting', () => {
    const sets = [set(1, 5, 10, { bodyWeight: 80 }), set(2, 10)];
    expect(metricValue([sets[0]], 'bodyload', { bodyWeight: 100 })).toBe(450);
    expect(metricValue(sets, 'bodyload', { bodyWeight: 100 })).toBe(1450);
    expect(metricsFor('bodyweight')).toEqual(['reps']);
    expect(metricsFor('bodyweight', { bodyWeight: 80, added: true })).toEqual(['reps', 'added', 'bodyload']);
  });

  it('never takes help from a band off the weight moved', () => {
    expect(setVolume(set(1, 5, -20))).toBe(0);
  });
});

describe('how it reads', () => {
  it('says what was added, and plain reps when nothing was', () => {
    expect(setsLine([set(1, 5, 10)], 'bodyweight')).toBe('BW + 10 kg × 5');
    expect(setsLine([set(1, 5, 10), set(2, 5, 10)], 'bodyweight')).toBe('2 × 5 @ BW + 10 kg');
    expect(setsLine([set(1, 5, 10), set(2, 4, 10)], 'bodyweight')).toBe('BW + 10 kg × 5, 4');
    expect(setsLine([set(1, 5, 10), set(2, 8, 0)], 'bodyweight')).toBe('BW + 10 kg × 5, BW × 8');
    expect(setsLine([set(1, 8, -20)], 'bodyweight')).toBe('BW − 20 kg × 8');
    expect(setsLine([set(1, 8, 0), set(2, 8)], 'bodyweight')).toBe('2 × 8');
    expect(setsLine([set(1, 8), set(2, 7)], 'bodyweight')).toBe('8, 7');
  });

  it('reads a ladder and an AMRAP too', () => {
    expect(loggedLine([set(1, 3, 10), set(2, 2, 10), set(3, 1, 10)], 'bodyweight')).toBe('BW + 10 kg × 3-2-1');
    expect(loggedLine([set(1, 23, 0)], 'bodyweight', { kind: 'amrap', seconds: 300 })).toBe('AMRAP · 5:00 · 23 reps');
  });

  it('keeps bests for reps and weight added, with no estimated 1RM', () => {
    expect(records([set(1, 12, 0), set(2, 5, 10)], 'bodyweight').map((r) => `${r.label}: ${r.value}`)).toEqual([
      'Most weight added: BW + 10 kg × 5',
      'Most reps in a set: 12',
    ]);
  });

  it('counts the first weight added as heavier than sets from before', () => {
    const w = (id: string) => ({ id, date: '2026-11-24', startedAt: 1, spaceId: 's', title: 't', logStyle: 'sets' as const, items: [], status: 'done' as const });
    const sets = [set(1, 8, undefined, { workoutId: 'old' }), set(1, 5, 10, { workoutId: 'new' })];
    expect(newRecords({ workouts: [w('old'), w('new')], sets, tracks: [] }, 'new', [pullUps])).toEqual(['Pull-ups: heaviest yet, BW + 10 kg × 5']);
  });
});
