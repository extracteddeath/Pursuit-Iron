// Fixed, explicitly authorized pair schedules. Both exercises keep their
// original set count, dose and rest requirements. Setup costs remain fully
// charged. No automatic pairing or unmeasured recovery benefit is assumed.
const int=(v,a,b)=>Number.isSafeInteger(v)&&v>=a&&v<=b;
const key=v=>typeof v==='string'&&/^[A-Za-z0-9_.:-]{1,80}$/.test(v);
const fail=(reason,detail=null)=>({status:'pair_unresolved',reason,detail});
export function compilePairSchedule(a,b,count,transitionSeconds){
    if(!a||!b||!int(count,2,20)||!int(transitionSeconds,5,120)||
        ![a,b].every(o=>int(o.activeSeconds,1,600)&&int(o.restSeconds,0,900)))
        return null;
    // A -> transition -> B -> wait -> transition -> next A.
    // B -> wait -> transition -> A -> transition -> next B.
    // The elapsed recovery of BOTH movements meets its original rest.
    const waitSeconds=Math.max(0,a.restSeconds-b.activeSeconds-2*transitionSeconds,
        b.restSeconds-a.activeSeconds-2*transitionSeconds);
    const serialRest=(count-1)*(a.restSeconds+b.restSeconds);
    const pairedRestAndTransitions=count*transitionSeconds+
        (count-1)*(waitSeconds+transitionSeconds);
    return {rounds:count,transitionSeconds,waitSeconds,serialRestSeconds:serialRest,
        pairedRestAndTransitionsSeconds:pairedRestAndTransitions,
        savedSeconds:serialRest-pairedRestAndTransitions,
        recoverySecondsA:b.activeSeconds+waitSeconds+2*transitionSeconds,
        recoverySecondsB:a.activeSeconds+waitSeconds+2*transitionSeconds};
}

// Unequal LIVE pairs only. Preserve the legacy equal-count schedule byte
// shape; no change to planned allocation/time-credit or saved routines.
// The remainder belongs to the longer exercise and uses ordinary rest.
export function compileLiveAlternatingSchedule(a,b,countA,countB,transitionSeconds){
    if(!int(countA,2,20)||!int(countB,2,20))return null;
    if(countA===countB)return compilePairSchedule(a,b,countA,transitionSeconds);
    const rounds=Math.min(countA,countB),base=compilePairSchedule(a,b,rounds,transitionSeconds);
    if(!base)return null;
    const order=[];
    for(let i=0;i<Math.max(countA,countB);i++){if(i<countA)order.push(0);if(i<countB)order.push(1);}
    const members=[a,b],lastEnd=[null,null];let end=0,delayTotal=0,previous=null;
    for(const member of order){
        const nextStart=previous===null?0:Math.max(end+(previous===member?0:transitionSeconds),
            lastEnd[member]===null?0:lastEnd[member]+members[member].restSeconds);
        delayTotal+=nextStart-end;end=nextStart+members[member].activeSeconds;lastEnd[member]=end;previous=member;
    }
    const serialRestSeconds=(countA-1)*a.restSeconds+(countB-1)*b.restSeconds;
    // This estimate is advisory only; live groupRestTimer uses actual timestamps.
    return {...base,kind:'unequal_live_v1',setsA:countA,setsB:countB,
        tailMember:countA>countB?'A':'B',tailSets:Math.abs(countA-countB),
        serialRestSeconds,pairedRestAndTransitionsSeconds:delayTotal,savedSeconds:serialRestSeconds-delayTotal};
}

