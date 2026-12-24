import test from 'node:test';
import assert from 'node:assert/strict';
import {reviewBoundaryLoads} from './boundary-load.mjs';
import {compileTopBackoff} from './strength-scheme.mjs';
import {initializeCalendar,calendarToday} from './training-calendar.mjs';
import {startScheduledWorkout,applyScheduledWorkoutEvent,commitScheduledTraining,reviewScheduledClockRecovery} from './scheduled-workout.mjs';
import {fingerprint} from './plan-operations.mjs';
import {reviewShortSession} from './short-session.mjs';

const identity={exerciseId:'barbell_bench',slotId:'upper:bench',gymId:'g',equipmentInstanceId:'bar',attachmentId:'none'};
const inventory={kind:'grid',unit:'lb',minimum:45,maximum:350,increment:5};
const context=(phase,sets,reps,rir,method='double')=>({phase,sets,reps,rir,method});
const hyper=context('hypertrophy_accumulation',3,[5,8],2);
const strength=compileTopBackoff({phase:'strength_accumulation',role:'primary_strength',sets:4,rir:2,experience:'advanced'});
const peak=compileTopBackoff({phase:'peak',role:'primary_strength',sets:2,rir:2,experience:'advanced'});
const recovery=context('recovery',2,[4,6],5);
const receipt=(c,loads,reps,rir,id='prior',completedAt=1000)=>({identity,unit:'lb',receiptId:id,
    verified:true,completed:true,completedAt,plannedWorkingSets:c.sets,
    ...(c.kind==='top_backoff'?{strengthScheme:c}:{progressionContext:c}),
    sets:loads.map((load,i)=>({position:i+1,status:'performed',load,reps:Array.isArray(reps)?reps[i]:reps,
        rir:Array.isArray(rir)?rir[i]:rir,...(c.kind==='top_backoff'?{strengthSetKind:c.rows[i].kind}:{})}))});
const prior=receipt(hyper,[225,225,225],8,2);
const req=(c,history=[prior])=>({identity,inventory,history,asOf:10000,
    ...(c.kind==='top_backoff'?{scheme:c}:{context:c})});
