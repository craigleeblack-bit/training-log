import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, MEASURE_LABEL, uid, type Exercise, type ExerciseMethod, type Measure, type Routine, type RoutineItem } from '../db/schema';
import { recentExercises } from '../db/queries';
import { CATEGORY_LABEL, categoryOf, guessCategory } from '../lib/categories';
import { MOVEMENTS, MOVEMENT_LABEL, movementOf, type Movement } from '../lib/movement';
import { linkAbove, normaliseGroups, updateRoutine } from '../lib/logging';
import { routineCopy } from '../lib/planning';
import { kitList, missingIn } from '../lib/equipment';
import { Chips, Field, Icon, IconPicker, Note, Page, SectionTitle, Sheet, useFeedback } from '../ui';
import { activityLabel, guessActivity, knownActivity, pictureOf } from '../lib/activities';
import { ACTIVITY_OPTIONS, ActivityIcon, ExercisePicture } from '../icons';
import RoutineTable from './RoutineTable';
import { makeFullRoutine } from '../actions';
import { displayColour } from '../lib/colours';
import { formatOf, isTimed, itemLine, ladderFits } from '../lib/method';
import { FormatFields } from './FormatSheet';

const WEEKDAY_SHORT = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const WEEKDAY_LONG = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

/** What a dragged exercise carries, so the routine table can tell it from a dragged row. */
export const EXERCISE_DRAG = 'application/x-exercise-id';

/** How many exercises the picker's Recent chip lists. */
const RECENT = 10;

/**
 * The exercise list with search, Recent and movement groups, and the space's kit filter. Used in the phone's
 * picker sheet and, on a wide window, as the library column beside a routine.
 */
