// TEMPORARY: the rest alarm test at the bottom of Settings (docs/plans/rest-timer.md,
// step 1). It answers one question on the owner's Android phone: with music playing
// and the screen locked, which way of sounding an alarm is heard? Each button
// sounds its alarm after a delay; the owner locks the phone straight after the tap.
// Removed in step 4 of that plan, once the results are in.

import { useEffect, useRef, useState } from 'react';
import { SectionTitle, useFeedback } from '../ui';
import { finishChime, oldChime, trialAlarm, unlockAudio } from '../sounds';

type Kind = 'beep' | 'trial' | 'alarm' | 'note' | 'both';

// Since step 2, "New alarm" is the one every timer now plays (between the two
// below); the old beep and the loud trial stay here to compare until step 4.
const KINDS: { kind: Kind; label: string }[] = [
  { kind: 'beep', label: 'Old beep' },
  { kind: 'trial', label: 'Loud trial alarm' },
  { kind: 'alarm', label: 'New alarm' },
  { kind: 'note', label: 'Notification' },
  { kind: 'both', label: 'Notification + new alarm' },
];

const DELAYS = [30, 180] as const;
const delayWord = (s: number) => (s < 60 ? `${s} s` : `${s / 60} min`);

/** Ask once for permission to show notifications. True when allowed. */
async function allowNotifications(): Promise<boolean> {
  if (!('Notification' in window)) return false;
  if (Notification.permission === 'granted') return true;
  if (Notification.permission === 'denied') return false;
  return (await Notification.requestPermission()) === 'granted';
}

/**
 * Show a system notification: the phone's own notification sound and vibration,
 * shown on the lock screen. Through the service worker where there is one (the
 * installed app; Android allows no other way); the dev server has none, so it
 * falls back to a plain page notification there. Nothing leaves the device.
 */
async function notify(lateBy: number): Promise<void> {
  const title = 'Rest over';
  const options: NotificationOptions & { vibrate?: number[]; renotify?: boolean } = {
    body: `Alarm test: ${lateBy} s late. Tap to open the app.`,
    icon: 'icon-192.png',
    tag: 'rest-alarm-test',
    renotify: true,
    requireInteraction: true,
    vibrate: [400, 150, 400, 150, 800],
    // Where tapping it goes (public/sw-alarm.js). Step 3 will carry the exercise's address.
    data: { url: './#/settings' },
  };
  const reg = await navigator.serviceWorker?.getRegistration();
  if (reg) await reg.showNotification(title, options);
  else new Notification(title, options);
}

export default function AlarmTest() {
  const { toast } = useFeedback();
  const [delay, setDelay] = useState<number>(30);
  const [waiting, setWaiting] = useState<{ kind: Kind; at: number }>();
  const [result, setResult] = useState<string>();
  const timer = useRef<number>();

  // Leaving Settings cancels a test that is still waiting.
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const start = async (kind: Kind) => {
    // The sound system must be started by this tap: the sound itself comes later, maybe with the screen locked.
    unlockAudio();
    if ((kind === 'note' || kind === 'both') && !(await allowNotifications())) {
      toast('Notifications are blocked. Allow them for this app in Chrome’s site settings.');
      return;
    }
    window.clearTimeout(timer.current);
    const at = Date.now() + delay * 1000;
    setWaiting({ kind, at });
    setResult(undefined);
    timer.current = window.setTimeout(() => {
      // How late the page woke up: with the screen locked, Chrome slows a hidden page's timers.
      const late = Math.max(0, Math.round((Date.now() - at) / 1000));
      if (kind === 'beep') oldChime();
      if (kind === 'trial') trialAlarm();
      if (kind === 'alarm' || kind === 'both') finishChime(true, true);
      if (kind === 'note' || kind === 'both') void notify(late).catch(() => toast('Could not show a notification.'));
      setWaiting(undefined);
      setResult(`${KINDS.find((k) => k.kind === kind)?.label}: went off ${late} s late${document.hidden ? ', screen off' : ''}.`);
    }, delay * 1000);
  };

  const cancel = () => {
    window.clearTimeout(timer.current);
    setWaiting(undefined);
  };

  return (
    <>
      <SectionTitle>Rest alarm test</SectionTitle>
      <div className="card stack">
        <p className="sub">
          Temporary. Play music, tap one, lock the phone straight away and wait. Did you hear it over the music?
        </p>
        <div className="seg" role="group" aria-label="Wait before the alarm">
          {DELAYS.map((s) => (
            <button key={s} type="button" className={delay === s ? 'on' : undefined} aria-pressed={delay === s} onClick={() => setDelay(s)}>
              In {delayWord(s)}
            </button>
          ))}
        </div>
        {KINDS.map(({ kind, label }) => (
          <button key={kind} className="btn" disabled={!!waiting} onClick={() => void start(kind)}>
            {label}
          </button>
        ))}
        {waiting && (
          <div className="spread">
            <span>
              {KINDS.find((k) => k.kind === waiting.kind)?.label} in {delayWord(delay)}…
            </span>
            <button className="btn small" onClick={cancel}>
              Cancel
            </button>
          </div>
        )}
        {result && <p className="sub">{result}</p>}
      </div>
    </>
  );
}
