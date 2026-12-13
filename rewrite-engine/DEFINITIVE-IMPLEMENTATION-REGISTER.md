# Definitive implementation reconciliation

Source: actual user archive 1797152022-1eaf, COVERAGE.md, HANDOFF.md §14, SUGGESTED-FEATURES.md, tokens.json v2. Runtime through be96fef071424662718279f2d43d6053313bcaa2. This is a **preliminary implementation crosswalk**, not a completed audit or acceptance report. Partial means an existing source owner or prior accepted behavior is identified, not that all states or current-build interactions pass. Changed means code committed, mounted evidence outstanding. Unverified means exact parity not checked. Open means new scope needs implementation. Native pending is separate release scope. Verify source contracts and all 390 final states incrementally. No design STATE chips or illustrative thresholds in product. Earlier baseline evidence is not latest-build screen acceptance.

## Logger

| ID | Requirement | Status | Existing basis / change | Remaining verification or implementation |
|---|---|---|---|---|
| W01 | Average Level | Changed | Existing average owner and mounted evidence 49080488944; a701090 asserts default and preview. | Custom reps, exact no-change/unloadable and protected backoff, durable Undo scope; re-run mounted. |
| W02 | Optional actual RIR | Changed | b4248b7 and a701090; draft-set-effort.mjs and earlier effort recovery accepted. | Confirm actual null persisted, correction/estimate labels, 4+ and unknown on all row states. |
| W03 | Compact rows | Partial | Existing single-exercise logger, original set-table primitives. | 52dp/8 rows at 360×640, keyboard collapse, notes/long names. |
| W04 | Touch targets | Partial | Existing original primitives and geometry tests. | Verify all 48dp targets on final boards, including six effort choices. |
| W05 | Target/Last/Both | Partial | WorkoutRow showLast and exact last-performance projection. | Both mode, variant/date disclosure, incomplete coverage. |
| W06 | Warmups | Partial | manualWarmupContext, ManualWarmupPanel and mounted add/remove. | Full preview/skip/restore/expanded states. |
| W07 | Equipment variants | Partial | reviewScheduledEquipmentSwitch, gym registry, exact owner history. | All partly logged and unavailable states, unit/calibration and combined amplifier evidence. |
| W08 | Plates | Partial | reviewPlateLoading, InlineWorkoutPlateStrip, PlateCalcSheet. | All eight definitive states, field return, stock/Smith/kg. |
| W09 | Tool hierarchy | Partial | OriginalWorkoutTools and labelled actions. | Only History/Warm-up/Swap + More, retain every existing tool. |
| W10 | Explicit pairs | Partial | 49080488944 mounted partner/conversion; 49080488964 issued owner removal and Undo. | 307efef separates scoped partner and mode with no default, shows refusals; e5e89b7 adds actual mounted checks (pending). Issued removal/cold reopen still open. Definitive unequal alternating round example conflicts with currently supported equal-set superset contract; do not imply support before engine implementation. |
| W11 | Lineup | Partial | OriginalWorkoutLineup, live order/roster/add owner. | Full pair block move, skip/restore, gym-filter dose review. |
| W12 | Row actions | Partial | WorkoutRow edit/undo/skip, ordinaryPendingTargetEditable. | Type/removal support and protected refusal states. |
| W13 | Row records | Partial | reviewWorkoutBestSets; exact row Best today. | Historical variant PR/tie/first/pace/correction and no-estimate. |
| W14 | Tuning | Partial | 49082318620 exact portable acceptance and consent; existing WorkoutAdvicePanel. | b8bb4ea/46a3103/a623f63/f579e13 add replay-bound latest-event next-set Undo, actual reducer test and persistent visible action; 1a3fda requires marker (pending). Rest Undo, Keep/Use design and dependency-aware durability beyond latest event still open. |
| W15 | Amplifier lifecycle | Partial | 49080488944 mounted manual reentry and 21 scheduled workouts. | Combined equipment/recovery, dependency-aware correction, pain stop states. |
| W16 | Rest | Partial | Clock recovery 49087761118; control_rest/adjust_rest, exact rest alerts. | Final +/-15/custom/set vs exercise, pair rest/overrun layouts. |
| W17 | Notes/setup | Partial | readWorkoutNotes, setup scope, pinned cues. | Inheritance, one-time vs persistent note, error states. |
| W18 | Pain | Partial | Injury owner, flags and reviewed injury adjustments. | Session symptom then exact chosen change; later review. |
| W19 | Finish | Partial | Existing finish, skip/short owner and completion guard. | Early finish exact omission preview, unsaved/discard/minimise states. |
| W20 | Save/recovery | Partial | 49087761118 mounted lost ACK/clock recovery; CAS idempotency. | All storage full/denied/error/offline and retry states. |
| W21 | Focus/accessibility | Partial | Focus mode, wake lock, numeric keyboard and steppers. | Large controls/RPE/dark gym/hardware keys, native IME. |

## Today

| ID | Requirement | Status | Existing basis / change | Remaining verification or implementation |
|---|---|---|---|---|
| T01 | Today states | Partial | Existing Home and active workout routing. | Nine final states/one primary. |
| T02 | Preparation | Partial | reviewStart and existing reviewed start/equipment flow. | Final route, grouped rows, retained form and cancellation. |
| T03 | Shorten | Partial | reviewShortSession, prior mounted short/reduced dose. | Full/45/30/20/custom, exact omitted alternatives. |
| T04 | Schedule | Partial | training-calendar, reschedule_calendar. | Fixed/missed/keep/move review + durable Undo. |
| T05 | Readiness | Partial | Existing readiness review and owner consent. | Withdraw on change, no health-only changes, final UI. |
| T06 | Quick workout | Partial | Freestyle/routine owner and mounted tests. | Final quick-start flows and progression scope. |

## Builder

| ID | Requirement | Status | Existing basis / change | Remaining verification or implementation |
|---|---|---|---|---|
| B01 | Seven steps | Partial | Existing browser-builder-choices and mounted builder. | Reorder into seven definitive steps, preserve draft and inputs. |
| B02 | Strength priorities | Partial | Existing strength-scheme, builder anchors and accepted specialized cases. | All four inclusion/importance/1–3 exposures and fit alternatives. |
| B03 | Press preference | Partial | Existing personal lift selection prior contracts. | Verify coach/OHP/incline/flat and second press across future blocks. |
| B04 | Cycle editor | Partial | Existing future topology/phase owner. | All requested editable block operations/lengths and read-only past. |
| B05 | Phase adaptation | Partial | Existing future intent/topology and phase strategy. | Independent exercise/split policy and exact preview. |
| B06 | 25 standard splits + Custom | Partial / release-blocking | Original catalog verified: 26 total; 12 rewrite structural families at source level, including two-day Full Body. | Verify new construction/issuance; restore remaining 13 standard families plus Custom with real specialized semantics. |
| B07 | Length buckets | Unverified | Existing builder duration and topology choices. | Reconcile all six 1111 buckets and 4/6/8/10/other/continuous. |
| B08 | Constraints | Partial | Existing equipment/bodyweight/pair/barbell policy. | Separate allowance/suggestion, restrictions and exclusions. |
| B09 | Volume | Partial | Dose ledger, focus/reduce and observed volume. | Final reference bands/direct vs credited, triceps on lower. |
| B10 | Methods | Partial | Existing double/dynamic/ladder and specialized progression owners. | Seven exact user-facing choices and method-specific compatibility. |
| B11 | Training max | Partial | Percentage basis, reviewed protocol loads, 531 wave tests. | Final TM review, stale/calibration/variant sharing. |
| B12 | Amplifiers | Partial | Technique policy and authored/automatic/manual owner. | Per-type and per-day controls plus eligibility and scope. |
| B13 | Build review | Partial | Existing reviewed weeks, exact audits and comparison. | Requested/generated diff, failure/alternative/retained draft. |
| B14 | Import/template | Partial | Shared week/cycle decoder and review owner. | Final compatibility/equipment mapping/replace archive flow. |

## Program

| ID | Requirement | Status | Existing basis / change | Remaining verification or implementation |
|---|---|---|---|---|
| P01 | Program detail | Partial | Existing Program and plan-week history. | Definitive phases, volume/load wave and explanations. |
| P02 | Day editor | Partial | Existing plan per-slot order/rest/prescription/pair reviews. | Unified scope, ownership/reset, full add/remove and menus. |
| P03 | Compare blocks | Partial | reviewPlanComparison exists. | 2–3 block real data and per-lift comparisons. |
| P04 | Cycle explorer | Partial | Existing cycle navigation and future intent. | Past/now/draft, exact skipped advance and return. |
| P05 | Optimize/Refresh | Partial | 49076737123 actual reconstruction/retention. | Final exact scope/no-op/review and durable menu Undo. |
| P06 | Restart | Partial | restart owner exists. | Copy/archive/history and final review verification. |
| P07 | Remove deload | Partial | remove_planned_deload owner. | Dates/dose/keep/remove/no-double-deload final state. |
| P08 | Library | Partial | Existing library filters/rows and selection. | LibraryManage search/sort, safe switch/archive/restore/delete. |
| P09 | Share | Partial | exportSharedWeek/Cycle, decode. | Structure-only audit, text/copy/download/import preview. |
| P10 | Edit persistence | Partial | commitPlanReview/undoPlanCommit and revision fences. | Unsaved prompt, durable menu Undo, blocked reasons and save failure. |

## Coach

| ID | Requirement | Status | Existing basis / change | Remaining verification or implementation |
|---|---|---|---|---|
| C01 | Modes | Partial | continuousPreset unified mode and migration. | Paused/migrated Endless state, due/queued tags. |
| C02 | Future preferences | Partial | configure_future_intent and other future owners. | Apply-now/revoke exact scope and current block lock. |
| C03 | Proposal | Partial | reviewContinuousRenewal and actual read-only owner. | Exact before/after, evidence dates, decline/later/insufficient final UI. |
| C04 | Lifecycle | Partial | Recovery/restoration/maintenance and renewal owner tests. | Unified lane including peak/taper/return. |
| C05 | Bounded automatic changes | Open | Existing explicit review; no permission to silently autoapply. | Implement opt-in caps/audit/Undo; off default. |
| C06 | Decision history | Partial | Existing review/commit receipts and provenance. | Durable decline/revert/superseded history, exact caps. |
| C07 | Peak date | Partial | reviewPeakEvent and peak mounted cases. | Full date conflict/test exclusions/post-peak return. |

