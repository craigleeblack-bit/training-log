/** The address of an exercise in a session. */
export const exercisePath = (workoutId: string, itemId: string): string => `/workout/${workoutId}/exercise/${itemId}`;

/** Screens a finished rest never takes you away from: a route being recorded, or a pass held up to a scanner. */
const STAY = /^\/(track\/|pass)/;

/**
 * Where to go when a rest ends (`docs/plans/rest-timer.md`, step 3): back to the exercise that
 * started it, if you are somewhere else in the app. Undefined stays put: the rest was between two
 * exercises (no exercise to go back to), an exercise of that session is already on screen, or you are in the
 * middle of something (a sheet open, or typing).
 */
export function afterRestGoTo({ returnTo, path, busy }: { returnTo?: string; path: string; busy: boolean }): string | undefined {
  if (!returnTo || busy || STAY.test(path)) return undefined;
  const session = returnTo.slice(0, returnTo.lastIndexOf('/') + 1);
  return path.startsWith(session) ? undefined : returnTo;
}
