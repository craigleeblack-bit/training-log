import { describe, expect, it } from 'vitest';
import { shortSpec } from './timer';

describe('shortSpec', () => {
  it('gives intervals as on, off and rounds', () => {
    expect(shortSpec({ mode: 'intervals', work: 20, rest: 10, rounds: 8 })).toBe('20s on · 10s off · ×8');
  });

  it('leaves out a rest of nothing, and adds sets when there are more than one', () => {
    expect(shortSpec({ mode: 'intervals', work: 90, rest: 0, rounds: 4, sets: 3 })).toBe('1:30 on · ×4 · 3 sets');
  });

  it('writes whole minutes as minutes', () => {
    expect(shortSpec({ mode: 'intervals', work: 120, rest: 60, rounds: 5 })).toBe('2 min on · 1 min off · ×5');
    expect(shortSpec({ mode: 'amrap', seconds: 600 })).toBe('AMRAP · 10 min');
  });

  it('gives a once-a-minute EMOM as its length, and any other as its gap and rounds', () => {
    expect(shortSpec({ mode: 'emom', every: 60, rounds: 12 })).toBe('EMOM · 12 min');
    expect(shortSpec({ mode: 'emom', every: 90, rounds: 8 })).toBe('EMOM · every 1:30 · ×8');
  });

  it('gives a countdown as a clock, and a stopwatch by name', () => {
    expect(shortSpec({ mode: 'countdown', seconds: 60 })).toBe('Countdown · 1:00');
    expect(shortSpec({ mode: 'stopwatch' })).toBe('Stopwatch');
  });
});
