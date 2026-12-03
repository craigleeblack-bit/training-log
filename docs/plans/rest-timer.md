# Rest timer: a clear alarm, even with the phone locked

Planned 2 December 2026. Not working until the owner has tried it on the
phone (his words).

**Goal and why.** The rest between sets must end with a sound the owner
hears over his music, with the phone in a pocket and possibly locked, and
bring him back to the exercise.

**The owner's phone:** Android, with music playing from it while training
(answered 2 December 2026).

## What exists already

- Tapping Log on a set starts a rest of that exercise's length
  (`afterSet` in `src/screens/SessionFlow.tsx`), shown as a ring with
  "− 15 s / + 15 s" on the exercise screen; a rest bar elsewhere in the
  session. When it ends, the exercise screen shows the next set. The owner
  is happy with this flow (2 December 2026).
- The screen is held awake while any timer runs (`src/lib/wakeLock.ts`).
- Sounds are short sine beeps made in the page (`beep` in
  `src/timerContext.tsx`, Web Audio, gain 0.35): three quiet notes at the
  end, short pips for the last 3 seconds, vibration.

**The owner's decision on the button:** it just says **Rest**, not "Log 12 ×
6 then rest 1:00". Resting after a set is obvious. (Small decision here:
with no rest to follow, the last set or no rest set, it says **Log**.)

## What a web app can do on Android with the screen locked

Researched and reasoned, **not yet tried on the phone**:

- **Screen on (as now):** works. The wake lock keeps the screen on during a
  rest, so it only locks if the power button is pressed or battery saver
  refuses the lock.
- **Locked:** Chrome keeps a hidden page's timers running for the first few
  minutes, slowed to about once a second, then may freeze it. A rest is 1–3
  minutes, so the page should still be awake when it ends. If it is, it can:
  - show a **system notification** through the app's service worker: the
    phone's notification sound and vibration, heard over music (music dips
    for a moment rather than stopping), shown on the lock screen; tapping it
    opens the app on the exercise. Needs notification permission once.
    Nothing leaves the phone, so it is not a new "data leaves the device"
    case;
  - play a **beep** in the page: this plays at music volume on the same
    channel, so it may be lost under the music.
