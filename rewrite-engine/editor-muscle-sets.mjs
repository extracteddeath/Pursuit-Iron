// New sets for the lifts behind one muscle, as one change in the program
// editor: each lift's sets from this week to the block's end, through the same
// review as changing one lift (setProgramTargets), and a lift the lifter added
// through theirs. A lift the engine won't change keeps its sets and is named
// with why; the others still change.
//
//   changes  [{dayId,slotId,sets}]
//   exact    set on the copy the draft keeps: every change has to go through
//            again, so a save never leaves one out without saying so.
import {setProgramTargets,editorWhy} from './program-editor-host.mjs';
import {ownLiftsOf,saveOwnLiftOf} from './own-lifts-host.mjs';
import {isOwnLiftSlot} from './own-lifts.mjs';

const cap=s=>s.charAt(0).toUpperCase()+s.slice(1);
async function ownSets(session,q){
    const lift=(await ownLiftsOf(session)).days?.flatMap(d=>d.lifts).find(l=>l.slotId===q.slotId);
    if(!lift)return {why:'It isn\'t in this program any more.'};
    // A deload week shows half its sets, so the change is what moves.
    const sets=lift.sets+(q.sets-(lift.next?.sets??lift.sets)),name=lift.name;
    if(sets===lift.sets)return {why:'Already set that way.',name};
    if(sets<1||sets>8)return {why:'A lift you add can have 1 to 8 sets.',name};
    for(const edit of [{action:'remove',slotId:lift.slotId},{action:'add',dayId:q.dayId,exerciseId:lift.exerciseId,sets}]){
        const r=await saveOwnLiftOf(session,edit);
        if(r.status!=='own_lift_saved'){
            // Put back as it was when only the removal went through.
            if(edit.action==='add')await saveOwnLiftOf(session,{action:'add',dayId:q.dayId,exerciseId:lift.exerciseId,sets:lift.sets});
            return {why:cap(editorWhy(r.reason))+'.',name};
        }
    }
    return {name,from:lift.sets,to:sets,weeks:[],kept:[]};
}
export async function setMuscleSets(session,{weekId,label='',changes=[],exact=false}={}){
    const done=[],refused=[],before=(await session.read())?.view?.plan?.weeks.find(w=>w.id===weekId);
    for(const q of changes){
        const own=isOwnLiftSlot(q.slotId),row=before?.sessions.find(d=>d.dayId===q.dayId)?.exercises.find(e=>e.slotId===q.slotId);
        let r;
        if(own)r=await ownSets(session,q);
        else{
            const x=await setProgramTargets(session,{weekId,dayId:q.dayId,slotId:q.slotId,sets:q.sets});
            r=x.status==='program_changed'?{name:x.label.replace(/ updated$/,''),from:row?.sets,to:q.sets,weeks:x.weeks,kept:x.kept,thisWeek:x.thisWeek}:{why:x.why,name:x.name};
        }
        if(r.why)refused.push({...q,name:q.name??r.name??'',why:r.why});else done.push({q,...r});
        if(r.why&&exact)return {status:'program_not_changed',reason:'MUSCLE_SETS_REFUSED',why:(q.name?q.name+': ':'')+r.why,refused};
    }
    if(!done.length)return {status:'program_not_changed',reason:changes.length?'MUSCLE_SETS_REFUSED':'NOTHING_TO_CHANGE',
        why:refused.length===1?(refused[0].name?refused[0].name+': ':'')+refused[0].why:refused.length?'None of these could be changed.':'Already set that way.',refused};
    const one=done.length===1?done[0]:null;
    return {status:'program_changed',operationId:null,label:one?one.name+' '+one.from+' → '+one.to+' sets':(label?label+': ':'')+done.length+' lifts\' sets',
        weeks:[...new Set(done.flatMap(d=>d.weeks))].sort((a,b)=>a-b),kept:done.flatMap(d=>d.kept.map(k=>one?k:{...k,why:'for '+d.name+', '+k.why})),refused,
        replay:{weekId,label,changes:done.map(d=>d.q),exact:true}};
}
