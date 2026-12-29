// The page's side of plan-worker.mjs: asks for a plan and waits without
// holding up the page. Whatever goes wrong (no workers here, an update that
// replaced the file, a crash), the answer is null and the plan is built on the
// page as before, with the same result.
const start=()=>new Worker(globalThis.__pursuitRoot?new URL('modules/bundle/plan-worker.js',globalThis.__pursuitRoot):
    new URL('./plan-worker.mjs',import.meta.url),{type:'module',name:'pursuit-plans'});
export function createPlanHelper({createWorker=start,limitMs=120000}={}){
    let worker=null,off=typeof Worker==='undefined'&&createWorker===start,n=0,sent=null;
    const waiting=new Map();
    const stop=()=>{off=true;worker?.terminate?.();worker=null;for(const done of [...waiting.values()])done(null);};
    const open=()=>{
        worker=createWorker();
        worker.onmessage=({data})=>waiting.get(data.n)?.(data.error?null:data.result);
        worker.onerror=event=>{event?.preventDefault?.();stop();};
        worker.onmessageerror=stop;
    };
    return (input,options)=>new Promise(resolve=>{
        if(off)return resolve(null);
        const id=++n,{catalog,...asked}=input;
        const timer=setTimeout(stop,limitMs);
        waiting.set(id,result=>{clearTimeout(timer);waiting.delete(id);resolve(result);});
        try{
            if(!worker)open();
            // The catalog is big and hardly ever changes: sent once.
            worker.postMessage({n:id,input:asked,options,...(catalog!==sent?{catalog}:{})});sent=catalog;
        }catch{stop();}
    });
}
