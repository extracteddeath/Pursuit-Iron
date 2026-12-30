import {planCycle} from './phase-policy.mjs';
import {EXERCISES} from '../modules/next-engine/exercise-db.js';
import {issueWorkout,restoreWorkout,reduceWorkout,workoutReceipts} from './session-runtime.mjs';
import {startScheduledWorkout} from './scheduled-workout.mjs';
import {unconfiguredWorkoutBinding} from './manual-workout-context.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createSharedEngine,createMemoryWorkspaceStore} from './shared-host.mjs';
import {defaultLifts} from './main-lifts.mjs';
import {reviewBuilderRequest} from './builder-request.mjs';
import {BUILDER_SPLITS} from './browser-builder-choices.mjs';
import {optionalStrengthSingle,warmupSetupSeconds} from './warmup-policy.mjs';

function cycleDraft(ohp){
    const lifts=defaultLifts(2,'ulppl',5,90);
    lifts.ohp.on=ohp;lifts.ohp.n=1;lifts.bench.variant=1;
    return {state:{kind:1,goal:2,exp:2,split:'ulppl',days:5,len:90,mus:{chest:1,biceps:1,triceps:1}},
        lifts,blocks:['hypertrophy_accumulation','strength_accumulation','peak'].map((phase,i)=>({phase,weeks:[10,5,3][i]})),
        adv:{allowSupersets:false,barbellCap:2,allowBodyweight:false}};
}

async function build(draft){
    let i=0;
    const host=await createSharedEngine({today:'2026-12-29',newId:()=>'cycle-'+(++i)});
    const result=JSON.parse(await host.call('createPlanFromDraft',JSON.stringify(draft)));
    assert.ok(result.saved,result.reason);
    return (await (await createMemoryWorkspaceStore(result.saved)).read()).plans[0];
}

test('18 weeks preserve every regular set and respect the session and barbell limits',async()=>{
    const draft=cycleDraft(true);
    const plan=await build(draft);
    const plain=await build({...draft,adv:{...draft.adv,automaticAmplifiers:false,heavySingles:false}});
    assert.equal(plan.weeks.length,18);
    for(const [i,w] of plan.weeks.entries()){
        const baseline=plain.weeks[i],added=w.techniqueEvidence.added;
        assert.equal(baseline.techniqueEvidence.added.length,0);
        assert.deepEqual(w.rows,baseline.rows);
        assert.deepEqual(w.audit.ledgers,baseline.audit.ledgers);
        assert.equal(w.audit.status,'pass');
        assert.ok(w.audit.days.every(d=>d.seconds<=5400&&d.barbellVisits<=2));
        const all=w.sessions.flatMap(s=>s.exercises);
        assert.equal(added.length,all.filter(e=>e.prescription.optionalSingle||e.prescription.builderExtension).length);
        if(i>=5&&i<10)assert.ok(added.length&&added.every(a=>a.type!=='optional_single'));
        else if(i>=12&&i<15)assert.ok(added.length&&added.every(a=>a.type==='optional_single'));
        else assert.equal(added.length,0);
        for(const a of added){
            const e=all.find(e=>e.slotId===a.slotId);
            if(a.type==='optional_single')assert.equal(e.setupSeconds,635);
            else assert.equal(e.prescription.advancedTechnique.appliesTo,'last_working_set');
        }
    }
});


test('single uses proven equipment, replays as a warmup and fails closed',()=>{
    const top={status:'performed',load:100,reps:4,rir:2},day=86400000;
    const receipt={receiptId:'prior',verified:true,completed:true,planId:'plan',unit:'kg',completedAt:day,
        plannedWorkingSets:1,sets:[top]};
    const first={load:102,reps:4,rir:2,kind:'working',unit:'kg',restSeconds:240,owner:'prescription'};
    const ramp=[50,70,85].map((load,i)=>({...first,kind:'warmup',load,restSeconds:[60,90,120][i],rir:null}));
    const request={history:[receipt],planId:'plan',asOf:8*day,stock:{unit:'kg',loads:[10000,10200]},
        ramp,first,verify:id=>id==='prior'};
    const single=optionalStrengthSingle(request);
    assert.equal(single.load,100);
    assert.equal(warmupSetupSeconds({activeSeconds:35,setupSeconds:405},[...ramp,single]),635);
    const issued=issueWorkout({workoutId:'one',planRevision:'one',issuedAt:8*day,
        exercises:[{identity:{exerciseId:'barbell_bench',slotId:'bench',gymId:'gym',equipmentInstanceId:'bar',attachmentId:'none'},
            unit:'kg',role:'primary_strength',targets:[...ramp,single,first]}]});
    assert.equal(issued.status,'session_ready',issued.reason);
    assert.equal(restoreWorkout(issued.state).state.rows.filter(r=>r.kind==='working').length,1);
    for(const patch of [{history:[]},{verify:()=>false},{asOf:2*day},{asOf:12*day},{stock:{unit:'kg',loads:[10200]}},
        {first:{load:95}},{history:[receipt,receipt]},{planId:'other'}])
        assert.equal(optionalStrengthSingle({...request,...patch}),null);
    for(const patch of [{pain:true},{interrupted:true},{techniqueBreakdown:true},{rir:1},{reps:2},{status:'skipped'}])
        assert.equal(optionalStrengthSingle({...request,history:[{...receipt,sets:[{...top,...patch}]}]}),null);
});