test('changed set count, method, and strength scheme transfer loads without unearned increases',()=>{
    const next=reviewBoundaryLoads(req(strength));
    assert.equal(next.reason,'CHANGED_PRESCRIPTION_CONSERVATIVE_HOLD');
    assert.deepEqual(next.targets.map(t=>t.load),[225,200,200,200]);
    const grown=reviewBoundaryLoads(req(context('hypertrophy_accumulation',4,[5,8],2,'dynamic')));
    assert.deepEqual(grown.targets.map(t=>t.load),[225,225,225,225]);
    const heavy=receipt(strength,[225,200,200,200],[5,6,6,6],[2,3,3,3]);
    const p=reviewBoundaryLoads(req(peak,[heavy]));
    assert.deepEqual(p.targets.map(t=>t.load),[225,200]);
    assert.deepEqual(p.targets.map(t=>t.reps),[1,2]);
});
test('recovery reduces load temporarily and repeated recovery does not compound reductions',()=>{
    const r=reviewBoundaryLoads(req(recovery));
    assert.equal(r.reason,'RECOVERY_TEMPORARY_LOAD');
    assert.deepEqual(r.targets.map(t=>t.load),[180,180]);
    const after=receipt(recovery,[180,180],6,5,'recovery',2000);
    const held=reviewBoundaryLoads(req(recovery,[prior,after]));
    assert.equal(held.reason,'RECOVERY_HOLD_VERIFIED_LOAD');
    assert.deepEqual(held.targets.map(t=>t.load),[180,180]);
    const restore=req(strength,[prior,after]);
    assert.equal(reviewBoundaryLoads(restore).reason,'REVIEWED_PRODUCTIVE_RESTORATION_REQUIRED');
    restore.restoration={approved:true,productiveReceiptId:'prior',recoveryReceiptId:'recovery'};
    assert.deepEqual(reviewBoundaryLoads(restore).targets.map(t=>t.load),[225,200,200,200]);
    after.sets[0].pain=true;
    assert.equal(reviewBoundaryLoads(restore).reason,'COMPLETE_BOUNDARY_EXPOSURE_REQUIRED');
});
test('unsafe, incomplete, future and incompatible histories never permit load transfer',()=>{
    const bad=structuredClone(prior);bad.sets[1].status='skipped';
    assert.equal(reviewBoundaryLoads(req(strength,[bad])).reason,'COMPLETE_BOUNDARY_EXPOSURE_REQUIRED');
    bad.sets[1].status='performed';bad.sets[1].nonComparable=true;
    assert.equal(reviewBoundaryLoads(req(strength,[bad])).reason,'COMPLETE_BOUNDARY_EXPOSURE_REQUIRED');
    const future={...prior,completedAt:20000};
    assert.equal(reviewBoundaryLoads(req(strength,[prior,future])).reason,'INVALID_BOUNDARY_HISTORY_TIME');
    assert.equal(reviewBoundaryLoads(req(strength,[{...prior,identity:{...identity,gymId:'different'}}])).reason,'COMPLETE_BOUNDARY_EXPOSURE_REQUIRED');
    assert.equal(reviewBoundaryLoads({...req(strength),inventory:{kind:'exact',unit:'lb',loads:[50,225]}}).reason,'BOUNDARY_LOAD_REQUIRES_CALIBRATION');
});
test('actual multi-block issuance, completion and restoration use runtime-generated receipts',()=>{
    const contexts=[hyper,strength,peak,recovery,strength];
    const plan={id:'p',revision:1,policyVersion:'v1',preferences:{includeWarmups:false},
        weeks:contexts.map((c,i)=>({id:'p:week:'+(i+1),absoluteWeek:i+1,weekInBlock:1,blockId:'block-'+i,
            phase:c.phase,status:'planned',protectedSlotIds:[],sessions:[{dayId:'upper',exercises:[{
                slotId:identity.slotId,exerciseId:identity.exerciseId,sets:c.sets,activeSeconds:35,setupSeconds:405,
                prescription:{role:'primary_strength',reps:c.reps??[1,6],rir:c.rir??2,restSeconds:240,
                    progressionMethod:'double',...(c.kind==='top_backoff'?{strengthScheme:c}:{})}}]}]}))};
    plan.calendar=initializeCalendar(plan).calendar;
    let w={revision:0,plans:[plan]};const progression=[];
    for(const [i,c] of contexts.entries()){
        const p=w.plans[0],today='2026-12-'+String(i*4+1).padStart(2,'0');
        const b={slotId:identity.slotId,gymId:'g',equipmentInstanceId:'bar',attachmentId:'none',inventory};
        if(i===0)b.calibrationLoad=225;
        if(i===4)b.restoration={approved:true,productiveReceiptId:w.coachingReceipts[2].receiptId,
            recoveryReceiptId:w.coachingReceipts[3].receiptId};
        const start=startScheduledWorkout(w,{expectedWorkspaceRevision:w.revision,expectedPlanRevision:p.revision,
            planId:p.id,sessionId:calendarToday(p,today).next.id,workoutId:'w'+i,today,issuedAt:1000+i*100000,
            equipment:[b]});
        assert.equal(start.status,'training_ready',JSON.stringify(start));
        w=start.workspace;progression.push(w.activeWorkout.rows.map(r=>r.target.load));
        const apply=(type,extra={})=>{
            const s=w.activeWorkout,r=applyScheduledWorkoutEvent(w,{expectedWorkspaceRevision:w.revision,today,
                event:{id:'e'+s.revision,type,workoutId:s.workoutId,expectedRevision:s.revision,
                    at:s.lastEventAt+1000,...extra}});
            assert.equal(r.status,'training_ready',JSON.stringify(r));w=r.workspace;
        };
        for(const row of w.activeWorkout.rows)apply('complete',{rowId:row.id,actual:{
            load:row.target.load,reps:c.kind==='top_backoff'?row.target.repRange[1]:c.reps[1],
            rir:row.target.rir,unit:'lb'}});
        apply('finish');
    }
    assert.deepEqual(progression.slice(0,4),[[225,225,225],[240,215,215,215],[260,230],[180,180]]);
    assert.ok(progression[4][0]>progression[3][0]&&progression[4][0]<=260);
    assert.equal(w.coachingReceipts.length,5);
    assert.ok(w.plans[0].weeks.every(x=>x.status==='completed'));
    assert.deepEqual(w.plans[0].weeks.map(x=>x.sessions),plan.weeks.map(x=>x.sessions));
    console.log('BOUNDARY_LOAD_JOURNEY',JSON.stringify(progression));
});

