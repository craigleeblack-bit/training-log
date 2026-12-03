import { useCallback, useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type Exercise, type ExerciseMethod, type Routine, type RoutineItem, type SetEntry, type Side, type Space, type Workout } from '../db/schema';
import { describeParts, formatSeconds, hasValue, lastTime, loadCount, loadNumber, repsNumber } from '../db/queries';
import { isoDate, niceDate } from '../lib/dates';
import { countdownPhases } from '../lib/timer';
import { expectedWeight, lastTimeSet } from '../lib/nextSet';
import { attachedTimer } from '../lib/exerciseTimer';
import { buildWorkoutContext } from '../lib/claude';
import {
  BACK_OPTIONS,
  columnsFor,
  plannedAdded,
  REST_TIMER,
  RPE,
  compactSet,
  addSet,
  fmtDuration,
  dropSlot,
  moveItem,
  reorderItems,
  addExercise,
  removeExercise,
  routineChoice,
  removeSet,
  runsOf,
  saveSet,
  setCount,
  setsDone,
  setItemRest,
  SIDES,
  sidesOf,
  swapExercise,
  changePlan,
  writeBack,
  type Column,
  type ListChange,
  type NumKey,
  type SetValues,
} from '../lib/logging';
import { attachTimer, deleteWorkout, getSetting, setSetting, useAskClaude } from '../actions';
import { activityLabel, pictureOf, type ActivityKey } from '../lib/activities';
import { routineFromWorkout } from '../lib/planning';
import { ExercisePicture } from '../icons';
import { exercisePath } from '../lib/restReturn';
import { useTimer, useTimerPrefs } from '../timerContext';
import { Chips, Field, Icon, NumInput, SectionTitle, Sheet, parseDuration, parseSigned, useFeedback } from '../ui';
import { ExercisePicker } from './RoutineEdit';
import { VideoButton } from './Exercises';
import { ExerciseTimerButton, ExerciseTimerRow, ExerciseTimerSheets, TimerBar, usePresets, type TimerSheet } from './ExerciseTimer';
import TrackSummary, { GpxImport } from './TrackSummary';
import { TickOffExercise } from './TickOffExercise';
import { FormatPill, FormatSheet } from './FormatSheet';
import {
  FORMAT_NAME,
  SAVES_AS_WORDS,
  asTimed,
  formatFromTimer,
  formatOf,
  isStraight,
  isTimed,
  itemLine,
  ladderTotal,
  loggedLine,
  runLength,
  savesAs,
  timerMethod,
} from '../lib/method';
import { amrapValues, clearLogged, clearRound, saveAmrap } from '../lib/methodRun';
import { clearMethodRun, endMethodRun, startMethodRun, useMethodRun } from './MethodRun';
import { BODY_WEIGHT_KEY, newRecords } from '../lib/stats';
import { bodyText, shownAs } from '../lib/bodyweight';
import { displayColour } from '../lib/colours';
import { whatFollows, type AfterSet } from '../lib/afterSet';

const round2 = (n: number) => Math.round(n * 100) / 100;

const loggedSets = (entries: SetEntry[]) => entries.filter(hasValue);

/** One thing to log: a set, or one side of a set. */
interface Slot {
  setNo: number;
  side?: Side;
}

const keyOf = (s: Slot): string => `${s.setNo}${s.side ?? ''}`;

/* ── The numbers to log: one large, the rest as small lines ─ */

/**
 * "Reps hero" (design review, question 3): the value that changes most from set to set is the one
 * large number. Reps (or rounds) when the exercise has them, else the time or the distance; the
 * weight is never the large one.
 */
const heroColumn = (cols: Column[]): Column => cols.find((c) => c.key !== 'weight') ?? cols[0];

/** Commit anything still being typed before stepping from it. */
const commitTyping = () => (document.activeElement as HTMLElement | null)?.blur?.();

/** The large number, with large − and + either side and its word ("reps") under it. */
function HeroStepper({
  col,
  name,
  value,
  onType,
  onBump,
}: {
  col: Column;
  name: string;
  value: number | undefined;
  onType: (v: number | undefined) => void;
  onBump: (by: number) => void;
}) {
  const time = col.key === 'seconds';
  const word = col.label.toLowerCase();
  const bump = (by: number) => {
    commitTyping();
    onBump(by);
  };
  return (
    <div className="hero-stepper">
      <button type="button" className="hero-pm" aria-label={`Less ${word}`} onClick={() => bump(-col.step)}>
        {Icon.minus}
      </button>
      <div className="hero-value">
        <NumInput
          className="bignum"
          ariaLabel={`${name} ${col.label}`}
          value={value}
          placeholder="0"
          parse={time ? parseDuration : undefined}
          format={time ? fmtDuration : undefined}
          onCommit={onType}
        />
        <span className="hero-word">{time ? 'time' : col.key === 'metres' ? 'metres' : word}</span>
      </div>
      <button type="button" className="hero-pm" aria-label={`More ${word}`} onClick={() => bump(col.step)}>
        {Icon.plus}
      </button>
    </div>
  );
}

/**
 * A smaller value on one line, "− 12 kg +": the weight, usually. For a body weight exercise it is
 * what is added, "Body weight + 10 kg", with the total under it when the body weight is known.
 */
function LineStepper({
  col,
  name,
  value,
  body,
  onType,
  onBump,
}: {
  col: Column;
  name: string;
  value: number | undefined;
  /** A body weight exercise: the weight is added to the body's. */
  body?: { total?: number };
  onType: (v: number | undefined) => void;
  onBump: (by: number) => void;
}) {
  const word = col.label.toLowerCase();
  const bump = (by: number) => {
    commitTyping();
    onBump(by);
  };
  return (
    <div className="line-stepper">
      <button type="button" className="line-pm" aria-label={`Less ${word}`} onClick={() => bump(-col.step)}>
        {Icon.minus}
      </button>
      {body ? (
        <div className="body-value">
          <small>Body weight</small>
          <NumInput
            className="line-value"
            ariaLabel={`${name} ${col.label}`}
            value={value ?? 0}
            unit={col.unit}
            parse={parseSigned}
            format={(n) => `${n < 0 ? '−' : '+'} ${Math.abs(n)}`}
            onCommit={(v) => onType(v ?? 0)}
          />
          {body.total != null && <small>{body.total} kg in all</small>}
        </div>
      ) : (
        <NumInput className="line-value" ariaLabel={`${name} ${col.label}`} value={value} placeholder="0" unit={col.unit} onCommit={onType} />
      )}
      <button type="button" className="line-pm" aria-label={`More ${word}`} onClick={() => bump(col.step)}>
        {Icon.plus}
      </button>
    </div>
  );
}

/**
 * What the Log button says. It just says **Rest** when logging the set starts a rest (the owner's
 * decision, `docs/plans/rest-timer.md` step 2), else **Log**. What follows otherwise ("then
 * right", "then Pull-ups") is shown on the button's right.
 */
function logLabel({ editing, setNo, side, rests }: { editing: boolean; setNo: number; side: string; rests?: boolean }): string {
  const sideWord = side ? `, ${side}` : '';
  if (editing) return `Update set ${setNo}${sideWord}`;
  return rests ? 'Rest' : `Log${sideWord}`;
}

/* ── One exercise at a time: log a set, rest, repeat ──────── */

/** After this long untouched, the rest screen goes dark (the pocket screen). */
const POCKET_AFTER_MS = 6000;

/** The quiet line when the phone will not keep the screen on during a rest. */
const WAKE_REFUSED = 'The phone won’t keep the screen on. If it locks, the alarm may not sound.';

/**
 * The pocket screen (`docs/plans/rest-timer.md`, step 3, option A): while `active` (a rest on
 * the exercise screen), the screen goes near black after a few seconds untouched. `touched`
 * brings the normal screen back and starts the wait again; touching the normal screen does too.
 */
function usePocket(active: boolean): { pocket: boolean; touched: () => void } {
  const [pocket, setPocket] = useState(false);
  const [touches, setTouches] = useState(0);
  useEffect(() => {
    if (!active) {
      setPocket(false);
      return;
    }
    if (pocket) return;
    const id = window.setTimeout(() => setPocket(true), POCKET_AFTER_MS);
    return () => window.clearTimeout(id);
  }, [active, pocket, touches]);
  const touched = useCallback(() => {
    setPocket(false);
    setTouches((n) => n + 1);
  }, []);
  return { pocket: active && pocket, touched };
}

/**
 * Unlogged changes on each exercise screen, by session and exercise, while the app stays open.
 * Not saved to the database: closing the app forgets them, as before; a logged set is saved.
 */
const keptDrafts = new Map<string, Record<string, SetValues>>();

