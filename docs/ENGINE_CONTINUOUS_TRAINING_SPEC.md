# Continuous Training — shared web / Kotlin engineering contract v1

Decision approved 2026-12-02: consolidate Endless and Auto Coach into one continuous training system. Guided and Auto Coach are editable permission presets, not separate constructors or persistence modes. Fixed programs and cycles remain available. The eventual UI offers one Continuous Training entry, with preset selection and six independent permissions. Do not remove old entry points until compatibility migration and mobile verification pass.

| Authority | Guided default | Auto Coach default |
|---|---|---|
| Adjust programmed set volume | off | on |
| Insert recovery/deload | off | on |
| Change exercise selection/order | off | on |
| Change split/day intent | off | off |
| Choose a different phase | off | on |
| Change weekly frequency | off | off |

Normal earned weight/rep progression is shared and unaffected by these switches. The presets are not restrictions on explicit athlete choices. User-directed changes may be reviewed even when the corresponding delegated authority is disabled. Neither preset implies approval to persist a proposal, modify completed/issued work or override protected exercises/manual targets. Permission changes are metadata-only transactions, with no regeneration of already planned work. Split/frequency changes require both semantic topology checks and permission or user direction.

## Canonical operations

- create_continuous: same automatic/explicit cycle constructor used by fixed programs.
- configure_continuous: exact approval of configuration changes, preserving plan ID, all weeks, history and preferences.
- migrate_continuous: adapter maps legacy Endless to Guided, legacy Auto Coach to Auto Coach. Preserve actual legacy settings, explicit permissions, source identity, schedule, historical receipts, issued work, authored prescriptions and existing blocks. Mapping must be reviewed; no guessed permissions. Legacy mode fields retained until certified migration; unknown legacy fields not discarded.
- advance_continuous: completed boundary only. Reconstruct prior planned executable exit dose from actual exercise rows/current catalog, independently from cached totals. Use that predecessor before constructing next blocks. Preserve every previous week byte-for-byte; append new stable identities. Check permissions for every transition, protect exit-week retained choices in every new week. Proposal fingerprint includes source revision, workspace revision, exact candidate, permission evidence and diff. Apply requires matching approval and a storage compare-and-swap transaction.

## Boundaries and next requirements

The first web authority implements normalized-record migration and reviewed append only, not actual legacy schema migration, date-aware issuance, automatic renewal or recovery inference. A permission is not observed adaptation evidence. Actual completed receipts, interruptions, pain/readiness, event calendar and recovery response must be validated independently before coach-directed changes can be attributed to evidence. A recovery week is not the baseline for subsequent productive work: use last appropriate productive predecessor, account separately for the recovery interval. Implement approved future-phase preferences and explicit deload removal; distinguish preview from issue. Bounded current plan horizon (104 weeks) needs archival/rolling continuation without losing any historical identity. Renewal policy, advance/reschedule/missed-workout behavior, active-workout locks, undo and offline persistence must be tested before replacing legacy behavior.

Kotlin implements the same typed permission keys, presets, transition decisions, fixture inputs and exact ownership/revision rules using native Kotlin only. Share behavior, not JS execution. No release, merge to main, APK/AAB or submission until full parity, migration, quality, performance and browser/native acceptance gates pass.
