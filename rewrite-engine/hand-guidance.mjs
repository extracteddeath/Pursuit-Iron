// Only suggest new rows. Existing rows, including saved manual overrides,
// are read as fixed volume, even when they exceed a suggested range.
import {EXERCISES,EXERCISE_MAP} from '../modules/next-engine/exercise-db.js';
import {withParts,partRange} from './muscle-parts.mjs';
import {handLiftDefaults,reviewHandProgram,HAND_LIMITS} from './hand-program.mjs';

const phase={size:'hypertrophy_accumulation',strength:'strength_accumulation',both:'mixed_accumulation'};
const direct=e=>Object.entries(withParts(e).muscles).filter(([,m])=>m.role==='primary').map(([k])=>k);
export function guidance(draft,at,allowed=()=>true,review=reviewHandProgram(draft)){
    const prefs={experience:draft.experience??'intermediate'};
    const bands=review.muscles.map(m=>{
        const range=partRange(prefs,phase[draft.goal],m.id);
        return {...m,range,gap:range?Math.ceil(range.min-m.direct):0,
            excess:range?Math.max(0,Math.ceil(m.direct+m.assisted-range.max)):0};
    });
    const current=draft.days[at].lifts,used=new Set(current.map(l=>l.exerciseId));
    const byMuscle=new Map(bands.map(m=>[m.id,m]));
    function choose(id){
        const ex=EXERCISE_MAP.get(id),row=handLiftDefaults(id,draft.goal);
        if(!row)return null;
        const targets=direct(ex).map(k=>byMuscle.get(k)).filter(m=>m?.range);
        const room=Math.min(...targets.map(m=>Math.ceil(m.range.target-m.direct)));
        const base=ex.flags.compound&&draft.goal==='strength'?4:3;
        const method=ex.flags.bodyweight?'ladder':ex.flags.compound?'dynamic':'double';
        return {...row,method,sets:Math.max(2,Math.min(base,room))};
    }
    const suggestions=[];
    if(current.length<HAND_LIMITS.lifts){
        const candidates=EXERCISES.filter(e=>!used.has(e.id)&&allowed(e.id)).map(e=>({e,keys:direct(e)}));
        const today=new Set(current.flatMap(l=>EXERCISE_MAP.has(l.exerciseId)?direct(EXERCISE_MAP.get(l.exerciseId)):[]));
        const seen=new Set();
        for(const m of bands.filter(m=>m.gap>0).sort((a,b)=>Number(today.has(a.id))-Number(today.has(b.id))||b.gap-a.gap)){
            const pick=candidates.find(({e,keys})=>keys.includes(m.id)&&!seen.has(e.id)&&keys.every(k=>{
                const b=byMuscle.get(k);
                return !b?.range||b.direct+b.assisted+choose(e.id).sets<=b.range.max;
            }));
            if(!pick)continue;
            seen.add(pick.e.id);
            suggestions.push({muscle:m,row:choose(pick.e.id)});
            if(suggestions.length===3)break;
        }
    }
    return {bands,suggestions,choose};
}
