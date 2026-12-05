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
    const pending=reason==="ENGINE_AUTHORITY_HANDOFF_INCOMPLETE";
    const [review,setReview]=React.useState(null);
    const [working,setWorking]=React.useState(false);
    const [notice,setNotice]=React.useState(null);
    const inFlight=React.useRef(false);
    async function recover(finish){
        if(inFlight.current)return;
        inFlight.current=true;setWorking(true);setNotice(null);
        try{
            const {reviewFencedRewriteRecovery,finishFencedRewriteRecovery}=await import("../rewrite-engine/browser-training-bootstrap.mjs");
            const platform={storage:globalThis.localStorage,indexedDB:globalThis.indexedDB,locks:globalThis.navigator?.locks};
            const result=finish?await finishFencedRewriteRecovery(platform,{
                accepted:true,fingerprint:review.approvalFingerprint,operationId:review.operationId
            }):await reviewFencedRewriteRecovery(platform);
            if(result.status==="rewrite_recovery_review")setReview(result);
            else if(result.status==="rewrite_recovery_completed"){setReview(null);onRetry();}
            else {setReview(null);setNotice(result.reason??"ENGINE_HANDOFF_RECOVERY_FAILED");}
        }catch(error){setReview(null);setNotice(error?.code??error?.message??"ENGINE_HANDOFF_RECOVERY_FAILED");}
        finally{inFlight.current=false;setWorking(false);}
    }
    return _jsxs("section", { className: "wpb-storage-gate",
        "data-storage-busy": busy, "aria-labelledby":"storage-gate-title",
        children: [_jsx("h1", { id:"storage-gate-title", children: busy?"Already open elsewhere":pending?"Engine transfer interrupted":"Training workspace unavailable" }),
            _jsx("p", { role: "status", children: busy?"Pursuit Iron is already open in another tab or app window. Use that window, or close it and try again here.":"The app could not establish exclusive access to your training data." }),
            _jsx("p", { children: "This window has not changed your saved training or unfinished workout." }),
            !busy&&_jsx("p", { children: pending?"Your previous transfer can be reviewed before it is resumed. Do not clear site data.":"If an engine transfer was interrupted, use a compatible recovery build. Do not clear site data." }),
            pending&&review&&_jsxs("div",{ "data-engine-transfer-review":true,children:[
                _jsx("h2",{children:"Review interrupted transfer"}),
                _jsx("p",{children:review.planCount+" training plans and "+review.archivedHistoryCount+" archived history records."}),
                _jsx("p",{children:"This finishes the previously approved transfer. The original training archive will remain unchanged."}),
                _jsx(UiAction,{variant:"primary",disabled:working,onClick:()=>recover(true),children:"Finish reviewed transfer"}),
                _jsx(UiAction,{disabled:working,onClick:()=>setReview(null),children:"Cancel review"})
            ]}),
            pending&&!review&&_jsx(UiAction,{variant:"primary",disabled:working,onClick:()=>recover(false),children:"Review interrupted transfer"}),
            notice&&_jsx("p",{role:"alert",children:notice}),
            !busy&&_jsx("p", { children: reason }),
            _jsx(UiAction, { variant: "primary", className:"wpb-primary-action", disabled:working, onClick:()=>{setReview(null);setNotice(null);onRetry();}, children: "Try again" })] });
}
// A distinct, fresh document owns transfer review. Never mount the
// incumbent writer alongside it, and never carry an old in-memory review
// across navigation. A fence always takes precedence over this route.
const transferReviewRequested=()=>globalThis.location.hash==="#engine-transfer-review";
function leaveTransferReview(){
    const url=new URL(globalThis.location.href);
    url.hash="";
    globalThis.history.replaceState(null,"",url.href);
    globalThis.location.reload();
}
function TransferReviewPage({Inventory,transfer}){
    return _jsxs("main",{className:"wpb-page-shell wpb-settings","data-exclusive-transfer-review":true,children:[
        _jsx("header",{className:"wpb-backup-heading",children:_jsx("h1",{children:"Engine transfer review"})}),
        _jsxs("div",{className:"wpb-scroll wpb-page-scroll",children:[
            _jsx("p",{children:"Training is paused in this window while you review the saved data. The current engine has not been replaced."}),
            _jsx(Inventory,{isolated:true,readInventory:transfer.readInventory,readProgramming:transfer.readProgramming,readContinuity:transfer.readContinuity})
        ]}),
        _jsx(UiAction,{variant:"tonal",onClick:leaveTransferReview,children:"Return to current training"})
    ]});
}
const root=createRoot(rootEl);
let bootPending=false;
async function boot(){
    if(bootPending)return;
    bootPending=true;
    let RootApp,reason,replacement,TransferInventory,transfer;
    try{
        // A present fence, including a malformed one, is never an
        // invitation to open the incumbent. The replacement route must
        // independently verify both durable authority and its own lease.
        if(globalThis.localStorage.getItem(ENGINE_AUTHORITY_FENCE_KEY)!==null){
            const {openRewriteScreenRoute}=await import("../rewrite-engine/browser-training-entry.mjs");
            const opened=await openRewriteScreenRoute();
            if(opened.status==="rewrite_screen_ready")replacement=opened;
            else reason=opened.reason;
        }else if(transferReviewRequested()){
            // Even an accidental import of an incumbent writer cannot
            // write through its singleton while the private review owns storage.
            appStorageOwnership.require();
            const {openExclusiveTransferReview}=await import("../rewrite-engine/browser-training-bootstrap.mjs");
            const {EXERCISES}=await import("./engine-api.js");
            const opened=await openExclusiveTransferReview({storage:globalThis.localStorage,
                indexedDB:globalThis.indexedDB,locks:globalThis.navigator?.locks,baseCatalog:EXERCISES});
            if(opened.status==="exclusive_transfer_review_ready"){
                transfer=opened;
                TransferInventory=(await import("./backup-restore-panel.js")).EngineTransferInventory;
            }else reason=opened.reason;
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
    if(!TransferInventory)await transfer?.close();
    else globalThis.addEventListener("pagehide",()=>{void transfer.close();},{once:true});
    if(replacement)globalThis.addEventListener("pagehide",()=>{void replacement.close();},{once:true});
    bootPending=false;
    root.render(_jsxs(React.StrictMode,{children:[
        replacement?replacement.element:TransferInventory?_jsx(TransferReviewPage,{Inventory:TransferInventory,transfer}):RootApp?_jsx(RootApp,{}):_jsx(AuthorityRecovery,{reason,onRetry:retryBoot}),
        _jsx(BootCommit,{})]}));
}
function retryBoot(){boot().catch(err=>{
    bootPending=false;
    window.__pursuitBootError=err instanceof Error?err.message:String(err);
    throw err;
});}
retryBoot();
