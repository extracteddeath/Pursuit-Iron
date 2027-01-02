// A program written by hand: any days, any lifts, with the sets, reps, effort,
// rest and supersets the athlete typed. Nothing is generated or swapped. It
// becomes an ordinary fixed plan through the reviewed shared-program import
// (program-sharing.mjs), so it logs, progresses and exports like any other.
//   draft {name, goal: 'size'|'strength'|'both', weeks, deload,
//          days: [{label, lifts: [{exerciseId, sets, reps: [lo, hi], rir, rest, method?, withNext?}]}]}
// Weeks are training weeks; deload adds an easier one at the end.
import {EXERCISES} from '../modules/next-engine/exercise-db.js';
import {encodeSharedCycle,WRITTEN_REPS} from './program-sharing.mjs';
import {validateCatalogPairs} from './pair-policy.mjs';
import {catalogExerciseEligible,GEAR_ONLY_EXERCISES,displayName} from './catalog-contract.mjs';
import {sessionTitle} from './today-view.mjs';
import {muscleDose,MUSCLES} from './muscle-parts.mjs';
import {shownSessions} from './week-muscles.mjs';
import {nameTaken} from './program-names.mjs';

export const HAND_LIMITS=Object.freeze({days:7,lifts:16,sets:10,weeks:16,rir:5,rest:600,name:80,label:40});
export const HAND_GOALS=Object.freeze([['size','Size'],['strength','Strength'],['both','Size and strength']]);
// Loaded lifts get the methods that can start with no saved weight; the others
// refuse the workout until one is entered. Bodyweight lifts climb the ladder.
export const HAND_METHODS=Object.freeze([['double','Double progression'],['dynamic','Dynamic double'],['linear','Linear'],['ladder','Rep ladder']]);
const PHASE={size:'hypertrophy_accumulation',strength:'strength_accumulation',both:'mixed_accumulation'};
const byId=new Map(EXERCISES.map(e=>[e.id,e]));
const int=(v,a,b)=>Number.isSafeInteger(v)&&v>=a&&v<=b;
const bodyweight=ex=>ex.flags.bodyweight===true;

// What a lift starts with when it is added, and the reps it can be written for.
export function handLiftDefaults(exerciseId,goal='size'){
    const ex=byId.get(exerciseId);if(!ex)return null;
    const [min,max]=ex.practicalReps,want=!ex.flags.compound?[10,15]:goal==='strength'?[4,6]:[6,10];
    const lo=Math.max(min,Math.min(max,want[0]));
    return {exerciseId,sets:3,reps:[lo,Math.max(lo,Math.min(max,want[1]))],rir:2,rest:ex.flags.barbell&&ex.flags.compound?180:ex.flags.compound?120:75,
        method:bodyweight(ex)?'ladder':'double',withNext:false};
}
export const handRepLimits=exerciseId=>[1,Math.max(WRITTEN_REPS,byId.get(exerciseId)?.practicalReps[1]??0)];
export const handMethods=exerciseId=>byId.get(exerciseId)?.flags.bodyweight?HAND_METHODS.filter(([m])=>m==='ladder'):HAND_METHODS.filter(([m])=>m!=='ladder');

const role=ex=>ex.flags.compound?'hypertrophy_compound':'hypertrophy_isolation';
function pairProblem(a,b){
    const visits=[a,b].map((l,i)=>({id:'x'+i,dayId:'d',exerciseId:l.exerciseId,requiredSets:l.sets,maximumSets:l.sets,activeSeconds:35,restSeconds:l.rest,barbell:byId.get(l.exerciseId).flags.barbell,role:role(byId.get(l.exerciseId))}));
    const r=validateCatalogPairs({pairs:[{id:'p',kind:'superset',optionIds:['x0','x1'],transitionSeconds:15}],allowSupersets:true},visits,byId);
    return r.status==='pairs_ready'?null:/MUSCLE/.test(r.reason)?'they tire the same muscle':'only single-joint cable, machine and dumbbell lifts can alternate';
}

// Whether two lifts next to each other can be a superset at all.
export const handSupersetAllowed=(a,b)=>!!a&&!!b&&byId.has(a.exerciseId)&&byId.has(b.exerciseId)&&!pairProblem({...a,sets:2},{...b,sets:2});

const minutes=day=>Math.ceil((420+day.lifts.reduce((n,l,i)=>{
    const ex=byId.get(l.exerciseId),work=ex?.flags.unilateral?70:35,paired=l.withNext||day.lifts[i-1]?.withNext;
    return n+45+l.sets*work+Math.max(0,l.sets-1)*(paired?Math.round(l.rest/2):l.rest);},0))/60);

