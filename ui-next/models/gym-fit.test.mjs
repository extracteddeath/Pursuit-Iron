import test from 'node:test';
import assert from 'node:assert/strict';
import {programMisfits,choicesForGym,fitsGear} from './gym-fit.mjs';
import {GEAR_PRESETS} from './gear.mjs';
import {normalizeBuilderChoices} from '../../rewrite-engine/browser-builder-choices.mjs';

const home=GEAR_PRESETS.home,ex=(exerciseId,slotId=exerciseId)=>({exerciseId,slotId});
const week=(n,blockId,...ids)=>({id:'w'+n,absoluteWeek:n,blockId,status:'planned',sessions:[{dayId:'d1',exercises:ids.map(id=>ex(id))},{dayId:'d2',exercises:[ex('barbell_bench')]}]});
const view=(over={},prefs={})=>({plan:{preferences:{name:'Mine',split:'upper_lower',days:4,minutes:60,experience:'intermediate',volumeApproach:'balanced',musclePriorities:{},
    barbellCap:2,allowBodyweight:true,allowTricepsOnLower:true,allowSupersets:false,includeWarmups:true,strengthStyle:'top_backoff',anchors:[],excludedExerciseIds:[],...prefs},
    constructionRecipe:{input:{phases:[{id:'block0',phase:'hypertrophy_accumulation',weeks:5},{id:'block1',phase:'strength_accumulation',weeks:4}]}},
    calendar:{entries:[]},weeks:[week(1,'block0','pec-deck'),week(2,'block1','leg_extension')],...over}});

test('only lifts still ahead count, once each',()=>{
    assert.deepEqual(programMisfits(view(),home),['pec-deck','leg_extension']);
    const v=view({calendar:{entries:[{weekId:'w1',dayId:'d1',status:'completed'}]}});
    assert.deepEqual(programMisfits(v,home),['leg_extension']);
    assert.deepEqual(programMisfits(view(),null),[],'a gym without a list claims nothing');
    assert.ok(fitsGear('custom:mine',home));
});
test('a rebuild keeps the settings and starts at the current block',()=>{
    const v=view({weeks:[{...week(1,'block0','pec-deck'),status:'completed'},week(6,'block1','leg_extension')]},{musclePriorities:{chest:'high'},minutes:75});
    const q=choicesForGym(v,home,'Garage');
    assert.deepEqual([q.phases.map(p=>p.phase),q.operation,q.minutes,q.musclePriorities],[['strength_accumulation'],'create_program',75,{chest:'high'}]);
    assert.equal(q.name,'Mine · Garage');assert.ok(q.excludedExerciseIds.includes('trap-bar-deadlift'));
    assert.equal(normalizeBuilderChoices(q).status,'builder_ready');
    assert.equal(choicesForGym({plan:{...v.plan,preferences:{...v.plan.preferences,name:q.name}}},home,'Garage').name,q.name,'the gym is named once');
});
test('hand-picked exclusions stay, an old gym’s long list does not',()=>{
    assert.ok(choicesForGym(view({}, {excludedExerciseIds:['bulgarian']}),home,'G').excludedExerciseIds.includes('bulgarian'));
    const old=['bulgarian',...Array.from({length:20},(_,i)=>'x'+i)];
    assert.ok(!choicesForGym(view({}, {excludedExerciseIds:old}),home,'G').excludedExerciseIds.includes('bulgarian'));
});
test('programs the builder can’t repeat are left to the athlete',()=>{
    assert.equal(choicesForGym(view({constructionRecipe:null}),home,'G'),null);
    assert.equal(choicesForGym(view({}, {anchors:[{dayId:'d1',exerciseId:'back_squat',percentage:{}}]}),home,'G'),null);
});
