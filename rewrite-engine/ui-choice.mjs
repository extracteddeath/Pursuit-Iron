// The classic screens are no longer a choice (Haiden, Dec 21: legacy goes
// away). The new design always renders; a route it has not ported yet still
// falls back to the classic screen for that route only. An old stored choice
// or ?ui=classic is cleared.
export const UI_CHOICE_KEY='pi:ui-next';
export function uiNextEnabled(storage=globalThis.localStorage){
    try{storage?.removeItem(UI_CHOICE_KEY);}catch{}
    return true;
}
export function setUiNextEnabled(enabled,{storage=globalThis.localStorage,loc=globalThis.location}={}){
    try{storage?.removeItem(UI_CHOICE_KEY);}catch{}
    if(enabled)try{loc?.reload?.();}catch{}
    return true;
}
