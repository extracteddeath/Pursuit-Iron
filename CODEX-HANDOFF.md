# Pursuit Iron — Codex continuation handoff

Updated 2026-12-12. This file is the entry point for continuing the existing rewrite, not starting another rewrite.

## Checkout and scope

- Repository: extracteddeath/Pursuit-Iron
- Branch: `draft/m3e-numeric-history-after-b926`
- Last implementation checkpoint: `8a8182d8197c7e16bb759b01569aed5198c8743b`. The handoff commit is a documentation-only descendant. Fetch the current branch tip and inspect newer commits before making changes; do not reset the branch to this checkpoint.
- Scoped substantive engine implementation: 100% (supported scope, not a release certification). Whole-app Material 3 Expressive consolidation: last documented engineering estimate 35%; new visual work awaits acceptance. Do not restart the engine rewrite or inflate the estimate merely because tests were added.
- Production build 1111 and frozen PR #1334 must remain unchanged. No merge, production deployment, APK, destructive migration, personal-data modification, force push, or intentional cancellation of running workflows. The user is training on the restored original app.

## Read first

1. [M3E-CONSOLIDATION.md](rewrite-engine/M3E-CONSOLIDATION.md), particularly the final three sections: UX superiority gate, contextual UX implementation, redesign authority and destination rhythm.
2. [REMAINING-FEATURE-PORTS.md](rewrite-engine/REMAINING-FEATURE-PORTS.md), read the latest entries first and consult earlier acceptance as needed.
3. [M3E-FRONTEND-REWRITE.md](rewrite-engine/M3E-FRONTEND-REWRITE.md), [DESIGN-CONTINUITY-INDEX.md](rewrite-engine/DESIGN-CONTINUITY-INDEX.md) and [APPROVED-FEATURE-REGISTER.md](rewrite-engine/APPROVED-FEATURE-REGISTER.md).
4. Inspect actual shared UI components in modules/ui-primitives.js, modules/ui-layout.js, modules/ui-sheet.js, modules/ui-disclosure.js, modules/m3e-foundation.js and modules/rewrite-training.css. The mounted rewrite view is rewrite-engine/browser-training-view.mjs. Installed browser journeys are in rewrite-engine/legacy-browser-staging-pilot.mjs and browser-workspace-pilot.mjs. Read package.json and relevant workflow definitions for actual test commands.

## Latest user direction — mandatory

The new UI/UX must be better than the original. Every feature should be in the right place at the right time, and feel consistent and premium. The original is a functionality and training-efficiency benchmark, NOT a visual constraint. A fully optimized new experience is authorized, informed by the known feature set and weaknesses of the old design. Use modern Material 3 Expressive components and a native Android feel, with architecture that can transfer to Kotlin/Compose. Do not merely recolor old screens, simplify into a prototype, remove features, or turn every item into a card.

Prioritize deliberate spacing and hierarchy, semantic type/color/shape, progressive disclosure, clear action ownership, adaptive phone/tablet layouts, accessible touch targets, and purposeful motion. Use newer components only where they solve a task (split buttons, connected button groups, expressive lists, sheets and real progress). Verify current official Material guidance before choosing components. Maintain full functionality, offline capability and durable data authority.

Protect the logger's proven efficiency: flat full-width set rows, entire reorderable session list, fast add/remove, labeled tools, inline actual-weight graphical plate calculator, previous effort and RIR, compact steppers, timer, Previous/Next, wake lock and fast keyboard input. Its layout may be improved only when the task is demonstrably at least as efficient. No one-size-fits-all dashboard spacing for logging.

## Last implementation and verification

Commit 039d2852b2c8f7fbaf9a496866ec9891e22da090 changes modules/rewrite-training.css, rewrite-engine/legacy-browser-staging-pilot.mjs and rewrite-engine/M3E-CONSOLIDATION.md: rewrite-only destination spacing rhythm, responsive Profile identity grid (full wrapping name, 56px compact avatar, edit/share targets), mounted saved-name geometry at 320/393/840/1280 and four screenshot captures. No engine source change. No post-change visual review yet. Earlier local checkout was blocked by DNS, so prior work used direct GitHub connector and remote CI; do not mistake that for a local test pass.

