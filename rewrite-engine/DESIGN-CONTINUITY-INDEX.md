# Pursuit Iron — design continuity and feature ownership index

2026-12-09. Navigation index and decision recap, not a new design approval, implementation claim or release authorization. Do not supersede source requirements with this summary. All approved feature groups remain in scope except explicit user-authorized deferrals recorded in their source contracts. When a later explicit athlete instruction conflicts with an older spec, preserve the later instruction, document the conflict and keep the unaffected requirements.

## Source of truth

- [Material 3 Expressive frontend rewrite](M3E-FRONTEND-REWRITE.md): binding frontend implementation spec, screen journeys, component contracts, native mapping, accessibility and chronological decisions. Read the later **User-approved workout preservation scope** and subsequent original-workout refinements before editing Workout. Earlier exploratory workout redesign is not the active instruction.
- [Approved feature register](APPROVED-FEATURE-REGISTER.md): F01–F22 behavior and acceptance requirements, not proof of completed implementation.
- [Executable frontend crosswalk](m3e-frontend-contract.mjs): route and feature ownership/command coverage; a mapped command is not end-to-end acceptance.
- [Release acceptance ledger](release-acceptance-ledger.md): historical exact-head evidence and outstanding gates. Later exact-head workflow logs may supplement it; never infer full parity from isolated successes.
- [Product design system and UX specification](../docs/design/PURSUIT_IRON_DESIGN_SPEC_V1.md), [design system](../DESIGN_SYSTEM.md), [interaction standard](../UI_INTERACTIONS.md), and [original update plan](../NEXT_APP_UPDATE_PLAN.md): original design intent, interaction inventory, component continuity and established behaviors. Use the newer rewrite route map and explicit later decisions where they differ.
- [Engine channel lifecycle](ENGINE-CHANNEL-LIFECYCLE.md): simple reviewed update/restore and stable-first release; experimental channels remain deferred under the December 6 approval.
- [Continuous policy](continuous-policy.mjs), [renewal orchestrator](continuous-renewal.mjs), [browser renewal inputs](browser-renewal-inputs.mjs), [training screen command boundary](browser-training-screen.mjs): executable contracts, not separate UI-side policy.

## Continuous Training — Auto Coach and Guided (Endless)

The December 3 agreed direction combines Endless and Auto Coach into one continuous lifecycle, shared construction, progression, dose, history, and renewal. Guided and Auto Coach are editable presets, not separate engines or permanent modes. Existing Endless maps to Guided only through a reviewed migration preserving source identity/history and exact intent. Existing Auto Coach maps to Auto Coach with reviewed permissions. Do not assume additional permissions from a legacy mode label.

- **Guided / Endless:** keep generating ongoing training blocks; user directs changes. All six coaching permissions default off.
- **Auto Coach:** use completed comparable evidence to recommend volume, deload/recovery, exercise and phase changes; these four permissions default on. Split and frequency changes default off. All six are independently editable (volume, deload, exercises, split, phase, frequency). A preset does not authorize editing issued or completed training. Permission is not approval of a specific proposal.
- **Creation:** goal, experience, training days and time, stable split, equipment/gym, muscle priorities, lift preferences/restrictions, progression, pairing and phase strategy; review actual exercise, set, dose, time and intensity output before one creation commit. Shared standard/cycle/continuous construction quality.
- **Training:** Today owns the next action and Start/Resume; Plan owns schedule/execution; Program is the canonical editor and links to the Coach workspace. Workout logging is the same original-derived single-exercise interface, not a separate coaching logger. Home/Today and Plan must agree on the active program and next session.
- **Coach:** current phase/week, boundary and next action, planned vs observed evidence, permissions, saved preferences and future intent. Review the exact proposed changes, required anchors, direct dose and exercise prescriptions, why maintenance/recovery/restoration/phase advancement is appropriate, and evidence limitations. Permit cancellation without mutation; commit only the exact reviewed proposal, with safe undo where supported. Renewal is automatic evaluation and generation at the eligible boundary, not silent approval or unattended mutation. Do not infer that a refusal or unsupported unchanged response is successful reconstruction.
- **Future preferences:** expose supported choices with reviewed save/edit/discard; queue for the next eligible boundary, not rewrite current prescriptions. Independently compile/audit actual future programming, disclose exact changes and protected work, then require separate boundary consent. Unsupported fields remain a visible gap, not fake editable controls.
- **Optimize/Refresh:** same shared authority and programming quality for new, fixed, custom, migrated and continuous programs; protect manual edits, history, completed/issued weeks and exact load/stock continuity. Show eligible scope, differences, version/no-op outcome, reasons, and undo when supported. Genuine independent reconstruction may return unchanged; unsupported/refused is not equivalent.
- **Schedule and recovery:** optional strict dates, flexible sequencing, missed workouts, shortened sessions only from feasible reviewed work, event/taper timing, interruption recovery and immutable history. Never catch up through overload or change actual dates for a forecast.
- **Progress and Settings:** evidence belongs in Progress; coaching choices and other preferences have discoverable settings links to their canonical owner. No duplicated training writer. Offline restore must retain exact continuous intent, authority, histories and queued preferences where verified.

