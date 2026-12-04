import {nextLoadAbove,loadHundredths} from './load-inventory.mjs';

// Nominal rep ranges stay intact. This versioned, accessory-only policy
// provides temporary bridge targets, bounded by the exercise's practical
// rep range. No change to the underlying phase or exercise prescription.
const phases=new Set(['foundation','hypertrophy_accumulation','mixed_accumulation',
    'strength_accumulation','intensification','maintenance']);
const methods=new Set(['double','dynamic','linear','ladder']);
const int=(n,a,b)=>Number.isSafeInteger(n)&&n>=a&&n<=b;
export function compileRepFlex(ex,role,phase,reps){
    if(!phases.has(phase)||!['hypertrophy_compound','hypertrophy_isolation'].includes(role)||
        ex?.flags?.bodyweight||ex?.flags?.barbell||!Array.isArray(ex?.practicalReps)||
        !Array.isArray(reps)||reps[0]<6||reps[1]>20)return undefined;
    const min=Math.max(5,ex.practicalReps[0],reps[0]-2);
    const max=Math.min(23,ex.practicalReps[1],reps[1]+3);
    if(min===reps[0]&&max===reps[1])return undefined;
    return {policyVersion:'coarse-load-bridge-v1',min,max};
}
export function validRepFlex(p){
    const f=p?.repFlex;
    return f===undefined||!!(f&&Array.isArray(p.reps)&&p.reps.length===2&&
        int(p.reps[0],6,20)&&int(p.reps[1],p.reps[0],20)&&
        f.policyVersion==='coarse-load-bridge-v1'&&
        int(f.min,Math.max(5,p.reps[0]-2),p.reps[0])&&
        int(f.max,p.reps[1],Math.min(23,p.reps[1]+3)));
}
export function flexiblePrescription(p){
    return p?.repFlex&&validRepFlex(p)&&methods.has(p.method)&&
        (!p.phase||phases.has(p.phase))&&p.rir>=1;
}
export function bridgeLoad({p,loads,baseline,observed,blockedReason}){
    if(!flexiblePrescription(p)||!['AVAILABLE_INCREMENT_TOO_LARGE','INCREMENT_EXCEEDS_OBSERVED_CAPACITY'].includes(blockedReason)||
        !observed.length||observed.some(r=>!Number.isInteger(r.rir)||r.rir<p.rir||
            !Number.isInteger(r.reps)||r.reps<p.reps[1]||r.reps+r.rir>30||
            loadHundredths(r.load)!==baseline))return null;
    const next=nextLoadAbove(loads,baseline);
    // Up to 20% only with measured capacity; beyond that an equipment
    // review is preferable to chasing ever more reps.
    if(!next||baseline<=0||next*100>baseline*120)return null;
    const weakest=Math.min(...observed.map(r=>r.reps));
    const capacity=Math.min(...observed.map(r=>baseline*(30+r.reps+r.rir)));
    const atNext=Math.floor(capacity/next)-30-p.rir;
    const make=(load,reps,kind)=>({load,reps,kind,nominalReps:[...p.reps],
        min:p.repFlex.min,max:p.repFlex.max,policyVersion:p.repFlex.policyVersion});
    if(atNext>=p.reps[0])return make(next,p.reps[0],'capacity_supported_increment');
    if(weakest<p.repFlex.max){
        // A one-rep objective for the next exposure, never permission to
        // exceed prescribed effort. Don't chase an unreachable stock jump.
        const bestPossible=baseline*(30+p.repFlex.max+p.rir);
        if(Math.floor(bestPossible/next)-30-p.rir>=p.repFlex.min)
            return make(baseline,weakest+1,'build_above_range');
    }
    if(atNext>=p.repFlex.min&&atNext<p.reps[0])
        return make(next,atNext,'enter_below_range');
    return null;
}
export function validIssuedBridge(bridge,p,load,reps){
    if(!flexiblePrescription(p)||!bridge||bridge.policyVersion!==p.repFlex.policyVersion||
        bridge.min!==p.repFlex.min||bridge.max!==p.repFlex.max||
        !Array.isArray(bridge.nominalReps)||bridge.nominalReps[0]!==p.reps[0]||
        bridge.nominalReps[1]!==p.reps[1]||bridge.load!==loadHundredths(load)||bridge.reps!==reps)
        return false;
    return bridge.kind==='build_above_range'?int(reps,p.reps[1]+1,p.repFlex.max):
        ['enter_below_range','rebuild_into_range'].includes(bridge.kind)?
            int(reps,p.repFlex.min,p.reps[0]-1):
        bridge.kind==='capacity_supported_increment'&&reps===p.reps[0];
}
export function acceptedBelowRange(row,p){
    const b=row?.issuedBridge;
    return !!(b&&['enter_below_range','rebuild_into_range'].includes(b.kind)&&
        validIssuedBridge(b,p,row.load,b.reps)&&row.reps>=b.reps&&row.reps<p.reps[0]&&
        Number.isInteger(row.rir)&&row.rir>=p.rir);
}
export function rebuildBridge(row,p){
    if(!acceptedBelowRange(row,p))return null;
    const reps=Math.min(p.reps[0],row.reps+1);
    return reps===p.reps[0]?{reps,bridge:null}:{reps,bridge:{...row.issuedBridge,reps,kind:'rebuild_into_range'}};
}
