/**
 * The exercise's format: the pill under its name and the sheet it opens
 * (`docs/plans/exercise-methods.md`, steps 2 to 5). The sheet offers all five formats: Sets,
 * Ladder, EMOM, AMRAP and Intervals. A ladder is done with rest between rungs or straight through
 * (`docs/plans/continuous-ladder.md`). Edit routine uses the same fields (`FormatFields`, inside
 * its exercise sheet) and the wide routine table the same sheet, so the fields only report
 * changes and leave saving them to the screen that shows them.
 */
import { useEffect, useState } from 'react';
import type { ExerciseMethod, Measure, RoutineItem } from '../db/schema';
import { parseLadder } from '../lib/logging';
import { formatSeconds } from '../db/queries';
import {
  CAP_MAX,
  FIRST_METHOD,
  FORMATS,
  FORMAT_NAME,
  LADDER_MAX,
  LENGTH_MAX,
  ROUNDS_MAX,
  asTimed,
  isTimed,
  runLength,
  stepCap,
  type Format,
  asLadder,
  asSets,
  asStraight,
  firstLadder,
  formatLabel,
  formatOf,
  isStraight,
  ladderFits,
  ladderRungs,
  ladderTotal,
  withRungs,
  ladderReps,
  ladderShape,
  type LadderShape,
} from '../lib/method';
import { Field, Icon, Sheet } from '../ui';

const SHAPES: { key: LadderShape; name: string }[] = [
  { key: 'down', name: 'Down' },
  { key: 'up', name: 'Up' },
  { key: 'upDown', name: 'Up and down' },
];

/** A ladder's builder: its shape (none for a custom one), Low and High. */
interface Build {
  shape: LadderShape | undefined;
  low: number;
  high: number;
}

/** Read a ladder's builder back from its targets; a custom one keeps its ends as Low and High. */
function buildOf(reps: number[]): Build {
  const read = ladderShape(reps);
  return read !== 'custom' ? read : { shape: undefined, low: Math.min(...reps), high: Math.max(...reps) };
}

/**
 * A length one tap longer or shorter: 5 seconds at a time under a minute, 15 from a minute up, so
 * both 0:10 and 1:30 are a few taps away. Never under `min` nor over 10 minutes.
 */
export function stepLength(seconds: number, dir: 1 | -1, min = 5): number {
  const step = dir > 0 ? (seconds >= 60 ? 15 : 5) : seconds > 60 ? 15 : 5;
  return Math.min(LENGTH_MAX, Math.max(min, seconds + dir * step));
}

/** A length for the sheet: "0:10", "1:00", or "none" for no rest. */
const lengthText = (s: number) => (s > 0 ? formatSeconds(s) : 'none');

/** The one line under the exercise's name: "Sets · 3 × 8 · rest 1:30 ⌄". Tapping it opens the sheet. */
export function FormatPill({ item, rest, onOpen, disabled }: { item: RoutineItem; rest?: number; onOpen: () => void; disabled?: boolean }) {
  // The rest shown is the one the screen uses, which in a superset may come from the group.
  const label = formatLabel({ ...item, rest });
  return (
    <button type="button" className="format-pill" aria-label={disabled ? `Format: ${label}` : `Format: ${label}. Change`} disabled={disabled} onClick={onOpen}>
      <span>{label}</span>
      {Icon.chevDown}
    </button>
  );
}

/** One number with small − and + beside it: "Sets 3", "Rest 1:30", "Low 1". */
function PlusMinus({
  name,
  value,
  less,
  more,
  onLess,
  onMore,
  canLess = true,
  canMore = true,
}: {
  name: string;
  value: string;
  less: string;
  more: string;
  onLess: () => void;
  onMore: () => void;
  canLess?: boolean;
  canMore?: boolean;
}) {
  return (
    <div className="rest-row">
      <span>
        {name} <b>{value}</b>
      </span>
      <div className="mini-pm">
        <button type="button" aria-label={less} disabled={!canLess} onClick={onLess}>
          {Icon.minus}
        </button>
        <button type="button" aria-label={more} disabled={!canMore} onClick={onMore}>
          {Icon.plus}
        </button>
      </div>
    </div>
  );
}