## Whole-app feature crosswalk (F01–F22)

Use the full feature register for detailed subrequirements and explicit completion gates.

| Canonical UI ownership | Relevant feature IDs | Design checks |
|---|---|---|
| Today and Plan | F01–F04, F12, F15, F17, F19 | Next workout, game plan, phase/week, calendar, preview, Start/Resume, distinct Plan and Program roles |
| Program / creation / comparison | F01–F05, F09, F11–F15, F17, F19 | Full builder, stable splits, individualized dose, reviewed roster/progression/pairing, block comparisons, Optimize/Refresh/restart/duplicate, visible refusal and undo |
| Coach deep route | F02–F05, F07, F09–F13, F15, F17 | Continuous presets, boundary decisions, evidence, exact review, future preferences and permissions, no competing editor |
| Workout / completion | F05–F10, F12–F16, F18 | Original 1111 layout and interaction order, full-width set rows, underlined exercise-count reorder affordance, labeled tools, inline history and plate breakdown, compact RIR/steppers, timers/wake-lock, actual work and notes |
| Progress / history | F02, F05–F07, F11, F14, F16–F17 | Actual vs planned, direct vs credited, exact equipment scope, independent PR metrics, history correction and comparisons, no fabricated data |
| Exercises | F05, F07, F13–F14, F16–F17 | Catalog, search, variants, favorites, setup and history, ranked swaps and exercise goals, stable identities |
| You / Settings | F04, F08, F13–F16, F20–F22 | Organized settings, gym/stock/units, workout preferences, accessibility, appearance, engine upgrade, backup/restore and diagnostics |
| All routes / platform | F16, F20–F22 | Offline-first, responsive Material 3 Expressive, one data authority, durable history, safe migration, performance, Kotlin parity with no JS fallback |

## Active delivery constraints

Production reference build 1111; frozen draft PR 1334; isolated development branch only. No deployment, APK or production migration authorization. Preserve original workout hierarchy; Material 3 Expressive redesign remains appropriate for non-workout surfaces. Later instructions for labeled tools, flat full-width rows and minimal redundant controls take precedence. All original and approved feature behavior must be inventoried before release, not removed because an isolated test passed.

At source checkpoint 95d36c3a5074089de49d0f353034bc9153d68717 the mounted full phase-chain test is newly expanded, not accepted: workflows 48402830846 and 48402830903 must be resolved on that exact head. Prior dd619fbb accepted five workflows including 20+1 actual phase test workouts, 128 exercise disclosures, 106-workout rolling recovery and 120-set high-volume maintenance. Do not treat this documentation index as acceptance of any pending workflow or change in engine behavior.

## How to continue

Before any UI change: inspect the canonical route and original behavior, read the full feature IDs, check the latest explicit decision in the rewrite spec and current evidence. Preserve approved design and programming behavior, resolve confirmed failures and advance substantive gaps. Before release, record each subfeature as implemented and actually verified or explicitly deferred by the user; the existence of this index does not prove exhaustive historical capture or completed parity.
