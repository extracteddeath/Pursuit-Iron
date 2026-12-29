import test from 'node:test';
import assert from 'node:assert/strict';
import {continuousPreset} from './continuous-policy.mjs';
import {assessContinuousCoaching} from './coach-assessment.mjs';
import {trainingModeView,TRAINING_MODE_OPTIONS} from './training-mode-view.mjs';
import {issueWorkout,reduceWorkout,workoutReceipts,restoreWorkout} from './session-runtime.mjs';
import {captureWorkoutClock,reviewWorkoutClockRecovery} from './workout-clock.mjs';
const config=(preset='auto_coach',overrides={})=>continuousPreset(preset,overrides).configuration;
const exercise=(slotId)=>({slotId,exerciseId:slotId,sets:3,prescription:{reps:[8,12],rir:2}});
const week=(id)=>({id,status:'completed',phase:'hypertrophy_accumulation',
    sessions:[{dayId:'upper',exercises:[exercise('curl'),exercise('extension')]}]});
const plan=(preset='auto_coach')=>({id:'p1',revision:1,continuous:config(preset),weeks:[week('w1'),week('w2')]});
function receipts(p,miss=true){
    return p.weeks.flatMap((w,i)=>w.sessions.flatMap(s=>s.exercises.map(e=>({
        planId:p.id,weekId:w.id,dayId:s.dayId,receiptId:w.id+':'+e.slotId,
        identity:{slotId:e.slotId,exerciseId:e.exerciseId},verified:true,completed:true,
        completedAt:1000+i*100,plannedWorkingSets:e.sets,
        sets:Array.from({length:e.sets},(_,j)=>({position:j+1,status:'performed',
            load:50,reps:miss?6:10,rir:miss?0:2}))
    }))));
}
const review=(p,r=receipts(p))=>assessContinuousCoaching({plan:p,receipts:r,asOf:3000});
test('coaching detects repeated broad difficult work only with full verified comparable evidence',()=>{
    const p=plan(),r=receipts(p),before=structuredClone(r),a=review(p,r);
    assert.equal(a.state,'recovery_review');
    assert.deepEqual(a.recommendations.map(x=>x.kind),['review_recovery_week','review_volume_reduction']);
    assert.equal(a.mayAutoApply,false);assert.deepEqual(r,before);
    assert.equal(review(p,receipts(p,false)).state,'maintain');
    assert.equal(review(p,r.slice(0,-1)).state,'collecting_evidence');
    r[0].sets[0].rir=null;r[0].sets[1].rir=null;r[0].sets[2].rir=null;
    assert.equal(review(p,r).state,'collecting_evidence');
});
test('Guided keeps athlete decision authority; isolated misses do not trigger global recovery',()=>{
    const p=plan('guided'),a=review(p);
    assert.deepEqual(a.recommendations.map(x=>x.authority),['athlete']);
    const r=receipts(p);
    r.filter(x=>x.identity.slotId==='curl').forEach(x=>x.sets.forEach(s=>{s.reps=10;s.rir=2;}));
    assert.equal(review(p,r).state,'maintain');
});
test('pain, interruptions, incomplete sets and ambiguous receipts prevent adaptive inference',()=>{
    const p=plan(),r=receipts(p);r[0].sets[0].pain=true;
    assert.equal(review(p,r).reason,'PAIN_REPORTED');
    delete r[0].sets[0].pain;r[0].sets[0].interrupted=true;
    assert.equal(review(p,r).state,'collecting_evidence');
    assert.equal(review(p,[...r,r[0]]).status,'coach_assessment_unresolved');
    r[0].completedAt=4000;assert.equal(review(p,r).status,'coach_assessment_unresolved');
});
test('shared mode view distinguishes coaching authority from progression and supports custom settings',()=>{
    assert.deepEqual(TRAINING_MODE_OPTIONS.map(x=>x.id),['fixed_program','fixed_cycle','continuous']);
    assert.equal(trainingModeView({kind:'cycle'}).progressionIncluded,true);
    assert.equal(trainingModeView({kind:'cycle'}).coaching,null);
    const p=plan();p.continuous=config('auto_coach',{volume:false});
    const v=trainingModeView(p,review(p));
    assert.equal(v.presetTitle,'Auto Coach');assert.equal(v.customized,true);
    assert.equal(v.permissions.find(x=>x.id==='volume').enabled,false);
    assert.equal(v.coaching.state,'recovery_review');
    assert.equal(v.configurationChangesRegenerateExistingWeeks,false);
    const stale=review(p);p.revision++;
    assert.equal(trainingModeView(p,stale).coaching.reason,'NO_REVIEWED_ASSESSMENT');
    assert.equal(trainingModeView({legacyContinuousMode:'endless'}).reason,'CONTINUOUS_MIGRATION_REQUIRED');
});
test('runtime publishes actual plan context and flags rather than losing coaching evidence',()=>{
    const input={workoutId:'s1',planRevision:'r1',planId:'p1',weekId:'w1',dayId:'upper',issuedAt:1000,
        exercises:[{identity:{slotId:'curl',exerciseId:'curl',gymId:'g',equipmentInstanceId:'db',attachmentId:'none'},
            unit:'lb',targets:[{kind:'working',load:50,reps:8,rir:2,unit:'lb',restSeconds:90,owner:'prescription'}]}]};
    let s=issueWorkout(input).state;
    s=reduceWorkout(s,{id:'e1',workoutId:'s1',expectedRevision:0,type:'complete',at:2000,
        rowId:s.rows[0].id,actual:{load:50,reps:6,rir:0,unit:'lb',pain:true}}).state;
    s=reduceWorkout(s,{id:'e2',workoutId:'s1',expectedRevision:1,type:'finish',at:3000}).state;
    const r=workoutReceipts(s).receipts[0];
    assert.deepEqual([r.planId,r.weekId,r.dayId],['p1','w1','upper']);
    assert.equal(r.sets[0].pain,true);
});