## History/progress

| ID | Requirement | Status | Existing basis / change | Remaining verification or implementation |
|---|---|---|---|---|
| H01 | Variant lift charts | Partial | Performance records and gym-specific identities. | Separate lines and all metrics/time scopes. |
| H02 | Volume | Partial | projectOriginalWeekVolume, dose and direct volume evidence. | Actual/planned/both, credited/reference and incomplete data. |
| H03 | History | Partial | Existing history filters and archived legacy references. | Unmatched mapping, final calendar/search/pagination. |
| H04 | Corrections | Partial | correct_finished_actual/receipt repair and dependency guards. | Exact impact/Undo/delete review incl. amplifier stages. |
| H05 | Body | Partial | Profile bodyweight/measurement trends. | Local photo scope, separate exports, source precedence. |
| H06 | Exercise editor | Partial | Custom exercise catalog/identity and live addition. | Duplicate/variant guard, favourites/exclusions/remap. |
| H07 | Filters/alternatives | Partial | reviewExerciseAlternatives and current alternatives panel. | Reasons only, full filters, no transfer. |
| H08 | Strength | Partial | Standards, strength club, achievements owners. | Honest missing basis/exclusions, detail/share. |
| H09 | Recap | Partial | Existing workout completion, recap image. | Partial/empty/unsaved/correction and provisional next time. |

## Settings/data

| ID | Requirement | Status | Existing basis / change | Remaining verification or implementation |
|---|---|---|---|---|
| G01 | Gym editor | Partial | gym-registry and bindings. | All definitive variants/availability/setup/calibration states. |
| G02 | Inventory | Partial | load-inventory and gym owner. | All inventories/gaps/mixed units/overrides and invalid states. |
| G03 | Themes | Unverified | Existing theme roles; tokens.json v2 has 40 schemes. | All 20 IDs/modes, tonal Ember migration pending direct reconciliation, native dynamic. |
| G04 | Settings | Partial | Existing Settings directory and search. | Every definitive scope label and route. |
| G05 | Engine management | Partial | Existing authority/fresh/adoption owners; prior trial design contract. | Verify actual channel/14-day trial/rollback/integrity full lifecycle. |
| G06 | Backup/restore | Partial | 49080488964 six-workout encrypted exact restore. | Merge vs replace/checkpoint/Undo and all final error states; do not weaken active refusal. |
| G07 | CSV | Unverified | Existing import/export features need exact contract inspection. | Column mapping/unit/matching/preview/errors and separate exports. |
| G08 | Onboarding | Partial | Verified staged legacy transfer and authority checks. | Copy-not-move, interruption/resume/rollback final journey. |
| G09 | Injury | Partial | injury-journal and reviewed adjustment owners. | All active/resolved/reopen/stale/override final states. |
| G10 | Search/reminders | Partial | GlobalSearchSheet, settings search. | Offline recent/clear, native reminders and web limits. |

## Native

| ID | Requirement | Status | Existing basis / change | Remaining verification or implementation |
|---|---|---|---|---|
| A01 | Health Connect | Native pending | No web integration claim. | Granular permissions/context only, revoked/empty/export. |
| A02 | Rest notification | Native pending | Clock/alert owner verified. | OS delivery/actions/revision lock/privacy/denial. |
| A03 | Widgets | Native pending | No native implementation proof. | Privacy, stale/no-plan, deep links. |
| A04 | Wear | Native pending | No native implementation proof. | Phone authority, queued disconnected and duplicate refusal. |
| A05 | Tile/shortcuts | Native pending | No native implementation proof. | Review/resume after process death. |
| A06 | Accessibility/motion | Native pending | Web accessible primitives exist. | TalkBack/130–200%/insets/back/reduced motion/haptics on device. |

## Suggested features 1–60 (crosswalk)

Each inherits the unresolved status of its linked requirements; this is a mapping, not an additional completion count. Where the feature exceeds its linked requirement (e.g. session difficulty, soreness, trend labels, next-time projection, RPE, XP), separately confirm a real owner or mark unsupported. Never use demo values or inferred scores.

| # | Feature | Requirement IDs |
|---|---|---|
| 1 | Estimated RIR | W02 |
| 2 | Reviewed next-set change | W14 |
| 3 | Amplifier lifecycle | W15 |
| 4 | Amplifier history/correction | W15 H04 |
| 5 | Level presets | W01 |
| 6 | Pairs and suggestions | W10 B08 |
| 7 | Plateau options | W14 H01 |
| 8 | Today overrides | W12 W16 W18 |
| 9 | Reason-ranked alternatives (revised) | H07 W07 |
| 10 | Provisional next-time targets | H09 |
| 11 | Difficulty rating | T05 C03 |
| 12 | Weekly sets with today share | H02 H09 |
| 13 | Coach evidence metrics | C03 |
| 14 | Coach controls | C01 C02 C05 |
| 15 | Decision history/revert | C06 |
| 16 | Advanced builder | B01 B04 B05 B07 B08 B09 B10 B12 |
| 17 | Shorten/swap/skip | T03 T04 |
| 18 | Soreness | T05 W06 |
| 19 | Strength milestone | H08 |
| 20 | Trend labels | H01 |
| 21 | Pinned setup | W17 |
| 22 | Exercise tabs | W09 W05 H06 |
| 23 | Row e1RM | W13 |
| 24 | RPE display | W21 |
| 25 | Routines | T06 P08 |
| 26 | Recap/share | H09 |
| 27 | Rest-day Today | T01 T06 |
| 28 | Save/recovery | W20 |
| 29 | Data states | W20 P10 G06 |
| 30 | Library | P08 B14 P09 |
| 31 | Global search | G10 |
| 32 | Dynamic theme | G03 A06 |
| 33 | Large controls/focus/dark gym | W21 |
| 34 | Real achievements | H08 |
| 35 | Health Connect | A01 |
| 36 | Live notifications | A02 |
| 37 | Widgets | A03 |
| 38 | Wear | A04 |
| 39 | Tile/shortcuts | A05 |
| 40 | Motion/haptics | A06 |
| 41 | Average default | W01 |
| 42 | Optional unknown RIR | W02 |
| 43 | Volume-key Focus | W21 A06 |
| 44 | Preparation | T02 T03 |
| 45 | Missed choices | T04 |
| 46 | Readiness | T05 |
| 47 | Third exposure | B02 B03 |
| 48 | Phase adaptation | B05 |
| 49 | Deload removal | P07 |
| 50 | Scoped Optimize/Refresh/Restart | P05 P06 |
| 51 | Yours ownership | P02 |
| 52 | Lifecycle | C04 C07 |
| 53 | Opt-in automatic | C05 C06 |
| 54 | Variant chart lines | H01 |
| 55 | Unmatched mapping | H03 H06 |
| 56 | Trial and rollback | G05 |
| 57 | Copy-not-move | G08 |
| 58 | Widget privacy | A03 |
| 59 | Guarded external log | A02 A04 |
| 60 | 20 palettes | G03 |

## Eleven acceptance journeys

| # | Journey | Evidence / open gate |
|---|---|---|
| 1 | 5-day ULPPL, focus chest/arms/traps/forearms, bench/squat, incline/third exposure | Earlier engine fixtures; complete exact seven-step definitive journey unverified |
| 2 | Existing cycle edit, Optimize/Refresh, compare, deload | 49076737123 owner reconstruction only; full final journey open |
| 3 | Uneven-set Average and inline effort | Prior mounted 49080488944; new default and unknown tests a701090 pending |
| 4 | Partly logged machine switch | Existing owner; exact definitive journey open |
| 5 | Unequal pairs | Existing mounted pairing and owner-only issued removal; final no-default and mounted unpair open |
| 6 | Myo/drop/partials | 49080488944 mounted acceptance, 21 scheduled workouts; final UI/recovery/equipment combination open |
| 7 | Shorten/pause/recover/finish early | 49087761118 mounted recovery plus prior separate short fixtures; complete joined journey open |
| 8 | History correction | Existing correction owner; final dependency-aware journey open |
| 9 | Coach recovery/restoration/renewal | 49080488964 real pair-removal maintenance renewal plus prior recovery fixtures; full definitive sequence open |
| 10 | Backup/migration | 49080488964 exact encrypted restoration, earlier migration owners; final onboarding/merge/checkpoint journey open |
| 11 | Native system surfaces/accessibility | Native pending, no device proof |

No final journey declared complete. Prior verified 68/68 focused tests and full feature batches remain baseline; latest changes need mounted acceptance and visual comparison.

### Continuation evidence — latest scoped logger changes

Requested 49091640266 and 49091814095 failed obsolete five-choice assertion (actual six controls, 48px, contained/nonoverlap); 49091856741 failed keyboard wrap at old five-choice expectation. Newer c14a1a3 added real unknown receipt/cold correction and six-choice keyboard tests but its feature run 49092579890 failed collection evaluator TypeError. 98c9d08 fixes both single-element-vs-collection calls without weakening checks. 49091856740, 49092579947, 49092704466 focused success by status; final six-choice, null actual and default Average mounted acceptance pending. New mode selection and tuning Undo implemented, not independently accepted yet. No other ID promoted to complete. Next exact runs 49092837082/49092837111. No full journey certified; no new app screenshot inspection claimed.


### Screenshot completion gate (user directive)

For every definitive screen that is finished, capture the actual mounted app from the exact accepted implementation build using synthetic test data, inspect it against the corresponding archive state PNGs, and send the user verified downloadable screenshot(s) in chat. Record commit, workflow/job, screen/state, viewport, palette and light/dark mode. No prototype PNG, stale build, mockup, failed/unsettled run or fabricated link as finished-app evidence. Confirm real functional acceptance, relevant compact/large-font/keyboard geometry, accessibility targets and correct authority, not just visual resemblance. Use a verified screenshot artifact from the current branch; do not expose personal data. Screen status remains partial until relevant state acceptance and independent visual review. User explicitly asked screenshots once each screen is finished; not only at whole-app launch.

### Continuation — reviewed tuning presentation and durable Undo

49092837082/job 151013039203 direct log: 68/68 focused tests, exact seven-field M3E_TUNING_UNDO passed (rows/timer/issuance/replay/explicit/duplicate/logged refusal). 49092837111/49092704347/49092719249/49092808776 all failed at legacy-browser-staging-pilot:2506, single-element collection evaluator. Earlier purported replacement 98c9d08 did not actually change source: JavaScript replacement string $$ expands to one literal dollar. cbb25d8 uses replacement callback and exact string-count guard to correct both literal $$eval calls. 49093802429 focused success by status; 49093802409 feature pending.

