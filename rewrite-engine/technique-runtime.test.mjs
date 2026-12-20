import {constrainAmplifierProgression,reviewAutomaticAmplifierHold} from './amplifier-progression.mjs';
import {resolveLoadInventory} from './load-inventory.mjs';
import {amplifierExposure,reviewAmplifierEffectiveness,auditAmplifierCarryover,openAmplifierSuspensions} from './exercise-effectiveness.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {EXERCISES} from '../modules/next-engine/exercise-db.js';
import {compileTechnique} from './technique-policy.mjs';
import {issueWorkout,reduceWorkout,restoreWorkout,restRemainingSeconds,workoutReceipts} from './session-runtime.mjs';
import {reviewLiveAdjustment} from './live-adjustment.mjs';
const identity={slotId:'triceps',exerciseId:'overhead_cable_triceps',gymId:'gym-a',
    equipmentInstanceId:'cable-a',attachmentId:'rope'};
const target=(load=100)=>({kind:'working',load,reps:10,rir:1,unit:'lb',owner:'prescription',restSeconds:90});
const setup=(type='myo_reps')=>({workoutId:'technique-session',planRevision:'p1',issuedAt:1000,
    exercises:[{identity,unit:'lb',targets:[target(100),target(100),target(100)],
        technique:{protocol:compileTechnique(EXERCISES.find(e=>e.id===identity.exerciseId),
            'hypertrophy_isolation','hypertrophy_accumulation','advanced',type).proposal,
            inventory:{kind:'grid',unit:'lb',minimum:5,maximum:200,increment:5}}}]});
const start=type=>{const r=issueWorkout(setup(type));assert.equal(r.status,'session_ready');return r.state;};
const event=(s,type,extra={})=>({id:'e'+(s.revision+1),type,workoutId:s.workoutId,
    expectedRevision:s.revision,at:s.lastEventAt+1000,...extra});
const apply=(s,type,extra)=>{const r=reduceWorkout(s,event(s,type,extra));
    assert.equal(r.status,'session_ready',JSON.stringify(r));return r.state;};
const actual=(load,reps=10,rir=1)=>({load,reps,rir,unit:'lb'});
const complete=(s,i,a)=>apply(s,'complete',{rowId:s.rows[i].id,actual:a});
const base=type=>{let s=start(type);s=complete(s,0,actual(100));s=complete(s,1,actual(100));return complete(s,2,actual(90));};
test('myoreps derive from actual final set, maintain extension timing and separate actual receipt streams',()=>{
    let s=base('myo_reps');
    assert.equal(s.rows.length,6);
    assert.deepEqual(s.rows.slice(3).map(r=>r.issuedTarget.load),[90,90,90]);
    assert.equal(restRemainingSeconds(s,s.lastEventAt),20);
    assert.equal(s.timer.sourceRowId,s.rows[2].id);
    assert.equal(reduceWorkout(s,event(s,'complete',{rowId:s.rows[4].id,actual:actual(90,4)})).reason,
        'EXTENSION_SEQUENCE_OR_LOAD_MISMATCH');
    s=complete(s,3,actual(90,4));assert.equal(restRemainingSeconds(s,s.lastEventAt),20);
    s=complete(s,4,actual(90,4));assert.equal(restRemainingSeconds(s,s.lastEventAt),20);
    s=complete(s,5,actual(90,4));assert.equal(restRemainingSeconds(s,s.lastEventAt),90);
    assert.deepEqual(restoreWorkout(s).state,s);
    s=apply(s,'finish');
    const r=workoutReceipts(s);
    assert.equal(r.receipts[0].plannedWorkingSets,3);
    assert.deepEqual(r.receipts[0].sets.map(x=>x.load),[100,100,90]);
    assert.equal(r.extensionReceipts.length,3);
    assert.ok(r.extensionReceipts.every(x=>x.actual.load===90&&x.status==='performed'));
});
test('drop loads descend using available equipment and partials use no intra-extension rest',()=>{
    let s=base('drop_set');
    assert.deepEqual(s.rows.slice(3).map(r=>r.target.load),[70,50]);
    assert.equal(restRemainingSeconds(s,s.lastEventAt),10);
    s=complete(s,3,actual(70,8));
    assert.equal(restRemainingSeconds(s,s.lastEventAt),10);
    s=complete(s,4,actual(50,8));
    assert.equal(restRemainingSeconds(s,s.lastEventAt),90);
    s=base('lengthened_partials');
    assert.equal(s.timer,null);
    assert.equal(s.rows[3].target.rangeOfMotion,'lengthened_partial');
});
test('technique breakdown and athlete stop resolve pending stages without inventing performance',()=>{
    let s=base('myo_reps');
    s=complete(s,3,{...actual(90,2),techniqueBreakdown:true});
    assert.deepEqual(s.rows.slice(3).map(r=>r.status),['performed','skipped','skipped']);
    assert.equal(restRemainingSeconds(s,s.lastEventAt),90);
    s=apply(s,'finish');assert.equal(workoutReceipts(s).extensionReceipts[1].actual,null);
    s=base('myo_reps');
    assert.equal(reduceWorkout(s,event(s,'finish')).reason,'PENDING_ROWS_REQUIRE_RESOLUTION');
    s=apply(s,'stop_extensions',{rowId:s.rows[3].id});
    assert.ok(s.rows.slice(3).every(r=>r.status==='skipped'&&r.stopReason==='ATHLETE_STOP'));
    assert.equal(restRemainingSeconds(s,s.lastEventAt),89);
});
test('undo final working set removes only unperformed derived extensions; resolved extensions protect source',()=>{
    let s=base('myo_reps'),source=s.rows[2].id;
    s=apply(s,'undo',{rowId:source});
    assert.equal(s.rows.length,3);assert.equal(s.timer,null);
    s=complete(s,2,actual(85));
    assert.deepEqual(s.rows.slice(3).map(r=>r.target.load),[85,85,85]);
    s=complete(s,3,actual(85,4));
    assert.equal(reduceWorkout(s,event(s,'undo',{rowId:source})).reason,'RESOLVED_EXTENSION_PROTECTS_BASE');
    assert.equal(reduceWorkout(s,event(s,'edit_actual',{rowId:source,actual:actual(80)})).reason,
        'EXTENSION_CORRECTION_REQUIRES_REVIEW');
    assert.equal(reviewLiveAdjustment(s,'triceps').status,'live_hold');
});
test('malformed protocol identifiers are refused without throwing or replaying invented stages',()=>{
    for(const type of ['constructor','toString','__proto__','hasOwnProperty',['lengthened_partials'],null,{}]){
        const raw=setup('lengthened_partials');
        raw.exercises[0].technique.protocol.type=type;
        const before=structuredClone(raw);
        assert.equal(issueWorkout(raw).reason,'INVALID_ISSUED_TECHNIQUE');
        assert.deepEqual(raw,before);
    }
    const valid=base('lengthened_partials');
    const before=structuredClone(valid);
    const malformed=structuredClone(valid);
    malformed.issuance.exercises[0].technique.protocol.type='constructor';
    assert.notEqual(restoreWorkout(malformed).status,'session_ready');
    assert.deepEqual(valid,before);
    assert.deepEqual(restoreWorkout(valid).state,valid);
});
test('invalid technique definitions, incomplete base work and unverified effort cannot issue extensions',()=>{
    const raw=setup();raw.exercises[0].technique.protocol.stages[0].loadPermille=800;
    assert.equal(issueWorkout(raw).reason,'INVALID_ISSUED_TECHNIQUE');
    let s=start('myo_reps');s=apply(s,'skip',{rowId:s.rows[0].id});
    s=complete(s,1,actual(90));s=complete(s,2,actual(90));
    assert.equal(s.rows.length,3);assert.equal(s.rows[2].extensionResolution,'BASE_EXPOSURE_NOT_ELIGIBLE');
    s=start('myo_reps');s=complete(s,0,actual(90));s=complete(s,1,actual(90));s=complete(s,2,actual(90,10,null));
    assert.equal(s.rows.length,3);
});

