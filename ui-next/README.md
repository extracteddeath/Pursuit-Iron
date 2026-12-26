# ui-next — the prototype on the real engine, one screen at a time

**Why this exists.** The rewrite's UI lives in one 8,200-line file (`rewrite-engine/browser-training-view.mjs`). Every change is verified through remote CI, because the agents working on it have had no local browser. That makes each visual change slow and risky. `ui-next` is a parallel, opt-in shell. It renders the definitive prototype's screens from the **existing** session API and falls back to the existing rewrite screen ("classic") for everything not ported yet. The engine, storage, approval protocol and the classic UI are untouched.

## Run it locally (no CI)

```bash
python3 -m http.server 8000          # from the repo root
# open http://127.0.0.1:8000/ui-next/dev.html?today=2026-12-14&theme=ember
```

`dev.html` seeds a fresh workspace in that browser profile, through the real store, controller and session:

- a 9-week ULPPL cycle built by the real builder (`normalizeBuilderChoices` → `reviewCreatePlan` → `acceptPlanSettings`);
- a home gym covering every exercise.

Use a private window (or clear site data) for a fresh seed. `theme=` takes any of the 20 palette ids; `mode=light|dark|system` sets light or dark (stored as `pi:ui-next-mode`, default `system`). With no `theme`, the saved choice is used.

- Screenshots (Ember light/dark, Sage, 320/393/840/1280, plus the session menu): `CHROME_BIN=/usr/bin/google-chrome node ui-next/tools/shots.mjs out/`
- Model tests (real engine output as fixtures): `node --test ui-next/models/models.test.mjs`

## Try it inside the app

ui-next is development-only and is not wired into the app. Run it with `ui-next/dev.html` (real engine session, local dev profile). The earlier entry hook was removed because the release build (`scripts/module-graph.mjs`) correctly refuses modules outside `modules/`, `vendor/` and `rewrite-engine/`. Shipping ui-next is a separate, approved step: add it to the release runtime files (offline manifest) and wire `mount.mjs` from the entry, coordinated with the engine programmer.

## How screens are built now (compiled boards + adapters)

The prototype's boards are compiled, not re-typed:

```bash
node ui-next/tools/boards.mjs <dir with the handoff's .dc.html files> Main Workout Plan …
```

- **`boards/<Name>.js` + `.css`.** These hold the board's exact markup and styles as a React render function. **Don't edit them; recompile.**
- **`boards.config.json`.** Holds per-board fixes so the source boards stay untouched:
  - `replace` binds text the board hard-codes (e.g. "Full Body B" → `{{title}}`). It can also inject a `<sc-for>` loop.
  - `gate` wraps a part in a condition. Use it to hide what the engine can't back yet.
- **`adapters/<Name>.js`.** One small class per board. It reads the screen and the dashboards (`this.fetch(rev => session.readX({workspaceRevision: rev}))`), keeps UI-only state, calls session commands through `this.run(...)`, and returns the same keys the board's demo logic returned. `boards/logic/<Name>.js` is that demo logic, kept as the reference for which keys a board expects.
- **`adapters/index.js`.** Registers a board, plus its tablet variant used at ≥840px.
- **`board.js`.** Holds `BoardView` and the `Adapter` base class. `run` retries `TRAINING_COMMAND_PENDING` and refreshes. `fetch` reads with a fresh revision and retries stale or pending refusals.
- **Navigation.** Board links call `$go('<Board>')`; dynamic links may carry params (`Session.dc.html?workoutId=…`). A board that isn't registered falls back to the classic rewrite screen.

### Checking a port

- **Compile check:** `node ui-next/tools/protoshots.mjs out Main Workout`. This renders compiled boards with their own demo logic, to compare with the handoff's screen exports.
- **Real data:** use `PROFILE=/tmp/nx-profile node ui-next/tools/dump.mjs 8`. It seeds a persistent browser profile on port 8765 with 8 simulated workouts through the real protocol, starts a 9th, and writes `/tmp/fx-*.json`. Then run `PROFILE=/tmp/nx-profile node ui-next/tools/look.mjs out "Workout" "Progress|document.querySelectorAll('[role=tab]')[1].click()"`. It screenshots routes after optional in-page actions. `SIZE=1280x800`, `MODE=dark` and `EVAL='…'` are available.

## Structure

