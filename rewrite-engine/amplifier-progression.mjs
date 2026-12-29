import {clockInterruptedExposure} from './workout-clock.mjs';
import {exerciseFeedbackIndex,summarizeExerciseFeedback} from './exercise-feedback.mjs';
import {restoreWorkout,workoutReceipts} from './session-runtime.mjs';
import {amplifierExposure} from './exercise-effectiveness.mjs';
import {loadHundredths} from './load-inventory.mjs';

const fail=(reason,detail=null)=>({status:'progression_unresolved',reason,detail,targets:null});
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const fields=['exerciseId','slotId','gymId','equipmentInstanceId','attachmentId'];
// Receipt numerics alone cannot prove that the athlete reported effort.
const hasPrefilledEffort=(state,identity,unit)=>state.rows.some(row=>
    row.kind==='working'&&row.status==='performed'&&row.actual?.unit===unit&&
    fields.every(k=>row.identity?.[k]===identity[k])&&row.actual.rirSource==='prefilled');
const manualDecision=e=>e.type==='record_manual_amplifier_hold'||
    e.type==='start_manual_amplifier'&&e.review?.reentry!==undefined;
// Extensions never award ordinary load/rep progression. A verified adverse
// extension may conservatively limit an otherwise earned increase for one
// exposure. It cannot itself trigger a reduction or borrow another slot's load.
export function constrainAmplifierProgression({workspace,reviewed,identity,unit,context,inventory}={}){
    if(reviewed?.status!=='progression_review'||!reviewed.referenceId||
        !['double','dynamic','linear','ladder'].includes(context?.method)||
        !['hypertrophy_accumulation','mixed_accumulation','strength_accumulation','intensification'].includes(context.phase))
        return reviewed;
    const baseline=(workspace.coachingReceipts??[]).find(r=>r.receiptId===reviewed.referenceId&&
        r.unit===unit&&fields.every(k=>r.identity?.[k]===identity[k]));
    if(!baseline)return reviewed;
    const snapshots=(workspace.finishedWorkouts??[]).filter(s=>s.workoutId===baseline.workoutId);
    if(!snapshots.length)return reviewed; // legacy receipts have no extension replay authority
    if(snapshots.length!==1)return fail('AMBIGUOUS_AMPLIFIER_HISTORY',baseline.receiptId);
    const snapshot=snapshots[0];
    const hasTechnique=snapshot.issuance?.exercises?.some(e=>e.identity?.slotId===identity.slotId&&e.technique)||snapshot.events?.some(e=>e.type==='start_manual_amplifier'&&e.review?.slotId===identity.slotId);
    const hasRecovery=snapshot.events?.some(e=>e.type==='recover_clock');
    if(!hasTechnique&&!hasRecovery)return reviewed;
    const replay=restoreWorkout(snapshot);
    if(replay.status!=='session_ready'||replay.state.status!=='finished'||!same(replay.state,snapshot))
        return fail('AMPLIFIER_PROGRESSION_REPLAY_REQUIRED',baseline.receiptId);
    const result=workoutReceipts(replay.state),receipt=result.receipts?.find(r=>r.receiptId===baseline.receiptId);
    if(!same(receipt,baseline))return fail('AMPLIFIER_PROGRESSION_RECEIPT_MISMATCH',baseline.receiptId);
    const exposure=amplifierExposure(replay.state,receipt);
    const clockInterrupted=clockInterruptedExposure(replay.state,identity.slotId);
    if(!exposure.adverse&&!clockInterrupted)return reviewed;
    if(exposure.pain)return fail('AMPLIFIER_DISCOMFORT_LOAD_REVIEW_REQUIRED',baseline.receiptId);
    // A long gap in the middle of a lift holds its weight back. It never stops
    // the next workout: where the sets can't be matched one to one (another set
    // count that day), no set goes above the heaviest one done.
    const unresolved=reason=>{
        if(exposure.adverse)return fail(reason,baseline.receiptId);
        const done=receipt.sets.filter(s=>s.status==='performed'&&inventory.loads.includes(loadHundredths(s.load))).map(s=>s.load);
        if(!done.length)return reviewed;
        const top=Math.max(...done),held=reviewed.targets.some(t=>t.load>top);
        return {...reviewed,reason:held?'HOLD_AFTER_CLOCK_INTERRUPTION':reviewed.reason,
            targets:reviewed.targets.map(t=>{const x=structuredClone(t);if(x.load>top){x.load=top;delete x.repBridge;}return x;}),
            evidence:{...reviewed.evidence,amplifierGuard:{policyVersion:'amplifier-progression-v1',
                receiptId:receipt.receiptId,exposure,limited:held,clockInterrupted:true}}};
    };
    if(receipt.sets.length!==context.sets||reviewed.targets.length!==context.sets||
        receipt.sets.some(s=>s.status!=='performed'||s.pain||s.interrupted||s.nonComparable||s.techniqueBreakdown||s.recordIneligible))
        return unresolved('AMPLIFIER_PROGRESSION_BASELINE_REVIEW_REQUIRED');
    let limited=false;
    const targets=[];
    for(const t of reviewed.targets){
        const actual=receipt.sets.find(s=>s.position===t.position);
        if(!actual||!inventory.loads.includes(loadHundredths(actual.load)))
            return unresolved('AMPLIFIER_PROGRESSION_LOAD_UNAVAILABLE');
        if(t.load<actual.load){targets.push(structuredClone(t));continue;}
        if(t.load===actual.load&&t.reps<=actual.reps){targets.push(structuredClone(t));continue;}
        const reps=Math.min(context.reps[1],actual.reps);
        if(reps<context.reps[0])return unresolved('AMPLIFIER_PROGRESSION_REP_REVIEW_REQUIRED');
        const target={...structuredClone(t),load:actual.load,reps};
        delete target.repBridge;
        targets.push(target);limited=true;
    }
    // Common-load/rung methods must not accidentally become positional.
    if(context.method!=='dynamic'&&new Set(targets.map(t=>t.load)).size!==1)
        return unresolved('AMPLIFIER_PROGRESSION_MIXED_LOAD_REVIEW_REQUIRED');
    if(context.method==='ladder'){
        const reps=Math.min(...targets.map(t=>t.reps));
        for(const t of targets){if(t.reps!==reps){t.reps=reps;delete t.repBridge;limited=true;}}
    }
    return {...reviewed,reason:limited?(exposure.adverse?'HOLD_AFTER_ADVERSE_AMPLIFIER':'HOLD_AFTER_CLOCK_INTERRUPTION'):reviewed.reason,targets,
        evidence:{...reviewed.evidence,amplifierGuard:{policyVersion:'amplifier-progression-v1',
            receiptId:receipt.receiptId,exposure,limited,...(clockInterrupted?{clockInterrupted:true}:{})}}};
}

