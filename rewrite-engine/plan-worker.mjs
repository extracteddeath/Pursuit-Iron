// The plan builder off the page's own thread (plan-helper.mjs), so building or
// rebuilding a long cycle never holds up a scroll, a tap or a drag.
// Pure: a question in, the same answer planAutomaticCycle gives anywhere.
import {planAutomaticCycle} from './automatic-intent.mjs';

let catalog=null;
export function answer({n,input,options,catalog:sent}){
    if(sent)catalog=sent;
    try{return {n,result:planAutomaticCycle({...input,catalog},options)};}
    catch(error){return {n,error:String(error?.message??error)};}
}
if(typeof WorkerGlobalScope!=='undefined'&&globalThis instanceof WorkerGlobalScope)
    globalThis.onmessage=event=>globalThis.postMessage(answer(event.data));
