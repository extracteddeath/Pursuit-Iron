import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const marker='M3E_CUSTOM_SHORT_SESSION';
const expected={actual:true,planned:6,retained:2,exactCatalog:true,forgedCreditRefused:true,
    exactStock:true,omission:true,exactReceipts:true,fullNextDose:true,heldLoad:true,coldReplay:true,immutable:true};
const prefix='# '+marker+' ';
const lines=readFileSync(process.argv[2],'utf8').split(/\r?\n/).filter(l=>l.startsWith(prefix));
assert.equal(lines.length,1,marker+' must occur exactly once');
assert.deepEqual(JSON.parse(lines[0].slice(prefix.length)),expected);
console.log(marker+'_CONTRACT',JSON.stringify({fields:Object.keys(expected).length,exact:true}));

const readinessMarker='M3E_CUSTOM_HISTORICAL_READINESS';
const readinessExpected={actual:true,performedSets:2,omittedSets:4,recentMilliSets:2000,plannedMilliSets:3000,combinedMilliSets:5000,
    canonicalOnly:true,changedCatalogIgnored:true,exactOverlap:true,corruptReplayRefused:true,immutable:true};
const readinessPrefix='# '+readinessMarker+' ';
const readinessLines=readFileSync(process.argv[2],'utf8').split(/\r?\n/).filter(l=>l.startsWith(readinessPrefix));
assert.equal(readinessLines.length,1,readinessMarker+' must occur exactly once');
assert.deepEqual(JSON.parse(readinessLines[0].slice(readinessPrefix.length)),readinessExpected);
console.log(readinessMarker+'_CONTRACT',JSON.stringify({fields:Object.keys(readinessExpected).length,exact:true}));

const currentMarker='M3E_CUSTOM_CURRENT_READINESS';
const currentExpected={actualHistory:true,exactCatalog:true,forgedRefused:true,missingRefused:true,
    recentMilliSets:2000,plannedMilliSets:6000,combinedMilliSets:8000,consentRequired:true,tamperRefused:true,
    temporaryRefused:true,fullDose:6,heldLoad:25,coldReplay:true,immutable:true};
const currentPrefix='# '+currentMarker+' ';
const currentLines=readFileSync(process.argv[2],'utf8').split(/\r?\n/).filter(l=>l.startsWith(currentPrefix));
assert.equal(currentLines.length,1,currentMarker+' must occur exactly once');
assert.deepEqual(JSON.parse(currentLines[0].slice(currentPrefix.length)),currentExpected);
console.log(currentMarker+'_CONTRACT',JSON.stringify({fields:Object.keys(currentExpected).length,exact:true}));

const modeMarker='M3E_PERSONAL_READINESS_MODE';
const modeExpected={review:true,exactMode:true,forgedRefused:true,invalidRefused:true,livePolicyRefused:true,
    activeRefused:true,recipe:true,unchangedWeeks:true,noOp:true,actualIssuance:true,immutable:true};
const modePrefix='# '+modeMarker+' ';
const modeLines=readFileSync(process.argv[2],'utf8').split(/\r?\n/).filter(l=>l.startsWith(modePrefix));
assert.equal(modeLines.length,1,modeMarker+' must occur exactly once');
assert.deepEqual(JSON.parse(modeLines[0].slice(modePrefix.length)),modeExpected);
console.log(modeMarker+'_CONTRACT',JSON.stringify({fields:Object.keys(modeExpected).length,exact:true}));

for(const [marker,expected] of [
    ['M3E_PERSONAL_PROGRAM_REST',{review:true,exactCatalog:true,forgedRefused:true,completedRefused:true,recipe:true,sets:3,previousRest:90,nextRest:120,addedSeconds:60,actual:true,timer:true,progressionUnchanged:true,coldReplay:true,immutable:true}],
    ['M3E_PERSONAL_REST_RECONSTRUCTION',{optimizeNoOp:true,refreshNoOp:true,commit:true,undo:true,exactWeeks:true,exactCatalog:true,recipe:true,immutable:true}]
]){
    const prefix='# '+marker+' ';
    const lines=readFileSync(process.argv[2],'utf8').split(/\r?\n/).filter(l=>l.startsWith(prefix));
    assert.equal(lines.length,1,marker+' must occur exactly once');
    assert.deepEqual(JSON.parse(lines[0].slice(prefix.length)),expected);
    console.log(marker+'_CONTRACT',JSON.stringify({fields:Object.keys(expected).length,exact:true}));
}

