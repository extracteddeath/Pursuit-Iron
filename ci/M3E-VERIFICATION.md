# M3E development verification policy

Scope: only draft/m3e-numeric-history-after-b926. Existing production/release and pull-request workflows remain untouched. No cancellation or automatic deployment.

## Fast feedback
- The focused workflow runs on engine changes. It verifies the exact checkout and compares the complete push before/after SHAs. Missing/invalid diff, runtime code, fixture code, workflow changes, or deletion conservatively run every original focused gate. Existing direct test-only edits select their gate(s), plus topology and syntax checks; filtered or new test files also run unfiltered. Do not interpret a targeted pass as combined-head or release acceptance.
- ci/m3e-focused-runner.mjs contains all 16 previous gate commands, including all 66 grep/count checks, copied exactly and verified against f611db77. Two bounded independent lanes use separate temporary directories and preserve all failures; no fail-fast cancellation. M3E_CI_SELECTION, M3E_CI_GATE_TIMING and M3E_CI_TIMING record scope, elapsed wall time, cumulative gate work, and failures.
- Runtime edits conservatively retain full focused coverage rather than attempting unsafe inferred dependency exclusions. A direct same-name test also runs when it is not already covered unfiltered.
- Batch related implementation/test changes into one push when the repository tooling supports it. Do not use intermediate green tests to authorize release.

## Comprehensive milestones
- Edit ci/m3e-milestone.json with a new request identifier and purpose at a completed integration milestone, before requesting combined acceptance, or before release review. That exact push triggers the full focused gate inventory, full Node kernel registry, independent benchmark, and existing full isolated browser feature workflow. Both source-contracts and targeted-browser must pass on the same exact SHA; neither alone is sufficient. A failed or missing workflow is not acceptance.
- Browser feature workflow also runs automatically for UI/other runtime changes outside rewrite-engine and explicit visual view/entry/CSS paths. Engine-only edits defer that broad browser batch to milestone. All original source contracts and Chromium commands remain, but separate independent jobs can execute concurrently. Locked npm dependencies are cached via setup-node; no completed test results or runtime workspaces are cached. Visual artifact retains exact commit/run/attempt provenance.
- Existing release/PR verification remains mandatory and unchanged. UI programmer still owns definitive independent rendered acceptance. No milestone is permission to publish, alter production 1111, or merge frozen PR1334.

## Measurements
Historical successful 49419334522 / job 152158553365: runner log 01:12:13.016 to 01:31:51.845 = 19m38.8s; source step 01:12:17.404 to 01:16:40.113 = 4m22.7s; browser step 01:16:40.113 to 01:31:49.061 = 15m08.9s. If parallel slots start together, expected critical path is about 15m15s including startup/cleanup, about 22% shorter; not an observed new runtime. Routine engine-only commits avoid scheduling this entire old browser workload. Queue delay is separate and unpredictable.
Exact source selector inspection: manual-amplifier test-only selects 3/16 gates (81.25% fewer), training-max test-only selects 5 including unfiltered direct test, runtime and milestone select all 16, new test selects topology/syntax/direct test. All 16 old commands and 66 marker checks matched byte-for-byte.
Development-only automatic_minor reuses the actual ten-workout boundary within one Node process, never cached consent/commit results or user data. Every consumer receives an independent deserialized copy, new fixture registry review remains actual. M3E_FIXTURE_SOURCE_TIMING logs build/reuse time; regression mutates one exported clone and proves fresh export fingerprint/bytes equal original.
Compare exact new workflow durations and fixture markers against baseline after runners complete; do not claim measured runtime reduction until observed. Existing active workflows continue unchanged.

Start each Codex pass at [CODEX-CHECKPOINT.md](../CODEX-CHECKPOINT.md) for the active objectives and exact-run report command.