/** What the format's fields are given: the exercise, and where to report each change. */
export interface FormatProps {
  item: RoutineItem;
  measure: Measure;
  /** Sets shown on the screen: the plan, or more if more were logged. */
  sets: number;
  /** Rest between sets, in seconds (in a superset, possibly the group's). */
  rest?: number;
  /** Each side cannot change once a set is logged: those sets were saved per side, or not. */
  sidesFixed: boolean;
  /** EMOM, AMRAP and Intervals are offered (not inside a superset or circuit). */
  timedOffered: boolean;
  /**
   * Asked before switching format, with the exercise as it would become and the name of what is
   * chosen ("EMOM", "Straight through"): switching between two that save differently, with
   * something logged, asks to clear it first. Gives back whether to go ahead.
   */
  onSwitch: (next: RoutineItem, name: string) => Promise<boolean>;
  /** Change the exercise's plan (format, ladder, sides). */
  onItem: (change: (i: RoutineItem) => RoutineItem) => void;
  onAddSet: () => void;
  /** Take the last set away (asks first if it has something logged). */
  onRemoveSet: () => void;
  /** Lengthen or shorten the rest, by seconds. */
  onRest: (by: number) => void;
  /** Under Ladder, a field to type any ladder ("3, 5, 7, 10"): Edit routine only. */
  typedLadder?: boolean;
}

/** The format sheet: the five formats and the chosen one's few numbers. */
export function FormatSheet({ onClose, ...props }: FormatProps & { onClose: () => void }) {
  return (
    <Sheet title="Format" onClose={onClose}>
      <FormatFields {...props} />
    </Sheet>
  );
}