// Shared imports have no weekly audit. Use the same estimate as the editor
// with the actual week's sets, prescriptions and pairing (including deloads).
export function savedHandMinutes(plan,session){
    if(!plan?.sharedImport||!session?.exercises?.length)return null;
    const pairs=new Map((session.executionGroups??[]).filter(g=>g.kind==='superset').map(g=>g.optionIds));
    const lifts=session.exercises.map((x,i,all)=>({
        exerciseId:x.exerciseId,sets:x.sets,rest:x.prescription?.restSeconds,
        withNext:pairs.has(x.slotId)&&pairs.get(x.slotId)===all[i+1]?.slotId,
    }));
    if(lifts.some(l=>!byId.has(l.exerciseId)||!Number.isFinite(l.rest)))return null;
    return minutes({lifts});
}

// Everything wrong with the draft, in words, with where it is; and each day's length.
export function reviewHandProgram(draft){
    const problems=[],say=(text,day=null,lift=null)=>problems.push({text,day,lift}),L=HAND_LIMITS;
    if(!draft?.name?.trim())say('Give the program a name.');
    else if(draft.name.trim().length>L.name)say('Shorten the name to '+L.name+' characters.');
    if(!Object.hasOwn(PHASE,draft?.goal))say('Pick a goal.');
    if(!int(draft?.weeks,1,L.weeks))say('Pick 1 to '+L.weeks+' weeks.');
    const days=Array.isArray(draft?.days)?draft.days:[];
    if(!days.length)say('Add a training day.');else if(days.length>L.days)say('A week has '+L.days+' days.');
    days.forEach((d,i)=>{
        const where=d.label?.trim()||'Day '+(i+1);
        if((d.label??'').length>L.label)say(where.slice(0,20)+'…: shorten the day\'s name.',i);
        if(!d.lifts?.length){say(where+' has no exercises yet.',i);return;}
        if(d.lifts.length>L.lifts)say(where+' has more than '+L.lifts+' exercises.',i);
        const seen=new Set();
        d.lifts.forEach((l,j)=>{
            const ex=byId.get(l.exerciseId);
            if(!ex){say(where+': an exercise isn\'t in this version\'s library.',i,j);return;}
            if(seen.has(l.exerciseId))say(where+' has '+ex.name+' twice. Put the sets on one line.',i,j);
            seen.add(l.exerciseId);
            const [min,max]=handRepLimits(l.exerciseId);
            if(!int(l.sets,1,L.sets))say(ex.name+': 1 to '+L.sets+' sets.',i,j);
            if(!Array.isArray(l.reps)||!int(l.reps[0],1,100)||!int(l.reps[1],l.reps[0],100))say(ex.name+': check the reps.',i,j);
            else if(l.reps[0]<min||l.reps[1]>max)say(ex.name+' takes '+min+'–'+max+' reps.',i,j);
            if(!int(l.rir,0,L.rir))say(ex.name+': 0 to '+L.rir+' reps in reserve.',i,j);
            if(!int(l.rest,0,L.rest))say(ex.name+': rest up to '+L.rest/60+' minutes.',i,j);
            if(!handMethods(l.exerciseId).some(([m])=>m===(l.method??'double')))say(ex.name+': pick how it progresses.',i,j);
            if(l.withNext){
                const next=d.lifts[j+1];
                if(!next)say(ex.name+' has nothing after it to superset with.',i,j);
                else if(next.withNext)say(where+': supersets are two exercises.',i,j);
                else if(next.sets!==l.sets||l.sets<2)say(ex.name+' and '+(displayName(byId.get(next.exerciseId))??'the next one')+' need the same number of sets, 2 or more, to superset.',i,j);
                else if(byId.has(next.exerciseId)){const why=pairProblem(l,next);if(why)say(ex.name+' and '+displayName(byId.get(next.exerciseId))+' can\'t be a superset: '+why+'.',i,j);}
            }
        });
    });
    const dose=muscleDose({sessions:days.map((d,dayId)=>({dayId,exercises:(d.lifts??[]).filter(l=>int(l.sets,1,L.sets))}))});
    const muscles=MUSCLES.map(([id,name])=>({id,name,direct:dose[id]?.direct??0,
        assisted:Math.round(((dose[id]?.sets??0)-(dose[id]?.direct??0))*10)/10,days:dose[id]?.directDays??0}));
    return {problems,ready:!problems.length,muscles,days:days.map(d=>({sets:(d.lifts??[]).reduce((n,l)=>n+(l.sets||0),0),minutes:d.lifts?.length?minutes(d):0}))};
}