// Validate structural pairs for both allocator and independent audit.
// Exact required sets make the time offset independent of search choices.
export function normalizePairs(pairs,options){
    if(pairs===undefined)return {status:'pairs_ready',pairs:[]};
    if(!Array.isArray(pairs)||pairs.length>30)return fail('INVALID_PAIR_LIST');
    const byId=new Map(options.map(o=>[o.id,o])),used=new Set(),ids=new Set(),out=[];
    for(const p of pairs){
        if(!p||!key(p.id)||ids.has(p.id)||!Array.isArray(p.optionIds)||p.optionIds.length!==2||
            p.optionIds[0]===p.optionIds[1]||p.optionIds.some(id=>used.has(id))||
            !['superset','ordered_sequence'].includes(p.kind))
            return fail('INVALID_OR_DUPLICATE_PAIR',p?.id);
        const [a,b]=p.optionIds.map(id=>byId.get(id));
        if(!a||!b||a.dayId!==b.dayId||!int(a.requiredSets,p.kind==='superset'?2:1,20)||!int(b.requiredSets,p.kind==='superset'?2:1,20)||
            a.requiredSets!==a.maximumSets||b.requiredSets!==b.maximumSets||
            (p.kind==='superset'&&((a.extensionSeconds??0)>0||(b.extensionSeconds??0)>0)))
            return fail('PAIR_REQUIRES_FIXED_SAME_DAY_VISITS',p.id);
        let schedule=null;
        if(p.kind==='superset'){
            if(a.requiredSets!==b.requiredSets||a.barbell||b.barbell)
                return fail('SUPERSET_INCOMPATIBLE_VISITS',p.id);
            schedule=compilePairSchedule(a,b,a.requiredSets,p.transitionSeconds);
            if(!schedule||schedule.savedSeconds<=0)return fail('SUPERSET_NO_TIME_BENEFIT',p.id);
        }
        ids.add(p.id);p.optionIds.forEach(id=>used.add(id));
        out.push({id:p.id,kind:p.kind,dayId:a.dayId,optionIds:[...p.optionIds],schedule});
    }
    return {status:'pairs_ready',pairs:out};
}

export function validateCatalogPairs(input,visits,catalog){
    if(input.pairs===undefined)return {status:'pairs_ready'};
    if(!Array.isArray(input.pairs))return fail('INVALID_PAIR_LIST');
    const byId=new Map(visits.map(v=>[v.id,v]));
    for(const p of input.pairs){
        if(!p||!Array.isArray(p.optionIds)||p.optionIds.length!==2)return fail('INVALID_OR_DUPLICATE_PAIR',p?.id);
        const [a,b]=p.optionIds.map(id=>byId.get(id));
        if(!a||!b)return fail('UNKNOWN_PAIR_VISIT',p.id);
        if(p.kind==='ordered_sequence')continue; // Authored finishers may share a muscle, no savings.
        if(input.allowSupersets!==true)return fail('SUPERSETS_NOT_AUTHORIZED',p.id);
        const [x,y]=[a,b].map(v=>catalog.get(v.exerciseId));
        if(!x||!y||[a,b].some(v=>v.role!=='hypertrophy_isolation'||v.techniqueType!==undefined)||
            [x,y].some(e=>e.flags?.compound||e.flags?.barbell||e.flags?.bodyweight||!(e.stability>=5)))
            return fail('SUPERSET_INELIGIBLE_EXERCISE',p.id);
        if(Object.keys(x.muscles).some(m=>(x.muscles[m]?.credit??0)>=.5&&
            (y.muscles[m]?.credit??0)>=.5))return fail('SUPERSET_MUSCLE_INTERFERENCE',p.id);
    }
    return {status:'pairs_ready'};
}

// Advisory only: never discount the actual audited session or change
// prescriptions. A compatible pair still requires the athlete to have
// access to both stations and choose to perform the alternating sequence.
export function reviewSupersetOpportunities(weeks,catalog,{allowSupersets=false,transitionSeconds=20}={}){
    if(allowSupersets!==true||!Array.isArray(weeks)||!Array.isArray(catalog)||
        !int(transitionSeconds,5,120))return null;
    const defs=new Map(catalog.map(e=>[e.id,e]));
    const reviewed=weeks.map((week,i)=>{
        if(week.constructionLimits?.swapPolicy?.allowSupersets!==true||
            week.constructionLimits.swapPolicy.pairs?.length||week.audit?.status!=='pass')
            return {absoluteWeek:week.absoluteWeek??i+1,sessions:[]};
        const sessions=[];
        for(const session of week.sessions){
            const rows=session.exercises.filter(e=>e.prescription?.role==='hypertrophy_isolation'&&
                !e.prescription.advancedTechnique&&!e.prescription.techniqueContext&&
                !e.userOwned&&!e.protected&&e.prescription.owner!=='manual'&&
                !Object.values(e.prescription.ownership??{}).includes('user')&&
                !e.prescription.progressionSelection?.source?.includes('manual')&&
                !week.protectedSlotIds?.includes(e.slotId)&&int(e.sets,2,20));
            const candidates=[];
            for(let a=0;a<rows.length;a++)for(let b=a+1;b<rows.length;b++){
                const x=rows[a],y=rows[b];if(x.sets!==y.sets||x.exerciseId===y.exerciseId)continue;
                const visits=[x,y].map((e,j)=>({id:'candidate'+j,exerciseId:e.exerciseId,role:e.prescription.role}));
                const pair={id:'candidate',kind:'superset',optionIds:visits.map(v=>v.id),transitionSeconds};
                if(validateCatalogPairs({allowSupersets:true,pairs:[pair]},visits,defs).status!=='pairs_ready')continue;
                const schedule=compilePairSchedule({activeSeconds:x.activeSeconds,restSeconds:x.prescription.restSeconds},
                    {activeSeconds:y.activeSeconds,restSeconds:y.prescription.restSeconds},x.sets,transitionSeconds);
                if(!schedule||schedule.savedSeconds<=0)continue;
                candidates.push({slotIds:[x.slotId,y.slotId],exerciseIds:[x.exerciseId,y.exerciseId],
                    schedule});
            }
            candidates.sort((a,b)=>b.schedule.savedSeconds-a.schedule.savedSeconds||
                a.slotIds.join(':').localeCompare(b.slotIds.join(':')));
            const used=new Set(),pairs=[];
            for(const pair of candidates){
                if(pair.slotIds.some(id=>used.has(id)))continue;
                pair.slotIds.forEach(id=>used.add(id));pairs.push(pair);
            }
            if(pairs.length)sessions.push({dayId:session.dayId,
                potentialSavedSeconds:pairs.reduce((n,p)=>n+p.schedule.savedSeconds,0),pairs});
        }
        return {absoluteWeek:week.absoluteWeek??i+1,sessions};
    });
    return {kind:'optional_noninterfering_pair_advisory_v1',appliedToPrescription:false,
        auditedTimeCreditSeconds:0,transitionSeconds,weeks:reviewed};
}

