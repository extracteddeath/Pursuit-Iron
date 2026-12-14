import {compileTechnique} from './technique-policy.mjs';
import {openAmplifierSuspensions} from './exercise-effectiveness.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {EXERCISES} from '../modules/next-engine/exercise-db.js';
import {compileAutomaticIntent} from './automatic-intent.mjs';
import {continuousPreset} from './continuous-policy.mjs';
import {selectCoachPhase,compileCoachPhase,auditCoachPhase} from './coach-phase.mjs';
import {reviewContinuousRenewal} from './continuous-renewal.mjs';
import {reviewPlanOperation,applyPlanOperation,fingerprint} from './plan-operations.mjs';
import {calendarToday} from './training-calendar.mjs';
import {startScheduledWorkout,applyScheduledWorkoutEvent} from './scheduled-workout.mjs';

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
const accept=(w,r)=>applyPlanOperation(w,r,{accepted:true,fingerprint:r.approvalFingerprint});
function receipts(plan){
    return plan.weeks.flatMap((w,i)=>w.sessions.flatMap(s=>s.exercises.map(e=>({
        planId:plan.id,weekId:w.id,dayId:s.dayId,identity:{slotId:e.slotId,exerciseId:e.exerciseId},
        receiptId:w.id+':'+e.slotId,verified:true,completed:true,completedAt:1000+i*100,
        plannedWorkingSets:e.sets,sets:Array.from({length:e.sets},(_,j)=>({position:j+1,
            status:'performed',load:100,reps:e.prescription.reps[0],rir:e.prescription.rir}))
    }))));
}
async function start(simulatedCompletion=true,restChoice=null){
    const compiled=compileAutomaticIntent(input());
    assert.equal(compiled.status,'automatic_intent_compiled');
    compiled.contract.phases[0].doseCurve={entryPermille:850,exitPermille:850};
    if(restChoice){
        const visit=compiled.contract.phases[0].visits.find(v=>v.dayId===restChoice.dayId&&v.exerciseId===restChoice.exerciseId);
        assert.ok(visit&&visit.role==='hypertrophy_isolation');
        Object.assign(visit,{reviewedRestSeconds:120,restSeconds:120});
    }
    const w={revision:0,plans:[]};
    const r=await reviewPlanOperation(w,{operation:'create_continuous',expectedWorkspaceRevision:0,
        targetPolicyVersion:'rewrite-v1',newPlanId:'p1',preferences,
        configuration:continuousPreset('auto_coach').configuration,
        ...(!simulatedCompletion?{calendar:{mode:'flexible'}}:{}),
        construction:{kind:'explicit',preferences,input:compiled.contract}});
    assert.equal(r.status,'operation_review',JSON.stringify(r.detail));
    const applied=await accept(w,r);
    assert.equal(applied.status,'operation_applied_for_persistence');
    const result=applied.workspace,p=result.plans[0];
    if(simulatedCompletion){
        for(const w of p.weeks)w.status='completed';
        result.coachingReceipts=receipts(p);
    }
    return result;
}
const nextRequest=w=>{
    const t=input();t.phases[0].id='next';
    // Caller-supplied phase, weeks and anchors deliberately disagree.
    // The coach selects the correct phase and exposures from the source.
    t.phases[0].phase='peak';t.phases[0].weeks=1;t.phases[0].anchors=[];
    return {operation:'advance_continuous',expectedWorkspaceRevision:w.revision,sourcePlanId:'p1',
        expectedPlanRevision:w.plans[0].revision,targetPolicyVersion:'rewrite-v1',
        predecessorWeekId:w.plans[0].weeks.at(-1).id,coachAction:'review_next_phase',asOf:3000,
        construction:{kind:'automatic',preferences,input:t}};
};
test('coach selects and constructs a strength block from actual high-volume ULPPL evidence',async()=>{
    const w=await start(),before=structuredClone(w);
    const r=await reviewPlanOperation(w,nextRequest(w));
    assert.equal(r.status,'operation_review',JSON.stringify(r.detail));
    assert.equal(r.proposal.transition.phaseSelection.nextPhase,'strength_accumulation');
    assert.equal(r.proposal.transition.phaseSelection.weeks,3);
    const old=w.plans[0].weeks.at(-1),newWeeks=r.proposal.plan.weeks.slice(4);
    assert.equal(newWeeks.length,3);
    assert.ok(newWeeks.every(x=>x.phase==='strength_accumulation'&&x.audit.status==='pass'));
    const get=w=>w.sessions.flatMap(s=>s.exercises).filter(e=>e.prescription.role.endsWith('_strength'));
    assert.ok(newWeeks.every(x=>get(x).length===4));
    assert.ok(newWeeks.every(x=>x.audit.workingSets>=old.audit.workingSets*.65));
    assert.ok(newWeeks.every(x=>x.sessions.flatMap(s=>s.exercises).every(e=>e.sets>=2)));
    assert.ok(get(newWeeks[0]).find(e=>e.exerciseId==='barbell_bench').prescription.reps[1]<
        get(old).find(e=>e.exerciseId==='barbell_bench').prescription.reps[1]||
        get(newWeeks[0]).find(e=>e.exerciseId==='barbell_bench').prescription.reps[0]<
        get(old).find(e=>e.exerciseId==='barbell_bench').prescription.reps[0]);
    const applied=await accept(w,r);
    assert.equal(applied.status,'operation_applied_for_persistence');
    assert.deepEqual(applied.workspace.plans[0].weeks.slice(0,4),old===undefined?[]:w.plans[0].weeks);
    assert.deepEqual(w,before);
    // Use an actual generated shared accessory to check the policy
    // independently of the optimizer's optional roster choice.
    const source=structuredClone(w),exit=source.plans[0].weeks.at(-1);
    const shared=exit.sessions.flatMap(d=>d.exercises.map(e=>({dayId:d.dayId,e}))).find(({dayId,e})=>
        e.prescription.role==='hypertrophy_isolation'&&!e.prescription.advancedTechnique&&
        e.prescription.progressionSelection?.source!=='manual'&&
        newWeeks.some(n=>n.sessions.find(d=>d.dayId===dayId)?.exercises.some(x=>x.exerciseId===e.exerciseId)));
    assert.ok(shared);
    shared.e.prescription.restSeconds=120;
    shared.e.prescription.restAdjustment={policyVersion:'reviewed-accessory-rest-v1',referenceSeconds:90,source:'explicit_review'};
    const compiledRest=compileCoachPhase({plan:source.plans[0],receipts:source.coachingReceipts,asOf:3000,
        template:nextRequest(source).construction.input});
    assert.equal(compiledRest.status,'phase_compiled',JSON.stringify(compiledRest));
    assert.equal(compiledRest.evidence.reviewedRestChoices[0].restSeconds,120);
    const options=compileAutomaticIntent(compiledRest.input);
    assert.equal(options.status,'automatic_intent_compiled',JSON.stringify(options));
    const visit=options.contract.phases[0].visits.find(v=>v.dayId===shared.dayId&&v.exerciseId===shared.e.exerciseId);
    assert.equal(visit.reviewedRestSeconds,120);
    assert.equal(visit.restSeconds,120);
    assert.ok(visit.activeSeconds>=shared.e.activeSeconds);
    assert.equal(auditCoachPhase(newWeeks,compiledRest.evidence,exit).reason,'PHASE_REVIEWED_REST_CHANGED');
    const changedPhase=structuredClone(newWeeks);
    for(const n of changedPhase)for(const d of n.sessions)for(const e of d.exercises)
        if(d.dayId===shared.dayId&&e.exerciseId===shared.e.exerciseId){
            e.prescription.restSeconds=120;e.prescription.restAdjustment=structuredClone(shared.e.prescription.restAdjustment);
            e.activeSeconds=Math.max(e.activeSeconds,Math.ceil(shared.e.activeSeconds*Math.max(1,e.prescription.reps[1]/shared.e.prescription.reps[1])));
            e.setupSeconds=Math.max(e.setupSeconds,shared.e.setupSeconds);
        }
    assert.equal(auditCoachPhase(changedPhase,compiledRest.evidence,exit).status,'phase_audit_pass');
    console.log('COACH_PHASE_VOLUME',JSON.stringify({previous:old.audit.workingSets,next:newWeeks.map(x=>x.audit.workingSets)}));
});
test('coach phase choice refuses premature, stale, interrupted, unapproved or delegated-off transitions',async()=>{
    const w=await start(),p=w.plans[0],review=(plan=p,rows=w.coachingReceipts)=>selectCoachPhase({plan,receipts:rows,asOf:3000});
    assert.equal(review().status,'phase_selection_ready');
    const early=structuredClone(p);early.weeks.pop();
    assert.equal(review(early).reason,'MINIMUM_PHASE_DURATION_NOT_MET');
    const disabled=structuredClone(p);disabled.continuous.permissions.phase=false;
    assert.equal(review(disabled).reason,'COACH_PHASE_PERMISSION_REQUIRED');
    const unapproved=structuredClone(p);delete unapproved.preferences.phaseStrategy;
    assert.equal(review(unapproved).reason,'REVIEWED_PHASE_STRATEGY_REQUIRED');
    const interrupted=structuredClone(w.coachingReceipts);interrupted.at(-1).sets[0].interrupted=true;
    assert.equal(review(p,interrupted).reason,'PHASE_TRANSITION_EVIDENCE_REQUIRED');
    const miss=structuredClone(w.coachingReceipts);miss.at(-1).sets[0].reps=1;miss.at(-1).sets[0].rir=0;
    assert.equal(review(p,miss).reason,'PHASE_TRANSITION_EVIDENCE_REQUIRED');
    const chronology=structuredClone(w.coachingReceipts);chronology.at(-1).completedAt=1100;
    const refused=review(p,chronology);
    assert.equal(refused.reason,'PHASE_RECEIPT_CHRONOLOGY_CONFLICT');
    assert.equal(refused.detail.reason,'PRODUCTIVE_RECEIPT_CHRONOLOGY_CONFLICT');
    assert.deepEqual(refused.detail.recommendations,[]);
    const workspace=structuredClone(w);workspace.coachingReceipts=chronology;
    const operation=await reviewPlanOperation(workspace,nextRequest(workspace));
    assert.equal(operation.status,'operation_unresolved');
    assert.equal(operation.reason,'COACH_PHASE_UNRESOLVED');
    assert.equal(operation.detail.reason,'PHASE_RECEIPT_CHRONOLOGY_CONFLICT');
    assert.equal(operation.proposal,null);
});


