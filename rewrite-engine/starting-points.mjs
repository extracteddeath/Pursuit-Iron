// Progress › PR Vault: a lift's first logged sets, its starting point, until a
// later workout beats it and the engine records a PR. Read-only, from replayed
// finished workouts. Haiden, Dec 28: after three workouts the vault said "No
// records yet". Android draws the same from the phone's own history.
const r0=n=>Math.round(n);
// Epley's estimate, as a rough mark to beat; a set of one is its own load.
export const estimate=(load,reps)=>reps<=1?load:load*(1+reps/30);

// workouts: finished workouts, any order, with rows of {kind, status, actual,
// identity.exerciseId}. recorded: exercise ids that already have a record.
export function startingPoints(workouts,{recorded=new Set(),limit=6}={}){
    const first=new Map();
    for(const w of [...workouts].sort((a,b)=>(a.finishedAt??0)-(b.finishedAt??0))){
        const best=new Map();
        for(const r of w.rows??[]){
            if(r.kind!=='working'||r.status!=='performed'||!r.actual||!(r.actual.reps>0))continue;
            const id=r.identity?.exerciseId,load=Number(r.actual.load)||0;
            if(!id||first.has(id))continue;
            const e=estimate(load,r.actual.reps),b=best.get(id);
            if(!b||e>b.e||(e===b.e&&r.actual.reps>b.reps))best.set(id,{e,load,reps:r.actual.reps,unit:r.actual.unit??'lb'});
        }
        for(const [id,b] of best)first.set(id,{exerciseId:id,at:w.finishedAt??null,...b});
    }
    return [...first.values()].filter(x=>!recorded.has(x.exerciseId)).sort((a,b)=>(b.at??0)-(a.at??0)).slice(0,limit)
        .map(x=>({exerciseId:x.exerciseId,at:x.at,load:x.load,reps:x.reps,unit:x.unit,
            head:x.load>0?`${x.load} ${x.unit} × ${x.reps}`:`${x.reps} ${x.reps===1?'rep':'reps'}`,detail:x.load>0&&x.reps>1?`e1RM about ${r0(x.e)} ${x.unit}`:''}));
}
