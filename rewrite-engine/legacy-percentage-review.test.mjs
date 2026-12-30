import test from 'node:test';
import assert from 'node:assert/strict';
import {generateNextProgramForShell,EXERCISES} from '../modules/engine-api.js';
import {config,ids} from '../verification/m265-generation-fixture.mjs';
import {captureLegacyProgram} from './legacy-capture.mjs';
import {reviewLegacyPercentageMigration} from './legacy-percentage-review.mjs';
import {percentagePlanFor,parseRIRNum} from '../modules/training-domain/prescriptions.js';
import {shellDayForWeek,markUserPrescriptionOverride} from '../modules/next-engine/shell-projection.js';
import {fingerprint,reviewPlanOperation,applyPlanOperation} from './plan-operations.mjs';
import {deriveLegacyMigrationContract} from './legacy-migration-contract.mjs';
import {reviewLegacyMigrationCandidate} from './legacy-migration-candidate.mjs';
import {startScheduledWorkout,applyScheduledWorkoutEvent,commitScheduledTraining} from './scheduled-workout.mjs';
import {reviewPercentageShadowStart,acceptPercentageShadowStart} from './legacy-percentage-shadow.mjs';
import {reviewLegacyPercentageCompletion} from './legacy-percentage-completion.mjs';
import {reviewLegacy531Renewal} from './legacy-531-renewal.mjs';
import {reviewLegacy531WeekConstruction} from './legacy-531-week-construction.mjs';
import {reviewTrainingMax} from './training-max.mjs';
import {compilePercentagePrescription} from './percentage-prescription.mjs';
import {recoverLegacyPercentageShadow} from './legacy-percentage-recovery.mjs';
import {initializeCalendar,calendarToday,addCalendarDays} from './training-calendar.mjs';
import {reviewLegacyPercentageInventory,reviewLegacyPercentageSuffix} from './legacy-percentage-inventory.mjs';
import {reviewLegacyPercentageIssuance,acceptLegacyPercentageIssuance} from './legacy-percentage-issuance.mjs';
import {issueWorkout,reduceWorkout,restoreWorkout,workoutReceipts} from './session-runtime.mjs';
import {resolveLoadingMode} from '../modules/next-engine/loading.js';
import {percentageProtocolFor,adaptPercentageSetBudget} from '../modules/next-engine/percentage-protocols.js';
import {reviewWarmups,warmupSetupSeconds} from './warmup-policy.mjs';

test('saved percentage review uses actual legacy workout targets and protects a partial block',async()=>{
    const built=generateNextProgramForShell({legacyExercises:EXERCISES,seed:7010,
        config:{...config,goal:'hypertrophy',weeks:4,deload:false,noSupersets:true,noBodyweight:true,progressionStyle:'double'},
        makeId:ids('percentage-review')});
    const p=built.program;
    // Use real shell roster and the persisted percentage configuration,
    // rather than inventing a separate percentage-only workout.
    p.config.percentScheme='531';
    p.trainingMaxUnit='lb';
    p.trainingMax=Object.fromEntries(p.days.map(d=>[d.exercises[d.primaryIndex],200]));
    const current={program:p,legacyExercises:EXERCISES,history:[]};
    const capture=await captureLegacyProgram(current);
    assert.equal(capture.status,'legacy_capture_ready',JSON.stringify(capture.detail));
    const before=await fingerprint(current),request={currentWeekIndex:1};
    const r=await reviewLegacyPercentageMigration(capture,current,request);
    assert.equal(r.status,'legacy_percentage_review_ready',JSON.stringify(r.detail));
    assert.equal(r.proposal.activationBlocked,true);
    assert.equal(r.mayApply,false);
    assert.deepEqual(r.proposal.weeks.map(w=>w.weekIndex),[2,3,4]);
    assert.ok(r.proposal.weeks.every(w=>w.completeBlock===false));
    for(const w of r.proposal.weeks)for(const s of w.sessions){
        const day=shellDayForWeek(p,p.days.find(d=>d.id===s.dayId),w.weekIndex);
        assert.ok(s.rows.length>0);
        for(const row of s.rows){
            const ex=EXERCISES.find(e=>e.id===row.legacyExerciseId),slot=day.primaryIndex;
            const old=percentagePlanFor(p,day,ex,slot,w.weekIndex,'lb',[]);
            assert.deepEqual(row.legacyTargets.map(t=>[t.weight,t.reps,t.amrap]),old.sets.map(t=>[t.weight,parseInt(t.reps),!!t.amrap]));
            assert.ok(row.issues.includes('PARTIAL_PERCENTAGE_BLOCK'));
            assert.ok(row.issues.includes('EXACT_EQUIPMENT_BASIS_APPROVAL_REQUIRED'));
            assert.equal(row.legacyTargets.length,row.legacySetBudget);
        }
    }
    assert.equal(await fingerprint(current),before);
    assert.deepEqual(await reviewLegacyPercentageMigration(capture,current,request),r);
    const changed=structuredClone(current);changed.program.trainingMax[Object.keys(p.trainingMax)[0]]=205;
    assert.equal((await reviewLegacyPercentageMigration(capture,changed,request)).reason,'LEGACY_CAPTURE_NOT_CURRENT');
    const manual=structuredClone(current),day=manual.program.days[0],slot=day.id+':'+day.primaryIndex;
    manual.program.overrides[slot]=markUserPrescriptionOverride(manual.program.overrides[slot],'reps','8-10');
    const mc=await captureLegacyProgram(manual);
    assert.equal(mc.status,'legacy_capture_ready');
    const mr=await reviewLegacyPercentageMigration(mc,manual,request);
    assert.equal(mr.status,'legacy_percentage_review_ready',JSON.stringify(mr.detail));
    assert.ok(mr.proposal.blockers.some(b=>b.issues.includes('MANUAL_PERCENTAGE_OVERRIDE_REQUIRES_REVIEW')));
    console.log('LEGACY_PERCENTAGE_REVIEW',JSON.stringify({weeks:r.proposal.weeks.length,
        rows:r.proposal.blockers.length,issues:[...new Set(r.proposal.blockers.flatMap(b=>b.issues))]}));
});

