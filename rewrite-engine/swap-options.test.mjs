// Haiden, Dec 26: "Missing seated calf raise. Tried to replace cable RDL and
// didn't have an option for RDL. Wide stance sumo squat also has no
// alternatives. The right options for swaps should be showing up", and Cable
// Lateral Raise wasn't offered. Swaps demanded the same barbell and one-arm
// type, every minor muscle credit, and a rep range that covered the
// prescription exactly. Now loading stays (except that since Dec 29 a loaded lift may take
// a bodyweight lift's place: bodyweight-swap.test.mjs), an isolation
// slot never takes a compound lift, the primary muscles keep their dose, reps
// may be two off, and the week's audit still checks time, barbell cap and
// every muscle's weekly range.
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createSharedEngine} from './shared-host.mjs';

const GYM={id:'home',label:'Home',unit:'lb',equipment:['barbell','bench','rack','dumbbell','machine','cable','smith','leg_press','pullup_bar','inclinebench'],
    barbell:{barWeight:45,platePairs:[{weight:45,pairs:6},{weight:25,pairs:2},{weight:10,pairs:2},{weight:5,pairs:2},{weight:2.5,pairs:2}]},
    dumbbells:{minimum:5,maximum:100,increment:5},
    stations:[{id:'cable1',kind:'cable',label:'Cable',minimum:5,maximum:200,increment:5,attachments:['rope','straight_bar','handle']},
        {id:'machine1',kind:'machine',label:'Machine',minimum:10,maximum:300,increment:10}]};

test('the swaps Haiden expected are offered, and still pass the week\'s audit',{timeout:900000},async()=>{
    // Each lift is looked up in the first of these plans that has it: which
    // accessories a plan picks moves with the generator, the swaps do not.
    const drafts=[{state:{kind:1,goal:1,exp:1,split:'ulppl',days:5,len:75,mus:{}},adv:{equipment:'full'}},
        {state:{kind:1,goal:1,exp:1,split:'ulppl',days:5,len:75,mus:{hamstrings:1}},adv:{equipment:'full'}},
        {state:{kind:1,goal:0,exp:1,split:'ulppl',days:5,len:75,mus:{}},adv:{equipment:'full'}}];
    const plans=[];
    const start=async draft=>{
        const e=await createSharedEngine({today:'2026-12-14',newId:randomUUID,now:()=>Date.parse('2026-12-14T15:00:00Z')});
        const call=async(m,a)=>{const r=JSON.parse(await e.call(m,a===undefined?null:JSON.stringify(a)));assert.equal(r.error,undefined,m+' '+r.message);return r.result;};
        await call('registerHostGym',GYM);
        assert.equal((await call('createPlanFromDraft',draft)).status,'transaction_committed');
        const s=await call('read'),n=s.view.nextSession,week=s.view.plan.weeks.find(w=>w.id===n.weekId);
        const slotOf=id=>{for(const d of week.sessions)for(const x of d.exercises)if(x.exerciseId===id)return {dayId:d.dayId,slotId:x.slotId};return null;};
        return {call,s,week,slotOf};
    };
    const planWith=async id=>{
        for(let i=0;i<drafts.length;i++){plans[i]??=await start(drafts[i]);if(plans[i].slotOf(id))return plans[i];}
        assert.fail(id+' is in none of the plans');
    };
    const offered=async(source,want)=>{
        const {call,s,week,slotOf}=await planWith(source),at=slotOf(source);
        const r=await call('readExerciseAlternatives',{workspaceRevision:s.workspaceRevision,weekId:week.id,dayId:at.dayId,slotId:at.slotId});
        assert.equal(r.status,'swap_review_ready',source+' '+r.reason);
        const ids=r.candidates.map(c=>c.exerciseId);
        for(const id of want)assert.ok(ids.includes(id),source+' offers '+id+': '+ids.join(' '));
        return ids;
    };
    await offered('cable-rdl',['rdl','db_rdl']);
    await offered('adductor-sumo',['adduction-machine','cable-adduction']);
    await offered('standing_calf',['seated-calf']);
    const raises=await offered('chest-supported-lat-raise',['cable_lateral_raise','db_lateral_raise']);
    // An isolation slot never takes a compound lift.
    assert.ok(!raises.some(id=>['upright-row'].includes(id)));
    // Today's swap (the logger's and Android's list): each option passes the
    // session's own review, and a one-arm lift gets twice the working time.
    let {call,s,week,slotOf}=await planWith('chest-supported-lat-raise');
    const raise=slotOf('chest-supported-lat-raise'),today=await call('swapOptions',{slotId:raise.slotId});
    assert.ok(today.options.some(o=>o.exerciseId==='cable_lateral_raise'),today.options.map(o=>o.exerciseId).join(' '));
    const rv=await call('reviewSessionOnlySubstitution',{workspaceRevision:s.workspaceRevision,choice:{slotId:raise.slotId,exerciseId:'cable_lateral_raise'}});
    assert.equal(rv.status,'session_substitution_review');
    assert.equal(rv.replacement.activeSeconds,Math.min(600,rv.source.activeSeconds*2));
    assert.ok(rv.audit.afterSeconds>rv.audit.beforeSeconds&&rv.audit.afterSeconds<=rv.audit.maximumSeconds);
    // The program-wide swap (web Program editor) takes it too.
    ({call,s,week,slotOf}=await planWith('cable-rdl'));
    const save=await call('reviewSavedExerciseSwap',{workspaceRevision:s.workspaceRevision,weekId:week.id,dayId:slotOf('cable-rdl').dayId,slotId:slotOf('cable-rdl').slotId,exerciseId:'rdl'});
    assert.equal(save.status,'operation_review',JSON.stringify(save).slice(0,300));
    assert.equal((await call('acceptPlanSettings',{accepted:true,fingerprint:save.approvalFingerprint})).status,'transaction_committed');
    const after=(await call('read')).view.plan.weeks.find(w=>w.id===week.id);
    assert.ok(after.sessions.some(d=>d.exercises.some(x=>x.slotId===slotOf('cable-rdl').slotId&&x.exerciseId==='rdl')),'the program now has the RDL');
    // A swap made in the program survives Refresh and Restart.
    const planId=(await call('read')).selectedPlanId;
    for(const operation of ['refresh','restart']){
        const r=await call('reviewPlanChange',{planId,operation});
        assert.ok(['plan_change_review','plan_unchanged'].includes(r.status),operation+' '+JSON.stringify(r).slice(0,300));
        if(r.status!=='plan_change_review')continue;
        const a=await call('reconstructPlan',{planId,operation,fingerprint:r.fingerprint});
        assert.equal(a.status,'plan_changed',operation+' '+JSON.stringify(a).slice(0,300));
        const p=(await call('read')).view.plan;
        assert.ok(p.weeks.some(w=>w.status==='planned'&&w.sessions.some(d=>d.exercises.some(x=>x.slotId===slotOf('cable-rdl').slotId&&x.exerciseId==='rdl'))),operation+' keeps the RDL');
    }
});
