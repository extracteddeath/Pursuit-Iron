# Offline-first coaching acceptance contract

Status: requirements, not a claim of completed implementation.
Applies to the native Kotlin engine and independent web rewrite. All release freezes remain active.

## Authority and data

- Core creation, scheduling, workout execution, timer, load selection, PR/plateau calculation, coaching review, optimization, history, analytics and local restore must operate without network access, remote AI, subscription validation or external fitness APIs.
- Bundled, versioned exercise catalog and reviewed programming policy; deterministic calculations over explicit athlete preferences, actual logged sets/reps/load/RIR, completed timestamps, equipment identity and increments, and optional user-reported discomfort, soreness, recovery and exertion.
- Local history is authoritative; derived summaries are rebuildable. Preserve immutable issued targets separately from actuals, and use atomic writes, replay, explicit edit/undo, versioned schema migrations and durable backup/restore.
- No silent fabricated measurements. e1RM, fractional credit, fatigue budgets, and proposed productive dose are explicitly estimates or coaching policy. Never claim measured muscle growth, neurological fatigue, exact recovery time, precise individual MRV/MEV, injury diagnosis or true RIR from logs alone.
- Missing evidence stays missing. Use conservative policy defaults or request explicit review; do not invent readiness, volume tolerance, sleep, or equipment capacity.
- Optional future integrations must be additive and not prerequisites. No remote model needed for explanations: use structured decision codes, observed input values, and local templates.

## Feature gates

1. Volume: independently count direct and fractional regional work; track observed tolerance within bounded coaching rules. Adapt only on repeated comparable observations and preserve productive floors, time and recovery caps.
2. Exercise effectiveness: compare within stable exercise/equipment identities and comparable prescriptions; record athlete-rated stimulus and discomfort only as subjective feedback. No causal hypertrophy ranking from tonnage.
3. PRs and plateaus: separate actual load, reps-at-load, load-at-reps, workload, e1RM and effort markers; treat changed prescriptions, partial sessions, recovery and temporary loads appropriately. Plateau is a review candidate, not a diagnosis.
4. Recovery/deload: infer possible need from repeated trends and optional self-reports; no hard claim of physiological readiness, no automatic increase or deload from a single missed rep. Preserve choice and restoration baseline.
5. Adaptive rest and live fatigue: use elapsed times, completed set performance, role and effort. Recommend bounded rest changes, preserve exact technique/superset protocol, never fabricate actual start times. Offline timer uses local deadline and suitable monotonic clock on native; handle process death, clock changes, permission denial and screen lock explicitly.
6. Exercise order, weak points, missed workouts: bounded local constraint solving; preserve anchors, authored finishers, split choice, history, direct dose and realistic available time. No unreviewed catch-up overload.
7. Amplifiers: explicit provenance, phase, exercise, effort, time, fatigue, dose and inventory gates; separate extensions from straight sets; explain rejection and removal; preserve compatible authored choices.
8. Analytics: separate measured work from modeled estimates; label coverage, units, exercise identity, and uncertainty. Efficient indexed history queries; no network-dependent charts.
9. Explanations: deterministic local evidence and reason codes; show what changed and why, with exact before/after; explicit review for ambiguous or consequential changes.

## Release verification

- Native installed build in airplane mode, from cold launch and after restart: create program/cycle, schedule/reschedule, issue and log workout, run timer/amplifier, complete, reopen, PR/plateau, optimize/refresh, edit history, backup and restore. No network request needed for these operations.
- Web installed/cached offline path: after initial installation of assets, exercise same core journeys without network; first-time online installation is distinct from offline operation.
- Compare identical local input/history across web and Kotlin for deterministic decisions, ledgers, reason codes and persisted outcomes. Account for explicit platform timer behavior differences.
- Measure generation and long-history latency/memory on target mobile devices, including corrupted or partial data, concurrent writes, clock rollback, and interrupted persistence. Document any unsupported feature rather than fake results.
- Verify real high-volume SekuFit-shaped cycles and retained amplifiers through Optimize/Refresh; existing green unit tests alone do not constitute offline acceptance.
