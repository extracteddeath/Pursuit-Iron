// The engine as one portable object, for any host that can run JavaScript:
// the native Android app runs this same code (bundled by
// scripts/build-shared-engine.mjs) in an on-device JavaScript engine, so
// every engine change reaches web and native together.
//
// Everything crosses the boundary as JSON text. The host keeps the saved
// workspace: it passes the last saved envelope to open(), and after any call
// that commits it receives the new envelope to save before showing the
// result. The workspace rules are the web store's (workspace-write-rules,
// the same integrity hash and active-workout replay check).
import {createBrowserTrainingController} from './browser-training-controller.mjs';
import {createTrainingScreenSession} from './browser-training-screen.mjs';
import {fingerprint} from './plan-operations.mjs';
import {restoreWorkout} from './session-runtime.mjs';
import {reviewWorkspaceReplacement} from './workspace-write-rules.mjs';
import {normalizeBuilderChoices,BUILDER_PERCENTAGE_OPTIONS} from './browser-builder-choices.mjs';
import {EXERCISES} from '../modules/next-engine/exercise-db.js';

export const SHARED_HOST_VERSION=1;
const fail=code=>{throw Object.assign(new Error(code),{code});};
const EMPTY={revision:0,plans:[],history:[],activeWorkout:null};
const valid=w=>w&&Number.isSafeInteger(w.revision)&&w.revision>=0&&
    Array.isArray(w.plans)&&w.plans.length<=1000&&
    w.legacyPercentageShadow!==true&&w.activeWorkout?.issuance?.legacyPercentageShadow!==true;

async function checkActive(w){
    if(!w.activeWorkout)return;
    const replay=restoreWorkout(w.activeWorkout);
    if(replay.status!=='session_ready'||replay.state.status!=='active'||
        JSON.stringify(replay.state)!==JSON.stringify(w.activeWorkout))fail('WORKSPACE_ACTIVE_REPLAY_CONFLICT');
}
// Same envelope as the web store: {schemaVersion:1, workspace, fingerprint}.
export async function encodeWorkspace(w){
    if(!valid(w))fail('INVALID_WORKSPACE_REPLACEMENT');
    const digest=await fingerprint(w),workspace=JSON.parse(JSON.stringify(w));
    if(await fingerprint(workspace)!==digest)fail('WORKSPACE_SERIALIZATION_CONFLICT');
    await checkActive(workspace);
    return {raw:JSON.stringify({schemaVersion:1,workspace,fingerprint:digest}),workspace,fingerprint:digest};
}
export async function decodeWorkspace(raw){
    let envelope;
    try{envelope=JSON.parse(raw);}catch{fail('WORKSPACE_ENVELOPE_INVALID');}
    const w=envelope?.workspace;
    if(envelope?.schemaVersion!==1||!valid(w)||await fingerprint(w)!==envelope.fingerprint)fail('WORKSPACE_INTEGRITY_CONFLICT');
    await checkActive(w);
    return {raw,workspace:w,fingerprint:envelope.fingerprint};
}

// In-memory store with the web store's compare-and-swap contract. onCommit
// receives each committed envelope; the host persists it.
export async function createMemoryWorkspaceStore(raw,onCommit){
    let current=raw===null||raw===undefined?null:await decodeWorkspace(raw);
    const swap=async(expected,next,restoring)=>{
        expected=structuredClone(expected);next=structuredClone(next);
        if(!Number.isSafeInteger(expected?.revision)||typeof expected?.fingerprint!=='string'||
            !Number.isSafeInteger(next?.revision)||(restoring?next.revision<=expected.revision:next.revision!==expected.revision+1))
            fail('INVALID_WORKSPACE_CAS');
        if(!current||current.workspace.revision!==expected.revision||current.fingerprint!==expected.fingerprint)return false;
        if(restoring&&(current.workspace.activeWorkout||next.activeWorkout))fail('ACTIVE_WORKOUT_RESTORE_LOCK');
        await reviewWorkspaceReplacement(current.workspace,next,restoring);
        const replacement=await encodeWorkspace(next);
        current=replacement;onCommit(replacement.raw);
        return true;
    };
    return {
        async read(){if(!current)fail('WORKSPACE_NOT_INITIALIZED');return structuredClone(current.workspace);},
        async initializeEmpty({accepted}={}){
            if(accepted!==true)fail('EXPLICIT_WORKSPACE_INITIALIZATION_REQUIRED');
            if(current)return false;
            current=await encodeWorkspace(EMPTY);onCommit(current.raw);return true;
        },
        compareAndSwap:(expected,next)=>swap(expected,next,false),
        compareAndSwapRestore:(expected,next)=>swap(expected,next,true)
    };
}

// The host object. config: {today:'YYYY-MM-DD'} is optional and fixes the
// civil date (tests); otherwise the device clock decides. Ids come from the
// host's crypto-quality random source through newId().
export async function createSharedEngine({raw=null,today,newId,now=()=>Date.now()}={}){
    if(typeof newId!=='function')fail('SHARED_HOST_ID_SOURCE_REQUIRED');
    let saved=null;
    const store=await createMemoryWorkspaceStore(raw,r=>{saved=r;});
    if(raw===null||raw===undefined)await store.initializeEmpty({accepted:true});
    // A new empty workspace is saved by the host like any other commit.
    const created=saved;
    const civil=()=>{const d=new Date(now());return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');};
    const timebaseId='shared-'+newId();
    const session=createTrainingScreenSession(createBrowserTrainingController(store),{
        today:today?()=>today:civil,
        clock:()=>({wallMs:now(),timebaseId,elapsedMs:now()}),newId});
    // Plain helpers the native screens need besides the session.
    const helpers={
        normalizeBuilderChoices:a=>normalizeBuilderChoices(a),
        percentageOptions:()=>BUILDER_PERCENTAGE_OPTIONS,
        catalog:()=>EXERCISES,
        version:()=>({host:SHARED_HOST_VERSION})
    };
    return {
        // call(method, argJson) → JSON text {result, saved?}. saved is the
        // envelope to persist when the call committed a change.
        async call(method,argJson){
            saved=null;
            let arg;
            try{arg=argJson===undefined||argJson===null||argJson===''?undefined:JSON.parse(argJson);}catch{return JSON.stringify({error:'INVALID_ARGUMENT_JSON'});}
            const fn=Object.hasOwn(helpers,method)?helpers[method]:typeof session[method]==='function'&&!method.startsWith('_')?session[method]:null;
            if(!fn)return JSON.stringify({error:'UNKNOWN_ENGINE_METHOD',method});
            try{
                const result=await fn(arg);
                return JSON.stringify(saved===null?{result}:{result,saved});
            }catch(error){
                return JSON.stringify({error:error?.code??'ENGINE_CALL_FAILED',message:String(error?.message??error).slice(0,400),...(saved===null?{}:{saved})});
            }
        },
        created:()=>created,
        methods:()=>[...Object.keys(helpers),...Object.keys(session).filter(k=>typeof session[k]==='function')].sort()
    };
}
