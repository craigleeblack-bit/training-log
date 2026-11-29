import Dexie, { type Table } from 'dexie';
import { TABLES, type AppDB, type Exercise, type Routine, type Space, type TableName } from './schema';
import { guessCategory } from '../lib/categories';
import { guessActivity, guessSpaceIcon } from '../lib/activities';

export const BACKUP_APP = 'training-log';
/** 2 added timers, passes and tracks. Older files simply lack them. */
export const BACKUP_VERSION = 2;

export interface Backup {
  app: typeof BACKUP_APP;
  version: number;
  exportedAt: string;
  data: Record<TableName, unknown[]>;
}

export async function exportBackup(db: AppDB): Promise<Backup> {
  const data = {} as Record<TableName, unknown[]>;
  for (const t of TABLES) data[t] = await db.table(t).toArray();
  return { app: BACKUP_APP, version: BACKUP_VERSION, exportedAt: new Date().toISOString(), data };
}

/** What each section is called on screen. */
export const SECTION_NAMES: Record<TableName, string> = {
  spaces: 'spaces',
  exercises: 'exercises',
  routines: 'routines',
  programmes: 'programmes',
  workouts: 'sessions',
  sets: 'sets',
  notes: 'notes',
  settings: 'settings',
  timers: 'timers',
  passes: 'passes',
  tracks: 'routes',
};

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const isText = (v: unknown): v is string => typeof v === 'string' && v.length > 0;

/** Whether one row of a section has what the app needs to read it. */
function rowIsSound(t: TableName, row: unknown): boolean {
  if (!isObject(row)) return false;
  if (t === 'settings') return isText(row.key);
  if (!isText(row.id)) return false;
  if (t === 'workouts') return isText(row.date) && isText(row.status) && isText(row.spaceId);
  if (t === 'sets') return isText(row.workoutId) && isText(row.exerciseId);
  if (t === 'tracks') return isText(row.workoutId) && Array.isArray(row.segments);
  return true;
}

/** Check a parsed file is a backup this app can read, row by row. Throws a plain message if not. */
export function validateBackup(raw: unknown): Backup {
  if (!raw || typeof raw !== 'object') throw new Error('That file is not a backup.');
  const b = raw as Partial<Backup>;
  if (b.app !== BACKUP_APP) throw new Error('That file is not a Training Log backup.');
  if (typeof b.version !== 'number' || b.version > BACKUP_VERSION) {
    throw new Error('That backup was made by a newer version of the app.');
  }
  if (!b.data || typeof b.data !== 'object') throw new Error('The backup has no data in it.');
  for (const t of TABLES) {
    const rows = (b.data as Record<string, unknown>)[t];
    if (rows === undefined) continue;
    if (!Array.isArray(rows) || !rows.every((r) => rowIsSound(t, r))) {
      throw new Error(`The backup's ${SECTION_NAMES[t]} are damaged.`);
    }
  }
  return b as Backup;
}

export type ImportMode = 'replace' | 'merge';

/** What a restore will do to each section. */
export interface RestorePlan {
  /** Emptied, then filled from the file. */
  replace: TableName[];
  /** Rows from the file added, or written over rows with the same id. */
  merge: TableName[];
  /** Left exactly as they are. */
  keep: TableName[];
  /** How many rows are written to each section that is written. */
  counts: Partial<Record<TableName, number>>;
  /** The rows to write, for each section that is written. */
  rows: Partial<Record<TableName, unknown[]>>;
}

/**
 * Work out what a restore will do, before anything is written.
 *
 * replace: a section in the file is replaced, and one not in the file is kept (so an old backup
 * from before timers existed leaves your timers alone). Sets and routes belong to sessions, so
 * they are replaced whenever sessions are, even when the file has none of them.
 * merge: each section in the file is added in by id; the rest is kept.
 *
 * A file whose sets point at sessions that will not exist afterwards is refused. Routes cut off
 * from their session (an old bug left some behind) are left out quietly, as the cleanup does.
 */
export function restorePlan(backup: Backup, mode: ImportMode, current: { workoutIds: Iterable<string> }): RestorePlan {
  const inFile = (t: TableName) => backup.data[t] !== undefined;
  const sessionsReplaced = mode === 'replace' && inFile('workouts');
  const written = TABLES.filter((t) => inFile(t) || (sessionsReplaced && (t === 'sets' || t === 'tracks')));

  // The sessions there will be once the restore is done.
  const sessions = new Set(((backup.data.workouts ?? []) as { id: string }[]).map((w) => w.id));
  if (!sessionsReplaced) for (const id of current.workoutIds) sessions.add(id);

  const rows: RestorePlan['rows'] = {};
  for (const t of written) rows[t] = backup.data[t] ?? [];
  if (((rows.sets ?? []) as { workoutId: string }[]).some((s) => !sessions.has(s.workoutId))) {
    throw new Error("The backup's sets are damaged.");
  }
  if (rows.tracks) rows.tracks = (rows.tracks as { workoutId: string }[]).filter((r) => sessions.has(r.workoutId));

  const counts: RestorePlan['counts'] = {};
  for (const t of written) counts[t] = rows[t]?.length ?? 0;
  return {
    replace: mode === 'replace' ? written : [],
    merge: mode === 'merge' ? written : [],
    keep: TABLES.filter((t) => !written.includes(t)),
    counts,
    rows,
  };
}

