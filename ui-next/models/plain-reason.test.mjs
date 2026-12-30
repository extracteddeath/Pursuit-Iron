import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {plainReason} from './plain-reason.mjs';

test('usual refusals read as advice, the rest keep their code for a report',()=>{
    assert.match(plainReason('PERSISTENCE_RESULT_UNKNOWN'),/couldn’t store it/);
    assert.match(plainReason('PROFILE_PERSISTENCE_RESULT_UNKNOWN'),/couldn’t store it/);
    assert.match(plainReason('ACTIVE_WORKOUT_LOCK'),/finish or discard/);
    assert.match(plainReason('ACTIVE_WORKOUT_GYM_SETTINGS_LOCK'),/finish or discard/);
    assert.match(plainReason('GYM_VIEW_STALE'),/changed in the meantime/);
    assert.match(plainReason('SWAP_VIEW_STALE_OR_ACTIVE'),/or a workout is open/);
    assert.match(plainReason('ENGINE_AUTHORITY_LEASE_REQUIRED'),/another tab/);
    assert.match(plainReason('EXACT_THING_REQUIRED'),/Help and about \(exact thing required\)/);
    // Words that aren't codes stay as they are: a muscle, a phase, nothing at all.
    assert.equal(plainReason('upper_back'),'upper back');
    assert.equal(plainReason('Rest'),'rest');
    assert.equal(plainReason(undefined),'');
});
test('no screen of ours turns a refusal into words by itself',()=>{
    // Volume names why workouts were left out of a comparison, not a refusal.
    // The others are being changed on another branch and follow after it.
    const later=new Set(['adapters/VolumeAnalytics.js','adapters/BackupRestore.js','adapters/Data.js','screens/prep.js','screens/program-editor-sheets.js','screens/today.js']);
    const own=[];
    for(const dir of ['adapters','screens','layouts'])for(const f of readdirSync(new URL('../'+dir+'/',import.meta.url)).filter(f=>f.endsWith('.js'))){
        const text=readFileSync(new URL('../'+dir+'/'+f,import.meta.url),'utf8');
        if(!later.has(dir+'/'+f)&&/reason[^;\n]{0,40}toLowerCase\(\)\.replace\(\/_\/g/.test(text))own.push(dir+'/'+f);
    }
    assert.deepEqual(own,[]);
});
