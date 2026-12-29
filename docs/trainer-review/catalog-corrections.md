# Phase 4.9 · Individual exercise corrections and expansion

[Exercise matrix](exercise-corrections.csv) · [Original audit](catalog-audit.md) · [Exercise intelligence](exercise-intelligence.md) · [Progression](progression.md)

This proposal covers 384 existing IDs. It does not change saved exercises, historical credit or runtime behavior. Use the existing acceptance register. A review priority describes which checks to run first. It is not a defect verdict.

## Read the matrix

- P0 covers 12 exercise IDs with concrete equipment or interface risks. P1 covers 256 setup, movement or credit reviews. P2 covers 116 routine checks. Some rows intentionally share a rule. There are 101 individual or grouped non-cable setup instructions and 73 cable interface proposals.
- Observed columns come from the [Phase 4.8 fixture](catalog-review.csv). The alternative column uses + for simultaneous requirements and | for different setups. The observed mode assumes the full equipment fixture. Real inventory can resolve differently.
- Cable origin and interface are proposed starting points. Confirm the intended execution. Keep heights, support, grip, width, pulley count and side editable. Only require a specific choice when the movement or user explicitly depends on it. An empty cable column means the row was outside the 73 cable-stack entries.
- Eighteen rows call for per-side review. Missing metadata remains unknown. Reconcile actual execution with the label before changing a flag. A two-sided round can have one prescribed set count while elapsed time includes both sides and the transition.
- Credit values are catalog inputs. No new anatomical percentages were assigned. The matrix does not certify that every existing assignment is correct.

## Reproduce first

| Case | Current observation | Proposed check for both clients |
|---|---|---|
| C01 | ab-wheel, gripper, wrist-roller and neck-harness pass catalog eligibility with no equipment and bodyweight enabled. | Turn on only the matching implement. Require the other three to stay unavailable for automatic selection. Preserve manual custom alternatives. |
| C02 | plate-pinch and plate-front-raise register rack:dumbbell with only dumbbells available. | Select actual loose plate stock. One loose plate can serve a single-plate raise without constituting a symmetric barbell pair. Preserve thickness, quantity and mass per hand for pinches. |
| C03 | The native leg_press map includes single-leg-press and leg-press-calf. The shared draft misses both in the six-machine fixture. | Resolve primary and approved alternative equipment consistently. Recheck stack versus carriage. Confirm both hack_squat station IDs still register. Do not auto-enable single-leg-press-calf without verifying the station. |
| C04 | cuff-cable-lat-raise receives single_handle in the test station. | Add a reviewed cuff type or retain a custom interface. A hand-grip substitute needs explicit selection and its own comparison context. |
| C05 | dual-rope-pushdown receives rope with no quantity proof. dual-cable-row receives rope in the same fixture. | Validate connector layout, independent ends and accessory quantities. A single attachment ID cannot establish a dual setup. Allow an explicitly authored one-sided alternative with recalculated time. |
| C06 | cable-kickback receives rope when the trial station has rope and single_handle. | Verify a compatible lower-limb interface before offering a lower-body kickback. Do not silently turn it into cable-tri-kickback. Confirm intended hip action separately. |

For C01 call catalogExerciseEligible with an empty equipment set, bodyweight allowed and no exclusions. For C02 use a 5–60 lb dumbbell grid in 5 lb steps. For C04–C06 use one 5–100 lb cable stack in 5 lb steps with attachments [rope, single_handle] in that order. C03 uses the [original native mapping test](catalog-audit.md). These are isolated JS observations, not final workout issuance. Verify both positive and negative cases.

## Expand the catalog selectively

A display-name scan did not find explicit matches for the candidates below. Search aliases, custom IDs, localized labels and variant definitions before creating IDs. Each candidate is optional. Prefer a variant when the existing exercise can preserve the distinct setup, targets, timing and comparable history. Register a new movement when a current definition would misstate the action or prescription.

| Candidate | Required setup | Tracking and acceptance |
|---|---|---|
| Safety squat bar squat | Specific bar, empty mass, rack and compatible plates | Separate baseline from straight-bar squat. No automatic exact practice transfer. |
| Multi-grip bar bench press | Bar, selected handles, bench, rack and plates | Track grip and bar mass. Reject stock from another bar. |
| Ring row | Pair of rings and approved support | Record height and foot position. Check inv-row for an existing equivalent. |
| Suspension row | Suspension trainer and anchor | Compare geometry before merging with a ring or bar row. |
| Standing cable leg curl | Low pulley and leg interface | Knee flexion, per-side time and separate machine history. |
| Cable hip flexion | Adjustable low line and compatible interface | Require reviewed hip-flexion credit. No automatic adduction or abduction credit. |
| Cable external rotation | Adjustable line and hand or cuff option | Distinct rotation direction and side. Do not fill a press requirement. |
| Cable internal rotation | Adjustable line and hand or cuff option | Separate identity from external rotation even on the same stack. |
| Tibialis bar raise | Tibialis bar and compatible plates | Keep device mass separate from plate mass. Review tibialis-raise before adding. |
| Sled push | Sled, load and measured route | Distance or time, surface and added mass. Do not convert meters to reps. |
| Backward sled drag | Sled, straps and measured route | Track direction and distance. No automatic squat practice credit. |

