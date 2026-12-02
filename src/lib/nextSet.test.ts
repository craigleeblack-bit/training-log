import { describe, expect, it } from 'vitest';
import { expectedWeight } from './nextSet';

const sets = (...weights: number[]) => weights.map((weight, i) => ({ setNo: i + 1, weight }));

describe('expectedWeight', () => {
  it('follows last time set by set when nothing has changed today', () => {
    expect(expectedWeight(1, undefined, sets(24, 24, 24), [], 16)).toBe(24);
    expect(expectedWeight(2, undefined, sets(24, 24, 24), sets(24), 16)).toBe(24);
  });

  it('carries a weight changed today into the sets after it', () => {
    // Last time 24 kg; set 1 today logged at 20 kg: sets 2 and 3 offer 20.
    expect(expectedWeight(2, undefined, sets(24, 24, 24), sets(20), undefined)).toBe(20);
    expect(expectedWeight(3, undefined, sets(24, 24, 24), sets(20, 20), undefined)).toBe(20);
  });

  it('keeps a pyramid that is repeated as it was', () => {
    expect(expectedWeight(2, undefined, sets(16, 20, 24), sets(16), undefined)).toBe(20);
    expect(expectedWeight(3, undefined, sets(16, 20, 24), sets(16, 20), undefined)).toBe(24);
  });

  it('uses the plan with no last time, and follows a change from the plan', () => {
    expect(expectedWeight(1, undefined, undefined, [], 24)).toBe(24);
    expect(expectedWeight(2, undefined, undefined, sets(24), 24)).toBe(24);
    expect(expectedWeight(2, undefined, undefined, sets(20), 24)).toBe(20);
  });

  it('looks at the latest earlier set, not a later one logged out of order', () => {
    const today = [
      { setNo: 1, weight: 20 },
      { setNo: 3, weight: 28 },
    ];
    expect(expectedWeight(2, undefined, sets(24, 24, 24), today, undefined)).toBe(20);
  });

  it('prefers the same side when left and right are logged apart', () => {
    const last = [
      { setNo: 1, side: 'L' as const, weight: 12 },
      { setNo: 1, side: 'R' as const, weight: 12 },
    ];
    const today = [
      { setNo: 1, side: 'L' as const, weight: 10 },
      { setNo: 1, side: 'R' as const, weight: 12 },
    ];
    expect(expectedWeight(2, 'L', last, today, undefined)).toBe(10);
    expect(expectedWeight(2, 'R', last, today, undefined)).toBe(12);
  });
});
