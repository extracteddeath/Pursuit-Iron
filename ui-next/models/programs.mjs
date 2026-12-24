// Switching, archiving, restoring and deleting saved programs. Every change is
// the engine's own reviewed operation; workouts always stay in History.
const words=r=>String(r??'').toLowerCase().replace(/_/g,' ');
const KIND={cycle:'Cycle',block:'Block',continuous:'Auto Coach',program:'Fixed program'};

// The rows of the switcher: the current program first, then by most trained.
export function programRows(screen){
    const now=screen?.selectedPlanId,row=(p,archived)=>({id:p.id,name:p.name,current:p.id===now,archived,
        sub:[KIND[p.kind]??'Program',p.weeks+(p.weeks===1?' week':' weeks'),p.completedWeeks>=p.weeks?'finished':p.completedWeeks?p.completedWeeks+' done':p.issuedWeeks?'started':'not started'].join(' · ')});
    const saved=(screen?.library??[]).map(p=>row(p,false));
    return {saved:[...saved.filter(p=>p.current),...saved.filter(p=>!p.current)],archived:(screen?.archivedLibrary??[]).map(p=>row(p,true)),locked:!!screen?.selectionLocked};
}
export async function switchProgram(session,id){
    const r=await session.select(id);
    return r?.status==='training_screen_ready'?{ok:true}:{ok:false,text:/ACTIVE|LOCK/.test(r?.reason??'')?'Finish your workout first, then switch.':'Couldn\'t switch · '+words(r?.reason??r?.status)};
}
async function dispose(session,id,action){
    const s=await session.read(),r=await session.reviewLibraryDisposition({workspaceRevision:s?.workspaceRevision,planId:id,action});
    if(r?.status!=='operation_review')return {ok:false,text:s?.selectionLocked?'Finish your workout first.':'Couldn\'t '+action+' it · '+words(r?.reason??r?.status)};
    const a=await session.acceptPlanSettings({accepted:true,fingerprint:r.approvalFingerprint});
    return a?.status==='transaction_committed'?{ok:true}:{ok:false,text:'Couldn\'t '+action+' it. Try again.'};
}
// The current program can't be removed while it is current: next is the one
// that takes its place, or null when there is no other.
export async function removeProgram(session,screen,id,action){
    if(id===screen?.selectedPlanId){
        const next=programRows(screen).saved.find(p=>!p.current);
        if(!next)return {ok:false,text:'This is your only program. Create another one first.'};
        const moved=await switchProgram(session,next.id);if(!moved.ok)return moved;
    }
    return dispose(session,id,action);
}
export const restoreProgram=(session,id)=>dispose(session,id,'restore');
export async function undoProgramChange(session,id){
    const s=await session.read(),u=await session.readPlanUndo({workspaceRevision:s?.workspaceRevision,planId:id});
    if(u?.status!=='plan_undo_available')return {ok:false,text:'That can\'t be undone any more.'};
    const r=await session.undoPlanSettings({workspaceRevision:s.workspaceRevision,accepted:true,planId:id,operationId:u.operationId});
    return /undone|applied|committed/.test(r?.status??'')?{ok:true}:{ok:false,text:'Couldn\'t undo · '+words(r?.reason??r?.status)};
}