test('productive coaching requires chronological evidence without imposing fixed weekdays',()=>{
    const p=plan(),original=receipts(p),snapshot=structuredClone(original);
    // Receipt array order is irrelevant; actual completion times are not.
    assert.deepEqual(review(p,[...original].reverse()).recommendations,review(p,original).recommendations.map(x=>({...x})));
    for(const mode of ['reversed','overlap','tie']){
        const rows=structuredClone(original);
        if(mode==='reversed')rows.filter(r=>r.weekId==='w2').forEach(r=>r.completedAt=900);
        else if(mode==='overlap')rows.find(r=>r.weekId==='w1').completedAt=1200;
        else rows.find(r=>r.weekId==='w2').completedAt=1000;
        const blocked=review(p,rows);
        assert.equal(blocked.status,'coach_assessment_unresolved');
        assert.equal(blocked.reason,'PRODUCTIVE_RECEIPT_CHRONOLOGY_CONFLICT');
        assert.deepEqual(blocked.recommendations,[]);
    }
    const irregular=structuredClone(original);
    irregular.filter(r=>r.weekId==='w2').forEach(r=>r.completedAt=2900);
    assert.equal(review(p,irregular).state,'recovery_review');
    assert.deepEqual(original,snapshot);
});


test('mixed physical equipment contributes actual weekly dose and pain but not adaptive effort comparisons',async()=>{
    const {scopedEquipmentReceiptId}=await import('./mixed-equipment-receipts.mjs');
    const p=plan(),rows=receipts(p,false),original=rows[0];
    const mixed=['A','B'].map((id,i)=>{
        const identity={...original.identity,gymId:'g',equipmentInstanceId:id,attachmentId:'none'};
        return {...structuredClone(original),identity,workoutId:'actual-workout',unit:'lb',mixedEquipment:true,
            receiptId:scopedEquipmentReceiptId('actual-workout',identity),
            sets:original.sets.map(s=>(i===0?s.position===1:s.position>1)?{...s,load:i===0?50:25}:
                {position:s.position,status:'skipped',omissionReason:'OTHER_EQUIPMENT'})};
    });
    const all=[...mixed,...rows.slice(1)],r=review(p,all);
    assert.equal(r.reason,'MIXED_EQUIPMENT_NOT_COMPARABLE_PHASE_EVIDENCE');
    assert.equal(r.evidence[0].performed,6);assert.equal(r.evidence[0].planned,6);assert.equal(r.evidence[0].comparable,3);
    const pain=structuredClone(all);pain[0].sets[0].pain=true;
    assert.equal(review(p,pain).reason,'PAIN_REPORTED');
    assert.equal(review(p,all.slice(1)).reason,'COMPLETE_VERIFIED_WEEK_RECEIPTS_REQUIRED');
});