export function FocusExercise({
  workout,
  item,
  exercise,
  entries,
  onFinish,
  onAddSet,
  onPlanChanged,
  onSetDone,
  groupNote,
  after,
  rest,
  onRest,
  timerRow,
  info,
  onInfo,
  pin,
  inGroup,
  onLeaveTimer,
}: {
  workout: Workout;
  /** The exercise's plan as shown: with `pin`, the attached timer's format, not yet saved. */
  item: RoutineItem;
  /**
   * The format taken from the exercise's attached EMOM or intervals timer, not yet on the session's
   * copy: written there (and to the routine) when a round is logged or the sheet is changed.
   */
  pin?: ExerciseMethod;
  /** In a superset or circuit: only Sets and Ladder are offered. */
  inGroup: boolean;
  /** Switched away from the attached timer's format: the timer comes off the exercise. */
  onLeaveTimer: () => void;
  exercise: Exercise;
  entries: SetEntry[];
  /** The ⓘ sheet is open (its button is in the screen's header). */
  info: boolean;
  onInfo: (open: boolean) => void;
  /** Mark the exercise finished and go back to the routine. */
  onFinish: () => void;
  onAddSet: () => void;
  /** A set was taken away: the routine follows. */
  onPlanChanged: () => void;
  /** A whole set has just been logged. `more` says whether this exercise has sets left. */
  onSetDone: (more: boolean) => void;
  /** "Superset 1 of 2", when this exercise is done in turn with others. */
  groupNote?: string;
  /** What follows a logged set (a rest, the next exercise of a superset…), given whether sets are left. */
  after: (more: boolean) => AfterSet;
  /** Rest between sets, in seconds. */
  rest?: number;
  /** Lengthen or shorten the rest, by seconds. */
  onRest: (by: number) => void;
  /** The exercise's timer, shown in its details. Given a function that closes the details. */
  timerRow?: (close: () => void) => ReactNode;
}) {
  const timer = useTimer();
  const { toast, confirm } = useFeedback();
  const [picked, setPicked] = useState<Slot>();
  // Values changed but not yet logged. Kept outside the screen too (`keptDrafts`), so going to the
  // routine list and back does not lose a weight just changed.
  const draftKey = `${workout.id}:${item.id}`;
  const [draft, setDraft] = useState<Record<string, SetValues>>(() => keptDrafts.get(draftKey) ?? {});
  useEffect(() => {
    if (Object.keys(draft).length) keptDrafts.set(draftKey, draft);
    else keptDrafts.delete(draftKey);
  }, [draftKey, draft]);
  const setInfo = onInfo;
  const [noting, setNoting] = useState(false);
  // The format sheet, opened from the pill under the name.
  const [formatOpen, setFormatOpen] = useState(false);
  const format = formatOf(item);
  /**
   * A ladder done straight through (`docs/plans/continuous-ladder.md`): logged like plain sets,
   * one total each time through, with the rungs shown as a line of small numbers.
   */
  const straight = isStraight(item);
  /** A ladder with rest between rungs: one set per rung, each dot carrying its rung's reps. */
  const ladder = format === 'ladder' && !straight;
  /** EMOM or Intervals: rounds run on the timer and save themselves. */
  const method = item.method && item.method.kind !== 'amrap' ? item.method : undefined;
  const timed = !!method;
  /** AMRAP (step 4): the cap runs down while the reps are tapped; the total is logged as one set. */
  const amrap = item.method?.kind === 'amrap' ? item.method : undefined;
  /** "Set", or in a ladder "Rung", or in an EMOM or Intervals "Round". */
  const unit = ladder ? 'Rung' : timed ? 'Round' : 'Set';
  const [prefs] = useTimerPrefs();
  // The run under way, when it is this exercise's and its timer is still going.
  const run = useMethodRun();
  const running = !!run && run.workoutId === workout.id && run.itemId === item.id && timer.active && timer.owner === run.id;
  /** This exercise's AMRAP has ended (cap or End early): its total waits to be logged. */
  const ended = amrap && run && run.workoutId === workout.id && run.itemId === item.id && run.total != null ? run : undefined;
  // Only sessions before this one: filling in a past day never shows a later session as "Last time".
  const last = useLiveQuery(
    () => lastTime(db, exercise.id, { workoutId: workout.id, date: workout.date, startedAt: workout.startedAt }),
    [exercise.id, workout.id, workout.date, workout.startedAt],
  );

  const cols = columnsFor(exercise);
  // A body weight exercise (pull-ups): the weight is what is added, and its line says so.
  const shown = shownAs(exercise);
  const bw = shown === 'bodyweight';
  const bodySetting = useLiveQuery(() => getSetting<number>(BODY_WEIGHT_KEY), []);
  // The large number (reps, usually) and the small lines under it (the weight, usually).
  const hero = heroColumn(cols);
  const lines = cols.filter((c) => c !== hero);
  /** An AMRAP's taps count reps (or rounds); a distance or time is typed at the end. */
  const countsReps = hero.key === 'reps';
  const tapWord = exercise.measure === 'rounds' ? 'round' : 'rep';
  const rows = setCount(item, entries);
  const range = Array.from({ length: rows }, (_, i) => i + 1);
  // One slot to fill per set, or two when left and right are logged apart.
  const sides = sidesOf(item);
  const slots: Slot[] = range.flatMap((setNo) => sides.map((side) => ({ setNo, side })));
  const slotLogged = (s: Slot) => entries.find((e) => e.setNo === s.setNo && e.side === s.side && hasValue(e));
  /** A set is logged once every side of it is. Gives back its first entry. */
  const logged = (setNo: number) =>
    sides.every((side) => slotLogged({ setNo, side })) ? slotLogged({ setNo, side: sides[0] }) : undefined;
  const firstOpen = slots.find((s) => !slotLogged(s));
  /** The slot the steppers are editing; undefined once every set is logged. */
  const slot = picked ?? firstOpen;
  const current = slot?.setNo;
  const slotKey = slot ? keyOf(slot) : '';

  // What a set is expected to be: the plan's own target for that set if it has one (a ladder's
  // rung, or a straight ladder's total), else the same set last time, else last time's final set,
  // else the plan. A weight changed earlier today carries into the sets after it
  // (`expectedWeight`, src/lib/nextSet.ts).
  const expected = (s: Slot): SetValues => {
    const prev = lastTimeSet(last?.sets, s.setNo, s.side);
    return {
      weight: expectedWeight(s.setNo, s.side, last?.sets, entries.filter(hasValue), bw ? plannedAdded(item.load) : loadNumber(item.load)) ?? (bw ? 0 : undefined),
      reps: (straight ? ladderTotal(item.rungs!, item.eachSide) : item.repsBySet?.[s.setNo - 1]) ?? prev?.reps ?? repsNumber(item.reps),
      seconds: prev?.seconds,
      metres: prev?.metres,
    };
  };

  const valuesFor = (s: Slot, edits: SetValues | undefined): SetValues => {
    // An ended AMRAP offers the reps tapped as its total, to correct before Log.
    const base = slotLogged(s) ?? (ended && s.setNo === 1 ? amrapValues(ended.values, ended.total, countsReps) : expected(s));
    const out: SetValues = {};
    for (const c of cols) out[c.key] = base[c.key];
    return { ...out, ...edits };
  };
  const vals = slot ? valuesFor(slot, draft[slotKey]) : {};
  /** The body weight a set counts: the one saved with it, else the one in Settings. */
  const bodyNow = (slot && slotLogged(slot)?.bodyWeight) ?? bodySetting;
  const total = bodyNow ? round2(bodyNow + (vals.weight ?? 0) * (loadCount(item.load) ?? 1)) : undefined;
  const body = bw ? { total } : undefined;
  /** The least a value can be: an added weight goes below 0 for a band, to minus the body weight. */
  const least = (key: NumKey) => (bw && key === 'weight' ? -(bodyNow ?? 300) : 0);

  const type = (key: NumKey, v: number | undefined) => {
    if (!slot) return;
    const kept = v == null ? v : Math.max(least(key), v);
    setDraft((d) => ({ ...d, [slotKey]: { ...d[slotKey], [key]: kept } }));
  };
  const bump = (key: NumKey, by: number) => {
    if (!slot) return;
    // Read the latest draft inside the update, so a value typed a moment ago is the starting point.
    setDraft((d) => {
      const from = valuesFor(slot, d[slotKey])[key] ?? 0;
      return { ...d, [slotKey]: { ...d[slotKey], [key]: Math.max(least(key), round2(from + by)) } };
    });
  };

  const editing = !!slot && !!slotLogged(slot);
  /** With sides, the rest comes after the second one. */
  const closesSet = !!slot && sides.every((side) => side === slot.side || slotLogged({ setNo: slot.setNo, side }));
  const sideWord = slot?.side === 'L' ? 'left' : slot?.side === 'R' ? 'right' : '';
  /** On the first side of a pair, the other one: the Log button says "then right". */
  const otherSide = slot?.side === 'L' ? 'right' : 'left';
  /** Sets of this exercise still to do once this one is logged. */
  const moreAfter = !!slot && slots.some((s) => s.setNo !== slot.setNo && !slotLogged(s));
  /** What logging this set leads to, when it closes the set (with sides, the second side). */
  const follows = closesSet && !editing && !timed ? after(moreAfter) : undefined;

  /** What a set tile shows: one value, or left / right. */
  const tileText = (setNo: number): string => {
    if (sides.length === 1) {
      const e = slotLogged({ setNo });
      return e ? compactSet(e, shown) : '';
    }
    const side = (s: Side) => {
      const e = slotLogged({ setNo, side: s });
      return e ? String(e.reps ?? e.seconds ?? e.metres ?? e.weight ?? '') : '–';
    };
    return `${side('L')} / ${side('R')}`;
  };

  const log = async () => {
    if (!slot) return;
    // An added weight alone is not a set: a body weight exercise needs its reps.
    if (!cols.some((c) => vals[c.key] != null && !(bw && c.key === 'weight'))) {
      toast('Enter a value first.');
      return;
    }
    const fill: SetValues = {};
    for (const c of cols) fill[c.key] = vals[c.key];
    if (amrap) {
      // The total is the exercise's one set; logging it again corrects it. No rest follows.
      await saveAmrap(workout.id, item.id, fill, pin);
      if (ended) clearMethodRun();
      setDraft({});
      setPicked(undefined);
      return;
    }
    if (pin) await changePlan(workout.id, item.id, (i) => (i.method ? i : asTimed(i, pin)));
    await saveSet(workout, item, exercise, slot.setNo, fill, slot.side);
    setDraft((d) => {
      const next = { ...d };
      delete next[slotKey];
      return next;
    });
    setPicked(undefined);
    // An edit changes nothing else; a first side is followed at once by the other. A round logged
    // by hand in an EMOM or Intervals has no rest after it.
    if (editing || !closesSet || timed) return;
    onSetDone(moreAfter);
  };

  /** Take a set out altogether; the sets after it move up. */
  const remove = async (setNo: number) => {
    if (timed || amrap) {
      // A round keeps its number: only its entry goes, and it shows as a ring again. An AMRAP's
      // total goes, and Start is offered again.
      await clearRound(workout.id, item.id, setNo);
      setPicked(undefined);
      return;
    }
    const entry = sides.map((side) => slotLogged({ setNo, side })).find(Boolean);
    if (entry && setNo !== current) {
      const ok = await confirm({
        title: `Remove set ${setNo}?`,
        body: `It has ${compactSet(entry, shown)} logged.`,
        action: 'Remove set',
        danger: true,
      });
      if (!ok) return;
    }
    await removeSet(workout.id, item.id, setNo);
    setDraft({});
    setPicked(undefined);
    onPlanChanged();
  };

  /** Log every set still open exactly as last time: one tap for a session that repeats the last. */
  const repeatLast = async () => {
    for (const s of slots.filter((x) => !slotLogged(x))) {
      const v = expected(s);
      const fill: SetValues = {};
      for (const c of cols) if (v[c.key] != null) fill[c.key] = v[c.key];
      if (Object.keys(fill).length) await saveSet(workout, item, exercise, s.setNo, fill, s.side);
    }
    setDraft({});
    setPicked(undefined);
    setInfo(false);
  };
  const anyLogged = slots.some((s) => slotLogged(s));

  const pos = timer.position;
  const resting = timer.active && timer.name === REST_TIMER && !!pos && !pos.done;
  // The rest screen goes dark when left alone (not while a sheet is open over it).
  const { pocket, touched } = usePocket(resting && !info && !formatOpen);

  const summary = itemLine(item) || exercise.equipment;

  const infoSheet = info && (
    // Everything that is not needed to log the next set: last time, the note, the timer, and
    // what the exercise is. Sets and rest are in the format sheet (the pill under the name).
    <Sheet title={exercise.name} onClose={() => setInfo(false)}>
      {(summary || groupNote) && <p className="sub">{[summary, groupNote].filter(Boolean).join(' · ')}</p>}

      {last && (
        <div className="ex-last">
          <small>Last time, {niceDate(last.date)}</small>
          <b>{loggedLine(last.sets, shown, last.method, last.straight)}</b>
        </div>
      )}
      {/* Only from the same kind of ladder: one total a time through can't copy left and right
          rung by rung, nor the other way round. */}
      {last && !anyLogged && current != null && straight === !!last.straight && (
        <button type="button" className="same-last" onClick={repeatLast}>
          {Icon.check}
          <span>Same as last time, every set</span>
        </button>
      )}

      {noting || item.note ? (
        <label className="ex-note">
          <span>Note</span>
          <textarea
            key={item.id}
            className="input"
            rows={2}
            autoFocus={noting && !item.note}
            defaultValue={item.note ?? ''}
            placeholder="Cue for next time"
            onBlur={async (e) => {
              const note = e.target.value.trim() || undefined;
              if (note !== item.note) {
                await changePlan(workout.id, item.id, (i) => ({ ...i, note }));
                onPlanChanged();
              }
              setNoting(false);
            }}
          />
        </label>
      ) : (
        <button type="button" className="quiet-link" onClick={() => setNoting(true)}>
          Add a note
        </button>
      )}

      {timerRow?.(() => setInfo(false))}
      {exercise.parts?.length ? <p>Each round: {describeParts(exercise.parts)}</p> : null}
      {exercise.cues && <p className="prescription">{exercise.cues}</p>}
      {exercise.adjustments && <p className="prescription muted">{exercise.adjustments}</p>}
      {workout.prescription && (
        <div className="lasttime">
          <small>Session notes</small>
          <p className="prescription">{workout.prescription}</p>
        </div>
      )}

      <VideoButton exercise={exercise} />
      <Link className="btn" to={`/exercise/${exercise.id}`}>
        Exercise details and history
      </Link>
    </Sheet>
  );

  /** Change the format, a ladder or the sides: this session's copy and the routine, never older sessions. */
  const changeFormat = async (change: (i: RoutineItem) => RoutineItem) => {
    let left = false;
    await changePlan(workout.id, item.id, (i) => {
      // The attached timer's format, not yet saved, is what the sheet was showing.
      const next = change(pin && !i.method ? asTimed(i, pin) : i);
      left = !!pin && !isTimed(formatOf(next));
      return next;
    });
    if (left) onLeaveTimer();
    // A target changed: reps typed for the old one would hide the new one.
    // (Taken out, not set to undefined, which would blank the number.)
    setDraft((d) =>
      Object.fromEntries(
        Object.entries(d).map(([k, v]) => {
          const { reps: _typed, ...others } = v;
          return [k, others];
        }),
      ),
    );
    onPlanChanged();
  };

  /**
   * Switching between formats that save differently (set by set, a total each time through a
   * straight ladder, a round each, one AMRAP total) with something logged asks first, and clears
   * it. Sets ↔ Ladder with rest between rungs, and EMOM ↔ Intervals, never ask.
   */
  const allowSwitch = async (next: RoutineItem, name: string): Promise<boolean> => {
    if (savesAs(next) === savesAs(item)) return true;
    const n = new Set(entries.filter(hasValue).map((e) => e.setNo)).size;
    if (!n) return true;
    const what = timed ? 'round' : 'set';
    const ok = await confirm({
      title: `Clear ${n} logged ${what}${n === 1 ? '' : 's'}?`,
      body: `${name} ${SAVES_AS_WORDS[savesAs(next)]}, so what is logged for ${exercise.name} today is removed.`,
      action: `Clear and switch`,
      danger: true,
    });
    if (!ok) return false;
    await clearLogged(workout.id, item.id);
    setDraft({});
    setPicked(undefined);
    return true;
  };

  const formatSheet = formatOpen && (
    <FormatSheet
      item={item}
      measure={exercise.measure}
      sets={rows}
      rest={rest}
      sidesFixed={entries.some(hasValue)}
      timedOffered={!inGroup}
      onSwitch={allowSwitch}
      onClose={() => setFormatOpen(false)}
      onItem={(change) => void changeFormat(change)}
      onAddSet={onAddSet}
      onRemoveSet={() => void remove(rows)}
      onRest={onRest}
    />
  );

  if (resting && pos) {
    const total = pos.phase?.seconds ?? 1;
    const ring = 2 * Math.PI * 126;
    const doneHere = setsDone(item, entries);
    const left = formatSeconds(Math.ceil(pos.remaining));
    return (
      <>
        <div className="s-body rest" onPointerDown={touched}>
          <span className="logged-chip">
            {Icon.check}
            {doneHere ? `Set ${doneHere} logged` : 'Exercise done'}
          </span>
          <div className="rest-ring">
            <svg viewBox="0 0 280 280" aria-hidden>
              <circle className="track" cx="140" cy="140" r="126" />
              <circle
                className="arc"
                cx="140"
                cy="140"
                r="126"
                transform="rotate(-90 140 140)"
                strokeDasharray={ring}
                strokeDashoffset={ring * (1 - Math.min(1, pos.remaining / total))}
              />
            </svg>
            <div className="face">
              <span className="word">Rest</span>
              <span className="clock" role="timer" aria-live="off">
                {left}
              </span>
              <span className="of">of {formatSeconds(total)}</span>
            </div>
          </div>
          {timer.wakeRefused && <p className="rest-warn">{WAKE_REFUSED}</p>}
          <div className="rest-adjust">
            <button type="button" aria-label="Take 15 seconds off" onClick={() => timer.extend(-15)}>
              − 15 s
            </button>
            <button type="button" aria-label="Add 15 seconds" onClick={() => timer.extend(15)}>
              + 15 s
            </button>
          </div>
          <div className="up-next">
            <div>
              <small>Up next</small>
              <b>{current != null ? `${exercise.name}, ${unit.toLowerCase()} ${current} of ${rows}` : exercise.name}</b>
            </div>
            {current != null && <b className="amount">{compactSet(vals, shown)}</b>}
          </div>
        </div>
        <div className="s-foot" onPointerDown={touched}>
          <button className="btn outline big block" onClick={timer.stop}>
            {current != null ? `Start ${unit.toLowerCase()} ${current} now` : 'Skip rest'}
            {Icon.arrow}
          </button>
        </div>
        {pocket && (
          // The pocket screen: near black, so the screen held on costs little battery. One tap
          // anywhere only brings the rest screen back; it never presses what is under it.
          <button type="button" className="pocket" onClick={touched} aria-label={`Rest, ${left} left. Tap to show the rest screen.`}>
            <span className="word">Rest</span>
            <span className="clock">{left}</span>
            {timer.wakeRefused && <span className="warn">{WAKE_REFUSED}</span>}
          </button>
        )}
        {infoSheet}
        {formatSheet}
      </>
    );
  }

  /** What each round is done at, small: "15 reps · 24 kg". */
  const roundWhat = (v: SetValues) =>
    [hero, ...lines]
      .map((c) => {
        const n = v[c.key];
        if (n == null || (bw && c.key === 'weight' && !n)) return '';
        if (bw && c.key === 'weight') return bodyText(n);
        if (c.key === 'seconds') return fmtDuration(n);
        return `${n} ${c.key === 'reps' ? (exercise.measure === 'rounds' ? 'rounds' : 'reps') : c.unit}`;
      })
      .filter(Boolean)
      .join(' · ');

  // An EMOM or Intervals under way (the owner's answer 3): the clock in a ring is the large thing,
  // the rounds tick above it, what each round is sits small under it. Rounds save themselves.
  if (running && run && method && pos) {
    const phase = pos.phase;
    const total = phase?.seconds ?? 1;
    const ring = 2 * Math.PI * 126;
    // Before the first round (get ready) the round is the first of this run.
    const round = phase?.round != null ? phase.round + run.firstRound - 1 : run.firstRound + run.ticked;
    const word = phase?.kind === 'prep' ? 'Get ready' : method.kind === 'intervals' ? (phase?.kind === 'rest' ? 'Rest' : 'Work') : '';
    const tone = phase?.kind === 'work' ? ' work' : phase?.kind === 'prep' ? ' prep' : '';
    return (
      <>
        <div className="s-body ex-log method-run">
          <div className="ex-top">
            <h1 className="ex-name">{exercise.name}</h1>
            <FormatPill item={item} disabled onOpen={() => undefined} />
            <div className="set-dots" aria-hidden>
              {range.map((n) => (
                <span key={n} className={`set-dot${n === round ? ' now' : ''}${slotLogged({ setNo: n }) ? ' done' : ''}`}>
                  <i />
                </span>
              ))}
            </div>
            <span className="run-round">
              Round {Math.min(round, method.rounds)} of {method.rounds}
            </span>
          </div>
          <div className={`rest-ring${tone}`}>
            <svg viewBox="0 0 280 280" aria-hidden>
              <circle className="track" cx="140" cy="140" r="126" />
              <circle
                className="arc"
                cx="140"
                cy="140"
                r="126"
                transform="rotate(-90 140 140)"
                strokeDasharray={ring}
                strokeDashoffset={ring * (1 - Math.min(1, pos.remaining / total))}
              />
            </svg>
            <div className="face">
              {word && <span className="word">{word}</span>}
              <span className="clock" role="timer" aria-live="off">
                {formatSeconds(Math.ceil(pos.remaining))}
              </span>
              <span className="of">of {formatSeconds(total)}</span>
            </div>
          </div>
          <p className="run-what">{roundWhat(run.values)}</p>
        </div>
        <div className="s-foot">
          {timer.running ? (
            <button className="btn outline big block" onClick={timer.pause}>
              {Icon.pause}
              Pause
            </button>
          ) : (
            <button className="btn primary big block" onClick={timer.resume}>
              {Icon.play}
              Resume
            </button>
          )}
          <button className="quiet" onClick={() => void endMethodRun(timer)}>
            End early
          </button>
        </div>
        {infoSheet}
      </>
    );
  }

  // An AMRAP under way: the cap counting down in the ring, and under it the reps so far with a
  // large + to tap as each is done (optional). Nothing is saved until the total is logged.
  if (running && run && amrap && pos) {
    const phase = pos.phase;
    const total = phase?.seconds ?? 1;
    const ring = 2 * Math.PI * 126;
    const prep = phase?.kind === 'prep';
    const taps = timer.laps.length;
    return (
      <>
        <div className="s-body ex-log method-run">
          <div className="ex-top">
            <h1 className="ex-name">{exercise.name}</h1>
            <FormatPill item={item} disabled onOpen={() => undefined} />
          </div>
          <div className={`rest-ring${prep ? ' prep' : ' work'}`}>
            <svg viewBox="0 0 280 280" aria-hidden>
              <circle className="track" cx="140" cy="140" r="126" />
              <circle
                className="arc"
                cx="140"
                cy="140"
                r="126"
                transform="rotate(-90 140 140)"
                strokeDasharray={ring}
                strokeDashoffset={ring * (1 - Math.min(1, pos.remaining / total))}
              />
            </svg>
            <div className="face">
              {prep && <span className="word">Get ready</span>}
              <span className="clock" role="timer" aria-live="off">
                {formatSeconds(Math.ceil(pos.remaining))}
              </span>
              <span className="of">of {formatSeconds(total)}</span>
            </div>
          </div>
          {countsReps && (
            <div className="amrap-tap">
              <button type="button" className="line-pm" aria-label={`One ${tapWord} fewer`} disabled={!taps} onClick={timer.undoLap}>
                {Icon.minus}
              </button>
              <div className="amrap-count" aria-live="polite">
                <b>{taps}</b>
                <small>{tapWord}s so far</small>
              </div>
              <button type="button" className="hero-pm amrap-plus" aria-label={`One more ${tapWord}`} disabled={prep} onClick={timer.lap}>
                {Icon.plus}
              </button>
            </div>
          )}
          <p className="run-what">{roundWhat({ ...run.values, [hero.key]: undefined })}</p>
        </div>
        <div className="s-foot">
          {timer.running ? (
            <button className="btn outline big block" onClick={timer.pause}>
              {Icon.pause}
              Pause
            </button>
          ) : (
            <button className="btn primary big block" onClick={timer.resume}>
              {Icon.play}
              Resume
            </button>
          )}
          <button className="quiet" onClick={() => void endMethodRun(timer)}>
            End early
          </button>
        </div>
        {infoSheet}
      </>
    );
  }

  /** Start an EMOM or Intervals from the first round not yet logged, at the numbers shown. */
  const startRun = () => {
    if (!method || !firstOpen) return;
    const fill: SetValues = {};
    for (const c of cols) fill[c.key] = vals[c.key];
    if (!cols.some((c) => fill[c.key] != null)) {
      toast('Enter a value first.');
      return;
    }
    startMethodRun(timer, {
      workoutId: workout.id,
      itemId: item.id,
      name: exercise.name,
      method,
      done: firstOpen.setNo - 1,
      values: fill,
      pin: !!pin,
      prep: prefs.prep,
    });
  };
  const roundsLeft = timed && firstOpen && !picked;

  if (amrap) {
    const entry = logged(1);
    // Before Start: nothing logged, no total waiting, none being corrected.
    const before = !entry && !ended && !picked;
    const done = !!entry && !picked;
    /** Start the AMRAP at the weight shown; what was shown is offered again at the end. */
    const startAmrap = () => {
      const fill: SetValues = {};
      for (const c of cols) fill[c.key] = vals[c.key];
      startMethodRun(timer, {
        workoutId: workout.id,
        itemId: item.id,
        name: exercise.name,
        method: amrap,
        done: 0,
        values: fill,
        pin: !!pin,
        prep: prefs.prep,
      });
    };
    const discard = async () => {
      const ok = await confirm({
        title: 'Discard this AMRAP?',
        body: ended?.total ? `The ${ended.total} ${tapWord}${ended.total === 1 ? '' : 's'} tapped are not logged.` : 'Nothing is logged.',
        action: 'Discard',
        danger: true,
      });
      if (!ok) return;
      clearMethodRun();
      setDraft({});
    };
    return (
      <>
        <div className="s-body ex-log">
          <div className="ex-top">
            <h1 className="ex-name">{exercise.name}</h1>
            {/* While a total waits to be logged the format stays as it is. */}
            <FormatPill item={item} disabled={!!ended && !entry} onOpen={() => setFormatOpen(true)} />
            {ended && !entry && (
              <span className="set-line">
                {/* "Finished" fits both the cap running out and End early. */}
                {ended.total ? `Finished · ${ended.total} ${tapWord}${ended.total === 1 ? '' : 's'} tapped` : 'Finished · enter your total'}
              </span>
            )}
            {editing && <span className="set-line">Correcting the total</span>}
          </div>

          {before ? (
            <div className="ex-values">
              <div className="amrap-cap">
                <span className="cap-clock">{formatSeconds(amrap.seconds)}</span>
                <span className="hero-word">time cap</span>
              </div>
              {lines.map((c) => (
                <LineStepper
                  key={`${slotKey}:${c.key}`}
                  body={body}
                  col={c}
                  name={exercise.name}
                  value={vals[c.key]}
                  onType={(v) => type(c.key, v)}
                  onBump={(by) => bump(c.key, by)}
                />
              ))}
            </div>
          ) : done ? (
            <div className="all-done">
              <span className="bigcheck">{Icon.check}</span>
              <b>{roundWhat(entry)}</b>
              <button type="button" className="quiet-link" onClick={() => setPicked({ setNo: 1 })}>
                Correct the total
              </button>
            </div>
          ) : (
            <div className="ex-values">
              <HeroStepper
                key={`${slotKey}:${hero.key}`}
                col={hero}
                name={exercise.name}
                value={vals[hero.key]}
                onType={(v) => type(hero.key, v)}
                onBump={(by) => bump(hero.key, by)}
              />
              {lines.map((c) => (
                <LineStepper
                  key={`${slotKey}:${c.key}`}
                  body={body}
                  col={c}
                  name={exercise.name}
                  value={vals[c.key]}
                  onType={(v) => type(c.key, v)}
                  onBump={(by) => bump(c.key, by)}
                />
              ))}
            </div>
          )}
        </div>

        <div className="s-foot">
          {before ? (
            <>
              <button className="btn primary big block spread" onClick={startAmrap}>
                <span>Start AMRAP · {runLength(amrap)}</span>
                <span className="then">{Icon.play}</span>
              </button>
              <button className="quiet" onClick={onFinish}>
                Finish exercise
              </button>
            </>
          ) : done ? (
            <button className="btn primary big block" onClick={onFinish}>
              Finish exercise
              {Icon.check}
            </button>
          ) : (
            <>
              <button className="btn primary big block" onClick={log}>
                {editing ? 'Update the total' : 'Log the total'}
              </button>
              <div className="quiet-pair">
                {editing && (
                  <button className="quiet" onClick={() => remove(1)}>
                    Clear the total
                  </button>
                )}
                {ended && !editing ? (
                  <button className="quiet" onClick={() => void discard()}>
                    Discard
                  </button>
                ) : (
                  <button className="quiet" onClick={() => setPicked(undefined)}>
                    {editing ? 'Done' : 'Cancel'}
                  </button>
                )}
              </div>
            </>
          )}
        </div>

        {infoSheet}
        {formatSheet}
      </>
    );
  }

  const setLine =
    current == null
      ? ''
      : roundsLeft
        ? current === 1
          ? `${method!.rounds} rounds`
          : `Round ${current} of ${rows} next`
        : `${unit} ${current} of ${rows}${sideWord ? `, ${sideWord}` : ''}${editing ? ' · editing' : ''}`;

  return (
    <>
      <div className="s-body ex-log">
        <div className="ex-top">
          <h1 className="ex-name">{exercise.name}</h1>
          <FormatPill item={item} rest={rest} onOpen={() => setFormatOpen(true)} />

          {/* The sets as dots: done filled, still to do as rings, the one being logged larger.
              With each side, a dot is half filled once one side is logged. In a ladder each dot
              carries its rung's reps. Tap a dot to log or change that set. */}
          <div className={`set-dots${ladder ? ' rungs' : ''}`}>
            {range.map((n) => {
              const entry = logged(n);
              const half = !entry && sides.length > 1 && sides.some((side) => slotLogged({ setNo: n, side }));
              const now = n === current;
              const target = ladder ? item.repsBySet?.[n - 1] : undefined;
              return (
                <button
                  key={n}
                  type="button"
                  className={`set-dot${now ? ' now' : ''}${entry ? ' done' : ''}${half ? ' half' : ''}`}
                  aria-pressed={now}
                  aria-label={`${unit} ${n}${target != null ? `, ${target} rep${target === 1 ? '' : 's'}` : ''}${entry || half ? `, logged ${tileText(n)}` : ''}`}
                  onClick={() =>
                    timed && picked?.setNo === n
                      ? setPicked(undefined)
                      : setPicked(slots.find((s) => s.setNo === n && !slotLogged(s)) ?? { setNo: n, side: sides[0] })
                  }
                >
                  <i />
                  {ladder && <b>{target ?? ''}</b>}
                </button>
              );
            })}
            {setLine && <span className="set-line">{setLine}</span>}
          </div>

          {/* Straight through: both sides are in the one total, so no Left / Right. */}
          {straight && (
            <p className="rung-line" aria-label={`Rungs: ${item.rungs!.join(', ')}${item.eachSide ? ', each side' : ''}`}>
              {item.rungs!.flatMap((r) => (item.eachSide ? [r, r] : [r])).join(' ')}
            </p>
          )}

          {current != null && sides.length > 1 && (
            <Chips
              className="two"
              options={SIDES}
              value={slot?.side}
              onChange={(side) => side && setPicked({ setNo: current, side })}
              label={(s) => (s === 'L' ? 'Left' : 'Right')}
            />
          )}
        </div>

        {current != null ? (
          <div className="ex-values">
            <HeroStepper
              key={`${slotKey}:${hero.key}`}
              col={hero}
              name={exercise.name}
              value={vals[hero.key]}
              onType={(v) => type(hero.key, v)}
              onBump={(by) => bump(hero.key, by)}
            />
            {lines.map((c) => (
              <LineStepper
                key={`${slotKey}:${c.key}`}
                body={body}
                col={c}
                name={exercise.name}
                value={vals[c.key]}
                onType={(v) => type(c.key, v)}
                onBump={(by) => bump(c.key, by)}
              />
            ))}
          </div>
        ) : (
          <div className="all-done">
            <span className="bigcheck">{Icon.check}</span>
            <b>
              All {rows} {ladder ? 'rungs' : timed ? 'rounds' : 'sets'} logged
            </b>
          </div>
        )}
      </div>

      <div className="s-foot">
        {current == null ? (
          <button className="btn primary big block" onClick={onFinish}>
            Finish exercise
            {Icon.check}
          </button>
        ) : roundsLeft ? (
          <>
            {/* No rest anywhere: the rounds run back to back on the clock. */}
            <button className="btn primary big block spread" onClick={startRun}>
              <span>
                Start {FORMAT_NAME[format]} · {runLength(method!, current - 1)}
              </span>
              <span className="then">{Icon.play}</span>
            </button>
            <button className="quiet" onClick={onFinish}>
              Finish exercise
            </button>
          </>
        ) : timed ? (
          // A round's dot tapped: correct it, log it by hand, or take it out.
          <>
            <button className="btn primary big block" onClick={log}>
              {editing ? `Update round ${current}` : `Log round ${current}`}
            </button>
            <div className="quiet-pair">
              {editing && (
                <button className="quiet" onClick={() => remove(current)}>
                  Remove this round
                </button>
              )}
              <button className="quiet" onClick={() => setPicked(undefined)}>
                {editing ? 'Done' : 'Cancel'}
              </button>
            </div>
          </>
        ) : editing ? (
          <>
            <button className="btn primary big block" onClick={log}>
              {logLabel({ editing, setNo: current, side: sideWord })}
            </button>
            <button className="quiet" onClick={() => remove(current)}>
              {rows > 1 ? 'Remove this set' : 'Clear this set'}
            </button>
          </>
        ) : (
          <>
            {/* One tap logs exactly what is shown: last time's numbers unless changed. */}
            <button
              className="btn primary big block spread"
              onClick={log}
              aria-label={follows?.kind === 'rest' ? `Log ${unit.toLowerCase()} ${current} and rest ${formatSeconds(follows.seconds)}` : undefined}
            >
              <span>{logLabel({ editing, setNo: current, side: sideWord, rests: follows?.kind === 'rest' })}</span>
              <span className="then">
                {!closesSet ? `then ${otherSide}` : follows?.kind === 'turn' ? `then ${follows.name}` : ''}
                {Icon.arrow}
              </span>
            </button>
            <button className="quiet" onClick={onFinish}>
              Finish exercise
            </button>
          </>
        )}
      </div>

      {infoSheet}
      {formatSheet}
    </>
  );
}

