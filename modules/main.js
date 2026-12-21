import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/* main.jsx — the mount. Kept deliberately tiny: App.jsx owns everything, and this file exists only
   so the bundle has an entry that touches the DOM. RootApp is App wrapped in the full-screen
   ErrorBoundary, so a render crash anywhere still shows a recoverable screen. */
import React from "react";
import { createRoot } from "react-dom/client";
import "./wizard-stability.js";
import { appStorageOwnership, reviewIncumbentStartup, inspectExistingEngineWorkspace, ENGINE_AUTHORITY_FENCE_KEY } from "./app-storage-ownership.js";
import { installAppMotion } from "./ui-motion.js";
import { installNoticeLayout } from "./ui-layout.js";
import { UiAction, UiField } from "./ui-primitives.js";
import {readPresentationTheme,applyPresentationTheme} from "./presentation-theme.js";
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
    return _jsxs("section", { className: "wpb wpb-storage-gate",
        "data-storage-busy": busy, "aria-labelledby":"storage-gate-title",
        children: [_jsx("h1", { id:"storage-gate-title", children: busy?"Already open elsewhere":pending?"Engine transfer interrupted":"Training workspace unavailable" }),
            _jsx("p", { role: "status", children: busy?"Pursuit Iron is already open in another tab or app window. Use that window, or close it and try again here.":"The app could not establish exclusive access to your training data." }),
            _jsx("p", { children: "The original training archive and unfinished workout are protected. An interrupted authority assignment may require recovery." }),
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
const originalRestoreRequested=()=>globalThis.location.hash==="#restore-original-app";
// Explicit empty-partition restore only. Existing authority always wins.
async function assertEmptyOriginalDestination(){
    if(!appStorageOwnership.writable()||localStorage.getItem(ENGINE_AUTHORITY_FENCE_KEY)!==null||
        localStorage.getItem('wpb:v1')!==null||localStorage.getItem('wpb:live')!==null||
        await inspectExistingEngineWorkspace(indexedDB)!==null||
        !appStorageOwnership.writable()||localStorage.getItem(ENGINE_AUTHORITY_FENCE_KEY)!==null||localStorage.getItem('wpb:v1')!==null||localStorage.getItem('wpb:live')!==null)
        throw Error('Original-app restore requires a separate empty browser storage partition.');
}
function OriginalAppRestore(){
    const [review,setReview]=React.useState(null),[error,setError]=React.useState(''),[busy,setBusy]=React.useState(false);
    const epoch=React.useRef(0),flight=React.useRef(false);
    async function select(event){
        const id=++epoch.current,file=event.target.files?.[0];setReview(null);setError('');
        if(!file)return;
        try{
            if(file.size>20*1024*1024)throw Error('Archive exceeds supported size.');
            const raw=await file.text(),d=JSON.parse(raw);
            const {parseStoredData,STORE_VERSION}=await import('./engine-api.js');
            if(d.v!==STORE_VERSION||!Array.isArray(d.saved)||!Array.isArray(d.history))throw Error('Choose the original archive exported by the recovery review.');
            const checked=parseStoredData(raw);
            if(checked.saved?.length!==d.saved.length||checked.history?.length!==d.history.length||
                (checked.cycles??[]).length!==(d.cycles??[]).length||
                checked.pinnedId!==d.pinnedId)throw Error('Compatibility review changed the training inventory or selection.');
            await assertEmptyOriginalDestination();
            if(id===epoch.current)setReview({raw,programs:d.saved.length,history:d.history.length,cycles:(d.cycles??[]).length,gyms:(d.gyms??[]).length});
        }catch(e){if(id===epoch.current)setError(e.message);}
    }
    async function restore(){
        if(!review||flight.current)return;flight.current=true;setBusy(true);setError('');
        try{
            await assertEmptyOriginalDestination();
            localStorage.setItem('wpb:v1',review.raw);
            if(localStorage.getItem('wpb:v1')!==review.raw)throw Error('Original archive could not be verified after saving.');
            await appStorageOwnership.release();
            const url=new URL(location.href);url.hash='';history.replaceState(null,'',url.href);location.reload();
        }catch(e){setError(e.message);setBusy(false);flight.current=false;}
    }
    return _jsxs('section',{className:'wpb wpb-storage-gate','data-original-isolated-restore':true,children:[
        _jsx('h1',{children:'Restore original Pursuit Iron'}),
        _jsx('p',{children:'Use a separate empty browser profile or independent site. Keep the activated installation and encrypted backup intact. Do not train in both installations.'}),
        _jsxs('label',{children:['Verified original archive file',_jsx(UiField,{bare:true,type:'file',accept:'.json,application/json',disabled:busy,onChange:select})]}),
        review&&_jsxs('div',{'data-original-restore-summary':true,children:[
            _jsx('p',{children:review.programs+' programs · '+review.cycles+' cycles · '+review.history+' history records · '+review.gyms+' gyms'}),
            _jsx(UiAction,{variant:'primary',disabled:busy,onClick:restore,children:'Restore original archive in this installation'})
        ]}),
        error&&_jsx('p',{role:'alert',children:error})
    ]});
}
function leaveTransferReview(){
    const url=new URL(globalThis.location.href);
    url.hash="";
    globalThis.history.replaceState(null,"",url.href);
    globalThis.location.reload();
}
function SavedTransferRecovery({transfer}){
    const [review,setReview]=React.useState(transfer.savedTransfer);
    const [confirm,setConfirm]=React.useState(false);
    const [activation,setActivation]=React.useState(null),[activationIntent,setActivationIntent]=React.useState(null);
    const [busy,setBusy]=React.useState(false),[notice,setNotice]=React.useState(null);
    const running=React.useRef(false);
    const ready=review?.status==="saved_initial_transfer_review";
    const localToday=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');};
    const resetActivation=()=>{setActivation(null);setActivationIntent(null);};
    const run=async(action)=>{
        if(running.current)return;
        running.current=true;setBusy(true);setNotice(null);
        try{
            if(action==='discard'){
                const r=await transfer.discardSavedTransfer({review,approval:{accepted:true,fingerprint:review.reviewFingerprint}});
                if(r.status==="initial_transfer_discarded"){leaveTransferReview();return;}
                setNotice(r.reason??"TRANSFER_DISCARD_FAILED");setConfirm(false);resetActivation();
                setReview(await transfer.reviewSavedTransfer());
            }else if(action==='review_activation'){
                const request={savedReviewFingerprint:review.reviewFingerprint,today:localToday()};
                const r=await transfer.reviewActivation(request);
                if(r.status==='initial_transfer_activation_review'){setActivation(r);setActivationIntent(request);setConfirm(false);}
                else {setNotice(r.reason??'ACTIVATION_REVIEW_FAILED');setReview(await transfer.reviewSavedTransfer());}
            }else if(action==='activate'){
                if(!activation||activationIntent.today!==localToday()){
                    setNotice('The date has changed. Review activation again.');resetActivation();return;
                }
                const r=await transfer.activateReviewed({request:activationIntent,review:activation,
                    approval:{accepted:true,fingerprint:activation.approvalFingerprint}});
                if(r.status==='initial_transfer_activated'||r.reloadRequired){leaveTransferReview();return;}
                setNotice(r.reason??'ACTIVATION_FAILED');resetActivation();
                setReview(await transfer.reviewSavedTransfer());
            }else{setReview(await transfer.reviewSavedTransfer());setConfirm(false);resetActivation();}
        }catch{
            if(action==='activate'&&globalThis.localStorage.getItem(ENGINE_AUTHORITY_FENCE_KEY)!==null){leaveTransferReview();return;}
            setNotice("TRANSFER_RECOVERY_FAILED");setConfirm(false);resetActivation();
        }
        finally{running.current=false;setBusy(false);}
    };
    // Preparing the activation summary is read-only. The user has
    // already chosen to save the candidate, not to switch writers.
    // Prepare once on cold recovery; cancel/refresh remain intentional.
    const preparedOnOpen=React.useRef(false);
    React.useEffect(()=>{
        if(preparedOnOpen.current)return;
        preparedOnOpen.current=true;
        if(ready&&review.proposal.sourceMatches)void run('review_activation');
    },[]);
    return _jsxs("section",{className:"wpb-backup-review","data-saved-initial-transfer-recovery":true,children:[
        _jsx("h2",{children:"Ready to switch engines"}),
        _jsx("p",{children:"Your reviewed training has been saved safely. The current engine is unchanged until you confirm activation."}),
        ready?_jsxs("div",{children:[
            _jsx("p",{children:review.proposal.planCount+" training plans · "+review.proposal.archivedHistoryCount+" archived history records"}),
            _jsx("p",{children:review.proposal.sourceMatches?"The original saved data still matches the approved transfer.":"The original data has changed. This inactive transfer must be discarded and reviewed again."}),
            activation?_jsxs('div',{'data-initial-activation-review':true,children:[
                _jsx('h3',{children:'Review engine activation'}),
                _jsx('p',{children:activation.proposal.planCount+' training plans · '+activation.proposal.archivedHistoryCount+' archived history records'}),
                _jsx('p',{children:'Current plan: '+(activation.proposal.selectedPlan?.name??'Choose a plan after activation')}),
                activation.proposal.nextWorkout&&_jsx('p',{children:'Next workout: '+(activation.proposal.nextWorkout.intent??'Training session')+' · '+activation.proposal.nextWorkout.workingSets+' working sets'+(activation.proposal.nextWorkout.issueEligible?'':' · Calendar review required before starting')}),
                !activation.proposal.hasGymRegistry&&_jsx('p',{children:'Equipment setup is required before starting a workout.'}),
                _jsx('p',{children:'This switches training to the replacement engine on this device. The original archive is preserved, but the old engine will no longer open. If activation is interrupted, reopen the app to recover the reviewed transfer.'}),
                _jsx(UiAction,{variant:'primary',disabled:busy,onClick:()=>run('activate'),children:'Activate reviewed engine'}),
                _jsx(UiAction,{disabled:busy,onClick:resetActivation,children:'Cancel activation review'}),
                _jsx(UiAction,{variant:'text',disabled:busy,onClick:()=>{resetActivation();setConfirm(true);},children:'Review discard'})
            ]}):confirm?_jsxs("div",{children:[
                _jsx("p",{children:"Discarding removes only this inactive replacement candidate. Your original training data is kept."}),
                _jsx(UiAction,{variant:"primary",disabled:busy,onClick:()=>run('discard'),children:"Confirm discard and return to training"}),
                _jsx(UiAction,{disabled:busy,onClick:()=>setConfirm(false),children:"Keep saved transfer"})
            ]}):_jsxs("div",{children:[
                review.proposal.sourceMatches&&_jsx(UiAction,{variant:"primary",disabled:busy,onClick:()=>run('review_activation'),children:busy?"Checking saved upgrade…":"Review engine activation"}),
                _jsx(UiAction,{variant:"tonal",disabled:busy,onClick:()=>setConfirm(true),children:"Review discard"})
            ]})
        ]}):_jsx("p",{role:"alert",children:"The saved transfer could not be verified. Do not clear site data. "+(review?.reason??"")}),
        notice&&_jsx("p",{role:"alert",children:notice}),
        _jsx(UiAction,{variant:"tonal",disabled:busy,onClick:()=>run('refresh'),children:"Review saved transfer again"})
    ]});
}
// B1115: one tap runs the same upgrade the app tries at startup, with the
// recommended choices. It either finishes or names each saved plan that
// stopped it and why, above the detailed review.
function AutomaticTransfer({transfer}){
    const [state,setState]=React.useState({busy:false,lines:null});
    async function run(){
        if(state.busy)return;
        setState({busy:true,lines:null});
        try{
            const {runAutomaticTransfer,describeAutomaticRefusal}=await import("../rewrite-engine/automatic-engine-upgrade.mjs");
            const r=await runAutomaticTransfer(transfer);
            if(r.status==='automatic_upgrade_activated'){leaveTransferReview();return;}
            setState({busy:false,lines:describeAutomaticRefusal(r)});
        }catch(error){setState({busy:false,lines:[String(error?.message??error)]});}
    }
    return _jsxs("section",{className:"wpb-transfer-automatic","data-automatic-transfer":true,"aria-label":"Upgrade automatically",children:[
        _jsx("h2",{children:"Upgrade automatically"}),
        _jsx("p",{children:"Moves your plans to the new engine with the recommended choices. Saved workouts that can't carry over stay in the archive. Your original data isn't changed."}),
        _jsx(UiAction,{variant:"primary",disabled:state.busy,onClick:run,children:state.busy?"Upgrading…":"Upgrade automatically"}),
        state.lines&&_jsxs("div",{role:"alert","data-automatic-transfer-refusal":true,children:[
            _jsx("p",{children:"The upgrade stopped. Nothing changed. What stopped it:"}),
            _jsx("ul",{children:state.lines.map((l,i)=>_jsx("li",{children:l},i))})]})
    ]});
}
function TransferReviewPage({Inventory,transfer}){
    const [working,setWorking]=React.useState(false);
    return _jsxs("main",{className:"wpb wpb-transfer-review","data-exclusive-transfer-review":true,children:[
        _jsxs("header",{className:"wpb-transfer-header",children:[_jsx("h1",{className:"wpb-screen-title",children:"Upgrade training engine"}),_jsx("p",{children:"Review your saved training → confirm upgrade"})]}),
        _jsxs("div",{className:"wpb-scroll wpb-transfer-content wpb-backup",tabIndex:0,"aria-label":"Engine transfer steps",children:[
            _jsx("p",{children:"Training is paused in this window while you review the saved data. The current engine has not been replaced."}),
            !transfer.savedTransfer&&_jsx(AutomaticTransfer,{transfer}),
            transfer.savedTransfer?_jsx(SavedTransferRecovery,{transfer}):
                _jsx(Inventory,{isolated:true,readInventory:transfer.readInventory,readContinuousSource:transfer.readContinuousSource,readProgramming:transfer.readProgramming,readContinuity:transfer.readContinuity,readSettings:transfer.readSettings,reviewAssembly:transfer.reviewAssembly,saveAssembly:transfer.saveAssembly,onSaved:()=>globalThis.location.reload(),onBusyChange:setWorking})
        ]}),
        !transfer.savedTransfer&&_jsx("footer",{className:"wpb-transfer-footer",children:_jsx(UiAction,{variant:"tonal",disabled:working,onClick:leaveTransferReview,children:"Return to current training"})})
    ]});
}
const root=createRoot(rootEl);
let bootPending=false;
async function boot(){
    if(bootPending)return;
    bootPending=true;
    let RootApp,reason,replacement,TransferInventory,transfer,originalRestore=false;
    try{
        // A present fence, including a malformed one, is never an
        // invitation to open the incumbent. The replacement route must
        // independently verify both durable authority and its own lease.
        if(globalThis.localStorage.getItem(ENGINE_AUTHORITY_FENCE_KEY)!==null){
            const {openRewriteScreenRoute}=await import("../rewrite-engine/browser-training-entry.mjs");
            const opened=await openRewriteScreenRoute();
            if(opened.status==="rewrite_screen_ready")replacement=opened;
            else reason=opened.reason;
        }else if(originalRestoreRequested()){
            await appStorageOwnership.acquire();
            await assertEmptyOriginalDestination();
            originalRestore=true;
            globalThis.addEventListener('pagehide',()=>{void appStorageOwnership.release();},{once:true});
        }else if(!transferReviewRequested()&&globalThis.localStorage.getItem('wpb:v1')===null&&
            globalThis.localStorage.getItem('wpb:live')===null){
            // Only an empty origin may initialize new rewrite authority.
            // Existing or ambiguous data is refused, never sent to the old engine.
            appStorageOwnership.require();
            const {initializeFreshRewriteAuthority}=await import("../rewrite-engine/browser-training-bootstrap.mjs");
            const initialized=await initializeFreshRewriteAuthority({storage:globalThis.localStorage,
                indexedDB:globalThis.indexedDB,locks:globalThis.navigator?.locks,newId:()=>globalThis.crypto.randomUUID()});
            if(initialized.status==='fresh_authority_ready'){
                globalThis.location.reload();return;
            }
            reason=initialized.reason;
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
        // B1114: saved programs and cycles move to the new engine on their
        // own. The same exclusive transfer review the upgrade screen uses
        // runs with the recommended choices; any refusal leaves this start
        // on the original engine with the manual review still available.
        // The original saved data is never changed; it becomes the archive.
        // Browser automation keeps the original start unless a check asks
        // for the automatic upgrade, so existing UI checks still reach the
        // original screens they cover.
        const autoUpgrade=globalThis.localStorage.getItem('pi:auto-engine-upgrade-mode');
        if(autoUpgrade!=='off'&&(globalThis.navigator?.webdriver!==true||autoUpgrade==='force')){
            appStorageOwnership.require();
            const {runAutomaticEngineUpgrade,automaticUpgradeAttempted}=await import("../rewrite-engine/automatic-engine-upgrade.mjs");
            const {openExclusiveTransferReview}=await import("../rewrite-engine/browser-training-bootstrap.mjs");
            const {EXERCISES}=await import("./engine-api.js");
            // The upgrade reviews every saved plan and can take a minute on a
            // phone. Say so on the start screen, and keep the startup watchdog
            // from calling it a failed start.
            const willRun=!(await automaticUpgradeAttempted(globalThis.localStorage));
            if(willRun)globalThis.__pursuitBootStatus?.('Moving your training to the new engine. This can take a minute; your saved training is safe.');
            const upgraded=await runAutomaticEngineUpgrade({storage:globalThis.localStorage,indexedDB:globalThis.indexedDB,
                locks:globalThis.navigator?.locks,openExclusiveTransferReview,baseCatalog:EXERCISES})
                .finally(()=>globalThis.__pursuitBootStatus?.(null));
            if(upgraded.status==='automatic_upgrade_activated'){bootPending=false;globalThis.location.reload();return;}
            // The original app shows why and offers the manual review.
            globalThis.__pursuitAutomaticUpgrade=upgraded.reason==='AUTOMATIC_UPGRADE_ALREADY_ATTEMPTED'?
                (upgraded.detail??{reason:upgraded.reason,detail:null}):{reason:upgraded.reason,detail:upgraded.detail??null};
        }
        await appStorageOwnership.acquire();
        const decision=await reviewIncumbentStartup({storage:globalThis.localStorage,
            indexedDB:globalThis.indexedDB,ownership:appStorageOwnership});
        if(decision.status==="incumbent_startup_ready"){
            RootApp=(await import("./App.js")).default;
            if(!appStorageOwnership.writable())RootApp=undefined;
            if(!RootApp)reason="ENGINE_AUTHORITY_CHANGED_DURING_STARTUP";
        }else if(decision.status==="initial_transfer_pending"){
            // Fresh document + private owner; do not evaluate App.js.
            const url=new URL(globalThis.location.href);
            url.hash="engine-transfer-review";
            globalThis.history.replaceState(null,"",url.href);
            await appStorageOwnership.release();
            globalThis.location.reload();
            return;
        }else reason=decision.reason;
        }
    }catch(error){reason=error?.code??error?.message??"ENGINE_STARTUP_UNRESOLVED";}
    if(!RootApp&&!originalRestore)await appStorageOwnership.release();
    if(!RootApp&&!replacement)applyPresentationTheme(readPresentationTheme());
    if(!TransferInventory)await transfer?.close();
    else globalThis.addEventListener("pagehide",()=>{void transfer.close();},{once:true});
    if(replacement)globalThis.addEventListener("pagehide",()=>{void replacement.close();},{once:true});
    bootPending=false;
    root.render(_jsxs(React.StrictMode,{children:[
        replacement?replacement.element:originalRestore?_jsx(OriginalAppRestore,{}):TransferInventory?_jsx(TransferReviewPage,{Inventory:TransferInventory,transfer}):RootApp?_jsx(RootApp,{}):_jsx(AuthorityRecovery,{reason,onRetry:retryBoot}),
        _jsx(BootCommit,{})]}));
}
function retryBoot(){boot().catch(err=>{
    bootPending=false;
    window.__pursuitBootError=err instanceof Error?err.message:String(err);
    throw err;
});}
retryBoot();
