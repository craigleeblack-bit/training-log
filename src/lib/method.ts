/**
 * The exercise format: how one exercise in a routine is done. Five formats, picked from the pill
 * on the exercise screen (`docs/plans/exercise-methods.md`):
 *
 * - Sets: plain sets of reps with rest (the default).
 * - Ladder: a different target each set, such as 5 4 3 2 1. Stored as `repsBySet`, which already
 *   existed, so typed ladders from before show as Ladder with no change. A ladder done straight
 *   through (all the rungs in one set, `docs/plans/continuous-ladder.md`) is stored as `rungs`.
 * - EMOM, AMRAP and Intervals: stored as `RoutineItem.method`, and run on the shared timer.
 *
 * Everything here is pure: the screens call these and never repeat the sums.
 */
import type { ExerciseMethod, Measure, RoutineItem, SetEntry, TimerPreset } from '../db/schema';
import { formatWeight, hasValue, repsNumber, setsLine, shownRows } from '../db/queries';
import { bodyText, type ShownAs } from './bodyweight';
import { buildPhases, clock, type Phase, type TimerSpec } from './timer';

export type Format = 'sets' | 'ladder' | ExerciseMethod['kind'];

/** The five formats in the order the sheet lists them, with their names on screen. */
export const FORMATS: readonly Format[] = ['sets', 'ladder', 'emom', 'amrap', 'intervals'];

export const FORMAT_NAME: Record<Format, string> = {
  sets: 'Sets',
  ladder: 'Ladder',
  emom: 'EMOM',
  amrap: 'AMRAP',
  intervals: 'Intervals',
};

/**
 * Which format an exercise is done in: its method if it has one, else Ladder when it has two or
 * more rungs (in `rungs`, straight through, or `repsBySet`, rest between), else Sets.
 */
export function formatOf(item: Pick<RoutineItem, 'method' | 'repsBySet' | 'rungs'>): Format {
  if (item.method) return item.method.kind;
  if ((item.rungs?.length ?? 0) >= 2 || (item.repsBySet?.length ?? 0) >= 2) return 'ladder';
  return 'sets';
}

/**
 * True for a ladder done straight through: every rung in one set, logged as one total, rest only
 * after the whole ladder. False for a ladder with rest between rungs, and for every other format.
 */
export const isStraight = (item: Pick<RoutineItem, 'method' | 'rungs'>): boolean => !item.method && (item.rungs?.length ?? 0) >= 2;

/** The reps in one time through a ladder: the rungs added up, twice with each side (5→1 each side is 30). */
export function ladderTotal(rungs: number[], eachSide?: boolean): number {
  const sum = rungs.reduce((a, r) => a + r, 0);
  return eachSide ? sum * 2 : sum;
}

// ---------------------------------------------------------------------------------------------
// Ladders

/** Down: 5 4 3 2 1. Up: 1 2 3 4 5. Up and down: 1 2 3 2 1 (the top is not repeated). */
export type LadderShape = 'down' | 'up' | 'upDown';

export interface LadderBuild {
  shape: LadderShape;
  low: number;
  high: number;
}

/**
 * The targets of a ladder built from Low, High and a shape, a step of 1 rep. Low and High are
 * rounded, kept at 1 rep or more, and swapped if given the wrong way round. Low = High gives a
 * single rung.
 */
export function ladderReps(low: number, high: number, shape: LadderShape): number[] {
  let a = Math.max(1, Math.round(low));
  let b = Math.max(1, Math.round(high));
  if (a > b) [a, b] = [b, a];
  const up = Array.from({ length: b - a + 1 }, (_, i) => a + i);
  if (shape === 'up') return up;
  const down = [...up].reverse();
  if (shape === 'down') return down;
  // Up and down: climb to the top, then come back without repeating it.
  return [...up, ...down.slice(1)];
}

/** True when each number is one more (by = 1) or one fewer (by = -1) than the one before. */
const steps = (reps: number[], by: 1 | -1): boolean => reps.every((r, i) => i === 0 || r === reps[i - 1] + by);

/**
 * Read a ladder's shape back from its targets, so the sheet can show Low, High and the shape.
 * Anything the builder could not have made (3 5 7 10, or 8 8 8) is 'custom'.
 * A single rung reads as Down, since every shape makes the same one rung.
 */
