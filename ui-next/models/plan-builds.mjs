// Has a worker build a program first, so making one never holds the page still.
// Whatever goes wrong there, the page builds it itself, as it always could.
import {seedBuilds} from '../../rewrite-engine/automatic-intent.mjs';
const newWorker=()=>new Worker(globalThis.__pursuitRoot?new URL('modules/bundle/plan-worker.js',globalThis.__pursuitRoot):new URL('../plan-worker.mjs',import.meta.url),{type:'module',name:'pursuit-plan-builder'});

export function planBuilds({makeWorker=newWorker,seed=seedBuilds,limitMs=300000}={}){
    let worker=null,job=null,id=0,broken=false;
    const stop=()=>{worker?.terminate();worker=null;};
    const settle=()=>{const j=job;job=null;if(j){clearTimeout(j.timer);j.done();}};
    const open=()=>{
        if(worker||broken||typeof Worker==='undefined'&&makeWorker===newWorker)return;
        try{
            const w=worker=makeWorker();
            w.onmessage=({data})=>{console.log('DBG worker message',data?.id,job?.id,(data?.built??[]).length);if(worker!==w||data?.id!==job?.id)return;seed(data.built??[]);settle();};
            w.onerror=w.onmessageerror=e=>{console.log('DBG worker error',String(e?.message??e?.type));e?.preventDefault?.();if(worker!==w)return;broken=true;stop();settle();};
        }catch{broken=true;worker=null;}
    };
    return {
        // Loads the engine there while the first questions are answered.
        open,
        // Settles once the program is built, or can't be there. Never fails.
        create:(session,request)=>new Promise(done=>{
            if(job){stop();settle();} // the choices changed: that program isn't wanted any more
            open();
            if(!worker)return done();
            const own=job={id:++id,done,timer:setTimeout(()=>{if(job===own){stop();settle();}},limitMs)};
            Promise.resolve(session.rehearsalSource()).then(from=>{if(job===own)worker.postMessage({id:own.id,...from,request});})
                .catch(()=>{if(job===own)settle();});
        }),
        close(){stop();settle();}
    };
}
