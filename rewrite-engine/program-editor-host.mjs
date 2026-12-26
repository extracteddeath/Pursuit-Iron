// The program editor both apps show: one page per week with its days, what
// each day trains, and each lift with its last set, its progression and what
// can be changed about it, plus the calls behind its buttons. The web calls
// these directly, Android through the shared host. Every change is an ordinary
// engine review accepted in the same call (the button is the lifter's
// acceptance), for the weeks still to come, with one Undo (undoPlanChange).
// A week the engine won't change stays as planned and is reported.
import {manualProgramPrescriptionBounds,personalExerciseOrderEditable} from './prescription-policy.mjs';
import {programRestEditable} from './plan-operations.mjs';
import {planCustomCatalog} from './custom-exercise-catalog.mjs';
import {ownLiftRow} from './own-lifts.mjs';
import {weekDose} from './program-audit.mjs';
import {LABEL,ORDER} from './cycle-review.mjs';
import {GEAR_GROUPS,gearAllows,gymGear} from './gym-gear.mjs';
import {exerciseName,sessionTitle,phaseTitle,methodKey} from './today-view.mjs';
import {EXERCISES} from '../modules/next-engine/exercise-db.js';

const same=(a,b)=>a.length===b.length&&a.every((x,i)=>x===b[i]);
const r1=n=>Math.round(n*10)/10;
const words=r=>String(r??'').toLowerCase().replace(/_/g,' ');
// A lift's progression in one or two words, as its button shows it.
export const METHOD_SHORT=Object.freeze({double:'Double',dynamic:'Dynamic',linear:'Linear',ladder:'Rep ladder',wave:'Wave',top_set:'Top set',
    straight_curve:'Strength curve',e1rm:'e1RM',percentage:'Percentage'});
const WHY=Object.freeze({
    PROGRAM_PRESCRIPTION_OUTSIDE_REVIEWED_POLICY:'outside what this lift allows that week',
    PROGRAM_PRESCRIPTION_DOSE_OR_TIME_REVIEW_REQUIRED:'it would take that week past its volume or time limit',
    PROGRAM_PRESCRIPTION_FUTURE_DOSE_REVIEW_REQUIRED:'later weeks build on this week\'s volume',
    PROGRAM_PRESCRIPTION_EXACT_RECONSTRUCTION_REQUIRED:'the rest of the cycle couldn\'t stay as planned with it',
    PROGRAM_REST_SLOT_PROTECTED:'rest is fixed for this lift',
    PROGRAM_REST_OUTSIDE_REVIEWED_POLICY:'outside the rest this lift allows',
    PROGRAM_REST_TIME_OR_CONSTRAINT_REVIEW_REQUIRED:'the workout would run past its session length',
    ORDINARY_ADJACENT_ISOLATION_ORDER_REQUIRED:'only accessories can change places',
    PAIRED_ORDER_REQUIRES_PAIR_REVIEW:'this day has paired lifts, so its order is fixed',
    PROGRAM_PRESCRIPTION_UNCHANGED:'already set that way',PROGRAM_REST_UNCHANGED:'already set that way',
    EXACT_PROGRAM_BATCH_SCOPE_REQUIRED:'this program saves one week at a time',EXPLICIT_PROGRAM_PRESCRIPTION_REQUIRED:'after its first block this program sets these itself',
    PROGRAM_EDITOR_SOURCE_CHANGED:'the program changed in the meantime',
    SUPERSET_INCOMPATIBLE_VISITS:'these two can\'t be done back to back (same equipment or muscles)',
    REVIEWED_EXERCISE_ORDER_PAIR_REVIEW_REQUIRED:'this day\'s order was changed by hand; pair before reordering',
    UNPROTECTED_PLANNED_HYPERTROPHY_SLOT_REQUIRED:'this lift was set by hand or is a main lift',
    ACTIVE_WORKOUT_LOCK:'finish your workout first',SWAP_VIEW_STALE_OR_ACTIVE:'finish your workout first'});
export const editorWhy=r=>WHY[r]??words(r);
const limitWhy=(r,plan)=>{if(/RETAINED_SET_BOUND_CONFLICT/.test(JSON.stringify(r?.detail??null)))return 'that is more sets than this lift can have in a workout';
    const t=(r?.detail?.issues??[]).find(x=>/^TIME:/.test(x));
    return t?'the workout would run past your '+(plan?.preferences?.minutes?plan.preferences.minutes+'-minute ':'')+'session length':editorWhy(r?.reason??r?.status);};

