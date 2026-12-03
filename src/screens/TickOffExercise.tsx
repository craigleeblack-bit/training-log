import { useNavigate } from 'react-router-dom';
import type { Exercise, RoutineItem, TimerPreset } from '../db/schema';
import { attachedTimer, startPreset } from '../lib/exerciseTimer';
import { cueLines, roundParts, targetLine, timerLabel, weekTargets } from '../lib/prescription';
import { describeSpec } from '../lib/timer';
import { formatLabel, formatOf, isTimed, methodSpec } from '../lib/method';
import { videoFor, videoSearchUrl } from '../lib/videos';
import { useTimer, useTimerPrefs } from '../timerContext';
import { Icon } from '../ui';
import { ExerciseTimerRow } from './ExerciseTimer';

/**
 * The exercise screen for a tick-off session (nothing typed, only what to do), laid out top
 * to bottom: name and labels, the target, the round, the timer, form notes and the video.
 * The free text in the routine is broken into tiles where it follows a pattern
 * (`src/lib/prescription.ts`) and shown as written where it does not.
 */
export function TickOffExercise({
  exercise,
  item,
  presets,
  onChangeTimer,
}: {
  exercise: Exercise;
  item: RoutineItem;
  presets: TimerPreset[];
  /** Open the sheet to pick, add or remove the exercise's timer. */
  onChangeTimer: () => void;
}) {
  const timer = useTimer();
  const [prefs] = useTimerPrefs();
  const nav = useNavigate();

  // An EMOM, AMRAP or Intervals chosen for the exercise is its timer here, named after it;
  // otherwise the saved timer attached to the exercise, if any.
  const method = item.method;
  const preset = method ? { name: exercise.name, spec: methodSpec(method) } : attachedTimer(exercise, presets);
  const running = !!preset && timer.active && timer.name === preset.name;
  const weeks = weekTargets(item.reps);
  const format = formatOf(item);
  // A ladder reads as one ("Ladder · 5→1 each side"); a timed format's numbers are in its tag, so
  // only the reps each round are left to say.
  const target = weeks
    ? ''
    : format === 'ladder'
      ? formatLabel(item)
      : isTimed(format)
        ? format !== 'amrap' && item.reps
          ? `${item.reps} each round`
          : ''
        : targetLine(item);
  const round = roundParts(item.note);
  const cues = cueLines(exercise.cues, !!round);
  const video = videoFor(exercise);

  const startTimer = () => {
    if (!preset) return;
    if (running) nav('/timer');
    else startPreset(timer, preset, prefs.prep);
  };

  return (
    <div className="s-body top ex-plan">
      <div className="ex-head">
        <h1>{exercise.name}</h1>
        {(preset || item.load) && (
          <div className="ex-tags">
            {preset && <span className="ex-tag strong">{method ? formatLabel(item) : timerLabel(preset.spec)}</span>}
            {item.load && <span className="ex-tag">{item.load}</span>}
          </div>
        )}
      </div>

      {weeks && (
        <section className="ex-card" aria-labelledby="ex-weeks">
          <h2 id="ex-weeks" className="ex-label">
            {weeks.unit ? `${weeks.unit[0].toUpperCase()}${weeks.unit.slice(1)} by week` : 'By week'}
          </h2>
          <ol className="ex-weeks">
            {weeks.weeks.map((w) => (
              <li key={w.week}>
                <span>W{w.week}</span>
                <b>{w.text}</b>
              </li>
            ))}
          </ol>
        </section>
      )}
      {target && <p className="ex-target">{target}</p>}

      {round ? (
        <section className="ex-section" aria-labelledby="ex-round">
          <h2 id="ex-round" className="ex-label">
            Each round
          </h2>
          <ol className="ex-round">
            {round.map((p, i) => (
              <li key={i}>
                <b>{p.reps}</b>
                <span>{p.name}</span>
              </li>
            ))}
          </ol>
        </section>
      ) : (
        item.note && <p className="prescription">{item.note}</p>
      )}

      {preset ? (
        <section className="ex-card ex-timer" aria-label="Timer">
          <div className="grow">
            <b>{preset.name}</b>
            <span>{describeSpec(preset.spec)}</span>
            {/* The format is changed in Edit routine, not here. */}
            {!method && (
              <button type="button" className="quiet-link" onClick={onChangeTimer}>
                Change timer
              </button>
            )}
          </div>
          <button
            type="button"
            className="ex-start"
            aria-label={running ? `Show ${preset.name}` : `Start ${preset.name}`}
            onClick={startTimer}
          >
            {running ? Icon.timer : Icon.play}
          </button>
        </section>
      ) : (
        <ExerciseTimerRow exercise={exercise} presets={presets} onChange={onChangeTimer} />
      )}

      {cues.length > 0 && (
        <details className="ex-card ex-form" open>
          <summary>
            Form
            <span className="chev">{Icon.chevDown}</span>
          </summary>
          <ul>
            {cues.map((c, i) => (
              <li key={i}>{c}</li>
            ))}
          </ul>
        </details>
      )}

      <a className="ex-row" href={video ?? videoSearchUrl(exercise.name)} target="_blank" rel="noopener noreferrer">
        {Icon.video}
        <span className="grow">{video ? 'Watch video' : 'Find a video'}</span>
        <span className="chev">{Icon.chevRight}</span>
      </a>
    </div>
  );
}
