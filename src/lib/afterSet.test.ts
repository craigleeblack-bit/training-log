import { describe, expect, it } from 'vitest';
import { whatFollows } from './afterSet';

describe('whatFollows', () => {
  const base = { more: true, othersLeft: false, rest: 90, live: true };

  it('rests when sets are left and a rest is set', () => {
    expect(whatFollows(base)).toEqual({ kind: 'rest', seconds: 90 });
  });

  it('does not rest after the last set', () => {
    expect(whatFollows({ ...base, more: false })).toEqual({ kind: 'done' });
  });

  it('goes on to the next exercise of a superset without resting', () => {
    expect(whatFollows({ ...base, turnNext: 'Pull-ups' })).toEqual({ kind: 'turn', name: 'Pull-ups' });
  });

  it('rests after the last exercise of the round while the superset goes on', () => {
    expect(whatFollows({ ...base, more: false, othersLeft: true })).toEqual({ kind: 'rest', seconds: 90 });
  });

  it('logs straight on with no rest set', () => {
    expect(whatFollows({ ...base, rest: undefined })).toEqual({ kind: 'again' });
    expect(whatFollows({ ...base, rest: 0 })).toEqual({ kind: 'again' });
  });

  it('never rests in a finished session', () => {
    expect(whatFollows({ ...base, live: false })).toEqual({ kind: 'again' });
  });
});
