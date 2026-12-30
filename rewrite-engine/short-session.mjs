import {withParts} from './muscle-parts.mjs';
import {catalogDirectCredit} from './catalog-contract.mjs';
import {compilePairSchedule,validateCatalogPairs} from './pair-policy.mjs';

// Short session review: retain the original planned prescription and
// resolve omitted positions explicitly as time-limited, not performed.
const fail=(reason,detail=null)=>({status:'short_session_unresolved',reason,detail});
const int=(n,a,b)=>Number.isSafeInteger(n)&&n>=a&&n<=b;
// A lift the lifter authored keeps all its sets. Picking how a lift progresses
// is not authoring its sets, so it can still be shortened (audit, Dec 29).
const owned=e=>e.userOwned===true||e.protected===true||e.prescription?.owner==='manual'||
    Object.values(e.prescription?.ownership??{}).includes('user');
const cost=(e,n)=>n===0?0:e.setupSeconds+n*e.activeSeconds+(n-1)*e.prescription.restSeconds+
    (e.prescription.advancedTechnique?.extraSeconds??0);
const key=s=>typeof s==='string'&&s.length>0;
export function reviewShortSession({session,protectedSlotIds=[],catalog,focus=[],maximumMinutes,overheadSeconds=420}={}){
    if(!session||!Array.isArray(session.exercises)||!session.exercises.length||
        !Array.isArray(catalog)||!Array.isArray(focus)||!Array.isArray(protectedSlotIds)||
        !int(maximumMinutes,10,150)||!int(overheadSeconds,0,maximumMinutes*60))
        return fail('INVALID_SHORT_SESSION_REQUEST');
    const defs=new Map(catalog.map(e=>[e.id,e])),ids=new Set(),groups=session.executionGroups??[];
    const groupIds=new Set(groups.flatMap(g=>g.optionIds));
    const rows=[];
    for(const [i,e] of session.exercises.entries()){
        const ex=defs.get(e.exerciseId),p=e.prescription;
        if(!ex||!key(e.slotId)||ids.has(e.slotId)||!int(e.sets,1,20)||
            !int(e.setupSeconds,0,7200)||!int(e.activeSeconds,1,600)||!int(p?.restSeconds,0,900)||!key(p?.role)||
            !int(p.advancedTechnique?.extraSeconds??0,0,900))return fail('INVALID_SHORT_SESSION_VISIT',e.slotId);
        ids.add(e.slotId);
        const fixed=protectedSlotIds.includes(e.slotId)||owned(e)||groupIds.has(e.slotId)||
            p.role.endsWith('_strength')||!!p.advancedTechnique||p.percentageProtocol||p.progressionMethod==='wave';
        const focusMuscles=[...new Set(focus)].filter(m=>catalogDirectCredit(ex,m)===1000||catalogDirectCredit(withParts(ex),m)===1000);
        const focused=focusMuscles.length>0;
        rows.push({e,index:i,fixed:!!fixed,focused,focusMuscles,sets:fixed?e.sets:0,
            floor:Math.min(2,e.sets),priority:focused?2:p.role==='hypertrophy_compound'?1:0});
    }
    if([...groupIds].some(id=>!ids.has(id)))return fail('INVALID_SHORT_SESSION_GROUP');
    // Every pair is already protected in full. Credit only the exact
    // independently reconstructed alternating schedule; retain both setup
    // costs and all prescribed recovery. Ordered sequences have no credit.
    const used=new Set(),seenGroups=new Set();let pairSavedSeconds=0;
    for(const group of groups){
        if(!key(group.id)||seenGroups.has(group.id)||!['ordered_sequence','superset'].includes(group.kind)||
            group.dayId!==undefined&&group.dayId!==session.dayId||
            !Array.isArray(group.optionIds)||group.optionIds.length!==2||
            group.optionIds[0]===group.optionIds[1]||group.optionIds.some(id=>used.has(id)))
            return fail('INVALID_SHORT_SESSION_GROUP');
        const members=group.optionIds.map(id=>rows.find(r=>r.e.slotId===id)?.e);
        if(members.some(e=>!e))return fail('INVALID_SHORT_SESSION_GROUP');
        const [a,b]=members,first=session.exercises.indexOf(a);
        if(session.exercises[first+1]!==b)return fail('INVALID_SHORT_SESSION_GROUP');
        seenGroups.add(group.id);group.optionIds.forEach(id=>used.add(id));
        if(group.kind==='ordered_sequence'){
            if(group.schedule!==null)return fail('INVALID_SHORT_SESSION_GROUP');
            continue;
        }
        const visits=members.map(e=>({id:e.slotId,exerciseId:e.exerciseId,role:e.prescription.role,
            ...(e.prescription.advancedTechnique?{techniqueType:e.prescription.advancedTechnique.type??'unknown'}:{})}));
        const spec={id:group.id,kind:group.kind,optionIds:group.optionIds,transitionSeconds:group.schedule?.transitionSeconds};
        const expected=compilePairSchedule({activeSeconds:a.activeSeconds,restSeconds:a.prescription.restSeconds},
            {activeSeconds:b.activeSeconds,restSeconds:b.prescription.restSeconds},a.sets,spec.transitionSeconds);
        if(a.sets!==b.sets||members.some(e=>e.prescription.strengthScheme||e.prescription.straightCurve||
            e.prescription.percentageProtocol||e.prescription.legacyPercentageReference||e.prescription.legacyAdvancedProgression)||
            validateCatalogPairs({allowSupersets:true,pairs:[spec]},visits,defs).status!=='pairs_ready'||
            !expected||expected.savedSeconds<=0||Object.keys(expected).length!==Object.keys(group.schedule??{}).length||
            Object.keys(expected).some(k=>expected[k]!==group.schedule[k]))
            return fail('SHORT_SESSION_PAIR_SCHEDULE_REVIEW_REQUIRED',group.id);
        pairSavedSeconds+=expected.savedSeconds;
    }
    const estimate=()=>overheadSeconds+rows.reduce((n,r)=>n+cost(r.e,r.sets),0)-pairSavedSeconds;
    const originalSeconds=overheadSeconds+rows.reduce((n,r)=>n+cost(r.e,r.e.sets),0)-pairSavedSeconds;
    const cap=maximumMinutes*60;
    if(estimate()>cap)return fail('PROTECTED_WORK_EXCEEDS_TIME_BUDGET',{requiredSeconds:estimate(),maximumSeconds:cap});
    const ranked=rows.filter(r=>!r.fixed).sort((a,b)=>b.priority-a.priority||a.index-b.index);
    // Preserve a productive visit before adding extra sets. Focused direct
    // work gets first access; no new singleton accessory visits.
    // When several muscles are focused, prefer a first productive direct
    // visit for an uncovered focus over a duplicate visit for another one.
    // Fixed lifts and authored work are counted before ranking. Keep the
    // existing order for ties and the existing extra-set allocation.
    const covered=new Set(rows.filter(r=>r.fixed).flatMap(r=>r.focusMuscles));
    const fillFloors=()=>{
        const pending=ranked.filter(r=>!r.sets);
        const uncovered=r=>r.focusMuscles.filter(m=>!covered.has(m)).length;
        while(pending.length){
            pending.sort((a,b)=>b.priority-a.priority||uncovered(b)-uncovered(a)||a.index-b.index);
            const r=pending.shift();
            r.sets=r.floor;
            if(estimate()>cap)r.sets=0;
            else r.focusMuscles.forEach(m=>covered.add(m));
        }
    };
    fillFloors();
    // An expensive first visit can crowd out another focus even when a
    // later, cheaper visit to the first muscle would leave room for both.
    // Preserve the existing selection unless a bounded exact coverage
    // search can cover strictly more focused muscles at productive floors.
    const fixedFocus=new Set(rows.filter(r=>r.fixed).flatMap(r=>r.focusMuscles));
    const candidates=ranked.filter(r=>r.focused);
    const uncoveredFocus=[...new Set(candidates.flatMap(r=>r.focusMuscles))].filter(m=>!fixedFocus.has(m));
    if(uncoveredFocus.length>1&&uncoveredFocus.length<=12&&uncoveredFocus.some(m=>!covered.has(m))){
        const bits=new Map(uncoveredFocus.map((m,i)=>[m,1<<i]));
        const maskFor=r=>r.focusMuscles.reduce((mask,m)=>mask|(bits.get(m)??0),0);
        const count=mask=>{let n=0;while(mask){mask&=mask-1;n++;}return n;};
        const budget=cap-overheadSeconds+pairSavedSeconds-rows.filter(r=>r.fixed).reduce((n,r)=>n+cost(r.e,r.sets),0);
        const states=new Map([[0,{seconds:0,visits:[]}]]);
        for(const r of candidates){
            const mask=maskFor(r),seconds=cost(r.e,r.floor);
            if(!mask)continue;
            for(const [prior,s] of [...states]){
                const combined=prior|mask,total=s.seconds+seconds;
                if(combined===prior||total>budget||total>=(states.get(combined)?.seconds??Infinity))continue;
                states.set(combined,{seconds:total,visits:[...s.visits,r]});
            }
        }
        const greedyCoverage=uncoveredFocus.filter(m=>covered.has(m)).length;
        const best=[...states].sort(([a,x],[b,y])=>count(b)-count(a)||x.seconds-y.seconds||a-b)[0];
        if(count(best[0])>greedyCoverage){
            for(const r of ranked)r.sets=0;
            covered.clear();fixedFocus.forEach(m=>covered.add(m));
            for(const r of best[1].visits){r.sets=r.floor;r.focusMuscles.forEach(m=>covered.add(m));}
            fillFloors();
        }
    }
    // With multiple explicitly focused muscles, retain a balanced share
    // of their original direct dose before filling the earlier visit to
    // its maximum. Compare ratios against the saved session, including
    // fixed work; do not create new visits or change any prescribed sets.
    const plannedFocus=new Map([...new Set(focus)].map(m=>[m,rows.reduce((n,r)=>n+(r.focusMuscles.includes(m)?r.e.sets:0),0)]));
    const represented=[...plannedFocus].filter(([,n])=>n>0).map(([m])=>m);
    if(represented.length>1){
        const fraction=m=>rows.reduce((n,r)=>n+(r.focusMuscles.includes(m)?r.sets:0),0)/plannedFocus.get(m);
        const score=r=>Math.min(...r.focusMuscles.map(fraction));
        for(;;){
            const eligible=ranked.filter(r=>r.focused&&r.sets>0&&r.sets<r.e.sets&&
                estimate()+cost(r.e,r.sets+1)-cost(r.e,r.sets)<=cap);
            if(!eligible.length)break;
            eligible.sort((a,b)=>score(a)-score(b)||a.index-b.index);
            eligible[0].sets++;
        }
    }
    for(const r of ranked)while(r.sets>0&&r.sets<r.e.sets){
        r.sets++;if(estimate()>cap){r.sets--;break;}
    }
    if(!rows.some(r=>r.sets>0))return fail('NO_PRODUCTIVE_WORK_FITS');
    const selections=rows.map(r=>({slotId:r.e.slotId,plannedSets:r.e.sets,selectedSets:r.sets,
        reason:r.fixed?'protected':r.focused?'focused':'ordinary'}));
    return {status:'short_session_review',policyVersion:'short-session-v1',maximumMinutes,overheadSeconds,
        originalSeconds,estimatedSeconds:estimate(),...(pairSavedSeconds?{pairSavedSeconds}:{}),selections,
        omittedSets:selections.reduce((n,r)=>n+r.plannedSets-r.selectedSets,0),mayAutoApply:false};
}
