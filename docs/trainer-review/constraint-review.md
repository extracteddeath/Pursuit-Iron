# Phase 4.28 · When the requested program cannot fit

[77 shared cases](constraint-cases.json) · [I01, I04–I10, I12 and I14](implementation-register.csv) · [Weekly optimization](optimization-review.md) · [Issuance](builder-issuance.md)

## What to show in the builder

In X044, arm work is fixed on Upper and traps on Pull. Even the shortest possible busiest session is 76:40. Present two independently checked previews.

> Upper needs 1 minute 40 seconds more than your 75-minute limit. Let arm work move to Pull and the longest day becomes 73:20. Or keep both placements and raise the limit to 80 minutes. Your draft is unchanged.

Show the affected days, work moved and new peak beside each alternative. Offer direct editing and “Keep editing” without losing the original. Moving the arms changes Pull from 65:00 to 73:20 in these two example schedules. No sets, rest, warmups or priorities were removed. Raising the cap keeps the original 76:40 session. Recompute the real plan before promising either result.

| Case | Evidence | Decision |
|---|---|---|
| X021 | Two bench days, squat and deadlift once each. Upper / Lower / Push / Pull / Legs take 68:20, 70:50, 69:10, 73:20, 71:40. | Feasible with one barbell visit per day, no bodyweight and no supersets. |
| X022 | Adding a barbell press requires three visits on Upper and Push. Those days have two barbell slots between them. | Impossible within this domain, even with unlimited time. Increasing the cap alone still fails at 75 minutes. X036 fits with two visits allowed and 90 minutes. |
| X043 | Both accessory groups locked to Upper. Peak 86:40. | None of the five tested single edits works. Keep the locks. Offer a separately tested combined preview, such as releasing both locks to return to X021. |
| X059–61 | Best peaks 4,499 / 4,500 / 4,501 seconds. | Accept the first two. One second over fails even when displayed minutes round down. |
| X062–63 | Unconfirmed gym versus verified absence of the required equipment. | Ask for inventory evidence in the first case. Explain the equipment conflict in the second. |
| X073–76 | Budgets of 1, 143, 144 and 145 complete assignments. | First two unresolved under the exact optimization rule. Last two certify X021. Never label a timeout impossible. |
| X077 | Forced superset with permission off, required squat excluded, unconfirmed gym and zero barbell allowance. | Pairing is the primary error. Surface the other independent blockers too. Removing pairing alone cannot resolve this request. |

## Keep customization intact

1. Keep both the original choice and its scope. A 60–90 range and an exact 90 have different identities. Test custom caps from 20 through 240 minutes in five-minute UI steps. Preserve exact seconds in comparisons. Distinguish unlimited from zero and a default from an explicit selection.
2. Treat explicit exclusions, verified equipment, availability, required exposures, manual positions, set prescriptions, binding minimums and caps as constraints. Keep high volume, ranked muscle priorities and preferred days as preferences unless explicitly locked. Report each missed preference with requested and achieved quantities. Never trade a binding limit for a higher score. Preserve per-block loading, optional Peak, custom splits, individual exercise choices and session-only overrides.
3. Try legal redistribution first, including moving unlocked accessories before touching main lifts. Recheck all affected days, adjacent recovery, the week boundary, muscle credit, phase and equipment. Count visits separately from sets. A sequential pairing is distinct from a superset. If all pairing is off, emit neither. Never assume time savings from a pairing that has not been timed.
4. Keep infeasible drafts editable. Explain the smallest proven conflict when available. If no proof exists, describe which search was tried and what remains unknown. Distinguish missing input, invalid values, unsupported client features and a proven contradiction. A client unable to encode a choice must preserve the draft and identify the missing feature before generation.
5. Preview each proposed edit on a fresh copy. Require a specific selection before changing settings. Revalidate plan, gym, catalog and draft revisions before saving. Wrong revision, declined preview, failed validation and dismissal leave the saved plan unchanged. On interrupted save, recover exactly one approved revision or the prior one. Undo must preserve later workout receipts.

## Reproduce the finite model

