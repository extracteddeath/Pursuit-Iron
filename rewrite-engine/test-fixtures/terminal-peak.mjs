// Development-only terminal peak acceptance fixture, no production imports.
import assert from 'node:assert/strict';
import {EXERCISES} from '../../modules/next-engine/exercise-db.js';
import {reviewPlanOperation,applyPlanOperation,fingerprint} from '../plan-operations.mjs';
import {startScheduledWorkout,applyScheduledWorkoutEvent} from '../scheduled-workout.mjs';
import {fixtureSnapshot} from './fixture-support.mjs';
const input=()=>({athlete:{experience:'advanced',volumeApproach:'high_volume',
    musclePriorities:{chest:'high',triceps:'specialization',biceps:'high',traps:'high',forearms:'high',front_delts:'maintenance'}},
    split:'ulppl',days:['upper','lower','push','pull','legs'].map((intent,i)=>({
        id:['mon','tue','thu','fri','sat'][i],intent,maximumSeconds:7200,overheadSeconds:420,maxVisits:12,maxBarbellVisits:2})),
    catalog:EXERCISES,equipment:['barbell','bench','rack','dumbbell','machine','cable','smith','inclinebench','leg_press','bands'],
    allowBodyweight:false,allowTricepsOnLower:true,excludedExerciseIds:['conventional_deadlift','barbell_ohp'],
    phases:[{id:'h1',phase:'hypertrophy_accumulation',weeks:4,maximumAccessorySets:5,
        anchors:[{dayId:'mon',exerciseId:'barbell_bench',sets:3},{dayId:'tue',exerciseId:'back_squat',sets:3},
            {dayId:'thu',exerciseId:'incline_db_press',sets:3,role:'secondary_strength'},
            {dayId:'sat',exerciseId:'back_squat',sets:3}]}]});
const accept=(w,r)=>applyPlanOperation(w,r,{accepted:true,fingerprint:r.approvalFingerprint});

