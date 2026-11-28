import { describe, expect, it } from 'vitest';
import { cueLines, roundParts, targetLine, timerLabel, weekTargets } from './prescription';

describe('week-by-week targets', () => {
  it('splits a target written week by week, with its unit', () => {
    expect(weekTargets('W1 5 · W2 5 then 6 · W3 8 · W4 8 then 10 rounds')).toEqual({
      weeks: [
        { week: 1, text: '5' },
        { week: 2, text: '5 → 6' },
        { week: 3, text: '8' },
        { week: 4, text: '8 → 10' },
      ],
      unit: 'rounds',
    });
  });

  it('accepts "Week 1:" and no unit', () => {
    expect(weekTargets('Week 1: 3 × 5, Week 2: 4 × 5')).toEqual({
      weeks: [
        { week: 1, text: '3 × 5' },
        { week: 2, text: '4 × 5' },
      ],
      unit: undefined,
    });
  });

  it('leaves other targets alone', () => {
    expect(weekTargets('8–12')).toBeUndefined();
    expect(weekTargets('W1 5')).toBeUndefined();
    expect(weekTargets('W1 5 · then rest')).toBeUndefined();
    expect(weekTargets(undefined)).toBeUndefined();
  });
});

describe('a round written as a chain', () => {
  it('gives each movement and its count', () => {
    expect(roundParts('2 cleans → 1 press → 3 front squats')).toEqual([
      { reps: 2, name: 'Cleans' },
      { reps: 1, name: 'Press' },
      { reps: 3, name: 'Front squats' },
    ]);
  });

  it('accepts -> and "5 x"', () => {
    expect(roundParts('5 x swings -> 5 goblet squats.')).toEqual([
      { reps: 5, name: 'Swings' },
      { reps: 5, name: 'Goblet squats' },
    ]);
  });

  it('leaves ordinary notes alone', () => {
    expect(roundParts('Slow on the way down')).toBeUndefined();
    expect(roundParts('Cleans → press')).toBeUndefined();
    expect(roundParts('2 cleans')).toBeUndefined();
  });
});

describe('coaching notes as lines', () => {
  const cues =
    'Per round: 2 cleans → 1 press → 3 front squats. Put the bells down after each round. Hinge hard; press with control; brace the squat.';

  it('gives one line per sentence or point', () => {
    expect(cueLines(cues)).toEqual([
      'Per round: 2 cleans → 1 press → 3 front squats',
      'Put the bells down after each round',
      'Hinge hard',
      'Press with control',
      'Brace the squat',
    ]);
  });

  it('can leave out the line that repeats the round', () => {
    expect(cueLines(cues, true)[0]).toBe('Put the bells down after each round');
  });

  it('copes with nothing', () => {
    expect(cueLines(undefined)).toEqual([]);
    expect(cueLines('  ')).toEqual([]);
  });
});

describe('the target without the load', () => {
  it('matches the routine summary, less the load', () => {
    expect(targetLine({ sets: 3, reps: '8' })).toBe('3 × 8');
    expect(targetLine({ repsBySet: [1, 2, 3] })).toBe('3 sets: 1-2-3');
    expect(targetLine({ reps: '20 m', eachSide: true })).toBe('20 m · each side');
    expect(targetLine({})).toBe('');
  });
});

describe('a timer in a few words', () => {
  it('says the kind and the size', () => {
    expect(timerLabel({ mode: 'emom', every: 60, rounds: 10 })).toBe('EMOM · 10 rounds');
    expect(timerLabel({ mode: 'emom', every: 90, rounds: 1 })).toBe('EMOM · 1 round, every 1:30');
    expect(timerLabel({ mode: 'amrap', seconds: 720 })).toBe('AMRAP · 12:00');
    expect(timerLabel({ mode: 'intervals', work: 20, rest: 10, rounds: 8 })).toBe('Intervals · 8 rounds');
    expect(timerLabel({ mode: 'intervals', work: 20, rest: 10, rounds: 8, sets: 2 })).toBe('Intervals · 2 × 8 rounds');
    expect(timerLabel({ mode: 'countdown', seconds: 300 })).toBe('Countdown · 5:00');
    expect(timerLabel({ mode: 'stopwatch' })).toBe('Stopwatch');
  });
});
