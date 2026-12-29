# Advanced bodybuilding review

Proposed acceptance cases for the shared JS engine, web and the Kotlin host. These synthetic cases describe expected outcomes. They do not establish training targets or record passing app tests.

## What the planner should return

Keep the selected calendar, direct targets by muscle or movement, ordered priorities, protected work, editable slots, allowed dates and gym requirements as separate inputs. Preserve explicit high volume when feasible. Evaluate the unchanged week alongside each proposal. Show the affected dates, direct and supporting work separately, time margins, unmet goals, proposed changes and reasons for rejection.

Check equipment, locks, session limits and protected work before ranking. Among feasible choices prefer meeting the declared goal with fewer unrelated changes. A user may prioritize order, frequency or total direct work. Ask for a tradeoff when these conflict. Never count an extra technique segment as a new full set by default.

## Reproducible cases

All times below use minutes and seconds. Setup is charged once per visit. A visit with n sets costs setup + n × work + (n − 1) × rest. Retain all fixed daily costs when moving an exercise. Use integer seconds before display rounding.

| ID | Input and action | Expected review |
|---|---|---|
| BB1 | Selected 60–90 minutes. Compare 4,800, 5,400 and 5,401 seconds. | First two fit the upper limit. Reject the third. Never synthesize a 75-minute cap. A separately selected exact 75-minute limit rejects all three. |
| BB2 | A day costs 5,395 seconds with a 5,400 limit. Extend an existing visit by 40 work + 120 rest. | Reject 5,555. Moving a single set out of a different existing visit saves 35 + 90 and still leaves 5,430. |
| BB3 | Instead move that entire two-set visit to an eligible day costing 4,640. Its setup costs 180, work 35 and rest 90. | Remove and add 340. With the extension the days cost 5,215 and 4,980. Review only if the extra weekly set, destination and equipment are allowed. Repeat with a locked visit and reject. |
| BB4 | Hold weekly sets fixed. Replace one set costing 125 with one costing 160 in existing visits on a 5,345-second day. Protected target A falls from 16 to 15 while B rises from 11 to 12. | 5,380 fits. Reject under an A floor of 16. Review under an explicitly revised floor of 15. If every donor is locked, retain the plan and disclose the shortfall. |
| BB5 | Move a priority exercise from fifth to second after visits of 4, 3, 4 and 3 sets. | Preceding sets fall from 14 to 4. Preserve total work. Reprice transitions and review displaced work. With locked order retain the original. |
| BB6 | Swap two three-set visits each costing 180 + 3 × 35 + 2 × 90. | Both cost 465. Preserve time and totals, recompute exposure dates for both targets including across the week boundary. Reject unavailable equipment or a forbidden day. |
| BB7 | Compare 35 visits at 180 seconds setup with 34 at 120. Repeat with both at 120. | The first week loses 2,100 seconds of modeled cost. Do not attribute that difference to split quality. Keep original estimates visible. |

## Verification

Run each input through both clients using identical catalog and policy versions. Compare normalized day IDs, visit order, direct counts, elapsed seconds, margin, rejection reasons and proposal changes. Test edit, save, reopen and Undo on each host. A preview cannot alter history. After a gym or lock edit, refuse stale acceptance and recompute. Record host results separately from shared engine results.

For an order trial, compare the same exercise and setup across comparable sessions, including reps, load, effort, rest and completion of displaced work. With sparse evidence label the change experimental. Restore the prior order if requested. A shorter queue alone does not demonstrate better growth.
