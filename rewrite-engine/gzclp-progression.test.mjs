import test from 'node:test';
import assert from 'node:assert/strict';
import {compilePercentagePrescription} from './percentage-prescription.mjs';
import {reviewGzclpProgression} from './gzclp-progression.mjs';
import {reviewPlanOperation,applyPlanOperation} from './plan-operations.mjs';
import {initializeCalendar,calendarToday} from './training-calendar.mjs';
import {startScheduledWorkout,applyScheduledWorkoutEvent} from './scheduled-workout.mjs';
import {restoreWorkout} from './session-runtime.mjs';

const identity={exerciseId:'barbell_bench',slotId:'upper:bench',gymId:'g',equipmentInstanceId:'bar',attachmentId:'none'};
const inventory={kind:'grid',unit:'lb',minimum:45,maximum:400,increment:5};
const protocol=(stage,blockId='b1')=>compilePercentagePrescription({scheme:'gzclp',stage,blockId,week:1,weeks:1,phase:'strength_accumulation'});
function sample(stage,mode){
    const p=protocol(stage);
    return {protocol:p,basis:{kind:'working_weight',unit:'lb',load:230},inventory,increment:5,
        working:p.rows.map(t=>({position:t.position,status:'performed',target:{owner:'prescription'},
            issuedTarget:{load:230,reps:t.reps,rir:t.rir},actual:{load:230,unit:'lb',
                reps:mode==='miss'&&t.amrap?t.reps-1:t.reps+(mode==='strong'?1:0),
                rir:mode==='miss'&&t.amrap||mode==='hard'&&t.amrap?0:t.rir}}))};
}
test('GZCLP exact stage tables and earned, held, missed and reset reviews',()=>{
    assert.deepEqual([1,2,3].map(s=>[protocol(s).rows.length,protocol(s).rows[0].reps]),[[5,3],[6,2],[10,1]]);
    const strong=reviewGzclpProgression(sample(1,'strong'));
    assert.equal(strong.nextLoad,235);assert.equal(strong.nextStage,1);
    assert.equal(reviewGzclpProgression(sample(1,'normal')).nextLoad,230);
    assert.equal(reviewGzclpProgression(sample(1,'hard')).reason,'GZCLP_HOLD_EFFORT_SHORTFALL');
    for(const s of [1,2]){
        const r=reviewGzclpProgression(sample(s,'miss'));
        assert.equal(r.nextStage,s+1);assert.equal(r.nextLoad,230);
    }
    const r=reviewGzclpProgression({...sample(3,'hard'),resetLoad:200});
    assert.equal(r.nextStage,1);assert.equal(r.nextLoad,200);
    assert.equal(reviewGzclpProgression({...sample(3,'hard'),resetLoad:230}).reason,'GZCLP_RESET_LOAD_REVIEW_REQUIRED');
    assert.equal(reviewGzclpProgression({...sample(3,'normal'),resetLoad:200}).reason,'GZCLP_RESET_REQUIRES_DIFFICULT_SINGLES');
    const skipped=sample(2,'miss');skipped.working.at(-1).status='skipped';
    assert.equal(reviewGzclpProgression(skipped).reason,'GZCLP_COMPARABLE_COMPLETE_WORK_REQUIRED');
    const pain=sample(1,'miss');pain.working.at(-1).actual.pain=true;
    assert.equal(reviewGzclpProgression(pain).reason,'GZCLP_COMPARABLE_COMPLETE_WORK_REQUIRED');
});
function setup(){
    const plan={id:'p',revision:1,policyVersion:'v1',preferences:{includeWarmups:false},trainingMaxBases:[],
        weeks:[1,1,2,3,1].map((stage,i)=>{
            const blockId='b'+(i+1),p=protocol(stage,blockId);
            return {id:'p:week:'+(i+1),absoluteWeek:i+1,weekInBlock:1,blockId,phase:'strength_accumulation',
                status:'planned',protectedSlotIds:[],sessions:[{dayId:'upper',exercises:[{
                    slotId:identity.slotId,exerciseId:identity.exerciseId,sets:p.rows.length,activeSeconds:35,setupSeconds:405,
                    prescription:{role:'primary_strength',reps:[4-stage,4-stage],rir:1,restSeconds:240,loadingMode:'external_load',
                        progressionMethod:'percentage',progressionSelection:{source:'manual',reason:'AUTHORED_PERCENTAGE_PROTOCOL'},
                        percentageProtocol:p}}]}]};
        })};
    plan.calendar=initializeCalendar(plan).calendar;
    return {revision:0,plans:[plan]};
}
const day=i=>'2026-12-'+String(1+i*5).padStart(2,'0');
function op(w,i,extra={}){
    return {operation:'configure_training_max',sourcePlanId:'p',targetPolicyVersion:'v1',
        expectedWorkspaceRevision:w.revision,expectedPlanRevision:w.plans[0].revision,
        trainingMax:{identity,blockId:'b'+(i+1),revision:'basis'+(i+1),unit:'lb',asOf:Date.parse(day(i)+'T12:00Z'),
            ...(i===0?{action:'initialize',load:225}:{action:'advance',predecessorBlockId:'b'+i,inventory,increment:5}),
            ...extra}};
}
async function bind(w,i,extra={}){
    const review=await reviewPlanOperation(w,op(w,i,extra));
    assert.equal(review.status,'operation_review',JSON.stringify(review));
    const a=await applyPlanOperation(w,review,{accepted:true,fingerprint:review.approvalFingerprint});
    assert.equal(a.status,'operation_applied_for_persistence',JSON.stringify(a));return a.workspace;
}
function run(w,i,mode){
    const p=w.plans[0],today=day(i);
    const req={expectedWorkspaceRevision:w.revision,expectedPlanRevision:p.revision,planId:p.id,
        sessionId:calendarToday(p,today).next.id,workoutId:'gz-'+i,today,issuedAt:Date.parse(today+'T15:00Z'),
        equipment:[{slotId:identity.slotId,gymId:'g',equipmentInstanceId:'bar',attachmentId:'none',inventory}]};
    const issued=startScheduledWorkout(w,req);assert.equal(issued.status,'training_ready',JSON.stringify(issued));
    w=issued.workspace;assert.equal(restoreWorkout(w.activeWorkout).status,'session_ready');
    const trace={stage:w.activeWorkout.issuance.exercises[0].percentageProtocol.stage,
        load:w.activeWorkout.rows[0].target.load,sets:w.activeWorkout.rows.length,reps:w.activeWorkout.rows[0].target.reps};
    function apply(type,extra={}){
        const s=w.activeWorkout,r=applyScheduledWorkoutEvent(w,{expectedWorkspaceRevision:w.revision,today,
            event:{id:'e'+s.revision,type,workoutId:s.workoutId,expectedRevision:s.revision,at:s.lastEventAt+1000,...extra}});
        assert.equal(r.status,'training_ready',JSON.stringify(r));w=r.workspace;
    }
    for(const row of w.activeWorkout.rows)apply('complete',{rowId:row.id,actual:{load:row.target.load,
        reps:row.target.reps+(mode==='strong'?1:mode==='miss'&&row.target.amrap?-1:0),
        rir:(mode==='miss'||mode==='hard')&&row.target.amrap?0:row.target.rir,unit:'lb'}});
    apply('finish');return {w,trace};
}
test('actual reviewed GZCLP stage journey keeps immutable completed work and requires matching future stage',async()=>{
    let w=setup();const original=structuredClone(w.plans[0].weeks.map(x=>x.sessions)),trace=[];
    for(const [i,mode] of ['strong','miss','miss','hard','normal'].entries()){
        if(i===4){
            const notReset=await reviewPlanOperation(w,op(w,i));
            assert.equal(notReset.detail.reason,'GZCLP_NEXT_STAGE_CONSTRUCTION_REQUIRED');
        }
        w=await bind(w,i,i===4?{resetLoad:200}:{});
        const r=run(w,i,mode);w=r.w;trace.push(r.trace);
        assert.deepEqual(w.plans[0].weeks.map(x=>x.sessions),original);
    }
    assert.deepEqual(trace.map(t=>[t.stage,t.load,t.sets,t.reps]),[[1,225,5,3],[1,230,5,3],[2,230,6,2],[3,230,10,1],[1,200,5,3]]);
    assert.equal(w.coachingReceipts.length,5);
    assert.equal(w.plans[0].trainingMaxBases.length,5);
    console.log('GZCLP_STAGE_JOURNEY',JSON.stringify(trace));
});


