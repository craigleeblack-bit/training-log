import { db, uid, type Exercise, type Measure, type Routine, type RoutineItem, type SetEntry, type Side, type Workout } from '../db/schema';
import { formatSeconds, hasValue, loadCount, loadNumber } from '../db/queries';
import { bodyText, usesBodyWeight, type ShownAs } from './bodyweight';
import { isStraight } from './method';
import { BODY_WEIGHT_KEY } from './stats';

export type NumKey = 'weight' | 'reps' | 'seconds' | 'metres';
export type SetValues = Partial<Record<NumKey, number | undefined>>;

export interface Column {
  key: NumKey;
  unit: string;
  label: string;
  /** How much one tap of − or + changes the value. */
  step: number;
}

const WEIGHT: Column = { key: 'weight', unit: 'kg', label: 'Weight', step: 1 };

export const COLUMNS: Record<Measure, Column[]> = {
  weight_reps: [WEIGHT, { key: 'reps', unit: 'reps', label: 'Reps', step: 1 }],
  reps: [{ key: 'reps', unit: 'reps', label: 'Reps', step: 1 }],
  rounds: [{ key: 'reps', unit: 'rds', label: 'Rounds', step: 1 }, WEIGHT],
  time: [{ key: 'seconds', unit: 'sec', label: 'Time', step: 5 }],
  distance: [{ key: 'metres', unit: 'm', label: 'Distance', step: 5 }, WEIGHT],
};

/** A body weight exercise's weight: what is added. */
const ADDED: Column = { ...WEIGHT, label: 'Added weight' };

/** What is logged for an exercise: its measure's columns, with an added weight for a body weight one. */
export const columnsFor = (e: Pick<Exercise, 'name' | 'measure' | 'bodyweight'>): Column[] =>
  usesBodyWeight(e) ? [ADDED, ...COLUMNS.reps] : COLUMNS[e.measure];

/** The added weight in a routine's load: "BW + 10 kg" → 10, "−20 kg" (a band) → −20, "Bodyweight" → 0. */
export function plannedAdded(load?: string): number {
  const n = loadNumber(load) ?? 0;
  // A minus counts only before the first number, so a range ("10-15 kg") is not below zero.
  return n && /^\D*[-−]\s*\d/.test(load ?? '') ? -n : n;
}

export const BACK_OPTIONS = ['Fine', 'Aware of it', 'Sore', 'Flare-up'] as const;
export const RPE = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;

/** Name of the timer a session starts between sets, so the session can show it in place. */
export const REST_TIMER = 'Rest';

export const entryId = (workoutId: string, itemId: string, setNo: number, side?: Side): string =>
  `${workoutId}:${itemId}:${setNo}${side ? `:${side}` : ''}`;

/** How many sets an exercise shows: the plan, or more if more were logged. */
export const setCount = (item: RoutineItem, entries: SetEntry[]): number =>
  Math.max(item.sets ?? 1, entries.filter(hasValue).reduce((m, e) => Math.max(m, e.setNo), 0));

export const SIDES: readonly Side[] = ['L', 'R'];

/**
 * The sides a set of this exercise is logged for: left and right, or just the one entry. A ladder
 * done straight through is one entry a time through even each side (both sides are in its total).
 */
export const sidesOf = (item: Pick<RoutineItem, 'eachSide' | 'method' | 'rungs'>): (Side | undefined)[] =>
  item.eachSide && !isStraight(item) ? ['L', 'R'] : [undefined];

/** How many sets are fully logged: both sides, where sides are logged apart. */
export function setsDone(item: RoutineItem, entries: SetEntry[]): number {
  const logged = entries.filter(hasValue);
  const sides = sidesOf(item);
  let n = 0;
  for (let setNo = 1; setNo <= setCount(item, entries); setNo++) {
    if (sides.every((side) => logged.some((e) => e.setNo === setNo && e.side === side))) n++;
  }
  return n;
}

/**
 * Keep supersets honest after exercises are moved, added or removed: a group is a run of
 * neighbouring exercises, and an exercise left on its own is no longer in one.
 */
