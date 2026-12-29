import {flexibleCurlGoal} from './curl-bias.mjs';
// Prospective review, not a migration. Historical ledgers and load history stay intact.
import {EXERCISE_MAP} from '../modules/next-engine/exercise-db.js';
import {regionalCredit} from './catalog-contract.mjs';
import {movementProfile} from './substitution-purpose.mjs';
import {compileTechnique} from './technique-policy.mjs';

const aliases=new Map(Object.entries({
    deadlift:'conventional_deadlift','db-rdl':'db_rdl','pinwheel-curl':'cross-hammer',
    'rev-grip-curl':'reverse-curl','incline-shrug':'db-incline-shrug','rear-fly':'db_rear_delt_raise',
    ohp:'barbell_ohp','smith-incline':'incline_smith','ad-press-smith':'ad-press-barbell',
    'glute-bridge':'bodyweight-floor-glute-bridge'
}));
const diverted=new Map([
    ['tibialis-raise','tibialis_anterior'],['banded-tib-raise','tibialis_anterior'],
    ['cable-serratus','serratus_anterior'],['serratus-pushup','serratus_anterior']
]);
function source(ex){
    const ledger=Object.fromEntries(Object.entries(ex.muscles).map(([k,v])=>[k,v.credit]));
    if(ledger.back)for(const k of ['lats','upper_back']){
        const amount=Math.min(ledger.back,regionalCredit(ex,k));
        if(amount)ledger[k]=amount;
    }
    return ledger;
}
export function reviewExerciseCredit(exerciseId){
    const ex=EXERCISE_MAP.get(exerciseId);
    if(!ex)return null;
    const original=source(ex),basis=aliases.get(exerciseId)??exerciseId;
    let proposed=source(EXERCISE_MAP.get(basis));
    const reasons=[];
    if(exerciseId!==basis)reasons.push('MATCHED_CREDIT_BASIS');
    if(diverted.has(exerciseId)){
        proposed={[diverted.get(exerciseId)]:1};
        reasons.push('SEPARATE_FUNCTION');
    }
    if(exerciseId==='jefferson-curl'){
        proposed={};
        reasons.push('MANUAL_TARGET_REVIEW');
    }
    // A conservative programming convention, not a measured hypertrophy ratio.
    if(ex.movementFamily==='horizontal_press'&&proposed.chest===1&&!ex.id.includes('dip')){
        if(proposed.triceps!==.25)reasons.push('PRESS_HELPER');
        proposed.triceps=.25;
    }
    if(exerciseId==='incline-hammer'){
        proposed.forearms=.25;
        reasons.push('NEUTRAL_GRIP_HELPER');
    }
    const profile=movementProfile(exerciseId);
    const unverified=Object.entries(ex.fatigue).every(([k,v])=>k==='systemic'||v===0);
    const pairCandidate=!unverified&&profile.dose==='reps'&&!ex.flags.compound&&!ex.flags.barbell&&
        !ex.flags.bodyweight&&ex.stability>=5&&Object.keys(proposed).length>0&&!diverted.has(exerciseId);
    const extensions=[];
    if(exerciseId!=='assisted-chinup'&&!unverified&&profile.dose==='reps'&&Object.keys(proposed).length&&!diverted.has(exerciseId)){
        for(const type of ['myo_reps','drop_set','lengthened_partials','rest_pause'])
            if(compileTechnique(ex,ex.flags.compound?'hypertrophy_compound':'hypertrophy_isolation',
                'hypertrophy_accumulation','advanced',type).status==='technique_compiled')extensions.push(type);
    }
    return {exerciseId,basis,original,proposed,reasons,action:profile.action,position:profile.position,
        verifyLocalFatigue:unverified,pairCandidate,dose:profile.dose,practicalReps:profile.reps,
        preferredReps:profile.reps?structuredClone(ex.preferredReps):null,extensions};
}
const empty=()=>({originalDirect:0,originalSecondary:0,direct:0,secondary:0});
const fail=reason=>({status:'credit_review_unavailable',reason,weeks:[]});
export function reviewPlanCredits(plan){
    if(!Array.isArray(plan?.weeks)||!plan.weeks.length)return fail('PLAN_REQUIRED');
    const weeks=[],cache=new Map();
    for(const w of plan.weeks){
        if(!Array.isArray(w?.sessions))return fail('INVALID_WEEK');
        const actions=new Map(),preferences=new Map();
        const totals=new Map(),lifts=[],unknown=[],slots=new Set(),floors=new Map();
        const get=k=>{if(!totals.has(k))totals.set(k,empty());return totals.get(k);};
        const ledgers=w.audit?.ledgers;
        if(ledgers!=null&&!Array.isArray(ledgers))return fail('INVALID_LEDGER');
        for(const t of ledgers??[]){
            if(typeof t?.id!=='string')return fail('INVALID_LEDGER');
            if(!t.id.startsWith('direct.'))continue;
            const key=t.id.slice(7);
            if(!key||floors.has(key)||!Number.isSafeInteger(t.min)||t.min<0)return fail('INVALID_DIRECT_FLOOR');
            floors.set(key,t.min);
            if(Number.isSafeInteger(t.preferred)&&t.preferred>=t.min)preferences.set(key,t.preferred);
            get(key);
        }
        for(const day of w.sessions){
            if(!Array.isArray(day?.exercises))return fail('INVALID_SESSION');
            for(const row of day.exercises){
                const {exerciseId,slotId,sets}=row??{};
                if(!Number.isSafeInteger(sets)||sets<1||sets>600||typeof exerciseId!=='string'||!exerciseId||
                    typeof slotId!=='string'||!slotId||slots.has(slotId))return fail('INVALID_SLOT');
                slots.add(slotId);
                if(!cache.has(exerciseId))cache.set(exerciseId,reviewExerciseCredit(exerciseId));
                const credit=cache.get(exerciseId);
                if(!credit||!Object.keys(credit.proposed).length)unknown.push({exerciseId,slotId});
                if(!credit)continue;
                lifts.push({dayId:day.dayId,slotId,exerciseId,sets});
                for(const [k,v] of Object.entries(credit.original)){
                    if(v===1)get(k).originalDirect+=sets;
                    else get(k).originalSecondary+=Math.round(1000*v)*sets;
                }
                for(const [k,v] of Object.entries(credit.proposed)){
                    if(v===1){
                        get(k).direct+=sets;
                        if(!actions.has(k))actions.set(k,new Map());
                        const breakdown=actions.get(k);
                        breakdown.set(credit.action,(breakdown.get(credit.action)??0)+sets);
                    }
                    else get(k).secondary+=Math.round(1000*v)*sets;
                }
            }
        }
        const muscles=Object.fromEntries([...totals].map(([k,m])=>{
            const min=floors.get(k);
            return [k,{...m,originalSecondary:m.originalSecondary/1000,secondary:m.secondary/1000,minimum:min===undefined?null:min/1000,
                shortfall:min===undefined||unknown.length?null:Math.max(0,Math.ceil(min/1000)-m.direct)}];
        }));
        const directByAction=Object.fromEntries([...actions].map(([k,a])=>[k,Object.fromEntries(a)]));
        // Count exercises for transparency. Only audited time determines time fit.
        const minutes=plan.preferences?.minutes;
        const sessionFit=w.sessions.map(day=>{
            const measures=w.audit?.days?.filter(d=>d.dayId===day.dayId)??[];
            const seconds=measures.length===1&&Number.isSafeInteger(measures[0].seconds)&&measures[0].seconds>0?
                measures[0].seconds:null;
            const limit=Number.isSafeInteger(minutes)&&minutes>0?minutes*60:null;
            return {dayId:day.dayId,exerciseCount:day.exercises.length,
                workingSets:day.exercises.reduce((n,e)=>n+e.sets,0),seconds,limit,
                withinTime:seconds===null||limit===null?null:seconds<=limit};
        });
        // A scaled preference of 14.003 is a target of 14. Only a hard floor rounds up.
        const directTargets=[...preferences].map(([muscle,n])=>{
            const goal=muscle==="biceps"?flexibleCurlGoal(plan,w):Infinity;
            const preferred=Math.max(Math.ceil(floors.get(muscle)/1000),Math.min(goal,Math.round(n/1000)));
            const direct=muscles[muscle].direct;
            return {muscle,preferred,direct,additionalWholeSets:unknown.length?null:Math.max(0,preferred-direct)};
        });
        weeks.push({sessionFit,directTargets,weekId:w.id??null,weekNumber:w.absoluteWeek??weeks.length+1,phase:w.phase,
            weekInBlock:w.weekInBlock??null,muscles,directByAction,lifts,unknown,hasDirectFloors:floors.size>0});
    }
    return {status:'credit_review_ready',policy:'prospective-direct-v1',planId:plan.id,weeks,
        exercises:[...cache.values()].filter(Boolean)};
}

