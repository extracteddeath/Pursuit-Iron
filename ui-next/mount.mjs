// Mount used by rewrite-engine/browser-training-entry.mjs (loaded lazily).
// B1126: the new design is the only UI; the classic rewrite view is gone.
import {createElement} from 'react';
import {NextApp} from './app.js';
import {configureBuilderDraft} from './models/builder-draft.mjs';
import {ENGINE_AUTHORITY_FENCE_KEY} from '../modules/app-storage-ownership.js';

export function ensureKitStyles(doc=globalThis.document){
    if(!doc||doc.querySelector('link[data-ui-next-kit]'))return;
    for(const f of ['./fonts/roboto-flex.css','./fonts/android-fonts.css','./kit.css','./palettes.css']){
        const l=doc.createElement('link');l.rel='stylesheet';l.href=new URL(f,globalThis.__pursuitRoot?new URL('ui-next/',globalThis.__pursuitRoot):import.meta.url).href;l.dataset.uiNextKit=f;doc.head.append(l);
    }
}
export function nextElement({session,initial,builderDraftScope,storage=globalThis.localStorage}){
    const marker=builderDraftScope?storage.getItem(ENGINE_AUTHORITY_FENCE_KEY):null;
    configureBuilderDraft(builderDraftScope?{scope:builderDraftScope,storage,guard:()=>marker!==null&&
        storage.getItem(ENGINE_AUTHORITY_FENCE_KEY)===marker}:null);
    ensureKitStyles();
    return createElement(NextApp,{session,initial});
}