test('amplifier advisory distinguishes completed, changed, stopped and adverse replayed extensions',()=>{
    const finish=s=>{
        const done=apply(s,'finish'),restored=restoreWorkout(JSON.parse(JSON.stringify(done)));
        assert.equal(restored.status,'session_ready');
        const receipt=workoutReceipts(restored.state).receipts[0];
        assert.equal(receipt.plannedWorkingSets,3);
        return amplifierExposure(restored.state,receipt);
    };
    let myo=base('myo_reps');
    for(let i=3;i<6;i++)myo=complete(myo,i,actual(90,4,0));
    const full=finish(myo);
    assert.equal(full.status,'completed');assert.equal(full.performedStages,3);
    let partial=base('lengthened_partials');partial=complete(partial,3,actual(90,5,0));
    const lengthened=finish(partial);
    assert.equal(lengthened.status,'completed');assert.equal(lengthened.type,'lengthened_partials');
    let broken=base('myo_reps');broken=complete(broken,3,{...actual(90,2,0),techniqueBreakdown:true});
    const bad=finish(broken);
    assert.equal(bad.status,'adverse');assert.equal(bad.performedStages,1);
    const feedback={fatigue:{low:0,moderate:0,high:2}},plateau={status:'plateau_candidate'};
    const review=(series,flag='no_specific_review_signal',performance=plateau)=>reviewAmplifierEffectiveness(series,flag,performance,feedback);
    assert.equal(review([full,full]).recommendation,'review_plateau_before_extension');
    assert.equal(review([full,lengthened]).recommendation,'hold_extension_changes_until_comparable');
    assert.equal(review([full,bad]).recommendation,'review_suspend_extension');
    assert.equal(review([full,full],'review_stalled_high_fatigue').recommendation,'review_recovery_before_extension');
    assert.equal(review([full,full],'no_specific_review_signal',{status:'progressing'}).recommendation,'maintain_reviewed_protocol');
    assert.equal(review([full,full]).mayAutoApply,false);
});

test('carryover audit refuses flagged extensions without removing straight sets or editing owned prescriptions',()=>{
    const week={id:'next-week',sessions:[{dayId:'upper',exercises:[
        {slotId:'new:triceps',exerciseId:'overhead_cable_triceps',sets:4,
            prescription:{advancedTechnique:{type:'myo_reps'},techniqueContext:{source:'authored'}}},
        {slotId:'curl',exerciseId:'db_curl',sets:4,prescription:{}}]}]};
    const feedback={fatigue:{low:0,moderate:0,high:2}};
    const assessment={status:'effectiveness_review',exercises:[
        {dayId:'upper',identity:{exerciseId:'overhead_cable_triceps',slotId:'old:triceps'},
            receiptIds:['actual-1','actual-2'],
            amplifier:reviewAmplifierEffectiveness([{type:'myo_reps',status:'adverse',adverse:true}],
                'review_discomfort',null,feedback)}]};
    const before=structuredClone(week);
    const blocked=auditAmplifierCarryover([week],assessment);
    assert.equal(blocked.status,'amplifier_carryover_review_required');
    assert.equal(blocked.conflicts[0].slotId,'new:triceps');
    assert.equal(blocked.conflicts[0].source,'authored');
    assert.deepEqual(blocked.conflicts[0].receiptIds,['actual-1','actual-2']);
    assert.deepEqual(week,before);
    const straight=structuredClone(week);delete straight.sessions[0].exercises[0].prescription.advancedTechnique;
    assert.equal(auditAmplifierCarryover([straight],assessment).status,'amplifier_carryover_pass');
    assert.equal(auditAmplifierCarryover([week],{status:'effectiveness_unresolved',reason:'NO_HISTORY'}).status,'amplifier_carryover_unavailable');
    const changedDay=structuredClone(week);changedDay.sessions[0].dayId='lower';
    assert.equal(auditAmplifierCarryover([changedDay],assessment).status,'amplifier_carryover_pass');
});

import {appendContinuousWeeks,planWeekHistory} from './continuous-history.mjs';

test('open amplifier decisions remain stable through archive rollover and close only by original identity',()=>{
    const row={policyVersion:'amplifier-suspension-v1',sourceWeekId:'w1',dayId:'upper',
        slotId:'triceps',exerciseId:'overhead_cable_triceps',type:'lengthened_partials',receiptIds:['prior'],
        protocol:{type:'lengthened_partials'},context:{source:'automatic',phase:'hypertrophy_accumulation'}};
    const make=(n,blockId='block-'+n,extra={})=>({id:'w'+n,absoluteWeek:n,blockId,weekInBlock:1,
        phase:'hypertrophy_accumulation',status:'completed',sessions:[],protectedSlotIds:[],...extra});
    const plan={id:'archive-suspension',continuous:{},weeks:Array.from({length:104},(_,i)=>make(i+1))};
    plan.weeks[1].amplifierSuspension=row;
    plan.weeks[2].amplifierSuspension=structuredClone(row);
    assert.equal(openAmplifierSuspensions(plan)[0].suspensionWeekId,'w2');
    const next=appendContinuousWeeks(plan,[make(105,'block-105',{status:'planned'}),
        make(106,'block-106',{status:'planned'}),make(107,'block-107',{status:'planned'})]);
    assert.equal(next.status,'history_ready',JSON.stringify(next));
    const rolled=JSON.parse(JSON.stringify({...plan,weeks:next.weeks,archivedBlocks:next.archivedBlocks}));
    assert.equal(rolled.archivedBlocks.length,3);
    assert.equal(openAmplifierSuspensions(rolled)[0].suspensionWeekId,'w2');
    const copied={...rolled,amplifierSuspensionSeeds:[{...row,dayId:'lower',receiptIds:[],
        suspensionWeekId:'w1',sourceWeekId:'w1',copyOrigin:{planId:'original',suspensionWeekId:'source-week'}}]};
    assert.equal(planWeekHistory(copied)[0].id,'w1');
    assert.equal(openAmplifierSuspensions(copied).length,2);
    rolled.weeks.at(-1).amplifierRestoration={policyVersion:'amplifier-restoration-v1',
        suspensionWeekId:'w3',dayId:'upper',exerciseId:row.exerciseId};
    assert.equal(openAmplifierSuspensions(rolled).length,1);
    rolled.weeks.at(-1).amplifierRestoration.suspensionWeekId='w2';
    assert.deepEqual(openAmplifierSuspensions(rolled),[]);
});

