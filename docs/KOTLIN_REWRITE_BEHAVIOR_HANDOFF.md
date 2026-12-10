# Kotlin rewrite behavior handoff — December 9, 2026

Status: engineering handoff, not Kotlin implementation or certification. Companion to [ENGINE_CROSS_PLATFORM_CONSTRUCTION_SPEC.md](ENGINE_CROSS_PLATFORM_CONSTRUCTION_SPEC.md). Reference source d30cdd50349419aac835038508f7702655fbc5a8. Do not use the original deployed planner as a quality oracle or alter the frozen production build 1111 / draft PR 1334. No JS execution or fallback in Kotlin.

## Accepted reference journeys

The following values are observed results for particular controlled browser test fixtures, not universal prescriptions. "Actual" means issued and finished through the application engine in the test, not real athlete training. Preserve source fixtures and exact result semantics before changing policies.

| Fixture / evidence | Required reference outcomes |
| --- | --- |
| [Specialized observed recovery, run 48471429420](https://github.com/extracteddeath/Pursuit-Iron/actions/runs/48471429420), job 148896342067 | 95 finished test workouts; 85 predecessors; 5 recovery and 5 restoration workouts; comparable/hard misses 148/148 and 152/152; productive/recovery/restored working sets 152/102/152; restoration slots by day 5/10/8/12/8; chest/biceps/traps/forearms high; canonical reconstruction through both Optimize and Refresh; exact receipts and history, cold replay. |
| Same run, advanced continuation | 133/135/135 sets; 20 workouts, 5 maintenance workouts; retained roster and canonical ledgers; exact capacity and mounted approval. |
| Same run, specialized phase chain | 70 workouts, 15 strength, 10 peak, 5 return workouts; strength weeks 124/134/139 sets, peak 102/78, hypertrophy return 139/143/148/152; four priorities retained; 3-set anchor exposures; independently reconstructible, exact receipts and history, cold replay. |
| Same run, new strength exposures | 35 workouts, 30 predecessors, 5 destination; 155/155/157 sets; bench d1 3, squat d3 3, incline dumbbell press d4 3; distinct primary/secondary roles; invalid mapping refusal; separate consent, undo and replay. |
| [Rolling reconstruction, run 48473155690](https://github.com/extracteddeath/Pursuit-Iron/actions/runs/48473155690), job 148902149576 | 53→56 sets, four-day destination; bench d1 and squat d2; 104 archived weeks, one active week, 306 historical skipped sessions, six actual boundary workouts (do not count skipped sessions as actuals); initial and renewed topology decisions replayed, missing actual/tampered source and layout refused; Optimize and Refresh, history unchanged, undo, cold replay. No screenshot artifact uploaded for this run. |
| [Additional strength exposure execution, source d30cdd50](https://github.com/extracteddeath/Pursuit-Iron/commit/d30cdd50349419aac835038508f7702655fbc5a8) | **Pending acceptance at handoff:** retain both anchors, add 3-set incline DB press d2 as secondary only with explicit approval; exact candidate and archive, independent Optimize/Refresh, missing/tampered evidence refusal, undo/reapply, register equipment, three destination completions, exact receipts and cold reopen. Do not treat source assertions as a passed test. |

## Porting boundaries

- Construction: reuse the Kotlin composer and typed policy owners, bring normalized intent, catalog identities, direct/fractional/regional ledgers, anchor mapping, per-visit dose floors, constraints, deterministic ordering, phase continuity, observation-derived recovery and restoration.
- Progression: versioned observation-to-prescription policy; explicit rep target and RIR, physical inventory increments and calibration, individual/shared percentages, completed actual receipts distinct from planned or skipped rows, paired unequal sequential sets with ordinary rest. Separate review for eligibility, topology, phase strategy and equipment changes.
- Transaction: review read-only, exact approval bound to source revision and canonical candidate, immutable issued/completed history, stale/wrong consent refusal, idempotent apply, undo without rewriting actuals, independent Optimize/Refresh reconstruction (not a generic unsupported no-op). Preserve operation outcomes as typed results, including unresolved vs unchanged.
- Persistence: implement transactional native repository (Room is a candidate, not a mandated choice), CAS/ownership, durable event and receipt identities, archived rolling history and replay, migration validation before writes, cold reopen, restore, and no silent reset. Do not copy IndexedDB or browser-specific locking.
- UI: Compose Material 3 Expressive with original workout hierarchy, full-width rows, labeled tools, inline plate calculator, underlined exercise count reorder, numeric fields and effort controls. Rebuild browser DOM, input, timer/wake lock and navigation tests as Compose/device tests, not translations of selectors.

## Canonical wire semantics

The web reference in plan-operations.mjs sorts plain-object keys lexicographically, omits undefined object members, preserves array order, serializes finite numbers and JSON strings, and computes SHA-256 over UTF-8 canonical bytes. Fingerprints bind content, not authenticate users. The native codec must match historical canonical bytes exactly for imported versioned envelopes; explicitly test missing vs null, Unicode escaping/surrogate handling, key ordering, -0, exponent/decimal formatting, safe integer boundaries, and reject unsupported/nonfinite values. Use typed integer milli-set/permille/seconds counts and exact decimal loads with specified units and rounding; never assume Kotlin default JSON formatting matches JS. Version a replacement wire format only with explicit migration and historical replay.

## Acceptance ordering

1. Extract complete synthetic reference input and expected output fixtures from the existing source registry and verified journeys. Pin catalog version, normalized intent, calendar, policy, source recipes, operation scope, exact event traces, prior actuals, revisions, units and canonical hashes. The summary above is an index, not a complete executable fixture.
2. Establish cross-runtime codec and numeric parity first, including negative controls and exact canonical input/output bytes for historical replay.
3. Run pure Kotlin policy/composer and progression against fixtures; preserve approved anchors, focus and every protected field; independently audit actual every-week dose/time/volume, not just aggregate counts.
4. Execute native review/apply/undo, issue/complete, reconstruction, history correction and cold restart. Compare against JS reference at every transaction boundary. Require explicit reason when not supported; do not skip.
5. Independently compare revised-policy quality against frozen original and rewritten reference; allow separately reviewed superior candidates only under a versioned policy, never alter same-policy history. Measure cold/warm runtime on actual device and JVM; no speed claim before measurements.
6. Verify Compose onboarding-to-finish-to-history-next-session, migration/restore and offline; assert Kotlin-only engine dependencies. No APK or release until the full agreed gates pass.

This handoff does not advance native implementation, verify screenshots, or certify pending browser workflows. Keep the active web work independent and do not cancel active jobs.
