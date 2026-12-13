// Workout preparation view-model (board WorkoutPrep, brief T02/T03).
// Input: the screen, the reviewStart result (or refusal) and the form.
// Output: plain values. The engine decides; this only explains.
import {exerciseName,sessionTitle} from './today.mjs';

const fmtLoad=n=>String(Number.isInteger(n)?n:Number(n.toFixed(2)));
const mins=s=>Math.round(s/60);
export const TIME_CHOICES=[{value:null,label:'Full'},{value:45,label:'45 min'},{value:30,label:'30 min'},{value:20,label:'20 min'}];

// Exercises whose first load must be chosen by the athlete before start.
export function calibrationSlots(screen){
    const ex=screen?.view?.nextSession?.session?.exercises??[];
    return ex.filter(e=>e.prescription?.loadStatus==='calibration_or_verified_history_required')
        .map(e=>({slotId:e.slotId,name:exerciseName(screen,e.exerciseId),reps:e.prescription.reps,rir:e.prescription.rir}));
}

// Turn the form's text loads into the request array; null when incomplete.
export function calibrationRequest(slots,loads){
    const out=[];
    for(const s of slots){
        const raw=String(loads[s.slotId]??'').trim();if(raw==='')return null;
        const n=Number(raw);if(!Number.isFinite(n)||n<0)return null;
        out.push({slotId:s.slotId,load:n});
    }
    return out;
}

const REASONS={
    ACTIVE_GYM_REQUIRED:'Set up a gym before starting — Pursuit needs to know what you can load.',
    GYM_MOVEMENT_NOT_CONFIGURED:'isn\'t set up at this gym yet.',
    ACTIVE_EQUIPMENT_INSTANCE_REQUIRED:'has no available machine at this gym.',
    CALIBRATION_REQUIRED:'needs a starting load.',
    WORKOUT_REVIEW_STALE:'Something changed since you opened this. Review again.',
    INVALID_SHORT_SESSION_DURATION:'That time isn\'t available.',
    ACTIVE_WORKOUT_LOCK:'A workout is already in progress.',
};
export function refusalText(screen,result){
    if(!result||result.status==='workout_start_review')return null;
    const slot=result.detail?.slotId,inner=result.detail?.review?.reason??result.detail?.reviewed?.reason??result.reason;
    const name=slot?exerciseName(screen,screen.view.nextSession.session.exercises.find(e=>e.slotId===slot)?.exerciseId):null;
    const text=REASONS[inner];
    if(text&&name&&/^(isn|has|needs)/.test(text))return name+' '+text;
    return text??'This workout can\'t start yet ('+String(inner??'unknown').toLowerCase().replace(/_/g,' ')+').';
}

export function prepModel(screen,review,{minutes=null}={}){
    const next=screen.view.nextSession;
    const day=new Date((screen.view.calendar?.today??'')+'T12:00:00Z');
    const base={title:sessionTitle(next.session),
        sub:'Review before starting'+(isNaN(day)?'':' · '+day.toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric',timeZone:'UTC'})),
        loading:!review};
    if(!review||review.status!=='workout_start_review')return {...base,ready:false,refusal:refusalText(screen,review),
        infeasible:review?.reason==='SHORT_SESSION_INFEASIBLE'||review?.detail?.reason==='SHORT_SESSION_INFEASIBLE'};
    const range=new Map(next.session.exercises.map(e=>[e.slotId,e.prescription?.reps]));
    const reps=(slot,r)=>{const x=range.get(slot);return Array.isArray(x)?(x[0]===x[1]?String(x[0]):x.join('–')):String(r);};
    const short=review.issuance?.shortSession??null;
    const selection=new Map((short?.selections??[]).map(s=>[s.slotId,s]));
    const groups=[];
    for(const e of review.issuance.exercises){
        const slot=e.identity.slotId;
        const rows=review.rows.filter(r=>r.identity.slotId===slot);
        const working=rows.filter(r=>r.kind==='working'),warm=rows.filter(r=>r.kind==='warmup');
        const kept=working.filter(r=>r.status!=='skipped'),omitted=working.filter(r=>r.status==='skipped');
        // Group identical targets so "3 × 95 lb × 5" reads at a glance.
        const parts=[];
        for(const r of kept){
            const t=r.target,key=[t.load,t.unit].join('|');
            const last=parts.at(-1);
            if(last&&last.key===key)last.n++;else parts.push({key,n:1,t});
        }
        const s=selection.get(slot);
        const full=[];
        for(const r of working){const last=full.at(-1),key=r.target.load;if(last&&last.key===key)last.n++;else full.push({key,n:1,t:r.target});}
        const text=list=>list.map(x=>x.n+' × '+fmtLoad(x.t.load)+' × '+reps(slot,x.t.reps)).join(' · ');
        groups.push({slotId:slot,name:exerciseName(screen,e.identity.exerciseId),
            dose:text(parts)||null,fullDose:text(full),
            warmups:warm.length,omitted:omitted.length,allOmitted:kept.length===0&&omitted.length>0,
            reason:s?({protected:'Kept · main lift',focused:'Kept · focus muscle',ordinary:s.selectedSets<s.plannedSets?'Dropped first · accessory':'Kept'}[s.reason]??null):null,
            firstUse:review.reviews?.some(v=>v.slotId===slot&&v.reason==='EXPLICIT_CALIBRATION')??false});
    }
    const working=review.rows.filter(r=>r.kind==='working');
    const keptSets=working.filter(r=>r.status!=='skipped').length;
    return {...base,ready:true,minutes,groups,
        summary:short?{before:{sets:keptSets+short.omittedSets,minutes:mins(short.originalSeconds)},after:{sets:keptSets,minutes:mins(short.estimatedSeconds)},omitted:short.omittedSets}:null,
        sets:keptSets,warmups:review.rows.filter(r=>r.kind==='warmup').length};
}
