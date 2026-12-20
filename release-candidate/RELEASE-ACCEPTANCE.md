# Isolated release candidate: migration, trust and Android acceptance gates

Status: no publication authorized. Production build 1111, frozen PR 1334 and personal training data remain protected. This checklist is a release gate, not a claim of completed physical-device or real-data testing.

## Trust and packaging
- [x] CI-generated ephemeral Ed25519 key, exact signed inventory and externally pinned verification key; wrong key, channel and altered bytes refused in the isolated rehearsal.
- [x] Stable and experimental package scopes; exact monotonic reviewed update, trusted retained incumbent, code-only rollback.
- [ ] Establish a production release signing policy and separately provision the public trust root. Never use the rehearsal key, download a replacement trust root from the candidate, or put a private key into the repo/browser.
- [ ] Define supported key rotation, revoked-key behavior, channel-switch approval and sequence authority. Review before implementing production activation.
- [ ] Independently verify the exact final immutable package and approved origin, release ID, schema, manifest digest and signing identity. No automatic publication or production replacement.

## Migration on a disposable origin/profile
- [x] 28 synthetic legacy migration tests (including disposable-copy digest, live-state disposition and symlink refusal), exact reconstruction/audits, reviewed staged authority and continuity.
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


## Local USB device baseline (implemented, awaiting device execution)
Use a newly assembled loopback-only package at an unused port, a separately retained rehearsal public key and the exact approved source commit. On a developer workstation run `node release-candidate/serve-device-rehearsal.mjs PACKAGE PUBLIC_KEY http://127.0.0.1:4173 stable EXACT_COMMIT`. On an explicitly authorized Android test device connected by USB, use `adb reverse tcp:4173 tcp:4173`, then open the loopback address in a disposable browser profile/origin. Choose a different port and rebuild the package if that origin is already in use. This serves only the verified baseline package, with no upload or publication endpoint. Stop the local server and remove the reverse mapping when finished. Do not use the production profile, clear production storage, or treat baseline installation as full physical update acceptance.

The explicit router provisioner authenticates both complete packages against an independently supplied rehearsal public key, verifies scope, sequence and schema, and derives the approved router digest and trust identity. The browser installer checks the exact script digest and active-worker identity, then stores the approved descriptor for the normal root startup gate. Service-worker registration independently fetches its script: preflight hashing alone does not pin that second fetch. The local provisioning server must be trusted and serve immutable bytes. Production trust still requires an authenticated distribution channel, externally provisioned trust roots, approved key lifecycle/rotation and a signed, immutable deployment strategy. The same-origin browser descriptor is not an XSS security boundary.


## USB isolated signed update pair (browser acceptance verified; physical device pending)
For an approved disposable loopback rehearsal, assemble independently verified stable and experimental packages at the same unused loopback origin, retaining the external rehearsal public key. Run:
`node release-candidate/serve-device-rehearsal.mjs STABLE_PACKAGE PUBLIC_KEY http://127.0.0.1:4173 stable STABLE_EXACT_COMMIT EXPERIMENTAL_PACKAGE EXPERIMENTAL_EXACT_COMMIT`
The server verifies and buffers both packages and emits the independently derived operatorApproval descriptor. Use the authorized USB adb reverse mapping described above, never a production profile. Open the baseline root first and verify the actual mounted app. Then open `/?isolated-provision=1`, paste only the workstation's exact approved router descriptor, and select Verify and stage signed release pair. The signed setup screen authenticates both envelopes, verifies exact retained/candidate bytes and router trust, and refuses active workouts or existing pending selections; staging does not activate the update or change training. Open the staged update review, explicitly approve Back up and install reviewed update, and verify the selected app mounts. Repeat offline and compare exact training counts and receipts. Cancel pending update is available before code selection only; interrupted cancellation retains the encrypted preparation and cannot restart the old reservation. A selected probation must use normal boot/rollback recovery instead.
The paired server accepts only loopback, exact inventory GETs and empty-body explicitly marked read-only data POST requests. No upload, production key, public distribution, or personal backup is required. The mobile Chromium USB-pair test is not physical device acceptance. Do not claim a completed device or personal-data migration without actual independent evidence.


## Exact release-readiness evidence and physical pilot boundary

