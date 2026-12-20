import test from 'node:test';
import assert from 'node:assert/strict';
import {deflateRawSync} from 'node:zlib';
import {createBrowserTrainingController} from './browser-training-controller.mjs';
import {createTrainingScreenSession} from './browser-training-screen.mjs';
import {fingerprint} from './plan-operations.mjs';
const source={n:'Private synthetic bench and squat',w:4,c:['strength','intermediate','s60',0],d:[
    ['Bench',[['bb-bench',4,'5-8','2',180]],0],['Squat',[['back-squat',3,'5-8','',null]],0]]};
function encode(data){
    const body='z'+deflateRawSync(Buffer.from(JSON.stringify(data))).toString('base64url');
    let h=0x811c9dc5;for(const c of body){h^=c.charCodeAt(0);h=Math.imul(h,0x01000193)>>>0;}
    return 'PI2-'+body+'-'+(h%1679616).toString(36).padStart(4,'0');
}
const resolutions=[
    {dayIndex:0,slotIndex:0,exerciseId:'barbell_bench',role:'primary_strength',method:'double',loadingMode:'external_load',activeSeconds:35,setupSeconds:60},
    {dayIndex:1,slotIndex:0,exerciseId:'back_squat',role:'primary_strength',method:'double',loadingMode:'external_load',activeSeconds:35,setupSeconds:60,rir:3,restSeconds:180}];
