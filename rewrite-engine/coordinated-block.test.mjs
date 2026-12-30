import test from 'node:test';
import assert from 'node:assert/strict';
import {createSharedEngine,createMemoryWorkspaceStore} from './shared-host.mjs';
import {EXERCISES} from '../modules/next-engine/exercise-db.js';
import {reviewBlockProgression} from './block-progression.mjs';
import {compoundReplacement} from './block-compound.mjs';

test('only standard one-arm timing can be reclaimed, preserving fatigue and coverage',()=>{
    const find=id=>EXERCISES.find(e=>e.id===id);
    const from=find('one_arm_db_row'),to=find('chest_supported_row');
    const lift={sets:3,setupSeconds:165,activeSeconds:70,prescription:{role:'hypertrophy_compound',reps:[8,12]}};
    assert.equal(compoundReplacement(lift,from,to).savedSeconds,105);
    assert.equal(compoundReplacement({...lift,activeSeconds:85},from,to).savedSeconds,0);
    assert.equal(compoundReplacement({...lift,userOwned:true},from,to),null);
    assert.equal(compoundReplacement(lift,from,{...to,fatigue:{...to.fatigue,grip:9}}),null);
    assert.equal(compoundReplacement(lift,from,{...to,muscles:{back:to.muscles.back}}),null);
});

// Controlled performance boundary, real builder, swap review, batch and storage.
test('one block swap and two muscle changes share one transaction',async()=>{
    let i=0;
    const config={today:'2026-11-02',newId:()=>'joint-'+(++i),now:()=>1795473300000};
    const host=await createSharedEngine(config);
    const call=async(n,q)=>JSON.parse(await host.call(n,JSON.stringify(q)));
    const list=['dumbbell','bench','smith','barbell','rack'];
    await call('registerHostGym',{id:'test',name:'Trial',equipment:list,dumbbells:{minimum:1,maximum:100,increment:1}});
    const draft={state:{kind:0,goal:0,exp:1,days:3,len:95,split:'ppl',mus:{chest:1}},equip:{list},
        adv:{blockWeeks:5,volumeApproach:'balanced',allowBodyweight:false,allowSupersets:false}};
    const {saved}=await call('createPlanFromDraft',draft);
    const ws=await (await createMemoryWorkspaceStore(saved)).read(),plan=ws.plans[0],first=plan.weeks[0];
    const targets=['direct.biceps','direct.triceps'];
    const rows=targets.map(target=>{
        const n=first.audit.ledgers.find(t=>t.id===target).actual/1000;
        return {target,history:[n,n,n,n],action:'hold',trend:'plateau',reason:'REVIEW_STABLE_PLATEAU',
            stable:true,weeks:4,trialReady:true,slots:first.sessions.flatMap(d=>d.exercises.map(x=>({
                dayId:d.dayId,slotId:x.slotId,exerciseId:x.exerciseId})))};
    });
    const boundary={...first,id:'baseline',status:'completed'};
    const input={plan:{...plan,weeks:[boundary,...plan.weeks]},targets,catalog:EXERCISES,asOf:config.now(),
        evidence:{status:'adaptive_week_ready',planId:plan.id,planRevision:plan.revision,workspaceRevision:ws.revision,
            weekId:boundary.id,rows},allowCompoundReplacement:true,
        feedback:targets.map(target=>({target,recovery:'adequate',discomfort:'none',availableTime:true,wantsDoseExperiment:true})),
        alternatives:async q=>(await call('readExerciseAlternatives',q)).result,
        review:async q=>(await call('reviewPlanSettings',q)).result};
    assert.equal((await reviewBlockProgression({...input,targets:[targets[0],targets[0]]})).reason,'UNIQUE_BLOCK_TARGETS_REQUIRED');
    // Each of two changes on push day fits alone. Neither can consume
    // the other's share of the 125 seconds remaining.
    const tight=structuredClone(first);
    tight.constructionLimits.days[0].maximumSeconds=tight.audit.days[0].seconds+125;
    const pair=['direct.calves','direct.triceps'];
    const tightRows=pair.map(target=>{
        const sets=tight.audit.ledgers.find(t=>t.id===target).actual/1000;
        return {...rows[0],target,history:Array(4).fill(sets),slots:rows[0].slots.filter(s=>s.dayId===tight.sessions[0].dayId)};
    });
    const run=targets=>reviewBlockProgression({...input,targets,allowCompoundReplacement:false,
        plan:{...plan,weeks:[boundary,tight]},evidence:{...input.evidence,rows:tightRows},
        feedback:pair.map(target=>({...input.feedback[0],target})),
        review:async()=>({status:'operation_review',approvalFingerprint:'trial'})});
    for(const target of pair)assert.equal((await run([target])).fingerprint,'trial',target);
    const refused=await run(pair);
    assert.equal(refused.fingerprint,undefined);
    assert.equal(refused.weeks[0].reason,'NO_JOINT_FIT');
    const result=await reviewBlockProgression(input);
    assert.ok(result.replacement,JSON.stringify(result).slice(0,900));
    assert.equal(result.weeks[0].edits.length,2);
    const committed=await call('acceptPlanSettings',{accepted:true,fingerprint:result.fingerprint});
    assert.equal(committed.result.status,'transaction_committed',committed.result.reason);
    const after=(await (await createMemoryWorkspaceStore(committed.saved)).read()).plans[0];
    assert.equal(after.revision,plan.revision+1);
    assert.deepEqual(after.calendar,plan.calendar);
    for(const [i,w] of after.weeks.entries()){
        assert.equal(w.sessions.flatMap(s=>s.exercises).find(x=>x.slotId===result.replacement.slotId).exerciseId,result.replacement.exerciseId);
        assert.ok(w.audit.days.every(d=>d.seconds<=5700));
        for(const t of plan.weeks[i].audit.ledgers.filter(t=>t.id.startsWith('direct.')))
            assert.equal(w.audit.ledgers.find(x=>x.id===t.id).actual,t.actual+(!i&&targets.includes(t.id)?1000:0),t.id);
    }
});