// Runtime hold is not a permanent plan edit. Follow the exact local
// receipt chain until two consecutive tolerated held exposures exist.
// Missing feedback keeps the optional extension off, not the workout.
export function reviewAutomaticAmplifierHold(args){
    return reviewAutomaticAmplifierHoldInternal(args,true);
}
function reviewAutomaticAmplifierHoldInternal({workspace,identity,unit,context,asOf,type,guard}={},strictEffort){
    const hold=id=>({policyVersion:'amplifier-exposure-hold-v1',type,
        receiptId:id,reason:'ADVERSE_PREVIOUS_EXTENSION'});
    const matching=(workspace.coachingReceipts??[]).filter(r=>r.unit===unit&&
        fields.every(k=>r.identity?.[k]===identity[k])&&r.completedAt<=asOf)
        .sort((a,b)=>b.completedAt-a.completedAt);
    const matchesScope=(id,u)=>u===unit&&fields.every(k=>id?.[k]===identity[k]);
    const byWorkout=new Map();
    for(const r of matching){
        if(byWorkout.has(r.workoutId))return fail('AMPLIFIER_HOLD_LINEAGE_REVIEW_REQUIRED',r.receiptId);
        byWorkout.set(r.workoutId,r);
    }
    const snapshotsByWorkout=new Map();
    for(const snapshot of workspace.finishedWorkouts??[]){
        const group=snapshotsByWorkout.get(snapshot.workoutId)??[];
        group.push(snapshot);snapshotsByWorkout.set(snapshot.workoutId,group);
    }
    const replayFor=r=>{
        const candidates=snapshotsByWorkout.get(r.workoutId)??[];
        if(candidates.length!==1)return null;
        const replay=restoreWorkout(candidates[0]);
        if(replay.status!=='session_ready'||replay.state.status!=='finished'||!same(replay.state,candidates[0]))return null;
        const receipt=workoutReceipts(replay.state).receipts?.find(x=>x.receiptId===r.receiptId);
        return same(receipt,r)?replay.state:null;
    };
    const issuedFor=state=>state?.issuance.exercises.find(e=>e.identity.slotId===identity.slotId);
    const hasManualDecision=state=>state.events?.some(e=>manualDecision(e)&&e.review?.slotId===identity.slotId);
    // The ordinary progression guard may reference a different (older)
    // baseline than the current local technique lineage. Verify the guard
    // but never let it bypass a newer actual hold, adverse origin or reentry.
    if(guard?.exposure?.adverse===true){
        const reference=matching.find(r=>r.receiptId===guard.receiptId);
        const state=reference&&replayFor(reference);
        if(!state||!amplifierExposure(state,reference).adverse)
            return fail('AMPLIFIER_HOLD_LINEAGE_REVIEW_REQUIRED',guard.receiptId);
    }
    // Missing receipts cannot conceal an adverse extension or turn two
    // nonconsecutive held exposures into consecutive ones. Exact scope only.
    const missing=[];
    for(const snapshot of workspace.finishedWorkouts??[]){
        if(snapshot.status!=='finished'||snapshot.finishedAt>asOf||byWorkout.has(snapshot.workoutId))continue;
        const e=snapshot.issuance?.exercises?.find(x=>matchesScope(x.identity,x.unit));
        if(!e&&!snapshot.rows?.some(r=>r.kind==='working'&&matchesScope(r.identity,r.issuedTarget?.unit)))continue;
        const replay=restoreWorkout(snapshot);
        if(replay.status!=='session_ready'||replay.state.status!=='finished'||!same(replay.state,snapshot))
            return fail('AMPLIFIER_HOLD_LINEAGE_REVIEW_REQUIRED',snapshot.workoutId);
        const r=workoutReceipts(replay.state).receipts?.find(x=>matchesScope(x.identity,x.unit));
        if(!r)continue;
        const issued=issuedFor(replay.state);
        // Manual decisions are recorded on the event stream, not on
        // issuance. Their receipts carry the same continuity requirement.
        if(issued?.amplifierHold||issued?.amplifierReentry||hasManualDecision(replay.state)||amplifierExposure(replay.state,r).adverse)
            return fail('AMPLIFIER_HOLD_LINEAGE_REVIEW_REQUIRED',r.receiptId);
        missing.push(r);
    }
    if(!matching.length)return {status:'hold_review',hold:null};
    const comparable=(r,state,ctx,origin,requireReported=strictEffort)=>!!(ctx&&state&&
        issuedFor(state)?.amplifierHold?.receiptId===origin&&
        amplifierExposure(state,r).status==='straight_only'&&!clockInterruptedExposure(state,identity.slotId,{anyGap:true})&&
        (!requireReported||!hasPrefilledEffort(state,identity,unit))&&
        !r.shortened&&!r.timeLimitedSession&&!r.temporarySession&&r.temporaryLoad===undefined&&
        !r.interruptionReturn&&!r.mixedEquipment&&!r.manualEffort&&same(r.progressionContext,ctx)&&
        r.plannedWorkingSets===ctx.sets&&r.sets.length===ctx.sets&&r.sets.every(s=>
            s.status==='performed'&&!s.pain&&!s.interrupted&&!s.nonComparable&&!s.techniqueBreakdown&&
            !s.recordIneligible&&s.rir!==null&&s.rir>=ctx.rir&&s.reps>=ctx.reps[0]));
    const tolerated=(receipts,at)=>{
        const events=workspace.exerciseFeedbackEvents??[];
        if(exerciseFeedbackIndex(events).status!=='feedback_index_ready')return false;
        const index=exerciseFeedbackIndex(events.filter(e=>e.at<=at));
        return index.status==='feedback_index_ready'&&receipts.every(r=>{
            const f=summarizeExerciseFeedback(index,[r],at);
            return f.discomfort.none===1&&f.fatigue.low+f.fatigue.moderate===1&&f.preference.avoid===0;
        });
    };
    const missingSince=(since,until)=>missing.some(r=>r.completedAt>=since&&r.completedAt<=until);
    const techniqueIn=candidates=>candidates.some(s=>
        s.issuance?.exercises?.some(e=>e.identity?.slotId===identity.slotId&&e.technique)||
        s.events?.some(e=>e.type==='start_manual_amplifier'&&e.review?.slotId===identity.slotId));
    // A marker cannot select an older adverse receipt when a later
    // actual adverse extension already superseded it. Replay only
    // technique-bearing candidates in the exact physical receipt stream.
    const newerAdverse=(origin,until,exclude)=>{
        for(const r of matching){
            if(r.receiptId===origin.receiptId||r.receiptId===exclude||
                r.completedAt<origin.completedAt||r.completedAt>until)continue;
            const candidates=snapshotsByWorkout.get(r.workoutId)??[];
            if(!techniqueIn(candidates))continue;
            const state=replayFor(r);
            if(!state||amplifierExposure(state,r).adverse)return r;
        }
        return null;
    };
    // An ordinary straight visit (e.g. a block with extensions disabled)
    // cannot silently clear a recorded local suspension. Follow the exact
    // physical receipt stream back to its latest hold or explicit reentry.
    // Only the two most recent actual held exposures may earn reentry.
    let marker=null,marked=null,markedIssuedAt=null;
    for(const r of matching){
        const candidates=snapshotsByWorkout.get(r.workoutId)??[];
        const markedExercises=candidates.flatMap(s=>s.issuance?.exercises??[])
            .filter(e=>e.identity?.slotId===identity.slotId&&(e.amplifierHold||e.amplifierReentry));
        const hasTechnique=techniqueIn(candidates);
        if(!markedExercises.length&&!hasTechnique&&!candidates.some(hasManualDecision))continue;
        if(candidates.length!==1||markedExercises.length>1)
            return fail('AMPLIFIER_HOLD_LINEAGE_REVIEW_REQUIRED',r.receiptId);
        const state=replayFor(r);
        if(!state)return fail('AMPLIFIER_HOLD_LINEAGE_REVIEW_REQUIRED',r.receiptId);
        // A fresh adverse extension supersedes an older hold or reentry,
        // even if no subsequent workout was issued with a hold marker.
        if(hasTechnique&&amplifierExposure(state,r).adverse)return {status:'hold_review',hold:hold(r.receiptId)};
        const e=markedExercises[0];
        if(!e)continue;
        if(!same(issuedFor(state)?.amplifierHold,e.amplifierHold)||
            !same(issuedFor(state)?.amplifierReentry,e.amplifierReentry))
            return fail('AMPLIFIER_HOLD_LINEAGE_REVIEW_REQUIRED',r.receiptId);
        if(e.amplifierReentry){
            const resolution=e.amplifierReentry;
            const adverse=matching.find(x=>x.receiptId===resolution.adverseReceiptId);
            const held=resolution.heldReceiptIds.map(id=>matching.find(x=>x.receiptId===id));
            const adverseState=adverse&&replayFor(adverse);
            const issuedAt=state.issuance.issuedAt,ctx=issuedFor(state)?.progressionContext;
            const actualOrigin=adverseState&&amplifierExposure(adverseState,adverse);
            const preceding=matching.filter(x=>x.receiptId!==r.receiptId&&x.completedAt<=issuedAt).slice(0,2);
            // Revalidate the original decision's as-of evidence, not just
            // marker shape. Later feedback corrections are not backdated.
            if(!actualOrigin?.adverse||actualOrigin.pain||!ctx||
                held.some(x=>!x||x.completedAt<=adverse.completedAt||x.completedAt>issuedAt||
                    issuedAt-x.completedAt>42*86400000||!comparable(x,replayFor(x),ctx,adverse.receiptId,state.issuance.effortEvidencePolicy==='reported-effort-v1'))||
                held[0].completedAt>=held[1].completedAt||
                !same(preceding.map(x=>x.receiptId),[...resolution.heldReceiptIds].reverse())||
                missingSince(held[0].completedAt,issuedAt)||newerAdverse(adverse,issuedAt,r.receiptId)||
                !tolerated(held,issuedAt))
                return fail('AMPLIFIER_HOLD_LINEAGE_REVIEW_REQUIRED',r.receiptId);
            // Issuance authorizes a trial, not a successful exposure. An
            // athlete stop, an incomplete protocol or an interrupted clock
            // retains the original suspension; fresh held work can earn
            // another trial. A fresh adverse stage was handled above.
            if(amplifierExposure(state,r).status!=='completed'||clockInterruptedExposure(state,identity.slotId,{anyGap:true}))
                return {status:'hold_review',hold:hold(adverse.receiptId)};
            return {status:'hold_review',hold:null};
        }
        marker=e.amplifierHold;marked=r;markedIssuedAt=state.issuance.issuedAt;break;
    }
    if(!marker)return {status:'hold_review',hold:null};
    const prior=matching.find(r=>r.receiptId===marker.receiptId),origin=prior&&replayFor(prior);
    if(!origin||prior.completedAt>markedIssuedAt||prior.completedAt>=marked.completedAt||
        !amplifierExposure(origin,prior).adverse)
        return fail('AMPLIFIER_HOLD_LINEAGE_REVIEW_REQUIRED',marker.receiptId);
    const superseding=newerAdverse(prior,marked.completedAt,marked.receiptId);
    if(superseding)return fail('AMPLIFIER_HOLD_LINEAGE_REVIEW_REQUIRED',superseding.receiptId);
    const retained={status:'hold_review',hold:hold(prior.receiptId)};
    if(amplifierExposure(origin,prior).pain)return retained;
    const recent=matching.slice(0,2);
    if(recent.length!==2||recent[0].completedAt<=recent[1].completedAt||
        recent.some(r=>r.completedAt<=prior.completedAt||asOf-r.completedAt>42*86400000))
        return retained;
    if(missingSince(recent[1].completedAt,asOf))
        return fail('AMPLIFIER_HOLD_LINEAGE_REVIEW_REQUIRED',prior.receiptId);
    // Altered sessions and unreported tolerance cannot authorize reentry.
    if(!recent.every(r=>comparable(r,replayFor(r),context,prior.receiptId))||!tolerated(recent,asOf))
        return retained;
    return {status:'hold_review',hold:null,reentry:{policyVersion:'amplifier-reentry-v1',
        adverseReceiptId:prior.receiptId,heldReceiptIds:recent.map(r=>r.receiptId).reverse()}};
}