test('percentage occurrence review binds exact inventory and original week, never ambient gym or inferred basis',async()=>{
    const built=generateNextProgramForShell({legacyExercises:EXERCISES,seed:7010,
        config:{...config,goal:'hypertrophy',weeks:4,deload:false,noSupersets:true,noBodyweight:true,progressionStyle:'double'},
        makeId:ids('percentage-inventory')});
    const p=built.program;p.config.percentScheme='531';p.trainingMaxUnit='lb';
    p.trainingMax=Object.fromEntries(p.days.map(d=>[d.exercises[d.primaryIndex],200]));
    // Force the previously failing representation case in a real saved
    // engine-owned cell: incumbent RIR midpoint is 2.5, not 2 or 3.
    const primary=p.days[0],primarySlot=primary.id+':'+primary.primaryIndex;
    p.nextWeekPrescriptions[primarySlot][3].rir='2-3';
    const current={program:p,legacyExercises:EXERCISES,history:[]},capture=await captureLegacyProgram(current);
    assert.equal(capture.status,'legacy_capture_ready',JSON.stringify(capture));
    const session=capture.packet.weeks[2].sessions[0],day=p.days.find(d=>d.id===session.dayId),
        row=session.exercises[day.primaryIndex],saved=p.nextEngine.request,
        settings=saved.schedule.days.find(d=>d.day===session.sourceDay);
    const mode=saved.equipment.loading?.exerciseOverrides?.[row.exerciseId]?.mode??p.nextEngine.displayLoadingModes?.[row.exerciseId]??
        resolveLoadingMode(row.exerciseId,settings.equipmentOverride??saved.equipment.available,saved.equipment.loading);
    const request={currentWeekIndex:1,absoluteWeek:3,dayId:session.dayId,slotId:row.slotId,
        equipment:{gymId:'fixture-gym',machineInstanceId:'fixture-machine',attachmentId:'none',loadingMode:mode},
        inventory:{kind:'grid',unit:'lb',minimum:5,maximum:300,increment:5}};
    const before=await fingerprint(current),r=await reviewLegacyPercentageInventory(capture,current,request);
    assert.equal(r.status,'legacy_percentage_inventory_review',JSON.stringify(r));
    assert.equal(r.proposal.source.weekIndex,3);assert.equal(r.proposal.setBudget,row.sets);
    const raw=percentageProtocolFor({scheme:'531',tm:200,weekIndex:3,weeksTotal:4,dayType:day.type,tier:'t1',snapLoad:v=>Math.floor((v+1e-7)/5)*5});
    const expected=adaptPercentageSetBudget(raw,row.sets);
    assert.deepEqual(r.proposal.targets.map(t=>[t.load,t.reps,t.amrap]),expected.sets.map(t=>[t.weight,parseInt(t.reps),!!t.amrap]));
    assert.equal(r.proposal.mayAuthorizeLoad,false);assert.equal(r.proposal.mayAutoApply,false);
    assert.ok(r.proposal.targets.some(t=>!t.amrap),'fixture needs a non-AMRAP target');
    assert.ok(r.proposal.targets.some(t=>t.amrap),'fixture needs final rep-out');
    for(const t of r.proposal.targets){
        assert.equal(t.rir,t.amrap?0:parseRIRNum(row.resolvedCell.rir));
        assert.deepEqual(t.rirRange,t.amrap?[0,0]:[2,3]);
        assert.equal(t.rir,t.amrap?0:2.5);
    }
    assert.ok(r.proposal.requiredReviews.includes('FRACTIONAL_LEGACY_RIR_REVIEW_REQUIRED'));
    assert.ok(r.proposal.requiredReviews.includes('LEGACY_AMRAP_EFFORT_REVIEW_REQUIRED'));
    const other=await reviewLegacyPercentageInventory(capture,current,{...request,inventory:{kind:'exact',unit:'lb',loads:[100,120,140,160,180]}});
    assert.equal(other.status,'legacy_percentage_inventory_review',JSON.stringify(other));
    assert.notEqual(other.reviewFingerprint,r.reviewFingerprint);
    assert.ok(other.proposal.targets.every(t=>[100,120,140,160,180].includes(t.load)&&t.load<=t.rawLoad));
    assert.equal((await reviewLegacyPercentageInventory(capture,current,{...request,inventory:{kind:'exact',unit:'kg',loads:[50,100]}})).reason,'EXACT_SAME_UNIT_INVENTORY_REQUIRED');
    assert.equal((await reviewLegacyPercentageInventory(capture,current,{...request,equipment:{...request.equipment,loadingMode:'bodyweight'}})).reason,'EXACT_LEGACY_LOADING_CONVENTION_REQUIRED');
    assert.equal((await reviewLegacyPercentageInventory(capture,current,{...request,absoluteWeek:1})).reason,'ELIGIBLE_PERCENTAGE_OCCURRENCE_REQUIRED');
    assert.equal((await reviewLegacyPercentageInventory(capture,current,{...request,inventory:{kind:'exact',unit:'lb',loads:[400]}})).reason,'PERCENTAGE_LOAD_UNAVAILABLE');
    assert.deepEqual(await reviewLegacyPercentageInventory(capture,current,request),r);
    assert.equal(await fingerprint(current),before);
    const changed=structuredClone(current);changed.program.config.percentScheme='madcow';
    const cc=await captureLegacyProgram(changed);
    const creep=await reviewLegacyPercentageInventory(cc,changed,request);
    assert.equal(creep.status,'legacy_percentage_inventory_review',JSON.stringify(creep));
    assert.equal(creep.proposal.legacyWeekScalingRetained,true);
    assert.equal((await reviewLegacyPercentageInventory(capture,changed,request)).reason,'LEGACY_SCOPE_NOT_READY');
    // Detached occurrence only: no invented plan mapping or historical
    // receipt. Explicit effort selection is required even for rep-outs.
    const choices={rirByPosition:r.proposal.targets.map(t=>t.amrap?2:3),
        occurrence:{workoutId:'legacy-pct-shadow',planRevision:'detached-review-v1',issuedAt:Date.parse('2026-12-01T15:00:00Z')}};
    const badEffort={...choices,rirByPosition:r.proposal.targets.map(t=>t.amrap?0:3)};
    assert.equal((await reviewLegacyPercentageIssuance(capture,current,request,badEffort)).reason,'EXPLICIT_PERCENTAGE_EFFORT_REVIEW_REQUIRED');
    const review=await reviewLegacyPercentageIssuance(capture,current,request,choices);
    assert.equal(review.status,'legacy_percentage_issuance_review',JSON.stringify(review));
    assert.equal((await acceptLegacyPercentageIssuance(capture,current,request,choices,review,{})).reason,'EXACT_LEGACY_PERCENTAGE_APPROVAL_REQUIRED');
    const approval={accepted:true,fingerprint:review.approvalFingerprint};
    const changedChoice={...choices,rirByPosition:r.proposal.targets.map(t=>t.amrap?1:2)};
    assert.equal((await acceptLegacyPercentageIssuance(capture,current,request,changedChoice,review,approval)).reason,'LEGACY_PERCENTAGE_APPROVAL_STALE');
    assert.equal((await acceptLegacyPercentageIssuance(capture,current,{...request,inventory:other.proposal.inventory},choices,review,approval)).reason,'LEGACY_PERCENTAGE_APPROVAL_STALE');
    const accepted=await acceptLegacyPercentageIssuance(capture,current,request,choices,review,approval);
    assert.equal(accepted.status,'legacy_percentage_issuance_ready',JSON.stringify(accepted));
    const input={...choices.occurrence,exercises:[accepted.exercise]};
    assert.equal(issueWorkout({...input,planId:'unverified',weekId:'unverified',dayId:'unverified'}).reason,'INVALID_LEGACY_PERCENTAGE_ISSUANCE');
    const tampered=structuredClone(input);tampered.exercises[0].targets[0].load+=5;
    assert.equal(issueWorkout(tampered).reason,'INVALID_LEGACY_PERCENTAGE_ISSUANCE');
    const issued=issueWorkout(input);
    assert.equal(issued.status,'session_ready',JSON.stringify(issued));
    let state=issued.state;
    const apply=(type,extra={})=>{
        const next=reduceWorkout(state,{id:'event-'+(state.revision+1),workoutId:state.workoutId,
            expectedRevision:state.revision,type,at:Math.max(state.lastEventAt+35000,state.timer?.deadline??0),...extra});
        assert.equal(next.status,'session_ready',JSON.stringify(next));
        state=restoreWorkout(JSON.parse(JSON.stringify(next.state))).state;
        assert.ok(state);
    };
    for(const x of [...state.rows])apply('complete',{rowId:x.id,actual:{load:x.issuedTarget.load,
        reps:x.issuedTarget.reps,rir:x.issuedTarget.rir,unit:x.issuedTarget.unit}});
    apply('finish');
    const result=workoutReceipts(state),receipt=result.receipts[0];
    assert.equal(receipt.plannedWorkingSets,row.sets);
    assert.equal(receipt.percentageProtocol,undefined);
    assert.equal(receipt.progressionContext,undefined);
    assert.deepEqual(receipt.sets.map(t=>t.issuedRir),choices.rirByPosition);
    assert.deepEqual(receipt.sets.map(t=>t.load),r.proposal.targets.map(t=>t.load));
    assert.ok(receipt.sets.every(t=>t.nonComparable===true));
    assert.equal(receipt.legacyPercentage.reference.source.weekIndex,3);
    assert.equal(await fingerprint(current),before);
    console.log('LEGACY_PERCENTAGE_DETACHED_RUNTIME',JSON.stringify({sets:receipt.sets.length,
        sourceWeek:receipt.legacyPercentage.reference.source.weekIndex,loads:receipt.sets.map(t=>t.load),rir:choices.rirByPosition}));
    console.log('LEGACY_PERCENTAGE_INVENTORY',JSON.stringify({week:3,sets:row.sets,loads:r.proposal.targets.map(t=>t.load),
        otherLoads:other.proposal.targets.map(t=>t.load),effort:r.proposal.targets.map(t=>t.rir),reviews:r.proposal.requiredReviews,creep:creep.proposal.legacyWeekScalingRetained}));
});

