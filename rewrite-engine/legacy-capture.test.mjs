import test from 'node:test';
import assert from 'node:assert/strict';
import {generateNextCycleForShell,generateNextProgramForShell,EXERCISES,captureShellVolumeSnapshot} from '../modules/engine-api.js';
import {markUserPrescriptionOverride,getNextShellCell,snapshotIssuedShellRoster} from '../modules/next-engine/shell-projection.js';
import {config,ids,completedHistory} from '../verification/m265-generation-fixture.mjs';
import {captureLegacyProgram,verifyLegacyCapture,captureLegacyCycle,verifyLegacyCycleCapture} from './legacy-capture.mjs';
import {reviewLegacyMigrationScope} from './legacy-migration-scope.mjs';
import {normalizeLegacyPrescription,reviewLegacyPrescriptions} from './legacy-prescription-review.mjs';
import {reviewLegacyLoadEvidence} from './legacy-load-evidence.mjs';
import {reviewLegacyStartingLoad} from './legacy-starting-load.mjs';
import {reviewLegacyCalibration,acceptLegacyCalibration} from './legacy-calibration.mjs';

test('legacy capture preserves executable weeks, ownership, partial history and exact rollback source',async()=>{
    const built=generateNextCycleForShell({legacyExercises:EXERCISES,seed:7010,templateId:'custom',
        blocks:[{phase:'hypertrophy_accumulation',weeks:4},{phase:'strength_accumulation',weeks:3}],
        config:{...config,split:'ulppl',days:5,session:'s90',noSupersets:true},
        adaptBetweenBlocks:false,adaptTrainingSplit:false,makeId:ids('migration')});
    const program=built.blocks[0],day=program.days[0],slot=day.id+':0';
    // Use the same persisted ownership marker consumed by the real shell.
    const old=getNextShellCell(program,day,0,1);
    program.overrides[slot]=markUserPrescriptionOverride(program.overrides[slot],'sets',old.sets+1);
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
    assert.equal(cell.ownership.sets,'user');
    assert.equal(row.sets,old.sets+1);
    assert.equal(row.protected,true);
    assert.deepEqual(input,before);
    assert.deepEqual(await captureLegacyProgram(input),result);
    assert.equal((await verifyLegacyCapture(result,input)).status,'legacy_capture_verified');
    // Real incumbent-generated completed performance snapshots. A later
    // manual change to the current program cannot rewrite prior targets.
    const logged=completedHistory(program).slice(0,2);
    const legacyById=Object.fromEntries(EXERCISES.map(e=>[e.id,e]));
    for(const r of logged)r.issuedRoster=snapshotIssuedShellRoster(program,program.days.find(d=>d.id===r.dayId),r.weekIndex,legacyById);
    const id=Object.keys(logged[0].perf)[0],oldTarget=structuredClone(logged[0].perf[id].prescription);
    const later=structuredClone(program);
    later.overrides[slot]=markUserPrescriptionOverride(later.overrides[slot],'sets',old.sets);
    const historyInput={program:later,legacyExercises:EXERCISES,history:logged};
    const hc=await captureLegacyProgram(historyInput);
    assert.equal(hc.status,'legacy_capture_ready',JSON.stringify(hc));
    const asOf=Math.max(...logged.map(r=>r.date))+1;
    const evidence=await reviewLegacyLoadEvidence(hc,historyInput,{asOf});
    assert.equal(evidence.status,'legacy_load_evidence_ready',JSON.stringify(evidence));
    const observations=evidence.proposal.observations;
    assert.equal(observations.length,logged.reduce((n,r)=>n+Object.keys(r.perf).length,0));
    const observation=observations.find(x=>x.recordId===logged[0].id&&x.legacyExerciseId===id);
    assert.deepEqual(observation.originalPrescription,oldTarget);
    assert.equal(observation.sets.length,oldTarget.sets);
    assert.equal(observation.issuedStatus,'matched');
    assert.equal(observation.issuedSlot.slotId,slot);
    assert.deepEqual(observation.issuedSlot.prescription,oldTarget);
    assert.ok(observations.every(x=>x.issuedStatus==='matched'));
    const issuedChanged=structuredClone(historyInput);
    issuedChanged.history[0].issuedRoster.slots[0].prescription.sets=oldTarget.sets+1;
    const ic=await captureLegacyProgram(issuedChanged);
    const ie=await reviewLegacyLoadEvidence(ic,issuedChanged,{asOf});
    const ir=ie.proposal.observations.find(x=>x.recordId===logged[0].id&&x.legacyExerciseId===id);
    assert.equal(ir.issuedStatus,'prescription_mismatch');
    assert.equal(ir.issuedSlot,null);
    assert.ok(ir.blockers.includes('ISSUED_ROSTER_EQUIVALENCE_REQUIRED'));
    const absent=structuredClone(historyInput);delete absent.history[0].issuedRoster;
    const ac=await captureLegacyProgram(absent);
    const ae=await reviewLegacyLoadEvidence(ac,absent,{asOf});
    assert.equal(ae.proposal.observations.find(x=>x.recordId===logged[0].id&&x.legacyExerciseId===id).issuedStatus,'missing');
    const duplicate=structuredClone(historyInput);
    duplicate.history[0].issuedRoster.slots.push(structuredClone(duplicate.history[0].issuedRoster.slots[0]));
    const dc=await captureLegacyProgram(duplicate);
    const de=await reviewLegacyLoadEvidence(dc,duplicate,{asOf});
    assert.equal(de.proposal.observations.find(x=>x.recordId===logged[0].id&&x.legacyExerciseId===id).issuedStatus,'ambiguous');
    assert.ok(observations.every(x=>!x.mayAuthorizeLoad));
    assert.deepEqual(await reviewLegacyLoadEvidence(hc,historyInput,{asOf}),evidence);
    const changedHistory=structuredClone(historyInput);
    changedHistory.history[0].perf[id].sets[0].rirReported=false;
    const cc=await captureLegacyProgram(changedHistory);
    const changedEvidence=await reviewLegacyLoadEvidence(cc,changedHistory,{asOf});
    const changedRow=changedEvidence.proposal.observations.find(x=>x.recordId===logged[0].id&&x.legacyExerciseId===id);
    assert.equal(changedRow.sets[0].rir,null);
    assert.ok(changedRow.blockers.includes('REPORTED_EFFORT_REQUIRED'));
    assert.equal((await reviewLegacyLoadEvidence(hc,changedHistory,{asOf})).reason,'LEGACY_CAPTURE_NOT_CURRENT');
    const missingSnapshot=structuredClone(historyInput);delete missingSnapshot.history[0].perf[id].prescription;
    const mc=await captureLegacyProgram(missingSnapshot);
    const me=await reviewLegacyLoadEvidence(mc,missingSnapshot,{asOf});
    assert.ok(me.proposal.unresolved.some(x=>x.recordId===logged[0].id&&x.legacyExerciseId===id&&x.reason==='HISTORICAL_PRESCRIPTION_SNAPSHOT_REQUIRED'));
    assert.equal(me.proposal.observations.length,observations.length-1);
    // Preserve explicit positions through warmup/subset removal and A/B
    // machine switches; missing historical metadata cannot borrow defaults.
    const scoped=structuredClone(historyInput),record=scoped.history[0],perf=record.perf[id];
    record.gymId='gym-original';perf.machineInstanceId='A';perf.loadingMode='machine_stack';perf.attachmentId='none';
    perf.sets=perf.sets.map((s,i)=>({...s,workingSetIndex:i,machineInstanceId:i===1?'B':'A'}));
    perf.sets.unshift({warm:true,done:true,w:20,r:10});
    perf.sets.push({sub:true,done:true,w:20,r:10});
    const sc=await captureLegacyProgram(scoped);
    const se=await reviewLegacyLoadEvidence(sc,scoped,{asOf});
    const sr=se.proposal.observations.find(x=>x.recordId===record.id&&x.legacyExerciseId===id);
    assert.equal(sr.sets.length,oldTarget.sets);
    assert.deepEqual(sr.sets.map(s=>s.position),Array.from({length:oldTarget.sets},(_,i)=>i+1));
    assert.equal(sr.sets[0].equipment.machineInstanceId,'A');
    assert.equal(sr.sets[1].equipment.machineInstanceId,'B');
    assert.equal(sr.equipmentScope,null);
    assert.ok(sr.blockers.includes('MIXED_HISTORICAL_EQUIPMENT_SCOPE'));
    assert.ok(!sr.blockers.includes('COMPLETE_POSITIONAL_HISTORY_REQUIRED'));
    assert.equal(sr.mayAuthorizeLoad,false);
    const sparse=structuredClone(scoped);sparse.history[0].perf[id].sets[2].done=false;
    const sp=await captureLegacyProgram(sparse);
    const spe=await reviewLegacyLoadEvidence(sp,sparse,{asOf});
    const spr=spe.proposal.observations.find(x=>x.recordId===record.id&&x.legacyExerciseId===id);
    assert.ok(!spr.sets.some(s=>s.position===2));
    assert.ok(spr.blockers.includes('COMPLETE_POSITIONAL_HISTORY_REQUIRED'));
    const conflict=structuredClone(scoped);conflict.history[0].perf[id].sets[1].gymId='different-gym';
    const cf=await captureLegacyProgram(conflict);
    const ce=await reviewLegacyLoadEvidence(cf,conflict,{asOf});
    const cr=ce.proposal.observations.find(x=>x.recordId===record.id&&x.legacyExerciseId===id);
    assert.equal(cr.sets[0].equipment.gymId,null);
    assert.ok(cr.blockers.includes('HISTORICAL_EQUIPMENT_IDENTITY_REQUIRED'));
    // A positive reference uses the same original issued slot, complete
    // positional history, explicit equipment and physically available loads.
    const sameMachine=structuredClone(scoped);
    const referencePerf=sameMachine.history[0].perf[id];
    referencePerf.sets.forEach(s=>{if(!s.warm&&!s.sub)s.machineInstanceId='A';});
    const smc=await captureLegacyProgram(sameMachine);
    const req={asOf,currentWeekIndex:1,absoluteWeek:2,dayId:day.id,slotId:slot,
        equipment:{gymId:'gym-original',machineInstanceId:'A',attachmentId:'none',loadingMode:'machine_stack'},
        inventory:{kind:'exact',unit:'lb',loads:[...new Set(referencePerf.sets.filter(s=>!s.warm&&!s.sub).map(s=>s.w))]}};
    const start=await reviewLegacyStartingLoad(smc,sameMachine,req);
    assert.equal(start.status,'legacy_starting_load_review',JSON.stringify(start));
    assert.equal(start.proposal.referenceOnly,true);
    assert.equal(start.proposal.mayAuthorizeLoad,false);
    assert.deepEqual(start.proposal.observedSets.map(s=>s.load),referencePerf.sets.filter(s=>!s.warm&&!s.sub).map(s=>s.w));
    // Use a scalar effort explicitly inside the saved destination band.
    const selectedRir=Number(String(start.proposal.destinationPrescription.rir).match(/\d+/)[0]);
    const calibrationRequest={...req,rir:selectedRir};
    const cal=await reviewLegacyCalibration(smc,sameMachine,calibrationRequest);
    assert.equal(cal.status,'legacy_calibration_review',JSON.stringify(cal));
    const approval={accepted:true,fingerprint:cal.approvalFingerprint};
    const binding=await acceptLegacyCalibration(smc,sameMachine,calibrationRequest,cal,approval);
    assert.equal(binding.status,'legacy_calibration_binding_ready',JSON.stringify(binding));
    assert.equal(binding.binding.calibrationLoad,referencePerf.sets.find(s=>!s.warm&&!s.sub).w);
    assert.equal(binding.mayAutoApply,false);
    assert.equal((await acceptLegacyCalibration(smc,sameMachine,calibrationRequest,cal,{...approval,accepted:false})).reason,'LEGACY_CALIBRATION_APPROVAL_REQUIRED');
    const stale=structuredClone(sameMachine);stale.history[0].perf[id].sets[1].w+=5;
    assert.equal((await acceptLegacyCalibration(smc,stale,calibrationRequest,cal,approval)).reason,'LEGACY_CALIBRATION_REVIEW_STALE');

    assert.equal((await reviewLegacyStartingLoad(smc,sameMachine,{...req,equipment:{...req.equipment,machineInstanceId:'B'}})).reason,'LEGACY_EQUIPMENT_SCOPE_MISMATCH');
    assert.equal((await reviewLegacyStartingLoad(smc,sameMachine,{...req,inventory:{...req.inventory,unit:'kg'}})).reason,'LEGACY_LOAD_UNIT_REVIEW_REQUIRED');
    assert.equal((await reviewLegacyStartingLoad(smc,sameMachine,{...req,inventory:{kind:'exact',unit:'lb',loads:[5]}})).reason,'LEGACY_LOAD_NOT_IN_CURRENT_INVENTORY');
    assert.equal((await reviewLegacyStartingLoad(sc,scoped,req)).reason,'LEGACY_REFERENCE_NOT_COMPARABLE');
    const newer=structuredClone(sameMachine);
    newer.history.push({...structuredClone(newer.history[0]),id:'newer-incomplete',date:asOf,perf:{}});
    const nc=await captureLegacyProgram(newer);
    assert.equal((await reviewLegacyStartingLoad(nc,newer,req)).reason,'LATEST_LEGACY_SLOT_EVIDENCE_REQUIRED');
    assert.equal((await reviewLegacyStartingLoad(smc,sameMachine,{...req,absoluteWeek:1})).reason,'ELIGIBLE_FUTURE_SLOT_REQUIRED');

    console.log('LEGACY_LOAD_EVIDENCE',JSON.stringify({records:logged.length,observations:observations.length,
        sets:observations.reduce((n,x)=>n+x.sets.length,0),unresolved:evidence.proposal.unresolved.length}));

    const scope=await reviewLegacyMigrationScope(result,input,{currentWeekIndex:1});
    assert.equal(scope.status,'legacy_migration_scope_review',JSON.stringify(scope));
    assert.equal(scope.proposal.protectedThrough,2);
    assert.deepEqual(scope.proposal.eligible.map(w=>w.weekIndex),[3,4]);
    assert.ok(scope.proposal.eligible.every(w=>w.protectedSlots.some(s=>s.slotId===slot&&s.resolvedCell.sets===old.sets+1)));
    assert.deepEqual(await reviewLegacyMigrationScope(result,input,{currentWeekIndex:1}),scope);
    const normalized=await reviewLegacyPrescriptions(result,input,{currentWeekIndex:1});
    assert.equal(normalized.status,'legacy_prescription_review_ready',JSON.stringify(normalized));
    assert.deepEqual(normalized.proposal.weeks.map(w=>w.weekIndex),[3,4]);
    for(const w of normalized.proposal.weeks){
        const source=p.weeks[w.weekIndex-1];
        assert.equal(w.workingSets,source.workingSets);
        for(const s of w.sessions)for(const e of s.rows){
            const prior=source.sessions.find(x=>x.dayId===s.dayId).exercises.find(x=>x.slotId===e.slotId);
            assert.deepEqual(e.reps,prior.projectedPrescription.prescription.reps);
            assert.deepEqual(e.rirRange,prior.projectedPrescription.prescription.rir);
            assert.deepEqual(e.ownership,prior.resolvedCell.ownership);
            assert.equal(e.sets,prior.sets);
        }
    }
    assert.equal(normalized.mayApply,false);
    assert.deepEqual(await reviewLegacyPrescriptions(result,input,{currentWeekIndex:1}),normalized);
    console.log('LEGACY_NORMALIZATION',JSON.stringify({weeks:normalized.proposal.weeks.length,blocked:normalized.proposal.blocked.length,
        reasons:[...new Set(normalized.proposal.blocked.flatMap(x=>x.blockers))]}));


    const tampered=structuredClone(result);tampered.packet.weeks[0].workingSets++;
    assert.equal((await verifyLegacyCapture(tampered,input)).reason,'LEGACY_CAPTURE_TAMPERED');
    const changed=structuredClone(input);changed.history[0].perf={edited:true};
    assert.equal((await verifyLegacyCapture(result,changed)).reason,'LEGACY_CAPTURE_STALE');
    const invalid=structuredClone(input);invalid.issuedSessions[0].weekIndex=99;
    assert.equal((await captureLegacyProgram(invalid)).reason,'UNMAPPED_LEGACY_ACTIVITY');
});

