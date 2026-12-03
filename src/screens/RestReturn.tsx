import { useCallback, useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { db } from '../db/schema';
import { REST_TIMER } from '../lib/logging';
import { afterRestGoTo, exercisePath } from '../lib/restReturn';
import { useTimer } from '../timerContext';
import { sheetOpen } from '../ui';

/** Opens the exercise a rest belongs to (its `returnTo`), as long as its session is still under way. */
export function useOpenRested(): (returnTo: string) => Promise<void> {
  const nav = useNavigate();
  const { pathname } = useLocation();
  const { stop } = useTimer();
  return useCallback(
    async (returnTo: string) => {
      const [, , workoutId, , itemId] = returnTo.split('/');
      const w = await db.workouts.get(workoutId);
      if (w?.status !== 'in_progress' || !w.items.some((i) => i.id === itemId)) {
        stop();
        return;
      }
      // Put the session's list underneath, so Back from the exercise goes where it always does.
      const list = `/workout/${workoutId}`;
      if (w.items.length > 1 && pathname !== list) nav(list);
      nav(exercisePath(workoutId, itemId));
    },
    [nav, pathname, stop],
  );
}

/** When a rest ends and the app is somewhere else, goes back to the exercise (`src/lib/restReturn.ts`). */
export function RestReturn() {
  const timer = useTimer();
  const { pathname } = useLocation();
  const open = useOpenRested();
  const done = timer.active && timer.name === REST_TIMER && !!timer.position?.done;
  // Only the moment it ends counts: not a rest found already over when the app is opened again.
  const was = useRef(done);
  useEffect(() => {
    const ended = done && !was.current;
    was.current = done;
    if (!ended) return;
    const typing = !!document.activeElement?.matches('input, textarea, select, [contenteditable]');
    const to = afterRestGoTo({ returnTo: timer.returnTo, path: pathname, busy: sheetOpen() || typing });
    if (to) void open(to);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [done]);
  return null;
}
