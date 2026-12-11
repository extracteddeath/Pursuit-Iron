/* Pursuit Iron 4.0 — M234 production release. */
const CACHE="pursuit-iron-production-v4-0-0-m234-candidate-selection-b1111-rc726c950a339cc14";
const PURSUIT_CACHE=/^pursuit-iron-(?:next-(?:beta|only|lab)|production)-/;
const SHELL=[
  "./app.css",
  "./favicon.ico",
  "./gallery.json",
  "./icons/icon-192-aa9e4b77f520.png",
  "./icons/icon-512-5bdeae240e55.png",
  "./icons/icon-maskable-512-1d7393c9a2de.png",
  "./index.html",
  "./manifest.webmanifest",
  "./modules/App.js",
  "./modules/app-storage-ownership.js",
  "./modules/auto-coach-surfaces.js",
  "./modules/backup-restore-panel.js",
  "./modules/cycle-plan-surfaces.js",
  "./modules/cycle-setup-drafts.js",
  "./modules/engine-api.js",
  "./modules/engine-shell.js",
  "./modules/exercise-notes.js",
  "./modules/exercise-picker-sheet.js",
  "./modules/exercise-variant-browse.js",
  "./modules/generation-runtime.js",
  "./modules/generation-worker.js",
  "./modules/global-search.js",
  "./modules/gym-load-fields.js",
  "./modules/gym-machine-variants.js",
  "./modules/history-editor.js",
  "./modules/home-week.js",
  "./modules/initial-transfer-settings.js",
  "./modules/injury-tools.js",
  "./modules/legacy-research-data.js",
  "./modules/legacy-transfer-readers.js",
  "./modules/loading-calculator.js",
  "./modules/machine-chart-scope.js",
  "./modules/main.js",
  "./modules/mobile-lifecycle.js",
  "./modules/next-engine/adaptive-cycle-upgrade.js",
  "./modules/next-engine/allocator.js",
  "./modules/next-engine/app-shell-adapter.js",
  "./modules/next-engine/arbiter.js",
  "./modules/next-engine/arm-coverage.js",
  "./modules/next-engine/athlete-response.js",
  "./modules/next-engine/candidate-optimization.js",
  "./modules/next-engine/capacity-generation.js",
  "./modules/next-engine/capacity-policy.js",
  "./modules/next-engine/coach-regression.js",
  "./modules/next-engine/config.js",
  "./modules/next-engine/cycle-runtime-adapter.js",
  "./modules/next-engine/cycles.js",
  "./modules/next-engine/domain-contracts.js",
  "./modules/next-engine/dose-reconciliation.js",
  "./modules/next-engine/engine-context.js",
  "./modules/next-engine/events.js",
  "./modules/next-engine/exercise-db.js",
  "./modules/next-engine/exercise-economy.js",
  "./modules/next-engine/exercise-selection-intelligence.js",
  "./modules/next-engine/explainability.js",
  "./modules/next-engine/extended-exercise-catalog.js",
  "./modules/next-engine/focus-intent.js",
  "./modules/next-engine/functional-coverage-repair.js",
  "./modules/next-engine/functional-coverage.js",
  "./modules/next-engine/generate.js",
  "./modules/next-engine/generation-recovery.js",
  "./modules/next-engine/history-contract.js",
  "./modules/next-engine/history.js",
  "./modules/next-engine/ledgers.js",
  "./modules/next-engine/live-autoregulation.js",
  "./modules/next-engine/loading.js",
  "./modules/next-engine/machine-instances.js",
  "./modules/next-engine/method-policy.js",
  "./modules/next-engine/observed-volume-response.js",
  "./modules/next-engine/percentage-protocols.js",
  "./modules/next-engine/performance.js",
  "./modules/next-engine/phase-policy.js",
  "./modules/next-engine/phase-transition.js",
  "./modules/next-engine/prescription.js",
  "./modules/next-engine/program-refresh-review.js",
  "./modules/next-engine/progression-style.js",
  "./modules/next-engine/public-mev.js",
  "./modules/next-engine/realizer-arm-repair.js",
  "./modules/next-engine/realizer-capacity-repair.js",
  "./modules/next-engine/realizer-dose-ledger.js",
  "./modules/next-engine/realizer-dose-repair.js",
  "./modules/next-engine/realizer-fragment-repair.js",
  "./modules/next-engine/realizer-hypertrophy.js",
  "./modules/next-engine/realizer-math.js",
  "./modules/next-engine/realizer-pairing.js",
  "./modules/next-engine/realizer-prescriptions.js",
  "./modules/next-engine/realizer-public-dose-repair.js",
  "./modules/next-engine/realizer-ranking.js",
  "./modules/next-engine/realizer-sequence.js",
  "./modules/next-engine/realizer-session-builder.js",
  "./modules/next-engine/realizer-strength.js",
  "./modules/next-engine/realizer-structure-repair.js",
  "./modules/next-engine/realizer-time-budget.js",
  "./modules/next-engine/realizer.js",
  "./modules/next-engine/recovery-realization.js",
  "./modules/next-engine/recovery.js",
  "./modules/next-engine/response.js",
  "./modules/next-engine/semantic-exercise-graph.js",
  "./modules/next-engine/session-shortening.js",
  "./modules/next-engine/setup-economy.js",
  "./modules/next-engine/shell-equipment.js",
  "./modules/next-engine/shell-projection.js",
  "./modules/next-engine/simulation.js",
  "./modules/next-engine/strength-construction-contract.js",
  "./modules/next-engine/techniques.js",
  "./modules/next-engine/topology.js",
  "./modules/next-engine/volume-repair.js",
  "./modules/next-engine/weekly-recovery.js",
  "./modules/next-engine/workout-history-adapter.js",
  "./modules/next-engine/workout-replay.js",
  "./modules/next-engine/workout-runtime.js",
  "./modules/pain-check.js",
  "./modules/plan-session-surfaces.js",
  "./modules/presentation-theme.js",
  "./modules/program-code.js",
  "./modules/program-duration.js",
  "./modules/program-exercise-options.js",
  "./modules/program-import-sheet.js",
  "./modules/program-last-performance.js",
  "./modules/program-load-wave.js",
  "./modules/program-manual-targets.js",
  "./modules/program-reference-surfaces.js",
  "./modules/program-review-surfaces.js",
  "./modules/program-review.js",
  "./modules/program-schedule-sheet.js",
  "./modules/program-settings-sheet.js",
  "./modules/program-share-sheet.js",
  "./modules/program-sheet-focus.js",
  "./modules/program-training-maxes.js",
  "./modules/program-volume-surfaces.js",
  "./modules/progress-overview.js",
  "./modules/release-notes.js",
  "./modules/rewrite-training.css",
  "./modules/routine-picker.js",
  "./modules/session-choice-dialog.js",
  "./modules/session-plan.js",
  "./modules/session-tools.js",
  "./modules/training-domain.js",
  "./modules/training-domain/analytics.js",
  "./modules/training-domain/catalog.js",
  "./modules/training-domain/history-import.js",
  "./modules/training-domain/loading-tools.js",
  "./modules/training-domain/prescriptions.js",
  "./modules/training-domain/programs.js",
  "./modules/training-domain/records.js",
  "./modules/training-domain/starting-load.js",
  "./modules/ui-choice-navigation.js",
  "./modules/ui-disclosure.js",
  "./modules/ui-layout.js",
  "./modules/ui-menu.js",
  "./modules/ui-motion.js",
  "./modules/ui-primitives.js",
  "./modules/ui-sheet.js",
  "./modules/wizard-stability.js",
  "./modules/workout-context.js",
  "./modules/workout-machine-runtime.js",
  "./modules/workout-machine-switch.css",
  "./modules/workout-nav-labels.js",
  "./modules/workout-pr.js",
  "./modules/workout-readiness.js",
  "./modules/workout-session-controls.js",
  "./privacy.html",
  "./rewrite-engine/531-wave-append.mjs",
  "./rewrite-engine/accessory-recovery.mjs",
  "./rewrite-engine/achievements.mjs",
  "./rewrite-engine/amplifier-history.mjs",
  "./rewrite-engine/amplifier-progression.mjs",
  "./rewrite-engine/archived-restart.mjs",
  "./rewrite-engine/automatic-exposures.mjs",
  "./rewrite-engine/automatic-intent.mjs",
  "./rewrite-engine/automatic-techniques.mjs",
  "./rewrite-engine/boundary-load.mjs",
  "./rewrite-engine/browser-builder-choices.mjs",
  "./rewrite-engine/browser-engine-authority.mjs",
  "./rewrite-engine/browser-renewal-inputs.mjs",
  "./rewrite-engine/browser-training-bootstrap.mjs",
  "./rewrite-engine/browser-training-controller.mjs",
  "./rewrite-engine/browser-training-entry.mjs",
  "./rewrite-engine/browser-training-screen.mjs",
  "./rewrite-engine/browser-training-view.mjs",
  "./rewrite-engine/browser-workspace-store.mjs",
  "./rewrite-engine/captured-gym-import.mjs",
  "./rewrite-engine/captured-injury-import.mjs",
  "./rewrite-engine/catalog-contract.mjs",
  "./rewrite-engine/clock-training-evidence.mjs",
  "./rewrite-engine/coach-adaptation.mjs",
  "./rewrite-engine/coach-assessment.mjs",
  "./rewrite-engine/coach-phase.mjs",
  "./rewrite-engine/constrained-session-policy.mjs",
  "./rewrite-engine/construct-cycle.mjs",
  "./rewrite-engine/construct-week.mjs",
  "./rewrite-engine/constructive-retention.mjs",
  "./rewrite-engine/continuous-history.mjs",
  "./rewrite-engine/continuous-policy.mjs",
  "./rewrite-engine/continuous-renewal.mjs",
  "./rewrite-engine/double-progression.mjs",
  "./rewrite-engine/equipment-switch.mjs",
  "./rewrite-engine/exercise-alternatives.mjs",
  "./rewrite-engine/exercise-effectiveness.mjs",
  "./rewrite-engine/exercise-feedback.mjs",
  "./rewrite-engine/garage-gym-starter.mjs",
  "./rewrite-engine/gym-registry.mjs",
  "./rewrite-engine/gzclp-progression.mjs",
  "./rewrite-engine/injury-adjustment.mjs",
  "./rewrite-engine/injury-catalog.mjs",
  "./rewrite-engine/injury-journal.mjs",
  "./rewrite-engine/interruption-return.mjs",
  "./rewrite-engine/legacy-advanced-progression.mjs",
  "./rewrite-engine/legacy-app-source.mjs",
  "./rewrite-engine/legacy-calibration.mjs",
  "./rewrite-engine/legacy-capture.mjs",
  "./rewrite-engine/legacy-continuous-transfer.mjs",
  "./rewrite-engine/legacy-effort-profile.mjs",
  "./rewrite-engine/legacy-injury-import.mjs",
  "./rewrite-engine/legacy-library-stage.mjs",
  "./rewrite-engine/legacy-load-evidence.mjs",
  "./rewrite-engine/legacy-migration-candidate.mjs",
  "./rewrite-engine/legacy-migration-contract.mjs",
  "./rewrite-engine/legacy-migration-scope.mjs",
  "./rewrite-engine/legacy-pair-bridge.mjs",
  "./rewrite-engine/legacy-percentage-inventory.mjs",
  "./rewrite-engine/legacy-percentage-issuance-contract.mjs",
  "./rewrite-engine/legacy-prescription-review.mjs",
  "./rewrite-engine/legacy-profile-import.mjs",
  "./rewrite-engine/legacy-program-share.mjs",
  "./rewrite-engine/legacy-queued-renewal.mjs",
  "./rewrite-engine/legacy-settings.mjs",
  "./rewrite-engine/legacy-starting-load.mjs",
  "./rewrite-engine/legacy-technique-bridge.mjs",
  "./rewrite-engine/live-adjustment.mjs",
  "./rewrite-engine/load-inventory.mjs",
  "./rewrite-engine/load-transition.mjs",
  "./rewrite-engine/manual-prescription-issuance.mjs",
  "./rewrite-engine/migrated-construction-inputs.mjs",
  "./rewrite-engine/mixed-equipment-receipts.mjs",
  "./rewrite-engine/nsuns-progression.mjs",
  "./rewrite-engine/observed-volume.mjs",
  "./rewrite-engine/original-app-recovery.mjs",
  "./rewrite-engine/pair-policy.mjs",
  "./rewrite-engine/pair-runtime.mjs",
  "./rewrite-engine/peak-event.mjs",
  "./rewrite-engine/percentage-prescription.mjs",
  "./rewrite-engine/percentage-recalibration.mjs",
  "./rewrite-engine/performance-records.mjs",
  "./rewrite-engine/phase-load-continuity.mjs",
  "./rewrite-engine/phase-policy.mjs",
  "./rewrite-engine/plan-comparison.mjs",
  "./rewrite-engine/plan-operations.mjs",
  "./rewrite-engine/plan-transactions.mjs",
  "./rewrite-engine/prescription-policy.mjs",
  "./rewrite-engine/program-sharing.mjs",
  "./rewrite-engine/progression-selection.mjs",
  "./rewrite-engine/ramp-volume-progression.mjs",
  "./rewrite-engine/recovery-construction.mjs",
  "./rewrite-engine/recovery-policy.mjs",
  "./rewrite-engine/rep-flex.mjs",
  "./rewrite-engine/scheduled-workout.mjs",
  "./rewrite-engine/session-readiness.mjs",
  "./rewrite-engine/session-runtime.mjs",
  "./rewrite-engine/shared-basis-recovery.mjs",
  "./rewrite-engine/shared-strength.mjs",
  "./rewrite-engine/short-session.mjs",
  "./rewrite-engine/staged-legacy-calibration.mjs",
  "./rewrite-engine/strength-club.mjs",
  "./rewrite-engine/strength-evidence.mjs",
  "./rewrite-engine/strength-intensity-curve.mjs",
  "./rewrite-engine/strength-loading.mjs",
  "./rewrite-engine/strength-profile.mjs",
  "./rewrite-engine/strength-scheme.mjs",
  "./rewrite-engine/strength-standards.mjs",
  "./rewrite-engine/supplemental-basis.mjs",
  "./rewrite-engine/technique-policy.mjs",
  "./rewrite-engine/technique-runtime.mjs",
  "./rewrite-engine/temporary-load.mjs",
  "./rewrite-engine/texas-progression.mjs",
  "./rewrite-engine/training-calendar.mjs",
  "./rewrite-engine/training-max.mjs",
  "./rewrite-engine/training-mode-view.mjs",
  "./rewrite-engine/training-notes.mjs",
  "./rewrite-engine/training-profile.mjs",
  "./rewrite-engine/warmup-policy.mjs",
  "./rewrite-engine/wave-renewal.mjs",
  "./rewrite-engine/workout-clock.mjs",
  "./rewrite-engine/workspace-backup.mjs",
  "./vendor/lucide-react.js",
  "./vendor/react-dom-client.js",
  "./vendor/react-dom.js",
  "./vendor/react-jsx-runtime.js",
  "./vendor/react-shared-JU7Z5GYC.js",
  "./vendor/react-shared-V673FGIV.js",
  "./vendor/react.js"
];
const RESCUE_CACHE='pursuit-iron-production-m100';
// Builds 1109/1110 did not expose Restart in the replacement UI. Only
// these exact caches may bypass the waiting state. Existing documents
// retain their old shell until a real navigation, not an automatic reload.
const UPDATE_BRIDGE_CACHES=[
  'pursuit-iron-production-v4-0-0-m234-candidate-selection-b1109-r079f153e135cbf94',
  'pursuit-iron-production-v4-0-0-m234-candidate-selection-b1110-r76480354184500ad'
];
// A later normal release must not mistake a retained bridge cache for
// the active predecessor. The presence of another modern shell disables
// the exceptional automatic activation path.
const previousBridgeCache=keys=>keys.some(k=>k!==CACHE&&PURSUIT_CACHE.test(k)&&Number(k.match(/-b(\d+)-r/)?.[1]??0)>=1111)?null:
  UPDATE_BRIDGE_CACHES.find(k=>keys.includes(k));