```
ui-next/
  kit.css, kit.js     components copied from the prototype boards (same markup, sizes, radii, icons)
  tokens.json         the definitive design tokens (copy of the handoff's tokens.json)
  palettes.css        GENERATED from tokens.json by tools/palettes.mjs: 20 palettes × light/dark
  fonts/              Roboto Flex (OFL), bundled so the PWA works offline
  models/*.mjs        pure view-models: screen → plain values. All numbers and text decisions live here.
  screens/*.js        render a model with the kit, call session methods for actions
  app.js              navigation; PORTED decides which routes ui-next owns
  mount.mjs           mount for a future release hook (not wired: ui-next is development-only and outside the release graph; run it through dev.html)
  dev.html, dev.mjs   local harness with seeded real data
  fixtures/           real engine output used by model tests
  tools/shots.mjs     local screenshots
```

Rules that keep it simple:

1. **Match the board, not an approximation.** Open the board's `.dc.html` from the handoff and copy its markup, sizes and colour roles (`--s`, `--pc`, `--opc`…) into the kit. Colours come from `palettes.css`, keyed by the app's saved palette id (`data-pal`) and light/dark (`data-mode`) on the `.nx` root, so they are the prototype's exact values. Ember is the tonal Ember (approved Dec 13 2026). An unknown palette id falls back to the rewrite's `--pi-m3-*` projection. Compare `tools/shots.mjs` output with the board before calling a screen done.
2. **Models are pure and tested; screens are thin.** When a number looks wrong, fix the model and add a test with a real fixture.
3. **Every engine action keeps its exact review → accept protocol** (`reviewStart` → `acceptStart`, `reviewPlan…` → `acceptPlanSettings`). Screens re-request the review whenever the form changes, so what is shown is what the engine would issue. The session runs one command at a time: retry `TRAINING_COMMAND_PENDING` (see `screens/prep.js`).
4. **Every tap target is at least 48dp, and every screen is checked at 320 and 1280** with `tools/shots.mjs` before it is called done.

## Ported so far (engine-backed)