/** The format's fields without a sheet around them, for Edit routine's exercise sheet. */
export function FormatFields({
  item,
  measure,
  sets,
  rest,
  sidesFixed,
  timedOffered,
  onSwitch,
  onItem,
  onAddSet,
  onRemoveSet,
  onRest,
  typedLadder,
}: FormatProps) {
  const format = formatOf(item);
  const ladder = format === 'ladder';
  // Ladder only for exercises counted in reps; EMOM, AMRAP and Intervals not inside a superset or
  // circuit, whose turn-taking a clock would fight.
  const offered = FORMATS.filter(
    (f) => f === 'sets' || (f === 'ladder' ? ladderFits(measure) : timedOffered || f === format),
  );
  const method = item.method;
  /** Change the timed method's numbers, from the stored one so quick taps all count. */
  const tune = (kind: ExerciseMethod['kind'], step: (m: ExerciseMethod) => ExerciseMethod) =>
    onItem((i) => (i.method?.kind === kind ? asTimed(i, step(i.method)) : i));

  // The ladder's builder, read back from its targets. A typed ladder the builder could not make
  // (3 5 7 10) is shown as it is, with Low and High from its ends, until the builder is touched.
  const straight = isStraight(item);
  const reps = ladderRungs(item);
  const custom = ladder && ladderShape(reps) === 'custom';
  const build = buildOf(reps);
  /**
   * Change Low, High or the shape. Worked out from the stored ladder (`i`), not the one on screen,
   * so two quick taps on − count twice. Always at least two rungs: one would read back as Sets.
   */
  const rebuild = (step: (b: Build) => Partial<Build>) =>
    onItem((i) => {
      if (formatOf(i) !== 'ladder') return i;
      const now = buildOf(ladderRungs(i));
      const b = { ...now, ...step(now) };
      const low = Math.max(1, b.low);
      const high = Math.min(LADDER_MAX, b.high);
      // The ladder stays the kind it is: straight through keeps its times through.
      return high > low ? withRungs(i, ladderReps(low, high, b.shape ?? 'down')) : i;
    });

  /**
   * Rest between rungs or Straight through. They save differently (a set per rung, or one total
   * each time through), so with something logged the screen asks before clearing it.
   */
  const chooseKind = async (through: boolean) => {
    if (through === straight) return;
    const change = through ? (i: RoutineItem) => asStraight(i) : (i: RoutineItem) => asLadder(i, ladderRungs(i));
    if (!(await onSwitch(change(item), through ? 'Straight through' : 'Rest between rungs'))) return;
    onItem((i) => (formatOf(i) === 'ladder' ? change(i) : i));
  };

  /** The change a format makes to the exercise. */
  const changeTo = (f: Format): ((i: RoutineItem) => RoutineItem) => {
    if (f === 'amrap') return (i) => asTimed(i, FIRST_METHOD.amrap);
    if (f === 'emom' || f === 'intervals') {
      // From one timed format to the other, the rounds stay.
      return (i) => asTimed(i, { ...FIRST_METHOD[f], ...(i.method && i.method.kind !== 'amrap' ? { rounds: i.method.rounds } : {}) });
    }
    if (f === 'sets') return asSets;
    const start = firstLadder(item);
    // A one-rung ladder would read back as Sets: start with two rungs at least.
    return (i) => asLadder(i, ladderReps(start.low, Math.max(start.high, start.low + 1), start.shape));
  };

  const choose = async (f: Format) => {
    if (f === format) return;
    const change = changeTo(f);
    if (!(await onSwitch(change(item), FORMAT_NAME[f]))) return;
    onItem(change);
  };

  const setsRow = (
    <PlusMinus
      name="Sets"
      value={String(sets)}
      less="Remove the last set"
      more="Add a set"
      canLess={sets > 1}
      onLess={onRemoveSet}
      onMore={onAddSet}
    />
  );

  const restRow = (
    <PlusMinus
      name="Rest"
      value={rest ? formatSeconds(rest) : 'none'}
      less="15 seconds less rest"
      more="15 seconds more rest"
      canLess={!!rest}
      onLess={() => onRest(-15)}
      onMore={() => onRest(15)}
    />
  );

  const sidesRow = (
    <label className="inline format-sides">
      <input
        type="checkbox"
        checked={!!item.eachSide}
        disabled={sidesFixed}
        onChange={(e) => {
          const on = e.target.checked;
          onItem((i) => ({ ...i, eachSide: on || undefined }));
        }}
      />
      <span>
        {ladder ? 'Each side, left and right on each rung' : 'Each side, left then right'}
        {sidesFixed && <small>Fixed once a set is logged</small>}
      </span>
    </label>
  );

  return (
    <>
      {offered.length > 1 && (
        <div className="seg format-seg" role="group" aria-label="Format">
          {offered.map((f) => (
            <button key={f} type="button" className={f === format ? 'on' : undefined} aria-pressed={f === format} onClick={() => void choose(f)}>
              {FORMAT_NAME[f]}
            </button>
          ))}
        </div>
      )}

      {method && isTimed(format) ? (
        <TimedRows method={method} tune={tune} />
      ) : ladder ? (
        <>
          <div className="plan-row">
            <PlusMinus
              name="Low"
              value={String(build.low)}
              less="Lower the bottom rung"
              more="Raise the bottom rung"
              canLess={build.low > 1}
              canMore={build.low + 1 < build.high}
              onLess={() => rebuild((b) => ({ low: b.low - 1 }))}
              onMore={() => rebuild((b) => ({ low: b.low + 1 }))}
            />
            <PlusMinus
              name="High"
              value={String(build.high)}
              less="Lower the top rung"
              more="Raise the top rung"
              canLess={build.high - 1 > build.low}
              canMore={build.high < LADDER_MAX}
              onLess={() => rebuild((b) => ({ high: b.high - 1 }))}
              onMore={() => rebuild((b) => ({ high: b.high + 1 }))}
            />
          </div>
          <div className="seg format-seg" role="group" aria-label="Ladder shape">
            {SHAPES.map((s) => (
              <button
                key={s.key}
                type="button"
                className={s.key === build.shape ? 'on' : undefined}
                aria-pressed={s.key === build.shape}
                onClick={() => rebuild(() => ({ shape: s.key }))}
              >
                {s.name}
              </button>
            ))}
          </div>
          <div className="seg format-seg" role="group" aria-label="Rest in the ladder">
            {[false, true].map((through) => (
              <button
                key={String(through)}
                type="button"
                className={through === straight ? 'on' : undefined}
                aria-pressed={through === straight}
                onClick={() => void chooseKind(through)}
              >
                {through ? 'Straight through' : 'Rest between rungs'}
              </button>
            ))}
          </div>
          <p className="format-result" aria-live="polite">
            {custom ? `Custom: ${reps.join(' ')}` : reps.join(' ')}
            {item.eachSide ? ', each side' : ''}
            {straight ? ` · ${ladderTotal(reps, item.eachSide)} ${measure === 'rounds' ? 'rounds' : 'reps'} a set` : ''}
          </p>
          {typedLadder && (
            <TypedLadder reps={reps} label={straight ? 'Or type the rungs' : undefined} onLadder={(typed) => onItem((i) => withRungs(i, typed))} />
          )}
          {/* Straight through: the sets are the times through, and the rest comes after each one. */}
          <div className="plan-row">
            {straight && setsRow}
            {restRow}
          </div>
          {sidesRow}
        </>
      ) : (
        <>
          <div className="plan-row">
            {setsRow}
            {restRow}
          </div>
          {sidesRow}
        </>
      )}
    </>
  );
}

/**
 * Any ladder, typed: "3, 5, 7, 10". It follows the builder above it, and what is typed is kept
 * once it reads as two rungs or more (one would read back as Sets).
 */
