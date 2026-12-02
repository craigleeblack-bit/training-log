/**
 * The EMOM or Intervals run under way, kept beside the shared timer, and the ticker that saves its
 * rounds (`docs/plans/exercise-methods.md`, step 3; the sums are in `src/lib/methodRun.ts`).
 *
 * The record lives in memory and in localStorage, so it outlives a reload, as the timer does. The
 * ticker is mounted once for the whole app: it saves rounds from the timer's clock whatever screen
 * is open, and catches up on rounds that ended while the phone slept.
 */
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { uid, type ExerciseMethod } from '../db/schema';
import { roundsDue, saveRounds, type MethodRun } from '../lib/methodRun';
import { runPhases } from '../lib/method';
import type { SetValues } from '../lib/logging';
import { useTimer } from '../timerContext';

const STORE_KEY = 'method-run';

function recall(): MethodRun | undefined {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    return raw ? (JSON.parse(raw) as MethodRun) : undefined;
  } catch {
    return undefined;
  }
}

let current: MethodRun | undefined = recall();
const listeners = new Set<() => void>();

function setRun(run: MethodRun | undefined): void {
  current = run;
  try {
    if (run) localStorage.setItem(STORE_KEY, JSON.stringify(run));
    else localStorage.removeItem(STORE_KEY);
  } catch {
    /* private mode: the run simply does not survive a reload */
  }
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** The run under way, if any (whether or not its timer is still going). */
export function useMethodRun(): MethodRun | undefined {
  return useSyncExternalStore(subscribe, () => current);
}

type Timer = ReturnType<typeof useTimer>;

/** Seconds the run has gone on, get-ready included: what `roundsDue` reads against the phases. */
const dueNow = (run: MethodRun, timer: Timer) => roundsDue(run, timer.phases, timer.position?.done ? Infinity : timer.elapsed);

/** Mark rounds as saved first (so a second look never saves them twice), then save them. */
function tick(run: MethodRun, rounds: number[]): Promise<boolean> {
  if (!rounds.length) return Promise.resolve(false);
  const next = { ...run, ticked: run.ticked + rounds.length, pin: false };
  if (current?.id === run.id) setRun(next);
  return saveRounds(run, rounds);
}

/**
 * Start an EMOM or Intervals run for an exercise: the rounds still to do (after `done` saved
 * ones) on the shared timer, under the exercise's name, after the usual get-ready countdown.
 */
export function startMethodRun(
  timer: Timer,
  opts: { workoutId: string; itemId: string; name: string; method: ExerciseMethod; done: number; values: SetValues; pin: boolean; prep: number },
): void {
  const phases = runPhases(opts.method, opts.done, opts.prep);
  if (!phases.length) return;
  const run: MethodRun = {
    id: uid(),
    workoutId: opts.workoutId,
    itemId: opts.itemId,
    method: opts.method,
    firstRound: opts.done + 1,
    values: opts.values,
    ticked: 0,
    pin: opts.pin || undefined,
    startedAt: Date.now(),
  };
  setRun(run);
  timer.start(phases, opts.name, undefined, run.id);
}

/** End early: the rounds finished so far are kept, the rest stay unlogged. */
export async function endMethodRun(timer: Timer): Promise<void> {
  const run = current;
  if (run && timer.owner === run.id) {
    const rounds = dueNow(run, timer);
    setRun(undefined);
    timer.stop();
    await saveRounds(run, rounds);
    return;
  }
  setRun(undefined);
}

/**
 * Saves the run's rounds as they end, wherever the app is. Renders nothing. Mounted once, inside
 * the timer, so it looks again every time the clock moves (and at once after a reload or wake).
 */
export function MethodTicker() {
  const timer = useTimer();
  const busy = useRef(false);
  useEffect(() => {
    const run = current;
    if (!run || busy.current) return;
    // The timer was stopped (or another took its place): the run is over, its saved rounds stay.
    // A moment's grace after Start, while the timer and the record settle together.
    if (timer.owner !== run.id) {
      if (Date.now() - run.startedAt > 2000) setRun(undefined);
      return;
    }
    const finished = !!timer.position?.done;
    busy.current = true;
    void tick(run, dueNow(run, timer))
      .catch(() => undefined)
      .finally(() => {
        busy.current = false;
        // Every round saved: the run ends itself, and the screen shows the rounds logged.
        if (finished && current?.id === run.id) {
          setRun(undefined);
          timer.stop();
        }
      });
  });
  return null;
}