test('automatic phase rotation restores pre-peak anchor sets and cannot ratchet them downward each cycle',()=>{
    // Deterministic completed-week fixture; independent of search and
    // workout replay. The operation-level generation test above covers
    // the shared constructive authority.
    const makeWeek=(i,blockId,phase,sets,weekInBlock)=>({id:'rotation:'+i,absoluteWeek:i,
        blockId,phase,weekInBlock,status:'completed',protectedSlotIds:[],
        sessions:[{dayId:'upper',intent:'upper',exercises:[
            {exerciseId:'barbell_bench',slotId:'upper:barbell_bench',sets,
                prescription:{role:'primary_strength',reps:[3,5],rir:phase==='peak'?4:2}},
            {exerciseId:'db_curl',slotId:'upper:db_curl',sets:3,
                prescription:{role:'hypertrophy_isolation',reps:[10,15],rir:2}}]}]});
    const plan={id:'rotation',revision:1,preferences:structuredClone(preferences),
        continuous:continuousPreset('auto_coach').configuration,weeks:[]};
    for(let cycle=0;cycle<3;cycle++){
        const offset=plan.weeks.length;
        plan.weeks.push(...Array.from({length:3},(_,j)=>makeWeek(offset+j+1,'s'+cycle,'strength_accumulation',4,j+1)),
            ...Array.from({length:2},(_,j)=>makeWeek(offset+j+4,'p'+cycle,'peak',3,j+1)));
        const asOf=10000,rows=receipts(plan),exit=plan.weeks.at(-1);
        const selected=selectCoachPhase({plan,receipts:rows,asOf});
        assert.equal(selected.status,'phase_selection_ready',JSON.stringify(selected));
        assert.equal(selected.nextPhase,'hypertrophy_accumulation');
        assert.equal(selected.productiveAnchorWeekId,plan.weeks.at(-3).id);
        assert.equal(selected.requiredAnchors[0].sets,4);
        const compiled=compileCoachPhase({plan,receipts:rows,asOf,template:{
            days:[{id:'upper',intent:'upper'}],phases:[{id:'h'+cycle,phase:'peak',weeks:1,anchors:[]}]}});
        assert.equal(compiled.status,'phase_compiled');
        assert.equal(compiled.input.phases[0].anchors[0].sets,4);
        const next=Array.from({length:4},(_,j)=>makeWeek(offset+6+j,'h'+cycle,'hypertrophy_accumulation',4,j+1));
        assert.equal(auditCoachPhase(next,selected,exit).status,'phase_audit_pass');
        const collapsed=structuredClone(next);collapsed[0].sessions[0].exercises[0].sets=3;
        assert.equal(auditCoachPhase(collapsed,selected,exit).reason,'PHASE_STRENGTH_EXPOSURE_CHANGED');
        const changed=structuredClone(plan);
        changed.weeks.at(-3).sessions[0].exercises[0].exerciseId='incline_db_press';
        assert.equal(selectCoachPhase({plan:changed,receipts:rows,asOf}).reason,'PRE_PEAK_ANCHOR_BASELINE_REQUIRED');
        plan.weeks.push(...next);
    }
    console.log('COACH_PRE_PEAK_ANCHOR_ROTATION',JSON.stringify({cycles:3,productiveSets:4,peakSets:3,restoredSets:4}));
});


test('actual Auto Coach construction restores productive muscle continuity after peak',async()=>{
    let w=await start();
    const traces=[];
    const initialAnchors=w.plans[0].weeks.at(-1).sessions.flatMap(s=>s.exercises
        .filter(e=>e.prescription.role.endsWith('_strength')).map(e=>[s.dayId,e.slotId,e.exerciseId,e.sets]));
    for(const [blockId,phase] of [['s1','strength_accumulation'],['p1','peak'],['h2','hypertrophy_accumulation'],
        ['s2','strength_accumulation'],['p2','peak'],['h3','hypertrophy_accumulation']]){

        const previous=w.plans[0].weeks.at(-1);
        const request=nextRequest(w);
        request.construction.input.phases[0].id=blockId;
        const r=await reviewPlanOperation(w,request);
        assert.equal(r.status,'operation_review',JSON.stringify(r.detail));
        const selection=r.proposal.transition.phaseSelection;
        assert.equal(selection.nextPhase,phase);
        if(blockId==='h3'){
            const evidence=selection.rosterEvidence;
            assert.equal(evidence.kind,'planned_peak_taper');
            assert.ok(evidence.shared*100>=evidence.currentSlots*90);
            assert.ok(evidence.currentSets<evidence.previousSets);
            const changed=structuredClone(w.plans[0]);
            const last=changed.weeks.at(-1);
            // Substitute enough actually shared accessory identities to
            // cross the existing 90% current-roster threshold on any size
            // fixture. Keep actual set counts and every anchor unchanged.
            const identity=(s,e)=>JSON.stringify([s.dayId,e.slotId,e.exerciseId]);
            const previousSlots=new Set(changed.weeks.at(-2).sessions.flatMap(s=>s.exercises.map(e=>identity(s,e))));
            const currentRows=last.sessions.flatMap(s=>s.exercises.map(e=>({s,e})));
            const shared=currentRows.filter(({s,e})=>previousSlots.has(identity(s,e))).length;
            const substitutions=shared-Math.ceil(currentRows.length*.9)+1;
            const candidates=currentRows.filter(({s,e})=>!e.prescription.role.endsWith('_strength')&&previousSlots.has(identity(s,e)));
            assert.ok(substitutions>0&&candidates.length>=substitutions,'fixture can cross existing roster comparability threshold without changing anchors');
            for(const [j,{e}] of candidates.slice(0,substitutions).entries())e.slotId='unfamiliar:'+j;
            assert.equal(selectCoachPhase({plan:changed,receipts:receipts(changed),asOf:3000}).reason,
                'PHASE_TRANSITION_ROSTER_NOT_COMPARABLE');
            const unaudited=structuredClone(w.plans[0]);
            delete unaudited.weeks.at(-1).audit;
            assert.equal(selectCoachPhase({plan:unaudited,receipts:receipts(unaudited),asOf:3000}).reason,
                'PHASE_TRANSITION_ROSTER_NOT_COMPARABLE');
        }
        const baseline=w.plans[0].weeks.find(x=>x.id===selection.productiveDoseBaselineWeekId);
        assert.ok(baseline);
        const appended=r.proposal.plan.weeks.slice(w.plans[0].weeks.length);
        if(phase==='hypertrophy_accumulation'){
            assert.equal(previous.phase,'peak');
            assert.equal(baseline.phase,'strength_accumulation');
            assert.notEqual(baseline.id,previous.id);
            const old=new Map(baseline.audit.ledgers.map(t=>[t.id,t.actual]));
            assert.ok(appended[0].doseContinuity.length>0);
            for(const t of appended[0].doseContinuity){
                assert.equal(t.previous,old.get(t.id),t.id);
                assert.ok(appended[0].audit.ledgers.find(x=>x.id===t.id).actual>=t.minimum,t.id);
            }
            assert.ok(appended[0].audit.workingSets>=baseline.audit.workingSets*.65);
        }else assert.equal(baseline.id,previous.id);
        assert.ok(appended.every(x=>x.audit.status==='pass'&&
            x.sessions.every(s=>s.exercises.every(e=>e.sets>=2))));
        for(const week of appended){
            const anchors=week.sessions.flatMap(s=>s.exercises.filter(e=>e.prescription.role.endsWith('_strength'))
                .map(e=>[s.dayId,e.slotId,e.exerciseId,e.sets]));
            assert.deepEqual(anchors,initialAnchors.map(([day,slot,exercise,sets])=>
                [day,slot,exercise,phase==='peak'?Math.max(1,Math.ceil(sets*.67)):sets]));
        }
        const ids=x=>new Set(x.sessions.flatMap(s=>s.exercises.map(e=>JSON.stringify([s.dayId,e.slotId,e.exerciseId]))));
        const oldIds=ids(baseline),newIds=ids(appended[0]);
        const retained=[...oldIds].filter(x=>newIds.has(x)).length;
        assert.ok(retained>=4,'all required anchor identities must survive');

        const before=structuredClone(w),applied=await accept(w,r);
        assert.equal(applied.status,'operation_applied_for_persistence',JSON.stringify(applied));
        assert.deepEqual(w,before);
        assert.deepEqual(applied.workspace.plans[0].weeks.slice(0,w.plans[0].weeks.length),w.plans[0].weeks);
        assert.deepEqual(applied.workspace.coachingReceipts,w.coachingReceipts);
        traces.push({phase,exitSets:previous.audit.workingSets,baselineSets:baseline.audit.workingSets,
            newSets:appended.map(x=>x.audit.workingSets),exitRosterEvidence:selection.rosterEvidence,
            roster:{source:oldIds.size,entry:newIds.size,retained},
            entryContinuity:appended[0].doseContinuity,entryDose:appended[0].audit.ledgers
                .filter(x=>x.id.startsWith('direct.')).map(x=>({id:x.id,actual:x.actual}))});
        w=applied.workspace;
        // Simulated completion drives the real review/apply/constructor;
        // this fixture is not an actual-user performance or runtime test.
        for(const x of w.plans[0].weeks)x.status='completed';
        w.coachingReceipts=receipts(w.plans[0]);
    }
    console.log('COACH_PRODUCTIVE_DOSE_ROTATION',JSON.stringify(traces));
});