/* ── Moving about: every screen is a real step in history ─── */

/** Back one step, as the system back gesture would; to `fallback` when the screen was opened directly. */
export function useBack(fallback: string): () => void {
  const nav = useNavigate();
  return useCallback(() => {
    const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0;
    if (idx > 0) nav(-1);
    else nav(fallback, { replace: true });
  }, [nav, fallback]);
}

/** Says once, ever, that changing the plan here changes the routine too. */
function useSavedHint(): (saved: boolean) => Promise<void> {
  const { toast } = useFeedback();
  return useCallback(
    async (saved: boolean) => {
      if (!saved || (await getSetting<boolean>(SAVED_HINT))) return;
      await setSetting(SAVED_HINT, true);
      toast('Saved to the routine.');
    },
    [toast],
  );
}

const SAVED_HINT = 'hint-saved-for-next-time';

/** Finished: ticked by hand, or every set logged in a set-by-set session. */
export function itemFinished(w: Workout, item: RoutineItem, entries: SetEntry[]): boolean {
  if (w.checked?.includes(item.id)) return true;
  if (w.logStyle !== 'sets') return false;
  const done = setsDone(item, entries);
  return done > 0 && done >= setCount(item, entries);
}

/** A rest under way, shown wherever the session is. */
function RestBar() {
  const timer = useTimer();
  const pos = timer.position;
  if (!timer.active || timer.name !== REST_TIMER || !pos || pos.done) return null;
  return (
    <div className="rest-bar">
      <span>Rest</span>
      <b role="timer" aria-live="off">
        {formatSeconds(Math.ceil(pos.remaining))}
      </b>
      <button className="icon-btn" aria-label="Skip the rest" onClick={timer.stop}>
        {Icon.close}
      </button>
    </div>
  );
}