67ed1ff replaces generic technical tuning card with actual evidence, Plan/Suggested comparison, plain-language documented reasons, exact available weight/rep or rest choice, explicit Keep plan / Use, unchanged effort/scope. c9d186b adds existing-token tonal styles and applied Undo affordance with 48px controls. Reviewed HANDOFF §14 and actual LogTuning Proposal/Applied references. 92b6a96 extends scheduled screen adapter fixture with explicit refusal, wrong source, cold adapter, actual clocked commit, exact rows/timer/issuance/history, replay and stale refusal. be96fef requires M3E_SCREEN_TUNING_UNDO marker; pending exact workflow 49094023968 and feature 49094023804. W14 remains partial: no mounted proposal/keep/use/undo journey or verified current-build screenshot yet. W01/W02/W03/W04/W10 final acceptance remains open; no final screen or full journey certified in this pass.


### Continuation — definitive pairing presentation and exact acceptance (2026-12-13)

Runtime/test checkpoint `ff8158cec591834ee0ff1514691e058ecd4d65f8`. Reopened actual 1797152022-1eaf ZIP and HANDOFF §14; independently inspected LogPairs 02 Choose mode. W10: 1e910d6 replaces obsolete scoped adjacent-superset shortcut test with explicit partner, mode, preview, cancel, dismiss, reopen and approval; all existing target/order/history checks retained. de2c34b/6556c52 implement task-focused “Pair with…” dialog, actual member names and remaining sets, flat labeled mode choices, 48px action targets, unavailable unequal alternating explanation and existing theme roles. Scoped-only presentation; no unsupported unequal alternate behavior or illustrative data. ff8158c adds actual mounted two-row geometry and full generic conversion Undo/cancel/reapply/receipt protections, extends completed-event cold replay check. New geometry and full journey pending; no screenshot acceptance.

Direct 49094023968/job 151016754226 succeeded, exact M3E_TUNING_UNDO 7/7 and M3E_SCREEN_TUNING_UNDO 10/10 including explicit approval, wrong source refused, cold adapter, one commit, exact rows/timer/issuance/history, cold replay and stale refusal. W14 adapter acceptance verified, mounted final presentation remains open; rest Undo not implemented. 49094023804/job 151016753973 failed at obsolete scoped superset shortcut after actual M3E_CONNECTED_EFFORT_KEYBOARD, M3E_WORKOUT_GEOMETRY (320/393/840 all six effort choices, minimum 48, contained, nonoverlap, planned/unknown/4+, exact field hidden), M3E_MOUNTED_EFFORT_CLOCK_RECOVERY, M3E_AVERAGE_DRAFT_MOUNTED (8 true), M3E_EXPLICIT_PARTNER_MOUNTED (8 true). W01/W02/W04/W10 partial acceptance only; actual unknown receipt exact marker still needs independent confirmation. 49093964162/49094004828 also failed same shortcut. No final journey promoted, W03 compact 360×640 and landscape remain open. W10 issued unpair mounted/cold and unequal alternating engine work remain open. T02/B01 remain open. Latest exact 49096880119 feature batch, 49096880281 focused, 49096880031/49096880038/49096879973/49096879987 active at observation; no cancellation initiated. Full screen screenshot delivery only after passing current-build mounted/visual gates.


### Continuation — issued pairing and compact logger slice (2026-12-13)

Runtime/test checkpoint `ed483a74dfce5f25bf521e865e81934699398192`. Actual definitive archive reopened: LogPairs 03 Paired, LogCompact 01 (360×640), HANDOFF W03/W04 and source. W10: 1aa593a/35877da implement real paired member names, execution order, recovery intervals, mode, pending count and started protection message in scoped dialog, hide duplicate unavailable remove when issued unpair is available. 8eccbfd mounts issued unpair preview/cancel/approve, unchanged prescriptions/program/history/timer, cold store reopen, exact Undo and restored order enforcement in the actual fixed-pair fixture. New M3E_ISSUED_PAIR_MOUNTED_UNDO pending. No unequal alternating engine extension: still protected. W03/W04: a672f01/7f2c6d6 add short-height compact ordinary working-row summaries (52px target) with expand/collapse, existing actual-entry form retained, direct Log delegates to that same form; focused input retains editor. ed483a7 adds mounted 360×640/320×640/844×390 geometry, draft preservation, open/close, direct actual unknown logging and capture. New M3E_COMPACT_SET_ROWS pending. Not yet an eight-set full-screen fit, keyboard chrome/rest/notes collapse or complete compact journey; advanced rows retain full presentation. No native IME claim. W02 prior exact mounted unknown/correction/cold reopen passed. W01 prior exact Average mounted passed. W14 exact tuning adapter/engine passed; actual mounted tuning UI still open.

All six requested ff8158c workflows succeeded: 49096880119/job151025822208 full batch, 49096880281/job151025822425 focused 68/68, 49096880031 specialized recovery, 49096880038 rolling topology, 49096879973 physical audit, 49096879987 advanced topology. Direct exact M3E_GENERAL_PAIR_UNDO 7 true, M3E_ISSUED_PAIR_LOCAL_REMOVAL 6 true, M3E_TUNING_UNDO 7 true, M3E_SCREEN_TUNING_UNDO 10 true, W02_MOUNTED_OPTIONAL_EFFORT 8 true, M3E_AVERAGE_DRAFT_MOUNTED 8 true, M3E_EXPLICIT_PARTNER_MOUNTED 8 true, M3E_PAIR_CONVERSION_MOUNTED 8 true, M3E_LIVE_SUPERSET_EDIT nine fields incl rounds 4 and cold recovery. Separate M3E_PAIR_MODE_GEOMETRY and M3E_GENERAL_PAIR_UNDO_MOUNTED markers not located in returned logs, despite workflow success; do not claim independent exact verification. 49093936128/job151016485987 same obsolete superset selector failure independently confirmed. Exact archive 16669209747 SHA256 31142b0b77b7480bdcfa1071767f46415ccd91d1cb079c7a48c0137a60275006, CRC clean, 189 PNGs fully decoded, 181 unique. Inspected actual recommended-active-workout-320: top chrome and active form too tall, RIR choices partly below fold; monochrome fixture not palette signoff. No final screenshot supplied; newer compact implementation not yet accepted. No full journey certified. T02/B01 and unequal alternating remain pending. No production, frozen PR1334, personal data, theme or engine changes in this pass.

Latest ed483a7 exact feature 49098878624, focused 49098878661, 49098878594/49098878628/49098878678/49098878599/49098878610/49098878674/49098878657/49098878643/49098878612/49098878682 queued. Intermediate issued-pair feature 49098658379, CSS feature 49098625247, compact source feature 49098816279, compact CSS feature 49098837470 pending. Continue without cancellation.


### Continuation — unequal live alternating and compact rest (2026-12-13)

Runtime/test checkpoint `df99460a86963bea501437d7c7e9829d565d959a`. W10: 611bf28 adds compileLiveAlternatingSchedule, unchanged equal-count schema, separate unequal_live_v1 counts/rounds/tail member/rest estimate; cd1c93f permits compatible scheduled live pairs with exact issued working row counts and preserved catalog/permission/ordinary-row checks; bee380d preserves full ordinary actual rest for same-station tail. e2c1324 tests 4+2 and 2+4, exact order, refusal of out-of-order log, untouched issuance, Undo, tail rest and exact completed receipts/cold replay. 54eb4d6 reflects actual rounds and remaining sets in review. Scope is **live scheduled ordinary compatible isolation pairs only**; generated/saved planned pairs, Freestyle/saved routines, renewal and native acceptance are not extended. No plan allocation time credit added, no old equal schedule shape change. New M3E_UNEQUAL_LIVE_ALTERNATING not yet verified. Need mounted unequal and true cold persistence before acceptance.

W03/W04/W16/W17: inspected actual definitive LogCompact 01 reference in archive 1797152022-1eaf. 292b2cb/303d7a1 opt-in compact rest UI uses original guarded callbacks, puts +/-15 in reach and restart/pause/skip behind disclosure, collapses pinned notes with original contents; c91fa4a/c0363e3 adapt CSS under 700px height while preserving target/last control. df99460 adds mounted geometry/disclosure/timer immutability tests and captures at 360x640, 320x640, 844x390. Existing standard-height rest controls remain. Exact 8-set fit, keyboard and full compact notes behavior still unverified, not definitive visual acceptance. W02 prior actual unknown/null/correction accepted on ff8158c, compact direct log still pending. W14 rest Undo and actual tuning proposal/Undo remain open. T02/B01 remain open.

49098878661/job151032180965 direct logs 68/68 success (63+3+2), exact M3E_GENERAL_PAIR_UNDO 7 true, M3E_ISSUED_PAIR_LOCAL_REMOVAL 6 true, M3E_TUNING_UNDO 7 true, M3E_SCREEN_TUNING_UNDO 10 true. 49098878624/49098658379/49098625247/49098816279/49098837470 still active at final observation. No independently observed M3E_ISSUED_PAIR_MOUNTED_UNDO, M3E_COMPACT_SET_ROWS, M3E_PAIR_MODE_GEOMETRY or M3E_GENERAL_PAIR_UNDO_MOUNTED on those runs yet. No new exact screenshot artifact accepted; no finished screen PNG delivered. Latest df99460 runs 49099428528 feature, 49099428462 focused, 49099428459/49099428421/49099428419/49099428511/49099428427/49099428495/49099428457/49099428488/49099428411/49099428435 queued. Intermediate unequal focused 49099204386 queued; see handoff for all new run IDs. No cancellation. Production 1111, frozen PR1334, personal data, existing theme unchanged.


### Continuation — verified unequal engine, mounted pairing, compact overview and custom preparation (2026-12-13)