test('issued Auto Coach cycle logs productive blocks and taper before reviewed renewal',async()=>{
    let w=await start(false),ordinal=0,lastCompletion=0;
    // Choose a familiar isolation from the ordinary forecast that is
    // present at both productive boundaries, then construct the initial
    // block again with its explicitly reviewed rest before issuing work.
    const forecast=await start(),ordinary=await reviewPlanOperation(forecast,nextRequest(forecast));
    assert.equal(ordinary.status,'operation_review',JSON.stringify(ordinary.detail));
    const common=forecast.plans[0].weeks.at(-1).sessions.flatMap(d=>d.exercises.map(e=>({dayId:d.dayId,e})))
        .find(({dayId,e})=>e.prescription.role==='hypertrophy_isolation'&&!e.prescription.advancedTechnique&&
            e.prescription.progressionSelection?.source!=='manual'&&ordinary.proposal.plan.weeks.slice(4).every(n=>
                n.sessions.find(d=>d.dayId===dayId)?.exercises.some(x=>x.exerciseId===e.exerciseId)));
    assert.ok(common,'shared productive accessory required');
    const restChoice={dayId:common.dayId,exerciseId:common.e.exerciseId};
    w=await start(false,restChoice);
    const restExposures=new Map();
    const inventory={kind:'grid',unit:'lb',minimum:5,maximum:300,increment:5};
    const counts=[],restorations=[];
    const finishThrough=lastWeek=>{
        const startCount=ordinal;let workingSets=0,warmups=0;
        while(true){
            const plan=w.plans[0],entry=plan.calendar.entries.find(e=>e.status==='planned');
            if(!entry||entry.absoluteWeek>lastWeek)break;
            const week=plan.weeks.find(x=>x.id===entry.weekId),session=week.sessions.find(s=>s.dayId===entry.dayId);
            const dayIndex=week.sessions.indexOf(session);
            const today=new Date(Date.UTC(2027,0,1+7*(entry.absoluteWeek-1)+dayIndex)).toISOString().slice(0,10);
            assert.equal(calendarToday(plan,today).next.id,entry.id);
            const equipment=session.exercises.map(e=>{
                const b={slotId:e.slotId,gymId:'sim-gym',equipmentInstanceId:'sim:'+e.exerciseId,
                    attachmentId:'none',inventory};
                const seen=(w.coachingReceipts??[]).some(r=>r.identity.slotId===e.slotId&&r.identity.exerciseId===e.exerciseId);
                return {...b,...(!seen?{calibrationLoad:100}:{})};
            });
            const req={expectedWorkspaceRevision:w.revision,expectedPlanRevision:plan.revision,
                planId:plan.id,sessionId:entry.id,workoutId:'rotation-workout:'+(++ordinal),
                today,issuedAt:Date.parse(today+'T15:00:00Z'),equipment};
            let issued=startScheduledWorkout(w,req),approvals=0;
            while(issued.status!=='training_ready'&&
                ['POST_PEAK_ACCESSORY_RESTORATION_APPROVAL_REQUIRED','POST_PEAK_STRENGTH_RESTORATION_APPROVAL_REQUIRED'].includes(issued.reason)){
                const b=equipment.find(x=>x.slotId===issued.detail.slotId);
                assert.ok(b&&!b.restoration&&++approvals<=equipment.length);
                b.restoration={approved:true,...structuredClone(issued.detail)};
                issued=startScheduledWorkout(w,req);
            }
            assert.equal(issued.status,'training_ready',JSON.stringify({week:entry.absoluteWeek,day:entry.dayId,
                reason:issued.reason,detail:issued.detail}));
            w=issued.workspace;
            const rows=w.activeWorkout.rows;
            workingSets+=rows.filter(r=>r.kind==='working').length;
            warmups+=rows.filter(r=>r.kind==='warmup').length;
            assert.equal(rows.filter(r=>r.kind==='working').length,session.exercises.reduce((n,e)=>n+e.sets,0));
            restorations.push(...issued.reviews.filter(r=>r.reason.startsWith('RESTORE_PRE_PEAK')).map(r=>({
                week:entry.absoluteWeek,slot:r.slotId,reason:r.reason})));
            const apply=(type,extra={})=>{
                const live=w.activeWorkout,r=applyScheduledWorkoutEvent(w,{expectedWorkspaceRevision:w.revision,today,
                    event:{id:'e'+live.revision,type,workoutId:live.workoutId,expectedRevision:live.revision,
                        at:live.lastEventAt+1000,...extra}});
                assert.equal(r.status,'training_ready',JSON.stringify({type,reason:r.reason,detail:r.detail}));w=r.workspace;
            };
            for(const row of rows){
                apply('complete',{rowId:row.id,actual:{load:row.target.load,reps:row.target.reps,rir:row.target.rir,unit:row.target.unit}});
                if(row.kind==='working'&&session.dayId===restChoice.dayId&&row.identity.exerciseId===restChoice.exerciseId&&
                    session.exercises.find(e=>e.slotId===row.identity.slotId)?.prescription.restAdjustment){
                    assert.equal(row.target.restSeconds,120);
                    const timer=w.activeWorkout.timer;
                    assert.equal(timer.deadline-timer.startedAt,120000);
                    restExposures.set(week.phase,(restExposures.get(week.phase)??0)+1);
                }
            }
            apply('finish');lastCompletion=w.finishedWorkouts.at(-1).finishedAt;
        }
        counts.push({lastWeek,workouts:ordinal-startCount,workingSets,warmups});
    };
    finishThrough(4);
    // Verify the actual completed boundary, not merely plausible receipt
    // fields. A changed or missing projection must block both entry paths.
    const phaseRequest=nextRequest(w);phaseRequest.asOf=lastCompletion+1000;
    const normal=await reviewPlanOperation(w,phaseRequest);
    assert.equal(normal.status,'operation_review',JSON.stringify(normal.detail));
    const renewal={planId:'p1',expectedWorkspaceRevision:w.revision,expectedPlanRevision:w.plans[0].revision,
        targetPolicyVersion:'rewrite-v1',asOf:phaseRequest.asOf,templates:{review_next_phase:phaseRequest.construction}};
    const offered=await reviewContinuousRenewal(w,renewal);
    assert.equal(offered.status,'renewal_review_ready',JSON.stringify(offered.detail));
    for(const kind of ['changed','missing','duplicate_snapshot']){
        const damaged=structuredClone(w);
        if(kind==='changed')damaged.coachingReceipts.at(-1).sets[0].reps++;
        if(kind==='missing')damaged.coachingReceipts.pop();
        if(kind==='duplicate_snapshot')damaged.finishedWorkouts.push(structuredClone(damaged.finishedWorkouts.at(-1)));
        const refusal=await reviewPlanOperation(damaged,phaseRequest);
        assert.equal(refusal.reason,'COACH_PHASE_UNRESOLVED',JSON.stringify(refusal));
        assert.equal(refusal.detail.detail.reason,kind==='duplicate_snapshot'?
            'AMBIGUOUS_COACH_REPLAY_HISTORY':'COACH_WORKOUT_RECEIPT_REPAIR_REQUIRED');
        const blocked=await reviewContinuousRenewal(damaged,renewal);
        assert.equal(blocked.reason,'COACH_ASSESSMENT_UNRESOLVED',JSON.stringify(blocked));
        assert.equal(blocked.detail.reason,refusal.detail.detail.reason);
    }
    // Inject a previously reviewed suspension seed at a completed
    // boundary to isolate the cross-phase lifecycle from the separate
    // real suspension/restore journey in coach-adaptation.test.mjs.
    // Choose a different eligible accessory than the reviewed-rest one.
    const exit=w.plans[0].weeks.at(-1);
    const suspended=exit.sessions.flatMap(d=>d.exercises.map(e=>({dayId:d.dayId,e})))
        .find(({dayId,e})=>e.prescription.role==='hypertrophy_isolation'&&
            !(dayId===restChoice.dayId&&e.exerciseId===restChoice.exerciseId)&&
            compileTechnique(EXERCISES.find(x=>x.id===e.exerciseId),e.prescription.role,exit.phase,'advanced','lengthened_partials').status==='technique_compiled'&&
            ordinary.proposal.plan.weeks.slice(4).some(n=>n.sessions.find(d=>d.dayId===dayId)?.exercises.some(x=>x.exerciseId===e.exerciseId)));
    assert.ok(suspended,'shared eligible amplifier accessory required');
    const protocol=compileTechnique(EXERCISES.find(x=>x.id===suspended.e.exerciseId),suspended.e.prescription.role,
        exit.phase,'advanced','lengthened_partials').proposal;
    exit.amplifierSuspension={policyVersion:'amplifier-suspension-v1',sourceWeekId:w.plans[0].weeks[2].id,
        dayId:suspended.dayId,slotId:suspended.e.slotId,exerciseId:suspended.e.exerciseId,type:protocol.type,
        receiptIds:w.coachingReceipts.filter(r=>r.identity.slotId===suspended.e.slotId).map(r=>r.receiptId),
        reason:'review_recovery_before_extension',protocol,context:{source:'automatic',phase:exit.phase,experience:'advanced'}};
    const suspensionId=exit.id;
    let suspendedExposures=0;
    for(const [blockId,phase,lastWeek] of [['runtime-s','strength_accumulation',7],
        ['runtime-p','peak',9],['runtime-h','hypertrophy_accumulation',10]]){
        const request=nextRequest(w);request.asOf=lastCompletion+1000;
        request.construction.input.phases[0].id=blockId;
        const r=await reviewPlanOperation(w,request);
        assert.equal(r.status,'operation_review',JSON.stringify({phase,reason:r.reason,detail:r.detail}));
        assert.equal(r.proposal.transition.phaseSelection.nextPhase,phase);
        const decision=r.proposal.plan.weeks[w.plans[0].weeks.length].coachPhaseDecision;
        assert.deepEqual(decision.evidenceWeekIds,w.plans[0].weeks.slice(-2).map(x=>x.id));
        assert.equal(decision.sourceWeekId,w.plans[0].weeks.at(-1).id);
        assert.equal(decision.nextPhase,phase);
        if(blockId==='runtime-s'){
            // Even a recomputed content fingerprint cannot replace the
            // reviewed phase decision with a changed source window.
            const altered=structuredClone(r);
            altered.proposal.plan.weeks[w.plans[0].weeks.length].coachPhaseDecision.asOf++;
            altered.approvalFingerprint=await fingerprint(altered.proposal);
            assert.equal((await accept(w,altered)).reason,'COACH_PHASE_REVIEW_CHANGED');
            const absent=structuredClone(r);delete absent.proposal.transition.coachPhaseRequest;
            absent.approvalFingerprint=await fingerprint(absent.proposal);
            assert.equal((await accept(w,absent)).reason,'COACH_PHASE_REVIEW_CHANGED');
        }
        assert.deepEqual(r.proposal.transition.phaseSelection.suspendedAmplifiers,
            [{dayId:suspended.dayId,exerciseId:suspended.e.exerciseId}]);
        for(const week of r.proposal.plan.weeks.slice(w.plans[0].weeks.length)){
            const matching=week.sessions.find(d=>d.dayId===suspended.dayId)?.exercises.filter(e=>e.exerciseId===suspended.e.exerciseId)??[];
            suspendedExposures+=matching.length;
            assert.ok(matching.every(e=>!e.prescription.advancedTechnique&&e.sets>=2));
        }
        const before=structuredClone(w),applied=await accept(w,r);
        assert.equal(applied.status,'operation_applied_for_persistence');
        assert.deepEqual(applied.workspace.finishedWorkouts,before.finishedWorkouts);
        assert.deepEqual(applied.workspace.coachingReceipts,before.coachingReceipts);
        assert.deepEqual(applied.workspace.plans[0].weeks.slice(0,before.plans[0].weeks.length),before.plans[0].weeks);
        w=applied.workspace;
        if(blockId==='runtime-s'){
            const source=w.finishedWorkouts.at(-1),row=source.rows.find(r=>r.kind==='working'&&
                r.identity.slotId!==suspended.e.slotId&&r.status==='performed');
            assert.ok(row);
            const edit={expectedWorkspaceRevision:w.revision,event:{id:'edit-phase-evidence',
                workoutId:source.workoutId,type:'correct_finished_actual',expectedRevision:source.revision,
                at:source.lastEventAt+1000,rowId:row.id,before:structuredClone(row.actual),
                actual:{...row.actual,reps:row.actual.reps+1}}};
            const protectedHistory=structuredClone(w);
            const review=applyScheduledWorkoutEvent(w,edit);
            assert.equal(review.reason,'HISTORY_COACH_PHASE_REASSESSMENT_REQUIRED');
            assert.equal(review.detail.status,'phase_history_reassessment_review',JSON.stringify(review.detail));
            assert.equal(review.detail.decisions.length,1);
            const approved=structuredClone(edit);approved.event.phaseReassessment={accepted:true,review:review.detail};
            const stale=structuredClone(approved);stale.event.phaseReassessment.review.workspaceRevision++;
            assert.equal(applyScheduledWorkoutEvent(w,stale).reason,'HISTORY_COACH_PHASE_REASSESSMENT_REQUIRED');
            const fixed=applyScheduledWorkoutEvent(w,approved);
            assert.equal(fixed.status,'training_ready',JSON.stringify(fixed));
            assert.equal(fixed.correction.phaseReassessmentPreserved,true);
            assert.equal(fixed.correction.notifyNewPR,false);
            assert.deepEqual(fixed.workspace.plans,w.plans);
            const saved=JSON.parse(JSON.stringify(fixed.workspace));
            assert.equal(saved.finishedWorkouts.at(-1).events.at(-1).phaseReassessment.accepted,true);
            assert.equal(applyScheduledWorkoutEvent(saved,approved).reason,'ALREADY_APPLIED');
            const adverse=structuredClone(edit);adverse.event.actual.reps=1;adverse.event.actual.rir=0;
            const refused=applyScheduledWorkoutEvent(w,adverse);
            assert.equal(refused.reason,'HISTORY_COACH_PHASE_REASSESSMENT_REQUIRED');
            assert.equal(refused.detail.status,'phase_history_reassessment_unresolved');
            assert.deepEqual(w,protectedHistory);
            const invalid=structuredClone(w);
            invalid.plans[0].weeks[4].coachPhaseDecision.evidenceWeekIds[0]='wrong-week';
            assert.equal((await reviewPlanOperation(invalid,{...request,expectedPlanRevision:invalid.plans[0].revision})).reason,
                'INVALID_OPERATION_OR_STALE_WORKSPACE');
        }
        finishThrough(lastWeek);
        assert.equal(openAmplifierSuspensions(w.plans[0])[0].suspensionWeekId,suspensionId);
    }
    assert.ok(suspendedExposures>0,'suspended movement remains available for straight-set work');
    assert.ok(restExposures.get('hypertrophy_accumulation')>0,'reviewed rest was actually issued in initial block');
    assert.ok(restExposures.get('strength_accumulation')>0,'reviewed rest was actually issued after phase change');
    console.log('REVIEWED_REST_PHASE_EXPOSURES',JSON.stringify([...restExposures]));
    assert.equal(ordinal,50);
    assert.equal(w.finishedWorkouts.length,ordinal);
    const mainRestorations=restorations.filter(r=>r.reason==='RESTORE_PRE_PEAK_STRENGTH_CAPACITY');
    const accessoryRestorations=restorations.filter(r=>r.reason==='RESTORE_PRE_PEAK_ACCESSORY_BASELINE');
    assert.equal(mainRestorations.length,4);
    assert.ok(accessoryRestorations.length>0);
    const nextWeek=w.plans[0].weeks[9];
    assert.deepEqual(mainRestorations.map(r=>r.slot).sort(),nextWeek.sessions.flatMap(s=>s.exercises
        .filter(e=>e.prescription.role.endsWith('_strength')).map(e=>e.slotId)).sort());
    assert.equal(w.plans[0].weeks.filter(x=>x.status==='completed').length,10);
    assert.equal(w.plans[0].weeks[9].audit.workingSets,counts.at(-1).workingSets);
    console.log('COACH_ISSUED_ROTATION',JSON.stringify({counts,restorations,workouts:ordinal,
        completedWeeks:10,receipts:w.coachingReceipts.length}));
});