/* ── Reordering the list: drag by the handle, or Move up / down ── */

/**
 * The exercises in reorder mode. A row moves only by its handle, which alone stops the page
 * scrolling (`touch-action: none`), so a tap elsewhere never turns into a drag. Pointer events
 * cover a finger and a mouse alike; the browser's own drag and drop does not start from a touch
 * on most phones. Where a row lands is `dropSlot`, the Plan workspace's rule, and the move
 * itself is `moveItemTo`, as there.
 */
function ReorderList({
  items,
  nameOf,
  pictureFor,
  onMove,
}: {
  items: RoutineItem[];
  nameOf: (i: RoutineItem) => string;
  pictureFor: (i: RoutineItem) => ReactNode;
  /** Move an exercise to a gap in this list (0 = before the first). */
  onMove: (itemId: string, at: number) => void;
}) {
  const listRef = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<{ id: string; startY: number; dy: number; rows: { top: number; height: number }[]; at: number }>();
  const from = drag ? items.findIndex((i) => i.id === drag.id) : -1;
  // A drop just above or below where the row already is changes nothing, so it shows no line.
  const target = drag && drag.at !== from && drag.at !== from + 1 ? drag.at : undefined;

  const grab = (e: PointerEvent<HTMLElement>, id: string, index: number) => {
    if (e.button !== 0) return;
    e.preventDefault();
    // Keep the moves coming to the handle even when the finger slides off it.
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Only a pointer that is really down can be captured; nothing is lost without it.
    }
    const rows = [...(listRef.current?.querySelectorAll<HTMLElement>('[data-row]') ?? [])].map((el) => {
      const box = el.getBoundingClientRect();
      return { top: box.top, height: box.height };
    });
    setDrag({ id, startY: e.clientY, dy: 0, rows, at: index });
  };
  const follow = (e: PointerEvent<HTMLElement>) => {
    if (!drag) return;
    setDrag({ ...drag, dy: e.clientY - drag.startY, at: dropSlot(e.clientY, drag.rows) });
  };
  const drop = () => {
    if (drag && target != null) onMove(drag.id, target);
    setDrag(undefined);
  };

  return (
    <div ref={listRef} className={`reorder-list${drag ? ' dragging' : ''}`}>
      {items.map((i, n) => {
        const moving = drag?.id === i.id;
        const cls = ['reorder-row', moving ? 'moving' : '', target === n ? 'drop-before' : '', target === items.length && n === items.length - 1 ? 'drop-after' : '']
          .filter(Boolean)
          .join(' ');
        return (
          <div key={i.id} data-row className={cls} style={moving ? { transform: `translateY(${drag.dy}px)` } : undefined}>
            <span
              className="reorder-handle"
              aria-hidden
              title="Drag to move"
              onPointerDown={(e) => grab(e, i.id, n)}
              onPointerMove={follow}
              onPointerUp={drop}
              onPointerCancel={() => setDrag(undefined)}
            >
              {Icon.grip}
            </span>
            <span className="block-pic">{pictureFor(i)}</span>
            <b className="grow">{nameOf(i)}</b>
            <button type="button" className="icon-btn sm" aria-label={`Move ${nameOf(i)} up`} disabled={n === 0} onClick={() => onMove(i.id, n - 1)}>
              {Icon.chevUp}
            </button>
            <button
              type="button"
              className="icon-btn sm"
              aria-label={`Move ${nameOf(i)} down`}
              disabled={n === items.length - 1}
              onClick={() => onMove(i.id, n + 2)}
            >
              {Icon.chevDown}
            </button>
          </div>
        );
      })}
      <p className="sub">The routine keeps the new order.</p>
    </div>
  );
}