- **Not possible from a web app:** a notification scheduled in advance that
  fires even if Chrome has frozen the page (Chrome's "Notification
  Triggers" never shipped).
- **iPhone, for the record:** a home-screen web app stops when the screen
  locks; none of the above works there.

## Options if the test shows locked-screen alarms are unreliable

| Option | Works locked? | Cost |
|---|---|---|
| A. Screen stays on during rest (now), plus a dark "pocket" rest screen | Only if not locked by hand | Free; some battery |
| B. Notification from the page (the plan below) | Probably, for rests of a few minutes | Free; part of this plan |
| C. Web Push: a small server sends the alarm at the right time | Yes, if the phone has signal | A free-tier server to set up and keep; a fourth "data leaves the device" case (a time and a push address), which needs the owner's say-so; fails in a gym with no signal |
| D. A real Android app wrapping this one (Capacitor) with exact alarms | Yes | Days of work, Android Studio, installing an APK by hand; updates stop arriving by publishing; two things to maintain |
| E. The phone's own clock timer or a watch | Yes | Free; a manual step each set |

Recommendation: test B first. If B fails, A is what's left without cost;
C and D are big enough to be their own decision.

## Steps

### 1. The test (publish with the version number)

- [x] A "Rest alarm test" row at the bottom of Settings (temporary; removed
  in step 4). Four buttons, each "in 30 s": **beep now** (today's sound),
  **new alarm** (step 2's sound), **notification**, **notification + new
  alarm**. Each asks for notification permission first if needed.
- [x] A small service-worker addition (`public/sw-alarm.js`, pulled in
  through `workbox.importScripts` in `vite.config.ts`) so tapping the
  notification focuses the app and opens the address it carries.

**Built 2 December 2026** (`src/screens/AlarmTest.tsx`, `src/sounds.ts`,
`public/sw-alarm.js`). Small decisions: a switch above the buttons picks
**In 30 s** or **In 3 min**, so the 3-minute run needs no second set of
buttons; only the two notification buttons ask for permission (the beeps
need none); after each run the card says how late it went off and whether
the screen was off, which answers "how late?". The notification says "Rest
over", stays until dismissed, and tapping it opens Settings (step 3 will
carry the exercise's address). Today's sounds moved unchanged from
`timerContext.tsx` to `src/sounds.ts`, beside the new alarm on trial.
Checked in the built preview at 375 px: the card, the blocked-notification
message (the preview browser blocks notifications), "Today's beep" going
off after 30 s, the new alarm playing without errors, and `sw.js`
importing `sw-alarm.js`. **Not tried on a phone**: the notification and
its tap are untested anywhere until the owner runs it.

**First results (owner, 2 December 2026, Android, music on):**
- The music never dipped. He could only just hear the alarm over it.
- The **new alarm** was easier to hear but a little obnoxious: step 2
  should land **in between** (for example a triangle wave rather than
  square, a little quieter than 0.9, the bursts kept).
- He doesn't always hear the spoken round-to-round voice on timers (maybe
  distraction); worth checking its volume in step 2.
- Lock screen: he saw no notification there, but his phone may be set to
  hide notifications on the lock screen. Ran "In 30 s" only, not "In 3
  min".
- **3-minute run, phone locked: failed** (reported later the same day).
  Nothing sounded while locked; on unlocking, the card said it had gone
  off late. Chrome froze the hidden page and only ran the alarm when the
  phone was unlocked. So **option B is not reliable** for rests of a few
  minutes with the phone locked; 30 seconds worked.
- **Decided (owner, 2 December 2026): option A for now.** He leaves the
  phone unlocked between sets, so the screen held on during a rest is
  enough at home. **But in the gym he will need it to work with the phone
  locked**: that is a later decision between C and D. A gym may have no
  signal, which rules out C (Web Push), so D (a real Android app wrapping
  this one) is the likely answer. Not planned yet; raise it when he starts
  training in a gym.

Done when the owner has run each button with music playing and the phone
locked straight after the tap, then again with a 3-minute wait, and
reported: heard it? music paused or dipped? how late? Results go here.

### 2. Clearer sounds and the Rest button

- [x] A new end-of-rest alarm: three rising bursts, repeated twice (about
  2 seconds), a tone with more bite than a sine (square or triangle,
  filtered), near full volume; the 3-2-1 pips lower and distinct; a longer
  vibration. Same for every timer's finish, so Timer tab timers gain too.
- [x] The Log button reads **Rest** when a rest follows (else **Log**). If
  design review step 3 is built first, this goes in its new Log button.
  *Design review step 3 was built first (2 December 2026):* the button's
  words come from one function, `logLabel` in `src/screens/SessionFlow.tsx`;
  what follows ("then rest 1:00") is `nextNote`, shown on the button's
  right. Relabel there, and drop the right-hand note if "Rest" says it.

**Built 3 December 2026** (`src/sounds.ts`, `src/timerContext.tsx`,
`src/lib/afterSet.ts` with its test, `src/screens/SessionFlow.tsx`):
- **The alarm** (`finishChime`, every timer's finish): the trial's three
  rising bursts played twice, now mostly a **triangle wave** (0.6) with a
  little square (0.15) for bite, through a 2500 Hz filter. Louder than the
  old sine at 0.35, softer than the trial's square at 0.9. Longer vibration
  (400-150-400-150-800 ms).
- **3-2-1 pips:** a lower triangle note (494 Hz, 0.5), so they are not
  mistaken for the alarm. **Round-to-round note** (work / rest begins): a
  triangle note at 0.55, louder than before.
- **The spoken voice:** it was already at the most a web page can ask for
  (volume 1; the phone's own volume decides the rest). It used to start at
  the same moment as the round-change note, which could mask its first
  word; it now waits 0.35 s for the note to finish. If it is still missed,
  the louder round-change note carries the change on its own.
- **The alarm test card** (still in Settings until step 4) now offers "Old
  beep", "Loud trial alarm" and "New alarm" side by side, so the owner can
  compare them over music.
- **The button:** reads **Rest** when logging the set starts a rest, with
  no note on its right (its spoken label says "Log set 1 and rest 1:00");
  **Log** otherwise (last set, no rest set, a finished session); "Log,
  left · then right" on a first side; "Log · then Pull-ups" in a superset.
  One rule, `whatFollows` in `src/lib/afterSet.ts`, decides both the words
  and whether a rest actually starts, so they cannot disagree.

Checked in the dev preview at 375 px: "Log" with no rest, "Rest" once a
rest is set, tapping it starts the rest, the rest ends on set 2, no console
errors; every sound plays without error. 329 tests and the build pass.
**Not heard on the phone**: whether it is "in between" is the owner's call.

### 3. The rest screen held on (option A, chosen 2 December 2026)

Option B failed the 3-minute locked test, so the notification step is
dropped. Instead:

- [x] A dark "pocket" rest screen: during a rest the exercise screen
  dims to a near-black face with the countdown in large, dim figures, so
  the screen held on by the wake lock costs little battery. A tap anywhere
  brings back the normal screen. Small decision for the build: whether it
  ignores stray pocket touches (for example needs a long press).
- [x] If the wake lock is refused (battery saver), one quiet line on the
  rest screen says the alarm may not sound if the phone locks.

**Built 3 December 2026** (`usePocket` and the rest view in
`src/screens/SessionFlow.tsx`, `src/lib/wakeLock.ts`, `src/timerContext.tsx`,
`.pocket` in `src/styles.css`):
- The rest screen goes **black after 6 seconds untouched**, with "REST" and
  the countdown large in dim grey (the same in light and dark mode). Not
  while ⓘ or the format sheet is open. When the rest ends the normal
  screen is back with the next set, and the alarm sounds.
- **Small decision, stray touches:** a single tap wakes it, not a long
  press. The pocket screen is one big button that only wakes the screen:
  a touch on it never reaches "Start set now" or "− 15 s" underneath, so a
  stray pocket touch can at worst light the screen. Touching the normal
  rest screen restarts the 6 seconds, and it goes dark again by itself. A
  long press would make a quick glance awkward for no gain.
- **Wake lock refused** (battery saver, a browser without it): "The phone
  won't keep the screen on. If it locks, the alarm may not sound." under the
  ring, and on the pocket screen. `useWakeLock` now says whether it was
  refused; the timer passes it on as `wakeRefused`.

Checked in the dev preview at 375 px, light and dark: black after 6 s; a
tap where "Start set 3 now" lies beneath only woke it, the rest ran on;
touching the rest screen restarted the wait; the pocket screen left by
itself when the rest ended; the warning line with the lock refused (the
preview pane refuses it) and gone with a stand-in lock that succeeds. 329
tests and the build pass. **Not tried on the phone**: real battery saver,
and a phone in a pocket.

**Not done here:** the next item (go back to the exercise when a rest ends
elsewhere) was not in this build's brief. Note for whoever builds it:
`owner` on the timer is now taken by EMOM and Intervals runs
(`src/lib/methodRun.ts`), so the rest needs its own field.
- [x] The running timer remembers which exercise started the rest (an
  `owner` address stored with it in `timerContext.tsx`). When the rest
  ends and the app is elsewhere (another tab, the routine list), it goes
  back to that exercise. The choice is a pure function in `src/lib` with a
  test.
  **Built 3 December 2026** (`src/lib/restReturn.ts` with its test,
  `src/screens/RestReturn.tsx`). The rest has its own field, `returnTo`.
  It stays put with a sheet open, while typing, on a route being recorded
  or the gym pass; tapping the "Rest" pill goes back by hand. A rest
  between two exercises has nowhere to go back to. Checked in the preview
  at 375 px; not tried on the phone.
- [x] With option B failing: stop and ask the owner which option to take
  (asked; option A chosen, above).

### 4. Tidy

- [ ] Remove the test row; README "Limits worth knowing" gets one line on
  rest alarms with the phone locked; STATUS.

## How it's checked

- Automated: the "go back to the exercise?" function, and the cue timings
  if they become a pure function. Sound and notifications can't be tested
  automatically.
- Preview: the Rest label; the notification on a desktop browser (hidden
  tab); returning to the exercise from another tab.
- **On the phone (the real check):** a whole session with music on and the
  phone locked between sets. Is the alarm clear over the music? Does tapping
  the notification land on the exercise? Any rest missed or late?

## Out of scope

- Options C and D (each its own decision).
- Rest on tick-off exercises (the owner didn't ask for it).

## Overlap with design review step 3

Step 3 rebuilds the exercise screen ("reps hero": one Log button at the
bottom, rest under ⓘ). Steps 1 and 3 here don't touch its layout (sounds,
service worker, timer state). Step 2's button label overlaps: whichever is
built second follows the other.
