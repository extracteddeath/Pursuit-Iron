import {createElement} from 'react';
import {openFencedRewriteRoute} from './browser-training-bootstrap.mjs';
import {createTrainingScreenSession} from './browser-training-screen.mjs';
import {RewriteTrainingScreen} from './browser-training-view.mjs';
import {openBuilderDraftStore} from './browser-builder-draft.mjs';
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
        const builderDraftStore=openBuilderDraftStore({scope:route.builderDraftScope,
            committedPlanIds:initial.library.map(plan=>plan.id)});
        // Opt-in ui-next shell (off unless ?ui=next or localStorage pi:ui-next=1).
        // It renders ported screens and falls back to RewriteTrainingScreen.
        const next=await import('../ui-next/mount.mjs').catch(()=>null);
        const element=next?.uiNextEnabled(storage)?next.nextElement({session,initial,builderDraftStore}):
            createElement(RewriteTrainingScreen,{session,builderDraftStore});
        return {...route,status:'rewrite_screen_ready',session,initial,element};
    }catch(error){
        await route?.close?.();
        return {status:'rewrite_screen_unresolved',reason:error?.code??error?.message??'REWRITE_SCREEN_ROUTE_FAILED',
            allowLegacy:false,allowRewrite:false};
    }
}
