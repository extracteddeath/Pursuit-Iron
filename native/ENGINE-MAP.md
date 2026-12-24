# Native engine map

## Direction (Dec 21): one shared engine

Haiden chose to run the web engine itself in the native app instead of
porting it to Kotlin, so every engine change reaches both apps. The bundle is
built from `rewrite-engine/` at app build time (`scripts/build-shared-engine.mjs`,
`native-engine/README.md`) and runs in Jetpack's JavaScriptEngine:

- `:engine-js` (`iron.shared.SharedEngine`): open the saved workspace, call any
  engine method by name with JSON, and save each committed change before the
  answer returns. Its tests run the real bundle in GraalJS.
- `app/engine/`: `SandboxJsRuntime` (on-device V8), `FileEnvelopeStore` (one
  atomic file holding the web app's own workspace envelope) and `EngineHost`
  (starts it once; `PursuitViewModel.engineStatus` reports Ready / Unsupported
  / Failed).
- A `SharedEngine` that loses its runtime (sandbox process died) or fails to
  save a committed change marks itself broken and refuses further calls;
  `EngineHost.get` replaces it with a fresh engine opened from the saved
  envelope, so memory never runs ahead of disk.
- `native-portable/` and `:engine` are no longer where engine features go, and
  `:app` no longer links `:engine`, so the app carries one engine. The module
  still builds in CI for the portable contracts.
  Each row in section 2 now means: switch the screen from its `app/model`
  preview rule to the engine call, not port the owner.


The native app is the UI. Every engine feature needs a place on screen where the
lifter can see it and act on it. This file tracks two things:

1. **Display coverage:** for each feature in
   `rewrite-engine/APPROVED-FEATURE-REGISTER.md`, the screens that show it and
   what's still missing.
2. **Preview rules:** the screen-side code in `app/model` that produces numbers
   until the engine is connected, and the engine owner that replaces it.

Requirements and order still come from `rewrite-engine/REMAINING-FEATURE-PORTS.md`.
Baseline: shared branch head `3988fe4d` (Build 1116 on main, 838ce7b8), merged
into this branch. 1116 changed `plan-operations` (per-lift scheme time fitting),
`percentage-prescription`, `prescription-policy`, `technique-policy` and
`technique-runtime` (rest-pause, timed holds). `native-portable/` did not change.

## 1. Display coverage

Shown = a screen exists for it. Partial = some of the feature has a screen.
Gap = nothing to show it yet.

| ID | Feature | Where it shows | Status | Missing display |
|---|---|---|---|---|
| F01 | Program/cycle creation | Onboarding, Program builder, Templates | Shown | — |
| F02 | Volume, direct vs fractional | Program details sheet, editor live volume, Progress › Volume | Shown | — |
| F03 | Optimize / Refresh / Restart / Duplicate | Plan › Optimize opens Coach review; program switcher › Refresh (day-by-day preview, then apply, undo), Restart (confirm, undo), Duplicate (undo) | Partial | Refresh uses the preview generator, so it does not yet keep user-owned exercises, finishers or progression choices; needs engine plan-operations |
| F04 | Auto Coach / Endless | Coach, Coach review, template mode badges | Shown | — |
| F05 | Progression | Logger Target/Why strip, progression picker, scheme sheets | Shown | — |
| F06 | PRs | Logger PR celebration, Progress PR list, lift records | Shown | — |
| F07 | Plateaus vs regression | Progress and coach cards mention plateaus | Partial | Per-lift plateau / regression / mixed verdict with the evidence |
| F08 | Rest timer | Logger rest pill and controls | Partial | OS notification and alarm (`native-portable/android/RestAlarmAdapter.kt` not wired) |
| F09 | Amplifiers | Amplifier card, set type menu | Shown | — |
| F10 | Adaptive rest / live fatigue | Smart alerts, adaptive rest setting | Shown | — |
| F11 | Individual volume tolerance | Finish-workout muscle feedback | Partial | Volume experiment review: start, outcome, keep/revert |
| F12 | Recovery / deload | Coach review, program settings deload | Partial | Deload approval with reasons, restoration after recovery |
| F13 | Exercise selection | Swap sheet, ban/unban, favourites, Something hurt | Shown | Ranked-alternative reasons from the engine |
| F14 | Load continuity, gyms, plates | Gyms editor, calculators, plate strip | Shown | Mid-workout equipment switch |
| F15 | Flexible schedule, missed, short sessions | Schedule settings, short-session action; session length uses the web ranges (s20–s120p) with an optional explicit max, shared by builder, plan and Coach | Partial | Per-day overrides, expiring one-session limits saved with the program, event calendar, missed-workout view |
| F16 | Persistence and history | Saved on device; You › Workout history (list, edit sets, delete with undo); Settings › Your data (backup and restore to a file); lift detail session log | Partial | PR records rebuilt after an edit (engine performance-records); session and pinned notes in history |
| F17 | Analytics and explanations | Progress tab, lift detail, strength standards, 1000 lb club | Shown | — |
| F18 | Workout UI | Workout logger and sheets | Shown | — |
| F19 | Plan vs Program | Plan tab, switcher, editor | Shown | — |
| F20 | Performance | Engine concern | n/a | — |
| F21 | Kotlin + Material 3 Expressive | This app | In progress | Engine connection |
| F22 | Offline, missing data stays missing | Local only; history-driven stats show empty when empty | Partial | The sample workout still shows demo values |

Next display work, in order: F12 deload/restoration,
F11 experiments, F15 calendar, F07 per-lift verdict, F08 notifications.

## 2. Preview rules to replace

| app/model file | Rewrite-engine owners (.mjs) | In :engine today | Action (port column superseded by the shared engine) |
|---|---|---|---|
| RewriteEngineRules.kt | load-inventory, strength-loading, technique-policy, live-adjustment, progression-selection | Exact loads per slot (ScheduledIssuance.ExactStock); amplifier and technique replay | Port load-inventory and strength-loading first, then switch the logger to them |
| ProgressionEngine.kt | logger-tip, progression-view (shared-host `previewWorkout`, `progressionOptions`, `changeProgression`) | OrdinaryDoubleProgression, StrengthProgression (tested) | Engine lifts done; still advises on workouts the engine didn't plan |
| StrengthSchemes.kt | percentage-prescription, strength-intensity-curve, training-max, gzclp/nsuns/ramp-volume/texas/wave-progression, strength-scheme | StrengthPrescription (curve), StrengthProgression | Port training-max and percentage-prescription, then one scheme at a time |
| CoachGuardrails.kt | session-preview (shorter versions), injury-adjustment, session-readiness | Nothing | Shorter versions done for engine workouts; injuries and readiness next |
| ProgramVolumeEngine.kt | observed-volume and the web volume model | WeeklyBalance (places dose within a week; no per-muscle landmarks) | Plan, Progress, Coach and Recap set cards use the engine's `planWeeks`, and program details its blocks; the builder preview, the editor and programs the engine did not build still use this file |
| GoalPrescriptionEngine.kt | construct-week, construct-cycle | GuidedBuilder, BuilderReview (builder steps and eligibility only) | Port construct-week; the builder must call it |
| PrRecordEngine.kt | performance-records (shared-host `recap`, `liftInfo`) | Nothing | Recap and lift sheet use the engine when it has every workout and set; the logger badge while logging and the You screen still use this file |
| LiftAnalyticsEngine.kt | lift-info (shared-host `liftInfo`) | Nothing | Lift sheet done; this file covers lifts with workouts only the phone has |
| ExerciseCatalog.kt | catalog-contract, custom-exercise-catalog, exercise-alternatives | Nothing | Exercise ids must match the web catalog before any history import |
| WorkoutFocusEngine.kt | session-runtime, live-adjustment | OrdinarySetReplay, OrdinaryPairReplay, RestProjection, WorkoutDuration | Logger state should come from the replayed session |

## Session length (from the #1336 handoff)

- `SessionLengthPool` holds the six web ranges with their web ids. The lower edge
  is preferred and the upper edge binds; `ProgramConstraints.customMaxMinutes` is
  an explicit ceiling (5-minute steps from 20) and the only way a tighter limit
  applies. Coach shows and edits this same setting; its old separate 75-minute
  cap was removed (nothing read it).
- Ranges saved by earlier builds read back unchanged as legacy entries. The
  builder marks them and asks for a current range; nothing switches silently.
- Planned minutes come from `PlanTime` (warm-ups, sets, rest once per round for
  pairs, setup). It is a preview estimate until the engine's duration model is
  connected. `SessionBoundsTest` covers 84 in 60–90, explicit 75, 90:01, the
  five-day ULPPL fixture and save/reopen.
- History matches lifts by catalog id, else exercise id, never by name.

## Storage

`data/StateStore.kt` saves `PursuitUiState` as JSON through AtomicFile.
Finished workouts are `model/WorkoutHistory.kt` records holding logged sets only.
When the logger runs on the engine, the engine's replay envelope becomes the
session record and this shape is migrated into it. No web-app import exists yet.

## 1116 rebase

1. Fetch the shared branch and diff `rewrite-engine/` and `native-portable/`
   between `46ce4028` and the 1116 head.
2. Update both tables for any owner or feature that moved.
3. Rebase `native/kotlin-rewrite` onto the new head (no force push to shared refs).