Runtime/test checkpoint `b18e6edf4e6675634eefba40d294f65ded2af083`. Independently read exact 49099204386/job151033192680: 69/69 focused tests (64+3+2), M3E_UNEQUAL_LIVE_ALTERNATING all 8 true (both directions, exact order, tail rest, unchanged issuance, Undo, order enforcement, cold replay, receipt dose). W10 live scheduled unequal engine acceptance established, not generated/planned/Freestyle/native. 533a68c found and corrected harness console whitelist that omitted geometry/general/issued Undo markers; exact deep-equality now required. e9d79b0/3d19eea adds independent actual 4+2 registered cable plan, Today review and issuance, scoped explicit pair consent, exact order/blocked row, actual tail rest, IndexedDB cold reopen and completion receipt dose/history. New M3E_UNEQUAL_PAIR_MOUNTED 9-field gate pending. No mounted marker promoted without actual output.

W03/W04: actually opened archive 1797152022-1eaf, read HANDOFF W03/W04, W10, T02/T03, B01; inspected dark LogCompact 01 (board rendered 360x906, HANDOFF target 360x640; spec requires eight 52dp rows, collapsed chrome). aef9abc/cf3c12a add short-height workout overview (two-line title, exercise/set progress, reversible Details disclosure of existing rail/tools/context/reference header) and collapse custom rest-time disclosure with compact Rest options. b18e6ed tests actual collapsed geometry and reversible tools/rail access at three short viewports, unchanged workspace and row draft. True eight-set fit and real keyboard behavior not yet verified. T02/T03 e4213a1/8a2eef9 add Custom time to existing duration selection, validated 10–150 minute integer bounds, real short-session review, retained custom duration and equipment inputs on cancel/review, no write until explicit start; M3E_CUSTOM_PREPARATION_TIME exact 6-field gate in b18e6ed pending. Remaining gym-wide chips/swaps, full before/after review and builder seven-step acceptance open. Tuning/rest Undo not advanced this pass.

49098625247/job151031357723 and 49098837470/job151032046568 succeeded, actual W02_MOUNTED_OPTIONAL_EFFORT, M3E_EXPLICIT_PARTNER_MOUNTED, M3E_PAIR_CONVERSION_MOUNTED, M3E_LIVE_SUPERSET_EDIT and standard-height six-choice geometry read. Stepper alignment still false 320/393, true 840. 49098658379 and 49098816279 externally cancelled (no cancellation initiated). 49098878624 active, 49099428528/49099428462 queued at observation. Artifact 16669984536 from 7f2c6d6 exact sha256 fa1f884155a256836142f11e2bf417be6957e6e44d2008c435fa5f344ef8a78a verified CRC, 189 PNG entries; inspected actual recommended-active-workout-320 (640x1704 pixel / 320x852 CSS); standard-height logger still over-tall; no new compact capture exists in that artifact. No qualified finished screen PNG delivered. New b18e6ed exact 49100840826 feature, 49100840851 focused, 49100840830/49100840876/49100840861/49100840845/49100840842/49100840839 queued. Resolve all without cancellation; previous handoff preserves intermediate IDs. Production 1111, frozen PR1334, personal data and palette authority unchanged.


### Continuation — seven-stage builder and real eight-set compact gate (2026-12-13)

Runtime/test checkpoint `98d74f9a1742132841baff046d19b159763438a8`. B01: fd05d11 migrates v1 draft steps 0/1/2/3/4 to 0/1/3/4/6, writes version 2 with exact choices and pending lift preserved, retains same scope and committed-plan reconciliation. 5c18764 implements seven stages (Direction, Schedule, Equipment, Priorities & preferences, Strength lifts, Training blocks, Review choices), contextual review edit links and exact existing normalization/review authority. 660d43d tests migration, incomplete values, all seven positions; b8bc81d adjusts navigation grid, 4d5811e/4229c0c update mounted browser journeys and six edit links, offline draft stage, separate equipment and block steps. 75c4260/98d74f9 group/search the 11 actual supported equipment categories with distinct bench/incline, no invented 40-item capability; selected choices remain in draft. Actual archive HANDOFF.md W03/W04, B01, T02/T03 and dark LogCompact 01 / BuilderPath 03 boards re-read/inspected. Seven-stage composition is a pragmatic rearrangement of existing owners, not yet exact design parity; gym radio, save-as-gym, expanded equipment taxonomy, per-lift priority controls, cycle and advanced definitive states remain open. No new engine acceptance for builder this pass.

W03/W04: 4464ee4/372e689 prioritize compact 52px rows, hide Level/supplemental actions only in closed Details view, reduce compact rest margins, hide secondary dock actions during focused numeric input at short heights (not actual OS keyboard detection). 24b0d65/8fc4bd0 add actual independent 8-set plan through reviewed registered equipment, actual first 4 logs/rest, styled root and viewport 360x640, exact all eight rows contained and non-overlapping, 51–54px row height tolerance and 48px targets, footer in flow, focus retained at 360x390, unchanged actuals on resize, eight real completed receipt sets. New M3E_DEFINITIVE_EIGHT_SET_FIT strict gate and capture names definitive-eight-set-resting-360x640 / definitive-eight-set-keyboard-height. **Not yet accepted**; the eight-row fit may fail and must be corrected rather than weakening assertions. Keyboard simulation is browser viewport reduction, not native IME. Full notes UX and tuning/rest Undo still open. No actual screenshots qualified for delivery.

Requested 49098878624 externally cancelled, no cancellation initiated; 49099428528 in progress, 49099428462 and 49100840826/49100840851/49100646970/49100574065/49100806899 queued at latest check. No new mounted markers verified. Exact 8fc4bd0 runs 49101671589 feature, 49101671544 focused, 49101671599/49101671526/49101671616/49101671537/49101671550/49101671591/49101671527/49101671571/49101671560/49101671579 queued. Exact 4229c0c runs 49101399067 feature, 49101399045 focused, 49101399078/49101399112/49101399130/49101399123/49101399075/49101399060/49101399083/49101399094/49101399044/49101399050 queued. 98d74f9 exact runs not yet enumerated. Preserve production 1111, frozen PR1334, original data, theme and designer authority. No release, deploy, merge or cancellation.


### Continuation — mounted evidence and compact/builder regression fixes (2026-12-13)

Runtime/test checkpoint `ed22bc1ac706cb27803f57dc14697042565b44d3`. Independently read exact b18e6ed 49100840826/job151038350839: M3E_COMPACT_SET_ROWS all three viewports (360x640/320x640/844x390), 49px chrome, 48px details, original tools reachable, retained draft and same actual log; M3E_COMPACT_REST_CONTROLS all three viewports, common and advanced reachability/read-only; M3E_ISSUED_PAIR_MOUNTED_UNDO 10/10, M3E_GENERAL_PAIR_UNDO_MOUNTED 10/10, M3E_PAIR_MODE_GEOMETRY exact 2 choices/no default/48px/contained, M3E_UNEQUAL_PAIR_MOUNTED 9/9 including real 4+2 order, ordinary tail rest, active and completed IndexedDB cold replay and receipt dose/history; M3E_CUSTOM_PREPARATION_TIME 6/6. 49100574065/job151037493039 and 49100806899/job151038246266 independently repeat mounted unequal/issued/general/mode; 49099428528/job151033910440 exact compact rows/rest passed. 49100840851/job151038350262 and 49101671544/job151040975780 exact 69/69 (64+3+2), unequal live engine 8/8. W10 actual scheduled live ordinary compatible unequal accepted on b18e6ed scope; no claim of generated/planned/Freestyle/renewal/native parity. T02 custom time accepted in that exact mounted scope. W03 compact rows/rest/chrome accepted in small two-row fixture, not eight-row final design. 49100646970 externally cancelled; 49098878624 previously externally cancelled; no intentional cancellation.

8fc4bd0 49101671589/job151040976183 and 98d74f9 49101742995/job151041211320 failed identically at legacy-browser-staging-pilot line 2730 dockControls, before eight-set or seven-stage final gate. New 012f9bb scopes numeric keyboard dock collapse to <=480px width and <=450px height, preserving landscape/tablet navigation on focus. 00c37d0 keeps strict visible controls 48px and direct primary dock controls present, permits only intentionally hidden Level inside closed short-height Details (not all hidden controls). fbc17f3 adds actual focused keyboard-height dock collapse and return to 48px controls to strict eight-set journey. 65274cf removes destination chrome decorative padding and reduces footer padding without shrinking targets. Actual b18e6ed artifact 16671923385 SHA256 a09249263e4f511173974d2ed3456860104ea0ea2be91533a97432c3916a03e7, CRC clean, 193 decoded PNGs, 183 unique; 360x640 pending and rest captures independently inspected, header used ~72px, two actual rows readable, oversized chrome and nonessential actions still present on older head. No finished PNG claim; new eight-set geometry and current palette pending.

Freestyle 49101671579/job151040975974 and 49105005621/job151051499713 failed at stale starter review stage 4, which is now Strength lifts rather than final review. f543600/ed22bc1 move all 13 actual final-review paths to stage 6, leaving exact engine review and existing assertions unchanged. Existing seven-stage real builder, migration, grouped equipment still awaiting mounted acceptance; no unsupported feature added. No new actual notes, tuning/rest Undo or full Today gym/substitution acceptance. Native keyboard unverified. All 83/60/11 remain tracked, no full journey or visual signoff promoted. Production 1111, frozen PR1334, personal data, existing theme unchanged. No merge, APK, release, force push or cancellation.


### Continuation — seven-stage acceptance and compact notes / reviewed rest Undo (2026-12-13)

Runtime/test checkpoint `6398a5354952820164011de0ad5b3b33da8ea1bf`; focused CI marker checkpoint `8beed64e680395606395073559d9e25d516813d7`. B01 exact 4229c0c 49101399067/job151040104161 successful: independently read M3E_BUILDER_STAGE_GEOMETRY (320/393/840/1280, seven controls, six direct edit links, 48px targets, eleven equipment options on that head), M3E_BUILDER_MODE_CHOICES, M3E_BUILDER_GROUP_CONTRACT, M3E_PRISTINE_DESIGN_ACCEPTANCE (four palettes, builder correction, offline draft, immutable), M3E_BUILDER_STRICT_SCHEDULE exact six dates and calendar export; mounted unequal pair and custom preparation markers repeated. Prior session inspected actual 4229c0c builder images from artifact 16672632267; equipment and review were work in progress, no finished visual certification. Latest grouped/searchable equipment and eight-set fit not yet accepted.

