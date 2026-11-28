import type { ReactNode } from 'react';
import {
  ACTIVITIES,
  EXERCISE_PICTURES,
  SPACE_ICONS,
  type ActivityKey,
  type ExercisePictureKey,
  type SpaceIconKey,
} from './lib/activities';
import type { TimerMode } from './lib/timer';

/*
 * Drawn to match the icons in ui.tsx: a 24 grid, round 1.8 strokes, currentColor.
 *
 * Drawings marked "Tabler" are copied from Tabler Icons (MIT licence, see THIRD_PARTY.md),
 * which uses the same grid and round strokes. Everything else is drawn by hand to match.
 * Figures share one build: a round head of radius 2 and limbs as single strokes.
 */

const stroke = {
  className: 'ico',
  'aria-hidden': true,
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
};

const svg = (...children: ReactNode[]) => (
  <svg viewBox="0 0 24 24" {...stroke}>
    {children}
  </svg>
);

const p = (d: string, key = d) => <path key={key} d={d} />;
const head = (cx: number, cy: number, r = 2) => <circle key="head" cx={cx} cy={cy} r={r} />;
/** A weight plate or bell seen end on: an outline circle. */
const disc = (cx: number, cy: number, r: number, key = `d${cx},${cy}`) => <circle key={key} cx={cx} cy={cy} r={r} />;
/** A climbing hold or a hand gripping something: a small solid dot. */
const dot = (cx: number, cy: number, key = `h${cx},${cy}`) => <circle key={key} cx={cx} cy={cy} r="1.1" fill="currentColor" stroke="none" />;

/* ── Drawings used in more than one place ───────────────────── */

// Tabler: barbell
const barbell = svg(
  p('M2 12h1'),
  p('M6 8h-2a1 1 0 0 0 -1 1v6a1 1 0 0 0 1 1h2'),
  p('M6 7v10a1 1 0 0 0 1 1h1a1 1 0 0 0 1 -1v-10a1 1 0 0 0 -1 -1h-1a1 1 0 0 0 -1 1'),
  p('M9 12h6'),
  p('M15 7v10a1 1 0 0 0 1 1h1a1 1 0 0 0 1 -1v-10a1 1 0 0 0 -1 -1h-1a1 1 0 0 0 -1 1'),
  p('M18 8h2a1 1 0 0 1 1 1v6a1 1 0 0 1 -1 1h-2'),
  p('M22 12h-1'),
);

// Hand-drawn: a kettlebell. A ball with a flat base, and a handle whose feet sink into it.
const kettlebell = svg(p('M8.6 11 7.9 7.2q-.3-2.7 2.4-2.7h3.4q2.7 0 2.4 2.7L15.4 11'), p('M9.14 19.2a5.5 5.5 0 1 1 5.72 0z'));

// Tabler: run
const run = svg(
  p('M11.007 5a2 2 0 1 0 4 0a2 2 0 1 0 -4 0'),
  p('M4 17l5 1l.75 -1.5'),
  p('M15 21v-4l-4 -3l1 -6'),
  p('M7 12v-3l5 -1l3 3l3 1'),
);

// Tabler: stretching
const stretching = svg(p('M15 5a1 1 0 1 0 2 0a1 1 0 1 0 -2 0'), p('M5 20l5 -.5l1 -2'), p('M18 20v-5h-5.5l2.5 -6.5l-5.5 1l1.5 2'));

// Hand-drawn: a push-up, side on, on the floor. Straight body from feet to shoulders, straight arm.
const pushup = svg(head(18, 8.9), p('M3 19.5 15.5 11'), p('M15.5 11v8.5'), p('M2 20.5h20'));

// Hand-drawn: a forearm plank, side on, on the floor. Body nearly level, elbow under the shoulder.
const plank = svg(head(17.4, 12.3), p('M3 19.5 14.5 14.4'), p('M14.5 14.4v5.1h4'), p('M2 20.5h20'));

/* ── Activities ─────────────────────────────────────────────── */

