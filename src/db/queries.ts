import type { AppDB, ComplexPart, Exercise, ExerciseMethod, Measure, Programme, ProgrammeSlot, Routine, RoutineItem, SetEntry, Workout } from './schema';
import { bodyText, shownAs, type ShownAs } from '../lib/bodyweight';
import { addDays, daysBetween, inWeek, weekDates, weekdayIndex } from '../lib/dates';

export const slotKey = (s: Pick<ProgrammeSlot, 'week' | 'day'>): string => `${s.week}-${s.day}`;

export function sortedSlots(p: Programme): ProgrammeSlot[] {
  return [...p.slots].sort((a, b) => a.week - b.week || a.day - b.day);
}

/** Calendar date a slot falls on. */
export function slotDate(p: Programme, s: Pick<ProgrammeSlot, 'week' | 'day'>): string {
  return addDays(p.startDate, (s.week - 1) * 7 + s.day);
}

/** The slot scheduled for a calendar date, or undefined outside the programme. */
export function slotForDate(p: Programme, date: string): ProgrammeSlot | undefined {
  const offset = daysBetween(p.startDate, date);
  if (offset < 0 || offset >= p.weeks * 7) return undefined;
  const week = Math.floor(offset / 7) + 1;
  const day = offset % 7;
  return p.slots.find((s) => s.week === week && s.day === day);
}

/** Slot keys that have been completed or deliberately skipped. */
export function closedSlots(p: Programme, workouts: Workout[]): Map<string, Workout> {
  const m = new Map<string, Workout>();
  for (const w of workouts) {
    if (w.programmeId !== p.id || !w.slotKey) continue;
    if (w.status === 'in_progress') continue;
    const prev = m.get(w.slotKey);
    if (!prev || (prev.status === 'skipped' && w.status === 'done')) m.set(w.slotKey, w);
  }
  return m;
}

/** First training slot (in order) that has not been done or skipped. Forgiving of missed days. */
export function nextSlot(p: Programme, workouts: Workout[]): ProgrammeSlot | undefined {
  const closed = closedSlots(p, workouts);
  return sortedSlots(p).find((s) => !s.rest && !closed.has(slotKey(s)));
}

/** Tied to calendar dates. Programmes from before the choice existed are. */
export const isDated = (p: Programme): boolean => p.dated !== false;

/**
 * The week the programme is up to: the first with a session still open. Missed days never hold
 * it back by the calendar; it moves on once every session in the week is done or skipped.
 * Once everything is closed it stays on the last week.
 */
export function currentWeek(p: Programme, closed: Map<string, Workout>): number {
  const open = sortedSlots(p).find((s) => !s.rest && s.week <= p.weeks && !closed.has(slotKey(s)));
  return open ? open.week : Math.max(1, p.weeks);
}

export type CellState = 'open' | 'done' | 'skipped' | 'resume';

/** One routine on one day of the week. */
export interface WeekCell {
  routine: Routine;
  /** 0 = Monday … 6 = Sunday. */
  day: number;
  date: string;
  state: CellState;
  /** The session that decides the state: finished, skipped or still going. */
  workout?: Workout;
}

/** Which weekday of a routine's schedule a session counts for: the day it was started from, else the day it was on. */
export const scheduleDayOf = (w: Workout): number => w.scheduleDay ?? weekdayIndex(w.date);

/**
 * The Monday-to-Sunday week starting `monday`, from each routine's repeating days. Nothing is
 * stored about the week itself: a card is ticked by a finished session of its routine, for its
 * weekday, dated inside this week. So a new week starts clear, and an old one still shows what was done.
 */