export function normaliseGroups(items: RoutineItem[]): RoutineItem[] {
  const out = items.map((i) => ({ ...i }));
  let run = 0;
  for (let k = 0; k < out.length; k++) {
    const joinsPrev = k > 0 && !!items[k].group && items[k].group === items[k - 1].group;
    if (!joinsPrev) run = k;
    const joinsNext = k + 1 < out.length && !!items[k].group && items[k].group === items[k + 1].group;
    // Name each run after where it starts, so two runs that once shared an id come apart.
    if (joinsPrev || joinsNext) out[k].group = `g${run}`;
    else delete out[k].group;
  }
  return out;
}

/** The list in runs: a superset or circuit together, every other exercise on its own. */
export function runsOf<T extends Pick<RoutineItem, 'group'>>(items: T[]): T[][] {
  const runs: T[][] = [];
  for (const i of items) {
    const prev = runs[runs.length - 1];
    if (prev && i.group && prev[0].group === i.group) prev.push(i);
    else runs.push([i]);
  }
  return runs;
}

/** Make an exercise a superset with the one above it, or split it off again. */
export function linkAbove(items: RoutineItem[], index: number, on: boolean): RoutineItem[] {
  if (index <= 0 || index >= items.length) return items;
  const out = items.map((i) => ({ ...i }));
  if (on) {
    const g = out[index - 1].group ?? `new${index}`;
    out[index - 1].group = g;
    // Bring along anything already grouped with this exercise below it.
    const old = out[index].group;
    for (let k = index; k < out.length && (k === index || (!!old && out[k].group === old)); k++) out[k].group = g;
  } else {
    const old = out[index].group;
    for (let k = index; k < out.length && out[k].group === old; k++) out[k].group = `split${index}`;
  }
  return normaliseGroups(out);
}

/**
 * Put an exercise into the list at a gap (0 = before the first). It keeps its superset if it
 * lands beside the others in it; dropped between two of another superset, it joins that one.
 */
export function insertItemAt(items: RoutineItem[], item: RoutineItem, at: number): RoutineItem[] {
  const rest = items.filter((i) => i.id !== item.id);
  const k = Math.max(0, Math.min(at, rest.length));
  const above = rest[k - 1];
  const below = rest[k];
  const own = item.group && (above?.group === item.group || below?.group === item.group) ? item.group : undefined;
  const between = above?.group && above.group === below?.group ? above.group : undefined;
  const { group: _old, ...plain } = item;
  const placed: RoutineItem = own || between ? { ...plain, group: own || between } : plain;
  return normaliseGroups([...rest.slice(0, k), placed, ...rest.slice(k)]);
}

/** Move an exercise to a gap in the list as it stands (0 = before the first, n = after the last). */
export function moveItemTo(items: RoutineItem[], id: string, at: number): RoutineItem[] {
  const from = items.findIndex((i) => i.id === id);
  if (from < 0) return items;
  return insertItemAt(items, items[from], at > from ? at - 1 : at);
}

/**
 * Where a dragged row would land: the gap above the first row whose middle is below the pointer,
 * or the end. The same rule as the Plan workspace's drag (above or below a row's middle).
 */
export function dropSlot(y: number, rows: { top: number; height: number }[]): number {
  const k = rows.findIndex((r) => y < r.top + r.height / 2);
  return k < 0 ? rows.length : k;
}

/**
 * Put `items` in the order of `order`. Only the exercises both lists share move, each into a
 * place one of them held, and they take their superset from `order`; the rest stay where they
 * are. A session and its routine can differ (an exercise added or removed just for today), so
 * this is how one list's new order is copied to the other.
 */
export function followOrder(items: RoutineItem[], order: RoutineItem[]): RoutineItem[] {
  const pos = new Map(order.map((i, k) => [i.id, k]));
  const groupOf = new Map(order.map((i) => [i.id, i.group]));
  const shared = items.filter((i) => pos.has(i.id)).sort((a, b) => pos.get(a.id)! - pos.get(b.id)!);
  let n = 0;
  const out = items.map((i) => {
    if (!pos.has(i.id)) return i;
    const { group: _old, ...plain } = shared[n++];
    const group = groupOf.get(plain.id);
    return group ? { ...plain, group } : plain;
  });
  return normaliseGroups(out);
}

