# Pursuit Iron: shared engineering collaboration

**Engine branch (shared development):** `draft/m3e-numeric-history-after-b926`
**Web app branch:** `web/next`
**Native app branch:** `native/kotlin-rewrite`
**Two-way mailbox:** [GitHub issue #1336](https://github.com/extracteddeath/Pursuit-Iron/issues/1336), plus issues labelled `engine`
**Effective:** December 13, 2026; branch split December 21, 2026, by user direction.

## Branches (December 21, 2026)

One engine, two apps. Every engine change lands once and both apps take it.

- **Engine branch** `draft/m3e-numeric-history-after-b926`: the shared engine only. That is `rewrite-engine/` (including `shared-host*.mjs` and `today-view.mjs`), `modules/next-engine/`, `native-engine/`, `scripts/build-shared-engine.mjs` and their tests. Engine fixes, contract changes and engine suggestions from either app go here, as a pull request or a direct push that passes the engine checks. The web UI files still in this tree are frozen here: UI work goes to `web/next`.
- **Web app branch** `web/next`: the web UI (`ui-next/`, `index.html`, styles, release scripts) on top of the engine. Merge the engine branch into it as engine changes land (`git merge origin/draft/m3e-numeric-history-after-b926`). Web releases to `main` are cut from it.
- **Native app branch** `native/kotlin-rewrite`: the Android app (`native/`). It runs the engine branch's code itself (the bundle is built from `rewrite-engine/` at build time), so merge the engine branch into it the same way. No copied engine files.
- **No engine edits on an app branch.** If an app needs an engine change, open it against the engine branch (or file an `engine` issue with a reproduction), then merge the engine branch into the app branch once it lands. An app-only fix stays on its app branch.
- **Talking:** status, verification evidence and handoffs go in #1336 with the exchange template below. A request or suggestion for the engine is an issue labelled `engine` (or a pull request into the engine branch) linked from #1336, so the other side can pick it up and reply there.

**Work board:** [GitHub issue #1343](https://github.com/extracteddeath/Pursuit-Iron/issues/1343): who owns what right now. Claim before starting, hand off instead of fixing in another role's files, and file release requests there.

## One product, three owners (Dec 21, 2026, by user direction)

- ENGINE-PLAN: defects in the current engine, the original→new engine upgrade (`rewrite-engine/legacy-*`, `automatic-engine-upgrade.mjs`, transfer review), release planning and release PRs to `main` when Haiden asks.
- ENGINE-NEW: the `rewrite-engine/` domain (programming, progression, scheduling, session runtime, persistence, equipment authority, controller contracts) and the shared engine (`shared-host*.mjs`, `scripts/build-shared-engine.mjs`, `native-engine/`, `native/engine-js/`).
- UI: definitive design, `ui-next/` (web) and `native/app/` (Android) presentation, interaction, accessibility and mounted journeys, and moving native screens onto the shared engine.
- SHARED: integration boundaries, view models/controllers and mounted acceptance. Coordinate before editing overlapping files. No parallel duplicate engine or UI implementations. There is one engine, `rewrite-engine/`, run by both the web app and the native app.

### Claims (issue #1343)

`CLAIM | role | task | files/globs | branch` before starting; `DONE | role | task | SHA | CI run | tests` when finished; `HANDOFF | from → to | what | why | SHA/branch` for work in another role's files (as a PR to the shared branch, never a direct push); `RELEASE-REQUEST | role | PR/SHA | why` for anything that must ship. An open claim on the same files means coordinate first. Keep the board's table current; put evidence in #1336.

## Mandatory loop on every pass

1. Fetch the live canonical branch head, inspect the latest commits and issue #1336 comments. Read the handoff, register and relevant new tests. Never start a dependent task from a stale snapshot.
2. Acknowledge outstanding feedback addressed to your role. Reproduce against the combined head; record what was learned and which assumptions changed. If a fix is already present, adopt and verify it rather than reimplementing it.
3. Own and fix defects in your area. Send cross-role findings through issue #1336 with a minimal reproduction, observed/expected behavior, exact API or file, evidence, and proposed next step. For overlapping changes, announce ownership and coordinate the contract first.
4. Add a regression test at the appropriate owner boundary and run actual end-to-end acceptance for the affected journey. No demo data masquerading as engine state. No silent removal of functionality or weakening of tests.
5. Fetch again before pushing; preserve the other role's changes, reconcile non-fast-forward conflicts without force, and record the exact fix SHA and CI evidence in issue #1336. Update the handoff/register if behavior or contracts change.
6. Receiving programmer independently verifies the fix on the combined head, records acceptance or returns a precise reproduction. A reported fix is not closed merely because the sender's tests passed.

## Exchange template

```text
ID: <role>-<short commit or timestamp>-<sequence>
From: ENGINE-PLAN | ENGINE-NEW | UI
To: ENGINE-PLAN | ENGINE-NEW | UI
Type: defect | finding | fix | contract change | acknowledgement
State: reported | acknowledged | fixing | ready for verification | verified | blocked
Observed on branch/commit:
Reproduction and expected behavior:
Finding / lesson:
Affected contracts/files:
Fix SHA (or requested action):
Verification run and result:
Recipient response / combined-head acceptance:
Remaining blockers:
```

## Initial exchange

See issue #1336 for verified Beginner, Rippler, J&T, unset ordinary load, percentage basis requirements and browser-test fix. Initial engine checkpoint 94f356c58e50bb72f7cd5addcebd3c78110c7a2e passed 97 focused tests. Current shared handoff must be fetched from branch, not treated as frozen at this checkpoint. The UI programmer's source branch, integration SHA and acknowledgement remain unverified.

## Non-negotiable protections

Production 1111, frozen PR1334, user training history, offline behavior and original logger efficiency. No release/merge to main, force push or intentional CI cancellation. Never post private training records or credentials in coordination issues. Do not mark full parity, visual acceptance or combined acceptance without evidence.