export const ActivityIcon: Record<ActivityKey, ReactNode> = {
  strength: barbell,
  kettlebell,
  bodyweight: pushup,
  core: plank,
  hiit: svg(p('M13 3 5 13.5h6L10 21l8-10.5h-6z')),
  run,
  // Tabler: walk
  walk: svg(p('M12 4a1 1 0 1 0 2 0a1 1 0 1 0 -2 0'), p('M7 21l3 -4'), p('M16 21l-2 -4l-3 -3l1 -6'), p('M6 12l2 -3l4 -1l3 3l3 1')),
  // Tabler: trekking
  hike: svg(
    p('M11 4a1 1 0 1 0 2 0a1 1 0 1 0 -2 0'),
    p('M7 21l2 -4'),
    p('M13 21v-4l-3 -3l1 -6l3 4l3 2'),
    p('M10 14l-1.827 -1.218a2 2 0 0 1 -.831 -2.15l.28 -1.117a2 2 0 0 1 1.939 -1.515h1.439l4 1l3 -2'),
    p('M17 12v9'),
    p('M16 20h2'),
  ),
  // Tabler: bike
  cycle: svg(
    p('M2 18a3 3 0 1 0 6 0a3 3 0 0 0 -6 0'),
    p('M16 18a3 3 0 1 0 6 0a3 3 0 0 0 -6 0'),
    p('M12 19v-4l-3 -3l5 -4l2 3h3'),
    p('M13.007 5a2 2 0 1 0 4 0a2 2 0 1 0 -4 0'),
  ),
  // Tabler: swimming
  swim: svg(
    p('M15 9a1 1 0 1 0 2 0a1 1 0 1 0 -2 0'),
    p('M6 11l4 -2l3.5 3l-1.5 2'),
    p('M3 16.75a2.4 2.4 0 0 0 1 .25a2.4 2.4 0 0 0 2 -1a2.4 2.4 0 0 1 2 -1a2.4 2.4 0 0 1 2 1a2.4 2.4 0 0 0 2 1a2.4 2.4 0 0 0 2 -1a2.4 2.4 0 0 1 2 -1a2.4 2.4 0 0 1 2 1a2.4 2.4 0 0 0 2 1a2.4 2.4 0 0 0 1 -.25'),
  ),
  // Hand-drawn: a rowing machine at the finish. Legs straight, leaning back, handle at the chest.
  row: svg(head(5.6, 7.6), p('M7 11 8.5 17h8.5'), p('M7.4 12.6 6.6 15.4l4.6-1.6h7.3'), p('M18.5 11.5V20M3 20h18')),
  // Tabler: yoga
  yoga: svg(p('M4 20h4l1.5 -3'), p('M17 20l-1 -5h-5l1 -7'), p('M4 10l4 -1l4 -1l4 1.5l4 1.5'), p('M10.007 5a2 2 0 1 0 4 0a2 2 0 1 0 -4 0')),
  mobility: stretching,
  // Hand-drawn: a climber reaching for a hold, the other hand and a foot on holds.
  climb: svg(head(12.6, 6.6), p('M12 9.6 11 14.4'), p('M11.9 10.4 16 8.6l1.2-4.4'), p('M11.8 10.6 7.6 10.2 6.6 6.8'), p('M11 14.4l3.6 1.6-.4 4.6'), p('M11 14.4 7.4 16l-1-2.6'), dot(17.4, 3.4), dot(6.4, 6), dot(6.2, 12.8)),
  // Tabler: karate
  boxing: svg(p('M3 9l4.5 1l3 2.5'), p('M13 21v-8l3 -5.5'), p('M8 4.5l4 2l4 1l4 3.5l-2 3.5'), p('M15.007 5a2 2 0 1 0 4 0a2 2 0 1 0 -4 0')),
  racket: svg(<circle key="h" cx="10" cy="9" r="6" />, p('M14.3 13.3 20 19'), p('M5.5 9h9M10 4.5v9'), <circle key="b" cx="19" cy="5" r="1.4" />),
  // Tabler: ball-football
  team: svg(
    p('M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0'),
    p('M12 7l4.76 3.45l-1.76 5.55h-6l-1.76 -5.55l4.76 -3.45'),
    p('M12 7v-4m3 13l2.5 3m-.74 -8.55l3.74 -1.45m-11.44 7.05l-2.56 2.95m.74 -8.55l-3.74 -1.45'),
  ),
  // Tabler: music
  dance: svg(p('M3 17a3 3 0 1 0 6 0a3 3 0 0 0 -6 0'), p('M13 17a3 3 0 1 0 6 0a3 3 0 0 0 -6 0'), p('M9 17v-13h10v13'), p('M9 8h10')),
  // Tabler: snowboarding
  snow: svg(
    p('M15 3a1 1 0 1 0 2 0a1 1 0 0 0 -2 0'),
    p('M7 19l4 -2.5l-.5 -1.5'),
    p('M16 21l-1 -6l-4.5 -3l3.5 -6'),
    p('M7 9l1.5 -3h5.5l2 4l3 1'),
    p('M3 17c.399 1.154 .899 1.805 1.5 1.951c6 1.464 10.772 2.262 13.5 2.927c1.333 .325 2.333 0 3 -.976'),
  ),
  // Tabler: skateboarding
  skate: svg(
    p('M5.5 15h3.5l.75 -1.5'),
    p('M14 19v-5l-2.5 -3l2.5 -4'),
    p('M8 8l3 -1h4l1 3h3'),
    p('M17.5 21a.5 .5 0 1 0 0 -1a.5 .5 0 0 0 0 1'),
    p('M3 18c0 .552 .895 1 2 1h14c1.105 0 2 -.448 2 -1'),
    p('M6.5 21a.5 .5 0 1 0 0 -1a.5 .5 0 0 0 0 1'),
    p('M14.007 4a2 2 0 1 0 4 0a2 2 0 1 0 -4 0'),
  ),
  // Tabler: golf
  golf: svg(p('M12 18v-15l7 4l-7 4'), p('M9 17.67c-.62 .36 -1 .82 -1 1.33c0 1.1 1.8 2 4 2s4 -.9 4 -2c0 -.5 -.38 -.97 -1 -1.33')),
  // Tabler: moon
  rest: svg(p('M12 3c.132 0 .263 0 .393 0a7.5 7.5 0 0 0 7.92 12.446a9 9 0 1 1 -8.313 -12.454l0 .008')),
  other: svg(p('M12 4l1.8 5.2L19 11l-5.2 1.8L12 18l-1.8-5.2L5 11l5.2-1.8z')),
};

