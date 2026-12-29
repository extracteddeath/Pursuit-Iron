import {effectiveEquipmentInventory} from './equipment-switch.mjs';
import {resolveLoadInventory,loadHundredths,loadAtOrBelow} from './load-inventory.mjs';

const int=(n,a,b)=>Number.isSafeInteger(n)&&n>=a&&n<=b;
const roles=new Set(['hypertrophy_compound','hypertrophy_isolation']);
const methods=new Set(['double','dynamic','ladder']);
const hold=reason=>({status:'live_hold',reason,advice:null});
const sameScope=(a,b)=>['exerciseId','slotId','gymId','equipmentInstanceId','attachmentId'].every(k=>a?.identity?.[k]===b?.identity?.[k]);
const policyFor=(state,ex)=>{
    if(!ex?.livePolicy)return undefined;
    const inventory=effectiveEquipmentInventory(state,ex.identity.slotId,'live');
    return inventory===null?undefined:inventory===undefined?ex.livePolicy:{...ex.livePolicy,inventory};
};
const allowedRow=r=>r?.kind==='working'&&r.target?.owner==='prescription'&&!r.target?.repBridge&&!r.issuedTarget?.repBridge&&
    r.issuedTarget?.owner==='prescription'&&r.target?.amrap!==true&&
    r.target?.failure!==true&&r.target?.percentage!==true&&
    r.target?.authored!==true&&r.target?.advancedTechnique===undefined;
export function validateLivePolicy(p,unit){
    if(p===undefined)return true;
    if(!p||typeof p.enabled!=='boolean'||(p.adaptiveRest!==undefined&&typeof p.adaptiveRest!=='boolean')||
        (p.lighterLoads!==undefined&&p.lighterLoads!==true)||
        !roles.has(p.role)||!methods.has(p.method)||
        !Array.isArray(p.reps)||p.reps.length!==2||!int(p.reps[0],1,100)||
        !int(p.reps[1],p.reps[0],100)||!int(p.rir,0,10))return false;
    const inventory=resolveLoadInventory(p.inventory);
    return inventory.status==='inventory_ready'&&inventory.unit===unit;
}

