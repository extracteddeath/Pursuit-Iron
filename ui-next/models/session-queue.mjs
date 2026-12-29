// The app's one way to the training session. The engine does one thing at a
// time and refuses anything asked meanwhile; screens used to retry on a timer,
// so a screen with six reads filled in piece by piece over seconds. Here calls
// wait their turn: what the athlete does first, then what a screen shows, then
// what is read ahead. A dashboard read again with nothing changed is answered
// from the last time.
const VIEWS=new Set(['readHistory','readPerformanceDashboard','readStrengthDashboard','readProfileDashboard','readGymDashboard',
    'readInjuryDashboard','readFreestyleDashboard','readTodayOutlook','readTodayReadiness','readFinishedWorkoutRemovals']);
// These answer at once from what is on screen, or must see the engine as it is now.
const DIRECT=/^(lastRead|invalidate|reviewClock$|scratch$|rehearsalSource$|warmHistory$)/;
const KEEP=60,READ_MS=20000;
const settled=r=>!!r&&r.reason===undefined&&!/unresolved|refused|error/.test(String(r.status??''));

export function queueSession(session,{today=()=>new Date().toDateString(),now=()=>Date.now()}={}){
    const lanes=[[],[],[]];let running=false,epoch=0,screen=null;const kept=new Map();
    async function drain(){
        if(running)return;running=true;
        try{for(let job;(job=lanes[0].shift()??lanes[1].shift()??lanes[2].shift());){
            // "Stale" means the data moved on without us (another tab, a restore):
            // what is remembered is old, so the screen's next try reads afresh.
            try{const r=await job.run();if(/STALE/.test(String(r?.reason??'')))changed();job.done(r);}catch(e){job.fail(e);}
        }}finally{running=false;}
    }
    const enqueue=(lane,run)=>new Promise((done,fail)=>{lanes[lane].push({run,done,fail});void drain();});
    // A change may touch anything: forget the screen, and any view that was
    // read before it. Views carry their workspace revision, so one already
    // under way for the old revision can't answer for the new one.
    const changed=()=>{epoch++;screen=null;kept.clear();};
    // Another tab may have saved while this one was away.
    globalThis.document?.addEventListener?.('visibilitychange',changed);
    const read=(lane=1)=>{
        if(screen&&screen.epoch===epoch&&screen.day===today()&&now()-screen.at<READ_MS)return screen.value;
        const at=epoch,value=enqueue(lane,()=>session.read());
        const entry=screen={epoch:at,day:today(),at:now(),value};
        const drop=()=>{if(screen===entry)screen=null;};
        value.then(r=>{if(!r||r.reason!==undefined)drop();},drop);
        return value;
    };
    // Moving between screens: the remembered screen is shown at once, and this
    // checks it after the new screen has asked for its numbers and got them.
    let checking=null;
    const check=()=>checking??=new Promise(r=>setTimeout(r,60)).then(()=>enqueue(2,async()=>{
        checking=null;const at=epoch,before=screen,r=await session.read();
        if(!r||r.reason!==undefined||at!==epoch)return r;
        const known=before&&await before.value.catch(()=>null);
        if(known&&known.workspaceRevision!==r.workspaceRevision)changed();
        screen={epoch,day:today(),at:now(),value:Promise.resolve(r)};
        return r;
    }));
    const view=(name,args,lane=1)=>{
        // The selected program isn't part of the revision.
        const key=JSON.stringify([name,args[0]??null,today(),session.lastRead?.()?.selectedPlanId??null]),known=kept.get(key);
        if(known)return known;
        const value=enqueue(lane,()=>session[name](...args));kept.set(key,value);
        if(kept.size>KEEP)kept.delete(kept.keys().next().value);
        const drop=()=>{if(kept.get(key)===value)kept.delete(key);};
        value.then(r=>{if(!settled(r))drop();},drop);
        return value;
    };
    const wrap=(name,fn,ahead)=>{
        // read({fresh:true}) is an outright refresh: never the remembered screen.
        if(name==='read')return o=>{if(o?.check===true&&!ahead)return check();if(o?.fresh===true&&!ahead)screen=null;return read(ahead?2:1);};
        if(DIRECT.test(name))return (...a)=>fn.apply(session,a);
        if(VIEWS.has(name))return (...a)=>view(name,a,ahead?2:1);
        // A copy of the data changes nothing either, and an automatic one can wait its turn.
        if(name==='exportBackup')return (...a)=>enqueue(ahead?2:1,()=>fn.apply(session,a));
        if(ahead)return async()=>({status:'read_ahead_only',reason:'READ_AHEAD_ONLY'});
        if(/^read/.test(name))return (...a)=>enqueue(1,()=>fn.apply(session,a));
        // A review only looks: nothing is saved until it is accepted.
        if(/^review/.test(name))return (...a)=>enqueue(0,()=>fn.apply(session,a));
        return (...a)=>enqueue(0,async()=>{try{return await fn.apply(session,a);}finally{changed();}});
    };
    const face=ahead=>{const made=new Map();
        // Around an empty object: the session is frozen, and a proxy may not
        // answer differently for a frozen property.
        return new Proxy({},{has:(_,name)=>name in session||name==='ahead',get(_,name){
            if(name==='ahead')return reader;
            const fn=session[name];if(typeof fn!=='function'||typeof name!=='string')return fn;
            if(made.get(name)?.fn!==fn)made.set(name,{fn,call:wrap(name,fn,ahead)});
            return made.get(name).call;
        }});
    };
    // The same views, asked for only when nothing else is waiting, so a screen
    // that hasn't been opened yet has its numbers ready. It can't change anything.
    const reader=face(true);
    return face(false);
}