function TypedLadder({ reps, label = 'Or type the reps of each set', onLadder }: { reps: number[]; label?: string; onLadder: (reps: number[]) => void }) {
  const shown = reps.join(', ');
  const [text, setText] = useState(shown);
  // The builder changed the ladder: show its rungs, unless they are what is typed already.
  useEffect(() => {
    setText((t) => (parseLadder(t)?.join(', ') === shown ? t : shown));
  }, [shown]);
  return (
    <Field label={label}>
      <input
        value={text}
        inputMode="numeric"
        placeholder="3, 5, 7, 10"
        onChange={(e) => {
          setText(e.target.value);
          const typed = parseLadder(e.target.value);
          if (typed && typed.length >= 2) onLadder(typed);
        }}
      />
    </Field>
  );
}

/** AMRAP's Time cap; EMOM's Rounds and Every; Intervals' Work, Rest and Rounds; and how long it takes. */
function TimedRows({
  method: m,
  tune,
}: {
  method: ExerciseMethod;
  tune: (kind: ExerciseMethod['kind'], step: (m: ExerciseMethod) => ExerciseMethod) => void;
}) {
  if (m.kind === 'amrap') {
    return (
      <>
        <div className="plan-row">
          <PlusMinus
            name="Time cap"
            value={lengthText(m.seconds)}
            less="A shorter time cap"
            more="A longer time cap"
            canLess={m.seconds > 5}
            canMore={m.seconds < CAP_MAX}
            onLess={() => tune('amrap', (x) => (x.kind === 'amrap' ? { ...x, seconds: stepCap(x.seconds, -1) } : x))}
            onMore={() => tune('amrap', (x) => (x.kind === 'amrap' ? { ...x, seconds: stepCap(x.seconds, 1) } : x))}
          />
        </div>
        <p className="format-result" aria-live="polite">
          As many as you can in {lengthText(m.seconds)}, logged as one total
        </p>
      </>
    );
  }
  const rounds = (
    <PlusMinus
      name="Rounds"
      value={String(m.rounds)}
      less="One round fewer"
      more="One round more"
      canLess={m.rounds > 1}
      canMore={m.rounds < ROUNDS_MAX}
      onLess={() => tune(m.kind, (x) => (x.kind === 'amrap' ? x : { ...x, rounds: Math.max(1, x.rounds - 1) }))}
      onMore={() => tune(m.kind, (x) => (x.kind === 'amrap' ? x : { ...x, rounds: Math.min(ROUNDS_MAX, x.rounds + 1) }))}
    />
  );
  return (
    <>
      {m.kind === 'emom' ? (
        <div className="plan-row">
          {rounds}
          <PlusMinus
            name="Every"
            value={lengthText(m.every)}
            less="A shorter interval"
            more="A longer interval"
            canLess={m.every > 5}
            canMore={m.every < LENGTH_MAX}
            onLess={() => tune('emom', (x) => (x.kind === 'emom' ? { ...x, every: stepLength(x.every, -1) } : x))}
            onMore={() => tune('emom', (x) => (x.kind === 'emom' ? { ...x, every: stepLength(x.every, 1) } : x))}
          />
        </div>
      ) : (
        <>
          <div className="plan-row">
            <PlusMinus
              name="Work"
              value={lengthText(m.work)}
              less="Shorter work"
              more="Longer work"
              canLess={m.work > 5}
              canMore={m.work < LENGTH_MAX}
              onLess={() => tune('intervals', (x) => (x.kind === 'intervals' ? { ...x, work: stepLength(x.work, -1) } : x))}
              onMore={() => tune('intervals', (x) => (x.kind === 'intervals' ? { ...x, work: stepLength(x.work, 1) } : x))}
            />
            <PlusMinus
              name="Rest"
              value={lengthText(m.rest)}
              less="Shorter rest"
              more="Longer rest"
              canLess={m.rest > 0}
              canMore={m.rest < LENGTH_MAX}
              onLess={() => tune('intervals', (x) => (x.kind === 'intervals' ? { ...x, rest: stepLength(x.rest, -1, 0) } : x))}
              onMore={() => tune('intervals', (x) => (x.kind === 'intervals' ? { ...x, rest: stepLength(x.rest, 1, 0) } : x))}
            />
          </div>
          <div className="plan-row">{rounds}</div>
        </>
      )}
      <p className="format-result" aria-live="polite">
        {m.rounds} round{m.rounds === 1 ? '' : 's'}, {runLength(m)} in all
      </p>
    </>
  );
}
