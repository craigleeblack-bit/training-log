import type { Exercise } from '../db/schema';
import { categoryOf } from './categories';

/** The movement groups of the exercise picker: one each, to keep every list short. */
export const MOVEMENTS = ['push', 'pull', 'legs', 'core', 'mobility', 'other'] as const;

export type Movement = (typeof MOVEMENTS)[number];

export const MOVEMENT_LABEL: Record<Movement, string> = {
  push: 'Push',
  pull: 'Pull',
  legs: 'Legs',
  core: 'Core',
  mobility: 'Mobility',
  other: 'Other',
};

/**
 * First match wins. Mobility comes first ("calf stretch" is not Legs, "leg swings" are not swings),
 * then whole-body moves and cardio, which are Other, then core and legs before the general words
 * ("leg press" is not Push, "leg curl" is not Pull).
 */
const RULES: [Movement, RegExp][] = [
  ['mobility', /stretch|mobility|rotations?\b|open book|90\/90|rocking|\bcircles?\b|leg swings?|dorsiflexion|toe sit|breathing|wall slide|child'?s[- ]pose|cat[- ]cow/],
  ['other', /\bswings?\b|\bsnatch(es)?\b(?![- ]grip)|\bcleans?\b|get-?ups?\b|\bcarry\b|\bcarries\b|complex|thrusters?|burpees?|armou?r building|\brun\b|running|\bjog|\bwalk\b|cycling|\bbike\b|\browing\b|\brow machine|\bswim|sprint|\bruck/],
  ['core', /\bplanks?\b|dead bugs?|bird dogs?|\bab\b|\babs\b|l-sit|hollow|sit-?ups?\b|crunch|(leg|knee) raises?|russian twist|pallof|side bends?|wood ?chops?/],
  ['legs', /squats?\b|lunges?\b|deadlifts?\b|\brdls?\b|\bleg (press|extension|curl)|\bcalf\b|calves|hip thrusts?|glute|step-?ups?\b|hamstring|good mornings?|\btib\b|abductor|adductor|nordic|hyperextension|back extension|wall sit/],
  ['pull', /pull[- ]?ups?\b|chin[- ]?ups?\b|\brows?\b|pull-?downs?\b|\bcurls?\b|face pulls?|pull[- ]?aparts?|pullovers?|shrugs?\b|rear delt|reverse fl(y|ies|ye)|dead hang/],
  ['push', /press(es)?\b|push[- ]?ups?\b|press[- ]?ups?\b|\bdips?\b|triceps?|push-?downs?\b|skull ?crushers?|\bfl(y|ies|yes?)\b|(lateral|front) raises?|\bbench\b|handstand|pec deck/],
];

/** Best guess from the name. Always editable afterwards, on the exercise's edit screen. */
export function guessMovement(name: string): Movement {
  const text = name.toLowerCase();
  for (const [movement, pattern] of RULES) if (pattern.test(text)) return movement;
  return 'other';
}

/** The guess for a whole exercise: a complex is whole-body, and one kept under Mobility stays there. */
export const guessedMovementOf = (e: Pick<Exercise, 'name' | 'measure' | 'category' | 'equipment'>): Movement =>
  e.measure === 'rounds' ? 'other' : categoryOf(e) === 'mobility' ? 'mobility' : guessMovement(e.name);

/** The group an exercise sits in: the one chosen for it, else the guess. */
export const movementOf = (e: Pick<Exercise, 'name' | 'measure' | 'category' | 'equipment' | 'movement'>): Movement =>
  e.movement ?? guessedMovementOf(e);
