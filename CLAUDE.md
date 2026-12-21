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
    npm test           # engine, mode, cue, preset, storage and format tests
    npx tsc --noEmit   # type check
    npm run build      # type check and production build (offline support only works in this build)

## Layout

- `src/engine/`: pure logic, no browser APIs. `timer.ts` (state machine), `cues.ts` (which sound is
  due when), `workout.ts` (modes, their settings, limits and phases), `presets.ts` (saved library).
- `src/lib/workoutStore.ts`: the only place the engine meets the device (storage, sound, vibration,
  wake lock, visibility). React reads its snapshots.
- `src/lib/`: `audio.ts` (booking cues), `tones.ts` (sound packs as data), `storage.ts` (everything
  saved, and the checks on reading it back), `wakeLock.ts`, `format.ts`.
- `src/components/`: `SetupScreen` with `ModeBar` and `ModeFields`; `RunScreen` with `RunControls`,
  its words and numbers coming from `runDisplay.ts`; `PresetsSheet` and `SettingsSheet` in `Sheet`.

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

- Colour means phase and nothing else: prep amber, work emerald, rest coral, done blue. Buttons are
  ink on ground. No gradients, quotes, ads or decoration.
- The draining background is the progress indicator. Do not add a ring or bar.
- One solid button per screen: the main action for that mode. The rest are outlined.
- The setup screen stays bare. App-wide options belong in the settings sheet, not on it.
- Digits use tabular figures and keep one layout for a whole phase, so they never jump.
- Tap targets are at least 48x48px. Controls must not move when the state changes.
- Guard results against stray taps: the round counter stays put after the buzzer, Repeat appears a
  beat late, and an early Finish can be undone.
- Reset and unlock need a hold while running. Space pauses and resumes.
- Respect safe-area insets. Check 320x568, 390x844, 667x375, 844x390, tablet and desktop, in both
  themes, for sideways scrolling and clipped text.

## Home screen app (PWA)

- Keep `apple-mobile-web-app-status-bar-style` on `default`. `black-translucent` leaves a dead strip
  at the bottom on iOS 26 and later (WebKit bug 313800). iOS reads this tag when the icon is added,
  so remove and re-add the icon to test a change.
- The root background follows the current phase, so any strip iOS leaves outside the page blends in.
  `RunScreen` paints its own ground on top, or the draining fill would not be visible.
- `theme-color` follows the theme, in `useTheme.ts` and the inline script in `index.html`.
- An app update must never reload the page mid-workout.
