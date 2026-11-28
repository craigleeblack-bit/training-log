import { db, type Exercise, type Measure, type Routine, type RoutineItem, type SetEntry, type Side, type Workout } from '../db/schema';
import { formatSeconds, hasValue, loadCount } from '../db/queries';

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

/** The sides a set of this exercise is logged for: left and right, or just the one entry. */
export const sidesOf = (item: Pick<RoutineItem, 'eachSide'>): (Side | undefined)[] => (item.eachSide ? ['L', 'R'] : [undefined]);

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
export function compactSet(s: SetValues, measure: Measure): string {
  switch (measure) {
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
const PLAN_FIELDS = ['sets', 'reps', 'load', 'rest', 'repsBySet', 'note', 'eachSide'] as const;

/**
 * Copy an exercise's plan (sets, reps, load, rest, per-set reps, note, sides) from this session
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
export async function changePlan(workoutId: string, itemId: string, change: (i: RoutineItem) => RoutineItem): Promise<boolean> {
  await patchItem(workoutId, itemId, change);
  return writeBack(workoutId, itemId);
}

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