| Route | Boards | Engine |
|---|---|---|
| Today | hand-ported (screens/today.js) | `read()` |
| Workout preparation | hand-ported (screens/prep.js) | `reviewStart`, `acceptStart` |
| Workout logger | Workout, WorkoutTablet | `event` (complete/undo/edit_actual/skip/finish/reorder/pause/resume/edit_live_sequence), `adjustRest`, `recoverClock`, `applyLevel`, live set addition, `readExerciseNotes`/`saveExerciseNote` (notes and how long each shows, layouts/LiftNotes.js), `readHistory` |
| Recap | Recap, RecapTablet | `readHistory` (recapEvidence), `saveWorkoutFeedback` |
| Plan | Plan, PlanTablet | plan weeks, calendar, week audit ledgers |
| Progress | Progress, ProgressTablet | `readMuscleMap` (layouts/MuscleMap.js), `readHistory`, `readPerformanceDashboard`, `readStrengthDashboard`, `readProfileDashboard` |
| Exercises | Exercises, ExercisesTablet | catalog, favourites (`reviewProfileChange`), `readHistory`, `readGymDashboard` |
| You, Settings | You(+Tablet), Settings(+Tablet) | strength/achievements, profile, gyms, injuries; palette via `applyPresentationTheme` |
| Coach | Coach, CoachTablet | plan/mode, `readHistory`, `reviewNextBlock` |
| Workout detail | Session | `readHistory`, `reviewHistoryCorrection` → `acceptHistoryCorrection`, workout notes |
| Gyms | Gyms, GymsTablet | `readGymDashboard`, `reviewGymChange` → `acceptGymChange` |
| Theme | hand-ported (screens/themes.js) | `theme.js`: one model; Settings shows a summary row |
| Injury journal | Injuries, InjuriesTablet | `readInjuryDashboard`, `reviewInjuryChange` → `acceptInjuryChange` |
| Search | Search, SearchTablet | catalog, `readHistory`, fixed settings index, offline help |
| Tools | Tools | default gym's barbell inventory (plates), Epley, best history e1RM |
| Programs | ProgramLibrary, ProgramLibraryTablet | `screen.library`, `select`, `exportProgramShare`, `reviewReconstruction('duplicate')`, `reviewProgramShare` → `acceptPlanSettings`, freestyle routines |
| New program | Builder, BuilderTablet | `normalizeBuilderChoices` → `reviewCreatePlan` (dose ledger, Day 1 preview) → `acceptPlanSettings` |
| Program editor | Program, ProgramTablet | `view.plan` unissued weeks; `manualProgramPrescriptionBounds`, `personalExerciseOrderEditable`; `reviewPlanSettings` (`edit_program_prescription`, `edit_program_rest`, `reorder_exercises`) → `acceptPlanSettings`, one reviewed change at a time |
| Advanced builder settings | BuilderAdvanced, BuilderAdvancedTablet | real `normalizeBuilderChoices` fields only, kept in a shared in-memory draft (`models/builder-draft.mjs`) and reviewed by the Builder's `reviewCreatePlan` |
| First run | Onboarding, OnboardingTablet | shown on Today when the library is empty; seeds the builder draft (experience, equipment preset); restore and upgrade open Data and backup; unit kept on device and sent as `manualUnit` |
| Coaching mode | CoachModes (spec board, state from the plan) | `plan.continuous.preset`; pause/resume via `reviewPlanSettings({kind:'coaching'})` → confirm → `acceptPlanSettings`; fixed/cycle → builder with Auto Coach |
| Next-block proposal | CoachProposal (spec board; Summary/Details tabs) | `reviewNextBlock` renewal review (assessment, diff, transition, volumeEvidence, exerciseEffectiveness) → Approve `acceptPlanSettings` → Undo `undoPlanSettings` |
| Quick workout | QuickStart (spec board) | `readFreestyleDashboard` options/routines → `reviewFreestyleStart` → confirm → `acceptFreestyleStart`; the logger follows `freestyleView` for Freestyle workouts |
| Training max from a logged set | (in Prep's training-max list) | recent Freestyle set → `readPercentageDiscovery` → `reviewInitialPercentageBasis({discoverySource})` → Approve |
| Strength share card | StrengthDetail (spec board, Share card state; from Strength standards) | `readStrengthDashboard` first-choice selection; image drawn on device (canvas), Web Share with files or a PNG download |
| Workload check | Prep card; ProgramDetail setting | `issuance.readiness` signals; `readinessAccepted` + exact `readinessReview` in review mode; `reviewPlanSettings({kind:'configure_workout_reviews'})` → confirm |
| Rest day | Today hero (fixed weekdays) | `calendar.next.date > today`; early start only when `canStart`, else Quick workout |
| Meet day (peak event) | hand-ported screens/peak.js (CoachLifecycle Peak + Date conflict); ProgramDetail link; Prep timing card | `peakEventChoices`, `plan.peakEvent`, `peakEventAssessment`; `reviewPlanSettings({kind:'peak_event'})` set/clear → confirm; start needs `peakEventAccepted` + exact review |
| Builder › Blocks (prototype CycleEditor, new cycle) | `screens/cycle-editor.js` — ordered blocks: goal (foundation…maintain), 2–12 wk, deload week after (recovery phase), reorder/remove/add; limits (8 phases incl. deloads, 104 wk) checked live; used exactly as builder `phases` (no silent fallback); per-block split/lifts/focus stay Proposed |
| Swap for today (prep) | `screens/prep.js` — readExerciseAlternatives → reviewStart substitutionChoice; Start approves the shown swap |
| Meet day forecast and test day | `screens/peak.js` — readPeakForecast (try/suggest dates), readPeakStrengthTest |
| Rest alerts | `adapters/Workout.js` — vibrate once at countdown end, notification only if hidden and permitted, acknowledgeRestAlert |
| Share and import (prototype ImportProgram) | `screens/share.js` — share: week / whole program → copy, system share, download .txt; import: paste or open file → gym (equipment from the saved gym), longest session, repeat weeks (week codes), warm-ups/supersets/bodyweight → reviewProgramShare preview (weeks, days, exercises, minutes, week-1 days) → second-tap Add. Unavailable exercise named with the gym; percentage and old-app codes explained, not attempted |
| Program editor (prototype DayEditor; replaces the Program board) | `screens/program-editor.js` — no free-text cells: bounded steppers/chips only; staged draft, nothing written until Save; per-edit scope (this week / rest of block, sets & RIR shift so the build-up stays); per-week review+accept only if the engine diff is exactly the edit; per-week saved / kept-as-planned report with plain reasons; time-fit warning against the session length before saving; replace (alternatives → saved swap), move, pair/unpair, Undo last, leave/discard guards, outside-change notice |
| Strength lifts (builder step 5) | `screens/strength.js` + `models/strength-lifts.mjs` — main lifts, importance (4/3/2 sets), 1–3× per week, later-exposure variant → builder `anchors` (primary/secondary_strength) placed on fitting days, spread; named methods read-only |
| Update the program | OptimizeRefresh (spec board; from ProgramDetail) | `reviewReconstruction` optimize / refresh / restart (flexible) / duplicate → `acceptPlanSettings` → `undoPlanSettings`; rows from the review diff; unchanged = "No changes needed" |
| Injury return | Prep card | `LOAD_REVIEW_REQUIRED`/`NON_COMPARABLE_EXPOSURE_REVIEW_REQUIRED` → probe with the lightest protected actual to learn stock + `maximumReviewLoad` → athlete picks → `injuryReturnLoads` review → consent → `acceptStart({injuryReturnAccepted, injuryReturnReviews})` |
| Stale max replacement | TrainingMaxes card | basis ≥42 days + fresh set on the same equipment → `readPercentageDiscovery({mode:'replace_stale', trainingMaxPercent})` → `reviewInitialPercentageBasis` → second tap `acceptPlanSettings` |

Not ported yet (classic fallback): ProgramDetail, Data, InjuryDetail, Reminders, CoachManage, CoachProposal, CoachModes, CoachPermissions, Review, LiftDetail, Body, QuickStart, GymEditor, ExerciseEditor and the remaining spec boards. Engine gaps found while porting are in **ENGINE-HANDOFF.md**.

## Ported so far (first pass)

| Route | Prototype board | Engine calls | Brief items |
|---|---|---|---|
| Today | Main (hero, insight, Review and start + session menu, outline, This week, Quick workout), TodayStates | `read()` | T01 (partial) |
| Workout preparation | WorkoutPrep | `reviewStart({calibrations, maximumMinutes})`, `acceptStart()` | T02, T03 |

Left out of Today until the engine backs them (shown in the board, not faked here): the readiness check-in (Fresh / Normal / Beat up, sleep, RHR), "Train a different day" and "Skip today" in the session menu, the block-end Coach card, and a progression insight ("Squat +5 lb to 245") — the hero shows the first-use-load insight instead. The tablet two-pane layout (TodayTablet) is not ported; wide screens use the phone column with a nav rail.

Everything else (logger, Plan, Program, Coach, Progress, Exercises, You) still renders classic through the fallback.

## How to port the next screen (about one session each)

1. Pick the board in the design handoff (`HANDOFF.md §14` has its controls, inputs, outputs and states).
2. Find the session methods it needs. The full list is in `browser-training-screen.mjs`, around 91 methods.
3. Dump real output from `dev.html`. For example, in the console: `await __dev.session.readHistory(...)`. Save it to `fixtures/`.
4. Write `models/<screen>.mjs` and its test against the fixture.
5. Write `screens/<screen>.js` with the kit, add the route to `PORTED`, and check `tools/shots.mjs` output.

Suggested order (most value, least risk):

1. Plan + Schedule (`readLibraryPlan`, schedule review).
2. Coach proposal (`reviewNextBlock` / `acceptPlanSettings`).
3. Progress: LiftDetail and HistoryList (`readPerformanceDashboard`, `readHistory`).
4. Builder (`normalizeBuilderChoices` is already proven in `dev.mjs`).
5. The logger last. It is the user-approved, most-guarded screen; port it only once the rest is stable.

## Engine facts found while wiring (design ↔ engine)

- **First-use loads.** A new exercise refuses to start with `CALIBRATION_REQUIRED` until a starting load is given. WorkoutPrep asks for it inline, which is the design's "Calibrate" state.
- **Gym required.** With no gym, start refuses with `ACTIVE_GYM_REQUIRED`. Each exercise needs a configured movement and variant (`GYM_MOVEMENT_NOT_CONFIGURED`). Onboarding must create a gym before the first workout.
- **Shortened sessions** support only 20/30/45 minutes, not custom. The engine reports, per exercise, `protected` / `focused` / `ordinary` and kept vs planned sets, plus before/after seconds. WorkoutPrep shows exactly that: "Kept · main lift", "Kept · focus muscle", "Dropped first · accessory".
- **Builder splits.** The rewrite builder supports six split families (full body, upper/lower, PPL, ULPPL, PPLUL, Arnold). The design's split list shows 1111's 25. Either the engine gains them or the design lists six; the designer and the user should decide.
- **Today's time estimate** is `week.audit.days[].seconds` from the engine, not computed in the UI.