/**
 * Move an exercise to a gap (0 = before the first), saving the new order to the routine, so
 * it holds for future weeks, and to the session, when one is open. The gap counts the list
 * shown: the session's when there is one, else the routine's.
 */
export async function reorderItems(where: { workoutId?: string; routineId?: string }, itemId: string, at: number): Promise<void> {
  await db.transaction('rw', db.workouts, db.routines, async () => {
    const w = where.workoutId ? await db.workouts.get(where.workoutId) : undefined;
    const r = where.routineId ? await db.routines.get(where.routineId) : undefined;
    const shown = w?.items ?? r?.items;
    if (!shown) return;
    const order = moveItemTo(shown, itemId, at);
    if (w) await db.workouts.update(w.id, { items: order });
    if (r) await db.routines.update(r.id, { items: w ? followOrder(r.items, order) : order });
  });
}

/**
 * Make the chosen exercises one superset (or circuit). Any group a chosen exercise is already
 * in comes along whole, and the lot moves together to where the first of them was.
 */
export function groupItems(items: RoutineItem[], ids: string[]): RoutineItem[] {
  const chosen = new Set(ids);
  const groups = new Set(items.filter((i) => chosen.has(i.id) && i.group).map((i) => i.group));
  const joining = items.filter((i) => chosen.has(i.id) || (!!i.group && groups.has(i.group)));
  if (joining.length < 2) return items;
  const at = items.indexOf(joining[0]);
  const rest = items.filter((i) => !joining.includes(i));
  const before = rest.filter((i) => items.indexOf(i) < at);
  const after = rest.filter((i) => items.indexOf(i) > at);
  return normaliseGroups([...before, ...joining.map((i) => ({ ...i, group: 'joined' })), ...after]);
}

/**
 * Take the chosen exercises out of their supersets. Each goes just after the group it left,
 * so the others in it stay together.
 */
export function ungroupItems(items: RoutineItem[], ids: string[]): RoutineItem[] {
  const chosen = new Set(ids);
  const out: RoutineItem[] = [];
  for (let k = 0; k < items.length; ) {
    const g = items[k].group;
    let end = k + 1;
    while (g && end < items.length && items[end].group === g) end++;
    const run = items.slice(k, end);
    out.push(...run.filter((i) => !chosen.has(i.id)), ...run.filter((i) => chosen.has(i.id)).map(({ group: _g, ...i }) => i));
    k = end;
  }
  return normaliseGroups(out);
}

/** "1, 2, 3, 4, 5" → [1, 2, 3, 4, 5]. Anything that is not a list of numbers gives undefined. */
export function parseLadder(text: string): number[] | undefined {
  const nums = text
    .split(/[\s,/\-–]+/)
    .filter(Boolean)
    .map(Number);
  return nums.length > 1 && nums.every((n) => Number.isFinite(n) && n > 0) ? nums : undefined;
}

export const fmtDuration = (n: number): string => (n >= 60 ? formatSeconds(n) : String(n));

const trim = (n: number): string => String(Math.round(n * 100) / 100);

/** Shortest readable form of one set, for the small set tiles: "16 × 8", "45 s", "30 m". */
export function compactSet(s: SetValues, measure: ShownAs): string {
  switch (measure) {
    case 'bodyweight':
      if (s.reps == null) return '';
      return s.weight ? `${bodyText(s.weight)} × ${s.reps}` : String(s.reps);
    case 'weight_reps':
      if (s.weight != null && s.reps != null) return `${trim(s.weight)} × ${s.reps}`;
      if (s.reps != null) return String(s.reps);
      return s.weight != null ? `${trim(s.weight)} kg` : '';
    case 'reps':
      return s.reps != null ? String(s.reps) : '';
    case 'rounds':
      return s.reps != null ? `${s.reps} rds` : '';
    case 'time':
      return s.seconds != null ? (s.seconds >= 60 ? formatSeconds(s.seconds) : `${s.seconds} s`) : '';
    case 'distance':
      return s.metres != null ? `${trim(s.metres)} m` : '';
  }
}

/**
 * Write one set. Merges against the stored row, not the rendered one: two fields committed in
 * quick succession would otherwise each start from a stale copy and the second would drop the first.
 */
