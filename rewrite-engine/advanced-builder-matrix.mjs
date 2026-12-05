// Release diagnostic, not an extra unit-test count. Construct exact public
// builder inputs and independently measure actual executable rows.
// Unresolved configurations are printed and remain release blockers.
import {performance} from 'node:perf_hooks';
import {EXERCISES} from '../modules/next-engine/exercise-db.js';
import {normalizeBuilderChoices,builderDays,BUILDER_EQUIPMENT} from './browser-builder-choices.mjs';
import {planAutomaticCycle} from './automatic-intent.mjs';
import {measureProgramming,measurePrescriptions} from './programming-quality.mjs';
import {catalogExerciseEligible} from './catalog-contract.mjs';

const shapes=[['full_body',3],['full_body',6],['upper_lower',4],['upper_lower',6],['ppl',3],['ppl',6],['ulppl',5],['pplul',5]];
const focus=['chest','triceps','biceps','traps','forearms','lats','upper_back','hamstrings','quads'];
const cases=shapes.flatMap(([split,count])=>[40,60,90,120,150].map(minutes=>({split,count,minutes})));
let generated=0,unresolved=0,violations=0;
for(const q of cases){
    const days=builderDays(q.split,q.count);
    const upper=days.filter(d=>['full','upper','push'].includes(d.intent));
    const lower=days.filter(d=>['full','lower','legs'].includes(d.intent));
    const anchors=[{dayId:upper[0].id,exerciseId:'barbell_bench',sets:3,role:'primary_strength'},
        {dayId:lower[0].id,exerciseId:'back_squat',sets:3,role:'primary_strength'},
        ...(upper.length>1?[{dayId:upper[1].id,exerciseId:'incline_db_press',sets:3,role:'secondary_strength'}]:[]),
        ...(lower.length>1?[{dayId:lower.at(-1).id,exerciseId:'back_squat',sets:3,role:'secondary_strength'}]:[])];
    const normalized=normalizeBuilderChoices({...q,name:'Advanced matrix',operation:'create_cycle',experience:'advanced',
        volumeApproach:'high_volume',allowCompactPullIsolation:q.split==='ppl'&&q.count===3&&q.minutes>=120,musclePriorities:{chest:'high',triceps:'specialization',biceps:'high',traps:'high',forearms:'high',front_delts:'maintenance'},
        equipment:[...BUILDER_EQUIPMENT],barbellCap:2,allowBodyweight:false,allowTricepsOnLower:true,allowSupersets:false,includeWarmups:true,
        strengthStyle:'top_backoff',anchors,excludedExerciseIds:['conventional_deadlift','barbell_ohp'],
        phases:[{phase:'hypertrophy_accumulation',weeks:4},{phase:'strength_accumulation',weeks:3},{phase:'peak',weeks:3}]});
    const t=performance.now();
    if(normalized.status!=='builder_ready'){
        unresolved++;console.log('ADVANCED_MATRIX',JSON.stringify({...q,status:normalized.status,reason:normalized.reason}));continue;
    }
    const input={...normalized.input,catalog:EXERCISES},r=planAutomaticCycle(input);
    if(input.allowCompactPullIsolation===true){
        const ordinary=planAutomaticCycle({...input,allowCompactPullIsolation:false});
        console.log('ADVANCED_COMPACT_CONSENT_COMPARISON',JSON.stringify({...q,ordinaryStatus:ordinary.status,approvedStatus:r.status}));
    }
    const ms=Math.round(performance.now()-t);
    if(r.status!=='cycle_constructed_for_review'){
        unresolved++;console.log('ADVANCED_MATRIX',JSON.stringify({...q,status:r.status,reason:r.reason,detail:r.detail,compactPullAttempt:r.compactPullAttempt,ms}));continue;
    }
    generated++;
    const weeks=r.proposal.weeks;
    const projection=weeks.map(w=>({phase:w.phase,days:w.sessions.map(s=>({
        intent:s.intent,minutes:w.audit.days.find(d=>d.dayId===s.dayId).seconds/60,
        exercises:s.exercises.map(e=>({id:e.exerciseId,sets:e.sets,role:e.prescription.role,prescription:e.prescription}))
    }))}));
    const measured=measureProgramming(projection,{catalog:EXERCISES,focus,intents:days.map(d=>d.intent),maximumMinutes:q.minutes,
        barbellCap:2,excluded:input.excludedExerciseIds,equipment:input.equipment,eligible:catalogExerciseEligible,
        anchorsByPhase:Object.fromEntries(input.phases.map(ph=>[ph.phase,ph.anchors.map(a=>({
            day:days.findIndex(d=>d.id===a.dayId),id:a.exerciseId,minimumSets:a.sets
        }))]))});
    const prescription=measurePrescriptions(projection,EXERCISES);
    const hard=Object.fromEntries(['singleSetAccessoryVisits','invalidSetRows','unknownVisits','duplicateVisits','excludedVisits',
        'unavailableVisits','barbellCapViolations','timeCapViolations','emptySessions','scheduleMismatchWeeks','missingAnchorClaims']
        .filter(k=>measured.summary[k]!==0).map(k=>[k,measured.summary[k]]));
    if(prescription.summary.invalidRows)hard.invalidPrescriptions=prescription.summary.invalidRows;
    const mismatches=[];
    for(const [i,w] of weeks.entries())for(const muscle of focus){
        const ledger=w.audit.ledgers.find(t=>t.id==='direct.'+muscle);
        if(!ledger||ledger.actual!==measured.weeks[i].direct[muscle]*1000||ledger.actual<ledger.min||ledger.actual>ledger.max)
            mismatches.push({week:i+1,muscle,ledger,actual:measured.weeks[i].direct[muscle]});
    }
    if(mismatches.length)hard.directLedgerMismatches=mismatches;
    const novelPeak=weeks.flatMap((w,i)=>w.phase==='peak'&&i?[{week:i+1,novel:[...new Set(w.sessions.flatMap(s=>s.exercises.filter(e=>!e.prescription.role.endsWith('_strength')&&!weeks[i-1].sessions.some(d=>d.exercises.some(x=>x.exerciseId===e.exerciseId))).map(e=>e.exerciseId)))]}]:[]);
    const taper=measured.weeks.filter(w=>w.phase==='peak').map(w=>w.workingSets);
    if(taper.some((n,i)=>i&&n>taper[i-1]))hard.nonMonotonicPeak=taper;
    if(Object.keys(hard).length)violations++;
    console.log('ADVANCED_MATRIX',JSON.stringify({...q,status:Object.keys(hard).length?'quality_blocked':'constructed',ms,hard,novelPeak,
        weekly:measured.weeks.map(w=>({phase:w.phase,sets:w.workingSets,maxMinutes:Math.max(...w.days.map(d=>d.minutes)),
            direct:Object.fromEntries(focus.map(m=>[m,w.direct[m]]))})),transitions:measured.transitions,
        selectedPolicy:r.assumptions?.productiveChestSelection?.policy??null,compactPullPlacement:r.assumptions?.compactPullPlacement??null}));
}
console.log('ADVANCED_MATRIX_SUMMARY',JSON.stringify({cases:cases.length,generated,unresolved,violations,acceptance:unresolved||violations?'blocked':'structural_pass',limitations:['full gym only','representative frequencies','no individual outcome inference','time estimates not stopwatch','novel peak identities require review']}));
if(unresolved||violations)process.exitCode=1;
