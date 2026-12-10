// Isolated actual mounted high-volume phase transition.
import {EXERCISES} from '../modules/next-engine/exercise-db.js';
import {continuousPreset} from './continuous-policy.mjs';
import {reviewPlanOperation,applyPlanOperation,fingerprint} from './plan-operations.mjs';
import {deriveBrowserRenewalInputs} from './browser-renewal-inputs.mjs';
import {reviewContinuousRenewal} from './continuous-renewal.mjs';
import {calendarToday} from './training-calendar.mjs';
import {startScheduledWorkout,applyScheduledWorkoutEvent} from './scheduled-workout.mjs';
import {restoreWorkout} from './session-runtime.mjs';
import {openBrowserWorkspaceStore} from './browser-workspace-store.mjs';
import {createAppStorageOwnership} from '../modules/app-storage-ownership.js';
import {createBrowserTrainingController} from './browser-training-controller.mjs';
import {createTrainingScreenSession} from './browser-training-screen.mjs';
import {RewriteTrainingScreen} from './browser-training-view.mjs';
import {navigateTrainingPage} from './browser-ui-navigation-pilot.mjs';
import {createElement} from 'react';
import {createRoot} from 'react-dom/client';
const preferences={goal:'powerbuilding',split:'ulppl',phaseStrategy:{schemaVersion:1,weeksByPhase:{
    hypertrophy_accumulation:4,strength_accumulation:3,peak:2}}};
const input=()=>({athlete:{experience:'advanced',volumeApproach:'high_volume',
    musclePriorities:{chest:'high',triceps:'specialization',biceps:'high',traps:'high',forearms:'high',front_delts:'maintenance'}},
    split:'ulppl',days:['upper','lower','push','pull','legs'].map((intent,i)=>({
        id:['mon','tue','thu','fri','sat'][i],intent,maximumSeconds:7200,overheadSeconds:420,maxVisits:12,maxBarbellVisits:2})),
    catalog:EXERCISES,equipment:['barbell','bench','rack','dumbbell','machine','cable','smith','inclinebench','leg_press','bands'],
    allowBodyweight:false,allowTricepsOnLower:true,excludedExerciseIds:['conventional_deadlift','barbell_ohp'],
    phases:[{id:'h1',phase:'hypertrophy_accumulation',weeks:4,maximumAccessorySets:5,
        anchors:[{dayId:'mon',exerciseId:'barbell_bench',sets:3},{dayId:'tue',exerciseId:'back_squat',sets:3},
            {dayId:'thu',exerciseId:'incline_db_press',sets:3,role:'secondary_strength'},
            {dayId:'sat',exerciseId:'back_squat',sets:3}]}]});

