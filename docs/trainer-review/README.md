# Trainer review · Design decisions and synthetic test inputs

Use these references with the existing requirements and acceptance register. They are proposals for review. No execution results, training histories or app changes are included. See #1343 for ownership and #1336 for integration evidence.

[Phase 4.31 developer handoff and Phase 5 scope](adoption-review.md#phase-431--consolidated-acceptance-and-developer-handoff) · [Acceptance rows A01–A07](adoption-checks.csv)

## Start with one round trip

1. Save three disposable drafts with the same 84-minute session. The 60–90 range and custom 90 both fit with 360 seconds spare. Custom 75 exceeds its limit by 540 seconds. Reopen all three with distinct selection identities. Preserve legacy numeric values of uncertain origin. Compare seconds before rounding. Never infer 75 from the midpoint.
2. Resolve the gym through the existing reviewed registration path. Check a disabled machine, missing attachment, fractional plate, unknown stock and a temporary location. Unknown loads require calibration. A preset cannot prove stock. Compare the selected gym with the one used for issuance.
3. Compare the reviewed plan, Today and the logger by stable IDs. Delay a preview while switching between two plans with the same display name. Never apply the old result to the new selection. A missing preview must leave unknown values identifiable.
4. Log working positions one and three, skipping two. Check untouched RIR, explicit zero and reported two separately. Keep a 22.5 kg load unchanged through display conversion. Track original set and segment IDs across correction and restore.
5. For a synthetic rest-pause set of 120 lb × 10 plus 3 and 2, compare all surfaces. Correcting base reps to nine changes total load volume from 1,800 to 1,680 lb. Neither record is a straight 15-rep best. Interrupt before and after storage acknowledgement. Retry without duplicate history.

## Contract and test index

- [Customization](customization.csv) joins 78 proposed settings with prior source-audit leads. Mapped indicates related inputs, not acceptance. Mismatch indicates a transformation to investigate. Adapter gap means an argument was absent at one boundary. Restricted identifies explicit domain limits. Trace calls for further investigation. Line references in notes refer to engine 08780845, web 0291f27f and Android 4ffe256e. Recheck current code. Ownership suggestions do not assign claims.
- [Simulation inputs](simulations.csv) contain 36 duration checks, 27 synthetic muscle-credit challenges, 24 integration regressions and 12 scripted histories. Expand with every registered family, supported day count and phase. Try a feasible, constrained and deliberately impossible example per combination.
- [Muscle review](muscle-review.csv) adds purpose-specific criteria to M01–M27. Treat named actions as binding only when requested. Do not infer physical adaptation from set counts. No required direct work means no automatic deficit. Use catalog-approved mappings and report missing evidence.
- [Performance cases](performance.csv) specify 24 journeys across 92 applicable combinations. H0, H26, H52 and H156 represent 0, 130, 260 and 780 prior synthetic workouts, each with 20 base sets. Numeric goals are provisional p95 milliseconds. Observe means establish a baseline first.

## Programming decisions

Capture original intent and resolved values independently. Keep a field's scope, source, expiry and lock. Explicit false, zero and cleared feedback differ from inheritance. A user-set 120-second rest survives a parent change from 120 to 150. An inherited rest follows the parent. A one-session override expires when that workout ends.

Place exact practices and locked dates first. Respect all binding constraints together. Distinguish high_volume from balanced. Keep direct, supporting and regional work separate. An eight-set minimum with twelve preferred and nine delivered has a three-set advisory gap. Raising the minimum to twelve changes the finding to a binding conflict. Keep sequential order independent from automatic supersets. Check upper bounds, minimums, equipment, compatibility and elapsed seconds after every repair.

Evaluate actual calendar dates, optional days, week boundaries and later phases. Preserve distinct blocks and per-lift loading. Never silently truncate an unsupported draft. Show which rule prevented application. Protect manual choices through Optimize, Refresh, renewal and Undo. Use an independent traversal of the final schedule and initial requirements. The generator's success flag cannot certify its own result.

## R02–R04 reference arithmetic

Use 1,020 fixed seconds per day, 180 per slot setup and one fewer rest than working sets. H, C and I are synthetic work/rest classes of 45/180, 40/120 and 35/90 seconds. Numbers after letters are sets.

| Date key | Slots | Before | After |
|---|---|---:|---:|
| A | H4 I3 C4 C3 I5 I4 C3 | 91:10 | 89:05 |
| B | H4 C4 I4 C4 I3 I3 I2 | 86:20 | 86:20 |
| C | H4 C3 I2 I4 I4 I3 I3 | 81:50 | 83:55 |
| D | C4 C3 C4 I3 C4 I4 I2 I2 | 89:55 | 89:55 |
| E | C4 C4 I4 C4 I3 I3 | 77:20 | 77:20 |

A and C slot six are the same exercise with three to four allowed sets. Move one set and rest, 125 seconds. Both weeks have 121 sets and 25,595 seconds. D has five seconds spare. If B slot seven and D slot eight are interchangeable with one to three permitted sets, moving one from D to B changes them to 87:50 and 88:25 respectively. Reject that second option if it violates a lock. For R04 add 60 seconds per H rest and 30 per C rest. Fixed costs reach 27,185 seconds against 27,000 available.

## Independent review and evidence

Review the requested purpose first. Separate binding conflict, unknown evidence, consent, coaching concern and information. Preserve different exercises that meet the same goal. Compare alternatives by specific improvements and tradeoffs. Report bounded search exhaustion separately from proven infeasibility.

Review comparable actuals before progression. Preserve gains and declines together. For a volume experiment compare four baseline weeks with four follow-up weeks, excluding the extra set from matched performance. Record contrary evidence and inconclusive results. No automatic escalation from acceptance alone.

Run the same serialized inputs on browser and packaged host, then check Android screens and durable offline state. Include staged interruptions, replay, correction and failed writes. Measure feedback, persistence and reconciliation separately. Compare complete and incremental calculations. Return revisions, fixture IDs, first differing field, expected and observed result, sample count, p50, p95 and errors to the existing register. Keep unsupported, blocked and unrun cases visible.
