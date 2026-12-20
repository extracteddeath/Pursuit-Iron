// Synthetic plan on a fresh Chromium origin. Exercise the same Data screen used to share a saved week.
import {createElement} from 'react';
import {createRoot} from 'react-dom/client';
import {openBrowserWorkspaceStore} from './browser-workspace-store.mjs';
import {createAppStorageOwnership} from '../modules/app-storage-ownership.js';
import {createBrowserTrainingController} from './browser-training-controller.mjs';
import {createTrainingScreenSession} from './browser-training-screen.mjs';
import {RewriteTrainingScreen} from './browser-training-view.mjs';
import {navigateTrainingPage} from './browser-ui-navigation-pilot.mjs';
import {exportSharedWeek} from './program-sharing.mjs';

export async function runSavedWeekTextPilot(){
    const check=(ok,message)=>{if(!ok)throw Error(message);};
    const owner=createAppStorageOwnership(navigator.locks);
    await owner.acquire();
    let store,root;
    const host=document.createElement('div');host.id='root';document.body.append(host);
    const wait=async(predicate,message)=>{
        const end=performance.now()+10000;
        while(performance.now()<end){const value=predicate();if(value)return value;await new Promise(r=>setTimeout(r,25));}
        throw Error(message+' '+host.textContent.slice(-1400));
    };
    const click=async name=>(await wait(()=>[...host.querySelectorAll('button')].find(b=>b.textContent===name&&!b.disabled),name)).click();
    try{
        store=await openBrowserWorkspaceStore({indexedDB,ownership:owner});
        check(await store.initializeEmpty({accepted:true}),'isolated test workspace');
        const controller=createBrowserTrainingController(store);
        const row={slotId:'local-curl',exerciseId:'db_curl',sets:3,activeSeconds:35,setupSeconds:45,
            prescription:{role:'hypertrophy_isolation',reps:[8,12],rir:2,restSeconds:90,progressionMethod:'double'}};
        const source={id:'local-plan',revision:1,kind:'program',policyVersion:'rewrite-v1',preferences:{},weeks:[{
            id:'local-week',absoluteWeek:1,weekInBlock:1,blockId:'local-block',phase:'hypertrophy_accumulation',
            status:'planned',protectedSlotIds:[],sessions:[{dayId:'local-day',exercises:[row]}]}]};
        const portable=await exportSharedWeek(source,'local-week','Arm training');
        check(portable.status==='program_share_ready',JSON.stringify(portable));
        const empty=await store.read(),review=await controller.reviewPlan({operation:'import_shared_week',
            expectedWorkspaceRevision:empty.revision,targetPolicyVersion:'rewrite-v1',newPlanId:'imported',
            code:portable.code,repeatWeeks:2,equipment:['dumbbell'],allowBodyweight:false,allowSupersets:false,
            includeWarmups:false,maximumSessionSeconds:1800,calendar:{}});
        check(review.status==='operation_review',JSON.stringify(review));
        const committed=await controller.acceptPlan(review,{accepted:true,fingerprint:review.approvalFingerprint},'save-share-fixture');
        check(committed.status==='transaction_committed',JSON.stringify(committed));
        let serial=0;
        const before=await store.read(),plan=before.plans[0],session=createTrainingScreenSession(controller,{
            today:()=> '2026-12-12',clock:()=>({timebaseId:'share',wallMs:Date.UTC(2026,11,12,15),elapsedMs:0}),newId:()=> 'share-ui-'+(++serial)});
        await session.select(plan.id);
        root=createRoot(host);root.render(createElement(RewriteTrainingScreen,{session}));
        await navigateTrainingPage(document,'Data');
        const panel=await wait(()=>host.querySelector('[data-program-sharing]'),'Data sharing panel');
        const week=plan.weeks[1],select=[...panel.querySelectorAll('select')].find(el=>[...el.options].some(o=>o.value===week.id));
        select.value=week.id;select.dispatchEvent(new Event('change',{bubbles:true}));
        await click('Prepare program share');
        const textPanel=await wait(()=>panel.querySelector('[data-saved-week-text]'),'prepared plain text');
        const expected=await exportSharedWeek(plan,week.id,panel.querySelector('[data-share-title]').value);
        check(textPanel.querySelector('textarea').value===expected.text&&expected.text.includes('Week 2 · ')&&expected.text.includes('3 × 8–12 @ 2 RIR · 90s rest · Double progression'),'exact selected prescription');
        await globalThis.clickWeekTextCopy();
        await wait(()=>textPanel.querySelector('[role="status"]')?.textContent==='Week copied.','successful clipboard feedback');
        check(await navigator.clipboard.readText()===expected.text,'system clipboard equals the prepared text');
        Object.defineProperty(navigator.clipboard,'writeText',{configurable:true,value:async()=>{throw new DOMException('Denied','NotAllowedError');}});
        try{
            await globalThis.clickWeekTextCopy();
            await wait(()=>textPanel.querySelector('[role="status"]')?.textContent.includes('Select the week text'),'denial feedback');
            check(textPanel.querySelector('textarea').value===expected.text,'manual copy remains available');
        }finally{delete navigator.clipboard.writeText;}
        select.value=plan.weeks[0].id;select.dispatchEvent(new Event('change',{bubbles:true}));
        await wait(()=>!panel.querySelector('[data-saved-week-text]'),'old prepared text cleared');
        check(JSON.stringify(before)===JSON.stringify(await store.read()),'workspace unchanged');
        return {selectedWeek:true,exactClipboard:true,visibleFallback:true,staleCleared:true,workspaceUnchanged:true};
    }finally{root?.unmount();host.remove();store?.close();owner.release();}
}