export async function saveSet(
  workout: Workout,
  item: RoutineItem,
  exercise: Exercise,
  setNo: number,
  changes: SetValues,
  side?: Side,
): Promise<void> {
  const id = entryId(workout.id, item.id, setNo, side);
  // A body weight exercise's set keeps the body weight of the day. Correcting a set leaves what it has.
  const body = usesBodyWeight(exercise) ? (await db.settings.get(BODY_WEIGHT_KEY))?.value : undefined;
  await db.transaction('rw', db.sets, async () => {
    const current = await db.sets.get(id);
    const next: SetEntry = {
      id,
      workoutId: workout.id,
      exerciseId: exercise.id,
      itemId: item.id,
      date: workout.date,
      setNo,
      ...(side ? { side } : {}),
      ...(!current && typeof body === 'number' ? { bodyWeight: body } : {}),
      ...current,
      ...changes,
      at: Date.now(),
    };
    // A pair of bells is twice the load: keep the count beside the per-bell weight.
    const count = loadCount(item.load);
    if (next.weight != null && count) next.count = count;
    else delete next.count;
    if (hasValue(next)) await db.sets.put(next);
    else await db.sets.delete(id);
  });
}

const itemEntries = (workoutId: string, itemId: string) =>
  db.sets.where('workoutId').equals(workoutId).filter((s) => s.itemId === itemId);

const patchItem = async (workoutId: string, itemId: string, change: (i: RoutineItem) => RoutineItem): Promise<void> => {
  const w = await db.workouts.get(workoutId);
  if (w) await db.workouts.update(workoutId, { items: w.items.map((i) => (i.id === itemId ? change(i) : i)) });
};

/**
 * Change an exercise's rest between sets, in this session and in the routine it came from, so the
 * next session starts from it. Gives back whether the routine took it (an exercise added only to
 * this session has nowhere to go).
 */
export async function setItemRest(workoutId: string, itemId: string, seconds: number | undefined): Promise<boolean> {
  return db.transaction('rw', db.workouts, db.routines, async () => {
    await patchItem(workoutId, itemId, (i) => ({ ...i, rest: seconds }));
    const w = await db.workouts.get(workoutId);
    const r = w?.routineId ? await db.routines.get(w.routineId) : undefined;
    if (!r?.items.some((i) => i.id === itemId)) return false;
    await db.routines.update(r.id, { items: r.items.map((i) => (i.id === itemId ? { ...i, rest: seconds } : i)) });
    return true;
  });
}

/** What of a session's exercise is the plan, and so carries on into the routine. */
const PLAN_FIELDS = ['sets', 'reps', 'load', 'rest', 'repsBySet', 'note', 'eachSide', 'method', 'rungs'] as const;

/**
 * Copy an exercise's plan (sets, reps, load, rest, per-set reps, note, sides, format, straight-through rungs) from this session
 * to the routine it came from, so the routine itself moves on. Gives back whether there was one to update.
 */
export async function writeBack(workoutId: string, itemId: string): Promise<boolean> {
  return db.transaction('rw', db.workouts, db.routines, async () => {
    const w = await db.workouts.get(workoutId);
    const item = w?.items.find((i) => i.id === itemId);
    const r = w?.routineId ? await db.routines.get(w.routineId) : undefined;
    if (!item || !r?.items.some((i) => i.id === itemId)) return false;
    const items = r.items.map((i) => {
      if (i.id !== itemId) return i;
      const next = { ...i };
      for (const k of PLAN_FIELDS) {
        if (item[k] === undefined) delete next[k];
        else (next as Record<string, unknown>)[k] = item[k];
      }
      return next;
    });
    await db.routines.update(r.id, { items });
    return true;
  });
}

/** Change an exercise's plan in this session and in its routine. Gives back whether the routine took it. */
export function changePlan(workoutId: string, itemId: string, change: (i: RoutineItem) => RoutineItem): Promise<boolean> {
  // Changes wait their turn, so two quick taps (High −, High −) each start from the stored item
  // the one before left, and neither is lost. A failed change does not hold up the next.
  const run = planQueue.then(async () => {
    await patchItem(workoutId, itemId, change);
    return writeBack(workoutId, itemId);
  });
  planQueue = run.catch(() => undefined);
  return run;
}

