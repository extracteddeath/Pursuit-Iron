// Disposable browser acceptance. Every source workout is issued, completed
// and persisted through the actual scheduled runtime and IndexedDB CAS.
import {EXERCISES} from '../modules/next-engine/exercise-db.js';
import {continuousPreset} from './continuous-policy.mjs';
import {reviewPlanOperation,fingerprint} from './plan-operations.mjs';
import {calendarToday} from './training-calendar.mjs';
import {startScheduledWorkout,applyScheduledWorkoutEvent,applyClockedScheduledTraining} from './scheduled-workout.mjs';
import {construction,preferences,accept,completeVolumeFixtureWorkout} from './volume-experiment-pilot.mjs';
import {restoreWorkout} from './session-runtime.mjs';
import {planWeekHistory,ACTIVE_WEEK_LIMIT} from './continuous-history.mjs';
import {visitPrescription} from './prescription-policy.mjs';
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
const date=i=>new Date(Date.UTC(2026,11,1+i*7)).toISOString().slice(0,10);
const sessionWeekOrdinal=(plan,weekId)=>plan.weeks.find(w=>w.id===weekId)?.absoluteWeek;
export async function runNativeRecoveryBrowserPilot({rolling=false}={}){
    const owner=createAppStorageOwnership(navigator.locks);await owner.acquire();
    const open=()=>openBrowserWorkspaceStore({indexedDB,ownership:owner});
    let store,root,host,serial=0,ordinaryRestorationConsent=null;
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
    async function train(i){
        let w=await store.read();const plan=w.plans[0],today=date(i),entry=calendarToday(plan,today).next,
            session=plan.weeks.find(x=>x.id===entry.weekId).sessions[0],workoutId='native-recovery-'+i;
        const apply=async r=>{check(r.status==='training_ready',JSON.stringify({reason:r.reason,detail:r.detail}));await persist(w,r.workspace);w=r.workspace;};
        const startRequest={expectedWorkspaceRevision:w.revision,expectedPlanRevision:plan.revision,planId:plan.id,
            sessionId:entry.id,workoutId,today,issuedAt:Date.parse(today+'T15:00Z'),equipment:session.exercises.map(e=>({
                slotId:e.slotId,gymId:'g',equipmentInstanceId:e.exerciseId,attachmentId:'none',
                inventory:{kind:'grid',unit:'lb',minimum:10,maximum:100,increment:2.5},calibrationLoad:50,
                ...(i===3?{restoration:{approved:true,recoveryReceiptId:w.coachingReceipts.find(r=>r.weekId===planWeekHistory(plan).at(-2).id&&r.identity.slotId===e.slotId)?.receiptId,
                    productiveReceiptId:w.coachingReceipts.find(r=>r.weekId===planWeekHistory(plan).at(-3).id&&r.identity.slotId===e.slotId)?.receiptId}}:{})}))};
        if(i!==3)await apply(startScheduledWorkout(w,startRequest));
        else {
            // Register the very same stock used by the actual historical
            // fixture. Do not transfer or relabel the source receipt identity.
            const controller=createBrowserTrainingController(store);
            const gymRequest={operationId:'native-recovery-exact-stock',expectedWorkspaceRevision:w.revision,expectedRegistryRevision:w.gymRegistry?.revision??0,defaultGymId:'g',gyms:[{
                id:'g',label:'Verified recovery gym',active:true,equipment:['dumbbell','cable'],stocks:[{id:'recovery-stock',label:'Verified 2.5 lb increments',inventory:structuredClone(startRequest.equipment[0].inventory)}],
                movements:session.exercises.map(e=>({exerciseId:e.exerciseId,defaultId:e.exerciseId,variants:[{id:e.exerciseId,label:'Verified '+e.exerciseId,active:true,stockId:'recovery-stock',attachments:['none'],defaultAttachmentId:'none'}]}))}]};
            const gr=await controller.reviewGyms(gymRequest);check(gr.status==='gym_registry_review','ordinary recovery stock review '+JSON.stringify(gr));
            check((await controller.saveGyms({request:gymRequest,review:gr,approval:{accepted:true,fingerprint:gr.approvalFingerprint}})).status==='gym_registry_update_ready','ordinary recovery stock registered');
            const sample={timebaseId:'native-recovery-consent',wallMs:startRequest.issuedAt,elapsedMs:0};
            const ui=createTrainingScreenSession(controller,{today:()=>today,clock:()=>sample,newId:()=>workoutId});
            await ui.select(plan.id);const before=await store.read();
            check(same(w.finishedWorkouts,before.finishedWorkouts)&&same(w.coachingReceipts,before.coachingReceipts),'registration and selection preserve actual history');
            const request={...startRequest,expectedWorkspaceRevision:before.revision,equipment:startRequest.equipment.map(({restoration,...b})=>b)};
            const denied=await controller.start(request);
            check(denied.reason==='EXACT_PRODUCTIVE_RESTORATION_START_REVIEW_REQUIRED'&&same(before,await store.read()),'ordinary unreviewed restoration refused');
            const reference=await controller.reviewStart(request);
            check(reference.status==='workout_start_review'&&reference.mayAutoApply===false&&reference.waveRestorationReviews?.length===session.exercises.length&&
                reference.waveRestorationReviews.every(r=>r.ordinaryRecovery===true)&&same(before,await store.read()),'exact ordinary restoration preview '+JSON.stringify(reference).slice(0,3000));
            const expected=reference.waveRestorationReviews;
            host=document.createElement('div');(document.querySelector('[data-standalone-pilot-root]')??document.body).append(host);root=createRoot(host);root.render(createElement(RewriteTrainingScreen,{session:ui}));
            await navigateTrainingPage(host,'Home');
            await wait(()=>host.textContent.includes('Week '+sessionWeekOrdinal(plan,entry.weekId)+' of '+plan.weeks.at(-1).absoluteWeek),'absolute rolling Today week label');
            await click('Start workout');
            for(const b of request.equipment){
                const area=()=>[...host.querySelectorAll('[data-start-equipment-slot]')].find(n=>n.dataset.startEquipmentSlot===b.slotId);
                await wait(()=>area()?.dataset.startEquipmentStatus==='gym_binding_ready','ordinary verified stock '+b.slotId);
                const input=[...area().querySelectorAll('input')].find(e=>e.name===b.slotId&&!e.disabled);
                if(input){Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,String(b.calibrationLoad));input.dispatchEvent(new Event('input',{bubbles:true}));}
            }
            await click('Review prescribed sets');
            const panel=await wait(()=>host.querySelector('[data-wave-restoration-consent]'),'actual ordinary restoration consent');
            const cards=[...panel.querySelectorAll('[data-wave-restoration-slot]')];
            check(panel.textContent.includes('I approve these reviewed productive loads after recovery.')&&cards.length===expected.length&&expected.every(r=>{
                const card=cards.find(c=>c.dataset.waveRestorationSlot===r.slotId);
                return card&&same([...card.querySelectorAll('[data-wave-restoration-source]')].map(n=>n.dataset.waveRestorationSource),[r.productive.receiptId,r.recovery.receiptId])&&
                    same([...card.querySelectorAll('[data-wave-restoration-load]')].map(n=>+n.dataset.waveRestorationLoad),r.targets.map(t=>t.load))&&
                    card.querySelector('[data-wave-restoration-equipment]')?.dataset.waveRestorationEquipment===r.identity.equipmentInstanceId&&
                    card.textContent.includes('Verified recovery gym');
            })&&same(before,await store.read()),'exact mounted ordinary source, load and equipment disclosure');
            const groupedText=(sets,unit)=>{
                const groups=[];
                for(const t of sets){
                    const last=groups.at(-1);
                    if(last&&last.load===t.load&&last.reps===t.reps&&last.rir===t.rir)last.count++;
                    else groups.push({load:t.load,reps:t.reps,rir:t.rir,count:1});
                }
                return groups.map(g=>g.count+' × '+g.reps+' at '+g.load+' '+unit+' · '+g.rir+' RIR').join('; ');
            };
            check(expected.every(r=>{
                const card=cards.find(c=>c.dataset.waveRestorationSlot===r.slotId);
                const comparison=card.querySelector('[data-wave-restoration-comparison]');
                const previous=comparison?.querySelector('[data-wave-restoration-previous]');
                const next=comparison?.querySelector('[data-wave-restoration-summary]');
                if(!previous||!next)return false;
                const bounds=card.getBoundingClientRect(),p=previous.getBoundingClientRect(),n=next.getBoundingClientRect();
                return same([...comparison.querySelectorAll('h4')].map(h=>h.textContent),['Recovery week','Next workout'])&&
                    previous.textContent===groupedText(r.recovery.sets,r.unit)&&next.textContent===groupedText(r.targets,r.unit)&&
                    [p,n].every(x=>x.width>0&&x.height>0&&x.left>=bounds.left-1&&x.right<=bounds.right+1)&&
                    (p.right<=n.left+1||p.bottom<=n.top+1);
            }),'visible exact recovery-to-next comparison, readable labels and nonoverlapping layout');
            const start=()=>[...host.querySelectorAll('button')].find(b=>b.textContent==='Start reviewed workout');
            const ack=panel.querySelector('[data-wave-restoration-acknowledgement]');
            check(start()?.disabled&&ack&&!ack.checked,'ordinary start locked');
            const consentGeometry=()=>{
                const body=panel.closest('[data-scheduled-start-review]'),cancel=[...body.querySelectorAll('button')].find(b=>b.textContent==='Cancel workout review');
                const p=start().getBoundingClientRect(),c=cancel.getBoundingClientRect(),bounds=body.getBoundingClientRect();
                return {equalWidth:Math.abs(p.width-c.width)<=1,aligned:Math.abs(p.left-c.left)<=1,
                    contained:p.left>=bounds.left-1&&p.right<=bounds.right+1&&c.left>=bounds.left-1&&c.right<=bounds.right+1,
                    touch:p.height>=47.5&&c.height>=47.5};
            };
            const disabledGeometry=consentGeometry();
            check(Object.values(disabledGeometry).every(Boolean),'nested disabled consent shares full review action geometry '+JSON.stringify(disabledGeometry));
            check((await ui.acceptStart()).reason==='EXACT_WAVE_RESTORATION_APPROVAL_REQUIRED','missing ordinary consent refused');
            const wrong=structuredClone(expected);wrong[0].targets[0].load+=5;
            check((await ui.acceptStart({waveRestorationAccepted:true,waveRestorationReviews:wrong})).reason==='EXACT_WAVE_RESTORATION_APPROVAL_REQUIRED'&&same(before,await store.read()),'wrong ordinary consent refused');
            ack.click();await wait(()=>!start()?.disabled,'ordinary consent enables start');
            check(Object.values(consentGeometry()).every(Boolean),'enabled consent retains full aligned review action geometry');
            ack.click();await wait(()=>start()?.disabled,'revoked ordinary consent disables start');
            check(same(before,await store.read()),'ordinary revocation immutable');
            check(Object.values(consentGeometry()).every(Boolean),'revoked consent retains full aligned review action geometry');
            const reveal=async(el,name)=>{
                check(el?.isConnected,'restoration screenshot target '+name);
                el.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});
                await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
                const r=el.getBoundingClientRect();
                check(r.bottom>0&&r.top<innerHeight&&r.right>0&&r.left<innerWidth,'restoration screenshot target in viewport '+name+' '+JSON.stringify(r.toJSON()));
                await globalThis.captureOrdinaryRestoration?.(name);};
            await reveal(panel.querySelector('h3'),'ordinary-restoration-review');
            await reveal(cards[0].querySelector('[data-wave-restoration-comparison]'),'ordinary-restoration-comparison');
            const detail=cards[0].querySelector('details');detail.open=true;for(const d of detail.querySelectorAll('details'))d.open=true;
            await reveal(detail.querySelector('[data-wave-restoration-source]'),'ordinary-restoration-exact-sources');
            detail.open=false;await reveal(ack,'ordinary-restoration-revoked');
            ack.click();await click('Start reviewed workout');
            await wait(()=>host.querySelector('[data-row-id]'),'actual ordinary issued workout');w=await store.read();
            check(same(w.activeWorkout.issuance.exercises,reference.issuance.exercises)&&same(w.finishedWorkouts,before.finishedWorkouts)&&
                same(w.coachingReceipts,before.coachingReceipts),'exact approved ordinary issuance');
            ordinaryRestorationConsent={slots:expected.length,exactSources:true,exactLoads:true,missingRefused:true,wrongRefused:true,revocation:true,actualIssuance:true};
            unmount();
        }
        const rows=w.activeWorkout.rows,trace=rows.map(r=>r.target.load);
        check(rows.length===(i===2?4:8)&& (i!==2||rows.every(r=>r.target.rir===5)),'exact issued dose and recovery effort');
        const event=async(type,extra={})=>{const a=w.activeWorkout,anchor=w.workoutClockAnchor;
            const request={expectedWorkspaceRevision:w.revision,today,...(anchor?{clockSample:{timebaseId:anchor.timebaseId,wallMs:anchor.wallMs+1000,elapsedMs:anchor.elapsedMs+1000}}:{}),event:{
                id:workoutId+'-e'+a.revision,type,workoutId,expectedRevision:a.revision,at:a.lastEventAt+1000,...extra}};
            await apply(anchor?applyClockedScheduledTraining(w,request,'event'):applyScheduledWorkoutEvent(w,request));};
        for(const row of rows)await event('complete',{rowId:row.id,actual:{load:row.target.load,reps:i>=0&&i<2?6:row.target.reps,rir:i>=0&&i<2?0:row.target.rir,unit:'lb'}});
        await event('finish');const snap=w.finishedWorkouts.at(-1),r=restoreWorkout(snap);
        check(r.status==='session_ready'&&same(r.state,snap),'completed actual replay');return {w,trace};
    }
    try{
        store=await open();check(await store.initializeEmpty({accepted:true}),'fresh recovery workspace');
        const initial=await store.read(),created=await reviewPlanOperation(initial,{operation:'create_continuous',expectedWorkspaceRevision:initial.revision,
            targetPolicyVersion:'rewrite-v1',newPlanId:'p1',preferences,configuration:continuousPreset('auto_coach').configuration,
            construction:rolling?construction('long-productive',ACTIVE_WEEK_LIMIT):construction(),calendar:{},recordConstructionRecipe:true});
        check(created.status==='operation_review',JSON.stringify(created).slice(0,3000));
        const made=await accept(initial,created);check(made.status==='operation_applied_for_persistence','creation');await persist(initial,made.workspace);
        if(rolling)for(let i=2-ACTIVE_WEEK_LIMIT;i<0;i++)await train(i);
        await train(0);const second=await train(1),original=second.w,operations=[];let final=original;
        check(original.finishedWorkouts.length===(rolling?104:2),'actual completed productive prefix');
        for(let i=2;i<=3;i++){
            const before=await store.read(),source=before.plans[0],prior=source.weeks.at(-1),productive=planWeekHistory(source).at(i===3?-2:-1),
                restoring=i===3,expected=restoring?8:4,action=restoring?'review_productive_restoration':'review_recovery_week',evidence=planWeekHistory(source).slice(-2);
            const ui=createTrainingScreenSession(createBrowserTrainingController(store),{today:()=>date(i),
                clock:()=>({wallMs:Date.parse(date(i)+'T12:00Z'),timebaseId:'native-recovery',elapsedMs:0}),newId:()=> 'native-recovery-'+(++serial)});
            host=document.createElement('div');(document.querySelector('[data-standalone-pilot-root]')??document.body).append(host);root=createRoot(host);root.render(createElement(RewriteTrainingScreen,{session:ui}));
            await navigateTrainingPage(host,'Program');await click('Open coaching workspace');
            await wait(()=>settled()&&host.querySelector('main[data-rewrite-page="Coach"]'),'actual Coach');
            const review=async()=>{
                await click('Review next training block');
                const panel=await wait(()=>settled()&&host.querySelector('[data-native-recovery-review]'),'actual recovery review');
                check(panel.dataset.nativeRecoveryReview===action&&panel.querySelector('[data-recovery-working-sets]').textContent===prior.audit.workingSets+' → '+expected+' working sets'&&
                    panel.querySelector('[data-recovery-productive-baseline]').dataset.recoveryProductiveBaseline===productive.id&&
                    same([...panel.querySelectorAll('[data-recovery-evidence-week]')].map(n=>n.dataset.recoveryEvidenceWeek),evidence.map(w=>w.id)),'exact evidence and baseline disclosure');
                if(rolling){
                    check(panel.querySelector('[data-recovery-rolling-history]')?.textContent==='104 archived weeks retained · '+(i-1)+' active weeks · '+(i+103)+' total weeks.'&&
                        same([...panel.querySelectorAll('[data-recovery-evidence-week]')].map(n=>n.dataset.evidenceArchived),i===2?['true','true']:['true','false']),
                        'exact rolling recovery archive and cross-boundary evidence');
                }
                const capacity=[...panel.querySelectorAll('[data-recovery-capacity]')];
                check(capacity.length===productive.sessions.length&&capacity.every(node=>{
                    const l=productive.constructionLimits.days.find(d=>d.dayId===node.dataset.recoveryCapacity);
                    return l&&Number(node.dataset.maximumSeconds)===l.maximumSeconds&&Number(node.dataset.maxVisits)===l.maxVisits&&
                        Number(node.dataset.maxBarbellVisits)===l.maxBarbellVisits&&Number(node.dataset.auditedSeconds)<=l.maximumSeconds&&
                        Number(node.dataset.visits)<=l.maxVisits&&Number(node.dataset.barbellVisits)<=l.maxBarbellVisits;
                }),'exact retained recovery/restoration capacity disclosure');
                const rows=[...panel.querySelectorAll('[data-recovery-exercise]')];
                check(rows.length===2&&rows.every(n=>{const id=n.dataset.recoveryExercise,a=prior.sessions[0].exercises.find(e=>e.slotId===id),b=productive.sessions[0].exercises.find(e=>e.slotId===id);
                    if(!a||!b)return false;
                    // New productive blocks use the opening-week effort
                    // curve, not the prior block's terminal effort target.
                    const compiled=visitPrescription(EXERCISES.find(e=>e.id===b.exerciseId),b.prescription.role,
                        restoring?productive.phase:'recovery',1,1,b.prescription.effortContext);
                    return compiled&&n.dataset.recoveryExerciseRole===b.prescription.role&&Number(n.dataset.previousSets)===a.sets&&Number(n.dataset.productiveSets)===b.sets&&Number(n.dataset.proposedSets)===(restoring?4:2)&&
                        Number(n.dataset.restSeconds)===compiled.restSeconds&&Number(n.dataset.proposedRir)===compiled.rir&&
                        Number(n.dataset.productiveRir)===b.prescription.rir&&Number(n.dataset.previousRir)===a.prescription.rir&&
                        same([Number(n.dataset.repMin),Number(n.dataset.repMax)],compiled.reps)&&
                        Number(n.dataset.proposedRir)===(restoring?2:5)&&(!restoring||b.prescription.rir===0);}), 
                    'exact dose/effort/rest '+action+' '+JSON.stringify(rows.map(n=>({...n.dataset}))));
                if(restoring)check(panel.querySelector('[data-recovery-effort-reset]')?.textContent.includes('opening-week effort'),'explicit productive effort reset');
                const dose=[...panel.querySelectorAll('[data-recovery-direct-dose]')];
                check(dose.length===productive.audit.ledgers.filter(t=>t.id.startsWith('direct.')).length&&dose.every(n=>{const id=n.dataset.recoveryDirectDose,b=productive.audit.ledgers.find(t=>t.id===id).actual,a=prior.audit.ledgers.find(t=>t.id===id).actual;
                    return Number(n.dataset.previousMilliSets)===a&&Number(n.dataset.productiveMilliSets)===b&&Number(n.dataset.proposedMilliSets)===(restoring?b:b/2)&&Number.isFinite(+n.dataset.recoveryDoseMin)&&Number.isFinite(+n.dataset.recoveryDoseMax)&&+n.dataset.recoveryDoseMin<=+n.dataset.proposedMilliSets&&+n.dataset.recoveryDoseMax>=+n.dataset.proposedMilliSets;})&&same(before,await store.read()),'exact direct dose/read only');
            };
            await review();await click('Cancel review');await wait(()=>!host.querySelector('[data-settings-review]'),'cancel');check(same(before,await store.read()),'cancel immutable');
            await review();await click('Apply reviewed plan');await wait(()=>settled()&&!host.querySelector('[data-settings-review]')&&[...host.querySelectorAll('button')].some(b=>b.textContent==='Undo last settings change'),'approval');
            const approved=await store.read(),plan=approved.plans[0],last=plan.weeks.at(-1);
            check(last.audit.workingSets===expected&&last.coachRecoveryDecision.nativeReplay&&last.coachRecoveryDecision.action===action&&
                same(last.coachRecoveryDecision.evidenceWeekIds,evidence.map(w=>w.id))&&same(planWeekHistory(plan).slice(0,-1),planWeekHistory(source))&&
                same(plan.constructionRecipe,original.plans[0].constructionRecipe)&&same(plan.calendar.entries.slice(0,-1),source.calendar.entries)&&
                same(approved.finishedWorkouts,before.finishedWorkouts)&&same(approved.coachingReceipts,before.coachingReceipts),'exact durable approval');
            await navigateTrainingPage(host,'Program');
            if(rolling){
                check(plan.weeks.length===i-1&&same(plan.archivedBlocks[0].weeks,original.plans[0].weeks)&&
                    last.coachRecoveryDecision.nativeReplay.sourceActiveFirstWeekId===source.weeks[0].id,'exact original archive and native boundary');
                const archive=await wait(()=>host.querySelector('[data-archived-cycle-history]'),'actual archive inspector');archive.open=true;
                const block=archive.querySelector('[data-archived-cycle-block]');block.open=true;
                const historical=block.querySelector('[data-archived-cycle-week]');
                check(historical.options.length===104,'all archived weeks selectable');
                for(const old of [original.plans[0].weeks[0],original.plans[0].weeks.at(-1)]){
                    choose(historical,old.id);await wait(()=>block.querySelector('[data-archived-week-inspector]')?.dataset.archivedWeekInspector===old.id,'historical week '+old.absoluteWeek);
                    check(block.querySelector('[data-archived-week-inspector]').textContent.includes('8 planned working sets'),'historical exact dose');
                }
                check(same(approved,await store.read()),'archived inspection immutable');
            }
            const selector=await wait(()=>host.querySelector('[data-reconstruction-start-week]:not(:disabled)'),'exact scope');
            check(same([...selector.options].map(n=>n.value),['',last.id]),'only unissued round selectable');choose(selector,last.id);
            await wait(()=>host.querySelector('[data-reconstruction-selected-count]')?.textContent==='1'&&(!rolling||
                host.querySelector('[data-reconstruction-outside-count]')?.textContent===String(i+102)&&
                host.querySelector('[data-reconstruction-archived-count]')?.textContent==='104'),'exact eligible and protected scope');
            for(const operation of ['Optimize','Refresh']){
                const r=await ui.reviewReconstruction({workspaceRevision:approved.revision,operation:operation.toLowerCase(),fromWeekId:last.id});
                check(r.status==='operation_unchanged'&&r.evidence.recoveryDecisionReplayed&&r.evidence.recoveryAction===action&&r.evidence.workingSets===expected&&
                    r.evidence.productiveBaselineWeekId===productive.id&&same(r.evidence.evidenceWeeksVerified,evidence.map(w=>w.id)),'independent recovery replay '+JSON.stringify(r));
                if(rolling)check(r.evidence.rollingHistoryReplayed===true&&r.evidence.archivedWeeksVerified===104&&r.evidence.sourceActiveWeeks===source.weeks.length,'exact historical boundary reconstruction');
                await click(operation);await wait(()=>settled()&&[...host.querySelectorAll('[role="status"]')].some(n=>n.textContent.includes(
                    operation+': already up to date. Reconstructed '+expected+' working sets from the verified completed predecessor.')),'mounted '+operation);
                check(same(approved,await store.read())&&!host.querySelector('[data-settings-review]'),'immutable reconstruction');operations.push(operation);
            }
            unmount();store.close();store=await open();check(same(approved,await store.read()),'cold approval exact');
            const completed=await train(i);final=completed.w;
            if(!restoring)check(completed.trace.every(x=>x<=second.trace[0]*.8),'actual recovery load');
            check(same(final.finishedWorkouts.slice(0,before.finishedWorkouts.length),before.finishedWorkouts)&&same(final.coachingReceipts.slice(0,before.coachingReceipts.length),before.coachingReceipts),'immutable prefix');
            store.close();store=await open();check(same(final,await store.read()),'cold completion exact');
        }
        check(final.finishedWorkouts.length===(rolling?106:4)&&same(planWeekHistory(final.plans[0]).slice(-4).map(w=>w.audit.workingSets),[8,8,4,8]),'complete native recovery chain');
        if(rolling)check(same(final.plans[0].archivedBlocks[0].weeks,original.plans[0].weeks)&&final.plans[0].weeks.length===2,'exact final rolling archive');
        return {actual:true,actualWorkouts:final.finishedWorkouts.length,workingSets:[8,8,4,8],bothDecisions:true,exactProductiveBaseline:true,exactExerciseDisclosure:true,
            ...(rolling?{archivedWeeks:104,activeWeeks:2,exactArchiveCounts:true,crossArchiveEvidence:true,historicalInspector:true,protectedScopeCounts:true,rollingHistoryReplayed:true}:{}),
            exactDirectDoseDisclosure:true,exactRetainedCapacityDisclosure:true,productiveEffortResetDisclosed:true,bothEvidenceWindows:true,actualCoachReview:true,cancel:true,commit:true,operations,exactScope:true,
            exactRecipe:true,actualRecoveryLoads:true,actualRestoredIssuance:true,ordinaryRestorationConsent:{...ordinaryRestorationConsent,actualCompletion:true,coldReplay:true},historyUnchanged:true,coldReplay:true};
    }finally{unmount();store?.close();owner.release();}
}
