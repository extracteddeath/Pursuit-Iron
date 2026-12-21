// The "Progression engine" sheet (Android ProgressionRulesSheet), as a pure
// model. Two tabs:
//   Standard          the progression methods the engine allows for this lift
//                     (manualProgramPrescriptionBounds), applied to every
//                     unissued week of the block through edit_program_batch.
//   Strength schemes  the engine's per-lift percentage schemes
//                     (BUILDER_PERCENTAGE_OPTIONS) that can stand alone on one
//                     day, checked against this block's phase, the lift and its
//                     practical rep range with compilePercentagePrescription.
//                     Applying one rebuilds the unissued weeks from the saved
//                     construction with this lift as a scheme anchor
//                     (reviewPlanSettings kind edit_program_scheme), shown for review first.
import {manualProgramPrescriptionBounds} from '../../rewrite-engine/prescription-policy.mjs';
import {BUILDER_PERCENTAGE_OPTIONS} from '../../rewrite-engine/browser-builder-choices.mjs';
import {compilePercentagePrescription} from '../../rewrite-engine/percentage-prescription.mjs';
import {planCustomCatalog} from '../../rewrite-engine/custom-exercise-catalog.mjs';
import {EXERCISES} from '../../modules/next-engine/exercise-db.js';

// Android ProgressionMethod copy, keyed by the engine's method ids.
export const METHOD_INFO={
    double:{t:'Double progression',d:'Build reps across all sets, then raise the load',r:'Every working set hits the rep ceiling at or below goal RIR before adding weight.'},
    dynamic:{t:'Dynamic double progression',d:'Each working set progresses independently from its own result',r:'Once a set hits the rep ceiling at or below goal RIR, that set moves up in weight next time, without waiting for the others.'},
    ladder:{t:'Rep ladder',d:'Climb reps rung by rung before raising the load',r:'Add reps step by step across sessions; once every rung is filled, raise the load and restart at the bottom rung.'},
    linear:{t:'Linear progression',d:'Steady load increase after each successful session',r:'Hit your prescribed reps at goal RIR and add the standard increment next session.'},
    wave:{t:'Wave loading',d:'Rotate through heavy, medium and light waves',r:'A three-week oscillation keeps strength climbing without stalling.'},
    top_set:{t:'Top set + back-off',d:'One heavy top set, then lighter back-off sets',r:'The top set sets the pace; back-offs stay about 10% lighter at target RIR.'},
    straight_curve:{t:'Strength curve',d:'Straight sets that follow the block\'s intensity curve',r:'Load and reps follow the block\'s planned heavy, moderate and light exposures.'},
    e1rm:{t:'e1RM autoregulation',d:'Set back-off loads from today\'s top-set estimate',r:'Your live top-set estimated 1RM scales the remaining back-off loads to today\'s readiness.'},
    percentage:{t:'Percentage scheme',d:'Loads from a percentage of your max',r:'Each set is a fixed percentage of your training max or working weight.'},
};
// Android PercentageScheme copy for the engine's schemes.
const SCHEME_INFO={
    '531':{t:'5/3/1',s:'5/3/1',d:'4-week wave (5s / 3s / 5-3-1 / deload) with a final rep-out set'},
    nsuns:{t:'nSuns T1',s:'nSuns',d:'9-set pyramid anchored by set 3, with a rep-out set and a back-off'},
    madcow:{t:'Madcow ramp',s:'Madcow',d:'5-set ascending ramp (50% → 62.5% → 75% → 87.5% → 100% × 5)'},
    gvt:{t:'German Volume (GVT)',s:'GVT',d:'10×10 at 60% of your max, for hypertrophy blocks'},
    rippler:{t:'The Rippler',s:'Rippler',d:'3-week undulating wave (5s / 4-3-2 / 3-2-1) with a closing rep-out'},
    jt:{t:'Jacked & Tan T1',s:'J&T',d:'6-set pyramid peaking at 92.5% × 1+, then back-off triples and fives'},
    gzclp:{t:'GZCLP T1',s:'GZCLP',d:'5×3+ stage ladder; stages advance from what you log'},
};
const BASIS={training_max:['TM','Training max'],working_weight:['Work wt','Working weight'],one_rep_max:['1RM','Estimated 1RM']};