// Compare independently reviewed plans. A direct minimum is a lower bound,
// so retain decreases above that minimum and changes within the same muscle.
export function comparePlanCredits(before,after){
    const a=reviewPlanCredits(before),b=reviewPlanCredits(after);
    const unavailable=reason=>({status:'credit_comparison_unavailable',reason,weeks:[]});
    if(a.status!=='credit_review_ready'||b.status!=='credit_review_ready')
        return unavailable(a.reason??b.reason);
    if(a.weeks.length!==b.weeks.length)return unavailable('WEEK_COUNT_CHANGED');
    const weeks=[];
    for(const [i,x] of a.weeks.entries()){
        const y=b.weeks[i];
        if(!x.phase||x.phase!==y.phase||x.weekNumber!==y.weekNumber||x.weekInBlock!==y.weekInBlock||
            !Number.isSafeInteger(x.weekInBlock)||x.weekInBlock<1)
            return unavailable('MATCHED_PHASE_WEEK_REQUIRED');
        if(x.unknown.length||y.unknown.length)return unavailable('UNRESOLVED_CREDITS');
        const changes=[];
        for(const muscle of new Set([...Object.keys(x.muscles),...Object.keys(y.muscles)])){
            const left=x.muscles[muscle],right=y.muscles[muscle];
            const from=left?.direct??0,to=right?.direct??0;
            const first=x.directByAction[muscle]??{},last=y.directByAction[muscle]??{};
            const actions=[];
            for(const action of new Set([...Object.keys(first),...Object.keys(last)])){
                const start=first[action]??0,end=last[action]??0;
                if(start!==end)actions.push({action,from:start,to:end});
            }
            const priorMinimum=left?.minimum??null,minimum=right?.minimum??null;
            if(from!==to||actions.length||priorMinimum!==minimum||right?.shortfall>0)
                changes.push({muscle,from,to,delta:to-from,priorMinimum,minimum,
                    shortfall:right?.shortfall??null,actions});
        }
        weeks.push({weekNumber:x.weekNumber,phase:x.phase,weekInBlock:x.weekInBlock,changes});
    }
    return {status:'credit_comparison_ready',weeks};
}