// The reviewed import's code for a ready draft.
export async function handProgramCode(draft){
    const review=reviewHandProgram(draft);
    if(!review.ready)return {status:'hand_program_refused',problems:review.problems};
    const title=draft.name.trim(),phase=PHASE[draft.goal];
    const week=easy=>({format:'pursuit-shared-week-v1',title,phase:easy?'recovery':phase,sessions:draft.days.map((d,i)=>{
        let mains=0;
        return {label:d.label?.trim()||'Day '+(i+1),
            exercises:d.lifts.map((l,j)=>{
                const ex=byId.get(l.exerciseId),paired=l.withNext||d.lifts[j-1]?.withNext,heavy=ex.flags.compound&&!bodyweight(ex)&&l.reps[1]<=6&&!paired;
                return {exerciseId:l.exerciseId,sets:easy?Math.max(paired?2:1,Math.ceil(l.sets*.6)):l.sets,
                    role:heavy?mains++?'secondary_strength':'primary_strength':role(ex),
                    reps:[...l.reps],rir:easy?4:l.rir,restSeconds:l.rest,activeSeconds:ex.flags.unilateral?70:35,setupSeconds:45,
                    method:bodyweight(ex)?'ladder':l.method??'double',loadingMode:bodyweight(ex)?'bodyweight':'external_load'};}),
            groups:d.lifts.flatMap((l,j)=>l.withNext?[{kind:'superset',indices:[j,j+1],transitionSeconds:15}]:[])};})});
    let slot=0;const refs=draft.days.map((d,i)=>({ref:i+1,slots:d.lifts.map(()=>++slot)}));
    const total=draft.weeks+(draft.deload?1:0);
    return encodeSharedCycle({format:'pursuit-shared-cycle-v2',title,kind:'program',weeks:Array.from({length:total},(_,i)=>{
        const easy=i>=draft.weeks;
        return {block:easy?2:1,weekInBlock:easy?1:i+1,phase:easy?'recovery':phase,days:structuredClone(refs),week:week(easy)};})});
}

// The engine does one thing at a time; right after the app opens it can still be
// busy. Wait for it instead of refusing the athlete's program.
async function whenFree(run){
    for(let i=0;i<60;i++){const r=await run();if(r?.reason!=='TRAINING_COMMAND_PENDING')return r;await new Promise(x=>setTimeout(x,150));}
    return run();
}
// The version an edit replaces goes to the archive; its workouts stay in history.
async function archive(session,planId){
    const r=await whenFree(async()=>session.reviewLibraryDisposition({workspaceRevision:(await session.read())?.workspaceRevision,planId,action:'archive'}));
    if(r?.status!=='operation_review')return false;
    return (await session.acceptPlanSettings({accepted:true,fingerprint:r.approvalFingerprint}))?.status==='transaction_committed';
}

// The hand editor repeats one training week. A copy must never retire a
// generated plan or a cycle, even when an old device sends a legacy draft.
export function handCopyOnly(plan){
    const work=plan?.weeks?.filter(w=>w.phase!=='recovery')??[];
    return !!(plan?.constructionRecipe||plan?.continuous||plan?.kind==='cycle'||plan?.ownLifts?.length||
        work.length>HAND_LIMITS.weeks||new Set(work.map(w=>w.blockId)).size>1);
}