/* ── Spaces ─────────────────────────────────────────────────── */

export const SpaceIcon: Record<SpaceIconKey, ReactNode> = {
  // Tabler: home
  home: svg(p('M5 12l-2 0l9 -9l9 9l-2 0'), p('M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2 -2v-7'), p('M9 21v-6a2 2 0 0 1 2 -2h2a2 2 0 0 1 2 2v6')),
  gym: svg(p('M4 20V9.5L12 4l8 5.5V20'), p('M8.5 14.5h7M8.5 12.5v4M15.5 12.5v4'), p('M3 20h18')),
  // Tabler: building-warehouse
  garage: svg(p('M3 21v-13l9 -4l9 4v13'), p('M13 13h4v8h-10v-6h6'), p('M13 21v-9a1 1 0 0 0 -1 -1h-2a1 1 0 0 0 -1 1v3')),
  // Hand-drawn: a lotus, for a yoga or Pilates studio.
  studio: svg(p('M12 5.5c2.2 2.4 2.2 6.6 0 9.5c-2.2-2.9-2.2-7.1 0-9.5z'), p('M12 15c-3.5.2-6.5-1.8-7.5-5.5c3 0 5.6 1.2 6.8 3.3'), p('M12 15c3.5.2 6.5-1.8 7.5-5.5c-3 0-5.6 1.2-6.8 3.3'), p('M6 18.5h12')),
  // Tabler: pool
  pool: svg(
    p('M2 20a2.4 2.4 0 0 0 2 1a2.4 2.4 0 0 0 2 -1a2.4 2.4 0 0 1 2 -1a2.4 2.4 0 0 1 2 1a2.4 2.4 0 0 0 2 1a2.4 2.4 0 0 0 2 -1a2.4 2.4 0 0 1 2 -1a2.4 2.4 0 0 1 2 1a2.4 2.4 0 0 0 2 1a2.4 2.4 0 0 0 2 -1'),
    p('M2 16a2.4 2.4 0 0 0 2 1a2.4 2.4 0 0 0 2 -1a2.4 2.4 0 0 1 2 -1a2.4 2.4 0 0 1 2 1a2.4 2.4 0 0 0 2 1a2.4 2.4 0 0 0 2 -1a2.4 2.4 0 0 1 2 -1a2.4 2.4 0 0 1 2 1a2.4 2.4 0 0 0 2 1a2.4 2.4 0 0 0 2 -1'),
    p('M15 12v-7.5a1.5 1.5 0 0 1 3 0'),
    p('M9 12v-7.5a1.5 1.5 0 0 0 -3 0'),
    p('M15 5l-6 0'),
    p('M9 10l6 0'),
  ),
  // Tabler: trees
  outdoors: svg(
    p('M16 5l3 3l-2 1l4 4l-3 1l4 4h-9'),
    p('M15 21l0 -3'),
    p('M8 13l-2 -2'),
    p('M8 12l2 -2'),
    p('M8 21v-13'),
    p('M5.824 16a3 3 0 0 1 -2.743 -3.69a3 3 0 0 1 .304 -4.833a3 3 0 0 1 4.615 -3.707a3 3 0 0 1 4.614 3.707a3 3 0 0 1 .305 4.833a3 3 0 0 1 -2.919 3.695h-4l-.176 -.005'),
  ),
  park: svg(p('M4 11h16M4 14.5h16'), p('M5.5 11V7.5M18.5 11V7.5M4.5 7.5h15'), p('M6 14.5V19M18 14.5V19')),
  track: svg(<rect key="o" x="2.8" y="6" width="18.4" height="12" rx="6" />, <rect key="i" x="7" y="9.6" width="10" height="4.8" rx="2.4" />),
  // Tabler: mountain
  hills: svg(p('M3 20h18l-6.921 -14.612a2.3 2.3 0 0 0 -4.158 0l-6.921 14.612'), p('M7.5 11l2 2.5l2.5 -2.5l2 3l2.5 -2')),
  // Tabler: beach
  beach: svg(
    p('M17.553 16.75a7.5 7.5 0 0 0 -10.606 0'),
    p('M18 3.804a6 6 0 0 0 -8.196 2.196l10.392 6a6 6 0 0 0 -2.196 -8.196'),
    p('M16.732 10c1.658 -2.87 2.225 -5.644 1.268 -6.196c-.957 -.552 -3.075 1.326 -4.732 4.196'),
    p('M15 9l-3 5.196'),
    p('M3 19.25a2.4 2.4 0 0 1 1 -.25a2.4 2.4 0 0 1 2 1a2.4 2.4 0 0 0 2 1a2.4 2.4 0 0 0 2 -1a2.4 2.4 0 0 1 2 -1a2.4 2.4 0 0 1 2 1a2.4 2.4 0 0 0 2 1a2.4 2.4 0 0 0 2 -1a2.4 2.4 0 0 1 2 -1a2.4 2.4 0 0 1 1 .25'),
  ),
  court: svg(<rect key="c" x="3" y="5" width="18" height="14" rx="1.5" />, p('M12 5v14M3 12h4M17 12h4'), <circle key="m" cx="12" cy="12" r="2.4" />),
  // Tabler: luggage
  travel: svg(
    p('M6 8a2 2 0 0 1 2 -2h8a2 2 0 0 1 2 2v10a2 2 0 0 1 -2 2h-8a2 2 0 0 1 -2 -2l0 -10'),
    p('M9 6v-1a2 2 0 0 1 2 -2h2a2 2 0 0 1 2 2v1'),
    p('M6 10h12'),
    p('M6 16h12'),
    p('M9 20v1'),
    p('M15 20v1'),
  ),
};

