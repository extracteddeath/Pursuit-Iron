// Haiden, Dec 27: "ULPPL advanced, focus on chest, 2x week bench, set to
// priority gave me lower volume on chest", and "Make sure this issue is fixed
// across the board". A focus muscle starts each building block at its SekuFit
// level and gains sets; it never ends up below the same plan without the focus,
// and the audit flags a week that misses its own target.
import test from 'node:test';import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';
import {createSharedEngine} from './shared-host.mjs';
import {auditProgram} from './program-audit.mjs';
import {EXERCISES} from '../modules/next-engine/exercise-db.js';
const bench=n=>({bench:{on:n>0,imp:'priority',n:Math.max(1,n),variant:0},squat:{on:false,imp:'normal',n:1,variant:0},
    deadlift:{on:false,imp:'normal',n:1,variant:0},ohp:{on:false,imp:'normal',n:1,variant:0}});
async function plan(state,lifts=null){
    const e=await createSharedEngine({today:'2026-12-14',newId:randomUUID,now:()=>Date.parse('2026-12-14T15:00:00Z')});
    const call=async(m,a)=>JSON.parse(await e.call(m,a===undefined?null:JSON.stringify(a))).result;
    assert.equal((await call('createPlanFromDraft',{state:{kind:1,goal:0,len:60,...state},adv:{equipment:'full'},lifts})).status,'transaction_committed');
    return auditProgram((await call('read')).view.plan,EXERCISES);
}
const building=a=>a.weeks.filter(w=>['hypertrophy_accumulation','mixed_accumulation'].includes(w.phase));
test('chest focus with bench twice a week at Priority: chest starts at 11 sets and meets each week\'s target',{timeout:600000},async()=>{
    const a=await plan({exp:2,split:'ulppl',days:5,mus:{chest:1}},bench(2));
    assert.deepEqual(a.violations.filter(v=>v.rule==='WEEK_FOCUS_BELOW_TARGET'),[]);
    const chest=building(a).map(w=>w.muscles.chest.sets);
    assert.ok(chest[0]>=11,JSON.stringify(chest));
    for(const w of building(a))assert.ok(w.muscles.chest.sets>=w.muscles.chest.range.target-1,JSON.stringify([w.week,w.muscles.chest]).slice(0,200));
    const none=await plan({exp:2,split:'ulppl',days:5,mus:{}},bench(2));
    building(a).forEach((w,i)=>assert.ok(w.muscles.chest.sets>=building(none)[i].muscles.chest.sets,'week '+w.week+': focus '+w.muscles.chest.sets+' vs none '+building(none)[i].muscles.chest.sets));
});
test('a back focus at 60 minutes builds under the Builder rules and gives more back work than none',{timeout:600000},async()=>{
    const f=await plan({exp:0,split:'ulppl',days:5,mus:{back:1}}),none=await plan({exp:0,split:'ulppl',days:5,mus:{}});
    assert.ok(f.weeks[0].total>=none.weeks[0].total-4,'a whole plan, not the older generator: '+f.weeks[0].total+' vs '+none.weeks[0].total);
    assert.ok(f.weeks[0].muscles.back.sets>=none.weeks[0].muscles.back.sets,f.weeks[0].muscles.back.sets+' vs '+none.weeks[0].muscles.back.sets);
});

// Haiden, Dec 24: the athlete sees Upper back, Lower back and Lats, never "Back".
test('a Refresh review never lists a Back line',async()=>{
    const {doseReductionRows}=await import('./dose-reductions.mjs');
    const both=doseReductionRows([{muscle:'back',week:4,before:13,after:11},{muscle:'lats',week:4,before:6,after:4}]);
    assert.deepEqual(both.map(r=>r.label),['Lats']);
    const alone=doseReductionRows([{muscle:'back',week:2,before:13,after:12}]);
    assert.deepEqual(alone.map(r=>r.text),['Lats and upper back: 1 set fewer in week 2']);
});

// The every-setting sweep (Dec 27) found refusals that showed the engine's
// own code ("These choices don't build · sbd competition anchors required").
test('every builder refusal the sweep reached reads as a sentence',async()=>{
    const {reviewBuilderRequest}=await import('./builder-request.mjs');
    const drafts=[{split:'upper_lower_alt',days:3,kind:1,goal:0},{split:'academy_prep',days:3,kind:1,goal:0},{split:'strength_fb',days:3,kind:1,goal:0},
        {split:'sbd_power',days:3,kind:1,goal:0}];
    for(const d of drafts){
        const r=reviewBuilderRequest({state:{kind:d.kind,goal:d.goal,exp:1,split:d.split,days:d.days,len:60,mus:{}},adv:{},lifts:null});
        assert.equal(r.status,'builder_request_refused',d.split);
        assert.ok(!/don’t build ·/.test(r.message)&&/\.$/.test(r.message),d.split+': '+r.message);
    }
});