export function scheduleWeek(routines: Routine[], workouts: Workout[], monday: string): WeekCell[][] {
  const dates = weekDates(monday);
  const thisWeek = workouts.filter((w) => w.routineId && inWeek(w.date, monday));
  const rank: Record<string, number> = { done: 3, in_progress: 2, skipped: 1 };
  const scheduled = [...routines].filter((r) => r.days?.length).sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
  return dates.map((date, day) =>
    scheduled
      .filter((r) => r.days!.includes(day))
      .map((routine) => {
        // Finished beats in progress beats skipped, and a later one beats an earlier one.
        const workout = thisWeek
          .filter((w) => w.routineId === routine.id && scheduleDayOf(w) === day)
          .sort((a, b) => rank[b.status] - rank[a.status] || b.startedAt - a.startedAt)[0];
        const state: CellState = !workout
          ? 'open'
          : workout.status === 'done'
            ? 'done'
            : workout.status === 'skipped'
              ? 'skipped'
              : 'resume';
        return { routine, day, date, state, workout };
      }),
  );
}

export function programmeProgress(p: Programme, workouts: Workout[]): { done: number; total: number } {
  const closed = closedSlots(p, workouts);
  const training = p.slots.filter((s) => !s.rest);
  const done = training.filter((s) => closed.get(slotKey(s))?.status === 'done').length;
  return { done, total: training.length };
}

export interface LastTime {
  date: string;
  workoutId: string;
  sets: SetEntry[];
  /** The EMOM, AMRAP or Intervals the session's copy of the exercise was done as, if any. */
  method?: ExerciseMethod;
  /** The ladder it was done straight through as, if it was: its rungs and whether each side. */
  straight?: Pick<RoutineItem, 'rungs' | 'eachSide'>;
}

/**
 * A session's copy of an exercise, for the sets logged against it: the item the sets name, else
 * the session's first item for that exercise (sets from before items were tracked).
 */
function itemIn(w: Pick<Workout, 'items'> | undefined, sets: SetEntry[]): RoutineItem | undefined {
  const first = sets[0];
  if (!w || !first) return undefined;
  return w.items.find((i) => i.id === first.itemId) ?? w.items.find((i) => i.exerciseId === first.exerciseId);
}

/** The format a session's copy of an exercise had (EMOM, AMRAP or Intervals), if any. */
export function methodIn(w: Pick<Workout, 'items'> | undefined, sets: SetEntry[]): ExerciseMethod | undefined {
  return itemIn(w, sets)?.method;
}

/**
 * The ladder a session's copy of an exercise was done straight through as, if it was, so History,
 * "Last time" and the Claude context can name it ("Ladder 5→1 each side · 3 × 30 @ 12 kg").
 */
export function straightIn(w: Pick<Workout, 'items'> | undefined, sets: SetEntry[]): Pick<RoutineItem, 'rungs' | 'eachSide'> | undefined {
  const item = itemIn(w, sets);
  if (!item || item.method || (item.rungs?.length ?? 0) < 2) return undefined;
  return item.eachSide ? { rungs: item.rungs, eachSide: true } : { rungs: item.rungs };
}

/**
 * The most recent earlier workout in which an exercise was logged.
 * `before` is the workout being logged: it is left out, and when its date and start are given,
 * so is anything after it. A past day's session being filled in is never shown a later one.
 */
export async function lastTime(
  db: AppDB,
  exerciseId: string,
  before?: { workoutId: string; date?: string; startedAt?: number },
): Promise<LastTime | undefined> {
  const all = await db.sets.where('exerciseId').equals(exerciseId).toArray();
  const logged = all.filter((s) => s.workoutId !== before?.workoutId && hasValue(s));
  if (!logged.length) return undefined;
  // Only finished sessions count: a skipped or half-done one is not a performance to beat.
  const started = new Map<string, number>();
  const workouts = new Map<string, Workout>();
  for (const id of new Set(logged.map((r) => r.workoutId))) {
    const w = await db.workouts.get(id);
    if (w?.status !== 'done') continue;
    workouts.set(id, w);
    // Earlier than the session being logged: an earlier day, or the same day and started first.
    if (before?.date && (w.date > before.date || (w.date === before.date && w.startedAt >= (before.startedAt ?? Infinity)))) continue;
    started.set(id, w.startedAt);
  }
  const rows = logged.filter((r) => started.has(r.workoutId));
  if (!rows.length) return undefined;
  rows.sort(
    (a, b) =>
      b.date.localeCompare(a.date) ||
      (started.get(b.workoutId) ?? 0) - (started.get(a.workoutId) ?? 0),
  );
  const latest = rows[0];
  const sets = rows.filter((r) => r.workoutId === latest.workoutId).sort((a, b) => a.setNo - b.setNo);
  const method = methodIn(workouts.get(latest.workoutId), sets);
  const straight = straightIn(workouts.get(latest.workoutId), sets);
  return { date: latest.date, workoutId: latest.workoutId, sets, ...(method ? { method } : {}), ...(straight ? { straight } : {}) };
}

