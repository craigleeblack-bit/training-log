import Dexie, { type Table } from 'dexie';
import dexieCloud from 'dexie-cloud-addon';
import { SYNC_URL } from '../sync';
import { guessCategory, type ExerciseCategory } from '../lib/categories';
import { guessActivity, guessSpaceIcon, type ActivityKey, type ExercisePictureKey, type SpaceIconKey } from '../lib/activities';
import type { EquipmentKey } from '../lib/equipment';
import type { Movement } from '../lib/movement';
import { DEFAULT_TIMERS, type TimerSpec } from '../lib/timer';

/** How an exercise is measured, which decides the inputs shown when logging a set. */
export type Measure = 'weight_reps' | 'reps' | 'time' | 'distance' | 'rounds';

export const MEASURE_LABEL: Record<Measure, string> = {
  weight_reps: 'Weight × reps',
  reps: 'Reps only',
  time: 'Time',
  distance: 'Distance',
  rounds: 'Rounds',
};

export interface Space {
  id: string;
  name: string;
  color: string;
  /** Where it is: home, gym, pool… */
  icon?: SpaceIconKey;
  /**
   * The kit it has. Undefined until it is set, and then nothing is filtered; an empty list
   * means bodyweight only.
   */
  equipment?: EquipmentKey[];
  order: number;
}

export interface Link {
  label: string;
  url: string;
}

/** One movement inside a complex: "Double clean × 2". */
export interface ComplexPart {
  name: string;
  /** Reps of this movement in one round of the complex. */
  reps: number;
  /** The library exercise these reps count towards, when there is one. */
  exerciseId?: string;
}

export interface Exercise {
  id: string;
  name: string;
  measure: Measure;
  /** Section of the exercise list: bodyweight, kettlebell, machine… */
  category?: ExerciseCategory;
  /**
   * Its group in the exercise picker (Push, Pull, Legs…), when chosen; otherwise it is guessed from
   * the name (`src/lib/movement.ts`). Optional and not indexed, so it needed no new database version.
   */
  movement?: Movement;
  /**
   * The small picture of the movement, when chosen; otherwise it is guessed from the name.
   * Optional and not indexed, so it needed no new database version.
   */
  picture?: ExercisePictureKey;
  equipment?: string;
  cues?: string;
  adjustments?: string;
  /** A technique video to watch. */
  video?: string;
  /**
   * A body weight exercise (pull-ups): the weight logged is what was added. When not chosen, it is
   * guessed from the name (`src/lib/bodyweight.ts`). Optional and not indexed: no new database version.
   */
  bodyweight?: boolean;
  /** Logged one side at a time by default. */
  unilateral?: boolean;
  /** The kit it needs, when chosen; otherwise it is guessed from the name and section. */
  needs?: EquipmentKey[];
  /** What one round is made of, for an exercise measured in rounds. */
  parts?: ComplexPart[];
  /**
   * The saved timer (`TimerPreset.id`) its timer button starts. It belongs to the exercise, so
   * it follows it into every routine. It may point at a timer since deleted; treat that as none.
   * Optional and not indexed, so it needed no new database version.
   */
  timerId?: string;
  links: Link[];
}

/**
 * How a timed exercise is done, all lengths in seconds: an EMOM (a round every `every` seconds),
 * an AMRAP (as many as possible in `seconds`) or intervals (work, rest, repeated). Plain sets and
 * ladders are not here: a ladder is `repsBySet` (or `rungs`, done straight through), and plain sets are neither (see `formatOf` in
 * `src/lib/method.ts`).
 */
export type ExerciseMethod =
  | { kind: 'emom'; every: number; rounds: number }
  | { kind: 'amrap'; seconds: number }
  | { kind: 'intervals'; work: number; rest: number; rounds: number };

export interface RoutineItem {
  id: string;
  exerciseId: string;
  sets?: number;
  /** Free text: "8–12", "5 each side", "20–30 m/side". */
  reps?: string;
  /** Free text: "60 kg", "2 × 16 kg", "BW". The first number seeds the weight field. */
  load?: string;
  /** Rest between sets, in seconds. */
  rest?: number;
  note?: string;
  /** A different target for each set, such as a 1-2-3-4-5 ladder. */
  repsBySet?: number[];
  /** Log left and right separately. */
  eachSide?: boolean;
  /** Items sharing a group are done as a superset or circuit: one set of each, then rest. */
  group?: string;
  /**
   * Done as an EMOM, AMRAP or intervals rather than sets. Optional and not indexed, so it needed
   * no new database version (house rule, 28 November 2026); older items simply lack it.
   */
  method?: ExerciseMethod;
  /**
   * The rungs of a ladder done straight through: all of them in one set, no rest until the end
   * (`docs/plans/continuous-ladder.md`). `sets` is then the times through, `rest` the rest after
   * each ladder, and `eachSide` means left and right on each rung, logged as one total per set.
   * A ladder with rest between rungs uses `repsBySet` instead. Optional and not indexed, so no new
   * database version (house rule, 28 November 2026); older items simply lack it.
   */
  rungs?: number[];
}

