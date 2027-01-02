// The program editor's draft. Haiden, Dec 28: "While editing, there should be
// a review before saving". The editor's changes go to a scratch copy of the
// workspace (session.builderStage()), through the same calls and the same reviews
// as a saved change; nothing of the lifter's is written until Save.
//
//   apply(method,args)  one change on the copy, as the editor makes it
//   undo()              takes the last change back (the copy is rebuilt from
//                       the saved program with the other changes made again)
//   rebase()            the copy rebuilt the same way after a change made outside
//                       the draft
//   review()            each change, the weeks it covers, what it does to each
//                       week's sets per muscle and to each day's lifts and time
//   save()              publish the exact staged preview in one write if the
//                       original workspace is still current.
import {same} from './plan-document.mjs';
import {swapProgramLift,moveProgramLift,setProgramTargets,resetProgramTargets,pairProgramLifts,unpairProgramLifts,appendProgramBlock,changeProgramLifts,
    programEditorOf} from './program-editor-host.mjs';
import {setMuscleSets} from './editor-muscle-sets.mjs';
import {saveOwnLiftOf,catalogOf} from './own-lifts-host.mjs';
import {banLiftOf} from './lift-bans-host.mjs';
import {planWeeks} from './plan-weeks.mjs';

export const EDITOR_DRAFT_STEPS=Object.freeze({swapProgramLift,moveProgramLift,setProgramTargets,resetProgramTargets,pairProgramLifts,
    unpairProgramLifts,appendProgramBlock,changeProgramLifts,setMuscleSets,saveOwnLift:saveOwnLiftOf,banLift:banLiftOf});
// Not a training limit: the most changes one draft holds.
export const EDITOR_DRAFT_LIMIT=40;
const CHANGED=new Set(['program_changed','own_lift_saved','lift_banned','lift_unbanned']);
const changed=r=>CHANGED.has(r?.status);
const clone=x=>x===undefined?undefined:JSON.parse(JSON.stringify(x));
const r1=x=>Math.round(x*10)/10;

function labelOf(method,args,r){
    if(r.label)return r.label;
    if(method==='banLift')return (r.status==='lift_unbanned'?'Unban ':'Ban ')+(r.name??'a lift');
    if(method==='saveOwnLift')return args?.action==='remove'||args?.remove?'Your own lift removed':'Your own lift added';
    return 'Program changed';
}

async function weeksOf(session){
    const s=await session.read();
    return {s,weeks:planWeeks(s,[],await catalogOf(session,s)).weeks??[]};
}
const total=m=>r1((m.direct??0)+(m.credited??0));
const liftNames=d=>(d.preview??[]).map(x=>x.name);

