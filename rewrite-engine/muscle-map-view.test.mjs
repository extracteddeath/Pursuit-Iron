import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createSharedEngine} from './shared-host.mjs';
import {muscleMapView,MAP_LEVELS} from './muscle-map-view.mjs';
import {BODY_ART,BODY_SIZE} from './body-map-art.mjs';
import {weekDose} from './program-audit.mjs';
import {EXERCISES} from '../modules/next-engine/exercise-db.js';

const CHOICES={name:'Map',operation:'create_cycle',experience:'intermediate',volumeApproach:'balanced',minutes:60,barbellCap:2,
    equipment:['barbell','bench','rack','dumbbell','machine','cable'],musclePriorities:{},allowBodyweight:true,allowTricepsOnLower:true,allowSupersets:false,
    includeWarmups:false,automaticPairing:'none',strengthStyle:'top_backoff',split:'upper_lower',count:4,
    phases:[{phase:'hypertrophy_accumulation',weeks:4}],anchors:[],excludedExerciseIds:[]};
const caller=e=>async(m,a)=>{const r=JSON.parse(await e.call(m,a===undefined?null:JSON.stringify(a)));if(r.error)throw Error(r.error+' '+r.message);return r.result;};

test('every muscle the audit counts is on the body, and every path stays inside it',()=>{
    const drawn=new Set([...Object.keys(BODY_ART.front.muscles),...Object.keys(BODY_ART.back.muscles)]);
    const v=muscleMapView();
    assert.deepEqual([...drawn].sort(),v.muscles.map(m=>m.key).sort());
    assert.ok(!drawn.has('back')&&drawn.has('lats')&&drawn.has('upper_back')&&drawn.has('lower_back'));
    // Whatever a catalog lift trains can be tapped.
    const trained=Object.keys(weekDose({sessions:[{dayId:'x',exercises:EXERCISES.map(e=>({exerciseId:e.id,sets:1}))}]},EXERCISES)).filter(m=>m!=='back');
    assert.deepEqual(trained.filter(m=>!drawn.has(m)),[]);
    for(const side of ['front','back'])for(const d of [...BODY_ART[side].outline,...Object.values(BODY_ART[side].muscles).flat()]){
        assert.match(d,/^M[\d. ]+([LC][\d. ]+)+Z$/);
        const n=d.match(/[\d.]+/g).map(Number);assert.equal(n.length%2,0);
        n.forEach((x,i)=>assert.ok(x>=0&&x<=(i%2?BODY_SIZE.height:BODY_SIZE.width),d));
    }
});

