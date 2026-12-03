// Sounds and vibration for timers, made in the page with Web Audio (no sound
// files to download). Moved here from timerContext.tsx so the rest alarm test
// in Settings can play the same sounds (docs/plans/rest-timer.md).

let audio: AudioContext | undefined;

/** The sound system, started if it can be. Undefined when the browser has none. */
function ctx(): AudioContext | undefined {
  try {
    audio ??= new AudioContext();
    if (audio.state === 'suspended') void audio.resume();
    return audio;
  } catch {
    return undefined;
  }
}

/**
 * Make sure the sound system is running. Browsers only let a page start sound
 * after a tap, so call this from a tap if the sound itself comes later (the
 * alarm test plays 30 seconds after its button).
 */
export function unlockAudio(): void {
  ctx();
}

/**
 * One note: `freq` in hertz, `ms` long, starting `when` seconds from now.
 * `wave` is its colour: a sine is soft, a triangle carries further without
 * being harsh. `peak` is its loudness, 0 to 1.
 */
export function tone(freq: number, ms: number, when = 0, wave: OscillatorType = 'sine', peak = 0.35): void {
  const c = ctx();
  if (!c) return; // No audio: the vibration and display still work.
  try {
    const t = c.currentTime + when;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = wave;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(peak, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + ms / 1000);
    osc.connect(gain).connect(c.destination);
    osc.start(t);
    osc.stop(t + ms / 1000 + 0.05);
  } catch {
    /* no audio */
  }
}

/** A short soft sine note (the timer's start and halfway beeps). */
export function beep(freq: number, ms: number, when = 0): void {
  tone(freq, ms, when);
}

export const buzz = (pattern: number | number[]): void => {
  try {
    navigator.vibrate?.(pattern);
  } catch {
    /* unsupported */
  }
};

/**
 * The 3-2-1 pips before a phase ends: lower than the alarm and a triangle
 * rather than a sine, so they are heard without being mistaken for it.
 */
export function pip(): void {
  tone(494, 120, 0, 'triangle', 0.5);
}

/**
 * A new phase begins (work or rest in an interval timer): one clear note, so
 * the change is heard even when the spoken "Round 3" is missed. Higher for work.
 */
export function phaseCue(work: boolean): void {
  tone(work ? 1047 : 660, 320, 0, 'triangle', 0.55);
}

/**
 * The end-of-timer alarm, for every timer's finish (rest-timer plan, step 2).
 * Three rising bursts, played twice (about 2 seconds). The owner found the
 * trial's square wave at 0.9 clear but "a little obnoxious", and the old sine
 * at 0.35 too quiet over music, so this sits in between: mostly a triangle
 * wave with a little square for bite, softened by a filter, at about 0.75.
 */
export function finishChime(sound: boolean, vibrate: boolean): void {
  if (sound) {
    const c = ctx();
    if (c) {
      try {
        const filter = c.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 2500;
        filter.connect(c.destination);
        const burst = (freq: number, at: number) => {
          const t = c.currentTime + at;
          for (const [wave, peak] of [
            ['triangle', 0.6],
            ['square', 0.15],
          ] as const) {
            const osc = c.createOscillator();
            const gain = c.createGain();
            osc.type = wave;
            osc.frequency.value = freq;
            gain.gain.setValueAtTime(0.0001, t);
            gain.gain.exponentialRampToValueAtTime(peak, t + 0.015);
            gain.gain.setValueAtTime(peak, t + 0.14);
            gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
            osc.connect(gain).connect(filter);
            osc.start(t);
            osc.stop(t + 0.22);
          }
        };
        for (const start of [0, 0.95]) {
          burst(880, start);
          burst(1175, start + 0.25);
          burst(1568, start + 0.5);
        }
      } catch {
        /* no audio */
      }
    }
  }
  if (vibrate) buzz([400, 150, 400, 150, 800]);
}

/** TEMPORARY, for the alarm test card until step 4 removes it: the old quiet finish, three sine notes. */
export function oldChime(): void {
  beep(880, 180);
  beep(880, 180, 0.25);
  beep(1175, 420, 0.5);
  buzz([200, 100, 200, 100, 400]);
}

/** TEMPORARY, for the alarm test card until step 4 removes it: the louder square-wave trial alarm. */
export function trialAlarm(): void {
  const c = ctx();
  if (c) {
    try {
      const filter = c.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 3000;
      filter.connect(c.destination);
      const burst = (freq: number, at: number) => {
        const t = c.currentTime + at;
        const osc = c.createOscillator();
        const gain = c.createGain();
        osc.type = 'square';
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.exponentialRampToValueAtTime(0.9, t + 0.01);
        gain.gain.setValueAtTime(0.9, t + 0.13);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
        osc.connect(gain).connect(filter);
        osc.start(t);
        osc.stop(t + 0.2);
      };
      for (const start of [0, 0.95]) {
        burst(880, start);
        burst(1175, start + 0.25);
        burst(1568, start + 0.5);
      }
    } catch {
      /* no audio */
    }
  }
  buzz([400, 150, 400, 150, 800]);
}
