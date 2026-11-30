# Production engine map

Current production training behavior remains M234, app 4.0.0 build 909, Pursuit Engine 0.65.9. M235 verifies that behavior line. M236–M264 are assurance, history-ownership, packaging, and internal-ownership simplifications. M265 moves interactive generation to a worker and restores the next-block/cycle-advance UI routes, without changing the authored build or training model version. The maintained source is the JavaScript in this repository. `RELEASE_MANIFEST.json` certifies the actual runtime and UI files. Historical TypeScript claims and development scripts are not the source of this release. The unreferenced historical root `app.js` bundle has been removed; the production entry is `modules/main.js`.

## Unified programming contract — Build 1078 follow-up (proposed, not certified)

**Reference:** Build 1078, merge `8f0573fa066561b96eda4518f53cb6ebe8adcc3a`,
PR #1243. Implementation and acceptance tracked by #1245 / PR #1246.
This is a behavioral redesign of the existing engine, not permission to
build a second JavaScript engine or overwrite the independent Kotlin runtime.
Existing immutable requests, issued sessions, actuals, manually owned fields,
historical policy versions and protected migration receipts remain authoritative.

### One lifecycle, one plan-quality policy

```mermaid
flowchart TD
  A[Creation / Auto Coach / Optimize / restart / rollover] --> B[Resolve athlete intent and effective saved constraints]
  B --> C[Immutable phase-specific request and evidence]
  C --> D[Allocate strength claims and useful muscle dose]
  D --> E[Realize eligible movements and sets]
  E --> F[Phase-aware set and movement consolidation]
  F --> G[Audit actual executable weeks, recovery and clocks]
  G --> H{All hard contracts satisfied?}
  H -->|Yes| I[Review exact proposed difference]
  H -->|No| J[Explain constraint conflict without changing saved state]
  I --> K[Owner-fenced atomic apply or fresh creation]
  K --> L[Plan / Today / Workout / History use canonical cells]
```

| Boundary | Existing owner | Required behavior |
| --- | --- | --- |
| Athlete intent | app-shell-adapter, prescription, cycle setup drafts | Explicit pressing movement selection separate from strength priority, exact/minimum exposures, avoidance, focus/reduced muscles, time, equipment, barbell cap, supersets. No silently inferred conflicting lift. Preserve config through preview, save, refresh, rollover and restart. |
| Schedule and permissions | topology, cycle-runtime-adapter, effectiveRefreshRequest | Saved weekday/day identity and day-specific contracts own execution. Exercise adaptation and split adaptation are separate visible choices; default fixed split remains fixed. No implicit reschedule. |
| Candidate planning | generate, allocator, realizer, capacity-generation | Same normalized request, phase, evidence, policy and deterministic seed produce equivalent quality across modes. Required claims precede optional dose. Bounded search and deterministic tie breaks; report actual accepted seed and capacity adjustment. |
| Productive volume | prescription, realizer-fragment-repair, volume-repair, public-mev | Optimize working sets, actual direct and fractional dose, functional coverage, movement complexity and session minutes together. Favor adding useful sets to an existing eligible visit before opening redundant new visits. |
| Phase continuity | phase-transition, cycle-runtime-adapter | Use actual preceding executable exit or completed history, never a synthetic predecessor. Same-phase refresh is not a transition. Strength preserves productive practice and useful accessory dose; peak tapers working sets progressively, without imposing previous phase's roster size. |
| Review and persistence | program-refresh-review, program-review, training-domain transactions | Fresh generation and Optimize share candidate quality; Optimize alone adds ownership fences. Separate current/remaining upgrade, independent copy, immutable completed training. Atomic selected-only bulk, owner/receipt checks, durable retry, cold reload and undo. |
| Projection | shell-projection, workout-runtime, workout-history-adapter | Canonical working-week cells and factual history; same targets, sets and durations on every surface. No second prescription writer, no fabricated actuals or loads. |

### Decision ordering

