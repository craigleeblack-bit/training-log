import type { Routine, Space } from '../db/schema';

/** One space and the routines to choose from in it. */
export interface SpaceRoutines {
  space: Space;
  routines: Routine[];
}

/**
 * Routines sorted under their spaces, for choosing one space first. Every space is listed, even an
 * empty one, so its own page stays in reach. A single exercise on the week is stored as a routine,
 * but it is not one to choose.
 */
export function routinesBySpace(spaces: Space[], routines: Routine[]): SpaceRoutines[] {
  return [...spaces]
    .sort((a, b) => a.order - b.order)
    .map((space) => ({
      space,
      routines: routines
        .filter((r) => r.spaceId === space.id && !r.single)
        .sort((a, b) => a.order - b.order || a.name.localeCompare(b.name)),
    }));
}

/** The space whose routines to show: the one tapped, or the only one there is. Undefined shows the spaces. */
export const spaceShown = (groups: SpaceRoutines[], openId?: string): SpaceRoutines | undefined =>
  groups.length === 1 ? groups[0] : groups.find((g) => g.space.id === openId);