W17: 883bcb4 adds compact notes dialog on existing note owner, keeps active logger mounted, selected exercise default, workout scope available. cf6365e mounts draft dismissal/read-only retained set draft; 92547cb mounts real pinned save and exact active rows/timer/history scope and return. Actual M3E_COMPACT_NOTES_DISMISS/SAVE pending. W14/W16: dd04575 adds latest-event replay-bound undo_rest_advice (explicit source, exact prior rows, original absolute deadline, no elapsed time returned, no new structured timer authority); 1d0ef69 binds existing screen owner to rest/live advice; cbb5356 exposes appropriate Undo text; b423424 tests exact deadline after expiry, explicit/wrong-source refusal, duplicate and completed row refusal, replay; 6398a53 tests actual transaction through reopened screen adapter, re-acceptance, no plan/history mutation. 8beed64 requires M3E_REST_ADVICE_UNDO and M3E_SCREEN_REST_UNDO markers. These are newly committed, not yet accepted; actual mounted click journey remains open. Manual rest adjustment Undo is distinct and not added. No native IME claim.

49105209892/job151052137205 failed after complete Hybrid terminal capture, at stale PHUL final review strength section selector (old 3, new 4); 99707c6 corrects selector without changing exact required-anchor assertion. 49105190840 earlier failed stale second final-review path already corrected at ed22bc1. All eight requested remaining feature runs still active at last observation (49105614259/49105591854/49105550119/49105209817/49105149484/49105035313/49105005613/49105190707). New focused CI 49106139680 queued, exact feature 49106128143 and focused 49106128086 queued; all intermediate workflows recorded in handoff. No cancellation. Full 83/60/11 tracked; no full journey or new finished screen promoted. Still open strict actual eight-set 360x640, keyboard and notes acceptance, mounted tuning/rest Undo, Today gym/substitutions and definitive strength/cycle/advanced builder states. Production 1111, frozen PR1334, personal data and theme unchanged; no deploy, merge, APK or force push.


### Continuation — focused compact logger and actual reviewed rest acceptance (2026-12-13)

Exact focused 8beed64 49106139680/job151055067252 passed 64 domain + 3 transaction + 2 plan tests, zero failures. Independently read M3E_REST_ADVICE_UNDO all nine true (exact previous rows/deadline, elapsed preserved, explicit/wrong source/duplicate/logged refusal, issuance, cold replay), M3E_SCREEN_REST_UNDO all ten true (explicit, wrong source, new adapter, one commit, exact rows/deadline, issuance, history, replay, stale refusal) and existing target Undo markers. 49106128086/job151055031855 repeated 69/69 and exact markers. W14/W16 accepted in engine and screen adapter scope; mounted and manual adjustment Undo not claimed.

W17: cf6365e 49105591854/job151053346726 M3E_COMPACT_NOTES_DISMISS all six true, actual 360px selected exercise, mounted logger, retained unsaved draft and immutable workspace. M3E_COMPACT_SET_ROWS and M3E_COMPACT_REST_CONTROLS repeated 360x640/320x640/844x390. Downloaded artifact 16673471682, SHA256 92fe722be51140200358e0a4715e0ee0657ad4ec0b18764aa0d955575fed404a verified, CRC clean, actual notes and rest PNG decoded/inspected. Notes had duplicate heading, excessive nested padding and oversized pin checkbox, translucency; rest still not final design. 2745783 simplifies actual compact notes hierarchy and pin row; 6fa08ad scoped opaque surface, consistent tokens, full-width save, 48px label target/20px visual checkbox. Latest settled visual evidence pending, no finished PNG approval.

W03: 49105591854/49105550119/49105209817/49105149484/49105035313/49105190707 failed at eight-set start before geometry; earlier diagnostic dumped style text, so actual refusal not established. 49105005613 externally cancelled; no intentional cancellation. 9d90fb8 gives eight-set fixture distinct stable slot and bounded actual start-review result; history scope isolation is a hypothesis, not verified resolution. 01b1b75 shares exact fixture with fresh isolated IndexedDB wrapper and previous full batch. 619a34a adds focused Chromium harness; a2f731a adds .github/workflows/m3e-definitive-compact-logger.yml. 6bb6237 turns on explicit fixture coaching, actual reported hard misses, mounts both Keep/Use/Undo with immutable prior rows/timer/history checks. f908beb requires exact M3E_COMPACT_NOTES_SAVE and M3E_MOUNTED_TUNING_REST_UNDO and unchanged strict 360x640/8/51-54px geometry in focused and full lanes. New lane queued; no latest geometry, pinned save, native IME or mounted tuning pass claimed.

T02: cbd3032 introduces actual session-wide registered gym choice from exact per-exercise binding availability. Eligible gym must support every exercise; partial gym choices disabled with count, existing same-gym assignment retained, changed gym resets equipment/attachment to reviewed defaults and requires weight review. 6fa08ad styles selector. No new substitution, plan or gym registry write, or unreviewed load transfer. Mounted gym switch and unavailable/substitution journey remain open. B01 prior acceptance retained; latest strength/cycle/advanced and equipment states pending. Latest checkpoint f908beb28240ea3dd3cf00753f092c060d1a8289. All 83/60/11 still tracked; no full new journey or finished-screen promotion. Production 1111, frozen PR1334, personal data, theme and original logger preserved; no deploy, merge, force push or workflow cancellation.


### Continuation — actual eight-set acceptance and strengthened visible keyboard gate (2026-12-13)

Exact focused a2f731a 49107445188/job151059202336 **success**. Independently read M3E_DEFINITIVE_EIGHT_SET_FIT: actual 360x640, eight rows all exactly 52px, contained, nonoverlap, touch, actual rest, footer in flow, keyboard-height focus retained, read-only geometry, eight completed receipts. M3E_COMPACT_NOTES_SAVE all seven true (actual, pinned, exact scope, active/timer/history unchanged, returned). M3E_FOCUSED_COMPACT_LOGGER actual/coldReplay/legacyUnchanged all true. W03 collapsed fit and W17 pinned save now accepted in this exact scoped browser fixture. Downloaded artifact 16673960749, SHA256 e6035435fa71ee265b3d859bfaa3a587f4dce7109393ca9ecc5c78b2702eab04 matched, CRC clean, three PNGs decoded and inspected. Resting 720x1280 capture confirms eight visible rows and timer/dock. Sent actual resting PNG as verified milestone, not final visual certification. Keyboard-height 720x780 capture exposes off-screen focused input; old test establishes focus, NOT visibility. Notes saved capture pre-dates notes polish (oversized pin control/duplicate hierarchy); not final. 57a903f adds actual resize/visualViewport/focusin reveal handler without changing inputs or data; d31d953 requires automatic reveal above dock (no test scroll). Native IME remains open. W21 not complete.

49107509104/job151059412576 exact cbd3032 failure now reports LOAD_REVIEW_REQUIRED / CALIBRATION_REQUIRED on upper:compact-eight-curl. 89f3eaf waits for exact settled gym_binding_ready input, uses native setter/input event, checks FormData 40 lb, then reviews; correction pending. 49105614259 and 49106128143 failed earlier eight-set start, but notes dismissal and custom preparation markers repeated. 49105981188 still in progress at observation. Earlier accepted a2f731a fixture does not include latest mounted tuning or gym controls; do not promote latest head.

T02: d31d953 creates two real registered gyms in focused isolated IndexedDB fixture, changes actual gym twice, checks changed calibration clears, selected custom duration survives, unchanged workspace; b801339 requires exact M3E_PREPARATION_GYM_SWITCH marker. Full batch shares fixture but need not contain second gym. Pending actual acceptance; partial gym substitution remains open. B04: 1278e15 implements draft-only earlier/later block reordering and total duration, preserving objects and refusing when automatic rotation/single program or authored percentage stage sequence would be changed; b5c1ac6 styles 48px controls; b801339 mounted reorder/review/reverse/read-only test, not yet accepted. B02/B03/B05 advanced complete design remains open. W14 mounted Keep/Use/Undo from 6bb6237/f908beb pending. Latest implementation/test b801339ef302d69f6d42e301d8500af793081772. All 83/60/11 still tracked; do not imply whole app complete. No production 1111, frozen PR1334, theme or personal data change; no deploy, merge, force push or deliberate cancellation.


## Prototype visual parity and exact evidence — 2026-12-13

User explicitly requires the rewrite to look like the definitive prototype, then real side-by-side screenshots. Reference version 1797152022-1eaf is authoritative; no substitute mockups or older boards. The full private archive was not retrievable in this session (library and historical search did not return it); do not claim independent visual approval without exact reference files. Compare identical screen/state, theme, logical viewport and comparable training data, including logger compact/rest/active/keyboard/notes/tuning/pairs, Today preparation, seven-stage Builder, Program, Coach, Progress, Library, Gym and Settings; capture latest actual mounted UI, wait for transitions, preserve full unaltered image and review differences. Check typography, spacing, visual hierarchy, control roles, navigation, accessible targets and functional task parity. User sees paired images only when ready; distinguish in-progress from approved screens.

Exact 57a903f 49108274626/job151061861872 passed; independently read M3E_COMPACT_NOTES_SAVE seven fields, M3E_MOUNTED_TUNING_REST_UNDO seven fields (actual, Keep read-only, rest, target, exact rows/deadline/history), M3E_DEFINITIVE_EIGHT_SET_FIT eight 52px rows 360x640 all geometry/receipt checks, M3E_FOCUSED_COMPACT_LOGGER cold replay and legacy unchanged. This head predates strict automatic keyboard visibility and gym switch test, so no native IME or final visual acceptance. Exact 89f3eaf 49108243554/job151061767089 failed exact saved pinned note; f908beb 49107736784/job151060145961 failed LOAD_REVIEW_REQUIRED/CALIBRATION_REQUIRED on upper:compact-eight-curl. Later success does not change earlier failures. 99707c6 49105981188 completed success by status. At observation 49108313814, 49108479127, 49108479115 queued; 49107736798 active. No intentional cancellation.

cac5560 strengthens real compact pinned-note fixture: wait for mounted exact note text and checked pin, check actual FormData, submit the settled form; no engine or training data change. Not yet tested. 32ef3ac adds local compare-definitive-screens.mjs: provenance-bound exact-head matched PNG pairs, required reference version/archive hash, per-image digest, matching logical viewport with explicit DPR, artifact/run IDs, distinct images and unaltered side-by-side display. It deliberately reports pending human visual review, not automatic approval. No private reference assets committed. Generator not executed against real screenshots this session. CLI expects manifest with prototypeVersion, prototypeArchiveSha256, implementationSha, pairs [{screen,state,palette,viewport:{width,height},prototype:{path,dpr,sha256,board},rewrite:{path,dpr,sha256,commit,workflowRun,artifactId}}]; output a new local HTML report. Validate against actual artifact and reference archive before use. No comparison report or finished PNG supplied because matching reference files and latest accepted capture not available.

