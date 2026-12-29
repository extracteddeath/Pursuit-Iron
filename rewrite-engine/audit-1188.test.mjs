import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createSharedEngine} from './shared-host.mjs';

const gym={id:'home',label:'Home',unit:'lb',equipment:['barbell','bench','rack','dumbbell','machine','cable'],
    barbell:{barWeight:45,platePairs:[{weight:45,pairs:6},{weight:25,pairs:2},{weight:10,pairs:2},{weight:5,pairs:2},{weight:2.5,pairs:2}]},
    dumbbells:{minimum:5,maximum:100,increment:5},stations:[{id:'cable1',kind:'cable',label:'Cable',minimum:5,maximum:200,increment:5,attachments:['rope','straight_bar','handle']},
        {id:'machine1',kind:'machine',label:'Machine',minimum:10,maximum:300,increment:10}]};
async function cycle(state,kind=1){
    let clock=Date.parse('2026-12-29T15:00:00Z');
    const e=await createSharedEngine({today:'2026-12-29',newId:randomUUID,now:()=>clock+=200});
    const call=async(m,a)=>JSON.parse(await e.call(m,a===undefined?null:JSON.stringify(a)));
    await call('registerHostGym',gym);
    const made=await call('createPlanFromDraft',{state:{kind,mus:{},...state},adv:{equipment:'full'}});
    return {made,plan:(await call('read')).result?.view?.plan};
}
// Glute Focus five days on a Strength or Powerbuilding cycle at an hour or more was
// refused: the peak taper's second week left the core and hips day with no lift and
// the first glute day with only its deadlift (Dec 29 sweep).
for(const [goal,len] of [[1,60],[2,90]])
test(`Glute Focus five days builds on a ${goal===1?'Strength':'Powerbuilding'} cycle at ${len} minutes, every day with two lifts or more`,async()=>{
    const {made,plan}=await cycle({goal,exp:1,split:'glute_focus',days:5,len});
    assert.equal(made.result?.status,'transaction_committed',JSON.stringify(made).slice(0,400));
    for(const w of plan.weeks){
        assert.equal(w.audit.status,'pass','week '+w.absoluteWeek);
        for(const s of w.sessions)assert.ok(s.exercises.length>=2,'week '+w.absoluteWeek+' '+s.dayId+': '+s.exercises.length);
    }
});

// 5/3/1 for Beginners at intermediate experience was refused at every length: its
// deload week cut the whole week by a quarter, but its 24 main sets stay, so the
// cut left 10 accessory sets for 8 muscles that each need a visit (Dec 29 sweep).
// The quarter now comes off the accessories; the main lifts deload by load.
for(const exp of [0,1,2])
test(`5/3/1 for Beginners builds at experience ${exp}, its deload week with fewer accessory sets than the week before`,async()=>{
    const {made,plan}=await cycle({goal:0,exp,split:'five31_beginner',days:3,len:60},0);
    assert.equal(made.result?.status,'transaction_committed',JSON.stringify(made).slice(0,400));
    const main=new Set(['back_squat','barbell_bench','conventional_deadlift']);
    const sets=(w,f)=>w.sessions.flatMap(s=>s.exercises).filter(f).reduce((n,x)=>n+x.sets,0);
    const [w3,w4]=[plan.weeks[2],plan.weeks[3]];
    for(const w of plan.weeks)assert.equal(w.audit.status,'pass','week '+w.absoluteWeek);
    assert.equal(sets(w4,x=>main.has(x.exerciseId)),24);
    const before=sets(w3,x=>!main.has(x.exerciseId)),after=sets(w4,x=>!main.has(x.exerciseId));
    assert.ok(after>0&&after<=Math.floor(before*.75),before+' then '+after);
});

// A 40-minute Texas Method week was refused with "fell short on Back ... Review
// priorities", though its main lifts filled every session: the app never names
// "Back", and the cause was the time cap (Dec 29 sweep).
test('a refusal from a full time cap names the muscles as the app does and points to time',async()=>{
    const {made}=await cycle({goal:0,exp:1,split:'texas',days:3,len:40});
    assert.equal(made.result?.status,'operation_unresolved');
    const {explainBuilderFailure}=await import('./builder-request.mjs');
    const text=explainBuilderFailure(made.result,40);
    assert.doesNotMatch(text,/\bBack\b/);
    assert.match(text,/^Week 1 had no time left for the minimum work on \d+ muscles \(.+\) after the main lifts\. Try a longer session cap, another training day or fewer main lifts\. Your draft is saved\.$/);
});

// Builder plans give each major muscle at least 4 weekly sets in a training
// block, within the session time; where the sessions can't fit it the review
// says so, and a named method says its light accessory work is the method
// (Haiden, Dec 29: "Yes, add both").
const MAJOR=['chest','lats','upper_back','quads','hamstrings','glutes','side_delts','rear_delts','biceps','triceps','calves'];
const PRODUCTIVE=['hypertrophy_accumulation','mixed_accumulation','strength_accumulation','foundation'];
async function review(plan){
    const {cycleReview}=await import('./cycle-review.mjs'),{auditProgram}=await import('./program-audit.mjs');
    const {EXERCISES}=await import('../modules/next-engine/exercise-db.js');
    return {notes:cycleReview(plan,EXERCISES).notes,weeks:auditProgram(plan,EXERCISES).weeks};
}
test('a 5-day upper/lower Strength cycle gives every major muscle 4 weekly sets in its training blocks, inside an hour',async()=>{
    const {made,plan}=await cycle({goal:1,exp:0,split:'upper_lower',days:5,len:60});
    assert.equal(made.result?.status,'transaction_committed',JSON.stringify(made).slice(0,400));
    const {notes,weeks}=await review(plan);
    for(const w of weeks.filter(w=>PRODUCTIVE.includes(w.phase)))for(const m of MAJOR)
        assert.ok((w.muscles[m]?.sets??0)>=3.95,'week '+w.week+' '+m+' '+w.muscles[m]?.sets);
    for(const w of plan.weeks)for(const d of w.audit.days)assert.ok(d.seconds<=3600,'week '+w.absoluteWeek+' '+d.dayId);
    assert.ok(!notes.some(n=>n.rule==='WEEKLY_FLOOR_SHORT'));
});
test('a 2-day full body cycle that has no time for the floor says so, and a named method says it is the method',async()=>{
    const short=await cycle({goal:1,exp:0,split:'full_body',days:2,len:60});
    assert.equal(short.made.result?.status,'transaction_committed');
    for(const w of short.plan.weeks)for(const d of w.audit.days)assert.ok(d.seconds<=3600);
    assert.match((await review(short.plan)).notes.find(n=>n.rule==='WEEKLY_FLOOR_SHORT')?.text??'',/ get under 4 sets a week: these sessions have no time for more\. A longer session or another training day adds them\.$/);
    const named=await cycle({goal:0,exp:0,split:'gzclp',days:4,len:60},0);
    assert.equal(named.made.result?.status,'transaction_committed');
    assert.match((await review(named.plan)).notes.find(n=>n.rule==='WEEKLY_FLOOR_SHORT')?.text??'',/ keeps its accessory work light, as the method is written, so .+ and .+ get under 4 sets a week\.$/);
});