// An approved dose change may change a superset's number of rounds, not
// its membership, order, transition, active time or prescribed rest.
// Both schedules must be independently reproducible from their own rows.
export function samePairIntentAfterDoseChange(before,after,{allowPhaseTimingChange=false}={}){
    const a=before?.executionGroups??[],b=after?.executionGroups??[];
    if(a.length!==b.length||before?.dayId!==after?.dayId)return false;
    const eq=(x,y)=>JSON.stringify(x)===JSON.stringify(y);
    for(const [i,g] of a.entries()){
        const next=b[i];
        if(!next||g.id!==next.id||g.kind!==next.kind||g.dayId!==next.dayId||
            !eq(g.optionIds,next.optionIds))return false;
        if(g.kind==='ordered_sequence'){
            if(!eq(g,next)||g.schedule!==null||g.optionIds.some(id=>{
                const x=before.exercises.find(e=>e.slotId===id),y=after.exercises.find(e=>e.slotId===id);
                return !x||!y||x.exerciseId!==y.exerciseId;
            }))return false;
            continue;
        }
        if(g.kind!=='superset'||!g.schedule||!next.schedule||
            g.schedule.transitionSeconds!==next.schedule.transitionSeconds)return false;
        const source=g.optionIds.map(id=>before.exercises.find(e=>e.slotId===id));
        const target=g.optionIds.map(id=>after.exercises.find(e=>e.slotId===id));
        if(source.some((e,j)=>!e||!target[j]||e.exerciseId!==target[j].exerciseId||
            !allowPhaseTimingChange&&(e.activeSeconds!==target[j].activeSeconds||e.prescription.restSeconds!==target[j].prescription.restSeconds)))return false;
        for(const [rows,group] of [[source,g],[target,next]]){
            const [x,y]=rows;
            if(x.sets!==y.sets)return false;
            const expected=compilePairSchedule({activeSeconds:x.activeSeconds,restSeconds:x.prescription.restSeconds},
                {activeSeconds:y.activeSeconds,restSeconds:y.prescription.restSeconds},x.sets,group.schedule.transitionSeconds);
            if(!expected||expected.savedSeconds<=0||!eq(expected,group.schedule))return false;
        }
    }
    return true;
}

/* An approval-bound phase transition reserves exact pair membership before
 * allocation. Use the destination prescription policy, not stale source
 * phase parameters. No pair-specific dose reduction is authorized here.
 */