1. **Hard constraints:** equipment and physical loading, actual calendar and
   per-day time ceiling, recovery constraints, explicit avoidance, locked
   topology, required lift exposures and explicitly selected pressing
   movement, protected identity/ownership. If impossible, explain which
   constraints conflict; do not substitute silently.
2. **Minimum productive work:** muscle-specific direct/fractional floor and
   functional coverage; actual strength practice; do not count warmups or
   technique extensions as ordinary working sets. Respect phase-specific
   target/ceiling and individualized recovery. Floors are provisional training
   estimates, not proof of personal response.
3. **Marginal stimulus per unit cost:** prioritize focused muscles and
   exercise quality; compare another set on an existing movement against
   opening a new visit using dose, fatigue, setup/rest time, joint stress,
   recovery and anatomical coverage. Distinct curl biases, wrist actions,
   row/pulldown and hinge/curl are not redundant merely because they train
   the same broad muscle. Preserve authored finishers and retained choices.
4. **Complexity and continuity:** penalize excessive new setups, one-set
   fragmentation and abrupt phase changes. Preserve proven exercises when
   useful; do not carry a hypertrophy exercise-count target into peak.
   Same-phase/continuous refresh must retain protected roster and groups.
   On a five-day 60–90-minute plan, typical review ranges are 5–8 movements
   in hypertrophy, 4–6 in strength, 3–5 in peak. These are investigation
   thresholds, not universal caps or excuses to violate dose/ownership.
5. **Audit and explain:** audit the realized base and all executable work
   weeks independently. Explicit recovery/deload weeks are separate. A
   passing audit alone is insufficient: compare actual weekly useful dose,
   strength exposure, duration, exercise count and one-set distribution
   against matched fresh and refreshed plans.

### Pressing preference contract

Coach selects / Overhead press / Incline bench / Flat bench must be offered
before generation regardless of opening phase. A bench replacement is not
merely removal of overhead strength priority: the replacement must be present
in eligible executable pressing work in hypertrophy, strength and peak,
without an unwanted compound overhead press. Side/rear-delt isolation stays
eligible. Where flat main bench plus an incline secondary exposure is selected,
preserve the main/secondary distinction, exact requested frequency and
equipment eligibility. A named lifting system with mandatory overhead press,
unavailable selected equipment, conflicting explicit strength priority or
insufficient compatible days requires an actionable review; no fallback
pretending to satisfy the selection. A user-specified pressing movement must
not be lost in candidate ranking, later repair, projection, locked-roster
retarget or refresh. Do not apply new preferences retroactively to historical
or manually protected slots. Existing plans without the new setting retain
their historical semantics. The current implementation is not yet certified.

### Implementation and acceptance sequence

- [ ] Reproduce and classify Build 1078 failures with saved-shape fixtures,
  including active SekuFit strength and future peak. Obtain actual redacted
  calendar/phase/receipt evidence if available; otherwise explicitly mark
  personal-plan verification incomplete. Never fabricate a saved backup.
- [ ] Make athlete pressing intent a shared validated request and audit
  contract. Exercise all three choices on five-day powerbuilding ULPPL and
  PPLUL, standard/custom/Auto Coach, with adaptation on/off, exact weekly
  exposures, missing equipment, manual locks and every executable phase.
- [ ] Consolidate the existing phase capacity and volume repair owners.
  Profile actual rejected candidates and repair hot spots; preserve
  deterministic replay and independent audits. Reject needless fragmentation,
  retain useful volume, and compare all work-week set/visit/time distributions.
  Do not simply lower targetExercises or delete exercises until a test passes.
- [ ] Reconcile fresh/Optimize/Auto Coach phase generation and quality
  objective. Matched seed/config/equipment, same pre-phase evidence and
  permissions; separate true historical ownership and measured response
  differences. Assert exact same intent and comparable productive outcomes,
  not byte equality of distinct owner IDs or historical data.
