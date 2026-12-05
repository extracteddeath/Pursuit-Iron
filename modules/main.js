import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/* main.jsx — the mount. Kept deliberately tiny: App.jsx owns everything, and this file exists only
   so the bundle has an entry that touches the DOM. RootApp is App wrapped in the full-screen
   ErrorBoundary, so a render crash anywhere still shows a recoverable screen. */
import React from "react";
import { createRoot } from "react-dom/client";
import "./wizard-stability.js";
import { appStorageOwnership, reviewIncumbentStartup } from "./app-storage-ownership.js";
import { installAppMotion } from "./ui-motion.js";
import { installNoticeLayout } from "./ui-layout.js";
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
// This candidate still has no production replacement UI; show a safe
// recovery surface rather than mounting either calculation owner.
function AuthorityRecovery({reason}) {
    return _jsxs("main", { role: "main", className: "wpb-app-shell",
        style: { minHeight: "100dvh", display: "grid", placeItems: "center", padding: 24 },
        children: [_jsxs("section", { style: { width: "100%", maxWidth: 440 },
            children: [_jsx("h1", { children: "Training workspace unavailable" }),
                _jsx("p", { children: "The app could not establish exclusive access to your training data. Your original records have not been changed." }),
                _jsx("p", { children: "Close any other Pursuit Iron windows, then try again. If the engine transfer was interrupted, use a compatible recovery build. Do not clear site data." }),
                _jsx("p", { role: "status", children: reason }),
                _jsx("button", { type: "button", onClick: () => window.location.reload(), children: "Retry startup" })] })] });
}
async function boot(){
    let RootApp,reason;
    try{
        await appStorageOwnership.acquire();
        const decision=await reviewIncumbentStartup({storage:globalThis.localStorage,
            indexedDB:globalThis.indexedDB,ownership:appStorageOwnership});
        if(decision.status==="incumbent_startup_ready"){
            RootApp=(await import("./App.js")).default;
            if(!appStorageOwnership.writable())RootApp=undefined;
            if(!RootApp)reason="ENGINE_AUTHORITY_CHANGED_DURING_STARTUP";
        }else reason=decision.reason;
    }catch(error){reason=error?.code??error?.message??"ENGINE_STARTUP_UNRESOLVED";}
    if(!RootApp)appStorageOwnership.release();
    createRoot(rootEl).render(_jsxs(React.StrictMode,{children:[
        RootApp?_jsx(RootApp,{}):_jsx(AuthorityRecovery,{reason}),
        _jsx(BootCommit,{})]}));
}
boot().catch(err=>{
    window.__pursuitBootError=err instanceof Error?err.message:String(err);
    throw err;
});
