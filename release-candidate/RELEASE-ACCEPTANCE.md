# Isolated release candidate: migration, trust and Android acceptance gates

Status: no publication authorized. Production build 1111, frozen PR 1334 and personal training data remain protected. This checklist is a release gate, not a claim of completed physical-device or real-data testing.

## Trust and packaging
- [x] CI-generated ephemeral Ed25519 key, exact signed inventory and externally pinned verification key; wrong key, channel and altered bytes refused in the isolated rehearsal.
- [x] Stable and experimental package scopes; exact monotonic reviewed update, trusted retained incumbent, code-only rollback.
- [ ] Establish a production release signing policy and separately provision the public trust root. Never use the rehearsal key, download a replacement trust root from the candidate, or put a private key into the repo/browser.
- [ ] Define supported key rotation, revoked-key behavior, channel-switch approval and sequence authority. Review before implementing production activation.
- [ ] Independently verify the exact final immutable package and approved origin, release ID, schema, manifest digest and signing identity. No automatic publication or production replacement.

## Migration on a disposable origin/profile
- [x] 27 synthetic legacy migration tests, exact reconstruction/audits, reviewed staged authority and continuity.
- [x] Real browser encrypted backup, source fingerprint, durable write barrier, code-only rollback, subsequent actual workout and cold receipts in isolated lifecycle.
- [ ] Rehearse actual legacy-format export from an explicitly approved backup copy (never the live profile). Record counts of programs, history, sets, active workout state, settings, notes, equipment, and any unmapped/unsupported items before migration. No raw private records in CI logs or issues.
- [ ] Validate encrypted backup and restore on the disposable profile first. Compare exact source and migration contract, require explicit review, refuse active-workout cutover, preserve legacy bytes.
- [ ] Verify migrated calendar/program, workout logging, history/notes and receipt provenance; cold/offline reopen; compare independent counts/fingerprints. Abort on any unexpected loss or fabricated history. Rollback code separately from workspace; do not restore an older backup automatically.
- [ ] Obtain independent combined UI acceptance; user approval before any production migration.

## Physical Android PWA
- [ ] Obtain an isolated approved test distribution and dedicated Android browser/profile, without overwriting the current installed app or using personal training data. Current package remains loopback-only; do not expose it on a public host.
- [ ] Record device/OS/browser versions and exact signed build. Verify install, launcher entry, display modes, navigation/back, offline cold open after force-stop, multi-tab exclusion, and storage persistence across process death/reboot.
- [ ] Test stable/experimental review, decline, active-workout refusal, interrupted download, backup, failed startup, retained rollback, healthy startup, no mixed code; verify real logged workout and cold receipts across another update.
- [ ] Test storage pressure/permission refusal, low connectivity, app background/foreground, and Android keyboard/rest timer/wake behavior with definitive UI owner. Collect screenshots and sanitized diagnostics.
- [ ] Record independent device acceptance and blockers; no launch until explicitly approved.

Mobile Chromium emulation is not physical Android certification. No APK, release credential, live export or production access is required or authorized by this checklist.