export function ladderShape(reps: number[]): LadderBuild | 'custom' {
  if (!reps.length || reps.some((r) => !Number.isInteger(r) || r < 1)) return 'custom';
  const low = Math.min(...reps);
  const high = Math.max(...reps);
  if (steps(reps, -1)) return { shape: 'down', low, high };
  if (steps(reps, 1)) return { shape: 'up', low, high };
  // Up and down: an odd number of rungs, climbing by 1 to the middle and down by 1 after it.
  const mid = (reps.length - 1) / 2;
  if (reps.length >= 3 && Number.isInteger(mid) && steps(reps.slice(0, mid + 1), 1) && steps(reps.slice(mid), -1)) {
    return { shape: 'upDown', low, high };
  }
  return 'custom';
}

/** A ladder in a few characters: "5→1", "1→5", "1→3→1", or "3-5-7-10" for a custom one. */
export function ladderText(reps: number[]): string {
  const s = ladderShape(reps);
  if (s === 'custom') return reps.join('-');
  if (s.low === s.high) return String(s.low);
  if (s.shape === 'down') return `${s.high}→${s.low}`;
  if (s.shape === 'up') return `${s.low}→${s.high}`;
  return `${s.low}→${s.high}→${s.low}`;
}

// ---------------------------------------------------------------------------------------------
// Switching format (the pill's sheet)

/** The most reps a built ladder may reach: far beyond any real ladder, but keeps a stuck + in check. */
export const LADDER_MAX = 30;

/** Ladders are offered only for exercises counted in reps (weight and reps, reps, rounds). */
export const ladderFits = (measure: Measure): boolean => measure === 'weight_reps' || measure === 'reps' || measure === 'rounds';

/**
 * The ladder the sheet starts from when an exercise is switched to Ladder: down to 1 from its reps,
 * but no higher than 5 (5 4 3 2 1), since a long ladder is easy to make from there.
 */
export function firstLadder(item: Pick<RoutineItem, 'reps'>): LadderBuild {
  const reps = repsNumber(item.reps);
  return { shape: 'down', low: 1, high: Math.min(5, Math.max(1, reps ?? 5)) };
}

/**
 * The exercise as plain Sets: no per-set targets and no timed method, the same number of sets.
 * Coming from a ladder with no reps of its own, it keeps the first rung as its reps, so the pill
 * still reads "Sets · 5 × 5" rather than "5 sets". Coming from a ladder done straight through, it
 * keeps the times through as its sets and the ladder's total as its reps ("Sets · 3 × 30").
 */
export function asSets(item: RoutineItem): RoutineItem {
  if (isStraight(item)) {
    const next: RoutineItem = { ...item, sets: Math.max(1, item.sets ?? 1), reps: String(ladderTotal(item.rungs!, item.eachSide)) };
    delete next.rungs;
    delete next.repsBySet;
    return next;
  }
  const rungs = item.repsBySet ?? [];
  const next: RoutineItem = { ...item, sets: Math.max(1, rungs.length || item.sets || 1) };
  if (!item.reps?.trim() && rungs.length) next.reps = String(rungs[0]);
  delete next.repsBySet;
  delete next.rungs;
  delete next.method;
  return next;
}

/**
 * The exercise as a Ladder with rest between rungs and these targets: one set per rung, and no
 * timed method. Also the way back from straight through (pass its `rungs`).
 */
export function asLadder(item: RoutineItem, reps: number[]): RoutineItem {
  const next: RoutineItem = { ...item, repsBySet: reps, sets: reps.length };
  delete next.rungs;
  delete next.method;
  return next;
}

/**
 * The exercise as a Ladder done straight through: all the rungs in one set. Keeps Each side and
 * the rest (now the rest after each ladder). Coming from rest between rungs it starts at 1 time
 * through; already straight, it keeps the times through, so a change of rungs leaves them alone.
 * With no rungs given it takes the ladder's own.
 */
export function asStraight(item: RoutineItem, rungs: number[] = item.rungs ?? item.repsBySet ?? []): RoutineItem {
  const next: RoutineItem = { ...item, rungs, sets: isStraight(item) ? Math.max(1, item.sets ?? 1) : 1 };
  delete next.repsBySet;
  delete next.method;
  return next;
}

