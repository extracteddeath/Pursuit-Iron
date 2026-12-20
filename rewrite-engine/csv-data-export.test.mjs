import test from 'node:test';
import assert from 'node:assert/strict';
import {fingerprint} from './plan-operations.mjs';
import {createBrowserTrainingController} from './browser-training-controller.mjs';
import {createTrainingScreenSession} from './browser-training-screen.mjs';
import {createHighVolumeOrdinaryPlan,completeHighVolumeOrdinaryWorkout} from './high-volume-ordinary-fixture.mjs';
import {applyProfileEvent} from './training-profile.mjs';
import {reviewCsvHistoryImport,commitCsvHistoryImport} from './csv-history-import.mjs';
import {exportVerifiedHistoryCsv} from './csv-data-export.mjs';
test('separate actual workout, reference and observed body CSV are revision-bound read-only exports',async()=>{
    let w=await createHighVolumeOrdinaryPlan({revision:0,plans:[]},async()=>{});
    w=await completeHighVolumeOrdinaryWorkout(w,0,async()=>{});
    const at=Date.parse('2026-12-10T12:00Z');
    for(const event of [
        {id:'weight',type:'weigh_in',at,previousEventId:null,value:{measurementId:'weight',observedAt:at,mass:{value:82.5,unit:'kg'}}},
        {id:'waist',type:'body_measurement',at:at+1,previousEventId:null,value:{measurementId:'waist',observedAt:at,site:'waist',measurement:{value:32,unit:'in'}}}]){
        const r=await applyProfileEvent(w,{expectedWorkspaceRevision:w.revision,event});
        assert.equal(r.status,'profile_event_ready',JSON.stringify(r));w=r.workspace;
    }
    const store={read:async()=>structuredClone(w),compareAndSwap:async(expected,next)=>{
        if(expected.revision!==w.revision||expected.fingerprint!==await fingerprint(w))return false;
        w=structuredClone(next);return true;}};
    const reference='date,workout,program,exercise,set,kind,status,load,unit,reps,rir,rpe_source\r\n2026-12-10,old-reference,"Program, A","Curl ""A""",1,working,performed,20,kg,8,,\r\n';
    const request={workspaceRevision:w.revision,csv:reference};
    const review=await reviewCsvHistoryImport(w,request);
    assert.equal(review.status,'csv_history_import_review');
    assert.equal((await commitCsvHistoryImport(store,{request,review,approval:{accepted:true,fingerprint:review.approvalFingerprint}})).status,'csv_history_import_committed');
    const session=createTrainingScreenSession(createBrowserTrainingController(store),{
        today:()=> '2026-12-15',clock:()=>({timebaseId:'csv-export',wallMs:Date.parse('2026-12-15T15:00Z'),elapsedMs:0}),newId:()=> 'csv-export-id'});
    await session.read();
    const before=await fingerprint(w),q={workspaceRevision:w.revision};
    const native=await session.readCsvExport({...q,scope:'verified_workout_history'});
    assert.equal(native.status,'csv_export_ready',JSON.stringify(native).slice(0,300));
    assert.equal(native.rowCount,w.finishedWorkouts[0].rows.length);
    assert.equal(native.mayWrite,false);assert.equal(native.restorableBackup,false);
    assert.equal(native.contentFingerprint,await fingerprint(native.csv));
    assert.ok(!native.csv.includes('old-reference'));
    const fresh={revision:0,plans:[]};
    assert.equal((await reviewCsvHistoryImport(fresh,{workspaceRevision:0,csv:native.csv})).status,'csv_history_import_review');
    const ref=await session.readCsvExport({...q,scope:'reference_history'});
    assert.equal(ref.status,'csv_export_ready',JSON.stringify(ref));assert.equal(ref.csv,reference);
    const body=await session.readCsvExport({...q,scope:'body_observations'});
    assert.equal(body.status,'csv_export_ready',JSON.stringify(body));assert.equal(body.rowCount,2);
    assert.match(body.csv,/bodyweight,bodyweight,82.5,kg/);assert.match(body.csv,/measurement,waist,32,in/);
    assert.ok(!body.csv.includes('old-reference'));assert.ok(!body.csv.includes('measurementId'));
    assert.notEqual((await session.readCsvExport({...q,workspaceRevision:q.workspaceRevision-1,scope:'body_observations'})).status,'csv_export_ready');
    assert.equal(await fingerprint(w),before);
    const unsafe=await exportVerifiedHistoryCsv({workspaceRevision:0,workouts:[{
        workoutId:'synthetic',completedDate:'2026-12-15',planName:'=1+1',rows:[{identity:{exerciseId:'curl',slotId:'s'},kind:'working',
            status:'performed',actual:{load:20,unit:'kg',reps:8}}]}]});
    assert.equal(unsafe.reason,'CSV_EXPORT_UNSAFE_CELL');
    console.log('M3E_SEPARATE_CSV_EXPORTS',JSON.stringify({actualScreen:true,nativeRows:native.rowCount,referenceRows:ref.rowCount,
        bodyRows:body.rowCount,nativeRoundTripReview:true,originalUnits:true,unsafeCellRefused:true,staleRefused:true,sourceUnchanged:true}));
});
