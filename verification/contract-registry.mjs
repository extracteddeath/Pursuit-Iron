import fs from 'node:fs';
import path from 'node:path';

export const contractGroups = Object.freeze({
    generation: Object.freeze([
        'r7-strength-capacity-test.mjs',
        'r8-continuity-evidence-test.mjs',
        'r9-mixed-goal-fidelity-test.mjs',
        'r10-regional-compact-test.mjs',
        'r11-amplifier-execution-test.mjs',
        'm196-capacity-band-regression-test.mjs',
        'm197-capacity-monotonic-test.mjs',
        'm198-creation-audit.mjs',
        'm199-wizard-feasibility-test.mjs',
        'm199-volume-repair-test.mjs',
        'm200-regional-dose-test.mjs',
        'm202-locked-cycle-dose-test.mjs',
        'm206-working-week-dose-test.mjs',
        'm303-cycle-volume-test.mjs',
        'm304-realized-week-volume-test.mjs',
        'm307-focused-region-transition-test.mjs',
        'm310-cycle-comparison-test.mjs',
        'm311-adaptive-upgrade-test.mjs',
        'm326-cycle-refresh-test.mjs',
        'm313-edited-cycle-boundary-test.mjs',
        'm317-weekly-projection-performance-test.mjs',
        'worker-benchmark-evidence-test.mjs',
        'm319-catalog-performance-test.mjs',
        'm321-all-week-strength-quality-test.mjs',
        'm344-powerbuilding-strength-practice-test.mjs',
        'm323-cycle-replay-test.mjs',
        'm324-session-summary-test.mjs'
    ]),
    adaptation: Object.freeze([
        'r11-issued-effort-test.mjs',
        'r12-top-backoff-issuance-test.mjs',
        'r14-auto-coach-test.mjs',
        'r15-auto-coach-lifecycle-test.mjs',
        'r16-auto-coach-matrix-test.mjs',
        'r16-auto-coach-settings-test.mjs',
        'r18-auto-coach-preference-rollover-test.mjs',
        'r19-auto-coach-chronology-test.mjs',
        'm235-engine-verification-test.mjs',
        'focused-taper-differential-test.mjs',
        'focused-rebalance-equivalence-test.mjs',
        'm234-candidate-optimization-test.mjs',
        'm233-semantic-exercise-graph-test.mjs',
        'm232-live-autoregulation-test.mjs',
        'm231-athlete-response-test.mjs',
        'm230-realizer-decomposition-test.mjs',
        'm229-domain-contracts-test.mjs',
        'm228-canonical-boundary-test.mjs',
        'm224-engine-hardening-test.mjs',
        'm225-history-provenance-test.mjs',
        'm327-session-swap-provenance-test.mjs',
        'm328-workout-swap-undo-test.mjs',
        'm226-engine-boundary-integrity-test.mjs',
        'm227-request-canonicalization-test.mjs',
        'm222-custom-program-parity-test.mjs',
        'm221-engine-input-stability-test.mjs',
        'm181-dose-reconciliation-test.mjs',
        'm182-exercise-selection-intelligence-test.mjs',
        'm182-selection-matrix.mjs',
        'm183-progression-safeguards-test.mjs',
        'm184-longitudinal-evidence-test.mjs',
        'm185-phase-specialization-test.mjs',
        'm186-explainable-block-review-test.mjs',
        'm189-adaptive-progression-selection-test.mjs',
        'm189-integration-wiring-test.mjs',
        'm190-progression-lifecycle-test.mjs',
        'm191-progression-explainability-ui-test.mjs',
        'm192-progression-transition-deltas-test.mjs',
        'm193-cycle-progression-context-test.mjs',
        'm194-simulation-progression-parity-test.mjs',
        'm214-executable-prescription-sync-test.mjs',
        'm215-cycle-duration-test.mjs'
    ]),
    quality: Object.freeze([
        'b888-session-choices-test.mjs',
        'b944-readiness-test.mjs',
        'b959-dialog-owner-test.mjs',
        'b966-context-menu-keyboard-test.mjs',
        'b961-dialog-css-owner-test.mjs',
        'b945-plate-calculator-test.mjs',
        'b946-machine-loading-grid-test.mjs',
        'm180-coach-quality-oracle-test.mjs',
        'm180-coach-quality-matrix.mjs',
        'm187-premium-ux-test.mjs',
        'm188-novice-strength-fragmentation-test.mjs',
        'm188-production-torture-test.mjs'
    ]),
    integration: Object.freeze([
        // Draft PRs run this group, so approved fixes receive early runnable evidence.
        'program-refresh-review-test.mjs',
        'b1078-optimize-dead-ends-test.mjs',
        'public-training-display-labels-test.mjs',
        'm378-web-approved-regressions-test.mjs',
        'machine-instances-test.mjs',
        'b1012-machine-ab-discoverability-test.mjs',
        'b1015-last-set-technique-machine-tool-test.mjs',
        'b1025-myo-mini-load-contract-test.mjs',
        'b1016-strength-notes-machine-history-test.mjs',
        'repo-hygiene-test.mjs',
        'home-entry-hierarchy-test.mjs',
        'prototype-features-test.mjs',
        'home-utility-owner-test.mjs',
        'home-template-owner-test.mjs',
        'plan-fixed-utility-owner-test.mjs',
        'css-cascade-owner-inventory-test.mjs',
        'css-adjacent-owner-merge-test.mjs',
        'css-superseded-priority-retirement-test.mjs',
        'plan-choice-ownership-test.mjs',
        'ui-ownership-test.mjs',
        'm3e-frontend-foundation-test.mjs',
        'b960-static-presentation-test.mjs',
        'b972-context-owners-test.mjs',
        'b973-panel-owner-test.mjs',
        'b975-live-notice-owner-test.mjs',
        'b976-program-workout-geometry-test.mjs',
        'b977-shared-presentation-owner-test.mjs',
        'b982-workout-presentation-owner-test.mjs',
        'b987-strength-presentation-test.mjs',
        'b988-gallery-presentation-test.mjs',
        'b990-dead-css-ownership-test.mjs',
        'b991-workout-program-header-test.mjs',
        'b992-program-sheet-focus-test.mjs',
        'b993-workout-info-presentation-test.mjs',
        'b994-workout-finish-presentation-test.mjs',
        'b995-program-sheet-state-a11y-test.mjs',
        'b996-program-ux-consolidation-test.mjs',
        'b998-ui-controls-test.mjs',
        'b999-plan-review-m3-test.mjs',
        'b1000-workout-controls-test.mjs',
        'b1033-motion-batching-test.mjs',
        'b1034-style-recalc-test.mjs',
        'b1035-startup-and-week-test.mjs',
        'b1037-program-day-surface-test.mjs',
        'b1045-sheet-chrome-test.mjs',
        'b1048-component-owners-test.mjs',
        'b1056-live-coach-test.mjs',
        'b1001-root-font-owner-test.mjs',
        'b1011-m3e-foundation-test.mjs',
        'b1012-exercise-variant-browse-test.mjs',
        'b1014-requested-exercise-coverage-test.mjs',
        'ui-card-architecture-test.mjs',
        'shared-metric-owner-test.mjs',
        'shared-sheet-heading-owner-test.mjs',
        'shared-ui-coverage-inventory-test.mjs',
        'ui-element-coverage-test.mjs',
        'b1092-primitive-ref-forwarding-test.mjs',
        'b1094-dialog-focus-ownership-test.mjs',
        'b1097-shared-overline-tag-search-test.mjs',
        'b1097-css-structure-test.mjs',
        'b1097-native-lists-test.mjs',
        'shared-plan-disclosure-owners-test.mjs',
        'shared-review-surface-owners-test.mjs',
        'm3e-expressive-components-test.mjs',
        'settings-service-surface-test.mjs',
        'shared-control-pilot-test.mjs',
        'settings-segmented-owner-test.mjs',
        'gallery-card-owner-test.mjs',
        'design-progress-status-owner-test.mjs',
        'b983-cascade-debt-test.mjs',
        'b964-scroll-layout-owner-test.mjs',
        'b965-workout-shell-layout-owner-test.mjs',
        'b910-settings-wizard-polish-test.mjs',
        'b909-coach-simplification-test.mjs',
        'b906-dialog-motion-polish-test.mjs',
        'b905-prototype-transfer-test.mjs',
        'b904-session-review-test.mjs',
        'shorter-session-test.mjs',
        'b894-cycle-conversion-test.mjs',
        'b893-custom-cycle-test.mjs',
        'b907-profile-polish-test.mjs',
        'b892-profile-share-test.mjs',
        'b891-chart-favorites-test.mjs',
        'b890-cycle-effort-test.mjs',
        'b889-injury-journal-test.mjs',
        'b887-home-masthead-motion-test.mjs',
        'b886-set-number-options-test.mjs',
        'b885-stable-workout-rows-test.mjs',
        'b884-workout-hierarchy-test.mjs',
        'b947-workout-nav-abbreviations-test.mjs',
        'b948-persistent-update-workout-test.mjs',
        'b951-progression-pr-contract-test.mjs',
        'b883-native-loading-step-test.mjs',
        'b881-history-import-test.mjs',
        'b880-play-foundation-test.mjs',
        'b879-experience-tier-test.mjs',
        'b878-program-number-display-test.mjs',
        'b875-workout-context-test.mjs',
        'b860-selective-improvements-test.mjs',
        'm265-worker-generation-test.mjs',
        'm237-ci-supply-chain-test.mjs',
        'm236-verification-topology-test.mjs',
        'm236-runtime-reachability-test.mjs',
        'custom-progression-safety-test.mjs',
        'b908-cycle-polish-test.mjs',
        'cycle-overview-ui-test.mjs',
        'engine-authority-test.mjs',
        'full-engine-import-test.mjs',
        'history-edit-integrity-test.mjs',
        'history-volume-integrity-test.mjs',
        'm167-legacy-dose-cycle-test.mjs',
        'm170-engine-correctness-test.mjs',
        'm171-transaction-context-test.mjs',
        'm172-actual-strength-baseline-test.mjs',
        'm173-integration-torture-test.mjs',
        'm173-pwa-resilience-test.mjs',
        'm174-causal-cycle-state-test.mjs',
        'm175-longitudinal-adaptation-memory-test.mjs',
        'm176-workout-restore-hardening-test.mjs',
        'm177-history-merge-integrity-test.mjs',
        'm201-workout-prescription-test.mjs',
        'b936-weekly-load-grid-test.mjs',
        'm395-starting-load-and-recovery-test.mjs',
        'm396-loading-tools-test.mjs',
        'm204-prescription-ownership-test.mjs',
        'm205-engine-cleanup-test.mjs',
        'm217-android-lifecycle-test.mjs',
        'm219-ui-integration-test.mjs',
        'b846-gym-bar-weights-test.mjs',
        'm220-day-progression-test.mjs',
        'm340-engine-lifecycle-journey-test.mjs',
        'm341-adversarial-lifecycle-test.mjs',
        'm342-seeded-longitudinal-test.mjs',
        'm343-multicycle-recovery-test.mjs',
        'm344-recovery-exit-plateau-test.mjs',
        'm346-plateau-evidence-test.mjs',
        'm347-stagnation-decision-test.mjs',
        'm348-observed-volume-response-test.mjs',
        'prescription-integrity-test.mjs',
        'programs-test.mjs',
        'progression-safety-test.mjs',
        'set-display-integrity-test.mjs',
        'shell-progression-safety-test.mjs',
        'swap-scroll-integrity-test.mjs'
    ])
});