test('every supported split and frequency reaches phase review in compatible modes',()=>{
    for(const [split,frequencies] of Object.entries(BUILDER_SPLITS))for(const days of frequencies){
        let accepted=0;
        for(let kind=0;kind<3;kind++)for(let goal=0;goal<3;goal++){
            const draft={state:{kind,goal,exp:2,days,split,len:120,mus:{}},adv:{barbellCap:4}};
            const r=reviewBuilderRequest(draft);
            if(!r.normalized){assert.ok(r.reason);continue;}
            accepted++;
            for(const phase of r.normalized.input.phases){
                assert.equal(phase.builderExtras.version,1,split);
                if(phase.builderExtras.protectedMethod)assert.equal(phase.builderExtras.singles,false);
            }
        }
        assert.ok(accepted,split+' '+days);
    }
});

test('introductory plans and disabled warmups do not receive heavy singles',()=>{
    for(const exp of [0,1,2]){
        const r=reviewBuilderRequest({state:{kind:1,goal:2,exp,days:5,split:'ulppl',len:90,mus:{}},
            adv:{includeWarmups:false}});
        assert.ok(r.normalized,r.reason);
        for(const p of r.normalized.input.phases){
            assert.ok(!p.builderExtras?.singles);
            if(exp===0)assert.ok(!p.builderExtras?.extensions);
        }
    }
});

// Opt into full generation with BUILDER_GRID=all or shard it with 0..7.
if(process.env.BUILDER_GRID!==undefined){
    let index=0;
    for(const [split,frequencies] of Object.entries(BUILDER_SPLITS))for(const days of frequencies){
        if(process.env.BUILDER_GRID!=='all'&&index++%8!==Number(process.env.BUILDER_GRID))continue;
        test('generate '+split+' '+days,async()=>{
            const goal=['strength_fb','academy_prep','sbd_power'].includes(split)?1:0;
            const plan=await build({state:{kind:0,goal,exp:2,split,days,len:120,mus:{}},adv:{barbellCap:4}});
            assert.ok(plan.weeks.length);
            for(const w of plan.weeks){
                assert.equal(w.audit.status,'pass');
                assert.ok(w.audit.days.every(d=>d.seconds<=7200&&d.barbellVisits<=4));
                if(['recovery','peak','maintenance'].includes(w.phase))assert.equal(w.techniqueEvidence.added.length,0);
                for(const s of w.sessions)for(const e of s.exercises){
                    const p=e.prescription;
                    if(p.percentageProtocol)assert.ok(!p.builderExtension&&!p.optionalSingle);
                    if(p.builderExtension)assert.equal(p.role,'hypertrophy_isolation');
                }
            }
        });
    }
}


test('one second or one point below the extension cost preserves the whole base week',()=>{
    const run=(maximumSeconds,maximumPoints)=>{
        const visits=['leg_press','cable_fly'].map((exerciseId,i)=>({id:'d1:'+exerciseId,exerciseId,dayId:'d1',
            role:i?'hypertrophy_isolation':'hypertrophy_compound',requiredSets:i?2:3,
            minimumVisitSets:i?2:3,maximumSets:i?2:3,setupSeconds:45,activeSeconds:35,restSeconds:i?90:150}));
        const phase={id:'growth',phase:'hypertrophy_accumulation',weeks:4,
            builderExtras:{version:1,experience:'advanced',extensions:true},
            doseCurve:{entryPermille:1000,exitPermille:1000},minimumWorkingSets:5,maximumWorkingSets:5,
            minimumPreviousSetRatioPermille:0,maximumPreviousSetRatioPermille:null,
            days:[{id:'d1',maximumSeconds,overheadSeconds:0,minVisits:2,maxVisits:2,maxBarbellVisits:0}],
            visits,recoveryBudgets:[{id:'stress',dimension:'systemic',maximumPoints,dayIds:['d1']}]};
        const result=planCycle({policyVersion:'explicit-phase-curves-v1',
            catalog:EXERCISES.filter(e=>visits.some(v=>v.exerciseId===e.id)),equipment:['cable','leg_press'],
            allowBodyweight:false,excludedExerciseIds:[],athleteDoseBounds:[
                {id:'direct.chest',min:2000,preferred:2000,max:4000,weight:1}],phases:[phase]});
        assert.equal(result.status,'cycle_constructed_for_review',result.reason);
        return result.proposal.weeks.at(-1);
    };
    const fits=run(1000,12);
    assert.equal(fits.techniqueEvidence.added.length,1);
    const seconds=fits.audit.days[0].seconds;
    for(const rejected of [run(seconds-1,12),run(seconds,11)]){
        assert.equal(rejected.techniqueEvidence.added.length,0);
        assert.deepEqual(rejected.rows,fits.rows);
        assert.equal(rejected.audit.days[0].seconds,seconds-25);
    }
});