// Dec 27 sweep: a back focus aimed the whole back at one muscle's dose and
// built fewer back sets than no focus; Maintain built more direct work than
// Normal; Rippler refused at default settings for a Minimalist beginner.
test('a back focus beats no focus, Maintain stays under Normal, and a method builds at defaults',{timeout:900000},async()=>{
    const {draftOf}=await import('./settings-sweep.mjs');
    const {reviewBuilderRequest}=await import('./builder-request.mjs');
    const {planAutomaticCycle}=await import('./automatic-intent.mjs');
    const plan=c=>{const q=reviewBuilderRequest(draftOf(c));assert.equal(q.status,'builder_request_ready',JSON.stringify(c)+' '+q.reason);
        const r=planAutomaticCycle({...q.normalized.input,catalog:EXERCISES},{allowConstrainedReview:true});
        assert.equal(r.status,'cycle_constructed_for_review',JSON.stringify(c)+' '+r.reason);return r.proposal.weeks;};
    const led=(w,id)=>w.audit.ledgers.find(t=>t.id===id).actual;
    const none=plan({}),back=plan({'mus.back':1}),hams=plan({'mus.hamstrings':2});
    for(const [i,w] of back.entries())if(w.phase==='hypertrophy_accumulation')
        assert.ok(led(w,'fractional.back')>=led(none[i],'fractional.back'),'week '+(i+1)+' back focus');
    for(const [i,w] of hams.entries())if(w.phase==='hypertrophy_accumulation')
        assert.ok(led(w,'direct.hamstrings')<=led(none[i],'direct.hamstrings'),'week '+(i+1)+' maintain');
    plan({splitDays:'rippler:4',kind:0,exp:0,'adv.volumeApproach':'minimalist',len:90});
});

// Dec 27 sweep: full body three days trained biceps on one day a week, as a
// row counted as a biceps day (Haiden, Dec 24: low direct arm work should
// not be able to happen).
test('full body three days trains each arm on two days',{timeout:900000},async()=>{
    const {draftOf}=await import('./settings-sweep.mjs');
    const {reviewBuilderRequest}=await import('./builder-request.mjs');
    const {planAutomaticCycle}=await import('./automatic-intent.mjs');
    const defs=new Map(EXERCISES.map(e=>[e.id,e]));
    for(const c of [{splitDays:'full_body:3'}]){
        const q=reviewBuilderRequest(draftOf(c));
        const r=planAutomaticCycle({...q.normalized.input,catalog:EXERCISES},{allowConstrainedReview:true});
        assert.equal(r.status,'cycle_constructed_for_review');
        const w=r.proposal.weeks[0];
        for(const m of ['biceps','triceps'])
            assert.ok(w.sessions.filter(s=>s.exercises.some(e=>(defs.get(e.exerciseId)?.muscles?.[m]?.credit??0)>=1)).length>=2,JSON.stringify(c)+' '+m);
    }
});
// Planner review of 1168: the focus ramp did not skip a dose the athlete
// reviewed; a reviewed preferred dose stays as reviewed.
test('a reviewed dose is not raised by the focus ramp',{timeout:900000},async()=>{
    const {draftOf}=await import('./settings-sweep.mjs');
    const {reviewBuilderRequest}=await import('./builder-request.mjs');
    const {planAutomaticCycle}=await import('./automatic-intent.mjs');
    const q=reviewBuilderRequest(draftOf({'mus.chest':1,exp:2}));
    const input={...q.normalized.input,catalog:EXERCISES,athlete:{...q.normalized.input.athlete,reviewedDoseBounds:[{id:'direct.chest',min:4000,preferred:6000,max:16000}]}};
    const r=planAutomaticCycle(input,{allowConstrainedReview:true});
    assert.equal(r.status,'cycle_constructed_for_review',r.reason);
    // The block's ordinary curve still scales the reviewed 6 sets (up to 7.7);
    // the ramp would have aimed at 11 to 12.
    for(const w of r.proposal.weeks)assert.ok(w.audit.ledgers.find(t=>t.id==='direct.chest').preferred<=8000,'week '+w.absoluteWeek);
});
// Dec 27 sweep: the audit flagged a muscle set to Maintain that the engine
// gives no floor (traps, forearms, adductors, abductors, neck, lower back),
// and a pull day's missing vertical pull in a gym that has none.
test('the audit holds a plan only to what its settings and gym allow',{timeout:900000},async()=>{
    const {draftOf}=await import('./settings-sweep.mjs');
    const {reviewBuilderRequest}=await import('./builder-request.mjs');
    const e=await createSharedEngine({raw:null,today:'2026-12-14',newId:randomUUID,now:()=>Date.parse('2026-12-14T15:00:00Z')});
    for(const c of [{'mus.traps':2},{'mus.lower_back':2},{'adv.equipment':'dumbbell'}]){
        const q=reviewBuilderRequest(draftOf(c));
        const r=JSON.parse(await e.call('auditPlanFromChoices',JSON.stringify(q.choices))).result;
        assert.ok(r.weeks?.length,JSON.stringify(c));
        assert.deepEqual(r.violations.filter(v=>['WEEK_MUSCLE_LOW','DAY_MISSING_PATTERN'].includes(v.rule)).map(v=>v.rule+':'+(v.muscle??v.pattern)),[],JSON.stringify(c));
    }
});