const orderMarker='M3E_PERSONAL_EXERCISE_ORDER';
const orderExpected={review:true,exactCatalog:true,forgedRefused:true,sets:6,unchangedAudit:true,unchangedOtherWeeks:true,
    optimize:true,refresh:true,undo:true,reapply:true,actualOrder:true,receipts:2,coldReplay:true,immutable:true};
const orderPrefix='# '+orderMarker+' ';
const orderLines=readFileSync(process.argv[2],'utf8').split(/\r?\n/).filter(l=>l.startsWith(orderPrefix));
assert.equal(orderLines.length,1,orderMarker+' must occur exactly once');
assert.deepEqual(JSON.parse(orderLines[0].slice(orderPrefix.length)),orderExpected);
console.log(orderMarker+'_CONTRACT',JSON.stringify({fields:Object.keys(orderExpected).length,exact:true}));

const prescriptionMarker='M3E_PERSONAL_PROGRAM_PRESCRIPTION';
const prescriptionExpected={review:true,exactCatalog:true,forgedRefused:true,completedRefused:true,methodTransitionRefused:true,sets:3,
    unchangedTiming:true,unchangedOtherWeeks:true,recipe:true,optimize:true,refresh:true,undo:true,reapply:true,actual:true,
    progressionReference:true,coldReplay:true,immutable:true};
const prescriptionPrefix='# '+prescriptionMarker+' ';
const prescriptionLines=readFileSync(process.argv[2],'utf8').split(/\r?\n/).filter(l=>l.startsWith(prescriptionPrefix));
assert.equal(prescriptionLines.length,1,prescriptionMarker+' must occur exactly once');
assert.deepEqual(JSON.parse(prescriptionLines[0].slice(prescriptionPrefix.length)),prescriptionExpected);
console.log(prescriptionMarker+'_CONTRACT',JSON.stringify({fields:Object.keys(prescriptionExpected).length,exact:true}));

const combinedMarker='M3E_PERSONAL_ORDER_THEN_PRESCRIPTION';
const combinedExpected={workouts:2,sets:12,receipts:4,priorReferences:2,methodRetained:true,coldReplay:true};
const combinedPrefix='# '+combinedMarker+' ';
const combinedLines=readFileSync(process.argv[2],'utf8').split(/\r?\n/).filter(l=>l.startsWith(combinedPrefix));
assert.equal(combinedLines.length,1,combinedMarker+' must occur exactly once');
assert.deepEqual(JSON.parse(combinedLines[0].slice(combinedPrefix.length)),combinedExpected);
console.log(combinedMarker+'_CONTRACT',JSON.stringify({fields:Object.keys(combinedExpected).length,exact:true}));

const reverseMarker='M3E_PERSONAL_PRESCRIPTION_THEN_ORDER';
const reverseExpected={workouts:2,sets:12,receipts:4,priorReferences:2,exactAuthoredRow:true,unchangedAudit:true,
    exactCatalog:true,optimize:true,refresh:true,actualOrder:true,coldReplay:true,immutable:true};
const reversePrefix='# '+reverseMarker+' ';
const reverseLines=readFileSync(process.argv[2],'utf8').split(/\r?\n/).filter(l=>l.startsWith(reversePrefix));
assert.equal(reverseLines.length,1,reverseMarker+' must occur exactly once');
assert.deepEqual(JSON.parse(reverseLines[0].slice(reversePrefix.length)),reverseExpected);
console.log(reverseMarker+'_CONTRACT',JSON.stringify({fields:Object.keys(reverseExpected).length,exact:true}));

const restCompositionMarker='M3E_PERSONAL_REST_PRESCRIPTION_COMPOSITION';
const restCompositionExpected=['rest_then_prescription','prescription_then_rest'].map(direction=>({direction,sets:3,addedSeconds:60,timers:2,
    priorReference:true,exactCatalog:true,methodRetained:true,undo:true,reapply:true,optimize:true,refresh:true,coldReplay:true,immutable:true}));
const restCompositionPrefix='# '+restCompositionMarker+' ';
const restCompositionLines=readFileSync(process.argv[2],'utf8').split(/\r?\n/).filter(l=>l.startsWith(restCompositionPrefix));
assert.equal(restCompositionLines.length,1,restCompositionMarker+' must occur exactly once');
assert.deepEqual(JSON.parse(restCompositionLines[0].slice(restCompositionPrefix.length)),restCompositionExpected);
console.log(restCompositionMarker+'_CONTRACT',JSON.stringify({directions:2,fieldsPerDirection:13,exact:true}));