Next resolve strict keyboard visibility, registered gym switching, substitutions, builder strength/cycle/advanced and latest exact workflows, then independently inspect prototype matched current screenshots. Continue all 83/60/11 without weakening actual acceptance. Production 1111 and frozen PR1334, personal data, existing theme, original logger efficiency unchanged. No release, deploy, APK, merge, force push or cancellation.


## Definitive strength draft editing and exact keyboard/gym evidence — 2026-12-13

Exact d31d953 49108313814/job151061977938 completed success, independently read actual 360x640 eight 52px rows, all containment/rest/touch/receipt checks, pinned save seven fields, mounted rest/target Keep/Use/Undo seven fields, cold replay and legacy unchanged. This exact head contains strict automatic focus visibility above the rest dock at reduced keyboard height without test scrolling; accepted simulated browser geometry, not actual Android IME. Exact b801339 49108479127/job151062516107 emitted all five M3E_PREPARATION_GYM_SWITCH fields true (actual, exact binding, calibration cleared, duration retained, read-only), then failed exact saved pinned note. Do not relabel overall failure. 49107560247/job151059573897 passed mounted tuning/notes/eight-set/cold replay; 49107692820/job151060002050 success and exact eight-set fit. 49107692830/job151060001928 and 49107672883/job151059936103 failed older LOAD_REVIEW_REQUIRED/CALIBRATION_REQUIRED. 49110811267 and 49110811249 queued, 49108479115 and 49107736798 active at observation. No cancellation or reruns initiated; preserve all exact evidence.

faa1d409 improves actual Builder strength draft UI: exact distinct lift/exposure counts, explicit optional incline/third exposure and no required deadlift, clearer actual exercise names, existing standard (non-percentage) exposure edit disclosure for sets and primary/secondary role without deleting/readding the exposure. Percentage protocol dose/role remains protected. Existing normalization and consent still authoritative; no generated program changes or new engine behavior. Also shows exact unavailable exercise names per partially covered registered gym in expandable Today preparation coverage explanation, without pretending a substitution is implemented or enabling incomplete-gym starts. Completely absent gym options are not enumerated by existing bindings. 2b451d5 adds mounted strength draft edit/review/reverse/read-only check and capture before existing impossible-workload gate, preserves exact original 8-set test. Transformed view syntax parse passed; new mounted test not executed locally. No visual acceptance claimed.

Definitive archive retrieval retried across conversation and library using version and filename, only earlier 1797130210-9853 handoff returned. Cannot compare actual reference with latest render. Keep comparison generator and exact prototype authority; obtain original definitive archive from user-controlled source, do not reuse stale artboards. No new finished PNG or comparison in this pass. Next resolve newest pinned-note test and full batch/cycle/strength acceptance, genuine scoped Today exercise substitutions with explicit review and protected plan/history, complete advanced builder, exact 83/60/11 coverage and visual comparison. No production 1111, frozen PR1334, theme or personal data modifications; no release/deploy/APK/merge/force push/cancellation. Latest implementation/test checkpoint 2b451d5e37e38a30c7667cad5118aa3a9e770ee8.


## Today-origin reviewed replacement — 2026-12-13

49107736798/job151060146183 completed failure: exact saved pinned note, matching known intermittent failure. No weakening of pinned or exact scope assertion. Existing settled note draft fix cac5560 still awaiting 49110811267 and 49110811249, both queued at observation; 49108479115 active. 2b451d5 exact feature 49111224274 and compact 49111224159 queued, shortened bodyweight 49111224190 successful by status; other exact runs 49111224230/49111224303/49111224304/49111224235/49111224262/49111224311/49111224172/49111224178/49111224175/49111224129 queued at initial observation. No intentional cancellation. Prior keyboard-height and mounted tuning acceptance unchanged; no new native IME proof.

c97a126 adds real Today preparation entry to existing exercise alternatives owner for eligible hypertrophy roles, using actual next week/day/slot and registered gym. The existing controller ranks candidates, reviews exact eligible unissued block, commits only fingerprint-bound consent and allows existing plan Undo. Explicit scope before approval: this is a saved-plan replacement, NOT a one-workout substitution. Return to Today after cancel/apply; review workout equipment and loads again. 452c5bd moves entry into concise disclosure, warns that opening resets setup before navigation, no automatic issuance or substitution, invalidates prior review. No change to engine, history or production; temporary session-only substitution remains open, including missing-gym/partial equipment specialized contract. 88385b2/fcb6a11 adapt real mounted explicit cable block swap journey to Today-origin disclosure/cancel/reopen/search/review/cancel/review/commit/Undo; preserves exact audit dose, other rows and history assertions, adds M3E_TODAY_REVIEWED_BLOCK_SWAP marker. Both modified modules passed transformed-source syntax parse, not actual browser execution. Exact fcb6a11 49111482252 feature, 49111482210 compact, 49111482251 specialized recovery, 49111482285 high volume, 49111482212 renewed, 49111482200 audit, 49111482197 focused queued. Next verify new route and existing strength edit/cycle reorder; if test fails inspect actual reason, no bypass.

Definitive archive search across conversation and library by exact filename and version again returns only earlier handoff and unrelated files. No actual matching reference available, no finished comparison or screenshot supplied. Require original 1797152022-1eaf archive and independently inspected latest actual PNGs for visual signoff. All 83/60/11 remain open for complete parity; no inflated progress. Keep production 1111, frozen PR1334, personal data, theme, original logger efficiency and all acceptance protected. No deploy/APK/merge/force push/cancellation. Latest implementation/test checkpoint fcb6a11de482df75f75d6ea8a687bca0e0b4ae9f.


## Definitive archive recovered; actual compact visual review and builder policy refinement — 2026-12-13

Recovered exact private reference through Library metadata listing (not semantic search): /Pursuit Iron definitive design handoff (1).zip, file_000000003c68822f9c1b035e0e437741, 132624965 bytes. Materialized and verified SHA256 0472b4c5641073328c1d38815ba183fc067a8846f4ef54963ee3036b02c2f31c, ZIP CRC clean, 1084 entries. Read HANDOFF section 14; inspected dark LogCompact resting/notes/hit-targets, StrengthPriorities third exposure, BuilderPolicies constraints. Do not commit private ZIP/screens. Use Library files.list then materialize if needed; not search-index dependent.

Exact cac5560 49110811267/job151069891857 SUCCESS; independently read all five gym switch, seven pinned note, seven mounted tuning/rest Undo, strict 360x640 eight 52px rows/keyboard/receipt geometry, cold replay and legacy unchanged. Artifact 16675565785 downloaded, SHA256 3a052d8b1459b2c972593b8bf4c8d8345e9f40d2cc2fd10a247610de6f8a7073 matches published digest, CRC clean, six PNGs. Inspected actual resting and saved notes. Rest capture has gray test palette, rectangular controls, weak completed/current differentiation; prototype has tonal states, rounded controls, compact primary action. Prototype LogCompact resting PNG is 360x906 despite specification 360x640; actual screenshot 720x1280 at DPR2 (360x640). Prototype uses different exercise/palette and includes nonproduct STATE chips. Sent clearly labeled IN-PROGRESS side-by-side diagnostic, not exact matched parity or finished screen. No use of strict comparison generator for mismatched logical dimensions; do not crop or stretch to fake match. Need matched reference rendering at same viewport, actual palette and comparable state. Notes reference shows inline pinned setup whereas actual saved-note dialog is separate; not equivalent visual states. Native IME remains unverified.

4593c39 updates actual compact CSS with semantic completed-row tint, active inset outline, rounded action shapes and rest surface using existing palette tokens, retaining flat rows and strict geometry. New screenshots/acceptance pending. 3aad3b0 separates settled text entry from checkbox click in actual notes fixture: 49111224159/job151071201703 failure exact pinned note draft ready (after successful gym switch), earlier cac5560 passed. This is a fixture sequencing hypothesis, not proven runtime reliability fix. No lowered assertion or simulated saved note. a17ed2fb/51b4d2c/ba98bf6 implement actual advanced builder policy permission/coaching groups, connected rows, accessible separate descriptions, retained exact control names, actual supersets/pair constraint and explicit consent semantics. No invented unsupported settings, no normalization changes. Strength reference prioritization/frequency quick controls and advanced builder full parity remain open.

49108479115/job151062516519 failed TypeError els.map is not a function after actual pinned notes and eight-set markers. a64fd5b corrects three mounted cycle queries from $eval (single element) to $$eval (collection), 5561a98 corrects waitForFunction argument positions; preserves exact order/duration/retention/touch/reversibility assertions. No browser pass yet. Latest observed 49111482252/49111482210 queued, 49111224274/49110811249 active, 49110811267 success, 49111224159 and 49108479115 failed as above. Exact 3aad3b0 49112387242 compact/49112387270 feature/49112387299 focused/49112387224/49112387244/49112387237 queued, 49112387225 active. ba98bf6 exact 49112503029 compact, 49112503002 feature, 49112502998 alternating queued. Enumerate latest 5561a98 and all intermediate heads. No cancellations initiated.

Temporary single-workout substitution not implemented: scheduled issuance currently validates exact source session equipment, interruption and replay provenance, completion/receipts depend on issued source slots. Do not disguise the existing block replacement as session-only. Need separate scope-aware engine review/commit with exact registered alternative, audit, explicit consent, separate original omitted/actual replacement identity and future progression isolation, replay and history correction, plus actual mounted review. Keep current block replacement flow and existing tests. All 83/60/11 remain tracked, no complete visual or journey signoff. Production 1111, frozen PR1334, personal data, existing theme and original logger efficiency unchanged. No release/deploy/APK/merge/force push/cancellation. Latest implementation/test 5561a9879ac1cac451b0745491cee16f89116cb2. No local browser tests; actual remote evidence only.


## Definitive inline pinned setup and actual main-lift overview — 2026-12-13

