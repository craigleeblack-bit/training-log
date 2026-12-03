// What follows a logged set on the exercise screen (docs/plans/rest-timer.md, step 2).
// One rule, used twice: for the Log button's words ("Rest" when a rest follows, else
// "Log") and for what actually happens when the set is logged, so the two never
// disagree.

export type AfterSet =
  /** In a superset or circuit: straight on to the next exercise in the round, no rest. */
  | { kind: 'turn'; name: string }
  /** A rest of this many seconds, then this exercise (or its group) again. */
  | { kind: 'rest'; seconds: number }
  /** Another set, with no rest between. */
  | { kind: 'again' }
  /** Nothing left to do here: the exercise (and its group) is done. */
  | { kind: 'done' };

export function whatFollows({
  turnNext,
  more,
  othersLeft,
  rest,
  live,
}: {
  /** The next exercise in the round, in a superset or circuit, if one is still to do. */
  turnNext?: string;
  /** This exercise has sets left after the one being logged. */
  more: boolean;
  /** Another exercise in its superset or circuit is not finished. */
  othersLeft: boolean;
  /** Rest between sets, in seconds. */
  rest?: number;
  /** The session is under way (a finished session being corrected never rests). */
  live: boolean;
}): AfterSet {
  if (turnNext) return { kind: 'turn', name: turnNext };
  if (!more && !othersLeft) return { kind: 'done' };
  if (rest && rest > 0 && live) return { kind: 'rest', seconds: rest };
  return { kind: 'again' };
}
