// What weight the exercise screen offers for a set that is not logged yet.
//
// The rule (owner's report, 2 December 2026: "I changed it from 24 kg to 20 kg
// and it went back to 24"): follow last time, set by set, unless the weight was
// changed today. Once a set today was logged at a different weight from the one
// last time suggested for it, the sets after it follow today's weight instead.
// A pyramid repeated as it was (16, 20, 24) still follows last time.

import type { Side } from '../db/schema';

/** The parts of a logged set this needs. */
export interface LoggedSet {
  setNo: number;
  side?: Side;
  weight?: number;
}

/** Last time's set for a slot: the same set and side, else the same set, else last time's final set. */
export function lastTimeSet<T extends LoggedSet>(last: readonly T[] | undefined, setNo: number, side?: Side): T | undefined {
  if (!last?.length) return undefined;
  return (
    last.find((p) => p.setNo === setNo && p.side === side) ??
    last.find((p) => p.setNo === setNo) ??
    last[last.length - 1]
  );
}

/**
 * The weight to offer for set `setNo` (and side).
 * - `last`: last time's sets of this exercise (empty or undefined if none);
 * - `today`: the sets already logged in this session for this exercise;
 * - `plan`: the routine's load as a number, used when there is no last time.
 */
export function expectedWeight(
  setNo: number,
  side: Side | undefined,
  last: readonly LoggedSet[] | undefined,
  today: readonly LoggedSet[],
  plan: number | undefined,
): number | undefined {
  const suggested = (n: number, s?: Side) => lastTimeSet(last, n, s)?.weight ?? plan;
  // The latest set logged today before this one, on the same side if there is one.
  const earlier = today
    .filter((e) => e.setNo < setNo && e.weight != null)
    .sort((a, b) => b.setNo - a.setNo || Number(b.side === side) - Number(a.side === side))[0];
  if (earlier && earlier.weight !== suggested(earlier.setNo, earlier.side)) return earlier.weight;
  return suggested(setNo, side);
}
