import {reviewTechniqueLoads} from './technique-policy.mjs';
import {resolveLoadInventory,loadHundredths} from './load-inventory.mjs';

const int=(n,a,b)=>Number.isSafeInteger(n)&&n>=a&&n<=b;
const expected={
    myo_reps:Array.from({length:3},(_,i)=>({stage:i+1,reps:[3,5],restBeforeSeconds:20,activeSeconds:20,loadPermille:1000,rangeOfMotion:'full'})),
    drop_set:[800,600].map((loadPermille,i)=>({stage:i+1,reps:[6,10],restBeforeSeconds:10,activeSeconds:35,loadPermille,rangeOfMotion:'full'})),
    lengthened_partials:[{stage:1,reps:[4,6],restBeforeSeconds:0,activeSeconds:25,loadPermille:1000,rangeOfMotion:'lengthened_partial'}]
};
export function validTechniqueProtocol(p){
    const stages=expected[p?.type];
    if(!p||!stages||p.policyVersion!=='explicit-extension-v1'||p.appliesTo!=='last_working_set'||
        p.additionalWorkingSets!==0||p.extraDoseCredit!==0||!Array.isArray(p.stages)||
        p.stages.length!==stages.length||p.stopOnTechniqueBreakdown!==true||
        p.extraFatigueSetUnits!==stages.length||p.extraSeconds!==stages.reduce((n,s)=>n+s.restBeforeSeconds+s.activeSeconds,0))return false;
    if(!stages.every((s,i)=>Object.entries(s).every(([k,v])=>
        k==='reps'?Array.isArray(p.stages[i]?.reps)&&p.stages[i].reps.length===2&&
            v.every((n,j)=>n===p.stages[i].reps[j]):p.stages[i]?.[k]===v)))return false;
    return true;
}
export function validateIssuedTechnique(config,unit){
    if(config===undefined)return true;
    if(!validTechniqueProtocol(config?.protocol))return false;
    const inventory=resolveLoadInventory(config.inventory);
    return inventory.status==='inventory_ready'&&inventory.unit===unit;
}
export function techniqueFor(state,slotId){
    return state.issuance.exercises.find(e=>e.identity.slotId===slotId)?.technique;
}
export function extensionRows(state,base){
    const config=techniqueFor(state,base.identity.slotId);
    if(!config)return {reason:'NOT_PLANNED',rows:[]};
    const work=state.rows.filter(r=>r.kind==='working'&&r.identity.slotId===base.identity.slotId);
    if(base.kind!=='working'||base.position!==work.length)return {reason:'NOT_FINAL_SET',rows:[]};
    // A successful last set cannot erase an earlier adverse working set.
    // Extensions are optional, so keep the ordinary rest and skip the
    // entire protocol when any base exposure is unsuitable.
    const checkedWork=state.issuance.amplifierTriggerPolicy==='all-working-sets-v2'?work:[base];
    if(work.some(r=>r.status!=='performed')||checkedWork.some(r=>r.actual?.pain===true||
        r.actual?.interrupted===true||r.actual?.nonComparable===true||
        r.actual?.techniqueBreakdown===true))
        return {reason:'BASE_EXPOSURE_NOT_ELIGIBLE',rows:[]};
    const checked=reviewTechniqueLoads({technique:config.protocol,inventory:config.inventory,
        slotId:base.identity.slotId,workingSets:work.length,
        baseSet:{...base.actual,position:base.position,slotId:base.identity.slotId,
            kind:'working',status:base.status,verified:true,
            receiptId:JSON.stringify([state.workoutId,base.id,base.completedAt])}});
    if(checked.status!=='technique_review')return {reason:checked.reason,rows:[]};
    const rows=checked.proposal.rows.map((s,i,all)=>{
        const target={kind:'extension',load:s.load,reps:s.reps[0],repRange:[...s.reps],
            rir:0,unit:s.unit,owner:'prescription',rangeOfMotion:s.rangeOfMotion,
            restSeconds:all[i+1]?.restBeforeSeconds??base.target.restSeconds};
        return {id:JSON.stringify([base.identity.slotId,'extension',s.stage]),
            identity:structuredClone(base.identity),kind:'extension',position:null,stage:s.stage,
            baseRowId:base.id,baseReceiptId:s.baseReceiptId,techniqueType:config.protocol.type,
            restBeforeSeconds:s.restBeforeSeconds,issuedTarget:structuredClone(target),
            target,status:'pending',actual:null,completedAt:null};
    });
    return {reason:'EXTENSIONS_READY',rows};
}
export function extensionCanComplete(state,row,actual){
    const base=state.rows.find(r=>r.id===row.baseRowId);
    if(!base||base.status!=='performed')return false;
    const previous=state.rows.filter(r=>r.baseRowId===row.baseRowId&&r.stage<row.stage);
    if(previous.some(r=>r.status!=='performed'||r.actual?.techniqueBreakdown===true||
        r.actual?.pain===true||r.actual?.interrupted===true||r.actual?.nonComparable===true||
        r.actual?.reps<r.issuedTarget.repRange[0]))return false;
    // An actual deviation may be recorded only via a future explicit
    // custom extension path. This protocol requires its exact issued load.
    return loadHundredths(actual.load)===loadHundredths(row.issuedTarget.load);
}
export function mustStopExtension(row){
    const a=row.actual;
    return a?.techniqueBreakdown===true||a?.pain===true||a?.interrupted===true||
        a?.nonComparable===true||a?.reps<row.issuedTarget.repRange[0];
}