test('legacy standalone capture includes separately scheduled deload and activity in that week',async()=>{
    const built=generateNextProgramForShell({legacyExercises:EXERCISES,seed:7010,
        config:{...config,goal:'hypertrophy',weeks:4,deload:true},makeId:ids('deload-migration')});
    const program=built.program??built;
    const input={program,legacyExercises:EXERCISES,history:[{
        id:'deload-log',programId:program.id,dayId:program.days[0].id,weekIndex:5,perf:{}}]};
    const result=await captureLegacyProgram(input);
    assert.equal(result.status,'legacy_capture_ready',JSON.stringify(result));
    assert.equal(result.packet.weeks.length,5);
    const last=result.packet.weeks.at(-1),actual=captureShellVolumeSnapshot(program,5,EXERCISES);
    assert.equal(last.phase,'recovery');assert.equal(last.locked,true);
    assert.equal(last.workingSets,actual.sessions.flatMap(s=>s.exercises).reduce((n,e)=>n+e.sets,0));
    assert.deepEqual(last.muscleLedger,actual.muscleLedger);
    const endless=structuredClone(program);endless.config.endless=true;
    assert.equal((await captureLegacyProgram({...input,program:endless})).reason,'LEGACY_ENDLESS_CAPTURE_REQUIRES_MIGRATION');
});
test('complete custom legacy cycle capture preserves block order, phase boundaries, activity and source bytes',async()=>{
    const built=generateNextCycleForShell({legacyExercises:EXERCISES,seed:7010,templateId:'custom',
        blocks:[{phase:'hypertrophy_accumulation',weeks:4},{phase:'strength_accumulation',weeks:3},{phase:'peak',weeks:2}],
        config:{...config,split:'ulppl',days:5,session:'s90',noSupersets:true},
        adaptBetweenBlocks:false,adaptTrainingSplit:false,makeId:ids('cycle-migration')});
    const [a,b,c]=built.blocks;
    const input={cycle:built.cycle,programs:[c,a,b],legacyExercises:EXERCISES,
        history:[{id:'h',programId:a.id,dayId:a.days[0].id,weekIndex:2,perf:{}}],
        issuedSessions:[{id:'i',programId:b.id,dayId:b.days[0].id,weekIndex:1}]};
    const before=structuredClone(input),r=await captureLegacyCycle(input);
    assert.equal(r.status,'legacy_cycle_capture_ready',JSON.stringify(r.detail));
    assert.deepEqual(r.packet.source,before);
    assert.deepEqual(r.packet.blocks.map(x=>x.blockId),[a.id,b.id,c.id]);
    assert.deepEqual(r.packet.weeks.map(x=>x.absoluteWeek),[1,2,3,4,5,6,7,8,9]);
    assert.deepEqual(r.packet.weeks.filter(x=>x.locked).map(x=>x.absoluteWeek),[2,5]);
    for(const w of r.packet.weeks){
        const p=input.programs.find(p=>p.id===w.blockId),snap=captureShellVolumeSnapshot(p,w.weekIndex,EXERCISES);
        assert.equal(w.workingSets,snap.sessions.flatMap(s=>s.exercises).reduce((n,e)=>n+e.sets,0));
        assert.equal(w.phase,p.nextEngine.program.phase);
        assert.deepEqual(w.muscleLedger,snap.muscleLedger);
    }
    assert.equal((await verifyLegacyCycleCapture(r,input)).status,'legacy_capture_verified');
    const scope=await reviewLegacyMigrationScope(r,input,{currentWeekIndex:1});
    assert.equal(scope.status,'legacy_migration_scope_review',JSON.stringify(scope));
    assert.equal(scope.proposal.protectedThrough,5);
    assert.deepEqual(scope.proposal.immutable.map(w=>w.absoluteWeek),[1,2,3,4,5]);
    assert.deepEqual(scope.proposal.eligible.map(w=>w.absoluteWeek),[6,7,8,9]);
    assert.equal(scope.mayApply,false);
    assert.equal((await reviewLegacyMigrationScope(r,input,{currentWeekIndex:1,scopeAbsoluteWeeks:[4,5,6,7,8,9]})).reason,
        'MIGRATION_REQUIRES_COMPLETE_FUTURE_SUFFIX');
    assert.equal((await reviewLegacyMigrationScope(r,input,{currentWeekIndex:1,scopeAbsoluteWeeks:[7,8,9]})).reason,
        'MIGRATION_REQUIRES_COMPLETE_FUTURE_SUFFIX');
    assert.equal((await reviewLegacyMigrationScope(r,input,{})).reason,'REVIEWED_CURRENT_WEEK_REQUIRED');
    const advanced=structuredClone(input);advanced.cycle.activeBlock=2;
    const advancedCapture=await captureLegacyCycle(advanced);
    const advancedScope=await reviewLegacyMigrationScope(advancedCapture,advanced,{currentWeekIndex:1});
    assert.equal(advancedScope.proposal.protectedThrough,8);
    assert.deepEqual(advancedScope.proposal.eligible.map(w=>w.absoluteWeek),[9]);
    assert.equal((await reviewLegacyMigrationScope(advancedCapture,advanced,{currentWeekIndex:2})).status,'legacy_migration_no_future_scope');
    assert.equal((await reviewLegacyMigrationScope(r,advanced,{currentWeekIndex:1})).reason,'LEGACY_CAPTURE_NOT_CURRENT');

    assert.deepEqual(input,before);
    const missing={...input,programs:[a,b]};
    assert.equal((await captureLegacyCycle(missing)).reason,'LEGACY_CYCLE_BLOCK_MISMATCH');
    const changed=structuredClone(input);changed.cycle.activeBlock=1;
    assert.equal((await verifyLegacyCycleCapture(r,changed)).reason,'LEGACY_CAPTURE_STALE');
    const orphan=structuredClone(input);orphan.programs.push({...a,id:'orphan'});
    assert.equal((await captureLegacyCycle(orphan)).reason,'UNLISTED_LEGACY_CYCLE_BLOCK');
});