const restGuardsMarker='M3E_PERSONAL_REST_PRESCRIPTION_GUARDS';
const restGuardsExpected={directions:2,byteEquivalent:true,doseRefused:true,longerActiveRefused:true,methodRefused:true,completedRefused:true,
    restLimitRefused:true,forgedCatalogRefused:true,resetReview:true,lockRetained:true,immutable:true};
const restGuardsPrefix='# '+restGuardsMarker+' ';
const restGuardsLines=readFileSync(process.argv[2],'utf8').split(/\r?\n/).filter(l=>l.startsWith(restGuardsPrefix));
assert.equal(restGuardsLines.length,1,restGuardsMarker+' must occur exactly once');
assert.deepEqual(JSON.parse(restGuardsLines[0].slice(restGuardsPrefix.length)),restGuardsExpected);
console.log(restGuardsMarker+'_CONTRACT',JSON.stringify({fields:Object.keys(restGuardsExpected).length,exact:true}));

const restResetMarker='M3E_PERSONAL_REST_RESET_EXECUTION';
const restResetExpected=['rest_then_prescription','prescription_then_rest'].map(direction=>({direction,actual:true,sets:3,restSeconds:90,timers:2,
    priorReference:true,methodRetained:true,exactCatalog:true,optimize:true,refresh:true,coldReplay:true,immutable:true}));
const restResetPrefix='# '+restResetMarker+' ';
const restResetLines=readFileSync(process.argv[2],'utf8').split(/\r?\n/).filter(l=>l.startsWith(restResetPrefix));
assert.equal(restResetLines.length,1,restResetMarker+' must occur exactly once');
assert.deepEqual(JSON.parse(restResetLines[0].slice(restResetPrefix.length)),restResetExpected);
console.log(restResetMarker+'_CONTRACT',JSON.stringify({directions:2,fieldsPerDirection:12,exact:true}));

const personalMethodMarker='M3E_PERSONAL_METHOD_TRANSITION';
const personalMethodExpected={from:'double',to:'dynamic',workouts:2,sets:6,receipts:2,exactDose:true,exactCatalog:true,
    forgedRefused:true,combinedDoseRefused:true,otherStockRefused:true,priorReference:true,conservativeHold:true,
    optimize:true,refresh:true,undo:true,reapply:true,coldReplay:true,immutable:true};
const personalMethodPrefix='# '+personalMethodMarker+' ';
const personalMethodLines=readFileSync(process.argv[2],'utf8').split(/\r?\n/).filter(l=>l.startsWith(personalMethodPrefix));
assert.equal(personalMethodLines.length,1,personalMethodMarker+' must occur exactly once');
assert.deepEqual(JSON.parse(personalMethodLines[0].slice(personalMethodPrefix.length)),personalMethodExpected);
console.log(personalMethodMarker+'_CONTRACT',JSON.stringify({fields:Object.keys(personalMethodExpected).length,exact:true}));

const personalReverseMarker='M3E_PERSONAL_METHOD_TRANSITION_REVERSE';
const personalReverseExpected={...personalMethodExpected,from:'dynamic',to:'double'};
const personalReturnMarker='M3E_PERSONAL_METHOD_RETURN';
const personalReturnExpected={from:'dynamic',to:'double',workouts:3,sets:9,receipts:3,exactCatalog:true,exactDose:true,priorReference:true,
    conservativeHold:true,canonicalWeek:true,coldReplay:true,immutable:true};
for(const [marker,expected] of [[personalReverseMarker,personalReverseExpected],[personalReturnMarker,personalReturnExpected]]){
    const prefix='# '+marker+' ';
    const lines=readFileSync(process.argv[2],'utf8').split(/\r?\n/).filter(l=>l.startsWith(prefix));
    assert.equal(lines.length,1,marker+' must occur exactly once');
    assert.deepEqual(JSON.parse(lines[0].slice(prefix.length)),expected);
    console.log(marker+'_CONTRACT',JSON.stringify({fields:Object.keys(expected).length,exact:true}));
}

