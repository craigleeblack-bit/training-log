import { describe, expect, it } from 'vitest';
import type { ExerciseMethod, RoutineItem, SetEntry, Side, TimerPreset } from '../db/schema';
import {
  asLadder,
  asSets,
  firstLadder,
  formatFromTimer,
  formatLabel,
  formatOf,
  ladderFits,
  ladderLine,
  ladderReps,
  ladderShape,
  methodPhases,
  roundsDone,
} from './method';

// Made-up examples only: this repository is public.
const plain: RoutineItem = { id: 'i1', exerciseId: 'squat', sets: 3, reps: '8', rest: 90 };
const emom: ExerciseMethod = { kind: 'emom', every: 60, rounds: 10 };
const intervals: ExerciseMethod = { kind: 'intervals', work: 30, rest: 30, rounds: 8 };
const amrap: ExerciseMethod = { kind: 'amrap', seconds: 300 };

describe('formatOf', () => {
  it('reads a plain item as Sets', () => {
    expect(formatOf(plain)).toBe('sets');
    expect(formatOf({ ...plain, repsBySet: [8] })).toBe('sets');
  });

  it('reads an older item with a typed ladder as Ladder, with no change to it', () => {
    expect(formatOf({ ...plain, repsBySet: [5, 4, 3, 2, 1] })).toBe('ladder');
    expect(formatOf({ ...plain, repsBySet: [3, 5, 7, 10] })).toBe('ladder');
  });

  it('reads a method as its own format, ahead of any ladder', () => {
    expect(formatOf({ ...plain, method: emom })).toBe('emom');
    expect(formatOf({ ...plain, method: amrap })).toBe('amrap');
    expect(formatOf({ ...plain, method: intervals, repsBySet: [1, 2] })).toBe('intervals');
  });
});

describe('ladders', () => {
  it('builds down, up and up-and-down ladders, not repeating the top', () => {
    expect(ladderReps(1, 5, 'down')).toEqual([5, 4, 3, 2, 1]);
    expect(ladderReps(1, 5, 'up')).toEqual([1, 2, 3, 4, 5]);
    expect(ladderReps(1, 3, 'upDown')).toEqual([1, 2, 3, 2, 1]);
  });

  it('gives one rung when low and high are the same, and copes with them swapped', () => {
    expect(ladderReps(4, 4, 'down')).toEqual([4]);
    expect(ladderReps(4, 4, 'upDown')).toEqual([4]);
    expect(ladderReps(5, 2, 'up')).toEqual([2, 3, 4, 5]);
    expect(ladderReps(0, 2, 'up')).toEqual([1, 2]);
  });

  it('reads the shape back from the numbers', () => {
    expect(ladderShape([5, 4, 3, 2, 1])).toEqual({ shape: 'down', low: 1, high: 5 });
    expect(ladderShape([2, 3, 4])).toEqual({ shape: 'up', low: 2, high: 4 });
    expect(ladderShape([1, 2, 3, 2, 1])).toEqual({ shape: 'upDown', low: 1, high: 3 });
    expect(ladderShape([6])).toEqual({ shape: 'down', low: 6, high: 6 });
  });

  it('keeps anything the builder could not make as custom', () => {
    expect(ladderShape([3, 5, 7, 10])).toBe('custom');
    expect(ladderShape([8, 8, 8])).toBe('custom');
    expect(ladderShape([1, 2, 3, 3, 2, 1])).toBe('custom');
    expect(ladderShape([1, 2, 3, 2])).toBe('custom');
    expect(ladderShape([])).toBe('custom');
  });

  it('round-trips every built shape', () => {
    for (const shape of ['down', 'up', 'upDown'] as const) {
      expect(ladderShape(ladderReps(2, 6, shape))).toEqual({ shape, low: 2, high: 6 });
    }
  });
});

describe('formatLabel', () => {
  it('labels each format for the pill', () => {
    expect(formatLabel(plain)).toBe('Sets · 3 × 8 · rest 1:30');
    expect(formatLabel({ ...plain, repsBySet: [5, 4, 3, 2, 1], eachSide: true })).toBe('Ladder · 5→1 each side');
    expect(formatLabel({ ...plain, repsBySet: [1, 2, 3, 2, 1] })).toBe('Ladder · 1→3→1');
    expect(formatLabel({ ...plain, repsBySet: [1, 2, 3] })).toBe('Ladder · 1→3');
    expect(formatLabel({ ...plain, repsBySet: [3, 5, 7, 10] })).toBe('Ladder · 3-5-7-10');
    expect(formatLabel({ ...plain, method: emom })).toBe('EMOM · 10 × 1:00');
    expect(formatLabel({ ...plain, method: amrap })).toBe('AMRAP · 5:00');
    expect(formatLabel({ ...plain, method: intervals })).toBe('Intervals · 30 s / 30 s × 8');
  });

  it('copes with missing values', () => {
    expect(formatLabel({})).toBe('Sets · 1 set');
    expect(formatLabel({ sets: 4 })).toBe('Sets · 4 sets');
    expect(formatLabel({ ...plain, rest: undefined, eachSide: true })).toBe('Sets · 3 × 8 each side');
    expect(formatLabel({ ...plain, reps: '5 each side', eachSide: true })).toBe('Sets · 3 × 5 each side · rest 1:30');
    expect(formatLabel({ ...plain, method: { kind: 'intervals', work: 90, rest: 0, rounds: 4 } })).toBe(
      'Intervals · 1:30 × 4 · no rest',
    );
    expect(formatLabel({ ...plain, method: { kind: 'emom', every: 45, rounds: 6 } })).toBe('EMOM · 6 × 0:45');
  });
});