These are synthetic scheduling inputs, independent of the production catalog. No personal data, training history or inferred exercise durations are included. The small model permits exhaustive proofs within its own domain. It cannot certify actual high-volume programming, fatigue, target coverage or production feasibility.

- Read UTF-8 JSON version 1. Use integral seconds and one-based day numbers. Each task is [id, seconds, legal days]. Use the first six tasks and include press only when extraPress is true. Each occurs once. Bench visits must be on distinct days. All tasks except arms and traps count as one barbell visit. Fixed seconds include all other work, overhead and rest with zero barbell visits. There are no bodyweight candidates. Pairing flags test compatibility only.
- Primary checks in order are forbidden superset request, required task exclusion, absent equipment, unknown equipment. The first three yield conflict. Unknown yields review. Exclusions identify required task IDs in this model. Map to actual exercise identities for integration. Pin restricts an existing domain to one day. No fixture pins an illegal day.
- Enumerate the Cartesian product after pins, before discarding illegal assignments. Zero limit means unlimited. A positive limit below the product size returns unresolved for this exact optimum test. A real search may show a verified feasible preview early without claiming optimality.
- Reject same-day bench visits and any daily barbell excess. No remaining assignment means placement conflict. Otherwise minimize the maximum daily seconds, then the assignment vector lexicographically in task order. Compare that peak to minutes × 60. A larger peak proves duration conflict. Preserve the over-cap vector as diagnostic evidence only.
- Expected arrays contain status and reason, followed when available by peak, task-day vector and five daily totals. For conflict rows only, compare five independent edits in this order. Add five minutes up to 240, add one barbell slot per day, unpin arms, unpin traps, set automatic pairing to none. Skip unchanged or out-of-range edits. Report only edits producing fits in fitsAfterOneEdit. An empty list makes no claim about untested changes.
- Web can parse the document as JSON and Kotlin can use JsonElement with Int, Boolean and String values. Compare array contents in order and objects by key. The fixture is a test input, never a raw createPlanFromChoices payload. A production solver may choose a different legal schedule. Check its hard constraints independently and report the peak gap against the reference where costs match.

## Client checks and evidence

The [web builder](https://github.com/extracteddeath/Pursuit-Iron/blob/11cf1d04f46c5e5f6807d9fc413bcabfa040cca2/rewrite-engine/browser-builder-choices.mjs#L185-L195) and [shared builder](https://github.com/extracteddeath/Pursuit-Iron/blob/6e227754e88204d64a7c88b2d733c05fdd665f7b/rewrite-engine/browser-builder-choices.mjs#L295) matched byte for byte in the retrieved text. Their isolated pairing and required-lift exclusion predicates agreed on primary classification across all 77 inputs. Other builder guards still apply.

The [proposed Android adapter](https://github.com/extracteddeath/Pursuit-Iron/blob/02f554b87c8e6910ecddb1cd39bd1ba05b46b51b/native/app/src/main/java/io/github/extracteddeath/pursuitiron/engine/EngineBuilder.kt) forwards barbell, bodyweight, superset and muscle choices. Its volume mapping still produces only minimalist or balanced. Auto Coach maps non-hypertrophy goals to manual. Preserve high_volume and powerbuilding explicitly, or explain unsupported combinations. Verify the range identity separately from the maximum and distinguish permission from requested pairing.

Local Python enumeration and a separate Node depth-first solver agreed on all 77 expected arrays and all edit lists. There were 24 fits, 50 conflicts, one inventory review and two unresolved searches. Seventeen conflicts had 20 successful single-edit alternatives in total. No changes were automatically applied.

For acceptance on each client, run X021, X022, X044, X061 and X077 through the real builder using catalog-backed equivalents and actual timing. Repeat with high volume, five-day ULPPL, two bench exposures, one squat, one deadlift, no bodyweight, no supersets, one barbell visit per day and a 75-minute hard cap. Repeat with deadlift removed by choice. Exercise the same edits on a custom cycle and Auto Coach. Compare selected inputs, each week, proposed alternatives, review, save, reopen, first issuance and Undo. Store the first mismatch in the existing register. Kotlin execution, integrated generation, browser and device checks remain pending.