// Manual-only reentry: explicit straight-exposure events, not ordinary
// unmarked visits, can establish the two consecutive tolerated holds.
export function reviewManualAmplifierLineage(args){
    return reviewManualAmplifierLineageInternal(args,true);
}
function reviewManualAmplifierLineageInternal(args,strictEffort){
    const {workspace,identity,unit,context,asOf}=args,automatic=reviewAutomaticAmplifierHoldInternal(args,strictEffort);
    if(automatic.status!=='hold_review'||!automatic.hold)return automatic;
    const originId=automatic.hold.receiptId;
    const matches=r=>r.unit===unit&&fields.every(k=>r.identity?.[k]===identity[k]);
    const receipts=(workspace.coachingReceipts??[]).filter(r=>matches(r)&&r.completedAt<=asOf).sort((a,b)=>b.completedAt-a.completedAt);
    const snapshots=workspace.finishedWorkouts??[];
    const replay=r=>{
        const found=snapshots.filter(s=>s.workoutId===r.workoutId);
        if(found.length!==1)return null;
        const result=restoreWorkout(found[0]);
        if(result.status!=='session_ready'||result.state.status!=='finished'||!same(result.state,found[0])||
            !same(workoutReceipts(result.state).receipts?.find(x=>x.receiptId===r.receiptId),r))return null;
        return result.state;
    };
    const origin=receipts.find(r=>r.receiptId===originId),originState=origin&&replay(origin);
    if(!originState)return fail('AMPLIFIER_HOLD_LINEAGE_REVIEW_REQUIRED',originId);
    if(amplifierExposure(originState,origin).pain||origin.planId!==args.planId||origin.dayId!==args.dayId)return automatic;
    // A held exposure in an earlier week of the block may have had a higher
    // RIR target (accessories step from 2 to 1 RIR across a block); it still
    // counts when everything else matches and its sets met today's effort.
    const sameScope=(a,b)=>{if(!a||!b)return false;const {rir:x,...p}=a,{rir:y,...q}=b;return same(p,q)&&Number.isSafeInteger(x)&&x>=y;};
    const held=(r,state,ctx,requireReported)=>!!(state&&ctx&&r.completedAt>origin.completedAt&&
        r.planId===origin.planId&&r.dayId===origin.dayId&&sameScope(r.progressionContext,ctx)&&
        amplifierExposure(state,r).status==='straight_only'&&!clockInterruptedExposure(state,identity.slotId,{anyGap:true})&&
        (!requireReported||!hasPrefilledEffort(state,identity,unit))&&
        !r.shortened&&!r.timeLimitedSession&&!r.temporarySession&&r.temporaryLoad===undefined&&
        !r.interruptionReturn&&!r.mixedEquipment&&!r.manualEffort&&!(r.supplementalSets?.length)&&
        r.plannedWorkingSets===ctx.sets&&r.sets.length===ctx.sets&&r.sets.every(s=>
            s.status==='performed'&&!s.pain&&!s.interrupted&&!s.nonComparable&&!s.techniqueBreakdown&&
            !s.recordIneligible&&s.rir!==null&&s.rir>=ctx.rir&&s.reps>=ctx.reps[0])&&
        state.events.some(e=>e.type==='record_manual_amplifier_hold'&&e.approved===true&&
            e.review?.slotId===identity.slotId&&e.review.hold?.receiptId===originId&&
            e.at>=origin.completedAt&&e.at<=r.completedAt&&
            same(e.review.actuals,state.rows.filter(row=>row.kind==='working'&&row.identity.slotId===identity.slotId)
                .map(row=>({id:row.id,actual:row.actual,target:row.target})))));
    function proof(at,ctx,requireReported=strictEffort){
        const prior=receipts.filter(r=>r.completedAt<=at).slice(0,2);
        if(prior.length!==2||prior[0].completedAt<=prior[1].completedAt||prior.some(r=>at-r.completedAt>42*86400000))return null;
        const states=prior.map(replay);
        if(!states.every(Boolean)||!prior.every((r,i)=>held(r,states[i],ctx,requireReported)))return null;
        for(const snapshot of snapshots){
            if(snapshot.finishedAt<prior[1].completedAt||snapshot.finishedAt>at)continue;
            if(!snapshot.rows?.some(row=>row.kind==='working'&&matches({identity:row.identity,unit:row.issuedTarget?.unit})))continue;
            if(!receipts.some(r=>r.workoutId===snapshot.workoutId))return null;
        }
        const events=workspace.exerciseFeedbackEvents??[];
        if(exerciseFeedbackIndex(events).status!=='feedback_index_ready')return null;
        const index=exerciseFeedbackIndex(events.filter(e=>e.at<=at));
        if(index.status!=='feedback_index_ready'||!prior.every(r=>{
            const f=summarizeExerciseFeedback(index,[r],at);
            return f.discomfort.none===1&&f.fatigue.low+f.fatigue.moderate===1&&f.preference.avoid===0;
        }))return null;
        return {policyVersion:'manual-amplifier-reentry-v1',adverseReceiptId:originId,heldReceiptIds:prior.map(r=>r.receiptId).reverse(),reviewedAt:at};
    }
    // A completed nonadverse manual reentry may clear only this origin.
    // Historical tolerance is checked as of the original decision.
    for(const receipt of receipts){
        if(receipt.completedAt<=origin.completedAt)break;
        const candidates=snapshots.filter(s=>s.workoutId===receipt.workoutId);
        const markers=candidates.flatMap(s=>s.events??[]).filter(e=>e.type==='start_manual_amplifier'&&e.review?.slotId===identity.slotId&&e.review.reentry?.adverseReceiptId===originId);
        if(!markers.length)continue;
        const state=replay(receipt);
        if(!state||markers.length!==1)return fail('AMPLIFIER_HOLD_LINEAGE_REVIEW_REQUIRED',receipt.receiptId);
        const marker=markers[0],ctx=state.issuance.exercises.find(e=>e.identity.slotId===identity.slotId)?.progressionContext;
        if(receipt.planId!==origin.planId||receipt.dayId!==origin.dayId||marker.approved!==true||marker.review.reentry.reviewedAt>marker.at||
            !same(marker.review.reentry,proof(marker.review.reentry.reviewedAt,ctx,state.issuance.effortEvidencePolicy==='reported-effort-v1')))return fail('AMPLIFIER_HOLD_LINEAGE_REVIEW_REQUIRED',receipt.receiptId);
        // Completing the stages alone does not establish tolerance if the
        // clock had to be recovered within this exact physical exposure.
        if(amplifierExposure(state,receipt).status==='completed'&&
            !clockInterruptedExposure(state,identity.slotId,{anyGap:true}))return {status:'hold_review',hold:null};
        break;
    }
    const reentry=proof(asOf,context);
    return reentry?{status:'hold_review',hold:null,reentry}:automatic;
}

