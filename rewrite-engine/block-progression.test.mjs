import assert from 'node:assert/strict';
import test from 'node:test';
import {createSharedEngine,createMemoryWorkspaceStore} from './shared-host.mjs';
import {reviewBlockProgression} from './block-progression.mjs';
import {EXERCISES} from '../modules/next-engine/exercise-db.js';

test('six logged workouts, recovery feedback, reviewed reduction and cold replay',async()=>{
    let i=0,now=Date.parse('2026-11-02T12:00Z'),raw=null;
    const config={today:'2026-11-02',newId:()=>'trial-'+(++i),now:()=>now};
    let host=await createSharedEngine(config);
    async function call(name,arg={}){
        const r=JSON.parse(await host.call(name,JSON.stringify(arg)));
        assert.equal(r.error,undefined,r.message);
        if(r.saved)raw=r.saved;
        return r.result;
    }
    const gym={id:'test',name:'Trial',equipment:['machine','calfmachine','hacksquat','legpress'],
        stations:[{id:'stack',kind:'machine',minimum:1,maximum:200,increment:1,
            exerciseIds:['donkey-calf','standing_calf','seated-calf','hack-calf','leg-press-calf','machine-crunch']}]};
    assert.equal((await call('registerHostGym',gym)).status,'gym_registered');
    const draft={state:{kind:0,goal:0,exp:1,days:2,len:80,split:'full_body',mus:{chest:1}},
        adv:{blockWeeks:4,equipment:'full',volumeApproach:'balanced',allowBodyweight:false,allowSupersets:false}};
    assert.equal((await call('createPlanFromDraft',draft)).status,'transaction_committed');
    const target='direct.calves';
    for(let k=0;k<6;k++){
        const loads={};
        let w=await call('startWorkout',{loads});
        while(w.status==='starting_load_required'){
            assert.equal(loads[w.slotId],undefined);
            loads[w.slotId]=50;
            w=await call('startWorkout',{loads});
        }
        assert.equal(w.status,'workout_ready');
        while(w.next){
            const lift=w.exercises.find(x=>x.slotId===w.next.slotId),s=lift.sets.find(s=>s.rowId===w.next.rowId);
            now+=150000;
            w=await call('logSet',{rowId:s.rowId,load:s.target.load??50,unit:s.target.unit,
                reps:lift.exerciseId==='standing_calf'?2:10,rir:0});
            assert.equal(w.status,'workout_ready');
        }
        assert.equal((await call('finishWorkout')).status,'workout_finished');
        now+=3*86400000;
        if(k===1){
            const first=await call('reviewBlockProgression',{target});
            assert.equal(first.weeks.length,3);
            assert.equal(first.delta,0);
            assert.equal(first.fingerprint,undefined);
        }
    }
    const e=await call('reviewAdaptiveWeek'),row=e.rows.find(x=>x.target===target);
    assert.equal(row.repeatedMiss,true);
    const reviewed=await call('planCreditReview');
    assert.deepEqual(row.history,reviewed.weeks.slice(0,3).map(w=>w.muscles.calves.direct));
    const feedback=[{target,planId:e.planId,planRevision:e.planRevision,weekId:e.weekId,recovery:'poor',discomfort:'none'}];
    const before=await call('planCreditReview'),saved=raw;
    assert.equal((await call('reviewBlockProgression',{target})).delta,0);
    const pain=await call('reviewBlockProgression',{target,feedback:[{...feedback[0],discomfort:'pain'}]});
    assert.equal(pain.fingerprint,undefined);
    assert.equal(pain.reason,'DISCOMFORT_REVIEW');
    const q={target,feedback};
    const r=await call('reviewBlockProgression',q);
    assert.ok(r.fingerprint,JSON.stringify(r));
    assert.equal(r.weeks[0].exerciseId,'standing_calf');
    assert.equal(r.delta,-1);
    assert.equal(r.goal,row.history.at(-1)-1);
    assert.equal(raw,saved);
    const approve={accepted:true,fingerprint:r.fingerprint};
    assert.equal((await call('acceptBlockProgression',{...approve,fingerprint:'wrong'})).reason,'EXACT_REVIEW_REQUIRED');
    assert.equal(raw,saved);
    await call('reviewBlockProgression',q);
    now+=11*86400000;
    assert.equal((await call('acceptBlockProgression',approve)).reason,'REVIEW_CHANGED');
    assert.equal(raw,saved);
    now-=11*86400000;
    await call('reviewBlockProgression',q);
    assert.equal((await call('acceptBlockProgression',approve)).status,'transaction_committed');
    assert.equal((await call('acceptBlockProgression',approve)).reason,'EXACT_REVIEW_REQUIRED');
    host=await createSharedEngine({...config,raw});
    const after=await call('planCreditReview');
    assert.deepEqual(after.weeks.slice(0,3),before.weeks.slice(0,3));
    const last=after.weeks.at(-1);
    assert.ok(last.sessionFit.every(x=>x.seconds<=4800&&x.withinTime));
    assert.equal(last.muscles.calves.direct,r.goal);
    for(const [m,dose] of Object.entries(before.weeks.at(-1).muscles))
        if(m!=='calves')assert.deepEqual(last.muscles[m],dose,m);
});