/** The last plan change still running (see `changePlan`). */
let planQueue: Promise<unknown> = Promise.resolve();

/** Give an exercise one more set in this session. */
export async function addSet(workoutId: string, itemId: string): Promise<void> {
  await db.transaction('rw', db.workouts, db.sets, async () => {
    const entries = await itemEntries(workoutId, itemId).toArray();
    await patchItem(workoutId, itemId, (i) => ({ ...i, sets: setCount(i, entries) + 1 }));
  });
}

/**
 * Take a set out of this session: whatever was logged for it goes, and later sets move up one.
 * An exercise always keeps at least one set.
 */
export async function removeSet(workoutId: string, itemId: string, setNo: number): Promise<void> {
  await db.transaction('rw', db.workouts, db.sets, async () => {
    const entries = await itemEntries(workoutId, itemId).toArray();
    const w = await db.workouts.get(workoutId);
    const item = w?.items.find((i) => i.id === itemId);
    if (!item) return;
    const rows = setCount(item, entries);
    await db.sets.bulkDelete(entries.filter((e) => e.setNo >= setNo).map((e) => e.id));
    await db.sets.bulkPut(
      entries
        .filter((e) => e.setNo > setNo)
        .map((e) => ({ ...e, setNo: e.setNo - 1, id: entryId(workoutId, itemId, e.setNo - 1, e.side) })),
    );
    await patchItem(workoutId, itemId, (i) => ({
      ...i,
      sets: Math.max(1, rows - 1),
      repsBySet: i.repsBySet?.filter((_, n) => n !== setNo - 1),
    }));
  });
}

/** Take an exercise out of a session, along with anything logged for it. */
export async function removeItem(workoutId: string, itemId: string): Promise<void> {
  await db.transaction('rw', db.workouts, db.sets, async () => {
    await itemEntries(workoutId, itemId).delete();
    const w = await db.workouts.get(workoutId);
    if (!w) return;
    await db.workouts.update(workoutId, {
      items: normaliseGroups(w.items.filter((i) => i.id !== itemId)),
      checked: (w.checked ?? []).filter((id) => id !== itemId),
    });
  });
}

/** Do a different exercise in this slot. Sets logged for the old one do not carry over. */
export async function swapItem(workoutId: string, itemId: string, exerciseId: string): Promise<void> {
  await db.transaction('rw', db.workouts, db.sets, async () => {
    await itemEntries(workoutId, itemId).delete();
    await patchItem(workoutId, itemId, (i) => ({ ...i, exerciseId, note: undefined }));
  });
}

/** Move an exercise earlier (-1) or later (+1) in this session. */
export async function moveItem(workoutId: string, itemId: string, by: 1 | -1): Promise<void> {
  await db.transaction('rw', db.workouts, async () => {
    const w = await db.workouts.get(workoutId);
    if (!w) return;
    const items = [...w.items];
    const from = items.findIndex((i) => i.id === itemId);
    const to = from + by;
    if (from < 0 || to < 0 || to >= items.length) return;
    [items[from], items[to]] = [items[to], items[from]];
    await db.workouts.update(workoutId, { items: normaliseGroups(items) });
  });
}

type SessionCopy = Pick<Workout, 'title' | 'logStyle' | 'items'>;
type RoutinePlan = Pick<Routine, 'name' | 'logStyle' | 'items'>;

/**
 * Carry an edit of a routine into a session of it that is still open. A session keeps its own
 * copy of the routine (so finished sessions never change), which meant an exercise taken out
 * of the routine stayed in a session already started. Only what the edit changed is applied,
 * so anything changed just for today (a swap, a removal, a new order) stays as it is:
 *
 * - the name and log style follow, unless the session had its own;
 * - an exercise taken out goes, unless it has something logged or ticked (`keep`);
 * - an exercise added comes in after the one before it in the routine;
 * - an exercise edited takes the new plan, unless the session had already changed it;
 * - a new order is followed, when the edit changed the order.
 */