// Structural replay cannot establish cross-workout authority by itself.
// Recompute each new consent event against only its original predecessors.
// Used by backup/restore and History; legacy manual extensions without
// this new marker keep their existing replay compatibility.
export function verifyManualAmplifierDecisionProvenance(workspace,state,slotId=null){
    const decisions=(state.events??[]).filter(e=>manualDecision(e)&&(slotId===null||e.review?.slotId===slotId));
    if(!decisions.length)return true;
    const prior={...workspace,finishedWorkouts:(workspace.finishedWorkouts??[]).filter(w=>w.workoutId!==state.workoutId),
        coachingReceipts:(workspace.coachingReceipts??[]).filter(r=>r.workoutId!==state.workoutId)};
    for(const e of decisions){
        const q=e.review,ex=state.issuance.exercises.find(x=>x.identity.slotId===q?.slotId);
        if(!ex||e.approved!==true)return false;
        const held=e.type==='record_manual_amplifier_hold';
        const asOf=held?e.at:q.reentry?.reviewedAt;
        if(!Number.isSafeInteger(asOf)||asOf<state.issuance.issuedAt||asOf>e.at)return false;
        const reviewed=reviewManualAmplifierLineageInternal({workspace:prior,identity:ex.identity,unit:ex.unit,
            planId:state.issuance.planId,dayId:state.issuance.dayId,context:ex.progressionContext,
            asOf,type:held?q.type:q.protocol?.type},state.issuance.effortEvidencePolicy==='reported-effort-v1');
        if(reviewed.status!=='hold_review'||(held?!same(reviewed.hold,q.hold):
            reviewed.hold!==null||!same(reviewed.reentry,q.reentry)))return false;
    }
    return true;
}