- [ ] Exercise in-place remaining and whole-cycle upgrades, selected-only
  bulk, completed predecessor, failed durable save, retry, undo, reopen,
  no-op/version discovery and independent copy. Show exact blocking reason
  rather than an inert action or persistent stale banner.
- [ ] Browser: all relevant creation/preview/Plan/Program/cycle/Auto Coach/
  Optimize routes, adaptation choices before long list, pressing selection,
  keyboard, 320/393px, enlarged text, light/dark, actual captured screenshots.
  Reuse shared Material 3 primitives and respect source/CSS debt gates.
- [ ] Freeze and compare exact Build 1078 reference, historical goldens,
  independent source and all seven browser shards, matched cold/warm
  performance, full exact-head production gates and deployed byte identity.
  Report unresolved limitations rather than weakening assertions.
- [ ] Carry the behavioral contract into the existing Kotlin owners and
  versioned parity ledger under #557 after verified web release. No APK/AAB
  until full native UI lifecycle acceptance; submission freeze remains.

The first candidate's regression actually failed because the selected incline
movement was missing from the executable hypertrophy week. This is a real
release blocker, not a flaky test. UI debt gates also caught the new inline
App card; resolve shared presentation ownership without relaxing budgets.
Do not publish a new engine version until behavior, migration and release
evidence pass. Do not replace the functioning history, progression, catalog
or persistence architecture wholesale just to make planning more coherent.

## Canonical computation and independent audits

Current behavior line: M234, Engine 0.65.9, with M228–M235 fully verified. M236–M237 consolidate and harden verification/CI; M238–M244 tighten authored-day and revision ownership for persisted history; M245–M248 reduce the standalone engine to one export authority and one exporter entrypoint; M250 removes duplicate repair-side eligibility/identity rules in favor of the canonical ranking owner; M251 gives shell comparable/reference lookup one revision-normalized history pass; M252 applies the same single-pass ownership to custom-program history while retaining cross-program history as reference-only; M253 reuses one scoped history/stall context throughout each adaptive progression-style decision; M254 lets each generated-program suggestion reuse one revision-normalized history object for both latest/reference selection and full history analysis; M255 reuses one canonical revision set across effort calibration and per-muscle recovery fitting within the same readiness calculation; M256 carries the same suggestion-level history context through the semantic starting-reference fallback; M257 makes exercise records and chart series consume canonical persisted revisions instead of stale raw duplicates; M258 applies the same revision ownership to milestones and level XP so superseded edits cannot inflate lifetime progress; M259 makes Log search and month/cycle grouping consume that same canonical revision view; M260 makes plan-week completion count distinct canonical workouts only after each row resolves to an authored program day; M261 applies canonical revision ownership to weekly recaps, PRs and logged muscle/regional dose, and removes 97 unused domain import bindings; M262 applies that same owner to strength-score maturity, strength trends and bodyweight-versus-training attribution. `modules/engine-api.js` is the shared production API. The UI imports training calculations and domain transactions from it; it no longer contains their implementations. `modules/training-domain/` contains catalog, record migrations, program transactions, prescription/loading coordination and historical analytics. These are maintained source modules, not generated files. React, DOM, storage I/O, notifications, audio and rendering remain UI-side concerns.

`engine-lab/canonical-export.mjs` copies the transitive production dependency closure of the single canonical root, `modules/engine-api.js`, byte for byte into an independent Node package with no exporter runtime dependencies. `modules/engine-shell.js` remains reachable through that API and is retained as a compatibility subpath, not a second engine authority. It extracts zero App.js declarations and bundles no UI source, duplicate verification references, or milestone reports. Coverage schema 2 and snapshot hashes certify copied engine-source identity. `engine-lab/verify-parity.mjs` compares the standalone package with the production canonical API before publication, so integration evidence is verified without carrying the 2+ MB UI source inside the engine artifact. `verification/m228-canonical-boundary-test.mjs` independently compares sessions, weekly prescriptions, volume and scheduling against 13 Build 816 golden scenarios.