/* ── Exercise pictures ──────────────────────────────────────── */

/** One small picture per kind of movement. Figures face right; side on unless stated. */
export const ExercisePicture: Record<ExercisePictureKey, ReactNode> = {
  // Bottom of a squat: hips back, thighs level, arms out in front for balance.
  squat: svg(head(14, 5.6), p('M12.8 8.8 9 14.5'), p('M9 14.5h7l-1.8 6.5'), p('M12.1 10.2h6.4')),
  // A deadlift on the way up: flat back, arms hanging, the plate seen end on.
  hinge: svg(head(15.6, 7.2), p('M6.8 11 13 9.2'), p('M6.8 11 9 15.5l-.8 5.5'), p('M12.6 9.6l.2 6.9'), disc(12.8, 16.5, 2.8)),
  // Overhead press, from the front: bar locked out above the head.
  press: svg(head(12, 8.3, 1.8), p('M4 4.5h16M5 2.5v4M19 2.5v4'), p('M6.5 4.5 10 11h4l3.5-6.5'), p('M12 11v4.5'), p('M12 15.5l-2.5 5.5M12 15.5l2.5 5.5')),
  // Standing cable row: elbow drawn back past the body, the cable running to its post.
  row: svg(head(9.4, 4.3), p('M9 7.4V14'), p('M9 14l-2 7M9 14l2.5 7'), p('M9.2 8.8 6.2 11l4.6.4'), p('M10.8 11.4h8.2M19 6v15')),
  // Pull-up, from the front: hanging from the bar, elbows bent.
  pullup: svg(head(12, 7.3, 1.8), p('M3.5 3.5h17'), p('M7.5 3.5 6.5 8l3.5 2.5h4L17.5 8l-1-4.5'), p('M12 10.5v5'), p('M12 15.5l-1.5 5.5M12 15.5l1.5 5.5')),
  pushup,
  // Lunge: front thigh level, back knee near the floor, hands on hips.
  lunge: svg(head(12.2, 4.2), p('M11.6 7.4 11 13'), p('M11 13h4.5v7.5'), p('M11 13l-1.5 6-4.5 1.5'), p('M11.4 8.6 8.8 10.5l2.2 1.6')),
  // Farmer's carry, from the front: a weight in each hand.
  carry: svg(head(12, 4.3), p('M12 7.5V14'), p('M7 14l1.5-5.5h7L17 14'), p('M12 14l-2.5 7M12 14l2.5 7'), disc(6.8, 16.3, 1.8, 'l'), disc(17.2, 16.3, 1.8, 'r')),
  // Kettlebell swing at the top: standing tall, arms straight out, the bell held at chest height.
  swing: svg(head(9.2, 4.4), p('M8.8 7.5 8.4 14'), p('M8.4 14l-1 7M8.4 14l1.2 7'), p('M8.7 9 15.6 8.4'), p('M14.6 12 14.4 9.6q-.1-1.3 1.2-1.3h1.6q1.3 0 1.2 1.3L18.2 12'), p('M14.47 16.6a3 3 0 1 1 3.86 0z')),
  // Curl: upper arm by the side, forearm raised, the dumbbell end on.
  curl: svg(head(10.4, 4.3), p('M10 7.4V14'), p('M10 14l-1.2 7M10 14l1.2 7'), p('M10.3 8.6l1 4.4 3.6-2.6'), disc(15.4, 10, 1.9)),
  plank,
  stretch: stretching,
  run,
  // Star jump, from the front: arms and legs wide.
  jump: svg(head(12, 4.3), p('M12 7.5v6'), p('M5.5 4.5 12 9l6.5-4.5'), p('M7 20.5l5-7 5 7')),
  // Anything else: a dumbbell, tilted.
  general: svg(
    <g key="g" transform="rotate(-45 12 12)">
      <path d="M8 12h8" />
      <rect x="4.5" y="8" width="3.5" height="8" rx="1.2" />
      <rect x="16" y="8" width="3.5" height="8" rx="1.2" />
      <path d="M3 10.5v3M21 10.5v3" />
    </g>,
  ),
};

