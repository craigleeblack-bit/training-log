import { describe, expect, it } from 'vitest';
import type { ExerciseMethod, RoutineItem, SetEntry, Side, TimerPreset } from '../db/schema';
import {
  asLadder,
  asSets,
  asStraight,
  asTimed,
  firstLadder,
  formatFromTimer,
  formatLabel,
  formatOf,
  itemLine,
  ladderFits,
  ladderLine,
  ladderReps,
  ladderShape,
  ladderTotal,
  isStraight,
  ladderRungs,
  withRungs,
  loggedLine,
  methodPhases,
  roundsDone,
  savesAs,
} from './method';
import { methodIn, straightIn } from '../db/queries';
import { targetLine } from './prescription';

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

// Step 5: Edit routine, the routine lists, History, "Last time" and the Claude context.
describe('routines made before formats (step 5)', () => {
  // An item as Edit routine saved it before step 5: a typed ladder, left and right, no method.
  const older: RoutineItem = { id: 'i2', exerciseId: 'press', sets: 5, repsBySet: [5, 4, 3, 2, 1], eachSide: true, load: '12 kg', rest: 60 };
  const sided: RoutineItem = { id: 'i3', exerciseId: 'row', sets: 3, reps: '8', eachSide: true, rest: 90 };

  it('reads an older ladder each side as Ladder, and plain sides as Sets', () => {
    expect(formatOf(older)).toBe('ladder');
    expect(formatLabel(older)).toBe('Ladder · 5→1 each side');
    expect(formatOf(sided)).toBe('sets');
    expect(formatLabel(sided)).toBe('Sets · 3 × 8 each side · rest 1:30');
  });

  it('keeps the sides and the rest when the ladder is typed again or built', () => {
    const typed = asLadder(older, [3, 5, 7, 10]);
    expect(typed).toEqual({ ...older, repsBySet: [3, 5, 7, 10], sets: 4 });
    expect(ladderShape(typed.repsBySet!)).toBe('custom');
    expect(formatLabel(typed)).toBe('Ladder · 3-5-7-10 each side');
    expect(asLadder(older, ladderReps(1, 3, 'down'))).toEqual({ ...older, repsBySet: [3, 2, 1], sets: 3 });
  });

  it('back to Sets keeps the sides, the set count and the first rung as its reps', () => {
    expect(asSets(older)).toEqual({ id: 'i2', exerciseId: 'press', sets: 5, reps: '5', eachSide: true, load: '12 kg', rest: 60 });
  });

  it('gives a short line for the routine lists', () => {
    expect(itemLine(older)).toBe('Ladder · 5→1 each side · 12 kg');
    expect(itemLine(sided)).toBe('3 × 8 · each side');
    expect(itemLine({ ...plain, load: '16 kg' })).toBe('3 × 8 · 16 kg');
    expect(itemLine({ ...plain, method: emom, sets: 10, reps: '15', load: '24 kg' })).toBe('EMOM · 10 × 1:00 · 24 kg');
    expect(itemLine({ ...plain, method: amrap, sets: 1 })).toBe('AMRAP · 5:00');
    expect(itemLine({})).toBe('');
  });
});