test('a healthy final set cannot trigger extensions after earlier adverse base work',()=>{
    for(const technique of ['myo_reps','drop_set','lengthened_partials']){
        for(const flag of ['pain','interrupted','nonComparable','techniqueBreakdown']){
            let s=start(technique);
            s=complete(s,0,{...actual(90),[flag]:true});
            s=complete(s,1,actual(90));s=complete(s,2,actual(90));
            assert.equal(s.rows.length,3);
            assert.equal(s.rows[2].extensionResolution,'BASE_EXPOSURE_NOT_ELIGIBLE');
            assert.equal(restRemainingSeconds(s,s.lastEventAt),90);
            s=apply(s,'finish');
            const replay=restoreWorkout(JSON.parse(JSON.stringify(s)));
            assert.equal(replay.status,'session_ready');
            assert.equal(workoutReceipts(replay.state).extensionReceipts.length,0);
            assert.equal(workoutReceipts(replay.state).receipts[0].sets[0][flag],true);
        }
    }
});

test('adverse amplifier exposure limits only earned progression using exact replayed working loads',()=>{
    const finish=s=>{
        s=apply(s,'finish');
        const receipt=workoutReceipts(s).receipts[0];
        return {workspace:{finishedWorkouts:[s],coachingReceipts:[receipt]},receipt};
    };
    let s=start('myo_reps');
    for(let i=0;i<3;i++)s=complete(s,i,actual(90,10,1));
    s=complete(s,3,{...actual(90,2,0),techniqueBreakdown:true});
    const {workspace,receipt}=finish(s),context={phase:'hypertrophy_accumulation',method:'double',sets:3,reps:[8,10],rir:1};
    const reviewed={status:'progression_review',reason:'ALL_SETS_EARNED_NEXT_INCREMENT',referenceId:receipt.receiptId,
        targets:[1,2,3].map(position=>({position,load:95,reps:8,rir:1,unit:'lb'}))};
    const request={workspace,reviewed,identity,unit:'lb',context,
        inventory:resolveLoadInventory(setup().exercises[0].technique.inventory)};
    const before=structuredClone(request),guard=constrainAmplifierProgression(request);
    assert.equal(guard.reason,'HOLD_AFTER_ADVERSE_AMPLIFIER');
    assert.ok(guard.targets.every(t=>t.load===90&&t.reps===10));
    assert.equal(guard.evidence.amplifierGuard.limited,true);
    assert.deepEqual(request,before);
    const reduced={...reviewed,targets:reviewed.targets.map(t=>({...t,load:85}))};
    assert.deepEqual(constrainAmplifierProgression({...request,reviewed:reduced}).targets,reduced.targets);
    const different={...request,identity:{...identity,equipmentInstanceId:'other-machine'}};
    assert.deepEqual(constrainAmplifierProgression(different),reviewed);
    const corrupt=structuredClone(workspace);corrupt.coachingReceipts[0].sets[0].reps++;
    assert.equal(constrainAmplifierProgression({...request,workspace:corrupt}).reason,'AMPLIFIER_PROGRESSION_RECEIPT_MISMATCH');
    let healthy=start('myo_reps');
    for(let i=0;i<3;i++)healthy=complete(healthy,i,actual(90,10,1));
    for(let i=3;i<6;i++)healthy=complete(healthy,i,actual(90,4,0));
    const normal=finish(healthy);
    assert.deepEqual(constrainAmplifierProgression({...request,workspace:normal.workspace,
        reviewed:{...reviewed,referenceId:normal.receipt.receiptId}}),reviewed);
});