/** A ladder's rungs, whichever kind it is: `rungs` straight through, `repsBySet` rest between. */
export const ladderRungs = (item: Pick<RoutineItem, 'method' | 'rungs' | 'repsBySet'>): number[] =>
  (isStraight(item) ? item.rungs : item.repsBySet) ?? [];

/** A ladder with new rungs, staying the kind it is (the sheet's Low, High, shape and typed ladder). */
export const withRungs = (item: RoutineItem, rungs: number[]): RoutineItem => (isStraight(item) ? asStraight(item, rungs) : asLadder(item, rungs));

// ---------------------------------------------------------------------------------------------
// The pill's label

/** A length for the pill: "30 s" under a minute, otherwise a clock ("1:00", "1:30"). */
function shortLength(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  return s < 60 ? `${s} s` : clock(s);
}

/**
 * The pill's one line, which always says the format and its few numbers:
 * "Sets · 3 × 8 · rest 1:30", "Ladder · 5→1 each side", "Ladder · 3-5-7-10",
 * "Ladder · 3 × 5→1 each side · rest 2:00" (straight through, the times through first),
 * "EMOM · 10 × 1:00", "AMRAP · 5:00", "Intervals · 30 s / 30 s × 8".
 *
 * Missing values (decided in the plan): sets default to 1; no reps reads "3 sets" in place of
 * "3 × 8"; no rest (or 0) leaves the rest out; intervals with no rest read "· no rest".
 */
export function formatLabel(item: Pick<RoutineItem, 'method' | 'repsBySet' | 'rungs' | 'sets' | 'reps' | 'rest' | 'eachSide'>): string {
  const m = item.method;
  if (m) {
    switch (m.kind) {
      case 'emom':
        return `EMOM · ${m.rounds} × ${clock(m.every)}`;
      case 'amrap':
        return `AMRAP · ${clock(m.seconds)}`;
      case 'intervals':
        return m.rest > 0
          ? `Intervals · ${shortLength(m.work)} / ${shortLength(m.rest)} × ${m.rounds}`
          : `Intervals · ${shortLength(m.work)} × ${m.rounds} · no rest`;
    }
  }
  const sides = item.eachSide ? ' each side' : '';
  const sets = Math.max(1, item.sets ?? 1);
  const rest = item.rest && item.rest > 0 ? ` · rest ${clock(item.rest)}` : '';
  // Straight through rests after each whole ladder, so its rest is worth showing; rest between
  // rungs keeps its short label.
  if (isStraight(item)) return `Ladder · ${sets} × ${ladderText(item.rungs!)}${sides}${rest}`;
  if (formatOf(item) === 'ladder') return `Ladder · ${ladderText(item.repsBySet!)}${sides}`;
  const reps = item.reps?.trim();
  // Free-text reps may already say "each side" ("5 each side"): do not say it twice.
  const ownSides = reps && /side/i.test(reps) ? '' : sides;
  const work = reps ? `${sets} × ${reps}${ownSides}` : `${sets} set${sets === 1 ? '' : 's'}${ownSides}`;
  return `Sets · ${work}${rest}`;
}

// ---------------------------------------------------------------------------------------------
// The timer for a method

/** The saved-timer recipe a method runs as, so it uses the same timer as the Timer tab. */
export function methodSpec(method: ExerciseMethod): TimerSpec {
  switch (method.kind) {
    case 'emom':
      return { mode: 'emom', every: method.every, rounds: method.rounds };
    case 'amrap':
      return { mode: 'amrap', seconds: method.seconds };
    case 'intervals':
      return { mode: 'intervals', work: method.work, rest: method.rest, rounds: method.rounds };
  }
}

/**
 * The phases a method's timer runs through, with an optional get-ready countdown first. Built by
 * `buildPhases`, so an EMOM uses `emomPhases`, intervals `intervalPhases` (no rest after the last
 * round), and an AMRAP one work phase as long as its cap.
 */
export function methodPhases(method: ExerciseMethod, prep = 0): Phase[] {
  return buildPhases(methodSpec(method), prep);
}

/**
 * How many rounds are finished `elapsed` seconds after the first round began (not counting any
 * get-ready countdown, nor time spent paused). Used to save rounds as they end and to catch up on
 * rounds that passed while the phone slept.
 *
 * - EMOM: a round is done when its interval ends; exactly on the minute counts it.
 * - Intervals: a round is done when its work phase ends (its rest does not matter).
 * - AMRAP: no rounds, always 0 (the total is logged at the end).
 *
 * Never more than the method's rounds, never less than 0.
 */
