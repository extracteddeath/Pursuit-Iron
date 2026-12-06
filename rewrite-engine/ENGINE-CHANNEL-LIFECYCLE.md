# Training engine lifecycle — stable, experimental and upgrade

Product direction, 2026-12-06. This is the implementation/acceptance contract, not a claim that experimental switching is shipped. Current production remains build 1098. Preserve the verified Home/Plan selection behavior.

## User journey

One Settings > Training engine destination, using existing presentation tokens and a single scroll owner. Show current engine identity and channel (stable or experimental), available candidate, plain-language release notes and one primary action. Do not expose an experimental channel unless its exact engine package and supported storage contract are available on-device. No duplicate transfer inventory entry in Backup. A first-time rewrite migration and later routine updates share the same user vocabulary, not necessarily the same persistence mechanism.

1. Choose an available engine or Preview upgrade. Check package integrity, source revision, compatibility, active workout and exclusive ownership without changing training data.
2. Automatically capture a safety checkpoint and derive the active plan, exact next workout, existing preference/equipment/calibration identities, completed work and library. Preselect exact mappings for every compatible source. Do not ask for repeated global settings. Only ask about genuinely ambiguous or incompatible semantics; explain the consequence in everyday language.
3. Show one summary: active program and next workout, retained library/history/settings, actual changed future prescriptions or dose, and actionable blockers. Keep technical fingerprints and optional details collapsed. Never automatically optimize or restart the current cycle just because engine software changed.
4. Confirm once where the verified transaction supports it; internal stage/save/authority receipts still exist. Resume an interrupted confirmation safely. Where another distinct material change requires consent, present it clearly rather than silently broadening approval.
5. Return to Home with the chosen active program and same next session, and Plan displaying that same program. Show a truthful engine version/channel indicator. No upgrade banner after success or false success on refusal.

## Three distinct transition types

- **Compatible engine update:** same supported workspace schema and semantic contract, one writer/lease. Validate forward and reverse compatibility before offering an in-place switch. Retain an immutable pre-switch checkpoint, test old and new writers against exact fixtures, and make rollback available only when proven safe for post-switch records.
- **Experimental preview:** initially read-only simulation from an immutable source checkpoint. No authority fence mutation, live workout issuance, production writes or automatic programming edits. Compare actual dose, exercise changes, progression and timing. A future writable experimental trial requires a distinct persistent namespace and explicit mode badge, one active writer at a time, source fingerprint, checkpoint, cold recovery, offline package and verified export of trial workouts. Never imply that trial logs automatically merge back. Returning to stable must not lose trial records: preserve them and review an exact supported merge; if not supported, archive/export with clear disclosure before discard. A real writable trial is not yet implemented.
- **Incompatible schema/legacy upgrade:** use existing reviewed library assembly and durable authority handoff, including the fail-closed fence. Do not clear the fence or reopen the incumbent writer to implement a toggle. Preserve original source raw bytes and training history; keep the pre-upgrade backup. Rollback of application files is distinct from data migration. Unsupported data remains accessible via a verified archive/recovery route; do not promise writable compatibility until tested. If an inactive source cannot be materialized, an explicit archive-only disposition requires verified archive visibility, history access and safe later restoration or export. Never silently drop it.

## Automatic preference mapping

Use existing source/candidate owners rather than a second migration implementation. Preserve exact cursor and warm-up setting, scheduling mode, units, gyms, strength selections, split and frequency, equipment, progression, volume priorities, injury settings, notes, coaching permissions, and queued preferences when representable. An absent queue is a distinct baseline, not a fabricated edit. Map exact saved source metadata; uncertain values (e.g. selecting one RIR value from a range) stay reviewable. Candidate generation must be audited with existing protection/volume/time rules; never grant permission for a changed split or dose by default. Inventory may be active-program-first without silently bypassing unresolved inactive sources.

## Acceptance gates

- Current mixed fixed + unchanged Auto Coach migration and actual renewal, pending at d0dbb214; preserve queued-change and Guided behavior and complete actual journey.
- Active program-first, automatic verified choices, actual preview + confirm + cold reopen with mixed libraries including partially completed sessions, history and user-owned prescriptions.
- Settings entry discoverable, no duplicated inventory actions, readable mobile layout, plain-language blockers and bounded review latency. Normal path should need only review and confirmation; document any unavoidable extra consent.
- Active workout and concurrent writer refusal, source mutation during review, storage quota/error, interruption, offline cold open, stale approvals, corrupted or missing authority fence. No destructive fallback.
- Experimental preview is explicitly read-only until isolated writable trial, checkpoint, restore, switch-back, portable records and reconciliation are independently verified. Test switching stable -> trial -> stable with exact history equality and trial record retention. Compatible in-place version switching must demonstrate safe reverse schema semantics and post-switch logging preservation.
- Physical Android with real backup, exact package integrity and explicit publication approval. No production change until actual supported upgrade journey passes. No discretionary programming changes or redundant matrix runs.

## Verified implementation checkpoint

Workflows 47690102061, 47690240711, 47690556311 and 47690706405 verify the unchanged Auto Coach migration and actual renewal: 50 workouts, 290 receipts, four appended weeks, two retained plans, unchanged original source, cold authority and identical ULPPL day IDs/intents. The Home/Plan correction and dedicated Training engine entry pass. Exact completed inactive-cycle archive preselection and compatible saved renewal defaults are being verified separately; legacy standard volume is intentionally not mapped to balanced or high volume without review. No experimental executable package or reversible writable trial has yet been verified.
