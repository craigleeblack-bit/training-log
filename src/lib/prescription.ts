/**
 * Turning the free text a routine holds ("W1 5 · W2 5 then 6", "2 cleans → 1 press") into
 * pieces the exercise screen can lay out neatly. Each helper gives back nothing when the text
 * does not fit its pattern, and the screen then shows the text as it was written.
 */
import type { RoutineItem } from '../db/schema';
import { clock, type TimerSpec } from './timer';
import { formatLabel, isStraight } from './method';

/** Capital first letter, no full stop or semicolon at the end. */
const tidy = (s: string): string => {
  const t = s.trim().replace(/[.;,]+$/, '').trim();
  return t ? t[0].toUpperCase() + t.slice(1) : '';
};

export interface WeekTarget {
  week: number;
  /** "5", "5 → 6". */
  text: string;
}

/**
 * A target written week by week, such as "W1 5 · W2 5 then 6 · W3 8 · W4 8 then 10 rounds",
 * as one entry per week plus the unit ("rounds") when the text ends with one. Needs at least
 * two weeks; anything else gives undefined.
 */
export function weekTargets(text: string | undefined): { weeks: WeekTarget[]; unit?: string } | undefined {
  if (!text) return undefined;
  const pieces = text.split(/\s*[·|,]\s*/).filter(Boolean);
  const weeks: WeekTarget[] = [];
  let unit: string | undefined;
  for (const [i, piece] of pieces.entries()) {
    const m = /^w(?:ee)?k?\s*(\d+)\s*[:\-–]?\s*(.+)$/i.exec(piece.trim());
    if (!m) return undefined;
    let body = m[2].trim();
    // A word after the last number is the unit: "8 then 10 rounds".
    if (i === pieces.length - 1) {
      const u = /^(.*\d)\s+([a-z]+)$/i.exec(body);
      if (u) {
        body = u[1];
        unit = u[2].toLowerCase();
      }
    }
    weeks.push({ week: Number(m[1]), text: body.replace(/\s+then\s+/gi, ' → ').replace(/\s*->\s*/g, ' → ') });
  }
  return weeks.length >= 2 ? { weeks, unit } : undefined;
}

export interface RoundPart {
  reps: number;
  name: string;
}

/**
 * One round written as a chain, "2 cleans → 1 press → 3 front squats", as its movements with
 * their counts. Needs at least two movements, each starting with a number.
 */
export function roundParts(text: string | undefined): RoundPart[] | undefined {
  if (!text || text.includes('\n')) return undefined;
  const pieces = text.split(/\s*(?:→|->|>)\s*/).filter(Boolean);
  if (pieces.length < 2) return undefined;
  const parts: RoundPart[] = [];
  for (const piece of pieces) {
    const m = /^(\d+)\s*[×x]?\s+(.+)$/i.exec(piece.trim());
    if (!m) return undefined;
    parts.push({ reps: Number(m[1]), name: tidy(m[2]) });
  }
  return parts;
}

/**
 * Coaching notes as short lines, one per sentence or semicolon-separated point. With
 * `dropRound`, a sentence that only spells out the round ("Per round: …") is left out, as the
 * screen already shows the round.
 */
export function cueLines(text: string | undefined, dropRound = false): string[] {
  if (!text) return [];
  return text
    .split(/\n+|(?<=[.;!?])\s+|;\s*/)
    .map(tidy)
    .filter((line) => line && !(dropRound && /^per round\b/i.test(line)));
}

/**
 * The target without the load: "3 × 8", "5 sets: 1-2-3-4-5", "8–12 each side". A ladder done
 * straight through reads as its pill: "Ladder · 3 × 5→1 each side · rest 2:00".
 */
export function targetLine(item: Pick<RoutineItem, 'sets' | 'reps' | 'repsBySet' | 'rungs' | 'eachSide' | 'method' | 'rest'>): string {
  if (isStraight(item)) return formatLabel(item);
  const parts: string[] = [];
  if (item.repsBySet?.length) parts.push(`${item.repsBySet.length} sets: ${item.repsBySet.join('-')}`);
  else if (item.sets && item.reps) parts.push(`${item.sets} × ${item.reps}`);
  else if (item.sets) parts.push(`${item.sets} set${item.sets === 1 ? '' : 's'}`);
  else if (item.reps) parts.push(item.reps);
  if (item.eachSide) parts.push('each side');
  return parts.join(' · ');
}

const rounds = (n: number) => `${n} round${n === 1 ? '' : 's'}`;

/** A timer's kind and size in a few words: "EMOM · 10 rounds", "AMRAP · 12:00". */
export function timerLabel(spec: TimerSpec): string {
  switch (spec.mode) {
    case 'emom':
      return `EMOM · ${rounds(spec.rounds)}${spec.every !== 60 ? `, every ${clock(spec.every)}` : ''}`;
    case 'amrap':
      return `AMRAP · ${clock(spec.seconds)}`;
    case 'intervals': {
      const sets = Math.max(1, spec.sets ?? 1);
      return `Intervals · ${sets > 1 ? `${sets} × ` : ''}${rounds(spec.rounds)}`;
    }
    case 'countdown':
      return `Countdown · ${clock(spec.seconds)}`;
    case 'stopwatch':
      return 'Stopwatch';
  }
}