/* ── The routine screen: the day's exercises, nothing to type ── */

export function RoutineList({
  workout: w,
  routine,
  title,
  space,
  activity,
  exercises,
  sets,
  onStart,
  locked,
}: {
  /** The session, once there is one. Before that the routine's own list is shown. */
  workout?: Workout;
  routine?: Routine;
  title: string;
  space?: Space;
  activity?: ActivityKey;
  exercises: Exercise[];
  sets: SetEntry[];
  /** Begin the session, giving back its id: called on the first tap of an exercise. */
  onStart?: () => Promise<string | undefined>;
  /** A day still to come: shown, but not started. */
  locked?: boolean;
}) {
  const nav = useNavigate();
  const back = useBack('/');
  const timer = useTimer();
  const { confirm, toast } = useFeedback();
  const ask = useAskClaude();
  const [sheet, setSheet] = useState<'wrap' | 'details' | 'pick' | 'swap'>();
  const [editList, setEditList] = useState(false);
  const [swapping, setSwapping] = useState<string>();
  const exerciseById = new Map(exercises.map((e) => [e.id, e]));
  const items = (w?.items ?? routine?.items ?? []).filter((i) => exerciseById.has(i.exerciseId));
  const entriesFor = (i: RoutineItem) => sets.filter((s) => s.itemId === i.id);
  const nameOf = (i: RoutineItem) => exerciseById.get(i.exerciseId)?.name ?? 'Exercise';
  const live = !w || w.status === 'in_progress';

  const [ordering, setOrdering] = useState(false);
  const canOrder = items.length > 1 && !!(w || routine);
  /**
   * Move an exercise to a gap in the list shown. Exercises whose details have gone are not
   * shown, so the gap is turned into one in the full list first.
   */
  const reorder = (itemId: string, at: number) => {
    const full = w?.items ?? routine?.items ?? [];
    const gap = at < items.length ? full.findIndex((i) => i.id === items[at].id) : full.length;
    void reorderItems({ workoutId: w?.id, routineId: w ? w.routineId : routine?.id }, itemId, gap);
  };

  // On the wrap-up, say what this session beat.
  const beaten = useLiveQuery(async () => {
    if (sheet !== 'wrap' || !w) return [];
    const ids = [...new Set(w.items.map((i) => i.exerciseId))];
    const [workouts, history] = await Promise.all([db.workouts.toArray(), db.sets.where('exerciseId').anyOf(ids).toArray()]);
    return newRecords({ workouts, sets: history, tracks: [] }, w.id, exercises.filter((e) => ids.includes(e.id)));
  }, [sheet, w?.id, sets.length]);

  const open = async (item: RoutineItem) => {
    if (locked) return;
    const id = w?.id ?? (await onStart?.());
    if (id) nav(`/workout/${id}/exercise/${item.id}`);
  };

  const patch = (changes: Partial<Workout>) => (w ? db.workouts.update(w.id, changes) : Promise.resolve(0));
  const elapsedMin = w ? Math.round((Date.now() - w.startedAt) / 60000) : 0;
  const suggestMinutes = elapsedMin >= 1 && elapsedMin <= 240 ? elapsedMin : undefined;

  const finish = async (status: 'done' | 'skipped') => {
    const id = w?.id ?? (await onStart?.());
    if (!id) return;
    if (timer.active && timer.name === REST_TIMER) timer.stop();
    const current = await db.workouts.get(id);
    await db.workouts.update(id, { status, minutes: status === 'done' ? (current?.minutes ?? suggestMinutes) : current?.minutes });
    setSheet(undefined);
    back();
  };

  const setDate = async (date: string) => {
    if (!w) return;
    await db.transaction('rw', db.workouts, db.sets, async () => {
      await db.workouts.update(w.id, { date });
      await db.sets.where('workoutId').equals(w.id).modify({ date });
    });
  };

  const loggedLine = (i: RoutineItem) => {
    const n = loggedSets(entriesFor(i)).length;
    return n ? `The ${n} set${n === 1 ? '' : 's'} logged for ${nameOf(i)} will be removed.` : '';
  };
  const sureAbout = async (i: RoutineItem, heading: string, action: string) => {
    const line = loggedLine(i);
    return !line || confirm({ title: heading, body: line, action, danger: true });
  };

  /**
   * Swapping, adding or removing an exercise asks whether the routine should change too, when
   * `routineChoice` says it can (`docs/plans/routine-from-day.md`); otherwise it is for today
   * only, as before, with the old warning when sets would be lost. Gives back whether to change
   * the routine as well, or undefined when the person backed out.
   */
  const todayOrRoutine = async (kind: ListChange, change: string, i?: RoutineItem): Promise<boolean | undefined> => {
    if (!routineChoice(w, routine, i?.id, kind)) {
      if (i && !(await sureAbout(i, `${change}?`, kind === 'remove' ? 'Remove exercise' : 'Swap exercise'))) return undefined;
      return false;
    }
    const body = [change + '.', i ? loggedLine(i) : ''].filter(Boolean).join('\n');
    const choice = await confirm({ title: 'Make this change to the routine?', body, action: 'Today only', second: 'Routine too' });
    return choice && choice === 'second';
  };
  const done = (routineChanged: boolean) => routineChanged && toast('Routine updated.');

  const dropItem = async (i: RoutineItem) => {
    if (!w) return;
    const too = await todayOrRoutine('remove', `Remove ${nameOf(i)}`, i);
    if (too !== undefined) done(await removeExercise(w.id, i.id, too));
  };
  const remove = async () => {
    if (!w) return;
    const ok = await confirm({
      title: 'Delete this session?',
      body: 'Everything logged in it is removed. This cannot be undone.',
      action: 'Delete session',
      danger: true,
    });
    if (ok) {
      await deleteWorkout(w.id);
      back();
    }
  };

  // Only the name and its picture: sets, weights and last time are on the exercise's own screen
  // (design review, question 2). A finished one is ticked; a day still to come cannot be opened.
  const rowFor = (i: RoutineItem) => {
    const ex = exerciseById.get(i.exerciseId)!;
    const done = !!w && itemFinished(w, i, entriesFor(i));
    const body = (
      <>
        <span className="block-pic">{ExercisePicture[pictureOf(ex)]}</span>
        <b className="grow">{ex.name}</b>
        {done ? <span className="block-mark">{Icon.check}</span> : !locked && Icon.chevRight}
      </>
    );
    const label = `${ex.name}${done ? ', finished' : ''}`;
    return locked ? (
      <div key={i.id} className={`ex-row${done ? ' done' : ''}`} aria-label={label}>
        {body}
      </div>
    ) : (
      <button key={i.id} type="button" className={`ex-row${done ? ' done' : ''}`} aria-label={label} onClick={() => void open(i)}>
        {body}
      </button>
    );
  };

  // Exercises on their own share one list card; a superset or circuit gets a card of its own
  // under a small label, so the ones done in turn stay together.
  const runs = runsOf(items);
  const chunks: RoutineItem[][][] = [];
  for (const run of runs) {
    const prev = chunks[chunks.length - 1];
    if (run.length === 1 && prev && prev[0].length === 1) prev.push(run);
    else chunks.push([run]);
  }

  // Set-up (what it is, where, the order) lives behind "⋯"; the screen is the list to pick from.
  const status = w && w.status !== 'in_progress' ? `${w.status === 'done' ? 'Done' : 'Skipped'} ${niceDate(w.date)}` : locked ? 'Coming up' : '';
  const about = [activity && activityLabel(activity), space?.name].filter(Boolean).join(' · ');

  return (
    <div className="session routine" style={{ ['--space' as string]: displayColour(space?.color) }}>
      <header className="s-head">
        <button className="icon-btn" aria-label="Back" onClick={back}>
          {Icon.back}
        </button>
        <div className="mid">
          <h1>{title}</h1>
          {status && <small className={w?.status === 'done' ? 'ok' : undefined}>{status}</small>}
        </div>
        {ordering ? (
          <button type="button" className="s-done" onClick={() => setOrdering(false)}>
            Done
          </button>
        ) : (
          (w || canOrder) && (
            <button className="icon-btn" aria-label={w ? 'Session details' : 'Routine options'} onClick={() => setSheet('details')}>
              {Icon.more}
            </button>
          )
        )}
      </header>

      <div className="s-body top">
        <RestBar />
        <TimerBar />

        {!items.length && (w?.prescription ?? routine?.description) && <p className="prescription">{w?.prescription ?? routine?.description}</p>}

        {ordering && canOrder ? (
          <ReorderList
            items={items}
            nameOf={nameOf}
            pictureFor={(i) => ExercisePicture[pictureOf(exerciseById.get(i.exerciseId)!)]}
            onMove={reorder}
          />
        ) : (
          chunks.map((chunk) =>
            chunk[0].length > 1 ? (
              <section key={chunk[0][0].id} className="ex-group">
                <div className="section-label">{chunk[0].length > 2 ? 'Circuit' : 'Superset'}</div>
                <div className="list">{chunk[0].map(rowFor)}</div>
              </section>
            ) : (
              <div key={chunk[0][0].id} className="list">
                {chunk.map((run) => rowFor(run[0]))}
              </div>
            ),
          )
        )}

        {w && <TrackSummary workout={w} />}
      </div>

      {live && !locked && (
        <div className="s-foot">
          <button className="btn primary big block" onClick={() => setSheet('wrap')}>
            Finish session
          </button>
        </div>
      )}

      {sheet === 'wrap' && (
        <Sheet title="How did it go?" onClose={() => setSheet(undefined)}>
          {beaten && beaten.length > 0 && (
            <div className="card stack records-card">
              <b>New personal best{beaten.length === 1 ? '' : 's'}</b>
              {beaten.map((line) => (
                <span key={line} className="sub">
                  {line}
                </span>
              ))}
            </div>
          )}
          <div className="ask">
            <h2>How hard was it?</h2>
            <Chips className="five" options={RPE} value={w?.rpe as (typeof RPE)[number] | undefined} onChange={(v) => patch({ rpe: v })} />
          </div>
          <div className="ask">
            <h2>How is your back?</h2>
            <Chips
              className="two"
              options={BACK_OPTIONS}
              value={w?.backResponse as (typeof BACK_OPTIONS)[number] | undefined}
              onChange={(v) => patch({ backResponse: v })}
            />
          </div>
          {w && (
            <label className="ask">
              <span className="q">Notes</span>
              <textarea
                className="input"
                defaultValue={w.notes ?? ''}
                placeholder="Notes for next time"
                onBlur={(e) => patch({ notes: e.target.value.trim() || undefined })}
              />
            </label>
          )}
          <button className="btn primary big block" onClick={() => finish('done')}>
            Save session
          </button>
        </Sheet>
      )}

      {/* Before a session has started, "⋯" offers only what it is and the order. */}
      {sheet === 'details' && !w && (
        <Sheet title={title} onClose={() => setSheet(undefined)}>
          {about && <p className="sub">{about}</p>}
          {canOrder && (
            <button
              className="btn"
              onClick={() => {
                setSheet(undefined);
                setOrdering(true);
              }}
            >
              Reorder exercises
            </button>
          )}
        </Sheet>
      )}

      {sheet === 'details' && w && (
        <Sheet
          title={w.title}
          onClose={() => {
            setSheet(undefined);
            setEditList(false);
          }}
        >
          {about && <p className="sub">{about}</p>}
          {items.length > 0 && w.prescription && <p className="prescription">{w.prescription}</p>}

          {w.status !== 'in_progress' && (
            <>
              <div className="grid-2">
                <Field label="Time (min)">
                  <NumInput ariaLabel="Minutes" unit="min" value={w.minutes} onCommit={(v) => patch({ minutes: v })} />
                </Field>
                <Field label="Date">
                  <input type="date" value={w.date} max={isoDate()} onChange={(e) => e.target.value && setDate(e.target.value)} />
                </Field>
              </div>
              <div className="field">
                <span>Effort (RPE)</span>
                <Chips className="five" options={RPE} value={w.rpe as (typeof RPE)[number] | undefined} onChange={(v) => patch({ rpe: v })} />
              </div>
              <div className="field">
                <span>Back response</span>
                <Chips
                  className="two"
                  options={BACK_OPTIONS}
                  value={w.backResponse as (typeof BACK_OPTIONS)[number] | undefined}
                  onChange={(v) => patch({ backResponse: v })}
                />
              </div>
              <Field label="Notes">
                <textarea
                  defaultValue={w.notes ?? ''}
                  placeholder="Notes for next time"
                  onBlur={(e) => patch({ notes: e.target.value.trim() || undefined })}
                />
              </Field>
              {w.autoClosed && <p className="sub">Closed by the app at the end of its day.</p>}
            </>
          )}

          {items.length > 0 && (
            <>
              <SectionTitle action={<button onClick={() => setEditList((v) => !v)}>{editList ? 'Done' : 'Change'}</button>}>
                Exercises
              </SectionTitle>
              {editList && (
                <div className="card flush">
                  {items.map((i, n) => (
                    <div key={i.id} className="row tools">
                      <div className="grow">
                        <div className="title">{nameOf(i)}</div>
                      </div>
                      <button className="icon-btn sm" aria-label={`Move ${nameOf(i)} up`} disabled={n === 0} onClick={() => moveItem(w.id, i.id, -1)}>
                        {Icon.chevUp}
                      </button>
                      <button
                        className="icon-btn sm"
                        aria-label={`Move ${nameOf(i)} down`}
                        disabled={n === items.length - 1}
                        onClick={() => moveItem(w.id, i.id, 1)}
                      >
                        {Icon.chevDown}
                      </button>
                      <button
                        className="icon-btn sm"
                        aria-label={`Swap ${nameOf(i)} for another exercise`}
                        onClick={() => {
                          setSwapping(i.id);
                          setSheet('swap');
                        }}
                      >
                        {Icon.swap}
                      </button>
                      <button className="icon-btn sm danger" aria-label={`Remove ${nameOf(i)}`} onClick={() => dropItem(i)}>
                        {Icon.trash}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          {w.status === 'in_progress' && (
            <Field label="Date">
              <input type="date" value={w.date} max={isoDate()} onChange={(e) => e.target.value && setDate(e.target.value)} />
            </Field>
          )}
          <div className="grid-2">
            <button className="btn" onClick={() => setSheet('pick')}>
              Add exercise
            </button>
            {canOrder && (
              <button
                className="btn"
                onClick={() => {
                  setSheet(undefined);
                  setEditList(false);
                  setOrdering(true);
                }}
              >
                Reorder
              </button>
            )}
            {items.length > 0 && (
              <button className="btn" onClick={() => void patch({ logStyle: w.logStyle === 'sets' ? 'session' : 'sets' })}>
                {w.logStyle === 'sets' ? 'Tick-off list' : 'Log set by set'}
              </button>
            )}
            {w.status !== 'in_progress' && (
              <button className="btn" onClick={() => void patch({ status: 'in_progress', autoClosed: undefined })}>
                Reopen
              </button>
            )}
            {!w.routineId && items.length > 0 && (
              <button
                className="btn"
                onClick={async () => {
                  const r = routineFromWorkout(w, await db.routines.where('spaceId').equals(w.spaceId).count());
                  await db.routines.add(r);
                  nav(`/routine/${r.id}`);
                }}
              >
                Save as routine
              </button>
            )}
            <button className="btn" onClick={() => ask(() => buildWorkoutContext(db, w))}>
              Ask Claude
            </button>
            <Link className="btn" to={`/track/${w.id}`}>
              Track with GPS
            </Link>
            {w.status !== 'in_progress' && <GpxImport workout={w} label="Add a GPX route" />}
            {w.programmeId && w.status === 'in_progress' && (
              <button className="btn" onClick={() => finish('skipped')}>
                Skip session
              </button>
            )}
          </div>
          <button className="btn ghost danger" onClick={remove}>
            Delete session
          </button>
        </Sheet>
      )}

      {sheet === 'pick' && w && (
        <ExercisePicker
          spaceId={w.spaceId}
          onClose={() => setSheet('details')}
          onPick={async (e) => {
            setSheet(undefined);
            const too = await todayOrRoutine('add', `Add ${e.name}`);
            if (too !== undefined) done((await addExercise(w.id, e.id, too)).routine);
          }}
        />
      )}

      {sheet === 'swap' && swapping && w && (
        <ExercisePicker
          spaceId={w.spaceId}
          title="Swap exercise"
          onClose={() => setSheet('details')}
          onPick={async (e) => {
            const target = items.find((i) => i.id === swapping);
            setSheet('details');
            if (!target || target.exerciseId === e.id) return;
            const too = await todayOrRoutine('swap', `Swap ${nameOf(target)} for ${e.name}`, target);
            if (too !== undefined) done(await swapExercise(w.id, target.id, e.id, too));
          }}
        />
      )}
    </div>
  );
}

/* ── The exercise screen: the only place with inputs ──────── */

export function ExerciseFlow({
  workout: w,
  startId,
  space,
  sets,
  exercises,
}: {
  workout: Workout;
  /** The exercise opened. A superset moves between its exercises here, without leaving the screen. */
  startId: string;
  space?: Space;
  sets: SetEntry[];
  exercises: Exercise[];
}) {
  const timer = useTimer();
  const { toast } = useFeedback();
  const savedHint = useSavedHint();
  // A one-exercise session has no list to go back to (Today opens the exercise directly).
  const back = useBack(w.items.length === 1 ? '/' : `/workout/${w.id}`);
  const exerciseById = new Map(exercises.map((e) => [e.id, e]));
  const items = w.items.filter((i) => exerciseById.has(i.exerciseId));
  const entriesFor = (item: RoutineItem) => sets.filter((s) => s.itemId === item.id);
  const complete = (item: RoutineItem) => setsDone(item, entriesFor(item)) >= setCount(item, entriesFor(item));
  const [currentId, setCurrentId] = useState(startId);
  const [timerSheet, setTimerSheet] = useState<TimerSheet>();
  // The exercise's ⓘ sheet (logging set by set): everything not needed for the next set.
  const [info, setInfo] = useState(false);
  const presets = usePresets();
  const run = useMethodRun();
  const live = w.status === 'in_progress';

  // A finished rest ends itself, so the next set is simply waiting.
  const restOver = timer.active && timer.name === REST_TIMER && !!timer.position?.done;
  const stopTimer = timer.stop;
  useEffect(() => {
    if (restOver) stopTimer();
  }, [restOver, stopTimer]);

  const item = items.find((i) => i.id === currentId) ?? items.find((i) => i.id === startId);
  const exercise = item && exerciseById.get(item.exerciseId);
  if (!item || !exercise) {
    return (
      <div className="session">
        <header className="s-head">
          <button className="icon-btn" aria-label="Back" onClick={back}>
            {Icon.back}
          </button>
        </header>
        <div className="s-body top">
          <div className="empty">This exercise is no longer in the session.</div>
        </div>
      </div>
    );
  }

  const nameOf = (i: RoutineItem) => exerciseById.get(i.exerciseId)?.name ?? 'Exercise';
  const group = item.group ? items.filter((i) => i.group === item.group) : [item];
  const groupNote = group.length > 1 ? `${group.length > 2 ? 'Circuit' : 'Superset'}, ${group.indexOf(item) + 1} of ${group.length}` : undefined;
  const restFor = (i: RoutineItem) => i.rest ?? group.find((g) => g.rest)?.rest;

  // An attached EMOM, AMRAP or intervals timer, on an exercise with no format of its own, is its format
  // (the owner's answer, 2 December 2026); saved only when a round is logged or the sheet changed.
  const preset = presets && attachedTimer(exercise, presets);
  const inGroup = group.length > 1;
  const pin = timerMethod(item, preset, inGroup);
  const plan = pin ? asTimed(item, pin) : item;
  // The header's one-tap timer button stays for a countdown or stopwatch, and for any timer that
  // cannot be the format (in a superset, or on a ladder). An EMOM, AMRAP or intervals timer that
  // is the format runs from the screen's Start instead.
  const fromTimer = preset && formatFromTimer(preset);
  const timerIsFormat = !!pin || (!!fromTimer && isTimed(formatOf(item)));
  const leaveTimer = async () => {
    await attachTimer(exercise.id, undefined);
    if (preset) toast(`${preset.name} detached from ${exercise.name}.`);
  };
  const turnNext = group.slice(group.indexOf(item) + 1).find((i) => !complete(i));

  const changeRest = async (i: RoutineItem, by: number) => {
    const next = Math.min(600, Math.max(0, (restFor(i) ?? 0) + by)) || undefined;
    const saved = await setItemRest(w.id, i.id, next);
    if (!saved) toast(`${next ? `Rest ${formatSeconds(next)}` : 'No rest'} for this session.`);
    else await savedHint(true);
  };

  /** What follows a set (`src/lib/afterSet.ts`): the Log button's words and `afterSet` both use it. */
  const follows = (more: boolean) =>
    whatFollows({
      turnNext: turnNext && nameOf(turnNext),
      more,
      othersLeft: group.some((i) => i.id !== item.id && !complete(i)),
      rest: restFor(item),
      live,
    });

  /** After a set: the next exercise in the round, or rest and go again. Finishing is left to you. */
  const afterSet = (more: boolean) => {
    const next = follows(more);
    if (next.kind === 'turn' && turnNext) {
      setCurrentId(turnNext.id);
      return;
    }
    const again = group.find((i) => (i.id === item.id ? more : !complete(i)));
    if (next.kind === 'done' || !again) return;
    if (next.kind === 'rest') timer.start(countdownPhases(next.seconds), REST_TIMER, undefined, undefined, exercisePath(w.id, again.id));
    setCurrentId(again.id);
  };

  /** Tick the exercise (and the rest of its superset) and go back to the list, resting on the way if due. */
  const finishExercise = async () => {
    const fresh = await db.workouts.get(w.id);
    const ticked = new Set(fresh?.checked ?? []);
    for (const g of group) ticked.add(g.id);
    await db.workouts.update(w.id, { checked: [...ticked] });
    // A session of one exercise has no list to finish it from (Today opens the exercise
    // directly), so finishing the exercise finishes the session, with its minutes as on the list.
    if (live && w.items.length === 1) {
      const minutes = Math.round((Date.now() - w.startedAt) / 60000);
      await db.workouts.update(w.id, { status: 'done', minutes: fresh?.minutes ?? (minutes >= 1 && minutes <= 240 ? minutes : undefined) });
      if (timer.active && timer.name === REST_TIMER) timer.stop();
      back();
      return;
    }
    const rest = restFor(item);
    const othersLeft = items.some((i) => !group.includes(i) && !ticked.has(i.id) && !complete(i));
    if (rest && live && othersLeft && !(timer.active && timer.name === REST_TIMER)) timer.start(countdownPhases(rest), REST_TIMER);
    back();
  };

  return (
    <div className="session" style={{ ['--space' as string]: displayColour(space?.color) }}>
      <header className="s-head">
        <button className="icon-btn" aria-label={w.items.length === 1 ? 'Back' : `Back to ${w.title}`} onClick={back}>
          {Icon.back}
        </button>
        {w.logStyle === 'sets' ? (
          // Logging set by set: back and ⓘ (design review step 3); the name is on the page. An
          // exercise with a timer attached (an EMOM, say) keeps its one-tap timer button here: the
          // owner asked on 2 December 2026 that it is not hidden under ⓘ. Adding one stays under ⓘ.
          <>
            <div className="mid">{groupNote && <small>{groupNote}</small>}</div>
            {preset && !timerIsFormat && (
              <ExerciseTimerButton exercise={exercise} presets={presets} onSheet={setTimerSheet} />
            )}
            <button className="icon-btn" aria-label={`About ${exercise.name}`} onClick={() => setInfo(true)}>
              {Icon.info}
            </button>
          </>
        ) : (
          <>
            <div className="mid">
              <b>{w.title}</b>
              {groupNote && <small>{groupNote}</small>}
            </div>
            {/* An exercise with its own EMOM, AMRAP or Intervals starts it from its timer card. */}
            {!item.method && <ExerciseTimerButton exercise={exercise} presets={presets} onSheet={setTimerSheet} />}
          </>
        )}
      </header>

      {/* This exercise's own run shows as the ring, not the bar. */}
      <TimerBar hideOwner={run?.itemId === item.id && run.workoutId === w.id ? run.id : undefined} />

      {w.logStyle === 'sets' ? (
        <FocusExercise
          key={item.id}
          workout={w}
          item={plan}
          pin={pin}
          inGroup={inGroup}
          onLeaveTimer={() => void leaveTimer()}
          exercise={exercise}
          entries={entriesFor(item)}
          onFinish={() => void finishExercise()}
          onAddSet={async () => {
            await addSet(w.id, item.id);
            await savedHint(await writeBack(w.id, item.id));
          }}
          onPlanChanged={async () => savedHint(await writeBack(w.id, item.id))}
          onSetDone={afterSet}
          groupNote={groupNote}
          info={info}
          onInfo={setInfo}
          after={follows}
          rest={restFor(item)}
          onRest={(by) => void changeRest(item, by)}
          timerRow={(close) => (
            <ExerciseTimerRow
              exercise={exercise}
              presets={presets ?? []}
              onChange={() => {
                close();
                setTimerSheet('choose');
              }}
              onStart={close}
            />
          )}
        />
      ) : (
        // A tick-off session: nothing to type, only what to do.
        <>
          <TickOffExercise exercise={exercise} item={item} presets={presets ?? []} onChangeTimer={() => setTimerSheet('choose')} />
          <div className="s-foot">
            <button className="btn primary big block" onClick={() => void finishExercise()}>
              Finish exercise
              {Icon.check}
            </button>
          </div>
        </>
      )}

      <ExerciseTimerSheets exercise={exercise} presets={presets ?? []} sheet={timerSheet} onSheet={setTimerSheet} />
    </div>
  );
}