describe('a method’s timer', () => {
  it('builds the same phases as the matching saved timer', () => {
    expect(methodPhases(emom)).toHaveLength(10);
    expect(methodPhases({ kind: 'emom', every: 10, rounds: 3 }, 5).map((p) => [p.kind, p.seconds])).toEqual([
      ['prep', 5],
      ['work', 10],
      ['work', 10],
      ['work', 10],
    ]);
    // Intervals drop the rest after the last round.
    expect(methodPhases({ kind: 'intervals', work: 20, rest: 10, rounds: 2 }).map((p) => [p.kind, p.seconds])).toEqual([
      ['work', 20],
      ['rest', 10],
      ['work', 20],
    ]);
    expect(methodPhases(amrap)).toEqual([expect.objectContaining({ kind: 'work', seconds: 300 })]);
  });
});

describe('roundsDone', () => {
  it('counts an EMOM round as done exactly on the minute', () => {
    expect(roundsDone(emom, 0)).toBe(0);
    expect(roundsDone(emom, 59.9)).toBe(0);
    expect(roundsDone(emom, 60)).toBe(1);
    expect(roundsDone(emom, 179)).toBe(2);
    expect(roundsDone({ kind: 'emom', every: 10, rounds: 3 }, 20)).toBe(2);
  });

  it('catches up after the phone slept, never past the last round', () => {
    expect(roundsDone(emom, 7 * 60 + 12)).toBe(7);
    expect(roundsDone(emom, 600)).toBe(10);
    expect(roundsDone(emom, 3 * 3600)).toBe(10);
    expect(roundsDone(emom, -5)).toBe(0);
  });

  it('counts an interval round when its work ends', () => {
    expect(roundsDone(intervals, 29)).toBe(0);
    expect(roundsDone(intervals, 30)).toBe(1);
    expect(roundsDone(intervals, 59)).toBe(1);
    expect(roundsDone(intervals, 90)).toBe(2);
    // Round 8's work ends at 7 × 60 + 30; the run has no rest after it.
    expect(roundsDone(intervals, 449)).toBe(7);
    expect(roundsDone(intervals, 450)).toBe(8);
    expect(roundsDone(intervals, 10_000)).toBe(8);
  });

  it('gives an AMRAP no rounds', () => {
    expect(roundsDone(amrap, 0)).toBe(0);
    expect(roundsDone(amrap, 600)).toBe(0);
  });
});

describe('formatFromTimer', () => {
  const preset = (spec: TimerPreset['spec']): Pick<TimerPreset, 'spec'> => ({ spec });

  it('turns an attached EMOM, AMRAP or intervals timer into that format', () => {
    expect(formatFromTimer(preset({ mode: 'emom', every: 60, rounds: 12 }))).toEqual({ kind: 'emom', every: 60, rounds: 12 });
    expect(formatFromTimer(preset({ mode: 'amrap', seconds: 600 }))).toEqual({ kind: 'amrap', seconds: 600 });
    expect(formatFromTimer(preset({ mode: 'intervals', work: 20, rest: 10, rounds: 8 }))).toEqual({
      kind: 'intervals',
      work: 20,
      rest: 10,
      rounds: 8,
    });
  });

  it('flattens sets of intervals into rounds and leaves out warm-up and cool-down', () => {
    expect(
      formatFromTimer(preset({ mode: 'intervals', warmup: 300, work: 40, rest: 20, rounds: 5, sets: 2, setRest: 60, cooldown: 120 })),
    ).toEqual({ kind: 'intervals', work: 40, rest: 20, rounds: 10 });
  });

  it('gives nothing for a countdown, a stopwatch, or a timer that could not run', () => {
    expect(formatFromTimer(preset({ mode: 'countdown', seconds: 90 }))).toBeUndefined();
    expect(formatFromTimer(preset({ mode: 'stopwatch' }))).toBeUndefined();
    expect(formatFromTimer(preset({ mode: 'emom', every: 0, rounds: 5 }))).toBeUndefined();
    expect(formatFromTimer(preset({ mode: 'amrap', seconds: 0 }))).toBeUndefined();
  });
});

