# Phase 4.19 · Implementation and adoption audit

[Master register](implementation-register.csv) · [Planning PR](https://github.com/extracteddeath/Pursuit-Iron/pull/1353) · [Developer findings](https://github.com/extracteddeath/Pursuit-Iron/issues/1336) · [Work board](https://github.com/extracteddeath/Pursuit-Iron/issues/1343)

The shared engine contains substantial programming functionality. The largest observed risks are losing user choices on the way into the engine and losing set identity, effort provenance or load precision on the way back. Prioritize those boundaries before expanding automatic coaching.

## Evidence and scope

| Inspected branch | Pinned snapshot |
|---|---|
| main | [f8eb3b0d4e](https://github.com/extracteddeath/Pursuit-Iron/tree/f8eb3b0d4e11e360246b291958e2958a95b83b4d) |
| web/next | [0291f27fa9](https://github.com/extracteddeath/Pursuit-Iron/tree/0291f27fa95a82d53283c3c710dda8908b828491) |
| draft/m3e-numeric-history-after-b926 | [d4329cae63](https://github.com/extracteddeath/Pursuit-Iron/tree/d4329cae634d5d021ea5c414f0b6cce6a2da8cf0) |
| native/kotlin-rewrite | [30e5da399c](https://github.com/extracteddeath/Pursuit-Iron/tree/30e5da399cc0b2a1945e054e09e8edd385804fe1) |
| native/ui-web | [30e5da399c](https://github.com/extracteddeath/Pursuit-Iron/tree/30e5da399cc0b2a1945e054e09e8edd385804fe1) |

This is a targeted audit of 38 major requirements. The CSV has 15 P0 checks for data integrity, user intent or critical paths and 23 P1 checks for remaining behavior. Priorities and owners are suggestions. They are not counts of confirmed defects or assignments. Keep the existing acceptance register authoritative for completed runs.

- Adopted means an implementation explicitly cites the handoff. Reported means a developer documented a run. Source identifies an implementation path. Partial identifies incomplete coverage or an unverified connection.
- Gap identifies a concrete limitation in the inspected mapping. Probe reports isolated execution with simulated inputs. Prior refers to earlier source tests on the same shared snapshot. Open needs tracing or a new run.
- Read the acceptance column as remaining work for the row. Do not sum these statuses into a completion percentage. No Android build, browser journey, release, CI rerun or access to personal workouts was performed in this audit.

Fetched source contents matched across main, web/next, shared and native for performance-records, coach-phase, session-runtime, the base exercise database and ledgers. Extended catalog and catalog revision matched across main, shared and native. Shared and native also matched for shared-host and browser-builder-choices. Builder sources differ between main, web/next and shared. The two native refs resolved to the same commit during inspection. A matching source file does not establish bundle contents, live routing or feature exposure.

## What has been adopted

- [Native duration change](https://github.com/extracteddeath/Pursuit-Iron/commit/32b55b5c4f23e9590ebc4644ba450a2d43463a6e) explicitly credits [the duration handoff](https://github.com/extracteddeath/Pursuit-Iron/issues/1336#issuecomment-7903365021). [Developer evidence](https://github.com/extracteddeath/Pursuit-Iron/issues/1336#issuecomment-7903665491) reports 84 minutes inside 60–90, explicit 75, 90:01, persistence and legacy handling. The separate 75-minute default was removed. The remaining 75-second isolation rest is unrelated. Verify the preset and exact ceiling still round-trip separately.
- [Shared engine integration](https://github.com/extracteddeath/Pursuit-Iron/issues/1336#issuecomment-7906401984) and [native station support](https://github.com/extracteddeath/Pursuit-Iron/commit/a091571e34758fe0e2e3b1f468c226701af1945d) match earlier recommendations. [Native merge report](https://github.com/extracteddeath/Pursuit-Iron/issues/1343#issuecomment-7917750728) confirms the station work. These establish implementation activity without proving planning attribution.
- [Build 1123 report](https://github.com/extracteddeath/Pursuit-Iron/issues/1343#issuecomment-7920519302) covers an upgraded web plan through stock confirmation, logging and recap. The deferred state in main prep.js is absent in the inspected web/next counterpart. Verify branch routing before generalizing that result.
- The latest inspected coordination comments do not establish broad adoption of Phases 4.12–4.18. Code already present before a handoff is not evidence of implementing it afterward. Ask for the case ID, commit, client entry point, run and observed outcome.

## Priority reproductions

### I28–I30 · Preserve the workout as performed

[Native recording](https://github.com/extracteddeath/Pursuit-Iron/blob/30e5da399cc0b2a1945e054e09e8edd385804fe1/native/app/src/main/java/io/github/extracteddeath/pursuitiron/viewmodel/PursuitViewModel.kt#L609) builds a compact list of logged positive-rep non-warm-up sets. [The shared helper](https://github.com/extracteddeath/Pursuit-Iron/blob/d4329cae634d5d021ea5c414f0b6cce6a2da8cf0/rewrite-engine/shared-host.mjs#L220) consumes that list against successive pending positions. The native path is conditional on a linked workout and matching active plan.

Isolated Node checks ran the extracted recordWorkout helper with an active synthetic session, pending A1/A2/A3, slot A and an event sink accepting each event and marking its row complete or skipped. The simulated sink bypasses inventory checks, real persistence and the reducer. These observations concern emitted events.

| Input | Observed | Acceptance |
|---|---|---|
| A1 100 lb × 8 at zero RIR, A2 skipped, A3 100 lb × 6 at one RIR, only performed entries sent | A1 retained zero, A2 got six reps and A3 was skipped | Send issued row IDs and explicit state. Assert A2 skipped and A3 performed after cold reopen. |
| 100 lb × 8 without effort, target 2 | Emitted 2 marked reported | Missing remains unknown. EngineTargets also initializes effort from target. Trace user confirmation separately. |
| 7.5 kg unchanged | 17 whole lb returned as 7.75 kg | Retain canonical quantity and unit. Round only the display. Validate stock against the intended value. |

For the metric probe, model EngineTargets with nearest whole pound at 2.20462262185 lb/kg, then use the actual helper with a kg target. From 5 through 100 kg inclusive, changed values were 18/39 at 2.5 kg steps, 37/77 at 1.25 kg and 171/381 at 0.25 kg. These overlapping grids are synthetic. They do not measure prevalence or demonstrate a saved incorrect receipt. Test actual metric eligibility, inventory refusal and retry.

### I04–I08, I13–I15 · Compare preview with issued program

[EngineBuilder.choices](https://github.com/extracteddeath/Pursuit-Iron/blob/30e5da399cc0b2a1945e054e09e8edd385804fe1/native/app/src/main/java/io/github/extracteddeath/pursuitiron/engine/EngineBuilder.kt#L63) maps only a subset of the draft. Trace the full outgoing JSON and selected program ID. Include high volume, per-muscle priorities, custom weekdays, confirmed gym, exclusions, no pairs, barbell limit, strength anchors, distinct loading in consecutive blocks and approved time range. Verify exact first workout plus all affected weeks after reopen. If the engine cannot represent a choice, retain the draft and identify the unsupported field before linking.

Check two adjacent strength blocks with different prescriptions and nine alternating blocks. The adapter folds adjacent like phases and takes eight entries. The reviewed normalizer accepts at most eight phases. Do not silently discard a ninth. PHAT and Auto Coach have separate mapping paths. Test powerbuilding as a manual cycle and as automatic rotation independently.

### I16 · Correction to Phase 4.18

The strategy helper accepts one peak week, but the [shared Builder](https://github.com/extracteddeath/Pursuit-Iron/blob/d4329cae634d5d021ea5c414f0b6cce6a2da8cf0/rewrite-engine/browser-builder-choices.mjs#L348) already refuses automatic rotation with AUTO_ROTATION_REQUIRES_TWO_WEEK_PEAK. The same explicit guard exists on main, web/next and native. The earlier count of 243 valid strategies is a helper-level result. Of those, 24 strength and 54 powerbuilding combinations include one peak week. The other 165 clear this particular duration restriction only. All other creation checks still apply. Preserve the manual option and explain this distinction at selection time.

### I22–I25 · Verify the gym and muscle ledger

The native gym screen labels step 2 as 2.5 lb. EngineGym maps steps at or below 2 to 5 lb. Test a 12.5 lb dumbbell and preserve per-hand quantities. For cable stations require compatible attachments or explicit review before treating the first listed attachment as appropriate. Exercise availability, inventory and chosen load are separate checks.

For a synthetic set each of RDL and hip thrust the current catalog implies one direct set each for hamstrings and glutes. Inclusive totals are 1.25 hamstrings and 1.5 glutes. Compare web, native preview, shared issuance, performed recap and corrected history. Preserve both views. Never add direct totals to inclusive totals.

### I35 · Keep the estimate cutoff fix visible

The [Phase 4.17 reproductions](post-workout.md) still match the inspected comparison source. A missing estimate must contribute neither improvement nor regression. Run P113 and P161 alongside P017 to preserve real mixed performance. Verify the mounted recap and the next coaching decision separately.

## Evidence needed to close a row

Record the register ID, input fixture, exact client and bundled engine revisions, expected and observed values, run link, status and remaining exceptions. Capture creation → issued workout → actual rows → recap → reopen → next prescription. Repeat with an interrupted save, correction and Undo when relevant. Use synthetic histories. Preserve manual preferences, advanced volume and all user-controlled scopes. Keep unsupported controls visible with an explanation. A green shared unit test alone cannot close a client integration gap.
