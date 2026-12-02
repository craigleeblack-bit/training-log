// Sounds and vibration for timers, made in the page with Web Audio (no sound
// files to download). Moved here from timerContext.tsx so the rest alarm test
// in Settings can play the same sounds (docs/plans/rest-timer.md).

let audio: AudioContext | undefined;

/**
 * Make sure the sound system is running. Browsers only let a page start sound
 * after a tap, so call this from a tap if the sound itself comes later (the
 * alarm test plays 30 seconds after its button).
 */
export function unlockAudio(): void {
  try {
    audio ??= new AudioContext();
    if (audio.state === 'suspended') void audio.resume();
  } catch {
    // No audio available.
  }
}

/** A short soft sine note: `freq` in hertz, `ms` long, starting `when` seconds from now. */
export function beep(freq: number, ms: number, when = 0): void {
  try {
    audio ??= new AudioContext();
    if (audio.state === 'suspended') void audio.resume();
    const t = audio.currentTime + when;
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.35, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + ms / 1000);
    osc.connect(gain).connect(audio.destination);
    osc.start(t);
    osc.stop(t + ms / 1000 + 0.05);
  } catch {
    // No audio available: the vibration and display still work.
  }
}

export const buzz = (pattern: number | number[]): void => {
  try {
    navigator.vibrate?.(pattern);
  } catch {
    /* unsupported */
  }
};

/** Today's end-of-timer sound: three quiet notes and a vibration. */
export function finishChime(sound: boolean, vibrate: boolean): void {
  if (sound) {
    beep(880, 180);
    beep(880, 180, 0.25);
    beep(1175, 420, 0.5);
  }
  if (vibrate) buzz([200, 100, 200, 100, 400]);
}

/**
 * The proposed new alarm (rest-timer plan, step 2), on trial in the alarm
 * test: three rising bursts, played twice (about 2 seconds), with a square
 * wave softened by a filter so it has bite without being harsh, near full
 * volume, and a longer vibration.
 */
export function newAlarm(): void {
  try {
    audio ??= new AudioContext();
    if (audio.state === 'suspended') void audio.resume();
    const ctx = audio;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 3000;
    filter.connect(ctx.destination);
    const burst = (freq: number, at: number) => {
      const t = ctx.currentTime + at;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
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
    // No audio available.
  }
  buzz([400, 150, 400, 150, 800]);
}
