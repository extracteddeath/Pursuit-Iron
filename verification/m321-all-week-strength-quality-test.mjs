import assert from 'node:assert/strict';
import { summarizeStrengthWorkWeeks, findStrengthVolumeCliff, strengthEntryMinimumSets, unexplainedStrengthExerciseCollapse, selectRealizedStrengthCandidate } from '../modules/next-engine/cycle-runtime-adapter.js';

// M321: the first/final sessions alone cannot protect the actual middle of a
// strength accumulation block. Fabricate a deliberately uneven five-week
// realization to independently prove which week controls each quality axis.
const full={bench_press:3,back_squat:2,deadlift:2,overhead_press:2};
const make=(week,coverage,practice,weakest,frequencies=full)=>({
    week, weeklySets:54, muscleTargetCoveragePercent:coverage,
    liftPracticePercent:practice,
    weakestPriorityLiftPracticePercent:weakest,
    liftFrequencies:{...frequencies},regionalSets:{chest:8,lats:7},
    overCapacityDays:[]
});
const rows=[
    make(1,97,100,100),
    make(2,93,100,100),
    make(3,59,91,100),
    make(4,95,47,50,{...full,bench_press:1}),
    make(5,98,100,100)
];
const before=JSON.stringify(rows);
const result=summarizeStrengthWorkWeeks(rows);
assert.equal(result.executableCoverage,59,
    'A weak middle week must control projected hypertrophy-to-strength dose coverage');
assert.equal(result.executableCoverageWeek,3);
assert.equal(result.executableLiftPractice,47);
assert.equal(result.executableLiftPracticeWeek,4);
assert.equal(result.executableWeakestPriorityLift,50);
assert.equal(result.executableWeakestPriorityLiftWeek,4);
assert.equal(result.executableLiftFrequencies.bench_press,1,
    'A middle-week loss of bench practice cannot be hidden by three sessions on both endpoints');
assert.equal(result.executableLiftFrequencies.back_squat,2);
assert.equal(result.executableLiftFrequencies.deadlift,2);
assert.equal(result.executableLiftFrequencies.overhead_press,2);
assert.equal(JSON.stringify(rows),before,'Scoring cannot rewrite executable week or lift data');
const endpoints=summarizeStrengthWorkWeeks([rows[0],rows.at(-1)]);
assert.ok(result.executableCoverage<endpoints.executableCoverage);
assert.ok(result.executableLiftPractice<endpoints.executableLiftPractice);
assert.ok(result.executableLiftFrequencies.bench_press<endpoints.executableLiftFrequencies.bench_press);
const tied=summarizeStrengthWorkWeeks([
    make(1,76,80,90),make(2,76,80,90),make(3,95,95,95)
]);
assert.equal(tied.executableCoverageWeek,1,'Tie-breaking must be stable by week order');
assert.equal(tied.executableLiftPracticeWeek,1);
assert.equal(tied.executableWeakestPriorityLiftWeek,1);
assert.throws(()=>summarizeStrengthWorkWeeks([]),
    error=>error?.code==='NEXT_CYCLE_REALIZED_WEEKS_MISSING');

const { strengthEntryMinimumSets: repairFloor } = await import('../modules/next-engine/volume-repair.js');
assert.equal(repairFloor, strengthEntryMinimumSets, 'Strength repair and acceptance use the same continuity rule');
assert.equal(repairFloor(64),45, 'The reported regression requires 45, not 32 or 43 sets');
assert.equal(findStrengthVolumeCliff(64,[{week:4,weeklySets:43}])?.week,4);
assert.equal(findStrengthVolumeCliff(64,[{week:4,weeklySets:45}]),null);
assert.equal(strengthEntryMinimumSets(60),42,'Normal strength entry preserves at least 70%');
assert.equal(strengthEntryMinimumSets(82),47,
    'Large weeks below the extreme capacity class retain more than half');
assert.equal(strengthEntryMinimumSets(68),47,
    'At the 68-set boundary, do not silently accept a half-volume strength block');
assert.equal(strengthEntryMinimumSets(89),47,
    'High but not extreme weeks must preserve strictly more than half');
assert.equal(strengthEntryMinimumSets(90),47,
    'At 90 working sets the continuity floor must not decrease');
assert.equal(strengthEntryMinimumSets(112),56,
    'A verified 112-set source may enter a capacity-limited 56-set strength week');
const longStrength = { schedule: { days: Array.from({length:5},()=>({maxMinutes:90})) },
    preferences: { volumeApproach:'balanced' } };