// Options that can stand alone on one lift: linked groups (Texas, 5/3/1
// Beginner + FSL) need several days and stay in the builder.
export const SCHEME_OPTIONS=BUILDER_PERCENTAGE_OPTIONS.filter(o=>!o.group);
export const schemeSpec=o=>({scheme:o.scheme,tier:o.tier,...(o.stage!==undefined?{stage:o.stage}:{}),...(o.dayType!==undefined?{dayType:o.dayType}:{})});
const sameSpec=(a,b)=>!!a&&!!b&&a.scheme===b.scheme&&(a.tier??'t1')===(b.tier??'t1')&&a.stage===b.stage&&a.dayType===b.dayType;

function blockOf(plan,blockId){
    const weeks=(plan?.weeks??[]).filter(w=>w.blockId===blockId);
    return {weeks,phase:weeks[0]?.phase??null,count:weeks.length};
}
// The unissued weeks of the block that holds this day's next exposure.
function plannedSlots(plan,dayId,exerciseId){
    const out=[];
    for(const w of plan?.weeks??[]){
        if(w.status!=='planned')continue;
        const s=w.sessions.find(x=>x.dayId===dayId),e=s?.exercises.find(x=>x.exerciseId===exerciseId);
        if(e)out.push({w,s,e});
    }
    return out;
}

// The sheet's view model. ctx: {plan, dayId, exerciseId, current} where
// current is the lift's method id now (for the "Active" badge).
export function progressionSheetModel({plan,dayId,exerciseId,current:given}){
    const catalog=planCustomCatalog(plan,EXERCISES)??EXERCISES,ex=catalog.find(e=>e.id===exerciseId)??null;
    const slots=plannedSlots(plan,dayId,exerciseId),first=slots[0]??null;
    const activeScheme=first?.e.prescription?.percentageProtocol??null;
    const current=given??first?.e.prescription?.progressionMethod??null;
    // Standard: methods the engine accepts in every unissued week of the block.
    const bounds=slots.map(x=>({...x,b:manualProgramPrescriptionBounds(x.w,x.s,x.e,catalog)}));
    const allowed=bounds[0]?.b?.methods??[],open=bounds.filter(x=>x.b);
    const methods=[...new Set([...(current?[current]:[]),...allowed])].filter(m=>METHOD_INFO[m]).map(m=>({id:m,...METHOD_INFO[m],
        active:!activeScheme&&m===current,editable:allowed.includes(m)}));
    const methodNote=!first?'No unissued session of this lift is left in the program.':
        !allowed.length?'This lift\'s progression is owned by the program right now (main lift, scheme or specialised work), so it stays as planned.':
        'Applies to the upcoming weeks where the program lets this lift change (weeks '+open[0].w.absoluteWeek+(open.length>1?'–'+open.at(-1).w.absoluteWeek:'')+'). Logged sessions stay as they are.';
    // Strength schemes: every stand-alone option, checked against each block
    // that still has unissued sessions of this lift (as the engine will).
    const blockIds=[...new Set(slots.map(x=>x.w.blockId))].map(id=>({id,...blockOf(plan,id)}));
    const schemes=SCHEME_OPTIONS.map(o=>{
        const spec=schemeSpec(o),info=SCHEME_INFO[o.scheme]??{t:o.label,s:o.label,d:''};
        const fits=blockIds.map(b=>({b,weeks:Array.from({length:b.count},(_,i)=>compilePercentagePrescription({...spec,blockId:b.id,week:i+1,weeks:b.count,phase:b.phase}))}))
            .filter(x=>x.weeks.every(Boolean));
        const ok=fits.filter(x=>x.weeks.every(p=>p.rows.length===o.sets&&p.rows.every(r=>r.reps>=(ex?.practicalReps?.[0]??1)&&r.reps<=(ex?.practicalReps?.[1]??30))));
        let why=null;
        if(!ex?.flags?.barbell)why='Barbell lifts only';
        else if(!first)why='No unissued session left';
        else if(!fits.length)why=o.scheme==='gzclp'?'Runs in GZCLP programs (its stages advance week by week)':o.scheme==='gvt'?'Needs a hypertrophy block':'Needs a strength block';
        else if(!ok.length)why='Reps fall outside this lift\'s range';
        const use=ok[0]??fits[0]??null,span=ok.flatMap(x=>x.b.weeks).map(w=>w.absoluteWeek).filter(Boolean);
        return {key:o.key,spec,title:o.tier==='t2'?info.t.replace(/ T1$/,'')+' · T2':info.t,short:info.s,summary:o.tier==='t2'?o.label:info.d,
            basis:BASIS[use?.weeks[0]?.basisKind]??BASIS.training_max,sets:o.sets,weeks:use?use.weeks.map(p=>p.rows):[],why,active:sameSpec(activeScheme,spec),
            span:span.length?'Weeks '+Math.min(...span)+(Math.max(...span)>Math.min(...span)?'–'+Math.max(...span):''):null};
    });
    return {exercise:ex?.name??exerciseId,ready:!!first,methods,methodNote,schemes,activeScheme:!!activeScheme,firstWeek:first?.w.absoluteWeek??null};
}

