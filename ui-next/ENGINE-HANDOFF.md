# Engine handoff — what the definitive UI needs from the rewrite engine

Found while porting the prototype boards onto the real session API in `ui-next/`
(branch `claude/ui-next`). Every item below was checked against the engine code
or a real refusal from it. The UI already ships each affected part as either:
- **hidden**: gated in `ui-next/boards.config.json`, or
- **degraded**: shows a plain notice instead of the action.

When an engine change lands, the matching adapter in `ui-next/adapters/` is the
only place that needs updating.

Items the other developer is already handling are left out (see the note at the end).

Priority: **P1** = a core flow the design depends on; **P2** = visible feature
gap; **P3** = polish or data quality.

## Workout logger (board Workout, adapter `adapters/Workout.js`)

1. **P1 · Swap an exercise during a workout.**
   - **Engine today:** `readExerciseAlternatives` refuses while a workout is active (`SWAP_VIEW_STALE_OR_ACTIVE`).
   - **Design:** Swap in the logger offers ranked alternatives with scope "This workout" / "Rest of block". The pain flow ("Swap for today") does too.
   - **Need:** `reviewLiveExerciseSwap({workoutRevision, slotId, exerciseId, scope:'workout'|'block'})` → accept. Logged sets stay; pending sets move to the new exercise with a starting load. A block scope also edits the future plan, with the usual review.
2. **Resolved and verified on the shared head (60c46c11, 2969e7de) · Edit pinned setup and favourites during a workout.** `reviewProfileChange` → `acceptProfileChange` for `exercise_favorite` now works with a workout in progress (UI verified).
3. **P2 · Change a set's type.**
   - **Design:** A set's number opens a sheet with Working / Warm-up / To-failure.
   - **Engine today:** The engine has no event for this on an issued row. Only added supplemental sets can be removed (`removeLiveSet`).
   - **Need:** An `edit_row_kind` event (working ↔ warm-up; to-failure sets target RIR 0), reviewed like `edit_pending`.
4. **P2 · Progression method "for today" from the logger.**
   - **Design:** The exercise sheet lets you switch method for this workout, e.g. Linear or Double, with "Plateau options".
   - **Engine today:** Method changes go through `reviewPlanSettings` only, which edits the plan.
   - **Need:** A session-only method override, or confirmation that this stays plan-level. In that case the design will route to Program.
5. **P2 · Exercise technique cues.**
   - **Design:** The logger's About tab and the Exercises detail show 2–3 cues per lift.
   - **Engine today:** `EXERCISES` has muscles, equipment and fatigue, but no cues or how-to text.
   - **Need:** A `cues: string[]` field in the catalog. Custom exercises need a way to add their own.
6. **P3 · Muscle feel at finish.**
   - **Design:** The finish sheet asks per muscle: Barely / Good / Too much.
   - **Engine today:** Feedback is per exercise slot (`stimulus` / `fatigue` / `discomfort` / `preference`).
   - **Need:** Either accept per-muscle feedback, or confirm the mapping the UI should use: each muscle is mapped to the exercises whose primary muscle it is, and Barely/Good/Too much go to `stimulus` low/moderate/high.
7. **P3 · Session effort (Easy / Right / Hard) on the recap.**
   - **Engine today:** No session-level field. The UI writes `fatigue` low/moderate/high on every performed exercise.
   - **Need:** A session-level rating, if Auto Coach should weigh it once rather than per exercise.

## Today and starting a workout

8. **Resolved on the shared head · Short session lengths.** `reviewStart` now accepts any whole number of minutes from 10 to 150. The Custom chip is UI work (pending in ui-next).
9. **P2 · Readiness check-in.**
   - **Design:** Today asks "How do you feel? Fresh / Normal / Beat up" and shows sleep and resting heart rate.
   - **Engine today:** `readinessMode` is a plan preference used inside the start review. There is no daily self-report input and no health-data read.
   - **Need:** `recordReadiness({date, level, sleepMinutes?, restingHr?})`, and the start review should consider it. The card is hidden until then.
10. **P2 · Skip today / train a different day.**
    - **Design:** The session menu offers "Skip today (counts as passed)" and "Train Full Body C instead (B moves to Monday)".
    - **Engine today:** No calendar command for this exists on the session.
    - **Need:** `reviewSessionSkip` / `reviewSessionSwapDay` → accept, with Undo. Those rows are hidden until then.