/** The last different exercises logged, newest first. Ones since deleted are left out. */
export async function recentExercises(db: AppDB, limit: number): Promise<Exercise[]> {
  const latest = new Map<string, SetEntry>();
  for (const s of await db.sets.toArray()) {
    if (!hasValue(s)) continue;
    const prev = latest.get(s.exerciseId);
    if (!prev || newerSet(s, prev) < 0) latest.set(s.exerciseId, s);
  }
  const ids = [...latest.values()].sort(newerSet).map((s) => s.exerciseId);
  const found = (await db.exercises.bulkGet(ids)).filter((e): e is Exercise => !!e);
  return found.slice(0, limit);
}

/** Sorts the later set first: by the day it counts for, then by when it was logged. */
const newerSet = (a: SetEntry, b: SetEntry): number => b.date.localeCompare(a.date) || (b.at ?? 0) - (a.at ?? 0);

/** The parts of a routine item that are worth carrying over when the exercise is used again. */
export type ItemTemplate = Pick<RoutineItem, 'sets' | 'reps' | 'load' | 'rest' | 'repsBySet' | 'eachSide' | 'method' | 'rungs'>;

/**
 * How an exercise was set up the last time it was used: sets, reps, load, rest (and a per-set
 * ladder, a ladder done straight through, "each side", or its EMOM, AMRAP or Intervals). From the newest session that had it in, else from any routine that
 * has it. Undefined when it has never been used. The note and superset grouping belong to the
 * routine it was in, so they are left behind.
 */
export async function lastItemFor(db: AppDB, exerciseId: string): Promise<ItemTemplate | undefined> {
  const pick = (i: RoutineItem): ItemTemplate => {
    const t: ItemTemplate = { sets: i.sets, reps: i.reps, load: i.load, rest: i.rest, repsBySet: i.repsBySet, eachSide: i.eachSide, method: i.method, rungs: i.rungs };
    // Leave out what is not set, so the item has no empty fields.
    for (const k of Object.keys(t) as (keyof ItemTemplate)[]) if (t[k] === undefined) delete t[k];
    return t;
  };
  const sessions = (await db.workouts.toArray())
    .filter((w) => w.items.some((i) => i.exerciseId === exerciseId))
    .sort((a, b) => b.date.localeCompare(a.date) || b.startedAt - a.startedAt);
  const fromSession = sessions[0]?.items.find((i) => i.exerciseId === exerciseId);
  if (fromSession) return pick(fromSession);
  const fromRoutine = (await db.routines.toArray()).flatMap((r) => r.items).find((i) => i.exerciseId === exerciseId);
  return fromRoutine ? pick(fromRoutine) : undefined;
}

/** What was done in a session, one line per exercise. */
export interface SessionRecap {
  workout: Workout;
  lines: { itemId: string; exerciseId: string; name: string; summary: string }[];
}

/**
 * The latest finished session of a routine, with its sets grouped by the routine's items.
 * `excludeWorkoutId` leaves out the one being logged.
 */
