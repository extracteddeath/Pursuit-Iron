// Programs built on a training max (Main-Lift Waves, Tiered Wave, Volume /
// Recovery / Intensity and the like) can't issue a workout before each of
// today's main lifts has its max. The web asks for it while a workout is
// prepared. A host whose lifter just trains (Android) gives the first set done
// of each lift instead, and the max comes from that set: the lifter's own work,
// never a guess. A later block takes the smallest step up, which the engine
// gives only when the last block earned it (else it holds or eases the max).
const LB_PER_KG=2.20462262185;
const KEYS=['gymId','equipmentInstanceId','attachmentId'];
const NEEDS_MAX=/^(PERCENTAGE_LOAD_REVIEW_REQUIRED|REGISTERED_TRAINING_MAX_REQUIRED|(TEXAS|SUPPLEMENTAL)_SHARED_BASIS_REQUIRED)$/;
export const needsMethodMax=start=>NEEDS_MAX.test(start?.reason??'');

/** The max a method takes from one honest set: {load, reps, rir}. Null when the set can't show it. */
export function maxFromSet(kind,{load,reps,rir}={}){
    if(!(load>0)||!Number.isSafeInteger(reps)||reps<1)return null;
    // Past twelve reps to failure an estimate says little: such a set counts as twelve.
    const toFailure=Math.min(12,reps+(Number.isSafeInteger(rir)&&rir>0?rir:0)),single=toFailure===1?load:load*(1+toFailure/30);
    // A working weight is what goes for five reps with one left.
    const max=kind==='one_rep_max'?single:kind==='working_weight'?single/1.2:single*0.9;
    return Math.floor(max*2)/2||null;
}
const inUnit=(set,unit)=>set&&(set.unit??'lb')!==(unit??'lb')?{...set,load:unit==='kg'?set.load/LB_PER_KG:set.load*LB_PER_KG}:set;
const smallestStep=scope=>{
    const unit=scope.previousBasis?.unit??'lb',cap=(scope.previousBasis?.load??0)*(scope.mode==='protocol_advance'?0.025:0.05);
    return Math.min(unit==='kg'?2.5:5,Math.floor(cap*2)/2||1);
};
// The heaviest recent set of a lift that today's workout left out: a lifter who
// trained it before a program still has a number to go by.
async function lastSet(session,s,scope){
    const h=await session.readHistory({workspaceRevision:s.workspaceRevision,limit:50});
    const sets=(h?.workouts??[]).flatMap(w=>w.rows??[]).filter(r=>r.kind==='working'&&r.status==='performed'&&r.identity?.exerciseId===scope.exerciseId&&
        r.actual?.load>0&&r.actual.reps<=12&&!r.actual.pain);
    const best=sets.sort((a,b)=>b.actual.load*(1+b.actual.reps/30)-a.actual.load*(1+a.actual.reps/30))[0]?.actual;
    return best?{load:best.load,reps:best.reps,rir:best.rir??0,unit:best.unit}:undefined;
}
/**
 * Sets every max today's workout still needs. first: slotId → its first set, in
 * unit (pounds unless it says kg). Returns null when all are set, else {reason,
 * slotId} for the first that isn't: STARTING_LOAD_REQUIRED when a lift has no set.
 */
export async function setMethodMaxes(session,first){
    const tried=new Set();let problem=null;
    for(let guard=0;guard<24;guard++){
        const s=await session.read(),today=new Set((s?.view?.nextSession?.session?.exercises??[]).filter(e=>e.prescription?.percentageProtocol).map(e=>e.slotId));
        const o=today.size?await session.readInitialPercentageOptions({workspaceRevision:s.workspaceRevision}):null;
        if(o?.status!=='initial_percentage_options_ready')return problem??(today.size?{reason:o?.reason??'MAX_OPTIONS_UNAVAILABLE',slotId:null}:null);
        const of=(list,mode)=>(list??[]).map(x=>({...x,mode,slots:x.members?.map(m=>m.slotId)??[x.slotId]}));
        const scope=[...of(o.scopes,'initialize'),...of(o.sharedInitialScopes,'shared_initialize'),...of(o.advanceScopes,'advance'),...of(o.sharedAdvanceScopes,'shared_advance'),
            ...of(o.protocolAdvanceScopes,'protocol_advance'),...of(o.protocolResetScopes,'protocol_reset')]
            .find(x=>x.slots.some(id=>today.has(id))&&!tried.has(x.mode+x.id));
        if(!scope)return problem;
        tried.add(scope.mode+scope.id);
        const slotId=scope.slots.find(id=>today.has(id)),b=scope.bindings?.find(x=>!x.requiresStockConfirmation);
        const set=scope.slots.map(id=>first?.[id]).find(Boolean)??await lastSet(session,s,scope),initial=/initialize$/.test(scope.mode);
        const load=initial?maxFromSet(scope.basisKind,inUnit(set,b?.unit)):scope.mode==='protocol_reset'?Math.floor((scope.previousBasis?.load??0)*0.85/5)*5:smallestStep(scope);
        if(initial&&!set){problem??={reason:'STARTING_LOAD_REQUIRED',slotId};continue;}
        if(!b||!load){problem??={reason:'EXACT_PERCENTAGE_STOCK_REQUIRED',slotId};continue;}
        const ask=extra=>session.reviewInitialPercentageBasis({workspaceRevision:s.workspaceRevision,scopeId:scope.id,
            ...Object.fromEntries(KEYS.map(k=>[k,b[k]])),load,...(scope.mode==='initialize'?{}:{mode:scope.mode}),...extra});
        let r=await ask({});
        // The misses that move a lift to its next stage rebuild its next block there.
        if(r?.detail?.reason==='GZCLP_NEXT_STAGE_CONSTRUCTION_REQUIRED')r=await ask({reconstructEarnedStage:true});
        const a=r?.status==='operation_review'?await session.acceptPlanSettings({accepted:true,fingerprint:r.approvalFingerprint}):r;
        if(a?.status!=='transaction_committed'){problem??={reason:a?.reason??a?.status??'REFUSED',slotId,why:a?.detail?.detail?.reason??a?.detail?.reason};continue;}
    }
    return problem;
}