const catalogFor=(plan,screen)=>[...(planCustomCatalog(plan,EXERCISES)??EXERCISES),
    ...(screen?.personalExerciseLibrary??[]).map(x=>x.entry).filter(e=>e&&!EXERCISES.some(x=>x.id===e.id))];
const plannedBlock=(plan,week)=>plan.weeks.filter(w=>w.blockId===week.blockId&&w.status==='planned');
const cap=s=>s.charAt(0).toUpperCase()+s.slice(1);

// The muscle a lift is for, by the names the volume views use.
function mainMuscle(ex){
    const m=Object.entries(ex?.muscles??{}).filter(([,c])=>c.role==='primary').map(([k])=>k)[0];
    if(m!=='back')return LABEL[m]??null;
    return ['vertical_pull','lat_isolation','pullover'].includes(ex.movementFamily)?LABEL.lats:LABEL.upper_back;
}
// What a day trains: sets per muscle, biggest first, with the lifts that add
// up to each number. Back shows as its parts. Under half a set is left out.
function dayHits(sessions,catalog){
    const dose=weekDose({sessions},catalog);
    const hits=ORDER.filter(k=>dose[k]?.sets>=.5).map(k=>({muscle:k,label:LABEL[k],sets:dose[k].sets,
        from:dose[k].lifts.map(l=>({exerciseId:l.exerciseId,name:l.name,sets:l.sets,credit:l.credit,counts:r1(l.sets*l.credit),direct:l.direct}))}))
        .sort((a,b)=>b.sets-a.sets);
    const most=hits[0]?.sets??0;
    return hits.map(h=>({...h,strong:h.sets>=most*.6}));
}
// The best working set of each lift's most recent workout.
async function lastSets(session,screen,ids){
    const out=new Map(),want=new Set(ids);
    for(let offset=0;want.size&&offset<150;offset+=50){
        const page=await session.readHistory({workspaceRevision:screen.workspaceRevision,offset,limit:50});
        if(page?.status!=='training_history_ready')break;
        for(const w of page.workouts){
            const by=new Map();
            for(const r of w.rows??[])if(r.kind==='working'&&r.status==='performed'&&r.actual&&want.has(r.identity?.exerciseId)){
                const o=by.get(r.identity.exerciseId),a=r.actual;
                if(!o||a.load>o.load||a.load===o.load&&a.reps>o.reps)by.set(r.identity.exerciseId,{load:a.load,unit:a.unit??r.unit??'lb',reps:a.reps,on:w.completedDate??null});
            }
            for(const [id,v] of by){out.set(id,v);want.delete(id);}
        }
        if(page.hasMore!==true||!page.workouts.length)break;
    }
    return out;
}
// The equipment the plan was made for, in the groups a gym is set up with.
// A gym saved item by item shows its own list; an older plan its short one.
const COARSE={machine:['Machines','All machines'],cable:['Cables','Cable machine'],leg_press:['Machines','Leg press'],smith:['Machines','Smith machine']};
const GROUP={'Leg machines':'Leg machines','Upper body machines':'Upper body machines','Cable stations':'Cables','Benches and racks':'Benches and racks'};
function equipmentView(plan,gear,week,day,catalog){
    const p=plan.preferences??{},list=week?.constructionLimits?.swapPolicy?.dayEquipment?.find(d=>d.dayId===day?.dayId)?.equipment??p.equipment??[];
    if(!list.length)return null;
    const have=new Set(list),groups=new Map(),put=(g,t)=>groups.set(g,[...(groups.get(g)??[]),t]);
    // Coarse names stand for the gym's own items of that kind.
    const detail=gear?new Set(gear):null,stands={machine:['Leg machines','Upper body machines'],cable:['Cable stations']};
    for(const [group,items] of GEAR_GROUPS){
        if(group==='Cable attachments')continue;
        const coarse=Object.keys(stands).find(k=>stands[k].includes(group));
        for(const [id,label] of items)if(detail&&coarse?have.has(coarse)&&detail.has(id):have.has(id)&&!(!detail&&COARSE[id]))put(GROUP[group]??group,label);
    }
    if(!detail)for(const [k,[g,t]] of Object.entries(COARSE))if(have.has(k))put(g,t);
    const barbell=day?day.exercises.filter(e=>catalog.find(x=>x.id===e.exerciseId)?.flags?.barbell).length:null;
    return {groups:[...groups].map(([label,items])=>({label,items})),count:[...groups.values()].reduce((n,x)=>n+x.length,0),
        without:[!have.has('bands')&&'Bands',p.allowBodyweight===false&&'Bodyweight lifts',p.allowSupersets===false&&'Supersets'].filter(Boolean),
        barbell:Number.isInteger(p.barbellCap)&&barbell!==null?{today:barbell,most:p.barbellCap}:null};
}
async function defaultGear(session,screen){
    const d=await session.readGymDashboard?.({workspaceRevision:screen.workspaceRevision}),r=d?.registry;
    return d?.status==='gym_registry_ready'?gymGear(r.gyms.find(g=>g.id===r.defaultGymId)):null;
}
function rowView({screen,plan,week,day,e,i,catalog,locked,last}){
    const ex=catalog.find(x=>x.id===e.exerciseId),p=e.prescription,groups=day.executionGroups??[];
    const gi=groups.findIndex(g=>g.optionIds.includes(e.slotId)),pair=gi<0?null:String.fromCharCode(65+gi)+(groups[gi].optionIds.indexOf(e.slotId)+1);
    const planned=!locked&&week.status==='planned',b=planned?manualProgramPrescriptionBounds(week,day,e,catalog):null;
    const key=methodKey(p),scheme=p.percentageProtocol?.scheme??null;
    const isMain=/_strength$/.test(p.role??'')||!!p.strengthScheme||!!scheme;
    const move=planned&&!groups.length&&personalExerciseOrderEditable(week,day,e,catalog);
    return {slotId:e.slotId,exerciseId:e.exerciseId,name:exerciseName(screen,e.exerciseId),n:i+1,pair,mainLift:isMain,
        muscle:mainMuscle(ex),kind:ex?.flags?.compound?'compound':'isolation',last:last.get(e.exerciseId)??null,bodyweight:!!ex?.flags?.bodyweight,
        sets:e.sets,reps:[...p.reps],rir:p.rir,restSeconds:p.restSeconds,
        progression:{method:key,label:scheme?'Percentage':METHOD_SHORT[key]??cap(words(key)),chosenBy:p.progressionSelection?.source==='manual'?'you':'program'},
        yours:!!(e.reviewedPrescription||e.userOwned),own:false,
        can:{targets:b?{sets:b.sets,reps:b.reps,rir:b.rir,effortOnly:!!b.effortOnly}:null,
            rest:planned&&programRestEditable(week,day,e,catalog,plan)?(p.role==='hypertrophy_compound'?[150,300]:[90,180]):null,
            move,swap:planned&&['hypertrophy_isolation','hypertrophy_compound'].includes(p.role)&&!e.userOwned&&!e.protected&&!p.advancedTechnique,
            progression:planned,reset:planned&&!!(e.userOwned&&e.reviewedPrescription)}};
}

