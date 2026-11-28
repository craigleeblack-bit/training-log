import { categoryOf, type ExerciseCategory } from './categories';

/** What a session is: the kind of exercise, shown as an icon on the week. */
export const ACTIVITIES = [
  { key: 'strength', label: 'Strength' },
  { key: 'kettlebell', label: 'Kettlebell' },
  { key: 'bodyweight', label: 'Bodyweight' },
  { key: 'core', label: 'Core' },
  { key: 'hiit', label: 'HIIT' },
  { key: 'run', label: 'Run' },
  { key: 'walk', label: 'Walk' },
  { key: 'hike', label: 'Hike' },
  { key: 'cycle', label: 'Cycle' },
  { key: 'swim', label: 'Swim' },
  { key: 'row', label: 'Row' },
  { key: 'yoga', label: 'Yoga' },
  { key: 'mobility', label: 'Stretch and mobility' },
  { key: 'climb', label: 'Climb' },
  { key: 'boxing', label: 'Boxing' },
  { key: 'racket', label: 'Racket sports' },
  { key: 'team', label: 'Team sports' },
  { key: 'dance', label: 'Dance' },
  { key: 'snow', label: 'Ski and snow' },
  { key: 'skate', label: 'Skate' },
  { key: 'golf', label: 'Golf' },
  { key: 'rest', label: 'Rest' },
  { key: 'other', label: 'Other' },
] as const;

export type ActivityKey = (typeof ACTIVITIES)[number]['key'];

/** Where a space is, shown as its icon. */
export const SPACE_ICONS = [
  { key: 'home', label: 'Home' },
  { key: 'gym', label: 'Gym' },
  { key: 'garage', label: 'Garage' },
  { key: 'studio', label: 'Studio' },
  { key: 'pool', label: 'Pool' },
  { key: 'outdoors', label: 'Outdoors' },
  { key: 'park', label: 'Park' },
  { key: 'track', label: 'Track' },
  { key: 'hills', label: 'Trail and hills' },
  { key: 'beach', label: 'Beach and sea' },
  { key: 'court', label: 'Court' },
  { key: 'travel', label: 'Travel' },
] as const;

export type SpaceIconKey = (typeof SPACE_ICONS)[number]['key'];

const ACTIVITY_KEYS = new Set<string>(ACTIVITIES.map((a) => a.key));
const SPACE_KEYS = new Set<string>(SPACE_ICONS.map((a) => a.key));

export const activityLabel = (key: ActivityKey): string => ACTIVITIES.find((a) => a.key === key)?.label ?? 'Other';

/** First match wins, so the specific sports come before the general words. */
const ACTIVITY_RULES: [ActivityKey, RegExp][] = [
  ['rest', /^rest\b|\brest day\b|recovery day/],
  ['swim', /\bswim|\bpool\b|\blengths\b/],
  ['run', /\brun\b|\bruns\b|running|\bjog|sprint|tempo|parkrun|\b\d+ ?k\b|race day/],
  ['walk', /\bwalk|\bruck/],
  ['cycle', /cycl|\bbike\b|\bride\b|\bspin\b/],
  ['hike', /\bhike|hiking|\btrek/],
  ['row', /rowing|\berg\b|row machine|concept ?2/],
  ['yoga', /yoga|pilates/],
  ['mobility', /mobility|stretch|flexib|prehab|rehab|warm-?up|cool-?down|physio/],
  ['climb', /climb|boulder/],
  ['boxing', /\bbox(ing)?\b|kickbox|martial|\bbjj\b|judo|karate|muay/],
  ['racket', /tennis|squash|badminton|padel|pickleball/],
  ['team', /football|soccer|rugby|basketball|netball|hockey|cricket|volleyball/],
  ['dance', /danc|zumba/],
  ['snow', /\bski|snowboard/],
  ['skate', /skat/],
  ['golf', /golf/],
  ['kettlebell', /kettlebell|\bkb\b|swings?\b|simple ?(&|and) ?sinister|armou?r building/],
  ['hiit', /hiit|tabata|emom|amrap|metcon|conditioning/],
  ['core', /\bcore\b|\babs?\b/],
  ['bodyweight', /bodyweight|calisthenics|circuit|push-?ups?|pull-?ups?/],
  ['strength', /strength|\blift|\bgym\b|weights?|squat|deadlift|bench|press|upper|lower|\bpush\b|\bpull\b|\blegs\b|full body|hypertrophy|club/],
  ['walk', /aerobic|endurance|zone ?2|cardio/],
];

