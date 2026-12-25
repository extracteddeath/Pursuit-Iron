// Test-only, shared by the exact kernel and mounted high-volume acceptance.
import {EXERCISES} from '../modules/next-engine/exercise-db.js';
import {calendarToday} from './training-calendar.mjs';
import {startScheduledWorkout,applyScheduledWorkoutEvent} from './scheduled-workout.mjs';
import {continuousPreset} from './continuous-policy.mjs';
import {reviewPlanOperation,applyPlanOperation} from './plan-operations.mjs';
import {roleRestSeconds} from './prescription-policy.mjs';
const check=(condition,message)=>{if(!condition)throw Error(message);};
export function highVolumeOrdinaryConstruction(){
    const definitions=new Map(EXERCISES.map(e=>[e.id,e]));
    const rosters=[
        ['upper',['barbell_bench','chest_supported_row','neutral_pulldown','cable_lateral_raise','db_curl','cable_triceps']],
        ['lower',['back_squat','leg_press','seated_leg_curl','leg_extension','db_calf_raise','overhead_cable_triceps']],
        ['push',['incline_db_press','machine_press','cable_fly','db_lateral_raise','cable_triceps','overhead_cable_triceps']],
        ['pull',['neutral_pulldown','chest_supported_row','rear_delt_fly','db_rear_delt_raise','preacher_curl','cable_curl']],
        ['legs',['back_squat','hack_squat','seated_leg_curl','hip_thrust','leg_extension','db_calf_raise']]
    ];
    const days=rosters.map(([id])=>({id,intent:id,maximumSeconds:7200,overheadSeconds:420,maxVisits:8,maxBarbellVisits:2}));
    const visits=rosters.flatMap(([dayId,exercises])=>exercises.map(exerciseId=>{
        const ex=definitions.get(exerciseId);check(ex,exerciseId);
        const role=['barbell_bench','back_squat'].includes(exerciseId)?'primary_strength':
            exerciseId==='incline_db_press'?'secondary_strength':ex.flags.compound?'hypertrophy_compound':'hypertrophy_isolation';
        return {id:dayId+':'+exerciseId,dayId,exerciseId,role,requiredSets:4,minimumVisitSets:2,maximumSets:4,
            setupSeconds:role==='primary_strength'?405:role==='secondary_strength'?165:45,activeSeconds:35,
            restSeconds:roleRestSeconds(role,'hypertrophy_accumulation')};
    }));
    const direct=new Map();
    for(const v of visits)for(const [m,c] of Object.entries(definitions.get(v.exerciseId).muscles))
        if(c.credit===1)direct.set('direct.'+m,(direct.get('direct.'+m)??0)+4000);
    const athleteDoseBounds=[...direct].map(([id,dose])=>({id,min:dose,preferred:dose,max:dose,weight:1}));
    const input={policyVersion:'explicit-phase-curves-v1',catalog:EXERCISES,
        equipment:['barbell','rack','bench','dumbbell','cable','machine','leg_press'],
        allowBodyweight:false,excludedExerciseIds:['barbell_ohp','conventional_deadlift'],athleteDoseBounds,
        phases:[{id:'productive',phase:'hypertrophy_accumulation',weeks:2,days,visits,
            doseCurve:{entryPermille:1000,exitPermille:1000},minimumWorkingSets:120,maximumWorkingSets:120,
            minimumPreviousSetRatioPermille:1000,maximumPreviousSetRatioPermille:1000}]};
    const prefs={split:'ulppl',volumeApproach:'high_volume',focus:['chest','biceps','triceps']};
    return {prefs,input};
}
export const highVolumeOrdinaryDates=['2026-12-01','2026-12-02','2026-12-04','2026-12-05','2026-12-06',
    '2026-12-08','2026-12-09','2026-12-11','2026-12-12','2026-12-13',
    '2026-12-15','2026-12-16','2026-12-18','2026-12-19','2026-12-20',
    '2026-12-22','2026-12-23','2026-12-25','2026-12-26','2026-12-27',
    '2026-12-29','2026-12-30','2027-01-01','2027-01-02','2027-01-03',
    '2027-01-05','2027-01-06','2027-01-08','2027-01-09','2027-01-10',
    '2027-01-12','2027-01-13','2027-01-15','2027-01-16','2027-01-17',
    '2027-01-19','2027-01-20','2027-01-22','2027-01-23','2027-01-24'];
