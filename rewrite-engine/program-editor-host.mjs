// The program editor both apps show: one page per week with its days, what
// each day trains, and each lift with its last set, its progression and what
// can be changed about it, plus the calls behind its buttons. The web calls
// these directly, Android through the shared host. Every change is an ordinary
// engine review accepted in the same call (the button is the lifter's
// acceptance), for the weeks still to come, with one Undo (undoPlanChange).
// A week the engine won't change stays as planned and is reported.
import {changeableMainLift,mainLiftOnDay,mainLiftVersions,mainLiftVersionsIn} from './main-lift-versions.mjs';
import {manualProgramPrescriptionBounds,personalExerciseOrderEditable} from './prescription-policy.mjs';
import {programRestEditable} from './plan-operations.mjs';
import {ownTargets} from './exercise-alternatives.mjs';
import {mainLift} from './today-swap.mjs';
import {planCustomCatalog} from './custom-exercise-catalog.mjs';
import {ownLiftRow} from './own-lifts.mjs';
import {sessionAsDone} from './done-lifts.mjs';
import {weekSwapDayOpen,sessionWithWeekEdits,sessionWithWeekSwap} from './week-swaps.mjs';
import {weekMuscles} from './editor-muscles.mjs';
import {LABEL,ORDER,muscleDose} from './muscle-parts.mjs';
import {primaryRegions} from './exercise-groups.mjs';
import {GEAR_GROUPS,gearAllows,gymGear} from './gym-gear.mjs';
import {exerciseName,sessionTitle,phaseTitle,methodKey,AMPLIFIER_NAMES,effortText} from './today-view.mjs';
import {catalogExerciseEligible,displayName,movementOf} from './catalog-contract.mjs';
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
    UNPROTECTED_PLANNED_HYPERTROPHY_SLOT_REQUIRED:'main lifts and lifts set by hand can\'t be replaced here',
    AUTOMATIC_SWAP_AUDIT_UNRESOLVED:'it wouldn\'t fit that day\'s time or barbell limit',
    AUTOMATIC_SWAP_DOSE_CHANGE_REQUIRES_REVIEW:'it would take weekly sets away from a muscle',
    DOSE_REDUCTION_REQUIRES_REVIEW:'the rest of the program would train a muscle too little with it',PROTECTED_SLOT_CHANGED:'the rest of the program couldn\'t stay as planned with it',
    ACTIVE_WORKOUT_LOCK:'finish your workout first',ONE_WEEK_SWAP_PER_WORKOUT:'a workout this week takes one swap, and that day already has one',
    SESSION_SUBSTITUTION_DOSE_OR_TIME_REFUSED:'it would change that day\'s sets or time',SESSION_SUBSTITUTION_CANDIDATE_INELIGIBLE:'it isn\'t a swap the engine offers there',
    SESSION_SUBSTITUTION_ORDINARY_PLANNED_SLOT_REQUIRED:'this week\'s phase keeps its lifts',
    MAIN_LIFT:'main lifts are changed in Main lifts',PAIRED_LIFT:'it\'s paired with another lift; unpair it first',
    SAME_LIFT_ON_DAY:'that day already has this lift or one just like it',LAST_LIFT_OF_DAY:'it\'s the only lift left that day',
    NOTHING_TO_CHANGE:'already that way',NO_WEEK_TO_CHANGE:'no week still to come has it',SWAP_VIEW_STALE_OR_ACTIVE:'finish your workout first'});