for(const goal of ['hypertrophy','both'])test(`percentage suffix manifest binds every original wave occurrence to deterministic destination chronology (${goal})`,async()=>{
    const built=generateNextProgramForShell({legacyExercises:EXERCISES,seed:7010,
        config:{...config,goal, weeks:4,deload:false,noSupersets:true,noBodyweight:true,progressionStyle:'double'},
        makeId:ids('percentage-suffix-'+goal)});
    const p=built.program;p.config.percentScheme='531';p.trainingMaxUnit='lb';
    p.trainingMax=Object.fromEntries(p.days.map(d=>[d.exercises[d.primaryIndex],200]));
    const current={program:p,legacyExercises:EXERCISES,history:[]},capture=await captureLegacyProgram(current);
    assert.equal(capture.status,'legacy_capture_ready');
    const bindings=[];
    for(const [index,w] of capture.packet.weeks.entries()){
        if(index===0)continue;
        for(const s of w.sessions){
            const day=shellDayForWeek(p,p.days.find(d=>d.id===s.dayId),index+1);
            const row=s.exercises[day.primaryIndex],saved=p.nextEngine.request;
            const settings=saved.schedule.days.find(d=>d.day===s.sourceDay);
            const loadingMode=saved.equipment.loading?.exerciseOverrides?.[row.exerciseId]?.mode??p.nextEngine.displayLoadingModes?.[row.exerciseId]??
                resolveLoadingMode(row.exerciseId,settings.equipmentOverride??saved.equipment.available,saved.equipment.loading);
            bindings.push({absoluteWeek:index+1,dayId:s.dayId,slotId:row.slotId,
                equipment:{gymId:'fixture-gym',machineInstanceId:'fixture-'+row.exerciseId,attachmentId:'none',loadingMode},
                inventory:{kind:'grid',unit:'lb',minimum:5,maximum:300,increment:5}});
        }
    }
    const request={currentWeekIndex:1,newPlanId:'percentage-future',bindings};
    const before=await fingerprint(current),r=await reviewLegacyPercentageSuffix(capture,current,request);
    assert.equal(r.status,'legacy_percentage_suffix_review',JSON.stringify(r));
    assert.equal(r.proposal.activationBlocked,true);assert.equal(r.proposal.mayAuthorizeLoad,false);
    assert.deepEqual(r.proposal.mapping.map(m=>[m.absoluteWeek,m.legacyAbsoluteWeek,m.legacyWeekIndex]),[[1,2,2],[2,3,3],[3,4,4]]);
    assert.equal(r.proposal.occurrences.length,12);
    assert.equal(r.proposal.totalWorkingSets,capture.packet.weeks.slice(1).reduce((n,w)=>n+w.workingSets,0));
    assert.equal(r.proposal.percentageWorkingSets,r.proposal.occurrences.reduce((n,o)=>n+o.reference.setBudget,0));
    assert.ok(r.proposal.ordinaryWorkingSets>0);
    for(const o of r.proposal.occurrences){
        const m=r.proposal.mapping.find(m=>m.weekId===o.destination.weekId);
        assert.equal(o.reference.source.weekIndex,m.legacyWeekIndex);
        assert.equal(o.reference.source.slotId,o.destination.slotId);
        const b=bindings.find(b=>b.absoluteWeek===m.legacyAbsoluteWeek&&b.slotId===o.destination.slotId);
        const single=await reviewLegacyPercentageInventory(capture,current,{...b,currentWeekIndex:1});
        assert.equal(single.reviewFingerprint,o.referenceFingerprint);
        assert.deepEqual(single.proposal,o.reference);
    }
    assert.equal((await reviewLegacyPercentageSuffix(capture,current,{...request,bindings:bindings.slice(1)})).reason,'MISSING_PERCENTAGE_SUFFIX_BINDING');
    assert.equal((await reviewLegacyPercentageSuffix(capture,current,{...request,bindings:[...bindings,bindings[0]]})).reason,'DUPLICATE_PERCENTAGE_SUFFIX_BINDING');
    assert.equal((await reviewLegacyPercentageSuffix(capture,current,{...request,bindings:[...bindings,{...bindings[0],absoluteWeek:1}]})).reason,'UNEXPECTED_PERCENTAGE_SUFFIX_BINDING');
    const altered=structuredClone(bindings);altered[0].inventory.unit='kg';
    assert.equal((await reviewLegacyPercentageSuffix(capture,current,{...request,bindings:altered})).reason,'PERCENTAGE_SUFFIX_OCCURRENCE_UNRESOLVED');
    assert.deepEqual(await reviewLegacyPercentageSuffix(capture,current,{...request,bindings:[...bindings].reverse()}),r);
    assert.equal(await fingerprint(current),before);
    const intent={currentWeekIndex:1,newPlanId:request.newPlanId,targetPolicyVersion:'rewrite-v1',
        preferences:{includeWarmups:true,split:p.config.split},engineRirResolution:'upper',percentageBindings:bindings};
    const derived=await deriveLegacyMigrationContract(capture,current,intent);
    assert.equal(derived.status,'legacy_contract_ready',JSON.stringify(derived));
    assert.equal(derived.contract.percentageSuffixFingerprint,r.reviewFingerprint);
    const candidate=await reviewLegacyMigrationCandidate(capture,current,derived.contract);
    assert.equal(candidate.status,'legacy_candidate_review',JSON.stringify(candidate.detail));
    const plan=candidate.proposal.plan;
    assert.equal(candidate.proposal.activationBlocked,true);
    assert.equal(plan.legacyPercentageMigration.manifestFingerprint,r.reviewFingerprint);
    assert.equal(plan.weeks.reduce((n,w)=>n+w.audit.workingSets,0),r.proposal.totalWorkingSets);
    for(const o of r.proposal.occurrences){
        const w=plan.weeks.find(w=>w.id===o.destination.weekId),s=w.sessions.find(s=>s.dayId===o.destination.dayId),
            e=s.exercises.find(e=>e.slotId===o.destination.slotId);
        assert.equal(e.sets,o.reference.setBudget);
        assert.ok(w.protectedSlotIds.includes(e.slotId));
        assert.deepEqual(e.prescription.legacyPercentageReference,o);
    }
    assert.equal((await reviewLegacyMigrationCandidate(capture,current,{...derived.contract,percentageSuffixFingerprint:'forged'})).reason,'LEGACY_PERCENTAGE_SUFFIX_FINGERPRINT_MISMATCH');
    assert.equal((await startScheduledWorkout({revision:0,plans:[plan],coachingReceipts:[],finishedWorkouts:[],activeWorkout:null},
        {expectedWorkspaceRevision:0,expectedPlanRevision:plan.revision,planId:plan.id,workoutId:'blocked',today:'2026-12-01',
            issuedAt:Date.parse('2026-12-01T15:00:00Z')})).reason,'LEGACY_PERCENTAGE_SCHEDULED_ISSUANCE_NOT_READY');
    assert.equal(await fingerprint(current),before);
    const shadowPlan=structuredClone(plan);shadowPlan.calendar=initializeCalendar(shadowPlan).calendar;
    let state={revision:0,legacyPercentageShadow:true,plans:[shadowPlan],coachingReceipts:[],finishedWorkouts:[],activeWorkout:null};
    const count=shadowPlan.weeks.reduce((n,w)=>n+w.sessions.length,0),weekly=[],observed=[];
    let ordinary=0,percentageSets=0,warmupCount=0,percentageWarmups=0,maxSeconds=0;
    let eligiblePercentageSlots=0;
    let deliberatelyMissedTarget=false;
    const commands=[];
    const checkpoint=async()=>({schemaVersion:1,candidateFingerprint:candidate.approvalFingerprint,
        commands:structuredClone(commands),workspaceFingerprint:await fingerprint(state)});
    for(let i=0;i<count;i++){
    // Deliberately irregular flexible training dates; calendar numbering
    // must never become the source percentage-wave index.
    const today=addCalendarDays('2026-12-01',Math.floor(i/4)*7+[0,1,3,5][i%4]),
        activePlan=state.plans[0],next=calendarToday(activePlan,today),
        w=activePlan.weeks.find(w=>w.id===next.next.weekId),session=w.sessions.find(s=>s.dayId===next.next.dayId);
    assert.equal(next.issueEligible,true);
    const start={expectedWorkspaceRevision:state.revision,expectedPlanRevision:activePlan.revision,planId:activePlan.id,
        sessionId:next.next.id,workoutId:'percentage-scheduled-shadow-'+i,today,issuedAt:Date.parse(today+'T15:00:00Z'),
        equipment:session.exercises.map(e=>{
            const pct=e.prescription.legacyPercentageReference?.reference;
            return pct?{slotId:e.slotId,gymId:pct.equipment.gymId,equipmentInstanceId:pct.equipment.machineInstanceId,
                attachmentId:pct.equipment.attachmentId,inventory:pct.inventory,
                rirByPosition:pct.targets.map(t=>t.amrap?2:t.rirRange[1])}:
                {slotId:e.slotId,gymId:'fixture-gym',equipmentInstanceId:'fixture-'+e.exerciseId,attachmentId:'none',
                    inventory:{kind:'grid',unit:'lb',minimum:5,maximum:300,increment:5},calibrationLoad:40};
        })};
    if(i===0){
        const duplicate=structuredClone(start);
        duplicate.equipment[1]=structuredClone(duplicate.equipment[0]);
        assert.equal((await reviewPercentageShadowStart(capture,current,derived.contract,candidate,state,duplicate)).reason,'SHADOW_EQUIPMENT_REQUIRED');
        for(const [key,value] of [['gymId','wrong-gym'],['equipmentInstanceId','wrong-machine'],
            ['attachmentId','wrong-attachment'],['inventory',{kind:'grid',unit:'lb',minimum:5,maximum:300,increment:10}]]){
            const wrong=structuredClone(start);
            wrong.equipment.find(b=>b.rirByPosition)[key]=value;
            assert.equal((await reviewPercentageShadowStart(capture,current,derived.contract,candidate,state,wrong)).reason,
                'LEGACY_PERCENTAGE_SHADOW_BINDING_MISMATCH');
        }
    }
    const beforeReview=await fingerprint(state);
    if(i===0){
        const invalidOrdinary=structuredClone(start);
        invalidOrdinary.equipment.find(b=>!b.rirByPosition).inventory=null;
        const refused=await reviewPercentageShadowStart(capture,current,derived.contract,candidate,state,invalidOrdinary);
        assert.equal(refused.reason,'SHADOW_ISSUANCE_PREVIEW_UNRESOLVED');
        assert.equal(refused.detail.reason,'EQUIPMENT_BINDING_UNRESOLVED');
    }
    if(i===1){
        const duplicateWorkout={...start,workoutId:state.finishedWorkouts[0].workoutId};
        const refused=await reviewPercentageShadowStart(capture,current,derived.contract,candidate,state,duplicateWorkout);
        assert.equal(refused.reason,'SHADOW_ISSUANCE_PREVIEW_UNRESOLVED');
        assert.equal(refused.detail.reason,'WORKOUT_ID_ALREADY_USED');
    }
    const reviewed=await reviewPercentageShadowStart(capture,current,derived.contract,candidate,state,start);
    assert.equal(await fingerprint(state),beforeReview);
    assert.equal(reviewed.status,'legacy_percentage_shadow_review',JSON.stringify(reviewed));
    const consent={accepted:true,fingerprint:reviewed.approvalFingerprint};
    if(i===0){
        const changed=structuredClone(start);changed.equipment.find(b=>b.rirByPosition).rirByPosition[0]=0;
        assert.equal((await acceptPercentageShadowStart(capture,current,derived.contract,candidate,state,changed,reviewed,consent)).reason,'SHADOW_APPROVAL_STALE');
        assert.equal((await commitScheduledTraining({read:async()=>state,compareAndSwap:async()=>{throw Error('must not write');}},start,'start')).reason,
            'LEGACY_PERCENTAGE_SHADOW_PERSISTENCE_FORBIDDEN');
    }
    const started=await acceptPercentageShadowStart(capture,current,derived.contract,candidate,state,start,reviewed,consent);
    assert.equal(started.status,'training_ready',JSON.stringify(started));state=started.workspace;
    commands.push({kind:'start',request:structuredClone(start),approvalFingerprint:reviewed.approvalFingerprint});
    const actualIssuance=structuredClone(state.activeWorkout.issuance);
    for(const e of actualIssuance.exercises)if(e.legacyPercentage){
        assert.equal(e.legacyPercentage.approvalFingerprint,reviewed.approvalFingerprint);
        delete e.legacyPercentage.approvalFingerprint;
    }
    assert.deepEqual(actualIssuance,reviewed.proposal.issuance);
    assert.equal(await fingerprint(actualIssuance),reviewed.proposal.issuanceFingerprint);
    const apply=(type,extra={})=>{
        const live=state.activeWorkout,event={id:'shadow-'+(live.revision+1),workoutId:live.workoutId,expectedRevision:live.revision,
            type,at:Math.max(live.lastEventAt+35000,live.timer?.deadline??0),...extra};
        const request={expectedWorkspaceRevision:state.revision,today,event};
        const result=applyScheduledWorkoutEvent(state,request);
        commands.push({kind:'event',request:structuredClone(request)});
        assert.equal(result.status,'training_ready',JSON.stringify(result));
        state=JSON.parse(JSON.stringify(result.workspace));
    };
    const sourceWeek=r.proposal.mapping.find(m=>m.weekId===w.id).legacyWeekIndex;
    const live=state.activeWorkout,dayAudit=w.audit.days.find(d=>d.dayId===session.dayId);
    let extraSeconds=0;
    for(const e of session.exercises){
        const issued=live.issuance.exercises.find(x=>x.identity.slotId===e.slotId),b=start.equipment.find(b=>b.slotId===e.slotId);
        const warm=issued.targets.filter(t=>t.kind==='warmup'),working=issued.targets.filter(t=>t.kind==='working');
        const expected=reviewWarmups({role:e.prescription.role,workingTargets:working,inventory:b.inventory,
            enabled:true,loadingMode:e.prescription.loadingMode,paired:false});
        assert.deepEqual(warm,expected.targets);
        if(e.prescription.legacyPercentageReference&&['primary_strength','secondary_strength'].includes(e.prescription.role)){
            eligiblePercentageSlots++;
            assert.ok(warm.length>0,'strength-role percentage slot must issue an inventory-aware ramp');
        }
        assert.equal(working.length,e.sets);
        extraSeconds+=warmupSetupSeconds(e,warm)-e.setupSeconds;
    }
    const seconds=dayAudit.seconds+extraSeconds;
    assert.ok(seconds<=shadowPlan.legacyPercentageMigration.sessionCaps.find(c=>c.weekId===w.id&&c.dayId===session.dayId).maximumSeconds);
    maxSeconds=Math.max(maxSeconds,seconds);
    for(const x of [...state.activeWorkout.rows]){
        const e=session.exercises.find(e=>e.slotId===x.identity.slotId),pct=e.prescription.legacyPercentageReference?.reference;
        if(x.kind==='warmup'){
            warmupCount++;
            if(pct)percentageWarmups++;
            assert.equal(x.position,null);
            const first=live.rows.find(t=>t.identity.slotId===x.identity.slotId&&t.kind==='working');
            assert.ok(x.issuedTarget.load<first.issuedTarget.load);
        }else if(pct){
            const t=pct.targets[x.position-1];
            assert.equal(pct.source.weekIndex,sourceWeek);
            assert.equal(x.issuedTarget.load,t.load);assert.equal(x.issuedTarget.reps,t.reps);
            assert.equal(x.issuedTarget.amrap,t.amrap);percentageSets++;
        }else ordinary++;
        const miss=goal==='both'&&!deliberatelyMissedTarget&&x.kind==='working'&&pct&&x.issuedTarget.reps>1;
        if(miss)deliberatelyMissedTarget=true;
        apply('complete',{rowId:x.id,actual:{load:x.issuedTarget.load,
            reps:x.issuedTarget.reps-(miss?1:0),rir:x.issuedTarget.rir,unit:x.issuedTarget.unit}});
    }
    if(i===0){
        const saved=JSON.parse(JSON.stringify(await checkpoint()));
        const recovered=await recoverLegacyPercentageShadow(capture,current,derived.contract,candidate,saved);
        assert.equal(recovered.status,'legacy_shadow_recovered',JSON.stringify(recovered.reason));
        assert.deepEqual(recovered.workspace,state);
        assert.equal(recovered.mayActivate,false);
        const altered=structuredClone(saved);altered.commands[0].approvalFingerprint='0'.repeat(64);
        assert.equal((await recoverLegacyPercentageShadow(capture,current,derived.contract,candidate,altered)).reason,
            'SHADOW_RECOVERY_START_APPROVAL_MISMATCH');
        const truncated=structuredClone(saved);truncated.commands.pop();
        assert.equal((await recoverLegacyPercentageShadow(capture,current,derived.contract,candidate,truncated)).reason,
            'SHADOW_RECOVERY_WORKSPACE_MISMATCH');
        state=recovered.workspace;
    }
    apply('finish');
    const receipts=state.coachingReceipts.filter(r=>r.workoutId===start.workoutId),
        pctReceipts=receipts.filter(r=>r.legacyPercentage);
    assert.equal(pctReceipts.length,1);
    const pct=pctReceipts[0],reference=session.exercises.find(e=>e.slotId===pct.identity.slotId).prescription.legacyPercentageReference.reference;
    assert.equal(pct.legacyPercentage.reference.source.weekIndex,sourceWeek);
    assert.equal(pct.weekId,w.id);
    assert.deepEqual(pct.sets.map(t=>[t.issuedLoad,t.issuedReps,t.issuedAmrap]),reference.targets.map(t=>[t.load,t.reps,t.amrap]));
    assert.ok(pct.sets.every(t=>t.nonComparable===true));
    const sets=receipts.reduce((n,r)=>n+r.sets.length,0);
    assert.equal(sets,session.exercises.reduce((n,e)=>n+e.sets,0));
    assert.equal(state.finishedWorkouts.length,i+1);
    weekly[w.absoluteWeek-1]=(weekly[w.absoluteWeek-1]??0)+sets;
    observed.push({sourceWeek,destinationWeek:w.absoluteWeek,dayId:session.dayId,sets,loads:pct.sets.map(t=>t.load)});
    assert.equal(await fingerprint(current),before);
    }
    assert.deepEqual(weekly,plan.weeks.map(w=>w.audit.workingSets));
    assert.equal(ordinary,r.proposal.ordinaryWorkingSets);
    if(goal==='hypertrophy'){
        assert.equal(eligiblePercentageSlots,0,'pure hypertrophy fixture must not acquire strength roles');
        assert.equal(percentageWarmups,0,'hypertrophy roles retain their existing warmup policy');
    }else{
        assert.ok(eligiblePercentageSlots>0&&percentageWarmups>0,'powerbuilding fixture must exercise percentage warmup ramps');
    }
    assert.equal(state.warmupReceipts.length,warmupCount);
    assert.ok(state.warmupReceipts.every(r=>r.status==='performed'));
    assert.equal(percentageSets,r.proposal.percentageWorkingSets);
    assert.equal(state.finishedWorkouts.length,count);
    assert.equal(state.coachingReceipts.filter(r=>r.legacyPercentage).length,r.proposal.occurrences.length);
    assert.ok(state.plans[0].weeks.every(w=>w.status==='completed'));
    assert.ok(state.plans[0].calendar.entries.every(e=>e.status==='completed'));
    assert.deepEqual(state.plans[0].weeks.map(w=>w.sessions),plan.weeks.map(w=>w.sessions));
    assert.equal(calendarToday(state.plans[0],'2026-12-31').next,null);
    assert.equal(await fingerprint(current),before);
    if(goal==='both'){
        const recovered=await recoverLegacyPercentageShadow(capture,current,derived.contract,candidate,
            JSON.parse(JSON.stringify(await checkpoint())));
        assert.equal(recovered.status,'legacy_shadow_recovered',JSON.stringify(recovered));
        assert.deepEqual(recovered.workspace,state);
        console.log('LEGACY_PERCENTAGE_SHADOW_RECOVERY',JSON.stringify({commands:commands.length,
            workouts:state.finishedWorkouts.length,workingSets:state.coachingReceipts.reduce((n,r)=>n+r.sets.length,0)}));
    }
    const completion=await reviewLegacyPercentageCompletion(capture,current,derived.contract,candidate,state);
    assert.equal(completion.status,'legacy_percentage_completion_review',JSON.stringify(completion));
    assert.equal(completion.proposal.workouts,count);
    assert.equal(completion.proposal.workingSets,r.proposal.totalWorkingSets);
    assert.equal(completion.proposal.warmupSets,warmupCount);
    assert.equal(completion.proposal.occurrences.length,r.proposal.occurrences.length);
    assert.equal(completion.proposal.mayAdvanceBasis,false);
    assert.equal(completion.proposal.mayAutoApply,false);
    assert.ok(completion.proposal.blockers.includes('SHADOW_NOT_PRODUCTION_EVIDENCE'));
    assert.equal(deliberatelyMissedTarget,goal==='both');
    assert.equal(completion.proposal.occurrences.filter(o=>!o.successful).length,goal==='both'?1:0);
    assert.equal(completion.proposal.blockers.includes('UNSUCCESSFUL_PERCENTAGE_EFFORT_REVIEW_REQUIRED'),goal==='both');
    assert.ok(completion.proposal.blockers.includes('EXPLICIT_PROTOCOL_RENEWAL_REQUIRED'));
    assert.ok(completion.proposal.blockers.includes('PARTIAL_LEGACY_HISTORY_NOT_REPLAYED'));
    assert.ok(completion.proposal.blockers.includes('ADAPTED_PERCENTAGE_BUDGET_REVIEW_REQUIRED'));
    console.log('LEGACY_PERCENTAGE_COMPLETION',JSON.stringify({goal,workouts:completion.proposal.workouts,
        successful:completion.proposal.occurrences.filter(o=>o.successful).length,blockers:completion.proposal.blockers}));
    const renewalRequest={nextPlanId:'new-native-531',nextBlockId:'fresh-531-block',basisRevision:'initial-native-basis',
        asOf:Date.parse('2027-01-01T15:00:00Z'),
        choices:plan.weeks.at(-1).sessions.flatMap(s=>s.exercises.filter(e=>e.prescription.legacyPercentageReference).map(e=>{
            const r=e.prescription.legacyPercentageReference.reference;
            return {sourceSlotId:e.slotId,nextSlotId:'native-'+e.slotId,load:r.savedBasis.load,unit:r.savedBasis.unit};
        }))};
    const renew=request=>reviewLegacy531Renewal(capture,current,derived.contract,candidate,state,request);
    if(goal==='hypertrophy'){
        assert.equal((await renew(renewalRequest)).reason,'COMPLETE_TERMINAL_531_STRENGTH_WAVE_REQUIRED');
    }else{
        const failed=completion.proposal.occurrences.find(o=>!o.successful);
        assert.equal((await renew(renewalRequest)).reason,'FAILED_LEGACY_EFFORT_REQUIRES_REDUCED_BASIS');
        const adjusted=structuredClone(renewalRequest);
        adjusted.choices.find(c=>c.sourceSlotId===failed.source.slotId).load-=5;
        const increased=structuredClone(adjusted);increased.choices[0].load=205;
        assert.equal((await renew(increased)).reason,'EXPLICIT_NON_INCREASING_LEGACY_BASIS_REQUIRED');
        const preview=await renew(adjusted);
        assert.equal(preview.status,'legacy_531_renewal_review',JSON.stringify(preview));
        assert.equal(preview.proposal.mayAutoApply,false);
        assert.equal(preview.proposal.mayActivate,false);
        assert.equal(preview.proposal.lifts.length,adjusted.choices.length);
        for(const lift of preview.proposal.lifts){
            assert.equal(lift.weeks.length,4);
            assert.deepEqual(lift.weeks.map(w=>w.protocol.week),[1,2,3,4]);
            assert.equal(lift.weeks[3].protocol.deload,true);
            assert.ok(lift.weeks[3].targets.every(t=>!t.amrap));
            assert.ok(lift.weeks[2].targets.at(-1).load>lift.weeks[0].targets.at(-1).load);
            assert.equal(lift.proposedBasis,lift.previousBasis.load-(lift.failedEffort?5:0));
        }
        const constructionRequest={...adjusted,accessoryPolicy:'retain_source_productive_and_terminal'};
        const constructed=await reviewLegacy531WeekConstruction(capture,current,derived.contract,candidate,state,constructionRequest);
        assert.equal(constructed.status,'legacy_531_week_construction_review',JSON.stringify(constructed));
        assert.equal(constructed.proposal.mayActivate,false);
        assert.equal(constructed.proposal.weeks.length,4);
        const effortReview=await reviewLegacy531WeekConstruction(capture,current,derived.contract,candidate,state,
            {...constructionRequest,deloadAccessoryRirFloor:5});
        assert.equal(effortReview.status,'legacy_531_week_construction_review',JSON.stringify(effortReview));
        assert.deepEqual(effortReview.proposal.weeks.slice(0,3),constructed.proposal.weeks.slice(0,3));
        const lighter=effortReview.proposal.weeks[3],retained=constructed.proposal.weeks[3];
        assert.equal(lighter.workingSets,retained.workingSets);
        assert.equal(lighter.accessoryWorkingSets,retained.accessoryWorkingSets);
        assert.deepEqual(lighter.audit,retained.audit);
        assert.deepEqual(lighter.mainLiftChanges,retained.mainLiftChanges);
        assert.equal(lighter.accessoryEffortChanges.reduce((n,c)=>n+c.sets,0),lighter.accessoryWorkingSets);
        assert.ok(lighter.accessoryEffortChanges.every(c=>c.nextRir>=5&&c.nextRir>c.productiveRir&&c.nextRir>=c.sourceRir));
        const withoutEffort=w=>w.sessions.map(d=>({...d,exercises:d.exercises.map(e=>{
            const p=structuredClone(e.prescription);
            if(!p.percentageProtocol)delete p.rir;
            return {...e,prescription:p};
        })}));
        assert.deepEqual(withoutEffort(lighter),withoutEffort(retained));
        assert.ok(effortReview.proposal.blockers.includes('ACCESSORY_DELOAD_RUNTIME_LOAD_REVIEW_REQUIRED'));
        assert.equal(effortReview.proposal.mayActivate,false);
        assert.equal((await reviewLegacy531WeekConstruction(capture,current,derived.contract,candidate,state,
            {...constructionRequest,deloadAccessoryRirFloor:2})).reason,'INVALID_ACCESSORY_DELOAD_EFFORT_FLOOR');
        console.log('LEGACY_531_ACCESSORY_DELOAD_EFFORT',JSON.stringify({sets:lighter.accessoryWorkingSets,
            effort:lighter.accessoryEffortChanges.map(c=>[c.productiveRir,c.sourceRir,c.nextRir]),activationBlocked:true}));

        for(const next of constructed.proposal.weeks){
            const source=plan.weeks.find(w=>w.id===next.sourceWeekId);
            const ordinary=s=>s.flatMap(d=>d.exercises.filter(e=>!e.prescription.legacyPercentageReference&&!e.prescription.percentageProtocol));
            assert.deepEqual(ordinary(next.sessions),ordinary(source.sessions));
            assert.equal(next.accessoryWorkingSets,ordinary(source.sessions).reduce((n,e)=>n+e.sets,0));
            assert.equal(next.workingSets,next.previousWorkingSets+next.mainLiftChanges.reduce((n,c)=>n+c.to-c.from,0));
            assert.equal(next.audit.workingSets,next.workingSets);
            assert.equal(next.audit.status,'pass');
            for(const e of next.sessions.flatMap(d=>d.exercises).filter(e=>e.prescription.percentageProtocol)){
                const p=e.prescription,rows=p.percentageProtocol.rows;
                assert.equal(p.progressionSelection.reason,'AUTHORED_PERCENTAGE_PROTOCOL');
                assert.equal(p.progressionSelection.method,'percentage');
                assert.equal(p.percentageProtocol.week,next.week);
                assert.equal(e.sets,rows.length);
                assert.deepEqual(p.reps,[Math.min(...rows.map(t=>t.reps)),Math.max(...rows.map(t=>t.reps))]);
                assert.equal(p.rir,Math.min(...rows.map(t=>t.rir)));
                assert.equal(p.legacyPercentageReference,undefined);
                assert.equal(rows.some(t=>t.amrap),!next.deload);
            }
        }
        assert.equal((await reviewLegacy531WeekConstruction(capture,current,derived.contract,candidate,state,adjusted)).reason,
            'EXPLICIT_ACCESSORY_BASELINE_REQUIRED');
        // Test-only assembly; never publish this plan or promote shadow
        // receipts into native progression evidence. The native scheduler
        // must independently issue and complete every reviewed week.
        const nativePlan={id:adjusted.nextPlanId,revision:1,policyVersion:plan.policyVersion,kind:'program',
            preferences:structuredClone(plan.preferences),weeks:effortReview.proposal.weeks.map(w=>({
                id:adjusted.nextPlanId+':week:'+w.week,absoluteWeek:w.week,weekInBlock:w.week,
                blockId:adjusted.nextBlockId,phase:'strength_accumulation',status:'planned',
                protectedSlotIds:w.sessions.flatMap(d=>d.exercises.filter(e=>e.prescription.percentageProtocol).map(e=>e.slotId)),
                sessions:structuredClone(w.sessions),audit:structuredClone(w.audit),
                ...(w.accessoryRecoverySlotIds?{accessoryRecoverySlotIds:structuredClone(w.accessoryRecoverySlotIds)}:{})})),
            trainingMaxBases:preview.proposal.lifts.map(l=>({approved:true,planId:adjusted.nextPlanId,
                blockId:adjusted.nextBlockId,kind:'training_max',identity:l.identity,revision:adjusted.basisRevision,
                approvedAt:adjusted.asOf,load:l.proposedBasis,unit:l.unit}))};
        nativePlan.calendar=initializeCalendar(nativePlan).calendar;
        let native={revision:0,plans:[nativePlan],activeWorkout:null,coachingReceipts:[],finishedWorkouts:[]};
        const nativeWeekly=[],nativeMain=[],nativeWarmups=[],accessoryTransitions=[];
        const verifyAccessoryLoads=(before,issued,week)=>{
            for(const e of issued.filter(e=>!e.percentageProtocol)){
                const recovery=week.weekInBlock===4,restoring=week.weekInBlock===1&&week.absoluteWeek>1;
                if(!recovery&&!restoring)continue;
                const prior=before.coachingReceipts.filter(r=>r.identity.slotId===e.identity.slotId&&
                    r.identity.exerciseId===e.identity.exerciseId).sort((a,b)=>b.completedAt-a.completedAt);
                const productive=prior[restoring?1:0],work=e.targets.filter(t=>t.kind==='working');
                assert.equal(e.progressionContext.phase,recovery?'recovery':'strength_accumulation');
                assert.equal(e.progressionContext.rir,recovery?5:2);
                assert.ok(work.every(t=>t.load===(recovery?30:40)));
                assert.ok(productive.sets.every(s=>s.load===40));
                if(restoring)assert.ok(prior[0].sets.every(s=>s.load===30));
                accessoryTransitions.push({week:week.absoluteWeek,slot:e.identity.slotId,sets:work.length,
                    load:work[0].load,rir:e.progressionContext.rir,kind:recovery?'deload':'restore'});
            }
        };
        const earnedSlot=preview.proposal.lifts.find(l=>!l.failedEffort).identity.slotId;
        let extraProductiveReps=0;
        const nativeCount=nativePlan.weeks.reduce((n,w)=>n+w.sessions.length,0);
        for(let i=0;i<nativeCount;i++){
            const date=addCalendarDays('2027-01-02',Math.floor(i/4)*7+[0,1,3,5][i%4]);
            const active=native.plans[0],next=calendarToday(active,date).next;
            const week=active.weeks.find(w=>w.id===next.weekId),session=week.sessions.find(d=>d.dayId===next.dayId);
            const equipment=session.exercises.map(e=>{
                const lift=preview.proposal.lifts.find(l=>l.identity.slotId===e.slotId);
                const ref=plan.weeks.at(-1).sessions.flatMap(s=>s.exercises)
                    .find(e=>e.slotId===lift?.sourceSlotId)?.prescription.legacyPercentageReference?.reference;
                return lift?{slotId:e.slotId,gymId:lift.identity.gymId,equipmentInstanceId:lift.identity.equipmentInstanceId,
                    attachmentId:lift.identity.attachmentId,inventory:ref.inventory}:
                    {slotId:e.slotId,gymId:'fixture-gym',equipmentInstanceId:'fixture-'+e.exerciseId,attachmentId:'none',
                    inventory:{kind:'grid',unit:'lb',minimum:5,maximum:300,increment:5},calibrationLoad:40};
            });
            const started=await startScheduledWorkout(native,{expectedWorkspaceRevision:native.revision,expectedPlanRevision:active.revision,
                planId:active.id,sessionId:next.id,workoutId:'native-renewal-'+i,today:date,issuedAt:Date.parse(date+'T15:00:00Z'),equipment});
            assert.equal(started.status,'training_ready',JSON.stringify({i,reason:started.reason,detail:started.detail}));
            verifyAccessoryLoads(native,started.workspace.activeWorkout.issuance.exercises,week);
            native=started.workspace;
            const issued=native.activeWorkout.issuance.exercises;
            for(const e of issued.filter(e=>e.percentageProtocol)){
                const lift=preview.proposal.lifts.find(l=>l.identity.slotId===e.identity.slotId),expected=lift.weeks[week.weekInBlock-1].targets;
                const working=e.targets.filter(t=>t.kind==='working');
                assert.deepEqual(working.map(t=>[t.load,t.reps,t.rir,t.amrap]),expected.map(t=>[t.load,t.reps,t.rir,t.amrap]));
                nativeMain.push({week:week.weekInBlock,slot:e.identity.slotId,top:Math.max(...working.map(t=>t.load))});
            }
            const apply=(type,extra={})=>{
                const live=native.activeWorkout,event={id:'native-event-'+(live.revision+1),workoutId:live.workoutId,
                    expectedRevision:live.revision,type,at:Math.max(live.lastEventAt+35000,live.timer?.deadline??0),...extra};
                const applied=applyScheduledWorkoutEvent(native,{expectedWorkspaceRevision:native.revision,today:date,event});
                assert.equal(applied.status,'training_ready',JSON.stringify({i,reason:applied.reason,detail:applied.detail}));
                native=applied.workspace;
            };
            for(const row of [...native.activeWorkout.rows]){
                // One lift deliberately exceeds the AMRAP minimum at
                // prescribed reserve; other lifts perform only targets.
                const extra=row.kind==='working'&&row.identity.slotId===earnedSlot&&row.issuedTarget.amrap===true?5:0;
                extraProductiveReps+=extra;
                apply('complete',{rowId:row.id,actual:{load:row.issuedTarget.load,
                    reps:row.issuedTarget.reps+extra,rir:row.issuedTarget.rir,unit:row.issuedTarget.unit}});
            }
            apply('finish');
            const receipts=native.coachingReceipts.filter(r=>r.workoutId==='native-renewal-'+i);
            assert.equal(receipts.length,session.exercises.length);
            const working=receipts.reduce((n,r)=>n+r.sets.length,0);
            assert.equal(working,session.exercises.reduce((n,e)=>n+e.sets,0));
            nativeWeekly[week.weekInBlock-1]=(nativeWeekly[week.weekInBlock-1]??0)+working;
            nativeWarmups[week.weekInBlock-1]=(nativeWarmups[week.weekInBlock-1]??0)+
                native.warmupReceipts.filter(r=>r.workoutId==='native-renewal-'+i).length;
        }
        assert.deepEqual(nativeWeekly,constructed.proposal.weeks.map(w=>w.workingSets));
        assert.equal(extraProductiveReps,15);
        assert.deepEqual(nativeWarmups,constructed.proposal.weeks.map(w=>w.knownWarmups));
        assert.equal(native.finishedWorkouts.length,nativeCount);
        assert.ok(native.plans[0].weeks.every(w=>w.status==='completed'));
        assert.equal(native.coachingReceipts.filter(r=>r.percentageProtocol).length,nativeCount);
        assert.ok(native.coachingReceipts.every(r=>!r.legacyPercentage));
        for(const waveNumber of [2,3]){
        // Native receipts, not the legacy shadow, must decide whether
        // the second native wave has earned a training-max increase.
        const nextWave=structuredClone(native.plans[0]),nextBlock='native-wave-'+waveNumber;
        const previousBlock=nextWave.weeks.at(-1).blockId,priorCount=nextWave.weeks.length;
        const datePrefix=waveNumber===2?'2027-02':'2027-03';
        const asOf=Date.parse(datePrefix+'-01T15:00:00Z'),basisRevision='native-basis-'+waveNumber;
        const newWeeks=nextWave.weeks.slice(-4).map((old,i)=>{
            const w=structuredClone(old);w.id=nextWave.id+':week:'+(i+priorCount+1);
            w.absoluteWeek=i+priorCount+1;w.blockId=nextBlock;w.status='planned';
            for(const e of w.sessions.flatMap(s=>s.exercises))if(e.prescription.percentageProtocol)
                e.prescription.percentageProtocol=compilePercentagePrescription({...e.prescription.percentageProtocol,blockId:nextBlock});
            return w;
        });
        nextWave.weeks.push(...newWeeks);
        const futureCalendar=initializeCalendar({...nextWave,calendar:undefined,
            weeks:nextWave.weeks.map(w=>({...w,status:'planned'}))}).calendar;
        nextWave.calendar.entries.push(...futureCalendar.entries.slice(priorCount*4));
        const renewalReviews=[];
        for(const lift of preview.proposal.lifts){
            const req={action:'advance',blockId:nextBlock,predecessorBlockId:previousBlock,
                identity:lift.identity,revision:basisRevision,asOf,
                unit:lift.unit,increment:5};
            const reviewed=reviewTrainingMax({workspace:native,plan:nextWave,request:req});
            assert.equal(reviewed.status,'training_max_review',JSON.stringify(reviewed));
            const earned=lift.identity.slotId===earnedSlot;
            assert.equal(reviewed.evidence.reason,earned?'TRAINING_MAX_EARNED_INCREMENT':'TRAINING_MAX_HOLD_CAPACITY');
            const previous=lift.proposedBasis+(earned?(waveNumber-2)*5:0);
            assert.equal(reviewed.evidence.previousBasis.load,previous);
            assert.equal(reviewed.basis.load,previous+(earned?5:0));
            assert.equal(reviewTrainingMax({workspace:native,plan:nextWave,request:{...req,increment:20}}).reason,
                'BOUNDED_TRAINING_MAX_INCREMENT_REQUIRED');
            assert.equal(reviewed.mayAutoApply,false);
            assert.equal(reviewed.evidence.samples.length,4);
            assert.equal(reviewed.evidence.samples[3].estimated1RM,null);
            const missing={...native,finishedWorkouts:native.finishedWorkouts.filter(w=>w.workoutId!==reviewed.evidence.samples[0].workoutId)};
            const kept=reviewTrainingMax({workspace:missing,plan:nextWave,request:req});
            assert.deepEqual([kept.evidence?.reason,kept.evidence?.refused,kept.basis?.load],['TRAINING_MAX_CARRIED_AFTER_BLOCK','EXACT_COMPLETED_PROTOCOL_REPLAY_REQUIRED',previous]);
            renewalReviews.push({slot:lift.identity.slotId,previous,next:reviewed.basis.load,
                ceiling:reviewed.evidence.supportedTrainingMax,reason:reviewed.evidence.reason});
        }
        console.log('LEGACY_531_NATIVE_ADVANCEMENT',JSON.stringify({waveNumber,lifts:renewalReviews}));
        // Use the real atomic operation for construction, calendar
        // extension and all four training-max registrations. The
        // manually assembled nextWave above is an independent oracle
        // for the progression decisions, never assigned to the workspace.
        const priorWeeks=structuredClone(native.plans[0].weeks),priorReceipts=structuredClone(native.coachingReceipts);
        const active=native.plans[0];
        const wave={blockId:nextBlock,revision:basisRevision,asOf,
            choices:preview.proposal.lifts.map(l=>({slotId:l.identity.slotId,increment:5})),
            constraints:{catalog:derived.contract.catalog,equipment:derived.contract.equipment,
                excludedExerciseIds:derived.contract.excludedExerciseIds,allowBodyweight:derived.contract.allowBodyweight,
                weekDays:constructed.proposal.weeks.map(w=>derived.contract.weekContracts[
                    plan.weeks.findIndex(x=>x.id===w.sourceWeekId)].days)}};
        const operation={operation:'renew_531_wave',expectedWorkspaceRevision:native.revision,
            sourcePlanId:active.id,expectedPlanRevision:active.revision,targetPolicyVersion:active.policyVersion,wave};
        const reviewed=await reviewPlanOperation(native,operation);
        assert.equal(reviewed.status,'operation_review',JSON.stringify(reviewed));
        assert.deepEqual(reviewed.proposal.transition.reviews.map(r=>r.basis.load),renewalReviews.map(r=>r.next));
        assert.equal(reviewed.proposal.transition.appendedWeekIds.length,4);
        assert.equal(reviewed.proposal.plan.trainingMaxBases.length,active.trainingMaxBases.length+4);
        const refused=await applyPlanOperation(native,reviewed,{accepted:true,fingerprint:'invalid'});
        assert.notEqual(refused.status,'operation_applied_for_persistence');
        const stale={...native,revision:native.revision+1};
        assert.equal((await applyPlanOperation(stale,reviewed,{accepted:true,fingerprint:reviewed.approvalFingerprint})).reason,'STALE_REVIEW');
        if(waveNumber===2){
            const tight=structuredClone(operation);tight.wave.constraints.weekDays[0][0].maximumSeconds=500;
            assert.equal((await reviewPlanOperation(native,tight)).reason,'WAVE_APPEND_UNRESOLVED');
            const missing={...native,finishedWorkouts:native.finishedWorkouts.slice(1)};
            assert.equal((await reviewPlanOperation(missing,operation)).detail.reason,'EXACT_WAVE_WORKOUT_REPLAY_REQUIRED');
        }
        const applied=await applyPlanOperation(native,reviewed,{accepted:true,fingerprint:reviewed.approvalFingerprint});
        assert.equal(applied.status,'operation_applied_for_persistence',JSON.stringify(applied));
        native=applied.workspace;
        console.log('LEGACY_531_ATOMIC_RENEWAL',JSON.stringify({waveNumber,appendedWeeks:4,registeredBases:4,
            priorWeeks:priorCount,workingSets:reviewed.proposal.plan.weeks.slice(-4).map(w=>w.audit.workingSets)}));
        assert.deepEqual(native.plans[0].weeks.slice(0,priorCount),priorWeeks);
        assert.deepEqual(native.coachingReceipts,priorReceipts);
        const secondWeekly=[],secondMain=[],secondWarmups=[];
        for(let i=0;i<nativeCount;i++){
            const date=addCalendarDays(datePrefix+'-02',Math.floor(i/4)*7+[0,1,3,5][i%4]);
            const active=native.plans[0],next=calendarToday(active,date).next;
            const week=active.weeks.find(w=>w.id===next.weekId),session=week.sessions.find(d=>d.dayId===next.dayId);
            const equipment=session.exercises.map(e=>{
                const lift=preview.proposal.lifts.find(l=>l.identity.slotId===e.slotId);
                const ref=plan.weeks.at(-1).sessions.flatMap(s=>s.exercises)
                    .find(e=>e.slotId===lift?.sourceSlotId)?.prescription.legacyPercentageReference?.reference;
                return lift?{slotId:e.slotId,gymId:lift.identity.gymId,equipmentInstanceId:lift.identity.equipmentInstanceId,
                    attachmentId:lift.identity.attachmentId,inventory:ref.inventory}:
                    {slotId:e.slotId,gymId:'fixture-gym',equipmentInstanceId:'fixture-'+e.exerciseId,attachmentId:'none',
                    inventory:{kind:'grid',unit:'lb',minimum:5,maximum:300,increment:5},calibrationLoad:40};
            });
            const workoutId='native-wave-'+waveNumber+'-'+i;
            const startRequest={expectedWorkspaceRevision:native.revision,expectedPlanRevision:active.revision,
                planId:active.id,sessionId:next.id,workoutId,today:date,issuedAt:Date.parse(date+'T15:00:00Z'),equipment};
            if(week.weekInBlock===1){
                const refused=startScheduledWorkout(native,startRequest);
                assert.equal(refused.reason,'ACCESSORY_RESTORATION_APPROVAL_REQUIRED',JSON.stringify(refused));
                for(const b of equipment.filter(b=>!preview.proposal.lifts.some(l=>l.identity.slotId===b.slotId))){
                    const rows=native.coachingReceipts.filter(r=>r.identity.slotId===b.slotId)
                        .sort((a,b)=>b.completedAt-a.completedAt);
                    assert.equal(rows[0].progressionContext.phase,'recovery');
                    b.restoration={approved:true,recoveryReceiptId:rows[0].receiptId,productiveReceiptId:rows[1].receiptId};
                }
                const {createBrowserTrainingController}=await import('./browser-training-controller.mjs');
                const beforePreview=structuredClone(native),controller=createBrowserTrainingController({read:async()=>structuredClone(native),compareAndSwap:async()=>{throw Error('review only');}});
                const unapproved=structuredClone(startRequest);for(const b of unapproved.equipment)delete b.restoration;
                const projected=await controller.reviewStart(unapproved);
                assert.equal(projected.status,'workout_start_review',JSON.stringify({reason:projected.reason,detail:projected.detail}));
                const restored=equipment.filter(b=>b.restoration);
                assert.equal(projected.waveRestorationReviews.length,restored.length);
                for(const b of restored){
                    const r=projected.waveRestorationReviews.find(r=>r.slotId===b.slotId);
                    assert.equal(r.productive.receiptId,b.restoration.productiveReceiptId);
                    assert.equal(r.recovery.receiptId,b.restoration.recoveryReceiptId);
                    assert.deepEqual(projected.request.equipment.find(x=>x.slotId===b.slotId).restoration,b.restoration);
                }
                assert.deepEqual(native,beforePreview);
                const explicit=startScheduledWorkout(native,startRequest);
                assert.equal(explicit.status,'training_ready');
                assert.deepEqual(projected.rows,explicit.workspace.activeWorkout.rows);
                console.log('NATIVE_WAVE_ACCESSORY_RESTORATION_PREVIEW',JSON.stringify({waveNumber,workoutId,slots:restored.length,exactReceipts:true,exactTargets:true,immutable:true}));
                // Development-only handoff to the dedicated mounted test.
                // This snapshot contains exclusively generated test data and
                // actual scheduled predecessor completions, never user data.
                if(waveNumber===2&&i===0&&process.env.PURSUIT_WAVE_RESTORATION_FIXTURE){
                    const {writeFile}=await import('node:fs/promises');
                    await writeFile(process.env.PURSUIT_WAVE_RESTORATION_FIXTURE,JSON.stringify({
                        workspace:native,request:unapproved,expected:projected.waveRestorationReviews,
                        expectedWorking:projected.rows.filter(r=>r.kind==='working').map(r=>({identity:r.identity,target:r.target}))
                    }));
                }
                if(i===0){
                    const damaged=structuredClone(native),selected=equipment.find(b=>b.restoration);
                    const receipt=damaged.coachingReceipts.find(r=>r.receiptId===selected.restoration.recoveryReceiptId);
                    receipt.sets[0].rir=0;
                    assert.equal(startScheduledWorkout(damaged,startRequest).reason,'ACCESSORY_RECOVERY_REASSESSMENT_REQUIRED');
                    const actualFailure=structuredClone(native);
                    const original=actualFailure.finishedWorkouts.find(w=>w.workoutId===receipt.workoutId);
                    const row=original.rows.find(r=>r.kind==='working'&&r.identity.slotId===selected.slotId);
                    const changed=structuredClone(original);
                    const completed=changed.events.find(e=>e.type==='complete'&&e.rowId===row.id);
                    completed.actual.rir=0;
                    const replay=restoreWorkout(changed);
                    assert.equal(replay.status,'session_ready');
                    actualFailure.finishedWorkouts=actualFailure.finishedWorkouts.map(w=>w.workoutId===original.workoutId?replay.state:w);
                    const rebuilt=workoutReceipts(replay.state).receipts;
                    actualFailure.coachingReceipts=actualFailure.coachingReceipts.map(r=>r.workoutId===original.workoutId?
                        rebuilt.find(x=>x.receiptId===r.receiptId):r);
                    assert.equal(startScheduledWorkout(actualFailure,startRequest).reason,'ACCESSORY_RECOVERY_REASSESSMENT_REQUIRED');
                }
            }
            const started=await startScheduledWorkout(native,startRequest);
            assert.equal(started.status,'training_ready',JSON.stringify({i,reason:started.reason,detail:started.detail}));
            verifyAccessoryLoads(native,started.workspace.activeWorkout.issuance.exercises,week);
            native=started.workspace;
            for(const e of native.activeWorkout.issuance.exercises.filter(e=>e.percentageProtocol)){
                const review=renewalReviews.find(r=>r.slot===e.identity.slotId);
                assert.equal(e.percentageBasis.load,review.next);
                assert.equal(e.percentageBasis.blockId,nextBlock);
                assert.equal(e.percentageProtocol.week,week.weekInBlock);
                const work=e.targets.filter(t=>t.kind==='working');
                assert.deepEqual(work.map(t=>t.load),e.percentageProtocol.rows.map(t=>
                    Math.floor(review.next*t.permille/5000)*5),'each issued load must floor to actual fixture equipment');
                secondMain.push({week:week.weekInBlock,slot:e.identity.slotId,basis:review.next,
                    top:Math.max(...work.map(t=>t.load))});
            }
            const apply=(type,extra={})=>{
                const live=native.activeWorkout,event={id:'second-event-'+(live.revision+1),workoutId:live.workoutId,
                    expectedRevision:live.revision,type,at:Math.max(live.lastEventAt+35000,live.timer?.deadline??0),...extra};
                const result=applyScheduledWorkoutEvent(native,{expectedWorkspaceRevision:native.revision,today:date,event});
                assert.equal(result.status,'training_ready',JSON.stringify({i,reason:result.reason,detail:result.detail}));
                native=result.workspace;
            };
            for(const row of [...native.activeWorkout.rows])apply('complete',{rowId:row.id,actual:{
                load:row.issuedTarget.load,reps:row.issuedTarget.reps+(waveNumber===2&&row.kind==='working'&&row.identity.slotId===earnedSlot&&row.issuedTarget.amrap===true?5:0),
                rir:row.issuedTarget.rir,unit:row.issuedTarget.unit}});
            apply('finish');
            const working=native.coachingReceipts.filter(r=>r.workoutId===workoutId).reduce((n,r)=>n+r.sets.length,0);
            assert.equal(working,session.exercises.reduce((n,e)=>n+e.sets,0));
            secondWeekly[week.weekInBlock-1]=(secondWeekly[week.weekInBlock-1]??0)+working;
            secondWarmups[week.weekInBlock-1]=(secondWarmups[week.weekInBlock-1]??0)+
                native.warmupReceipts.filter(r=>r.workoutId===workoutId).length;
        }
        assert.deepEqual(secondWeekly,nativeWeekly);
        assert.deepEqual(native.plans[0].weeks.slice(0,priorCount),priorWeeks);
        assert.deepEqual(native.coachingReceipts.slice(0,priorReceipts.length),priorReceipts);
        assert.equal(native.finishedWorkouts.length,nativeCount*waveNumber);
        assert.ok(native.plans[0].weeks.every(w=>w.status==='completed'));
        for(const previous of nativeMain){
            const next=secondMain.find(x=>x.slot===previous.slot&&x.week===previous.week);
            assert.ok(next.top>=previous.top);
            if(previous.slot!==earnedSlot)assert.equal(next.top,previous.top);
        }
        // 205 lb TM is genuine advancement even though all 5 lb grid
        // top sets still floor to the same physical weights.
        assert.deepEqual(secondMain.filter(x=>x.slot===earnedSlot).map(x=>x.basis),Array(4).fill(200+(waveNumber-1)*5));
        assert.deepEqual(secondMain.filter(x=>x.slot===earnedSlot).map(x=>x.top),waveNumber===2?[170,180,190,120]:[175,185,195,125]);
        assert.ok(secondMain.filter(x=>x.slot===earnedSlot).every(x=>x.top===nativeMain.find(y=>y.slot===x.slot&&y.week===x.week).top+(waveNumber===2?0:5)));
        console.log('LEGACY_531_SUCCESSIVE_WAVE_RUNTIME',JSON.stringify({waveNumber,workouts:native.finishedWorkouts.length,
            weekly:secondWeekly,warmups:secondWarmups,main:secondMain,productionWrite:false}));

        }
        assert.equal(accessoryTransitions.filter(t=>t.kind==='deload').reduce((n,t)=>n+t.sets,0),37*3);
        assert.equal(accessoryTransitions.filter(t=>t.kind==='restore').reduce((n,t)=>n+t.sets,0),39*2);
        console.log('LEGACY_531_ACCESSORY_RECOVERY_RUNTIME',JSON.stringify({deloadSets:111,restoredSets:78,
            transitions:accessoryTransitions,productionWrite:false}));
        console.log('LEGACY_531_NATIVE_RUNTIME',JSON.stringify({workouts:nativeCount,weekly:nativeWeekly,warmups:nativeWarmups,
            main:nativeMain,productionWrite:false}));
        console.log('LEGACY_531_WEEK_CONSTRUCTION',JSON.stringify(constructed.proposal.weeks.map(w=>({
            week:w.week,previous:w.previousWorkingSets,working:w.workingSets,accessory:w.accessoryWorkingSets,
            warmups:w.knownWarmups,days:w.audit.days.map(d=>d.seconds)}))));
        console.log('LEGACY_531_RENEWAL_PREVIEW',JSON.stringify({lifts:preview.proposal.lifts.map(l=>({
            sourceSlotId:l.sourceSlotId,basis:l.proposedBasis,failedEffort:l.failedEffort,
            weeklyTopLoads:l.weeks.map(w=>Math.max(...w.targets.map(t=>t.load)))})),activationBlocked:true}));
    }
    const tampered=structuredClone(state);
    tampered.coachingReceipts.find(r=>r.legacyPercentage).sets[0].load+=5;
    assert.equal((await reviewLegacyPercentageCompletion(capture,current,derived.contract,candidate,tampered)).reason,
        'SHADOW_PERSISTED_RECEIPT_MISMATCH');
    const incomplete=structuredClone(state);incomplete.finishedWorkouts.pop();
    assert.equal((await reviewLegacyPercentageCompletion(capture,current,derived.contract,candidate,incomplete)).reason,
        'COMPLETE_SUFFIX_REPLAY_REQUIRED');
    assert.equal(await fingerprint(current),before);
    console.log('LEGACY_PERCENTAGE_SCHEDULED_SHADOW',JSON.stringify({goal,workouts:count,weekly,ordinary,percentageSets,warmupCount,percentageWarmups,eligiblePercentageSlots,maxSeconds,observed}));
    console.log('LEGACY_PERCENTAGE_CANDIDATE',JSON.stringify({weeks:plan.weeks.length,
        sets:plan.weeks.map(w=>w.audit.workingSets),references:r.proposal.occurrences.length,activationBlocked:true}));
    console.log('LEGACY_PERCENTAGE_SUFFIX',JSON.stringify({weeks:r.proposal.mapping.map(m=>[m.absoluteWeek,m.legacyWeekIndex]),
        occurrences:r.proposal.occurrences.length,percentageSets:r.proposal.percentageWorkingSets,ordinarySets:r.proposal.ordinaryWorkingSets,
        totalSets:r.proposal.totalWorkingSets}));
});