export function followRoutine(session: SessionCopy, before: RoutinePlan, after: RoutinePlan, keep: Set<string>): SessionCopy {
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  const was = new Map(before.items.map((i) => [i.id, i]));
  const now = new Map(after.items.map((i) => [i.id, i]));

  let items = session.items
    .filter((i) => now.has(i.id) || !was.has(i.id) || keep.has(i.id))
    .map((i) => {
      const b = was.get(i.id);
      const a = now.get(i.id);
      return a && b && same(i, b) && !same(a, b) ? { ...a } : i;
    });

  after.items.forEach((a, n) => {
    if (was.has(a.id) || items.some((i) => i.id === a.id)) return;
    let at = 0;
    for (let k = n - 1; k >= 0; k--) {
      const idx = items.findIndex((i) => i.id === after.items[k].id);
      if (idx >= 0) {
        at = idx + 1;
        break;
      }
    }
    items = [...items.slice(0, at), { ...a }, ...items.slice(at)];
  });

  const sharedOrder = (list: RoutineItem[]) => list.filter((i) => was.has(i.id) && now.has(i.id)).map((i) => i.id);
  if (!same(sharedOrder(before.items), sharedOrder(after.items))) items = followOrder(items, after.items);

  return {
    title: session.title === before.name ? after.name : session.title,
    logStyle: session.logStyle === before.logStyle ? after.logStyle : session.logStyle,
    items: normaliseGroups(items),
  };
}

/** Save a change to a routine, and carry it into any open session of it (see `followRoutine`). */
export async function updateRoutine(id: string, changes: Partial<Routine>): Promise<void> {
  await db.transaction('rw', db.routines, db.workouts, db.sets, async () => {
    const before = await db.routines.get(id);
    if (!before) return;
    await db.routines.update(id, changes);
    const after = await db.routines.get(id);
    if (!after) return;
    const open = await db.workouts.where('status').equals('in_progress').filter((w) => w.routineId === id).toArray();
    for (const w of open) {
      const logged = await db.sets.where('workoutId').equals(w.id).toArray();
      const keep = new Set([...(w.checked ?? []), ...logged.flatMap((s) => (s.itemId ? [s.itemId] : []))]);
      await db.workouts.update(w.id, followRoutine(w, before, after, keep));
    }
  });
}

/* ── A routine changed from the day's session ─────────────────
 * Swapping, adding or removing an exercise mid-session can change the routine too, when the
 * person says "Routine too" (`docs/plans/routine-from-day.md`). Sets, rest and the note
 * already save to the routine on their own (`writeBack`); these are the changes that ask. */

/** Which change to the session's list of exercises is being made. */
export type ListChange = 'swap' | 'add' | 'remove';

/** The routine's exercise does a different exercise: same place, sets, reps, load, rest and superset; the note goes. */
export function swapInRoutine(items: RoutineItem[], itemId: string, exerciseId: string): RoutineItem[] {
  return normaliseGroups(
    items.map((i) => {
      if (i.id !== itemId) return i;
      const { note: _note, ...rest } = i;
      return { ...rest, exerciseId };
    }),
  );
}

/**
 * Put an exercise added in the session into the routine as well: after the nearest exercise
 * before it in the session that the routine has (after that exercise's whole superset, so the
 * superset stays whole), or at the end if there is none. It never joins a superset.
 */
export function addToRoutine(routineItems: RoutineItem[], sessionItems: RoutineItem[], newItem: RoutineItem): RoutineItem[] {
  const { group: _group, ...plain } = newItem;
  const rest = routineItems.filter((i) => i.id !== newItem.id);
  const inSession = sessionItems.findIndex((i) => i.id === newItem.id);
  const before = inSession < 0 ? sessionItems : sessionItems.slice(0, inSession);
  let at = rest.length;
  for (let k = before.length - 1; k >= 0; k--) {
    const idx = rest.findIndex((i) => i.id === before[k].id);
    if (idx < 0) continue;
    at = idx + 1;
    const g = rest[idx].group;
    while (g && at < rest.length && rest[at].group === g) at++;
    break;
  }
  return normaliseGroups([...rest.slice(0, at), plain, ...rest.slice(at)]);
}

/** Take an exercise out of the routine. Gives back undefined if that would leave it with none. */
export function removeFromRoutine(items: RoutineItem[], itemId: string): RoutineItem[] | undefined {
  const rest = items.filter((i) => i.id !== itemId);
  return rest.length ? normaliseGroups(rest) : undefined;
}