test('automatic effort provenance survives optimize refresh restart duplicate and phase renewal',async()=>{
    const raw=input(),context={experience:'advanced',volumeApproach:'high_volume'};
    const prefs={...preferences,...context};
    const construction={kind:'automatic',preferences:prefs,input:raw};
    const empty={revision:0,plans:[],history:[{id:'preserved'}]};
    const request={operation:'create_cycle',expectedWorkspaceRevision:0,targetPolicyVersion:'rewrite-v1',
        newPlanId:'effort',preferences:prefs,construction};
    const r=await reviewPlanOperation(empty,request);
    assert.equal(r.status,'operation_review',JSON.stringify(r.detail));
    const applied=await accept(empty,r);
    assert.equal(applied.status,'operation_applied_for_persistence');
    const w=applied.workspace,p=w.plans[0],before=structuredClone(w);
    assert.ok(p.weeks.every(x=>x.sessions.every(s=>s.exercises.every(e=>
        e.prescription.effortContext?.experience===context.experience&&
        e.prescription.effortContext?.volumeApproach===context.volumeApproach&&e.prescription.rir>=1))));
    const base={...request,expectedWorkspaceRevision:w.revision,sourcePlanId:p.id,
        expectedPlanRevision:p.revision,scopeWeekIds:p.weeks.map(x=>x.id),targetPolicyVersion:'rewrite-v2'};
    for(const operation of ['optimize','refresh','restart','duplicate']){
        const q={...base,operation,newPlanId:operation+'-effort'};
        const reviewed=await reviewPlanOperation(w,q);
        assert.equal(reviewed.status,'operation_review',JSON.stringify(reviewed.detail));
        assert.deepEqual(reviewed.proposal.plan.weeks.map(x=>x.sessions),p.weeks.map(x=>x.sessions));
        assert.deepEqual(reviewed.proposal.plan.weeks.map(x=>x.audit),p.weeks.map(x=>x.audit));
        const next=await accept(w,reviewed);
        assert.equal(next.status,'operation_applied_for_persistence');
        assert.deepEqual(next.workspace.history,w.history);
        for(const [field,value] of [['experience','novice'],['volumeApproach','balanced']]){
            const bad=structuredClone(q);bad.construction.input.athlete[field]=value;
            assert.equal((await reviewPlanOperation(w,bad)).reason,'AUTOMATIC_EFFORT_PREFERENCE_MISMATCH',operation+':'+field);
        }
    }
    // The original preference snapshot may lack these normalized fields.
    // Source prescription evidence still prevents a transient downgrade.
    const old=structuredClone(w);
    delete old.plans[0].preferences.experience;delete old.plans[0].preferences.volumeApproach;
    const bad={...base,operation:'optimize',construction:structuredClone(construction)};
    bad.construction.preferences=structuredClone(old.plans[0].preferences);
    bad.construction.input.athlete.volumeApproach='balanced';
    assert.equal((await reviewPlanOperation(old,bad)).reason,'AUTOMATIC_EFFORT_PREFERENCE_MISMATCH');
    const explicit=compileAutomaticIntent(raw).contract;
    for(const phase of explicit.phases)for(const v of phase.visits)delete v.effortContext;
    assert.equal((await reviewPlanOperation(w,{...base,operation:'refresh',
        construction:{kind:'explicit',preferences:prefs,input:explicit}})).reason,'AUTOMATIC_EFFORT_PREFERENCE_MISMATCH');
    const continuous=await start(),q=nextRequest(continuous);
    q.construction.input.athlete.volumeApproach='balanced';
    assert.equal((await reviewPlanOperation(continuous,q)).reason,'AUTOMATIC_EFFORT_PREFERENCE_MISMATCH');
    assert.deepEqual(w,before);
    console.log('EFFORT_OPERATION_PARITY',JSON.stringify({operations:4,generatedWeeks:p.weeks.length,
        preservedSets:p.weeks.map(x=>x.audit.workingSets),context,conflictingRequestsRejected:true}));
});