M362 retires the duplicate computation re-exports from `App.js`. UI components import calculations from `engine-api.js`; computation verification imports that API directly. App exports only UI verification seams. The exporter copies eligible semantic tests byte for byte without rewriting App paths, and parity runs without loading React. Saved-data migrations remain in their maintained domain owners.

## Generation and authority

`modules/main.js` mounts `App.js`. Interactive creation, rebuilding, reset-to-original, conversion, standalone continuation, and cycle advancement use `generation-runtime.js` to submit an immutable request to the module worker in `generation-worker.js`. That worker delegates the five supported operations to `modules/engine-api.js`; creation and rebuild still use `generateNextProgramForShell`, and cycle creation still uses `generateNextCycleForShell`. Training policy and audits remain canonical. The browser import map resolves React and icons only: it no longer substitutes an alternative engine adapter. Node verification therefore exercises the production adapter.

```mermaid
flowchart TD
    A["Goal, time, equipment, priorities"] --> B["Canonical shell adapter"]
    B --> C["Capacity attempts"]
    C --> D["Allocate and realize sessions"]
    D --> E["Transactional repairs and final audit"]
    E --> F{Passing plan?}
    F -->|Yes| G["Executable weekly cells"]
    F -->|No| H["Refusal with recovery suggestions"]
    G --> I["Program, Home, Workout"]
```

The selected time band is capacity, not a quota. `capacity-generation.js` tries the requested seed first, then a bounded deterministic seed family. If necessary it reduces optional exercise density or the lower time-band edge; the selected maximum remains intact. Every accepted candidate passes the normal engine audit. The actual seed, request, and capacity adjustment are stored for reproducibility.

Within `generate.js`, muscle prescriptions and strength claims feed a provisional allocation and split topology. Actual strength anchors are realized before residual muscle allocation is recalculated, avoiding a circular estimate of how much time and muscle work the anchors consume. The realizer selects eligible exercises and prescriptions, sequences sessions, and protects structural intent. Later changes are evaluated as whole-program transactions; functional coverage, focus, recovery, arm coverage, and recoverable-dose repair cannot simply bypass the arbiter.

| Responsibility | Production source |
|---|---|
| Shell configuration, stable identities, equipment mapping, cell ownership | `app-shell-adapter.js`, `shell-equipment.js` |
| Time bands and deterministic attempts | `capacity-policy.js`, `capacity-generation.js` |
| Experience, phase, goal, priority, and capacity dose model | `prescription.js`, `config.js`, `phase-policy.js` |
| Strength-aware allocation and split/day contracts | `allocator.js`, `topology.js`, `focus-intent.js` |
| Exercise catalog and selection | `exercise-db.js`, `extended-exercise-catalog.js`, `exercise-selection-intelligence.js` |
| Realization, clock estimates, order, pairing, useful work | `realizer.js`, `exercise-economy.js`, `setup-economy.js`, `techniques.js` |
| Set events and muscle accounting | `events.js`, `ledgers.js`, `public-mev.js` |
| Final acceptance and conservative repair | `generate.js`, `arbiter.js`, `dose-reconciliation.js`, coverage/recovery modules |
| Shared lookup indexes and memoized candidate evaluation | `engine-context.js` |
| Rationale and prescription-method selection | `explainability.js`, `progression-style.js`, `method-policy.js` |

Paths in this table are relative to `modules/next-engine/`. `coach-regression.js` remains production code because the arbiter calls its objective guardrails. The higher-level verification oracle lives in `verification/coach-quality-oracle.mjs` and is not precached.

## One writer per prescription field

`nextEngine.program` is the audited base-program snapshot. `nextWeekPrescriptions[day:slot][week]` is its executable projection, including phase modulation and a requested recovery week. All generated-plan surfaces resolve through `getNextShellCell`.