// The engine request for a method change across the block's unissued weeks,
// latest week first (each earlier edit is then checked against the later
// weeks already chosen). exclude: week ids the engine declined to change.
export function methodRequest({plan,dayId,exerciseId},method,exclude=[]){
    const catalog=planCustomCatalog(plan,EXERCISES)??EXERCISES,slots=plannedSlots(plan,dayId,exerciseId);
    const steps=slots.filter(x=>!exclude.includes(x.w.id))
        .filter(x=>manualProgramPrescriptionBounds(x.w,x.s,x.e,catalog)?.methods.includes(method)&&x.e.prescription.progressionMethod!==method)
        .map(x=>({operation:'edit_program_prescription',prescriptionEdit:{weekId:x.w.id,dayId:x.s.dayId,slotId:x.e.slotId,sets:x.e.sets,
            reps:[...x.e.prescription.reps],rir:x.e.prescription.rir,method}})).reverse();
    if(!steps.length)return null;
    const weeks=steps.map(x=>plan.weeks.find(w=>w.id===x.prescriptionEdit.weekId)?.absoluteWeek).filter(Boolean).sort((a,b)=>a-b);
    const span=weeks.length?(weeks.length>1?'weeks '+weeks[0]+'–'+weeks.at(-1):'week '+weeks[0]):'';
    if(steps.length===1){const {operation,...rest}=steps[0];return {kind:operation,...rest,span};}
    return {kind:'edit_program_batch',batchEdits:steps.slice(0,32),span};
}

// Preview rows: "5 × 65%" (+ rep-out marker), loads from a basis when given.
export function previewRows(rows,basis,round=x=>Math.round(x)){
    return (rows??[]).map(r=>({n:r.position,reps:r.reps+(r.amrap?'+':''),pct:(r.permille/10).toFixed(r.permille%10?1:0)+'%',
        load:basis>0?round(basis*r.permille/1000):null,amrap:!!r.amrap}));
}

// A change chosen during a workout waits until it ends (plan edits are
// locked while a workout runs). One pending change at a time.
const PENDING='pi:ui-next:pending-progression';
export function readPendingProgression(storage=globalThis.localStorage){
    try{const v=JSON.parse(storage?.getItem(PENDING)??'null');return v&&typeof v==='object'&&typeof v.exerciseId==='string'&&typeof v.dayId==='string'?v:null;}catch{return null;}
}
export function writePendingProgression(v,storage=globalThis.localStorage){
    try{v?storage?.setItem(PENDING,JSON.stringify(v)):storage?.removeItem(PENDING);}catch{}
    globalThis.dispatchEvent?.(new Event('pi:pending-progression'));
}