test('reviewed high-volume direct chest bounds and exact muscle priorities survive all automatic plan operations',async()=>{
    const raw=input();
    raw.athlete.reviewedDoseBounds=[{id:'direct.chest',min:11000,preferred:14000,max:22656}];
    raw.phases.push({...structuredClone(raw.phases[0]),id:'strength-reviewed',phase:'strength_accumulation',weeks:3},
        {...structuredClone(raw.phases[0]),id:'peak-reviewed',phase:'peak',weeks:3,
            anchors:raw.phases[0].anchors.map(a=>({...a,sets:2}))});
    const prefs={...preferences,...structuredClone(raw.athlete)};
    const construction={kind:'automatic',preferences:prefs,input:raw};
    const initial={revision:0,plans:[],history:[{id:'preserved'}]};
    const request={operation:'create_cycle',expectedWorkspaceRevision:0,targetPolicyVersion:'rewrite-v1',
        newPlanId:'reviewed-chest',preferences:prefs,construction};
    const created=await reviewPlanOperation(initial,request);
    assert.equal(created.status,'operation_review',JSON.stringify(created.detail));
    const accepted=await accept(initial,created);
    assert.equal(accepted.status,'operation_applied_for_persistence');
    const w=JSON.parse(JSON.stringify(accepted.workspace)),p=w.plans[0],before=structuredClone(w);
    const dose=plan=>plan.weeks.map(w=>w.audit.ledgers.find(t=>t.id==='direct.chest'));
    assert.equal(p.weeks.length,10);
    assert.ok(dose(p)[3].actual>=13000);
    assert.ok(dose(p)[4].actual>=Math.ceil(dose(p)[3].actual*.7));
    assert.ok(dose(p).every(t=>t.actual>=t.min&&t.actual<=t.max));
    const base={...request,expectedWorkspaceRevision:w.revision,sourcePlanId:p.id,
        expectedPlanRevision:p.revision,scopeWeekIds:p.weeks.map(x=>x.id),targetPolicyVersion:'rewrite-v2'};
    for(const operation of ['optimize','refresh','restart','duplicate']){
        const q={...base,operation,newPlanId:operation+'-chest'};
        const reviewed=await reviewPlanOperation(w,q);
        assert.equal(reviewed.status,'operation_review',JSON.stringify(reviewed));
        assert.deepEqual(reviewed.proposal.plan.preferences,p.preferences);
        assert.deepEqual(reviewed.proposal.plan.weeks.map(x=>x.sessions),p.weeks.map(x=>x.sessions));
        assert.deepEqual(dose(reviewed.proposal.plan),dose(p));
        const result=await accept(w,reviewed);
        assert.equal(result.status,'operation_applied_for_persistence');
        assert.deepEqual(result.workspace.history,w.history);
        const missing=structuredClone(q);delete missing.construction.input.athlete.reviewedDoseBounds;
        assert.equal((await reviewPlanOperation(w,missing)).reason,'REVIEWED_DOSE_PREFERENCE_MISMATCH',operation);
        const altered=structuredClone(q);altered.construction.input.athlete.musclePriorities.chest='maintenance';
        assert.equal((await reviewPlanOperation(w,altered)).reason,'AUTOMATIC_MUSCLE_PRIORITY_PREFERENCE_MISMATCH',operation);
        const omitted=structuredClone(q);delete omitted.construction.input.athlete.musclePriorities;
        assert.equal((await reviewPlanOperation(w,omitted)).reason,'AUTOMATIC_MUSCLE_PRIORITY_PREFERENCE_MISMATCH',operation);
    }
    const bad=structuredClone(request);bad.construction.input.athlete.musclePriorities.chest='maintenance';
    assert.equal((await reviewPlanOperation(initial,bad)).reason,'AUTOMATIC_MUSCLE_PRIORITY_PREFERENCE_MISMATCH');
    assert.deepEqual(w,before);
    console.log('REVIEWED_CHEST_OPERATION_PARITY',JSON.stringify({weeks:p.weeks.length,
        operations:4,chest:dose(p).map(t=>t.actual/1000),savedBounds:p.preferences.reviewedDoseBounds,
        priorityMutationRejected:true,unapprovedDefaultChange:false}));
});

