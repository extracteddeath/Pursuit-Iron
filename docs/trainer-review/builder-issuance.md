# Phase 4.20 · Builder choices through workout issuance

[103 primary cases](issuance-cases.csv) · [Implementation register](implementation-register.csv) · [Program edits](program-edits.md) · [Phase strategy](periodization.md)

## What ran

Node 24.24.0 loaded the unmodified [shared host](https://github.com/extracteddeath/Pursuit-Iron/blob/d4329cae634d5d021ea5c414f0b6cce6a2da8cf0/rewrite-engine/shared-host.mjs) and its dependencies at d4329cae634d5d021ea5c414f0b6cce6a2da8cf0. All workspaces were synthetic and isolated. No browser clicks, installed build, Android runtime, production data or completed training history were involved. This establishes shared API behavior. Compare the actual payload from each host before claiming client parity.

**All 51 split and frequency combinations across 26 families reached first issuance with appropriate setup.** This includes four authored custom frequencies using all full-body days. The result spans initial runs and controlled retries. It does not imply every choice combination is feasible.

| Primary matrix outcome | Count |
|---|---:|
| Saved, reopened, previewed, started and reopened active | 79 |
| Saved, unconfigured manual loading unavailable | 14 |
| Saved, required percentage or shared basis review | 6 |
| Refused before save | 4 |

The 99 saved cases contained 394 planned weeks and 1,606 planned session entries, including repeated scenarios. First issuance produced 2,058 working rows in the primary matrix. Seven separate follow-ups added 182. No mismatches were detected in the checked fields. Future planned sessions were inspected through the plan, not individually issued.

## Priority 1 · Repeated Refresh changes the training dose

Open a new copy of the saved pre-workout envelope for each operation. Use reviewReconstruction with the current workspaceRevision and operation refresh or optimize. For an operation_review accept the exact fingerprint through acceptPlanSettings, reopen the saved result and count all session exercise sets. Independently repeat the host reconstructPlan refresh helper on each successive saved version without intervening athlete edits.

| Case | Original four-week sets | First Refresh | Second Refresh | Third Refresh |
|---|---:|---:|---:|---:|
| B076 ordered sequence | 380 | 416 | 431 | 434 |
| B077 superset | 380 | 421 | CONSTRUCTION_UNRESOLVED | Not attempted |

Both chains reproduced in a second run. B076 longest day moved from 67:50 to 73:55 on first review. B077 went from 61:50 to 78:55. The first B077 upper day added machine overhead and chest pressing and changed other set counts. The original 90-minute ceiling still held. The visible dose and exercise changes matter independently of the time check.

Both first Optimize reviews had the same aggregate set totals and peak times as their first Refresh counterparts. B078, B079, B081, B083 and B087 returned unchanged for both operations. B053 and B054 refused both. These 18 reviews ran against nine separate pairs of identical starting snapshots. The CSV also records 14 independent host helper requests in refresh_helper.

**Acceptance for I11 and I37.** Compare the stored construction policy, permitted shortfalls, generated group membership, locked rows and per-muscle ledgers before and after each operation. Trace where the proposed work enters the reconstruction. Root cause remains open. Refresh with no new evidence or policy change should preserve the approved prescription. A change to weekly dose or roster needs an explicit diff and approval. The shared helper currently accepts a review internally. Avoid a silent commit through a one-tap Refresh. Check no-op revision, paired rest, exact Undo, restart and second reopen.

## Priority 2 · Honor short plans after saving

B052–B060 use upper bounds 20, 25, 40, 60, 75, 85, 90, 120 and 150 minutes. A 20-minute request returned MINIMUM_DOSE_UNRESOLVED inside a construction refusal. Present a scoped tradeoff and keep the draft. Never increase the cap silently. B053 and B054 generated with longest modeled sessions of 24:25 and 38:30. Both opened their first workout but refused Refresh and Optimize with WEEK_CONSTRUCTION_REFUSED inside CONSTRUCTION_UNRESOLVED. Compare the constrained creation path with [Phase 4.10](program-audit.md). Do not assume the same cause without tracing it.

These are scalar limits. The six preset upper bounds do not test preservation of a range label or lower preference. On web and Kotlin, separately verify s90 (60–90), explicit 75, exact 90, a temporary limit and removal of the override. An 84-minute session fits s90 and exceeds an explicit 75. Reopen both the builder and Coach.

## Priority 3 · Show required setup before Start

- B001–B051 cover every pair from BUILDER_SPLITS. In the initial unconfigured cycle run, 39 issued, 11 required loading setup and B016 required a different program mode. B103 uses the same alternating upper/lower split as a finite four-week program and issued 37 working rows.
- B090–B102 repeat B019–B029 and B088–B089 in that order with HOME_GYM from the [shared test fixture](https://github.com/extracteddeath/Pursuit-Iron/blob/d4329cae634d5d021ea5c414f0b6cce6a2da8cf0/native-engine/shared-engine.test.mjs). Seven issued. The remaining six correctly demanded a percentage or shared basis. Do not interpret unavailable preview as proof the workout can start.
- In separate retries, register HOME_GYM, then readInitialPercentageOptions, select each sharedInitialScopes entry before individual scopes, reviewInitialPercentageBasis and explicitly accept the matching fingerprint. Reopen after each commit. Use host:home, equipment A, attachment none, mode shared_initialize or initialize and a synthetic 200 lb basis solely for the fixture. Never make this an app default.

| Follow-up | Basis approvals | Issued working rows | Warm-up rows |
|---|---:|---:|---:|
| B090 5/3/1 | 4 | 20 | 3 |
| B091 Texas | 2 | 35 | 6 |
| B092 Beginner 5/3/1 | 3 | 30 | 5 |
| B093 Rippler | 8 | 25 | 5 |
| B094 J&T | 8 | 25 | 5 |
| B095 GZCLP | 8 | 25 | 5 |
| B085 strength rotation with HOME_GYM | 0 | 22 | 3 |

Keep these follow-ups separate from the original matrix outcomes. Preserve the specific activation reason, inventory and user-entered basis. Resume the same plan after setup. A first preview lacking loads, a missing station, an unresolved training maximum and a refused construction require distinct explanations.

## Customization findings

- B061–B069 cross novice, intermediate and advanced with minimalist, balanced and high volume. Advanced four-week totals were 323, 404 and 469 working sets respectively. These are generated outputs, not recommended targets. Preserve high_volume through both adapters.
- B070–B074 vary side-delt priority only. Direct totals were 20 maintenance, 36 normal, 48 high, 47 specialization and 48 primary. Explain the achieved dose and tradeoffs. A higher-sounding label does not guarantee another set. Check the effect on nonpriority muscles before recommending an increase.
- B075–B077 request no automatic pairing, ordered sequence or superset. B078–B079 compare standard and flat ramps on finite programs. Flat produced 101 sets each week. B080 excludes chest_supported_row, back_squat and barbell_bench. B081 permits dumbbell and bench only with zero barbell and no bodyweight. Confirm station-level compatibility separately from catalog flags.
- B082 disables warm-ups. Unconfigured comparison sessions also issued zero warm-up rows. The saved flag alone cannot establish delivered warm-up parity. Repeat on both hosts with calibrated equipment.
- B083 is an advanced synthetic five-day high-volume case with calf specialization, at most one barbell visit daily, no bodyweight and no supersets. Weekly sets were 134, 131, 130 and 130. Longest modeled day was 87:00. The first session issued 32 working rows. Direct side-delt data in the CSV is a control, not the calf target.
- B084–B087 test automatic strength and powerbuilding rotation. One-week peaks were refused by the automatic builder. Two-week versions saved. B088–B089 test straight curve and top/back-off blocks. Compare prescriptions and actual issued loads separately from identical set counts.
- Outside the matrix, append one explicit recovery week to the four-week B058 recipe. A blank reason for remove_planned_deload was refused. A named reason and approval committed the removal, leaving four weeks after reopen. Applying that operation to the strength blocks in B019 and B021 returned TERMINAL_RECOVERY_BLOCK_REQUIRED. Do not equate a method's reduced week with a separately authored recovery block.

## Reproduction and field definitions

Start a fresh createSharedEngine with a UUID supplier and synthetic date 2026-12-14. Use createPlanFromChoices with the [builder defaults and topology rules](https://github.com/extracteddeath/Pursuit-Iron/blob/d4329cae634d5d021ea5c414f0b6cce6a2da8cf0/rewrite-engine/browser-builder-choices.mjs). Base input is the shared test CHOICES with 90 minutes and DEFAULT_BUILDER_EQUIPMENT. Use CSV overrides. Before topology seeding the default phase is four hypertrophy accumulation weeks. Use empty anchors, exclusions and priorities except where specified. Allow triceps on lower days. Family cases use 120 minutes and a four-barbell cap. Advanced priority cases set side_delts. B083 sets calves to specialization. B084–B089 use one d1 primary_strength barbell_bench anchor with three sets. Rotation cases use auto_coach, four weeks each of the first two goal phases and a one- or two-week peak. B088–B089 use four strength accumulation weeks with the named strengthStyle on the phase.

Save the returned envelope and reopen it. Read plan preferences, sessions, days and ledgers. Call previewWorkout and confirm no saved envelope. Call reviewStart and supply 45 lb only for a requested synthetic calibration, marking initial_top_set for the configured strength scheme when applicable. Use the reviewed readiness payload if required. Call acceptStart, reopen the returned envelope and compare working rows to the first planned session by slot, exercise and count. Compare preview reps, RIR and rest per slot position to issuedTarget. No production records or real starting loads belong in these cases.

- seconds and bars are maxima from the engine's own day audit, not independent stopwatch measurements. sets is the sum of planned working positions per week. delt is direct.side_delts ledger actual divided by 1000. Pipes separate weeks or successive phase names.
- clear covers saved time ceiling, split, experience, volume, requested priorities, barbell limit, warm-up and bodyweight/superset permissions, ramp when present, frequency, audit bounds, banned IDs and flagged bodyweight exclusions. For issued cases it also covers the first-workout comparisons above. NA means creation was refused. A dash means unavailable or untested. No claim of complete setting parity follows from clear.
- For each client capture the original selections, serialized choices, review, persisted recipe, actual issued positions and restored workout. Compare on the same engine revision. Include [I01–I16 and I28–I35](implementation-register.csv), cold restart, post-correction replay and approved scope. Preserve editable unsupported settings and surface differences before activation.
