// Coach for a native host, as plain values: where the block stands, what was
// observed in it, what Auto Coach may change, the decisions so far, and the
// next block's draft. Read-only views over the session's own evidence and
// renewal review; every rule stays with those owners.
import {phaseTitle,exerciseName} from './today-view.mjs';
import {MUSCLES,LABEL,CORE_PARTS,coreFocus,muscleDose} from './muscle-parts.mjs';
import {screenOwnLiftCatalog} from './own-lifts.mjs';

const count=x=>Number.isSafeInteger(x)?x:null;
const names=(screen,ids)=>[...new Set((ids??[]).map(id=>exerciseName(screen,String(id).split(':').slice(1).join(':')||id)))];

// The latest declined draft that can still be reopened: same plan revision,
// not reconsidered since.
export function openDecline(screen,history){
    const revision=screen?.view?.plan?.revision;
    return (history?.status==='coaching_decision_history_ready'?history.entries:[]).find(x=>x.outcome==='declined'&&!x.reconsideredBy&&
        x.canReviewExactRenewal===true&&x.sourcePlanRevision===revision)??null;
}

export function coachView(screen,evidence=null,history=null,limits=null){
    const v=screen?.view,plan=v?.plan;
    if(screen?.status!=='training_screen_ready'||!plan?.weeks?.length)return {status:'coach_unavailable',planId:null};
    const week=plan.weeks.find(w=>w.id===(v.nextSession?.weekId??v.activeWorkout?.issuance?.weekId))??plan.weeks.at(-1);
    const block=plan.weeks.filter(w=>w.blockId===week.blockId),blocks=[...new Set(plan.weeks.map(w=>w.blockId))];
    const e=evidence?.status==='coach_block_evidence_ready'?evidence:null;
    const scope=e?.assessmentScope?.weeks??[],a=e?.assessment;
    // Hard misses only when both reviewed weeks are the assessment's own.
    const assessed=a?.status==='coach_assessment_ready'&&a.evidence?.length===2&&scope.length===2&&a.evidence.every((x,i)=>x.weekId===scope[i].weekId);
    const p=plan.continuous?.permissions??null,l=limits?.status==='coach_proposal_limits_ready'?limits:null,declined=openDecline(screen,history);
    return {status:'coach_ready',planId:plan.id,continuous:!!plan.continuous,auto:plan.continuous?.preset==='auto_coach',
        block:blocks.indexOf(week.blockId)+1,week:block.indexOf(week)+1,weeks:block.length,phase:phaseTitle(week.phase),
        blockDone:plan.weeks.every(w=>w.status==='completed'),remaining:count(e?.remaining),
        observed:e?{performed:e.performed,planned:e.resolvedPlanned,skippedSessions:e.skipped,
            rirSets:e.rirCount,rirDifference:e.rirCount?e.averageRirDifference:null,records:count(e.recordGroups),
            hardMisses:assessed?a.evidence.reduce((n,x)=>n+x.hardMisses,0):null,missWeeks:assessed?scope.map(x=>x.absoluteWeek):[],reason:a?.reason??null}:null,
        permissions:p?['volume','deload','exercises','phase','split','frequency'].map(id=>({id,on:p[id]===true})):[],
        limits:l?{size:l.selectedSize,options:l.sizes.map(x=>({id:x.id,percent:x.percent,swaps:x.maximumSwaps,mainLiftSets:x.mainLiftMaximumSetChange}))}:null,
        declined:declined?{id:declined.operationId,at:declined.recordedAt??null}:null,
        history:(history?.status==='coaching_decision_history_ready'?history.entries:[]).map(x=>({id:x.operationId,operation:x.operation,
            outcome:x.outcome,reason:x.reason??null,at:x.recordedAt??null,canUndo:x.mayUndo===true}))};
}

// Every muscle's direct sets a week, in the block's last week and the new
// block's first, most first.
export function draftMuscles(screen,proposed){
    const plan=screen?.view?.plan,known=new Set((plan?.weeks??[]).map(w=>w.id)),catalog=screenOwnLiftCatalog(screen);
    const from=muscleDose(plan?.weeks.at(-1)??{},catalog),to=muscleDose((proposed?.weeks??[]).find(w=>!known.has(w.id))??{},catalog);
    return MUSCLES.map(([id,label])=>({id,label,before:from[id]?.direct??0,after:to[id]?.direct??0})).sort((a,b)=>b.after-a.after||b.before-a.before);
}
// The muscles a program focuses, by name.
export const focusNames=prefs=>Object.entries(prefs?.musclePriorities??{}).filter(([k,v])=>['high','specialization','primary'].includes(v)&&k!=='core'&&!CORE_PARTS.includes(k))
    .map(([k])=>k).concat(coreFocus(prefs)).map(k=>LABEL[k]??k);

// reconsiders: the declined draft this one reopens; the answer must name it.
export function draftView(screen,result,reconsiders=null){
    const review=result?.review??result,p=review?.proposal,plan=screen?.view?.plan;
    if(!['renewal_review_ready','operation_review'].includes(result?.status)||!review?.approvalFingerprint||!p)
        return {status:'draft_unavailable',reason:result?.detail?.reason??result?.reason??result?.status??'NO_DRAFT'};
    const diff=p.diff?.[0],t=p.transition,known=new Set(plan.weeks.map(w=>w.id));
    const added=(p.plan?.weeks??[]).filter(w=>!known.has(w.id)),exit=plan.weeks.at(-1);
    const singles=recoverySingles(screen,added);
    return {status:'draft_ready',fingerprint:review.approvalFingerprint,reconsiders,block:new Set(plan.weeks.map(w=>w.blockId)).size+1,
        phase:phaseTitle(added[0]?.phase??t?.phaseSelection?.nextPhase??exit?.phase),fromPhase:phaseTitle(exit?.phase),
        weeks:added.length,days:added[0]?.sessions?.length??null,reason:result.assessment?.reason??null,
        // Why the draft stays in this phase, when the engine says.
        phaseReason:result.decisionContext?.phaseSelection?.reason??null,
        setsBefore:diff?.previousSets??null,setsAfter:diff?.proposedSets??null,
        added:names(screen,diff?.added),removed:names(screen,diff?.removed),changed:[...singles,...names(screen,diff?.changed)],
        muscles:draftMuscles(screen,p.plan)};
}

export function recoverySingles(screen,added){
    return added.filter(w=>w.phase==='recovery').flatMap(w=>w.sessions.flatMap(d=>
        d.exercises.filter(e=>e.sets===1&&e.prescription.role==='hypertrophy_isolation').map(e=>
            exerciseName(screen,e.exerciseId)+' · 1 set for recovery')));
}