// The page for one week: weekId, or the first week that can still change. A
// week with a workout done or started stays as it is.
export async function programEditorOf(session,{weekId=null}={}){
    const s=await session.read(),plan=s?.view?.plan;
    if(!plan)return {status:'program_editor_unavailable',reason:'NO_PROGRAM'};
    const next=plan.weeks.find(w=>w.id===s.view.nextSession?.weekId)??plan.weeks.find(w=>w.status!=='completed')??plan.weeks.at(-1);
    const week=plan.weeks.find(w=>w.id===weekId)??plan.weeks.find(w=>w.status==='planned')??next,catalog=catalogFor(plan,s),locked=!!s.selectionLocked||!!s.view.activeWorkout;
    const own=d=>(plan.ownLifts??[]).filter(l=>l.dayId===d.dayId&&week.absoluteWeek>=l.fromWeek).map(l=>({lift:l,row:ownLiftRow(plan,week,l,catalog)})).filter(x=>x.row);
    const last=await lastSets(session,s,new Set(week.sessions.flatMap(d=>[...d.exercises.map(e=>e.exerciseId),...own(d).map(x=>x.lift.exerciseId)])));
    const gear=await defaultGear(session,s),titles=week.sessions.map(sessionTitle);
    const days=week.sessions.map((d,i)=>{
        const mine=own(d),seconds=week.audit?.days?.find(x=>x.dayId===d.dayId)?.seconds,limit=week.constructionLimits?.days?.find(x=>x.dayId===d.dayId)?.maximumSeconds;
        const rows=[...d.exercises.map((e,k)=>rowView({screen:s,plan,week,day:d,e,i:k,catalog,locked,last})),
            ...mine.map(({lift,row},k)=>({slotId:lift.slotId,exerciseId:lift.exerciseId,name:catalog.find(e=>e.id===lift.exerciseId)?.name??exerciseName(s,lift.exerciseId),
                n:d.exercises.length+k+1,pair:null,mainLift:false,muscle:mainMuscle(catalog.find(e=>e.id===lift.exerciseId)),
                kind:catalog.find(e=>e.id===lift.exerciseId)?.flags?.compound?'compound':'isolation',last:last.get(lift.exerciseId)??null,bodyweight:false,
                sets:row.sets,reps:[...row.prescription.reps],rir:row.prescription.rir,restSeconds:row.prescription.restSeconds,progression:null,yours:true,own:true,
                can:{targets:null,rest:null,move:false,swap:false,progression:false,reset:false}}))];
        return {dayId:d.dayId,n:i+1,title:titles[i],label:titles.filter(t=>t===titles[i]).length>1||titles[i]==='Training session'?'Day '+(i+1)+(titles[i]==='Training session'?'':' · '+titles[i]):titles[i],
            next:week.id===next.id&&s.view.nextSession?.session?.dayId===d.dayId,
            sets:rows.reduce((n,x)=>n+x.sets,0),minutes:Number.isFinite(seconds)?Math.round(seconds/60):null,limitMinutes:Number.isFinite(limit)?Math.round(limit/60):plan.preferences?.minutes??null,
            hits:dayHits([{dayId:d.dayId,exercises:[...d.exercises,...mine.map(x=>({exerciseId:x.lift.exerciseId,sets:x.row.sets}))]}],catalog),
            equipment:equipmentView(plan,gear,week,d,catalog),rows};
    });
    const blocks=[...new Set(plan.weeks.map(w=>w.blockId))].map((id,i)=>{const ws=plan.weeks.filter(w=>w.blockId===id);
        return {id,n:i+1,title:phaseTitle(ws[0].phase),from:ws[0].absoluteWeek,to:ws.at(-1).absoluteWeek};});
    return {status:'program_editor_ready',planId:plan.id,name:plan.preferences?.name??'Program',blocks,
        weeks:plan.weeks.map(w=>({id:w.id,week:w.absoluteWeek,blockId:w.blockId,phase:phaseTitle(w.phase),deload:w.phase==='recovery',status:w.status,
            next:w.id===next.id,sets:w.sessions.reduce((n,d)=>n+d.exercises.reduce((m,e)=>m+e.sets,0),0)})),
        weekId:week.id,week:week.absoluteWeek,phase:phaseTitle(week.phase),
        // Why nothing on this week can change, in the lifter's words; null when it can.
        locked:locked?'Finish your workout to change the program.':week.status!=='planned'?'Week '+week.absoluteWeek+' is '+(week.status==='completed'?'done':'under way')+', so its lifts stay as they are. Changes start with a later week.':null,
        // The week under way, when the page opens on the one after it.
        underWay:!locked&&week.status==='planned'&&next!==week&&next.status!=='planned'&&next.absoluteWeek===week.absoluteWeek-1?next.absoluteWeek:null,
        workoutOpen:locked,
        days};
}

