# Pursuit Iron draft checkpoint

Start here for the current pass on draft/m3e-numeric-history-after-b926. Check the remote SHA and issue #1336 before edits. Preserve production 1111 and frozen PR #1334. Native issuance, receipts and crash recovery have a separate owner.

## Acceptance objectives
- Advanced Builder: open Sessions and Direct reference minimums using the native disclosures. Verify off → advisory → review, cold draft, lats/upper back 2/3, block caps 4/5, zero workspace writes before approval, one create write, four audited weeks and empty history.
- Portable Builder: compare real catalog setup alternatives through Gym.confirmSession using the web workload fixture. Chest-supported row accepts dumbbell plus bench or machine alone and refuses dumbbell alone. Preserve six-week allocation parity.
- Evidence: keep a local pass distinct from an exact-head CI result. Never infer completion from job counts. Record a failing step and the next reproducible action.

## Current evidence and commands
Baseline bccd40d8da8dd7d813bc35fb5b16a665653f5378, run 50126264285, job 154561313057 failed at the old mounted readiness interaction. Local isolated Chromium passed all Builder objectives after the harness change. Portable differential passed 3/3 locally plus the existing six workload weeks. Migration/share and portable Kotlin now watch the existing milestone request. No milestone dispatched.

For one run with at most 100 jobs, fetch at least two commits of history. Run from the draft checkout:
```sh
gh api "repos/extracteddeath/Pursuit-Iron/actions/runs/$RUN/attempts/$ATTEMPT/jobs?per_page=100" |
  node ci/exact-impact.mjs "$SHA" "$RUN" "$ATTEMPT"
```
The report validates job provenance and lists selected focused gates using the repository selector. Selection is an impact estimate, not proof those gates ran. Baseline: full-focused, 16 gates. Next: inspect the corrected head’s migration/share and Kotlin results before accepting CI parity. For subsequent investments, inventory existing seeded simulation, longitudinal fixtures and mutation checks, then measure one uncovered case before adding another suite.

## Authoritative references
CI routing and milestone gates: ci/M3E-VERIFICATION.md. History: CODEX-HANDOFF.md (search by identifier). Functional acceptance: rewrite-engine/REMAINING-FEATURE-PORTS.md and rewrite-engine/WHOLE-APP-QUALITY-REGISTER.md. Ownership: ENGINE-UI-COLLABORATION.md and GitHub issue #1336. Use separate git worktrees for independent slices.