export type LogStyle = 'sets' | 'session';

export interface Routine {
  id: string;
  spaceId: string;
  name: string;
  logStyle: LogStyle;
  description?: string;
  /** What kind of exercise it is, shown as its icon on the week. */
  activity?: ActivityKey;
  /** The weekdays it repeats on, every week: 0 = Monday … 6 = Sunday. */
  days?: number[];
  items: RoutineItem[];
  order: number;
  /**
   * A single exercise put on the week by itself: a routine with one item, named after the
   * exercise, kept out of the routine lists. Optional and not indexed, so it needed no new
   * database version.
   */
  single?: boolean;
}

export interface ProgrammeSlot {
  week: number; // 1-based
  day: number; // 0 = first day of the programme week
  title: string;
  routineId?: string;
  prescription?: string;
  targetMinutes?: string;
  targetRpe?: string;
  rest?: boolean;
  /** This day's own activity, overriding the routine's. */
  activity?: ActivityKey;
}

export interface Programme {
  id: string;
  spaceId: string;
  name: string;
  /** ISO date (YYYY-MM-DD) of week 1, day 0. Only used when the programme is dated. */
  startDate: string;
  /**
   * Whether the programme is tied to calendar dates. Undefined counts as dated, as programmes were
   * before this existed. Undated, it is a sequence: day 0 is a Monday and you move on when a week is done.
   */
  dated?: boolean;
  weeks: number;
  slots: ProgrammeSlot[];
  active: boolean;
  notes?: string;
}

export type WorkoutStatus = 'in_progress' | 'done' | 'skipped';

export interface Workout {
  id: string;
  /** ISO date (YYYY-MM-DD) the session counts for. */
  date: string;
  startedAt: number;
  spaceId: string;
  routineId?: string;
  programmeId?: string;
  /** "week-day" of the programme slot this workout fulfils. */
  slotKey?: string;
  title: string;
  prescription?: string;
  /** The activity when the session was started, so History keeps it if the plan changes. */
  activity?: ActivityKey;
  /**
   * The weekday of the routine's schedule this session is for (0 = Monday). A routine that repeats
   * on several days needs it to know which day's card a session ticks.
   */
  scheduleDay?: number;
  status: WorkoutStatus;
  minutes?: number;
  rpe?: number;
  backResponse?: string;
  notes?: string;
  /** Routine item ids finished: ticked off in a session-style workout, or "Finish exercise" in a set-by-set one. */
  checked?: string[];
  /** Closed by the app after its day ended, rather than finished by hand. */
  autoClosed?: boolean;
  /** Snapshot of the routine at the time of starting, so later routine edits never rewrite history. */
  logStyle: LogStyle;
  items: RoutineItem[];
}

export interface SetEntry {
  id: string;
  workoutId: string;
  exerciseId: string;
  itemId?: string;
  date: string;
  setNo: number;
  reps?: number;
  weight?: number;
  seconds?: number;
  metres?: number;
  note?: string;
  /** How many implements the weight is per: 2 for a pair of 16 kg kettlebells. */
  count?: number;
  /**
   * For a body weight exercise: the body weight in Settings when the set was logged, so changing
   * the setting later does not rewrite it. `weight` is then what was added (below 0 for a band).
   */
  bodyWeight?: number;
  /** Which side, for a set logged left and right separately. */
  side?: Side;
  /** When it was logged (ms). Older sets do not have it. */
  at?: number;
}

export type Side = 'L' | 'R';

/** A saved timer on the Timer screen. */
export interface TimerPreset {
  id: string;
  name: string;
  spec: TimerSpec;
  order: number;
}

/** A gym card or code to show at a turnstile or machine. */
export interface Pass {
  id: string;
  name: string;
  kind: 'image' | 'code';
  /** Picture of the pass, as a data URL. */
  image?: string;
  /** Barcode format of a scanned code: "qr_code", "code_128"… */
  format?: string;
  /** What a scanned code says. */
  text?: string;
  note?: string;
  order: number;
}

export type Activity = 'run' | 'walk' | 'ride' | 'other';

/** One GPS fix: time (ms), latitude, longitude, and altitude in metres when known. */
export type TrackPoint = [t: number, lat: number, lon: number, alt?: number];

