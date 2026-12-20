// The one theme model for ui-next. Palette and mode are chosen only on the
// Theme screen (screens/themes.js); Settings shows a read-only summary row.
//
//   palette: the app's saved palette id (modules/presentation-theme.js store,
//            same ids as tokens.json), so classic screens and ui-next agree.
//   pref:    'system' | 'light' | 'dark', stored as pi:ui-next-mode. With no
//            stored value, a migrated user keeps their palette's original base
//            (tokens.json legacyBase), as the design specifies.
//   mode:    the resolved 'light' | 'dark' actually shown.
// The workout logger's "Dark gym mode" is a logger-only override
// (pi:ui-next:gym-dark) and never changes pref.
import {applyPresentationTheme,readPresentationTheme} from '../modules/presentation-theme.js';
import tokens from './tokens.json' with {type:'json'};

export const PALETTES=Object.entries(tokens.color.palettes).filter(([k])=>!k.startsWith('_')).map(([id,p])=>({id,...p}));
const MODE_KEY='pi:ui-next-mode',GYM_KEY='pi:ui-next:gym-dark';
export const PREF_LABEL={system:'Follow system',light:'Light',dark:'Dark'};
const get=k=>{try{return globalThis.localStorage?.getItem(k);}catch{return null;}};
const set=(k,v)=>{try{v==null?globalThis.localStorage?.removeItem(k):globalThis.localStorage?.setItem(k,v);}catch{}globalThis.dispatchEvent?.(new Event('pi:theme'));};
const sysDark=()=>!!globalThis.matchMedia?.('(prefers-color-scheme: dark)')?.matches;

export function readTheme(){
    let palette=readPresentationTheme(globalThis.localStorage);
    if(!tokens.color.palettes[palette])palette='ember';
    const stored=get(MODE_KEY);
    const pref=stored==='light'||stored==='dark'||stored==='system'?stored:(tokens.color.palettes[palette].legacyBase??'system');
    const mode=pref==='system'?(sysDark()?'dark':'light'):pref;
    const p=tokens.color.palettes[palette];
    return {palette,name:p.name,pref,prefLabel:PREF_LABEL[pref],mode,swatch:p[mode].p,gymDark:get(GYM_KEY)==='1'};
}
export function setPalette(id){
    if(!tokens.color.palettes[id])return;
    // Pin the current mode first, so a palette with a different legacy base
    // doesn't silently flip light/dark when the athlete only changed colour.
    if(!get(MODE_KEY))set(MODE_KEY,readTheme().pref);
    applyPresentationTheme(id,{storage:globalThis.localStorage});
    set('pi:ui-next:palette-changed',String(Date.now()));
}
export function setPref(pref){if(PREF_LABEL[pref])set(MODE_KEY,pref);}
export function setGymDark(on){set(GYM_KEY,on?'1':null);}
