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

Use a private window (or clear site data) for a fresh seed. `theme=` takes any of the 20 palette ids. With no `theme`, the saved choice is used.

- Screenshots at 320/393/840/1280 in two palettes: `CHROME_BIN=/usr/bin/google-chrome node ui-next/tools/shots.mjs out/`
- Model tests (real engine output as fixtures): `node --test ui-next/models/models.test.mjs`

## Try it inside the app

`rewrite-engine/browser-training-entry.mjs` has a guarded hook. Open the app with `?ui=next`, which sets `localStorage['pi:ui-next']='1'`. `?ui=classic` turns it off. When the flag is off, nothing changes. Before production: add `ui-next/` to `scripts/finalize-release.mjs` runtime files so it works offline, or remove the hook.

## Structure

```
ui-next/
  kit.css, kit.js     components from the prototype (cards, rows, chips, sheets, nav bar/rail…)
  models/*.mjs        pure view-models: screen → plain values. All numbers and text decisions live here.
  screens/*.js        render a model with the kit, call session methods for actions
  app.js              navigation; PORTED decides which routes ui-next owns
  mount.mjs           opt-in mount used by the entry hook
  dev.html, dev.mjs   local harness with seeded real data
  fixtures/           real engine output used by model tests
  tools/shots.mjs     local screenshots
```

Rules that keep it simple:

1. **Colours come only from the existing theme projection** (`--pi-m3-*` from `presentation-theme.js`). The kit has no palette of its own, so all 20 palettes, saved choices and light/dark keep working.
2. **Models are pure and tested; screens are thin.** When a number looks wrong, fix the model and add a test with a real fixture.
3. **Every engine action keeps its exact review → accept protocol** (`reviewStart` → `acceptStart`, `reviewPlan…` → `acceptPlanSettings`). Screens re-request the review whenever the form changes, so what is shown is what the engine would issue. The session runs one command at a time: retry `TRAINING_COMMAND_PENDING` (see `screens/prep.js`).
4. **Every tap target is at least 48dp, and every screen is checked at 320 and 1280** with `tools/shots.mjs` before it is called done.

## Ported so far

| Route | Prototype board | Engine calls | Brief items |
|---|---|---|---|
| Today | Main, TodayStates (start / resume / block complete / none / select / unavailable) | `read()` | T01 (partial) |
| Workout preparation | WorkoutPrep | `reviewStart({calibrations, maximumMinutes})`, `acceptStart()` | T02, T03 |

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