test('authored sequential group reserves exact member identities through real phase construction',async()=>{
    const w=await start(false),plan=w.plans[0],exit=plan.weeks.at(-1);
    const simulated=structuredClone(w);delete simulated.plans[0].calendar;
    for(const week of simulated.plans[0].weeks)week.status='completed';
    simulated.coachingReceipts=receipts(simulated.plans[0]);
    const baseline=await reviewPlanOperation(simulated,nextRequest(simulated));
    assert.equal(baseline.status,'operation_review',JSON.stringify(baseline.detail));
    const nextWeeks=baseline.proposal.plan.weeks.slice(plan.weeks.length);
    // Choose actual source members that the independently constructed
    // destination already uses, avoiding a deliberately infeasible test.
    let selected;
    for(const day of exit.sessions){
        const compatible=day.exercises.filter(e=>e.prescription.role==='hypertrophy_isolation'&&!e.prescription.advancedTechnique&&
            nextWeeks.every(n=>n.sessions.find(s=>s.dayId===day.dayId)?.exercises.some(x=>x.exerciseId===e.exerciseId&&x.sets===e.sets)));
        if(compatible.length>=2){selected={day,rows:compatible.slice(-2)};break;}
    }
    assert.ok(selected,'phase fixture needs two compatible retained accessories');
    const {day,rows}=selected;
    const reviewed=await reviewPlanOperation(w,{operation:'edit_exercise_pair',sourcePlanId:plan.id,expectedWorkspaceRevision:w.revision,
        expectedPlanRevision:plan.revision,targetPolicyVersion:plan.policyVersion,catalog:EXERCISES,
        pairEdit:{action:'upsert',kind:'ordered_sequence',weekIds:[exit.id],dayId:day.dayId,groupId:'phase-finisher',optionIds:rows.map(e=>e.slotId)}});
    assert.equal(reviewed.status,'operation_review',JSON.stringify({reason:reviewed.reason,detail:reviewed.detail}));
    const applied=await accept(w,reviewed);assert.equal(applied.status,'operation_applied_for_persistence');
    const completed=applied.workspace,p=completed.plans[0];
    // This is the established phase-selection fixture's observation
    // contract; actual issued/replayed workouts have separate acceptance.
    delete p.calendar;
    for(const week of p.weeks)week.status='completed';
    completed.coachingReceipts=receipts(p);
    const before=structuredClone(completed);
    const next=await reviewPlanOperation(completed,nextRequest(completed));
    assert.equal(next.status,'operation_review',JSON.stringify({reason:next.reason,detail:next.detail}).slice(0,16000));
    const appended=next.proposal.plan.weeks.slice(p.weeks.length);
    assert.equal(appended.length,3);
    for(const week of appended){
        const d=week.sessions.find(s=>s.dayId===day.dayId),g=d.executionGroups.find(g=>g.id==='phase-finisher');
        assert.deepEqual(g.optionIds,rows.map(e=>e.slotId));assert.equal(g.kind,'ordered_sequence');assert.equal(g.schedule,null);
        assert.deepEqual(g.optionIds.map(id=>d.exercises.find(e=>e.slotId===id).exerciseId),rows.map(e=>e.exerciseId));
        assert.deepEqual(g.optionIds.map(id=>d.exercises.find(e=>e.slotId===id).sets),rows.map(e=>e.sets));
        assert.equal(week.audit.status,'pass');
    }
    assert.equal((await accept(completed,next)).status,'operation_applied_for_persistence');
    assert.deepEqual(completed,before);
    console.log('COACH_PHASE_AUTHORED_PAIR_RENEWAL',JSON.stringify({weeks:appended.length,sets:appended.map(w=>w.audit.workingSets),members:rows.map(e=>e.exerciseId),sourceUnchanged:true}));
});