11. **P2 · Progression headline.**
    - **Design:** The Today hero shows the most important change since last time, e.g. "Squat +5 lb to 245 — you hit the top of 6–8 at 2 RIR".
    - **Engine today:** Loads are only known at `reviewStart`, so Today can't show this. The UI shows first-use and starting-load notes instead.
    - **Need:** A cheap read of the next session's predicted targets with a one-line reason per exercise. This also feeds the recap's "Next time" list, item 12.
12. **P2 · Next-time targets on the recap.**
    - **Design:** Each exercise shows "↑ 250 × 6–8 — top set hit 8 reps at 2 RIR".
    - **Engine today:** After finishing, the next session has doses but no loads. The UI shows doses only.
    - **Need:** The same read as item 11.

## Progress, You, Settings

13. **P2 · Display name.**
    - **Design:** You shows the athlete's name and initial.
    - **Engine today:** The profile has no name field. The UI shows "You".
14. **P3 · History paging for trends.**
    - **Engine today:** `readHistory` caps `limit` at 50, so lift trends only see the last 50 workouts.
    - **Need:** Confirm `readPerformanceDashboard({scope})` should be the source for long e1RM series, or add an e1RM series per exercise to it.
15. **P3 · Engine version and update channel.**
    - **Design:** Settings shows an "Engine update · stable — review what changes" banner, and Data has the Training engine section.
    - **Engine today:** No read exposes the engine version, channel or a pending update. The banner is hidden.

## Programs and the builder

17. **P2 · Builder session length below 40 minutes.** `normalizeBuilderChoices` refuses `minutes` under 40 (`INVALID_BUILDER_CHOICES`). The prototype's builder offers 20 min. ui-next shows 40 / 60 / 75 / 90 / 120 for now. Either allow 20–39 or confirm 40 is the floor, and the prototype will drop 20.
18. **P2 · Short share codes.** `exportProgramShare` returns the whole program as a signed payload, thousands of characters long. The prototype's Code tab expects a short code that a person can read out or type (about 10 characters), with an error for a mistyped code. ui-next copies the long code to the clipboard and accepts a pasted one. A short code needs somewhere to resolve it, so this goes with Firebase accounts, not now. Until then the long code is the only path.
19. **P3 · Remove a saved plan.** The session API has no command to delete or archive a plan from the library (only `duplicate` through `reviewReconstruction`, `rename_program` through `reviewPlanSettings`, and the internal cycle archives). The prototype's library manager (`LibraryManage`) needs a reviewed delete or archive.

## Behaviour the UI now handles (no change needed, but please keep stable)

- **Clock timebase change.** After the app is reopened, every workout event is refused with `WORKOUT_CLOCK_REVIEW_REQUIRED` until `recoverClock` runs. The logger shows the board's "Workout restored" banner, recovers (`restart_remaining` when a rest timer is running), then retries the command once.
- **Concurrent commands.** `TRAINING_COMMAND_PENDING` and `*_STALE` refusals are retried with a fresh `read()`.
- **Finish early.** Pending rows are skipped one by one (`skip`) before `finish`, so they are recorded as omitted, not failed.

## UI notes for the other developer (not engine)

16. **One theme model.**
    - **Where it's chosen:** Palette and light/dark are now chosen only on the Theme screen. In ui-next that's `ui-next/theme.js` + `screens/themes.js`.
    - **Settings:** shows a summary row only.
    - **The logger's "Dark gym mode"** is a logger-only override that never changes the app setting.
    - **Classic screens:** The classic rewrite screens still draw Ember from `modules/presentation-theme.js` as 1111 orange `#FF8A3D`. The approved Ember is the tonal one (`tokens.json`, `#8F4C38` / `#FFB5A0`). Until those screens are replaced, the same palette id can look different between a classic fallback screen and a ui-next screen. Update the `ember` entry there, or keep the fallbacks to a minimum.