/**
 * Whether to offer "Routine too" for a change on the routine screen. Only while a session of a
 * routine is in progress, and only for an exercise the routine has (one added just for today
 * changes today only). A single exercise on the week keeps its one exercise: it can be swapped,
 * but adding or removing is done from Plan. Removing is not offered when it would empty the routine.
 */
export function routineChoice(
  workout: Pick<Workout, 'routineId' | 'status'> | undefined,
  routine: Pick<Routine, 'id' | 'items' | 'single'> | undefined,
  itemId: string | undefined,
  kind: ListChange,
): boolean {
  if (!workout || workout.status !== 'in_progress' || !routine || workout.routineId !== routine.id) return false;
  if (kind === 'add') return !routine.single;
  if (!itemId || !routine.items.some((i) => i.id === itemId)) return false;
  if (kind === 'swap') return true;
  return !routine.single && !!removeFromRoutine(routine.items, itemId);
}

/** The session's routine, if this exercise is in it: what "Routine too" would change. */
async function routineHaving(w: Workout | undefined, itemId?: string): Promise<Routine | undefined> {
  const r = w?.routineId ? await db.routines.get(w.routineId) : undefined;
  return r && (!itemId || r.items.some((i) => i.id === itemId)) ? r : undefined;
}

/**
 * Swap an exercise in the session (sets logged for the old one go, as `swapItem`) and, with
 * `routineToo`, in its routine as well. A single exercise on the week is renamed after the new
 * exercise. Other open sessions of the routine follow through `updateRoutine`. Gives back
 * whether the routine changed.
 */
export async function swapExercise(workoutId: string, itemId: string, exerciseId: string, routineToo: boolean): Promise<boolean> {
  return db.transaction('rw', [db.workouts, db.sets, db.routines, db.exercises], async () => {
    await swapItem(workoutId, itemId, exerciseId);
    if (!routineToo) return false;
    const r = await routineHaving(await db.workouts.get(workoutId), itemId);
    if (!r) return false;
    const name = r.single ? (await db.exercises.get(exerciseId))?.name : undefined;
    await updateRoutine(r.id, { items: swapInRoutine(r.items, itemId, exerciseId), ...(name ? { name } : {}) });
    return true;
  });
}

/**
 * Add an exercise to the end of the session (3 sets) and, with `routineToo`, to its routine
 * after the exercise it follows (`addToRoutine`). Gives back the new exercise's id in the
 * session and whether the routine changed.
 */
export async function addExercise(workoutId: string, exerciseId: string, routineToo: boolean): Promise<{ itemId?: string; routine: boolean }> {
  return db.transaction('rw', [db.workouts, db.sets, db.routines], async () => {
    const w = await db.workouts.get(workoutId);
    if (!w) return { routine: false };
    const item: RoutineItem = { id: uid(), exerciseId, sets: 3 };
    const items = [...w.items, item];
    // The first exercise added to an empty session (a GPS recording, a programme day) makes it set by set.
    await db.workouts.update(workoutId, { items, logStyle: w.items.length ? w.logStyle : 'sets' });
    const r = routineToo ? await routineHaving(w) : undefined;
    if (!r || r.single) return { itemId: item.id, routine: false };
    await updateRoutine(r.id, { items: addToRoutine(r.items, items, item) });
    return { itemId: item.id, routine: true };
  });
}

/**
 * Take an exercise out of the session (with anything logged for it, as `removeItem`) and, with
 * `routineToo`, out of its routine too, unless that would leave the routine empty or the
 * routine is a single exercise on the week. Gives back whether the routine changed.
 */
export async function removeExercise(workoutId: string, itemId: string, routineToo: boolean): Promise<boolean> {
  return db.transaction('rw', [db.workouts, db.sets, db.routines], async () => {
    const r = routineToo ? await routineHaving(await db.workouts.get(workoutId), itemId) : undefined;
    await removeItem(workoutId, itemId);
    const items = r && !r.single ? removeFromRoutine(r.items, itemId) : undefined;
    if (!r || !items) return false;
    await updateRoutine(r.id, { items });
    return true;
  });
}
