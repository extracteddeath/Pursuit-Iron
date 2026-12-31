// Independent release audit of the real builder -> automatic constructor.
// Every declared split/frequency is run with the same focused athlete and
// equipment across the supported duration buckets. Unresolved constraints
// are recorded, never substituted with a different plan or reduced intent.
import {BUILDER_SPLITS,DEFAULT_BUILDER_EQUIPMENT,builderDays,normalizeBuilderChoices,describeBuilderConstructionFailure} from './browser-builder-choices.mjs';
import {EXERCISES} from '../modules/next-engine/exercise-db.js';
import {planAutomaticCycle} from './automatic-intent.mjs';
import {measureProgramming,measurePrescriptions} from './programming-quality.mjs';
import {catalogExerciseEligible} from './catalog-contract.mjs';
import {reviewSupersetOpportunities} from './pair-policy.mjs';
import {performance} from 'node:perf_hooks';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
// The equipment the baselines were recorded with: every builder item except
// the single-purpose small gear (ab wheel, roller, gripper, harness).
const MATRIX_EQUIPMENT=[...DEFAULT_BUILDER_EQUIPMENT,'bands','pullup_bar'];
const baseline=JSON.parse(readFileSync(new URL('./focused-prescription-baseline.json',import.meta.url),'utf8')).prescriptions;
const [split,countText,mode]=process.argv.slice(2),count=Number(countText);
const reviewedRelease=mode==='--reviewed-release';
if(mode!==undefined&&!reviewedRelease)throw Error('Unknown acceptance mode');
const disposition=JSON.parse(readFileSync(new URL('./focused-review-disposition.json',import.meta.url),'utf8'));
const exceptions=disposition.exceptions;
const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
if(disposition.schemaVersion!==1||Object.keys(baseline).length!==64||Object.keys(exceptions).length!==6||
    Object.keys(exceptions).some(k=>Object.hasOwn(baseline,k))||
    Object.values(exceptions).filter(e=>e.status==='constrained_review').length!==5||
    Object.values(exceptions).filter(e=>e.status==='cycle_unresolved').length!==1)
    throw Error('Invalid reviewed outcome inventory');
function refusalSignature(r){return {reason:r.reason,primary:{week:r.detail?.absoluteWeek,reason:r.detail?.result?.reason,unmet:r.detail?.result?.evidence?.unmet},
    alternative:{reason:r.constrainedSessionAttempt?.reason,week:r.constrainedSessionAttempt?.detail?.absoluteWeek,
        resultReason:r.constrainedSessionAttempt?.detail?.result?.reason,unmet:r.constrainedSessionAttempt?.detail?.result?.evidence?.unmet}};}
// Two builds that differ only in where a day's lifts sit.
function dayOrderOnly(a,b){
    const shape=weeks=>JSON.stringify(weeks.map(w=>{const {exerciseOrder,...limits}=w.constructionLimits;
        return [w.phase,limits,w.sessions.map(s=>({...s,exercises:[...s.exercises].sort((x,y)=>x.slotId<y.slotId?-1:1)}))];}));
    return shape(a)===shape(b);
}
if(!BUILDER_SPLITS[split]?.includes(count))throw Error('Unsupported audit split/frequency');
const durations=[40,60,90,120,150];
const phases=['hypertrophy_accumulation','strength_accumulation','peak'].map((phase,i)=>({phase,weeks:[4,3,3][i]}));
const musclePriorities={chest:'high',triceps:'specialization',biceps:'high',traps:'high',forearms:'high',front_delts:'maintenance'};
const focused=['chest','triceps','biceps','traps','forearms','lats','upper_back'];
const days=builderDays(split,count);
const upper=days.filter(d=>['upper','push','full'].includes(d.intent)),lower=days.filter(d=>['lower','legs','full'].includes(d.intent));
const anchors=[{dayId:upper[0].id,exerciseId:'barbell_bench',sets:3,role:'primary_strength'},
    {dayId:lower[0].id,exerciseId:'back_squat',sets:3,role:'primary_strength'},
    ...(upper.length>1?[{dayId:upper[1].id,exerciseId:'incline_db_press',sets:3,role:'secondary_strength'}]:[]),
    ...(lower.length>1?[{dayId:lower.at(-1).id,exerciseId:'back_squat',sets:3,role:'secondary_strength'}]:[])];