test('scheduled workouts require replayed performance before issuing optional work',async()=>{
    const plan=await build(cycleDraft(false));
    const variations=plan.weeks[10].sessions.flatMap(s=>s.exercises).filter(e=>e.prescription.backoffStart);
    assert.deepEqual(variations.map(e=>e.exerciseId).sort(),['paused-deadlift','paused_bench','tempo-squat']);
    for(const n of [6,13]){
        const p=structuredClone(plan);
        // Advance the calendar in this synthetic workspace to the target session.
        const w=p.weeks[n-1],s=w.sessions[0],next=p.calendar.entries.find(x=>x.weekId===w.id&&x.dayId===s.dayId);
        for(const e of p.calendar.entries){if(e===next)break;Object.assign(e,{status:'skipped',skipReason:'test',resolvedOn:'2026-12-28'})}
        const request={expectedWorkspaceRevision:1,today:'2026-12-29',workoutId:'sample',issuedAt:Date.parse('2026-12-29T18:00:00Z'),
            planId:p.id,expectedPlanRevision:p.revision,sessionId:next.id,equipment:s.exercises.map(e=>unconfiguredWorkoutBinding(e))};
        const j=s.exercises.findIndex(e=>e.prescription.optionalSingle||e.prescription.builderExtension);
        const e=s.exercises[j],old=p.weeks[n-2].sessions[0].exercises.find(x=>x.slotId===e.slotId),q=old.prescription;
        const identity={exerciseId:e.exerciseId,slotId:e.slotId,gymId:"gym",equipmentInstanceId:"bar",attachmentId:"none"};
        const inventory={kind:"exact",unit:"kg",loads:Array.from({length:80},(_,i)=>2.5*(i+1))};
        request.equipment[j]={...identity,inventory};delete request.equipment[j].exerciseId;
        const progressionContext={phase:p.weeks[n-2].phase,method:q.progressionMethod,sets:old.sets,reps:q.reps,rir:q.rir,...(q.straightCurve?{straightCurve:q.straightCurve}:{})};
        const target={kind:'working',load:100,unit:'kg',reps:q.reps[0],rir:q.rir,restSeconds:q.restSeconds,owner:'prescription'};
        let a=issueWorkout({workoutId:'prior',planRevision:String(p.revision),planId:p.id,weekId:p.weeks[n-2].id,dayId:s.dayId,issuedAt:request.issuedAt-604800000,
            exercises:[{identity,unit:'kg',role:q.role,progressionContext,targets:Array(old.sets).fill(target)}]});
        for(let k=0;k<=old.sets;k++){
            assert.ok(a.state,a.reason);
            const state=a.state;
            a=reduceWorkout(state,{workoutId:'prior',expectedRevision:state.revision,id:'event'+k,at:state.lastEventAt+300000,
                ...(k===old.sets?{type:'finish'}:{type:'complete',rowId:state.rows[k].id,
                    actual:{load:100,reps:q.reps[0],rir:3,rirSource:'reported',unit:'kg'}})});
        }
        const r=workoutReceipts(a.state);
        const workspace={revision:1,plans:[p],finishedWorkouts:[a.state],coachingReceipts:r.receipts};
        for(const replay of [false,true]){
            const result=startScheduledWorkout(replay?workspace:{...workspace,finishedWorkouts:[]},request);
            assert.equal(result.status,'training_ready',result.reason);
            const issued=result.workspace.activeWorkout.issuance.exercises[j];
            assert.equal(issued.targets.filter(t=>t.kind==='working').length,e.sets);
            if(n===6)assert.equal(!!issued.technique,replay);
            else assert.equal(issued.targets.some(t=>t.optionalSingle),replay);
        }
    }
});