| Data | Owner and purpose |
|---|---|
| Automatic sets, reps, RIR, rest, role, technique, progression style | Generated week cell, with immutable engine fallback |
| `overrides` identity metadata | Maps the visible slot to engine/shell exercise IDs |
| Explicit prescription edits | Per-field `prescriptionOwners: user`; manual plans seed editable fields as user-owned |
| `progStyle` | Explicit lifter method selection; automatic methods remain in engine cells |
| Pending workout input | `valueOwner: prescription` follows the current target; `valueOwner: user` preserves typed input |
| Completed logged sets | Historical performed values, with per-exposure prescription/effort provenance on new logs; preserved across edits, restore and tuning |

Generated values must not be copied into overrides as a second writer. Volume repair refuses to change user-owned sets. `commitProgram` resolves the next object once and writes that same object to open and saved state. Stale historical `auto` booleans do not override current field ownership.

`workout-runtime.js` builds runtime targets and reconciles pending input. The shell still owns timers, editable rows, warm-up/plate presentation, and its supported custom/template interfaces. Those pieces are active product behavior, not a second automatic program generator.

After projection, `volume-repair.js` finalizes exact working-week accessory sets against regional floors/ceilings and the executable session clock. Generation, cycle entry/adaptation, history-driven next blocks, and saved-plan Auto-fix share this transaction. The base engine snapshot remains immutable for a week-only correction; strength slots, user-owned counts, and recovery weeks stay protected. Repairs do not create an override mirror. Minimalist guidance uses the existing approach-aware prescriptions and its three-set cap survives weekly modulation and phase retargeting. Unresolved constraints retain an honest partial/unable result. See [M206_WORKING_WEEK_VOLUME_REPORT.md](M206_WORKING_WEEK_VOLUME_REPORT.md).

## History, progression, and cycles

Weekly recaps, logged muscle/regional volume, strength-score maturity, strength trends and score attribution use `normalizeHistoryRevisions` before counting exposures or selecting a date window. A corrected workout replaces its old count, dose and PR evidence even when its date moves across the window. Program-scoped row identities and independent ID-less legacy exposures remain distinct. The training-domain modules import only the named bindings they use, while preserving the existing module dependency graph and evaluation order.

`workout-history-adapter.js` resolves logged exercises from the visible roster and canonical shell cells, including explicit user fields and per-lift methods. New logs retain the actual prescription and whether effort was reported; later edits cannot change those historical targets. Older logs without that snapshot use the current canonical projection, with the existing conservative effort-provenance fallback. Unfinished rows, warmups and technique extensions are excluded from completed working-set evidence. `performance.js`, `loading.js`, `history.js`, `response.js`, and `recovery.js` supply progression decisions and comparable longitudinal evidence. A below-range performance can recommend a load decrease; an incomplete or noisy history is not automatically classified as a real stall.

`phase-transition.js` carries successful/protected exercises and per-exercise evidence into a new phase. Automatic progression selection knows block length and phase; explicit methods remain explicit. `simulation.js` supplies the weekly prescription projection used by production and shares tested progression context with the multi-block simulator.

`cycle-runtime-adapter.js` creates previews through the same passing-plan contract. Adaptive previews transition phases; static previews retarget dosage while retaining exercise identity. Static later blocks then reconcile the exact projected regional dose without replacing the roster. When a real block completes, advancement checks history readiness, can insert recovery from fatigue evidence, and replaces the future preview with a history-informed block. It refuses to replace a preview that already has workout history.

Cycle-wide roster edits remap slot stores by surviving exercise identity before assigning replacements. They preserve each receiving phase's own cells, explicit methods and ownership metadata; they do not copy dose from the edited phase. Volume, loading and history share `resolveNextShellExerciseId`, which also handles previously saved stale propagation metadata without rewriting the backup. Standalone conversion and real block completion consume `captureShellBaseProgram`, a temporary, re-audited live-roster projection. The stored immutable base is not changed into a second prescription writer. `continuationProgressionStyle` preserves explicit global/per-lift methods while leaving Auto eligible for phase/evidence selection.

## Volume has two distinct audits

