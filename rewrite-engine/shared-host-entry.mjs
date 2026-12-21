// Entry point of the shared engine bundle. The host evaluates the bundle once
// and then talks to globalThis.PursuitEngine with JSON text only:
//   open(savedEnvelopeOrNull, entropyHex, todayOrNull) → '{"methods":[...], "saved"?:…}'
//     (saved: the new empty workspace to persist when nothing was saved yet)
//   call(method, argJsonOrNull, entropyHex)            → '{"result":…, "saved"?:…}'
// Both return promises. entropyHex is at least 32 fresh secure random bytes.
import {createSharedEngine,SHARED_HOST_VERSION} from './shared-host.mjs';

let engine=null;
globalThis.PursuitEngine={
    version:SHARED_HOST_VERSION,
    async open(raw,entropy,today){
        globalThis.__pursuitAddEntropy?.(entropy);
        try{
            engine=await createSharedEngine({raw:raw??null,today:today??undefined,newId:()=>globalThis.crypto.randomUUID()});
            const created=engine.created();
            return JSON.stringify(created===null?{methods:engine.methods()}:{methods:engine.methods(),saved:created});
        }catch(error){engine=null;return JSON.stringify({error:error?.code??'ENGINE_OPEN_FAILED',message:String(error?.message??error).slice(0,400)});}
    },
    async call(method,arg,entropy){
        if(!engine)return JSON.stringify({error:'ENGINE_NOT_OPEN'});
        try{globalThis.__pursuitAddEntropy?.(entropy);}catch{return JSON.stringify({error:'HOST_ENTROPY_REQUIRED'});}
        return engine.call(String(method),arg??null);
    }
};