test('native phase reconstruction replays actual high-volume hypertrophy to strength',async()=>{
    const {deriveBrowserRenewalInputs}=await import('./browser-renewal-inputs.mjs');
    const {reviewRenewedOrdinaryReconstruction}=await import('./plan-operations.mjs');
    const {createBrowserTrainingController}=await import('./browser-training-controller.mjs');
    const {createTrainingScreenSession}=await import('./browser-training-screen.mjs');
    const {restoreWorkout}=await import('./session-runtime.mjs');
    const raw=input(),prefs={...preferences,experience:raw.athlete.experience,volumeApproach:raw.athlete.volumeApproach},
        initial={revision:0,plans:[]};
    const creation=await reviewPlanOperation(initial,{operation:'create_continuous',expectedWorkspaceRevision:0,
        targetPolicyVersion:'rewrite-v1',newPlanId:'p1',preferences:prefs,configuration:continuousPreset('auto_coach').configuration,
        construction:{kind:'automatic',preferences:prefs,input:raw},calendar:{mode:'flexible'},recordConstructionRecipe:true});
    assert.equal(creation.status,'operation_review',JSON.stringify(creation.detail));
    let w=(await accept(initial,creation)).workspace,ordinal=0,lastCompletion=0;
    function finishNext(){
        const plan=w.plans[0],entry=plan.calendar.entries.find(e=>e.status==='planned'),
            week=plan.weeks.find(x=>x.id===entry.weekId),session=week.sessions.find(s=>s.dayId===entry.dayId),
            today=new Date(Date.UTC(2027,0,1+7*(entry.absoluteWeek-1)+week.sessions.indexOf(session))).toISOString().slice(0,10);
        const req={expectedWorkspaceRevision:w.revision,expectedPlanRevision:plan.revision,planId:plan.id,sessionId:entry.id,
            workoutId:'native-phase-'+(++ordinal),today,issuedAt:Date.parse(today+'T15:00Z'),
            equipment:session.exercises.map(e=>({slotId:e.slotId,gymId:'native-phase-gym',equipmentInstanceId:e.exerciseId,attachmentId:'none',
                inventory:{kind:'grid',unit:'lb',minimum:5,maximum:300,increment:5},
                ...(!(w.coachingReceipts??[]).some(r=>r.identity.slotId===e.slotId&&r.identity.exerciseId===e.exerciseId)?{calibrationLoad:100}:{})}))};
        const issued=startScheduledWorkout(w,req);assert.equal(issued.status,'training_ready',JSON.stringify({reason:issued.reason,detail:issued.detail}));w=issued.workspace;
        assert.equal(w.activeWorkout.rows.filter(r=>r.kind==='working').length,session.exercises.reduce((n,e)=>n+e.sets,0));
        const apply=(type,extra={})=>{const a=w.activeWorkout,r=applyScheduledWorkoutEvent(w,{expectedWorkspaceRevision:w.revision,today,
            event:{id:'phase-e'+a.revision,type,workoutId:a.workoutId,expectedRevision:a.revision,at:a.lastEventAt+1000,...extra}});
            assert.equal(r.status,'training_ready',JSON.stringify({reason:r.reason,detail:r.detail}));w=r.workspace;};
        for(const row of w.activeWorkout.rows)apply('complete',{rowId:row.id,actual:{load:row.target.load,reps:row.target.reps,rir:row.target.rir,unit:row.target.unit}});
        while(w.activeWorkout.rows.some(r=>r.status==='pending')){const row=w.activeWorkout.rows.find(r=>r.status==='pending');
            apply('complete',{rowId:row.id,actual:{load:row.target.load,reps:row.target.reps,rir:row.target.rir,unit:row.target.unit}});}
        apply('finish');const snap=w.finishedWorkouts.at(-1);lastCompletion=snap.finishedAt;
        assert.deepEqual(restoreWorkout(snap).state,snap);
    }
    for(let i=0;i<20;i++)finishNext();
    const before=structuredClone(w),source=w.plans[0],inputs=await deriveBrowserRenewalInputs(source,EXERCISES,'native-strength');
    assert.equal(inputs.status,'renewal_inputs_ready',JSON.stringify(inputs).slice(0,3000));
    const review=await reviewContinuousRenewal(w,{planId:source.id,expectedWorkspaceRevision:w.revision,expectedPlanRevision:source.revision,
        targetPolicyVersion:source.policyVersion,asOf:lastCompletion+1000,templates:inputs.templates,
        recoveryConstraints:inputs.recoveryConstraints,restorationConstraints:inputs.restorationConstraints});
    assert.equal(review.status,'renewal_review_ready',JSON.stringify(review).slice(0,5000));assert.equal(review.action,'review_next_phase');
    assert.deepEqual(w,before);
    const applied=await accept(w,review.review);assert.equal(applied.status,'operation_applied_for_persistence',JSON.stringify(applied).slice(0,3000));w=applied.workspace;
    const plan=w.plans[0],round=plan.weeks.slice(4),decision=round[0].coachPhaseDecision,evidence=source.weeks.slice(-2).map(x=>x.id);
    assert.equal(round.length,3);assert.ok(round.every(x=>x.phase==='strength_accumulation'&&x.audit.status==='pass'));
    assert.ok(decision.nativeReplay);assert.deepEqual(decision.evidenceWeekIds,evidence);
    assert.deepEqual(plan.weeks.slice(0,4),source.weeks);assert.deepEqual(plan.constructionRecipe,source.constructionRecipe);
    assert.deepEqual(plan.calendar.entries.slice(0,20),source.calendar.entries);
    const snapshot=structuredClone(w),controller=createBrowserTrainingController({read:async()=>structuredClone(w),compareAndSwap:async()=>{throw Error('review only');}});
    const ui=createTrainingScreenSession(controller,{today:()=>new Date(lastCompletion).toISOString().slice(0,10),
        clock:()=>({wallMs:lastCompletion+1000,elapsedMs:0,timebaseId:'native-phase'}),newId:()=> 'native-phase-screen'});
    await ui.select(plan.id);
    for(const operation of ['optimize','refresh']){
        const q={operation,sourcePlanId:plan.id,expectedWorkspaceRevision:w.revision,expectedPlanRevision:plan.revision,
            targetPolicyVersion:plan.policyVersion,scopeWeekIds:round.map(x=>x.id)};
        const r=await reviewRenewedOrdinaryReconstruction(w,q,EXERCISES);
        assert.equal(r.status,'operation_unchanged',JSON.stringify(r));assert.equal(r.evidence.phaseDecisionReplayed,true);
        assert.deepEqual(r.evidence.workingSets,round.map(x=>x.audit.workingSets));assert.deepEqual(r.evidence.evidenceWeeksVerified,evidence);
        assert.equal(r.evidence.productiveBaselineWeekId,source.weeks.at(-1).id);
        const screen=await ui.reviewReconstruction({workspaceRevision:w.revision,operation,fromWeekId:round[0].id});
        assert.equal(screen.status,'operation_unchanged',JSON.stringify(screen));assert.equal(screen.evidence.phaseDecisionReplayed,true);
        const suffix=await reviewRenewedOrdinaryReconstruction(w,{...q,scopeWeekIds:round.slice(1).map(x=>x.id)},EXERCISES);
        assert.equal(suffix.status,'operation_unchanged',JSON.stringify(suffix));assert.deepEqual(suffix.evidence.weekIds,round.slice(1).map(x=>x.id));
        const missing=structuredClone(w);missing.finishedWorkouts=missing.finishedWorkouts.filter(x=>x.workoutId!=='native-phase-11');
        assert.notEqual((await reviewRenewedOrdinaryReconstruction(missing,q,EXERCISES)).status,'operation_unchanged');
        const tampered=structuredClone(w);tampered.plans[0].weeks[4].coachPhaseDecision.nativeReplay.templateFingerprint='0'.repeat(64);
        assert.notEqual((await reviewRenewedOrdinaryReconstruction(tampered,q,EXERCISES)).status,'operation_unchanged');
        assert.notEqual((await reviewRenewedOrdinaryReconstruction(w,{...q,scopeWeekIds:[source.weeks.at(-1).id,...q.scopeWeekIds]},EXERCISES)).status,'operation_unchanged');
    }
    assert.deepEqual(w,snapshot);finishNext();assert.equal(w.finishedWorkouts.length,21);
    assert.deepEqual(w.finishedWorkouts.slice(0,20),before.finishedWorkouts);assert.deepEqual(w.coachingReceipts.slice(0,before.coachingReceipts.length),before.coachingReceipts);
    console.log('NATIVE_PHASE_RECONSTRUCTION',JSON.stringify({actualPredecessors:20,actualDestinationWorkouts:1,from:'hypertrophy_accumulation',to:'strength_accumulation',
        productiveSets:source.weeks.map(x=>x.audit.workingSets),destinationSets:round.map(x=>x.audit.workingSets),bothEvidenceWeeks:true,
        exactRecipe:true,exactScope:true,suffix:true,optimize:true,refresh:true,screenCommands:true,missingActualRefused:true,tamperedTemplateRefused:true,lockedScopeRefused:true,immutableHistory:true}));
});