export function reserveRenewalPairs(policy,source,catalog,{reviewedPersonalPeakTaper=false}={}){
    const sourceGroups=source?.sessions?.flatMap(s=>(s.executionGroups??[]).map(g=>({s,g})));
    if(!sourceGroups)return fail('PAIR_RENEWAL_SOURCE_REQUIRED');
    if(!sourceGroups.length)return {status:'pair_renewal_ready',policy};
    if(source.audit?.status!=='pass'||!Array.isArray(policy.visits)||policy.pairs?.length)
        return fail('PAIR_RENEWAL_SOURCE_OR_DESTINATION_CONFLICT');
    if(reviewedPersonalPeakTaper&&(source.phase!=='strength_accumulation'||source.status!=='completed'||source.reviewedPairEdit!==true))
        return fail('PERSONAL_PAIR_PEAK_SOURCE_REQUIRED');
    const visits=structuredClone(policy.visits),defs=new Map(catalog.map(e=>[e.id,e])),pairs=[];
    const used=new Set();
    for(const {s,g} of sourceGroups){
        if(!['ordered_sequence','superset'].includes(g.kind)||g.optionIds.length!==2)
            return fail('PAIR_RENEWAL_SOURCE_INVALID',g.id);
        const rows=g.optionIds.map(id=>s.exercises.find(e=>e.slotId===id));
        if(rows.some(e=>!e||e.prescription.advancedTechnique||e.prescription.percentageProtocol||
            e.prescription.legacyPercentageReference||e.prescription.legacyAdvancedProgression))
            return fail('PAIR_RENEWAL_PROTOCOL_REVIEW_REQUIRED',g.id);
        const selected=[];
        for(const e of rows){
            const matching=visits.filter(v=>v.dayId===s.dayId&&v.exerciseId===e.exerciseId);
            if(matching.length!==1||used.has(matching[0])||matching[0].techniqueType!==undefined||
                visits.some(v=>v!==matching[0]&&v.id===e.slotId))
                return fail('PAIR_RENEWAL_MEMBER_UNAVAILABLE',{groupId:g.id,dayId:s.dayId,exerciseId:e.exerciseId});
            const v=matching[0];used.add(v);selected.push(v);
        }
        // Strength anchors already have an explicitly selected destination
        // dose. Ordinary accessories retain the actual source count; do not
        // clamp it down to manufacture a feasible phase.
        if(reviewedPersonalPeakTaper&&rows.some((e,i)=>e.prescription.role!=='hypertrophy_isolation'||
            selected[i].role!=='hypertrophy_isolation'||e.sets<2))
            return fail('PERSONAL_PAIR_PEAK_ORDINARY_ISOLATION_REQUIRED',g.id);
        const counts=rows.map((e,i)=>reviewedPersonalPeakTaper?Math.max(2,Math.ceil(e.sets*.67)):
            selected[i].role.endsWith('_strength')?selected[i].requiredSets:e.sets);
        if(counts.some((n,i)=>!int(n,1,20)||n<selected[i].requiredSets||
            n>selected[i].maximumSets||n<selected[i].minimumVisitSets))
            return fail('PAIR_RENEWAL_DESTINATION_DOSE_REVIEW_REQUIRED',{groupId:g.id,counts,
                bounds:selected.map(v=>[Math.max(v.requiredSets,v.minimumVisitSets),v.maximumSets])});
        if(g.kind==='superset'&&(policy.allowSupersets!==true||counts[0]!==counts[1]))
            return fail('PAIR_RENEWAL_JOINT_DOSE_REVIEW_REQUIRED',g.id);
        for(const [i,v] of selected.entries()){
            v.id=rows[i].slotId;v.requiredSets=v.minimumVisitSets=v.maximumSets=counts[i];v.balanceProtected=true;
        }
        if(g.kind==='ordered_sequence'&&selected[0].exclusiveGroup&&selected[0].exclusiveGroup===selected[1].exclusiveGroup){
            const family=selected[0].exclusiveGroup;
            if(visits.some(v=>!selected.includes(v)&&v.dayId===s.dayId&&v.exclusiveGroup===family&&(v.requiredSets>0||used.has(v))))
                return fail('PAIR_RENEWAL_REQUIRED_FAMILY_CONFLICT',g.id);
            for(let i=visits.length-1;i>=0;i--)if(!selected.includes(visits[i])&&visits[i].dayId===s.dayId&&visits[i].exclusiveGroup===family)visits.splice(i,1);
            delete selected[1].exclusiveGroup;
        }
        pairs.push({id:g.id,kind:g.kind,optionIds:[...g.optionIds],...(g.kind==='superset'?{transitionSeconds:g.schedule?.transitionSeconds}:{})});
    }
    const compatible=validateCatalogPairs({...policy,pairs},visits,defs);
    if(compatible.status!=='pairs_ready')return compatible;
    const checked=normalizePairs(pairs,visits.map(v=>({...v,barbell:defs.get(v.exerciseId)?.flags?.barbell})));
    if(checked.status!=='pairs_ready')return checked;
    return {status:'pair_renewal_ready',policy:{...policy,visits,pairs}};
}
