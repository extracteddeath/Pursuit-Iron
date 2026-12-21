// Which screens the replacement route renders: the new design (ui-next) or
// the classic rewrite screens. A device-only display choice; it never touches
// the workspace. The new design is the default from build 1114.
export const UI_CHOICE_KEY='pi:ui-next';
export function uiNextEnabled(storage=globalThis.localStorage,loc=globalThis.location){
    try{
        const q=new URLSearchParams(loc?.search??'').get('ui');
        if(q==='next'){storage?.removeItem(UI_CHOICE_KEY);return true;}
        if(q==='classic'){storage?.setItem(UI_CHOICE_KEY,'0');return false;}
        return storage?.getItem(UI_CHOICE_KEY)!=='0';
    }catch{return true;}
}
// Persist the choice and reload so the route mounts the chosen screens cleanly.
export function setUiNextEnabled(enabled,{storage=globalThis.localStorage,loc=globalThis.location}={}){
    try{
        if(enabled)storage?.removeItem(UI_CHOICE_KEY);else storage?.setItem(UI_CHOICE_KEY,'0');
    }catch{return false;}
    try{const url=new URL(loc.href);url.searchParams.delete('ui');loc.replace(url.href);}catch{loc?.reload?.();}
    return true;
}
