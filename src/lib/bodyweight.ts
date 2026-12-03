// Body weight exercises (docs/plans/body-weight.md): pull-ups and the like lift the body, so the
// weight logged for them is what was added (or, below zero, taken off by a band or machine).
import type { Exercise, Measure, SetEntry } from '../db/schema';

/** How an exercise's sets are written out: by its measure, or as "BW + 10 kg" for a body weight one. */
export type ShownAs = Measure | 'bodyweight';

/** Pull-ups, chin-ups, push-ups and dips, by name. Always changeable on the exercise's edit screen. */
export function guessBodyweight(name: string): boolean {
  const text = name.toLowerCase();
  return /\b(pull|chin|push|press)[- ]?ups?\b|\bdips?\b/.test(text) && !/machine|scap|hip dip/.test(text);
}

/** Only an exercise counted in reps can be one: a plank is timed, so body weight does not apply. */
export const canUseBodyWeight = (measure: Measure): boolean => measure === 'reps' || measure === 'weight_reps';

/** Marked as a body weight exercise: the choice made for it, else the guess. */
export const usesBodyWeight = (e: Pick<Exercise, 'name' | 'measure' | 'bodyweight'>): boolean =>
  canUseBodyWeight(e.measure) && (e.bodyweight ?? guessBodyweight(e.name));

export const shownAs = (e: Pick<Exercise, 'name' | 'measure' | 'bodyweight'>): ShownAs => (usesBodyWeight(e) ? 'bodyweight' : e.measure);

/**
 * What one rep lifted: the body weight saved with the set, else `fallback` (today's setting), plus
 * anything added. Undefined when no body weight is known.
 */
export function effectiveLoad(s: Pick<SetEntry, 'weight' | 'count' | 'bodyWeight'>, fallback?: number): number | undefined {
  const body = s.bodyWeight ?? fallback;
  return body ? Math.max(0, body + (s.weight ?? 0) * (s.count ?? 1)) : undefined;
}

/** "BW + 10 kg", "BW − 20 kg", or plain "BW". */
export function bodyText(added?: number, count?: number): string {
  if (!added) return 'BW';
  const size = Math.round(Math.abs(added) * 100) / 100;
  return `BW ${added < 0 ? '−' : '+'} ${count && count > 1 ? `${count} × ` : ''}${size} kg`;
}