The arbiter evaluates the realized base program against the coarse muscle ledger and other hard contracts. `volume-repair.js` separately reconstructs the live roster and exact executable cells for every working week. It reports regional dose, including distinct lat/upper-back regions and direct side/rear-delt work, and checks transactional repair against the session clock, protected roles, manual ownership, and the existing audit envelope.

A passing base-engine audit does not imply zero weekly regional guidance findings. Experience/phase/capacity landmarks, fractional secondary credit, and MEV/MAV/MRV values are model estimates. The historical short-session and minimalist discrepancies in [M205_ENGINE_AUDIT.md](M205_ENGINE_AUDIT.md) are repaired for the 13 documented configurations by M206. Other constrained requests may still leave unresolved findings, which remain visible. These models are not individual physiological guarantees.

## Compatibility that still belongs here

- Stable exercise IDs, loading conventions, numeric `engineV`, and nine referenced saved-plan feature gates preserve custom/template schedules and historical display/runtime behavior. Forty unreferenced generator gates were retired.
- Store migrations, history merge rules, user-added slot prescriptions, markerless custom-plan technique schedules, and legacy-first cycle conversion preserve actual user data.
- `legacy-research-data.js` preserves bounded historical trial/rollout records for backups. It imports no engine, assigns no trial, searches no candidate, and controls no workout. Existing archived program metadata is not deleted.
- Historical changelogs, engine descriptions, audit reports, and semantic regression fixtures remain useful records. Unreachable generation code, duplicate object properties, experimental execution, one-time patch scripts, old release writers, and placeholders do not.

## Verification and maintenance

```bash
node scripts/finalize-release.mjs --next-build
node scripts/verify-release.mjs
node scripts/verify-engine-contracts.mjs generation adaptation quality integration
CHROME_BIN=/path/to/chrome node scripts/verify-browser-contracts.mjs workout
```

M360 requires an increasing app build for every changed published release. Use `--next-build` once to prepare a release; ordinary finalization is idempotent. Release CI compares against the PR base/pre-push manifest and rejects changed shipped bytes without a higher build. Local same-build cache assembly below remains supported for development and regression fixtures. Finalize only after intentionally setting the current manifest/profile identity. It hashes current files and rebuilds an exact offline shell from page/manifest dependencies plus certified runtime modules; it never commits or pushes. M263 derives the cache revision from the bytes of every offline asset. A same-build source, CSS, icon or data repair therefore changes the worker and installs into an isolated cache; unchanged finalization is byte-identical. The release verifier independently checks that revision. The active tab retains its old cache until the existing Restart action activates the waiting worker; local training data stays in its existing storage namespace. M264 makes workout-clock restoration use one wall-clock instant and measures paused duration from its fixed pause anchor, preserving exact milliseconds through repeated minimize/resume and reset. `verification/contract-registry.mjs` owns every executable gate exactly once. CI has one release-integrity job, four core-contract groups, thirteen browser contracts executed in four shards, and an independent engine-audit job. Feature branches verify automatically through pull requests only; pushes to `main` verify post-merge, manual dispatch covers intentional pre-PR checks, and branch/head concurrency cancels stale work. Workflows have read-only repository permissions. First-party GitHub Actions are pinned to reviewed full commit SHAs, checkout credentials are not persisted, jobs use the Ubuntu 24.04 runner family, and the browser harness installs from a committed npm lock with `npm ci`. Settings self-test includes the current engine plus its four compatible predecessors; older Next artifacts are counted as archived instead of silently pretending to validate them.

M265 runs interactive generation and the browser self-test’s generation probes off the main thread. The client permits one active job, transports the current exercise catalog and loading/rest owners, preserves typed refusals and recovery suggestions, and terminates computation on cancellation, timeout or worker failure. A later job recreates a failed worker. The app checks request ownership against navigation, programs, history, drafts, custom definitions and relevant settings before applying a result; older work cannot overwrite newer state. The visible build status provides Cancel and Escape. There is no synchronous generation fallback. Headless engine verification still calls the same canonical functions directly.

