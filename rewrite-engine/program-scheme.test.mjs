// One lift's percentage scheme on a saved automatic cycle (Android
// "Progression engine" sheet → edit_program_scheme). Only that lift changes;
// every other lift stays exactly as planned; the change commits once and can
// be cleared again.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createTrainingScreenSession} from './browser-training-screen.mjs';
import {createBrowserTrainingController} from './browser-training-controller.mjs';
import {normalizeBuilderChoices} from './browser-builder-choices.mjs';
import {fingerprint} from './plan-operations.mjs';

// The ui-next dev harness's sample cycle: ULPPL, 5 hypertrophy + 4 strength weeks.
const CHOICES={name:'SekuFit Cycle',operation:'create_cycle',experience:'advanced',volumeApproach:'high_volume',
    minutes:75,barbellCap:2,equipment:['barbell','bench','rack','dumbbell','machine','cable','inclinebench','leg_press','pullup_bar'],
    musclePriorities:{chest:'high',biceps:'high',triceps:'high',traps:'high',forearms:'high'},
    allowBodyweight:true,allowTricepsOnLower:true,allowSupersets:true,includeWarmups:true,automaticPairing:'none',
    strengthStyle:'top_backoff',split:'ulppl',count:5,
    phases:[{phase:'hypertrophy_accumulation',weeks:5},{phase:'strength_accumulation',weeks:4}],
    anchors:[{dayId:'d1',exerciseId:'barbell_bench',sets:4,role:'primary_strength'},{dayId:'d2',exerciseId:'back_squat',sets:4,role:'primary_strength'},
        {dayId:'d3',exerciseId:'incline_db_press',sets:3,role:'secondary_strength'}],
    excludedExerciseIds:[]};

async function seeded(){
    let saved={revision:0,plans:[],history:[],coachingReceipts:[],finishedWorkouts:[],activeWorkout:null},writes=0,ids=0;
    const store={read:async()=>structuredClone(saved),compareAndSwap:async(expected,next)=>{
        if(saved.revision!==expected.revision||await fingerprint(saved)!==expected.fingerprint)return false;
        saved=structuredClone(next);writes++;return true;}};
    const session=createTrainingScreenSession(createBrowserTrainingController(store),{today:()=> '2026-12-14',
        clock:()=>({wallMs:Date.parse('2026-12-14T12:00Z'),timebaseId:'scheme',elapsedMs:0}),newId:()=> 'scheme-'+(++ids)});
    const s=await session.read(),n=normalizeBuilderChoices(CHOICES);
    assert.equal(n.status,'builder_ready');
    const r=await session.reviewCreatePlan({workspaceRevision:s.workspaceRevision,operation:CHOICES.operation,
        preferences:n.preferences,kind:n.kind,input:n.input,configuration:n.configuration,calendar:n.calendar});
    assert.equal(r.status,'operation_review',JSON.stringify(r).slice(0,300));
    await session.acceptPlanSettings({accepted:true,fingerprint:r.approvalFingerprint});
    return {session,store,writes:()=>writes};
}
const rowsOf=(plan,dayId)=>plan.weeks.map(w=>w.sessions.find(s=>s.dayId===dayId).exercises.map(e=>[e.slotId,e.exerciseId,e.sets,e.prescription]));
const squat=plan=>plan.weeks.map(w=>{const e=w.sessions.find(s=>s.dayId==='d2').exercises.find(e=>e.exerciseId==='back_squat');
    return (e.prescription.percentageProtocol?.scheme??e.prescription.progressionMethod)+'×'+e.sets;});

