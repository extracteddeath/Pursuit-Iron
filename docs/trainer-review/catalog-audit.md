# Phase 4.8 · Catalog and gym audit

[384-row catalog review](catalog-review.csv) · [Exercise selection](exercise-intelligence.md) · [Customization](customization.csv) · #1355

Use the CSV to locate exercise IDs. Its flags overlap. Of 384 unique IDs, 196 triggered one or more checks. These include intentional manual loading and review prompts. No flag is a blanket reason to remove a movement. This audit covers catalog structure and selected shared JavaScript functions. Full app generation and on-device behavior remain unverified.

## First fixes to review

| Priority | Reproduction and observed result | Proposed acceptance |
|---|---|---|
| P0 · Required equipment | With empty equipment, bodyweight allowed and no exclusions, catalogExerciseEligible returns true for ab-wheel, gripper, neck-harness and wrist-roller. Each lists bodyweight alone. | Require the actual implement for automatic eligibility. An explicit manual custom variant can have separate requirements. Test each implement present, absent and unknown. Do not globally reclassify the 40 bodyweight_mode rows. |
| P0 · Native station registration | The Kotlin machine list maps leg_press to leg_press, single-leg-press and leg-press-calf. In the shared draft only the first registers. The other two require legpress and offer machine as an alternative. | Resolve the physical setup before picking a load mode. Check the station's explicit movement list. Preserve distinct exercise IDs. Reject an unmapped machine and allow manual entry when appropriate. |
| P0 · Attachments | With numeric stack and no attachments, 73 cable drafts received a none default. See E06–E09 for the rope mismatch. | Distinguish unknown, explicitly empty and built-in fittings. Search valid stations before declaring a match. Do not infer that all 73 need a handle. |
| P1 · Alternative setups | With machine only and a mapped machine station, chest_supported_row can pass catalog eligibility and resolve machine_stack but miss draft registration because its primary setup requires dumbbell and bench. | Use the same selected setup for eligibility, load resolution, registration, prescription and history. Confirm the actual machine movement first. |
| P1 · Inventory precision | Native EngineGym maps a dumbbell step value at or below 2 to 5 and filters plates whose pair total is fractional in pounds. A power rack also adds bench and inclinebench. | Preserve exact user inventory separately from logger precision. Explain unsupported increments and allow independent rack, bench and incline choices. Do not invent intermediate loads. |
| P1 · Laterality | 14 names suggest unilateral review without an explicit true flag. See single-pushdown, single-leg-press and one-arm-pulldown. | Confirm execution per variant. Recompute per-side time and visit order. Preserve user-defined set counting. |

### Why a simple spelling change is insufficient

The shared draft checks the primary equipment list before resolving a load mode. The catalog allows alternative setups. With only legpress the single-leg exercise can pass the primary equipment check but resolve external_load. With machine only it can resolve machine_stack through its alternative but fail the primary check. Test the complete path after correcting either part. Keep stable saved IDs and explicitly migrate aliases only when they mean the same physical setup. Do not assign stack loading to a plate-loaded sled.

## Branch evidence

