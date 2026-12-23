// A custom lift made from a catalog lift, for both apps: the reviewed profile
// event, then the same setups as its base lift in every gym that has it, so it
// can be added to a workout (also one under way) like any registered lift.
// A gym it is already in keeps its own setups.
export function withCustomMovements(gym,customs){
    for(const c of customs){
        const base=gym.movements.find(m=>m.exerciseId===c.baseExerciseId);
        if(base&&!gym.movements.some(m=>m.exerciseId===c.exerciseId))gym.movements.push({...structuredClone(base),exerciseId:c.exerciseId});
    }
    return gym;
}
export async function createCustomLift(session,{name,baseExerciseId,notes='',gymFilter=()=>true}={}){
    const s=await session.read();
    const r=await session.reviewProfileChange({workspaceRevision:s.workspaceRevision,type:'custom_exercise',
        value:{name:typeof name==='string'?name.trim():name,baseExerciseId,notes,archived:false},previousEventId:null});
    if(!r?.approvalFingerprint)return {status:'custom_lift_not_created',reason:r?.reason??r?.status??'REFUSED'};
    const a=await session.acceptProfileChange({fingerprint:r.approvalFingerprint,accepted:true});
    if(!['profile_event_ready','profile_already_applied'].includes(a?.status))return {status:'custom_lift_not_created',reason:a?.reason??a?.status??'REFUSED'};
    const lift=r.proposal.after.customExercise;
    const now=await session.read(),dash=await session.readGymDashboard({workspaceRevision:now.workspaceRevision});
    let gyms=0;
    if(dash?.status==='gym_registry_ready'){
        const reg=dash.registry,next=reg.gyms.map(g=>g.active&&gymFilter(g)?withCustomMovements(structuredClone(g),[lift]):g);
        gyms=next.filter((g,i)=>g.movements.length!==reg.gyms[i].movements.length).length;
        if(gyms){
            const rv=await session.reviewGymChange({workspaceRevision:now.workspaceRevision,registryRevision:reg.revision,gyms:next,defaultGymId:reg.defaultGymId});
            const ok=rv?.status==='gym_registry_review'?await session.acceptGymChange({fingerprint:rv.approvalFingerprint,accepted:true}):null;
            if(!['gym_registry_update_ready','gym_registry_already_applied'].includes(ok?.status))gyms=0;
        }
    }
    return {status:'custom_lift_created',exerciseId:lift.exerciseId,name:lift.name,gyms};
}
