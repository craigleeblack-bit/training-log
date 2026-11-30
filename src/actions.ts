import { useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { db, SPACE_COLORS, uid, type Exercise, type Programme, type ProgrammeSlot, type Routine, type RoutineItem, type Space, type TimerPreset, type Workout } from './db/schema';
import { lastItemFor, slotKey } from './db/queries';
import { withDay, withoutDay } from './lib/planning';
import { isoDate, weekStart, weekdayIndex } from './lib/dates';
import { activityOf, type ActivityKey } from './lib/activities';
import type { TimerSpec } from './lib/timer';
import { CLAUDE_URL_KEY, copyText, normaliseClaudeUrl } from './lib/claude';
import { useFeedback } from './ui';

export async function getSetting<T>(key: string): Promise<T | undefined> {
  return (await db.settings.get(key))?.value as T | undefined;
}

export async function setSetting(key: string, value: unknown): Promise<void> {
  await db.settings.put({ key, value });
}

/**
 * The space a session goes in when none was chosen: the first one, or a new "Home" when there are
 * none yet (a fresh install). Called inside `startWorkout`'s transaction, so a space is made only
 * when a session is actually saved, and only once.
 */
export async function ensureSpace(): Promise<string> {
  return db.transaction('rw', db.spaces, async () => {
    const first = await db.spaces.orderBy('order').first();
    if (first) return first.id;
    const home: Space = { id: uid(), name: 'Home', icon: 'home', color: SPACE_COLORS[0], order: 0 };
    await db.spaces.add(home);
    return home.id;
  });
}

interface StartArgs {
  /** The space it belongs to. Left out, it goes in the first space, made if need be (`ensureSpace`). */
  spaceId?: string;
  routine?: Routine;
  programme?: Programme;
  slot?: ProgrammeSlot;
  /** What to call a session that comes from neither a routine nor a programme. */
  title?: string;
  /** The kind of exercise, when the caller has already worked it out. */
  activity?: ActivityKey;
  /** The weekday card it was started from (0 = Monday), which it ticks once done. */
  scheduleDay?: number;
  /** The day it counts for, when logging a past week's session. Today otherwise. */
  date?: string;
  /**
   * A single exercise, done once: the session is named after it and holds just that exercise,
   * set up as it was last time (`itemFor`). No routine is made, so it never reaches the week.
   */
  exercise?: Exercise;
}

/** One routine item for an exercise, set up as it was last used, else 3 sets. */
export async function itemFor(exercise: Exercise): Promise<RoutineItem> {
  const last = await lastItemFor(db, exercise.id);
  if (last) return { id: uid(), exerciseId: exercise.id, ...last };
  return exercise.unilateral ? { id: uid(), exerciseId: exercise.id, sets: 3, eachSide: true } : { id: uid(), exerciseId: exercise.id, sets: 3 };
}

/**
 * Start a workout, or resume the unfinished one for the same routine (and day) or programme slot.
 *
 * The look for an open session and the adding of a new one happen in one transaction. IndexedDB
 * runs writing transactions on the same table one after another, so a second tap that arrives
 * while the first is still saving sees the first one's session and resumes it.
 */
export async function startWorkout({ spaceId, routine, programme, slot, title, activity, scheduleDay, date, exercise }: StartArgs): Promise<string> {
  const key = slot ? slotKey(slot) : undefined;
  const day = date ?? isoDate();
  // Worked out before the transaction, which can only read the tables it was opened with.
  const single = exercise && !routine && !programme ? await itemFor(exercise) : undefined;
  // A routine that is on the schedule for this day counts for that day's card, wherever it was
  // started from (a space, Plan, the "+" on Today). So the card ticks and no one-off is made.
  // Programme sessions belong to their programme and are left alone.
  if (scheduleDay === undefined && routine && !programme && routine.days?.includes(weekdayIndex(day))) {
    scheduleDay = weekdayIndex(day);
  }
  return db.transaction('rw', db.workouts, db.spaces, async () => {
    const open = await db.workouts.where('status').equals('in_progress').toArray();
    const existing = open.find((w) =>
      programme && key
        ? w.programmeId === programme.id && w.slotKey === key
        : single
          ? // The same single exercise, still open from earlier today.
            !w.programmeId && !w.routineId && w.date === day && w.items.length === 1 && w.items[0].exerciseId === single.exerciseId
          : !w.programmeId &&
            !!routine &&
            w.routineId === routine.id &&
            // From a day card, only that day's own unfinished session in the same week is resumed.
            (scheduleDay === undefined || (w.scheduleDay === scheduleDay && weekStart(w.date) === weekStart(day))),
    );
    if (existing) return existing.id;
    const space = spaceId ?? (await ensureSpace());

    const target = [slot?.targetMinutes && `${slot.targetMinutes} min`, slot?.targetRpe && `RPE ${slot.targetRpe}`]
      .filter(Boolean)
      .join(' · ');

    const workout: Workout = {
      id: uid(),
      date: day,
      startedAt: Date.now(),
      spaceId: space,
      routineId: routine?.id,
      programmeId: programme?.id,
      slotKey: key,
      scheduleDay,
      title: slot?.title ?? routine?.name ?? (single && exercise?.name) ?? title ?? 'Quick session',
      activity:
        activity ??
        (slot || routine
          ? activityOf(slot ?? { title: '' }, routine, { programme: programme?.name })
          : single && exercise
            ? activityOf({ title: exercise.name })
            : undefined),
      prescription:
        [slot?.prescription ?? routine?.description, target && `Target: ${target}`].filter(Boolean).join('\n\n') ||
        undefined,
      status: 'in_progress',
      // A single exercise is logged set by set, like an exercise added to a quick session.
      logStyle: routine?.logStyle ?? (single ? 'sets' : 'session'),
      items: routine ? routine.items.map((i) => ({ ...i })) : single ? [single] : [],
      checked: [],
    };
    await db.workouts.add(workout);
    return workout.id;
  });
}

/** A new, empty routine in a space, optionally already on some weekdays. Gives back its id. */
export async function newRoutine(spaceId: string, days?: number[]): Promise<string> {
  const order = await db.routines.where('spaceId').equals(spaceId).count();
  const r: Routine = { id: uid(), spaceId, name: 'New routine', logStyle: 'sets', items: [], order, days: days?.length ? days : undefined };
  await db.routines.add(r);
  return r.id;
}

/**
 * Put a single exercise on some weekdays: a routine with just that exercise, named after it and
 * flagged `single` so the routine lists leave it out. If the space already has a single of that
 * exercise, the days are added to it instead of making a twin. Gives back its id.
 */
export async function newSingleRoutine(exercise: Exercise, spaceId: string, days: number[]): Promise<string> {
  const item = await itemFor(exercise);
  return db.transaction('rw', db.routines, async () => {
    const twin = (await db.routines.where('spaceId').equals(spaceId).toArray()).find(
      (r) => r.single && r.items.length === 1 && r.items[0].exerciseId === exercise.id,
    );
    if (twin) {
      await db.routines.update(twin.id, { days: days.reduce<number[] | undefined>((all, d) => withDay(all, d), twin.days) });
      return twin.id;
    }
    const order = await db.routines.where('spaceId').equals(spaceId).count();
    const r: Routine = { id: uid(), spaceId, name: exercise.name, logStyle: 'sets', items: [item], order, days: days.reduce<number[] | undefined>((all, d) => withDay(all, d), undefined), single: true };
    await db.routines.add(r);
    return r.id;
  });
}

/**
 * Take a routine off one weekday. A single exercise taken off its last day is deleted, since it
 * is in no list and could not be found again. Sessions already logged with it are kept.
 */
export async function takeOffDay(routine: Routine, day: number): Promise<void> {
  const days = withoutDay(routine.days, day);
  if (routine.single && !days?.length) await db.routines.delete(routine.id);
  else await db.routines.update(routine.id, { days });
}

/** Turn a single exercise into an ordinary routine, so it shows in the routine lists. */
export async function makeFullRoutine(id: string): Promise<void> {
  // Dexie removes a field updated to undefined.
  await db.routines.update(id, { single: undefined });
}

/** A new programme in a space, following weeks in order rather than calendar dates. Gives back its id. */
export async function newProgramme(spaceId: string): Promise<string> {
  const p: Programme = { id: uid(), spaceId, name: 'New programme', startDate: isoDate(), weeks: 4, slots: [], active: true, dated: false };
  await db.programmes.add(p);
  return p.id;
}

/** Delete a session with its sets and routes. */
export async function deleteWorkout(id: string): Promise<void> {
  await db.transaction('rw', db.workouts, db.sets, db.tracks, async () => {
    await db.sets.where('workoutId').equals(id).delete();
    await db.tracks.where('workoutId').equals(id).delete();
    await db.workouts.delete(id);
  });
}

/** Attach a saved timer to an exercise, or detach it (no id). The timer itself is kept. */
export async function attachTimer(exerciseId: string, timerId?: string): Promise<void> {
  // Dexie removes a field updated to undefined, so detaching leaves no trace.
  await db.exercises.update(exerciseId, { timerId });
}

/** Save a new timer, at the end of the Timer tab's list, and attach it to an exercise. */
export async function createTimerFor(exerciseId: string, name: string, spec: TimerSpec): Promise<TimerPreset> {
  return db.transaction('rw', db.timers, db.exercises, async () => {
    const preset: TimerPreset = { id: uid(), name, spec, order: await db.timers.count() };
    await db.timers.add(preset);
    await db.exercises.update(exerciseId, { timerId: preset.id });
    return preset;
  });
}

/** Delete a space with its routines, programmes, sessions, sets and routes. */
export async function deleteSpace(id: string): Promise<void> {
  await db.transaction('rw', [db.spaces, db.routines, db.programmes, db.workouts, db.sets, db.tracks], async () => {
    const workouts = await db.workouts.where('spaceId').equals(id).primaryKeys();
    await db.sets.where('workoutId').anyOf(workouts).delete();
    await db.tracks.where('workoutId').anyOf(workouts).delete();
    await db.workouts.bulkDelete(workouts);
    await db.routines.where('spaceId').equals(id).delete();
    await db.programmes.where('spaceId').equals(id).delete();
    await db.spaces.delete(id);
  });
}

/**
 * Copies a context block to the clipboard and opens the user's Claude Project.
 * `build` runs inside the tap handler so the copy and the new tab count as user-initiated.
 */
export function useAskClaude() {
  const { toast } = useFeedback();
  const nav = useNavigate();
  return useCallback(
    async (build: () => Promise<string> | string) => {
      const [text, saved] = await Promise.all([build(), getSetting<string>(CLAUDE_URL_KEY)]);
      const url = saved ? normaliseClaudeUrl(saved) : undefined;
      const copied = await copyText(text);
      if (!url) {
        toast(copied ? 'Copied. Add your Claude Project link in Settings.' : 'Add your Claude Project link in Settings.');
        nav('/settings');
        return;
      }
      toast(copied ? 'Context copied — paste it into Claude.' : 'Opening Claude (could not copy the context).');
      window.open(url, '_blank', 'noopener');
    },
    [toast, nav],
  );
}