test('forward primary-lift phases earn bounded increases from lower rep targets and complete effort evidence',()=>{
    const request={...req(strength),role:'primary_strength'};
    const first=reviewBoundaryLoads(request);
    assert.equal(first.reason,'PHASE_INTENSITY_INCREASE');
    assert.deepEqual(first.targets.map(t=>t.load),[240,215,215,215]);
    assert.equal(first.targets[0].reps,5);
    assert.ok(first.evidence.targetEstimatedDemand<=first.evidence.priorEstimated1RM);
    assert.ok(first.evidence.targetEstimatedDemand>=first.evidence.priorEstimated1RM*.98);
    const heavy=receipt(strength,[235,210,210,210],[5,6,6,6],[2,3,3,3]);
    const p=reviewBoundaryLoads({...req(peak,[heavy]),role:'primary_strength'});
    assert.equal(p.reason,'PHASE_INTENSITY_INCREASE');
    assert.deepEqual(p.targets.map(t=>t.load),[255,225]);
    assert.equal(p.targets[0].reps,2);
    assert.ok(p.evidence.targetEstimatedDemand<=p.evidence.priorEstimated1RM);
    assert.ok(p.evidence.targetEstimatedDemand>=p.evidence.priorEstimated1RM*.98);
    const poor=structuredClone(prior);poor.sets[2].rir=0;
    const held=reviewBoundaryLoads({...req(strength,[poor]),role:'primary_strength'});
    assert.notEqual(held.reason,'PHASE_INTENSITY_INCREASE');
    assert.ok(held.targets[0].load<=225);
    const accessory=reviewBoundaryLoads({...request,role:'hypertrophy_compound'});
    assert.equal(accessory.targets[0].load,225);
    const coarse=reviewBoundaryLoads({...request,inventory:{kind:'exact',unit:'lb',loads:[45,200,225,250]}});
    assert.equal(coarse.reason,'PHASE_INTENSITY_HOLD');
    assert.equal(coarse.targets[0].load,225);
});
test('ordinary primary strength issuance also intensifies instead of silently holding across phases',()=>{
    const c=context('strength_accumulation',3,[3,5],2);
    const plan={id:'p',revision:1,policyVersion:'v1',preferences:{includeWarmups:false},
        weeks:[{id:'p:week:1',absoluteWeek:1,weekInBlock:1,blockId:'s',phase:c.phase,
            status:'planned',protectedSlotIds:[],sessions:[{dayId:'upper',exercises:[{
                slotId:identity.slotId,exerciseId:identity.exerciseId,sets:c.sets,activeSeconds:35,setupSeconds:405,
                prescription:{role:'primary_strength',reps:c.reps,rir:c.rir,restSeconds:240,progressionMethod:'double'}}]}]}]};
    plan.calendar=initializeCalendar(plan).calendar;
    const w={revision:0,plans:[plan],coachingReceipts:[prior]},today='2026-12-01';
    const started=startScheduledWorkout(w,{expectedWorkspaceRevision:0,expectedPlanRevision:1,planId:'p',
        sessionId:calendarToday(plan,today).next.id,workoutId:'new-strength',today,issuedAt:2000,
        equipment:[{slotId:identity.slotId,gymId:'g',equipmentInstanceId:'bar',attachmentId:'none',inventory}]});
    assert.equal(started.status,'training_ready',JSON.stringify(started));
    assert.equal(started.reviews[0].reason,'PHASE_INTENSITY_INCREASE');
    assert.deepEqual(started.workspace.activeWorkout.rows.map(r=>[r.target.load,r.target.reps]),[[240,5],[240,5],[240,5]]);
});