// Reviews and saves the draft as the active program. draft.replaces names the
// saved program this is a new version of. gymEquipment is the gym's
// coarse list; a lift it can't do is still allowed, because the athlete wrote it.
export async function saveHandProgram(session,draft,gymEquipment=[]){
    const screen=await whenFree(()=>session.read()),source=screen?.view?.plan;
    if(draft?.replaces&&(source?.id!==draft.replaces||draft.sourceRevision!==undefined&&source.revision!==draft.sourceRevision))
        return {status:'hand_program_refused',reason:'HAND_SOURCE_CHANGED',problems:[{text:'The source program changed. Reopen it before saving a new version.',day:null,lift:null}]};
    const replace=draft?.replaces&&!handCopyOnly(source)&&!draft.copyOnly?draft.replaces:null;
    const others=[...(screen?.library??[]),...(screen?.archivedLibrary??[])].filter(p=>p.id!==replace).map(p=>p.name);
    if(nameTaken(draft?.name,others))return {status:'hand_program_refused',reason:'PROGRAM_NAME_TAKEN',problems:[{text:'You already have a program called '+String(draft.name).trim()+'. Pick another name.',day:null,lift:null}]};
    const made=await handProgramCode(draft);
    if(made.status!=='shared_cycle_encoded')return made.status==='hand_program_refused'?made:{status:'hand_program_refused',reason:made.reason,problems:[{text:'This program couldn\'t be saved as written.',day:null,lift:null}]};
    const equipment=new Set(gymEquipment);
    for(const l of draft.days.flatMap(d=>d.lifts)){
        const ex=byId.get(l.exerciseId);
        if(!catalogExerciseEligible(ex,equipment,true,new Set()))for(const k of [...(ex.equipment??[]).filter(k=>k!=='bodyweight'),...(GEAR_ONLY_EXERCISES[ex.id]??[])])equipment.add(k);
    }
    const longest=Math.max(...reviewHandProgram(draft).days.map(d=>d.minutes));
    const r=await whenFree(async()=>session.reviewProgramShare({workspaceRevision:screen.workspaceRevision,code:made.code,equipment:[...equipment],allowBodyweight:true,allowSupersets:true,includeWarmups:true,
        maximumSessionSeconds:Math.min(240,Math.max(90,longest+45))*60}));
    if(r?.status!=='operation_review')return {status:'hand_program_refused',reason:r?.reason??r?.status,detail:r?.detail??null,
        problems:[{text:r?.reason==='INACTIVE_SHARE_VIEW_REQUIRED'?'Finish or end your workout first.':/PAIR|SUPERSET/.test(r?.reason??'')?'One of the supersets can\'t be done back to back. Unlink it and save again.':'This program couldn\'t be saved as written.',day:null,lift:null}]};
    const a=await whenFree(()=>session.acceptPlanSettings({accepted:true,fingerprint:r.approvalFingerprint}));
    if(a?.status==='transaction_committed'){
        const planId=r.proposal.plan.id;
        return {status:'hand_program_saved',planId,archived:!!replace&&replace!==planId&&await archive(session,replace)};
    }
    return {status:'hand_program_refused',reason:a?.reason??a?.status,problems:[{text:'The program wasn\'t saved. Try again.',day:null,lift:null}]};
}

// A saved plan's current week as a draft, to change anything and save as a new
// version. Special loading (percentages, top sets) becomes plain sets and reps.
export function handDraftFromPlan(plan,name=plan?.preferences?.name??plan?.name){
    const left=(plan?.weeks??[]).filter(w=>w.status!=='completed'),work=left.filter(w=>w.phase!=='recovery'),w=work[0]??plan?.weeks?.findLast(x=>x.phase!=='recovery');
    if(!w)return null;
    const copyOnly=handCopyOnly(plan),sessions=shownSessions(plan,w);
    const known=l=>byId.has(l.exerciseId),clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
    return {name:copyOnly?String(name??'My program').slice(0,HAND_LIMITS.name-7)+' (copy)':String(name??'My program').slice(0,HAND_LIMITS.name),
        copyOnly,sourceRevision:plan.revision,sourceWeek:w.absoluteWeek,goal:/strength|intensif|peak/.test(w.phase)?'strength':/mixed/.test(w.phase)?'both':'size',
        weeks:clamp(work.length||4,1,HAND_LIMITS.weeks),deload:left.some(x=>x.phase==='recovery'),
        days:sessions.map((s,i)=>{
            const next=new Map((s.executionGroups??[]).filter(g=>g.kind==='superset').map(g=>g.optionIds)),rows=s.exercises.filter(known);
            // A generated day keeps its name (Upper, Pull): it has an intent, no label (Haiden, Dec 30).
            const named=s.label||(sessionTitle(s)!=='Training session'?sessionTitle(s):'');
            return {label:String(named).slice(0,HAND_LIMITS.label)||'Day '+(i+1),intent:s.intent??null,lifts:rows.map((e,j)=>{
                const p=e.prescription,[min,max]=handRepLimits(e.exerciseId),lo=clamp(p.reps[0],min,max),reps=[lo,clamp(p.reps[1],lo,max)],ok=handMethods(e.exerciseId).map(([m])=>m);
                const method=ok.includes(p.progressionMethod)?p.progressionMethod:ok[0];
                return {exerciseId:e.exerciseId,sets:clamp(e.sets,1,HAND_LIMITS.sets),reps,rir:clamp(p.rir,0,HAND_LIMITS.rir),rest:clamp(p.restSeconds,0,HAND_LIMITS.rest),method,
                    withNext:next.has(e.slotId)&&next.get(e.slotId)===rows[j+1]?.slotId&&rows[j+1]?.sets===e.sets&&e.sets>1};})};}),
        replaces:plan.id,
        // Percentages, top sets and other special loading are written as plain sets.
        simplified:sessions.some(s=>s.exercises.some(e=>{const p=e.prescription;return !!(p.strengthScheme||p.percentageProtocol||p.straightCurve||p.advancedTechnique)||!['double','dynamic','linear','ladder'].includes(p.progressionMethod);})),
        leftOut:sessions.flatMap(s=>s.exercises.filter(e=>!known(e)).map(e=>e.exerciseId))};
}
