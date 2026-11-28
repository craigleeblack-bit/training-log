import { useEffect, useState } from 'react';
import { isoDate } from './lib/dates';
import { watchDay } from './lib/today';

/**
 * Today's date, kept current: checked again when the app comes back into view or focus, and
 * at local midnight. A screen that shows "today" or "this week" moves on by itself, with no reload.
 */
export function useToday(): string {
  const [today, setToday] = useState(isoDate);
  useEffect(() => watchDay(setToday), []);
  return today;
}
