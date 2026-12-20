// Workout preparation view-model (board WorkoutPrep, brief T02/T03).
// Input: the screen, the reviewStart result (or refusal) and the form.
// Output: plain values. The engine decides; this only explains.
import {exerciseName,sessionTitle} from './today.mjs';

const fmtLoad=n=>n==null?'—':String(Number.isInteger(n)?n:Number(n.toFixed(2)));
const mins=s=>Math.round(s/60);
export const TIME_CHOICES=[{value:null,label:'Full'},{value:45,label:'45 min'},{value:30,label:'30 min'},{value:20,label:'20 min'},{value:'custom',label:'Custom'}];
// reviewStart accepts any whole number of minutes from 10 to 150.
export const customMinutes=raw=>{const n=Number(String(raw??'').trim());return Number.isSafeInteger(n)&&n>=10&&n<=150?n:null;};

// Exercises whose first load must be chosen before start. The engine decides:
// ordinary hypertrophy work starts with the load unset (FIRST_EXPOSURE_LOAD_UNSET,
// weight entered in the logger); only slots it refuses with CALIBRATION_REQUIRED
// are asked for. `need` is the set of slot IDs refused so far.
export function calibrationSlots(screen,need=[]){
    const ex=screen?.view?.nextSession?.session?.exercises??[];
    return ex.filter(e=>need.includes(e.slotId))
        .map(e=>({slotId:e.slotId,name:exerciseName(screen,e.exerciseId),reps:e.prescription?.reps,rir:e.prescription?.rir,
            topSet:!!e.prescription?.strengthScheme}));
}
// The slot a refusal asks a starting load for, or null.
export function calibrationRefusal(result){
    const inner=result?.detail?.reviewed?.reason??result?.detail?.review?.reason;
    if(result?.reason==='LOAD_REVIEW_REQUIRED'&&inner==='CALIBRATION_REQUIRED')return result.detail.slotId??null;
    return null;
}

// Turn the form's text loads into the request array; null when incomplete.
export function calibrationRequest(slots,loads){
    const out=[];
    for(const s of slots){
        const raw=String(loads[s.slotId]??'').trim();if(raw==='')return null;
        const n=Number(raw);if(!Number.isFinite(n)||n<0)return null;
        // Top/back-off schemes take an explicit first top set, never a guessed max.
        out.push({slotId:s.slotId,load:n,...(s.topSet?{kind:'initial_top_set'}:{})});
    }
    return out;
}

const REASONS={
    ACTIVE_GYM_REQUIRED:'Set up a gym before starting — Pursuit needs to know what you can load.',
    GYM_MOVEMENT_NOT_CONFIGURED:'isn\'t set up at this gym yet.',
    ACTIVE_EQUIPMENT_INSTANCE_REQUIRED:'has no available machine at this gym.',
    CALIBRATION_REQUIRED:'needs a starting load.',
    UNCONFIGURED_MANUAL_LOAD_NOT_SUPPORTED:'isn\'t set up at this gym, and today\'s method needs it to work out loads. Add it in Gyms.',
    WORKOUT_REVIEW_STALE:'Something changed since you opened this. Review again.',
    INVALID_SHORT_SESSION_DURATION:'That time isn\'t available.',
    ACTIVE_WORKOUT_LOCK:'A workout is already in progress.',
};
// The shortest length the engine says can hold the protected work, or null.
export function minimumMinutes(result){
    const d=result?.detail;
    return result?.reason==='EXACT_SHORT_SESSION_REVIEW_REQUIRED'&&d?.reason==='PROTECTED_WORK_EXCEEDS_TIME_BUDGET'&&Number.isFinite(d.detail?.requiredSeconds)?
        Math.ceil(d.detail.requiredSeconds/60):null;
}
export function refusalText(screen,result){
    if(!result||result.status==='workout_start_review')return null;
    const need=minimumMinutes(result);
    if(need)return 'Today\'s main lifts need about '+need+' minutes. Choose '+need+' or more.';
    const slot=typeof result.detail==='string'?result.detail:result.detail?.slotId,inner=result.detail?.review?.reason??result.detail?.reviewed?.reason??result.reason;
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
        infeasible:review?.reason==='SHORT_SESSION_INFEASIBLE'||review?.detail?.reason==='SHORT_SESSION_INFEASIBLE'||!!minimumMinutes(review),minimum:minimumMinutes(review)};
    const range=new Map(next.session.exercises.map(e=>[e.slotId,e.prescription?.reps]));
    // Percentage work prescribes exact reps per set (and AMRAP); otherwise show the range.
    const reps=(slot,r,t)=>{if(t?.percentage)return String(r)+(t.amrap?'+':'');const x=range.get(slot);return Array.isArray(x)?(x[0]===x[1]?String(x[0]):x.join('–')):String(r);};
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
            const t=r.target,key=[t.load,t.unit,t.percentage?t.reps+(t.amrap?'+':''):''].join('|');
            const last=parts.at(-1);
            if(last&&last.key===key)last.n++;else parts.push({key,n:1,t});
        }
        const s=selection.get(slot);
        const full=[];
        for(const r of working){const last=full.at(-1),key=r.target.load+'|'+(r.target.percentage?r.target.reps+(r.target.amrap?'+':''):'');if(last&&last.key===key)last.n++;else full.push({key,n:1,t:r.target});}
        const text=list=>list.map(x=>x.t.load==null?x.n+' × '+reps(slot,x.t.reps,x.t):x.n+' × '+fmtLoad(x.t.load)+' × '+reps(slot,x.t.reps,x.t)).join(' · ');
        const top=kept.filter(r=>r.target.load!=null).sort((x,y)=>y.target.load-x.target.load)[0]?.target??null;
        groups.push({slotId:slot,exerciseId:e.identity.exerciseId,top,name:exerciseName(screen,e.identity.exerciseId),
            dose:text(parts)||null,fullDose:text(full),
            warmups:warm.length,omitted:omitted.length,allOmitted:kept.length===0&&omitted.length>0,
            reason:s?(s.reason==='protected'?'Kept · main lift':s.selectedSets===0?(s.reason==='focused'?'Dropped · focus muscle':'Dropped first · accessory'):
                s.selectedSets<s.plannedSets?'Trimmed':s.reason==='focused'?'Kept · focus muscle':'Kept'):null,
            firstUse:review.reviews?.some(v=>v.slotId===slot&&v.reason==='EXPLICIT_CALIBRATION')??false,
            unset:review.reviews?.some(v=>v.slotId===slot&&['FIRST_EXPOSURE_LOAD_UNSET','FIRST_STRENGTH_DISCOVERY','UNCONFIGURED_MANUAL_LOAD'].includes(v.reason))??false});
    }
    const working=review.rows.filter(r=>r.kind==='working');
    const keptSets=working.filter(r=>r.status!=='skipped').length;
    return {...base,ready:true,minutes,groups,
        summary:short?{before:{sets:keptSets+short.omittedSets,minutes:mins(short.originalSeconds)},after:{sets:keptSets,minutes:mins(short.estimatedSeconds)},omitted:short.omittedSets}:null,
        sets:keptSets,warmups:review.rows.filter(r=>r.kind==='warmup').length};
}
