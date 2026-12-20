// Opt-in mount used by rewrite-engine/browser-training-entry.mjs.
// Enable with ?ui=next or localStorage 'pi:ui-next' = '1'. Off by default.
import {createElement} from 'react';
import {NextApp} from './app.js';
import {configureBuilderDraft} from './models/builder-draft.mjs';
import {ENGINE_AUTHORITY_FENCE_KEY} from '../modules/app-storage-ownership.js';
import {RewriteTrainingScreen} from '../rewrite-engine/browser-training-view.mjs';

export function uiNextEnabled(storage=globalThis.localStorage,loc=globalThis.location){
    try{
        const q=new URLSearchParams(loc?.search??'').get('ui');
        if(q==='next'){storage?.setItem('pi:ui-next','1');return true;}
        if(q==='classic'){storage?.removeItem('pi:ui-next');return false;}
        return storage?.getItem('pi:ui-next')==='1';
    }catch{return false;}
}
export function ensureKitStyles(doc=globalThis.document){
    if(!doc||doc.querySelector('link[data-ui-next-kit]'))return;
    for(const f of ['./fonts/roboto-flex.css','./kit.css','./palettes.css']){
        const l=doc.createElement('link');l.rel='stylesheet';l.href=new URL(f,import.meta.url).href;l.dataset.uiNextKit=f;doc.head.append(l);
    }
}
export function nextElement({session,initial,builderDraftStore,builderDraftScope,storage=globalThis.localStorage}){
    const marker=builderDraftScope?storage.getItem(ENGINE_AUTHORITY_FENCE_KEY):null;
    const source=builderDraftScope?storage.getItem('wpb:v1'):null,live=builderDraftScope?storage.getItem('wpb:live'):null;
    configureBuilderDraft(builderDraftScope?{scope:builderDraftScope,storage,guard:()=>marker!==null&&
        storage.getItem(ENGINE_AUTHORITY_FENCE_KEY)===marker&&storage.getItem('wpb:v1')===source&&storage.getItem('wpb:live')===live}:null);
    ensureKitStyles();
    return createElement(NextApp,{session,initial,renderClassic:()=>createElement(RewriteTrainingScreen,{session,builderDraftStore})});
}