export async function lastRoutineSession(
  db: AppDB,
  routineId: string,
  opts: { excludeWorkoutId?: string } = {},
): Promise<SessionRecap | undefined> {
  const workout = (await db.workouts.where('routineId').equals(routineId).toArray())
    .filter((w) => w.status === 'done' && w.id !== opts.excludeWorkoutId)
    .sort((a, b) => b.date.localeCompare(a.date) || b.startedAt - a.startedAt)[0];
  if (!workout) return undefined;
  const sets = (await db.sets.where('workoutId').equals(workout.id).toArray()).filter(hasValue);
  const exercises = new Map(
    (await db.exercises.bulkGet([...new Set([...workout.items.map((i) => i.exerciseId), ...sets.map((s) => s.exerciseId)])]))
      .filter((e): e is Exercise => !!e)
      .map((e) => [e.id, e]),
  );
  // One group per item, in the session's order; sets from before items were tracked match by exercise.
  const itemIds = new Set(workout.items.map((i) => i.id));
  const groups = workout.items.map((item) => ({
    itemId: item.id,
    exerciseId: item.exerciseId,
    sets: sets.filter((s) => (s.itemId && itemIds.has(s.itemId) ? s.itemId === item.id : s.exerciseId === item.exerciseId)),
  }));
  const lines = groups.flatMap((g) => {
    const e = exercises.get(g.exerciseId);
    const mine = g.sets.sort((a, b) => a.setNo - b.setNo || (a.side ?? '').localeCompare(b.side ?? ''));
    if (!e || !mine.length) return [];
    return [{ itemId: g.itemId, exerciseId: g.exerciseId, name: e.name, summary: setsLine(mine, shownAs(e)) }];
  });
  return { workout, lines };
}

/**
 * The shortest honest description of a few sets: "3 × 10 @ 16 kg" when every set was the same,
 * otherwise each set in turn ("16 kg × 10, 10, 8").
 */
export function setsLine(sets: SetEntry[], measure: ShownAs): string {
  const rows = shownRows(sets, measure);
  const n = rows.length;
  const same = <K extends keyof SetEntry>(k: K) => rows.every((r) => r[k] === rows[0][k]);
  if (n > 1 && !rows.some((r) => r.side) && same('reps') && same('weight') && same('count') && same('seconds') && same('metres')) {
    const r = rows[0];
    if (measure === 'weight_reps' && r.reps != null)
      return `${n} × ${r.reps}${r.weight != null ? ` @ ${formatWeight(r.weight, r.count)}` : ''}`;
    if (measure === 'bodyweight' && r.reps != null) return `${n} × ${r.reps}${r.weight ? ` @ ${bodyText(r.weight, r.count)}` : ''}`;
    if (measure === 'reps' && r.reps != null) return `${n} × ${r.reps}`;
    if (measure === 'rounds' && r.reps != null)
      return `${n} × ${r.reps} rounds${r.weight != null ? ` @ ${formatWeight(r.weight, r.count)}` : ''}`;
    if (measure === 'time' && r.seconds != null) return `${n} × ${formatSeconds(r.seconds)}`;
  }
  return summariseSets(rows, measure);
}

/** The sets worth showing. For a body weight exercise, nothing added (0 kg) reads the same as no weight. */
export const shownRows = (sets: SetEntry[], measure: ShownAs): SetEntry[] =>
  sets.filter(hasValue).map((s) => (measure === 'bodyweight' && s.weight === 0 ? { ...s, weight: undefined, count: undefined } : s));

export function hasValue(s: SetEntry): boolean {
  return [s.reps, s.weight, s.seconds, s.metres].some((v) => typeof v === 'number' && !Number.isNaN(v));
}

/** First number in a free-text load such as "2 × 16 kg" → 16 (the per-bell weight), "60 kg" → 60. */
export function loadNumber(load?: string): number | undefined {
  if (!load) return undefined;
  const double = load.match(/\d+\s*[×x]\s*(\d+(?:\.\d+)?)/i);
  if (double) return Number(double[1]);
  const m = load.match(/\d+(?:\.\d+)?/);
  return m ? Number(m[0]) : undefined;
}