export const editorWhy=r=>WHY[r]??words(r);
const limitWhy=(r,plan)=>{if(/RETAINED_SET_BOUND_CONFLICT/.test(JSON.stringify(r?.detail??null)))return 'that is more sets than this lift can have in a workout';
    // Built again with it, a week can't give another muscle its sets any more.
    const short=/"absoluteWeek":(\d+),"result":\{"status":"search_unresolved","reason":"MINIMUM_DOSE_UNRESOLVED"/.exec(JSON.stringify(r?.detail??null));
    if(short)return 'week '+short[1]+' would have no room left for another muscle\'s weekly minimum';
    const t=(r?.detail?.issues??[]).find(x=>/^TIME:/.test(x));
    return t?'the workout would run past your '+(plan?.preferences?.minutes?plan.preferences.minutes+'-minute ':'')+'session length':editorWhy(r?.reason??r?.status);};

const catalogFor=(plan,screen)=>[...(planCustomCatalog(plan,EXERCISES)??EXERCISES),
    ...(screen?.personalExerciseLibrary??[]).map(x=>x.entry).filter(e=>e&&!EXERCISES.some(x=>x.id===e.id))];
const plannedBlock=(plan,week)=>plan.weeks.filter(w=>w.blockId===week.blockId&&w.status==='planned');
const cap=s=>s.charAt(0).toUpperCase()+s.slice(1);

// The muscle a lift is for, by the names the volume views use.
export function mainMuscle(ex){
    return LABEL[primaryRegions(ex)[0]]??null;
}
// What a day trains: direct sets per muscle (sets of lifts that train it as a
// main muscle), biggest first, as Today and Plan count them (Haiden's audit,
// Dec 29), with the lifts behind each number. Back shows as its parts.
function dayHits(sessions,catalog){
    const dose=muscleDose({sessions},catalog);
    const hits=ORDER.filter(k=>dose[k]?.direct>=.5).map(k=>({muscle:k,label:LABEL[k],sets:dose[k].direct,
        from:dose[k].lifts.filter(l=>l.direct).map(l=>({exerciseId:l.exerciseId,name:l.name,sets:l.sets,credit:l.credit,counts:r1(l.sets*l.credit),direct:l.direct}))}))
        .sort((a,b)=>b.sets-a.sets);
    const most=hits[0]?.sets??0;
    return hits.map(h=>({...h,strong:h.sets>=most*.6}));
}
// The best working set of each lift's most recent workout.
export async function lastSets(session,screen,ids){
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
export async function defaultGear(session,screen){
    const d=await session.readGymDashboard?.({workspaceRevision:screen.workspaceRevision}),r=d?.registry;
    return d?.status==='gym_registry_ready'?gymGear(r.gyms.find(g=>g.id===r.defaultGymId)):null;
}
function rowView({screen,plan,week,day,e,i,catalog,locked,last}){
    const ex=catalog.find(x=>x.id===e.exerciseId),p=e.prescription,groups=day.executionGroups??[];
    const gi=groups.findIndex(g=>g.optionIds.includes(e.slotId)),pair=gi<0?null:String.fromCharCode(65+gi)+(groups[gi].optionIds.indexOf(e.slotId)+1);
    const planned=!locked&&week.status==='planned',b=planned?manualProgramPrescriptionBounds(week,day,e,catalog):null;
    const key=methodKey(p),scheme=p.percentageProtocol?.scheme??null;
    const isMain=mainLift(e);
    // Your own sets and reps go with the lift when it moves.
    const move=planned&&!groups.length&&(personalExerciseOrderEditable(week,day,e,catalog)||
        p.role==='hypertrophy_isolation'&&!!b&&!plan.customCatalogSnapshots&&!!e.userOwned&&!!e.reviewedPrescription);
    return {slotId:e.slotId,exerciseId:e.exerciseId,name:exerciseName(screen,e.exerciseId),n:i+1,pair,mainLift:isMain,
        muscle:mainMuscle(ex),kind:ex?.flags?.compound?'compound':'isolation',last:last.get(e.exerciseId)??null,bodyweight:!!ex?.flags?.bodyweight,
        sets:e.sets,reps:[...p.reps],rir:p.rir,restSeconds:p.restSeconds,amplifier:AMPLIFIER_NAMES[p.advancedTechnique?.type]??null,effort:effortText(p),
        progression:{method:key,label:scheme?'Percentage':METHOD_SHORT[key]??cap(words(key)),chosenBy:p.progressionSelection?.source==='manual'?'you':'program'},
        yours:!!(e.reviewedPrescription||e.userOwned),own:false,
        can:{targets:b?{sets:b.sets,reps:b.reps,rir:b.rir,effortOnly:!!b.effortOnly}:null,
            rest:planned&&programRestEditable(week,day,e,catalog,plan)?(p.role==='hypertrophy_compound'?[150,300]:[90,180]):null,
            move,swap:planned&&!!day&&mainLiftVersionsIn(plan,week,day.dayId,e).length>0||planned&&['hypertrophy_isolation','hypertrophy_compound'].includes(p.role)&&(!e.userOwned||ownTargets(e))&&!e.protected&&(!p.advancedTechnique||p.techniqueContext?.source==='automatic'),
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
    // The week under way as its days will be done: a day still to come takes the
    // week's swaps and edits (week-swaps.mjs), as Today, Plan and the workout show it.
    // A day done has the lifts it was done with (done-lifts.mjs).
    const shown=week.status==='issued'?week.sessions.map(d=>sessionAsDone(plan,week,sessionWithWeekSwap(plan,week,d,EXERCISES),s.view.doneLifts,catalog)):week.sessions;
    // A week not yet started is the program itself, where a lift swapped for the
    // next workout alone stays: its row says what that workout has instead.
    const onceOf=(d,e)=>{if(week.status!=='planned')return null;
        const x=sessionWithWeekSwap(plan,week,d,EXERCISES).exercises.find(q=>q.slotId===e.slotId);return x&&x.exerciseId!==e.exerciseId?exerciseName(s,x.exerciseId):null;};
    const last=await lastSets(session,s,new Set(shown.flatMap(d=>[...d.exercises.map(e=>e.exerciseId),...own(d).map(x=>x.lift.exerciseId)])));
    const gear=await defaultGear(session,s),titles=shown.map(sessionTitle);
    const days=shown.map((d,i)=>{
        const mine=own(d),seconds=week.audit?.days?.find(x=>x.dayId===d.dayId)?.seconds,limit=week.constructionLimits?.days?.find(x=>x.dayId===d.dayId)?.maximumSeconds;
        const rows=[...d.exercises.map((e,k)=>({...rowView({screen:s,plan,week,day:d,e,i:k,catalog,locked,last}),once:onceOf(d,e)})),
            ...mine.map(({lift,row},k)=>({slotId:lift.slotId,exerciseId:lift.exerciseId,name:displayName(catalog.find(e=>e.id===lift.exerciseId))??exerciseName(s,lift.exerciseId),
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
    const whyLocked=locked?'Finish your workout to change the program.':week.status==='completed'?'Week '+week.absoluteWeek+' is done, so its lifts stay as they are. Changes start with a later week.':
            week.status!=='planned'?'Week '+week.absoluteWeek+' is under way. Change week '+(week.absoluteWeek+1)+' and its days still to come take the change too.':null;
    return {status:'program_editor_ready',planId:plan.id,name:plan.preferences?.name??'Program',blocks,
        canAppend:!locked&&!plan.continuous&&plan.constructionRecipe?.kind==='automatic'&&blocks.length<8&&plan.weeks.length<104&&
            !plan.constructionRecipe.input.reviewedTopologyEdits&&!plan.customCatalogSnapshots,
        weeks:plan.weeks.map(w=>({id:w.id,week:w.absoluteWeek,blockId:w.blockId,phase:phaseTitle(w.phase),deload:w.phase==='recovery',status:w.status,
            next:w.id===next.id,sets:w.sessions.reduce((n,d)=>n+d.exercises.reduce((m,e)=>m+e.sets,0),0)})),
        weekId:week.id,week:week.absoluteWeek,phase:phaseTitle(week.phase),
        // The week as Today and Plan count it: within its block (Haiden's audit, Dec 29).
        block:blocks.findIndex(b=>b.id===week.blockId)+1,weekInBlock:week.weekInBlock,blockWeeks:plan.weeks.filter(w=>w.blockId===week.blockId).length,
        // Why nothing on this week can change, in the lifter's words; null when it can.
        locked:whyLocked,
        // The week under way, when the page opens on the one after it.
        underWay:!locked&&week.status==='planned'&&next!==week&&next.status!=='planned'&&next.absoluteWeek===week.absoluteWeek-1?next.absoluteWeek:null,
        workoutOpen:locked,
        // Program lifts can be moved to another day or taken out in place (programLiftMoves)
        // only while a program of one block is untouched; Change anything does the rest.
        // Haiden, Dec 30: on a cycle too, and after any change (plan-lift-edits.mjs).
        moves:!locked,
        // Each muscle's week, with the lifts behind it (editor-muscles.mjs).
        muscles:weekMuscles({plan,week,days,catalog,locked:whyLocked}),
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
// Weeks without the lift come in as kept.
// must: the week on screen; when it can't take the change, no other week gets it.
async function saveWeeks(session,plan,items,label,kept=[],must=null){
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
        if(bad.week===must)return no(d.reason??'REFUSED',limitWhy(d,plan));
        kept.push({week:bad.week,why:limitWhy(d,plan),reason:d.reason});left=left.filter(x=>x!==bad);
    }
    return kept.length?{...no(kept[0].reason??'KEPT_AS_PLANNED',kept[0].why),kept}:no('NOTHING_TO_CHANGE','Already set that way');
}
const weeksFor=(x,scope)=>scope==='week'?[x.week]:plannedBlock(x.plan,x.week).filter(w=>w.absoluteWeek>=x.week.absoluteWeek);
const MISSING='the lift isn\'t in that day then';
const rowIn=(w,x)=>{const d=w.sessions.find(q=>q.dayId===x.day.dayId),e=d?.exercises.find(q=>q.slotId===x.row.slotId);return e?.exerciseId===x.row.exerciseId?{d,e}:null;};

// Sets, reps, effort (RIR) and rest. scope 'block': this week to the block's
// end, where sets and RIR move by the same amount in each week (a deload keeps
// its lower sets) and reps and rest are the same; 'week': this week only.
export async function setProgramTargets(session,{scope='block',sets,reps,rir,restSeconds,...where}={}){
    const x=await at(session,where);if(x.refused)return no(x.refused);
    const p0=x.row.prescription,items=[],kept=[];
    for(const w of weeksFor(x,scope)){
        const q=rowIn(w,x);if(!q){kept.push({week:w.absoluteWeek,why:MISSING});continue;}
        const p=q.e.prescription,to={sets:sets==null?q.e.sets:q.e.sets+sets-x.row.sets,reps:reps?[...reps]:[...p.reps],rir:rir==null?p.rir:Math.max(0,p.rir+rir-p0.rir)},id={weekId:w.id,dayId:q.d.dayId,slotId:q.e.slotId},steps=[];
        if(restSeconds!=null&&restSeconds!==p.restSeconds)steps.push({operation:'edit_program_rest',restEdit:{...id,restSeconds}}); // before the targets, which take the rest as it stands
        if(to.sets!==q.e.sets||!same(to.reps,p.reps)||to.rir!==p.rir)steps.push({operation:'edit_program_prescription',prescriptionEdit:{...id,...to}});
        items.push({week:w.absoluteWeek,steps});
    }
    const done=await saveWeeks(session,x.plan,items,x.name+' updated',kept,x.week.absoluteWeek);
    if(scope==='week'||done.status!=='program_changed')return done;
    // Haiden, Dec 29: "The edited program still doesn't match". The days still
    // to come in the week under way take the new targets too (week-swaps.mjs).
    return withThisWeek(done,await thisWeek(session,x,(w,d,e)=>{const p=e.prescription;
        return {action:'targets',weekId:w.id,dayId:d.dayId,slotId:e.slotId,sets:sets==null?e.sets:Math.max(1,e.sets+sets-x.row.sets),
            reps:reps?[...reps]:[...p.reps],rir:rir==null?p.rir:Math.max(0,p.rir+rir-p0.rir),restSeconds:restSeconds??p.restSeconds};}));
}
// Drag a lift to another place in its day (to: 0-based), this week to the
// block's end. It moves past accessories only, one place at a time in the
// engine, as one save.
export async function moveProgramLift(session,{to,scope='block',...where}={}){
    const x=await at(session,where);if(x.refused)return no(x.refused);
    const from=x.day.exercises.indexOf(x.row),over=x.day.exercises[to]?.slotId,items=[],kept=[];
    if(!over||from===to)return no('NOTHING_TO_CHANGE','Already in that place');
    for(const w of weeksFor(x,scope)){
        const q=rowIn(w,x);if(!q){kept.push({week:w.absoluteWeek,why:MISSING});continue;}
        const a=q.d.exercises.indexOf(q.e),b=q.d.exercises.findIndex(e=>e.slotId===over);if(b<0){kept.push({week:w.absoluteWeek,why:'the lift it changed places with isn\'t in that day then'});continue;}if(a===b)continue;
        items.push({week:w.absoluteWeek,steps:Array.from({length:Math.abs(b-a)},()=>({operation:'reorder_exercises',
            exerciseOrder:{weekId:w.id,dayId:q.d.dayId,slotId:q.e.slotId,direction:b>a?1:-1}}))});
    }
    const done=await saveWeeks(session,x.plan,items,x.name+' moved',kept);
    if(scope==='week'||done.status!=='program_changed')return done;
    // The days still to come in the week under way take the new order too.
    // The day's order as the week just changed now has it, where it holds the same lifts.
    const moved=(await session.read())?.view?.plan?.weeks.find(w=>w.id===x.week.id)?.sessions.find(d=>d.dayId===x.day.dayId)?.exercises.map(q=>q.slotId)??[];
    return withThisWeek(done,await thisWeek(session,x,(w,d)=>{
        const ids=d.exercises.map(q=>q.slotId);
        return moved.length===ids.length&&ids.every(id=>moved.includes(id))?{action:'order',weekId:w.id,dayId:d.dayId,order:[...moved]}:null;}));
}
// What can take a lift's place for the rest of the block, best match first,
// with only lifts the default gym has the equipment for.
export async function programSwapOptions(session,where={}){
    const x=await at(session,where);if(x.refused)return {status:'swap_options_unavailable',reason:x.refused,why:cap(editorWhy(x.refused))+'.',options:[]};
    if(changeableMainLift(x.plan,x.row))return {status:'swap_options_ready',slotId:x.row.slotId,name:x.name,mainLift:true,
        options:await mainLiftOptions(session,x.s,x.week,x.day,x.row)};
    const r=await session.readExerciseAlternatives({workspaceRevision:x.s.workspaceRevision,weekId:x.week.id,dayId:x.day.dayId,slotId:x.row.slotId});
    if(r?.status!=='swap_review_ready')return {status:'swap_options_unavailable',reason:r?.reason??'SWAP_REFUSED',why:cap(editorWhy(r?.reason))+'.',options:[]};
    const gear=await defaultGear(session,x.s),byId=new Map(EXERCISES.map(e=>[e.id,e])),last=await lastSets(session,x.s,r.candidates.map(c=>c.exerciseId));
    return {status:'swap_options_ready',slotId:x.row.slotId,name:x.name,
        options:r.candidates.filter(c=>!gear||!byId.has(c.exerciseId)||gearAllows(byId.get(c.exerciseId),gear)).map(c=>{const ex=byId.get(c.exerciseId);
            return {exerciseId:c.exerciseId,name:exerciseName(x.s,c.exerciseId),muscle:mainMuscle(ex),kind:ex?.flags?.compound?'compound':'isolation',
                sets:c.preservedWorkingSets,last:last.get(c.exerciseId)??null};})};
}
// The other versions of a main lift this gym can do, for the same day.
export async function mainLiftOptions(session,s,week,day,row){
    const gear=await defaultGear(session,s),byId=new Map(EXERCISES.map(e=>[e.id,e])),taken=new Set(day.exercises.map(e=>e.exerciseId));
    const ids=mainLiftVersionsIn(s.view.plan,week,day.dayId,row).filter(id=>!taken.has(id)&&(!gear||gearAllows(byId.get(id),gear))),last=await lastSets(session,s,ids);
    return ids.map(id=>({exerciseId:id,name:exerciseName(s,id),equipment:[...(byId.get(id).equipment??[])],muscle:mainMuscle(byId.get(id)),
        kind:'compound',sets:row.sets,last:last.get(id)??null}));
}
// A main lift changed to another version of it: every week still to come in
// the program, its strength blocks too, and this week's day when it is still
// to be done. The other lifts stay as they are.
async function changeProgramMainLift(session,x,exerciseId){
    const first=x.plan.weeks.find(w=>w.blockId===x.week.blockId&&w.status==='planned');
    const r=await session.reviewReconstruction({workspaceRevision:x.s.workspaceRevision,operation:'refresh',fromWeekId:first.id,mainLift:{dayId:x.day.dayId,from:x.row.exerciseId,to:exerciseId}});
    if(r?.status!=='operation_review')return no(r?.reason??r?.status??'SWAP_REFUSED',r?.reason==='CONSTRUCTION_UNRESOLVED'?'the program can\'t be kept whole with that lift':limitWhy(r,x.plan));
    const done=await accept(session,r,{label:x.name+' → '+exerciseName(x.s,exerciseId),weeks:[],kept:[]});
    if(done.status!=='program_changed')return done;
    const plan=(await session.read())?.view?.plan,later=plan.weeks.filter(w=>w.absoluteWeek>=first.absoluteWeek&&w.status==='planned'&&w.sessions.some(d=>d.dayId===x.day.dayId));
    const has=w=>w.sessions.find(d=>d.dayId===x.day.dayId).exercises.some(e=>e.exerciseId===exerciseId);
    done.weeks=later.filter(has).map(w=>w.absoluteWeek);
    done.kept=later.filter(w=>!has(w)).map(w=>({week:w.absoluteWeek,why:'peak weeks keep '+x.name+', the lift they build to'}));
    const w=plan?.weeks.find(q=>q.status==='issued'&&q.blockId===first.blockId),d=w?.sessions.find(q=>q.dayId===x.day.dayId);
    const row=d&&weekSwapDayOpen(plan,w,d.dayId)?mainLiftOnDay(sessionWithWeekSwap(plan,w,d,EXERCISES),x.row.slotId,x.row.exerciseId):null;
    if(!row||row.exerciseId===exerciseId)return done;
    const s=await session.read(),v=await session.reviewPlanSettings({workspaceRevision:s.workspaceRevision,kind:'edit_week_swaps',weekSwapEdit:{action:'set',weekId:w.id,dayId:d.dayId,slotId:row.slotId,exerciseId}});
    const a=v?.status==='operation_review'?await session.acceptPlanSettings({accepted:true,fingerprint:v.approvalFingerprint}):null;
    return a?.status==='transaction_committed'?{...done,weeks:[w.absoluteWeek,...done.weeks],thisWeek:[sessionTitle(d)],operationId:null}:
        {...done,kept:[...done.kept,{week:w.absoluteWeek,why:'on '+sessionTitle(d)+', '+editorWhy(v?.reason??a?.reason??'REFUSED')}]};
}
export async function swapProgramLift(session,{exerciseId,...where}={}){
    const x=await at(session,where);if(x.refused)return no(x.refused);
    if(changeableMainLift(x.plan,x.row))return mainLiftVersions(x.row.exerciseId).includes(exerciseId)?changeProgramMainLift(session,x,exerciseId):no('SWAP_REFUSED');
    const r=await session.reviewSavedExerciseSwap({workspaceRevision:x.s.workspaceRevision,weekId:x.week.id,dayId:x.day.dayId,slotId:x.row.slotId,exerciseId});
    if(r?.status!=='operation_review')return no(r?.reason??r?.status??'SWAP_REFUSED',limitWhy(r,x.plan));
    const done=await accept(session,r,{label:x.name+' → '+exerciseName(x.s,exerciseId),weeks:[...new Set((r.proposal?.diff??[]).map(d=>d.week).filter(Boolean))].sort((a,b)=>a-b),kept:[]});
    if(done.status!=='program_changed')return done;
    // Haiden, Dec 28: a swap also changes the days not done yet in the week
    // under way. Each such day takes it when its workout starts (week-swaps.mjs).
    const now=await swapThisWeek(session,x,exerciseId);
    if(!now.days.length&&!now.kept.length)return done;
    return {...done,weeks:now.days.length?[now.week,...done.weeks]:done.weeks,thisWeek:now.days,kept:[...now.kept,...done.kept],
        // Undo takes back only the engine's last change, so a swap made in two places has none.
        operationId:now.days.length?null:done.operationId};
}
// The same swap for each day still to come in the week under way that holds the lift.
async function swapThisWeek(session,x,exerciseId){
    const plan=(await session.read())?.view?.plan,w=plan?.weeks.find(q=>q.status==='issued'&&q.blockId===x.week.blockId&&q.absoluteWeek<x.week.absoluteWeek);
    const days=[],kept=[];
    if(!w)return {days,kept};
    for(const d of w.sessions){
        // The lift as this day will do it (a swap made for it this week
        // already), so a lift swapped again is found (Haiden, Dec 29).
        const shown=sessionWithWeekSwap(plan,w,d,EXERCISES).exercises.find(e=>e.slotId===x.row.slotId);
        const row=[x.row.exerciseId,exerciseId].includes(shown?.exerciseId)?d.exercises.find(e=>e.slotId===x.row.slotId):null;
        if(!row||!weekSwapDayOpen(plan,w,d.dayId))continue;
        const s=await session.read(),r=await session.reviewPlanSettings({workspaceRevision:s.workspaceRevision,kind:'edit_week_swaps',
            weekSwapEdit:{action:'set',weekId:w.id,dayId:d.dayId,slotId:row.slotId,exerciseId}});
        const a=r?.status==='operation_review'?await session.acceptPlanSettings({accepted:true,fingerprint:r.approvalFingerprint}):null;
        if(a?.status==='transaction_committed')days.push(sessionTitle(d));
        else kept.push({week:w.absoluteWeek,why:'on '+sessionTitle(d)+', '+editorWhy(r?.reason??a?.reason??'REFUSED')});
    }
    return {week:w.absoluteWeek,days,kept};
}
// The same change for each day still to come in the week under way (the
// block's week before the one changed) that holds the lift, as that day will
// be done (its earlier edits made): edit(week,day,row) is the week edit.
async function thisWeek(session,x,edit){
    const plan=(await session.read())?.view?.plan,w=plan?.weeks.find(q=>q.status==='issued'&&q.blockId===x.week.blockId&&q.absoluteWeek<x.week.absoluteWeek);
    const days=[],kept=[];
    if(!w)return {days,kept};
    for(const d0 of w.sessions){
        if(!weekSwapDayOpen(plan,w,d0.dayId))continue;
        const cur=(await session.read())?.view?.plan??plan,d=sessionWithWeekEdits(cur,w,d0);
        // Found as the day will do it (swapped this week or not); the edit is for the lift planned there.
        const shown=sessionWithWeekSwap(cur,w,d0,EXERCISES).exercises.find(q=>q.slotId===x.row.slotId);
        const e=shown?.exerciseId===x.row.exerciseId?d.exercises.find(q=>q.slotId===x.row.slotId):null;
        const q=e?edit(w,d,e):null;
        if(!q)continue;
        const s=await session.read(),r=await session.reviewPlanSettings({workspaceRevision:s.workspaceRevision,kind:'edit_week_swaps',weekSwapEdit:q});
        if(r?.status==='operation_unchanged')continue;
        const a=r?.status==='operation_review'?await session.acceptPlanSettings({accepted:true,fingerprint:r.approvalFingerprint}):null;
        if(a?.status==='transaction_committed')days.push(sessionTitle(d));
        else kept.push({week:w.absoluteWeek,why:'on '+sessionTitle(d)+', '+editorWhy(r?.reason??a?.reason??'REFUSED')});
    }
    return {week:w.absoluteWeek,days,kept};
}
const withThisWeek=(done,now)=>!now.days.length&&!now.kept.length?done:{...done,weeks:now.days.length?[now.week,...done.weeks]:done.weeks,
    thisWeek:now.days,kept:[...now.kept,...done.kept],operationId:now.days.length?null:done.operationId};
// Hands a lift's sets, reps and effort for one week back to the program.
export async function resetProgramTargets(session,where={}){
    const x=await at(session,where);if(x.refused)return no(x.refused);
    const r=await session.reviewPlanSettings({workspaceRevision:x.s.workspaceRevision,kind:'reset_program_prescription',prescriptionReset:{weekId:x.week.id,dayId:x.day.dayId,slotId:x.row.slotId}});
    if(r?.status!=='operation_review')return no(r?.reason??r?.status??'REFUSED',limitWhy(r,x.plan));
    return accept(session,r,{label:x.name+' back to automatic',weeks:[x.week.absoluteWeek],kept:[]});
}

// ---- pairs, and lifts added, moved or removed ----
const PAIR={superset:'Superset · alternate sets',ordered_sequence:'One after the other'};
const dayLabels=week=>{const t=week.sessions.map(sessionTitle);return week.sessions.map((d,i)=>t.filter(x=>x===t[i]).length>1||t[i]==='Training session'?'Day '+(i+1)+(t[i]==='Training session'?'':' · '+t[i]):t[i]);};
async function review(session,x,req,check){
    const r=await session.reviewPlanSettings({workspaceRevision:x.s.workspaceRevision,...req});
    if(r?.status!=='operation_review')return {no:no(r?.reason??r?.status??'REFUSED',limitWhy(r,x.plan))};
    return check&&!check(r.proposal?.diff??[])?{no:no('PROGRAM_EDITOR_SOURCE_CHANGED')}:{r};
}
const dayAt=async(session,{weekId,dayId})=>{
    const s=await session.read(),plan=s?.view?.plan,week=plan?.weeks.find(w=>w.id===weekId),day=week?.sessions.find(d=>d.dayId===dayId);
    if(s?.selectionLocked||s?.view?.activeWorkout)return {refused:'ACTIVE_WORKOUT_LOCK'};
    return !week||dayId!==undefined&&!day||week.status!=='planned'?{refused:'NOT_A_PLANNED_DAY'}:{s,plan,week,day};
};
// The day's pairs, the lifts free to pair, and with slotId the lifts the
// engine would pair with it, each with the ways to do it.
export async function programPairOptions(session,{slotId=null,scope='block',...where}={}){
    const x=await dayAt(session,where);if(x.refused)return {status:'pair_options_unavailable',why:cap(editorWhy(x.refused))+'.'};
    const groups=x.day.executionGroups??[],name=id=>exerciseName(x.s,x.day.exercises.find(e=>e.slotId===id)?.exerciseId);
    const out={status:'pair_options_ready',pairs:groups.map((g,i)=>({groupId:g.id,label:String.fromCharCode(65+i)+' · '+g.optionIds.map(name).join(' + '),how:g.kind==='superset'?'Superset':'One after the other'})),
        free:x.day.exercises.filter(e=>!groups.some(g=>g.optionIds.includes(e.slotId))).map(e=>({slotId:e.slotId,name:name(e.slotId)})),with:null,why:null};
    if(!slotId)return out;
    const r=await session.readProgramPairCompatibility({workspaceRevision:x.s.workspaceRevision,weekIds:weeksFor(x,scope).map(w=>w.id),dayId:x.day.dayId,slotId});
    if(r?.status!=='planned_pair_compatibility_ready')return {...out,with:[],why:'It can\'t be paired here: '+editorWhy(r?.reason)+'.'};
    out.with=r.candidates.filter(c=>c.eligible).map(c=>({slotId:c.slotId,name:name(c.slotId),ways:c.options.filter((o,i)=>o.eligible&&c.options.findIndex(y=>y.eligible&&y.kind===o.kind)===i).map(o=>({kind:o.kind,label:PAIR[o.kind]??cap(words(o.kind))}))})).filter(c=>c.ways.length);
    if(!out.with.length)out.why=name(slotId)+' can\'t be paired with anything on this day (equipment, muscles or rest).';
    return out;
}
export async function pairProgramLifts(session,{slotId,withSlotId,kind,scope='block',...where}={}){
    const x=await dayAt(session,where);if(x.refused)return no(x.refused);
    const weeks=weeksFor(x,scope),r=await session.readProgramPairCompatibility({workspaceRevision:x.s.workspaceRevision,weekIds:weeks.map(w=>w.id),dayId:x.day.dayId,slotId});
    const o=r?.candidates?.find(c=>c.slotId===withSlotId)?.options.find(o=>o.kind===kind&&o.eligible);if(!o)return no(r?.reason??'SUPERSET_INCOMPATIBLE_VISITS');
    const q=await review(session,x,{kind:'edit_exercise_pair',pairEdit:o.pairEdit},diff=>JSON.stringify(diff)===JSON.stringify(o.diff));if(q.no)return q.no;
    const name=id=>exerciseName(x.s,x.day.exercises.find(e=>e.slotId===id).exerciseId);
    return accept(session,q.r,{label:name(slotId)+' and '+name(withSlotId)+' paired',weeks:weeks.map(w=>w.absoluteWeek),kept:[]});
}
export async function unpairProgramLifts(session,{groupId,scope='block',...where}={}){
    const x=await dayAt(session,where);if(x.refused)return no(x.refused);
    const q=await review(session,x,{kind:'edit_exercise_pair',pairEdit:{weekId:x.week.id,scope,action:'remove',dayId:x.day.dayId,groupId}});if(q.no)return q.no;
    return accept(session,q.r,{label:'Lifts unpaired',weeks:weeksFor(x,scope).map(w=>w.absoluteWeek),kept:[]});
}
// Lifts the block can gain, lose or move to another day within its volume and
// time limits. Each comes with the edit changeProgramLifts takes. It reviews
// every option, so it can take several seconds.
const TOPO=/^EXACT_\w*TOPOLOGY\w*REQUIRED$/,TOPO_TEXT='This program\'s lifts can\'t be moved or taken out in place once it has more than one block, or after a change to it. Change anything can still do it.';
export async function programLiftMoves(session,where={}){
    const x=await dayAt(session,{weekId:where.weekId});if(x.refused)return {status:'lift_moves_unavailable',why:cap(editorWhy(x.refused))+'.',days:[]};
    const labels=dayLabels(x.week),label=id=>labels[x.week.sessions.findIndex(d=>d.dayId===id)],name=id=>exerciseName(x.s,id),p=x.plan.preferences??{};
    const blocks=[...new Set(x.plan.weeks.map(w=>w.blockId))],scope=blocks.length>1?'cycle':'block';
    // Lifts to add come from the engine's own options, which a program of one
    // untouched block still has; elsewhere a lift is added as your own lift.
    const plan=x.plan,untouched=blocks.length===1&&!plan.continuous&&!plan.archivedBlocks?.length&&plan.weeks.every(w=>w.status==='planned'&&!w.reviewedPairEdit&&!w.reviewedExerciseOrder&&
        !w.exerciseSwapSelections?.length&&!w.protectedSlotIds?.length&&w.sessions.every(d=>!d.executionGroups?.length&&d.exercises.every(e=>!e.reviewedPrescription&&!e.prescription.restAdjustment)));
    const r=untouched?await session.readProgramTopologyOptions({workspaceRevision:x.s.workspaceRevision,blockId:x.week.blockId}):null;
    const adds=new Map(r?.status==='program_topology_options_ready'?r.days.map(d=>[d.dayId,d]):[]);
    const fits=(c,dayId)=>{const ex=EXERCISES.find(e=>e.id===c.exerciseId),gear=x.week.constructionLimits?.swapPolicy?.dayEquipment?.find(d=>d.dayId===dayId)?.equipment??p.equipment;
        return !ex||!Array.isArray(gear)||catalogExerciseEligible(ex,new Set(gear),p.allowBodyweight!==false,new Set(p.excludedExerciseIds??[]));};
    const defs=new Map(EXERCISES.map(e=>[e.id,e])),fam=id=>defs.get(id)?movementOf(defs.get(id)):null;
    const grouped=d=>new Set((d.executionGroups??[]).flatMap(g=>g.optionIds));
    // Remove or move, for every week still to come (plan-lift-edits.mjs): each
    // is checked when pressed, and refused in plain words if a week can't take it.
    // A program of one untouched block keeps the engine's own way (it also
    // keeps lifts to add on offer afterwards); everything else changes in place.
    if(r?.status==='program_topology_options_ready'){
        const days=r.days.map(d=>({dayId:d.dayId,label:label(d.dayId),
            lifts:(d.slots??[]).map(q=>({slotId:q.slotId,name:name(q.exerciseId),
                remove:q.canRemove?{label:name(q.exerciseId)+' removed',edit:q.remove.topologyEdit}:null,
                to:(q.destinations??[]).filter(y=>y.eligible).map(y=>({day:label(y.dayId),label:name(q.exerciseId)+' moved to '+label(y.dayId),edit:y.topologyEdit}))})).filter(q=>q.remove||q.to.length),
            add:d.canAdd?(d.addCandidates??[]).filter(c=>fits(c,d.dayId)).map(c=>({exerciseId:c.exerciseId,name:name(c.exerciseId),sets:c.allowedSets,label:name(c.exerciseId)+' added to '+label(d.dayId),
                edit:{action:'add',blockId:x.week.blockId,dayId:d.dayId,exerciseId:c.exerciseId,slotId:c.slotId}})):[]}));
        if(days.some(d=>d.lifts.length||d.add.length))return {status:'lift_moves_ready',why:null,note:'For every week of this block. Only changes that keep its volume and time are shown.',days};
    }
    const days=x.week.sessions.map(d=>{const pairs=grouped(d),a=adds.get(d.dayId);
        return {dayId:d.dayId,label:label(d.dayId),
            lifts:d.exercises.filter(e=>!['primary_strength','secondary_strength'].includes(e.prescription?.role)&&!pairs.has(e.slotId)).map(e=>({slotId:e.slotId,name:name(e.exerciseId),
                remove:d.exercises.length>1?{label:name(e.exerciseId)+' removed',edit:{via:'plan',action:'remove',slotId:e.slotId,exerciseId:e.exerciseId,fromDay:d.dayId,scope,blockId:x.week.blockId}}:null,
                to:x.week.sessions.filter(o=>d.exercises.length>1&&fits(e,o.dayId)&&o.dayId!==d.dayId&&!o.exercises.some(y=>y.exerciseId===e.exerciseId||fam(y.exerciseId)&&fam(y.exerciseId)===fam(e.exerciseId)))
                    .map(o=>({day:label(o.dayId),label:name(e.exerciseId)+' moved to '+label(o.dayId),edit:{via:'plan',action:'move',slotId:e.slotId,exerciseId:e.exerciseId,fromDay:d.dayId,dayId:o.dayId,scope,blockId:x.week.blockId}}))}))
                .filter(q=>q.remove||q.to.length),
            add:a?.canAdd?(a.addCandidates??[]).filter(c=>fits(c,d.dayId)).map(c=>({exerciseId:c.exerciseId,name:name(c.exerciseId),sets:c.allowedSets,label:name(c.exerciseId)+' added to '+label(d.dayId),
                edit:{action:'add',blockId:x.week.blockId,dayId:d.dayId,exerciseId:c.exerciseId,slotId:c.slotId}})):[]};});
    const any=days.some(d=>d.lifts.length||d.add.length);
    return {status:'lift_moves_ready',why:any?null:'Nothing here can be moved or removed: main lifts are changed in Main lifts, and paired lifts are unpaired first.',
        note:scope==='cycle'?'For every week still to come, in every block. If a week can\'t take a change, you\'ll see why and nothing changes.':
            'For every week still to come in this block. If a week can\'t take a change, you\'ll see why and nothing changes.',days};
}
// A muscle a removal would leave short, in the lifter's words.
const shortWhy=(d,plan)=>{const t=d?.short?.[0];if(!t)return null;const id=t.id.replace(/^[a-z]+\./,'');
    return (LABEL[id]??words(id)).toLowerCase()+' would drop under this plan\'s weekly minimum from week '+d.week;};
export async function changeProgramLifts(session,{weekId,edit,label='Lifts changed',sets}={}){
    const x=await dayAt(session,{weekId});if(x.refused)return no(x.refused);
    if(edit?.via==='plan'){
        const {via,...requested}=edit;
        const day=x.week.sessions.find(d=>d.exercises.some(e=>e.slotId===edit.slotId));
        const row=day?.exercises.find(e=>e.slotId===edit.slotId);
        if(!row||x.week.blockId!==edit.blockId||edit.exerciseId!==row.exerciseId||edit.fromDay!==day.dayId)
            return no('LIFT_CHANGED','The lift or day has changed. Open the lift list again');
        const liftEdit={...requested,weekId};
        const r=await session.reviewPlanSettings({workspaceRevision:x.s.workspaceRevision,kind:'edit_plan_lifts',liftEdit});
        if(r?.status!=='operation_review')return no(r?.reason??'REFUSED',r?.reason==='WEEK_CHECK_FAILED'?shortWhy(r.detail,x.plan):undefined);
        const d=r.proposal?.diff?.[0];
        const kept=(d?.kept??[]).map(k=>({...k,why:({NOT_IN_WEEK:'the lift is absent',OTHER_LIFT:'a different lift is planned',ALREADY_THERE:'already on that day',NO_SUCH_DAY:'that day is absent'})[k.why]??k.why}));
        return accept(session,r,{label,weeks:d?.weeks??[],kept});
    }
    const q=await review(session,x,{kind:'edit_program_topology',topologyEdit:edit?.action==='add'?{...edit,sets}:edit});if(q.no)return q.no;
    return accept(session,q.r,{label,weeks:x.plan.weeks.filter(w=>w.blockId===x.week.blockId).map(w=>w.absoluteWeek),kept:[]});
}

export async function appendProgramBlock(session,{phase,weeks}){
    const s=await session.read();
    const r=await session.reviewPlanSettings({workspaceRevision:s.workspaceRevision,kind:'append_block',block:{phase,weeks}});
    if(r.status!=='operation_review')return no(r.reason??r.status,'This block does not fit the saved plan. Try another phase or length');
    return accept(session,r,{label:'Added '+phaseTitle(phase),weeks:r.proposal.diff.map(d=>d.week),kept:[]});
}