test('automatic amplifier reentry needs two comparable tolerated held exposures and exact adverse origin',()=>{
    const context={phase:'hypertrophy_accumulation',method:'double',sets:3,reps:[8,10],rir:1};
    const workspace={finishedWorkouts:[],coachingReceipts:[],exerciseFeedbackEvents:[]};
    function finish(s){
        s=apply(s,'finish');
        const receipt=workoutReceipts(s).receipts[0];
        workspace.finishedWorkouts.push(s);workspace.coachingReceipts.push(receipt);
        return receipt;
    }
    let adverse=start('myo_reps');
    for(let i=0;i<3;i++)adverse=complete(adverse,i,actual(90,10,1));
    adverse=complete(adverse,3,{...actual(90,2,0),techniqueBreakdown:true});
    const origin=finish(adverse);
    const request={workspace,identity,unit:'lb',context,type:'myo_reps',asOf:100000};
    const first=reviewAutomaticAmplifierHold({...request,guard:{receiptId:origin.receiptId,exposure:{adverse:true}}});
    assert.equal(first.hold.receiptId,origin.receiptId);
    function held(id,time,feedback,short=false,rirSource){
        const raw=setup();raw.workoutId=id;raw.issuedAt=time;
        const ex=raw.exercises[0];delete ex.technique;
        ex.amplifierHold=structuredClone(first.hold);ex.progressionContext=context;
        if(short){
            const other={...identity,slotId:'curl',exerciseId:'cable_curl'};
            raw.exercises.push({identity:other,unit:'lb',targets:[target(25),target(25)]});
            raw.shortSession={status:'short_session_review',policyVersion:'short-session-v1',
                selections:[{slotId:identity.slotId,plannedSets:3,selectedSets:3,reason:'protected'},
                    {slotId:other.slotId,plannedSets:2,selectedSets:0,reason:'ordinary'}],omittedSets:2};
        }
        const issued=issueWorkout(raw);assert.equal(issued.status,'session_ready',JSON.stringify(issued));
        let s=issued.state;
        for(let i=0;i<3;i++)s=complete(s,i,{...actual(90,10,1),...(rirSource?{rirSource}:{})});
        const r=finish(s);
        if(feedback)workspace.exerciseFeedbackEvents.push({id:id+'-feedback',workoutId:id,slotId:identity.slotId,
            at:r.completedAt+1,previousEventId:null,feedback});
        return r;
    }
    const tolerated={discomfort:'none',fatigue:'moderate',stimulus:'moderate'};
    const one=held('held-one',20000,tolerated);
    assert.equal(reviewAutomaticAmplifierHold(request).hold.receiptId,origin.receiptId);
    const two=held('held-two',40000,null);
    assert.equal(reviewAutomaticAmplifierHold(request).hold.receiptId,origin.receiptId);
    workspace.exerciseFeedbackEvents.push({id:'held-two-feedback',workoutId:two.workoutId,slotId:identity.slotId,
        at:two.completedAt+1,previousEventId:null,feedback:tolerated});
    const result=reviewAutomaticAmplifierHold(request);
    assert.equal(result.hold,null);
    assert.deepEqual(result.reentry.heldReceiptIds,[one.receiptId,two.receiptId]);
    assert.equal(result.reentry.adverseReceiptId,origin.receiptId);
    assert.ok(reviewAutomaticAmplifierHold({...request,context:{...context,rir:2}}).hold);
    const wrong=structuredClone(workspace);wrong.coachingReceipts[0].sets[0].reps++;
    assert.equal(reviewAutomaticAmplifierHold({...request,workspace:wrong}).reason,'AMPLIFIER_HOLD_LINEAGE_REVIEW_REQUIRED');
    workspace.exerciseFeedbackEvents.push({id:'held-two-correction',workoutId:two.workoutId,slotId:identity.slotId,
        at:two.completedAt+2,previousEventId:'held-two-feedback',feedback:{discomfort:'none',fatigue:'high'}});
    assert.ok(reviewAutomaticAmplifierHold(request).hold);
    const shortened=held('held-short',50000,tolerated,true);
    assert.equal(shortened.timeLimitedSession,true);
    assert.ok(shortened.sets.every(s=>s.status==='performed'));
    assert.equal(shortened.shortened,undefined);
    const snapshot=workspace.finishedWorkouts.at(-1);
    assert.equal(snapshot.rows.filter(r=>r.omissionReason==='TIME_LIMIT').length,2);
    assert.deepEqual(restoreWorkout(snapshot).state,snapshot);
    assert.ok(reviewAutomaticAmplifierHold(request).hold);
    const three=held('held-three',60000,tolerated);
    const before=structuredClone(workspace);
    assert.ok(reviewAutomaticAmplifierHold(request).hold,'do not skip altered exposure to older tolerated work');
    assert.deepEqual(workspace,before);
    const four=held('held-four',80000,tolerated);
    const accepted=reviewAutomaticAmplifierHold(request);
    assert.equal(accepted.hold,null);
    assert.deepEqual(accepted.reentry.heldReceiptIds,[three.receiptId,four.receiptId]);
    assert.deepEqual(workspace.finishedWorkouts.slice(0,-1),before.finishedWorkouts);
    assert.deepEqual(workspace.coachingReceipts.slice(0,-1),before.coachingReceipts);
    held('held-prefilled',90000,tolerated,false,'prefilled');
    assert.equal(reviewAutomaticAmplifierHold(request).hold.receiptId,origin.receiptId);
    const explicitOne=held('held-explicit-one',110000,tolerated,false,'reported');
    const later={...request,asOf:150000};
    assert.equal(reviewAutomaticAmplifierHold(later).hold.receiptId,origin.receiptId);
    const explicitTwo=held('held-explicit-two',130000,tolerated,false,'reported');
    assert.deepEqual(reviewAutomaticAmplifierHold(later).reentry.heldReceiptIds,[explicitOne.receiptId,explicitTwo.receiptId]);
    console.log('M3E_AMPLIFIER_SHORT_REENTRY_GUARD',JSON.stringify({actual:true,protectedSets:3,omittedSets:2,
        completeShortNotComparable:true,noOlderBypass:true,oneFullStillHeld:true,twoFullReentry:true,exactLineage:true,coldReplay:true,immutable:true}));
});