test('legacy prescription normalization preserves scalar and range targets and refuses invented equivalence',()=>{
    const program={config:{},nextEngine:{displayLoadingModes:{curl:'dumbbell_per_hand'}}};
    const row={slotId:'d:0',legacyExerciseId:'curl-old',exerciseId:'curl',sets:3,protected:true,
        resolvedCell:{sets:3,reps:'8–12',rir:'2',rest:90,role:'hypertrophy_isolation',progressionStyle:'double',ownership:{sets:'user'}},
        projectedPrescription:{shellKey:'d:0',shellId:'curl-old',exerciseId:'curl',sets:3,
            role:'hypertrophy_isolation',prescription:{reps:[8,12],rir:[2,2],restSeconds:90}}};
    const before=structuredClone(row),ready=normalizeLegacyPrescription(row,program);
    assert.equal(ready.status,'legacy_prescription_normalized');
    assert.equal(ready.ordinaryFieldsReady,true);
    assert.equal(ready.mayIssue,false);
    assert.equal(ready.row.displayLoadingMode,'dumbbell_per_hand');
    assert.deepEqual(ready.row.ownership,{sets:'user'});
    const complex=structuredClone(row);
    complex.resolvedCell.rir='1–3';complex.projectedPrescription.prescription.rir=[1,3];
    complex.resolvedCell.progressionStyle='e1rm';complex.resolvedCell.tech='myoreps';
    complex.projectedPrescription.supersetGroup='g';
    const n=normalizeLegacyPrescription(complex,program);
    assert.deepEqual(n.row.rirRange,[1,3]);
    assert.deepEqual(n.row.blockers,['RIR_RANGE_REVIEW_REQUIRED','ADVANCED_TECHNIQUE_REVIEW_REQUIRED',
        'PAIR_CONTEXT_REVIEW_REQUIRED','PROGRESSION_CONTEXT_REVIEW_REQUIRED']);
    assert.equal(n.ordinaryFieldsReady,false);
    complex.resolvedCell.reps='12 or more';
    assert.equal(normalizeLegacyPrescription(complex,program).reason,'LEGACY_RANGE_UNRESOLVED');
    assert.deepEqual(row,before);
});
