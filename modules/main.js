import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/* main.js — the mount. The app runs on the shared engine only (Haiden, Dec 21:
   "Anything in legacy can just go away"). The original app, its upgrade and
   transfer screens and the classic screens are gone; a device that still holds
   original-app or pre-reset data starts fresh once. */
import React from "react";
import { createRoot } from "react-dom/client";
import "./wizard-stability.js";
import { appStorageOwnership, ENGINE_AUTHORITY_FENCE_KEY, ENGINE_WORKSPACE_DB } from "./app-storage-ownership.js";
import { installAppMotion } from "./ui-motion.js";
import { installNoticeLayout } from "./ui-layout.js";
import { UiAction } from "./ui-primitives.js";
import {readPresentationTheme,applyPresentationTheme} from "./presentation-theme.js";
/* Startup is not complete when createRoot().render() RETURNS — React may commit later.
   This sentinel runs only after a real commit. */
function BootCommit() {
    React.useEffect(() => {
        const disposeMotion = installAppMotion(document.getElementById("root"));
        const disposeLayout = installNoticeLayout(document.getElementById("root"));
        if (typeof window.__pursuitMarkMounted === "function")
            window.__pursuitMarkMounted();
        else
            window.__pursuitMounted = true;
        return () => { disposeLayout(); disposeMotion(); };
    }, []);
    return null;
}
function StartupProblem({reason,onRetry}) {
    const busy=reason==="APP_STORAGE_BUSY";
    return _jsxs("section", { className: "wpb wpb-storage-gate", "data-storage-busy": busy, "aria-labelledby":"storage-gate-title",
        children: [_jsx("h1", { id:"storage-gate-title", children: busy?"Already open elsewhere":"Pursuit Iron couldn't start" }),
            _jsx("p", { role: "status", children: busy?"Pursuit Iron is already open in another tab or app window. Use that window, or close it and try again here.":
                "Something stopped the app from opening your training. Try again; if it keeps happening, close every Pursuit Iron window first." }),
            !busy&&_jsx("p", { className:"mono", children: reason }),
            _jsx(UiAction, { variant: "primary", className:"wpb-primary-action", onClick:onRetry, children: "Try again" })] });
}

// One fresh start per device. Original-app data (wpb:v1, wpb:live) and any
// workspace from before the reset are removed; display choices are kept.
export const FRESH_START_KEY='pi:fresh-start-v1';
const KEEP=new Set(['wpb:boot-theme','pi:theme',FRESH_START_KEY]);
async function freshStartOnce(storage=globalThis.localStorage,indexedDB=globalThis.indexedDB){
    if(storage.getItem(FRESH_START_KEY)!==null)return false;
    const hadData=storage.getItem('wpb:v1')!==null||storage.getItem('wpb:live')!==null||storage.getItem(ENGINE_AUTHORITY_FENCE_KEY)!==null;
    if(hadData){
        await new Promise((resolve,reject)=>{const r=indexedDB.deleteDatabase(ENGINE_WORKSPACE_DB);
            r.onsuccess=()=>resolve();r.onerror=()=>reject(r.error??new Error('WORKSPACE_RESET_FAILED'));
            r.onblocked=()=>reject(Object.assign(new Error('APP_STORAGE_BUSY'),{code:'APP_STORAGE_BUSY'}));});
        for(const key of Object.keys(storage))if((key.startsWith('wpb:')||key.startsWith('pi:'))&&!KEEP.has(key))storage.removeItem(key);
    }
    storage.setItem(FRESH_START_KEY,new Date().toISOString());
    return hadData;
}

const root=createRoot(document.getElementById("root"));
let bootPending=false;
async function boot(){
    if(bootPending)return;
    bootPending=true;
    let reason,replacement;
    try{
        if(await freshStartOnce()){globalThis.location.reload();return;}
        // B1126: one design only, so the old classic-screens choice has no meaning.
        try{globalThis.localStorage.removeItem('pi:ui-next');}catch{}
        if(globalThis.localStorage.getItem(ENGINE_AUTHORITY_FENCE_KEY)===null){
            // A new device: create the shared engine's workspace, then open it.
            appStorageOwnership.require();
            const {initializeFreshRewriteAuthority}=await import("../rewrite-engine/browser-training-bootstrap.mjs");
            const initialized=await initializeFreshRewriteAuthority({storage:globalThis.localStorage,
                indexedDB:globalThis.indexedDB,locks:globalThis.navigator?.locks,newId:()=>globalThis.crypto.randomUUID()});
            if(initialized.status==='fresh_authority_ready'){globalThis.location.reload();return;}
            reason=initialized.reason;
        }else{
            const {openRewriteScreenRoute}=await import("../rewrite-engine/browser-training-entry.mjs");
            const opened=await openRewriteScreenRoute();
            if(opened.status==="rewrite_screen_ready")replacement=opened;
            else reason=opened.reason;
        }
    }catch(error){reason=error?.code??error?.message??"ENGINE_STARTUP_UNRESOLVED";}
    if(!replacement){await appStorageOwnership.release();applyPresentationTheme(readPresentationTheme());}
    else globalThis.addEventListener("pagehide",()=>{void replacement.close();},{once:true});
    bootPending=false;
    root.render(_jsxs(React.StrictMode,{children:[
        replacement?replacement.element:_jsx(StartupProblem,{reason,onRetry:retryBoot}),
        _jsx(BootCommit,{})]}));
}
function retryBoot(){boot().catch(err=>{
    bootPending=false;
    window.__pursuitBootError=err instanceof Error?err.message:String(err);
    throw err;
});}
retryBoot();