/**
 * The plan in short lines for the confirm sheet, such as "Replaces: sessions (12), routes (3)."
 * Given how many rows each section holds now, a section that is empty both here and in the file
 * is left out, to keep the lines short.
 */
export function describePlan(plan: RestorePlan, here: Partial<Record<TableName, number>> = {}): string {
  const counted = (ts: TableName[]) =>
    ts
      .filter((t) => plan.counts[t] || here[t] !== 0)
      .map((t) => `${SECTION_NAMES[t]} (${plan.counts[t] ?? 0})`)
      .join(', ');
  return [
    plan.replace.length ? `Replaces: ${counted(plan.replace)}.` : '',
    plan.merge.length ? `Adds or updates: ${counted(plan.merge)}.` : '',
    plan.keep.length ? `Keeps: ${plan.keep.map((t) => SECTION_NAMES[t]).join(', ')}.` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

/* ── Restore point ────────────────────────────────────────────
 * A copy of everything as it was just before the last restore, so a bad restore can be undone.
 * It lives in its own small database on this device: it never syncs, and the main database's
 * shape (schema.ts) does not change. One row; a new restore writes over it.
 */

interface RestorePoint {
  id: 'last';
  savedAt: string;
  backup: Backup;
}

class RestorePointDB extends Dexie {
  points!: Table<RestorePoint, string>;
  constructor() {
    super('training-log-restore-point');
    this.version(1).stores({ points: 'id' });
  }
}

export const restorePointDb = new RestorePointDB();

/** When the restore point was saved, or undefined when there is none. */
export async function restorePointSavedAt(): Promise<string | undefined> {
  return (await restorePointDb.points.get('last'))?.savedAt;
}

/** Write a plan into the database, then fill in what older files lack. */
async function applyPlan(db: AppDB, plan: RestorePlan): Promise<void> {
  await db.transaction('rw', TABLES.map((t) => db.table(t)), async () => {
    for (const t of plan.replace) await db.table(t).clear();
    for (const t of [...plan.replace, ...plan.merge]) {
      const rows = plan.rows[t] ?? [];
      if (rows.length) await db.table(t).bulkPut(rows);
    }
    // Older files have no sections for the exercise list.
    await db.exercises
      .filter((e) => !e.category)
      .modify((e: Exercise) => {
        e.category = guessCategory(e.name, e.equipment);
      });
    // …nor icons for spaces or activities for routines.
    await db.spaces
      .filter((s) => !s.icon)
      .modify((s: Space) => {
        s.icon = guessSpaceIcon(s.name);
      });
    const spaceName = new Map((await db.spaces.toArray()).map((s) => [s.id, s.name]));
    await db.routines
      .filter((r) => !r.activity)
      .modify((r: Routine) => {
        r.activity = guessActivity(r.name, spaceName.get(r.spaceId));
      });
  });
}

/**
 * Restore a backup (see `restorePlan` for what each mode does). The whole file is checked first,
 * so a damaged one writes nothing. Then a copy of what is there now is saved as the restore point,
 * for `undoRestore`. Gives back the number of rows written.
 */
export async function importBackup(db: AppDB, raw: unknown, mode: ImportMode = 'replace'): Promise<number> {
  const backup = validateBackup(raw);
  const plan = restorePlan(backup, mode, { workoutIds: await db.workouts.toCollection().primaryKeys() });
  await restorePointDb.points.put({ id: 'last', savedAt: new Date().toISOString(), backup: await exportBackup(db) });
  await applyPlan(db, plan);
  return Object.values(plan.counts).reduce((n, c) => n + (c ?? 0), 0);
}

/** Put everything back as it was before the last restore, then forget the restore point. */
export async function undoRestore(db: AppDB): Promise<boolean> {
  const point = await restorePointDb.points.get('last');
  if (!point) return false;
  const saved = point.backup.data;
  await db.transaction('rw', TABLES.map((t) => db.table(t)), async () => {
    for (const t of TABLES) {
      await db.table(t).clear();
      const rows = saved[t] ?? [];
      if (rows.length) await db.table(t).bulkPut(rows);
    }
  });
  await restorePointDb.points.delete('last');
  return true;
}

export function backupFilename(date: string): string {
  return `training-log-backup-${date}.json`;
}
