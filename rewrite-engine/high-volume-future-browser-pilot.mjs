// Isolated actual high-volume future approval; no synthetic workout evidence.
import {EXERCISES} from '../modules/next-engine/exercise-db.js';
import {createHighVolumeOrdinaryPlan,completeHighVolumeOrdinaryWorkout,highVolumeOrdinaryDates} from './high-volume-ordinary-fixture.mjs';
import {reviewPlanOperation,applyPlanOperation,fingerprint,reviewRenewedOrdinaryReconstruction} from './plan-operations.mjs';
import {assessContinuousCoaching,reviewRecoveryExit,reviewPostRecoveryEvidenceWeek} from './coach-assessment.mjs';
import {openBrowserWorkspaceStore} from './browser-workspace-store.mjs';
import {createAppStorageOwnership} from '../modules/app-storage-ownership.js';
import {createBrowserTrainingController} from './browser-training-controller.mjs';
import {createTrainingScreenSession} from './browser-training-screen.mjs';
import {RewriteTrainingScreen} from './browser-training-view.mjs';
import {navigateTrainingPage} from './browser-ui-navigation-pilot.mjs';
import {createElement} from 'react';
import {createRoot} from 'react-dom/client';
const check=(v,m)=>{if(!v)throw Error(m);};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export async function runHighVolumeFutureBrowserPilot({recoveryChain=false}={}){
    const owner=createAppStorageOwnership(navigator.locks);await owner.acquire();
    const open=()=>openBrowserWorkspaceStore({indexedDB,ownership:owner});
    let store,root,host,serial=0;
    const persist=async(before,next)=>check(await store.compareAndSwap({revision:before.revision,fingerprint:await fingerprint(before)},next),'high-volume future CAS');
    const wait=async(predicate,message)=>{const end=performance.now()+45000;while(performance.now()<end){const result=predicate();if(result)return result;await new Promise(r=>setTimeout(r,25));}throw Error(message+' '+host?.querySelector('main')?.innerText.slice(0,4500));};
    const unmount=()=>{root?.unmount();host?.remove();root=null;host=null;};
    const settled=()=>host?.querySelector('main')?.getAttribute('aria-busy')==='false';
    const click=async title=>(await wait(()=>[...host.querySelectorAll('button')].find(b=>b.textContent===title&&!b.disabled),title)).click();
    const asOf=Date.parse(highVolumeOrdinaryDates[10]+'T12:00Z'),limits={minutes:105,maxVisits:7};
    const roster=w=>w.sessions.map(s=>[s.dayId,s.exercises.map(e=>[e.slotId,e.exerciseId,e.sets,e.prescription.reps,e.prescription.restSeconds])]);
    const dose=w=>w.audit.ledgers.map(t=>[t.id,t.actual]).sort((a,b)=>a[0].localeCompare(b[0]));
    try{
        store=await open();check(await store.initializeEmpty({accepted:true}),'fresh high-volume future workspace');
        let w=await createHighVolumeOrdinaryPlan(await store.read(),persist);
        for(let i=0;i<10;i++)w=await completeHighVolumeOrdinaryWorkout(w,i,persist);
        const baseline=await store.read(),source=baseline.plans[0],prior=source.weeks.at(-1);
        check(baseline.finishedWorkouts.length===10&&prior.audit.workingSets===120,'actual productive predecessor');
        const base={operation:'configure_future_intent',sourcePlanId:source.id,expectedWorkspaceRevision:baseline.revision,expectedPlanRevision:source.revision,targetPolicyVersion:source.policyVersion};
        const tooShort=await reviewPlanOperation(baseline,{...base,futureIntent:{action:'save_draft',minutes:40}});
        check(tooShort.status==='operation_review','review severe limit draft');
        const ts=await applyPlanOperation(baseline,tooShort,{accepted:true,fingerprint:tooShort.approvalFingerprint});check(ts.status==='operation_applied_for_persistence','isolated draft');
        const tp=ts.workspace.plans[0];
        const refusal=await reviewPlanOperation(ts.workspace,{operation:'advance_future_intent',sourcePlanId:tp.id,expectedWorkspaceRevision:ts.workspace.revision,expectedPlanRevision:tp.revision,targetPolicyVersion:tp.policyVersion,blockId:'too-short-future',asOf});
        check(refusal.reason==='FUTURE_INTENT_RETAINED_CAPACITY_CONFLICT'&&refusal.detail?.conflicts?.length>0&&
            refusal.detail.conflicts.every(c=>c.field==='minutes'&&c.required>2400&&c.available===2400)&&
            same(baseline,await store.read()),'severe cap refuses with exact retained time requirements without reducing dose');
        const rosterLimit=await reviewPlanOperation(baseline,{...base,futureIntent:{action:'save_draft',maxVisits:5,barbellCap:0}});
        check(rosterLimit.status==='operation_review','review conflicting visit and barbell draft');
        const rl=await applyPlanOperation(baseline,rosterLimit,{accepted:true,fingerprint:rosterLimit.approvalFingerprint});
        check(rl.status==='operation_applied_for_persistence','isolated conflicting roster draft');
        const rp=rl.workspace.plans[0],rosterRefusal=await reviewPlanOperation(rl.workspace,{operation:'advance_future_intent',sourcePlanId:rp.id,
            expectedWorkspaceRevision:rl.workspace.revision,expectedPlanRevision:rp.revision,targetPolicyVersion:rp.policyVersion,blockId:'too-few-visits',asOf});
        const expectedRosterConflicts=prior.audit.days.flatMap(a=>[
            {dayId:a.dayId,field:'maxVisits',required:a.visits,available:5},
            {dayId:a.dayId,field:'barbellCap',required:a.barbellVisits,available:0}
        ].filter(c=>c.required>c.available));
        check(rosterRefusal.reason==='FUTURE_INTENT_EXISTING_ROSTER_CONFLICT'&&same(rosterRefusal.detail?.conflicts,expectedRosterConflicts)&&
            expectedRosterConflicts.filter(c=>c.field==='maxVisits').length===5&&expectedRosterConflicts.some(c=>c.field==='barbellCap')&&
            same(baseline,await store.read()),'exact visit and barbell refusal from retained canonical round');
        await persist(baseline,ts.workspace);
        const ui=createTrainingScreenSession(createBrowserTrainingController(store),{today:()=>highVolumeOrdinaryDates[10],clock:()=>({wallMs:asOf,timebaseId:'high-volume-future',elapsedMs:0}),newId:()=> 'high-future-'+(++serial)});
        host=document.createElement('div');(document.querySelector('[data-standalone-pilot-root]')??document.body).append(host);root=createRoot(host);root.render(createElement(RewriteTrainingScreen,{session:ui}));
        await navigateTrainingPage(host,'Program');await click('Open coaching workspace');
        await wait(()=>settled()&&host.querySelector('main[data-rewrite-page="Coach"]'),'actual Coach boundary');
        await click('Review future training limits');
        await wait(()=>settled()&&[...host.querySelectorAll('[role="status"]')].some(n=>n.textContent.includes('No workouts or sets were reduced')&&n.textContent.includes('limit 40 min')),'mounted retained capacity refusal');
        check(same(ts.workspace,await store.read())&&!host.querySelector('[data-future-intent-consent]'),'refusal retains exact saved draft and history');
        const editor=await wait(()=>host.querySelector('[data-future-intent-editor]'),'future editor');
        const editLimits=async values=>{
            for(const [k,val] of Object.entries(values)){
                const field=editor.querySelector('[name="'+k+'"]')??host.querySelector('[data-future-intent-editor] [name="'+k+'"]');
                const current=host.querySelector('[data-future-intent-editor] [name="'+k+'"]')??field;
                Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(current,String(val));
                current.dispatchEvent(new Event('input',{bubbles:true}));
            }
            await click('Review future preferences');await wait(()=>settled()&&host.querySelector('[data-future-intent-draft-review]'),'actual capacity draft review');
            await click('Apply reviewed settings');await wait(()=>settled()&&host.querySelector('[data-coach-boundary-draft]')&&!host.querySelector('[data-settings-review]'),'actual capacity draft saved');
        };
        await editLimits({minutes:120,maxVisits:5,barbellCap:0});
        const rosterDraft=await store.read();
        await click('Review future training limits');
        await wait(()=>settled()&&[...host.querySelectorAll('[role="status"]')].some(n=>n.textContent.includes('needs 6 exercises, limit 5')&&
            n.textContent.includes('barbell exercises, limit 0')&&n.textContent.includes('No workouts or sets were reduced')),'mounted exact roster capacity refusal');
        check(same(rosterDraft,await store.read())&&!host.querySelector('[data-future-intent-consent]'),'roster refusal retains saved draft and history');
        // Reverting all fields to recorded values is deliberately not a
        // new intent. Use the actual reviewed discard path, not a no-op save.
        await click('Review discarding draft');
        await wait(()=>settled()&&host.querySelector('[data-future-intent-draft-review]'),'actual discard review');
        check(same(rosterDraft,await store.read()),'discard preview immutable');
        await click('Apply reviewed settings');
        await wait(()=>settled()&&!host.querySelector('[data-saved-future-intent]')&&!host.querySelector('[data-settings-review]'),'actual discarded draft');
        const reset=await store.read();
        check(!reset.plans[0].futureBlockIntent&&same(reset.plans[0].weeks,source.weeks)&&same(reset.finishedWorkouts,baseline.finishedWorkouts)&&
            same(reset.coachingReceipts,baseline.coachingReceipts),'discard retains historical workouts');
        await editLimits({...limits,barbellCap:''});
        const staged=await store.read();check(same(staged.plans[0].futureBlockIntent.proposed,limits)&&same(staged.plans[0].weeks,source.weeks),'exact draft and immutable prior');
        const review=async()=>{
            await click('Review future training limits');const panel=await wait(()=>settled()&&host.querySelector('[data-future-intent-consent]'),'actual future approval');
            const days=[...panel.querySelectorAll('[data-future-reviewed-day]')],rows=[...panel.querySelectorAll('[data-future-reviewed-exercise]')],direct=[...panel.querySelectorAll('[data-future-direct-dose]')],expected=prior.audit.ledgers.filter(t=>t.id.startsWith('direct.'));
            check(panel.querySelector('[data-future-dose-total]')?.textContent==='120 → 120 weekly working sets'&&days.length===5&&rows.length===30&&direct.length===expected.length,'complete exact disclosure counts');
            check(days.every(n=>Number(n.dataset.maximumSeconds)===6300&&Number(n.dataset.maxVisits)===7&&Number(n.dataset.visits)===6&&Number(n.dataset.auditedSeconds)<=6300),'exact reviewed daily capacity');
            check(expected.every(t=>direct.some(n=>n.dataset.futureDirectDose===t.id&&Number(n.dataset.previousMilliSets)===t.actual&&Number(n.dataset.proposedMilliSets)===t.actual)),'exact direct muscle volume');
            check(prior.sessions.every(s=>s.exercises.every(e=>rows.some(n=>n.dataset.futureReviewedExercise===e.slotId&&n.dataset.exerciseId===e.exerciseId&&Number(n.dataset.workingSets)===e.sets&&Number(n.dataset.restSeconds)===e.prescription.restSeconds&&Number.isFinite(Number(n.dataset.rir))))),'exact exercise disclosure');
            check(same(staged,await store.read()),'read only consent');return panel;
        };
        await review();await click('Cancel review');await wait(()=>!host.querySelector('[data-settings-review]'),'cancel future approval');check(same(staged,await store.read()),'cancel immutable');
        const panel=await review(),ack=panel.querySelector('input[type="checkbox"]');check(!ack.checked,'unchecked consent');ack.click();await click('Apply reviewed future training');
        await wait(()=>settled()&&!host.querySelector('[data-settings-review]')&&!host.querySelector('[data-saved-future-intent]'),'approved future training');
        const approved=await store.read(),plan=approved.plans[0],last=plan.weeks.at(-1);
        check(same(plan.weeks.map(w=>w.audit.workingSets),[120,120,120])&&same(roster(last),roster(prior))&&same(dose(last),dose(prior))&&same(plan.weeks.slice(0,-1),source.weeks)&&same(approved.finishedWorkouts,baseline.finishedWorkouts)&&same(approved.coachingReceipts,baseline.coachingReceipts)&&same(last.futureIntentDecision.evidenceWeekIds,source.weeks.map(w=>w.id)),'actual high-volume append and immutable history');
        await navigateTrainingPage(host,'Program');
        const select=await wait(()=>host.querySelector('[data-reconstruction-start-week]:not(:disabled)'),'eligible suffix');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(select,last.id);select.dispatchEvent(new Event('change',{bubbles:true}));await wait(()=>host.querySelector('[data-reconstruction-selected-count]')?.textContent==='1','exact suffix');
        for(const operation of ['Optimize','Refresh']){
            const result=await ui.reviewReconstruction({workspaceRevision:approved.revision,operation:operation.toLowerCase(),fromWeekId:last.id});
            check(result.status==='operation_unchanged'&&result.evidence?.futureIntentDecisionReplayed&&result.evidence.workingSets===120&&same(result.evidence.appliedLimits,limits),'actual exact high-volume reconstruction '+JSON.stringify(result));
            await click(operation);await wait(()=>settled()&&[...host.querySelectorAll('[role="status"]')].some(n=>n.textContent.includes(operation+': already up to date. Reconstructed 120 working sets')),'mounted '+operation);check(same(approved,await store.read()),'reconstruction immutable');
        }
        const req={operation:'optimize',sourcePlanId:plan.id,expectedWorkspaceRevision:approved.revision,expectedPlanRevision:plan.revision,targetPolicyVersion:plan.policyVersion,scopeWeekIds:[last.id]};
        const missing=structuredClone(approved);missing.finishedWorkouts.pop();check((await reviewRenewedOrdinaryReconstruction(missing,req,EXERCISES)).status!=='operation_unchanged','missing actual refused');
        unmount();store.close();store=await open();check(same(approved,await store.read()),'cold approved future week');
        w=approved;for(let i=10;i<15;i++)w=await completeHighVolumeOrdinaryWorkout(w,i,persist,{hardMiss:recoveryChain});
        check(w.finishedWorkouts.length===15&&same(w.finishedWorkouts.slice(0,10),baseline.finishedWorkouts)&&same(w.coachingReceipts.slice(0,baseline.coachingReceipts.length),baseline.coachingReceipts),'actual five new workouts completed');
        store.close();store=await open();check(same(w,await store.read()),'cold actual history');
        // Continue through ordinary maintenance after the separately approved
        // preference change. The same actual history must authorize this block.
        const carrySource=await store.read(),carryDate=highVolumeOrdinaryDates[15],carryAsOf=Date.parse(carryDate+'T12:00Z');
        const carryUi=createTrainingScreenSession(createBrowserTrainingController(store),{today:()=>carryDate,
            clock:()=>({wallMs:carryAsOf,timebaseId:'high-volume-carry',elapsedMs:0}),newId:()=> 'high-carry-'+(++serial)});
        host=document.createElement('div');(document.querySelector('[data-standalone-pilot-root]')??document.body).append(host);root=createRoot(host);root.render(createElement(RewriteTrainingScreen,{session:carryUi}));
        await navigateTrainingPage(host,'Program');await click('Open coaching workspace');
        await wait(()=>settled()&&host.querySelector('main[data-rewrite-page="Coach"]'),'actual subsequent Coach boundary');
        const carryReview=async()=>{
            await click('Review next training block');
            const panel=await wait(()=>settled()&&host.querySelector('[data-native-maintenance-review]'),'actual ordinary carry review');
            const capacity=[...panel.querySelectorAll('[data-maintenance-capacity]')];
            check(capacity.length===5&&capacity.every(n=>Number(n.dataset.maximumSeconds)===6300&&Number(n.dataset.maxVisits)===7&&Number(n.dataset.visits)===6&&Number(n.dataset.auditedSeconds)<=6300),'exact applied limits carried to maintenance disclosure');
            check(panel.querySelectorAll('[data-maintenance-evidence-week]').length===2&&panel.querySelectorAll('[data-maintenance-exercise]').length===30&&same(carrySource,await store.read()),'two actual weeks and complete read-only roster');
        };
        await carryReview();await click('Cancel review');await wait(()=>!host.querySelector('[data-settings-review]'),'cancel subsequent maintenance');
        check(same(carrySource,await store.read()),'cancelled carry is immutable');
        await carryReview();await click('Apply reviewed plan');
        await wait(()=>settled()&&!host.querySelector('[data-settings-review]'),'ordinary maintenance committed');
        const carried=await store.read(),cp=carried.plans[0],cw=cp.weeks.at(-1);
        check(same(cp.weeks.map(x=>x.audit.workingSets),[120,120,120,120])&&same(roster(cw),roster(last))&&same(dose(cw),dose(last))&&
            same(cp.weeks.slice(0,-1),carrySource.plans[0].weeks)&&same(carried.finishedWorkouts,carrySource.finishedWorkouts)&&
            same(carried.coachingReceipts,carrySource.coachingReceipts)&&cw.constructionLimits.days.every(d=>d.maximumSeconds===6300&&d.maxVisits===7),'exact ordinary carry');
        await navigateTrainingPage(host,'Program');
        const carrySelect=await wait(()=>host.querySelector('[data-reconstruction-start-week]:not(:disabled)'),'carry suffix');
        Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(carrySelect,cw.id);carrySelect.dispatchEvent(new Event('change',{bubbles:true}));
        await wait(()=>host.querySelector('[data-reconstruction-selected-count]')?.textContent==='1','exact carry suffix');
        for(const operation of ['Optimize','Refresh']){
            const result=await carryUi.reviewReconstruction({workspaceRevision:carried.revision,operation:operation.toLowerCase(),fromWeekId:cw.id});
            check(result.status==='operation_unchanged'&&result.evidence?.maintenanceDecisionReplayed&&result.evidence.workingSets===120,'exact ordinary carry reconstruction '+JSON.stringify(result));
            await click(operation);await wait(()=>settled()&&[...host.querySelectorAll('[role="status"]')].some(n=>n.textContent.includes(operation+': already up to date. Reconstructed 120 working sets')),'mounted carry '+operation);
            check(same(carried,await store.read()),'carry reconstruction immutable');
        }
        unmount();w=carried;for(let i=15;i<20;i++)w=await completeHighVolumeOrdinaryWorkout(w,i,persist,{hardMiss:recoveryChain});
        check(w.finishedWorkouts.length===20&&same(w.finishedWorkouts.slice(0,15),carrySource.finishedWorkouts)&&same(w.coachingReceipts.slice(0,carrySource.coachingReceipts.length),carrySource.coachingReceipts),'five actual maintenance completions and immutable earlier history');
        store.close();store=await open();check(same(w,await store.read()),'cold ordinary carry history');
        if(recoveryChain){
            const productive=w.plans[0].weeks.at(-1),original=structuredClone(w),operations=[];
            for(const [start,restoring] of [[20,false],[25,true]]){
                const before=await store.read(),sourcePlan=before.plans[0],previous=sourcePlan.weeks.at(-1),
                    expected=restoring?120:60,action=restoring?'review_productive_restoration':'review_recovery_week',
                    date=highVolumeOrdinaryDates[start],evidence=sourcePlan.weeks.slice(-2).map(x=>x.id);
                const observed=(restoring?reviewRecoveryExit:assessContinuousCoaching)({plan:sourcePlan,receipts:before.coachingReceipts,
                    finishedWorkouts:before.finishedWorkouts,asOf:Date.parse(date+'T12:00Z')});
                check(observed.status==='coach_assessment_ready'&&observed.reason===(restoring?'COMPLETED_RECOVERY_WITHOUT_HARD_MISSES':'REPEATED_BROAD_HARD_MISSES')&&
                    observed.evidence.length===(restoring?1:2)&&observed.evidence.every(e=>restoring?e.hardMisses===0:e.hardMisses*4>=e.comparable&&new Set(e.signals.map(s=>s.slotId)).size>=2),
                    'actual broad hard-miss/recovery-exit evidence');
                const recoveryUi=createTrainingScreenSession(createBrowserTrainingController(store),{today:()=>date,
                    clock:()=>({wallMs:Date.parse(date+'T12:00Z'),timebaseId:'high-volume-recovery',elapsedMs:0}),newId:()=> 'high-recovery-'+(++serial)});
                host=document.createElement('div');(document.querySelector('[data-standalone-pilot-root]')??document.body).append(host);root=createRoot(host);root.render(createElement(RewriteTrainingScreen,{session:recoveryUi}));
                await navigateTrainingPage(host,'Program');await click('Open coaching workspace');
                await wait(()=>settled()&&host.querySelector('main[data-rewrite-page="Coach"]'),'actual recovery Coach');
                const reviewRecovery=async()=>{
                    await click('Review next training block');
                    const panel=await wait(()=>settled()&&host.querySelector('[data-native-recovery-review]'),'actual high-volume '+action);
                    check(panel.dataset.nativeRecoveryReview===action&&panel.querySelector('[data-recovery-working-sets]').textContent===previous.audit.workingSets+' → '+expected+' working sets'&&
                        panel.querySelector('[data-recovery-productive-baseline]').dataset.recoveryProductiveBaseline===productive.id,'exact productive baseline');
                    check(same([...panel.querySelectorAll('[data-recovery-evidence-week]')].map(n=>n.dataset.recoveryEvidenceWeek),evidence),'exact evidence window');
                    const observedPanel=panel.querySelector('[data-recovery-observed-evidence]'),observedRows=[...panel.querySelectorAll('[data-recovery-observed-week]')];
                    check(observedPanel?.dataset.recoveryObservedEvidence===observed.reason&&observedRows.length===observed.evidence.length&&
                        observed.evidence.every(e=>observedRows.some(n=>n.dataset.recoveryObservedWeek===e.weekId&&Number(n.dataset.planned)===e.planned&&
                            Number(n.dataset.performed)===e.performed&&Number(n.dataset.comparable)===e.comparable&&Number(n.dataset.hardMisses)===e.hardMisses&&
                            Number(n.dataset.affectedExercises)===new Set(e.signals.map(s=>s.slotId)).size)),'exact mounted observed coaching evidence');
                    if(typeof window.captureHighVolumeReview==='function'){
                        observedPanel.scrollIntoView({block:'center'});
                        await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
                        const bounds=observedPanel.getBoundingClientRect();
                        check(bounds.bottom>0&&bounds.top<innerHeight&&bounds.width>0,'visible actual evidence capture');
                        await window.captureHighVolumeReview(restoring?'productive-restoration-evidence':'recovery-hard-miss-evidence');
                    }
                    const capacity=[...panel.querySelectorAll('[data-recovery-capacity]')],rows=[...panel.querySelectorAll('[data-recovery-exercise]')],direct=[...panel.querySelectorAll('[data-recovery-direct-dose]')];
                    check(capacity.length===5&&capacity.every(n=>Number(n.dataset.maximumSeconds)===6300&&Number(n.dataset.maxVisits)===7&&Number(n.dataset.visits)===6&&Number(n.dataset.auditedSeconds)<=6300),'reviewed recovery capacity');
                    check(rows.length===30&&rows.every(n=>Number(n.dataset.productiveSets)===4&&Number(n.dataset.proposedSets)===(restoring?4:2)&&
                        Number(n.dataset.previousSets)===(restoring?2:4)&&(restoring||Number(n.dataset.proposedRir)===5)),'reviewed exact per-exercise dose');
                    const directExpected=productive.audit.ledgers.filter(t=>t.id.startsWith('direct.'));
                    check(direct.length===directExpected.length&&directExpected.every(t=>direct.some(n=>n.dataset.recoveryDirectDose===t.id&&Number(n.dataset.productiveMilliSets)===t.actual&&Number(n.dataset.proposedMilliSets)===(restoring?t.actual:t.actual/2)))&&same(before,await store.read()),'reviewed exact direct dose and read-only approval');
                };
                await reviewRecovery();await click('Cancel review');await wait(()=>!host.querySelector('[data-settings-review]'),'cancel recovery');
                check(same(before,await store.read()),'cancel immutable');
                await reviewRecovery();await click('Apply reviewed plan');await wait(()=>settled()&&!host.querySelector('[data-settings-review]'),'commit recovery');
                const applied=await store.read(),ap=applied.plans[0],aw=ap.weeks.at(-1);
                check(aw.audit.workingSets===expected&&aw.coachRecoveryDecision?.action===action&&same(aw.coachRecoveryDecision.evidenceWeekIds,evidence)&&
                    same(ap.weeks.slice(0,-1),sourcePlan.weeks)&&same(ap.constructionRecipe,sourcePlan.constructionRecipe)&&
                    same(applied.finishedWorkouts,before.finishedWorkouts)&&same(applied.coachingReceipts,before.coachingReceipts)&&
                    aw.constructionLimits.days.every(d=>d.maximumSeconds===6300&&d.maxVisits===7),'durable recovery approval');
                await navigateTrainingPage(host,'Program');
                const selector=await wait(()=>host.querySelector('[data-reconstruction-start-week]:not(:disabled)'),'recovery suffix');
                Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(selector,aw.id);selector.dispatchEvent(new Event('change',{bubbles:true}));
                await wait(()=>host.querySelector('[data-reconstruction-selected-count]')?.textContent==='1','exact recovery scope');
                for(const operation of ['Optimize','Refresh']){
                    const result=await recoveryUi.reviewReconstruction({workspaceRevision:applied.revision,operation:operation.toLowerCase(),fromWeekId:aw.id});
                    check(result.status==='operation_unchanged'&&result.evidence?.recoveryDecisionReplayed&&result.evidence.workingSets===expected&&
                        result.evidence.productiveBaselineWeekId===productive.id&&same(result.evidence.evidenceWeeksVerified,evidence),'actual recovery reconstruction '+JSON.stringify(result));
                    await click(operation);await wait(()=>settled()&&[...host.querySelectorAll('[role="status"]')].some(n=>n.textContent.includes(operation+': already up to date. Reconstructed '+expected+' working sets')),'mounted recovery '+operation);
                    check(same(applied,await store.read()),'reconstruction immutable');operations.push(operation);
                }
                unmount();store.close();store=await open();check(same(applied,await store.read()),'cold recovery approval');
                w=applied;for(let i=start;i<start+5;i++)w=await completeHighVolumeOrdinaryWorkout(w,i,persist,{expectedSets:expected/5,recovery:!restoring,restoration:restoring});
                check(same(w.finishedWorkouts.slice(0,before.finishedWorkouts.length),before.finishedWorkouts)&&same(w.coachingReceipts.slice(0,before.coachingReceipts.length),before.coachingReceipts),'immutable actual history');
                store.close();store=await open();check(same(w,await store.read()),'cold recovery completion');
            }
            check(w.finishedWorkouts.length===30&&same(w.plans[0].weeks.map(x=>x.audit.workingSets),[120,120,120,120,60,120])&&
                same(roster(w.plans[0].weeks.at(-1)),roster(productive))&&same(dose(w.plans[0].weeks.at(-1)),dose(productive))&&
                same(w.finishedWorkouts.slice(0,20),original.finishedWorkouts),'complete high-volume recovery chain');
            const recoveryResult={actual:true,actualWorkouts:30,workingSets:[120,120,120,120,60,120],limits,actualRecoveryWorkouts:5,actualRestoredWorkouts:5,
                exactDirectDose:true,exactRetainedCapacityDisclosure:true,exactObservedCoachingEvidence:true,actualRecoveryLoads:true,actualRestoredIssuance:true,operations,historyUnchanged:true,coldReplay:true};
            const bridgeSource=await store.read(),bp=bridgeSource.plans[0],restored=bp.weeks.at(-1),bridgeDate=highVolumeOrdinaryDates[30],bridgeAsOf=Date.parse(bridgeDate+'T12:00Z');
            const context={plan:bp,receipts:bridgeSource.coachingReceipts,finishedWorkouts:bridgeSource.finishedWorkouts,asOf:bridgeAsOf};
            check(assessContinuousCoaching(context).reason==='FRESH_COMPARABLE_PRODUCTIVE_WEEKS_REQUIRED','old productive evidence is not reused');
            const evidence=reviewPostRecoveryEvidenceWeek(context);
            check(evidence.state==='evidence_week_review'&&evidence.evidence.length===1&&evidence.evidence[0].weekId===restored.id,'only restored actual week authorizes bridge');
            const bridgeUi=createTrainingScreenSession(createBrowserTrainingController(store),{today:()=>bridgeDate,
                clock:()=>({wallMs:bridgeAsOf,timebaseId:'high-volume-bridge',elapsedMs:0}),newId:()=> 'high-bridge-'+(++serial)});
            host=document.createElement('div');(document.querySelector('[data-standalone-pilot-root]')??document.body).append(host);root=createRoot(host);root.render(createElement(RewriteTrainingScreen,{session:bridgeUi}));
            await navigateTrainingPage(host,'Program');await click('Open coaching workspace');
            await wait(()=>settled()&&host.querySelector('main[data-rewrite-page="Coach"]'),'actual post-recovery Coach');
            const reviewBridge=async()=>{
                await click('Review next training block');
                const panel=await wait(()=>settled()&&host.querySelector('[data-maintenance-action="review_evidence_maintenance"]'),'actual post-recovery evidence review');
                check(panel.textContent.includes('one completed restored productive week')&&panel.textContent.includes('not an adaptive increase')&&
                    panel.querySelectorAll('[data-maintenance-evidence-week]').length===1&&panel.querySelector('[data-maintenance-evidence-week]').dataset.evidenceWeekId===restored.id&&
                    panel.querySelectorAll('[data-maintenance-exercise]').length===30&&same(bridgeSource,await store.read()),'exact reviewed bridge and truthful evidence disclosure');
            };
            await reviewBridge();await click('Cancel review');await wait(()=>!host.querySelector('[data-settings-review]'),'cancel bridge');
            check(same(bridgeSource,await store.read()),'cancel bridge immutable');
            await reviewBridge();await click('Apply reviewed plan');await wait(()=>settled()&&!host.querySelector('[data-settings-review]'),'commit bridge');
            const bridge=await store.read(),bplan=bridge.plans[0],bw=bplan.weeks.at(-1);
            check(bw.coachMaintenanceDecision?.action==='review_evidence_maintenance'&&same(bw.coachMaintenanceDecision.evidenceWeekIds,[restored.id])&&
                same(bw.sessions,restored.sessions)&&same(dose(bw),dose(restored))&&bw.audit.workingSets===120&&
                bw.constructionLimits.days.every(d=>d.maximumSeconds===6300&&d.maxVisits===7)&&same(bplan.weeks.slice(0,-1),bp.weeks)&&
                same(bridge.finishedWorkouts,bridgeSource.finishedWorkouts)&&same(bridge.coachingReceipts,bridgeSource.coachingReceipts),'durable unchanged bridge');
            await navigateTrainingPage(host,'Program');
            const bridgeSelect=await wait(()=>host.querySelector('[data-reconstruction-start-week]:not(:disabled)'),'bridge suffix');
            Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(bridgeSelect,bw.id);bridgeSelect.dispatchEvent(new Event('change',{bubbles:true}));
            await wait(()=>host.querySelector('[data-reconstruction-selected-count]')?.textContent==='1','exact bridge scope');
            for(const operation of ['Optimize','Refresh']){
                const result=await bridgeUi.reviewReconstruction({workspaceRevision:bridge.revision,operation:operation.toLowerCase(),fromWeekId:bw.id});
                check(result.status==='operation_unchanged'&&result.evidence?.evidenceMaintenanceDecisionReplayed&&same(result.evidence.evidenceWeeksVerified,[restored.id])&&
                    same(result.evidence.postRecoveryLineageVerified,bp.weeks.slice(-3).map(w=>w.id))&&result.evidence.workingSets===120,'exact bridge reconstruction '+JSON.stringify(result));
                await click(operation);await wait(()=>settled()&&[...host.querySelectorAll('[role="status"]')].some(n=>n.textContent.includes(operation+': already up to date. Reconstructed 120 working sets')),'mounted bridge '+operation);
                check(same(bridge,await store.read()),'bridge reconstruction immutable');
            }
            const bridgeReq={operation:'optimize',sourcePlanId:bplan.id,expectedWorkspaceRevision:bridge.revision,expectedPlanRevision:bplan.revision,targetPolicyVersion:bplan.policyVersion,scopeWeekIds:[bw.id]};
            const missingBridge=structuredClone(bridge);missingBridge.finishedWorkouts.pop();
            check((await reviewRenewedOrdinaryReconstruction(missingBridge,bridgeReq,EXERCISES)).status!=='operation_unchanged','bridge missing actual refused');
            const tamperedBridge=structuredClone(bridge);tamperedBridge.plans[0].weeks.at(-1).coachMaintenanceDecision.templateFingerprint='0'.repeat(64);
            check((await reviewRenewedOrdinaryReconstruction(tamperedBridge,bridgeReq,EXERCISES)).status!=='operation_unchanged','bridge tampered template refused');
            unmount();store.close();store=await open();check(same(bridge,await store.read()),'cold bridge approval');
            const earnedSlot=restored.sessions[0].exercises.find(e=>e.exerciseId==='db_curl')?.slotId;
            check(earnedSlot,'stable productive progression slot');
            w=bridge;for(let i=30;i<35;i++)w=await completeHighVolumeOrdinaryWorkout(w,i,persist,{earnSlot:i===30?earnedSlot:null});
            const fresh=assessContinuousCoaching({plan:w.plans[0],receipts:w.coachingReceipts,finishedWorkouts:w.finishedWorkouts,asOf:Date.parse('2027-01-19T12:00Z')});
            check(w.finishedWorkouts.length===35&&fresh.state==='maintain'&&same(fresh.evidence.map(e=>e.weekId),[restored.id,bw.id])&&
                same(w.finishedWorkouts.slice(0,30),bridgeSource.finishedWorkouts)&&same(w.coachingReceipts.slice(0,bridgeSource.coachingReceipts.length),bridgeSource.coachingReceipts),'fresh comparable productive evidence after actual bridge');
            store.close();store=await open();check(same(w,await store.read()),'cold bridge actuals');
            const postRecoveryBridge={actual:true,actualWorkouts:35,workingSets:[120,120,120,120,60,120,120],
                exactUnchangedPrescription:true,actualMountedReview:true,operations:['Optimize','Refresh'],missingActualRefused:true,tamperedTemplateRefused:true,
                freshEvidenceWeekIds:fresh.evidence.map(e=>e.weekId),historyUnchanged:true,coldReplay:true};
            const resumedSource=await store.read(),rp=resumedSource.plans[0],resumedDate=highVolumeOrdinaryDates[35];
            const resumedUi=createTrainingScreenSession(createBrowserTrainingController(store),{today:()=>resumedDate,
                clock:()=>({wallMs:Date.parse(resumedDate+'T12:00Z'),timebaseId:'high-volume-resumed',elapsedMs:0}),newId:()=> 'high-resumed-'+(++serial)});
            host=document.createElement('div');(document.querySelector('[data-standalone-pilot-root]')??document.body).append(host);root=createRoot(host);root.render(createElement(RewriteTrainingScreen,{session:resumedUi}));
            await navigateTrainingPage(host,'Program');await click('Open coaching workspace');
            await wait(()=>settled()&&host.querySelector('main[data-rewrite-page="Coach"]'),'actual resumed Coach');
            await click('Review next training block');
            const resumedPanel=await wait(()=>settled()&&host.querySelector('[data-post-recovery-resumed-evidence]'),'actual resumed maintenance evidence');
            const evidenceRows=[...resumedPanel.querySelectorAll('[data-resumed-evidence-week]')];
            check(evidenceRows.length===2&&fresh.evidence.every(e=>evidenceRows.some(n=>n.dataset.resumedEvidenceWeek===e.weekId&&
                Number(n.dataset.performed)===e.performed&&Number(n.dataset.comparable)===e.comparable&&Number(n.dataset.hardMisses)===e.hardMisses))&&
                same(resumedSource,await store.read()),'fresh-only exact mounted resumed evidence');
            if(typeof window.captureHighVolumeReview==='function'){
                resumedPanel.scrollIntoView({block:'center'});await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
                await window.captureHighVolumeReview('fresh-productive-evidence-resumed');
            }
            await click('Apply reviewed plan');await wait(()=>settled()&&!host.querySelector('[data-settings-review]'),'actual resumed approval');
            const renewed=await store.read(),np=renewed.plans[0],nw=np.weeks.at(-1);
            check(nw.coachMaintenanceDecision?.action==='review_maintain_structure'&&same(nw.coachMaintenanceDecision.evidenceWeekIds,[restored.id,bw.id])&&
                nw.audit.workingSets===120&&same(roster(nw),roster(bw))&&same(dose(nw),dose(bw))&&nw.constructionLimits.days.every(d=>d.maximumSeconds===6300&&d.maxVisits===7)&&
                same(np.weeks.slice(0,-1),rp.weeks)&&same(renewed.finishedWorkouts,resumedSource.finishedWorkouts)&&same(renewed.coachingReceipts,resumedSource.coachingReceipts),'exact resumed productive programming');
            await navigateTrainingPage(host,'Program');
            const resumedSelect=await wait(()=>host.querySelector('[data-reconstruction-start-week]:not(:disabled)'),'resumed suffix');
            Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(resumedSelect,nw.id);resumedSelect.dispatchEvent(new Event('change',{bubbles:true}));
            await wait(()=>host.querySelector('[data-reconstruction-selected-count]')?.textContent==='1','exact resumed scope');
            for(const operation of ['Optimize','Refresh']){
                const result=await resumedUi.reviewReconstruction({workspaceRevision:renewed.revision,operation:operation.toLowerCase(),fromWeekId:nw.id});
                check(result.status==='operation_unchanged'&&result.evidence?.maintenanceDecisionReplayed&&same(result.evidence.evidenceWeeksVerified,[restored.id,bw.id])&&result.evidence.workingSets===120,'exact resumed reconstruction '+JSON.stringify(result));
                await click(operation);await wait(()=>settled()&&[...host.querySelectorAll('[role="status"]')].some(n=>n.textContent.includes(operation+': already up to date. Reconstructed 120 working sets')),'mounted resumed '+operation);
                check(same(renewed,await store.read()),'resumed reconstruction immutable');
            }
            unmount();store.close();store=await open();check(same(renewed,await store.read()),'cold resumed approval');
            w=renewed;for(let i=35;i<40;i++)w=await completeHighVolumeOrdinaryWorkout(w,i,persist,{verifyEarnedSlot:i===35?earnedSlot:null});
            check(w.finishedWorkouts.length===40&&same(w.finishedWorkouts.slice(0,35),resumedSource.finishedWorkouts)&&
                same(w.coachingReceipts.slice(0,resumedSource.coachingReceipts.length),resumedSource.coachingReceipts),'actual resumed productive training');
            store.close();store=await open();check(same(w,await store.read()),'cold resumed actuals');
            return {...recoveryResult,postRecoveryBridge,resumedProgression:{actual:true,actualWorkouts:40,workingSets:[120,120,120,120,60,120,120,120],
                freshEvidenceWeekIds:[restored.id,bw.id],earnedSlot,earnedIncrementLb:5,exactMountedEvidence:true,operations:['Optimize','Refresh'],historyUnchanged:true,coldReplay:true}};
        }
        return {actual:true,actualWorkouts:20,actualPredecessors:10,actualRenewedWorkouts:5,actualMaintenanceWorkouts:5,workingSets:[120,120,120,120],ordinaryCarry:true,exactCarriedCapacity:true,mountedMaintenance:true,maintenanceReconstruction:true,limits,exactRoster:true,exactDirectDose:true,disclosedDays:5,disclosedExercises:30,directDoseDisclosures:prior.audit.ledgers.filter(t=>t.id.startsWith('direct.')).length,severeCapacityRefused:true,mountedCapacityRefusal:true,capacityConflicts:refusal.detail.conflicts,rosterCapacityConflicts:rosterRefusal.detail.conflicts,mountedRosterCapacityRefusal:true,actualConsent:true,cancel:true,operations:['Optimize','Refresh'],missingActualRefused:true,historyUnchanged:true,coldReplay:true};
    }finally{unmount();store?.close();owner.release();}
}
