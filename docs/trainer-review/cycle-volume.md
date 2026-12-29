# Phase 4.27 · Compare the same weeks across training cycles

[100 synthetic cases](cycle-volume.csv) · [I17–I19](implementation-register.csv) · [Existing volume gate](volume-review.md) · [Periodization](periodization.md)

## Decision for the lifter

A lifter keeps a high-volume five-day split. The last accumulation week is deliberately harder than the first. Compare week one with week one in each later accumulation block. A jump from 24 to 27 reps within a single block could simply reflect the change from three reps in reserve to one.

In C002, three original sets still total 24, 25, 26 and 27 reps across the four positions. An extra set adds seven reps each week. Show the increased work and unchanged matched performance separately. Keep the current plan available. In C001, matched performance rises by one rep and then two. Offer to review keeping the dose. Neither example authorizes adding another set.

## Boundary with current behavior

The [existing experiment](https://github.com/extracteddeath/Pursuit-Iron/blob/6e227754e88204d64a7c88b2d733c05fdd665f7b/rewrite-engine/observed-volume.mjs#L173-L205) requires a stable four-week baseline and checks the roster over eight weeks. Retain that rule. The following is a separate read-only comparison of completed cycles. It cannot close a pending experiment, qualify a new one, bypass permission or change a prescription.

Using the [T01 roster](volume-review.md) repeated for twelve weeks, I set A’s target RIR to 3, 2, 2, 1 in each block, with the fourth set present in blocks two and three. In isolated JS at 6e227754, stableExperimentBaseline returned false for the first four weeks and experimentRosterUnchanged returned false for the first eight. The existing identity keys agreed across all three cycles at each of four corresponding positions. This establishes only a matching opportunity. The new decision logic below is a proposal.

## Replay contract

- Use three consecutive completed accumulation blocks in order. Compare the same phase, relative week, scheduled day and slot. Resolve archived weeks by ID. Count each receipt once at its latest valid revision. Never align by array position after a skipped week. In this fixture all four positions are required. Different lengths need a separately reviewed mapping.
- Require the same exercise, setup, load and unit, rest, technique, order, method, target and reported effort at corresponding positions. Check the rest of the roster too. Keep the selected fourth set separate. Track the protected press as its own outcome. Preserve direct and supporting work separately.
- The three main vectors contain total reps at positions 1–3 of the exercise in each of four weeks. The extra vectors contain fourth-set reps. A question mark means missing evidence. Suffix t2 means trial week two and r3 means repeat week three. The context overrides otherwise matched inputs. An equipment, target RIR, observed RIR, peak, deload or wrong-slot change makes the comparison incomparable. A shortened exposure, missing receipt or unknown protected outcome gives incomplete. Keep the recorded values visible without using them as matched evidence.
- A protected miss gives tradeoff. Explicit recovery concern prompts review_recovery. Inspect duration limits, interruptions and feedback before attributing a decline to fatigue. A decline alone cannot establish accumulated fatigue. Route existing safety and recovery alerts independently of learning permissions.
- For clean advice, subtract each baseline position from its corresponding trial and repeat position. Sort the four differences per block and sum the middle two for twice the paired median. Both scores at most −2 give review_decline. Otherwise any negative position gives mixed. Both scores at least 2 give review_retention. Both below 2 give hold. The remaining patterns give mixed. These are editable test thresholds. Hold indicates little matched change in these examples, with no automatic plateau diagnosis.
- Off disables learning, paused freezes it, declined suppresses the same suggestion and locked protects the dose. These policies take precedence in the decision column. NA means no displayed score. All decisions write zero plan changes. Preserve manual customization, including intentional high volume, individual block loading and exercise overrides.
- Replay C001 then correct repeat weeks three and four to the C015 values. Leave the trial unchanged. The repeat score drops from 4 to 1. Invalidate the prior suggestion and show mixed. Reopening, duplicate delivery and incremental recalculation must agree with full replay. Undo of a plan edit must leave corrected receipts intact.

## Verification and remaining work

The CSV crosses 20 histories with five policies. Local checks covered all 100 unique combinations, policy outputs, vector sizes, zero planned writes and independent recomputation of displayed medians. The fixture specifies expected results. No app ran these 100 cases. Require independent JS and Kotlin output, correction through storage, interrupted save and physical-device review before closing I19.

At [native proposal 02f554b8](https://github.com/extracteddeath/Pursuit-Iron/blob/02f554b87c8e6910ecddb1cd39bd1ba05b46b51b/native/app/src/main/java/io/github/extracteddeath/pursuitiron/engine/EngineBuilder.kt), muscle priorities reach the builder, but I04 still maps all non-minimalist choices to balanced and I14 maps non-hypertrophy Auto Coach goals to manual. Recheck these before comparing high-volume powerbuilding results. Verify chosen inputs, issued work, receipt and next prescription in each client. The [gym adapter](https://github.com/extracteddeath/Pursuit-Iron/blob/02f554b87c8e6910ecddb1cd39bd1ba05b46b51b/native/app/src/main/java/io/github/extracteddeath/pursuitiron/engine/EngineGym.kt) now converts the profile step 2 to 2.5 lb. Verify the round trip through logging and restore for I22.