describe('loggedLine (History, Last time, Claude)', () => {
  let n = 0;
  const entry = (setNo: number, reps: number, weight?: number, side?: Side): SetEntry => ({
    id: `h${n++}`,
    workoutId: 'w1',
    exerciseId: 'swing',
    itemId: 'i1',
    date: '2026-01-05',
    setNo,
    reps,
    weight,
    side,
  });

  it('with no method, reads a ladder as one and plain sets as usual', () => {
    const ladder = [5, 4, 3, 2, 1].flatMap((r, i) => [entry(i + 1, r, 12, 'L'), entry(i + 1, r, 12, 'R')]);
    expect(loggedLine(ladder, 'weight_reps')).toBe('12 kg × 5-4-3-2-1 each side');
    expect(loggedLine([1, 2, 3].map((s) => entry(s, 8, 16)), 'weight_reps')).toBe('3 × 8 @ 16 kg');
  });

  it('puts an EMOM, an Intervals or an AMRAP first', () => {
    const rounds = [1, 2, 3].map((s) => entry(s, 15, 24));
    expect(loggedLine(rounds, 'weight_reps', { kind: 'emom', every: 60, rounds: 3 })).toBe('EMOM · 3 × 1:00 · 3 × 15 @ 24 kg');
    expect(loggedLine(rounds, 'weight_reps', { ...intervals, rounds: 3 })).toBe('Intervals · 30 s / 30 s × 3 · 3 × 15 @ 24 kg');
    expect(loggedLine([entry(1, 8, 19)], 'weight_reps', amrap)).toBe('AMRAP · 5:00 · 19 kg × 8');
    expect(loggedLine([entry(1, 23)], 'reps', amrap)).toBe('AMRAP · 5:00 · 23 reps');
  });

  it('says nothing when nothing was logged', () => {
    expect(loggedLine([], 'weight_reps', emom)).toBe('');
    expect(loggedLine([], 'reps')).toBe('');
  });

  it('finds the method from the session copy the sets were logged against', () => {
    const items: RoutineItem[] = [
      { id: 'a', exerciseId: 'swing', sets: 3 },
      { id: 'i1', exerciseId: 'swing', sets: 10, method: emom },
    ];
    expect(methodIn({ items }, [entry(1, 15)])).toEqual(emom);
    // Sets from before items were tracked match the exercise's first item.
    const { itemId: _gone, ...untracked } = entry(1, 15);
    expect(methodIn({ items }, [untracked])).toBeUndefined();
    expect(methodIn({ items: [items[1]] }, [untracked])).toEqual(emom);
    expect(methodIn(undefined, [entry(1, 15)])).toBeUndefined();
    expect(methodIn({ items }, [])).toBeUndefined();
  });
});

