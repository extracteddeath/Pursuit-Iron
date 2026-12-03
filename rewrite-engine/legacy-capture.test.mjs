import test from 'node:test';
import assert from 'node:assert/strict';
import {generateNextCycleForShell,EXERCISES,captureShellVolumeSnapshot} from '../modules/engine-api.js';
import {markUserPrescriptionOverride,getNextShellCell} from '../modules/next-engine/shell-projection.js';
import {config,ids} from '../verification/m265-generation-fixture.mjs';
import {captureLegacyProgram,verifyLegacyCapture} from './legacy-capture.mjs';

test('legacy capture preserves executable weeks, ownership, partial history and exact rollback source',async()=>{
    const built=generateNextCycleForShell({legacyExercises:EXERCISES,seed:7010,templateId:'custom',
        blocks:[{phase:'hypertrophy_accumulation',weeks:4},{phase:'strength_accumulation',weeks:3}],
        config:{...config,split:'ulppl',days:5,session:'s90',noSupersets:true},
        adaptBetweenBlocks:false,adaptTrainingSplit:false,makeId:ids('migration')});
    const program=built.blocks[0],day=program.days[0],slot=day.id+':0';
    // Use the same persisted ownership marker consumed by the real shell.
    const old=getNextShellCell(program,day,0,1);
    program.overrides[slot]={...program.overrides[slot],sets:old.sets+1,
        prescriptionOwners:{...program.overrides[slot]?.prescriptionOwners,sets:'user'}};
    // Existing ownership schemas differ by version; this test verifies the
    // actual resolved cell, not an assumption about raw override fields.
    const history=[{id:'prior',programId:program.id,dayId:day.id,weekIndex:1,perf:{}}],
        issuedSessions=[{id:'issued',programId:program.id,dayId:day.id,weekIndex:2,receipt:{opaque:true}}];
    const input={program,legacyExercises:EXERCISES,history,issuedSessions},before=structuredClone(input);
    const result=await captureLegacyProgram(input);
    assert.equal(result.status,'legacy_capture_ready',JSON.stringify(result.detail));
    const p=result.packet;
    assert.deepEqual(p.source,before);
    assert.equal(p.mayApply,false);
    assert.deepEqual(p.weeks.map(w=>w.locked),[true,true,false,false]);
    for(const w of p.weeks){
        const snap=captureShellVolumeSnapshot(program,w.weekIndex,EXERCISES);
        assert.equal(w.workingSets,snap.sessions.flatMap(s=>s.exercises).reduce((n,e)=>n+e.sets,0));
        assert.deepEqual(w.muscleLedger,snap.muscleLedger);
        assert.deepEqual(w.sessions.flatMap(s=>s.exercises.map(e=>e.projectedPrescription)),snap.sessions.flatMap(s=>s.exercises));
    }
    const row=p.weeks[0].sessions[0].exercises[0],cell=getNextShellCell(program,day,0,1);
    assert.deepEqual(row.resolvedCell,cell);
    assert.equal(row.protected,Object.values(cell.ownership).includes('user'));
    assert.deepEqual(input,before);
    assert.deepEqual(await captureLegacyProgram(input),result);
    assert.equal((await verifyLegacyCapture(result,input)).status,'legacy_capture_verified');
    const tampered=structuredClone(result);tampered.packet.weeks[0].workingSets++;
    assert.equal((await verifyLegacyCapture(tampered,input)).reason,'LEGACY_CAPTURE_TAMPERED');
    const changed=structuredClone(input);changed.history[0].perf={edited:true};
    assert.equal((await verifyLegacyCapture(result,changed)).reason,'LEGACY_CAPTURE_STALE');
    const invalid=structuredClone(input);invalid.issuedSessions[0].weekIndex=99;
    assert.equal((await captureLegacyProgram(invalid)).reason,'UNMAPPED_LEGACY_ACTIVITY');
});
