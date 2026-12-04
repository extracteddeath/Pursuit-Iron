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

## UI / UX acceptance contract — approved 2026-12-02

Engine-first implementation, then cohesive existing-screen integration on web and native. Ordinary progressive overload is included in every training mode; do not market it as the defining benefit of Auto Coach. Auto Coach differentiates itself through evidence-based programming decisions, recovery, exercise/phase recommendations and a readable explanation of why the coach is maintaining or proposing changes. Guided uses the same continuous engine without delegated decisions unless the athlete enables the individual permission.

| Surface | Required behavior |
|---|---|
| Onboarding | One choice between Program, Training Cycle, and Continuous Training. Explain Guided vs Auto Coach by coaching authority, not progressive overload. Present presets and permission editing before creation. No forced coach opt-in. |
| Program / cycle creation | Use the same mode picker and normalized preference schema; preserve goal, split, days, time, equipment, strength choices, focus, volume, recovery preferences and exercise retention. Continuous creation previews first block plus explicitly provisional direction. Do not pretend future adaptive blocks are committed. |
| Auto Coach / Continuous settings | Display actual selected preset and each of six editable permissions, including customized combinations. Changes are reviewed metadata-only operations; future programming changes are separately reviewed. Allow switch both directions with no restart. |
| Home / Today | Show current coach state and actionable next review, not redundant progress indicators. Collecting evidence, maintaining plan, recovery review and athlete attention are distinct. Never label no history as good recovery. |
| Plan | Execution-focused current and upcoming scheduled workouts, clearly distinguish issued vs planned vs provisional forecasts. Show concise coach rationale when relevant to today's session. |
| Program | Programming-focused block/cycle comparison, week volume and exercise coverage, permission summary, review changes, retain exercise controls. Show how proposed adaptations differ from existing plan. |
| Progress / history | Distinguish actual logged performance from planned forecasts and coaching recommendations. Show supporting weeks/observations and changes accepted, declined or deferred. Do not count extensions as straight working sets. |
| Review / Optimize / Refresh | Same exact reviewed candidate and scope; no redundant regeneration or invisible approval. Permission-denied and insufficient-evidence states have useful explanations. User can direct otherwise locked choices explicitly. |
| Legacy migration / restore | Preserve identity, history, existing preferences, old mode metadata, issued and planned weeks. Review actual legacy mapping; no duplicate programs or mode toggles that silently change programming. |
| Responsive / native | Same information hierarchy on Android phone, desktop, dark/light, accessible controls and stable layout. Web preserves existing screens outside explicitly approved continuous-training integration; Kotlin uses Compose Material 3 Expressive. Verify real mobile journeys from onboarding through completed workout, coaching review, settings change, renewal and cold reopen. |

The initial isolated coaching assessment evaluates two completed productive weeks with complete verified receipts, compares actual reps and effort against issued prescriptions, refuses interrupted or insufficient evidence, and offers recovery/volume review only for repeated broad hard misses and enabled permissions. This is a conservative provisional threshold policy, not a final individualized fatigue model. The shared mode view must reject stale or unrelated assessment results. No UI claims that an assessment has changed a plan: suggestions require a separately validated candidate and exact approval. Coach authority and athlete consent are distinct. Next: verified chronological receipt binding, recovery response, actionable candidate generation and review, history-derived load continuity, automated renewal with scoped approval, rolling archival, integration and comparative benchmarks.

## Implemented isolated checkpoints

- Adaptive phase rotation v1: approved goal and reviewed block lengths, completed productive duration, same-phase recent verified training and stable strength exposures. Automatic construction uses the selected next phase, not the caller's proposed phase. Independent post-construction anchor and dose checks. High-volume ULPPL fixture actual hypertrophy exit 135 sets, strength 116/129/135, four strength exposures and no single-set rows (workflow 47005822881). A one-week peak exit still needs an athlete review; event-driven taper and individualized block length not implemented.
- Rolling history: immutable completed blocks, active window <=104 weeks, monotonic absolute ordinals, no duplicate identities; renewal test reaches week 210 with all 106 earlier weeks archived and retained. Logical in-memory representation only; database segmentation, backup and archive-aware Optimize/Refresh/Restart/Duplicate still require integration.
- Renewal decision layer: recovery before phase advancement, fresh completed recovery evidence before restoration, Guided can maintain exact roster and workload without delegated volume authority. Active workout and unfinished boundary lock, missing template/evidence returns reason. No background scheduling or implicit apply.
- Exact transaction contract: detached read and atomic compare-and-swap of revision plus canonical workspace fingerprint; durable operation ID journal, retry of identical commits, conflicting ID refusal, scoped latest inverse with monotonic plan revision and no undo after any training/history change. In-memory adapter tests only; production IndexedDB/native storage adapter, transaction failpoint tests on actual persistence, backup/reopen and journal archival required.

The verified isolated tests are not production parity, UI acceptance, or comparative performance certification. Do not deploy until every release gate is passed.

## Scheduling choice — applies to every training mode

User requirement: irregular availability must not force a strict calendar. Flexible (recommended/default when no dates explicitly requested) is a sequential undated workout queue; no overdue or missed labels merely because time passes. Planned training frequency describes intended split/dose, not an attendance deadline. Train next when available. Recovery spacing is advisory in flexible mode; explicit skip remains available for the next session, never inferred. Strict calendar is opt-in, uses athlete-local civil dates, supports move/shift/skip and validates dates/order/spacing. Mode changes review only future unissued dates; keep completed/issued history, exercise prescriptions and stable identities. Active issued workout locks changes. Continuous renewal appends undated sessions in flexible mode, including approved split changes. Historical strict calendar records without a mode field are interpreted as strict, not silently migrated.

UI: onboarding and creation include Flexible / Scheduled choice independent of Program / Cycle / Continuous and coaching preset. Settings allow switching without restart; Today flexible shows Next workout rather than overdue, calendar/log shows actual performed dates, no automatic missed markers. Days off and gaps alone are not negative progression or fatigue evidence; no forced catch-up, phase advancement, set reductions, or deload merely from calendar lateness. Assess actual completed work and duration when interpreting weekly dose; long gaps may warrant explicitly reviewed readiness/load recalibration, not punishment. Issuance/completion integration and actual-date migration remain next gates; keep legacy plans without a calendar undated until their adapter maps the scheduling preference. Kotlin must mirror this behavior and tests.