test('Coach excludes only replay-verified clock interrupted slots from weekly adaptive effort evidence',()=>{
    const p=plan(),snapshots=[],rows=[];
    for(const [i,w] of p.weeks.entries()){
        const wall=Date.UTC(2026,11,1+i*7,15),workoutId='clock-coach-'+i;
        const exercises=w.sessions[0].exercises.map(e=>({identity:{slotId:e.slotId,exerciseId:e.exerciseId,
            gymId:'g',equipmentInstanceId:'db',attachmentId:'none'},unit:'lb',
            targets:Array.from({length:3},()=>({kind:'working',load:50,reps:8,rir:2,unit:'lb',restSeconds:90,owner:'prescription'}))}));
        const issued=issueWorkout({workoutId,planRevision:'1',planId:p.id,weekId:w.id,dayId:'upper',issuedAt:wall,exercises});
        assert.equal(issued.status,'session_ready');let s=issued.state;
        const apply=(type,extra={})=>{
            const result=reduceWorkout(s,{id:workoutId+':'+s.revision,type,workoutId,expectedRevision:s.revision,at:s.lastEventAt+1000,...extra});
            assert.equal(result.status,'session_ready',JSON.stringify(result));s=result.state;
        };
        for(const [j,row] of s.rows.entries()){
            apply('complete',{rowId:row.id,actual:{load:50,reps:6,rir:0,unit:'lb'}});
            if(i===1&&j===0){
                const anchor=captureWorkoutClock(s,{elapsedMs:1000,wallMs:wall+1000,timebaseId:'a'}).anchor;
                const q=reviewWorkoutClockRecovery(s,anchor,{elapsedMs:2000,wallMs:wall+45*60000,timebaseId:'b'},'restart_remaining');
                assert.equal(q.status,'workout_clock_recovery_review');
                apply('recover_clock',{at:q.at,recovery:q,approved:true});
            }
        }
        apply('finish');s=restoreWorkout(JSON.parse(JSON.stringify(s))).state;
        snapshots.push(s);rows.push(...workoutReceipts(s).receipts);
    }
    const asOf=snapshots.at(-1).finishedAt+1000,before=structuredClone({p,rows,snapshots});
    assert.equal(assessContinuousCoaching({plan:p,receipts:rows,asOf}).state,'recovery_review');
    const actual=assessContinuousCoaching({plan:p,receipts:rows,asOf,finishedWorkouts:snapshots});
    assert.equal(actual.state,'collecting_evidence');assert.equal(actual.reason,'INTERRUPTED_OR_INCOMPLETE_EVIDENCE');
    assert.deepEqual(actual.evidence.map(e=>[e.planned,e.performed,e.comparable,e.hardMisses,e.interrupted]),[[6,6,6,6,0],[6,6,3,3,3]]);
    assert.equal(actual.evidence[1].signals[0].slotId,'extension');
    assert.deepEqual(actual.recommendations,[]);
    assert.deepEqual({p,rows,snapshots},before);
    const tampered=structuredClone(rows);tampered.at(-1).sets[0].reps=7;
    assert.equal(assessContinuousCoaching({plan:p,receipts:tampered,asOf,finishedWorkouts:snapshots}).reason,'COACH_WORKOUT_RECEIPT_REPAIR_REQUIRED');
    console.log('M3E_COACH_CLOCK_EVIDENCE',JSON.stringify({actual:true,completedWorkouts:2,performedSets:12,interruptedSets:3,unaffectedSets:3,
        noFalseRecovery:true,exactSlot:true,tamperedRefused:true,coldReplay:true,immutable:true}));
});
