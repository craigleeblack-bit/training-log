/**
 * The exercise's format: the pill under its name and the sheet it opens
 * (`docs/plans/exercise-methods.md`, step 2). The sheet offers Sets and Ladder for now; EMOM and
 * Intervals join in step 3, AMRAP in step 4. Edit routine is to use the same sheet (step 5), so it
 * only reports changes and leaves saving them to the screen that shows it.
 */
import type { Measure, RoutineItem } from '../db/schema';
import { formatSeconds } from '../db/queries';
import {
  FORMAT_NAME,
  LADDER_MAX,
  asLadder,
  asSets,
  firstLadder,
  formatLabel,
  formatOf,
  ladderFits,
  ladderReps,
  ladderShape,
  type LadderShape,
} from '../lib/method';
import { Icon, Sheet } from '../ui';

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

/** The one line under the exercise's name: "Sets · 3 × 8 · rest 1:30 ⌄". Tapping it opens the sheet. */
export function FormatPill({ item, rest, onOpen }: { item: RoutineItem; rest?: number; onOpen: () => void }) {
  // The rest shown is the one the screen uses, which in a superset may come from the group.
  const label = formatLabel({ ...item, rest });
  return (
    <button type="button" className="format-pill" aria-label={`Format: ${label}. Change`} onClick={onOpen}>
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

export function FormatSheet({
  item,
  measure,
  sets,
  rest,
  sidesFixed,
  onClose,
  onItem,
  onAddSet,
  onRemoveSet,
  onRest,
}: {
  item: RoutineItem;
  measure: Measure;
  /** Sets shown on the screen: the plan, or more if more were logged. */
  sets: number;
  /** Rest between sets, in seconds (in a superset, possibly the group's). */
  rest?: number;
  /** Each side cannot change once a set is logged: those sets were saved per side, or not. */
  sidesFixed: boolean;
  onClose: () => void;
  /** Change the exercise's plan (format, ladder, sides). */
  onItem: (change: (i: RoutineItem) => RoutineItem) => void;
  onAddSet: () => void;
  /** Take the last set away (asks first if it has something logged). */
  onRemoveSet: () => void;
  /** Lengthen or shorten the rest, by seconds. */
  onRest: (by: number) => void;
}) {
  const format = formatOf(item);
  const ladder = format === 'ladder';
  // Only the formats built so far, and Ladder only for exercises counted in reps.
  const offered = (['sets', 'ladder'] as const).filter((f) => f === 'sets' || ladderFits(measure));

  // The ladder's builder, read back from its targets. A typed ladder the builder could not make
  // (3 5 7 10) is shown as it is, with Low and High from its ends, until the builder is touched.
  const reps = item.repsBySet ?? [];
  const custom = ladder && ladderShape(reps) === 'custom';
  const build = buildOf(reps);
  /**
   * Change Low, High or the shape. Worked out from the stored ladder (`i`), not the one on screen,
   * so two quick taps on − count twice. Always at least two rungs: one would read back as Sets.
   */
  const rebuild = (step: (b: Build) => Partial<Build>) =>
    onItem((i) => {
      if (formatOf(i) !== 'ladder') return i;
      const b = { ...buildOf(i.repsBySet!), ...step(buildOf(i.repsBySet!)) };
      const low = Math.max(1, b.low);
      const high = Math.min(LADDER_MAX, b.high);
      return high > low ? asLadder(i, ladderReps(low, high, b.shape ?? 'down')) : i;
    });

  const choose = (f: 'sets' | 'ladder') => {
    if (f === format) return;
    if (f === 'sets') onItem(asSets);
    else {
      const start = firstLadder(item);
      // A one-rung ladder would read back as Sets: start with two rungs at least.
      onItem((i) => asLadder(i, ladderReps(start.low, Math.max(start.high, start.low + 1), start.shape)));
    }
  };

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
        Each side, left then right
        {sidesFixed && <small>Fixed once a set is logged</small>}
      </span>
    </label>
  );

  return (
    <Sheet title="Format" onClose={onClose}>
      {offered.length > 1 && (
        <div className="seg format-seg" role="group" aria-label="Format">
          {offered.map((f) => (
            <button key={f} type="button" className={f === format ? 'on' : undefined} aria-pressed={f === format} onClick={() => choose(f)}>
              {FORMAT_NAME[f]}
            </button>
          ))}
        </div>
      )}

      {ladder ? (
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
          <p className="format-result" aria-live="polite">
            {custom ? `Custom: ${reps.join(' ')}` : reps.join(' ')}
            {item.eachSide ? ', each side' : ''}
          </p>
          <div className="plan-row">{restRow}</div>
          {sidesRow}
        </>
      ) : (
        <>
          <div className="plan-row">
            <PlusMinus
              name="Sets"
              value={String(sets)}
              less="Remove the last set"
              more="Add a set"
              canLess={sets > 1}
              onLess={onRemoveSet}
              onMore={onAddSet}
            />
            {restRow}
          </div>
          {sidesRow}
        </>
      )}
    </Sheet>
  );
}