The offline shell includes both worker modules and the complete canonical engine dependency closure. Full artifact comparisons cover all five operations, with only execution timestamps excluded. Browser tests exercise actual template, standalone-next-block, cycle-advance, conversion and cycle-roll buttons using simulated completed workouts, plus cancellation, duplicate taps, failure/retry, navigation invalidation and installed offline generation. Previously empty Next continuation handlers now dispatch through the worker. Looping imported cycles append a fresh cycle and preserve completed cycle/program/history records.

## Cycle duration authority

`modules/program-duration.js` reads each block length from its saved program by id, with cycle metadata as a fallback. Home, cycle list/detail and Plan use this shared projection, including a separate calendar week for deload. Custom standalone conversion carries the current duration into its entry metadata and planned specification. Settings use one compact numeric field with decrement/increment controls, validate staged input before Save, and preserve three-week and other existing durations. Generated cycle phases display their cycle-owned length without editable duration controls.

## M224 history and percentage contracts

M338: a representative session load is an aggregate, not a prescription for every set. `performance.js` retains each observed set's load when progression is held or only reps advance; explicit earned increases and load corrections retain their existing decision paths. The equipment adapter in `training-domain/prescriptions.js` rounds those targets without flattening them by progression method. A mild miss after 195×10, 200×8, 205×6, 210×5 must not produce four 210-lb sets under a “hold” explanation. The existing resume owner refreshes only provably untouched app-owned prefills, preserving completed/manual/adjusted rows and raw history. M338 replaces M296's assertion that a blocked method change must consolidate all loads upward; complete, comparable method-change recalibration remains explicitly tested. Regression ownership stays in the existing progression-safety, M220 and M224 source/browser suites.

M339 clarifies that classic double progression may deliberately consolidate mixed loads into a conservative common working load. After the existing context, severe-miss and completion guards, the canonical evaluator bounds that load by both the observed load mean and each set-position's estimated capacity at the rep floor and target RIR. This includes the fatigued later sets without adding another fatigue penalty. The load is rounded down to equipment availability and explained as recalibration; it is an estimate, not a guarantee. Productive in-range work with missing effort, noisy high-rep estimates, incomplete/edited/readiness-limited work and percentage prescriptions do not qualify. Dynamic double remains set-specific. A subsequent successful straight-set exposure follows the ordinary rep-building/all-sets-at-the-ceiling load gate. No second history model, rounding owner or adaptation ledger is introduced.

The audit repairs and independent API guide are in [M224_ENGINE_AUDIT_REPAIR.md](M224_ENGINE_AUDIT_REPAIR.md). `history-contract.js` centralizes numeric absence, physical-unit conversion, observed-effort provenance, completed working rows, context, timestamp validation and identity deduplication. Adaptation reports excluded rows rather than allowing one invalid date to suppress usable evidence.

`percentage-protocols.js` owns load/rep waves and capacity adaptation. Preview, the training-max editor and Workout call one executable plan builder. Per-set targets and tier/stage provenance are serialized through the pure `loggedWorkoutPerformance` seam and replayed from history. Explicit user rep/effort edits win; percentages never silently introduce a second set-count owner.

Generation now enforces the final executable weekly clock after dose reconciliation. It can trim engine-owned accessory counts while preserving strength work and manual counts; otherwise it returns an actionable capacity refusal. Remaining regional-volume guidance is reported as partial.

## Preventing duplicated engine authority (cohesion 09)

Use `NEXT_APP_UPDATE_PLAN.md` for the screen-by-screen plus engine simplification sequence. `modules/engine-api.js` and the production `next-engine/` + `training-domain/` modules remain the only decision and record authorities. A UI screen must consume projections for week/day, target RIR/load, volume, shorten-session policy, plan changes, strength scores and revision-correct analytics instead of implementing another calculation. A code consolidation is safe only with independently reproducible parity evidence or a diagnosed and regression-tested correction. Never trade correct user-authored sets, revision provenance, logged effort or interrupted-session recovery for fewer functions. UI-only changes must leave engine runtime files untouched.
