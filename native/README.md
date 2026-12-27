# Pursuit Iron — native Android app

This is the Kotlin and Jetpack Compose UI for Pursuit Iron (Material 3 Expressive),
the design the web app's next UI follows. The app is the UI: its job is to display
everything the rewrite engine decides and to record what the lifter does. Training
decisions belong to the engine (`draft/m3e-numeric-history-after-b926`), not to
this module.

## Layout

```
native/
  app/      Compose UI, view model and Android adapters
            package io.github.extracteddeath.pursuitiron
    model/      UI state shapes, plus screen-side engines that :engine replaces
    viewmodel/  PursuitViewModel, the single owner of UI state and actions
    ui/theme/   palettes, type, shape, motion and haptics
    ui/components/  shared Expressive components
    ui/screens/     one file per screen or sheet group
  engine/   Gradle module that compiles ../native-portable/src (package iron.portable)
  engine-js/  Bridge to the shared engine: the web engine itself, bundled at build
            time and run on the device (package iron.shared)
    data/       StateStore: saves app state on the device
  ENGINE-MAP.md   where each engine feature is displayed, and the preview rules
                  that stand in until it is connected
```

`:engine` does not copy the portable sources. It compiles the same files that
`.github/workflows/iron-native-portable.yml` checks against the web engine's
fixtures, so there is one Kotlin engine on the branch.

## Build

Requirements: JDK 21, an Android SDK with platform 37, and Node.js 22 with
`npm ci` run at the repository root (the build bundles the shared engine).

```
cd native
./gradlew :engine:build          # portable engine only, no Android SDK needed
./gradlew :app:assembleDebug     # debug APK
```

CI runs both on every push to a `native/**` branch (`iron-native-app.yml`) and
uploads the debug APK. It also fails if generator leftovers (old package names,
hashed asset names) come back.

Release signing reads `PI_UPLOAD_KEYSTORE`, `PI_UPLOAD_STORE_PASSWORD`,
`PI_UPLOAD_KEY_ALIAS` and `PI_UPLOAD_KEY_PASSWORD`. Without them a release build is
unsigned. Nothing here publishes.

### The app file for the phone

`iron-native-app.yml` with `app_file` on builds the debug APK Haiden installs by hand.
Its key is made from the repository secret `PURSUIT_APP_KEY` (a random text of 40 or more
characters, `tools/app_key.py`), and its number is the CI run's, so each file installs over
the last and the data stays. Losing or changing that text ends this: the next file would
need an uninstall. `earlier_run` checks a backup from an older file; `rehearse` runs it all
with a throwaway key and keeps nothing. A copy from Google Play is signed by Play instead,
so it won't install over this one.

## Where it stands

- State is saved on the device (`data/StateStore.kt`): programs, gyms, settings,
  the workout in progress and every finished workout. It survives a restart and a
  process kill mid-workout.
- Finished workouts feed lift history, the You stats and the Today recovery tiles.
  With nothing logged those show empty, not sample numbers.
- Only on Android: check-in photos on Progress › Body (`data/ProgressPhotos.kt`), saved in the
  app's private folder without their location and left out of backups; the home screen widget and
  the workout reminder (`platform/`), which read a small saved copy of the engine's next workouts
  (`model/TodaySnapshot.kt`), so they plan nothing themselves; and both are turned on in Settings.
- Effort shows as RIR or RPE (`model/EffortScale.kt`); it is always saved and sent to the engine
  as reps in reserve.
- A lift's notes (`ui/screens/LiftNotesSheet.kt`) and the muscle map on Progress › Volume
  (`ui/screens/MuscleMapCard.kt`) are the engine's, with the same words and body as the web.
- Plan and the weekly set cards on Progress, Coach, Coach review and the workout
  recap read the engine's weeks (`planWeeks`, `engine/EngineWeeks.kt`). A program
  the engine didn't build shows no volume there, not sample numbers.
- Coach is the engine's (`engine/EngineCoach.kt`, `ui/screens/CoachScreen.kt`): block
  evidence, permissions, decisions, and the next block to approve or decline.
- A program can be written by hand, or the current one changed in any way and saved as a
  new version (`ui/screens/HandProgramScreen.kt`, `iron/shared/SharedHandProgram.kt`). The
  engine checks, times and saves it, as on the web. Create a program on Plan holds every
  way to make one, and Your programs switches and deletes.
- Every new program, setup's first one included, is sent to the engine. One the
  engine turned down is remembered and not tried again at each launch.
- Today shows the workout under way, else the engine's next session, else the
  program's own next day (`engine/EngineToday.kt`). Preview shows its time, each
  lift's time and the engine's 45, 30 and 20 minute versions
  (`rewrite-engine/session-preview.mjs`, `ui/screens/SessionPreviewSheet.kt`).
- A lift of the engine's workout can be swapped from the preview or mid-workout
  (`engine/EngineSwap.kt`). The swaps offered first are the engine's own; it records
  the lift that was done. Any other lift stays on the phone, and the app says so.