export function roundsDone(method: ExerciseMethod, elapsed: number): number {
  const t = Math.max(0, elapsed);
  switch (method.kind) {
    case 'amrap':
      return 0;
    case 'emom': {
      if (method.every <= 0) return 0;
      return Math.min(Math.max(0, method.rounds), Math.floor(t / method.every));
    }
    case 'intervals': {
      if (method.work <= 0 || t < method.work) return 0;
      // Round k's work ends at (k − 1) × (work + rest) + work.
      const cycle = method.work + Math.max(0, method.rest);
      return Math.min(Math.max(0, method.rounds), Math.floor((t - method.work) / cycle) + 1);
    }
  }
}

/**
 * The method an attached saved timer stands for: an EMOM, AMRAP or intervals timer becomes that
 * format with its numbers. Countdown and stopwatch give undefined (they stay a header button), as
 * does a timer whose numbers could not run (no length, no rounds).
 *
 * An intervals timer in several sets becomes one run of rounds × sets; its warm-up, cool-down and
 * longer rest between sets are left out, since they are not rounds of the exercise.
 */
export function formatFromTimer(preset: Pick<TimerPreset, 'spec'>): ExerciseMethod | undefined {
  const s = preset.spec;
  switch (s.mode) {
    case 'emom':
      return s.every > 0 && s.rounds >= 1 ? { kind: 'emom', every: s.every, rounds: s.rounds } : undefined;
    case 'amrap':
      return s.seconds > 0 ? { kind: 'amrap', seconds: s.seconds } : undefined;
    case 'intervals': {
      const rounds = s.rounds * Math.max(1, Math.round(s.sets ?? 1));
      return s.work > 0 && rounds >= 1 ? { kind: 'intervals', work: s.work, rest: Math.max(0, s.rest), rounds } : undefined;
    }
    case 'countdown':
    case 'stopwatch':
      return undefined;
  }
}

// ---------------------------------------------------------------------------------------------
// History

/**
 * A logged ladder in one line: "12 kg × 5-4-3-2-1 each side", or "5-4-3-2-1" with no weight.
 * It reads as a ladder only when the rungs are sets 1, 2, 3 … with none missed, every rung has
 * reps (and, logged left and right, both sides with the same reps), the weight is the same
 * throughout, and the reps make a Down, Up or Up and down ladder. Anything else gets History's
 * usual line (`setsLine`, which is `summariseSets` for sets that differ), so nothing is hidden.
 */
export function ladderLine(sets: SetEntry[], measure: ShownAs): string {
  const rows = shownRows(sets, measure);
  const fallback = () => setsLine(rows, measure);
  if (measure !== 'weight_reps' && measure !== 'reps' && measure !== 'bodyweight') return fallback();
  if (!rows.length || rows.some((r) => r.reps == null)) return fallback();

  const sided = rows.some((r) => r.side);
  const nos = [...new Set(rows.map((r) => r.setNo))].sort((a, b) => a - b);
  if (nos.some((n, i) => n !== i + 1)) return fallback();

  const reps: number[] = [];
  for (const n of nos) {
    const rung = rows.filter((r) => r.setNo === n);
    if (sided) {
      const left = rung.filter((r) => r.side === 'L');
      const right = rung.filter((r) => r.side === 'R');
      if (rung.length !== 2 || left.length !== 1 || right.length !== 1 || left[0].reps !== right[0].reps) return fallback();
    } else if (rung.length !== 1) {
      return fallback();
    }
    reps.push(rung[0].reps!);
  }
  if (reps.length < 2 || ladderShape(reps) === 'custom') return fallback();

  const first = rows[0];
  const sameWeight = rows.every((r) => r.weight === first.weight && (r.count ?? 1) === (first.count ?? 1));
  if (!sameWeight) return fallback();

  const weight =
    first.weight == null ? '' : `${measure === 'bodyweight' ? bodyText(first.weight, first.count) : formatWeight(first.weight, first.count)} × `;
  return `${weight}${reps.join('-')}${sided ? ' each side' : ''}`;
}

// ---------------------------------------------------------------------------------------------
// Timed formats on the exercise screen (step 3: EMOM and Intervals; step 4: AMRAP)

