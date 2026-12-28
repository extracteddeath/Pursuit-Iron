// Lifts the lifter bans, as both apps use them (Haiden, Dec 27): "In program
// creation, I should be able to edit exercises and ban and swap them from the
// creation screen ... From the edit screen, I should also be able to ban
// exercises and have them automatically swapped out. This would mean that
// existing programs other than the one I'm editing should show if an exercise
// was banned or if my current gym doesn't support it."
//
// The list lives in the training profile (exercise_ban events), so web and
// Android share it. New programs leave banned lifts out; a lift the lifter
// picks as a main lift is still theirs to keep. A ban from a program swaps the
// lift out of that program's planned weeks where the engine has a swap; every
// program that still holds a banned lift, or a lift the default gym can't do,
// says which.
import {EXERCISES} from '../modules/next-engine/exercise-db.js';
import {gearAllows,gymGear} from './gym-gear.mjs';
import {exerciseName} from './today-view.mjs';
import {programEditorOf,programSwapOptions,swapProgramLift} from './program-editor-host.mjs';
import {EXERCISE_BAN_LIMIT} from './training-profile.mjs';

export {EXERCISE_BAN_LIMIT};
const byId=new Map(EXERCISES.map(e=>[e.id,e]));

// The banned lift ids, oldest ban first, from a profile dashboard's profile.
export const bannedIds=profile=>(profile?.exerciseBans??[]).filter(x=>x.banned).map(x=>x.exerciseId);

// Builder exclusions with the bans added. Lifts the lifter named themselves
// (main lifts, anchors) stay: naming one is choosing it.
export function withBans(excluded,bans,named=[]){
    const keep=new Set(named);
    return [...new Set([...(excluded??[]),...bans.filter(id=>!keep.has(id))])];
}

async function defaultGymGear(session,s){
    const d=await session.readGymDashboard?.({workspaceRevision:s.workspaceRevision}),r=d?.registry;
    const gym=d?.status==='gym_registry_ready'?r.gyms.find(g=>g.id===r.defaultGymId):null;
    // Only a gym saved item by item says what it lacks; one saved with coarse
    // names (machine, cable) can't, so its lifts aren't flagged.
    const gear=gym?gymGear(gym):null;
    return gear?{gear,label:gym.label??gym.name??null}:null;
}

// Swaps a banned lift out of the selected program: in each block, the first
// week that can still change, every program lift that is that lift and can be
// swapped takes the engine's first choice that isn't banned. A main lift, or a
// lift the program can't swap, stays and is listed with why.
// The engine's reason, in words for the lifter.
const plain=why=>/unissued block swap/i.test(why??'')?'Not every week of its block holds it, so the engine can\'t swap it there.':why||null;
export async function swapBannedLift(session,exerciseId,bans){
    const out={swapped:[],kept:[]},banned=new Set(bans);
    const first=await programEditorOf(session,{});
    if(first.status!=='program_editor_ready')return out;
    const weeks=first.weeks.filter((w,i,all)=>w.status==='planned'&&all.findIndex(x=>x.blockId===w.blockId&&x.status==='planned')===i);
    for(const w of weeks){
        // Each swap changes the plan, so read the week again before the next.
        for(let guard=0;guard<32;guard++){
            const ed=await programEditorOf(session,{weekId:w.id});
            if(ed.status!=='program_editor_ready'||ed.weekId!==w.id||ed.locked)break;
            const hit=ed.days.flatMap(d=>d.rows.filter(r=>r.exerciseId===exerciseId).map(r=>({d,r}))).find(({r})=>!out.kept.some(k=>k.slotId===r.slotId&&k.week===w.week));
            if(!hit)break;
            const {d,r}=hit,where={weekId:w.id,dayId:d.dayId,slotId:r.slotId};
            const why=r.own?'You added it yourself; remove it from the day if you want it gone.':r.mainLift?'It is a main lift of this program.':!r.can.swap?'This program can\'t swap it.':null;
            if(why){out.kept.push({week:w.week,day:d.label,slotId:r.slotId,name:r.name,why});continue;}
            const o=await programSwapOptions(session,where),pick=(o.options??[]).find(x=>!banned.has(x.exerciseId));
            if(!pick){out.kept.push({week:w.week,day:d.label,slotId:r.slotId,name:r.name,why:plain(o.why)??'No lift can take its place.'});continue;}
            const sw=await swapProgramLift(session,{...where,exerciseId:pick.exerciseId});
            if(sw.status==='program_not_changed'){out.kept.push({week:w.week,day:d.label,slotId:r.slotId,name:r.name,why:plain(sw.why)});continue;}
            out.swapped.push({week:w.week,day:d.label,from:r.name,to:pick.name});
        }
    }
    return out;
}

// Each program in the library: its lifts still to come that are banned, and
// those the default gym can't do. Read-only. workspace is the saved workspace.
export async function programLiftFlags(session,workspace,bans){
    const s=await session.read(),gym=await defaultGymGear(session,s),banned=new Set(bans);
    const programs=(workspace?.plans??[]).filter(p=>!p.archived).map(p=>{
        const flag=new Map();
        for(const w of p.weeks??[]){
            if(w.status==='completed')continue;
            for(const d of w.sessions??[])for(const e of [...d.exercises,...(p.ownLifts??[]).filter(l=>l.dayId===d.dayId&&w.absoluteWeek>=l.fromWeek)]){
                const id=e.exerciseId,ex=byId.get(id);
                if(flag.has(id))continue;
                if(banned.has(id))flag.set(id,{exerciseId:id,name:exerciseName(s,id),why:'banned'});
                else if(gym&&ex&&!gearAllows(ex,gym.gear))flag.set(id,{exerciseId:id,name:exerciseName(s,id),why:'not_in_gym'});
            }
        }
        const lifts=[...flag.values()];
        return {planId:p.id,name:p.preferences?.name??'Program',selected:p.id===s.selectedPlanId,
            banned:lifts.filter(x=>x.why==='banned'),notInGym:lifts.filter(x=>x.why==='not_in_gym'),
            note:flagNote(lifts,gym?.label)};
    });
    return {status:'program_lift_flags_ready',gym:gym?.label??null,programs};
}
const list=names=>names.length<=2?names.join(' and '):names.slice(0,-1).join(', ')+' and '+names.at(-1);
export function flagNote(lifts,gymLabel){
    const b=lifts.filter(x=>x.why==='banned').map(x=>x.name),g=lifts.filter(x=>x.why==='not_in_gym').map(x=>x.name);
    const parts=[b.length&&list(b)+(b.length===1?' is':' are')+' banned',g.length&&list(g)+' '+(g.length===1?'needs':'need')+' gear '+(gymLabel?gymLabel:'your gym')+' doesn\'t have'].filter(Boolean);
    return parts.length?parts.join('; ')+'.':null;
}

// The program editor's rows with each lift's flags: banned (and whether it
// can be swapped out), or needing gear the default gym doesn't have.
export async function flagEditorRows(session,editor,bans){
    if(editor?.status!=='program_editor_ready')return editor;
    const s=await session.read(),gym=await defaultGymGear(session,s),banned=new Set(bans);
    for(const d of editor.days)for(const r of d.rows){
        const ex=byId.get(r.exerciseId);
        r.banned=banned.has(r.exerciseId);
        r.notInGym=!r.banned&&!!gym&&!!ex&&!gearAllows(ex,gym.gear);
    }
    return editor;
}
