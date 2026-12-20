---
name: pursuit-iron-verification
description: Collect exact-head CI evidence and select existing Pursuit Iron web and Kotlin regression gates without duplicate runs or release actions.
---

1. Read the active checkpoint, canonical SHA, issue #1336, and relevant contract. Inspect existing tests before adding a fixture or workflow.
2. Run local targeted tests and retain real pass/fail counts. Existing CI routing: ci/M3E-VERIFICATION.md. Use the existing selector, never invent a narrower gate or treat a selection estimate as executed evidence.
3. Collect all push-triggered run attempts for the full SHA with `node ci/m3e-evidence.mjs "$SHA"`. Requires an authenticated, read-only-capable gh CLI. For an explicit integration milestone use `--milestone`; missing, incomplete, failed, skipped, ambiguous or stale evidence is not green. The collector uses paginated API responses, verifies exact run/job/attempt provenance, and reports failure step names and measured job durations. No CI mutations. Use existing ci/exact-impact.mjs only when changed-path selection evidence is needed. Read failing job logs and fix the underlying behavior, not the marker.
4. For web/Kotlin parity reuse native-portable/fixtures and native-portable/test. Seed from actual engine output, retain reproducible inputs and independently assert the native result, including refusal and unchanged original history/roster. Distinguish portable review from independent native construction or physical Android acceptance. Run mutation checks against explicit invariants; deliberate changes to input are negative-case tests, not a source mutation score.
5. Only after meaningful combined integration, request the existing milestone gates using ci/m3e-milestone.json; all exact-head required jobs and independent rendered acceptance are mandatory. Never create redundant workflows or cancel pending runs.
6. Record observed vs estimated metrics separately. Report API/context bytes as bytes, not token savings. Actual token and throughput changes require comparable measured sessions (same acceptance scope) and reliable usage counters. Do not report green for a missing workflow.
7. Update the compact checkpoint and existing relevant register, then send the coordination handoff with exact commit and CI result. Do not touch production, personal data, frozen PR or definitive UI; no publication.