export function ExerciseBrowser({
  onPick,
  spaceId,
  autoFocus,
  panel,
}: {
  onPick: (e: Exercise) => void;
  /** The space it is for: exercises needing kit it does not have are held back. */
  spaceId?: string;
  autoFocus?: boolean;
  /** As a library column: rows can be dragged into the routine, and link to their details. */
  panel?: boolean;
}) {
  const exercises = useLiveQuery(() => db.exercises.orderBy('name').toArray(), []) ?? [];
  const recent = useLiveQuery(() => recentExercises(db, RECENT), []);
  const space = useLiveQuery(() => (spaceId ? db.spaces.get(spaceId) : undefined), [spaceId]);
  const [q, setQ] = useState('');
  const [measure, setMeasure] = useState<Measure>('weight_reps');
  const [chosen, setChosen] = useState<'recent' | Movement>();
  const [showAll, setShowAll] = useState(false);
  const needle = q.trim().toLowerCase();
  const filtering = !!space?.equipment;
  const possible = (e: Exercise) => !missingIn(e, space).length;
  const usable = filtering && !showAll ? exercises.filter(possible) : exercises;
  // Recent, then each group with anything in it. It opens on the first: Recent once something is logged.
  const groups = [
    ...(recent?.some((e) => usable.some((u) => u.id === e.id)) ? (['recent'] as const) : []),
    ...MOVEMENTS.filter((m) => usable.some((e) => movementOf(e) === m)),
  ];
  const group = chosen && groups.includes(chosen) ? chosen : groups[0];
  // Typing searches everything; otherwise the group narrows the list.
  const found = (list: Exercise[]) => {
    if (needle) return list.filter((e) => e.name.toLowerCase().includes(needle));
    if (!recent) return []; // Still loading: no flash of another group.
    if (group === 'recent') return recent.flatMap((r) => list.find((e) => e.id === r.id) ?? []);
    return list.filter((e) => movementOf(e) === group);
  };
  const matches = found(usable);
  const heldBack = filtering && !showAll ? found(exercises).length - matches.length : 0;
  const exact = exercises.some((e) => e.name.toLowerCase() === needle);

  const create = async () => {
    const name = q.trim();
    const e: Exercise = { id: uid(), name, measure, category: guessCategory(name), links: [] };
    await db.exercises.add(e);
    onPick(e);
    setQ('');
  };

  return (
    <>
      <input
        className="input"
        autoFocus={autoFocus}
        placeholder="Search or type a new name"
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />
      {!needle && recent && groups.length > 1 && (
        <Chips
          className="scroll"
          options={groups}
          value={group}
          onChange={(g) => g && setChosen(g)}
          label={(g) => (g === 'recent' ? 'Recent' : MOVEMENT_LABEL[g])}
        />
      )}
      {needle && !exact && (
        <div className="card stack">
          <span className="sub">Create “{q.trim()}”, measured by:</span>
          <Chips
            options={Object.keys(MEASURE_LABEL) as Measure[]}
            value={measure}
            onChange={(v) => v && setMeasure(v)}
            label={(m) => MEASURE_LABEL[m]}
          />
          <button className="btn primary" onClick={create}>
            Create and add
          </button>
        </div>
      )}
      {filtering && space && (
        <button type="button" className="kit-filter" onClick={() => setShowAll((v) => !v)}>
          {showAll
            ? `Showing all. Show only ${space.name} kit`
            : `Only what ${space.name} has kit for${heldBack ? `. Show ${heldBack} more` : ''}`}
        </button>
      )}
      <div className="card flush">
        {matches.map((e) => {
          const missing = missingIn(e, space);
          const text = (
            <div className="grow">
              <div className="title">{e.name}</div>
              <div className="sub">
                {missing.length
                  ? `Needs ${kitList(missing).toLowerCase()}`
                  : [CATEGORY_LABEL[categoryOf(e)], MEASURE_LABEL[e.measure]].join(' · ')}
              </div>
            </div>
          );
          return panel ? (
            <div
              key={e.id}
              className={`row tools lib-row${missing.length ? ' unavailable' : ''}`}
              draggable
              title="Drag into the routine, or + to add it at the end"
              onDragStart={(ev) => {
                ev.dataTransfer.setData(EXERCISE_DRAG, e.id);
                ev.dataTransfer.effectAllowed = 'copy';
              }}
            >
              <Link to={`/exercise/${e.id}`} className="grow" draggable={false}>
                {text}
              </Link>
              <button className="icon-btn sm" aria-label={`Add ${e.name} to the routine`} onClick={() => onPick(e)}>
                {Icon.plus}
              </button>
            </div>
          ) : (
            <button key={e.id} className={`row${missing.length ? ' unavailable' : ''}`} onClick={() => onPick(e)}>
              {text}
            </button>
          );
        })}
        {!matches.length && !!heldBack && <div className="empty">{`No matches with the kit in ${space?.name}.`}</div>}
      </div>
    </>
  );
}

/** Pick an existing exercise or create one on the spot. */
export function ExercisePicker({
  onPick,
  onClose,
  title = 'Add exercise',
  spaceId,
}: {
  onPick: (e: Exercise) => void;
  onClose: () => void;
  title?: string;
  /** The space it is for: exercises needing kit it does not have are held back. */
  spaceId?: string;
}) {
  return (
    <Sheet title={title} onClose={onClose}>
      <ExerciseBrowser onPick={onPick} spaceId={spaceId} autoFocus />
    </Sheet>
  );
}

/**
 * One exercise of the routine, in a sheet: its format (the same fields as the exercise screen's
 * format sheet), reps, load, superset and note. Nothing is saved until Save, so the fields work on
 * a copy (`draft`) and a field left alone stays exactly as it was.
 */