const continuousRestMarker='M3E_CONTINUOUS_PERSONAL_INTERIOR_REST';
const continuousRestExpected={workouts:3,sets:9,receipts:3,addedSeconds:60,exactTimers:4,nextWeekRest:90,exactCatalog:true,
    identityLock:true,renewalUnchanged:true,permissionsUnchanged:true,completedRefused:true,boundaryRefused:true,forgedRefused:true,
    undo:true,reapply:true,optimize:true,refresh:true,priorReferences:2,coldReplay:true,immutable:true};
const continuousRestPrefix='# '+continuousRestMarker+' ';
const continuousRestLines=readFileSync(process.argv[2],'utf8').split(/\r?\n/).filter(l=>l.startsWith(continuousRestPrefix));
assert.equal(continuousRestLines.length,1,continuousRestMarker+' must occur exactly once');
assert.deepEqual(JSON.parse(continuousRestLines[0].slice(continuousRestPrefix.length)),continuousRestExpected);
console.log(continuousRestMarker+'_CONTRACT',JSON.stringify({fields:Object.keys(continuousRestExpected).length,exact:true}));

const sequentialMethodMarker='M3E_PERSONAL_SEQUENTIAL_METHOD_COMPOSITION';
const sequentialMethodPrefix='# '+sequentialMethodMarker+' ';
const sequentialMethodLines=readFileSync(process.argv[2],'utf8').split(/\r?\n/).filter(l=>l.startsWith(sequentialMethodPrefix));
const sequentialMethodExpected=[true,false].map(pairFirst=>({pairFirst,workouts:2,sets:10,receipts:4,
    exactUnequalSets:true,exactDose:true,exactTiming:true,exactOrder:true,otherMemberUnchanged:true,priorReferences:2,
    heldLoad:25,supersetRefused:true,optimize:true,refresh:true,coldReplay:true,immutable:true}));
assert.equal(sequentialMethodLines.length,2,sequentialMethodMarker+' must occur exactly twice');
assert.deepEqual(sequentialMethodLines.map(l=>JSON.parse(l.slice(sequentialMethodPrefix.length))),sequentialMethodExpected);
console.log(sequentialMethodMarker+'_CONTRACT',JSON.stringify({directions:2,fieldsPerDirection:16,exact:true}));

const alternatingMethodMarker='M3E_PERSONAL_ALTERNATING_METHOD_COMPOSITION';
const alternatingMethodPrefix='# '+alternatingMethodMarker+' ';
const alternatingMethodLines=readFileSync(process.argv[2],'utf8').split(/\r?\n/).filter(l=>l.startsWith(alternatingMethodPrefix));
const alternatingMethodExpected=[true,false].map(pairFirst=>({pairFirst,workouts:2,sets:12,receipts:4,
    rounds:3,transitionSeconds:10,savedSeconds:240,exactAlternation:true,otherMemberUnchanged:true,
    priorReferences:2,heldLoad:25,optimize:true,refresh:true,coldReplay:true,immutable:true}));
assert.equal(alternatingMethodLines.length,2,alternatingMethodMarker+' must occur exactly twice');
assert.deepEqual(alternatingMethodLines.map(l=>JSON.parse(l.slice(alternatingMethodPrefix.length))),alternatingMethodExpected);
console.log(alternatingMethodMarker+'_CONTRACT',JSON.stringify({directions:2,fieldsPerDirection:15,exact:true}));

const pairLifecycleMarker='M3E_PERSONAL_METHOD_PAIR_EDIT_LIFECYCLE';
const pairLifecyclePrefix='# '+pairLifecycleMarker+' ';
const pairLifecycleLines=readFileSync(process.argv[2],'utf8').split(/\r?\n/).filter(l=>l.startsWith(pairLifecyclePrefix));
const pairLifecycleExpected={converted:true,reversed:true,removed:true,repaired:true,retainedOrder:true,exactDose:true,
    exactTiming:true,exactMethod:true,partnerUnchanged:true,optimize:true,refresh:true,workouts:2,sets:12,receipts:4,
    heldLoad:25,coldReplay:true,immutable:true};
assert.equal(pairLifecycleLines.length,1,pairLifecycleMarker+' must occur exactly once');
assert.deepEqual(JSON.parse(pairLifecycleLines[0].slice(pairLifecyclePrefix.length)),pairLifecycleExpected);
console.log(pairLifecycleMarker+'_CONTRACT',JSON.stringify({fields:Object.keys(pairLifecycleExpected).length,exact:true}));

