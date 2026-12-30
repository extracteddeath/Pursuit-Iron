import {openFencedRewriteRoute} from './browser-training-bootstrap.mjs';
import {createTrainingScreenSession} from './browser-training-screen.mjs';
import {setPlanHelper} from './automatic-intent.mjs';
import {createPlanHelper} from './plan-helper.mjs';
import {letPageBreathe} from './page-breath.mjs';
import {readPresentationTheme,applyPresentationTheme} from '../modules/presentation-theme.js';

// One monotonic identity per document, never persisted as if it were
// a boot-wide clock. A different document explicitly reviews recovery.
let timebaseId;
function browserPlatform(){
    if(typeof globalThis.crypto?.randomUUID!=='function'||typeof globalThis.performance?.now!=='function')
        throw Error('REWRITE_BROWSER_CLOCK_UNAVAILABLE');
    const newId=()=>globalThis.crypto.randomUUID();
    timebaseId??=newId();
    const today=()=>{
        const d=new Date(),pad=v=>String(v).padStart(2,'0');
        return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
    };
    const clock=()=>({timebaseId,wallMs:Date.now(),elapsedMs:Math.floor(globalThis.performance.now())});
    return {newId,today,clock};
}

// Candidate UI entry point for the existing exclusive-authority route.
// No initialization, incumbent fallback, fence writes, or changes to
// the original app mount. Caller owns rendering and closing the route.
export async function openRewriteScreenRoute({storage=globalThis.localStorage,indexedDB=globalThis.indexedDB,
    locks=globalThis.navigator?.locks}={}){
    let route;
    try{
        const platform=browserPlatform();
        setPlanHelper(createPlanHelper());letPageBreathe();
        route=await openFencedRewriteRoute({storage,indexedDB,locks});
        if(route.status!=='rewrite_bootstrap_ready')return route;
        const session=createTrainingScreenSession(route.controller,platform);
        const initial=await session.read();
        if(initial.status!=='training_screen_ready'&&initial.status!=='training_screen_selection_required'){
            await route.close();
            return {status:'rewrite_screen_unresolved',reason:initial.reason??'TRAINING_SCREEN_UNAVAILABLE',allowLegacy:false,allowRewrite:false};
        }
        // Apply the saved palette before the first replacement render.
        applyPresentationTheme(readPresentationTheme(storage),{storage});
        // B1126: the new design is the only UI. If its screens cannot load,
        // startup reports the problem and offers Try again; nothing is written.
        const {nextElement,ensureKitStyles}=await import('../ui-next/mount.mjs');
        // The design applies before the first frame, never plain text first.
        await ensureKitStyles();
        return {...route,status:'rewrite_screen_ready',session,initial,
            element:nextElement({session,initial,builderDraftScope:route.builderDraftScope,storage})};
    }catch(error){
        await route?.close?.();
        return {status:'rewrite_screen_unresolved',reason:error?.code??error?.message??'REWRITE_SCREEN_ROUTE_FAILED',
            allowLegacy:false,allowRewrite:false};
    }
}