function ItemForm({
  item,
  name,
  measure,
  onSave,
  onDelete,
  onClose,
  above,
  aboveMethod,
  isLinked,
}: {
  item: RoutineItem;
  name: string;
  /** How the exercise is measured: ladders are offered only for reps. */
  measure: Measure;
  /** Already a superset with the exercise above. */
  isLinked: boolean;
  onSave: (i: RoutineItem, linkAbove: boolean) => void;
  onDelete: () => void;
  onClose: () => void;
  /** The exercise above this one, to pair with as a superset. Undefined for the first. */
  above?: string;
  /** The EMOM, AMRAP or Intervals the exercise above is done as: no superset with it either. */
  aboveMethod?: ExerciseMethod;
}) {
  const [draft, setDraft] = useState(item);
  const [linked, setLinked] = useState(isLinked);
  const format = formatOf(draft);
  const timed = isTimed(format);
  // A clock and a superset's turn-taking clash: no EMOM, AMRAP or Intervals in one, and no
  // superset for an exercise done as one.
  const inGroup = linked || (!!item.group && !isLinked);
  const sets = Math.max(1, draft.sets ?? 1);
  // What stops a superset with the exercise above: this one's clock, or that one's.
  const clock = draft.method ?? aboveMethod;
  const clockName = clock && (clock.kind === 'emom' ? 'an EMOM' : clock.kind === 'amrap' ? 'an AMRAP' : 'Intervals');
  /** Text fields: empty means not set, so an untouched field saves as it was. */
  const text = (key: 'reps' | 'load' | 'note') => (value: string) => setDraft((d) => ({ ...d, [key]: value || undefined }));
  return (
    <Sheet title={name} onClose={onClose}>
      <FormatFields
        item={draft}
        measure={measure}
        sets={sets}
        rest={draft.rest}
        sidesFixed={false}
        timedOffered={!inGroup}
        typedLadder={ladderFits(measure)}
        onSwitch={async () => true}
        onItem={(change) => setDraft(change)}
        onAddSet={() => setDraft((d) => ({ ...d, sets: Math.max(1, d.sets ?? 1) + 1 }))}
        onRemoveSet={() => setDraft((d) => ({ ...d, sets: Math.max(1, Math.max(1, d.sets ?? 1) - 1) }))}
        onRest={(by) => setDraft((d) => ({ ...d, rest: Math.max(0, (d.rest ?? 0) + by) || undefined }))}
      />
      <div className="grid-2">
        {/* A ladder's rungs are its reps, and an AMRAP's total is counted, so neither asks. */}
        {format !== 'ladder' && format !== 'amrap' && (
          <Field label={timed ? 'Reps each round' : 'Reps / amount'}>
            <input value={draft.reps ?? ''} placeholder="8–12" onChange={(e) => text('reps')(e.target.value)} />
          </Field>
        )}
        <Field label="Load">
          <input value={draft.load ?? ''} placeholder="60 kg, 2 × 16 kg, BW" onChange={(e) => text('load')(e.target.value)} />
        </Field>
      </div>
      {above && (
        <label className="inline format-sides">
          <input type="checkbox" checked={linked} disabled={!!clock && !linked} onChange={(e) => setLinked(e.target.checked)} />
          <span>
            Superset with {above}: one set of each, then rest
            {clockName && !linked && <small>Not with {clockName}</small>}
          </span>
        </label>
      )}
      <Field label="Note for this routine">
        <textarea value={draft.note ?? ''} placeholder="Cue or reminder" onChange={(e) => text('note')(e.target.value)} />
      </Field>
      <div className="grid-2">
        <button className="btn danger" onClick={onDelete}>
          Remove
        </button>
        <button
          className="btn primary"
          onClick={() =>
            onSave(
              {
                ...draft,
                reps: draft.reps?.trim() || undefined,
                load: draft.load?.trim() || undefined,
                note: draft.note?.trim() || undefined,
              },
              linked,
            )
          }
        >
          Save
        </button>
      </div>
    </Sheet>
  );
}