test('an intervening unmarked straight workout cannot erase a replayed automatic amplifier hold',()=>{
    const context={phase:'hypertrophy_accumulation',method:'double',sets:3,reps:[8,10],rir:1};
    const workspace={finishedWorkouts:[],coachingReceipts:[],exerciseFeedbackEvents:[]};
    const finish=(s,destination=workspace)=>{
        s=apply(s,'finish');assert.deepEqual(restoreWorkout(s).state,s);
        const receipt=workoutReceipts(s).receipts[0];
        destination.finishedWorkouts.push(s);destination.coachingReceipts.push(receipt);return receipt;
    };
    let adverse=start('myo_reps');
    for(let i=0;i<3;i++)adverse=complete(adverse,i,actual(90,10,1));
    adverse=complete(adverse,3,{...actual(90,2,0),techniqueBreakdown:true});
    const origin=finish(adverse),request={workspace,identity,unit:'lb',context,type:'myo_reps',asOf:200000};
    const hold=reviewAutomaticAmplifierHold({...request,guard:{receiptId:origin.receiptId,exposure:{adverse:true}}}).hold;
    const visit=(id,time,marker,reentry,destination=workspace,stageLimit=3,interrupt=false)=>{
        const raw=setup();raw.workoutId=id;raw.issuedAt=time;
        const ex=raw.exercises[0];ex.progressionContext=context;
        if(!reentry)delete ex.technique;
        if(marker)ex.amplifierHold=structuredClone(marker);
        if(reentry)ex.amplifierReentry=structuredClone(reentry);
        const issued=issueWorkout(raw);assert.equal(issued.status,'session_ready',JSON.stringify(issued));
        let s=issued.state;
        for(let i=0;i<3;i++)s=complete(s,i,actual(90,10,1));
        if(reentry){
            if(interrupt){
                const anchor=captureWorkoutClock(s,{wallMs:s.lastEventAt,elapsedMs:s.lastEventAt,timebaseId:'reentry-a'}).anchor;
                const sample={wallMs:s.lastEventAt+600000,elapsedMs:1000,timebaseId:'reentry-b'};
                const recovery=reviewWorkoutClockRecovery(s,anchor,sample,'restart_remaining');
                assert.equal(recovery.status,'workout_clock_recovery_review');
                s=apply(s,'recover_clock',{at:recovery.at,approved:true,recovery});
            }
            for(let i=3;i<3+stageLimit;i++){
                if(interrupt)s=apply(s,'complete',{rowId:s.rows[i].id,actual:actual(90,4,0),at:Math.max(s.lastEventAt+1000,s.timer?.deadline??0)});
                else s=complete(s,i,actual(90,4,0));
            }
            if(stageLimit<3)s=apply(s,'stop_extensions',{rowId:s.rows[3+stageLimit].id});
        }
        const r=finish(s,destination);
        destination.exerciseFeedbackEvents.push({id:id+'-feedback',workoutId:id,slotId:identity.slotId,
            at:r.completedAt+1,previousEventId:null,feedback:{discomfort:'none',fatigue:'moderate',stimulus:'moderate'}});
        return r;
    };
    // Technique disabled before the next issue: there is not yet a hold
    // marker, but the actual adverse response still owns the local lineage.
    const unmarkedFirst=visit('ordinary-before-hold',15000);
    const beforeFirst=structuredClone(workspace);
    assert.deepEqual(reviewAutomaticAmplifierHold(request).hold,hold);
    assert.deepEqual(workspace,beforeFirst);
    const other={...request,identity:{...identity,equipmentInstanceId:'other-machine'}};
    assert.equal(reviewAutomaticAmplifierHold(other).hold,null);
    const originalGuard={receiptId:origin.receiptId,exposure:{adverse:true}};
    assert.deepEqual(reviewAutomaticAmplifierHold({...request,guard:originalGuard}).hold,hold);
    assert.equal(reviewAutomaticAmplifierHold({...other,guard:originalGuard}).reason,'AMPLIFIER_HOLD_LINEAGE_REVIEW_REQUIRED');
    assert.equal(reviewAutomaticAmplifierHold({...request,guard:{...originalGuard,receiptId:unmarkedFirst.receiptId}}).reason,
        'AMPLIFIER_HOLD_LINEAGE_REVIEW_REQUIRED');
    const corrupted=structuredClone(workspace);corrupted.coachingReceipts[0].sets[0].reps++;
    assert.equal(reviewAutomaticAmplifierHold({...request,workspace:corrupted}).reason,'AMPLIFIER_HOLD_LINEAGE_REVIEW_REQUIRED');
    const missingBeforeHold=structuredClone(workspace);
    missingBeforeHold.coachingReceipts=missingBeforeHold.coachingReceipts.filter(r=>r.receiptId!==origin.receiptId);
    assert.equal(reviewAutomaticAmplifierHold({...request,workspace:missingBeforeHold}).reason,'AMPLIFIER_HOLD_LINEAGE_REVIEW_REQUIRED');
    const first=visit('held-before',20000,hold);
    const unmarked=visit('ordinary-between',40000);
    const before=structuredClone(workspace),retained=reviewAutomaticAmplifierHold(request);
    assert.deepEqual(retained.hold,hold);assert.deepEqual(workspace,before);
    const one=visit('held-after-one',60000,hold);
    assert.deepEqual(reviewAutomaticAmplifierHold(request).hold,hold);
    const two=visit('held-after-two',80000,hold);
    const restored=reviewAutomaticAmplifierHold(request);
    assert.equal(restored.hold,null);assert.deepEqual(restored.reentry.heldReceiptIds,[one.receiptId,two.receiptId]);
    assert.equal(restored.reentry.adverseReceiptId,origin.receiptId);
    assert.deepEqual(reviewAutomaticAmplifierHold({...request,guard:originalGuard}),restored);
    const broken=structuredClone(workspace);
    broken.coachingReceipts.find(r=>r.receiptId===two.receiptId).sets[0].reps++;
    assert.equal(reviewAutomaticAmplifierHold({...request,workspace:broken}).reason,'AMPLIFIER_HOLD_LINEAGE_REVIEW_REQUIRED');
    const superseded=structuredClone(workspace);
    const adverseVisit=(id,time,destination)=>{
        const raw=setup();raw.workoutId=id;raw.issuedAt=time;
        raw.exercises[0].progressionContext=context;
        let s=issueWorkout(raw).state;
        for(let i=0;i<3;i++)s=complete(s,i,actual(90,10,1));
        s=complete(s,3,{...actual(90,2,0),techniqueBreakdown:true});
        return finish(s,destination);
    };
    const newOrigin=adverseVisit('second-adverse-before-held',50000,superseded);
    const staleHold=reviewAutomaticAmplifierHold({...request,workspace:superseded});
    assert.equal(staleHold.reason,'AMPLIFIER_HOLD_LINEAGE_REVIEW_REQUIRED');
    assert.equal(staleHold.detail,newOrigin.receiptId);
    const staleReentry=structuredClone(superseded);
    visit('stale-origin-reentry',100000,null,restored.reentry,staleReentry);
    assert.equal(reviewAutomaticAmplifierHold({...request,workspace:staleReentry}).reason,'AMPLIFIER_HOLD_LINEAGE_REVIEW_REQUIRED');
    const forged=structuredClone(workspace);
    visit('nonconsecutive-reentry',100000,null,{...restored.reentry,heldReceiptIds:[first.receiptId,two.receiptId]},forged);
    assert.equal(reviewAutomaticAmplifierHold({...request,workspace:forged}).reason,'AMPLIFIER_HOLD_LINEAGE_REVIEW_REQUIRED');
    const gap=structuredClone(workspace);
    const between=visit('missing-straight-between-held',70000,null,null,gap);
    gap.coachingReceipts=gap.coachingReceipts.filter(r=>r.receiptId!==between.receiptId);
    assert.equal(reviewAutomaticAmplifierHold({...request,workspace:gap}).reason,'AMPLIFIER_HOLD_LINEAGE_REVIEW_REQUIRED');
    const noFeedback=structuredClone(workspace);
    noFeedback.exerciseFeedbackEvents=noFeedback.exerciseFeedbackEvents.filter(e=>e.workoutId!==one.workoutId);
    visit('unreported-reentry',100000,null,restored.reentry,noFeedback);
    assert.equal(reviewAutomaticAmplifierHold({...request,workspace:noFeedback}).reason,'AMPLIFIER_HOLD_LINEAGE_REVIEW_REQUIRED');
    // Independent branches of the same genuinely earned reentry. A
    // stop or incomplete trial must not clear suspension merely because
    // issuance contains an authorized marker.
    for(const stageLimit of [0,1]){
        const branch=structuredClone(workspace),predecessors=structuredClone(branch);
        const trial=visit('incomplete-reentry-'+stageLimit,100000,null,restored.reentry,branch,stageLimit);
        const snapshot=branch.finishedWorkouts.at(-1),derived=workoutReceipts(snapshot);
        assert.deepEqual(restoreWorkout(snapshot).state,snapshot);
        assert.equal(amplifierExposure(snapshot,trial).status,stageLimit?'partial':'not_performed');
        assert.equal(derived.extensionReceipts.filter(r=>r.status==='performed').length,stageLimit);
        assert.ok(derived.extensionReceipts.filter(r=>r.status==='skipped').every(r=>r.actual===null&&r.stopReason==='ATHLETE_STOP'));
        const trialRequest={...request,workspace:branch};
        assert.deepEqual(reviewAutomaticAmplifierHold(trialRequest).hold,hold);
        visit('ordinary-after-incomplete-'+stageLimit,120000,null,null,branch);
        assert.deepEqual(reviewAutomaticAmplifierHold(trialRequest).hold,hold);
        const heldOne=visit('fresh-held-one-'+stageLimit,140000,hold,null,branch);
        assert.deepEqual(reviewAutomaticAmplifierHold(trialRequest).hold,hold);
        const heldTwo=visit('fresh-held-two-'+stageLimit,160000,hold,null,branch);
        const earned=reviewAutomaticAmplifierHold(trialRequest);
        assert.equal(earned.hold,null);
        assert.deepEqual(earned.reentry.heldReceiptIds,[heldOne.receiptId,heldTwo.receiptId]);
        assert.equal(earned.reentry.adverseReceiptId,origin.receiptId);
        visit('completed-retrial-'+stageLimit,180000,null,earned.reentry,branch);
        assert.equal(reviewAutomaticAmplifierHold(trialRequest).hold,null);
        assert.deepEqual(branch.finishedWorkouts.slice(0,predecessors.finishedWorkouts.length),predecessors.finishedWorkouts);
        assert.deepEqual(branch.coachingReceipts.slice(0,predecessors.coachingReceipts.length),predecessors.coachingReceipts);
        assert.deepEqual(branch.exerciseFeedbackEvents.slice(0,predecessors.exerciseFeedbackEvents.length),predecessors.exerciseFeedbackEvents);
    }
    const interrupted=structuredClone(workspace),interruptedBefore=structuredClone(interrupted);
    const interruptedReceipt=visit('interrupted-completed-reentry',100000,null,restored.reentry,interrupted,3,true);
    const interruptedSnapshot=interrupted.finishedWorkouts.at(-1);
    assert.equal(amplifierExposure(interruptedSnapshot,interruptedReceipt).status,'completed');
    assert.ok(interruptedSnapshot.events.some(e=>e.type==='recover_clock'));
    assert.deepEqual(restoreWorkout(interruptedSnapshot).state,interruptedSnapshot);
    assert.deepEqual(reviewAutomaticAmplifierHold({...request,workspace:interrupted,asOf:interruptedReceipt.completedAt+1}).hold,hold);
    assert.deepEqual(interrupted.finishedWorkouts.slice(0,-1),interruptedBefore.finishedWorkouts);
    assert.deepEqual(interrupted.coachingReceipts.slice(0,-1),interruptedBefore.coachingReceipts);
    console.log('M3E_AUTOMATIC_AMPLIFIER_INCOMPLETE_REENTRY',JSON.stringify({actual:true,stoppedRetained:true,partialRetained:true,interruptedRetained:true,noInventedActuals:true,unmarkedRetained:true,oneFreshHeld:true,twoFreshReentry:true,completedRetrialClears:true,exactOrigin:true,coldReplay:true,immutable:true}));
    const reentered=visit('explicit-reentry',100000,null,restored.reentry);
    visit('ordinary-after-reentry',120000);
    assert.equal(reviewAutomaticAmplifierHold(request).hold,null);
    assert.equal(reviewAutomaticAmplifierHold({...request,guard:originalGuard}).hold,null);
    const lateFeedback=structuredClone(workspace);
    lateFeedback.exerciseFeedbackEvents.push({id:'later-correction',workoutId:one.workoutId,slotId:identity.slotId,
        at:reentered.completedAt+1,previousEventId:'held-after-one-feedback',feedback:{discomfort:'none',fatigue:'high'}});
    assert.equal(reviewAutomaticAmplifierHold({...request,workspace:lateFeedback}).hold,null);
    const newAdverse=structuredClone(workspace);
    const freshOrigin=adverseVisit('fresh-adverse-after-reentry',140000,newAdverse);
    visit('fresh-unmarked-after-adverse',160000,null,null,newAdverse);
    assert.equal(reviewAutomaticAmplifierHold({...request,workspace:newAdverse}).hold.receiptId,freshOrigin.receiptId);
    assert.equal(reviewAutomaticAmplifierHold({...request,workspace:newAdverse,guard:originalGuard}).hold.receiptId,freshOrigin.receiptId);
    const withoutOrigin=structuredClone(workspace);
    withoutOrigin.coachingReceipts=withoutOrigin.coachingReceipts.filter(r=>r.receiptId!==origin.receiptId);
    assert.equal(reviewAutomaticAmplifierHold({...request,workspace:withoutOrigin}).reason,'AMPLIFIER_HOLD_LINEAGE_REVIEW_REQUIRED');
    const withoutHeld=structuredClone(workspace);
    withoutHeld.coachingReceipts=withoutHeld.coachingReceipts.filter(r=>r.receiptId!==one.receiptId);
    assert.equal(reviewAutomaticAmplifierHold({...request,workspace:withoutHeld}).reason,'AMPLIFIER_HOLD_LINEAGE_REVIEW_REQUIRED');
    assert.deepEqual(workspace.finishedWorkouts.slice(0,before.finishedWorkouts.length),before.finishedWorkouts);
    assert.deepEqual(workspace.coachingReceipts.slice(0,before.coachingReceipts.length),before.coachingReceipts);
    console.log('M3E_AMPLIFIER_UNMARKED_LINEAGE',JSON.stringify({actual:true,unmarkedRetained:true,oneFreshHeld:true,twoFreshReentry:true,
        exactOrigin:true,noOlderBypass:true,tamperRefused:true,explicitReentryClears:true,coldReplay:true,immutable:true,
        completedWorkouts:workspace.finishedWorkouts.length}));
    console.log('M3E_AMPLIFIER_UNMARKED_ORIGIN',JSON.stringify({actual:true,unmarkedBeforeHold:true,exactScope:true,
        corruptOriginRefused:true,missingOriginRefused:true,missingHeldRefused:true,explicitReentry:true,
        coldReplay:true,immutable:true,completedWorkouts:workspace.finishedWorkouts.length}));
    console.log('M3E_AMPLIFIER_REENTRY_AUTHORITY',JSON.stringify({actual:true,missingBeforeHoldRefused:true,
        nonconsecutiveRefused:true,missingStraightRefused:true,unreportedRefused:true,
        validReentry:true,laterFeedbackPreservesAsOf:true,exactScope:true,coldReplay:true,immutable:true,
        completedWorkouts:workspace.finishedWorkouts.length}));
    console.log('M3E_AMPLIFIER_SUPERSEDED_ORIGIN',JSON.stringify({actual:true,staleHoldRefused:true,
        staleReentryRefused:true,exactNewOrigin:true,freshAdverseRetainedAcrossUnmarked:true,
        validPriorReentry:true,coldReplay:true,immutable:true}));
    console.log('M3E_AMPLIFIER_GUARD_AUTHORITY',JSON.stringify({actual:true,validGuard:true,
        unrelatedEquipmentRefused:true,nonAdverseGuardRefused:true,earnedReentryNotBypassed:true,
        completedReentryNotBypassed:true,newAdverseWins:true,coldReplay:true,immutable:true,
        completedWorkouts:workspace.finishedWorkouts.length}));
});