/** EMOM, AMRAP and Intervals run on the timer; Sets and Ladder are logged set by set. */
export const isTimed = (f: Format): boolean => f === 'emom' || f === 'amrap' || f === 'intervals';

/** What a new EMOM, AMRAP or Intervals starts at, picked from the sheet. */
export const FIRST_METHOD = {
  emom: { kind: 'emom', every: 60, rounds: 10 },
  amrap: { kind: 'amrap', seconds: 300 },
  intervals: { kind: 'intervals', work: 30, rest: 30, rounds: 8 },
} as const satisfies Record<ExerciseMethod['kind'], ExerciseMethod>;

/** Most rounds a timed format may have, and the longest length: a stuck + stays in check. */
export const ROUNDS_MAX = 60;
export const LENGTH_MAX = 600;

/** The longest AMRAP cap: half an hour. */
export const CAP_MAX = 1800;

/**
 * An AMRAP's cap one tap longer or shorter: 5 seconds under a minute (so a short test cap such as
 * 0:20 can be set), 15 seconds up to 5 minutes, then a minute at a time up to half an hour.
 */
export function stepCap(seconds: number, dir: 1 | -1): number {
  const s = Math.round(seconds);
  const step = dir > 0 ? (s >= 300 ? 60 : s >= 60 ? 15 : 5) : s > 300 ? 60 : s > 60 ? 15 : 5;
  return Math.min(CAP_MAX, Math.max(5, s + dir * step));
}

/** How an exercise saves what is logged (see `savesAs`). */
export type SavesAs = 'sets' | 'rounds' | 'total' | 'ladders';

/**
 * How an exercise saves what is logged: set by set (Sets, a ladder with rest between rungs), one
 * total a time through (a ladder straight through), one entry a round (EMOM, Intervals), or one
 * total (AMRAP). Switching between two that save differently, with something logged, asks to
 * clear it first.
 */
export function savesAs(item: Pick<RoutineItem, 'method' | 'repsBySet' | 'rungs'>): SavesAs {
  const f = formatOf(item);
  if (f === 'amrap') return 'total';
  if (isTimed(f)) return 'rounds';
  return isStraight(item) ? 'ladders' : 'sets';
}

/** What `savesAs` means, in words for the question before clearing ("… is logged set by set"). */
export const SAVES_AS_WORDS: Record<SavesAs, string> = {
  sets: 'is logged set by set',
  ladders: 'saves one total each time through',
  rounds: 'saves one entry a round',
  total: 'saves one total',
};

/**
 * The exercise in a timed format: one entry a round, so `sets` follows the rounds (the routine
 * list then ticks it when every round is saved), or one set for an AMRAP's total; no per-set
 * targets and no sides (rounds are not logged per side).
 */
export function asTimed(item: RoutineItem, method: ExerciseMethod): RoutineItem {
  const next: RoutineItem = { ...item, method };
  next.sets = method.kind === 'amrap' ? 1 : method.rounds;
  delete next.repsBySet;
  delete next.rungs;
  delete next.eachSide;
  return next;
}

/**
 * The format an attached saved timer gives an exercise that has none of its own: an EMOM, AMRAP
 * or intervals timer on a plain Sets exercise outside a superset. A ladder or a method chosen on
 * the exercise wins.
 */
export function timerMethod(
  item: Pick<RoutineItem, 'method' | 'repsBySet' | 'rungs'>,
  preset: Pick<TimerPreset, 'spec'> | undefined,
  inGroup: boolean,
): ExerciseMethod | undefined {
  if (!preset || inGroup || formatOf(item) !== 'sets') return undefined;
  return formatFromTimer(preset);
}

/**
 * The phases for the rounds still to do, after `done` rounds already saved, with an optional
 * get-ready countdown. Labels keep the real round numbers ("Round 5 of 10" when 4 are done), so
 * the timer bar elsewhere reads right; `round` stays the run's own count.
 */
export function runPhases(method: ExerciseMethod, done: number, prep = 0): Phase[] {
  if (method.kind === 'amrap') return methodPhases(method, prep);
  const left = Math.max(0, method.rounds - done);
  if (!left) return [];
  const phases = methodPhases({ ...method, rounds: left }, prep);
  return phases.map((p) => {
    if (p.round == null) return p;
    const real = p.round + done;
    const label = p.kind === 'work' ? `Round ${real} of ${method.rounds}` : 'Rest';
    return { ...p, label };
  });
}

