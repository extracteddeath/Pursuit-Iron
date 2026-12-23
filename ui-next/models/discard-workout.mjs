// Drops the workout under way after the athlete has confirmed it. After the app
// is reopened the engine asks for its clock to be settled first; that is done
// once, as in the logger, then the discard is sent again.
export async function discardWorkout(session){
    const ask=async fn=>{let r;for(let i=0;i<20;i++){const s=await session.read(),a=(s?.freestyleView??s?.view)?.activeWorkout??s?.view?.activeWorkout;
        if(!a)return {status:'gone'};
        r=await fn({workspaceRevision:s.workspaceRevision,workoutRevision:a.revision},a);
        if(!/PENDING|STALE_OR_ACTIVE/.test(String(r?.reason??'')))break;await new Promise(x=>setTimeout(x,150));}return r;};
    const send=()=>ask(at=>session.event({...at,type:'discard_workout',approved:true}));
    let r=await send();
    if(r?.reason==='WORKOUT_CLOCK_REVIEW_REQUIRED'){
        await ask((at,a)=>session.recoverClock({...at,choice:a.timer?'restart_remaining':'dismiss_countdown',accepted:true}));
        r=await send();
    }
    const now=await session.read(),left=(now?.freestyleView??now?.view)?.activeWorkout??now?.view?.activeWorkout;
    return {ok:now?.status!=='training_screen_unavailable'&&!left,reason:left?r?.reason??null:null};
}