test('new trigger policy preserves historical unversioned adverse-base extension events',()=>{
    let s=start('myo_reps');
    assert.equal(s.issuance.amplifierTriggerPolicy,'all-working-sets-v2');
    for(let i=0;i<3;i++)s=complete(s,i,actual(90,10,1));
    for(let i=3;i<6;i++)s=complete(s,i,actual(90,4,0));
    s=apply(s,'finish');
    // Reconstruct an old issuance/event log which predates all-set
    // eligibility. The saved rows are not trusted by the replay.
    const historical=structuredClone(s);
    delete historical.issuance.amplifierTriggerPolicy;
    historical.events[0].actual.pain=true;
    const legacy=restoreWorkout(historical);
    assert.equal(legacy.status,'session_ready',JSON.stringify(legacy));
    assert.equal(legacy.state.issuance.amplifierTriggerPolicy,undefined);
    const receipts=workoutReceipts(legacy.state);
    assert.equal(receipts.extensionReceipts.length,3);
    assert.equal(receipts.receipts[0].sets[0].pain,true);
    assert.equal(restoreWorkout(JSON.parse(JSON.stringify(legacy.state))).status,'session_ready');
    const newVersion=structuredClone(historical);
    newVersion.issuance.amplifierTriggerPolicy='all-working-sets-v2';
    assert.equal(restoreWorkout(newVersion).status,'session_unresolved');
});