// Advice is a pure projection of current session evidence, not stored
// state. No automatic mutation, no borrowed set history, and nothing earned
// for the plan: an increase is for the rest of today's sets only.
// A user may accept one exact recommendation through the revisioned
// reducer; accepted targets are explicit manual decisions.
export function reviewLiveAdjustment(state,slotId){
    if(state?.status!=='active'||!Array.isArray(state.rows))return hold('ACTIVE_SESSION_REQUIRED');
    const ex=state.issuance?.exercises?.find(e=>e.identity.slotId===slotId);
    const policy=policyFor(state,ex);
    if(!policy?.enabled||!validateLivePolicy(policy,ex.unit))return hold('LIVE_POLICY_NOT_ENABLED');
    const work=state.rows.filter(r=>r.identity.slotId===slotId&&r.kind==='working');
    const pending=work.find(r=>r.status==='pending');
    if(!pending)return hold('NO_PENDING_WORK');
    if(!allowedRow(pending))return hold('PROTECTED_PENDING_TARGET');
    // An out-of-order or skipped exposure is not a comparable progression
    // stream. Require completed preceding positions and no completed later work.
    if(work.some(r=>r.position>pending.position&&r.status!=='pending')||
        work.some(r=>r.position<pending.position&&r.status!=='performed'))
        return hold('NON_COMPARABLE_SET_ORDER');
    const source=work.find(r=>r.position===pending.position-1);
    const base=loadHundredths(pending.target.load);
    const comparable=r=>allowedRow(r)&&sameScope(r,pending)&&r.status==='performed'&&r.actual&&
        r.actual.unit===pending.target.unit&&loadHundredths(r.actual.load)===base&&
        loadHundredths(r.target.load)===base&&int(r.actual.reps,1,100)&&int(r.actual.rir,0,10)&&(state.issuance.effortEvidencePolicy!=='reported-effort-v1'||r.actual.rirSource!=='prefilled')&&
        r.actual.interrupted!==true&&r.actual.nonComparable!==true&&r.actual.pain!==true&&
        r.actual.techniqueBreakdown!==true;
    if(base===null||base<=0||!comparable(source))return hold('COMPARABLE_SAME_LOAD_OBSERVATION_REQUIRED');
    const previous=work.find(r=>r.position===pending.position-2);
    const miss=r=>r.actual.reps<policy.reps[0]&&r.actual.rir<=policy.rir;
    const inventory=resolveLoadInventory(policy.inventory);
    if(!inventory.loads.includes(base))return hold('CURRENT_LOAD_UNAVAILABLE');
    let action=null,load=pending.target.load,reps=pending.target.reps,sources=[source];
    if(comparable(previous)&&miss(previous)&&miss(source)){
        // Going under what double progression prescribes is the lifter's
        // choice: off unless the program turns lighter weights on.
        if(policy.method==='double'&&policy.lighterLoads!==true)return hold('LIGHTER_WEIGHTS_OFF');
        const lower=loadAtOrBelow(inventory.loads,base-1);
        if(lower!==null&&lower>0&&lower*100>=base*90){
            action='suggest_load_reduction';
            load=lower/100;reps=policy.reps[0];sources=[previous,source];
        }
    }
    // The last set matched or beat its reps with more in reserve than
    // planned: the next set is too light to land in the planned effort.
    // Estimate today's capacity the way the engine does elsewhere
    // (load x (30 + reps + reserve)) and solve it for the next set's reps at
    // the planned reserve. One step is at most 10% heavier, on a weight the
    // equipment makes. Where no heavier weight fits, aim for more reps, up
    // to the top of the rep range. Reps past the range's top at the planned
    // reserve count too: 16 reps on 8–12 at 2 in reserve is too light
    // (Haiden's engine audit, Dec 29).
    if(!action&&int(source.target.reps,1,100)&&source.actual.reps>=source.target.reps&&
        (source.actual.rir>policy.rir||source.actual.rir>=policy.rir&&source.actual.reps>policy.reps[1])){
        const want=Math.floor(base*(30+source.actual.reps+source.actual.rir)/(30+pending.target.reps+policy.rir));
        const heavier=loadAtOrBelow(inventory.loads,Math.min(want,Math.floor(base*1100/1000)));
        const more=Math.min(policy.reps[1],source.actual.reps+source.actual.rir-policy.rir);
        if(heavier!==null&&heavier>base){action='suggest_load_increase';load=heavier/100;}
        else if(more>pending.target.reps){action='suggest_rep_increase';reps=more;}
        else return hold('RETAIN_CURRENT_TARGET');
    }
    if(!action){
        const capacity=source.actual.reps+source.actual.rir-policy.rir;
        const cap=Math.min(policy.reps[1],capacity);
        // If today's demonstrated capacity is below the prescribed range,
        // don't invent an in-range target. A load review is required.
        if(cap<policy.reps[0])return hold('BELOW_RANGE_CAPACITY_REVIEW');
        if(cap>=pending.target.reps)return hold('RETAIN_CURRENT_TARGET');
        action='suggest_rep_cap';reps=cap;
    }
    const evidence=sources.map(r=>({rowId:r.id,position:r.position,
        actual:structuredClone(r.actual),completedAt:r.completedAt}));
    const advice={action,slotId,rowId:pending.id,from:{load:pending.target.load,reps:pending.target.reps},
        to:{load,reps},unit:pending.target.unit,evidence,earnedProgression:false,
        sessionRevision:state.revision};
    // Exact reproducible identity, including observations and revision.
    // Not a cryptographic proof or an authorization token.
    return {status:'live_review',reason:action,advice:{...advice,id:JSON.stringify(advice)}};
}