// docs/plans/continuous-ladder.md: a ladder done straight through, all the rungs in one set.
describe('a ladder done straight through', () => {
  // Rest between rungs, as the sheet makes it today: 5 4 3 2 1, left and right, 2:00 rest.
  const between: RoutineItem = { id: 'i4', exerciseId: 'press', sets: 5, repsBySet: [5, 4, 3, 2, 1], eachSide: true, rest: 120, load: '12 kg' };
  const straight = asStraight(between);

  it('reads as Ladder, and says which kind', () => {
    expect(straight).toEqual({ id: 'i4', exerciseId: 'press', sets: 1, rungs: [5, 4, 3, 2, 1], eachSide: true, rest: 120, load: '12 kg' });
    expect(formatOf(straight)).toBe('ladder');
    expect(formatOf({ rungs: [3, 2, 1] })).toBe('ladder');
    expect(formatOf({ rungs: [3] })).toBe('sets');
    expect(isStraight(straight)).toBe(true);
    expect(isStraight(between)).toBe(false);
    expect(isStraight({ rungs: [3, 2, 1], method: { kind: 'amrap', seconds: 60 } })).toBe(false);
  });

  it('adds up the rungs, twice each side', () => {
    expect(ladderTotal([5, 4, 3, 2, 1], true)).toBe(30);
    expect(ladderTotal([1, 2, 3, 2, 1], true)).toBe(18);
    expect(ladderTotal([5, 4, 3, 2, 1])).toBe(15);
    expect(ladderTotal([3, 5, 7, 10], false)).toBe(25);
  });

  it('rest between → straight → rest between keeps the rungs, Each side and Rest', () => {
    const back = asLadder(straight, straight.rungs!);
    expect(back).toEqual(between);
    expect('rungs' in back).toBe(false);
  });

  it('keeps the times through when the rungs change, and starts at 1 from rest between', () => {
    const three = { ...straight, sets: 3 };
    expect(asStraight(three, [4, 3, 2, 1])).toMatchObject({ sets: 3, rungs: [4, 3, 2, 1] });
    expect(asStraight(between, [3, 2, 1]).sets).toBe(1);
  });

  it('new rungs from the sheet keep the ladder the kind it is', () => {
    expect(ladderRungs(straight)).toEqual([5, 4, 3, 2, 1]);
    expect(ladderRungs(between)).toEqual([5, 4, 3, 2, 1]);
    expect(withRungs({ ...straight, sets: 3 }, [3, 2, 1])).toMatchObject({ sets: 3, rungs: [3, 2, 1] });
    expect(withRungs(between, [3, 2, 1])).toMatchObject({ sets: 3, repsBySet: [3, 2, 1] });
  });

  it('back to Sets keeps the times through and takes the total as its reps', () => {
    const out = asSets({ ...straight, sets: 3 });
    expect(out).toEqual({ id: 'i4', exerciseId: 'press', sets: 3, reps: '30', eachSide: true, rest: 120, load: '12 kg' });
    expect(formatLabel(out)).toBe('Sets · 3 × 30 each side · rest 2:00');
  });

  it('a timed format clears the rungs', () => {
    const out = asTimed(straight, { kind: 'emom', every: 60, rounds: 4 });
    expect('rungs' in out).toBe(false);
    expect(formatOf(out)).toBe('emom');
  });

  it('saves one total each time through, so switching to or from it with sets logged asks', () => {
    expect(savesAs(straight)).toBe('ladders');
    expect(savesAs(between)).toBe('sets');
    expect(savesAs(asSets(straight))).toBe('sets');
  });

  it('labels the pill, the routine lists and a tick-off target', () => {
    const three = { ...straight, sets: 3 };
    expect(formatLabel(three)).toBe('Ladder · 3 × 5→1 each side · rest 2:00');
    expect(formatLabel({ ...three, eachSide: undefined, rest: undefined })).toBe('Ladder · 3 × 5→1');
    expect(formatLabel({ sets: 2, rungs: [3, 5, 7, 10] })).toBe('Ladder · 2 × 3-5-7-10');
    expect(itemLine(three)).toBe('Ladder · 3 × 5→1 each side · 12 kg');
    expect(targetLine(three)).toBe('Ladder · 3 × 5→1 each side · rest 2:00');
    // Rest between rungs reads as before.
    expect(formatLabel(between)).toBe('Ladder · 5→1 each side');
    expect(itemLine(between)).toBe('Ladder · 5→1 each side · 12 kg');
    expect(targetLine(between)).toBe('5 sets: 5-4-3-2-1 · each side');
  });

  it('reads in History as the ladder, then its totals', () => {
    const set = (setNo: number, reps: number, weight?: number): SetEntry => ({
      id: `s${setNo}`,
      workoutId: 'w1',
      exerciseId: 'press',
      itemId: 'i4',
      date: '2026-01-05',
      setNo,
      reps,
      weight,
    });
    const ladder = { rungs: [5, 4, 3, 2, 1], eachSide: true };
    expect(loggedLine([set(1, 30, 12), set(2, 30, 12), set(3, 30, 12)], 'weight_reps', undefined, ladder)).toBe(
      'Ladder 5→1 each side · 3 × 30 @ 12 kg',
    );
    expect(loggedLine([set(1, 30, 12), set(2, 30, 12), set(3, 26, 12)], 'weight_reps', undefined, ladder)).toBe(
      'Ladder 5→1 each side · 12 kg × 30, 30, 26',
    );
    expect(loggedLine([set(1, 18), set(2, 18)], 'reps', undefined, { rungs: [1, 2, 3, 2, 1] })).toBe('Ladder 1→3→1 · 2 × 18');
    expect(loggedLine([], 'weight_reps', undefined, ladder)).toBe('');
  });

  it('finds the straight ladder from the session copy the sets were logged against', () => {
    const set: SetEntry = { id: 'x', workoutId: 'w1', exerciseId: 'press', itemId: 'i4', date: '2026-01-05', setNo: 1, reps: 30 };
    expect(straightIn({ items: [straight] }, [set])).toEqual({ rungs: [5, 4, 3, 2, 1], eachSide: true });
    expect(straightIn({ items: [between] }, [set])).toBeUndefined();
    expect(straightIn(undefined, [set])).toBeUndefined();
  });

  it('leaves a ladder made before it exactly as it was', () => {
    // As Edit routine does when an older ladder is opened and saved untouched.
    const older: RoutineItem = { id: 'i2', exerciseId: 'press', sets: 5, repsBySet: [5, 4, 3, 2, 1], eachSide: true, load: '12 kg', rest: 60 };
    expect(asLadder(older, older.repsBySet!)).toEqual(older);
    expect(isStraight(older)).toBe(false);
  });
});