export default function RoutineEdit({
  embedded,
  onAddExercises,
}: {
  /** In the wide Plan workspace: no page header, settings in a grid, exercises as a table. */
  embedded?: boolean;
  /** Opens the exercise library, when it is not already showing beside the editor. */
  onAddExercises?: () => void;
} = {}) {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const { confirm } = useFeedback();
  const routine = useLiveQuery(() => db.routines.get(id), [id]);
  const exercises = useLiveQuery(() => db.exercises.toArray(), []) ?? [];
  const spaces = useLiveQuery(() => db.spaces.orderBy('order').toArray(), []) ?? [];
  const [picking, setPicking] = useState(false);
  const [editing, setEditing] = useState<string>();
  const [menu, setMenu] = useState(false);
  const [ordering, setOrdering] = useState(false);
  const [choosingIcon, setChoosingIcon] = useState(false);

  // A duplicate opens in this same screen: its fields must start from the copy, not the original.
  if (routine === undefined || routine?.id !== id) return null;
  if (!routine) {
    return (
      <Page title="Routine" back>
        <div className="empty">This routine no longer exists.</div>
      </Page>
    );
  }

  const nameOf = (exerciseId: string) => exercises.find((e) => e.id === exerciseId)?.name ?? 'Unknown exercise';
  const space = spaces.find((s) => s.id === routine.spaceId);
  /** Kit an item's exercise needs that this routine's space does not have. */
  const missingFor = (exerciseId: string) => {
    const e = exercises.find((x) => x.id === exerciseId);
    return e ? missingIn(e, space) : [];
  };
  const impossible = routine.items.filter((i) => missingFor(i.exerciseId).length).length;
  // Through updateRoutine, so a session of this routine already open follows the edit.
  const patch = (changes: Partial<Routine>) => updateRoutine(id, changes);
  const setItems = (items: RoutineItem[]) => patch({ items: normaliseGroups(items) });

  const move = (index: number, by: number) => {
    const items = [...routine.items];
    const j = index + by;
    if (j < 0 || j >= items.length) return;
    [items[index], items[j]] = [items[j], items[index]];
    void setItems(items);
  };

  const remove = async () => {
    const ok = await confirm({
      title: `Delete ${routine.name}?`,
      body: 'Sessions already logged with it are kept.',
      action: 'Delete routine',
      danger: true,
    });
    if (ok) {
      await db.routines.delete(id);
      if (embedded) nav('/plan', { replace: true });
      else nav(-1);
    }
  };

  const duplicate = async () => {
    const copy = routineCopy(routine, (await db.routines.where('spaceId').equals(routine.spaceId).count()) + 1);
    await db.routines.add(copy);
    nav(`/routine/${copy.id}`, { replace: true });
  };

  const currentIndex = routine.items.findIndex((i) => i.id === editing);
  const current = routine.items[currentIndex];

  // The space as a row of chips, the chosen one filled in its own colour.
  const spaceField = (
    <div className="field">
      <span>Space</span>
      <div className="re-spaces" role="group" aria-label="Space">
        {spaces.map((s) => {
          const on = s.id === routine.spaceId;
          return (
            <button
              key={s.id}
              type="button"
              className={`re-space${on ? ' on' : ''}`}
              aria-pressed={on}
              style={{ ['--space' as string]: displayColour(s.color) }}
              onClick={() => !on && patch({ spaceId: s.id })}
            >
              {s.name}
            </button>
          );
        })}
      </div>
    </div>
  );
  // A warning note (design review step 4), not a line of coloured text.
  const kitWarning = impossible > 0 && (
    <Note warn icon={Icon.info}>
      {impossible} exercise{impossible === 1 ? ' needs' : 's need'} kit {space?.name} does not have. They are marked below.
    </Note>
  );
  // The routine's icon: the one picked, or a guess from its name.
  const activity = knownActivity(routine.activity) ?? guessActivity(routine.name, space?.name);
  const activityField = (
    <div style={{ ['--space' as string]: displayColour(space?.color), display: 'contents' }}>
      <IconPicker label="Activity" options={ACTIVITY_OPTIONS} value={activity} onChange={(k) => patch({ activity: k })} />
    </div>
  );
  // Seven round day buttons; the days it repeats on are filled ink.
  const daysField = (
    <div className="field">
      <span>Repeats on</span>
      <div className="re-days" role="group" aria-label="Repeats on">
        {WEEKDAY_SHORT.map((label, d) => {
          const on = !!routine.days?.includes(d);
          return (
            <button
              key={d}
              type="button"
              className={`re-day${on ? ' on' : ''}`}
              aria-pressed={on}
              aria-label={WEEKDAY_LONG[d]}
              onClick={() => {
                const next = on ? (routine.days ?? []).filter((x) => x !== d) : [...(routine.days ?? []), d].sort((a, b) => a - b);
                void patch({ days: next.length ? next : undefined });
              }}
            >
              {label}
            </button>
          );
        })}
      </div>
    </div>
  );
  // Logging style as a two-part switch: Sets (set by set) or Whole session (tick-off).
  const styleField = (
    <div className="re-style">
      <span>Logging</span>
      <div className="seg" role="group" aria-label="Logging style">
        {(['sets', 'session'] as const).map((v) => (
          <button
            key={v}
            type="button"
            className={routine.logStyle === v ? 'on' : undefined}
            aria-pressed={routine.logStyle === v}
            onClick={() => routine.logStyle !== v && patch({ logStyle: v })}
          >
            {v === 'sets' ? 'Sets' : 'Whole session'}
          </button>
        ))}
      </div>
    </div>
  );
  const descField = (
    <Field label="Description / prescription">
      <textarea
        defaultValue={routine.description ?? ''}
        onBlur={(e) => patch({ description: e.target.value.trim() || undefined })}
      />
    </Field>
  );

  if (embedded) {
    return (
      <section className="ws-col ws-editor" style={{ ['--space' as string]: displayColour(space?.color) }}>
        <div className="ws-head">
          <input
            className="ws-title"
            aria-label="Routine name"
            defaultValue={routine.name}
            onBlur={(e) => e.target.value.trim() && patch({ name: e.target.value.trim() })}
            onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
          />
          {onAddExercises && (
            <button className="btn small primary" onClick={onAddExercises}>
              {Icon.plus}
              Add exercises
            </button>
          )}
          {routine.single && (
            <button className="btn small ghost" onClick={() => void makeFullRoutine(routine.id)}>
              Make it a full routine
            </button>
          )}
          <button className="btn small ghost" onClick={duplicate}>
            Duplicate
          </button>
          <button className="btn small ghost danger" onClick={remove}>
            Delete
          </button>
        </div>
        <div className="ws-settings">
          {spaceField}
          {activityField}
          {daysField}
          {styleField}
          <div className="span-2">{descField}</div>
        </div>
        {kitWarning}
        <SectionTitle>Exercises</SectionTitle>
        <RoutineTable routine={routine} exercises={exercises} space={space} />
      </section>
    );
  }

  // The phone: back and ⋯ at the top, the icon beside a large name, one card of settings,
  // then the exercises with a dashed "+" under them.
  return (
    <div style={{ ['--space' as string]: displayColour(space?.color) }}>
      <header className="header re-head">
        <button className="icon-btn" aria-label="Back" onClick={() => nav(-1)}>
          {Icon.back}
        </button>
        <button className="icon-btn" aria-label="More: reorder, duplicate, delete" onClick={() => setMenu(true)}>
          {Icon.more}
        </button>
      </header>
      <main className="content">
        <div className="re-title">
          <button type="button" className="re-ico" aria-label={`Icon: ${activityLabel(activity)}. Change`} onClick={() => setChoosingIcon(true)}>
            {ActivityIcon[activity]}
          </button>
          <input
            className="re-name"
            aria-label="Routine name"
            defaultValue={routine.name}
            onBlur={(e) => e.target.value.trim() && patch({ name: e.target.value.trim() })}
            onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
          />
        </div>

        <div className="card re-settings">
          {spaceField}
          {daysField}
          {styleField}
        </div>
        {kitWarning}

        <div className="card flush re-list" aria-label="Exercises">
          {routine.items.map((item, i) => {
            const missing = missingFor(item.exerciseId);
            const ex = exercises.find((e) => e.id === item.exerciseId);
            const meta = missing.length
              ? `Needs ${kitList(missing).toLowerCase()}`
              : [item.group && 'Superset', itemLine(item)].filter(Boolean).join(' · ');
            return (
              <div key={item.id} className={`re-row${missing.length ? ' unavailable' : ''}`}>
                <button type="button" className="re-open" onClick={() => setEditing(item.id)} disabled={ordering}>
                  <span className="block-pic">{ex ? ExercisePicture[pictureOf(ex)] : null}</span>
                  <span className="re-ex">{nameOf(item.exerciseId)}</span>
                  {!ordering && meta && <span className={`re-meta${missing.length ? ' warn' : ''}`}>{meta}</span>}
                </button>
                {ordering && (
                  <>
                    <button className="icon-btn" aria-label={`Move ${nameOf(item.exerciseId)} up`} disabled={i === 0} onClick={() => move(i, -1)}>
                      {Icon.chevUp}
                    </button>
                    <button
                      className="icon-btn"
                      aria-label={`Move ${nameOf(item.exerciseId)} down`}
                      disabled={i === routine.items.length - 1}
                      onClick={() => move(i, 1)}
                    >
                      {Icon.chevDown}
                    </button>
                  </>
                )}
              </div>
            );
          })}
          <div className="re-tail">
            {ordering ? (
              <button type="button" className="btn primary block" onClick={() => setOrdering(false)}>
                Done
              </button>
            ) : (
              <button type="button" className="re-add" aria-label="Add an exercise" onClick={() => setPicking(true)}>
                {Icon.plus}
              </button>
            )}
          </div>
        </div>

        {descField}
      </main>

      {menu && (
        <Sheet title={routine.name} onClose={() => setMenu(false)}>
          {routine.items.length > 1 && (
            <button
              className="btn block"
              onClick={() => {
                setMenu(false);
                setOrdering(true);
              }}
            >
              Reorder exercises
            </button>
          )}
          {/* A single exercise on the week is hidden from the routine lists until made a full routine. */}
          {routine.single && (
            <button
              className="btn block"
              onClick={() => {
                setMenu(false);
                void makeFullRoutine(routine.id);
              }}
            >
              Make it a full routine
            </button>
          )}
          <button
            className="btn block"
            onClick={() => {
              setMenu(false);
              void duplicate();
            }}
          >
            Duplicate
          </button>
          <button
            className="btn ghost danger block"
            onClick={() => {
              setMenu(false);
              void remove();
            }}
          >
            Delete routine
          </button>
        </Sheet>
      )}

      {choosingIcon && (
        <Sheet title="Icon" onClose={() => setChoosingIcon(false)}>
          <div className="icon-grid" role="radiogroup" aria-label="Icon">
            {ACTIVITY_OPTIONS.map((o) => (
              <button
                key={o.key}
                type="button"
                role="radio"
                aria-checked={o.key === activity}
                aria-label={o.label}
                title={o.label}
                className={`icon-tile${o.key === activity ? ' on' : ''}`}
                onClick={() => {
                  void patch({ activity: o.key });
                  setChoosingIcon(false);
                }}
              >
                {o.icon}
              </button>
            ))}
          </div>
        </Sheet>
      )}

      {picking && (
        <ExercisePicker
          spaceId={routine.spaceId}
          onClose={() => setPicking(false)}
          onPick={(e) => {
            const item: RoutineItem = { id: uid(), exerciseId: e.id, sets: 3, eachSide: e.unilateral || undefined };
            void setItems([...routine.items, item]);
            setPicking(false);
            setEditing(item.id);
          }}
        />
      )}

      {current && (
        <ItemForm
          key={current.id}
          item={current}
          name={nameOf(current.exerciseId)}
          measure={exercises.find((e) => e.id === current.exerciseId)?.measure ?? 'weight_reps'}
          above={currentIndex > 0 ? nameOf(routine.items[currentIndex - 1].exerciseId) : undefined}
          aboveMethod={currentIndex > 0 ? routine.items[currentIndex - 1].method : undefined}
          isLinked={currentIndex > 0 && !!current.group && current.group === routine.items[currentIndex - 1].group}
          onClose={() => setEditing(undefined)}
          onDelete={() => {
            void setItems(routine.items.filter((i) => i.id !== current.id));
            setEditing(undefined);
          }}
          onSave={(next, link) => {
            const items = routine.items.map((i) => (i.id === next.id ? next : i));
            const was = currentIndex > 0 && !!current.group && current.group === routine.items[currentIndex - 1].group;
            void setItems(link === was ? items : linkAbove(items, currentIndex, link));
            setEditing(undefined);
          }}
        />
      )}
    </div>
  );
}
