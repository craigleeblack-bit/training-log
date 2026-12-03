import { describe, expect, it } from 'vitest';
import type { Routine, Space } from '../db/schema';
import { routinesBySpace, spaceShown } from './routinesBySpace';

const space = (id: string, order: number) => ({ id, name: id, color: '#000000', order }) as Space;
const routine = (id: string, spaceId: string, order = 0, over: Partial<Routine> = {}): Routine => ({
  id,
  spaceId,
  name: id,
  logStyle: 'sets',
  order,
  items: [],
  ...over,
});

describe('choosing a routine, spaces first', () => {
  it('puts routines under their spaces, both in order, and keeps an empty space', () => {
    const groups = routinesBySpace(
      [space('Gym', 1), space('Home', 0), space('Park', 2)],
      [routine('B', 'Gym', 1), routine('A', 'Gym', 0), routine('Z', 'Home'), routine('Y', 'Home')],
    );
    expect(groups.map((g) => [g.space.id, g.routines.map((r) => r.id)])).toEqual([
      ['Home', ['Y', 'Z']],
      ['Gym', ['A', 'B']],
      ['Park', []],
    ]);
  });

  it('leaves out a single exercise kept as a routine', () => {
    expect(routinesBySpace([space('Home', 0)], [routine('Swings', 'Home', 0, { single: true })])[0].routines).toEqual([]);
  });

  it('opens the only space by itself, otherwise the one tapped', () => {
    const one = routinesBySpace([space('Home', 0)], []);
    const two = routinesBySpace([space('Home', 0), space('Gym', 1)], []);
    expect(spaceShown(one)?.space.id).toBe('Home');
    expect(spaceShown(two)).toBeUndefined();
    expect(spaceShown(two, 'Gym')?.space.id).toBe('Gym');
    expect(spaceShown([])).toBeUndefined();
  });
});
