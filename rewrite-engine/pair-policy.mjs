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
        if(!a||!b||a.dayId!==b.dayId||a.requiredSets<2||b.requiredSets<2||
            a.requiredSets!==a.maximumSets||b.requiredSets!==b.maximumSets||
            (a.extensionSeconds??0)>0||(b.extensionSeconds??0)>0)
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