- In a workout the engine planned, targets, the tip under the lift, shorter versions
  and progression are the engine's (`engine/EngineTargets.kt`,
  `ui/screens/EngineProgressionSheet.kt`, `iron/shared/SharedProgression.kt`). A
  progression change goes to the program; with sets logged, or for a lift never logged, it waits for the workout
  to end. The Kotlin rules advise only on workouts and lifts the engine didn't plan.
- Program details show the engine's plan for a program it built, block by block
  (`engine/EngineDetails.kt`). The lift sheet's records and trend, and the recap's
  records and volume, are the engine's (`iron/shared/SharedHistory.kt`,
  `engine/EngineHistory.kt`), unless the phone has a workout or set the engine lacks.
- "How do you feel?" saves the engine's daily check-in, and Today shows the engine's
  advice under the workout. The block focus note on Coach is kept by the engine too
  (`iron/shared/SharedCheckIn.kt`). The logger's bar and live estimated max follow
  every tap, so they are worked out here and tested against the engine's `setCard`.
- A lift added to the engine's workout goes to the program's history. Past the day's time or
  room it counts as extra work, which never changes the plan. The lifter can
  make a lift of their own there, based on one the gym can do
  (`iron/shared/SharedCustomLifts.kt`, `EngineSwap.custom`).
- The engine's workout runs live (`engine/EngineLive.kt`, `iron/shared/SharedLive.kt`): it starts at
  the first logged set, and after each change the logger's sets are compared with the engine's and
  only the differences are sent. The next set starts from the weight the engine gives. If the
  engine can't take a set, finishing records the workout again as a whole (`recordWorkout`), which
  says what it left out. The program can't change until the workout ends, as on the web.
- Next-set coaching and adaptive rest are the engine's (`iron/shared/SharedAdvice.kt`). The two
  switches in Settings belong to the active program; new programs take them over. They
  change whenever no workout is running. Coaching is on by default, as on the web. Quick workouts
  still use the phone's own rules.
- Body measurements are the engine's (`iron/shared/SharedBody.kt`). At a finished block the
  next one can be drafted again around chosen muscles (`focusNextBlock`).
- The builder sends the web builder's own draft (`iron/shared/SharedBuilder.kt`), so the same picks
  make the same program in both apps and a refusal uses the web's words. The last step shows the
  engine's program before it is created (`previewProgram`).
- Templates are builder choices (`ProgramTemplate.draft`), so each card's facts are read from what will be built;
  a test builds every one. Below them is the web's list of every split.
- The exercise library is the engine's catalog: `native/tools/exercise-catalog.mjs` writes it into the app on
  every build. `LegacyLifts` maps the first library's ids and names; saves from before schema 2 are converted once.
- The split step's ranking and the Strength lifts card are the engine's answers (`SharedBuilderGuide.kt`,
  `builder-guide.mjs`), the same ones the web draws. `ProgramSplit` lists the engine's splits; a test compares them.
- Advanced options are the web's (`AdvancedOptions`, `BuilderOptions`). One that doesn't fit the
  program is hidden and not sent. The web's readiness review isn't on Android yet.
- A record badge in the engine's workout is the engine's answer (`setRecords`), by the recap's rules.
  Quick workouts, which the engine never sees, still use the phone's own records.
- The recap judges effort only from sets the lifter rated, and shows the engine's
  next workout once this one is recorded. It suggests no weights of its own.
- Guided and Auto Coach are the two coaching modes, chosen on Coach. The engine sets
  loads the same way in both. There is no Coach score: the engine doesn't have one.
- Schedule is the engine's (`engine/EngineSchedule.kt`, `ui/screens/ScheduleScreen.kt`).
  The builder's training days become fixed weekdays. Training on another day moves
  the workout to today first, because the engine records it only on its own day.
- Records come only from logged workouts and are rebuilt when history changes. A
  lift's first workout sets the mark; records count from the second.
- Strength levels, score and the three-lift total are the engine's
  (`engine/EngineStrength.kt`). Sex, age and experience are sent only once given.
- Warm-ups are the engine's: the plan's own in the logger, and presets on the gym's
  weights in the lift sheet. No estimated max is shown for a lift with nothing logged.
- A new install has no program, workout, records or weights. Without a program, Start opens
  an empty workout; a program the engine didn't build opens its own next day,
  and its numbers come from preview rules in `model/` that were never checked against the
  engine. `ENGINE-MAP.md` lists them.
- Requirements come from `rewrite-engine/REMAINING-FEATURE-PORTS.md` and
  `rewrite-engine/WHOLE-APP-QUALITY-REGISTER.md`. This folder does not keep a
  separate roadmap.

## Rules for changes

- Engine decisions belong in `native-portable/src` with a parity test against
  an exported web fixture. Do not add training logic to `app/model`.
- The app calls `:engine`. It never re-derives a number the engine owns.
- UI changes follow ENGINE-UI-COLLABORATION.md. Coordinate on issue #1336.
