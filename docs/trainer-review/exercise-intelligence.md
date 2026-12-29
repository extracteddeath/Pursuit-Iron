# Phase 4.7 · Exercise intelligence and biomechanical programming

Planning proposal for the shared engine, web and native Kotlin. Read with [54 cases](exercise-cases.csv), [muscle review](muscle-review.csv), [progression](progression.md) and [recovery](recovery.md). Keep results in the existing register. All setups and timings are synthetic.

## First priority for the gym and substitution teams

At [12692a6c](https://github.com/extracteddeath/Pursuit-Iron/tree/12692a6c49138ccf92336327450a8c7304c5687d/rewrite-engine), [hostGymDraft](https://github.com/extracteddeath/Pursuit-Iron/blob/12692a6c49138ccf92336327450a8c7304c5687d/rewrite-engine/shared-host.mjs) registers cable variants across stations with numeric stacks. The first station becomes the default. If the usual attachment is absent, the draft uses the first recognized one or none. [Catalog discovery](https://github.com/extracteddeath/Pursuit-Iron/blob/12692a6c49138ccf92336327450a8c7304c5687d/rewrite-engine/exercise-alternatives.mjs) inspects the default variant and checks membership of its selected attachment. A registered attachment can still conflict with the specific exercise.

| Input order | Observed setup for rope-pushdown | Required review |
|---|---|---|
| A straight bar, B rope | A straight bar | Offer B when rope is required |
| B rope, A straight bar | B rope | Preserve a valid explicit choice |
| C empty or unrecognized | none | Mark rope unverified |

These are discovery observations. Slot review is still required and automatic application is disabled. They do not establish what a finished workout would issue. See #1355. Preserve existing gym IDs and allow selection among valid setups. Validate required attachments before choosing a default. Search active variants with known compatible stock, height, station count and setup. Prefer an eligible user selection, then an eligible saved default, then a stable ID. A missing explicit choice needs review before replacement.

Use reviewed catalog requirements and user-authored constraints. A name-based suggestion can prefill a question. It cannot prove an attachment is optional. Distinguish required, accepted alternatives, optional, none needed and unknown. Keep nonstandard attachments editable without converting them into a recognized one. For machines require an explicit movement mapping. Separate equipment feasibility, stack availability, calibration and load transfer.

## Define the purpose of each slot

Start with the reason the exercise is there. Record a primary job, protected attributes and ranked preferences. Show where each came from. Preserve exact practice, direct muscle work, regional emphasis, movement skill, assistance and user enjoyment as distinct purposes. Let the user change or clear any authored choice. Require explicit review when an edit conflicts with a protected rule.

| Example purpose | Preserve if specified | Example decision |
|---|---|---|
| Practice a particular lift | Exercise ID, equipment, setup, range and technique standard | A related lift may support the goal without satisfying exact practice |
| Lat emphasis | Verified direct lat credit, arm path or grip when requested | A row with only upper-back credit cannot fill a direct lat deficit |
| Upper back or rear delts | Distinct rows for each target and support requirements | Compare elbow path, support and grip limits separately |
| Chest or shoulder | Press versus isolation role, angle, plane and range | Preserve a requested angle even if total chest credit matches |
| Elbow extension | Arm position, grip, attachment and loading role | A pushdown may meet a broad triceps goal yet fail a protected overhead requirement |
| Elbow flexion or forearm | Supinated, neutral, pronated or wrist action | A broad elbow-flexion goal can allow more options than a specific grip goal |
| Quadriceps or glutes | Knee or hip action, support, depth and exact lift role | Compare setup and balance demands before replacing a supported movement |
| Hamstrings | Knee flexion, hip extension or explicit coverage of both | Keep the two actions distinct when requested |
| Calves and trunk | Knee position or requested trunk action and resistance direction | Count parent sets once and retain the requested variation |

The [overhead and neutral elbow extension study](https://pubmed.ncbi.nlm.nih.gov/35819335/) supports retaining arm position as a meaningful distinction for that comparison. The [exercise order review](https://pubmed.ncbi.nlm.nih.gov/32077380/) supports prioritizing a strength movement early when appropriate. Neither provides an individual growth score. Do not extrapolate a universal best movement or order.

## Represent mechanics without guessing

Store the base movement separately from the performed variant. Preserve side, joint actions, plane, grip and width, stance, support, bench angle, cable origin, pulley count, attachment, machine adjustment, range endpoints, tempo, pauses and assist settings when known. Capture load meaning such as per hand, total, assistance or displayed stack. Distinguish one side at a time from simultaneous bilateral work. Explicitly record what a set means per side.

For resistance profiles distinguish the direction of external resistance, joint demand across the chosen range and the muscle-length emphasis claimed by the catalog. Keep the source and confidence for each attribute. A cable, cam or machine label alone cannot establish a resistance curve. Unknown geometry stays unknown. Never infer individual tissue loading, convert stack labels into effective force without verified calibration or rank growth by a fabricated percentage.

Custom movements can be saved with optional setup notes and manual prescriptions where supported. Clearly distinguish user descriptions from reviewed catalog mappings. Ask only for missing information necessary for the requested action. Preserve the issued definition in history if an entry is renamed, archived or edited.

## Selection and substitution

1. Include keeping the current movement. Resolve program, block, day, slot and session preferences. Treat explicit exclusions, equipment constraints, exact anchors, locks and required execution as binding. Optional preferences can be relaxed only with visible tradeoffs.
2. Build a short list by movement and purpose. Current catalog discovery checks family, execution flags, overlapping practical rep ranges and source target credits. Treat cross-family alternatives as a separate reviewed redesign. A missing unilateral flag is not proof of bilateral execution. Verify before promising equivalence.
3. Compare the actual prescription. A 10–15 candidate overlaps an 8–30 source but cannot preserve a locked 8–9 prescription. Preview revised reps, effort, rest, method, technique compatibility and timing together. Recheck each protected direct and regional target. Show changed supporting work and new fatigue demands. Avoid adding direct and fractional totals together.
4. Check the full week, next exposure and adjacent blocks. Show duplicate patterns, complementarity, missing actions and overlaps with priority work. Preserve intentional repetition. Two similar movements are a review opportunity only if another goal is unmet or cost matters.
5. Rank feasible choices by user priorities, retained purpose, exact setup evidence, preference, progression opportunity, support, fatigue and actual time cost. Prefer consistency when tied. Keep discomfort visible regardless of rank. Explain why each leading option qualifies and what changes. Show blockers separately from missing evidence.
6. Offer today only, remaining visits in this block or future program scope where supported. Separate movement approval from load approval. Preserve completed positions, historical IDs and original progression for a temporary swap. A new machine, attachment or materially changed setup starts a separate comparison unless an explicit verified transfer rule applies. For permanent replacement retain the old series and an Undo path.

Example explanation for E06: “Station A has a straight bar. Station B has the requested rope. Use B for this session and confirm the starting weight.” If B is unavailable, offer a different reviewed movement or keep the slot unresolved.

## Order, pairing and time

Allow priority-first, authored pre-exhaustion, manual order, alternating pairs, sequential groups, unequal sets and no pairing. Price transitions, equipment sharing, fatigue overlap and minimum rest against the actual schedule. Recheck both orientations. Preserve the last solo set in a three-plus-two pairing. Expose the cost of changing handles between rounds. Do not auto-pair to conceal a time conflict.

T is an 87-minute day costing 5,220 seconds. Replace three simultaneous sets with three rounds covering both sides. The fixture adds 60 seconds for the second side and 20 seconds to switch per round, plus 30 seconds of setup. Total 5,490 seconds or 91:30. A 60–90 selection is exceeded by 90 seconds. The original day exceeds exact 75 by 720 seconds. Preserve three rounds per side under the stated convention. Count physical time separately from weekly muscle credit.

## Learn when to keep or change an exercise

Compare matched positions under the same variant, equipment, effort, rest and order. Track completion, progression, repeat setup burden, reported preference and constraints separately. Exclude noncomparable observations visibly. A stalled stack with rising reps is a different problem from recurring setup failures. Keep a productive favorite. For a trial, choose one change, preserve other priorities, state the review date and offer restoration. A substitution that improves convenience while losing protected coverage requires a decision. Never infer growth from preference, soreness or a short series of load changes.

## Reproduce and verify

E01–E18 document isolated function observations. Use the pinned revision above. Load EXERCISES and resolveLoadingMode with the original catalog and inventory dependencies. Invoke hostGymDraft with the host attachment helpers and call discoverCatalogAlternatives for cable_triceps. Inspect rope-pushdown unless specified. No gym means omit the gym argument. The synthetic gym uses lb, equipment [cable] and cable stations with minimum 5, maximum 100 and increment 5. A has [straight_bar], B [rope], C [] or [unlisted], D [straight_bar, rope]. E11 duplicates A. E16 duplicates the first catalog entry. E17 sets B increment to zero. E06, E08 and E09 reproduce mismatches. Matching an observed behavior is not approval of that behavior.

E19–E54 are proposed checks. Run identical inputs through shared JS, web and packaged Android. Compare catalog and policy revisions, intent, ordered eligible IDs, blocked reasons, station, attachment, rep overlap, target deltas, elapsed seconds and calibration requirements. Check the actual saved gym, Builder, Today, logger and issued receipt after cold reopen. Recheck the selected variant after reordering stations. Validate host persistence before showing success. Reject stale revisions and retain manual edits, unsupported drafts and historical snapshots.

Index stable catalog fields once per revision. Reuse station compatibility only for unchanged gym and setup revisions. Recompute impacted slots, pair timing and weekly totals after edits. Compare cached and full results. Record host-specific outcomes and first divergence in the existing register. No app, device or full-session acceptance is implied.
