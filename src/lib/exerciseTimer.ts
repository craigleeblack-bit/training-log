import type { Exercise, TimerPreset } from '../db/schema';
import { buildPhases, type Phase, type TimerSpec } from './timer';

/**
 * The saved timer attached to an exercise, or undefined when none is, or when the one it points
 * at has since been deleted (here or on another device): a dangling link counts as none.
 */
export function attachedTimer(exercise: Pick<Exercise, 'timerId'>, presets: TimerPreset[]): TimerPreset | undefined {
  return exercise.timerId ? presets.find((p) => p.id === exercise.timerId) : undefined;
}

/** What a tap on an exercise's timer button does: start its timer, or make one named after it. */
export type TimerTap = { kind: 'start'; preset: TimerPreset } | { kind: 'new'; name: string };

export function timerTap(exercise: Pick<Exercise, 'name' | 'timerId'>, presets: TimerPreset[]): TimerTap {
  const preset = attachedTimer(exercise, presets);
  return preset ? { kind: 'start', preset } : { kind: 'new', name: exercise.name };
}

/** The part of the running timer (`useTimer()`) that starts one. */
export interface TimerStarter {
  start: (phases: Phase[], name: string, spec?: TimerSpec) => void;
}

/** Start a saved timer exactly as the Timer tab does: its phases, after the get-ready countdown. */
export function startPreset(timer: TimerStarter, preset: Pick<TimerPreset, 'name' | 'spec'>, prep: number): void {
  timer.start(buildPhases(preset.spec, prep), preset.name, preset.spec);
}