assert.equal(findStrengthVolumeCliff(152,[{week:1,weeklySets:92},{week:2,weeklySets:72}],longStrength)?.week,2);
assert.equal(findStrengthVolumeCliff(152,[{week:1,weeklySets:92},{week:2,weeklySets:92}],longStrength),null);
// Reported 151 -> 72 case, when 151 is the verified preceding work week.
assert.equal(strengthEntryMinimumSets(151,longStrength),91);
assert.equal(findStrengthVolumeCliff(151,[{week:1,weeklySets:72}],longStrength)?.week,1);
const {requestedSoftMinimumForDay}=await import('../modules/next-engine/capacity-policy.js');
const capacity=days=>({schedule:{days}});
const effective=capacity([{day:'monday',minMinutes:40,maxMinutes:90}]);
const original=capacity([{day:'monday',minMinutes:60,maxMinutes:90}]);
assert.equal(requestedSoftMinimumForDay(effective,original,'monday'),60);
assert.equal(requestedSoftMinimumForDay(effective,capacity([{day:'tuesday',minMinutes:60,maxMinutes:90}]),'monday'),60);
assert.equal(requestedSoftMinimumForDay(effective,capacity([{day:'monday',minMinutes:90,maxMinutes:120}]),'monday'),40);
assert.equal(requestedSoftMinimumForDay(effective,capacity([{day:'monday',minMinutes:120,maxMinutes:90}]),'monday'),40);
assert.equal(requestedSoftMinimumForDay(effective,null,'monday'),40);
assert.equal(strengthEntryMinimumSets(152,{...longStrength,preferences:{volumeApproach:'minimalist'}}),76);
assert.equal(findStrengthVolumeCliff(82,[{week:2,weeklySets:48}]),null);
assert.equal(strengthEntryMinimumSets(15),0,'Small sessions skip aggregate floor');
for(let n=16;n<=300;n++) assert.ok(strengthEntryMinimumSets(n)>=strengthEntryMinimumSets(n-1),'A larger prior dose cannot lower the review threshold');
const volumeRows=[make(1,93,95,95),make(2,91,95,95),make(3,89,95,95),make(4,88,95,95)];
volumeRows.forEach((row,i)=>{row.weeklySets=[52,50,24,53][i];});
assert.equal(findStrengthVolumeCliff(60,volumeRows)?.week,3,
    'A safe entry week must not conceal a later >30% strength-accumulation volume reduction');
assert.equal(findStrengthVolumeCliff(60,volumeRows)?.weeklySets,24);
volumeRows[2].weeklySets=41;
assert.equal(findStrengthVolumeCliff(60,volumeRows)?.week,3,
    '41 of 60 sets is below the 70% floor');
volumeRows[2].weeklySets=42;
assert.equal(findStrengthVolumeCliff(60,volumeRows),null,
    'Exactly 70% of prior weekly volume is acceptable');
assert.equal(findStrengthVolumeCliff(15,volumeRows),null,
    'Small prior blocks retain the existing no-floor policy');
assert.equal(findStrengthVolumeCliff(60,[]),null);

// Eight distinct upper-body exercises should never silently turn into
// three on the SAME Upper day of a regular strength-accumulation block.
const upper=n=>({intent:'upper',day:0,
    exercises:Array.from({length:n},(_,i)=>({exerciseId:'upper-'+i,sets:2}))});
const lower={intent:'lower',day:2,exercises:[
    {exerciseId:'squat',sets:3},{exerciseId:'hinge',sets:3}]};
const hypertrophy={phase:'hypertrophy_accumulation',split:{family:'ulppl'},
    sessions:[upper(8),lower]};
const strength={phase:'strength_accumulation',split:{family:'ulppl'},
    sessions:[upper(3),lower]};
const standard={preferences:{volumeApproach:'standard'}};
assert.deepEqual(unexplainedStrengthExerciseCollapse(hypertrophy,strength,
    {phase:'strength_accumulation'},standard),{
        day:'upper',previousExercises:8,strengthExercises:3,sessionIndex:0
    },'Count collapse must be reviewed independently of weekly set totals');
assert.equal(unexplainedStrengthExerciseCollapse(hypertrophy,
    {...strength,sessions:[upper(5),lower]},
    {phase:'strength_accumulation'},standard),null,
    'Five productive movements may be appropriate; eight is not a quota');
assert.equal(unexplainedStrengthExerciseCollapse(hypertrophy,
    {...strength,phase:'peak'}, {phase:'peak'},standard),null,
    'A short, deliberately planned Peak taper is not strength accumulation');
assert.equal(unexplainedStrengthExerciseCollapse(hypertrophy,
    {...strength,split:{family:'upper_lower'}},
    {phase:'strength_accumulation'},standard),null,
    'Different weekly splits have redistributed exercises; compare weekly coverage');
assert.equal(unexplainedStrengthExerciseCollapse(hypertrophy,strength,
    {phase:'strength_accumulation'},{preferences:{volumeApproach:'minimalist'}}),null,
    'Explicit minimalist intent must not be silently overwritten');
assert.equal(JSON.stringify(hypertrophy.sessions[0]),JSON.stringify(upper(8)),
    'Exercise continuity diagnostics cannot mutate the saved previous phase');

console.log('PASS M321: middle-week strength-practice and muscle-dose shortfalls cannot be hidden by successful endpoints; immutable and stable scoring.');

// Shared finalist ranking is independent of the generation entry point.
// Reject attractive aggregate improvements that sacrifice priority practice.
{
 const item=(name,score,bench,squat)=>({name,realized:{score,executableLiftFrequencies:{bench_press:bench,back_squat:squat}}});
 const canonical=item('canonical',100,3,2);
 const sparse=item('sparse',150,2,2);
 const useful=item('useful',105,3,2);
 const tied=item('tie',105,3,2);
 const candidates=[canonical,sparse,useful,tied];
 const before=JSON.stringify(candidates);
 assert.equal(selectRealizedStrengthCandidate(candidates,canonical,['bench_press','back_squat']),useful);
 assert.equal(selectRealizedStrengthCandidate(candidates,null,[]),sparse);
 assert.equal(selectRealizedStrengthCandidate([canonical,tied,useful],canonical,['bench_press']),tied);
 assert.equal(selectRealizedStrengthCandidate([],null,[]),null);
 assert.equal(JSON.stringify(candidates),before,'Ranking cannot mutate prescriptions or candidate scores');
}
console.log('PASS shared realized candidate ranking: deterministic, nonmutating, priority-aware.');
