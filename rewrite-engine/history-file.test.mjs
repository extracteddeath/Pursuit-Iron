import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createSharedEngine} from './shared-host.mjs';
import {readExport} from './history-file.mjs';

const caller=e=>async(m,a)=>{const r=JSON.parse(await e.call(m,a===undefined?null:JSON.stringify(a)));if(r.error)throw Error(r.error+' '+r.message);return r.result;};
const HEVY=`"title","start_time","end_time","description","exercise_title","superset_id","exercise_notes","set_index","set_type","weight_lbs","reps","distance_miles","duration_seconds","rpe"
"Push, heavy","25 Dec 2024, 18:02","25 Dec 2024, 19:10","","Bench Press (Barbell)","","",0,"warmup",95,10,,,
"Push, heavy","25 Dec 2024, 18:02","25 Dec 2024, 19:10","","Bench Press (Barbell)","","",1,"normal",185,8,,,8
"Push, heavy","25 Dec 2024, 18:02","25 Dec 2024, 19:10","","Bench Press (Barbell)","","",2,"normal",187.5,7,,,8.5
"Push, heavy","25 Dec 2024, 18:02","25 Dec 2024, 19:10","","Bench Press (Barbell)","","",3,"dropset",135,12,,,
"Push, heavy","25 Dec 2024, 18:02","25 Dec 2024, 19:10","","Treadmill","","",0,"normal",,,1.2,600,
"Pull","27 Dec 2024, 7:30","27 Dec 2024, 8:10","","Pull Up","","",0,"normal",,9,,,
`;
const STRONG=`Date,Workout Name,Duration,Exercise Name,Set Order,Weight,Reps,Distance,Seconds,Notes,Workout Notes,RPE
2023-04-02 09:15:00,"Leg Day",1h 5m,"Squat (Barbell)",W,60,10,0,0,"","",
2023-04-02 09:15:00,"Leg Day",1h 5m,"Squat (Barbell)",1,100,5,0,0,"","",9
2023-04-02 09:15:00,"Leg Day",1h 5m,"Squat (Barbell)",Rest Timer,0,0,0,120,"","",
2023-04-02 09:15:00,"Leg Day",1h 5m,"Squat (Barbell)",2,102.5,5,0,0,"","",
`;

test('a Hevy export: its unit, warm-ups, drop sets, effort, and what is left out',()=>{
    const f=readExport(HEVY);
    assert.equal(f.source,'hevy');assert.equal(f.unit,'lb');assert.equal(f.sets,5);assert.equal(f.skipped,1,'the treadmill');
    assert.deepEqual(f.rows.map(r=>[r[0],r[3],r[4],r[5],r[7],r[8],r[9],r[10]]),[
        ['2024-12-25','Bench Press (Barbell)',1,'warmup',95,'lb',10,null],['2024-12-25','Bench Press (Barbell)',2,'working',185,'lb',8,2],
        // RPE 8.5 is between two whole reps: not rated rather than guessed.
        ['2024-12-25','Bench Press (Barbell)',3,'working',187.5,'lb',7,null],['2024-12-25','Bench Press (Barbell)',4,'extension',135,'lb',12,null],
        ['2024-12-27','Pull Up',1,'working',0,'lb',9,null]]);
});

test('a Strong export asks for the unit only when it doesn\'t say',()=>{
    assert.equal(readExport(STRONG).reason,'UNIT_REQUIRED');
    const f=readExport(STRONG,{unit:'kg'});
    assert.equal(f.source,'strong');assert.equal(f.skipped,1,'the rest timer');
    assert.deepEqual(f.rows.map(r=>[r[5],r[7],r[8],r[10]]),[['warmup',60,'kg',null],['working',100,'kg',1],['working',102.5,'kg',null]]);
    // The newer Strong file: semicolons, a unit in the name, decimal commas.
    const g=readExport('Workout #;Date;Workout Name;Duration (sec);Exercise Name;Set Order;Weight (kg);Reps;RPE\n"3";"2024-01-05 10:00:00";"A";3600;"Deadlift";"1";"142,5";"3";""\n');
    assert.equal(g.source,'strong');assert.deepEqual(g.rows[0].slice(7,10),[142.5,'kg',3]);
});

test('other tables are read by their column names, and dates by the whole file',()=>{
    const f=readExport('Date,Workout,Exercise,Weight,Unit,Reps,RIR\n25/12/2024,Boostcamp Day 1,Row,80,kg,8,2\n03/01/2025,Boostcamp Day 2,Row,82.5,kg,8,1\n');
    assert.equal(f.source,'boostcamp');assert.deepEqual(f.rows.map(r=>r[0]),['2024-12-25','2025-01-03']);assert.equal(f.rows[0][10],2);
    assert.equal(readExport('Date,Workout,Exercise,Weight,Unit,Reps\n"Jan 3, 2025, 6:02 PM",A,Row,80,lb,8\n').rows[0][1],'external:other:2025-01-03 18:02 A');
    for(const [text,why] of [['',  'EMPTY_FILE'],['a,b\n1,2\n','NOT_A_WORKOUT_EXPORT'],['Date,Exercise,Weight (lbs),Reps\nyesterday,Row,80,8\n','DATES_UNREADABLE'],['Date,Exercise,Weight (lbs),Reps\n2024-01-01,Bike,,\n','NO_SETS']]){
        const r=readExport(text);assert.equal(r.reason,why);assert.ok(r.message);}
    assert.equal(readExport('Date,Exercise,Weight (lbs),Reps\n2024-01-01,=HYPERLINK(1),80,8\n').rows[0][3],'HYPERLINK(1)','never a formula in an export');
});

test('importing adds the workouts once, as history only',{timeout:120000},async()=>{
    const call=caller(await createSharedEngine({today:'2026-12-26',newId:randomUUID}));
    const r=await call('readHistoryFile',{text:HEVY});
    assert.deepEqual([r.status,r.label,r.workouts,r.sets,r.skipped,r.from,r.to],['history_file_ready','Hevy',2,5,1,'2024-12-25','2024-12-27']);
    assert.equal((await call('importHistoryFile',{text:HEVY,fingerprint:'x'})).reason,'REVIEW_AGAIN');
    assert.equal((await call('importHistoryFile',{text:HEVY,fingerprint:r.fingerprint})).status,'history_file_imported');
    const v=await call('importedWorkouts');
    assert.deepEqual(v.workouts.map(w=>[w.date,w.title,w.source,w.text]),[['2024-12-27','Pull','Imported from Hevy','1 lift · 1 set'],['2024-12-25','Push, heavy','Imported from Hevy','1 lift · 2 sets']]);
    assert.deepEqual(v.workouts[1].lifts[0].sets.map(s=>s.text),['95 lb × 10','185 lb × 8','187.5 lb × 7','135 lb × 12']);
    assert.equal(v.workouts[0].lifts[0].sets[0].text,'9 reps');
    // The same export later, with one more workout and an old one changed: only the new one is added.
    const later=HEVY.replace('185,8','190,8')+'"Legs","29 Dec 2024, 10:00","","","Squat","","",0,"normal",225,5,,,\n',n=await call('readHistoryFile',{text:later});
    assert.deepEqual([n.workouts,n.sets,n.known],[1,1,2]);
    assert.equal((await call('importHistoryFile',{text:later,fingerprint:n.fingerprint})).status,'history_file_imported');
    assert.equal((await call('readHistoryFile',{text:later})).fingerprint,null,'nothing new');
    // Records and planned weights don't see it.
    assert.deepEqual((await call('liftRecords')).lifts,[]);
});