/**
 * Best guess at what a session is from its names, tried in order: the routine, the session title,
 * the programme, the space. Always editable afterwards.
 */
export function guessActivity(...names: (string | undefined)[]): ActivityKey {
  for (const name of names) {
    const text = name?.toLowerCase();
    if (!text) continue;
    for (const [key, pattern] of ACTIVITY_RULES) if (pattern.test(text)) return key;
  }
  return 'strength';
}

const SPACE_RULES: [SpaceIconKey, RegExp][] = [
  ['pool', /pool|swim|aquatic|lido/],
  ['gym', /\bgym|fitness|leisure|crossfit|\bbox\b/],
  ['garage', /garage|shed|basement|cellar/],
  ['studio', /studio|yoga|pilates|dojo|mobility|mat\b/],
  ['park', /\bpark\b/],
  ['track', /\btrack\b|stadium/],
  ['hills', /trail|hill|mountain|\bfell/],
  ['beach', /beach|\bsea\b|coast|lake/],
  ['court', /court|tennis|squash|\bhall\b/],
  ['travel', /hotel|travel|away|holiday/],
  ['outdoors', /outdoor|outside|garden|road|street|\brun/],
  ['home', /home|house|\bflat\b|living|bedroom/],
];

/** Best guess at a space's icon from its name. */
export function guessSpaceIcon(name: string): SpaceIconKey {
  const text = name.toLowerCase();
  for (const [key, pattern] of SPACE_RULES) if (pattern.test(text)) return key;
  return 'home';
}

/** A stored activity, or undefined when it is missing or one this version does not know. */
export const knownActivity = (key?: string): ActivityKey | undefined =>
  key && ACTIVITY_KEYS.has(key) ? (key as ActivityKey) : undefined;

export const knownSpaceIcon = (key?: string): SpaceIconKey | undefined =>
  key && SPACE_KEYS.has(key) ? (key as SpaceIconKey) : undefined;

/** What a programme day is: its own choice, else its routine's, else a guess from the names. */
export function activityOf(
  slot: { title: string; activity?: string; rest?: boolean } | undefined,
  routine?: { name: string; activity?: string },
  context: { programme?: string; space?: string } = {},
): ActivityKey {
  if (slot?.rest) return 'rest';
  return (
    knownActivity(slot?.activity) ??
    knownActivity(routine?.activity) ??
    guessActivity(routine?.name, slot?.title, context.programme, context.space)
  );
}

/** A space's icon: its own choice, else a guess from its name. */
export const spaceIconOf = (space: { name: string; icon?: string }): SpaceIconKey =>
  knownSpaceIcon(space.icon) ?? guessSpaceIcon(space.name);

/* ── Exercise pictures ──────────────────────────────────────── */

/** The kind of movement an exercise is, shown as a small picture beside it. */
export const EXERCISE_PICTURES = [
  { key: 'squat', label: 'Squat' },
  { key: 'hinge', label: 'Hinge and deadlift' },
  { key: 'press', label: 'Press' },
  { key: 'row', label: 'Row' },
  { key: 'pullup', label: 'Pull-up' },
  { key: 'pushup', label: 'Push-up and dip' },
  { key: 'lunge', label: 'Lunge and step-up' },
  { key: 'carry', label: 'Carry' },
  { key: 'swing', label: 'Swing, clean and snatch' },
  { key: 'curl', label: 'Curl and arm work' },
  { key: 'plank', label: 'Plank and core' },
  { key: 'stretch', label: 'Stretch and mobility' },
  { key: 'run', label: 'Run and cardio' },
  { key: 'jump', label: 'Jump' },
  { key: 'general', label: 'General' },
] as const;

