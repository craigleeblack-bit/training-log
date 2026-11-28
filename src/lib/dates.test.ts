import { describe, expect, it } from 'vitest';
import { dayMonth, weekdayLong } from './dates';

describe('the date at the top of Today', () => {
  it('names the weekday in full', () => {
    expect(weekdayLong('2026-11-28')).toBe('Saturday');
    expect(weekdayLong('2026-11-30')).toBe('Monday');
  });

  it('gives the day and the month in full, with no leading zero', () => {
    expect(dayMonth('2026-11-28')).toBe('28 November');
    expect(dayMonth('2027-01-03')).toBe('3 January');
  });
});
