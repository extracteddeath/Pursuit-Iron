// Haiden, Dec 29: Pull-Up should offer Lat Pulldown as a swap ("Yes, add it").
// A loaded lift may take a bodyweight lift's place and then progresses as its
// own kind does: by load, chosen as the generator chooses (Lat Pulldown on a
// cable: dynamic), not by Pull-Up's rep ladder. A bodyweight lift never takes
// a loaded lift's place. Checked in the program editor, program creation and
// the day's one-workout swap.
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createSharedEngine} from './shared-host.mjs';
import {EXERCISES} from '../modules/next-engine/exercise-db.js';

const GYM={id:'home',label:'Home',unit:'lb',equipment:['barbell','bench','rack','dumbbell','pullup_bar','cable'],
    barbell:{barWeight:45,platePairs:[{weight:45,pairs:6},{weight:25,pairs:2},{weight:10,pairs:2},{weight:5,pairs:2},{weight:2.5,pairs:2}]},
    dumbbells:{minimum:5,maximum:100,increment:5},
    stations:[{id:'cable1',kind:'cable',label:'Cable',minimum:5,maximum:200,increment:5,attachments:['rope','straight_bar','handle']}]};
// With every other loaded vertical pull banned, the plan picks Lat Pulldown on
// day 1 and Pull-Up on day 4 (a gym with cables otherwise picks pulldowns).
const BANS=EXERCISES.filter(e=>e.movementFamily==='vertical_pull'&&!e.flags.bodyweight&&e.id!=='lat-pulldown').map(e=>e.id);
const DRAFT={state:{kind:1,goal:0,exp:1,split:'ulppl',days:5,len:60,mus:{}},equip:{list:GYM.equipment},adv:{excludedExerciseIds:BANS}};
async function engine(){
    let clock=Date.parse('2026-12-14T15:00:00Z');
    const e=await createSharedEngine({today:'2026-12-14',newId:randomUUID,now:()=>clock+=200});
    const call=async(m,a)=>{const r=JSON.parse(await e.call(m,a===undefined?null:JSON.stringify(a)));assert.equal(r.error,undefined,m+' '+r.message);return r.result;};
    await call('registerHostGym',GYM);
    return call;
}
const rowsOf=(plan,slotId)=>plan.weeks.filter(w=>w.status==='planned').flatMap(w=>w.sessions.flatMap(s=>s.exercises.filter(e=>e.slotId===slotId).map(e=>({w,e}))));

test('Pull-Up offers Lat Pulldown, which then progresses by load; Lat Pulldown never offers Pull-Up',{timeout:600000},async()=>{
    const call=await engine();
    assert.equal((await call('createPlanFromDraft',DRAFT)).status,'transaction_committed');
    let s=await call('read');
    const week=s.view.plan.weeks.find(w=>w.id===s.view.nextSession.weekId);
    const find=id=>{for(const d of week.sessions)for(const x of d.exercises)if(x.exerciseId===id)return {dayId:d.dayId,slotId:x.slotId,row:x};return null;};
    const pull=find('pullup'),down=find('lat-pulldown');
    assert.ok(pull&&down,'the plan holds Pull-Up and Lat Pulldown');
    assert.equal(pull.row.prescription.progressionMethod,'ladder');
    const alt=await call('readExerciseAlternatives',{workspaceRevision:s.workspaceRevision,weekId:week.id,dayId:pull.dayId,slotId:pull.slotId});
    const c=alt.candidates.find(x=>x.exerciseId==='lat-pulldown');
    assert.ok(c,'Pull-Up offers Lat Pulldown: '+alt.candidates.map(x=>x.exerciseId).join(' '));
    assert.deepEqual([c.loading.loadingMode,c.loading.progressionMethod],['external_load','dynamic']);
    const back=await call('readExerciseAlternatives',{workspaceRevision:s.workspaceRevision,weekId:week.id,dayId:down.dayId,slotId:down.slotId});
    assert.ok(!back.candidates.some(x=>EXERCISES.find(e=>e.id===x.exerciseId).flags.bodyweight),'no bodyweight lift for a loaded one');
    // The program editor's swap: every week of the block, by load.
    const ed=await call('programEditor');
    assert.ok((await call('programSwapOptions',{weekId:ed.weekId,dayId:pull.dayId,slotId:pull.slotId})).options.some(o=>o.exerciseId==='lat-pulldown'));
    const r=await call('swapProgramLift',{weekId:ed.weekId,dayId:pull.dayId,slotId:pull.slotId,exerciseId:'lat-pulldown'});
    assert.equal(r.status,'program_changed',r.why);
    s=await call('read');
    const swapped=rowsOf(s.view.plan,pull.slotId).filter(x=>x.w.blockId===week.blockId);
    assert.ok(swapped.length>1);
    for(const {e} of swapped){
        assert.equal(e.exerciseId,'lat-pulldown');
        assert.deepEqual([e.prescription.loadingMode,e.prescription.progressionMethod,e.prescription.progressionSelection.reason],
            ['external_load','dynamic','PRACTICAL_POSITIONAL_LOADING']);
        assert.deepEqual(e.prescription.reps,pull.row.prescription.reps);
    }
    // Undo puts Pull-Up back, on its ladder.
    assert.equal((await call('undoPlanChange',{operationId:r.operationId})).status,'plan_change_undone');
    s=await call('read');
    for(const {e} of rowsOf(s.view.plan,pull.slotId).filter(x=>x.w.blockId===week.blockId))
        assert.deepEqual([e.exerciseId,e.prescription.loadingMode,e.prescription.progressionMethod],['pullup','bodyweight','ladder']);
});