let varied=0,unresolved=0,violations=0,constrainedReviews=0,baselineMatches=0,baselineRegressions=0,reviewedMatches=0,dispositionRegressions=0;
for(const minutes of durations){
    const choices={preferCommon:true,name:'Focused quality audit',operation:'create_cycle',split,count,minutes,experience:'advanced',volumeApproach:'high_volume',
        musclePriorities,equipment:[...MATRIX_EQUIPMENT],barbellCap:2,allowBodyweight:false,allowTricepsOnLower:true,
        allowSupersets:false,includeWarmups:false,strengthStyle:'top_backoff',anchors,
        excludedExerciseIds:['conventional_deadlift','barbell_ohp'],phases};
    const normalized=normalizeBuilderChoices(choices);
    const start=performance.now();
    // Outcomes are pinned on the catalog-order build. The day order new
    // programs get (exerciseOrder) is then held to it below: same status,
    // same lifts, same prescriptions, only their place in the day differs.
    const {exerciseOrder,...pinnedInput}=normalized.input??{};
    const r=normalized.status==='builder_ready'?planAutomaticCycle({...pinnedInput,catalog:EXERCISES},{allowConstrainedReview:true}):normalized;
    const ordered=normalized.status==='builder_ready'?planAutomaticCycle({...normalized.input,catalog:EXERCISES},{allowConstrainedReview:true}):normalized;
    const inOrder=exerciseOrder==='by_muscle_v1'&&ordered.status===r.status&&(r.status!=='cycle_constructed_for_review'||dayOrderOnly(r.proposal.weeks,ordered.proposal.weeks));
    const ms=Math.round(performance.now()-start);
    const caseKey=`${split}:${count}:${minutes}`,expected=baseline[caseKey],reviewed=exceptions[caseKey];
    if(r.status!=='cycle_constructed_for_review'){
        if(expected)baselineRegressions++;
        if(!inOrder)violations++;
        unresolved++;
        const actionable=describeBuilderConstructionFailure({reason:'CONSTRUCTION_UNRESOLVED',detail:r});
        if(reviewed?.status===r.status&&reviewed.status==='cycle_unresolved'&&
            reviewed.refusalHash===hash(refusalSignature(r))&&actionable?.deficits?.length)reviewedMatches++;
        else dispositionRegressions++;
        console.log('FOCUSED_MATRIX_CASE',JSON.stringify({split,count,minutes,status:r.status,reason:r.reason,refusalHash:hash(refusalSignature(r)),actionableDeficits:actionable?.deficits?.length??0,detail:r.detail,compactPullDoseAttempt:r.compactPullDoseAttempt,compactCorePlacementAttempt:r.compactCorePlacementAttempt,provisionalDirectFloorAttempt:r.provisionalDirectFloorAttempt,compactShoulderPlacementAttempt:r.compactShoulderPlacementAttempt,compactRoundedShoulderPlacementAttempt:r.compactRoundedShoulderPlacementAttempt,provisionalNearMissAttempts:r.provisionalNearMissAttempts,constrainedSessionAttempt:r.constrainedSessionAttempt,ms}));
        continue;
    }
    const weeks=r.proposal.weeks.map(w=>({phase:w.phase,days:w.sessions.map(s=>({intent:s.intent,
        minutes:w.audit.days.find(d=>d.dayId===s.dayId).seconds/60,
        exercises:s.exercises.map(e=>({id:e.exerciseId,sets:e.sets,role:e.prescription.role,prescription:e.prescription}))}))}));
    const input=pinnedInput;
    const q=measureProgramming(weeks,{catalog:EXERCISES,focus:focused,intents:days.map(d=>d.intent),
        maximumMinutes:minutes,barbellCap:2,excluded:input.excludedExerciseIds,equipment:input.equipment,
        eligible:catalogExerciseEligible,anchorsByPhase:Object.fromEntries(input.phases.map(p=>[p.phase,p.anchors.map(a=>({
            day:days.findIndex(d=>d.id===a.dayId),id:a.exerciseId,minimumSets:a.sets,role:a.role??'primary_strength'}))]))});
    const prescriptions=measurePrescriptions(weeks,EXERCISES),issues=inOrder?[]:[{kind:'dayOrderChangedProgramming'}];
    for(const k of ['singleSetAccessoryVisits','invalidSetRows','unknownVisits','duplicateVisits','excludedVisits',
        'unavailableVisits','barbellCapViolations','timeCapViolations','emptySessions','scheduleMismatchWeeks','missingAnchorClaims'])
        if(q.summary[k])issues.push({kind:k,count:q.summary[k]});
    if(prescriptions.summary.invalidRows)issues.push({kind:'invalidPrescriptions',count:prescriptions.summary.invalidRows});
    const sequence=phases.flatMap(p=>Array(p.weeks).fill(p.phase));
    if(weeks.length!==sequence.length||weeks.some((w,i)=>w.phase!==sequence[i]))
        issues.push({kind:'blockSequence'});
    for(const [i,w] of r.proposal.weeks.entries()){
        // Only the terminal peak primer can drop non-primary days.
        const primer=w.phase==='peak'&&i===sequence.length-1&&w.sessions.length>0&&
            w.sessions.every(d=>d.exercises.every(e=>e.prescription.role==='primary_strength'));
        const plannedDays=days.filter(d=>!primer||w.sessions.some(s=>s.dayId===d.id));
        if(w.audit.workingSets!==q.weeks[i].workingSets||w.sessions.length!==plannedDays.length||
           w.sessions.some((d,j)=>d.dayId!==plannedDays[j].id)||
           w.sessions.some(d=>d.executionGroups?.length))issues.push({kind:'rosterMismatch',week:i+1});
        for(const t of w.audit.ledgers){
            if(!Number.isFinite(t.actual)||t.actual<t.min||t.actual>t.max)
                issues.push({kind:'outsideDoseLimits',target:t.id,week:i+1});
        }
        if(w.audit.status!=='pass')issues.push({kind:'audit',week:i+1});
        for(const muscle of focused){
            const l=w.audit.ledgers.find(t=>t.id==='direct.'+muscle);
            if(!l||l.actual!==1000*q.weeks[i].direct[muscle])issues.push({kind:'directLedgerMismatch',muscle,week:i+1});
        }
        if(i&&w.phase==='peak'&&w.audit.workingSets>r.proposal.weeks[i-1].audit.workingSets)
            issues.push({kind:'peakIncreasesWork',week:i+1});
    }
    // Separate real opt-in construction comparison for two representative
    // time-limited requests. No speculative pair savings in the matrix.
    if(minutes===60&&((split==='ppl'&&count===3)||(split==='ulppl'&&count===5))){
        const enabled=normalizeBuilderChoices({...choices,allowSupersets:true});
        const paired=planAutomaticCycle({...enabled.input,catalog:EXERCISES},{allowConstrainedReview:true});
        const advisory=paired.status==='cycle_constructed_for_review'?reviewSupersetOpportunities(paired.proposal.weeks,EXERCISES,{allowSupersets:true}):null;
        const sameSessions=advisory&&JSON.stringify(paired.proposal.weeks.map(w=>w.sessions))===JSON.stringify(ordered.proposal.weeks.map(w=>w.sessions));
        const sameAudit=advisory&&JSON.stringify(paired.proposal.weeks.map(w=>w.audit))===JSON.stringify(r.proposal.weeks.map(w=>w.audit));
        console.log('AUTHORIZED_PAIR_COMPARISON',JSON.stringify({split,count,minutes,status:paired.status,sameSessions,sameAudit,
            auditedTimeCreditSeconds:advisory?.auditedTimeCreditSeconds,
            weeks:advisory?.weeks.map(w=>({week:w.absoluteWeek,pairs:w.sessions.reduce((n,s)=>n+s.pairs.length,0),potentialSeconds:w.sessions.reduce((n,s)=>n+s.potentialSavedSeconds,0)}))}));
        if(!sameSessions||!sameAudit||advisory.auditedTimeCreditSeconds!==0)issues.push({kind:'advisoryChangedExecutableProgramming'});
    }
    const constrained=r.assumptions?.constrainedSessionReview;
    if(constrained){
        constrainedReviews++;
        if(constrained.requiresExplicitApproval!==true||constrained.weeks.length!==weeks.length)issues.push({kind:'missingConstrainedReview'});
    }
    violations+=issues.length;
    const prescriptionHash=createHash('sha256').update(JSON.stringify(r.proposal.weeks.map(w=>({phase:w.phase,sessions:w.sessions,constructionLimits:w.constructionLimits})))).digest('hex');
    // The baseline identifies cases that must build without concessions.
    // A different executable needs the same checks and exact replay of its
    // own request. Never bless a new hash or turn a refusal into a pass.
    if(expected){
        if(constrained||issues.length)baselineRegressions++;
        else if(expected===prescriptionHash)baselineMatches++;
        else{
            const replay=planAutomaticCycle({...structuredClone(pinnedInput),catalog:EXERCISES},{allowConstrainedReview:true});
            if(replay.status!==r.status||replay.assumptions?.constrainedSessionReview||
                hash(replay.proposal.weeks.map(w=>({phase:w.phase,sessions:w.sessions,constructionLimits:w.constructionLimits})))!==prescriptionHash)
                baselineRegressions++;
            else varied++;
        }
    }
    if(constrained){
        if(reviewed?.status==='constrained_review'&&reviewed.prescriptionHash===prescriptionHash&&
            reviewed.disclosedWeeksHash===hash(constrained.weeks)&&constrained.requiresExplicitApproval===true&&issues.length===0)reviewedMatches++;
        else dispositionRegressions++;
    }else if(!expected||reviewed)dispositionRegressions++;
    console.log('FOCUSED_MATRIX_CASE',JSON.stringify({split,count,minutes,status:constrained?'constrained_review':'generated',ms,issues,prescriptionHash,disclosedWeeksHash:constrained?hash(constrained.weeks):null,constrainedSessionReview:constrained??null,
        weeks:q.weeks.map(w=>({week:w.week,phase:w.phase,sets:w.workingSets,
            direct:Object.fromEntries(focused.map(m=>[m,w.direct[m]])),creditedLats:w.fractional.lats,
            directFrequency:Object.fromEntries(focused.map(m=>[m,w.frequency[m]])),dayMinutes:w.days.map(d=>d.minutes)})),
        transitions:q.transitions,provisionalNearMissReview:r.assumptions?.provisionalNearMissReview??null,compactPullDosePolicy:r.assumptions?.compactPullDosePolicy??null,extendedChestSelection:r.assumptions?.extendedChestSelection??null,selectedChestPolicy:r.assumptions?.productiveChestSelection?.policy??null}));
}
// A deliberately separate, bounded schedule comparison. Do not count a
// rearranged lift placement as success for the original athlete request.
if(split==='full_body'&&count===3){
    const variations=[
        {id:'primary_squat_day2',anchors:anchors.map(a=>a.exerciseId==='back_squat'&&a.role==='primary_strength'?{...a,dayId:'d2'}:a)},
        {id:'secondary_incline_day3',anchors:anchors.map(a=>a.exerciseId==='back_squat'&&a.role==='primary_strength'?{...a,dayId:'d2'}:
            a.exerciseId==='incline_db_press'?{...a,dayId:'d3'}:a)}
    ];
    for(const variant of variations){
        const choices={name:'Short full-body lift placement review',operation:'create_cycle',split,count,minutes:40,
            experience:'advanced',volumeApproach:'high_volume',musclePriorities,equipment:[...MATRIX_EQUIPMENT],
            barbellCap:2,allowBodyweight:false,allowTricepsOnLower:true,allowSupersets:false,includeWarmups:false,
            strengthStyle:'top_backoff',anchors:variant.anchors,excludedExerciseIds:['conventional_deadlift','barbell_ohp'],phases};
        const n=normalizeBuilderChoices(choices);
        const r=n.status==='builder_ready'?planAutomaticCycle({...n.input,catalog:EXERCISES},{allowConstrainedReview:true}):n;
        const weeks=r.proposal?.weeks;
        const requested=anchors.map(a=>[a.exerciseId,a.sets,a.role].join(':')).sort();
        const moved=variant.anchors.map(a=>[a.exerciseId,a.sets,a.role].join(':')).sort();
        if(JSON.stringify(requested)!==JSON.stringify(moved))throw Error('Lift claim changed in schedule comparison');
        const review=weeks?.map(w=>({phase:w.phase,absoluteWeek:w.absoluteWeek,sets:w.audit.workingSets,
            days:w.audit.days.map(d=>({dayId:d.dayId,seconds:d.seconds})),audit:w.audit.status,
            direct:Object.fromEntries(focused.map(m=>[m,(w.audit.ledgers.find(t=>t.id==='direct.'+m)?.actual??0)/1000])),
            anchorClaimsPreserved:n.input.phases.find(p=>p.phase===w.phase).anchors.every(a=>
                w.sessions.find(s=>s.dayId===a.dayId)?.exercises.some(e=>e.exerciseId===a.exerciseId&&e.sets>=a.sets))}));
        if(review?.some(w=>w.audit!=='pass'||!w.anchorClaimsPreserved||w.days.some(d=>d.seconds>2400)))
            throw Error('Invalid reviewed placement candidate');
        const e=r.constrainedSessionAttempt?.detail?.result?.evidence;
        console.log('SHORT_PLACEMENT_COMPARISON',JSON.stringify({id:variant.id,anchors:variant.anchors,status:r.status,
            reason:r.reason,constrained:!!r.assumptions?.constrainedSessionReview,
            unmet:e?.unmet,joint:e?.jointCoverageAttempt?.evidence?.unmet,review}));
    }
}
const strictPass=!(unresolved||violations||constrainedReviews||baselineRegressions);
const reviewedPass=!(violations||baselineRegressions||dispositionRegressions)&&baselineMatches+varied+reviewedMatches===durations.length;
console.log('FOCUSED_MATRIX_SUMMARY',JSON.stringify({split,count,cases:durations.length,unresolved,violations,constrainedReviews,baselineMatches,varied,baselineRegressions,reviewedMatches,dispositionRegressions,strictPass,reviewedPass}));
// Strict mode remains available and still fails every constrained or refused
// configuration. The reviewed gate permits only previously documented constrained/refused
// outputs. This is not consent to generate or activate a constrained plan.
if(!(reviewedRelease?reviewedPass:strictPass))process.exitCode=1;