export const browserShards = Object.freeze({
    lifecycle: Object.freeze([
        'b1080-feature-map-navigation-browser-test.mjs',
        'm178-pwa-update-browser-test.mjs',
        'm217-android-lifecycle-browser-test.mjs',
        'm218-phone-polish-browser-test.mjs'
    ]),
    workout: Object.freeze([
        'shorter-session-browser-test.mjs',
        'b896-expressive-workout-browser-test.mjs',
        'b993-workout-info-browser-test.mjs',
        'b1013-workout-machine-quick-switch-browser-test.mjs',
        'b994-workout-finish-browser-test.mjs',
        'b889-injury-journal-browser-test.mjs',
        'b886-set-number-options-browser-test.mjs',
        'b825-logging-layout-browser-test.mjs',
        'r72-workout-browser-test.mjs',
        'm201-workout-prescription-browser-test.mjs',
        'm214-executable-prescription-sync-browser-test.mjs',
        'm232-live-autoregulation-browser-test.mjs',
        'b944-readiness-browser-test.mjs',
        'b980-pr-notification-browser-test.mjs',
        'b880-wake-lock-browser-test.mjs',
        'b882-workout-reason-browser-test.mjs'
    ]),
    program: Object.freeze([
        'b1010-round-touch-browser-test.mjs',
        'b995-program-schedule-browser-test.mjs',
        'b894-cycle-conversion-browser-test.mjs',
        'b893-custom-cycle-browser-test.mjs',
        'b890-cycle-browsing-browser-test.mjs',
        'r19-auto-coach-consent-browser-test.mjs',
        'remaining-refresh-persistence-browser-test.mjs',
        'b1078-finished-block-optimize-browser-test.mjs',
        'm324-session-summary-browser-test.mjs',
        'm199-volume-repair-browser-test.mjs',
        'm215-cycle-duration-browser-test.mjs',
        'm220-day-progression-browser-test.mjs'
    ]),
    'integration': Object.freeze([
        'b1012-exercise-variant-browse-browser-test.mjs',
        'home-entry-hierarchy-browser-test.mjs',
        'prototype-features-browser-test.mjs',
        'b911-chart-favorites-polish-browser-test.mjs',
        'b907-profile-polish-browser-test.mjs',
        'b905-prototype-transfer-browser-test.mjs',
        'b904-session-review-browser-test.mjs',
        'b899-stable-screen-browser-test.mjs',
        'b888-session-choices-browser-test.mjs',
        'm328-workout-swap-undo-browser-test.mjs',
        'b887-home-masthead-motion-browser-test.mjs',
        'b881-history-import-browser-test.mjs',
        'b875-contextual-dock-browser-test.mjs',
        'b860-selective-improvements-browser-test.mjs'
    ]),
    'integration-motion': Object.freeze([
        'b831-expressive-motion-browser-test.mjs',
        'r53-semantic-plan-browser-test.mjs',
        'r54-cross-screen-browser-test.mjs',
        'r65-adaptive-shell-browser-test.mjs'
    ]),
    'integration-accessibility': Object.freeze([
        'b1036-spacing-browser-test.mjs',
        'shared-control-routed-visual-browser-test.mjs',
        'm3e-shared-components-browser-test.mjs',
        'ui-dom-ownership-browser-test.mjs',
        'r74-accessibility-browser-test.mjs',
        'b959-session-dialog-browser-test.mjs',
        'b992-program-sheet-focus-browser-test.mjs',
        'b996-program-ux-consolidation-browser-test.mjs',
        'b1000-workout-controls-browser-test.mjs',
        'b1001-root-font-owner-browser-test.mjs',
        'shared-control-pilot-browser-test.mjs',
        'settings-segmented-browser-test.mjs',
        'gallery-card-browser-test.mjs',
        'design-progress-status-browser-test.mjs',
        'b998-ui-controls-browser-test.mjs',
        'b999-plan-review-m3-browser-test.mjs',
        'b966-context-menu-keyboard-browser-test.mjs'
    ]),
    'integration-data': Object.freeze([
        'r76-cross-screen-form-zoom-browser-test.mjs',
        'b846-gym-bar-weights-browser-test.mjs',
        'm395-starting-load-browser-test.mjs',
        'm396-loading-tools-browser-test.mjs',
        'm265-worker-generation-browser-test.mjs',
        'm318-throttled-cycle-performance-browser-test.mjs',
        'm219-ui-integration-browser-test.mjs',
        'm222-custom-program-parity-browser-test.mjs',
        'm225-percentage-workout-browser-test.mjs'
    ]),
    // Definitive UI (ui-next) boards on the real session. ui-next is not in
    // the release graph yet; iron-functional-completion runs these.
    'definitive-ui': Object.freeze([
        'm3e-builder-intent-browser-test.mjs',
        'm3e-data-board-csv-browser-test.mjs',
        'm3e-recap-history-browser-test.mjs',
        'b1124-way-back-and-update-browser-test.mjs',
        'b1125-core-workout-browser-test.mjs'
    ])
});