// Rest advice uses observed set performance, not a claim that the athlete
// actually rested for the prescribed countdown. The extra interval is a
// conservative optional experiment; it never changes a plan or load.
export function reviewAdaptiveRest(state,slotId,asOf){
    const holdRest=reason=>({status:'rest_hold',reason,advice:null});
    if(state?.status!=='active'||!Array.isArray(state.rows)||
        !int(asOf,state.lastEventAt,Number.MAX_SAFE_INTEGER))return holdRest('ACTIVE_SESSION_TIME_REQUIRED');
    const ex=state.issuance?.exercises?.find(e=>e.identity.slotId===slotId),p=policyFor(state,ex);
    if(p?.adaptiveRest!==true||!validateLivePolicy(p,ex.unit))return holdRest('ADAPTIVE_REST_NOT_ENABLED');
    if(ex.technique||ex.strengthScheme||ex.percentageProtocol||ex.temporaryLoad||ex.interruptionReturn||
        state.issuance.shortSession||state.issuance.temporarySession||
        (state.executionGroups??[]).some(g=>g.optionIds.includes(slotId))||
        state.rows.some(r=>r.kind==='extension'&&r.status==='pending'))
        return holdRest('STRUCTURED_OR_TEMPORARY_REST_PROTECTED');
    const work=state.rows.filter(r=>r.identity.slotId===slotId&&r.kind==='working');
    const pending=work.find(r=>r.status==='pending');
    if(!allowedRow(pending)||pending.position<3||
        work.some(r=>r.position<pending.position&&r.status!=='performed')||
        work.some(r=>r.position>pending.position&&r.status!=='pending'))
        return holdRest('COMPARABLE_SET_SEQUENCE_REQUIRED');
    const source=work.find(r=>r.position===pending.position-1);
    const prior=work.find(r=>r.position===pending.position-2);
    const base=loadHundredths(pending.target.load);
    const comparable=r=>allowedRow(r)&&sameScope(r,pending)&&r.status==='performed'&&
        r.actual?.unit===pending.target.unit&&loadHundredths(r.actual.load)===base&&
        loadHundredths(r.target.load)===base&&int(r.actual.reps,1,100)&&int(r.actual.rir,0,10)&&(state.issuance.effortEvidencePolicy!=='reported-effort-v1'||r.actual.rirSource!=='prefilled')&&
        !r.actual.pain&&!r.actual.interrupted&&!r.actual.nonComparable&&!r.actual.techniqueBreakdown;
    if(base===null||base<=0||![prior,source].every(comparable))
        return holdRest('COMPARABLE_SAME_LOAD_OBSERVATIONS_REQUIRED');
    if(![prior,source].every(r=>r.actual.reps<p.reps[0]&&r.actual.rir<=p.rir))
        return holdRest('REPEATED_HARD_MISSES_REQUIRED');
    const t=state.timer,seconds=source.target.restSeconds;
    if(!t||t.control||t.sourceRowId!==source.id||t.startedAt!==source.completedAt||
        t.deadline!==source.completedAt+seconds*1000||asOf>=t.deadline)
        return holdRest('UNMODIFIED_ACTIVE_REST_REQUIRED');
    const maximum=p.role==='hypertrophy_compound'?300:180;
    if(!int(seconds,1,maximum-1))return holdRest('REST_LIMIT_REACHED');
    const extraSeconds=Math.min(30,maximum-seconds);
    const evidence=[prior,source].map(r=>({rowId:r.id,position:r.position,
        load:r.actual.load,reps:r.actual.reps,rir:r.actual.rir,unit:r.actual.unit}));
    const advice={action:'review_longer_rest',slotId,rowId:pending.id,sourceRowId:source.id,
        startedAt:t.startedAt,previousDeadline:t.deadline,deadline:t.deadline+extraSeconds*1000,
        extraSeconds,plannedRestSeconds:seconds,proposedRestSeconds:seconds+extraSeconds,
        evidence,sessionRevision:state.revision,observedRestDuration:false,
        policyVersion:'adaptive-rest-v1'};
    return {status:'rest_review',reason:'REPEATED_SAME_LOAD_HARD_MISSES',
        advice:{...advice,id:JSON.stringify(advice)}};
}

// Shared read-only review frame for web and native adapters. A platform
// supplies the already reconciled logical clock, never wall time alone.
// Accepted decisions still go through their exact event IDs and reducer.
export function reviewWorkoutTuning(state,{slotId,expectedRevision,asOf}={}){
    const refuse=reason=>({status:'workout_tuning_unresolved',reason});
    if(state?.status!=='active'||state.revision!==expectedRevision)return refuse('WORKOUT_TUNING_VIEW_STALE');
    if(!int(asOf,state.lastEventAt,Number.MAX_SAFE_INTEGER))return refuse('WORKOUT_TUNING_CLOCK_REQUIRED');
    if(typeof slotId!=='string'||!state.rows.some(r=>r.identity.slotId===slotId&&r.kind==='working'))return refuse('WORKOUT_TUNING_SLOT_REQUIRED');
    const live=reviewLiveAdjustment(state,slotId),rest=reviewAdaptiveRest(state,slotId,asOf);
    return {status:'workout_tuning_review',workoutId:state.workoutId,workoutRevision:state.revision,slotId,asOf,
        effortEvidencePolicy:state.issuance.effortEvidencePolicy??null,live,rest,mayAutoApply:false};
}


// Platform-neutral acceptance construction. The reducer independently
// rederives the advice from its own state, so a client cannot forge a
// load, repetition or timer decision by submitting a fabricated event.
export function reviewWorkoutTuningAcceptance(state,{kind,advice,accepted,expectedRevision,asOf,eventId}={}){
    const refuse=reason=>({status:'workout_tuning_acceptance_unresolved',reason,event:null});
    if(accepted!==true||!['live','rest'].includes(kind)||!advice||
        typeof eventId!=='string'||!eventId.length||eventId.length>160)
        return refuse('EXACT_WORKOUT_ADVICE_APPROVAL_REQUIRED');
    const frame=reviewWorkoutTuning(state,{slotId:advice.slotId,expectedRevision,asOf});
    if(frame.status!=='workout_tuning_review')return refuse(frame.reason);
    const current=frame[kind].advice;
    if(!current||JSON.stringify(current)!==JSON.stringify(advice))
        return refuse('WORKOUT_ADVICE_STALE_OR_UNAVAILABLE');
    return {status:'workout_tuning_acceptance_ready',event:{
        id:eventId,workoutId:state.workoutId,expectedRevision,type:kind==='live'?'accept_live_advice':'accept_rest_advice',
        at:asOf,rowId:current.rowId,adviceId:current.id},mayAutoApply:false};
}