test('the map shows this week\'s sets, planned and done, with the lifts behind each muscle',{timeout:300000},async()=>{
    const call=caller(await createSharedEngine({today:'2026-12-14',newId:randomUUID,now:()=>Date.UTC(2026,11,14,17)+Math.floor(performance.now())}));
    // No program: nothing planned, nothing done, and still a body to tap.
    const empty=await call('muscleMap');
    assert.equal(empty.status,'muscle_map_ready',JSON.stringify(empty).slice(0,300));
    assert.ok(!empty.hasPlan&&empty.muscles.every(m=>m.planned===null&&m.done.sets===0&&m.done.level==='none'));
    assert.equal((await call('createPlanFromChoices',CHOICES)).status,'transaction_committed');
    const s=await call('read'),week=s.view.plan.weeks[0],dose=weekDose(week,EXERCISES),v=await call('muscleMap');
    assert.equal(v.plannedLabel,'Planned · week 1');
    for(const m of v.muscles){
        assert.equal(m.planned.sets,dose[m.key]?.sets??0,m.key);
        assert.ok(MAP_LEVELS[m.planned.level]);
        assert.equal(Math.round(m.planned.lifts.reduce((n,l)=>n+l.counts,0)*10)/10,m.planned.sets,m.key+' is the sum of its lifts');
        assert.equal(m.done.text,'0 of 0 so far · '+m.planned.text.split(' · ')[0]+' this week');
        assert.equal(m.done.level,'none','nothing done and no day done yet');
    }
    const chest=v.muscles.find(m=>m.key==='chest');
    assert.equal(chest.planned.level,'ok');assert.match(chest.planned.text,/sets · range [\d.]+–[\d.]+$/);
    assert.ok(chest.planned.lifts[0].direct&&/ · \d+ sets?$/.test(chest.planned.lifts[0].text),chest.planned.lifts[0].text);
    assert.ok(v.muscles.some(m=>m.planned.lifts.some(l=>!l.direct&&/counts as/.test(l.text))),'a helper\'s part is said');
    // A finished workout counts as done, for each muscle its lift trains.
    const first=s.view.nextSession.session.exercises.find(x=>x.sets>=2);
    const r=await call('recordWorkout',{exercises:[{slotId:first.slotId,sets:[{load:50,reps:8,rir:2},{load:50,reps:8,rir:2}]}]});
    assert.equal(r.status,'workout_recorded',JSON.stringify(r));
    const after=await call('muscleMap'),mine=weekDose({sessions:[{dayId:'d',exercises:[{exerciseId:first.exerciseId,sets:2}]}]},EXERCISES);
    for(const m of after.muscles)assert.equal(m.done.sets,mine[m.key]?.sets??0,m.key);
    const top=after.muscles.find(m=>m.done.sets===2);
    assert.deepEqual(top.done.lifts.map(l=>[l.exerciseId,l.text]),[[first.exerciseId,'2 sets']]);
    assert.equal(after.week,1,'the plan still shows the week in progress');
    // The week so far: each muscle against the sets the program had for the day done.
    const day=weekDose({sessions:[s.view.nextSession.session]},EXERCISES);
    assert.equal(after.daysDone,1);assert.equal(after.doneLabel,'Week so far');
    for(const m of after.muscles){
        assert.equal(m.done.soFar,day[m.key]?.sets??0,m.key);
        const want=m.done.sets<m.done.soFar-.5?'low':m.done.sets>0?'ok':'none';
        if(!(m.range&&m.done.sets>m.range.max))assert.equal(m.done.level,want,m.key);
    }
    assert.ok(after.muscles.some(m=>m.done.level==='low'),'one lift of a whole day leaves muscles behind');
    assert.ok(after.doneLevels.some(l=>l.id==='low'&&l.label==='Behind the days done'));
});

test('a lift\'s notes are kept, shown and removed through the host, in a workout or out of one',{timeout:300000},async()=>{
    const call=caller(await createSharedEngine({today:'2026-12-14',newId:randomUUID}));
    assert.equal((await call('createPlanFromChoices',CHOICES)).status,'transaction_committed');
    const lift=(await call('read')).view.nextSession.session.exercises[0].exerciseId;
    let v=await call('liftNotes',{exerciseId:lift});
    assert.deepEqual([v.status,v.notes.length,v.choices.length],['lift_notes_ready',0,3]);
    v=await call('saveLiftNote',{exerciseId:lift,text:'  Seat 4  ',lasts:'always'});
    assert.deepEqual(v.notes.map(n=>[n.text,n.lasts,n.showing]),[['Seat 4','always',true]]);
    v=await call('saveLiftNote',{exerciseId:lift,text:'Pause on the chest',lasts:'next_session'});
    v=await call('saveLiftNote',{exerciseId:lift,text:'Stop at 90 degrees',lasts:'injury:any'});
    assert.deepEqual(v.notes.filter(n=>n.showing).map(n=>n.text).sort(),['Pause on the chest','Seat 4']);
    assert.equal((await call('reportInjury',{region:'shoulder'})).status==='injury_not_saved',false);
    v=await call('liftNotes',{exerciseId:lift});
    assert.equal(v.notes.filter(n=>n.showing).length,3);
    assert.ok(v.choices.some(c=>c.id==='injury:shoulder'));
    // Editing the words keeps how long it shows.
    const pause=v.notes.find(n=>n.lasts==='next_session');
    v=await call('saveLiftNote',{exerciseId:lift,noteId:pause.id,text:'Long pause'});
    assert.equal(v.notes.find(n=>n.id===pause.id).lasts,'next_session');
    assert.equal((await call('saveLiftNote',{exerciseId:lift,text:'x',lasts:'friday'})).reason,'INVALID_NOTE_LIFETIME');
    assert.equal((await call('saveLiftNote',{exerciseId:lift,text:' '})).reason,'NOTE_TEXT_REQUIRED');
    v=await call('deleteLiftNote',{exerciseId:lift,noteId:v.notes.find(n=>n.text==='Seat 4').id});
    assert.ok(!v.notes.some(n=>n.text==='Seat 4')&&v.notes.length===2);
    assert.equal((await call('deleteLiftNote',{exerciseId:lift,noteId:'gone'})).reason,'NOTE_NOT_FOUND');
});