test('capacity matching does not force an increase when no safe increment exists',()=>{
    const heavy=receipt(strength,[235,210,210,210],[5,6,6,6],[2,3,3,3]);
    const r=reviewBoundaryLoads({...req(peak,[heavy]),role:'primary_strength',
        inventory:{kind:'exact',unit:'lb',loads:[45,185,200,210,235,260]}});
    assert.equal(r.reason,'PHASE_INTENSITY_HOLD');
    assert.equal(r.targets[0].load,235);
    assert.ok(r.evidence.targetEstimatedDemand<=r.evidence.priorEstimated1RM);
    const hard=structuredClone(heavy);hard.sets[0].rir=0;
    const blocked=reviewBoundaryLoads({...req(peak,[hard]),role:'primary_strength'});
    assert.ok(blocked.targets[0].load<=235);
    const accessory=reviewBoundaryLoads({...req(peak,[heavy]),role:'hypertrophy_compound'});
    assert.equal(accessory.targets[0].load,235);
    assert.equal(accessory.evidence.intensificationEligible,false);
});

test('blocked straight boundary discloses the common interval instead of a misleading positional cap',()=>{
    const priorContext=context('hypertrophy_accumulation',3,[5,8],2);
    const history=[receipt(priorContext,[100,50,50],8,2)];
    const target=context('hypertrophy_accumulation',3,[6,8],2);
    const request={...req(target,history),inventory:{kind:'grid',unit:'lb',minimum:5,maximum:100,increment:5}};
    const snapshot=structuredClone(request),blocked=reviewBoundaryLoads(request);
    assert.equal(blocked.reason,'BOUNDARY_LOAD_REQUIRES_CALIBRATION');
    assert.deepEqual(blocked.detail.sharedLimits,{minimum:7000,ceiling:5000,stockBelow:5000,stockAbove:5500});
    assert.equal(blocked.detail.position,1);assert.equal(blocked.detail.ceiling,10000);
    assert.deepEqual(request,snapshot);
    const finer=reviewBoundaryLoads({...request,inventory:{...request.inventory,increment:2.5}});
    assert.equal(finer.reason,'BOUNDARY_LOAD_REQUIRES_CALIBRATION');
    assert.equal(finer.detail.sharedLimits.minimum,7000);assert.equal(finer.detail.sharedLimits.ceiling,5000);
    const positional=reviewBoundaryLoads({...request,context:{...target,method:'dynamic'}});
    assert.equal(positional.status,'progression_review');assert.deepEqual(positional.targets.map(t=>t.load),[100,50,50]);
    assert.deepEqual(request,snapshot);
    console.log('M3E_BOUNDARY_SHARED_STOCK_DIAGNOSTIC',JSON.stringify({actual:true,exactIntersection:true,impossibleEvenWithFinerStock:true,positionalPreserved:true,immutable:true}));
});