describe('ladderLine', () => {
  let n = 0;
  const entry = (setNo: number, reps: number, weight?: number, side?: Side): SetEntry => ({
    id: `s${n++}`,
    workoutId: 'w1',
    exerciseId: 'press',
    itemId: 'i1',
    date: '2026-01-05',
    setNo,
    reps,
    weight,
    side,
  });
  const eachSide = (ladder: number[], weight?: number): SetEntry[] =>
    ladder.flatMap((reps, i) => [entry(i + 1, reps, weight, 'L'), entry(i + 1, reps, weight, 'R')]);

  it('reads a ladder each side at one weight as a ladder', () => {
    expect(ladderLine(eachSide([5, 4, 3, 2, 1], 12), 'weight_reps')).toBe('12 kg × 5-4-3-2-1 each side');
  });

  it('reads a ladder with no weight, or on one side only', () => {
    expect(ladderLine(eachSide([1, 2, 3, 2, 1]), 'reps')).toBe('1-2-3-2-1 each side');
    expect(ladderLine([1, 2, 3].map((r, i) => entry(i + 1, r, 20)), 'weight_reps')).toBe('20 kg × 1-2-3');
  });

  it('falls back to the usual line when a rung is missed', () => {
    const missed = eachSide([5, 4, 3, 2, 1], 12).filter((s) => s.setNo !== 3);
    expect(ladderLine(missed, 'weight_reps')).toBe('12 kg × 5/5, 4/4, 2/2, 1/1 (L/R)');
  });

  it('falls back when one side differs or only one side was logged', () => {
    const rows = eachSide([5, 4, 3], 12);
    rows[3] = { ...rows[3], reps: 3 }; // rung 2, right: 3 rather than 4
    expect(ladderLine(rows, 'weight_reps')).toBe('12 kg × 5/5, 4/3, 3/3 (L/R)');
    const leftOnly = eachSide([5, 4, 3], 12).filter((s) => !(s.setNo === 3 && s.side === 'R'));
    expect(ladderLine(leftOnly, 'weight_reps')).toBe('12 kg × 5/5, 4/4, 3/– (L/R)');
  });

  it('falls back when the weight changes or the reps are not a ladder', () => {
    expect(ladderLine([entry(1, 3, 20), entry(2, 2, 22), entry(3, 1, 24)], 'weight_reps')).toBe('20 kg × 3, 22 kg × 2, 24 kg × 1');
    expect(ladderLine([entry(1, 8, 16), entry(2, 8, 16), entry(3, 8, 16)], 'weight_reps')).toBe('3 × 8 @ 16 kg');
    expect(ladderLine([entry(1, 3, 16), entry(2, 5, 16), entry(3, 7, 16)], 'weight_reps')).toBe('16 kg × 3, 5, 7');
  });
});

describe('switching format', () => {
  it('Sets to Ladder: one set per rung, no timed method', () => {
    const item: RoutineItem = { ...plain, method: emom };
    const out = asLadder(item, [3, 2, 1]);
    expect(out).toMatchObject({ sets: 3, repsBySet: [3, 2, 1], reps: '8', rest: 90 });
    expect(out.method).toBeUndefined();
    expect(item.method).toEqual(emom); // the item given is not changed
  });

  it('Ladder to Sets: drops the targets, keeps the set count and the reps', () => {
    const out = asSets({ ...plain, sets: 5, repsBySet: [5, 4, 3, 2, 1] });
    expect(out).toMatchObject({ sets: 5, reps: '8' });
    expect('repsBySet' in out).toBe(false);
  });

  it('a ladder with no reps of its own keeps the first rung as its reps', () => {
    expect(asSets({ id: 'i', exerciseId: 'e', sets: 3, repsBySet: [3, 2, 1] })).toMatchObject({ sets: 3, reps: '3' });
  });

  it('starts a new ladder down to 1, from the reps but no higher than 5', () => {
    expect(firstLadder({ reps: '8' })).toEqual({ shape: 'down', low: 1, high: 5 });
    expect(firstLadder({ reps: '3' })).toEqual({ shape: 'down', low: 1, high: 3 });
    expect(firstLadder({})).toEqual({ shape: 'down', low: 1, high: 5 });
  });

  it('offers a ladder only for exercises counted in reps', () => {
    expect(ladderFits('weight_reps')).toBe(true);
    expect(ladderFits('reps')).toBe(true);
    expect(ladderFits('rounds')).toBe(true);
    expect(ladderFits('time')).toBe(false);
    expect(ladderFits('distance')).toBe(false);
  });
});