Exact implementation head push workflow snapshot at handoff:
- 49020091857 isolated feature batch: queued; top priority. Verify M3E_PROFILE_IDENTITY_GEOMETRY (all four widths, saved identity readable/contained, no overlap, 48px targets, immutable workspace). Inspect actual profile-saved-name screenshots and compare against original and prior rewrite. Check full destination spacing and other screens for regressions.
- 49020091849 Arnold complete mounted cycles and 49020091900 advanced Arnold peak: queued.
- 49020091913 Freestyle: in progress.
- Completed success: 49020091827 shortened bodyweight, 49020091859 reduced dose, 49020091845 short verified pair, 49020091825 alternating method, 49020091807 exact barbell figures, 49020091956 ordinary reconstruction, 49020091805 physical gallery audit. Status is not equivalent to inspection of exact markers.
- Prior head 636d744: 49019290596 feature batch and 49019290541 gallery source audit were queued on last observation. Reconcile these and the outstanding lists in M3E-CONSOLIDATION.md. Prior f1c9145: 49018815158 and 49018815221 passed, 49018815101 in progress, 49018815300 and 49018815100 queued as last observed. Never cancel runs; distinguish each exact head. Recheck current status rather than assuming snapshot is current.

Preserve exact accepted 17-field pair lifecycle, both 23-field mounted alternating records, exact 15-field mounted bodyweight record, specialized 95-workout recovery (152→102→152, 43 restoration bindings), all previous receipts, history and screenshot archives (263 global + 110 separate + 14 earlier and subsequent distinct archives; deduplicate before combining).

## Next substantive work

1. Reconcile CI, inspect screenshots, correct confirmed Profile and spacing regressions. Use local checkout/browser tooling if available. Do not spend the entire development session repeatedly polling CI; advance independent implementation.
2. Build a whole-app feature placement / task ownership map and implement cohesive improvements, especially Today, Plan/Program and builder, Coach/Endless, Progress/History, Exercise library and setup, gym equipment, Profile/Settings, utilities and consent/error/loading/empty states. Make frequent actions direct, advanced options discoverable, and confirmations proportional to consequences.
3. Consolidate real shared components and typography/spacing/surface roles rather than adding endless one-off overrides. Consider exercise creation placement relative to search and filters; audit settings reachability, contrast, responsive navigation, safe areas, keyboard, reduced motion, offline cold reopen and physical Android.
4. Compare actual old/new task journeys with matching state where feasible, recording taps, decisions, scroll, readability, discoverability and return path. Mark improved/retained/regressed, fix regressions, inspect screenshots at 320/393/840/1280 and light/dark. Geometry alone does not establish premium UX.
5. Update M3E-CONSOLIDATION.md and REMAINING-FEATURE-PORTS.md with implemented changes, exact verified evidence, pending checks, new checkpoint and realistic completion estimate. Keep this handoff current for agent switches. Do not claim release readiness until all mandatory gates and user review.

## Completion reporting

Report actual files changed and commit(s), tests executed and exact results, independently inspected screenshots, unresolved issues, separate engine/consolidation progress and next action. Never present queued CI, proposed components or a design specification as accepted implementation. No release until explicitly authorized.


## Latest continuation — supersedes the older workflow snapshot above

All eleven 039d2852 push runs succeeded. 49020091857/job 150779385725 emitted exact four-width saved identity geometry (readable, contained, no overlap, 48px edit/share, immutable) and 28 destination configurations. Artifact 16637037879 verified CRC/SHA256/PNG decode, 143 PNG entries/135 distinct within archive; four saved identity captures and seven narrow destination captures independently inspected. New implementation e1ca9c6 places custom exercise management after catalog search, uses shared native disclosure, retains local draft while detail hides it; b8b1519 adds geometry. 865cae5 adds direct Profile Settings directory app-bar shortcut without removing existing routes; 5706064 adds responsive geometry and real pointer/back/immutable checks. Prioritize exact feature batch 49023642852 and all current/intermediate runs listed in M3E-CONSOLIDATION.md. The new changes are committed but not yet mounted/visually accepted. Keep 35% whole-app estimate, 100% scoped engine. Continue feature/task map and comparative improvements; never claim release readiness from prior-head passes. No local git checkout due to DNS, no production/deployment/engine/personal-data changes, no cancellation.


## Latest continuation after 05e60736 — use this checkpoint