// ---- changes ----
const at=async(session,{weekId,dayId,slotId})=>{
    const s=await session.read(),plan=s?.view?.plan,week=plan?.weeks.find(w=>w.id===weekId),day=week?.sessions.find(d=>d.dayId===dayId),row=day?.exercises.find(e=>e.slotId===slotId);
    if(s?.selectionLocked||s?.view?.activeWorkout)return {refused:'ACTIVE_WORKOUT_LOCK'};
    if(!row||week.status!=='planned')return {refused:'NOT_A_PLANNED_LIFT'};
    return {s,plan,week,day,row,name:exerciseName(s,row.exerciseId)};
};
const no=(reason,why)=>({status:'program_not_changed',reason,why:cap(why??editorWhy(reason))+'.'});
async function accept(session,r,extra){
    const a=await session.acceptPlanSettings({accepted:true,fingerprint:r.approvalFingerprint});
    if(a?.status!=='transaction_committed')return no(a?.reason??a?.status??'REFUSED');
    const s=await session.read(),u=await session.readPlanUndo({workspaceRevision:s.workspaceRevision});
    return {status:'program_changed',operationId:u?.status==='plan_undo_available'?u.operationId:null,...extra};
}
const field=op=>({edit_program_prescription:'prescriptionEdit',edit_program_rest:'restEdit',reorder_exercises:'exerciseOrder'})[op];
// Up to 32 single-week steps as one save. A step the engine refuses drops its
// whole week, which stays as planned; the rest is reviewed again.
async function saveWeeks(session,plan,items,label){
    const kept=[];
    for(let left=items.filter(x=>x.steps.length);left.length;){
        while(left.reduce((n,x)=>n+x.steps.length,0)>32){const x=left.at(-1);kept.push({week:x.week,why:'too many changes for one save'});left=left.slice(0,-1);}
        if(!left.length)break;
        const steps=left.flatMap(x=>x.steps),s=await session.read(),one=steps.length===1;
        const r=await session.reviewPlanSettings({workspaceRevision:s.workspaceRevision,...(one?{kind:steps[0].operation,[field(steps[0].operation)]:steps[0][field(steps[0].operation)]}:
            {kind:'edit_program_batch',batchEdits:steps})});
        if(r?.status==='operation_review')return accept(session,r,{label,weeks:left.map(x=>x.week).sort((a,b)=>a-b),kept:kept.sort((a,b)=>a.week-b.week)});
        let k=0;const i=r?.reason==='PROGRAM_BATCH_STEP_UNRESOLVED'&&Number.isInteger(r.detail?.index)?r.detail.index:one?0:null;
        // A plan the batch can't hold (an older shape) saves this week alone.
        if(i===null){if(left.length===1)return no(r?.reason??'REFUSED',limitWhy(r,plan));
            for(const x of left.slice(1))kept.push({week:x.week,why:editorWhy(r?.reason)});left=left.slice(0,1);
            if(left[0].steps.length>1)return no(r?.reason??'REFUSED',limitWhy(r,plan));continue;}
        const bad=left.find(x=>(k+=x.steps.length)>i),d=one?r:{reason:r.detail.reason,detail:r.detail.detail};
        kept.push({week:bad.week,why:limitWhy(d,plan),reason:d.reason});left=left.filter(x=>x!==bad);
    }
    return kept.length?{...no(kept[0].reason??'KEPT_AS_PLANNED',kept[0].why),kept}:no('NOTHING_TO_CHANGE','Already set that way');
}
const weeksFor=(x,scope)=>scope==='week'?[x.week]:plannedBlock(x.plan,x.week).filter(w=>w.absoluteWeek>=x.week.absoluteWeek);
const rowIn=(w,x)=>{const d=w.sessions.find(q=>q.dayId===x.day.dayId),e=d?.exercises.find(q=>q.slotId===x.row.slotId);return e?.exerciseId===x.row.exerciseId?{d,e}:null;};