Avoid duplicating Reverse Pec Deck (rear_delt_fly) or Chest-Supported T-Bar Row (t-bar-chest-supported). Review paused_bench versus pause-bench and glute-bridge versus bodyweight-floor-glute-bridge before any alias decision. A similar name alone cannot authorize history merging.

## Movement and credit decisions

Separate exercise identity, joint action, practice eligibility, direct target and supporting work. A family can be useful for search yet too broad for substitution. For cable-kickback and glute-kickback-machine inspect the demonstrated direction before retaining hip_abduction or assigning hip extension. For Y-raises and front raises, test that a vertical_press search group cannot award strict pressing practice. For rows and pullovers, preserve direct lat and upper-back floors independently. For grip variants preserve the selected action even when elbow flexion is shared.

Each proposed credit change needs a reviewed execution description, current and proposed credit, confidence, affected targets and before-and-after weekly totals. For example, changing a hypothetical four-set movement from full to half credit changes its direct count from four to zero under the current full-credit rule and its fractional count from four to two. Do not add the two ledgers. Show any shortfall before accepting a future plan. A report may optionally recalculate under a new catalog version if clearly labeled. Retain the original view.

## Equipment and customization

1. Resolve gym, station, stock and attachments by stable IDs. Distinguish unknown, explicitly empty and inherited legacy data. Once a user clears a station, a legacy global toggle must not silently repopulate it.
2. Choose a compatible physical setup before assigning a mode. Preserve bar mass, Smith resistance, finite plate counts, adjustable dumbbell increments, independent stacks, selector pins, plate-loaded carriages, band identity, support, pulley geometry and quantity. Show the exact inventory when a host cannot represent an increment. Keep the draft editable.
3. Keep setup, loading, pairing, tempo, range, order, rest, technique, volume, frequency and progression overrides independent. Support exclusions, favorites, locks and session-only changes. No forced pairing or strength transfer. Preserve selected ranges separately from exact caps.
4. For custom movements, allow manual logging with an ID, name and meaningful unit. Request only the missing fields needed for automation. Advancing load requires verified load semantics and achievable stock. Awarding direct credit requires an explicit reviewed mapping. Automatic alternatives require a reviewed movement and setup. Show why a feature is unavailable and keep unrelated manual controls.
5. Preserve the same JSON semantics in shared JS and both hosts. Publish supported capabilities and show unsupported combinations explicitly. Cache by catalog, setup, gym and plan revision. Invalidate affected candidates and reprice the week after a change.

## Migration and acceptance

| Case | Action | Required result |
|---|---|---|
| C07 | Reopen a plan using an earlier equipment key | Resolve a reviewed alias without replacing the exercise ID. Keep unknown keys recoverable. |
| C08 | Edit a custom exercise after logging it | Historical receipt keeps its issued definition. New work uses the new revision. |
| C09 | Change attachment or machine but keep the same display name | Separate load series. Offer calibration without erasing the prior history. |
| C10 | Import a legacy global attachment toggle then clear one station | After save and cold reopen the selection remains empty there. Other stations remain unchanged. |
| C11 | Replace simultaneous work with three per-side rounds on an 87-minute day | With 60 seconds extra work and 20 seconds switching per round plus 30 setup, total 91:30. Reject under 60–90 by 90 seconds. Original day exceeds exact 75 by 720 seconds. |
| C12 | Preview a catalog correction, edit the gym, then accept | Reject stale review. Recompute eligibility, time, loads and target totals. |
| C13 | Fail persistence during migration and retry twice | Reopen prior durable state. Commit once on success without duplicate history. |
| C14 | Undo after a later unrelated edit | Preserve newer work or surface a conflict. Never overwrite completed sets. |
| C15 | Remove stock or disable a machine after plan creation | Preserve locks and history. Show unresolved equipment and reviewed alternatives before issuance. |
| C16 | Save a custom timed hold on web and open on native, then reverse | Preserve time units, setup and overrides or explain an unsupported version. Never convert seconds to reps. |

Run C01–C16 through Builder, gym editing, preview, Today, actual issuance, logger and offline reopen as applicable. Compare IDs, units, chosen station, eligibility, refusal reason, dose, seconds and revision. Record the first discrepancy with host versions. Use disposable copies only. Verify the UI independently of the shared calculation.

## Source scope