/** How long the rounds still to do take, for the Start button: "10 min", "0:30", "7:30". */
export function runLength(method: ExerciseMethod, done = 0): string {
  const phases = runPhases(method, done);
  const total = phases.reduce((a, p) => a + p.seconds, 0);
  return total >= 60 && total % 60 === 0 ? `${total / 60} min` : clock(total);
}

/**
 * Rounds finished `elapsed` seconds into a run (get-ready included, pauses not): the work phases
 * fully passed, so a round counts exactly as its minute (or work phase) ends. Counted from the
 * timer's own phases rather than the method, so a phase lengthened or skipped on the Timer tab
 * still lines up. Agrees with `roundsDone` for a run left alone (tested).
 */
export function workRoundsDone(phases: Phase[], elapsed: number): number {
  let t = Math.max(0, elapsed);
  let n = 0;
  for (const p of phases) {
    if (t < p.seconds) break;
    t -= p.seconds;
    if (p.kind === 'work') n++;
  }
  return n;
}

// ---------------------------------------------------------------------------------------------
// Everywhere else (step 5): routine lists, History, "Last time" and the Claude context

/**
 * An exercise's line in a routine list (Edit routine's rows, the details under ⓘ): plain sets keep
 * their short "3 × 8 · each side · 16 kg"; a ladder or a timed format reads as its pill
 * ("Ladder · 5→1 each side · 12 kg", "Ladder · 3 × 5→1 each side · 12 kg",
 * "EMOM · 10 × 1:00 · 24 kg"). The rest is left out: it is on the exercise screen's pill.
 */
export function itemLine(item: Pick<RoutineItem, 'method' | 'repsBySet' | 'rungs' | 'sets' | 'reps' | 'eachSide' | 'load'>): string {
  const parts: string[] = [];
  if (formatOf(item) !== 'sets') parts.push(formatLabel({ ...item, rest: undefined }));
  else {
    if (item.sets && item.reps) parts.push(`${item.sets} × ${item.reps}`);
    else if (item.sets) parts.push(`${item.sets} set${item.sets === 1 ? '' : 's'}`);
    else if (item.reps) parts.push(item.reps);
    if (item.eachSide) parts.push('each side');
  }
  if (item.load) parts.push(item.load);
  return parts.join(' · ');
}

/** A ladder done straight through, as History needs it: its rungs and whether each side. */
export type StraightLadder = Pick<RoutineItem, 'rungs' | 'eachSide'>;

/**
 * What was logged for one exercise in one session, in one line, for History, "Last time" and the
 * Claude context. Done as an EMOM, AMRAP or Intervals, the format comes first:
 * "EMOM · 10 × 1:00 · 10 × 15 @ 24 kg", "AMRAP · 5:00 · 19 kg × 8". A ladder done straight through
 * names the ladder, then its totals: "Ladder 5→1 each side · 3 × 30 @ 12 kg", or
 * "Ladder 5→1 each side · 12 kg × 30, 30, 26" when one fell short. Otherwise a ladder reads as one
 * ("12 kg × 5-4-3-2-1 each side") and anything else as History's usual line ("3 × 8 @ 16 kg").
 * `method` and `straight` are what the session's copy of the exercise had, if anything.
 */
export function loggedLine(sets: SetEntry[], measure: ShownAs, method?: ExerciseMethod, straight?: StraightLadder): string {
  if (!method && straight?.rungs && straight.rungs.length >= 2) {
    const line = setsLine(sets.filter(hasValue), measure);
    return line ? `Ladder ${ladderText(straight.rungs)}${straight.eachSide ? ' each side' : ''} · ${line}` : '';
  }
  if (!method) return ladderLine(sets, measure);
  const rows = shownRows(sets, measure);
  // An AMRAP's one total with no weight says what it counts: "23 reps", not a bare "23".
  const only = rows.length === 1 ? rows[0] : undefined;
  const total =
    method.kind === 'amrap' && only?.reps != null && only.weight == null && (measure === 'reps' || measure === 'bodyweight' || measure === 'rounds')
      ? `${only.reps} ${measure === 'rounds' ? 'rounds' : 'reps'}`
      : undefined;
  const line = total ?? setsLine(rows, measure);
  return line ? `${formatLabel({ method })} · ${line}` : '';
}
