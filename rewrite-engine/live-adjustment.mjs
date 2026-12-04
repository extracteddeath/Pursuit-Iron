import {resolveLoadInventory,loadHundredths,loadAtOrBelow} from './load-inventory.mjs';

const int=(n,a,b)=>Number.isSafeInteger(n)&&n>=a&&n<=b;
const roles=new Set(['hypertrophy_compound','hypertrophy_isolation']);
const methods=new Set(['double','dynamic','ladder']);
const hold=reason=>({status:'live_hold',reason,advice:null});
const allowedRow=r=>r?.kind==='working'&&r.target?.owner==='prescription'&&!r.target?.repBridge&&!r.issuedTarget?.repBridge&&
    r.issuedTarget?.owner==='prescription'&&r.target?.amrap!==true&&
    r.target?.failure!==true&&r.target?.percentage!==true&&
    r.target?.authored!==true&&r.target?.advancedTechnique===undefined;
export function validateLivePolicy(p,unit){
    if(p===undefined)return true;
    if(!p||typeof p.enabled!=='boolean'||!roles.has(p.role)||!methods.has(p.method)||
        !Array.isArray(p.reps)||p.reps.length!==2||!int(p.reps[0],1,100)||
        !int(p.reps[1],p.reps[0],100)||!int(p.rir,0,10))return false;
    const inventory=resolveLoadInventory(p.inventory);
    return inventory.status==='inventory_ready'&&inventory.unit===unit;
}

// Advice is a pure projection of current session evidence, not stored
// state. No automatic mutation, no increases, no borrowed set history.
// A user may accept one exact recommendation through the revisioned
// reducer; accepted targets are explicit manual decisions.
export function reviewLiveAdjustment(state,slotId){
    if(state?.status!=='active'||!Array.isArray(state.rows))return hold('ACTIVE_SESSION_REQUIRED');
    const ex=state.issuance?.exercises?.find(e=>e.identity.slotId===slotId);
    const policy=ex?.livePolicy;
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
    const comparable=r=>allowedRow(r)&&r.status==='performed'&&r.actual&&
        r.actual.unit===pending.target.unit&&loadHundredths(r.actual.load)===base&&
        loadHundredths(r.target.load)===base&&int(r.actual.reps,1,100)&&int(r.actual.rir,0,10)&&
        r.actual.interrupted!==true&&r.actual.nonComparable!==true&&r.actual.pain!==true&&
        r.actual.techniqueBreakdown!==true;
    if(base===null||base<=0||!comparable(source))return hold('COMPARABLE_SAME_LOAD_OBSERVATION_REQUIRED');
    const previous=work.find(r=>r.position===pending.position-2);
    const miss=r=>r.actual.reps<policy.reps[0]&&r.actual.rir<=policy.rir;
    const inventory=resolveLoadInventory(policy.inventory);
    if(!inventory.loads.includes(base))return hold('CURRENT_LOAD_UNAVAILABLE');
    let action=null,load=pending.target.load,reps=pending.target.reps,sources=[source];
    if(comparable(previous)&&miss(previous)&&miss(source)){
        const lower=loadAtOrBelow(inventory.loads,base-1);
        if(lower!==null&&lower>0&&lower*100>=base*90){
            action='suggest_load_reduction';
            load=lower/100;reps=policy.reps[0];sources=[previous,source];
        }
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
