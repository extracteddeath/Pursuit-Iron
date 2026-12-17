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
The report validates job provenance and lists selected focused gates using the repository selector. Selection is an impact estimate, not proof those gates ran. Baseline: full-focused, 16 gates.

## Seeded Builder differential
Parent 0124511e4aeb9f413e177bec6f39bcd1d2b3f61a had green runs 50173685199, 50173685228 and 50173685255. The impact selector still chose full-focused (16 gates). This pass ran the focused workload fixture locally.

Seed 1729 excluded machine-row from a real baseline roster. Web constructed two Strength and two Peak weeks, five days each. Portable Kotlin reviewed each roster against saved stock, the excluded exercise, bodyweight restrictions and the one-barbell limit. Its authored timeline matched all 20 day records, including D1 bench straight-curve in Strength and top/backoff in Peak. Its week review accepted the emitted times under the 75-minute cap. Changing only the first day from 3,070 to 4,501 seconds in a disposable copy produced exit 1 at BuilderReview.reviewWeek's cap guard. Original fixture passed. Local elapsed times: web export 1.320 s, focused Kotlin compilation 9.041 s, JVM execution 0.241 s.

Kotlin consumes web-generated sessions and timings here. Independent full-roster generation, timing estimation, pairing, mounted UI, and physical Android remain outside this proof. Next differential: use a second reviewed stock configuration that removes a required setup and check the exact refusal before issuance. No change to programming defaults.


## Authoritative references
CI routing and milestone gates: ci/M3E-VERIFICATION.md. History: CODEX-HANDOFF.md (search by identifier). Functional acceptance: rewrite-engine/REMAINING-FEATURE-PORTS.md and rewrite-engine/WHOLE-APP-QUALITY-REGISTER.md. Ownership: ENGINE-UI-COLLABORATION.md and GitHub issue #1336. Use separate git worktrees for independent slices.