test('actual fixed terminal peak cycle converts to Auto Coach and restores productive dose',async()=>{
    const {createTrainingScreenSession}=await import('./browser-training-screen.mjs');
    const {createBrowserTrainingController}=await import('./browser-training-controller.mjs');
    const q=input(),strength={...structuredClone(q.phases[0]),id:'fixed-strength',phase:'strength_accumulation',weeks:3};
    const peak={...structuredClone(strength),id:'fixed-peak',phase:'peak',weeks:2,
        anchors:strength.anchors.map(a=>({...a,sets:2}))};
    q.phases=[strength,peak];
    const prefs={split:'ulppl',includeWarmups:false};
    const initial={revision:0,plans:[],history:[{id:'retained'}]};
    const review=await reviewPlanOperation(initial,{operation:'create_cycle',expectedWorkspaceRevision:0,targetPolicyVersion:'rewrite-v1',
        newPlanId:'p1',preferences:prefs,construction:{kind:'automatic',preferences:prefs,input:q},
        calendar:{mode:'flexible'},recordConstructionRecipe:true});
    assert.equal(review.status,'operation_review',JSON.stringify(review).slice(0,5000));
    let w=(await accept(initial,review)).workspace,ordinal=0,serial=0,lastCompletion=0,day='2027-01-01';
    const store={read:async()=>structuredClone(w),compareAndSwap:async(expected,next)=>{
        if(expected.revision!==w.revision||expected.fingerprint!==await fingerprint(w))return false;
        w=structuredClone(next);return true;}};
    const reopen=()=>createTrainingScreenSession(createBrowserTrainingController(store),{today:()=>day,
        clock:()=>({timebaseId:'fixed-peak',wallMs:Date.parse(day+'T15:00Z'),elapsedMs:0}),newId:()=> 'fixed-peak-'+(++serial)});
    let screen=reopen();await screen.read();
    const strategy={goal:'powerbuilding',phases:[{phase:'hypertrophy_accumulation',weeks:4},{phase:'strength_accumulation',weeks:3},{phase:'peak',weeks:2}]};
    const convert=phaseStrategy=>screen.reviewPlanSettings({workspaceRevision:w.revision,kind:'coaching',preset:'auto_coach',permissions:{phase:true},
        ...(phaseStrategy?{phaseStrategy}:{})});
    assert.equal((await convert()).reason,'EXACT_TERMINAL_PEAK_PHASE_STRATEGY_REQUIRED');
    const before=structuredClone(w),converted=await convert(strategy);
    assert.equal(converted.status,'operation_review',JSON.stringify(converted).slice(0,4000));
    assert.deepEqual(converted.proposal.plan.weeks,before.plans[0].weeks);
    assert.deepEqual(converted.proposal.plan.calendar,before.plans[0].calendar);
    assert.deepEqual(w,before);
    const forged=structuredClone(converted);forged.proposal.plan.preferences.goal='strength';forged.approvalFingerprint=await fingerprint(forged.proposal);
    assert.notEqual((await accept(w,forged)).status,'operation_applied_for_persistence');
    assert.equal((await screen.acceptPlanSettings({accepted:true,fingerprint:converted.approvalFingerprint})).status,'transaction_committed');
    assert.equal((await screen.undoPlanSettings({workspaceRevision:w.revision,accepted:true})).status,'transaction_undone');
    const again=await convert(strategy);assert.equal(again.status,'operation_review');
    assert.equal((await screen.acceptPlanSettings({accepted:true,fingerprint:again.approvalFingerprint})).status,'transaction_committed');
    w=JSON.parse(JSON.stringify(w));screen=reopen();await screen.read();
    assert.equal((await screen.reviewNextBlock({workspaceRevision:w.revision})).reason,'TRAINING_BOUNDARY_NOT_COMPLETED');
    const inventory={kind:'grid',unit:'lb',minimum:5,maximum:300,increment:5};
    const performNext=(finish=true)=>{
        const p=w.plans[0],entry=p.calendar.entries.find(e=>e.status==='planned'),week=p.weeks.find(x=>x.id===entry.weekId),s=week.sessions.find(d=>d.dayId===entry.dayId);
        day=new Date(Date.UTC(2027,0,1+7*(entry.absoluteWeek-1)+week.sessions.indexOf(s))).toISOString().slice(0,10);
        const equipment=s.exercises.map(e=>({slotId:e.slotId,gymId:'sim-gym',equipmentInstanceId:'sim:'+e.exerciseId,attachmentId:'none',inventory,
            ...(!(w.coachingReceipts??[]).some(r=>r.identity.slotId===e.slotId&&r.identity.exerciseId===e.exerciseId)?{calibrationLoad:100}:{})}));
        const req={expectedWorkspaceRevision:w.revision,expectedPlanRevision:p.revision,planId:p.id,sessionId:entry.id,workoutId:'fixed-peak-workout-'+(++ordinal),today:day,issuedAt:Date.parse(day+'T15:00Z'),equipment};
        let result=startScheduledWorkout(w,req),approved=0;
        while(result.status!=='training_ready'&&['POST_PEAK_ACCESSORY_RESTORATION_APPROVAL_REQUIRED','POST_PEAK_STRENGTH_RESTORATION_APPROVAL_REQUIRED'].includes(result.reason)){
            const b=equipment.find(x=>x.slotId===result.detail.slotId);assert.ok(b&&!b.restoration&&++approved<=equipment.length);
            b.restoration={approved:true,...structuredClone(result.detail)};result=startScheduledWorkout(w,req);
        }
        if(result.status!=='training_ready'&&typeof result.detail==='string'){
            console.log('M3E_PEAK_REFUSAL_DIAGNOSTIC',JSON.stringify({reason:result.reason,slot:result.detail,
                weeks:p.weeks.slice(2,6).map(x=>({phase:x.phase,row:x.sessions.find(d=>d.dayId===s.dayId)?.exercises.find(e=>e.slotId===result.detail)})),
                receipts:w.coachingReceipts.filter(r=>r.identity.slotId===result.detail).map(r=>({weekId:r.weekId,context:r.progressionContext,sets:r.sets}))}));
        }
        assert.equal(result.status,'training_ready',JSON.stringify({week:week.absoluteWeek,day:s.dayId,result}).slice(0,4000));
        w=result.workspace;
        if(!finish)return {result,approved};
        const apply=(type,extra={})=>{const live=w.activeWorkout,r=applyScheduledWorkoutEvent(w,{expectedWorkspaceRevision:w.revision,today:day,event:{
            id:'event-'+live.revision,workoutId:live.workoutId,expectedRevision:live.revision,at:live.lastEventAt+1000,type,...extra}});
            assert.equal(r.status,'training_ready',JSON.stringify(r).slice(0,4000));w=r.workspace;};
        for(const row of w.activeWorkout.rows)apply('complete',{rowId:row.id,actual:{load:row.target.load,reps:row.target.reps,rir:row.target.rir,unit:row.target.unit}});
        apply('finish');lastCompletion=w.finishedWorkouts.at(-1).finishedAt;
        return {result,approved};
    };
    while(w.plans[0].weeks.some(x=>x.status!=='completed'))performNext();
    assert.equal(ordinal,25);
    day='2027-02-05';w=JSON.parse(JSON.stringify(w));screen=reopen();await screen.read();
    const clean=structuredClone(w),baseline=w.plans[0].weeks[2],taper=w.plans[0].weeks[4];
    w.coachingReceipts.find(r=>r.weekId===baseline.id).sets[0].reps++;
    const damaged=structuredClone(w);screen=reopen();await screen.read();
    const refused=await screen.reviewNextBlock({workspaceRevision:w.revision});
    assert.equal(refused.status,'renewal_waiting',JSON.stringify(refused).slice(0,4000));
    assert.equal(refused.detail.review.reason,'EXACT_TERMINAL_PEAK_PRODUCTIVE_EVIDENCE_REQUIRED');
    assert.deepEqual(w,damaged);
    w=structuredClone(clean);screen=reopen();await screen.read();
    const renewal=await screen.reviewNextBlock({workspaceRevision:w.revision});
    assert.equal(renewal.status,'renewal_review_ready',JSON.stringify(renewal).slice(0,5000));
    assert.equal(renewal.action,'review_next_phase');
    const selection=renewal.review.proposal.transition.phaseSelection;
    assert.equal(selection.productiveDoseBaselineWeekId,baseline.id);assert.equal(selection.nextPhase,'hypertrophy_accumulation');
    const appended=renewal.review.proposal.plan.weeks.slice(5);
    assert.equal(appended.length,4);
    assert.ok(appended.every(x=>x.audit.status==='pass'&&x.audit.workingSets>=baseline.audit.workingSets*.65));
    assert.deepEqual(w,clean);
    assert.equal((await screen.acceptPlanSettings({accepted:true,fingerprint:renewal.review.approvalFingerprint})).status,'transaction_committed');
    assert.deepEqual(w.plans[0].weeks.slice(0,5),clean.plans[0].weeks);
    assert.deepEqual(w.coachingReceipts,clean.coachingReceipts);assert.deepEqual(w.finishedWorkouts,clean.finishedWorkouts);
    w=JSON.parse(JSON.stringify(w));screen=reopen();await screen.read();
    const resumedWeek=w.plans[0].weeks[5].id;
    let approvals=0,restoredAccessory=false,restoredStrength=false;
    while(w.plans[0].weeks[5].status!=='completed'){
        const issued=performNext();approvals+=issued.approved;
        assert.equal(w.finishedWorkouts.at(-1).issuance.weekId,resumedWeek);
        restoredAccessory ||= issued.result.reviews.some(r=>r.reason==='RESTORE_PRE_PEAK_ACCESSORY_BASELINE');
        restoredStrength ||= issued.result.reviews.some(r=>r.reason==='RESTORE_PRE_PEAK_STRENGTH_CAPACITY');
        w=JSON.parse(JSON.stringify(w));screen=reopen();await screen.read();
    }
    assert.equal(ordinal,30);
    assert.ok(approvals>0&&restoredAccessory&&restoredStrength);
    assert.deepEqual(w.finishedWorkouts.slice(0,25),clean.finishedWorkouts);
    assert.deepEqual(w.coachingReceipts.slice(0,clean.coachingReceipts.length),clean.coachingReceipts);
    const focus=['chest','triceps','biceps','traps','forearms'];
    const direct=x=>Object.fromEntries(x.audit.ledgers.filter(l=>focus.some(m=>l.id==='direct.'+m)).map(l=>[l.id,l.actual]));
    for(const x of appended)assert.ok(x.sessions.flatMap(s=>s.exercises).filter(e=>e.prescription.role.startsWith('hypertrophy_')).every(e=>e.sets>=2));
    console.log('M3E_FIXED_TERMINAL_PEAK_RENEWAL',JSON.stringify({actualScreen:true,completedWorkouts:25,peakWeeks:2,
        exactProductiveEvidence:true,corruptBaselineRefused:true,baselineSets:baseline.audit.workingSets,taperSets:taper.audit.workingSets,
        resumedSets:appended.map(x=>x.audit.workingSets),renewedIssuance:true,restorationApprovals:approvals,
        resumedWeekCompleted:true,actualResumedWorkouts:5,restoredAccessory,restoredStrength,focusDirectMilliSets:{baseline:direct(baseline),renewed:appended.map(direct)},
        noSingleSetAccessories:true,historyUnchanged:true,undoReapply:true,coldReplay:true}));
});