test('GZCLP secondary exact stages, earned increment, hard misses and reviewed reset',()=>{
    const make=(stage,mode)=>{
        const protocol=compilePercentagePrescription({scheme:'gzclp',tier:'t2',stage,blockId:'b1',week:1,weeks:1,phase:'strength_accumulation'});
        return {protocol,basis:{kind:'working_weight',unit:'lb',load:230},inventory,increment:5,
            working:protocol.rows.map((t,i)=>({position:t.position,status:'performed',target:{owner:'prescription'},
                issuedTarget:{load:230,reps:t.reps,rir:t.rir},actual:{load:230,unit:'lb',
                    reps:mode==='miss'&&i===2?t.reps-1:t.reps+(mode==='strong'?2:0),
                    rir:mode==='miss'&&i===2?0:t.rir}}))};
    };
    assert.deepEqual([1,2,3].map(s=>[make(s).protocol.rows.length,make(s).protocol.rows[0].reps]),[[3,10],[3,8],[3,6]]);
    for(const stage of [1,2,3]){
        const r=reviewGzclpProgression(make(stage,'strong'));assert.equal(r.nextLoad,235);assert.equal(r.nextStage,stage);assert.equal(r.tier,'t2');
        assert.equal(reviewGzclpProgression(make(stage,'normal')).nextLoad,230);
    }
    for(const stage of [1,2]){
        const r=reviewGzclpProgression(make(stage,'miss'));assert.equal(r.nextStage,stage+1);assert.equal(r.nextLoad,230);
    }
    const reset=reviewGzclpProgression({...make(3,'miss'),resetLoad:200});assert.equal(reset.nextStage,1);assert.equal(reset.nextLoad,200);
    assert.equal(reviewGzclpProgression({...make(3,'normal'),resetLoad:200}).reason,'GZCLP_SECONDARY_RESET_REQUIRES_HARD_MISS');
    const ambiguous=make(1,'miss');ambiguous.working[2].actual.rir=3;assert.equal(reviewGzclpProgression(ambiguous).reason,'GZCLP_AMBIGUOUS_REP_MISS_REVIEW_REQUIRED');
    const skipped=make(2,'miss');skipped.working[2].status='skipped';assert.equal(reviewGzclpProgression(skipped).reason,'GZCLP_COMPARABLE_COMPLETE_WORK_REQUIRED');
    console.log('M3E_GZCLP_SECONDARY_STAGE_REVIEW',JSON.stringify({stages:[10,8,6],sets:3,earned:true,hold:true,missTransitions:true,reset:true,skippedRefused:true,ambiguousRefused:true}));
});
test('a light lift can still go up by the smallest plate pair (65 lb overhead press, +5 lb)',()=>{
    const light=(tier,extra,increment=5)=>{
        const p=compilePercentagePrescription({scheme:'gzclp',...(tier==='t2'?{tier}:{}),stage:1,blockId:'b1',week:1,weeks:1,phase:'strength_accumulation'});
        return reviewGzclpProgression({protocol:p,basis:{kind:'working_weight',unit:'lb',load:65},inventory,increment,
            working:p.rows.map(t=>({position:t.position,status:'performed',target:{owner:'prescription'},issuedTarget:{load:65,reps:t.reps,rir:t.rir},
                actual:{load:65,unit:'lb',reps:t.reps+extra,rir:t.rir}}))});
    };
    assert.equal(light('t1',3).nextLoad,70);assert.equal(light('t2',2).nextLoad,70);
    // Still earned: a small rep surplus holds, as at any weight.
    assert.equal(light('t1',1).reason,'GZCLP_HOLD_CAPACITY_OR_STOCK');assert.equal(light('t2',1).reason,'GZCLP_HOLD_CAPACITY_OR_STOCK');
    // A step bigger than one plate pair on a light lift is still refused.
    assert.equal(light('t1',3,10).reason,'GZCLP_BOUNDED_INCREMENT_REQUIRED');
});