// Issuance replay proves the shape and execution of a scheduled marker,
// not its authority to suspend or retry a protocol. Recompute against
// the original, completed predecessors and as-of tolerance reports.
// Exclude the current workout so missing target receipts can be repaired.
export function verifyIssuedAmplifierDecisionProvenance(workspace,state,slotId=null){
    const marked=(state.issuance?.exercises??[]).filter(e=>(e.amplifierHold||e.amplifierReentry)&&
        (slotId===null||e.identity.slotId===slotId));
    if(!marked.length)return true;
    const asOf=state.issuance.issuedAt;
    if(!Number.isSafeInteger(asOf)||asOf<1)return false;
    const prior={...workspace,
        finishedWorkouts:(workspace.finishedWorkouts??[]).filter(w=>w.workoutId!==state.workoutId&&w.finishedAt<=asOf),
        coachingReceipts:(workspace.coachingReceipts??[]).filter(r=>r.workoutId!==state.workoutId&&r.completedAt<=asOf)};
    for(const ex of marked){
        const type=ex.amplifierHold?.type??ex.technique?.protocol?.type;
        const reviewed=reviewAutomaticAmplifierHoldInternal({workspace:prior,identity:ex.identity,unit:ex.unit,
            context:ex.progressionContext,asOf,type},state.issuance.effortEvidencePolicy==='reported-effort-v1');
        if(reviewed.status!=='hold_review'||(ex.amplifierHold?
            !same(reviewed.hold,ex.amplifierHold):
            reviewed.hold!==null||!same(reviewed.reentry,ex.amplifierReentry)))return false;
    }
    return true;
}