test('program creation: the Pull-Up swap is kept and the program saves',{timeout:600000},async()=>{
    const call=await engine();
    const p=await call('previewPlanFromDraft',DRAFT);
    const day=p.weeks[0].days.find(d=>d.preview.some(x=>x.exerciseId==='pullup')),slot=day.preview.find(x=>x.exerciseId==='pullup');
    const o=await call('creationSwapOptions',{draft:DRAFT,dayId:day.dayId,slotId:slot.slotId});
    assert.ok(o.options.some(x=>x.exerciseId==='lat-pulldown'),o.options.map(x=>x.exerciseId).join(' '));
    const made=await call('createPlanFromDraft',{...DRAFT,liftSwaps:[{dayId:day.dayId,slotId:slot.slotId,exerciseId:'lat-pulldown'}]});
    assert.equal(made.status,'transaction_committed');
    const s=await call('read'),rows=rowsOf(s.view.plan,slot.slotId);
    assert.ok(rows.some(x=>x.e.exerciseId==='lat-pulldown'&&x.e.prescription.loadingMode==='external_load'&&x.e.prescription.progressionMethod!=='ladder'));
});

test('the day\'s one-workout swap: Lat Pulldown for Pull-Up is done by load',{timeout:600000},async()=>{
    const call=await engine();
    assert.equal((await call('createPlanFromDraft',DRAFT)).status,'transaction_committed');
    // Walk to the Pull-Up day.
    for(let i=0;i<6;i++){
        const s=await call('read');
        if(s.view.nextSession.session.exercises.some(e=>e.exerciseId==='pullup'))break;
        let w=await call('startWorkout',{});
        for(const e of w.exercises)for(const x of e.sets.filter(x=>x.kind==='working'))w=await call('logSet',{rowId:x.rowId,load:50,reps:x.target.reps??8,rir:2});
        assert.equal((await call('finishWorkout',{})).status,'workout_finished');
    }
    const s=await call('read'),slot=s.view.nextSession.session.exercises.find(e=>e.exerciseId==='pullup').slotId;
    const rv=await call('reviewSessionOnlySubstitution',{workspaceRevision:s.workspaceRevision,choice:{slotId:slot,exerciseId:'lat-pulldown'}});
    assert.equal(rv.status,'session_substitution_review',rv.reason);
    assert.deepEqual([rv.replacement.prescription.loadingMode,rv.replacement.prescription.progressionMethod],['external_load','dynamic']);
    // A swap from the editor also changes this week's open days: the workout
    // then does Lat Pulldown, with a weight to set, not bodyweight.
    const ed=await call('programEditor');
    const r=await call('swapProgramLift',{weekId:ed.weekId,dayId:'d4',slotId:slot,exerciseId:'lat-pulldown'});
    assert.equal(r.status,'program_changed',r.why);
    assert.ok(r.thisWeek?.length,'this week\'s open day takes it');
    const w=await call('startWorkout',{});
    const done=w.exercises.find(e=>e.slotId===slot);
    assert.equal(done?.exerciseId,'lat-pulldown',JSON.stringify(w.exercises.map(e=>e.exerciseId)));
    assert.ok(done.sets.filter(x=>x.kind==='working').every(x=>x.target.load!==0),JSON.stringify(done.sets[0]));
    let v=w;
    for(const e of w.exercises)for(const x of e.sets.filter(x=>x.kind==='working'))v=await call('logSet',{rowId:x.rowId,load:e.slotId===slot?100:50,reps:x.target.reps??8,rir:2});
    assert.equal((await call('finishWorkout',{})).status,'workout_finished');
});
