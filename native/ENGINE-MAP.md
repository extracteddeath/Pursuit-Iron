# Native engine map

Which screen-side engine in `app/model` stands in for which rewrite-engine owner,
and what `:engine` (native-portable/src) has today. This maps owners. Requirements
and order come from `rewrite-engine/REMAINING-FEATURE-PORTS.md`.

Baseline: shared branch head `46ce4028` (Build 1115 on main). Re-check every row
against Build 1116 when it lands. See "1116 rebase" below.

## Screen-side engines to replace

| app/model file | Rewrite-engine owners (.mjs) | In :engine today | Action |
|---|---|---|---|
| RewriteEngineRules.kt | load-inventory, strength-loading, warmup-policy, technique-policy, live-adjustment, progression-selection | Exact loads per slot (ScheduledIssuance.ExactStock); amplifier and technique replay | Port load-inventory and strength-loading first, then switch the logger to them |
| ProgressionEngine.kt | progression-selection, plus the ordinary and strength progressions | OrdinaryDoubleProgression, StrengthProgression (tested) | Wire the logger's advice to these; port progression-selection |
| StrengthSchemes.kt | percentage-prescription, strength-intensity-curve, training-max, gzclp/nsuns/ramp-volume/texas/wave-progression, strength-scheme | StrengthPrescription (curve), StrengthProgression | Port training-max and percentage-prescription, then one scheme at a time |
| CoachGuardrails.kt | rep-flex, short-session, injury-adjustment, session-readiness, coach-assessment | Nothing | Port after progression; all stay advisory |
| CoachIntelligence.kt | coach-assessment, session-readiness | Nothing | Needs persisted history first; it reads seed data now |
| ProgramVolumeEngine.kt | observed-volume and the web volume model | WeeklyBalance (places dose within a week; no per-muscle landmarks) | Port the volume model, then make this a view over it |
| GoalPrescriptionEngine.kt | construct-week, construct-cycle | GuidedBuilder, BuilderReview (builder steps and eligibility only) | Port construct-week; the builder must call it |
| PrRecordEngine.kt | performance-records | Nothing | Port performance-records |
| LiftAnalyticsEngine.kt | continuous-history, performance-records | Nothing | Synthetic history now. Read stored history |
| ExerciseCatalog.kt | catalog-contract, custom-exercise-catalog, exercise-alternatives | Nothing | Exercise ids must match the web catalog before any history import |
| WorkoutFocusEngine.kt | session-runtime, live-adjustment | OrdinarySetReplay, OrdinaryPairReplay, RestProjection, WorkoutDuration | Logger state should come from the replayed session |

## Not in the app yet

- **Persistence.** PursuitViewModel is in memory only. The engine's replay
  envelope (WorkoutReplayEnvelope) defines what a committed session is. Storage
  must persist events, not screen state.
- **Rest alarm.** `native-portable/android/RestAlarmAdapter.kt` exists with its
  own host wiring steps in its README. It is not included in `:app` yet.
- **Migration from the web app.** There is no import path for a web user's data.

## Open design items (need sign-off, not changed here)

- Ember's dark seed in `ui/theme/Color.kt` is the old orange `#FF8A3D`. The tonal
  Ember chosen for the redesign is `#8F4C38`.

## 1116 rebase

1. Fetch the shared branch and diff `rewrite-engine/` and `native-portable/`
   between `46ce4028` and the 1116 head.
2. Update the table above for any owner that moved or was added.
3. Rebase `native/kotlin-rewrite` onto the new head (no force push to shared refs).
4. Start the first engine slice from the top row.