// Exercise the decision boundary with controlled evidence and real generated
// limits. The logged-history test above covers the host and persistence.
test('a plateau trial respects the ramp, other muscles, phase changes, locks and exact seconds',async()=>{
    let i=0;
    const host=await createSharedEngine({today:'2026-12-27',newId:()=>'plateau-'+(++i)});
    const draft={state:{kind:0,goal:0,exp:2,split:'ulppl',days:5,len:120,
        mus:{chest:1,biceps:1,triceps:1,forearms:1,traps:1}},
        adv:{blockWeeks:4,volumeApproach:'high_volume',barbellCap:1,allowBodyweight:false,allowSupersets:false}};
    const {saved}=JSON.parse(await host.call('createPlanFromDraft',JSON.stringify(draft)));
    const plan=(await (await createMemoryWorkspaceStore(saved)).read()).plans[0];
    const exit=plan.weeks[2],next=plan.weeks[3],target='direct.biceps';
    // The trial starts from the plan's own planned dose for the last week:
    // a focus muscle now ramps to its target (Haiden, Dec 27), 14 sets here.
    const planned=next.audit.ledgers.find(t=>t.id===target).actual/1000;
    for(const week of plan.weeks.slice(0,3))week.status='completed';
    const row={target,history:Array(4).fill(planned),stable:true,trialReady:true,weeks:4,action:'hold',reason:'REVIEW_STABLE_PLATEAU',
        trend:'plateau',slots:exit.sessions.flatMap(d=>d.exercises.map(x=>({dayId:d.dayId,slotId:x.slotId,exerciseId:x.exerciseId})))};
    const evidence={status:'adaptive_week_ready',planId:plan.id,planRevision:plan.revision,
        workspaceRevision:1,weekId:exit.id,rows:[row]};
    const feedback=[{target,recovery:'adequate',discomfort:'none',availableTime:true,wantsDoseExperiment:true}];
    const review=async()=>({status:'operation_review',approvalFingerprint:'fixture'});
    const run=()=>reviewBlockProgression({plan,evidence,feedback,target,catalog:EXERCISES,review});
    const before=structuredClone(plan);
    const added=await run();
    assert.equal(added.weeks[0].action,'add_review');
    assert.equal(added.goal,planned+1);
    assert.equal(added.weeks[0].edit.sets,added.weeks[0].beforeSets+1);
    assert.ok(added.weeks[0].seconds<=added.weeks[0].limit);
    assert.deepEqual(plan,before);
    for(const blocker of [{action:'review'},{action:'hold',latestMiss:true},{action:'hold',reason:'RECOVERY_LIMITED'}]){
        evidence.rows.push(blocker);
        assert.equal((await run()).delta,0);
        evidence.rows.pop();
    }
    row.trialReady=false;
    assert.equal((await run()).reason,'MATCHED_REPS_AND_EFFORT_REQUIRED');
    row.trialReady=true;
    feedback[0].wantsDoseExperiment=false;
    assert.equal((await run()).delta,0);
    feedback[0].wantsDoseExperiment=true;
    row.reason='KEEP_PRODUCTIVE_DOSE';
    assert.equal((await run()).delta,0);
    row.reason='REVIEW_STABLE_PLATEAU';
    row.history=Array(4).fill(planned-1);
    assert.equal((await run()).weeks[0].reason,'ALREADY_PLANNED');
    row.history=Array(4).fill(planned);
    for(const d of next.constructionLimits.days)d.maximumSeconds=next.audit.days.find(a=>a.dayId===d.dayId).seconds;
    const full=(await run()).weeks[0];
    assert.equal(full.reason,'NO_AUDITED_ISOLATION_FIT');
    assert.ok(full.overruns.length&&full.overruns.every(x=>x.secondsOver>0));
    next.constructionLimits=before.weeks[3].constructionLimits;
    for(const d of next.sessions)for(const x of d.exercises)x.userOwned=true;
    assert.equal((await run()).fingerprint,undefined);
    next.phase='recovery';
    assert.equal((await run()).reason,'NO_REMAINING_ACCUMULATION_WEEKS');
});