Rematerialized exact private definitive archive via Library listing, same SHA256 0472b4c5641073328c1d38815ba183fc067a8846f4ef54963ee3036b02c2f31c, 1084 entries. Independently inspected actual LogCompact 03 Notes expanded and StrengthPriorities 01 Lifts/02 Third exposure. Keep private archive outside repository. Reference main-lift cards show importance/frequency and pressing variation; current engine supports explicit day, role, sets and catalog variants, not all prototype switches. No invented mappings for unavailable close-grip or barbell incline; exact available variants flat barbell/paused bench/incline Smith/incline dumbbell.

49111482210/job151072037449 exact fcb6a11 succeeded, all five gym switch, seven pinned notes, seven mounted tuning/rest undo, strict 360x640 eight 52px rows keyboard/receipt, cold replay/legacy unchanged. 49112387242/job151074938645 exact 3aad3b0 succeeded with same actual markers, independently read logs, proving corrected note sequencing and tonal CSS on that head, not every latest UI. Artifact 16675813172 downloaded and CRC clean, actual resting screenshot independently inspected: improved completed tonal rows, active outline and rounded buttons; grayscale fixture remains visually different from Ember reference and header/rest controls remain heavy. Sent actual 3aad3b0 resting capture, not claimed newest or matched final visual. Existing strict comparison generator cannot accept reference 360x906 versus actual 360x640; obtain matching rendered board and comparable palette/state, no false matching. 49110811249/job151069892307 failed exact pinned note draft ready (older fixture), 49111224274/job151071202213 and 49111482252/job151072037766 failed lift exposure recorded because fixture expected title-case ID text instead of actual catalog names. Corrected exact identity assertion, no weakening. Today block swap acceptance not reached by those failures.

