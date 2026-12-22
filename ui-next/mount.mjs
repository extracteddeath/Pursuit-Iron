// Mount used by rewrite-engine/browser-training-entry.mjs (loaded lazily).
// B1114: the new screens are the default. ?ui=classic or the "Classic screens"
// setting stores 'pi:ui-next' = '0'; ?ui=next or the setting in the classic
// screens clears it again.
import {createElement} from 'react';
import {NextApp} from './app.js';
import {configureBuilderDraft} from './models/builder-draft.mjs';
import {ENGINE_AUTHORITY_FENCE_KEY} from '../modules/app-storage-ownership.js';
import {RewriteTrainingScreen} from '../rewrite-engine/browser-training-view.mjs';
export {uiNextEnabled,setUiNextEnabled} from '../rewrite-engine/ui-choice.mjs';

export function ensureKitStyles(doc=globalThis.document){
    if(!doc||doc.querySelector('link[data-ui-next-kit]'))return;
    for(const f of ['./fonts/roboto-flex.css','./fonts/android-fonts.css','./kit.css','./palettes.css']){
        const l=doc.createElement('link');l.rel='stylesheet';l.href=new URL(f,globalThis.__pursuitRoot?new URL('ui-next/',globalThis.__pursuitRoot):import.meta.url).href;l.dataset.uiNextKit=f;doc.head.append(l);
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
