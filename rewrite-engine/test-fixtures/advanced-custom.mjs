// Development-only, actual engine acceptance journey. No production storage.
import assert from 'node:assert/strict';
import {normalizeBuilderChoices} from '../browser-builder-choices.mjs';
import {fixtureSnapshot} from './fixture-support.mjs';
const choices={name:'',operation:'create_continuous',preset:'auto_coach',goal:'manual',experience:'advanced',volumeApproach:'high_volume',
    split:'ulppl',count:5,minutes:'',barbellCap:2,automaticPairing:'ordered_sequence',strengthStyle:'top_backoff',
    allowBodyweight:false,allowTricepsOnLower:true,allowSupersets:false,includeWarmups:true,liveAdjustmentEnabled:false,adaptiveRestEnabled:false,
    equipment:[],musclePriorities:{forearms:'specialization'},phases:[{phase:'hypertrophy_accumulation',weeks:''}],
    anchors:[{dayId:'d1',exerciseId:'barbell_bench',sets:3,role:'primary_strength'}],excludedExerciseIds:['barbell_ohp']};

export const ADVANCED_CUSTOM_SCENARIOS=Object.freeze(["ordinary","focused","composed","composed_recovery","composed_recovery_dense","composed_recovery_dense_fine"]);
export const RECOVERY_STAGES=Object.freeze(['renewal_boundary','recovery_planned','restoration_boundary','restoration_planned','evidence_boundary','evidence_planned','post_recovery_boundary']);
export const MAINTENANCE_STAGES=Object.freeze(['renewal_boundary','maintenance_planned','maintenance_completed','declined','reconsidered']);
export async function runAdvancedCustomJourney(scenario,{stopAt=null}={}){
    assert.ok(ADVANCED_CUSTOM_SCENARIOS.includes(scenario),'unknown synthetic fixture scenario');
    assert.ok(stopAt===null||(scenario.includes('recovery')?RECOVERY_STAGES:MAINTENANCE_STAGES).includes(stopAt),'unknown fixture stage');
    const fine=scenario==='composed_recovery_dense_fine',dense=scenario==='composed_recovery_dense'||fine,highVolume=scenario==='focused'||dense,recovering=scenario==='composed_recovery'||dense,composed=scenario==='composed'||recovering;
    const {createTrainingScreenSession}=await import('../browser-training-screen.mjs');
    const {createBrowserTrainingController}=await import('../browser-training-controller.mjs');
    const {fingerprint}=await import('../plan-operations.mjs');
    const {startScheduledWorkout,applyScheduledWorkoutEvent}=await import('../scheduled-workout.mjs');
    const intents=highVolume?['upper','lower','push','pull','legs']:composed?['full','full','full']:['lower','upper','full'];
    const focus={chest:'high',triceps:'specialization',biceps:'high',traps:'high',forearms:'high',front_delts:'maintenance'};
    const q={...choices,name:'Custom Coach parity fixture',operation:'create_program',split:'custom',count:intents.length,
        customDayIntents:intents,minutes:120,experience:highVolume?'advanced':composed?'intermediate':'novice',volumeApproach:highVolume?'high_volume':'balanced',
        ...(composed?{maximumAccessorySets:dense?5:3,weeklyVolumeRamp:'flat',directSessionCaps:dense?{chest:6,biceps:5}:{chest:4,biceps:4}}:{}),
        automaticPairing:'none',equipment:['barbell','bench','rack','dumbbell','machine','cable','smith','inclinebench','leg_press','bands'],
        musclePriorities:highVolume?focus:{},anchors:[],excludedExerciseIds:highVolume?['conventional_deadlift','barbell_ohp']:[],
        includeWarmups:false,phases:[{phase:'hypertrophy_accumulation',weeks:4}],
        scheduleMode:'strict',scheduleAnchor:'2027-03-01',scheduleOffsets:highVolume?{d1:0,d2:1,d3:3,d4:4,d5:5}:{d1:0,d2:2,d3:4}};
    const normal=normalizeBuilderChoices(q);assert.equal(normal.status,'builder_ready',JSON.stringify(normal));
    // The bounded recovery refusal below (80 productive sets, a 68-set two-set
    // roster against a 60-set recovery ceiling) is a property of the
    // unbudgeted roster. Pin that scenario to it; the budgeted Builder roster
    // fits a recovery week, which the other scenarios cover.
    if(recovering&&!dense)delete normal.input.visitBalance;
    let w={revision:0,plans:[],history:[{id:'old-reference'}]},day='2027-03-01',serial=0,ordinal=0;
    const store={read:async()=>structuredClone(w),compareAndSwap:async(expected,next)=>{
        if(expected.revision!==w.revision||expected.fingerprint!==await fingerprint(w))return false;
        w=structuredClone(next);return true;}};
    const reopen=()=>createTrainingScreenSession(createBrowserTrainingController(store),{today:()=>day,
        clock:()=>({timebaseId:'custom-coach',wallMs:Date.parse(day+'T15:00Z'),elapsedMs:0}),newId:()=> 'custom-coach-'+(++serial)});
    const capture=stage=>stopAt===stage?fixtureSnapshot({workspace:w,today:day,scenario,stage,serial,gymId:'g',variantPrefix:'stock:',equipment:q.equipment,
        inventory:{kind:'grid',unit:'lb',minimum:5,maximum:300,increment:fine?0.1:recovering?1:5}}):null;
    let screen=reopen();await screen.read();
    const created=await screen.reviewCreatePlan({...normal,workspaceRevision:w.revision});assert.equal(created.status,'operation_review',JSON.stringify(created).slice(0,3000));
    assert.equal((await screen.acceptPlanSettings({accepted:true,fingerprint:created.approvalFingerprint})).status,'transaction_committed');
    const authored=intents.map((intent,i)=>['d'+(i+1),intent]);
    const fixed=structuredClone(w);
    const convert=()=>screen.reviewPlanSettings({workspaceRevision:w.revision,kind:'coaching',preset:'auto_coach',permissions:{phase:recovering,...(composed?{exercises:false,split:false,frequency:false}:{})}});
    const changed=await convert();assert.equal(changed.status,'operation_review',JSON.stringify(changed).slice(0,4000));
    const emptyHistory=await screen.readCoachingDecisionHistory({workspaceRevision:w.revision});
    assert.equal(emptyHistory.status,'coaching_decision_history_ready',JSON.stringify(emptyHistory));
    assert.equal(emptyHistory.total,0);
    assert.deepEqual(w,fixed);
    assert.deepEqual(changed.proposal.plan.weeks,fixed.plans[0].weeks);assert.deepEqual(changed.proposal.plan.preferences,fixed.plans[0].preferences);
    assert.equal((await screen.acceptPlanSettings({accepted:true,fingerprint:changed.approvalFingerprint})).status,'transaction_committed');
    const firstHistory=await screen.readCoachingDecisionHistory({workspaceRevision:w.revision});
    assert.equal(firstHistory.total,1);assert.equal(firstHistory.entries[0].outcome,'approved');
    assert.equal(firstHistory.entries[0].mayUndo,true);assert.equal(firstHistory.entries[0].sourcePlanRevision,fixed.plans[0].revision);
    assert.equal(firstHistory.entries[0].resultPlanRevision,w.plans[0].revision);
    assert.equal(firstHistory.entries[0].recordedAt,Date.parse(day+'T15:00Z'));
    w=JSON.parse(JSON.stringify(w));screen=reopen();await screen.read();
    const undoArgs={workspaceRevision:w.revision,operationId:firstHistory.entries[0].operationId,accepted:true};
    assert.equal((await screen.undoCoachingDecision({...undoArgs,accepted:false})).reason,'EXACT_COACHING_DECISION_UNDO_REQUIRED');
    assert.equal((await screen.undoCoachingDecision({...undoArgs,operationId:'not-a-coach-decision'})).reason,'EXACT_COACHING_DECISION_UNDO_REQUIRED');
    assert.equal((await screen.undoCoachingDecision(undoArgs)).status,'transaction_undone');
    const reversedHistory=await screen.readCoachingDecisionHistory({workspaceRevision:w.revision});
    assert.equal(reversedHistory.total,1);assert.equal(reversedHistory.entries[0].outcome,'undone');
    assert.equal(reversedHistory.entries[0].undo.resultPlanRevision,w.plans[0].revision);
    assert.equal(reversedHistory.entries[0].mayUndo,false);
    const second=await convert();assert.equal(second.status,'operation_review');
    assert.equal((await screen.acceptPlanSettings({accepted:true,fingerprint:second.approvalFingerprint})).status,'transaction_committed');
    const omittedCalibrations=new Set();
    const performNext=({hardMisses=false}={})=>{
        const p=w.plans[0],entry=p.calendar.entries.find(x=>x.status==='planned'),week=p.weeks.find(x=>x.id===entry.weekId),session=week.sessions.find(s=>s.dayId===entry.dayId);
        assert.equal(typeof entry.date,'string','strict calendar must supply the actual date');
        day=entry.date;
        const equipment=session.exercises.map(e=>({slotId:e.slotId,gymId:'g',equipmentInstanceId:'stock:'+e.exerciseId,attachmentId:'none',
            inventory:{kind:'grid',unit:'lb',minimum:5,maximum:300,increment:fine?0.1:recovering?1:5},
            ...(!(w.coachingReceipts??[]).some(r=>r.identity.slotId===e.slotId&&r.identity.exerciseId===e.exerciseId)?{calibrationLoad:50}:{})}));
        const req={expectedWorkspaceRevision:w.revision,expectedPlanRevision:p.revision,planId:p.id,sessionId:entry.id,workoutId:'custom-coach-workout-'+(++ordinal),
            today:day,issuedAt:Date.parse(day+'T15:00Z'),equipment};
        let started=startScheduledWorkout(w,req);
        if(week.coachRecoveryDecision?.action==='review_productive_restoration'){
            const unchanged=structuredClone(w),reviewed=new Set();
            // Explicitly accept each exact productive/recovery receipt pair.
            // A first refusal is not a completed issuance or a silent bypass.
            while(['EXACT_PRODUCTIVE_RESTORATION_START_REVIEW_REQUIRED','EXACT_OMITTED_PRODUCTIVE_START_REVIEW_REQUIRED'].includes(started.reason)){
                const {slotId,restoration,reviewed:loadReview}=started.detail;
                assert.ok(!reviewed.has(slotId)&&restoration.approved===true);
                assert.equal(loadReview.status,'progression_review');
                assert.deepEqual(w,unchanged);
                const binding=req.equipment.find(e=>e.slotId===slotId);
                assert.ok(binding&&!binding.restoration);
                if(restoration.omittedRecoveryCalibration){
                    const q=restoration.omittedRecoveryCalibration;
                    assert.equal(loadReview.reason,'REVIEWED_OMITTED_PRODUCTIVE_CALIBRATION');
                    assert.equal(restoration.recoveryReceiptId,undefined);
                    assert.equal(q.policyVersion,'omitted-productive-calibration-v1');
                    assert.deepEqual(q.targets,loadReview.targets);
                    assert.ok(q.targets.every((t,i)=>Math.round(t.load*100)>=q.limits[i].minimum&&Math.round(t.load*100)<=q.limits[i].ceiling));
                    const forged=structuredClone(req);forged.equipment.find(e=>e.slotId===slotId).restoration=structuredClone(restoration);
                    forged.equipment.find(e=>e.slotId===slotId).restoration.omittedRecoveryCalibration.omittedWorkoutId='forged';
                    assert.equal(startScheduledWorkout(w,forged).reason,'OMITTED_PRODUCTIVE_CALIBRATION_APPROVAL_MISMATCH');
                    assert.deepEqual(w,unchanged);
                    omittedCalibrations.add(slotId);
                }
                if(restoration.reentryCalibration){
                    const q=restoration.reentryCalibration;
                    assert.equal(loadReview.reason,'REVIEWED_PRODUCTIVE_REENTRY_CALIBRATION');
                    assert.equal(q.policyVersion,'productive-reentry-calibration-v1');
                    assert.deepEqual(q.targets,loadReview.targets);
                    assert.ok(q.targets.every((t,i)=>Math.round(t.load*100)>=q.limits[i].minimum&&Math.round(t.load*100)<=q.limits[i].ceiling));
                    const forged=structuredClone(req);forged.equipment.find(e=>e.slotId===slotId).restoration=structuredClone(restoration);
                    forged.equipment.find(e=>e.slotId===slotId).restoration.reentryCalibration.targets[0].load+=1;
                    assert.equal(startScheduledWorkout(w,forged).reason,'PRODUCTIVE_REENTRY_CALIBRATION_APPROVAL_MISMATCH');
                    assert.deepEqual(w,unchanged);
                    console.log('M3E_PRODUCTIVE_REENTRY_CALIBRATION_REVIEW',JSON.stringify({slotId,normalBoundary:q.normalBoundary,targets:q.targets,
                        exactConsent:true,forgedRefused:true,noWrite:true,repFlex:!!q.context.repFlex,inRange:q.targets.every(t=>t.reps>=q.context.reps[0]&&t.reps<=q.context.reps[1]),stockIncrement:fine?0.1:1}));
                }
                if(!restoration.reentryCalibration&&!restoration.omittedRecoveryCalibration&&week.coachRecoveryDecision.nativeReplay){
                    const forged=structuredClone(req),bad=forged.equipment.find(e=>e.slotId===slotId);
                    bad.restoration={...structuredClone(restoration),productiveReceiptId:'forged-productive-receipt'};
                    assert.equal(startScheduledWorkout(w,forged).reason,'EXACT_NATIVE_PRODUCTIVE_RESTORATION_APPROVAL_MISMATCH');
                    assert.deepEqual(w,unchanged);
                }
                binding.restoration=structuredClone(restoration);
                reviewed.add(slotId);
                started=startScheduledWorkout(w,req);
            }
            if(dense&&!fine&&started.reason==='LOAD_REVIEW_REQUIRED'&&started.detail?.reviewed?.reason==='BOUNDARY_LOAD_REQUIRES_CALIBRATION'){
                const {minimum,ceiling,stockBelow,stockAbove}=started.detail.reviewed.detail.sharedLimits;
                assert.ok(minimum<=ceiling&&stockBelow<minimum&&stockAbove>ceiling);
                assert.deepEqual(w,unchanged);
                return {stockRefusal:true,minimum,ceiling,stockBelow,stockAbove,slotId:started.detail.slotId};
            }
            assert.equal(started.status,'training_ready',JSON.stringify({week:week.absoluteWeek,day,reviewedSlots:[...reviewed],result:started}).slice(0,6000));
            assert.ok(reviewed.size>0,'restored session must receive actual exact receipt review');
            assert.equal(req.equipment.filter(b=>b.restoration).length,reviewed.size,'every requested exact receipt review is supplied');
            for(const b of req.equipment.filter(b=>b.restoration?.omittedRecoveryCalibration)){
                const issued=started.workspace.activeWorkout.issuance.exercises.find(e=>e.identity.slotId===b.slotId);
                assert.deepEqual(issued.omittedProductiveCalibration,b.restoration.omittedRecoveryCalibration);
            }
            for(const b of req.equipment.filter(b=>b.restoration?.reentryCalibration)){
                const issued=started.workspace.activeWorkout.issuance.exercises.find(e=>e.identity.slotId===b.slotId);
                assert.deepEqual(issued.productiveReentryCalibration,b.restoration.reentryCalibration);
            }
            assert.deepEqual(w,unchanged);
        }
        assert.equal(started.status,'training_ready',JSON.stringify({week:week.absoluteWeek,day,result:started}).slice(0,3500));w=started.workspace;
        const event=(type,extra={})=>{const live=w.activeWorkout,r=applyScheduledWorkoutEvent(w,{expectedWorkspaceRevision:w.revision,today:day,
            event:{id:'e'+live.revision,type,workoutId:live.workoutId,expectedRevision:live.revision,at:live.lastEventAt+1000,...extra}});
            assert.equal(r.status,'training_ready',JSON.stringify(r).slice(0,3000));w=r.workspace;};
        // The next pending row each time: a Builder amplifier's extension rows
        // (Haiden's Dec 29 pick) follow their working set, done in full.
        while(w.activeWorkout.rows.some(r=>r.status==='pending')){
            const row=w.activeWorkout.rows.find(r=>r.status==='pending'),ext=row.kind==='extension';
            const reps=ext?row.issuedTarget?.repRange?.[0]??row.target.reps:hardMisses?1:row.target.reps;
            event('complete',{rowId:row.id,actual:{load:row.target.load,reps,rir:ext?0:hardMisses?0:row.target.rir,unit:row.target.unit}});
        }
        event('finish');
    };
    while(w.plans[0].weeks.some(x=>x.status!=='completed')){
        const nextWeek=w.plans[0].weeks.find(x=>x.status!=='completed');
        performNext({hardMisses:recovering&&nextWeek.absoluteWeek>=3});
    }
    assert.equal(ordinal,4*intents.length);
    day='2027-03-29';w=JSON.parse(JSON.stringify(w));screen=reopen();await screen.read();
    const before=structuredClone(w);let renewal=await screen.reviewNextBlock({workspaceRevision:w.revision});
    if(stopAt==='renewal_boundary')return capture('renewal_boundary');
    let approvedOmissions=null;
    const productive=before.plans[0].weeks.at(-1).audit.workingSets;let previewSets=null;
    if(recovering&&!dense){
        assert.equal(renewal.status,'renewal_waiting',JSON.stringify(renewal).slice(0,3000));
        assert.equal(renewal.detail?.action,'review_recovery_week');
        assert.equal(renewal.detail?.review?.detail?.detail?.reason,'ADAPTATION_OUTSIDE_BOUNDED_DOSE');
        // The two-set roster can't fit the recovery week's bound (at most
        // about 60% of the productive week), so the review refuses.
        const bound=renewal.detail.review.detail.detail.detail;
        assert.equal(bound.original,productive);assert.ok(bound.proposedSets>Math.floor(productive*.6),JSON.stringify(bound));
        assert.deepEqual(w,before);
        console.log('M3E_ADVANCED_CONSTRAINED_RECOVERY_REFUSAL',JSON.stringify({actualWorkouts:ordinal,productive,minimumTwoSetRoster:68,maximumRecovery:60,actualHardMissEvidence:true,noWrite:true,noSingleSetAccessories:true}));
        const {deriveBrowserRenewalInputs}=await import('../browser-renewal-inputs.mjs');
        const {deriveRecoveryConstruction}=await import('../recovery-construction.mjs');
        const {EXERCISES}=await import('../../modules/next-engine/exercise-db.js');
        const inputs=await deriveBrowserRenewalInputs(w.plans[0],EXERCISES,'temporary-omission-preview');
        assert.equal(inputs.status,'renewal_inputs_ready',JSON.stringify(inputs).slice(0,2000));
        const reviewRequest={workspace:w,plan:w.plans[0],asOf:Date.parse(day+'T15:00Z'),
            constraints:inputs.recoveryConstraints,previewTemporaryAccessoryOmission:true};
        const preview=deriveRecoveryConstruction(reviewRequest);previewSets=preview.proposedSets;
        assert.equal(preview.status,'temporary_recovery_omission_review',JSON.stringify(preview).slice(0,6000));
        assert.equal(preview.originalSets,productive);assert.ok(preview.proposedSets>=Math.ceil(productive*.4)&&preview.proposedSets<=Math.floor(productive*.75),JSON.stringify(preview.proposedSets));
        assert.equal(preview.candidate.audit.status,'pass');
        assert.equal(preview.mayAccept,false);assert.equal(preview.mayAutoApply,false);
        const baseline=before.plans[0].weeks.at(-1);
        assert.deepEqual(preview.restorationBaseline,baseline.sessions.map(d=>({dayId:d.dayId,intent:d.intent??null,
            visits:d.exercises.map(e=>({slotId:e.slotId,exerciseId:e.exerciseId,sets:e.sets}))})));
        const omitted=new Set(preview.omissions.map(x=>x.slotId));
        assert.ok(omitted.size>0&&omitted.size===preview.omissions.length);
        for(const omission of preview.omissions){
            const e=baseline.sessions.flatMap(d=>d.exercises).find(e=>e.slotId===omission.slotId);
            assert.equal(e.prescription.role,'hypertrophy_isolation');assert.ok(!e.protected&&!e.userOwned&&!baseline.protectedSlotIds.includes(e.slotId));
            assert.ok(omission.recoverySetsOmitted>=2&&omission.hardMisses>0);
        }
        assert.deepEqual(preview.candidate.sessions.map(d=>[d.dayId,d.intent,d.exercises.map(e=>[e.slotId,e.exerciseId])]),
            baseline.sessions.map(d=>[d.dayId,d.intent,d.exercises.filter(e=>!omitted.has(e.slotId)).map(e=>[e.slotId,e.exerciseId])]));
        assert.ok(preview.candidate.sessions.flatMap(d=>d.exercises).every(e=>e.sets>=2&&e.sets<=q.maximumAccessorySets));
        assert.deepEqual(deriveRecoveryConstruction(reviewRequest),preview);
        assert.deepEqual(w,before);
        const corrupt=structuredClone(w);corrupt.coachingReceipts.at(-1).sets[0].reps+=1;
        assert.notEqual(deriveRecoveryConstruction({...reviewRequest,workspace:corrupt,plan:corrupt.plans[0]}).status,'temporary_recovery_omission_review');
        assert.deepEqual(w,before);
        console.log('M3E_TEMPORARY_RECOVERY_OMISSION_PREVIEW',JSON.stringify({actualWorkouts:ordinal,productive,proposed:preview.proposedSets,
            omissions:preview.omissions.length,exactBaseline:true,independentAudit:true,deterministic:true,corruptEvidenceRefused:true,noWrite:true,mayAccept:false}));
        renewal=await screen.reviewNextBlock({workspaceRevision:w.revision,reviewTemporaryAccessoryOmission:true});
        assert.equal(renewal.status,'renewal_review_ready',JSON.stringify(renewal).slice(0,7000));
        approvedOmissions=renewal.review.proposal.plan.weeks.at(-1).coachRecoveryDecision.temporaryAccessoryOmissions;
        assert.deepEqual(approvedOmissions,preview.omissions);
        assert.equal(renewal.review.proposal.plan.weeks.at(-1).audit.workingSets,preview.proposedSets);
        assert.equal(renewal.review.proposal.plan.continuous.permissions.exercises,false);
        assert.deepEqual(w,before);
        const {applyPlanOperation}=await import('../plan-operations.mjs');
        const forged=structuredClone(renewal.review);
        forged.proposal.plan.weeks.at(-1).coachRecoveryDecision.temporaryAccessoryOmissions[0].exerciseId='forged';
        forged.approvalFingerprint=await fingerprint(forged.proposal);
        assert.equal((await applyPlanOperation(w,forged,{accepted:true,fingerprint:forged.approvalFingerprint})).reason,'ADVANCED_DOSE_CONTROL_REVIEW_CHANGED');
        assert.deepEqual(w,before);
    }
    assert.equal(renewal.status,'renewal_review_ready',JSON.stringify(renewal).slice(0,7000));
    if(recovering){
        const productive=before.plans[0].weeks.at(-1);
        assert.equal(renewal.action,'review_recovery_week',JSON.stringify(renewal).slice(0,2000));
        const reduced=renewal.review.proposal.plan.weeks.at(-1);
        assert.equal(reduced.phase,'recovery');assert.ok(reduced.audit.workingSets<productive.audit.workingSets);
        assert.deepEqual(w,before);
        const {EXERCISES}=await import('../../modules/next-engine/exercise-db.js');
        const checkLimits=week=>{
            assert.equal(week.audit.status,'pass');
            assert.ok(week.sessions.flatMap(s=>s.exercises).every(e=>e.sets>=2&&e.sets<=q.maximumAccessorySets));
            for(const day of week.sessions)for(const [muscle,cap] of Object.entries(q.directSessionCaps))
                assert.ok(day.exercises.reduce((n,e)=>n+(EXERCISES.find(x=>x.id===e.exerciseId)?.muscles[muscle]?.credit===1?e.sets:0),0)<=cap);
            assert.deepEqual(week.sessions.map(s=>[s.dayId,s.intent]),authored);
            assert.ok(week.audit.days.every(d=>d.seconds<=7200));
        };
        checkLimits(reduced);
        const verifyConstrainedReplay=async review=>{
            const {applyPlanOperation}=await import('../plan-operations.mjs');
            const original=review.proposal.transition.advancedDoseRequest;
            assert.deepEqual(original,review.proposal.transition.automaticRecoveryRequest);
            assert.equal(original.construction,undefined,'derived construction is not a valid external recovery request');
            const forged=structuredClone(review);
            forged.proposal.transition.advancedDoseRequest={...original,construction:{kind:'explicit'}};
            forged.approvalFingerprint=await fingerprint(forged.proposal);
            const unchanged=structuredClone(w);
            const rejected=await applyPlanOperation(w,forged,{accepted:true,fingerprint:forged.approvalFingerprint});
            assert.equal(rejected.reason,'ADVANCED_DOSE_CONTROL_REVIEW_CHANGED',JSON.stringify(rejected).slice(0,3000));
            assert.deepEqual(w,unchanged);
        };
        await verifyConstrainedReplay(renewal.review);
        if(approvedOmissions){
            const refused=await screen.acceptPlanSettings({accepted:false,fingerprint:renewal.review.approvalFingerprint});
            assert.notEqual(refused.status,'transaction_committed');assert.deepEqual(w,before);
            // A decline need not retain the transient preview; explicitly rebuild.
            renewal=await screen.reviewNextBlock({workspaceRevision:w.revision,reviewTemporaryAccessoryOmission:true});
            assert.equal(renewal.status,'renewal_review_ready',JSON.stringify(renewal).slice(0,5000));
        }
        const recoveryCommit=await screen.acceptPlanSettings({accepted:true,fingerprint:renewal.review.approvalFingerprint});
        assert.equal(recoveryCommit.status,'transaction_committed',JSON.stringify({reason:recoveryCommit.reason,detail:recoveryCommit.detail}).slice(0,4000));
        for(const operation of ['optimize','refresh']){
            const saved=structuredClone(w),r=await screen.reviewReconstruction({workspaceRevision:w.revision,operation});
            assert.equal(r.status,'operation_unchanged',JSON.stringify(r).slice(0,4000));assert.deepEqual(w,saved);
        }
        if(stopAt==='recovery_planned')return capture('recovery_planned');
        while(w.plans[0].weeks.at(-1).status!=='completed')performNext();
        if(approvedOmissions){
            const reducedWeek=w.plans[0].weeks.at(-1);
            assert.equal(reducedWeek.audit.workingSets,previewSets);assert.deepEqual(reducedWeek.coachRecoveryDecision.temporaryAccessoryOmissions,approvedOmissions);
            assert.ok(approvedOmissions.every(o=>!w.coachingReceipts.some(r=>r.weekId===reducedWeek.id&&r.identity.slotId===o.slotId)));
            console.log('M3E_TEMPORARY_RECOVERY_OMISSION_ACCEPTED',JSON.stringify({actualWorkouts:ordinal,productive,recovery:previewSets,omissions:approvedOmissions.length,exactConsent:true,forgedRefused:true,optimizeRefresh:true,noInventedReceipts:true}));
        }
        day='2027-04-05';w=JSON.parse(JSON.stringify(w));screen=reopen();await screen.read();
        if(stopAt==='restoration_boundary')return capture('restoration_boundary');
        const returnReview=await screen.reviewNextBlock({workspaceRevision:w.revision});
        assert.equal(returnReview.status,'renewal_review_ready',JSON.stringify(returnReview).slice(0,7000));
        assert.equal(returnReview.action,'review_productive_restoration');
        const restored=returnReview.review.proposal.plan.weeks.at(-1);
        if(approvedOmissions)assert.deepEqual(restored.coachRecoveryDecision.restoredTemporaryAccessoryOmissions,approvedOmissions);
        checkLimits(restored);
        assert.equal(restored.audit.workingSets,productive.audit.workingSets);
        assert.deepEqual(restored.sessions.map(s=>s.exercises.map(e=>[e.slotId,e.exerciseId,e.sets])),
            productive.sessions.map(s=>s.exercises.map(e=>[e.slotId,e.exerciseId,e.sets])));
        assert.deepEqual(restored.audit.ledgers.map(l=>[l.id,l.actual]),productive.audit.ledgers.map(l=>[l.id,l.actual]));
        await verifyConstrainedReplay(returnReview.review);
        const restorationCommit=await screen.acceptPlanSettings({accepted:true,fingerprint:returnReview.review.approvalFingerprint});
        assert.equal(restorationCommit.status,'transaction_committed',JSON.stringify({reason:restorationCommit.reason,detail:restorationCommit.detail}).slice(0,4000));
        for(const operation of ['optimize','refresh']){
            const saved=structuredClone(w),r=await screen.reviewReconstruction({workspaceRevision:w.revision,operation});
            assert.equal(r.status,'operation_unchanged',JSON.stringify(r).slice(0,4000));assert.deepEqual(w,saved);
        }
        if(stopAt==='restoration_planned')return capture('restoration_planned');
        if(approvedOmissions){
            console.log('M3E_TEMPORARY_RECOVERY_PRODUCTIVE_PLAN_RESTORED',JSON.stringify({actualWorkouts:ordinal,productive,recovery:previewSets,restored:productive,exactRoster:true,exactDose:true,optimizeRefresh:true,noInventedReceipts:true}));
            assert.deepEqual(w.finishedWorkouts.slice(0,4*intents.length),before.finishedWorkouts);
        }
        while(w.plans[0].weeks.at(-1).status!=='completed'){
            const started=performNext();
            if(started?.stockRefusal){
                assert.equal(fine,false);assert.equal(w.activeWorkout??null,null);
                assert.deepEqual(w.finishedWorkouts.slice(0,4*intents.length),before.finishedWorkouts);
                console.log('M3E_ADVANCED_RESTORATION_STOCK_REFUSAL',JSON.stringify({actualWorkouts:w.finishedWorkouts.length,productive:productive.audit.workingSets,recovery:reduced.audit.workingSets,restored:restored.audit.workingSets,...started,noWrite:true,optimizeRefresh:true,forgedReplayRefused:true}));
                return;
            }
        }
        assert.equal(ordinal,6*intents.length);
        assert.deepEqual(w.finishedWorkouts.slice(0,4*intents.length),before.finishedWorkouts);
        assert.deepEqual(w.coachingReceipts.slice(0,before.coachingReceipts.length),before.coachingReceipts);
        if(approvedOmissions){
            assert.deepEqual([...omittedCalibrations].sort(),approvedOmissions.map(o=>o.slotId).sort());
            assert.ok(approvedOmissions.every(o=>!w.coachingReceipts.some(r=>r.weekId===w.plans[0].weeks.at(-2).id&&r.identity.slotId===o.slotId)));
            console.log('M3E_TEMPORARY_RECOVERY_OMISSION_FULL_LIFECYCLE',JSON.stringify({actualWorkouts:ordinal,productive,recovery:previewSets,restored:productive,omissions:approvedOmissions.length,exactCalibration:true,forgedRefused:true,noInventedReceipts:true,optimizeRefresh:true}));
        }
        console.log('M3E_ADVANCED_CONSTRAINED_RECOVERY_RESTORATION',JSON.stringify({actualWorkouts:ordinal,
            productive:productive.audit.workingSets,recovery:reduced.audit.workingSets,restored:restored.audit.workingSets,
            exactDirectDose:true,stableRoster:true,allCaps:true,optimizeRefresh:true,coldReplay:true,actualHistoryPreserved:true}));
        // A restored productive round is not two fresh comparable weeks.
        // Demand one explicit unchanged evidence week before ordinary coaching.
        day='2027-04-12';w=JSON.parse(JSON.stringify(w));screen=reopen();await screen.read();
        if(stopAt==='evidence_boundary')return capture('evidence_boundary');
        const restoredHistory=structuredClone(w),completedRestoration=w.plans[0].weeks.at(-1);
        const bridge=await screen.reviewNextBlock({workspaceRevision:w.revision});
        assert.equal(bridge.status,'renewal_review_ready',JSON.stringify(bridge).slice(0,6000));
        assert.equal(bridge.action,'review_evidence_maintenance');
        const evidenceWeek=bridge.review.proposal.plan.weeks.at(-1);
        checkLimits(evidenceWeek);
        assert.deepEqual(evidenceWeek.sessions,completedRestoration.sessions);
        assert.deepEqual(evidenceWeek.audit.ledgers.map(l=>[l.id,l.actual]),completedRestoration.audit.ledgers.map(l=>[l.id,l.actual]));
        assert.equal(evidenceWeek.coachMaintenanceDecision.action,'review_evidence_maintenance');
        assert.deepEqual(evidenceWeek.coachMaintenanceDecision.evidenceWeekIds,[completedRestoration.id]);
        assert.deepEqual(w,restoredHistory);
        const {applyPlanOperation}=await import('../plan-operations.mjs');
        const corrupt=structuredClone(w);
        corrupt.coachingReceipts.at(-1).sets[0].reps+=1;
        const corruptBefore=structuredClone(corrupt);
        const rejected=await applyPlanOperation(corrupt,bridge.review,{accepted:true,fingerprint:bridge.review.approvalFingerprint});
        assert.notEqual(rejected.status,'operation_applied_for_persistence');
        assert.deepEqual(corrupt,corruptBefore);
        assert.equal((await screen.acceptPlanSettings({accepted:false,fingerprint:bridge.review.approvalFingerprint})).reason,'EXACT_PLAN_SETTINGS_APPROVAL_REQUIRED');
        assert.deepEqual(w,restoredHistory);
        const bridgeCommit=await screen.acceptPlanSettings({accepted:true,fingerprint:bridge.review.approvalFingerprint});
        assert.equal(bridgeCommit.status,'transaction_committed',JSON.stringify(bridgeCommit).slice(0,5000));
        for(const operation of ['optimize','refresh']){
            const saved=structuredClone(w),r=await screen.reviewReconstruction({workspaceRevision:w.revision,operation});
            assert.equal(r.status,'operation_unchanged',JSON.stringify(r).slice(0,5000));assert.deepEqual(w,saved);
        }
        if(stopAt==='evidence_planned')return capture('evidence_planned');
        while(w.plans[0].weeks.at(-1).status!=='completed')performNext();
        assert.equal(ordinal,7*intents.length);
        assert.deepEqual(w.finishedWorkouts.slice(0,restoredHistory.finishedWorkouts.length),restoredHistory.finishedWorkouts);
        assert.deepEqual(w.coachingReceipts.slice(0,restoredHistory.coachingReceipts.length),restoredHistory.coachingReceipts);
        day='2027-04-19';w=JSON.parse(JSON.stringify(w));screen=reopen();await screen.read();
        if(stopAt==='post_recovery_boundary')return capture('post_recovery_boundary');
        const afterBridge=structuredClone(w),nextReview=await screen.reviewNextBlock({workspaceRevision:w.revision});
        assert.equal(nextReview.status,'renewal_review_ready',JSON.stringify(nextReview).slice(0,6000));
        assert.equal(nextReview.action,'review_maintain_structure');
        assert.equal(nextReview.review.proposal.plan.weeks.at(-1).audit.workingSets,productive.audit.workingSets);
        assert.deepEqual(w,afterBridge);
        console.log('M3E_ADVANCED_POST_RECOVERY_EVIDENCE_BRIDGE',JSON.stringify({actualWorkouts:ordinal,
            productive:productive.audit.workingSets,omissions:approvedOmissions?.length??0,
            exactPrescription:true,explicitConsent:true,corruptReceiptRefused:true,optimizeRefresh:true,
            actualEvidenceWeekComplete:true,nextOrdinaryMaintenance:true,historyPreserved:true,stockIncrement:fine?0.1:1}));
        return;
    }
    assert.equal(renewal.action,'review_maintain_structure');
    const coldHistory=await screen.readCoachingDecisionHistory({workspaceRevision:w.revision});
    assert.equal(coldHistory.total,2);assert.deepEqual(coldHistory.entries.map(e=>e.outcome),['approved','undone']);
    assert.ok(coldHistory.entries.every(e=>!e.mayUndo));
    assert.equal((await screen.undoCoachingDecision({workspaceRevision:w.revision,operationId:coldHistory.entries[0].operationId,accepted:true})).reason,'UNDO_SOURCE_CHANGED_OR_EXPIRED');
    assert.deepEqual(w,before);
    const next=renewal.review.proposal.plan.weeks.at(-1);
    assert.deepEqual(next.sessions.map(s=>[s.dayId,s.intent]),authored);
    assert.equal(next.audit.status,'pass');assert.deepEqual(w,before);
    const direct=x=>Object.fromEntries(x.audit.ledgers.filter(l=>['chest','triceps','biceps','traps','forearms'].some(m=>l.id==='direct.'+m)).map(l=>[l.id,l.actual]));
    if(highVolume||composed){
        const prior=before.plans[0].weeks.at(-1);
        assert.deepEqual(direct(next),direct(prior));
        assert.equal(next.audit.workingSets,prior.audit.workingSets);
        assert.ok(next.audit.days.every(d=>d.seconds<=7200));
        assert.ok(next.sessions.flatMap(s=>s.exercises).filter(e=>e.prescription.role.startsWith('hypertrophy_')).every(e=>e.sets>=2));
        assert.deepEqual(next.sessions.map(s=>s.exercises.map(e=>[e.slotId,e.exerciseId,e.sets])),
            prior.sessions.map(s=>s.exercises.map(e=>[e.slotId,e.exerciseId,e.sets])));
        if(highVolume)console.log('M3E_CUSTOM_HIGH_VOLUME_DOSE',JSON.stringify({directBefore:direct(prior),directAfter:direct(next),
            weeklySets:next.audit.workingSets,stableRoster:true,noSingleSetAccessories:true,timeCaps:true}));
        if(composed){
            const {EXERCISES}=await import('../../modules/next-engine/exercise-db.js');
            // Composed caps (2-3 sets a lift, direct session caps) and a flat
            // ramp hold the week where it started (about 80 sets).
            assert.equal(next.audit.workingSets,prior.audit.workingSets,String(next.audit.workingSets));
            assert.ok(next.sessions.flatMap(s=>s.exercises).every(e=>e.sets>=2&&e.sets<=3));
            for(const day of next.sessions)for(const [muscle,cap] of Object.entries(q.directSessionCaps))
                assert.ok(day.exercises.reduce((n,e)=>n+(EXERCISES.find(x=>x.id===e.exerciseId)?.muscles[muscle]?.credit===1?e.sets:0),0)<=cap);
            const blocked=await screen.reviewPlanSettings({workspaceRevision:w.revision,kind:'coaching',preset:'auto_coach',permissions:{phase:true}});
            assert.equal(blocked.reason,'ADVANCED_DOSE_CONTROL_SCOPE_REQUIRES_REVIEW');
            // A new review invalidates the previous screen proposal; repeat the exact renewal.
            const rereview=await screen.reviewNextBlock({workspaceRevision:w.revision});
            assert.equal(rereview.status,'renewal_review_ready');
            renewal.review=rereview.review;
            console.log('M3E_ADVANCED_DOSE_CONTROL_RENEWAL',JSON.stringify({weeklySets:next.audit.workingSets,cap:3,directCaps:true,flatRamp:true,stableRoster:true,unsafePermissionRefused:true}));
        }
    }
    assert.equal((await screen.acceptPlanSettings({accepted:true,fingerprint:renewal.review.approvalFingerprint})).status,'transaction_committed');
    assert.deepEqual(w.plans[0].weeks.slice(0,4),before.plans[0].weeks);assert.deepEqual(w.coachingReceipts,before.coachingReceipts);
    if(stopAt==='maintenance_planned')return capture('maintenance_planned');
    while(w.plans[0].weeks.at(-1).status!=='completed')performNext();
    assert.equal(ordinal,5*intents.length);
    assert.deepEqual(w.finishedWorkouts.slice(0,4*intents.length),before.finishedWorkouts);assert.deepEqual(w.history,before.history);
    const finalHistory=await screen.readCoachingDecisionHistory({workspaceRevision:w.revision,limit:2});
    assert.equal(finalHistory.total,3);assert.equal(finalHistory.hasMore,true);
    assert.equal(finalHistory.entries[0].operation,'advance_continuous');
    assert.equal(finalHistory.entries[0].outcome,'approved');assert.equal(finalHistory.entries[0].mayUndo,false);
    assert.equal((await screen.readCoachingDecisionHistory({workspaceRevision:w.revision-1})).reason,'COACHING_HISTORY_STALE');
    const historyBefore=structuredClone(w),legacy=structuredClone(w);
    for(const r of legacy.operationJournal)delete r.decision;
    const oldController=createBrowserTrainingController({read:async()=>legacy,compareAndSwap:async()=>{throw Error('read-only');}});
    const old=await oldController.readCoachingDecisionHistory({workspaceRevision:legacy.revision,planId:legacy.plans[0].id});
    assert.equal(old.total,3);assert.ok(old.entries.every(e=>e.recordedAt===null&&e.resultPlanRevision===null));
    const corrupt=structuredClone(w);corrupt.operationJournal.find(r=>r.kind==='undo').approvalFingerprint='bad';
    const corruptController=createBrowserTrainingController({read:async()=>corrupt,compareAndSwap:async()=>{throw Error('read-only');}});
    assert.equal((await corruptController.readCoachingDecisionHistory({workspaceRevision:corrupt.revision,planId:corrupt.plans[0].id})).reason,'INVALID_COACHING_DECISION_UNDO_RECEIPT');
    assert.deepEqual(w,historyBefore);
    if(stopAt==='maintenance_completed')return capture('maintenance_completed');
    const decline=await screen.reviewPlanSettings({workspaceRevision:w.revision,kind:'coaching',preset:'guided'});
    assert.equal(decline.status,'operation_review',JSON.stringify(decline));
    assert.equal((await screen.declineCoachingReview({fingerprint:decline.approvalFingerprint,declined:false})).reason,'EXACT_COACHING_DECLINE_REQUIRED');
    assert.equal((await screen.declineCoachingReview({fingerprint:'wrong',declined:true})).reason,'EXACT_COACHING_DECLINE_REQUIRED');
    assert.deepEqual(w,historyBefore);
    const declined=await screen.declineCoachingReview({fingerprint:decline.approvalFingerprint,declined:true});
    assert.equal(declined.status,'coaching_decline_recorded',JSON.stringify(declined));
    assert.equal(w.revision,historyBefore.revision+1);
    assert.deepEqual(w.plans,historyBefore.plans);assert.deepEqual(w.finishedWorkouts,historyBefore.finishedWorkouts);
    assert.deepEqual(w.coachingReceipts,historyBefore.coachingReceipts);
    assert.equal((await screen.acceptPlanSettings({fingerprint:decline.approvalFingerprint,accepted:true})).reason,'EXACT_PLAN_SETTINGS_APPROVAL_REQUIRED');
    w=JSON.parse(JSON.stringify(w));screen=reopen();await screen.read();
    const disposition=await screen.readCoachingDecisionHistory({workspaceRevision:w.revision});
    assert.equal(disposition.total,4);assert.equal(disposition.coverage,'recorded_dispositions_only');
    assert.equal(disposition.entries[0].outcome,'declined');assert.equal(disposition.entries[0].resultPlanRevision,null);
    assert.equal(disposition.entries[0].mayUndo,false);
    assert.equal(disposition.entries[0].recordedAt,Date.parse(day+'T15:00Z'));
    assert.equal(disposition.entries[0].sourcePlanRevision,w.plans[0].revision);
    const retry=await createBrowserTrainingController(store).declineCoachingReview(decline,
        {operationId:declined.receipt.id,fingerprint:decline.approvalFingerprint,declined:true,recordedAt:declined.receipt.decision.recordedAt});
    assert.equal(retry.status,'coaching_decline_already_recorded');
    if(stopAt==='declined')return capture('declined');
    const reconsider=()=>screen.reviewPlanSettings({workspaceRevision:w.revision,kind:'coaching',preset:'guided'});
    const renewedProposal=await reconsider();assert.equal(renewedProposal.status,'operation_review');
    const beforeLink=structuredClone(w);
    assert.equal((await screen.acceptPlanSettings({fingerprint:renewedProposal.approvalFingerprint,accepted:true,reconsideredDeclineId:'unrelated'})).reason,'EXACT_COACHING_RECONSIDERATION_REQUIRED');
    assert.deepEqual(w,beforeLink);
    const exact=await reconsider();assert.equal(exact.status,'operation_review');
    const approved=await screen.acceptPlanSettings({fingerprint:exact.approvalFingerprint,accepted:true,reconsideredDeclineId:declined.receipt.id});
    assert.equal(approved.status,'transaction_committed',JSON.stringify(approved).slice(0,3000));
    w=JSON.parse(JSON.stringify(w));screen=reopen();await screen.read();
    const lineage=await screen.readCoachingDecisionHistory({workspaceRevision:w.revision});
    assert.equal(lineage.total,5);assert.equal(lineage.entries[0].reconsiders,declined.receipt.id);
    assert.equal(lineage.entries[1].outcome,'declined');assert.equal(lineage.entries[1].reconsideredBy,approved.receipt.id);
    const invalidLineage=structuredClone(w);invalidLineage.operationJournal.find(r=>r.id===approved.receipt.id).decision.reconsiders='forged';
    const invalidController=createBrowserTrainingController({read:async()=>invalidLineage,compareAndSwap:async()=>{throw Error('read-only');}});
    assert.equal((await invalidController.readCoachingDecisionHistory({workspaceRevision:w.revision,planId:w.plans[0].id})).reason,'INVALID_COACHING_RECONSIDERATION_LINK');
    const {createEncryptedWorkspaceBackup,verifyEncryptedWorkspaceBackup}=await import('../workspace-backup.mjs');
    const lineageBackup=await createEncryptedWorkspaceBackup(w,'synthetic-lineage-password');
    assert.equal(lineageBackup.status,'encrypted_backup_ready',JSON.stringify(lineageBackup).slice(0,1000));
    assert.equal((await verifyEncryptedWorkspaceBackup(lineageBackup.backup,'synthetic-lineage-password')).status,'encrypted_backup_verified');
    assert.equal((await createEncryptedWorkspaceBackup(invalidLineage,'synthetic-lineage-password')).reason,'INVALID_COACHING_DECISION_LINEAGE');
    if(stopAt==='reconsidered')return capture('reconsidered');
    console.log('M3E_COACHING_RECONSIDERATION_LINEAGE',JSON.stringify({actualScreen:true,explicitLink:true,declineRetained:true,exactCandidate:true,wrongLinkRefused:true,coldReplay:true,forgeryRefused:true,backupVerified:true}));
    console.log('M3E_COACHING_EXPLICIT_DECLINE',JSON.stringify({actualScreen:true,explicit:true,wrongConsentRefused:true,noProgramChange:true,
        noHistoryChange:true,coldReplay:true,idempotent:true,notUndoable:true,noResultRevision:true}));
    console.log('M3E_COACHING_DECISION_HISTORY',JSON.stringify({actualBuilder:true,actualScreen:true,approved:2,undone:1,
        previewsNotRecorded:true,exactRevision:true,realDate:true,coldReplay:true,expiredUndo:true,pagination:true,legacyUnknown:true,corruptRefused:true,readOnly:true}));
    console.log('M3E_CUSTOM_FIXED_ADAPTIVE_RENEWAL',JSON.stringify({actualBuilder:true,actualScreen:true,authoredDays:authored,strictCalendar:true,
        completedOriginalWorkouts:4*intents.length,completedRenewedWorkouts:intents.length,highVolume,renewedSets:next.audit.workingSets,historyUnchanged:true,undoReapply:true,coldReplay:true}));

}