export const releaseTests = Object.freeze([
    'm223-icon-update-test.mjs'
]);

const specialExecutableFiles = new Set([
    'm180-coach-quality-matrix.mjs',
    'm182-selection-matrix.mjs',
    'm198-creation-audit.mjs'
]);

export function verifyContractRegistry(root = process.cwd()) {
    const verificationDir = path.join(root, 'verification');
    const owned = new Map();
    const register = (owner, file) => {
        if (owned.has(file))
            throw new Error(`Verification gate ${file} is owned by both ${owned.get(file)} and ${owner}.`);
        if (!fs.existsSync(path.join(verificationDir, file)))
            throw new Error(`Registered verification gate is missing: ${file}.`);
        owned.set(file, owner);
    };

    for (const [group, files] of Object.entries(contractGroups))
        for (const file of files) register(`contract:${group}`, file);
    for (const [shard, files] of Object.entries(browserShards))
        for (const file of files) register(`browser:${shard}`, file);
    for (const file of releaseTests)
        register('release', file);

    const executable = fs.readdirSync(verificationDir)
        .filter(file => file.endsWith('-test.mjs') || specialExecutableFiles.has(file))
        .sort();
    const unowned = executable.filter(file => !owned.has(file));
    if (unowned.length)
        throw new Error(`Executable verification files without an owner: ${unowned.join(', ')}.`);

    return Object.freeze({
        ownedCount: owned.size,
        contractCount: Object.values(contractGroups).flat().length,
        browserCount: Object.values(browserShards).flat().length,
        releaseCount: releaseTests.length
    });
}


// The two most expensive integration files measured ~45s each on the
// 162s ec790f1 source run. Keep them in separate runner checkouts; all
// remaining contracts run together. Partitioning does not skip a gate.
export const integrationPartitions=Object.freeze(['optimize','refresh','remaining']);
export function contractPartition(group,partition='all'){
    const files=contractGroups[group];
    if(!files)throw new Error('Unknown contract group: '+group);
    if(partition==='all')return files;
    if(group!=='integration'||!integrationPartitions.includes(partition))
        throw new Error('Unknown contract partition: '+group+'/'+partition);
    const heavy={
        optimize:'b1078-optimize-dead-ends-test.mjs',
        refresh:'program-refresh-review-test.mjs'
    };
    for(const file of Object.values(heavy))
        if(!files.includes(file))throw new Error('Missing heavy integration contract: '+file);
    if(partition==='remaining')return files.filter(file=>!Object.values(heavy).includes(file));
    return [heavy[partition]];
}
