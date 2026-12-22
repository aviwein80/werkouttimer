# Workout Timer

Phone-first gym timer with seven modes: Intervals, Tabata, Rest, EMOM, AMRAP, For Time and Boxing. A personal project.

The owner is non-technical: handle setup, tests and verification yourself, and explain results in
plain English.

## Accounts: read before any push or deploy

- GitHub: `aviwein80` only. Never any other account, above all not a work one.
- Vercel: the `avibruin-2537s-projects` scope only. Never any other team, above all not a work one.
- Check which account is active before every push or deploy: `gh api user --jq .login`, and the
  Vercel team list. Connected tools may be signed in to a different account. If it is not exactly
  the one named here, stop and ask.
- Do not push or deploy unless asked. Previews only: never deploy to production, buy a domain or
  spend money without the owner's explicit yes.
- This repository is public. Keep names, work details and secrets out of code, docs and commits.

## Stack

Vite, React, TypeScript (strict), Tailwind CSS v4, Vitest, vite-plugin-pwa. No backend: everything
lives in `localStorage`. The Archivo font is self-hosted in `src/assets`.

    npm run dev        # http://localhost:5173
    npm test           # engine, mode, cue, preset, history, storage and format tests
    npm run test:e2e   # real-browser tests on the production build (once: npx playwright install chromium)
    npx tsc --noEmit   # type check
    npm run build      # type check and production build (offline support only works in this build)

## Layout

- `src/engine/`: pure logic, no browser APIs. `timer.ts` (state machine), `cues.ts` (which sound is
  due when), `workout.ts` (modes, their settings, limits and phases), `presets.ts` (saved library),
  `history.ts` (which workouts are kept, and what is said about them).
- `src/lib/workoutStore.ts`: the only place the engine meets the device (storage, sound, vibration,
  wake lock, visibility). React reads its snapshots.
- `src/lib/`: `audio.ts` (booking cues), `tones.ts` (sound packs as data), `storage.ts` (everything
  saved, and the checks on reading it back), `typedInput.ts` (what a typed number means),
  `wakeLock.ts`, `format.ts`.
- `src/hooks/`: `useTheme.ts`, `useBackButton.ts`.
- `src/components/`: `SetupScreen` with `ModeBar` and `ModeFields`; `RunScreen` with `RunControls`,
  its words and numbers coming from `runDisplay.ts`; `HistorySheet`, `PresetsSheet` and
  `SettingsSheet` in `Sheet`; `ConfirmDialog` for the few things worth asking about.
- `e2e/`: Playwright tests. They judge colours and buttons by their pixels, not by their styles.

To add a mode: extend `ModeSettings`, `MODES`, `DEFAULT_SETTINGS` and `buildPhases` in `workout.ts`,
then follow the type errors. `modes.test.ts` runs its drift, pause and reload tests on it by itself.

## Timer rules (no drift)

- Time left is always `phaseEndsAt - Date.now()`. Never count ticks. Intervals and animation frames
  only decide when to look at the clock.
- Engine functions are pure and take `now` as an argument.
- Each phase is chained from the exact end of the last one, not from when the change was noticed.
- Save on every start, pause, resume, skip, adjust and phase change. Resync on `visibilitychange`,
  `focus` and `pageshow`.
- Counting up is the same maths: elapsed is phase length minus time left. A stopwatch with no cap is
  a 10-hour phase (`OPEN_ENDED_MS`), not a special case.
- The rest timer never gets a get-ready countdown.
- Any engine change needs a test covering time jumps and reload recovery.

## iOS audio rules

- `CuePlayer.unlock()` must run synchronously inside a tap or key handler, never after an `await`.
- Open the audio device before reading the clock in `start()`, or the first tone comes in late.
- `navigator.audioSession.type` is "ambient" by default, so music keeps playing. This also means the
  iPhone silent switch mutes cues, hence the visual pulse on every phase change. "playback" (the Loud
  setting) overrides the switch but pauses music, so it stays opt-in.
- All sounds are synthesized from `tones.ts`. No audio files.
- Cues are booked ahead on the audio clock, then rebooked whenever the context stops or slips.
- A reload needs a fresh tap before sound works. The app says so on screen.
- iPhones have no web vibration. Feature-detect it and the wake lock, and fail silently.

## UI standards

- On the running screen colour means phase and nothing else: prep gold, work emerald, rest coral, done
  teal. The main button there is ink on ground, the others are frosted glass.
- On the setup screen and its sheets colour means mode: one accent each, set by `data-mode`. It goes on
  the glow at the top, the chosen mode, Start, switches and picked chips. No quotes, ads or decoration.
- In the dark theme Get ready is black on gold. Amber dark enough for white digits is brown.
- Text keeps 5:1 or better on every shade it can sit on. `look.spec.ts` checks all of them.
- Materials live in `index.css`: `surface` (rows), `key` (minus and plus), `chip`, `glass`, `press`.
  Never animate a button's colours: if it stalls at a phase change, the label cannot be read.
- The draining background is the progress indicator. Do not add a ring or bar. It slides down rather
  than shrinking, so its bright edge stays crisp.
- Motion: digits pulse on 3-2-1, two rings go out once on Done, sheets spring open. All of it is off
  under `prefers-reduced-motion`, and the screen must be complete with every animation stalled.
- One solid button per screen: the main action for that mode. The rest are glass.
- The setup screen stays bare. App-wide options belong in the settings sheet, not on it.
- Digits use tabular figures and keep one size for a whole phase. Minutes never get a leading zero.
- Tap targets are at least 48x48px. Controls must not move when the state changes.
- Guard results against stray taps: the round counter stays put after the buzzer, the Done buttons
  ignore taps for a beat, and an early Finish can be undone until the time cap.
- Never hide a control until an animation has played: browsers can stall animations, and the control
  then never shows. Draw it at once and hold back its taps instead.
- Exit and Restart ask first while running and act at once while paused. Exit hides only while
  locked. Unlock needs a hold. Space pauses and resumes.
- All seven modes are always in view. No sideways-scrolling rows.
- Light needs `color-scheme: only light` and the `darkreader-lock` tag, or Android's dark theme for
  websites and the Dark Reader extension turn it dark again.
- Respect safe-area insets. Check 320x568, 390x844, 667x375, 844x390, tablet and desktop, in both
  themes, for sideways scrolling and clipped text.

## Back button

- A running workout has its own browser history entry. Back asks while running, returns to setup when
  paused or done, and does nothing while locked.
- Safari skips entries added without a recent tap, so `useBackButton` adds a fresh one on the next
  tap. Playwright's `goBack()` does not show this: check changes in real Safari.

## Workout history

- Finished workouts are always kept. One cut short is kept from 30 seconds on, as "Ended early".
- Time is time worked: no get-ready countdown, no pauses, and only the used part of a skipped phase.
- One workout is one entry, by its start time. Saving it again updates it, undoing a Finish removes it.
- A workout that ends while the app is closed is saved the next time the app opens.

## Home screen app (PWA)

- Keep `apple-mobile-web-app-status-bar-style` on `default`. `black-translucent` leaves a dead strip
  at the bottom on iOS 26 and later (WebKit bug 313800). iOS reads this tag when the icon is added,
  so remove and re-add the icon to test a change.
- The root background follows the current phase, so any strip iOS leaves outside the page blends in.
  `RunScreen` paints its own ground on top, or the draining fill would not be visible.
- `theme-color` follows the theme, in `useTheme.ts` and the inline script in `index.html`.
- An app update must never reload the page mid-workout.