const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const check=(v,m)=>{if(!v)throw Error(m);};
const assert={equal:(a,b,m)=>check(a===b,m??JSON.stringify({a,b})),deepEqual:(a,b)=>check(same(a,b),'exact replay mismatch')};
function checkPhaseCapacity(day,week,session){
    const n=day.querySelector('[data-phase-capacity]'),a=week.audit.days.find(x=>x.dayId===session.dayId),
        l=week.constructionLimits.days.find(x=>x.dayId===session.dayId);
    check(n&&a&&l&&n.dataset.phaseCapacity===session.dayId&&Number(n.dataset.auditedSeconds)===a.seconds&&
        Number(n.dataset.maximumSeconds)===l.maximumSeconds&&Number(n.dataset.visits)===a.visits&&
        Number(n.dataset.maxVisits)===l.maxVisits&&Number(n.dataset.barbellVisits)===a.barbellVisits&&
        Number(n.dataset.maxBarbellVisits)===l.maxBarbellVisits&&a.seconds<=l.maximumSeconds&&
        a.visits<=l.maxVisits&&a.barbellVisits<=l.maxBarbellVisits&&
        n.textContent.includes('Estimated '+Math.ceil(a.seconds/60)+' of '+Math.floor(l.maximumSeconds/60)+' minutes'),
        'exact disclosed phase capacity '+week.id+' '+session.dayId);
}
function checkPhaseBounds(n,ledger){
    check(ledger&&Number(n.dataset.phaseDoseMin)===ledger.min&&Number(n.dataset.phaseDoseMax)===ledger.max&&
        ledger.actual>=ledger.min&&ledger.actual<=ledger.max&&
        n.textContent.includes('Reviewed phase range: '+ledger.min/1000+'–'+ledger.max/1000+' sets'),
        'exact visible phase muscle bounds '+ledger?.id);
}
export async function runNativePhaseBrowserPilot(){
    const owner=createAppStorageOwnership(navigator.locks);await owner.acquire();
    const open=()=>openBrowserWorkspaceStore({indexedDB,ownership:owner});
    let store,host,root,w,ordinal=0,lastCompletion=0,serial=0,postPeakReview=null,postPeakFixture=null,crossPeakSource=null,chainResult;
    const persist=async(before,next)=>check(await store.compareAndSwap({revision:before.revision,fingerprint:await fingerprint(before)},next),'phase workspace CAS');
    const wait=async(fn,m)=>{const end=performance.now()+60000;while(performance.now()<end){const r=fn();if(r)return r;await new Promise(r=>setTimeout(r,25));}throw Error(m+' '+host?.querySelector('main')?.innerText.slice(0,3000));};
    const click=async title=>(await wait(()=>[...host.querySelectorAll('button')].find(b=>b.textContent===title&&!b.disabled),title)).click();
    const settled=()=>host.querySelector('main')?.getAttribute('aria-busy')==='false';
    const choose=(el,value)=>{Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(el,value);el.dispatchEvent(new Event('change',{bubbles:true}));};
    const unmount=()=>{root?.unmount();host?.remove();root=null;host=null;};
    async function finishNext(){
        const plan=w.plans[0],entry=plan.calendar.entries.find(e=>e.status==='planned'),
            week=plan.weeks.find(x=>x.id===entry.weekId),session=week.sessions.find(s=>s.dayId===entry.dayId),
            today=new Date(Date.UTC(2027,0,1+7*(entry.absoluteWeek-1)+week.sessions.indexOf(session))).toISOString().slice(0,10);
        const req={expectedWorkspaceRevision:w.revision,expectedPlanRevision:plan.revision,planId:plan.id,sessionId:entry.id,
            workoutId:'native-phase-'+(++ordinal),today,issuedAt:Date.parse(today+'T15:00Z'),
            equipment:session.exercises.map(e=>({slotId:e.slotId,gymId:'native-phase-gym',equipmentInstanceId:e.exerciseId,attachmentId:'none',
                inventory:{kind:'grid',unit:'lb',minimum:5,maximum:300,increment:5},
                ...(!(w.coachingReceipts??[]).some(r=>r.identity.slotId===e.slotId&&r.identity.exerciseId===e.exerciseId)?{calibrationLoad:100}:{})}))};
        let issued=startScheduledWorkout(w,req);
        if(['POST_PEAK_STRENGTH_RESTORATION_APPROVAL_REQUIRED','POST_PEAK_ACCESSORY_RESTORATION_APPROVAL_REQUIRED'].includes(issued.reason)){
            check(week.phase==='hypertrophy_accumulation'&&week.weekInBlock===1&&!postPeakReview,'expected same-plan post-peak boundary');
            const before=w,blocked=issued,controller=createBrowserTrainingController(store),preview=await controller.reviewStart(req);
            check(preview.status==='workout_start_review'&&preview.mayAutoApply===false&&preview.waveRestorationReviews?.length>0,'actual exact post-peak start preview '+JSON.stringify(preview).slice(0,2000));
            check(same(before,await store.read()),'post-peak review read-only');
            const reviews=preview.waveRestorationReviews;
            check(reviews.some(r=>r.slotId===blocked.detail.slotId&&r.productive.receiptId===blocked.detail.productiveReceiptId&&r.recovery.receiptId===blocked.detail.recoveryReceiptId),'exact blocked source pair');
            for(const r of reviews){
                const a=before.coachingReceipts.find(x=>x.receiptId===r.productive.receiptId),b=before.coachingReceipts.find(x=>x.receiptId===r.recovery.receiptId);
                check(a?.planId===plan.id&&b?.planId===plan.id&&same(a.identity,r.identity)&&same(b.identity,r.identity)&&a.completedAt<b.completedAt&&
                    r.targets.length===session.exercises.find(e=>e.slotId===r.slotId).sets,'exact same-plan post-peak source and dose');
            }
            const wrong=structuredClone(preview.request),binding=wrong.equipment.find(e=>e.slotId===blocked.detail.slotId);
            binding.restoration.productiveReceiptId=binding.restoration.recoveryReceiptId;
            check(startScheduledWorkout(before,wrong).reason===blocked.reason&&same(before,await store.read()),'wrong restoration consent refused');
            issued=startScheduledWorkout(before,preview.request);
            check(issued.status==='training_ready'&&same(issued.workspace.activeWorkout.issuance,preview.issuance),'exact reviewed post-peak issuance');
            postPeakFixture={workspace:structuredClone(before),request:structuredClone(req),expected:structuredClone(reviews),
                expectedWorking:preview.rows.filter(r=>r.kind==='working').map(r=>({identity:r.identity,target:r.target})),postPeak:true};
            check(reviews.some(r=>r.reason==='RESTORE_PRE_PEAK_STRENGTH_CAPACITY')&&reviews.some(r=>r.reason==='RESTORE_PRE_PEAK_ACCESSORY_BASELINE'),'strength and accessory return reviewed');
            postPeakReview={slots:reviews.length,exactSources:true,wrongRefused:true,missingRefused:true,readOnlyPreview:true,exactIssuance:true};
        }
        assert.equal(issued.status,'training_ready',JSON.stringify({reason:issued.reason,detail:issued.detail}));await persist(w,issued.workspace);w=issued.workspace;
        assert.equal(w.activeWorkout.rows.filter(r=>r.kind==='working').length,session.exercises.reduce((n,e)=>n+e.sets,0));
        const apply=async(type,extra={})=>{const a=w.activeWorkout,r=applyScheduledWorkoutEvent(w,{expectedWorkspaceRevision:w.revision,today,
            event:{id:'phase-e'+a.revision,type,workoutId:a.workoutId,expectedRevision:a.revision,at:a.lastEventAt+1000,...extra}});
            assert.equal(r.status,'training_ready',JSON.stringify({reason:r.reason,detail:r.detail}));await persist(w,r.workspace);w=r.workspace;};
        for(const row of w.activeWorkout.rows)await apply('complete',{rowId:row.id,actual:{load:row.target.load,reps:row.target.reps,rir:row.target.rir,unit:row.target.unit}});
        while(w.activeWorkout.rows.some(r=>r.status==='pending')){const row=w.activeWorkout.rows.find(r=>r.status==='pending');
            await apply('complete',{rowId:row.id,actual:{load:row.target.load,reps:row.target.reps,rir:row.target.rir,unit:row.target.unit}});}
        await apply('finish');const snap=w.finishedWorkouts.at(-1);lastCompletion=snap.finishedAt;
        assert.deepEqual(restoreWorkout(snap).state,snap);
    }

    try{
        store=await open();check(await store.initializeEmpty({accepted:true}),'empty isolated phase workspace');
        const initial=await store.read(),raw=input(),prefs={...preferences,experience:raw.athlete.experience,volumeApproach:raw.athlete.volumeApproach};
        const creation=await reviewPlanOperation(initial,{operation:'create_continuous',expectedWorkspaceRevision:initial.revision,
            targetPolicyVersion:'rewrite-v1',newPlanId:'p1',preferences:prefs,configuration:continuousPreset('auto_coach').configuration,
            construction:{kind:'automatic',preferences:prefs,input:raw},calendar:{mode:'flexible'},recordConstructionRecipe:true});
        check(creation.status==='operation_review',JSON.stringify(creation).slice(0,3000));
        const made=await applyPlanOperation(initial,creation,{accepted:true,fingerprint:creation.approvalFingerprint});
        check(made.status==='operation_applied_for_persistence','actual plan creation');
        await persist(initial,made.workspace);w=made.workspace;
        for(let i=0;i<20;i++)await finishNext();
        const before=await store.read(),source=before.plans[0],evidence=source.weeks.slice(-2).map(x=>x.id),asOf=lastCompletion+1000;
        check(same(source.weeks.map(x=>x.audit.workingSets),[145,150,160,160]),'exact advanced productive dose');
        const inputs=await deriveBrowserRenewalInputs(source,EXERCISES,'independent-phase');
        check(inputs.status==='renewal_inputs_ready','exact canonical renewal input');
        const expected=await reviewContinuousRenewal(before,{planId:source.id,expectedWorkspaceRevision:before.revision,expectedPlanRevision:source.revision,
            targetPolicyVersion:source.policyVersion,asOf,templates:inputs.templates,recoveryConstraints:inputs.recoveryConstraints,restorationConstraints:inputs.restorationConstraints});
        check(expected.status==='renewal_review_ready'&&expected.action==='review_next_phase','independent phase review '+JSON.stringify(expected).slice(0,3000));
        const round=expected.review.proposal.plan.weeks.slice(4);
        check(same(round.map(x=>x.audit.workingSets),[127,139,145]),'exact three-week strength dose');
        const ui=createTrainingScreenSession(createBrowserTrainingController(store),{today:()=>new Date(asOf).toISOString().slice(0,10),
            clock:()=>({wallMs:asOf,elapsedMs:0,timebaseId:'mounted-phase'}),newId:()=> 'mounted-phase-'+(++serial)});
        host=document.createElement('div');(document.querySelector('[data-standalone-pilot-root]')??document.body).append(host);root=createRoot(host);
        root.render(createElement(RewriteTrainingScreen,{session:ui}));
        await navigateTrainingPage(host,'Program');await click('Open coaching workspace');
        await wait(()=>settled()&&host.querySelector('main[data-rewrite-page="Coach"]'),'actual phase Coach');
        let disclosures=0;
        const review=async()=>{
            await click('Review next training block');
            const panel=await wait(()=>settled()&&host.querySelector('[data-native-phase-review="strength_accumulation"]'),'native phase review');
            check(panel.querySelector('[data-phase-productive-baseline]')?.dataset.phaseProductiveBaseline===source.weeks.at(-1).id&&
                same([...panel.querySelectorAll('[data-phase-evidence-week]')].map(n=>n.dataset.phaseEvidenceWeek),evidence),'exact phase baseline and evidence');
            const weeks=[...panel.querySelectorAll('[data-native-phase-week]')];
            check(weeks.length===3&&same(weeks.map(n=>Number(n.dataset.phaseWorkingSets)),[127,139,145]),'exact weekly dose disclosure');
            disclosures=0;
            for(const [i,el] of weeks.entries()){
                const expectedWeek=round[i],dose=[...el.querySelectorAll('[data-phase-direct-dose]')];
                check(dose.length===expectedWeek.audit.ledgers.filter(t=>t.id.startsWith('direct.')).length&&dose.every(n=>{
                    const id=n.dataset.phaseDirectDose;
                    checkPhaseBounds(n,expectedWeek.audit.ledgers.find(t=>t.id===id));
                    return Number(n.dataset.phaseProposedDose)===expectedWeek.audit.ledgers.find(t=>t.id===id)?.actual&&
                        Number(n.dataset.phaseBaselineDose)===(source.weeks.at(-1).audit.ledgers.find(t=>t.id===id)?.actual??0);
                }),'exact direct dose week '+i);
                const days=[...el.querySelectorAll('[data-phase-day]')];
                check(days.length===5,'exact five-day destination');
                for(const [j,day] of days.entries()){
                    const s=expectedWeek.sessions[j],rows=[...day.querySelectorAll('[data-phase-exercise]')];
                    checkPhaseCapacity(day,expectedWeek,s);
                    check(day.dataset.phaseDay===s.dayId&&rows.length===s.exercises.length&&rows.every((n,k)=>{
                        const e=s.exercises[k];return n.dataset.phaseExercise===e.slotId&&n.dataset.phaseExerciseId===e.exerciseId&&
                            Number(n.dataset.phaseExerciseSets)===e.sets&&Number(n.dataset.phaseExerciseRir)===e.prescription.rir&&
                            Number(n.dataset.phaseExerciseRest)===e.prescription.restSeconds&&n.dataset.phaseExerciseReps===e.prescription.reps.join(':')&&n.dataset.phaseExerciseRole===e.prescription.role;
                    }),'exact exercise disclosure week '+i+' day '+j);disclosures+=rows.length;
                }
            }
            check(same(before,await store.read()),'phase review immutable');
        };
        await review();await click('Cancel review');await wait(()=>!host.querySelector('[data-settings-review]'),'phase review cancelled');
        check(same(before,await store.read()),'phase cancellation immutable');await review();await click('Apply reviewed plan');
        await wait(()=>settled()&&!host.querySelector('[data-settings-review]')&&[...host.querySelectorAll('button')].some(b=>b.textContent==='Undo last settings change'),'phase approved');
        const approved=await store.read(),plan=approved.plans[0],actual=plan.weeks.slice(4);
        check(actual[0].coachPhaseDecision.nativeReplay&&same(plan.weeks.slice(0,4),source.weeks)&&
            same(plan.constructionRecipe,source.constructionRecipe)&&same(plan.calendar.entries.slice(0,20),source.calendar.entries)&&
            same(approved.finishedWorkouts,before.finishedWorkouts)&&same(approved.coachingReceipts,before.coachingReceipts)&&
            actual.every((x,i)=>same(x.sessions,round[i].sessions)&&same(x.audit,round[i].audit)),'exact durable reviewed strength block');
        await navigateTrainingPage(host,'Program');
        const selector=await wait(()=>host.querySelector('[data-reconstruction-start-week]:not(:disabled)'),'phase scope');
        check(same([...selector.options].map(n=>n.value),['',...actual.map(x=>x.id)]),'exact eligible phase weeks');
        const operations=[];
        for(const [i,operation] of ['Optimize','Refresh'].entries()){
            choose(selector,actual[i].id);
            await wait(()=>host.querySelector('[data-reconstruction-selected-count]')?.textContent===String(3-i),'phase suffix selected');
            const r=await ui.reviewReconstruction({workspaceRevision:approved.revision,operation:operation.toLowerCase(),fromWeekId:actual[i].id});
            check(r.status==='operation_unchanged'&&r.evidence.phaseDecisionReplayed&&same(r.evidence.weekIds,actual.slice(i).map(x=>x.id))&&
                same(r.evidence.workingSets,[127,139,145]),'independent phase reconstruction '+JSON.stringify(r));
            await click(operation);await wait(()=>settled()&&[...host.querySelectorAll('[role="status"]')].some(n=>n.textContent.includes(operation+': already up to date. Reconstructed the reviewed')&&n.textContent.includes('127 / 139 / 145 weekly working sets')),'actual mounted phase '+operation);
            check(same(approved,await store.read())&&!host.querySelector('[data-settings-review]'),'phase reconstruction immutable');operations.push(operation);
        }
        unmount();store.close();store=await open();check(same(approved,await store.read()),'cold approved phase replay');
        w=await store.read();await finishNext();check(w.finishedWorkouts.length===21&&same(w.finishedWorkouts.slice(0,20),before.finishedWorkouts)&&same(w.coachingReceipts.slice(0,before.coachingReceipts.length),before.coachingReceipts),'actual destination and immutable prefix');
        store.close();store=await open();check(same(w,await store.read()),'cold completed phase replay');
        const accepted={actual:true,actualPredecessors:20,actualDestinationWorkouts:1,productiveSets:[145,150,160,160],destinationSets:[127,139,145],exactDirectDoseDisclosure:true,exactPhaseBounds:true,exactPhaseCapacity:true,exactStrengthRoleDisclosure:true,exerciseDisclosures:disclosures,bothEvidenceWeeks:true,actualCoachReview:true,cancel:true,commit:true,operations,exactSuffix:true,exactRecipe:true,historyUnchanged:true,coldReplay:true};
        console.log('M3E_NATIVE_PHASE_RECONSTRUCTION_BASE',JSON.stringify(accepted));
        // Extend the same durable lineage, not a synthetic peak template or receipt-only fixture.
        const transitions=[];
        for(const [nextPhase,expectedWeeks,predecessorCount] of [['peak',2,35],['hypertrophy_accumulation',4,45]]){
            while(w.plans[0].calendar.entries.some(e=>e.status==='planned'))await finishNext();
            const prior=await store.read(),p=prior.plans[0],at=lastCompletion+1000;
            check(prior.finishedWorkouts.length===predecessorCount&&p.weeks.every(x=>x.status==='completed'),'complete actual predecessor block '+nextPhase);
            if(nextPhase==='hypertrophy_accumulation')crossPeakSource=structuredClone(prior);
            const canonical=await deriveBrowserRenewalInputs(p,EXERCISES,'independent-phase-'+nextPhase);
            check(canonical.status==='renewal_inputs_ready','canonical continuation inputs '+nextPhase);
            const proposal=await reviewContinuousRenewal(prior,{planId:p.id,expectedWorkspaceRevision:prior.revision,expectedPlanRevision:p.revision,
                targetPolicyVersion:p.policyVersion,asOf:at,templates:canonical.templates,recoveryConstraints:canonical.recoveryConstraints,restorationConstraints:canonical.restorationConstraints});
            check(proposal.status==='renewal_review_ready'&&proposal.action==='review_next_phase','actual continuation decision '+nextPhase+' '+JSON.stringify(proposal).slice(0,2500));
            const proposed=proposal.review.proposal.plan.weeks.slice(p.weeks.length),decision=proposed[0]?.coachPhaseDecision,
                selection=proposal.review.proposal.transition.phaseSelection,baseline=p.weeks.find(x=>x.id===selection?.productiveDoseBaselineWeekId);
            check(proposed.length===expectedWeeks&&proposed.every(x=>x.phase===nextPhase)&&decision?.nativeReplay&&baseline,'canonical replayable '+nextPhase);
            const doses=proposed.map(x=>x.audit.workingSets);
            const screen=createTrainingScreenSession(createBrowserTrainingController(store),{today:()=>new Date(at).toISOString().slice(0,10),
                clock:()=>({wallMs:at,elapsedMs:0,timebaseId:'mounted-'+nextPhase}),newId:()=> 'mounted-phase-'+(++serial)});
            host=document.createElement('div');(document.querySelector('[data-standalone-pilot-root]')??document.body).append(host);root=createRoot(host);
            root.render(createElement(RewriteTrainingScreen,{session:screen}));
            await navigateTrainingPage(host,'Program');await click('Open coaching workspace');
            await wait(()=>settled()&&host.querySelector('main[data-rewrite-page="Coach"]'),'actual Coach '+nextPhase);
            let count=0;
            const inspect=async()=>{
                await click('Review next training block');
                const panel=await wait(()=>settled()&&host.querySelector('[data-native-phase-review="'+nextPhase+'"]'),'actual phase review '+nextPhase);
                check(panel.querySelector('[data-phase-productive-baseline]')?.dataset.phaseProductiveBaseline===baseline.id&&
                    same([...panel.querySelectorAll('[data-phase-evidence-week]')].map(n=>n.dataset.phaseEvidenceWeek),decision.evidenceWeekIds),'exact productive and evidence weeks '+nextPhase);
                const weeks=[...panel.querySelectorAll('[data-native-phase-week]')];
                check(same(weeks.map(n=>Number(n.dataset.phaseWorkingSets)),doses),'exact weekly volume '+nextPhase);
                count=0;
                for(const [i,el] of weeks.entries()){
                    const ew=proposed[i],direct=ew.audit.ledgers.filter(t=>t.id.startsWith('direct.'));
                    const dl=[...el.querySelectorAll('[data-phase-direct-dose]')];
                    check(dl.length===direct.length&&dl.every((n,k)=>{checkPhaseBounds(n,direct[k]);return n.dataset.phaseDirectDose===direct[k].id&&
                        Number(n.dataset.phaseProposedDose)===direct[k].actual&&Number(n.dataset.phaseBaselineDose)===(baseline.audit.ledgers.find(t=>t.id===direct[k].id)?.actual??0);}), 'exact direct dose '+nextPhase+' week '+i);
                    const days=[...el.querySelectorAll('[data-phase-day]')];
                    check(days.length===ew.sessions.length,'exact session count '+nextPhase);
                    for(const [j,day] of days.entries()){
                        const s=ew.sessions[j],rows=[...day.querySelectorAll('[data-phase-exercise]')];
                        checkPhaseCapacity(day,ew,s);
                        check(day.dataset.phaseDay===s.dayId&&rows.length===s.exercises.length&&rows.every((n,k)=>{
                            const e=s.exercises[k];return n.dataset.phaseExercise===e.slotId&&n.dataset.phaseExerciseId===e.exerciseId&&
                                Number(n.dataset.phaseExerciseSets)===e.sets&&Number(n.dataset.phaseExerciseRir)===e.prescription.rir&&
                                Number(n.dataset.phaseExerciseRest)===e.prescription.restSeconds&&n.dataset.phaseExerciseReps===e.prescription.reps.join(':')&&n.dataset.phaseExerciseRole===e.prescription.role;
                        }),'exact exercise '+nextPhase+' week '+i+' day '+j);count+=rows.length;
                    }
                }
                check(same(prior,await store.read()),'read-only phase review '+nextPhase);
            };
            await inspect();await click('Cancel review');await wait(()=>!host.querySelector('[data-settings-review]'),'cancel '+nextPhase);
            check(same(prior,await store.read()),'immutable cancellation '+nextPhase);await inspect();await click('Apply reviewed plan');
            await wait(()=>settled()&&!host.querySelector('[data-settings-review]')&&[...host.querySelectorAll('button')].some(b=>b.textContent==='Undo last settings change'),'approved '+nextPhase);
            const committed=await store.read(),cp=committed.plans[0],destination=cp.weeks.slice(p.weeks.length);
            check(destination.length===expectedWeeks&&destination.every((x,i)=>same(x.sessions,proposed[i].sessions)&&same(x.audit,proposed[i].audit))&&
                same(cp.weeks.slice(0,p.weeks.length),p.weeks)&&same(cp.constructionRecipe,p.constructionRecipe)&&
                same(cp.calendar.entries.slice(0,p.calendar.entries.length),p.calendar.entries)&&
                same(committed.finishedWorkouts,prior.finishedWorkouts)&&same(committed.coachingReceipts,prior.coachingReceipts),'immutable exact destination '+nextPhase);
            await navigateTrainingPage(host,'Program');
            const select=await wait(()=>host.querySelector('[data-reconstruction-start-week]:not(:disabled)'),'eligible scope '+nextPhase);
            check(same([...select.options].map(n=>n.value),['',...destination.map(x=>x.id)]),'exact unissued scope '+nextPhase);
            for(const [i,operation] of ['Optimize','Refresh'].entries()){
                choose(select,destination[i].id);
                await wait(()=>host.querySelector('[data-reconstruction-selected-count]')?.textContent===String(destination.length-i),'selected suffix '+nextPhase);
                const r=await screen.reviewReconstruction({workspaceRevision:committed.revision,operation:operation.toLowerCase(),fromWeekId:destination[i].id});
                check(r.status==='operation_unchanged'&&r.evidence?.phaseDecisionReplayed&&same(r.evidence.weekIds,destination.slice(i).map(x=>x.id))&&
                    same(r.evidence.workingSets,doses),'genuine reconstructed '+nextPhase+' '+operation+' '+JSON.stringify(r).slice(0,3000));
                await click(operation);await wait(()=>settled()&&[...host.querySelectorAll('[role="status"]')].some(n=>n.textContent.includes(operation+': already up to date. Reconstructed the reviewed')&&n.textContent.includes(doses.join(' / ')+' weekly working sets')),'mounted '+nextPhase+' '+operation);
                check(same(committed,await store.read()),'immutable '+nextPhase+' '+operation);
            }
            unmount();store.close();store=await open();check(same(committed,await store.read()),'cold committed '+nextPhase);
            w=await store.read();await finishNext();
            check(w.finishedWorkouts.length===predecessorCount+1&&same(w.finishedWorkouts.slice(0,predecessorCount),prior.finishedWorkouts)&&
                same(w.coachingReceipts.slice(0,prior.coachingReceipts.length),prior.coachingReceipts),'actual destination issuance and completion '+nextPhase);
            store.close();store=await open();check(same(w,await store.read()),'cold completed '+nextPhase);
            transitions.push({nextPhase,actualPredecessors:predecessorCount,actualDestinationWorkouts:1,doses,exerciseDisclosures:count,exactPhaseBounds:true,exactPhaseCapacity:true,exactStrengthRoleDisclosure:true,
                bothEvidenceWeeks:true,actualCoachReview:true,cancel:true,commit:true,operations:['Optimize','Refresh'],exactSuffix:true,exactRecipe:true,historyUnchanged:true,coldReplay:true});
            console.log('M3E_NATIVE_PHASE_CHAIN_STEP',JSON.stringify(transitions.at(-1)));
        }
        check(postPeakReview?.exactIssuance,'post-peak restoration review required');
        chainResult={...accepted,phaseChain:transitions,actualChainWorkouts:w.finishedWorkouts.length,postPeakReview};
    }finally{unmount();store?.close();owner.release();}
    // Reuse the exact 45-workout durable source in an independent mounted
    // consent journey, rather than fabricating evidence or skipping the UI.
    check(postPeakFixture?.workspace.finishedWorkouts.length===45,'exact mounted post-peak source');
    const {runMountedWaveRestoration}=await import('./browser-wave-restoration-pilot.mjs');
    const mounted=await runMountedWaveRestoration(postPeakFixture);
    check(mounted.actual&&mounted.postPeak&&mounted.actualCompletion&&mounted.sourceWorkouts===45&&mounted.restoredSlots===postPeakReview.slots,'full mounted post-peak acceptance');
    // A different new Guided/Endless cycle must not inherit taper loads.
    // Use the identical real 45-workout source *before* its phase renewal,
    // then construct a distinct plan through the real reviewed constructor.
    check(crossPeakSource?.finishedWorkouts.length===45&&crossPeakSource.plans[0].weeks.every(w=>w.status==='completed'),'completed source cycle');
    const raw=input(),prefs={...preferences,experience:raw.athlete.experience,volumeApproach:raw.athlete.volumeApproach,name:'Next Guided cycle'};
    const creation=await reviewPlanOperation(crossPeakSource,{operation:'create_continuous',expectedWorkspaceRevision:crossPeakSource.revision,
        targetPolicyVersion:'rewrite-v1',newPlanId:'p2',preferences:prefs,configuration:continuousPreset('guided').configuration,
        construction:{kind:'automatic',preferences:prefs,input:raw},calendar:{mode:'flexible'},recordConstructionRecipe:true});
    check(creation.status==='operation_review','actual next cycle creation '+JSON.stringify(creation).slice(0,2000));
    const made=await applyPlanOperation(crossPeakSource,creation,{accepted:true,fingerprint:creation.approvalFingerprint});
    check(made.status==='operation_applied_for_persistence','actual next cycle commit');
    const cw=made.workspace,source=cw.plans.find(p=>p.id==='p1'),dest=cw.plans.find(p=>p.id==='p2'),
        entry=dest.calendar.entries.find(e=>e.status==='planned'),session=dest.weeks.find(w=>w.id===entry.weekId).sessions.find(s=>s.dayId===entry.dayId);
    check(same(source,crossPeakSource.plans[0])&&same(cw.finishedWorkouts,crossPeakSource.finishedWorkouts)&&same(cw.coachingReceipts,crossPeakSource.coachingReceipts),'new Guided cycle preserves actual source');
    const req={...structuredClone(postPeakFixture.request),expectedWorkspaceRevision:cw.revision,expectedPlanRevision:dest.revision,planId:dest.id,sessionId:entry.id,workoutId:'cross-peak-start',
        equipment:session.exercises.map(e=>{
            const old=postPeakFixture.request.equipment.find(b=>b.slotId===e.slotId&&b.equipmentInstanceId===e.exerciseId);
            check(old,'exact destination stock');return structuredClone(old);
        })};
    // The controller requires the full store interface even for a read-only
    // projection. Explicitly fail if the reference review attempts a write;
    // the subsequent mounted journey uses its actual isolated IndexedDB store.
    const controller=createBrowserTrainingController({read:async()=>structuredClone(cw),
        compareAndSwap:async()=>{throw Error('cross-cycle reference review attempted a write');}});
    check(dest.continuous.preset==='guided'&&Object.values(dest.continuous.permissions).every(v=>v===false),
        'Guided cycle preserves manual coaching authority');
    const missing=startScheduledWorkout(cw,req);
    check(missing.reason?.startsWith('POST_PEAK_')&&missing.detail.sourcePlanId===source.id,'distinct-cycle missing approval refused');
    const review=await controller.reviewStart(req);
    check(review.status==='workout_start_review'&&review.waveRestorationReviews?.length===8,'exact distinct-cycle preview '+JSON.stringify(review).slice(0,2200));
    const expected=review.waveRestorationReviews;
    for(const r of expected){
        check(r.crossPlan?.sourcePlanId===source.id&&r.crossPlan.destinationPlanId===dest.id&&r.crossPlan.sourcePlanRevision===source.revision&&
            r.crossPlan.destinationPlanRevision===dest.revision&&r.crossPlan.destinationWeekId===entry.weekId&&r.crossPlan.destinationDayId===entry.dayId,
            'exact distinct-cycle binding');
    }
    for(const field of ['sourcePlanRevision','destinationPlanRevision','destinationWeekId','destinationDayId','destinationContext','destinationScheme','inventory']){
        const bad=structuredClone(review.request),b=bad.equipment.find(b=>b.slotId===missing.detail.slotId);
        b.restoration[field]='tampered';
        check(startScheduledWorkout(cw,bad).reason===missing.reason,'wrong cross-cycle '+field+' refused');
    }
    const issued=startScheduledWorkout(cw,review.request);
    check(issued.status==='training_ready'&&same(issued.workspace.activeWorkout.issuance,review.issuance),'exact distinct-cycle reviewed issuance');
    const crossFixture={workspace:cw,request:req,expected,expectedWorking:review.rows.filter(r=>r.kind==='working').map(r=>({identity:r.identity,target:r.target})),postPeak:true,crossCycle:true};
    const cross=await runMountedWaveRestoration(crossFixture);
    check(cross.actual&&cross.crossCycle&&cross.actualCompletion&&cross.sourceWorkouts===45&&cross.restoredSlots===8,'actual Guided cross-cycle mounted return');
    return {...chainResult,mountedPostPeak:mounted,mountedCrossPeak:cross};
}