22c1c7d/f84521b implemented builder final-review direct edit actions and focused invalid-draft correction; 3b3b36c adds mounted correction and four-width edit geometry. 3f3398d adds real custom-definition draft retention during detail/back, preserving exact authoring flow. 13dd913/80c4e05 implement flat Progress comparison rows with previous/improved values and exact equipment/source actions; 6816dd7 adds actual exact comparison and touch geometry assertions. All new acceptance remains pending. Exact prior 5706064 49023642854/job 150790917684 passed illustration/form/registered setup; 16637982568 archive CRC/digest/decode verified, 29 distinct PNGs, 12 independently inspected, actual offline filtered catalog shows search-first order. 49023642852 still running at last observation along with 49023642828/49023642806. Intermediate and new exact heads listed in M3E-CONSOLIDATION.md; prioritize latest 49024380333, 49024380347 and 49024380271. Verify new comparison, correction, custom-draft and Profile shortcut evidence and actual screenshots. Maintain scoped 100% engine, 35% M3E estimate pending broad acceptance. Continue actual Coach, gym, settings, utilities and whole-app comparative/palette/physical Android work; no cancellation, production/PR1334, logger, data, APK or deployment change. Local git DNS independently reconfirmed blocked.


## Latest continuation after bfaf2e97 — use this checkpoint

85fe1b6/a1c2781 implemented selected gym context before creation, exact inventory summary, adaptive form, shared load/machine disclosures and labeled saved bar picker; b00c89d implements shared Settings search clear/focus and moves Coach next action before assessment/permissions. e7df3b4/7c4cb2c add actual installed/offline/workspace acceptance probes including four-width gym geometry. Exact new implementation head 7c4cb2cc4a7859d893cb90afc9d6b26706cf87eb, queued 49025982555/49025982561/49025982533/49025982556/49025982625. 49023642852 externally cancelled, no intentional cancellation; independently read all 28 destination configurations and exact Profile shortcut direct/back/immutable, all four 48px contained above-fold. 49023594315 and 49023438600 successful with four-width search-first geometry. Downloaded 16638487475, CRC/SHA256/PNG verified, 143 PNG entries/133 distinct within archive, 13 actual captures inspected. 49024380271/49024380347/49024380349 successful; 49024380333/49024380284 active when observed. Full builder correction, retained draft and Progress comparison checks remain unverified. Prior four heads 40/44 successful, three active and one cancelled as recorded in M3E-CONSOLIDATION.md. Preserve all exact prior evidence, scoped engine 100%, M3E 35% pending broader acceptance. No production 1111, frozen PR1334, personal data, original logger, engine, APK, deployment or intentional cancellation. Continue premium actual whole-app design, palette/accessibility and comparative acceptance.


## Latest continuation after b38d698d — use this checkpoint

2a186b7/342fa9b implement actual semantic palette preview choices, replacing accent-dot-only selection; 3f71411 adds actual four-width all-palette role/contrast/selection/immutability and light/dark captures. 6618b31 focuses existing Freestyle review, removing unrelated Today panels while preserving draft, navigation and exact approval; 8a8182d adds mounted exclusive review, retained draft, return path, routine review and immutable checks. Latest implementation 8a8182d8197c7e16bb759b01569aed5198c8743b. Exact queued runs 49026686115 (feature batch), 49026686109 (Freestyle), 49026686121/49026686122/49026686108. Palette test head 3f71411 feature batch 49026423725, Freestyle 49026423812, other runs in M3E-CONSOLIDATION.md. Prior four heads now 43/44 successful, one externally cancelled; no cancellation initiated. 49023642828/job 150790917463 independently verified exact Freestyle records, artifact 16638927588 verified CRC/digest/247 decoded PNGs, 246 distinct within archive, eight actual captures inspected; 49023594310 and 49023438603 passed. 49024380284 and 49025982533 passed, exact hard-miss reduction and rolling reconstruction independently read. 49024380333/49024340112 active, 49025982555/49025982561/49025982556 queued, 49025982625 active at observation. Resolve all exact-head workflows without cancelling, verify actual builder correction, retained custom draft, Progress comparison, gym context/geometry, shared Settings clear focus, Coach action priority, appearance geometry and focused Freestyle markers and screenshots. Scoped engine 100%, M3E 35% pending broader acceptance. Local git DNS reconfirmed unavailable; no local tests claimed. Continue genuine premium whole-app experience, contextual shared components, utilities, palette and comparative journeys; no production 1111, frozen PR1334, logger, engine, data, deployment, APK, migration or intentional cancellation.