// What the changes do, week by week: muscles whose weekly sets move, and days
// whose lifts, sets or minutes change. Weeks the changes leave alone are left out.
export function draftEffect(before,after){
    const out=[];
    for(const a of after){
        const b=before.find(w=>w.id===a.id)??{muscles:[],days:a.days.map(d=>({dayId:d.dayId,sets:0,minutes:0}))};
        const muscles=a.muscles.map(m=>{const o=b.muscles.find(x=>x.id===m.id);return {id:m.id,name:m.name,before:o?total(o):0,after:total(m)};})
            .filter(m=>m.before!==m.after);
        const days=a.days.map(d=>{const o=b.days.find(x=>x.dayId===d.dayId);if(!o)return null;
            const was=liftNames(o),now=liftNames(d),out_=was.filter(n=>!now.includes(n)),in_=now.filter(n=>!was.includes(n));
            const same=!out_.length&&!in_.length&&o.sets===d.sets&&o.minutes===d.minutes&&was.join('|')===now.join('|');
            return same?null:{dayId:d.dayId,title:d.title,removed:out_,added:in_,reordered:!out_.length&&!in_.length&&was.join('|')!==now.join('|'),
                setsBefore:o.sets,setsAfter:d.sets,minutesBefore:o.minutes??null,minutesAfter:d.minutes??null};}).filter(Boolean);
        if(muscles.length||days.length)out.push({week:a.week,id:a.id,phase:a.phase,current:!!a.current,muscles,days});
    }
    return out;
}
// Weeks in a row that change the same way (the same lifts in and out, the
// same change in sets and minutes), as one entry: weeks [2,3,4], with the first
// week's numbers and each change as a difference. The week under way stands alone.
export function groupedEffect(effect,underWay=null){
    const shape=w=>JSON.stringify([w.muscles.map(m=>[m.id,r1(m.after-m.before)]),
        w.days.map(d=>[d.dayId,d.removed,d.added,d.reordered,d.setsAfter-d.setsBefore,(d.minutesAfter??0)-(d.minutesBefore??0)])]);
    const out=[];
    for(const w of effect){
        const last=out.at(-1),alone=w.week===underWay;
        if(last&&!alone&&!last.underWay&&last.shape===shape(w)&&last.weeks.at(-1)===w.week-1){last.weeks.push(w.week);continue;}
        out.push({weeks:[w.week],underWay:alone,shape:shape(w),
            muscles:w.muscles.map(m=>({...m,change:r1(m.after-m.before)})),
            days:w.days.map(d=>({...d,setsChange:d.setsAfter-d.setsBefore,minutesChange:d.minutesBefore==null||d.minutesAfter==null?null:d.minutesAfter-d.minutesBefore}))});
    }
    return out.map(({shape,...g})=>g);
}
export function createEditorDraft(session){
    let copy=null,steps=[],base=null,saving=false,stage=null,expected=null;
    const clear=()=>{copy=stage=base=expected=null;steps=[];};
    const pending=status=>({status,reason:'EDITOR_SAVE_PENDING',why:'Wait for Save to finish.'});
    const origin=async sc=>{
        const s=await sc.read();
        return {revision:s.workspaceRevision,id:s.selectedPlanId};
    };
    const fresh=async list=>{
        const next=await session.builderStage(),sc=next.session,before=await origin(sc);
        if(before.id!==base.id)return {sc,failed:{label:'Selected program'}};
        for(const x of list){
            const r=await EDITOR_DRAFT_STEPS[x.method](sc,clone(x.args));
            if(!changed(r))return {sc,failed:x,r};
            x.operationId=r.operationId;
        }
        return {sc,before,next};
    };
    const api={
        get open(){return !!copy;},
        get count(){return steps.length;},
        session:()=>copy,
        async start(){
            if(saving)return pending('editor_draft_unavailable');
            const next=await session.builderStage(),before=await origin(next.session);
            if(saving)return pending('editor_draft_unavailable');
            stage=next;copy=stage.session;base=expected=before;
            steps=[];return {status:'editor_draft_open',changes:0};
        },
        discard(){if(saving)return pending('editor_draft_unavailable');clear();return {status:'editor_draft_discarded'};},
        async apply(method,args){
            if(saving)return pending('program_not_changed');
            const f=EDITOR_DRAFT_STEPS[method];
            if(!copy||!f)return {status:'program_not_changed',reason:'EDITOR_DRAFT_REQUIRED',why:'Open the editor again.'};
            if(steps.length>=EDITOR_DRAFT_LIMIT)return {status:'program_not_changed',reason:'EDITOR_DRAFT_FULL',why:'Save or undo a change first: one review holds up to '+EDITOR_DRAFT_LIMIT+' changes.'};
            if(!same(expected,await origin(copy)))return {status:'program_not_changed',reason:'EDITOR_DRAFT_CONFLICT',why:'Reopen the draft before editing.'};
            const r=await f(copy,clone(args));
            if(changed(r))expected=await origin(copy);
            // What the draft makes again is what went through (a muscle's sets may leave a lift out).
            if(changed(r))steps.push({method,operationId:r.operationId,args:clone(r.replay??args),label:labelOf(method,args,r),weeks:r.weeks??[],kept:r.kept??[]});
            // Not saved yet, so there is nothing to undo in the saved program.
            return {...r,operationId:null,draft:true,changes:steps.length};
        },
        async undo(){
            if(saving)return pending('plan_change_not_undone');
            if(!copy||!steps.length)return {status:'plan_change_not_undone',reason:'NOTHING_TO_UNDO'};
            const keep=steps.slice(0,-1).map(x=>({...x})),{sc,failed,before,next}=await fresh(keep);
            if(failed)return {status:'plan_change_not_undone',reason:'DRAFT_REBUILD_REFUSED'};
            const after=await origin(sc);
            if(saving||!copy)return {status:'plan_change_not_undone',reason:'EDITOR_DRAFT_CONFLICT'};
            stage=next;base=before;copy=sc;expected=after;steps=keep;return {status:'plan_change_undone',changes:steps.length};
        },
        // The copy made again from the saved program as it is now, with the
        // draft's changes; for a change made outside the draft (a progression).
        async rebase(){
            if(saving)return pending('editor_draft_unavailable');
            if(!copy)return {status:'editor_draft_unavailable',reason:'EDITOR_DRAFT_REQUIRED'};
            const list=steps.map(x=>({...x}));
            const {sc,failed,before,next}=await fresh(list);
            if(failed)return {status:'editor_draft_conflict',failed:failed.label};
            const after=await origin(sc);
            if(saving||!copy)return {status:'editor_draft_unavailable',reason:'EDITOR_DRAFT_CONFLICT'};
            stage=next;base=before;copy=sc;expected=after;steps=list;return {status:'editor_draft_open',changes:steps.length};
        },
        async review(){
            if(!copy)return {status:'editor_draft_unavailable',reason:'EDITOR_DRAFT_REQUIRED'};
            const [b,a]=[await weeksOf(session),await weeksOf(copy)],ed=await programEditorOf(copy,{});
            return {status:'editor_draft_review',changes:steps.map(({label,weeks,kept})=>({label,weeks,kept})),
                underWay:ed?.underWay??null,startsWeek:ed?.week??null,effect:groupedEffect(draftEffect(b.weeks,a.weeks),ed?.underWay??null)};
        },
        async save(){
            if(!copy)return {status:'program_not_changed',reason:'EDITOR_DRAFT_REQUIRED',why:'Open the editor again.'};
            if(!steps.length){api.discard();return {status:'program_not_changed',reason:'NOTHING_TO_CHANGE',why:'Nothing was changed.'};}
            const conflict={status:'program_not_changed',reason:'EDITOR_DRAFT_CONFLICT',
                why:'The saved program or draft changed. Review the changes again. Nothing was saved.'};
            if(saving)return pending('program_not_changed');
            saving=true;
            try{
                // Replaying here would issue new operation IDs, making later
                // approval fingerprints differ from the ones just reviewed.
                const reviewed=stage,n=steps.length;
                if(!same(base,await origin(session))||!same(expected,await origin(copy))||
                    reviewed!==stage||steps.length!==n||!await reviewed.commit())return conflict;
                const label=n===1?steps[0].label:n+' changes saved',last=steps.at(-1);
                clear();
                return {status:'program_changed',label,changes:n,operationId:n===1?last.operationId??null:null,weeks:[],kept:[]};
            }catch{
                return {status:'program_not_changed',reason:'EDITOR_SAVE_FAILED',
                    why:'Could not confirm the save. Your draft is still open. Check device storage and try again.'};
            }finally{saving=false;}
        }
    };
    return api;
}
