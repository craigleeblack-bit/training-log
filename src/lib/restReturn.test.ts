import { describe, expect, it } from 'vitest';
import { afterRestGoTo, exercisePath } from './restReturn';

const returnTo = exercisePath('w1', 'press');
const go = (path: string, over: { returnTo?: string; busy?: boolean } = {}) => afterRestGoTo({ returnTo, path, busy: false, ...over });

describe('when a rest ends', () => {
  it('goes back to the exercise from another tab or the routine list', () => {
    expect(go('/timer')).toBe('/workout/w1/exercise/press');
    expect(go('/')).toBe(returnTo);
    expect(go('/workout/w1')).toBe(returnTo);
    expect(go('/workout/w2/exercise/press')).toBe(returnTo);
  });

  it('stays on the exercise, or on another exercise of the same session', () => {
    expect(go(returnTo)).toBeUndefined();
    expect(go('/workout/w1/exercise/row')).toBeUndefined();
  });

  it('stays when there is no exercise to go back to, or something is under way', () => {
    expect(go('/timer', { returnTo: undefined })).toBeUndefined();
    expect(go('/timer', { busy: true })).toBeUndefined();
    expect(go('/track/w9')).toBeUndefined();
    expect(go('/pass')).toBeUndefined();
  });
});