test('phase intensity holds after shortened, temporary or clock-interrupted evidence without discarding verified capacity',()=>{
    const c=context('strength_accumulation',3,[3,5],2);
    const normal=reviewBoundaryLoads({...req(c),role:'primary_strength'});
    assert.equal(normal.reason,'PHASE_INTENSITY_INCREASE');
    for(const [flag,reason] of [['timeLimitedSession','TIME_LIMITED_SESSION'],['temporarySession','TEMPORARY_EXPOSURE'],['clockInterruptedExposure','CLOCK_INTERRUPTED_EXPOSURE']]){
        const h={...structuredClone(prior),[flag]:true},request={...req(c,[h]),role:'primary_strength'},before=structuredClone(request);
        const reviewed=reviewBoundaryLoads(request);
        assert.equal(reviewed.status,'progression_review');
        assert.equal(reviewed.evidence.intensityHold,reason);
        assert.equal(reviewed.evidence.intensificationEligible,false);
        assert.ok(reviewed.targets.every(t=>t.load===225&&t.reps===3));
        assert.deepEqual(request,before);
        const specialized=reviewBoundaryLoads({...req(strength,[h]),role:'primary_strength'});
        assert.equal(specialized.evidence.intensityHold,reason);
        assert.ok(specialized.targets[0].load<=225);
    }
});
test('ordinary phase boundary uses actual replay-derived interrupted clock evidence',async()=>{
    const next=context('strength_accumulation',3,[3,5],2);
    const plan={id:'p',revision:1,policyVersion:'v1',preferences:{includeWarmups:false},
        weeks:[hyper,next].map((c,i)=>({id:'p:week:'+(i+1),absoluteWeek:i+1,weekInBlock:1,blockId:'block-'+i,
            phase:c.phase,status:'planned',protectedSlotIds:[],sessions:[{dayId:'upper',exercises:[{
                slotId:identity.slotId,exerciseId:identity.exerciseId,sets:c.sets,activeSeconds:35,setupSeconds:405,
                prescription:{role:'primary_strength',reps:c.reps,rir:c.rir,restSeconds:240,progressionMethod:'double'}}]}]}))};
    plan.calendar=initializeCalendar(plan).calendar;
    let current={revision:0,plans:[plan]},elapsed=1000,timebaseId='boot-a',wall=Date.parse('2026-12-01T15:00:00Z');
    const store={read:async()=>structuredClone(current),compareAndSwap:async(expected,n)=>{
        if(expected.revision!==current.revision||expected.fingerprint!==await fingerprint(current))return false;
        current=structuredClone(n);return true;
    }};
    const req=(day,id)=>({expectedWorkspaceRevision:current.revision,expectedPlanRevision:current.plans[0].revision,
        planId:plan.id,sessionId:calendarToday(current.plans[0],day).next.id,workoutId:id,today:day,issuedAt:wall,
        equipment:[{slotId:identity.slotId,gymId:'g',equipmentInstanceId:'bar',attachmentId:'none',inventory,calibrationLoad:225}]});
    const sample=()=>({wallMs:wall,elapsedMs:elapsed,timebaseId});
    const advance=ms=>{wall+=ms;elapsed+=ms;};
    const command=async(type,extra={})=>{
        const state=current.activeWorkout,result=await commitScheduledTraining(store,{expectedWorkspaceRevision:current.revision,today:'2026-12-01',
            event:{id:'e'+state.revision,type,workoutId:state.workoutId,expectedRevision:state.revision,at:wall,...extra},clockSample:sample()},'event');
        assert.equal(result.status,'training_ready',JSON.stringify(result));return result;
    };
    const started=await commitScheduledTraining(store,{...req('2026-12-01','first'),clockSample:sample()},'start');
    assert.equal(started.status,'training_ready',JSON.stringify(started));
    const log=async row=>{advance(1000);await command('complete',{rowId:row.id,actual:{load:225,reps:8,rir:2,unit:'lb'}});};
    await log(current.activeWorkout.rows[0]);
    wall+=3600000;elapsed=2000;timebaseId='boot-b';
    const recovery=reviewScheduledClockRecovery(current,sample(),'restart_remaining');
    assert.equal(recovery.status,'workout_clock_recovery_review',JSON.stringify(recovery));
    await command('recover_clock',{at:recovery.at,recovery,approved:true});
    await log(current.activeWorkout.rows[1]);await log(current.activeWorkout.rows[2]);advance(1000);await command('finish');
    const before=structuredClone(current),receipt=current.coachingReceipts[0];
    assert.ok(receipt.sets.every(r=>r.status==='performed'&&r.load===225&&r.reps===8));
    assert.equal(receipt.clockInterruptedExposure,undefined);
    wall=Date.parse('2026-12-08T15:00:00Z');
    const nextReq=req('2026-12-08','second');
    const normal=reviewBoundaryLoads({identity,context:next,inventory,history:[receipt],asOf:wall,role:'primary_strength'});
    assert.equal(normal.reason,'PHASE_INTENSITY_INCREASE');
    const held=startScheduledWorkout(current,nextReq);
    assert.equal(held.status,'training_ready',JSON.stringify(held));
    assert.equal(held.reviews[0].intensityHold,'CLOCK_INTERRUPTED_EXPOSURE');
    assert.ok(held.workspace.activeWorkout.rows.every(r=>r.target.load===225&&r.target.reps===3));
    assert.deepEqual(held.workspace.finishedWorkouts,before.finishedWorkouts);
    assert.deepEqual(held.workspace.coachingReceipts,before.coachingReceipts);
    assert.deepEqual(current,before);
    console.log('M3E_ORDINARY_PHASE_CLOCK_HOLD',JSON.stringify({actual:true,clockRecovery:true,verifiedActuals:true,uninterruptedIncrease:normal.targets[0].load,
        interruptedHold:225,exactReview:true,immutableReceipts:true,immutableHistory:true}));
});