/** How many implements a load is per: "2 × 16 kg" → 2. Undefined for a single weight. */
export function loadCount(load?: string): number | undefined {
  const m = load?.match(/(\d+)\s*[×x]\s*\d/i);
  const n = m ? Number(m[1]) : undefined;
  return n && n > 1 && n <= 4 ? n : undefined;
}

/** Lower bound of a rep range such as "8–12" or "8/12" → 8. */
export function repsNumber(reps?: string): number | undefined {
  const m = reps?.match(/\d+/);
  return m ? Number(m[0]) : undefined;
}

export function formatSeconds(total: number): string {
  const m = Math.floor(total / 60);
  const s = Math.round(total % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

const trim = (n: number): string => String(Math.round(n * 100) / 100);

/** "16 kg", or "2 × 16 kg" for a pair. */
export const formatWeight = (weight: number, count?: number): string =>
  `${count && count > 1 ? `${count} × ` : ''}${trim(weight)} kg`;

/**
 * Load moved by one set: weight × implements × reps. Zero when it is not a weighted set, or when the
 * weight is help taken off a body weight exercise (below 0).
 */
export const setVolume = (s: Pick<SetEntry, 'weight' | 'reps' | 'count'>): number =>
  Math.max(0, s.weight ?? 0) * (s.count ?? 1) * (s.reps ?? 0);

export function formatSet(s: SetEntry, measure: ShownAs): string {
  switch (measure) {
    case 'bodyweight':
      if (s.reps == null) return '';
      return s.weight ? `${bodyText(s.weight, s.count)} × ${s.reps}` : `${s.reps}`;
    case 'weight_reps':
      if (s.weight != null && s.reps != null) return `${formatWeight(s.weight, s.count)} × ${s.reps}`;
      if (s.reps != null) return `${s.reps} reps`;
      return s.weight != null ? formatWeight(s.weight, s.count) : '';
    case 'reps':
      return s.reps != null ? `${s.reps}` : '';
    case 'rounds':
      return s.reps != null ? `${s.reps} rounds${s.weight != null ? ` @ ${formatWeight(s.weight, s.count)}` : ''}` : '';
    case 'time':
      return s.seconds != null ? formatSeconds(s.seconds) : '';
    case 'distance':
      return [
        s.metres != null ? `${trim(s.metres)} m` : '',
        s.weight != null ? formatWeight(s.weight, s.count) : '',
        s.seconds != null ? formatSeconds(s.seconds) : '',
      ]
        .filter(Boolean)
        .join(' · ');
  }
}

/** "2 double clean, 1 double press, 3 front squat": what one round of a complex is. */
export const describeParts = (parts: ComplexPart[]): string => parts.map((p) => `${p.reps} ${p.name.toLowerCase()}`).join(', ');

/** What a number of rounds of a complex adds up to: "14 double clean, 7 double press, 21 front squat". */
export const complexTotals = (parts: ComplexPart[], rounds: number): string =>
  describeParts(parts.map((p) => ({ ...p, reps: p.reps * rounds })));

/** Total rounds logged for an exercise in a session. */
export const totalRounds = (sets: SetEntry[]): number => sets.reduce((a, s) => a + (s.reps ?? 0), 0);

/** Compact one-line summary: "60 kg × 8, 8, 7" when the weight is constant. */
export function summariseSets(sets: SetEntry[], measure: ShownAs): string {
  const rows = shownRows(sets, measure);
  const weightText = (r: SetEntry) => (measure === 'bodyweight' ? bodyText(r.weight, r.count) : formatWeight(r.weight!, r.count));
  if (!rows.length) return '';
  // Sides logged apart read as left/right pairs: "16 kg × 8/7, 8/8 (L/R)".
  if (rows.some((r) => r.side)) {
    const value = (r?: SetEntry) => (r ? String(r.reps ?? (r.seconds != null ? formatSeconds(r.seconds) : (r.metres ?? r.weight ?? ''))) : '–');
    const nos = [...new Set(rows.map((r) => r.setNo))].sort((a, b) => a - b);
    const pairs = nos.map((n) => `${value(rows.find((r) => r.setNo === n && r.side === 'L'))}/${value(rows.find((r) => r.setNo === n && r.side === 'R'))}`);
    const w = rows[0].weight;
    const sameWeight = w != null && rows.every((r) => r.weight === w && r.reps != null);
    return `${sameWeight ? `${weightText(rows[0])} × ` : ''}${pairs.join(', ')} (L/R)`;
  }
  if (measure === 'weight_reps' || measure === 'bodyweight') {
    const weights = new Set(rows.map((r) => `${r.count ?? 1}:${r.weight}`));
    if (weights.size === 1 && rows[0].weight != null && rows.every((r) => r.reps != null)) {
      return `${weightText(rows[0])} × ${rows.map((r) => r.reps).join(', ')}`;
    }
  }
  // Weight added to some sets only: say which, "BW + 10 kg × 5, BW × 8".
  if (measure === 'bodyweight' && rows.some((r) => r.weight != null)) return rows.map((r) => `${weightText(r)} × ${r.reps ?? '–'}`).join(', ');
  return rows.map((r) => formatSet(r, measure)).join(', ');
}

/** One number per session for the progression chart. */
export function chartValue(sets: SetEntry[], measure: Measure): number | undefined {
  const pick = (f: (s: SetEntry) => number | undefined): number | undefined => {
    const vals = sets.map(f).filter((v): v is number => typeof v === 'number');
    return vals.length ? Math.max(...vals) : undefined;
  };
  const sum = (f: (s: SetEntry) => number | undefined): number | undefined => {
    const vals = sets.map(f).filter((v): v is number => typeof v === 'number');
    return vals.length ? vals.reduce((a, b) => a + b, 0) : undefined;
  };
  switch (measure) {
    case 'weight_reps':
      return pick((s) => s.weight) ?? sum((s) => s.reps);
    case 'reps':
    case 'rounds':
      return sum((s) => s.reps);
    case 'time':
      return sum((s) => s.seconds);
    case 'distance':
      return sum((s) => s.metres);
  }
}

export const CHART_LABEL: Record<Measure, string> = {
  weight_reps: 'Top weight (kg)',
  reps: 'Total reps',
  rounds: 'Total rounds',
  time: 'Total time (s)',
  distance: 'Total distance (m)',
};

export interface ExerciseSession {
  date: string;
  workoutId: string;
  sets: SetEntry[];
  /** The EMOM, AMRAP or Intervals it was done as in that session, if any. */
  method?: ExerciseMethod;
  /** The ladder it was done straight through as in that session, if it was. */
  straight?: Pick<RoutineItem, 'rungs' | 'eachSide'>;
}

/** Every finished session an exercise was logged in, newest first. */
export async function exerciseHistory(db: AppDB, exercise: Exercise): Promise<ExerciseSession[]> {
  const logged = (await db.sets.where('exerciseId').equals(exercise.id).toArray()).filter(hasValue);
  const ids = [...new Set(logged.map((r) => r.workoutId))];
  const finished = new Map(
    (await db.workouts.bulkGet(ids)).filter((w): w is Workout => w?.status === 'done').map((w) => [w.id, w]),
  );
  const done = new Set(finished.keys());
  const rows = logged.filter((r) => done.has(r.workoutId));
  const byWorkout = new Map<string, ExerciseSession>();
  for (const r of rows) {
    const s = byWorkout.get(r.workoutId) ?? { date: r.date, workoutId: r.workoutId, sets: [] };
    s.sets.push(r);
    byWorkout.set(r.workoutId, s);
  }
  const out = [...byWorkout.values()];
  out.forEach((s) => {
    s.sets.sort((a, b) => a.setNo - b.setNo);
    const method = methodIn(finished.get(s.workoutId), s.sets);
    if (method) s.method = method;
    const straight = straightIn(finished.get(s.workoutId), s.sets);
    if (straight) s.straight = straight;
  });
  return out.sort((a, b) => b.date.localeCompare(a.date));
}