test('unversioned experimental strict completed workout is recovered without fabricating extension receipts',()=>{
    let s=start('myo_reps');
    s=complete(s,0,{...actual(90),techniqueBreakdown:true});
    s=complete(s,1,actual(90));s=complete(s,2,actual(90));s=apply(s,'finish');
    const legacyStrict=structuredClone(s);
    delete legacyStrict.issuance.amplifierTriggerPolicy;
    const recovered=restoreWorkout(legacyStrict);
    assert.equal(recovered.status,'session_ready',JSON.stringify(recovered));
    assert.deepEqual(recovered.state,s);
    assert.equal(workoutReceipts(recovered.state).extensionReceipts.length,0);
});

test('ambiguous unversioned active replay never invents pending extensions or chooses a corrupt projection',()=>{
    let s=start('myo_reps');
    s=complete(s,0,{...actual(90),techniqueBreakdown:true});
    s=complete(s,1,actual(90));s=complete(s,2,actual(90));
    const saved=structuredClone(s);
    delete saved.issuance.amplifierTriggerPolicy;
    const reopened=restoreWorkout(saved);
    assert.equal(reopened.status,'session_ready',JSON.stringify(reopened));
    assert.deepEqual(reopened.state,s);
    assert.equal(reopened.state.rows.length,3);
    assert.equal(restRemainingSeconds(reopened.state,s.lastEventAt),90);
    const corrupt=structuredClone(saved);corrupt.timer.deadline++;
    assert.equal(restoreWorkout(corrupt).reason,'AMBIGUOUS_AMPLIFIER_TRIGGER_REPLAY');
    // If no old extension has been derived, the active log can migrate
    // without altering execution state and enforce the stricter rule.
    let early=start('myo_reps');
    early=complete(early,0,{...actual(90),techniqueBreakdown:true});
    const unversioned=structuredClone(early);delete unversioned.issuance.amplifierTriggerPolicy;
    assert.deepEqual(restoreWorkout(unversioned).state,early);
    // Completed legacy extension history is independently reproducible,
    // not inferred from mutable summaries.
    let healthy=base('myo_reps');
    const old=structuredClone(healthy);delete old.issuance.amplifierTriggerPolicy;
    old.events[0].actual.pain=true;old.rows[0].actual.pain=true;
    const retained=restoreWorkout(old);
    assert.equal(retained.status,'session_ready',JSON.stringify(retained));
    assert.equal(retained.state.issuance.amplifierTriggerPolicy,undefined);
    assert.equal(retained.state.rows.length,6);
    assert.deepEqual(retained.state.timer,old.timer);
});

import {captureWorkoutClock,reviewWorkoutClockRecovery,projectWorkoutClock} from './workout-clock.mjs';
for(const type of ['myo_reps','drop_set','lengthened_partials'])test('clock recovery preserves pending '+type+' stages and exact base load',()=>{
    let s=base(type);
    const anchor=captureWorkoutClock(s,{wallMs:s.lastEventAt,elapsedMs:s.lastEventAt,timebaseId:'boot-a'}).anchor;
    const sample={wallMs:s.lastEventAt+600000,elapsedMs:1000,timebaseId:'boot-b'};
    assert.equal(reviewWorkoutClockRecovery(s,anchor,sample,'dismiss_countdown').reason,'PENDING_EXTENSION_REST_REQUIRES_RESTART');
    const review=reviewWorkoutClockRecovery(s,anchor,sample,'restart_remaining');
    assert.equal(review.status,'workout_clock_recovery_review');
    const old=structuredClone(s);
    s=apply(s,'recover_clock',{at:review.at,approved:true,recovery:review});
    assert.deepEqual(s.rows,old.rows);
    const newAnchor=captureWorkoutClock(s,sample).anchor;
    assert.equal(projectWorkoutClock(s,newAnchor,sample).remainingSeconds,old.timer?
        Math.ceil((old.timer.deadline-old.lastEventAt)/1000):null);
    while(s.rows.some(r=>r.kind==='extension'&&r.status==='pending')){
        const row=s.rows.find(r=>r.kind==='extension'&&r.status==='pending');
        s=apply(s,'complete',{rowId:row.id,actual:actual(row.issuedTarget.load,row.issuedTarget.repRange[0],0),
            at:Math.max(s.lastEventAt+1000,s.timer?.deadline??0)});
    }
    s=apply(s,'finish');
    const reopened=restoreWorkout(JSON.parse(JSON.stringify(s)));
    assert.equal(reopened.status,'session_ready');
    const receipts=workoutReceipts(reopened.state);
    assert.deepEqual(receipts.receipts[0].sets.map(x=>x.load),[100,100,90]);
    assert.equal(receipts.extensionReceipts.length,old.rows.length-3);
    assert.ok(receipts.extensionReceipts.every(r=>r.status==='performed'));
});

test('stopping pending extensions after clock recovery preserves ordinary rest without counting unknown interval',()=>{
    let s=base('myo_reps');
    const sample={wallMs:s.lastEventAt+600000,elapsedMs:1000,timebaseId:'boot-b'};
    const anchor=captureWorkoutClock(s,{wallMs:s.lastEventAt,elapsedMs:s.lastEventAt,timebaseId:'boot-a'}).anchor;
    const q=reviewWorkoutClockRecovery(s,anchor,sample,'restart_remaining');
    const old=structuredClone(s.rows.slice(0,3));
    s=apply(s,'recover_clock',{at:q.at,approved:true,recovery:q});
    s=apply(s,'stop_extensions',{rowId:s.rows[3].id,at:q.at+1000});
    assert.deepEqual(s.rows.slice(0,3),old);
    assert.equal(restRemainingSeconds(s,q.at+1000),89);
    assert.ok(s.rows.slice(3).every(r=>r.status==='skipped'&&r.actual===null));
    assert.deepEqual(restoreWorkout(JSON.parse(JSON.stringify(s))).state,s);
});