export type ExercisePictureKey = (typeof EXERCISE_PICTURES)[number]['key'];

const PICTURE_KEYS = new Set<string>(EXERCISE_PICTURES.map((a) => a.key));

/**
 * First match wins, so the specific movements come before the general words: "split squat"
 * is a lunge, "leg press" a squat, "farmer's walk" a carry and "jump squat" a jump.
 */
const PICTURE_RULES: [ExercisePictureKey, RegExp][] = [
  ['swing', /\bswings?\b|snatch|\bcleans?\b|high pull|\bmace\b|\bclubs?\b/],
  ['jump', /jump|\bhops?\b|bound|burpee|skipping|plyo|jacks?\b/],
  ['carry', /carry|carries|farmer|suitcase|\byoke\b|rack walk|waiter walk/],
  ['lunge', /lunge|split squat|step-?ups?|bulgarian|cossack|lateral squat/],
  ['squat', /squat|leg press|pistol|wall sit|thruster/],
  ['pullup', /pull-?ups?|chin-?ups?|pulldown|pull-?down|muscle-?up|\bhang\b|dead hang/],
  ['pushup', /push-?ups?|press-?ups?|\bdips?\b/],
  ['plank', /plank|dead ?bugs?|bird ?dogs?|hollow|crunch|sit-?ups?|ab wheel|rollout|l-sit|\bcore\b|pallof|\babs?\b|leg raise|knee raise|russian twist|side bend/],
  ['hinge', /deadlift|\brdl\b|good morning|hip thrust|bridge|hinge|hyperextension|back extension|rack pull/],
  ['row', /\brows?\b|rowing|face pull|pull-?apart|reverse fly|renegade/],
  ['curl', /curl|biceps?|triceps?|skull ?crusher|pushdown|kickback|wrist|forearm|shrug/],
  ['press', /press|jerk|overhead|\bohp\b|get-?up|lateral raise|front raise|\bfly\b|flyes|halo/],
  ['stretch', /stretch|mobility|yoga|\bpose\b|rotation|open book|90\/90|rocking|circles?\b|dorsiflexion|breath|foam roll|child'?s pose|cat[- ]cow|pigeon|wall slide|toe sit|hamstring shift/],
  ['run', /\brun\b|running|\bjog|sprint|treadmill|\bwalk|\bruck|\bhike|\bbike\b|cycl|\bswim|\berg\b|zone ?2|cardio|stairs?/],
];

/** When the name gives nothing away, the exercise's section is the next best clue. */
const PICTURE_BY_CATEGORY: Partial<Record<ExerciseCategory, ExercisePictureKey>> = {
  kettlebell: 'swing',
  club: 'swing',
  mobility: 'stretch',
  cardio: 'run',
};

/** Best guess at an exercise's picture from its name, then its section. Always editable afterwards. */
export function guessExercisePicture(name: string, category?: ExerciseCategory): ExercisePictureKey {
  const text = name.toLowerCase();
  for (const [key, pattern] of PICTURE_RULES) if (pattern.test(text)) return key;
  return (category && PICTURE_BY_CATEGORY[category]) ?? 'general';
}

/** A stored picture, or undefined when it is missing or one this version does not know. */
export const knownExercisePicture = (key?: string): ExercisePictureKey | undefined =>
  key && PICTURE_KEYS.has(key) ? (key as ExercisePictureKey) : undefined;

/** An exercise's picture: its own choice, else a guess from its name and section. */
export const pictureOf = (exercise: { name: string; picture?: string; category?: ExerciseCategory; equipment?: string }): ExercisePictureKey =>
  knownExercisePicture(exercise.picture) ?? guessExercisePicture(exercise.name, categoryOf(exercise));