// Default old controlled documents to the predecessor. Navigation
// explicitly marks the resulting new document before returning its shell.
// Persist the handoff in Cache Storage before skipWaiting: Chromium may
// announce controllerchange before the activation handler has finished.
const previousUrl=()=>new URL('./__update_bridge_previous__',self.registration.scope).href;
const newDocumentUrl=id=>new URL('./__update_bridge_new__/'+encodeURIComponent(id),self.registration.scope).href;
self.addEventListener('install',e=>{e.waitUntil((async()=>{
  const c=await caches.open(CACHE);await c.addAll(SHELL.map(u=>new Request(u,{cache:'reload'})));
  const keys=await caches.keys(),previous=previousBridgeCache(keys);
  if(previous)await c.put(previousUrl(),new Response(previous));
  if(keys.includes(RESCUE_CACHE)||previous)await self.skipWaiting();
})());});
self.addEventListener('message',e=>{if(e.data&&e.data.type==='SKIP_WAITING')e.waitUntil(self.skipWaiting());});
self.addEventListener('activate',e=>{e.waitUntil((async()=>{
  const keys=await caches.keys(),previous=previousBridgeCache(keys);
  const c=await caches.open(CACHE);
  if(previous)await c.put(previousUrl(),new Response(previous));
  else await c.delete(previousUrl());
  await Promise.all(keys.filter(k=>k!==CACHE&&k!==previous&&(PURSUIT_CACHE.test(k)||/^wpb-shell-/.test(k))).map(k=>caches.delete(k)));
  // skipWaiting changes the controller for existing controlled documents.
  // Do not additionally claim uncontrolled pages during this bridge.
  if(!previous)await self.clients.claim();
})());});
async function shellForRequest(e){
  const current=await caches.open(CACHE);
  if(e.request.mode==='navigate'){
    if(e.resultingClientId)await current.put(newDocumentUrl(e.resultingClientId),new Response('new'));
    return current;
  }
  if(e.clientId){
    const previous=await current.match(previousUrl());
    if(previous&&!(await current.match(newDocumentUrl(e.clientId)))){
      const name=await previous.text();
      if(UPDATE_BRIDGE_CACHES.includes(name))return caches.open(name);
    }
  }
  return current;
}
self.addEventListener('fetch',e=>{const r=e.request;if(r.method!=='GET')return;
// Android checks this stable manifest URL independently of our in-app update prompt.
// Always offer the current network manifest, while retaining the certified offline copy.
const manifestUrl=new URL('./manifest.webmanifest',self.registration.scope);
const requestUrl=new URL(r.url);
if(requestUrl.origin===manifestUrl.origin&&requestUrl.pathname===manifestUrl.pathname){
  e.respondWith((async()=>{const c=await caches.open(CACHE);try{const res=await fetch(new Request(r,{cache:'no-cache'}));if(res.ok){await c.put(manifestUrl.href,res.clone()).catch(()=>{});return res;}}catch{}const saved=await c.match(manifestUrl.href);return saved||new Response('Manifest unavailable',{status:503});})());return;
}
if(r.mode==='navigate'){
  // Known documents (including the privacy policy) keep their own content.
  // Unmatched app routes retain the installed shell as their offline fallback.
  e.respondWith(shellForRequest(e).then(async c=>(await c.match(r,{ignoreSearch:true}))||(await c.match('./index.html'))||fetch(r)));
  return;
}
e.respondWith(shellForRequest(e).then(c=>c.match(r,{ignoreSearch:true}).then(x=>x||fetch(r).then(res=>{if(res&&res.status===200&&res.type==='basic')c.put(r,res.clone()).catch(()=>{});return res;}))));});