export async function createHighVolumeOrdinaryPlan(initial,persist){
    const {prefs,input}=highVolumeOrdinaryConstruction();
    const reviewed=await reviewPlanOperation(initial,{operation:'create_continuous',expectedWorkspaceRevision:initial.revision,
        targetPolicyVersion:'rewrite-v1',newPlanId:'high',preferences:prefs,configuration:continuousPreset('auto_coach').configuration,
        construction:{kind:'explicit',preferences:prefs,input},calendar:{},recordConstructionRecipe:true});
    check(reviewed.status==='operation_review',JSON.stringify(reviewed));
    const created=await applyPlanOperation(initial,reviewed,{accepted:true,fingerprint:reviewed.approvalFingerprint});
    check(created.status==='operation_applied_for_persistence',JSON.stringify(created).slice(0,3000));
    await persist(initial,created.workspace);return created.workspace;
}
export async function completeHighVolumeOrdinaryWorkout(workspace,i,persist,{hardMiss=false,expectedSets=24,recovery=false,restoration=false,earnSlot=null,verifyEarnedSlot=null,expectedReadiness=null,hardMissSlots=[],verifyAutomaticReduction=false,expectedStartRefusal=false}={}){
    let w=workspace;
    const p=w.plans.find(p=>p.id==='high'),today=highVolumeOrdinaryDates[i],next=calendarToday(p,today).next,
        week=p.weeks.find(x=>x.id===next.weekId),session=week.sessions.find(s=>s.dayId===next.dayId),workoutId='high-ordinary-'+i;
    const save=async result=>{
        check(result.status==='training_ready',JSON.stringify({reason:result.reason,detail:result.detail}));
        await persist(w,result.workspace);w=result.workspace;
    };
    const priorReceipt=(e,weekId)=>w.coachingReceipts.find(r=>r.weekId===weekId&&r.dayId===session.dayId&&r.identity.slotId===e.slotId);
    const productiveWeek=restoration?p.weeks.at(-3):recovery?p.weeks.at(-2):null;
    const recoveryWeek=restoration?p.weeks.at(-2):null;
    const startRequest={expectedWorkspaceRevision:w.revision,expectedPlanRevision:p.revision,
        planId:p.id,sessionId:next.id,workoutId,today,issuedAt:Date.parse(today+'T15:00Z'),
        equipment:session.exercises.map(e=>({slotId:e.slotId,gymId:'g',equipmentInstanceId:e.exerciseId,
            attachmentId:'none',inventory:{kind:'grid',unit:'lb',minimum:5,maximum:300,increment:5},calibrationLoad:100,
            ...(restoration?{restoration:{approved:true,recoveryReceiptId:priorReceipt(e,recoveryWeek.id)?.receiptId,
                productiveReceiptId:priorReceipt(e,productiveWeek.id)?.receiptId}}:{})})),
        ...(expectedReadiness?{readiness:{catalog:EXERCISES,accepted:false}}:{})};
    let started=startScheduledWorkout(w,startRequest);
    if(expectedReadiness){
        check(p.preferences.readinessMode===expectedReadiness,'exact persisted readiness mode');
        if(started.reason==='SESSION_READINESS_REVIEW_REQUIRED'){
            check(expectedReadiness==='review'&&started.detail.reviewRequired===true,'exact review-mode refusal');
            const review=started.detail;
            const forged=startScheduledWorkout(w,{...startRequest,readiness:{catalog:EXERCISES,accepted:true,review:{...review,signals:[]}}});
            check(forged.reason==='SESSION_READINESS_REVIEW_REQUIRED','forged readiness refused');
            started=startScheduledWorkout(w,{...startRequest,readiness:{catalog:EXERCISES,accepted:true,review}});
        }
        check(started.status==='training_ready'&&started.readiness?.status==='readiness_ready'&&
            JSON.stringify(started.workspace.activeWorkout.issuance.readiness)===JSON.stringify(started.readiness),
            'actual readiness issuance '+JSON.stringify(started).slice(0,2500));
    }
    if(expectedStartRefusal){
        check(started.status==='training_unresolved','corrupt automatic source must refuse issuance');
        return started;
    }
    if(verifyAutomaticReduction){
        const prior=p.weeks.at(-2),oldDay=prior.sessions.find(d=>d.dayId===session.dayId);
        for(const e of session.exercises){
            const old=oldDay.exercises.find(x=>x.slotId===e.slotId);
            if(old.sets===e.sets)continue;
            const review=started.reviews?.find(x=>x.slotId===e.slotId),reference=priorReceipt(e,prior.id);
            const rows=started.workspace?.activeWorkout?.rows.filter(r=>r.kind==='working'&&r.identity.slotId===e.slotId);
            check(review?.nativeHardMissReduction?.automaticMinorAdjustment?.sourceWeekId===prior.id&&
                reference?.receiptId===review.referenceId&&rows?.length===e.sets&&
                rows.every((r,j)=>r.target.load<reference.sets[j].load),
                'exact automatic conservative reduction '+JSON.stringify({review,reference,rows}).slice(0,3000));
        }
    }
    await save(started);
    if(verifyEarnedSlot){
        const receipt=priorReceipt({slotId:verifyEarnedSlot},p.weeks.at(-2).id);
        const issued=w.activeWorkout.rows.filter(row=>row.kind==='working'&&row.identity.slotId===verifyEarnedSlot);
        check(receipt&&receipt.sets.length===4&&issued.length===4&&receipt.sets.every(s=>s.status==='performed')&&
            issued.every((row,j)=>row.target.load===receipt.sets[j].load+5),
            'actual earned next stock increment from the fresh productive receipt '+JSON.stringify({receipt,issued}).slice(0,2500));
    }
    const apply=async(type,extra={})=>{
        const a=w.activeWorkout;
        await save(applyScheduledWorkoutEvent(w,{expectedWorkspaceRevision:w.revision,today,event:{
            id:'high-ordinary-event-'+a.revision,type,workoutId,expectedRevision:a.revision,at:a.lastEventAt+1000,...extra}}));
    };
    const misses=row=>row.kind==='working'&&(hardMiss||hardMissSlots.includes(row.identity.slotId));
    for(const row of [...w.activeWorkout.rows])await apply('complete',{rowId:row.id,actual:{
        load:row.target.load,unit:'lb',reps:misses(row)?Math.max(1,row.target.reps-2):
            earnSlot&&row.kind==='working'&&row.identity.slotId===earnSlot?session.exercises.find(e=>e.slotId===earnSlot).prescription.reps[1]:row.target.reps,
        rir:misses(row)?0:earnSlot&&row.kind==='working'&&row.identity.slotId===earnSlot?Math.min(10,row.target.rir+2):row.target.rir}});
    await apply('finish');
    const receipts=w.coachingReceipts.filter(r=>r.workoutId===workoutId);
    check(receipts.length===6&&receipts.reduce((a,r)=>a+r.sets.length,0)===expectedSets,'exact completed workout dose');
    if(recovery||restoration)for(const receipt of receipts){
        const productive=priorReceipt({slotId:receipt.identity.slotId},productiveWeek.id);
        check(productive&&receipt.sets.every((s,j)=>s.status==='performed'&&
            s.load<=productive.sets[j].load*(recovery?.8:1)+1e-8&&(!recovery||s.rir===5)),
            'actual '+(recovery?'recovery':'restoration')+' load remains bounded by verified productive actuals');
        if(restoration){
            const reduced=priorReceipt({slotId:receipt.identity.slotId},recoveryWeek.id);
            check(reduced&&receipt.sets.length===productive.sets.length&&receipt.sets[0].load>=reduced.sets[0].load,
                'productive restoration uses completed baseline, not an increase from reduced recovery stock');
        }
    }
    return w;
}