test('5/3/1 on one lift changes only that lift in the blocks that can load it, then clears',{timeout:240000},async()=>{
    const {session,writes}=await seeded();
    let s=await session.read();const before=structuredClone(s.view.plan),w0=writes();
    const edit=percentage=>session.reviewPlanSettings({workspaceRevision:s.workspaceRevision,kind:'edit_program_scheme',schemeEdit:{dayId:'d2',exerciseId:'back_squat',percentage}});
    // Refused shapes never reach the engine's reconstruction.
    assert.equal((await edit({scheme:'texas',tier:'t1',dayType:'tx_volume'})).reason,'EXACT_PROGRAM_SCHEME_SCOPE_REQUIRED');
    assert.equal((await edit({scheme:'nope'})).reason,'EXACT_PROGRAM_SCHEME_SCOPE_REQUIRED');
    const r=await edit({scheme:'531',tier:'t1'});
    assert.equal(r.status,'operation_review',JSON.stringify(r).slice(0,400));
    assert.equal(r.mayAutoApply,false);assert.equal(writes(),w0);
    assert.ok(r.proposal.diff.some(d=>d.kind==='program_scheme'&&d.to.scheme==='531'&&d.to.sets===3));
    const a=await session.acceptPlanSettings({accepted:true,fingerprint:r.approvalFingerprint});
    assert.equal(a.status,'transaction_committed');assert.equal(writes(),w0+1);
    s=await session.read();const after=s.view.plan;
    // Hypertrophy weeks keep the squat as planned; strength weeks carry 5/3/1.
    assert.deepEqual(squat(after).slice(0,5),squat(before).slice(0,5));
    assert.deepEqual(squat(after).slice(5),['531×3','531×3','531×3','531×3']);
    // Every other lift on every day is byte-identical. The constructor may
    // add a row to keep a muscle's dose (a squat set fewer can bring leg
    // press on leg day); every such row is named in the review.
    const added=new Set(r.proposal.diff.filter(d=>d.kind==='program_scheme_added').map(d=>d.weekId+'|'+d.slotId));
    for(const day of ['d1','d3','d4','d5']){
        const was=rowsOf(before,day),now=rowsOf(after,day);
        for(const [i,w] of was.entries())assert.deepEqual(now[i].filter(x=>w.some(y=>y[0]===x[0])),w);
        for(const [i,w] of now.entries())for(const x of w)if(!was[i].some(y=>y[0]===x[0]))
            assert.ok(added.has(after.weeks[i].id+'|'+x[0]),'undisclosed row '+day+' '+x[1]);
    }
    const kept=rowsOf(before,'d2').map((w,i)=>w.filter(x=>x[1]!=='back_squat')),now=rowsOf(after,'d2');
    for(const [i,w] of kept.entries())for(const row of w)assert.deepEqual(now[i].find(x=>x[0]===row[0]),row);
    // Clearing gives the squat its own dose back.
    const c=await edit(null);
    assert.equal(c.status,'operation_review',JSON.stringify(c).slice(0,400));
    await session.acceptPlanSettings({accepted:true,fingerprint:c.approvalFingerprint});
    s=await session.read();
    // Its own strength-block dose: 3 top sets (the heavy day's back-offs
    // are a separate variation; Haiden's SekuFit plan, Dec 25 2026).
    assert.deepEqual(squat(s.view.plan).slice(5).map(x=>x.endsWith('×3')),[true,true,true,true],String(squat(s.view.plan)));
    assert.ok(squat(s.view.plan).every(x=>!x.startsWith('531')));
    console.log('M3E_PROGRAM_SCHEME',JSON.stringify({applied:squat(after),cleared:squat(s.view.plan)}));
});

// High-set schemes on a full week: the lift gets the scheme's own rest
// (nSuns 150 s, GVT 90 s), accessories move where the week has room, and
// when it has none the day grows in five-minute steps (at most fifteen),
// which the review states. Strength rows elsewhere never change.
test('nSuns, Madcow and GVT apply on a full high-volume week',{timeout:600000},async()=>{
    const {session}=await seeded();
    let s=await session.read();const before=structuredClone(s.view.plan);
    const strength=plan=>plan.weeks.map(w=>w.sessions.flatMap(x=>x.exercises.filter(e=>e.prescription.role.endsWith('_strength')&&!(x.dayId==='d1'&&e.exerciseId==='barbell_bench')).map(e=>[x.dayId,e.slotId,e.sets,e.prescription])));
    const edit=(dayId,exerciseId,scheme)=>session.reviewPlanSettings({workspaceRevision:s.workspaceRevision,kind:'edit_program_scheme',schemeEdit:{dayId,exerciseId,percentage:{scheme,tier:'t1'}}});
    for(const [dayId,exerciseId,scheme] of [['d1','barbell_bench','madcow'],['d2','back_squat','gvt'],['d2','back_squat','nsuns']]){
        const r=await edit(dayId,exerciseId,scheme);
        assert.equal(r.status,'operation_review',scheme+' '+JSON.stringify(r).slice(0,400));
    }
    const r=await edit('d1','barbell_bench','nsuns');
    assert.equal(r.status,'operation_review',JSON.stringify(r).slice(0,400));
    const time=r.proposal.diff.find(d=>d.kind==='program_scheme_time');
    assert.ok(!time||time.dayId==='d1'&&time.fromMinutes===75&&time.toMinutes>75&&time.toMinutes<=90,JSON.stringify(time));
    await session.acceptPlanSettings({accepted:true,fingerprint:r.approvalFingerprint});
    s=await session.read();
    const bench=s.view.plan.weeks.slice(5).map(w=>w.sessions.find(x=>x.dayId==='d1').exercises.find(e=>e.exerciseId==='barbell_bench'));
    assert.deepEqual(bench.map(e=>[e.sets,e.prescription.percentageProtocol?.scheme,e.prescription.restSeconds]),Array(4).fill([9,'nsuns',150]));
    assert.deepEqual(strength(s.view.plan),strength(before));
    console.log('M3E_PROGRAM_SCHEME_HIGH_SET',JSON.stringify({time:time??null}));
});