// Sets, reps, effort (RIR) and rest. scope 'block': this week to the block's
// end, where sets and RIR move by the same amount in each week (a deload keeps
// its lower sets) and reps and rest are the same; 'week': this week only.
export async function setProgramTargets(session,{scope='block',sets,reps,rir,restSeconds,...where}={}){
    const x=await at(session,where);if(x.refused)return no(x.refused);
    const p0=x.row.prescription,items=[];
    for(const w of weeksFor(x,scope)){
        const q=rowIn(w,x);if(!q)continue;
        const p=q.e.prescription,to={sets:sets==null?q.e.sets:q.e.sets+sets-x.row.sets,reps:reps?[...reps]:[...p.reps],rir:rir==null?p.rir:Math.max(0,p.rir+rir-p0.rir)},id={weekId:w.id,dayId:q.d.dayId,slotId:q.e.slotId},steps=[];
        if(to.sets!==q.e.sets||!same(to.reps,p.reps)||to.rir!==p.rir)steps.push({operation:'edit_program_prescription',prescriptionEdit:{...id,...to}});
        if(restSeconds!=null&&restSeconds!==p.restSeconds)steps.push({operation:'edit_program_rest',restEdit:{...id,restSeconds}});
        items.push({week:w.absoluteWeek,steps});
    }
    return saveWeeks(session,x.plan,items,x.name+' updated');
}
// Drag a lift to another place in its day (to: 0-based), this week to the
// block's end. It moves past accessories only, one place at a time in the
// engine, as one save.
export async function moveProgramLift(session,{to,scope='block',...where}={}){
    const x=await at(session,where);if(x.refused)return no(x.refused);
    const from=x.day.exercises.indexOf(x.row),over=x.day.exercises[to]?.slotId,items=[];
    if(!over||from===to)return no('NOTHING_TO_CHANGE','Already in that place');
    for(const w of weeksFor(x,scope)){
        const q=rowIn(w,x);if(!q)continue;
        const a=q.d.exercises.indexOf(q.e),b=q.d.exercises.findIndex(e=>e.slotId===over);if(b<0||a===b)continue;
        items.push({week:w.absoluteWeek,steps:Array.from({length:Math.abs(b-a)},()=>({operation:'reorder_exercises',
            exerciseOrder:{weekId:w.id,dayId:q.d.dayId,slotId:q.e.slotId,direction:b>a?1:-1}}))});
    }
    return saveWeeks(session,x.plan,items,x.name+' moved');
}
// What can take a lift's place for the rest of the block, best match first,
// with only lifts the default gym has the equipment for.
export async function programSwapOptions(session,where={}){
    const x=await at(session,where);if(x.refused)return {status:'swap_options_unavailable',reason:x.refused,why:cap(editorWhy(x.refused))+'.',options:[]};
    const r=await session.readExerciseAlternatives({workspaceRevision:x.s.workspaceRevision,weekId:x.week.id,dayId:x.day.dayId,slotId:x.row.slotId});
    if(r?.status!=='swap_review_ready')return {status:'swap_options_unavailable',reason:r?.reason??'SWAP_REFUSED',why:cap(editorWhy(r?.reason))+'.',options:[]};
    const gear=await defaultGear(session,x.s),byId=new Map(EXERCISES.map(e=>[e.id,e])),last=await lastSets(session,x.s,r.candidates.map(c=>c.exerciseId));
    return {status:'swap_options_ready',slotId:x.row.slotId,name:x.name,
        options:r.candidates.filter(c=>!gear||!byId.has(c.exerciseId)||gearAllows(byId.get(c.exerciseId),gear)).map(c=>{const ex=byId.get(c.exerciseId);
            return {exerciseId:c.exerciseId,name:exerciseName(x.s,c.exerciseId),muscle:mainMuscle(ex),kind:ex?.flags?.compound?'compound':'isolation',
                sets:c.preservedWorkingSets,last:last.get(c.exerciseId)??null};})};
}
export async function swapProgramLift(session,{exerciseId,...where}={}){
    const x=await at(session,where);if(x.refused)return no(x.refused);
    const r=await session.reviewSavedExerciseSwap({workspaceRevision:x.s.workspaceRevision,weekId:x.week.id,dayId:x.day.dayId,slotId:x.row.slotId,exerciseId});
    if(r?.status!=='operation_review')return no(r?.reason??r?.status??'SWAP_REFUSED',limitWhy(r,x.plan));
    return accept(session,r,{label:x.name+' → '+exerciseName(x.s,exerciseId),weeks:[...new Set((r.proposal?.diff??[]).map(d=>d.week).filter(Boolean))].sort((a,b)=>a-b),kept:[]});
}
// Hands a lift's sets, reps and effort for one week back to the program.
export async function resetProgramTargets(session,where={}){
    const x=await at(session,where);if(x.refused)return no(x.refused);
    const r=await session.reviewPlanSettings({workspaceRevision:x.s.workspaceRevision,kind:'reset_program_prescription',prescriptionReset:{weekId:x.week.id,dayId:x.day.dayId,slotId:x.row.slotId}});
    if(r?.status!=='operation_review')return no(r?.reason??r?.status??'REFUSED',limitWhy(r,x.plan));
    return accept(session,r,{label:x.name+' back to automatic',weeks:[x.week.absoluteWeek],kept:[]});
}