21. **P3 · Builder fields the prototype's Advanced settings shows but the engine doesn't take.** Deload cadence (every block / every other / when needed), weekly volume ramp, max sets per muscle per session, rep ranges by role (compound / isolation), RIR ramp across the block, exercise variety between blocks. ui-next shows only real `normalizeBuilderChoices` fields (block length, volume approach, equipment, barbell cap, bodyweight, triceps on lower days, strength style, warm-ups, supersets, automatic pairing). Either add the fields or confirm they stay engine-owned; then the design drops those rows.

22. **P2 · App-wide unit preference.** Onboarding asks lb or kg, but the engine has no unit setting: units come from gym inventory, and `reviewStart` takes `manualUnit` per call. ui-next keeps the choice on the device and passes it as `manualUnit`. A profile-level preferred unit (used for new gyms, manual loads and display) would make it durable and sync with accounts later.

23. **P2 · Turn on Auto Coach for an existing program or cycle.** `reviewPlanSettings({kind:'coaching'})` requires a continuous plan (`CONTINUOUS_PLAN_REQUIRED`). The design lets a fixed program or cycle switch to continuous "from the next block, with a review". ui-next sends the athlete to the builder with Auto Coach selected. Needed: a reviewed conversion (keep history and the current block; continuous from the next block).
    **Resolved (1cdd3b28…084df1d7, marker M3E_FIXED_AUTO_COACH_CONVERSION):** the same coaching review converts a supported fixed program or same-phase cycle after its last existing week; mid-week gives `FIXED_COACH_CONVERSION_WEEK_IN_PROGRESS`. Mounted in CoachModes; unsupported plans still open the builder.

20. **Classic screen crash on a profile with no plan (not engine logic, the classic view).** `browser-training-view.mjs` line ~7100 renders `FreestylePanel` when `freestyleDashboard?.workspaceRevision===screen.workspaceRevision`. With no dashboard and a screen that has no `workspaceRevision`, both sides are `undefined`, so it renders with `dashboard:null` and throws at `dashboard.options` (line 300). A `freestyleDashboard&&` guard fixes it.

## Already with the other developer (not repeated here)

- Not requiring weights during the start review. **Partly delivered on the shared head:** ordinary hypertrophy slots now start with the load unset (`FIRST_EXPOSURE_LOAD_UNSET`) and ui-next uses it. Anchored strength slots (`primary_strength`, top/back-off) still refuse with `CALIBRATION_REQUIRED`, and with no gym they refuse with `UNCONFIGURED_MANUAL_LOAD_NOT_SUPPORTED`. Reported in #1336 as F1; engine fix 0dc736a2/62b48a20/a092eeb4 verified by the UI: both gym and no-gym sample starts now review with no loads (`FIRST_STRENGTH_DISCOVERY`, `UNCONFIGURED_MANUAL_LOAD`). Open: percentage methods need a training max before start (F4). This includes `LOAD_REVIEW_REQUIRED` / `FULL_EXPOSURE_REDUCED_DOSE_REVIEW_REQUIRED` blocking the next start after a set below the rep range.
- Builder split families, gym requirement and first-use loads. These were reported earlier.


24. **Resolved · GZCLP earned stage (F7).** `reviewInitialPercentageBasis({mode:'protocol_advance', reconstructEarnedStage:true})` rebuilds the lift's next block at the earned stage (25b02b28…772c1144). The basis panel offers "Review stage N rebuild" only after the engine returns `GZCLP_NEXT_STAGE_CONSTRUCTION_REQUIRED`, shows `transition.earnedStageReconstruction` (stage from → to) with the forecast, and approves explicitly.

