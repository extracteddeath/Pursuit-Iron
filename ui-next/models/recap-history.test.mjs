import test from 'node:test';
import assert from 'node:assert/strict';
import {recapWeek,readRecapHistory} from './recap-history.mjs';
const row=(workoutId,completedDate,revision=1)=>({workoutId,completedDate,revision,rows:[]});
function fixture(){
    const old=[...Array.from({length:52},(_,i)=>row('old-'+i,'2026-11-01')),row('target','2026-10-26')];
    const recent=Array.from({length:55},(_,i)=>row('new-'+i,'2026-12-15'));
    const source=[...recent,...old],calls=[];
    const read=async q=>{
        calls.push(structuredClone(q));
        const {filter={},offset=0,limit}=q;
        const filtered=source.filter(w=>(!filter.workoutId||w.workoutId===filter.workoutId)&&(!filter.from||w.completedDate>=filter.from)&&(!filter.to||w.completedDate<=filter.to));
        if(filter.workoutId&&!filtered.length)return {status:'refused',reason:'HISTORY_WORKOUT_UNAVAILABLE'};
        return {status:'training_history_ready',workspaceRevision:7,workouts:filtered.slice(offset,offset+limit),total:filtered.length,offset,limit,hasMore:offset+limit<filtered.length};
    };
    return {read,calls,source};
}
test('calendar week uses civil dates across DST and year boundary',()=>{
    assert.deepEqual(recapWeek('2026-11-01'),{from:'2026-10-26',to:'2026-11-01'});
    assert.deepEqual(recapWeek('2027-01-01'),{from:'2026-12-28',to:'2027-01-03'});
    assert.equal(recapWeek('2026-02-30'),null);
});
test('exact older workout beyond first 50; entire week across pages; read only',async()=>{
    const {read,calls,source}=fixture(),before=JSON.stringify(source);
    const r=await readRecapHistory(read,7,'target');
    assert.equal(r.status,'training_history_ready');
    assert.equal(r.selected.workoutId,'target');
    assert.equal(r.workouts.length,53);
    assert.equal(r.workouts.some(w=>w.workoutId.startsWith('new-')),false);
    assert.deepEqual(calls,[{workspaceRevision:7,limit:1,filter:{workoutId:'target'}},
        {workspaceRevision:7,offset:0,limit:50,filter:{from:'2026-10-26',to:'2026-11-01'}},
        {workspaceRevision:7,offset:50,limit:50,filter:{from:'2026-10-26',to:'2026-11-01'}}]);
    assert.equal(JSON.stringify(source),before);
});
test('latest recap, absent ID, stale revision and malformed pages refuse without substitution',async()=>{
    const {read}=fixture();
    assert.equal((await readRecapHistory(read,7)).selected.workoutId,'new-0');
    assert.equal((await readRecapHistory(read,7,'missing')).reason,'HISTORY_WORKOUT_UNAVAILABLE');
    assert.equal((await readRecapHistory(async q=>({...await read(q),workspaceRevision:8}),7,'target')).reason,'HISTORY_VIEW_STALE');
    assert.equal((await readRecapHistory(async q=>{const p=await read(q);return q.offset===50?{...p,workouts:[]}:p;},7,'target')).reason,'INVALID_RECAP_HISTORY_PAGE');
    assert.equal((await readRecapHistory(async q=>{const p=await read(q);return q.offset===50?{...p,workouts:[p.workouts[0],p.workouts[0],p.workouts[2]]}:p;},7,'target')).reason,'INVALID_RECAP_HISTORY_PAGE');
});