test('protected strength work completed in a shortened workout cannot earn a phase intensity increase',()=>{
    const next=context('strength_accumulation',3,[3,5],2);
    const plan={id:'p',revision:1,policyVersion:'v1',preferences:{includeWarmups:false},
        weeks:[hyper,next].map((c,i)=>({id:'p:week:'+(i+1),absoluteWeek:i+1,weekInBlock:1,blockId:'block-'+i,
            phase:c.phase,status:'planned',protectedSlotIds:[],sessions:[{dayId:'upper',exercises:[{
                slotId:identity.slotId,exerciseId:identity.exerciseId,sets:c.sets,activeSeconds:35,setupSeconds:405,
                prescription:{role:'primary_strength',reps:c.reps,rir:c.rir,restSeconds:240,progressionMethod:'double'}},
                ...(i===0?[{slotId:'upper:curl',exerciseId:'db_curl',sets:3,activeSeconds:35,setupSeconds:45,
                    prescription:{role:'hypertrophy_isolation',reps:[8,12],rir:2,restSeconds:90,progressionMethod:'double'}}]:[])]}]}))};
    plan.calendar=initializeCalendar(plan).calendar;
    const initial={revision:0,plans:[plan]},catalog=[{id:'barbell_bench',muscles:{chest:{credit:1}}},{id:'db_curl',muscles:{biceps:{credit:1}}}];
    const review=reviewShortSession({session:plan.weeks[0].sessions[0],catalog,maximumMinutes:25});
    assert.equal(review.status,'short_session_review');
    assert.deepEqual(review.selections.map(x=>x.selectedSets),[3,0]);
    const equipment=[{slotId:identity.slotId,gymId:'g',equipmentInstanceId:'bar',attachmentId:'none',inventory,calibrationLoad:225}];
    const issue=(state,day,id,extra={})=>startScheduledWorkout(state,{expectedWorkspaceRevision:state.revision,
        expectedPlanRevision:state.plans[0].revision,planId:plan.id,sessionId:calendarToday(state.plans[0],day).next.id,
        workoutId:id,today:day,issuedAt:Date.parse(day+'T15:00:00Z'),equipment,...extra});
    let started=issue(initial,'2026-12-01','short',{equipment:[...equipment,{slotId:'upper:curl',gymId:'g',
        equipmentInstanceId:'db',attachmentId:'none',inventory:{kind:'exact',unit:'lb',loads:[20,25]},calibrationLoad:20}],
        shortSession:{catalog,maximumMinutes:25,accepted:true,review}});
    assert.equal(started.status,'training_ready',JSON.stringify(started));let state=started.workspace;
    const apply=(type,extra={})=>{const a=state.activeWorkout,r=applyScheduledWorkoutEvent(state,{expectedWorkspaceRevision:state.revision,
        today:'2026-12-01',event:{id:'e'+a.revision,type,workoutId:a.workoutId,expectedRevision:a.revision,at:a.lastEventAt+1000,...extra}});
        assert.equal(r.status,'training_ready',JSON.stringify(r));state=r.workspace;};
    for(const row of state.activeWorkout.rows.filter(r=>r.status==='pending'))apply('complete',{rowId:row.id,actual:{load:225,reps:8,rir:2,unit:'lb'}});
    apply('finish');
    const source=state.coachingReceipts.find(r=>r.identity.slotId===identity.slotId);
    assert.equal(source.timeLimitedSession,true);assert.equal(source.shortened,undefined);
    assert.ok(source.sets.every(s=>s.status==='performed'&&s.load===225&&s.reps===8));
    const before=structuredClone(state),held=issue(state,'2026-12-08','full');
    assert.equal(held.status,'training_ready',JSON.stringify(held));
    assert.equal(held.reviews[0].intensityHold,'TIME_LIMITED_SESSION');
    assert.ok(held.workspace.activeWorkout.rows.every(r=>r.target.load===225&&r.target.reps===3));
    assert.deepEqual(state,before);assert.deepEqual(held.workspace.coachingReceipts,before.coachingReceipts);
    console.log('M3E_SHORT_PHASE_INTENSITY_HOLD',JSON.stringify({actual:true,protectedSets:3,omittedAccessorySets:3,priorLoad:225,nextLoad:225,exactReason:true,immutable:true}));
});
test('a finished workout with some sets of the lift skipped transfers the logged load, never more',()=>{
    const part=structuredClone(prior);part.sets[1].status='skipped';part.sets[2].status='skipped';
    const next=context('hypertrophy_accumulation',3,[6,10],2,'dynamic');
    const r=reviewBoundaryLoads(req(next,[part]));
    assert.equal(r.reason,'INCOMPLETE_EXPOSURE_HOLD');
    assert.equal(r.evidence.intensificationEligible,false);
    assert.ok(r.targets.every(t=>t.load>0&&t.load<=225),JSON.stringify(r.targets));
    // The same prescription goes to the progression review, not here.
    assert.equal(reviewBoundaryLoads(req(hyper,[part])).reason,'UNCHANGED_PRESCRIPTION_USE_PROGRESSION');
    // Pain, a technique flag, nothing logged, recovery or a scheme: still no transfer.
    const pain=structuredClone(part);pain.sets[1].pain=true;
    assert.equal(reviewBoundaryLoads(req(next,[pain])).reason,'COMPLETE_BOUNDARY_EXPOSURE_REQUIRED');
    const flagged=structuredClone(part);flagged.sets[0].techniqueBreakdown=true;
    assert.equal(reviewBoundaryLoads(req(next,[flagged])).reason,'COMPLETE_BOUNDARY_EXPOSURE_REQUIRED');
    const none=structuredClone(part);none.sets[0].status='skipped';
    assert.equal(reviewBoundaryLoads(req(next,[none])).reason,'COMPLETE_BOUNDARY_EXPOSURE_REQUIRED');
    assert.equal(reviewBoundaryLoads(req(recovery,[part])).reason,'COMPLETE_BOUNDARY_EXPOSURE_REQUIRED');
    assert.equal(reviewBoundaryLoads(req(strength,[part])).reason,'COMPLETE_BOUNDARY_EXPOSURE_REQUIRED');
});
test('a bodyweight lift short of a changed target holds bodyweight at the new reps',()=>{
    const plank=context('hypertrophy_accumulation',2,[20,20],2,'ladder');
    const missed=receipt(plank,[0,0],17,0);
    const bw={kind:'exact',unit:'lb',loads:[0]};
    // One more set at less reserve: nothing lighter exists, so hold and earn nothing.
    const r=reviewBoundaryLoads({...req(context('hypertrophy_accumulation',3,[20,20],1,'ladder'),[missed]),
        inventory:bw,loadingMode:'bodyweight',role:'hypertrophy_isolation'});
    assert.equal(r.status,'progression_review',JSON.stringify(r));
    assert.deepEqual(r.targets.map(t=>[t.load,t.reps,t.rir]),[[0,20,1],[0,20,1],[0,20,1]]);
    assert.equal(r.evidence.bodyweightBelowTarget,true);
    assert.equal(r.evidence.intensificationEligible,false);
    // Weight the lifter added on their own: the plan stays at bodyweight.
    const loaded=receipt(plank,[10,10],20,2);
    const held=reviewBoundaryLoads({...req(context('hypertrophy_accumulation',3,[20,20],1,'ladder'),[loaded]),
        inventory:bw,loadingMode:'bodyweight',role:'hypertrophy_isolation'});
    assert.equal(held.status,'progression_review',JSON.stringify(held));
    assert.ok(held.targets.every(t=>t.load===0&&t.reps===20&&t.rir===1),JSON.stringify(held.targets));
    // A bodyweight lift still can't be given a weight the plan doesn't have.
    assert.equal(reviewBoundaryLoads({...req(context('hypertrophy_accumulation',3,[20,20],1,'ladder'),[loaded]),
        inventory:{kind:'exact',unit:'lb',loads:[0,10]},loadingMode:'bodyweight',role:'hypertrophy_isolation'}).reason,'BODYWEIGHT_BOUNDARY_CAPACITY_REVIEW_REQUIRED');
});