25. **Mounted · same-workout percentage calibration.** Prep "Find it in today’s workout" (1–2 of today's first-block 5/3/1 / Rippler / J&T training-max slots; optional "One lift at a time" = `percentageDiscoverySequence:'per-slot-v1'`) → `reviewStart({percentageDiscoverySlotIds})`. Logger: calibration row "C" needs reps and rated RIR; working rows show "Locked · approve today’s max"; card → `reviewSameWorkoutPercentage` → TM and today's loads → explicit Approve (`acceptSameWorkoutPercentage`); refusals in words; forecast refusal in sequential mode offers one `retrySameWorkoutPercentage`; whole-attempt stop (`abandonSameWorkoutPercentage`) only before any working set, second tap.

26. **Open · Data screen features without an engine API.** The prototype (and native app) offer: CSV **import** with preview, "Check my programs" diagnostics, engine channel / previous-engine rollback. ui-next exports CSV read-only from `readHistory`; diagnostics now run `readProgramIntegrity` (c9c896a1/7feba51a); CSV import is mounted (ba7e0b32: reviewed, reference-only, shown under History → Imported); the rollback row says "not available in this version". Needed: a reviewed CSV import (preview → explicit accept, no invented sets), a read-only program integrity check, and a decision on whether original-app recovery (`reviewOriginalRecovery`) is user-facing.

27. **Open · injury dashboard history.** `readInjuryDashboard.reports` is the latest event per injury, so a resolved injury has no report body (area, side, level, protection, note): the UI can't name it, show its history, or reopen it (reopen needs the last report). Needed: per injury, the last report body and its event history (read-only). Until then a resolved injury shows as "Resolved injury" with Remove only.
    **Resolved (12c540b1):** `injuryHistory` mounted in InjuryDetail (name, history, Reopen with `previousEventId=latestEventId`) and Injuries (resolved list + reopen).

28. **Resolved (505dac44 + 3e0f993b, mounted in UI-40) · Auto Coach decision history.** `readCoachingDecisionHistory` lists committed coaching transactions only (approved / undone, with dates and plan revisions where recorded); `undoCoachingDecision` undoes where `mayUndo`. Drafts, declines and superseded proposals are not recorded, so the UI and prototype no longer show them. Original request: CoachManage shows pause/resume and the six `continuous.permissions` (reviewed coaching changes, Undo latest). The prototype’s decision history (drafted / approved / declined blocks and swaps, each with date, reason and Undo where allowed) has no engine read. Needed: a read-only per-plan list of coaching proposals and their outcomes (approved, declined, superseded, undone) with the plan revision each produced. Design decision recorded in the prototype: Auto Coach never applies changes without approval (no auto-apply toggle; matches `mayAutoApply:false`), and it checks in at block ends only (no cadence choice).

29. **Open · user-approved: relative proposal limits and opt-in auto-apply for small changes (2026-12-14).**
   The user approved two Auto Coach capabilities. The prototype CoachManage (and its tablet board) shows them under "Proposed · waiting on engine support"; ui-next keeps them hidden (`engOn:false`) until an engine operation exists.
   - **Proposal size: Small / Medium / Large.** This is a cap relative to each muscle's current weekly sets in the active block, about ±10%, ±20% or ±30%, with a minimum of ±1 set. It is not a fixed number, because programs differ (80 sets vs 155).
     - In strength or peak phases, main-lift slots stay within ±1 set.
     - Swaps are a share of accessories per block (1 in 10, 1 in 5, 1 in 3). Main lifts and favourites are never swapped.
     - The UI needs a read that returns, per muscle, the current weekly sets and the allowed range under each size. It also needs the accessory count and the maximum swaps, so the screen can show "Chest 12 → 10–14" from the athlete's own program.
   - **Apply small changes without asking (opt-in, off by default).** The user explicitly approved changing the ask-every-time rule (decision 28) **only** for this narrow scope:
     - It covers changes inside the chosen size that are at most ±1 set per slot, or rest-time tweaks.
     - Each applied change must be recorded in coaching decision history with its evidence, and must be undoable like any approval.
     - Anything bigger, and any change to phase, split, frequency or exercise, still waits for review.
     - Applying must use the same exact consent, CAS and receipt rules, with the stored opt-in as the consent source; it never relies on an inferred approval.


## 30. Who applies the automatic minor Coach adjustment in the web app? (open)
The standing consent (`coach_minor_auto`) and change size (`coach_proposal_size`) are mounted in CoachManage. `applyAutomaticMinorCoach` exists only on the controller; the screen API has no owner that invokes it at a completed boundary, so in the web app the consent is recorded but nothing ever applies. Also: on a plan with advanced dose controls (composed fixture) `reviewPlanSettings({kind:'coach_minor_auto'})` returns a review, but accept fails `ADVANCED_DOSE_CONTROL_SCOPE_REQUIRES_REVIEW` (minor auto isn't in `advancedDoseOperations`); refuse at review, or allow.
