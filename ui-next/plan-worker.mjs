// Goes through making a program on a copy of the saved data, away from the
// page, so the page stays smooth while the engine builds. Nothing here is
// saved or decided: the page runs the same step itself afterwards, and finds
// each cycle already built (models/plan-builds.mjs).
import {createBrowserTrainingController} from '../rewrite-engine/browser-training-controller.mjs';
import {createTrainingScreenSession} from '../rewrite-engine/browser-training-screen.mjs';
import {fingerprint} from '../rewrite-engine/plan-operations.mjs';
import {watchBuilds} from '../rewrite-engine/automatic-intent.mjs';
import {answer} from '../rewrite-engine/plan-answer.mjs';

export async function rehearseCreate({workspace,request,today},report,platform={newId:()=>crypto.randomUUID(),now:()=>Date.now()}){
    let w=workspace;const timebaseId=platform.newId(),began=platform.now();
    const store={read:async()=>structuredClone(w),compareAndSwap:async(expected,next)=>{
        if(expected.revision!==w.revision||expected.fingerprint!==await fingerprint(w))return false;w=structuredClone(next);return true;}};
    const session=createTrainingScreenSession(createBrowserTrainingController(store),{newId:platform.newId,today:()=>today,
        clock:()=>({timebaseId,wallMs:platform.now(),elapsedMs:platform.now()-began})});
    watchBuilds(report);
    try{
        await session.read();
        const r=await session.reviewCreatePlan({...request,workspaceRevision:w.revision});
        if(r?.status==='operation_review')await session.acceptPlanSettings({accepted:true,fingerprint:r.approvalFingerprint});
    }finally{watchBuilds(null);}
}
if(typeof WorkerGlobalScope!=='undefined'&&globalThis instanceof WorkerGlobalScope)
    globalThis.onmessage=async({data})=>{
        // One plan asked for by a change to a program (rewrite-engine/plan-helper.mjs).
        if(data.n)return void globalThis.postMessage(answer(data));
        const built=[];
        try{await rehearseCreate(data,(key,result)=>built.push([key,result]));}catch{/* the page builds what is missing */}
        globalThis.postMessage({id:data.id,built});
    };