- Verified distinct-source USB pair: [49690783926](https://github.com/extracteddeath/Pursuit-Iron/actions/runs/49690783926), stable 728cc68f, experimental e09c50f5; actual synthetic two-set workout, cold receipt replay and exact candidate offline source/workout/receipt continuity.
- Verified enhanced 28/28 disposable migration audit: [49690049929](https://github.com/extracteddeath/Pursuit-Iron/actions/runs/49690049929). This audit is read-only preflight, not a completed migration of the user's data.
- Verified legacy cancellation: [49689870702](https://github.com/extracteddeath/Pursuit-Iron/actions/runs/49689870702), exact retained backup and no relock.
- Workstation package verifier now requires exact signed release identity/sequence/schema, local origin, complete mandatory assets and regular root/manifest inputs before serving. New regression acceptance is pending CI.

For the first physical pilot, use a spare unused loopback port, confirm it is not the existing app's origin, and choose a disposable browser profile. Use **synthetic data only** until baseline install, offline force-stop/reopen and fresh distinct-source update with an actual completed workout are independently checked. Record only source commits, manifest digests, counts and pass/fail; never collect raw training records or private keys. Do not remove an existing ADB reverse mapping to free a port. If a dedicated profile or unused origin cannot be confirmed, stop. An approved disposable copy of the legacy export must undergo the existing read-only audit before any separately reviewed migration. This pilot does not authorize production signing or publication.

## Portable local USB pair kit (implemented; CI acceptance pending)

The kit copies only the two authenticated signed inventories and their envelopes, the canonical public key, and a recomputable pair receipt. It does not contain a private signing key or user data, publish artifacts, start a listener, or invoke ADB. Prepare from independently approved source commits and a separately retained public key:

```sh
node release-candidate/device-pair-kit.mjs prepare KIT EXTERNAL_PUBLIC_KEY http://127.0.0.1:4173 STABLE_COMMIT EXPERIMENTAL_COMMIT STABLE_PACKAGE EXPERIMENTAL_PACKAGE
node release-candidate/device-pair-kit.mjs verify KIT EXTERNAL_PUBLIC_KEY http://127.0.0.1:4173 STABLE_COMMIT EXPERIMENTAL_COMMIT
node release-candidate/serve-device-rehearsal.mjs KIT/stable EXTERNAL_PUBLIC_KEY http://127.0.0.1:4173 stable STABLE_COMMIT KIT/experimental EXPERIMENTAL_COMMIT
```

Use a new KIT directory outside the checkout and both inputs. Replace the example port with the independently approved unused port encoded in both signed packages. The key and exact origin/source commits must be retained independently of the kit; do not trust the included public.pem or pair.json as new authority. The receipt records the external key digest, manifest digests, source commits, file/byte counts and reviewed router descriptor. Reverify after any local transfer. The existing isolated release CI now stages and installs from the verified kit, with no artifact upload. A distinct-source kit has synthetic unit coverage; actual distinct-source combined archive acceptance remains a separate gate. No physical device or actual personal migration has been performed.

Historical backup audit evidence: [49690986094](https://github.com/extracteddeath/Pursuit-Iron/actions/runs/49690986094) at be2b2418 verified historical and recent backups, corrupted/missing/wrong key refusal and exact unchanged training. Expanded scope/staleness/rewind assertions pending.


## Combined archive and portable pair acceptance — current gate

The expanded archive fixture at 48f71f93 failed before executing the browser journey (duplicate declaration at line 860, runs 49691901210 and 49692272281); both retained 28/28 migration and 2/2 safety passes. f0174216 corrects the fixture bindings without changing expected assertions; 439ff04e adds native Node syntax checks before costly CI setup. The earlier six-field archive audit on be2b2418 remains verified.

The distinct-source workflow now prepares and independently verifies a copied USB kit before its fresh install journey. Its provisional incumbent is cc74acbe, because the full browser audit executes from the incumbent module graph and the older six-condition archive module does not enforce the additional scope and rewind refusals. This is a compatible test baseline, not an independently accepted release. The earlier verified distinct-source installation (49690783926) is unchanged. Combined expanded archive, portable kit, actual distinct-source installation and exact training preservation still require terminal passing CI.

Physical pilot, authorized disposable migration and production signing remain separate approval gates. No package is published, no production key is created and no device or personal data is accessed by these workflows.


## Verified combined archive and portable kit; physical pilot preflight

49693266687/job153072108829 exact dcc64298 passed using stable cc74acbe: 340 signed assets per package, two identical independently recomputed kit receipts, all 13 archiveAuditProof assertions, actual fresh copied-kit USB browser installation all9, completed synthetic two-set workout and exact prior history/receipts, offline source/workout/receipt/replay, distinctSources:true. PhysicalDevice:false and published:false. 49691876136/job153067361431 independently passed 28/28 migration, 2/2 safety, all6 archive audit and prior update lifecycle. 49692838957/job153070624796 independently passed all four workstation/kit/safety unit tests, including nine malformed signed packages and portable kit tamper/scope assertions; its obsolete browser fixture failed before execution. Corrected combined run supersedes that failure. The intermediate distinct-source run 49693175713 failed only malformedRefused and rewindRefused because its incumbent predated those checks; the compatible exact-source run passed.

Before a separately authorized physical pilot, with both signed packages already built and copied, the new preflight can be run from a developer workstation:

```sh
node release-candidate/device-pilot-preflight.mjs KIT EXTERNAL_PUBLIC_KEY http://127.0.0.1:4173 STABLE_COMMIT EXPERIMENTAL_COMMIT DEVICE_SERIAL
```

It revalidates the kit and checks the explicitly selected ADB device, Android release/SDK, existing reverse mappings and point-in-time local port occupation. It refuses unauthorized/offline devices, occupied ports and unknown mappings, never changes mappings, launches a browser, installs, reads training data or publishes. The result is not a port reservation or proof of isolated browser profile: the operator must independently confirm the intended disposable profile and unused origin, then separately authorize the mapping and installation. Physical acceptance stays false. New preflight tests are pending; no device has been connected here. Only after an actual synthetic physical pilot should separately approved disposable legacy snapshots be audited and migrated. Production signing remains unapproved.


## User-directed functional completion before portable delivery (2026-12-15)

User requests all agreed functionality complete, then a downloadable portable version that leaves live app unchanged. Do not confuse scoped engine implementation or passing update rehearsals with complete mounted app parity. Full engine and mounted app acceptance are required, including the definitive register's 83 requirements, 60 suggestions and 11 journeys, original feature parity and independent UI82 response; preserve previously agreed deferrals (native Kotlin separate). Functional acceptance is distinct from aesthetic polish, production signing and actual personal-data migration.

Verified additional exact f0174216 run 49693148904/job153071706883: workstation and kit unit checks 4/4, legacy 28/28, all13 archive assertions and exact same-source copied-kit workout continuity. New functional gate runs full rewrite kernel, full actual mounted app startup/journeys (not batch-only), all release safety tests and standalone portable assembly/fresh install in parallel at one exact candidate. Its summary cannot certify independent requirement-by-requirement coverage. Reconcile failures and outstanding register entries without weakening tests.

Local assembly command, after reviewing the exact candidate and independently verified baseline, from a developer checkout with Node 22 and Git:

```sh
node release-candidate/build-portable-beta.mjs NEW_OUTPUT NEW_EXTERNAL_PUBLIC_KEY http://127.0.0.1:4173 STABLE_COMMIT CANDIDATE_COMMIT
```

Creates a standalone portable directory with signed pair, copied local verifier/server/preflight tools and START-HERE.txt, plus a separately retained external public key. No private signing material is included. New CI assembly not yet verified; no finished downloadable app has been delivered. The repo is public, so do not upload a broadly accessible Actions artifact without explicit permission for that visibility; local or private delivery is preferred. Physical Android currently requires workstation/USB and separate browser origin/profile, not a standalone APK. No live migration or production publication authorized.


## Standalone portable build verified; full functionality still gated

49695627728/job153080020581 exactffbadd28 passed portable builder from cc74acbe to exact candidate, external public key and signed inventories (340 each), actual fresh USB browser install from portable directory, two performed sets and exact history/receipts/offline source/workout/replay. 49694902983/job153077581558 exact450118ae passed Android transport preflight refusal regression, 5/5 update/workstation/kit/preflight tests, 28/28 migration, all13 archive assertions and same-source actual browser upgrade. This is not a physical device test and artifacts were not uploaded. 49695541672 release safety passed but mounted-full job153079731800 failed protocol timeout after actual average draft acceptance. Full functionality remains unverified; instrumented rerun 49697312493 pending. G07 external CSV import/export actual screen contract tests and mounted UI integration remain outstanding. No downloadable final build, no public distribution or live replacement.


## Exact functional and intended-shell boundary

49695627728/job153080020020 full kernel exactffbadd28 822 passed, 0 failed, 1 skipped (detached mixed bodyweight/bands). 49696091080 exact866471df external/canonical CSV import 2/2. 49696142243/job153081769817 exact2afdb315 actual standalone distinct-source portable installation with mapped CSV code and exact training/receipt replay. **These builds mount the classic rewrite**: browser-training-entry.mjs uses RewriteTrainingScreen and canonical graph excludes ui-next. The definitive shell is presently a separate development harness. A downloadable final beta must use the intended approved runtime shell and signed complete offline inventory, with real fenced session (no demo seed) and independent acceptance. The new Data board test is a separate disposable dev browser check, not a packaged UI certification. No production/public distribution authorized.


## Isolated definitive UI candidate (pending exact acceptance)

The portable builder now accepts an optional final argument `--definitive-ui`. It builds the experimental source with an isolated-only copied-entry overlay through the existing real fenced session and signs the full permitted definitive UI runtime inventory. Stable source remains classic. No production entry, canonical graph, generated board or CSS was edited. No dev fixture/demo seed is packaged. The full functional gate requires this mode and an actual definitive offline Data export after distinct-source upgrade; exact CI pending. The prior classic portable evidence is retained but does not certify the new shell. The second full mounted run repeated the protocol timeout after average draft, diagnostics still pending. Separate gated mixed bodyweight/band test now required. No downloadable artifact or physical device acceptance, no public distribution.


## Fresh definitive launch gate and progress-aware full mounted runner

A direct fresh test may serve only the signed experimental package from the portable directory, using the independently retained public key and exact origin/source. Use a genuinely fresh disposable browser profile for direct mode, separately from the paired upgrade rehearsal; never switch servers on an existing test or live profile. No automatic ADB mapping or live migration. New actual signed inventory tests and fresh offline onboarding/empty-authority browser tests are mandatory but pending. Source audit found 42 phone and 19 tablet registered board variants, all present.

Third classic full-mounted run timed out in one long CDP request; the new progress-aware status polling runs the same pilot and assertions with a bounded quiet/overall watchdog. Actual progress or failure still must be verified. No certified final package or download exists, no public distribution or physical hardware test.


## Verified CSV exports and stricter definitive health

Separate CSV exports verified exact26525022 run49697191544: 27 native sets, one reference row, two body observations, exact units, reimport review, unsafe/stale refusal and unchanged workspace. Classic portable exact20b579d2 run49697312493 verified signed distinct-source 340/341 assets and actual protected upgrade/offline training. The new definitive shell is still pending. Its isolated bootstrap now requires actual expected startup route and loaded kit/board stylesheet evidence rather than any rendered child (which could be an error). The synthetic predicate regression and combined actual fresh and upgrade tests are queued; this is not an actual health pass. No public distribution, physical device acceptance or final download.


## Definitive Data and cold builder gate

Actual definitive Data board against disposable real engine verified in 49698147361/job153088479992: native CSV header, imported reference excluded, source unchanged. Classic distinct portable same head verified again; does not certify definitive signed package. 49697312493 repeated safety5/5 and migration28/28. New isolated definitive mount supplies exact verified authority scope to a separate bounded intent-only builder draft record. No saved approval or native history. Full gate49701274519 requires cold model and actual signed offline builder resume tests, still queued. Default Builder entry resumes retained intent; explicit fresh/template resets; UI-owner discard/status and broader cold acceptance still needed. No final download or physical device test; no publication.


## Observed definitive packaging refusal and mounted diagnostics

Latest verified full kernel exact20b579d2:824 passed,0 failed,1 intentional expanded-catalog skip (separate exact gate pending). 49698147361 repeated5/5 safety,28/28 migration. First definitive build49698748279 refused the exact tracked theme tokens.json dependency before experimental signing. Corrected narrow allowlist, missing-token regression and late stylesheet readiness polling, unchanged boot deadline; full49702202592 queued, no new package acceptance yet. Fourth full mounted run49697312493 reached actual deload construction/review/commit and stalled at selection; diagnostic wrapper now distinguishes CAS/read/projection/mount. Root cause not established. Cold draft, definitive signed fresh/upgrade/offline CSV and full feature acceptance remain required. No final download or public distribution.


## Actual deload journey evidence and transport distinction

49697312438/job153085716563 exact20b579d2 passed the targeted mounted workspace journey, including terminal/interior deload removal, exact mapping/recipe, cancellation, commit, Undo, Optimize/Refresh and cold replay. The targeted test had an 18-minute CDP limit and ran beyond the 10-minute full-suite timeout. Its explicit fullRelease=false remains; full release acceptance is not yet passed. Existing assertions now emit real progress counts without a synthetic heartbeat; the bounded progress-aware full runner retains its stall watchdog. 49698147361 repeated kernel824/0/1, safety5/5, migration28/28, classic portable and definitive Data. Older definitive run49698857910 repeated pre-correction theme asset refusal. Corrected package and full49702985206 queued. No final download, physical certification or public distribution.

### Slice41 — saved-plan gym coverage accepted; signed offline active-workout rehearsal (2026-12-16)
- Exact 468e3a8d focused49838757605/job153566286380 GREEN47/47 + complete browser. Actual constructed 8-set plan, home8 registered, travel4 confirm loads with unit null and4 setup required; cold exact, stale/active/invalid dose/same-revision changes refused, review-only and zero writes in Node and browser. Complete133 history, 130 chart, incremental0/133,0/132,1/132 retained; measured page40.5/13.5/11.8ms, canonical6.9ms; no universal speed claim. Native wave49838747141 green; remaining prior workflows checked without cancellation.
- New selected-plan screen-session readPlanGymCoverage({workspaceRevision,weekId}) uses existing controller exact read and post-read selection/revision fence; no consent staging or writes. Node/browser pilot verifies actual selected plan result and stale refusal. Designer can consume this API rather than call controller or reproduce policy.
- Extended actual signed definitive fresh offline test: after existing empty-workspace/draft cold acceptance, use signed provision harness on disposable origin while offline to review a gym, start a real two-set quick workout and log first set via exact controller/store; close document with rest pending, reopen actual signed definitive logger, use existing log-set button for recovery plus second set, finish via existing UI, verify first actual, exactly one recovery event, two performed sets, replayed receipts and another cold reopen. Unknown elapsed interval not counted as measured time. Added definitive experimental build and test to existing isolated non-publishing workflow; no production source, no UI view edits. New tests pending CI; not physical Android or native Kotlin certification, offline training journey still requires observed results. Production1111/frozenPR1334/personal data/definitive design ownership protected; no release/publication/main merge/force/cancellation.

### Slice42 — gym screen acceptance, actual command contention correction, alternate equipment (2026-12-16)
- 18802b0a focused49839636395/job153569450874 Node47/47 and actual browser gym comparison passed (screen/controller exact, stale refused, zero writes); 133 history/130 chart, incremental reuse retained, measured page24.4/9.1/8.1ms, canonical3.5ms. Full browser NOT green: keyboard completion and edit actually committed (15kg×7, two revisions), independent held-response harness incorrectly held TRAINING_COMMAND_PENDING before adapter retry. Corrected harness lets actual transient refusals return immediately, induces actual session contention and holds exactly one terminal acknowledgement; requires one commit and newer 5kg draft preserved, no relaxed assertions or UI changes. New exact-head CI pending. Last fully green browser468e3a8d remains.
- Local saved-plan gym coverage now checks saved total-dose audit against actual working set count and separately lists compatible active non-default machines per slot (with exact attachment, unit and explicit recorded setup metadata). Default counts unchanged; alternate is a reviewable choice, not issued stock, no automatic default change, transfer or swap. Actual pilot travel default B deferred unit null, C registered kg, archived D excluded, remains4 confirm/4 missing; positive dose tampering refused. Same Node/browser pilot, exact selected screen and zero writes required. Designer should surface alternate choice only alongside ordinary separate slot/load review; no availability double-counting.
- Signed offline active-workout gate49839568164 still in progress: syntax, safety/migration and signed build steps succeeded; actual offline startup, upgrade and cold active logger not yet certified. No physical Android/Kotlin claim. No production1111/frozenPR1334/personal data/definitive visual changes, release, main merge, force, publication or intentional cancellation.

### Slice44 — signed offline acceptance and retained alarm repair
- Exact 852215d6 focused49842471590/job153579516894 GREEN53/53 + full browser, ten malformed alarm refusals, early/duplicate suppression, reboot cancellation, reviewed replacement, exact cold replay, 133 history/130 chart. Signed isolated rehearsals49839568164/job153569202758 and49841832309/job153577259535 both GREEN: actual offline start, cold definitive logger, first set preserved, one recovery, two completed sets, exact receipts and final cold workspace, fresh onboarding without seed. Browser only, no physical Android claim.
- Three isolated batch jobs reported cancelled by CI (49842471814,49838747133,49838199735); targeted job retries requested, no cancellation initiated. New portable alarm reconciliation checks retained platform record shape before suppressing scheduling: same-ID corrupted record is cancelled/replaced, invalid cancellation ID ignored, valid record retained. Real workout regression added, pending exact-head CI. No visual changes or release/publication. Native Kotlin, physical device and independent designer acceptance remain open.