a6ee93f/0de619a/a2af86d implement actual compact inline setup and pinned notes: exact selected exercise from active slot, controller-provided pinned notes and saved setup fields; compact-only pin action in existing overview, independent expandable bounded tonal surface, edit opens real scoped notes editor, no writes on open/collapse; not a duplicate editor or guessed note. ff475f0 adds active-row reveal above dock and outside click collapse (not pointerdown so Log clicks aren't disrupted). f87428c and 045afe5 add actual persisted note text/read-only/current row/outside collapse marker M3E_COMPACT_INLINE_SETUP and actual mounted screenshot capture; stable lift identity assertion. 3504c40/a444e19 add prototype-informed bench/squat/deadlift/overhead group summaries with exact authored frequency and shortcut into existing explicit exposure editor; standard bench variant edit retains day/dose/role, excludes duplicate/excluded variants, percentage prescriptions protected. 045afe5 mounted variant change/reversal test M3E_BUILDER_PRESS_VARIATION. Transformed source syntax checks passed for main changes; no local browser execution. Latest exact 045afe5 queued compact 49113799901, feature 49113799914, focused 49113799915, gallery 49113799916, renewal 49113799900, recovery 49113799898, high-volume 49113799897. At latest observation 49112503029/49112503002 queued, 49112387270 active, 49112387242/49111482210 success, 49111482252/49111224274/49110811249 failures above. No cancellation initiated. Continue latest exact and intermediate verification.

Remaining: actual matched prototype comparisons and complete visual fidelity, native keyboard, strength importance/quick frequency controls with real engine semantics (not simulated), full advanced builder, session-only replacement scope (not implemented; requires audit, issuance, exact receipt identity, replay and progression isolation), Today block acceptance, all 83/60/11. Preserve production 1111, frozen PR1334, personal data, theme, original logger efficiency; no release/deploy/APK/merge/force push/cancellation. Latest implementation/test checkpoint 045afe566f86473cd31421f127bf9b3e7a16566a.


## User-directed full original engine parity corrections — 2026-12-13

User rejects mandatory pre-workout weights and reduction of the original split catalog. These are release-blocking engine/UX regressions, not reasons to simplify the definitive design. Scoped 100% prior milestone did not certify original feature parity. No prior accepted evidence is discarded, but no full engine parity claim is authorized.

**Original catalog audit:** main `modules/next-engine/topology.js` exports SUPPORTED_SPLIT_FAMILIES (26 including custom), with `candidateStructures` and `splitSupportsTrainingDays` as frequency authority. `modules/next-engine/method-policy.js` differentiates native structures and Pursuit interpretations. Before this pass rewrite `browser-builder-choices.mjs` and `automatic-intent.mjs` permit six families. Preserve all existing newer frequencies while restoring all 25 original named families plus Custom, with real engine behavior rather than labels or remapping to unrelated topology.

| Family | Original supported days (2–6 range) | Rewrite state |
| --- | --- | --- |
| full_body | 2,3,4,5,6 | Two-day eligibility restored in this pass; actual construction pending |
| upper_lower | 2,4,6 | Existing 2–6 |
| ppl | 3,5,6 | Existing 3–6 |
| ulppl | 5 | Existing |
| pplul | 5 | Existing |
| arnold | 6 | Existing |
| custom | 3,4,5,6 | Not offered by automatic builder; restore authored/compatible topology |
| hybrid | 5 | Missing builder family |
| phat | 5 | Missing builder family |
| bro | 5,6 | Missing builder family |
| glute_focus | 3,4,5 | Missing builder family |
| torso_limbs | 4,5 | Missing builder family |
| ppla | 4,5 | Missing builder family |
| ula | 5 | Missing builder family |
| full_body_patterns | 2,3,4,5,6 | Missing builder family |
| phul | 4 | Missing builder family |
| five_three_one | 4 | Missing topology; existing partial protocol support is not parity |
| academy_prep | 3,4 | Missing builder family |
| gzclp | 4 | Missing topology; existing partial protocol support is not parity |
| rippler | 4 | Missing topology; existing partial protocol support is not parity |
| jt | 4 | Missing topology; existing partial protocol support is not parity |
| sbd_power | 3,4 | Missing builder family |
| five31_beginner | 3 | Missing topology; existing partial protocol support is not parity |
| strength_fb | 3 | Missing builder family |
| texas | 3 | Missing topology; existing partial protocol support is not parity |
| upper_lower_alt | 3 | Missing builder family |

First scoped implementation: 154a721 admits exactly two-day Full Body automatic input, retaining split match and reference/audit gates; df67ea6 exposes the same builder frequency; 38de2d3 adds original source frequency assertion, actual strict draft roundtrip, exact normalized day intent/calendar, real automatic intent compilation and invalid two-day PPL refusal. No local execution (git DNS blocked); exact CI and end-to-end construction/issuance/renewal still required. Do not mark B06 complete. Derive further topology parity from original source including exact day sequences, priority/volume, split-specific strength exposures, pattern rotation, alternating structure semantics (do not introduce rotating weeks into the user's stable weekly splits), protocols and custom authored day identities. Verify generated week quality, allocation/time/equipment/anchors/phase constraints, manual/custom creation, Auto Coach/Endless/Optimize/Refresh, migrated preferences, schedule/draft recovery, replay and actual mounted builder at every supported frequency; no silent fallback. No legacy generator runtime fallback.

**No mandatory first-use loads:** confirmed `double-progression.mjs` returns CALIBRATION_REQUIRED on absent first baseline and scheduled setup in `browser-training-view.mjs` requires deferred inventory or explicit starting load; previous exact compact tests worked around this with entered 40 lb rather than resolving product regression. Design and implement explicit unknown/unprescribed external-load state, not fake 0 or invented calibration. Ordinary new exercise can issue sets with reps/RIR and null target load, user supplies actual working weight at the logger, optional warmups/recommendations, first verified compatible receipt establishes baseline. For genuinely load-dependent percentage/top-set programs permit first-session calibration during logging before computing dependent targets; no fabricated percentage basis. Preserve history-derived load continuity and actual registered machine/unit identity, bodyweight semantics, equipment safety, skip/undo/partial completion, mixed positions, persistence/replay/cold reopen, PR/e1RM and receipt invariants. No forced onboarding or pre-workout calibration. Audit scheduled, shortened, Freestyle, manual routines, migrated plans, session-only swaps and Coach.

**Gym:** use saved/default gym automatically; allow minimal default equipment context and ordinary unconfigured equipment without forced registration or stock entry. No guessed stock, cross-gym transfer, fake receipt or silent substitution. Ask for equipment details contextually only when required for actual calculation/identity; validate registered stock when configured, permit valid manual actual load where not configured. User's no-load instruction applies even to new gyms/exercises; ensure session-only substitution and cold replay preserve scope.

**Custom duration:** preserve existing 10–150 minute custom path and exact prior T02 6/6 mounted evidence; validate all intended current paths, do not regress to 20/30/45 only. **Draft schedule:** designer reports local failure. Current source contains explicit strict creation roundtrip and schedule-offset preservation test. Reproduce exact command, head and failure before changing behavior; preserve strict calendar and incomplete draft semantics; do not weaken assertions. New two-day test is separate, not a claim that reported failure was reproduced or fixed.

Full original-to-rewrite feature parity audit is a release gate in addition to all 83 requirements/60 suggestions/11 journeys and matched definitive prototype comparison. Production 1111, frozen PR1334, original logger efficiency, personal data, theme preserved; no deployment, merge, APK, force push or intentional cancellation. Prioritize no-load issuance and catalog restoration together with outstanding definitive work. 


## Original parity continuation and prototype transfer — 2026-12-13

Exact 38de2d3 49116615856/job151088233686 passed 69 focused tests (64+3+2), zero failures. 49116615859/job151088233896 failed later in mounted builder; logs show new two-day Full Body intent and strict draft roundtrip tests passed. 49116616075/job151088234501 failed two obsolete assertions expecting two-day Full Body refusal. 8c19550 replaces those with positive exact Full Body intent and preserves negative PPL/one-day/reversed-topology checks. d4b8884 corrects reproduced designer issue at browser-workspace-pilot.mjs:319: obsolete literal d2 · Incline Db Press after actual catalog naming change. Now verifies exact four lift identities and retains all other split/count/block/pending lift, date and immutable workspace assertions. New browser pass required.

28f1501 creates shared immutable topology authority; 4f02786 connects actual automatic intent and muscle eligibility; 0694c61 connects builder normalization/draft. Six additional families: Hybrid (5), Bro (5,6), Glute Focus (3,4,5), Torso/Limbs (4,5), PPLA (4,5), ULA (5), total 12 source-level selectable families. 21ad9a5 tests 11 frequency cases against original compatibility, exact days, draft roundtrip, real catalog intent, nonempty visits and wrong-topology refusal. Full plan construction, dose/time quality, issuance and lifecycle verification pending. No legacy runtime fallback. Remaining 13 standard families: PHAT, PHUL, Full Body Patterns, 5/3/1, Academy Prep, GZCLP, Rippler, J&T, SBD Power, 5/3/1 Beginner, Strength Full Body, Texas, Upper/Lower Alternate; plus Custom. Preserve original distinct method semantics and stable weekly schedule.

Implementation head 21ad9a5c45ec52e3a90a153400bd6e96bd44ae03. Exact 8c19550 49117554200 focused passed by status; 49117554187 physical and 49117554203 feature running. Exact 21ad9a5 49117633732 focused passed by status; 49117633794 feature and 49117633753 physical running at observation. Focused workflow does not execute the new builder test; inspect feature log. No local tests or cancellation.

Mandatory first-use load/default gym corrections remain unimplemented. scheduled-workout.mjs around 783–790 requires resolved inventory and identities, 992–996 calls progression, 1113–1115 refuses unresolved targets, around 1140 rejects targets outside stock. session-runtime.mjs around 29 and 225 validates issued targets as numeric actuals. Freestyle also requires numeric stock. Use a versioned unknown-target state, not 0 or fake inventory; separate target/actual validation, log actual weight during workout, establish first verified baseline, preserve strict replay/receipt/equipment identities. No guessed calibration. See PROTOTYPE-PROGRAMMER-HANDOFF.md for remaining contracts. Production 1111, frozen PR1334, personal data, theme, original logger unchanged; no release or full parity signoff.


## First-exposure no-load engine slice, default registered gym and duration adapter — 2026-12-13

Actual source/test checkpoint bfc6e9cd7b70ab156555d09110fe1f1aa0725d41. 95085f0 adds versioned first-exposure-load-v1 runtime target validation (null weight, prescribed reps/RIR, exact known stock, positive numeric performed actual). ce81850 issues this state only after ordinary CALIBRATION_REQUIRED with no explicit calibration, no compatible history, no special/loading/ownership/recovery/paired/short-session conflict. No invented 0 or load history. 75d096f binds actual stock to the original identity and refuses ordinary pending target editing and unsupported equipment switch. Completion, active edit and finished correction use exact stock; existing numeric actual and receipt schema unchanged. 0b129d8 renders target weight unset and blank logger input, plain-language explanation, target rep fill. No mounted no-load acceptance yet.

Scope intentionally limited to ordinary scheduled external-load hypertrophy compound/isolation, double/dynamic/linear, foundation/hypertrophy/mixed/strength accumulation, known exact resolved inventory, no protected/manual/custom/advanced/paired/recovery/shortened exposure. Do not claim all workouts can start without prefill yet. Missing: unconfigured default gym and unknown-stock manual convention, first-session warmups/primary strength and top/backoff/percentage basis, manual/custom/advanced/shortened/paired/Freestyle and session-only substitution, all-skipped/partial calibration follow-up, same-visit draft convenience and mounted keyboard/visual/actual tests. No physical stock fabrication or scope transfer. Existing registered default selection already resolves gym/variant/attachment in reviewGymBinding; adb96e9 adds real screen/controller test using no selections and empty calibration, no writes until accepted, actual log/cold replay. This is not unconfigured gym support. 40506b9 fixes actual browser-training-screen.mjs gate limiting custom duration to 20/30/45, now 10–150 integer like short-session.mjs; previous mounted duration evidence did not establish this exact adapter gate. New 37-minute real review and invalid duration refusal test pending. 5aad906 adds strict-date no-calibration and end-to-end initial null issuance, invalid/zero/unregistered actual refusal, undo, active/finished cold replay, actual receipt and later 42.5 earned load. 5a3c72d updates obsolete cross-machine/other-gym and abandoned-scope tests to assert independent null targets, null reference and unchanged receipts while known original scope still progresses. 3c62bd6 extends actual two-day Full Body test to four constructed weeks/eight sessions, independent audits, full dose and time cap, no construction result claimed yet. debcd90/8838916/bfc6e9c add dedicated focused workflow requiring M3E_FIRST_EXPOSURE_UNSET_LOAD, M3E_DEFAULT_GYM_FIRST_EXPOSURE_SCREEN, M3E_ORIGINAL_STRUCTURAL_SPLIT_INTENT, M3E_TWO_DAY_FULL_BODY_CONSTRUCTION; run exact focused and broader acceptance before promotion. New test markers not verified in this pass.

Exact 49117554187/job151091210702 and 49117633753/job151091468188 completed SUCCESS; independently read M3E_TWO_DAY_DUMBBELL_SCHEDULED_EXECUTION all true, two actual workouts, 44 working sets, 13 receipts, exact stock/scope, cold replay, immutable prescriptions/history. This is original Upper/Lower dumbbell program, NOT two-day Full Body proof. 49117554203/job151091210723 and 49117633794/job151091468782 still in progress at last check; resolve without cancellation, verify exact schedule and new topology marker. Exact 5aad906 runs 49118274801/49118274809 queued, 49118274749/49118274776 active, 49118274789 success by status only. Exact 0b129d8 49118294797 focused and 49118294735 feature queued plus 11 other runs; 49118347214/job151093701254 and 49118347260 queued on debcd90. Exact 5a3c72d 49118629431/49118629440/49118629348 queued. Fetch current exact bfc6e9c push runs and all intermediate heads. Local git DNS independently rechecked: Could not resolve host github.com; no local tests, no visual acceptance. No cancellation. No additional split families restored this pass; 12 source-level choices, 13 named + Custom still open. Preserve previous accepted evidence, definitive 83/60/11, production 1111, frozen PR1334, theme, personal data and logger efficiency; no release, deploy, merge, APK, force push.


## No-load v2, unconfigured gym, and exact acceptance — 2026-12-13

Implementation/test head 5d73dfe5ce0ad18c10b381b471584a237c8778ce. Exact 49118347214/job151093701254 on debcd90 completed SUCCESS: independently read actual M3E_FIRST_EXPOSURE_UNSET_LOAD (all eight booleans true, earnedNextLoad 42.5 after 40 actual), M3E_ORIGINAL_STRUCTURAL_SPLIT_INTENT (6 families, 11 frequency cases, exact topology/draft roundtrip/real intent/wrong topology refusal); zero failures. This verifies earlier v1 ordinary registered-equipment no-load issuance, Undo, actual receipts, cold replay and progression, and 12 source-level builder families including six restored structural families. It does not verify later v2/manual changes, 37-minute real adapter, actual two-day Full Body construction, or full split lifecycle.

Exact 49117554203/job151091210723 and 49117633794/job151091468782 both completed FAILURE at legacy-browser-staging-pilot.mjs:3993 TypeError els.map is not a function ($eval used for collections). Independently read 49117633794 M3E_BUILDER_STRICT_SCHEDULE: dates 2026-12-02,04,06,09,11,13; actual review/draft retention/early refusal/source unchanged/calendar export/timed export true. Earlier reported schedule failure passed this actual mounted journey. Also exact M3E_CUSTOM_PREPARATION_TIME, builder seven-step migration, builder mode choices, stage/equipment geometry passed before later harness failure. 5d73dfe changes only three collection calls to page.$$eval (block order, move button geometry, review count), retains every assertion, no claimed fresh browser pass. Prior physical runs 49117554187 and 49117633753 already passed; no cancellation.

New source-level contracts:
- b71c2e0/51357e5/30fd830: versioned first-exposure-load-v2 supports ordinary paired (superset or ordered sequence), time-limited and verified custom catalog accessory slots with resolved stock; v1 replay preserved. Null targets remain immutable; actual weight must be positive registered numeric. Receipts tag v2; same-context incomplete/uneven first exposure conservatively uses observed minimum or exact performed dynamic positions, no automatic increment from skipped sets. Wholly skipped v2 exposure can reissue unset only when every exact-scope prior receipt was skipped, verified, replayable and no actual history exists. No fake omitted load or work. All other history, phase, advanced, ownership, recovery and stock gates retained. f49ef4c adds two pair and two short session acceptance tests incl 20min wholly omitted and 30min partial, actual receipts, cold replay and next full visit. Custom no-load source enabled; dedicated custom acceptance still needed.
- ea83e9a/b05866d/e7dfd86/313cd5d/9fd04c7/47e5925/07bc1c1: explicit unconfigured logical workout context for no active registered gym, no fabricated physical gym/machine/stock grid. Manual actual-load inventory kind is separate from registered inventory; exact reserved logical IDs, visible optional unit (default lb, selectable kg), no prefilled weights, no automatic increments or physical-scope PR comparisons (receipt recordIneligible); actual performance/history retained. Only ordinary scheduled external-load accessory roles/double/dynamic/linear and supported phases, no active registered gym, no special/protected/manual/custom/advanced/recovery/return authority. No silent downgrade of configured physical equipment or explicit selections. Actual screen review/start/logger connected, no registry write; d8b0f17 test actual kg 17.5, three sets, exact receipt replay and forgery refusal. This is an initial no-gym path, not universal onboarding completion; future work include ordinary bodyweight and strength, known-gym missing/deferred equipment without forced stock confirmation, same-scope voluntary load baseline/recommendations, optional unit preference persistence, warmups, paired strength/advanced percentage/top-backoff intra-session basis, manual/custom/Freestyle and session-only substitution. Keep normal registered progression unchanged. Test unconfigured follow-up and interruptions, actual UI mounting and labels, confirm history charts and record eligibility remain accurate.
- 757efbd adds exact focused CI markers M3E_FIRST_EXPOSURE_PAIR (2), M3E_FIRST_EXPOSURE_SHORT (2), M3E_UNCONFIGURED_GYM_ACTUAL_LOGGING, along with prior first-load/default-gym/structural/two-day construction tests. Exact 49119554376 focused and 49119554386 feature queued at observation; earlier bfc6e9c 49118693406 focused and 49118693346 feature queued. Fetch 5d73dfe exact runs and intermediate results; no fresh v2 or manual pass claimed. Local git ls-remote independently failed Could not resolve host github.com. No local test or latest visual acceptance.

Remaining: 13 named splits + Custom still missing automatic builder integration (12 source choices); no-load advanced strength/Freestyle and session-only substitutions unimplemented. Do not relabel generic structures or remove prototype options. All 83/60/11 and full original parity remain release gates. Preserve production 1111, frozen PR1334, theme, user's data and original logger efficiency. No release/deployment/APK/merge/force push/cancellation.
