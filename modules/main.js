import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/* main.jsx — the mount. Kept deliberately tiny: App.jsx owns everything, and this file exists only
   so the bundle has an entry that touches the DOM. RootApp is App wrapped in the full-screen
   ErrorBoundary, so a render crash anywhere still shows a recoverable screen. */
import React from "react";
import { createRoot } from "react-dom/client";
import "./wizard-stability.js";
import { appStorageOwnership, reviewIncumbentStartup, ENGINE_AUTHORITY_FENCE_KEY } from "./app-storage-ownership.js";
import { installAppMotion } from "./ui-motion.js";
import { installNoticeLayout } from "./ui-layout.js";
import { UiAction } from "./ui-primitives.js";
/* Startup is not complete when createRoot().render() RETURNS — React/Preact may commit later.
   M44 marked __pursuitMounted too early, which could suppress the pre-mount fallback while the
   first render was still capable of failing. This sentinel runs only after a real commit. */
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
const rootEl = document.getElementById("root");
// Do not evaluate the incumbent application until it has the origin
// lease and has checked for a durable replacement-engine receipt.
// The isolated integration candidate chooses the verified replacement route
// only when a durable fence already exists; no migration is initiated here.
function AuthorityRecovery({reason,onRetry}) {
    const busy=reason==="APP_STORAGE_BUSY";
    return _jsxs("section", { className: "wpb-storage-gate",
        "data-storage-busy": busy, "aria-labelledby":"storage-gate-title",
        children: [_jsx("h1", { id:"storage-gate-title", children: busy?"Already open elsewhere":"Training workspace unavailable" }),
            _jsx("p", { role: "status", children: busy?"Pursuit Iron is already open in another tab or app window. Use that window, or close it and try again here.":"The app could not establish exclusive access to your training data." }),
            _jsx("p", { children: "This window has not changed your saved training or unfinished workout." }),
            !busy&&_jsx("p", { children: "If an engine transfer was interrupted, use a compatible recovery build. Do not clear site data." }),
            !busy&&_jsx("p", { children: reason }),
            _jsx(UiAction, { variant: "primary", className:"wpb-primary-action", onClick:onRetry, children: "Try again" })] });
}
const root=createRoot(rootEl);
let bootPending=false;
async function boot(){
    if(bootPending)return;
    bootPending=true;
    let RootApp,reason,replacement;
    try{
        // A present fence, including a malformed one, is never an
        // invitation to open the incumbent. The replacement route must
        // independently verify both durable authority and its own lease.
        if(globalThis.localStorage.getItem(ENGINE_AUTHORITY_FENCE_KEY)!==null){
            const {openRewriteScreenRoute}=await import("../rewrite-engine/browser-training-entry.mjs");
            const opened=await openRewriteScreenRoute();
            if(opened.status==="rewrite_screen_ready")replacement=opened;
            else reason=opened.reason;
        }else{
        await appStorageOwnership.acquire();
        const decision=await reviewIncumbentStartup({storage:globalThis.localStorage,
            indexedDB:globalThis.indexedDB,ownership:appStorageOwnership});
        if(decision.status==="incumbent_startup_ready"){
            RootApp=(await import("./App.js")).default;
            if(!appStorageOwnership.writable())RootApp=undefined;
            if(!RootApp)reason="ENGINE_AUTHORITY_CHANGED_DURING_STARTUP";
        }else reason=decision.reason;
        }
    }catch(error){reason=error?.code??error?.message??"ENGINE_STARTUP_UNRESOLVED";}
    if(!RootApp)await appStorageOwnership.release();
    if(replacement)globalThis.addEventListener("pagehide",()=>{void replacement.close();},{once:true});
    bootPending=false;
    root.render(_jsxs(React.StrictMode,{children:[
        replacement?replacement.element:RootApp?_jsx(RootApp,{}):_jsx(AuthorityRecovery,{reason,onRetry:retryBoot}),
        _jsx(BootCommit,{})]}));
}
function retryBoot(){boot().catch(err=>{
    bootPending=false;
    window.__pursuitBootError=err instanceof Error?err.message:String(err);
    throw err;
});}
retryBoot();
