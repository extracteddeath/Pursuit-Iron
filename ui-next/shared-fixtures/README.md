# Shared synthetic fixtures (ui-next → engine)

Synthetic dev profiles the UI found behaviour on, exported in the
`export-fixture.mjs` snapshot format (`synthetic:true`, exact
`workspaceFingerprint`). No personal data: every workout was simulated in the
ui-next dev harness.

- `cp5-block2_draft.json.gz` — create_continuous upper_lower 4 days, intermediate,
  balanced, Auto Coach; 16 simulated workouts (block 1), block 2 approved
  through Coach; a `futureBlockIntent` draft (session 75 → 60 min, never suggest
  leg press). Reproduces restart `SAVED_CONSTRUCTION_STALE` and the
  draft-preserving `original_round_keep_draft` restart. Remade by the engine
  (Dec 25 2026, after the SekuFit programming rules; again Dec 30 for build 1189) from the same choices,
  without bodyweight lifts:
  `node rewrite-engine/test-fixtures/export-fixture.mjs cp5 block2_draft /tmp/cp5.json`
  then `gzip -9 -n -c /tmp/cp5.json > ui-next/shared-fixtures/cp5-block2_draft.json.gz`.

Mount: `gunzip -c ui-next/shared-fixtures/cp5-block2_draft.json.gz >
ui-next/.dev-fixtures/cp5-block2_draft.json`, then `?fixture=cp5-block2_draft`.