/** A recorded route. A pause starts a new segment, so the line never jumps across a gap. */
export interface Track {
  id: string;
  workoutId: string;
  date: string;
  activity: Activity;
  startedAt: number;
  endedAt?: number;
  segments: TrackPoint[][];
  /** Distance covered, in metres. */
  metres: number;
  /** Time spent moving, in seconds. */
  seconds: number;
  source: 'gps' | 'gpx';
  /**
   * Imported from a file without trustworthy times: the points carry a plain counter, and the
   * route has no time, pace, splits or bests. Optional and not indexed, so no new version.
   */
  untimed?: boolean;
  /** Average and highest heart rate, in beats a minute: typed in for now, from a device one day. */
  avgHr?: number;
  maxHr?: number;
}

export type NoteKind = 'note' | 'book';

export interface Note {
  id: string;
  kind: NoteKind;
  title: string;
  /** Author for books. */
  author?: string;
  body: string;
  order: number;
}

export interface Setting {
  key: string;
  value: unknown;
}

export class AppDB extends Dexie {
  spaces!: Table<Space, string>;
  exercises!: Table<Exercise, string>;
  routines!: Table<Routine, string>;
  programmes!: Table<Programme, string>;
  workouts!: Table<Workout, string>;
  sets!: Table<SetEntry, string>;
  notes!: Table<Note, string>;
  settings!: Table<Setting, string>;
  timers!: Table<TimerPreset, string>;
  passes!: Table<Pass, string>;
  tracks!: Table<Track, string>;

  /** `sync` connects this database to Dexie Cloud. Only the app's own database does; tests never do. */
  constructor(name = 'training-log', sync?: string) {
    super(name, sync ? { addons: [dexieCloud] } : {});
    if (sync) {
      this.cloud.configure({
        databaseUrl: sync,
        // The app works exactly as before until you choose to sign in.
        requireAuth: false,
        // Keep using the database already on this device, so signing in uploads what is there.
        nameSuffix: false,
        // The app's own service worker only caches files; syncing happens while the app is open.
        tryUseServiceWorker: false,
      });
    }
    this.version(1).stores({
      spaces: 'id, order',
      exercises: 'id, name',
      routines: 'id, spaceId, order',
      programmes: 'id, spaceId',
      workouts: 'id, date, spaceId, routineId, programmeId, status',
      sets: 'id, workoutId, exerciseId, date',
      notes: 'id, kind, order',
      settings: 'key',
    });
    this.version(2)
      .stores({
        exercises: 'id, name, category',
        timers: 'id, order',
        passes: 'id, order',
        tracks: 'id, workoutId, date',
      })
      .upgrade(async (tx) => {
        await tx
          .table<Exercise>('exercises')
          .toCollection()
          .modify((e) => {
            e.category ??= guessCategory(e.name, e.equipment);
          });
        await tx.table<TimerPreset>('timers').bulkPut(DEFAULT_TIMERS);
      });
    // Spaces get an icon and routines an activity, guessed from their names.
    this.version(3)
      .stores({})
      .upgrade(async (tx) => {
        const spaces = await tx.table<Space>('spaces').toArray();
        const spaceName = new Map(spaces.map((s) => [s.id, s.name]));
        await tx
          .table<Space>('spaces')
          .toCollection()
          .modify((s) => {
            s.icon ??= guessSpaceIcon(s.name);
          });
        await tx
          .table<Routine>('routines')
          .toCollection()
          .modify((r) => {
            r.activity ??= guessActivity(r.name, spaceName.get(r.spaceId));
          });
      });
    // A brand-new database skips upgrades, so it gets the starter timers here.
    this.on('populate', (tx) => {
      void tx.table<TimerPreset>('timers').bulkAdd(DEFAULT_TIMERS);
    });
  }
}

export const db = new AppDB('training-log', SYNC_URL);

export const TABLES = [
  'spaces',
  'exercises',
  'routines',
  'programmes',
  'workouts',
  'sets',
  'notes',
  'settings',
  'timers',
  'passes',
  'tracks',
] as const;
export type TableName = (typeof TABLES)[number];

export const uid = (): string =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2) + Date.now().toString(36);

// The colours a space can be: cobalt, teal, violet, amber, rose, slate.
// Pale tints for backgrounds are mixed in the stylesheet (color-mix), not stored.
// Spaces saved with the first palette are shown with these through
// displayColour() in src/lib/colours.ts; their stored value is left alone.
export const SPACE_COLORS = ['#3456d1', '#0e8576', '#7a4cc2', '#b4740a', '#c2366b', '#5b6676'];
