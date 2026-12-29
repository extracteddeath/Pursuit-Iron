// The page's side of the plan worker (ui-next/plan-worker.mjs, answers in
// plan-answer.mjs): asks for a plan and waits without holding up the page. Whatever goes wrong (no workers here, an update that
// replaced the file, a crash), the answer is null and the plan is built on the
// page as before, with the same result.
import {nameOf} from './pure-memo.mjs';

const start=()=>new Worker(globalThis.__pursuitRoot?new URL('modules/bundle/plan-worker.js',globalThis.__pursuitRoot):
    new URL('../ui-next/plan-worker.mjs',import.meta.url),{type:'module',name:'pursuit-plans'});
export function createPlanHelper({createWorker=start,limitMs=300000}={}){
    let worker=null,off=typeof Worker==='undefined'&&createWorker===start,n=0,sent=null;
    const waiting=new Map();
    const stop=()=>{off=true;worker?.terminate?.();worker=null;for(const done of [...waiting.values()])done(null);};
    const open=()=>{
        worker=createWorker();
        worker.onmessage=({data})=>waiting.get(data.n)?.(data.error?null:data.result);
        worker.onerror=event=>{event?.preventDefault?.();stop();};
        worker.onmessageerror=stop;
    };
    const ask=(input,options)=>new Promise(resolve=>{
        if(off)return resolve(null);
        const id=++n,{catalog,...asked}=input;
        const timer=setTimeout(stop,limitMs);
        waiting.set(id,result=>{clearTimeout(timer);waiting.delete(id);resolve(result);});
        try{
            if(!worker)open();
            // The catalog is big and hardly ever changes: sent once.
            const name=nameOf(catalog);
            worker.postMessage({n:id,input:asked,options,...(name!==sent?{catalog}:{})});sent=name;
        }catch{stop();}
    });
    // Started ahead of the first question, where one is likely (the program editor).
    ask.open=()=>{if(!off&&!worker)try{open();}catch{stop();}};
    return ask;
}