test('actual PI2 screen review, revocation, import, and exact read-only calendar export',{timeout:30000},async()=>{
    let w={revision:0,plans:[],history:[],coachingReceipts:[],finishedWorkouts:[],activeWorkout:null},writes=0,serial=0,date='2026-12-14';
    const store={read:async()=>structuredClone(w),compareAndSwap:async(q,next)=>{
        if(q.revision!==w.revision||q.fingerprint!==await fingerprint(w))return false;
        w=structuredClone(next);writes++;return true;
    }};
    const controller=createBrowserTrainingController(store);
    let block=false,started,release;
    const start=new Promise(r=>started=r),gate=new Promise(r=>release=r);
    const wrapped={...controller,reviewPlan:async q=>{
        const r=await controller.reviewPlan(q);
        if(block){started();await gate;}return r;
    }};
    const session=createTrainingScreenSession(wrapped,{today:()=>date,newId:()=> 'pi2-calendar-'+(++serial),
        clock:()=>({timebaseId:'test',wallMs:Date.parse('2026-12-14T12:00Z'),elapsedMs:0})});
    const code=encode(source),initial=await session.read();
    assert.equal(initial.status,'training_screen_selection_required');
    const inspect=await session.inspectLegacyProgramShare({workspaceRevision:0,code});
    assert.equal(inspect.status,'legacy_share_decoded',JSON.stringify(inspect));
    assert.equal(inspect.days[1].slots[0].rir,null);
    assert.equal(inspect.days[1].slots[0].restSeconds,null);
    const request={workspaceRevision:0,code,repeatWeeks:2,equipment:['barbell','bench','rack'],allowBodyweight:false,
        allowSupersets:false,includeWarmups:false,maximumSessionSeconds:3600,legacyMapping:{
            sourceFingerprint:inspect.sourceFingerprint,phase:'strength_accumulation',resolutions}};
    assert.equal((await session.reviewProgramShare({...request,legacyMapping:null})).reason,'LEGACY_SHARE_MAPPING_REVIEW_REQUIRED');
    assert.equal((await session.reviewProgramShare({...request,legacyMapping:{...request.legacyMapping,sourceFingerprint:'wrong'}})).reason,'LEGACY_SHARE_SOURCE_MISMATCH');
    const incomplete=await session.reviewProgramShare({...request,legacyMapping:{...request.legacyMapping,resolutions:[resolutions[0]]}});
    assert.notEqual(incomplete.status,'operation_review');
    const before=await fingerprint(w);
    block=true;
    const revoked=session.reviewProgramShare(request);
    // A premature refusal must fail with its real reason, not hang waiting
    // for the controller gate. The gate still guarantees in-flight revocation.
    const entered=await Promise.race([start.then(()=>({entered:true})),revoked.then(result=>({entered:false,result}))]);
    assert.equal(entered.entered,true,JSON.stringify(entered.result));
    session.invalidatePlanSettingsReview();release();
    assert.equal((await revoked).reason,'SHARE_REVIEW_REVOKED');
    assert.equal((await session.acceptPlanSettings({accepted:true,fingerprint:'forged'})).reason,'EXACT_PLAN_SETTINGS_APPROVAL_REQUIRED');
    assert.equal(await fingerprint(w),before);assert.equal(writes,0);
    block=false;
    const review=await session.reviewProgramShare(request);
    assert.equal(review.status,'operation_review',JSON.stringify(review));
    assert.equal(review.proposal.plan.weeks[0].sessions[0].exercises[0].sets,4);
    assert.equal(review.proposal.plan.weeks[0].sessions[1].exercises[0].prescription.rir,3);
    assert.equal((await session.acceptPlanSettings({accepted:false,fingerprint:review.approvalFingerprint})).reason,'EXACT_PLAN_SETTINGS_APPROVAL_REQUIRED');
    const saved=await session.acceptPlanSettings({accepted:true,fingerprint:review.approvalFingerprint});
    assert.equal(saved.status,'transaction_committed',JSON.stringify({reason:saved.reason,detail:saved.detail}));
    assert.equal(writes,1);assert.equal(w.finishedWorkouts.length,0);assert.equal(w.coachingReceipts.length,0);
    const screen=await session.read(),plan=screen.view.plan;
    const opts={workspaceRevision:screen.workspaceRevision,planId:plan.id,horizon:14};
    assert.equal((await session.prepareTrainingCalendarExport(opts)).reason,'STRICT_CALENDAR_EXPORT_REQUIRED');
    const strict=await session.reviewPlanSettings({workspaceRevision:screen.workspaceRevision,kind:'calendar',calendar:{
        action:'set_mode',mode:'strict',anchorDate:date,patterns:plan.weeks[0].sessions.map((s,i)=>({dayId:s.dayId,offset:i*3}))}});
    assert.equal(strict.status,'operation_review',JSON.stringify(strict));
    const committed=await session.acceptPlanSettings({accepted:true,fingerprint:strict.approvalFingerprint});
    assert.equal(committed.status,'transaction_committed',JSON.stringify({reason:committed.reason,detail:committed.detail}));
    const current=await session.read(),q={...opts,workspaceRevision:current.workspaceRevision};
    const exact=await fingerprint(w),count=writes;
    assert.equal((await session.prepareTrainingCalendarExport(opts)).reason,'CALENDAR_EXPORT_VIEW_STALE_OR_ACTIVE');
    assert.equal((await session.prepareTrainingCalendarExport({...q,planId:'wrong'})).reason,'CALENDAR_EXPORT_VIEW_STALE_OR_ACTIVE');
    const all=await session.prepareTrainingCalendarExport(q);
    assert.equal(all.status,'calendar_file_ready',JSON.stringify(all));
    assert.deepEqual(all.dates,['2026-12-14','2026-12-17','2026-12-21','2026-12-24']);
    assert.equal(all.workspaceRevision,current.workspaceRevision);
    assert.equal(all.planId,plan.id);
    const timed=await session.prepareTrainingCalendarExport({...q,mode:'timed',time:'18:30',durationMinutes:90,alarmMinutes:15});
    assert.equal(timed.status,'calendar_file_ready',JSON.stringify(timed));
    assert.match(timed.bytes,/DTSTART:20261214T183000/);
    assert.match(timed.bytes,/DURATION:PT90M/);assert.match(timed.bytes,/TRIGGER:-PT15M/);
    assert.ok(!timed.bytes.includes(source.n));assert.ok(!timed.bytes.includes('Bench'));
    assert.equal((await session.prepareTrainingCalendarExport({...q,mode:'timed',time:'18:30',durationMinutes:90})).reason,'INVALID_CALENDAR_EXPORT_TIME');
    assert.equal(await fingerprint(w),exact);assert.equal(writes,count);
    const reopened=createTrainingScreenSession(controller,{today:()=>date,newId:()=> 'cold-'+(++serial),
        clock:()=>({timebaseId:'cold',wallMs:Date.parse('2026-12-14T12:00Z'),elapsedMs:0})});
    assert.deepEqual(await reopened.prepareTrainingCalendarExport(q),all);
    console.log('M3E_PI2_CALENDAR_SCREEN_CONTRACT',JSON.stringify({actualImport:true,explicitMapping:true,revocation:true,exactDates:all.dates,privateTitles:true,readOnly:true,coldExact:true}));
});