export const PEAK_STAGES=Object.freeze(['taper_pending','peak_boundary','renewed_planned','renewed_completed','strength_test_day']);
export async function runTerminalPeakJourney({stopAt=null}={}){
    assert.ok(stopAt===null||PEAK_STAGES.includes(stopAt),'unknown peak fixture stage');

    const {createTrainingScreenSession}=await import('../browser-training-screen.mjs');
    const {createBrowserTrainingController}=await import('../browser-training-controller.mjs');
    const q=input(),strength={...structuredClone(q.phases[0]),id:'fixed-strength',phase:'strength_accumulation',weeks:3};
    const peak={...structuredClone(strength),id:'fixed-peak',phase:'peak',weeks:2,
        anchors:strength.anchors.map(a=>({...a,sets:2}))};
    // The ordinary terminal renewal journey deliberately retains its
    // previous prescription policy. Event acceptance instead requests
    // an actual compiled productive-to-taper strength curve; a generic
    // two-week peak label is not evidence of a compatible taper.
    if(['taper_pending','strength_test_day'].includes(stopAt))q.strengthStyle='straight_curve';
    q.phases=[strength,peak];
    const prefs={split:'ulppl',includeWarmups:false};
    const initial={revision:0,plans:[],history:[{id:'retained'}]};
    const review=await reviewPlanOperation(initial,{operation:'create_cycle',expectedWorkspaceRevision:0,targetPolicyVersion:'rewrite-v1',
        newPlanId:'p1',preferences:prefs,construction:{kind:'automatic',preferences:prefs,input:q},
        calendar:{mode:'flexible'},recordConstructionRecipe:true});
    assert.equal(review.status,'operation_review',JSON.stringify(review).slice(0,5000));
    let w=(await accept(initial,review)).workspace,ordinal=0,serial=0,lastCompletion=0,day='2027-01-01';
    if(['taper_pending','strength_test_day'].includes(stopAt)){
        const rows=w.plans[0].weeks.slice(-2).map(x=>x.sessions.flatMap(d=>d.exercises)
            .filter(e=>e.exerciseId==='barbell_bench'&&e.prescription.role==='primary_strength'));
        assert.equal(rows.length,2);
        assert.ok(rows.every(x=>x.length===1));
        assert.equal(rows[0][0].prescription.straightCurve?.stage,'intensification',JSON.stringify(rows[0]));
        assert.equal(rows[1][0].prescription.straightCurve?.stage,'taper',JSON.stringify(rows[1]));
        assert.equal(rows[0][0].slotId,rows[1][0].slotId);
    }
    const store={read:async()=>structuredClone(w),compareAndSwap:async(expected,next)=>{
        if(expected.revision!==w.revision||expected.fingerprint!==await fingerprint(w))return false;
        w=structuredClone(next);return true;}};
    const reopen=()=>createTrainingScreenSession(createBrowserTrainingController(store),{today:()=>day,
        clock:()=>({timebaseId:'fixed-peak',wallMs:Date.parse(day+'T15:00Z'),elapsedMs:0}),newId:()=> 'fixed-peak-'+(++serial)});
    const capture=stage=>fixtureSnapshot({workspace:w,today:day,scenario:'terminal_peak',stage,serial,gymId:'sim-gym',variantPrefix:'sim:',equipment:q.equipment,
        inventory:{kind:'grid',unit:'lb',minimum:5,maximum:300,increment:5}});
    let screen=reopen();await screen.read();
    const strategy={goal:'powerbuilding',phases:[{phase:'hypertrophy_accumulation',weeks:4},{phase:'strength_accumulation',weeks:3},{phase:'peak',weeks:2}]};
    const convert=phaseStrategy=>screen.reviewPlanSettings({workspaceRevision:w.revision,kind:'coaching',preset:'auto_coach',permissions:{phase:true},
        ...(phaseStrategy?{phaseStrategy}:{})});
    assert.equal((await convert()).reason,'EXACT_TERMINAL_PEAK_PHASE_STRATEGY_REQUIRED');
    const before=structuredClone(w),converted=await convert(strategy);
    assert.equal(converted.status,'operation_review',JSON.stringify(converted).slice(0,4000));
    assert.deepEqual(converted.proposal.plan.weeks,before.plans[0].weeks);
    assert.deepEqual(converted.proposal.plan.calendar,before.plans[0].calendar);
    assert.deepEqual(w,before);
    const forged=structuredClone(converted);forged.proposal.plan.preferences.goal='strength';forged.approvalFingerprint=await fingerprint(forged.proposal);
    assert.notEqual((await accept(w,forged)).status,'operation_applied_for_persistence');
    assert.equal((await screen.acceptPlanSettings({accepted:true,fingerprint:converted.approvalFingerprint})).status,'transaction_committed');
    assert.equal((await screen.undoPlanSettings({workspaceRevision:w.revision,accepted:true})).status,'transaction_undone');
    const again=await convert(strategy);assert.equal(again.status,'operation_review');
    assert.equal((await screen.acceptPlanSettings({accepted:true,fingerprint:again.approvalFingerprint})).status,'transaction_committed');
    w=JSON.parse(JSON.stringify(w));screen=reopen();await screen.read();
    assert.equal((await screen.reviewNextBlock({workspaceRevision:w.revision})).reason,'TRAINING_BOUNDARY_NOT_COMPLETED');
    const inventory={kind:'grid',unit:'lb',minimum:5,maximum:300,increment:5};
    const performNext=(finish=true)=>{
        const p=w.plans[0],entry=p.calendar.entries.find(e=>e.status==='planned'),week=p.weeks.find(x=>x.id===entry.weekId),s=week.sessions.find(d=>d.dayId===entry.dayId);
        day=new Date(Date.UTC(2027,0,1+7*(entry.absoluteWeek-1)+week.sessions.indexOf(s))).toISOString().slice(0,10);
        const equipment=s.exercises.map(e=>({slotId:e.slotId,gymId:'sim-gym',equipmentInstanceId:'sim:'+e.exerciseId,attachmentId:'none',inventory,
            ...(!(w.coachingReceipts??[]).some(r=>r.identity.slotId===e.slotId&&r.identity.exerciseId===e.exerciseId)?{calibrationLoad:100}:{})}));
        const req={expectedWorkspaceRevision:w.revision,expectedPlanRevision:p.revision,planId:p.id,sessionId:entry.id,workoutId:'fixed-peak-workout-'+(++ordinal),today:day,issuedAt:Date.parse(day+'T15:00Z'),equipment};
        let result=startScheduledWorkout(w,req),approved=0;
        while(result.status!=='training_ready'&&['POST_PEAK_ACCESSORY_RESTORATION_APPROVAL_REQUIRED','POST_PEAK_STRENGTH_RESTORATION_APPROVAL_REQUIRED'].includes(result.reason)){
            const b=equipment.find(x=>x.slotId===result.detail.slotId);assert.ok(b&&!b.restoration&&++approved<=equipment.length);
            b.restoration={approved:true,...structuredClone(result.detail)};result=startScheduledWorkout(w,req);
        }
        if(result.status!=='training_ready'&&typeof result.detail==='string'){
            console.log('M3E_PEAK_REFUSAL_DIAGNOSTIC',JSON.stringify({reason:result.reason,slot:result.detail,
                weeks:p.weeks.slice(2,6).map(x=>({phase:x.phase,row:x.sessions.find(d=>d.dayId===s.dayId)?.exercises.find(e=>e.slotId===result.detail)})),
                receipts:w.coachingReceipts.filter(r=>r.identity.slotId===result.detail).map(r=>({weekId:r.weekId,context:r.progressionContext,sets:r.sets}))}));
        }
        assert.equal(result.status,'training_ready',JSON.stringify({week:week.absoluteWeek,day:s.dayId,result}).slice(0,4000));
        w=result.workspace;
        if(!finish)return {result,approved};
        const apply=(type,extra={})=>{const live=w.activeWorkout,r=applyScheduledWorkoutEvent(w,{expectedWorkspaceRevision:w.revision,today:day,event:{
            id:'event-'+live.revision,workoutId:live.workoutId,expectedRevision:live.revision,at:live.lastEventAt+1000,type,...extra}});
            assert.equal(r.status,'training_ready',JSON.stringify(r).slice(0,4000));w=r.workspace;};
        for(const row of w.activeWorkout.rows)apply('complete',{rowId:row.id,actual:{load:row.target.load,reps:row.target.reps,rir:row.target.rir,unit:row.target.unit}});
        apply('finish');lastCompletion=w.finishedWorkouts.at(-1).finishedAt;
        return {result,approved};
    };
    let eventConfigured=false;
    while(w.plans[0].weeks.some(x=>x.status!=='completed')){
        if(stopAt==='strength_test_day'&&!eventConfigured&&w.plans[0].weeks.slice(0,-1).every(x=>x.status==='completed')){
            assert.equal(ordinal,20);day='2027-01-29';
            screen=reopen();await screen.read();
            const review=await screen.reviewPlanSettings({workspaceRevision:w.revision,kind:'peak_event',peakEvent:{
                action:'set',blockId:w.plans[0].weeks.at(-1).blockId,date:'2027-02-05',kind:'strength_test',
                exerciseIds:['barbell_bench'],minimumRestDays:2}});
            assert.equal(review.status,'operation_review',JSON.stringify(review).slice(0,2000));
            assert.equal((await screen.acceptPlanSettings({accepted:true,fingerprint:review.approvalFingerprint})).status,'transaction_committed');
            eventConfigured=true;
        }
        if(stopAt==='taper_pending'&&w.plans[0].weeks.slice(0,-1).every(x=>x.status==='completed')){
            assert.equal(ordinal,20);
            assert.equal(w.plans[0].weeks.at(-1).status,'planned');
            day='2027-01-29';
            return capture('taper_pending');
        }
        performNext();
    }
    assert.equal(ordinal,25);
    day='2027-02-05';w=JSON.parse(JSON.stringify(w));screen=reopen();await screen.read();
    if(stopAt==='strength_test_day'){
        assert.equal(eventConfigured,true);
        return capture('strength_test_day');
    }
    if(stopAt==='peak_boundary')return capture('peak_boundary');
    const clean=structuredClone(w),baseline=w.plans[0].weeks[2],taper=w.plans[0].weeks[4];
    w.coachingReceipts.find(r=>r.weekId===baseline.id).sets[0].reps++;
    const damaged=structuredClone(w);screen=reopen();await screen.read();
    const refused=await screen.reviewNextBlock({workspaceRevision:w.revision});
    assert.equal(refused.status,'renewal_waiting',JSON.stringify(refused).slice(0,4000));
    assert.equal(refused.detail.review.reason,'EXACT_TERMINAL_PEAK_PRODUCTIVE_EVIDENCE_REQUIRED');
    assert.deepEqual(w,damaged);
    w=structuredClone(clean);screen=reopen();await screen.read();
    const renewal=await screen.reviewNextBlock({workspaceRevision:w.revision});
    assert.equal(renewal.status,'renewal_review_ready',JSON.stringify(renewal).slice(0,5000));
    assert.equal(renewal.action,'review_next_phase');
    const selection=renewal.review.proposal.transition.phaseSelection;
    assert.equal(selection.productiveDoseBaselineWeekId,baseline.id);assert.equal(selection.nextPhase,'hypertrophy_accumulation');
    const appended=renewal.review.proposal.plan.weeks.slice(5);
    assert.equal(appended.length,4);
    assert.ok(appended.every(x=>x.audit.status==='pass'&&x.audit.workingSets>=baseline.audit.workingSets*.65));
    assert.deepEqual(w,clean);
    assert.equal((await screen.acceptPlanSettings({accepted:true,fingerprint:renewal.review.approvalFingerprint})).status,'transaction_committed');
    assert.deepEqual(w.plans[0].weeks.slice(0,5),clean.plans[0].weeks);
    assert.deepEqual(w.coachingReceipts,clean.coachingReceipts);assert.deepEqual(w.finishedWorkouts,clean.finishedWorkouts);
    w=JSON.parse(JSON.stringify(w));screen=reopen();await screen.read();
    if(stopAt==='renewed_planned')return capture('renewed_planned');
    const resumedWeek=w.plans[0].weeks[5].id;
    let approvals=0,restoredAccessory=false,restoredStrength=false;
    while(w.plans[0].weeks[5].status!=='completed'){
        const issued=performNext();approvals+=issued.approved;
        assert.equal(w.finishedWorkouts.at(-1).issuance.weekId,resumedWeek);
        restoredAccessory ||= issued.result.reviews.some(r=>r.reason==='RESTORE_PRE_PEAK_ACCESSORY_BASELINE');
        restoredStrength ||= issued.result.reviews.some(r=>r.reason==='RESTORE_PRE_PEAK_STRENGTH_CAPACITY');
        w=JSON.parse(JSON.stringify(w));screen=reopen();await screen.read();
    }
    assert.equal(ordinal,30);
    assert.ok(approvals>0&&restoredAccessory&&restoredStrength);
    assert.deepEqual(w.finishedWorkouts.slice(0,25),clean.finishedWorkouts);
    assert.deepEqual(w.coachingReceipts.slice(0,clean.coachingReceipts.length),clean.coachingReceipts);
    const focus=['chest','triceps','biceps','traps','forearms'];
    const direct=x=>Object.fromEntries(x.audit.ledgers.filter(l=>focus.some(m=>l.id==='direct.'+m)).map(l=>[l.id,l.actual]));
    for(const x of appended)assert.ok(x.sessions.flatMap(s=>s.exercises).filter(e=>e.prescription.role.startsWith('hypertrophy_')).every(e=>e.sets>=2));
    if(stopAt==='renewed_completed')return capture('renewed_completed');
    console.log('M3E_FIXED_TERMINAL_PEAK_RENEWAL',JSON.stringify({actualScreen:true,completedWorkouts:25,peakWeeks:2,
        exactProductiveEvidence:true,corruptBaselineRefused:true,baselineSets:baseline.audit.workingSets,taperSets:taper.audit.workingSets,
        resumedSets:appended.map(x=>x.audit.workingSets),renewedIssuance:true,restorationApprovals:approvals,
        resumedWeekCompleted:true,actualResumedWorkouts:5,restoredAccessory,restoredStrength,focusDirectMilliSets:{baseline:direct(baseline),renewed:appended.map(direct)},
        noSingleSetAccessories:true,historyUnchanged:true,undoReapply:true,coldReplay:true}));

}