The [shared engine](https://github.com/extracteddeath/Pursuit-Iron/tree/d4329cae634d5d021ea5c414f0b6cce6a2da8cf0) changed after Phase 4.8. The two catalog data files, catalog revision, loading resolver, Builder choices and catalog contract matched the audited revision. The extracted gym draft and attachment helpers were identical even though other shared-host code changed. Reviewed branch references are [web](https://github.com/extracteddeath/Pursuit-Iron/tree/0291f27fa95a82d53283c3c710dda8908b828491) and [native Kotlin](https://github.com/extracteddeath/Pursuit-Iron/tree/a091571e34758fe0e2e3b1f468c226701af1945d). Coordinate with #1355 and the separate web gym layout work on #1343. These notes do not imply that a branch has shipped.

## Phase 1L · When two credited forearm sets still leave a two-set deficit

This check extends the [canonical programming specification](https://github.com/extracteddeath/Pursuit-Iron/blob/ccba55f0b0a11b29c5519778a519280fccea2c7a/docs/ENGINE_PROGRAMMING_SPEC.md) and [exercise directory](https://github.com/extracteddeath/Pursuit-Iron/blob/ccba55f0b0a11b29c5519778a519280fccea2c7a/docs/ENGINE_EXERCISE_DIRECTORY.md). The directory already distinguishes configurations and substitution purpose. Phase 1L added a prospective original/proposed ledger, per-week direct-floor comparison, unknown-work handling and exclusions for coached knee-flexion and core selection. The latest change also requires bodyweight permission for assisted chin-ups. Its four-week, 75-minute ULPPL host test checks draft, normalized choices, ordinary plan creation, selected-plan review and cold replay. Reuse that evidence. It does not apply a catalog correction to a saved workout or verify the next issued receipt. [Ledger tests](https://github.com/extracteddeath/Pursuit-Iron/blob/ccba55f0b0a11b29c5519778a519280fccea2c7a/rewrite-engine/muscle-credit-review.test.mjs) · [Host test](https://github.com/extracteddeath/Pursuit-Iron/blob/ccba55f0b0a11b29c5519778a519280fccea2c7a/rewrite-engine/credit-host.test.mjs)

**Reproducible synthetic input.** Call `reviewPlanCredits` on one week with one day, three distinct slot IDs, and these exercise/set pairs in order: `incline-hammer` × 4, `rev-grip-curl` × 2 and `incline-shrug` × 3. Set the week's sole audit ledger to `{id:"direct.forearms",min:2000}` (two direct sets in milli-sets). Each exercise uses reps. Count working sets once, regardless of the number of repetitions. The table gives the observed isolated result at the pinned revision. [Review implementation](https://github.com/extracteddeath/Pursuit-Iron/blob/ccba55f0b0a11b29c5519778a519280fccea2c7a/rewrite-engine/muscle-credit-review.mjs)

| Muscle | Source direct / secondary | Proposed direct / secondary | How to read it |
|---|---:|---:|---|
| Biceps | 6 / 0 | 6 / 0 | Both curls retain their primary credit. |
| Forearms | 0 / 0 | 0 / 2 | Four hammer sets × 0.25 plus two reverse-grip sets × 0.5. The direct deficit stays at two. |
| Traps | 3 / 0 | 3 / 0 | The shrug retains its original slot and three primary sets. |
| Back | 0 / 0 | 0 / 0.75 | Three shrug sets × 0.25 from the matched incline-shrug basis. This fixture produced no lat or upper-back ledger entry. A parent helper credit does not establish which region received it. |

The proposed weights are engineering conventions. Grip changes can affect measured elbow-flexor excitation. An acute EMG comparison cannot calibrate these set fractions or prove an individual hypertrophy response. The shrug returned `verifyLocalFatigue:true`; the curls returned false. A set credit supplies neither a measured fatigue cost nor permission to add an extension. [Primary grip experiment](https://pmc.ncbi.nlm.nih.gov/articles/PMC10054060/)

**Negative control and persistence boundary.** Adding one unknown exercise in a fourth slot preserved the two known secondary credits and changed the forearm shortfall to null. The uncertainty belongs in review. It cannot establish attainment of the floor. In the isolated check, serialized plan and full built-in catalog contents matched before/after the read. The extracted JS functions used a JSON-copy substitute for structuredClone on plain rep-range data. This checks in-memory mutation only. The existing host test independently checks that review calls emit no saved payload. Neither check compares a persisted historical fingerprint or issues a workout after an approved version change.

**Next owner checks, in order.**

1. On disposable shared-web and packaged-native profiles, capture catalog version/fingerprint, a completed receipt and the next unissued slot. Compare draft preview to saved review after cold reopen. Cancel a correction, issue the next workout and verify unchanged IDs, inventory, time mode and prescription. Where prospective adoption exists, approve only the reviewed future scope, repeat with stale approval and verify the completed record byte-for-byte. Record an unsupported adoption path explicitly.
2. Preserve the original physical variation when credits share a basis. Reverse-grip barbell curl stays barbell even though its credit basis is the reverse EZ-bar curl. Deadlift denotes Conventional. AD Press denotes the more leaned-back Anterior Deltoid Press; matching muscle credit does not merge Smith/barbell histories. Offer double rope only with its own registered stock. Wrist and ankle cuffs are independently selectable, including both. Test absence, one only, both, and a changed attachment after approval. Decline any inferred load or receipt transfer.
3. For regional comparisons, swap between a lat-biased and upper-back-biased exercise and show both regional ledgers beside the parent. Require explicit regional floors before reporting a regional pass. Preserve authored choices on refusal. Reconcile device issuance separately from the existing host fixture. The reported weighted-plank next-start, high-volume Custom copy and Arnold gallery failures remain separate open checks.
