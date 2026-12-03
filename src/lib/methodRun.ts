/**
 * An EMOM, Intervals or AMRAP run on the exercise screen, and what it saves
 * (`docs/plans/exercise-methods.md`, steps 3 and 4).
 *
 * The run itself is the shared timer (`src/timerContext.tsx`), tagged with the run's id. Beside it
 * the app keeps this small record: which exercise, which round the timer's first round stands for,
 * what each round is saved as, and how many rounds have been saved. Rounds are saved from the
 * timer's clock, so rounds that passed while the phone slept or another screen was open are
 * caught up the next time the app looks (`MethodTicker`, `src/screens/MethodRun.tsx`).
 *
 * An AMRAP has no rounds: the reps are tapped as they are done (the timer's round counter), and
 * when the cap runs out or it is ended early the run keeps the count (`total`) for the screen to
 * show as the large number, to correct. Log saves it as one set (`saveAmrap`).
 */
import { db, type ExerciseMethod, type RoutineItem } from '../db/schema';
import { hasValue } from '../db/queries';
import { changePlan, saveSet, type SetValues } from './logging';
import { asTimed, workRoundsDone } from './method';
import type { Phase } from './timer';

export interface MethodRun {
  /** The tag on the shared timer: the run is live while the timer carries it. */
  id: string;
  workoutId: string;
  itemId: string;
  /** The whole method, every round. */
  method: ExerciseMethod;
  /** The round the timer's first round stands for: 1, or 5 when carrying on after 4. */
  firstRound: number;
  /** What each round is saved as: the target reps and weight shown at Start. */
  values: SetValues;
  /** Rounds of this run saved so far. A round corrected or removed afterwards is never re-saved. */
  ticked: number;
  /**
   * The method came from the exercise's attached timer and is not yet on the session's copy:
   * it is written there (and to the routine) with the first round saved.
   */
  pin?: boolean;
  /** When the run began (ms), so a record is never mistaken for a stale one in its first moments. */
  startedAt: number;
  /**
   * An AMRAP that has ended (the cap ran out, or End early): the reps tapped during it, 0 if none.
   * The run is kept until its total is logged or discarded.
   */
  total?: number;
}

/** The rounds of a run due to be saved now: their round numbers, in order. Pure. */
export function roundsDue(run: Pick<MethodRun, 'firstRound' | 'ticked' | 'method'>, phases: Phase[], elapsed: number): number[] {
  const left = run.method.kind === 'amrap' ? 0 : run.method.rounds - run.firstRound + 1;
  const done = Math.min(left, workRoundsDone(phases, elapsed));
  const out: number[] = [];
  for (let k = run.ticked + 1; k <= done; k++) out.push(run.firstRound + k - 1);
  return out;
}

/**
 * Save the given rounds of a run at its target values, and the method with them when it came
 * from the attached timer. Gives back whether anything was saved (the session may be gone).
 */
export async function saveRounds(run: MethodRun, rounds: number[]): Promise<boolean> {
  if (!rounds.length) return false;
  const workout = await db.workouts.get(run.workoutId);
  let item = workout?.items.find((i) => i.id === run.itemId);
  const exercise = item && (await db.exercises.get(item.exerciseId));
  if (!workout || !item || !exercise) return false;
  if (run.pin && !item.method) {
    await changePlan(workout.id, item.id, (i) => (i.method ? i : asTimed(i, run.method)));
    item = asTimed(item, run.method);
  }
  for (const setNo of rounds) await saveSet(workout, item as RoutineItem, exercise, setNo, run.values);
  return true;
}

/** Remove one round's entry, leaving the others where they are (rounds keep their numbers). */
export async function clearRound(workoutId: string, itemId: string, setNo: number): Promise<void> {
  const rows = await db.sets.where('workoutId').equals(workoutId).filter((s) => s.itemId === itemId && s.setNo === setNo).toArray();
  await db.sets.bulkDelete(rows.map((r) => r.id));
}

/** Remove everything logged for an exercise in this session: switching to or from a timed format. */
export async function clearLogged(workoutId: string, itemId: string): Promise<number> {
  const rows = await db.sets.where('workoutId').equals(workoutId).filter((s) => s.itemId === itemId).toArray();
  await db.sets.bulkDelete(rows.map((r) => r.id));
  return rows.filter(hasValue).length;
}

/**
 * What an ended AMRAP offers to log: the values shown at Start (the weight), with the reps tapped
 * as the total. With nothing tapped, or for an exercise not counted in reps (a distance, say), the
 * values stay as they were, to be corrected on the screen.
 */
export function amrapValues(values: SetValues, taps: number | undefined, countsReps: boolean): SetValues {
  return countsReps && taps ? { ...values, reps: taps } : { ...values };
}

/**
 * Save an AMRAP's total as the exercise's one set (set 1), or correct it: saving again replaces
 * it. With `method` (the exercise's attached AMRAP timer, not yet its format), the format is
 * written to the session and the routine with it. Gives back whether it was saved.
 */
export async function saveAmrap(workoutId: string, itemId: string, values: SetValues, method?: ExerciseMethod): Promise<boolean> {
  const workout = await db.workouts.get(workoutId);
  let item = workout?.items.find((i) => i.id === itemId);
  const exercise = item && (await db.exercises.get(item.exerciseId));
  if (!workout || !item || !exercise) return false;
  if (method && !item.method) {
    await changePlan(workout.id, item.id, (i) => (i.method ? i : asTimed(i, method)));
    item = asTimed(item, method);
  }
  await saveSet(workout, item, exercise, 1, values);
  return true;
}