const continuousMethodMarker='M3E_CONTINUOUS_PERSONAL_INTERIOR_METHOD';
const continuousMethodExpected={workouts:3,sets:9,receipts:3,from:'double',to:'dynamic',returned:'double',heldLoad:25,
    exactTimers:4,priorReferences:2,identityLock:true,exactCatalog:true,exactDose:true,renewalUnchanged:true,permissionsUnchanged:true,
    completedRefused:true,boundaryRefused:true,doseRefused:true,forgedRefused:true,undo:true,reapply:true,optimize:true,refresh:true,coldReplay:true,immutable:true};
const continuousMethodPrefix='# '+continuousMethodMarker+' ';
const continuousMethodLines=readFileSync(process.argv[2],'utf8').split(/\r?\n/).filter(l=>l.startsWith(continuousMethodPrefix));
assert.equal(continuousMethodLines.length,1,continuousMethodMarker+' must occur exactly once');
assert.deepEqual(JSON.parse(continuousMethodLines[0].slice(continuousMethodPrefix.length)),continuousMethodExpected);
console.log(continuousMethodMarker+'_CONTRACT',JSON.stringify({fields:Object.keys(continuousMethodExpected).length,exact:true}));

const composedContinuousMarker='M3E_CONTINUOUS_PERSONAL_REST_METHOD_COMPOSITION';
const composedContinuousPrefix='# '+composedContinuousMarker+' ';
const composedContinuousLines=readFileSync(process.argv[2],'utf8').split(/\r?\n/).filter(l=>l.startsWith(composedContinuousPrefix));
const composedContinuousExpected=[true,false].map(restFirst=>({restFirst,workouts:3,sets:9,receipts:3,heldLoad:25,
    exactDose:true,exactCatalog:true,identityLock:true,addedSeconds:60,reset:true,methodRetained:true,exactTimers:4,
    canonicalReturn:true,priorReferences:2,renewalUnchanged:true,optimize:true,refresh:true,coldReplay:true,immutable:true}));
assert.equal(composedContinuousLines.length,2,composedContinuousMarker+' must occur exactly twice');
assert.deepEqual(composedContinuousLines.map(l=>JSON.parse(l.slice(composedContinuousPrefix.length))),composedContinuousExpected);
console.log(composedContinuousMarker+'_CONTRACT',JSON.stringify({directions:2,fieldsPerDirection:19,exact:true}));

const continuousResetMarker='M3E_CONTINUOUS_PERSONAL_METHOD_RESET';
const continuousResetPrefix='# '+continuousResetMarker+' ';
const continuousResetLines=readFileSync(process.argv[2],'utf8').split(/\r?\n/).filter(l=>l.startsWith(continuousResetPrefix));
const continuousResetExpected=[true,false].map(restFirst=>({restFirst,workouts:2,sets:6,receipts:2,
    canonicalMethod:true,exactRest:120,exactDose:true,identityLock:true,referenceIssuance:true,priorReference:true,exactTimers:2,
    boundaryRefused:true,doseRefused:true,forgedRefused:true,optimize:true,refresh:true,coldReplay:true,immutable:true}));
assert.equal(continuousResetLines.length,2,continuousResetMarker+' must occur exactly twice');
assert.deepEqual(continuousResetLines.map(l=>JSON.parse(l.slice(continuousResetPrefix.length))),continuousResetExpected);
console.log(continuousResetMarker+'_CONTRACT',JSON.stringify({directions:2,fieldsPerDirection:18,exact:true}));

const composedRenewalMarker='M3E_CONTINUOUS_COMPOSED_RENEWAL';
const composedRenewalPrefix='# '+composedRenewalMarker+' ';
const composedRenewalLines=readFileSync(process.argv[2],'utf8').split(/\r?\n/).filter(l=>l.startsWith(composedRenewalPrefix));
const composedRenewalExpected={workouts:6,sets:18,receipts:6,maintenance:true,
    priorInteriorRetained:true,canonicalNext:true,exactCatalog:true,permissionsUnchanged:true,reviewReadOnly:true,
    optimize:true,refresh:true,priorReference:true,exactTimers:2,coldReplay:true,immutable:true};
assert.equal(composedRenewalLines.length,1,composedRenewalMarker+' must occur exactly once');
assert.deepEqual(JSON.parse(composedRenewalLines[0].slice(composedRenewalPrefix.length)),composedRenewalExpected);
console.log(composedRenewalMarker+'_CONTRACT',JSON.stringify({fields:Object.keys(composedRenewalExpected).length,exact:true}));