- [Shared engine 12692a6c](https://github.com/extracteddeath/Pursuit-Iron/tree/12692a6c49138ccf92336327450a8c7304c5687d) supplied the catalog, [eligibility and credit rules](https://github.com/extracteddeath/Pursuit-Iron/blob/12692a6c49138ccf92336327450a8c7304c5687d/rewrite-engine/catalog-contract.mjs), [load resolver](https://github.com/extracteddeath/Pursuit-Iron/blob/12692a6c49138ccf92336327450a8c7304c5687d/modules/next-engine/loading.js) and [host draft](https://github.com/extracteddeath/Pursuit-Iron/blob/12692a6c49138ccf92336327450a8c7304c5687d/rewrite-engine/shared-host.mjs).
- [Web Builder 0291f27f](https://github.com/extracteddeath/Pursuit-Iron/blob/0291f27fa95a82d53283c3c710dda8908b828491/rewrite-engine/browser-builder-choices.mjs) and the shared revision exposed the same 11 Builder choices. The catalog has 40 distinct equipment keys including alternative setups. A broad option can represent multiple machines. The difference does not prove 29 missing controls. The inspected web shared-host file lacked hostGymDraft. Verify the actual web registration route independently.
- [Kotlin adapter a091571e](https://github.com/extracteddeath/Pursuit-Iron/blob/a091571e34758fe0e2e3b1f468c226701af1945d/native/app/src/main/java/io/github/extracteddeath/pursuitiron/engine/EngineGym.kt) now passes stacks and attachments. This supersedes the earlier missing-stations finding. [GymStations](https://github.com/extracteddeath/Pursuit-Iron/blob/a091571e34758fe0e2e3b1f468c226701af1945d/native/app/src/main/java/io/github/extracteddeath/pursuitiron/model/PursuitModels.kt) supplies nine attachment choices and six machine station IDs. An empty cable list can inherit the old global toggle. Verify that explicitly clearing a station does not reintroduce equipment. Catalog data, loading.js and shared-host.mjs matched the inspected shared revision in this native branch.

## Reproduce the CSV

Use Node 24 with the pinned catalog EXERCISES and resolveLoadingMode, catalogExerciseEligible and catalogDirectCredit. The audit ran the extracted hostGymDraft with its original attachment helpers and real dependencies. It did not execute Kotlin. Use synthetic lb inputs and no personal data.

1. Collect the union of primary and alternative equipment keys. For the Builder set use barbell, bench, rack, dumbbell, machine, cable, smith, inclinebench, leg_press, bands and pullup_bar. Allow bodyweight and no exclusions. Evaluate eligibility against that set independently from registration.
2. For both the Builder and full union, supply a 45 lb bar, 20 lb Smith bar, two pairs of 5 lb plates for each, dumbbells and station grids from 5 to 100 by 5. Cable C has all nine recognized attachments. Machine M maps every exercise ID to isolate the equipment rules. This deliberately generous fixture is not a proposed default gym. Repeat with empty cable attachments.
3. For the native mapping check, supply only machine and leg_press with all six enabled machine stations from GymStations.MACHINE_LIFTS. Each has the same synthetic grid. Match exact IDs and count distinct variants. Of eight station-to-exercise links, six registered. Both hack_a and hack_b retained hack_squat. Five of seven distinct exercises registered. Repeat after disabling each station.
4. Interpret + as simultaneous requirements and | as alternative groups or list separators. Stock columns identify a draft mapping. Blank means no draft stock observed under that fixture. No numeric load was issued. Read native_fixture_variants only for mapped machines.

| Result | Count | Interpretation |
|---|---:|---|
| Builder equipment eligible | 381 | Equipment check only. The three exceptions are dips-chest, dips-tri and reverse-curl. |
| Builder stock mapping | 264 | 117 eligible entries lacked stock mapping in this fixture. |
| Full stock mapping | 279 | Includes 88 dumbbell, 73 cable, 63 barbell, 36 bodyweight, 10 Smith and 9 machine modes. |
| Full external_load | 105 | No stock mapping. Includes 40 bodyweight-only equipment rows and 17 band rows. Review manual versus supported automated loads. |
| Entries with alternative setups | 83 | Validate both routes without silently changing the authored setup. |
| Full back credit | 47 | 20 direct lat and 27 direct upper-back entries under current rules. This verifies classification output, not anatomical accuracy. |

## Review flags and follow-up cases

- **missing_implement, native_map_gap** point to the specific reproductions above. **builder_keys** means ineligible with the Builder set. **setup_path** identifies 13 eligible entries with a full mapping but no Builder mapping. **no_stock_mapping** means the full fixture has no stock for that ID.
- **bodyweight_mode** indicates a bodyweight-only equipment list with external loading. Check actual support needs for inv-row, bench-dip and hanging movements separately. **load_direction** identifies assisted-dip, assisted-pullup and weighted-plank. Verify that increasing assistance and increasing external resistance have distinct meanings.
- **bar_flag_review** compares the barbell flag with a literal barbell primary key. Inspect the 11 cases for intended cap semantics. Test EZ, trap and landmine bars with distinct masses and finite plate pairs. Check kb-swing and kb-gorilla-row with one and two kettlebells. A generic dumbbell rack does not verify kettlebell stock.
- **side_review** is a name heuristic. **named_handle** identifies eight cable names mentioning selected attachments. **empty_attachment** tracks the empty cable fixture. Check quantity for dual-rope-pushdown and validate pulley height independently.
- No duplicate normalized names, out-of-range credits, missing full credit, missing movement family, reversed practical range or unclassified full-back rows were detected by these structural checks. Normalization removed non-ASCII alphanumeric characters and ignored case. Semantic duplicates and anatomical correctness need separate expert review. Inspect muscle roles and fractional credits before changing them. Never combine aggregate back and regional totals into extra physical sets.

## Acceptance on both clients

For each correction compare the same saved gym through editing, preview, Today, issue, logger and cold reopen. Verify station, attachment, loading direction, per-hand versus total units, achievable weight, exercise ID, rest, duration and direct credit. Preserve exclusions, exact anchors, locked variants, personal definitions, manual loading and session-only swaps. Unknown equipment can prompt confirmation. Changing stations must invalidate stale load proposals without deleting history.

Test legacy import, disabling and reenabling stock, explicit empty attachments, custom station names, two same-name stations, fractional increments, unit changes, offline retry and Undo. Preserve the selected 60–90 range separately from exact limits. Record expected and observed outcomes, first divergence and revisions in the existing register. Keep UI and engine evidence separate.