/* ── Timers ─────────────────────────────────────────────────── */

/** One for each kind of timer. */
export const TimerIcon: Record<TimerMode, ReactNode> = {
  // Work and rest, back and forth.
  intervals: svg(p('M3 15.5h3V8.5h4.5v7h3V8.5H18v7h3')),
  // A clock that starts again every minute.
  emom: svg(p('M19.8 13.5A8 8 0 1 1 17.7 6.3'), p('M19.8 3.8v3.6h-3.6'), p('M12 8v4.2l2.8 1.6')),
  // Round after round, for as long as it lasts.
  amrap: svg(p('M12 12c-1.6-2.2-3-3.4-4.8-3.4a3.4 3.4 0 0 0 0 6.8c1.8 0 3.2-1.2 4.8-3.4s3-3.4 4.8-3.4a3.4 3.4 0 0 1 0 6.8c-1.8 0-3.2-1.2-4.8-3.4z')),
  // Time running out.
  countdown: svg(p('M6.5 3.5h11M6.5 20.5h11'), p('M8 3.5c0 4.2 8 4.6 8 8.5s-8 4.3-8 8.5M16 3.5c0 4.2-8 4.6-8 8.5s8 4.3 8 8.5'), p('M9.6 18.6h4.8')),
  stopwatch: svg(<circle key="c" cx="12" cy="13.5" r="7.5" />, p('M12 9.5v4l2.5 2M9.5 3h5M18.5 6.5l1.3-1.3')),
};

export const ACTIVITY_OPTIONS = ACTIVITIES.map((a) => ({ ...a, icon: ActivityIcon[a.key] }));
export const SPACE_ICON_OPTIONS = SPACE_ICONS.map((a) => ({ ...a, icon: SpaceIcon[a.key] }));
export const EXERCISE_PICTURE_OPTIONS = EXERCISE_PICTURES.map((a) => ({ ...a, icon: ExercisePicture[a.key] }));
