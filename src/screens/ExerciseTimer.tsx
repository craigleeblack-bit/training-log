import { useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type Exercise, type TimerPreset } from '../db/schema';
import { formatSeconds } from '../db/queries';
import { REST_TIMER } from '../lib/logging';
import { describeSpec } from '../lib/timer';
import { attachedTimer, startPreset, timerTap } from '../lib/exerciseTimer';
import { attachTimer, createTimerFor } from '../actions';
import { useTimer, useTimerPrefs } from '../timerContext';
import { Icon, Sheet } from '../ui';
import { Builder } from './TimerScreen';

/** Which of the exercise timer's sheets is open: choose a saved one, or make a new one. */
export type TimerSheet = 'choose' | 'new' | undefined;

/** Every saved timer, kept live, in the Timer tab's order. Undefined for a moment while loading. */
export function usePresets(): TimerPreset[] | undefined {
  return useLiveQuery(() => db.timers.orderBy('order').toArray(), []);
}

/**
 * The small timer button in the exercise screen's header. With a timer attached it starts it
 * at once (or, while that timer is already running, shows it); without one it opens the
 * new-timer form, named after the exercise.
 */
export function ExerciseTimerButton({
  exercise,
  presets,
  onSheet,
}: {
  exercise: Exercise;
  /** Undefined while still loading: the button waits, rather than wrongly offering a new timer. */
  presets: TimerPreset[] | undefined;
  onSheet: (s: TimerSheet) => void;
}) {
  const timer = useTimer();
  const [prefs] = useTimerPrefs();
  const nav = useNavigate();
  const preset = attachedTimer(exercise, presets ?? []);
  const running = !!preset && timer.active && timer.name === preset.name;

  const tap = () => {
    if (!presets) return;
    const what = timerTap(exercise, presets);
    if (what.kind === 'new') onSheet('new');
    else if (running) nav('/timer');
    else startPreset(timer, what.preset, prefs.prep);
  };

  return (
    <button
      type="button"
      className={`icon-btn${preset ? ' timer-on' : ''}`}
      disabled={!presets}
      aria-label={preset ? (running ? `Show ${preset.name}` : `Start ${preset.name}`) : `Make a timer for ${exercise.name}`}
      onClick={tap}
    >
      {Icon.timer}
    </button>
  );
}

/**
 * A timer under way (other than the rest between sets), shown inside the session screens,
 * which cover the floating timer pill. Tap it for the Timer tab's full view.
 */
export function TimerBar({ hideOwner }: { hideOwner?: string } = {}) {
  const t = useTimer();
  const nav = useNavigate();
  const pos = t.position;
  if (!t.active || !pos || t.name === REST_TIMER) return null;
  // The screen showing this timer in full (an EMOM's ring) needs no bar as well.
  if (hideOwner && t.owner === hideOwner) return null;
  const phase = pos.phase;
  // A stopwatch shows the time so far; everything else, the time left.
  const shown = phase?.open ? phase.seconds - pos.remaining : Math.ceil(pos.remaining);
  return (
    <div className="timer-bar">
      <button type="button" className="grow" aria-label={`${t.name}: show the timer`} onClick={() => nav('/timer')}>
        {Icon.timer}
        <span className="grow">{pos.done ? `${t.name} done` : `${t.name} · ${phase?.label ?? ''}`}</span>
        {!pos.done && (
          <b role="timer" aria-live="off">
            {formatSeconds(shown)}
          </b>
        )}
      </button>
      <button type="button" className="icon-btn" aria-label={`Stop ${t.name}`} onClick={t.stop}>
        {Icon.close}
      </button>
    </div>
  );
}

/** "Timer: Tabata · Change", for the exercise's details. */
export function ExerciseTimerRow({
  exercise,
  presets,
  onChange,
  onStart,
}: {
  exercise: Exercise;
  presets: TimerPreset[];
  onChange: () => void;
  /**
   * Given, the row also offers Start (or Show, while it runs), and this is called first: the
   * exercise screen's ⓘ sheet closes, so the running timer shows. Its header button did this
   * until design review step 3.
   */
  onStart?: () => void;
}) {
  const timer = useTimer();
  const [prefs] = useTimerPrefs();
  const nav = useNavigate();
  const preset = attachedTimer(exercise, presets);
  const running = !!preset && timer.active && timer.name === preset.name;
  return (
    <div className="ex-timer-row">
      {Icon.timer}
      <span className="grow">
        Timer <b>{preset ? preset.name : 'none'}</b>
      </span>
      <button type="button" className="quiet-link" onClick={onChange}>
        {preset ? 'Change' : 'Add'}
      </button>
      {onStart && preset && (
        <button
          type="button"
          className="btn small"
          onClick={() => {
            onStart();
            if (running) nav('/timer');
            else startPreset(timer, preset, prefs.prep);
          }}
        >
          {running ? 'Show' : 'Start'}
        </button>
      )}
    </div>
  );
}

/** The sheets: pick a saved timer (or detach it), or make a new one for this exercise. */
export function ExerciseTimerSheets({
  exercise,
  presets,
  sheet,
  onSheet,
}: {
  exercise: Exercise;
  presets: TimerPreset[];
  sheet: TimerSheet;
  onSheet: (s: TimerSheet) => void;
}) {
  const timer = useTimer();
  const [prefs] = useTimerPrefs();
  const preset = attachedTimer(exercise, presets);
  const close = () => onSheet(undefined);

  if (sheet === 'new') {
    return (
      <Builder
        startName={exercise.name}
        count={presets.length}
        onClose={close}
        // Saving attaches the new timer; starting saves and attaches it too, so next time is one tap.
        onSaved={(p) => attachTimer(exercise.id, p.id)}
        onStart={async (spec, name) => {
          close();
          startPreset(timer, await createTimerFor(exercise.id, name, spec), prefs.prep);
        }}
      />
    );
  }

  if (sheet !== 'choose') return null;
  return (
    <Sheet title={`Timer for ${exercise.name}`} onClose={close}>
      {presets.length > 0 && (
        <div className="card flush">
          {presets.map((p) => (
            <button
              key={p.id}
              type="button"
              className="row"
              aria-pressed={p.id === preset?.id}
              onClick={async () => {
                await attachTimer(exercise.id, p.id);
                close();
              }}
            >
              <div className="grow">
                <div className="title">{p.name}</div>
                <div className="sub">{describeSpec(p.spec)}</div>
              </div>
              {p.id === preset?.id && Icon.check}
            </button>
          ))}
        </div>
      )}
      <div className={preset ? 'grid-2' : undefined}>
        <button className="btn primary block" onClick={() => onSheet('new')}>
          {Icon.plus}
          New timer
        </button>
        {preset && (
          <button
            className="btn"
            onClick={async () => {
              await attachTimer(exercise.id, undefined);
              close();
            }}
          >
            Detach
          </button>
        )}
      </div>
      <p className="sub">Detaching keeps the timer in the Timer tab.</p>
    </Sheet>
  );
}
