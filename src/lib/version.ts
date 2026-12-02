// The version line at the bottom of Settings, so the owner can see which copy
// of the app the phone is running. The commit and the date are filled in at
// build time (see `define` in vite.config.ts).

import { parseIso } from './dates';

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "Version 2 Dec 2026 · a6995db". A missing or odd date is left out. */
export function versionLine(commit: string, isoDay: string): string {
  const who = commit.trim() || 'dev';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDay)) return `Version ${who}`;
  const d = parseIso(isoDay);
  return `Version ${d.getDate()} ${MONTH_SHORT[d.getMonth()]} ${d.getFullYear()} · ${who}`;
}
