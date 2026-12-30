// node --test ui-next/models/models.test.mjs
// Fixtures are real engine output captured by ui-next/dev.html (seeded 9-week
// ULPPL cycle, home gym, first-use loads, full and 45-minute start reviews).
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {todayModel,sessionTitle,doseText} from './today.mjs';
import {prepModel,calibrationSlots,calibrationRefusal,calibrationRequest,refusalText} from './prep.mjs';

const load=f=>JSON.parse(readFileSync(new URL('../fixtures/'+f,import.meta.url)));
const screen=load('screen-ready.json'),full=load('start-review.json'),short=load('start-review-45.json');

test('today: next session hero from real plan',()=>{
    const m=todayModel(screen);
    assert.equal(m.state,'start');
    assert.equal(m.title,'Upper');
    // Every prescription asks for calibration or history: with all its lifts logged before, nothing is missing a weight.
    const again=todayModel({...screen,view:{...screen.view,loggedBefore:screen.view.nextSession.session.exercises.map(e=>e.exerciseId)}});
    assert.equal(again.insight,null);assert.equal(again.outline[0].tag,'Double progression');
    const ex=screen.view.nextSession.session.exercises;
    assert.equal(m.over,'SekuFit Cycle · Week 1 of 5 · Hypertrophy');
    assert.match(m.dose,new RegExp('^'+ex.length+' exercises · '+ex.reduce((n,e)=>n+e.sets,0)+' working sets · ~\\d+ min$'));
    assert.equal(m.date,'Monday, Dec 14');
    assert.equal(m.outline[0].n,1);assert.match(m.outline[0].tag,/^Double progression · weight set in workout$/);
    assert.ok(m.outline.every(o=>o.name&&!/_/.test(o.name)),'names are human, never ids');
    assert.ok(m.insight.d.includes('Pick it during the workout'),'first exposures are announced as weight-as-you-go');
    assert.equal(m.week.length,7);assert.equal(m.week.find(d=>d.kind==='today').s,'Today');
});
test('today: other states',()=>{
    assert.equal(todayModel({status:'training_screen_selection_required',library:[]}).state,'select');
    assert.equal(todayModel({status:'training_screen_unresolved',reason:'X'}).state,'unavailable');
    const active=structuredClone(screen);active.view.activeWorkout={rows:[{kind:'working',status:'performed'},{kind:'working',status:'pending'},{kind:'warmup',status:'pending'}]};
    const m=todayModel(active);assert.equal(m.state,'resume');assert.equal(m.dose,'1 of 2 working sets logged');
});
test('dose text',()=>{
    assert.equal(doseText({sets:4,prescription:{reps:[5,6]}}),'4 × 5–6');
    assert.equal(doseText({sets:3,prescription:{reps:[8,8]}}),'3 × 8');
    assert.equal(sessionTitle({dayId:'d1',intent:'chest_back'}),'Chest + Back');
});
test('prep: calibration slots and request',()=>{
    // Only slots the engine refused are asked for; ordinary work starts unset.
    assert.equal(calibrationSlots(screen).length,0);
    const all=screen.view.nextSession.session.exercises.map(e=>e.slotId);
    const slots=calibrationSlots(screen,all);
    assert.equal(slots.length,all.length);
    assert.equal(calibrationRefusal({reason:'LOAD_REVIEW_REQUIRED',detail:{slotId:'d1:x',reviewed:{reason:'CALIBRATION_REQUIRED'}}}),'d1:x');
    assert.equal(calibrationRefusal({reason:'GYM_BINDING_REVIEW_REQUIRED',detail:{slotId:'d1:x'}}),null);
    assert.equal(calibrationRequest(slots,{}),null,'incomplete form cannot start');
    const loads=Object.fromEntries(slots.map(s=>[s.slotId,'50']));
    assert.equal(calibrationRequest(slots,loads).length,slots.length);
    assert.equal(calibrationRequest(slots,{...loads,[slots[0].slotId]:'-5'}),null);
});
test('prep: full review groups identical targets',()=>{
    const m=prepModel(screen,full);
    assert.ok(m.ready);
    const bench=m.groups.find(g=>g.slotId==='d1:barbell_bench');
    assert.ok(bench.warmups>0&&/^\d × 95 × 5–6$/.test(bench.dose),bench.dose);
    assert.equal(m.summary,null);
    assert.equal(m.sets,full.rows.filter(r=>r.kind==='working').length);
});
test('prep: 45-minute review explains what was kept and dropped',()=>{
    const m=prepModel(screen,short,{minutes:45});
    const s=short.issuance.shortSession;
    assert.equal(m.summary.omitted,s.omittedSets);
    assert.equal(m.summary.before.sets-m.summary.after.sets,s.omittedSets);
    assert.equal(m.summary.after.minutes,Math.round(s.estimatedSeconds/60));
    assert.ok(m.groups.some(g=>g.allOmitted&&g.reason==='Dropped first · accessory'));
    assert.equal(m.groups.find(g=>g.slotId==='d1:barbell_bench').reason,'Kept · main lift');
});
test('prep: refusals become sentences',()=>{
    assert.match(refusalText(screen,{status:'training_screen_unresolved',reason:'GYM_BINDING_REVIEW_REQUIRED',detail:{slotId:'d1:barbell_bench',review:{reason:'ACTIVE_GYM_REQUIRED'}}}),/Set up a gym/);
    assert.equal(refusalText(screen,{status:'training_unresolved',reason:'LOAD_REVIEW_REQUIRED',detail:{slotId:'d1:barbell_bench',reviewed:{reason:'CALIBRATION_REQUIRED'}}}),'Barbell Bench Press needs a starting load.');
});