test('amplifier correction cannot turn an earlier performed stage into a stop or remove a recorded stop',()=>{
    let s=base('myo_reps');
    for(const i of [3,4,5])s=complete(s,i,actual(90,4));
    s=apply(s,'finish');
    const fix=(state,row,changes)=>event(state,'correct_finished_actual',{rowId:row.id,
        before:structuredClone(row.actual),actual:{...row.actual,...changes}});
    assert.equal(reduceWorkout(s,fix(s,s.rows[3],{reps:2})).reason,'CORRECTION_CHANGES_EXTENSION_SEQUENCE');
    const final=reduceWorkout(s,fix(s,s.rows[5],{reps:2}));
    assert.equal(final.status,'session_ready');
    assert.equal(final.state.rows[5].actual.reps,2);
    assert.deepEqual(restoreWorkout(final.state).state,final.state);
    let stopped=base('myo_reps');
    stopped=complete(stopped,3,actual(90,2));stopped=apply(stopped,'finish');
    assert.equal(reduceWorkout(stopped,fix(stopped,stopped.rows[3],{reps:4})).reason,'CORRECTION_CHANGES_EXTENSION_STOP');
    const safe=reduceWorkout(stopped,fix(stopped,stopped.rows[3],{reps:1}));
    assert.equal(safe.status,'session_ready');
    assert.deepEqual(safe.state.rows.slice(4),stopped.rows.slice(4));
});


test('manual Drop and Myo use final actual load, explicit consent, stop, separate receipts and cold replay',()=>{
    for(const type of ['drop_set','myo_reps']){
        const input=setup(type),config=input.exercises[0].technique;delete input.exercises[0].technique;input.exercises[0].role='hypertrophy_isolation';
        let s=issueWorkout(input).state;s=complete(s,0,actual(100));s=complete(s,1,actual(100));s=complete(s,2,actual(90));
        const before=structuredClone(s),review={status:'manual_amplifier_review',policyVersion:'manual-amplifier-v1',workoutId:s.workoutId,workoutRevision:s.revision,slotId:identity.slotId,baseRowId:s.rows[2].id,...config,
            audit:{workingSets:3,extraFatigueSetUnits:config.protocol.extraFatigueSetUnits,beforeSeconds:400,afterSeconds:400+config.protocol.extraSeconds,maximumSeconds:800}};
        assert.equal(reduceWorkout(s,event(s,'start_manual_amplifier',{review})).reason,'EXPLICIT_MANUAL_AMPLIFIER_APPROVAL_REQUIRED');
        assert.equal(reduceWorkout(s,{...event(s,'start_manual_amplifier',{review,approved:true}),at:s.lastEventAt+31000}).reason,'MANUAL_AMPLIFIER_REST_WINDOW_EXPIRED');
        s=apply(s,'start_manual_amplifier',{review,approved:true});assert.deepEqual(s.issuance,before.issuance);
        assert.deepEqual(s.rows.slice(3).map(r=>r.target.load),type==='drop_set'?[70,50]:[90,90,90]);
        assert.deepEqual(restoreWorkout(JSON.parse(JSON.stringify(s))).state,s);
        assert.equal(reduceWorkout(s,event(s,'undo',{rowId:s.rows[2].id})).reason,'RESOLVED_EXTENSION_PROTECTS_BASE');
        s=complete(s,3,actual(s.rows[3].target.load,type==='drop_set'?8:4,1));s=apply(s,'stop_extensions',{rowId:s.rows[4].id});s=apply(s,'finish');
        const receipts=workoutReceipts(s);assert.equal(receipts.receipts[0].plannedWorkingSets,3);assert.equal(receipts.extensionReceipts[0].manualAmplifier,true);
        assert.equal(amplifierExposure(s,receipts.receipts[0]).type,type);assert.deepEqual(restoreWorkout(s).state,s);
    }
});


test('prefilled final effort cannot trigger any amplifier; same numeric reported effort can',()=>{
    for(const type of ['myo_reps','drop_set','lengthened_partials']){
        let s=start(type);s=complete(s,0,actual(100));s=complete(s,1,actual(100));
        const draft=complete(s,2,{...actual(90),rirSource:'prefilled'});
        assert.equal(draft.rows.length,3);
        assert.equal(draft.rows[2].extensionResolution,'FINAL_WORKING_EFFORT_NOT_REPORTED');
        assert.equal(restRemainingSeconds(draft,draft.lastEventAt),90);
        assert.deepEqual(restoreWorkout(draft).state,draft);
        const reported=complete(s,2,{...actual(90),rirSource:'reported'});
        assert.ok(reported.rows.length>3);
        assert.equal(reported.rows[3].baseRowId,reported.rows[2].id);
        assert.equal(reported.rows[3].target.load,type==='drop_set'?70:90);
        assert.deepEqual(restoreWorkout(reported).state,reported);
    }
});


test('historical unversioned amplifier events replay under their original effort rules; new issuance cannot omit the guard',()=>{
    let s=start('myo_reps');
    assert.equal(s.issuance.effortEvidencePolicy,'reported-effort-v1');
    s=complete(s,0,actual(100));s=complete(s,1,actual(100));
    const old=structuredClone(complete(s,2,{...actual(90),rirSource:'reported'}));
    delete old.issuance.effortEvidencePolicy;
    old.events.at(-1).actual.rirSource='prefilled';
    old.rows[2].actual.rirSource='prefilled';
    assert.deepEqual(restoreWorkout(old).state,old);
    const restored=restoreWorkout(old).state;
    assert.equal(restored.rows.length,6);
    const modern=complete(s,2,{...actual(90),rirSource:'prefilled'});
    assert.equal(modern.rows.length,3);
    assert.deepEqual(restoreWorkout(modern).state,modern);
    const invalid=setup();invalid.effortEvidencePolicy='unknown';
    assert.equal(issueWorkout(invalid).reason,'INVALID_EFFORT_EVIDENCE_POLICY');
    console.log('M3E_EFFORT_POLICY_REPLAY',JSON.stringify({legacyExact:true,modernGuard:true,modernReplay:true,unknownRefused:true}));
});


test('transitional strict effort snapshots recover only from exact independently reconstructed events',()=>{
    let s=start('myo_reps');s=complete(s,0,actual(100));s=complete(s,1,actual(100));
    s=complete(s,2,{...actual(90),rirSource:'prefilled'});
    assert.equal(s.rows.length,3);
    const transition=structuredClone(s);delete transition.issuance.effortEvidencePolicy;
    const review=restoreWorkout(transition);
    assert.equal(review.reason,'TRANSITIONAL_EFFORT_POLICY_REVIEW_REQUIRED');
    assert.deepEqual(review.state,s);
    assert.equal(transition.issuance.effortEvidencePolicy,undefined);
    const finished=apply(s,'finish'),historical=structuredClone(finished);delete historical.issuance.effortEvidencePolicy;
    const restored=restoreWorkout(historical);
    assert.equal(restored.reason,'REPLAYED_TRANSITIONAL_EFFORT');
    assert.deepEqual(restored.state,historical);
    assert.deepEqual(workoutReceipts(restored.state),workoutReceipts(finished));
    const forged=structuredClone(transition);forged.rows[2].actual.reps++;
    assert.notEqual(restoreWorkout(forged).reason,'TRANSITIONAL_EFFORT_POLICY_REVIEW_REQUIRED');
});
