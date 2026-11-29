import { useEffect } from 'react';
import { db } from './db/schema';
import { closeStaleWorkouts } from './lib/close';
import { isoDate } from './lib/dates';
import { recordingWorkoutId } from './trackContext';
import { useToday } from './useToday';

/**
 * Close sessions left open from an earlier day: when the app starts, whenever it comes back into
 * view, and at local midnight (when `useToday` moves on).
 */
export function useCloseStale(): void {
  const today = useToday();
  useEffect(() => {
    // A route still being recorded keeps its session open, even across midnight.
    const run = () => {
      const recording = recordingWorkoutId();
      void closeStaleWorkouts(db, isoDate(), { keep: recording ? [recording] : [] }).catch(() => {});
    };
    run();
    const wake = () => document.visibilityState === 'visible' && run();
    document.addEventListener('visibilitychange', wake);
    return () => document.removeEventListener('visibilitychange', wake);
  }, [today]);
}
