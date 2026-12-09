// Disposable browser acceptance. Every source workout is issued, completed
// and persisted through the actual scheduled runtime and IndexedDB CAS.
import {EXERCISES} from '../modules/next-engine/exercise-db.js';
import {continuousPreset} from './continuous-policy.mjs';
import {reviewPlanOperation,fingerprint} from './plan-operations.mjs';
import {planWeekHistory,ACTIVE_WEEK_LIMIT} from './continuous-history.mjs';
import {construction,preferences,accept,completeVolumeFixtureWorkout} from './volume-experiment-pilot.mjs';
import {restoreWorkout} from './session-runtime.mjs';
import {openBrowserWorkspaceStore} from './browser-workspace-store.mjs';
import {createAppStorageOwnership} from '../modules/app-storage-ownership.js';
import {createBrowserTrainingController} from './browser-training-controller.mjs';
import {createTrainingScreenSession} from './browser-training-screen.mjs';
import {RewriteTrainingScreen} from './browser-training-view.mjs';
import {navigateTrainingPage} from './browser-ui-navigation-pilot.mjs';
import {createElement} from 'react';
import {createRoot} from 'react-dom/client';
const check=(condition,message)=>{if(!condition)throw Error(message);};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const date=i=>new Date(Date.UTC(2024,0,1+i*7)).toISOString().slice(0,10);
export async function runRollingMaintenanceBrowserPilot(){
    const owner=createAppStorageOwnership(navigator.locks);await owner.acquire();
    const open=()=>openBrowserWorkspaceStore({indexedDB,ownership:owner});
    let store,root,host,serial=0;
    const persist=async(before,next)=>check(await store.compareAndSwap({revision:before.revision,fingerprint:await fingerprint(before)},next),'rolling workspace CAS');
    const wait=async(predicate,message)=>{
        const end=performance.now()+60000;
        while(performance.now()<end){const result=predicate();if(result)return result;await new Promise(r=>setTimeout(r,25));}
        throw Error(message+' '+host?.querySelector('main')?.innerText.slice(0,4000));
    };
    const unmount=()=>{root?.unmount();host?.remove();root=null;host=null;};
    const click=async title=>(await wait(()=>[...host.querySelectorAll('button')].find(b=>b.textContent===title&&!b.disabled),title)).click();
    const settled=()=>host.querySelector('main')?.getAttribute('aria-busy')==='false';
    const choose=(selector,value)=>{Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(selector,value);selector.dispatchEvent(new Event('change',{bubbles:true}));};
    try{
        store=await open();check(await store.initializeEmpty({accepted:true}),'fresh rolling workspace');
        const initial=await store.read(),raw=construction('long-productive',ACTIVE_WEEK_LIMIT),phase=raw.input.phases[0];
        for(const row of phase.visits){row.requiredSets=2;row.maximumSets=2;}
        phase.minimumWorkingSets=4;phase.maximumWorkingSets=4;
        for(const t of raw.input.athleteDoseBounds)t.preferred=2000;
        const created=await reviewPlanOperation(initial,{operation:'create_continuous',expectedWorkspaceRevision:initial.revision,
            targetPolicyVersion:'rewrite-v1',newPlanId:'p1',preferences,configuration:continuousPreset('auto_coach').configuration,
            construction:raw,calendar:{},recordConstructionRecipe:true});
        check(created.status==='operation_review',JSON.stringify(created).slice(0,3000));
        const made=await accept(initial,created);check(made.status==='operation_applied_for_persistence','rolling plan creation');
        await persist(initial,made.workspace);let w=made.workspace;
        for(let i=0;i<ACTIVE_WEEK_LIMIT;i++)w=await completeVolumeFixtureWorkout(w,date(i),'mounted-rolling-'+i,null,persist);
        const original=await store.read(),originalPlan=original.plans[0];
        check(original.finishedWorkouts.length===104&&original.coachingReceipts.length===208&&
            originalPlan.weeks.every(x=>x.status==='completed'&&x.audit.workingSets===4),'actual 104 completed workouts');
        const operations=[];
        for(let i=104;i<=105;i++){
            const before=await store.read(),source=before.plans[0],history=planWeekHistory(source),evidence=history.slice(-2);
            const ui=createTrainingScreenSession(createBrowserTrainingController(store),{today:()=>date(i),
                clock:()=>({wallMs:Date.parse(date(i)+'T12:00Z'),timebaseId:'rolling-mounted',elapsedMs:0}),
                newId:()=> 'rolling-mounted-'+(++serial)});
            host=document.createElement('div');document.body.append(host);root=createRoot(host);
            root.render(createElement(RewriteTrainingScreen,{session:ui}));
            await navigateTrainingPage(host,'Program');await click('Open coaching workspace');
            await wait(()=>settled()&&host.querySelector('main[data-rewrite-page="Coach"]'),'actual rolling Coach');
            const review=async()=>{
                await click('Review next training block');
                const panel=await wait(()=>settled()&&host.querySelector('[data-native-maintenance-review]'),'actual rolling maintenance review');
                const counts=panel.querySelector('[data-maintenance-rolling-history]'),rows=[...panel.querySelectorAll('[data-maintenance-evidence-week]')];
                check(counts?.textContent.includes('104 archived weeks retained · '+(i-103)+' active weeks · '+(i+1)+' total weeks.')&&
                    panel.textContent.includes('4 → 4 working sets')&&rows.length===2&&
                    same(rows.map(n=>n.dataset.evidenceWeekId),evidence.map(x=>x.id))&&
                    same(rows.map(n=>n.dataset.evidenceArchived),i===104?['true','true']:['true','false'])&&
                    rows.every((n,j)=>n.textContent.includes('Week '+evidence[j].absoluteWeek+' · 1 completed workouts'))&&
                    same(before,await store.read()),'exact archive counts/evidence and immutable review');
            };
            await review();await click('Cancel review');await wait(()=>!host.querySelector('[data-settings-review]'),'actual rolling cancellation');
            check(same(before,await store.read()),'cancel immutable');
            await review();await click('Apply reviewed plan');
            await wait(()=>settled()&&!host.querySelector('[data-settings-review]')&&
                [...host.querySelectorAll('button')].some(b=>b.textContent==='Undo last settings change'),'actual rolling approval');
            const approved=await store.read(),plan=approved.plans[0],last=plan.weeks.at(-1);
            check(plan.weeks.length===i-103&&last.absoluteWeek===i+1&&last.audit.workingSets===4&&
                same(plan.archivedBlocks[0].weeks,originalPlan.weeks)&&same(planWeekHistory(plan).slice(0,-1),history)&&
                same(plan.calendar.entries.slice(0,-1),source.calendar.entries)&&same(plan.constructionRecipe,originalPlan.constructionRecipe)&&
                same(last.coachMaintenanceDecision.evidenceWeekIds,evidence.map(x=>x.id))&&
                last.coachMaintenanceDecision.sourceActiveFirstWeekId===source.weeks[0].id&&
                same(approved.finishedWorkouts,before.finishedWorkouts)&&same(approved.coachingReceipts,before.coachingReceipts),'exact approved archive layout and immutable history');
            await navigateTrainingPage(host,'Program');
            const archive=await wait(()=>host.querySelector('[data-archived-cycle-history]'),'actual archived block history');archive.open=true;
            const block=archive.querySelector('[data-archived-cycle-block]');block.open=true;
            const historical=block.querySelector('[data-archived-cycle-week]');
            check(historical.options.length===104,'all 104 historical weeks available');
            for(const old of [originalPlan.weeks[0],originalPlan.weeks.at(-1)]){
                choose(historical,old.id);await wait(()=>block.querySelector('[data-archived-week-inspector]')?.dataset.archivedWeekInspector===old.id,'historical week '+old.absoluteWeek);
                check(block.querySelector('[data-archived-week-inspector]').textContent.includes('4 planned working sets'),'exact historical planned dose');
            }
            check(same(approved,await store.read()),'archive inspection immutable');
            const selector=await wait(()=>host.querySelector('[data-reconstruction-start-week]:not(:disabled)'),'actual rolling scope');
            check(same([...selector.options].map(n=>n.value),['',last.id]),'only unissued week is eligible');
            choose(selector,last.id);
            await wait(()=>host.querySelector('[data-reconstruction-selected-count]')?.textContent==='1'&&
                host.querySelector('[data-reconstruction-outside-count]')?.textContent===String(i)&&
                host.querySelector('[data-reconstruction-archived-count]')?.textContent==='104','exact protected scope counts');
            for(const operation of ['Optimize','Refresh']){
                const result=await ui.reviewReconstruction({workspaceRevision:approved.revision,operation:operation.toLowerCase(),fromWeekId:last.id});
                check(result.status==='operation_unchanged'&&result.evidence?.rollingHistoryReplayed&&result.evidence.archivedWeeksVerified===104&&
                    result.evidence.sourceActiveWeeks===source.weeks.length&&same(result.evidence.evidenceWeeksVerified,evidence.map(x=>x.id))&&
                    result.evidence.workingSets===4,'independent rolling reconstruction '+JSON.stringify(result));
                await click(operation);await wait(()=>settled()&&[...host.querySelectorAll('[role="status"]')].some(n=>n.textContent.includes(
                    operation+': already up to date. Reconstructed 4 working sets from the verified completed predecessor.')),'actual mounted '+operation);
                check(same(approved,await store.read())&&!host.querySelector('[data-settings-review]'),'rolling reconstruction immutable');
                operations.push(operation);
            }
            unmount();store.close();store=await open();check(same(approved,await store.read()),'cold approval exact');
            w=await completeVolumeFixtureWorkout(await store.read(),date(i),'mounted-rolling-'+i,null,persist);
            const snap=w.finishedWorkouts.at(-1),replay=restoreWorkout(snap);
            check(replay.status==='session_ready'&&same(replay.state,snap)&&same(w.finishedWorkouts.slice(0,before.finishedWorkouts.length),before.finishedWorkouts)&&
                same(w.coachingReceipts.slice(0,before.coachingReceipts.length),before.coachingReceipts),'actual renewed completion and immutable prefix');
            store.close();store=await open();check(same(w,await store.read()),'cold completed renewal exact');
        }
        check(w.finishedWorkouts.length===106&&w.plans[0].archivedBlocks[0].weeks.length===104&&w.plans[0].weeks.length===2&&
            planWeekHistory(w.plans[0]).length===106,'complete durable rolling chain');
        return {actual:true,actualWorkouts:106,archivedWeeks:104,activeWeeks:2,workingSets:[4,4,4],twoReviewedDecisions:true,
            exactArchiveCounts:true,exactEvidenceDisclosure:true,crossArchiveEvidence:true,actualCoachReview:true,cancel:true,commit:true,
            historicalInspector:true,protectedScopeCounts:true,operations,exactScope:true,exactRecipe:true,historyUnchanged:true,coldReplay:true};
    }finally{unmount();store?.close();owner.release();}
}
