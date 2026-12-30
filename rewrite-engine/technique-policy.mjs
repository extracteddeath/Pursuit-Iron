import {resolveLoadInventory,loadHundredths,loadAtOrBelow} from './load-inventory.mjs';

const LENGTHENED=new Set(['cable_fly','preacher_curl','inc-curl','overhead_cable_triceps','oh-cable-ext',
    'seated_leg_curl','calf_raise','seated-calf','rear-fly','lying-db-ext','cable_lateral_raise']);
export const supportsLengthenedPartials=exercise=>!!exercise?.flags&&!exercise.flags.barbell&&!exercise.flags.bodyweight&&LENGTHENED.has(exercise.id)&&Number(exercise.stability)>=5;
const PHASES=new Set(['hypertrophy_accumulation','mixed_accumulation']);
const int=(n,a,b)=>Number.isSafeInteger(n)&&n>=a&&n<=b;
const refuse=(reason,detail=null)=>({status:'technique_unresolved',reason,detail,proposal:null});
// Explicit opt-in only, conservative first policy. Extensions are not
// additional straight working sets, nor an excuse to remove straight sets.
// Fatigue charges are conservative catalog-point accounting assumptions,
// not physiological estimates of equivalent hypertrophy.
export function compileTechnique(exercise,role,phase,experience,type){
    if(!exercise||!exercise.flags||!['intermediate','advanced'].includes(experience)||
        !PHASES.has(phase)||!['hypertrophy_compound','hypertrophy_isolation'].includes(role)||
        exercise.flags.barbell||exercise.flags.bodyweight)
        return refuse('TECHNIQUE_INELIGIBLE_CONTEXT');
    const stable=Number(exercise.stability);
    let stages;
    if(type==='myo_reps'&&role==='hypertrophy_isolation'&&!exercise.flags.compound&&stable>=5)
        stages=Array.from({length:3},(_,i)=>({stage:i+1,reps:[3,5],restBeforeSeconds:20,
            activeSeconds:20,loadPermille:1000,rangeOfMotion:'full'}));
    else if(type==='drop_set'&&stable>=(exercise.flags.compound?6:5))
        stages=[800,600].map((loadPermille,i)=>({stage:i+1,reps:[6,10],restBeforeSeconds:10,
            activeSeconds:35,loadPermille,rangeOfMotion:'full'}));
    // Rest-pause: the final working set is the activation set, then two short
    // clusters at the same load after ~15 s each (Android "RP" set type).
    else if(type==='rest_pause'&&stable>=5)
        stages=Array.from({length:2},(_,i)=>({stage:i+1,reps:[2,4],restBeforeSeconds:15,
            activeSeconds:15,loadPermille:1000,rangeOfMotion:'full'}));
    else if(type==='lengthened_partials'&&supportsLengthenedPartials(exercise))
        stages=[{stage:1,reps:[4,6],restBeforeSeconds:0,activeSeconds:25,
            loadPermille:1000,rangeOfMotion:'lengthened_partial'}];
    else return refuse('TECHNIQUE_INELIGIBLE_EXERCISE',type);
    return {status:'technique_compiled',proposal:{type,appliesTo:'last_working_set',
        stages,extraSeconds:stages.reduce((n,s)=>n+s.restBeforeSeconds+s.activeSeconds,0),
        additionalWorkingSets:0,extraDoseCredit:0,extraFatigueSetUnits:stages.length,
        stopOnTechniqueBreakdown:true,policyVersion:'explicit-extension-v1'}};
}

// Review the actual final working set, never the first/top set, a
// suggested load, or an already logged extension. No fabricated weights.
export function reviewTechniqueLoads(input){
    const p=input?.technique,base=input?.baseSet;
    if(!p||p.policyVersion!=='explicit-extension-v1'||p.appliesTo!=='last_working_set'||
        !Array.isArray(p.stages)||!int(p.stages.length,1,3)||
        !base||base.status!=='performed'||base.verified!==true||
        !int(input.workingSets,1,20)||base.position!==input.workingSets||
        base.kind!=='working'||base.slotId!==input.slotId||
        typeof input.slotId!=='string'||!input.slotId||typeof base.receiptId!=='string'||!base.receiptId||
        !int(base.reps,1,100)||!int(base.rir,0,2))
        return refuse('VERIFIED_FINAL_WORKING_SET_REQUIRED');
    const inventory=resolveLoadInventory(input.inventory);
    if(inventory.status!=='inventory_ready')return refuse(inventory.reason);
    const load=loadHundredths(base.load);
    if(base.unit!==inventory.unit||load===null||load===0||!inventory.loads.includes(load))
        return refuse('FINAL_WORKING_LOAD_UNAVAILABLE');
    const rows=[];let previous=load;
    for(const [i,s] of p.stages.entries()){
        if(!s||s.stage!==i+1||!int(s.loadPermille,1,1000)||
            !Array.isArray(s.reps)||s.reps.length!==2||!int(s.reps[0],1,100)||
            !int(s.reps[1],s.reps[0],100)||!int(s.restBeforeSeconds,0,90)||
            !int(s.activeSeconds,1,120)||!['full','lengthened_partial'].includes(s.rangeOfMotion))
            return refuse('INVALID_EXTENSION_STAGE');
        const ceiling=Math.floor(load*s.loadPermille/1000);
        const next=loadAtOrBelow(inventory.loads,ceiling);
        if(next===null||next===0||(p.type==='drop_set'&&next>=previous))
            return refuse('EXTENSION_LOAD_UNAVAILABLE',{stage:s.stage});
        rows.push({...structuredClone(s),load:next/100,unit:inventory.unit,
            baseReceiptId:base.receiptId,basePosition:base.position,kind:'extension'});
        previous=next;
    }
    return {status:'technique_review',proposal:{type:p.type,rows,
        additionalWorkingSets:0,mayAutoApply:false},baseReceiptId:base.receiptId};
}
