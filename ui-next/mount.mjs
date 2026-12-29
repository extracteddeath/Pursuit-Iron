// Mount used by rewrite-engine/browser-training-entry.mjs (loaded lazily).
// B1126: the new design is the only UI; the classic rewrite view is gone.
import {createElement} from 'react';
import {NextApp} from './app.js';
import {configureBuilderDraft} from './models/builder-draft.mjs';
import {followBlurPace} from './models/blur-pace.mjs';
import {ENGINE_AUTHORITY_FENCE_KEY} from '../modules/app-storage-ownership.js';

// index.html loads these in its head, before the first frame; a page without
// them (a test or another host) gets them here, and the returned promise
// settles once they apply, so the app never draws as plain text.
export function ensureKitStyles(doc=globalThis.document){
    if(!doc)return Promise.resolve();
    const waits=[];
    for(const f of ['./fonts/roboto-flex.css','./fonts/android-fonts.css','./kit.css','./palettes.css']){
        let l=doc.querySelector(`link[data-ui-next-kit="${f}"]`);
        if(!l){l=doc.createElement('link');l.rel='stylesheet';l.href=new URL(f,globalThis.__pursuitRoot?new URL('ui-next/',globalThis.__pursuitRoot):import.meta.url).href;l.dataset.uiNextKit=f;doc.head.append(l);}
        if(!l.sheet)waits.push(new Promise(r=>{l.addEventListener('load',r,{once:true});l.addEventListener('error',r,{once:true});setTimeout(r,4000);}));
    }
    return Promise.all(waits).then(()=>{});
}
export function nextElement({session,initial,builderDraftScope,storage=globalThis.localStorage}){
    const marker=builderDraftScope?storage.getItem(ENGINE_AUTHORITY_FENCE_KEY):null;
    configureBuilderDraft(builderDraftScope?{scope:builderDraftScope,storage,guard:()=>marker!==null&&
        storage.getItem(ENGINE_AUTHORITY_FENCE_KEY)===marker}:null);
    ensureKitStyles();
    followBlurPace();
    return createElement(NextApp,{session,initial});
}
