import test from 'node:test';
import assert from 'node:assert/strict';
import {compileStrengthCurve,validStrengthCurve} from './strength-intensity-curve.mjs';
import {compileTopBackoff,validStrengthScheme} from './strength-scheme.mjs';
import {initializeCalendar,calendarToday} from './training-calendar.mjs';
import {startScheduledWorkout,applyScheduledWorkoutEvent} from './scheduled-workout.mjs';
import {restoreWorkout,issueWorkout} from './session-runtime.mjs';
const identity={exerciseId:'barbell_bench',slotId:'upper:bench',gymId:'g',equipmentInstanceId:'bar',attachmentId:'none'};
const inventory={kind:'grid',unit:'lb',minimum:45,maximum:400,increment:5};
const make=(phase,week,weeks,blockId,sets=3)=>compileTopBackoff({
    phase,week,weeks,blockId,sets,role:'primary_strength',experience:'advanced',rir:2});
test('weekly strength and peak curves prescribe explicit rep/effort targets without extra working sets',()=>{
    const strength=Array.from({length:5},(_,i)=>make('strength_accumulation',i+1,5,'s'));
    const peak=Array.from({length:3},(_,i)=>make('peak',i+1,3,'p',2));
    assert.deepEqual(strength.map(s=>s.curve.topReps),[5,5,4,4,3]);
    assert.deepEqual(peak.map(s=>s.curve.topReps),[3,2,2]);
    assert.deepEqual(peak.map(s=>s.curve.topRir),[2,1,9]);
    assert.equal(peak[2].curve.stage,'taper');
    assert.ok([...strength,...peak].every(validStrengthScheme));
    assert.equal(strength[0].rows.length,3);
    const invalid=structuredClone(peak[1]);invalid.curve.topRir=0;
    assert.equal(validStrengthScheme(invalid),false);
    assert.equal(compileStrengthCurve({phase:'peak',week:4,weeks:3,blockId:'p'}),null);
    // A deadlift's test-week primer is singles with ten in reserve (2 x 1 at about 73%).
    const single=compileStrengthCurve({phase:'peak',week:3,weeks:3,blockId:'p',taperReps:1});
    assert.deepEqual([single.topReps,single.topRir,single.stage,single.taperReps],[1,10,'taper',1]);
    assert.equal(compileStrengthCurve({phase:'peak',week:2,weeks:3,blockId:'p',taperReps:1}).topReps,2,'only the test week');
    assert.ok(validStrengthCurve(single,'peak'));
    assert.equal(compileStrengthCurve({phase:'strength_accumulation',week:1,weeks:3,blockId:'s',taperReps:1}),null);
});
test('actual eight-week issued journey intensifies then tapers with exact-target simulated performance and fixed roster',()=>{
    const schemes=[...Array.from({length:5},(_,i)=>make('strength_accumulation',i+1,5,'s')),
        ...Array.from({length:3},(_,i)=>make('peak',i+1,3,'p',2))];
    const plan={id:'p',revision:1,policyVersion:'v1',preferences:{includeWarmups:false},
        weeks:schemes.map((s,i)=>({id:'p:week:'+(i+1),absoluteWeek:i+1,weekInBlock:s.curve.week,
            blockId:s.curve.blockId,phase:s.phase,status:'planned',protectedSlotIds:[],
            sessions:[{dayId:'upper',exercises:[{slotId:identity.slotId,exerciseId:identity.exerciseId,
                sets:s.sets,activeSeconds:35,setupSeconds:405,prescription:{role:'primary_strength',
                    reps:[1,6],rir:2,restSeconds:240,progressionMethod:'double',strengthScheme:s}}]}]}))};
    plan.calendar=initializeCalendar(plan).calendar;
    let w={revision:0,plans:[plan]};const trace=[];
    for(const [i,scheme] of schemes.entries()){
        const p=w.plans[0],today='2026-12-'+String(i*3+1).padStart(2,'0');
        const equipment={slotId:identity.slotId,gymId:'g',equipmentInstanceId:'bar',attachmentId:'none',inventory};
        if(i===0)equipment.strengthBasis={identity,unit:'lb',load:225,approved:true,referenceReceiptId:null};
        const start=startScheduledWorkout(w,{expectedWorkspaceRevision:w.revision,expectedPlanRevision:p.revision,
            planId:p.id,sessionId:calendarToday(p,today).next.id,workoutId:'curve-'+i,today,
            issuedAt:1000+i*100000,equipment:[equipment]});
        assert.equal(start.status,'training_ready',JSON.stringify(start));
        w=start.workspace;
        const top=w.activeWorkout.rows[0].target;
        trace.push({week:i+1,phase:scheme.phase,sets:scheme.sets,load:top.load,reps:top.reps,rir:top.rir,
            demand:top.load*(30+top.reps+top.rir)/30,reason:start.reviews[0].reason});
        const apply=(type,extra={})=>{
            const s=w.activeWorkout,r=applyScheduledWorkoutEvent(w,{expectedWorkspaceRevision:w.revision,today,
                event:{id:'e'+s.revision,type,workoutId:s.workoutId,expectedRevision:s.revision,
                    at:s.lastEventAt+1000,...extra}});
            assert.equal(r.status,'training_ready',JSON.stringify(r));w=r.workspace;
        };
        for(const row of w.activeWorkout.rows)apply('complete',{rowId:row.id,actual:{
            load:row.target.load,reps:row.target.reps,rir:row.target.rir,unit:'lb'}});
        apply('finish');
    }
    console.log('STRENGTH_CURVE_JOURNEY',JSON.stringify(trace));
    assert.ok(trace[4].load>trace[0].load);
    // The peak's heaviest week is at least the strength block's last load,
    // for fewer reps (3 then 2 reps, Haiden's SekuFit plan).
    assert.ok(trace[6].load>=trace[4].load&&trace[6].reps<trace[4].reps);
    assert.ok(trace[7].load<trace[6].load);
    assert.equal(trace[7].reason,'PEAK_TAPER_REDUCED_DEMAND');
    for(let i=1;i<trace.length;i++)assert.ok(trace[i].demand<=trace[i-1].demand+.001);
    assert.deepEqual(w.plans[0].weeks.map(x=>x.sessions),plan.weeks.map(x=>x.sessions));
    assert.equal(w.coachingReceipts.length,8);
});

test('extended absence preserves top/backoff roles and straight curve targets through actual replay and resumed issuance',()=>{
    const traces=[];
    for(const style of ['top_backoff','straight_curve']){
        const plan={id:'p',revision:1,policyVersion:'v1',preferences:{includeWarmups:false},
            weeks:[1,2,3].map(week=>{
                const curve=compileStrengthCurve({phase:'strength_accumulation',week,weeks:3,blockId:'s'});
                const scheme=make('strength_accumulation',week,3,'s',3);
                return {id:'p:week:'+week,absoluteWeek:week,weekInBlock:week,blockId:'s',
                    phase:'strength_accumulation',status:'planned',protectedSlotIds:[],sessions:[{dayId:'upper',exercises:[{
                        slotId:identity.slotId,exerciseId:identity.exerciseId,sets:3,activeSeconds:35,setupSeconds:405,
                        prescription:{role:'primary_strength',reps:style==='top_backoff'?[1,6]:[curve.topReps,curve.topReps],
                            rir:style==='top_backoff'?2:curve.topRir,restSeconds:240,progressionMethod:'double',
                            ...(style==='top_backoff'?{strengthScheme:scheme}:{straightCurve:curve})}}]}]};
            })};
        plan.calendar=initializeCalendar(plan).calendar;
        let w={revision:0,plans:[plan]};
        const days=style==='top_backoff'?['2026-12-01','2027-01-04','2027-01-11']:['2026-12-01','2027-02-01','2027-02-08'];
        function request(i){
            const p=w.plans[0],today=days[i];
            const e={slotId:identity.slotId,gymId:'g',equipmentInstanceId:'bar',attachmentId:'none',inventory};
            if(i===0){if(style==='top_backoff')e.strengthBasis={identity,unit:'lb',load:225,approved:true,referenceReceiptId:null};
                else e.calibrationLoad=225;}
            return {expectedWorkspaceRevision:w.revision,expectedPlanRevision:p.revision,planId:p.id,
                sessionId:calendarToday(p,today).next.id,workoutId:style+'-'+i,today,
                issuedAt:Date.parse(today+'T15:00Z'),equipment:[e]};
        }
        function finish(start,i){
            assert.equal(start.status,'training_ready',JSON.stringify(start));w=start.workspace;
            const targets=w.activeWorkout.rows.map(r=>[r.target.load,r.target.reps,r.target.rir]);
            function apply(type,extra={}){
                const s=w.activeWorkout,r=applyScheduledWorkoutEvent(w,{expectedWorkspaceRevision:w.revision,today:days[i],
                    event:{id:'e'+s.revision,type,workoutId:s.workoutId,expectedRevision:s.revision,
                        at:s.lastEventAt+1000,...extra}});
                assert.equal(r.status,'training_ready',JSON.stringify(r));w=r.workspace;
            }
            for(const row of w.activeWorkout.rows)apply('complete',{rowId:row.id,actual:{
                load:row.target.load,reps:row.target.reps,rir:row.target.rir,unit:'lb'}});
            assert.deepEqual(restoreWorkout(w.activeWorkout).state,w.activeWorkout);
            apply('finish');return targets;
        }
        const first=finish(startScheduledWorkout(w,request(0)),0),before=structuredClone(w);
        const req=request(1),review=startScheduledWorkout(w,req);
        assert.equal(review.reason,'INTERRUPTION_RETURN_REVIEW_REQUIRED',JSON.stringify(review));
        req.interruptionReturn={accepted:true,review:review.detail};
        const tamper=structuredClone(req);tamper.interruptionReturn.review.adjustments[0].targets[0].load=225;
        assert.equal(startScheduledWorkout(w,tamper).reason,'INTERRUPTION_RETURN_REVIEW_REQUIRED');
        const issued=startScheduledWorkout(w,req);
        assert.equal(issued.status,'training_ready',JSON.stringify(issued));
        const invalid=structuredClone(issued.workspace.activeWorkout.issuance);
        invalid.exercises[0].interruptionReturn.targets[0].load=225;
        assert.equal(issueWorkout(invalid).reason,'INVALID_INTERRUPTION_RETURN_ISSUANCE');
        const returned=finish(issued,1);
        // A strength block's top sets reach RIR 1 by its end (3, 2, 1 over three weeks).
        assert.deepEqual(returned,style==='top_backoff'?[[200,4,2],[180,5,3],[180,5,3]]:[[190,4,2],[190,4,2],[190,4,2]]);
        assert.deepEqual(w.coachingReceipts[0],before.coachingReceipts[0]);
        assert.equal(w.coachingReceipts[1].plannedWorkingSets,3);
        assert.ok(w.coachingReceipts[1].interruptionReturn);
        assert.deepEqual(w.plans[0].weeks.map(x=>x.sessions),before.plans[0].weeks.map(x=>x.sessions));
        const resumed=startScheduledWorkout(w,request(2));
        assert.equal(resumed.status,'training_ready',JSON.stringify(resumed));
        const following=resumed.workspace.activeWorkout.rows.map(r=>[r.target.load,r.target.reps,r.target.rir]);
        assert.ok(following.every((r,i)=>r[0]<=returned[i][0]*1.1));
        traces.push({style,first,returned,following});
    }
    console.log('ADVANCED_INTERRUPTION_RETURN_JOURNEYS',JSON.stringify(traces));
});


for(const style of ['light_curve','default'])test(style+' peak exposure and reduced-effort accessory taper restore across plans',()=>{
    const accessory={exerciseId:'db_curl',slotId:'upper:curl',gymId:'g',equipmentInstanceId:'db',attachmentId:'none'};
    const accessoryInventory={kind:'grid',unit:'lb',minimum:5,maximum:100,increment:5};
    const plan={id:'light-peak',revision:1,policyVersion:'v1',preferences:{includeWarmups:false},
        weeks:[1,2,3].map(week=>{
            const curve=compileStrengthCurve({phase:'peak',week,weeks:3,blockId:'p',exposure:'light'});
            return {id:'light-peak:week:'+week,absoluteWeek:week,weekInBlock:week,blockId:'p',
                phase:'peak',status:'planned',protectedSlotIds:[],sessions:[{dayId:'upper',exercises:[
                    {slotId:identity.slotId,exerciseId:identity.exerciseId,sets:2,activeSeconds:35,setupSeconds:405,
                        prescription:{role:'primary_strength',reps:style==='default'?[3,3]:[curve.topReps,curve.topReps],
                            rir:style==='default'?(week===3?4:2):curve.topRir,
                            restSeconds:240,progressionMethod:'double',policyVersion:'reference-prescription-v1',
                            ...(style==='light_curve'?{straightCurve:curve}:{})}},
                    {slotId:accessory.slotId,exerciseId:accessory.exerciseId,sets:week===3?2:3,activeSeconds:35,setupSeconds:45,
                        prescription:{role:'hypertrophy_isolation',reps:[10,15],rir:week===3?4:2,
                            restSeconds:90,progressionMethod:'double'}}
                ]}]};
        })};
    // The next block deliberately retains the exact accessory slot, but
    // restores its productive set budget and rep/effort prescription.
    const restoredWeek=structuredClone(plan.weeks[1]);
    Object.assign(restoredWeek,{id:'light-peak:week:4',absoluteWeek:4,weekInBlock:1,
        blockId:'next-hypertrophy',phase:'hypertrophy_accumulation'});
    const main=restoredWeek.sessions[0].exercises.find(e=>e.slotId===identity.slotId);
    delete main.prescription.straightCurve;
    main.prescription.reps=[5,6];main.prescription.rir=3;main.sets=3;
    plan.weeks.push(restoredWeek);
    plan.calendar=initializeCalendar(plan).calendar;
    let w={revision:0,plans:[plan]};const trace=[];
    for(let i=0;i<4;i++){
        const p=w.plans[0],today='2027-01-'+String(i*7+1).padStart(2,'0');
        const equipment=[
            {slotId:identity.slotId,gymId:'g',equipmentInstanceId:'bar',attachmentId:'none',inventory,
                ...(i===0?{calibrationLoad:225}:{})},
            {slotId:accessory.slotId,gymId:'g',equipmentInstanceId:'db',attachmentId:'none',inventory:accessoryInventory,
                ...(i===0?{calibrationLoad:40}:{})}];
        const req={expectedWorkspaceRevision:w.revision,expectedPlanRevision:p.revision,
            planId:p.id,sessionId:calendarToday(p,today).next.id,workoutId:'light-taper-'+i,today,
            issuedAt:Date.parse(today+'T15:00:00Z'),equipment};
        if(i===3){
            const before=structuredClone(w);
            for(const [j,kind] of ['STRENGTH','ACCESSORY'].entries()){
                const review=startScheduledWorkout(w,req);
                assert.equal(review.reason,'POST_PEAK_'+kind+'_RESTORATION_APPROVAL_REQUIRED',JSON.stringify(review));
                const detail=review.detail;
                equipment[j].restoration={approved:true,recoveryReceiptId:detail.recoveryReceiptId,
                    productiveReceiptId:detail.productiveReceiptId};
                const wrong=structuredClone(req);wrong.equipment[j].restoration.productiveReceiptId='wrong';
                assert.equal(startScheduledWorkout(w,wrong).reason,'POST_PEAK_'+kind+'_RESTORATION_APPROVAL_REQUIRED');
                const damaged=structuredClone(w);
                damaged.coachingReceipts.find(r=>r.receiptId===detail.recoveryReceiptId).sets[0].rir=0;
                assert.equal(startScheduledWorkout(damaged,req).reason,'POST_PEAK_'+kind+'_REASSESSMENT_REQUIRED');
            }
            assert.deepEqual(w,before);

            // Independent branch of the same simulation: close the source
            // cycle at its completed peak and create a distinct cycle.
            // Only the unissued test forecast is removed from this copy.
            const cross=structuredClone(w),source=cross.plans[0];
            const first=structuredClone(source.weeks.pop());
            source.calendar.entries=source.calendar.entries.filter(e=>e.weekId!==first.id);
            Object.assign(first,{id:'next-cycle:week:1',absoluteWeek:1,weekInBlock:1});
            const destination={id:'next-cycle',revision:1,policyVersion:source.policyVersion,
                preferences:structuredClone(source.preferences),weeks:[first]};
            destination.calendar=initializeCalendar(destination).calendar;
            cross.plans.push(destination);
            const crossBefore=structuredClone(cross);
            const crossReq={...structuredClone(req),planId:destination.id,expectedPlanRevision:destination.revision,
                sessionId:calendarToday(destination,today).next.id,workoutId:'cross-cycle-restoration'};
            for(const [j,kind] of ['STRENGTH','ACCESSORY'].entries()){
                const review=startScheduledWorkout(cross,crossReq);
                assert.equal(review.reason,'POST_PEAK_'+kind+'_RESTORATION_APPROVAL_REQUIRED',JSON.stringify(review));
                assert.equal(review.detail.sourcePlanId,source.id);
                assert.equal(review.detail.destinationPlanId,destination.id);
                crossReq.equipment[j].restoration={approved:true,...structuredClone(review.detail)};
            }
            const wrongSource=structuredClone(crossReq);
            wrongSource.equipment[0].restoration.sourcePlanId='unrelated-plan';
            assert.equal(startScheduledWorkout(cross,wrongSource).reason,'POST_PEAK_STRENGTH_RESTORATION_APPROVAL_REQUIRED');
            for(const field of ['destinationPlanId','destinationPlanRevision','destinationWeekId','destinationDayId',
                'sourcePlanRevision','destinationContext','destinationScheme','inventory']){
                const wrong=structuredClone(crossReq);
                wrong.equipment[0].restoration[field]='stale-or-different';
                assert.equal(startScheduledWorkout(cross,wrong).reason,'POST_PEAK_STRENGTH_RESTORATION_APPROVAL_REQUIRED',field);
            }
            const revised=structuredClone(cross);
            revised.plans[1].revision++;
            const revisedRequest={...crossReq,expectedPlanRevision:revised.plans[1].revision};
            assert.equal(startScheduledWorkout(revised,revisedRequest).reason,'POST_PEAK_STRENGTH_RESTORATION_APPROVAL_REQUIRED');
            const missingSource={...cross,plans:[destination]};
            assert.equal(startScheduledWorkout(missingSource,crossReq).reason,'CROSS_PLAN_PEAK_HISTORY_REVIEW_REQUIRED');
            for(const [j,kind] of ['STRENGTH','ACCESSORY'].entries()){
                for(const marker of ['userOwned','protected','manualMethod']){
                    const protectedSource=structuredClone(cross);
                    const row=protectedSource.plans[0].weeks.at(-2).sessions[0].exercises[j];
                    if(marker==='manualMethod')row.prescription.progressionSelection={source:'manual',method:'double',status:'method_selected'};
                    else row[marker]=true;
                    assert.equal(startScheduledWorkout(protectedSource,crossReq).reason,'POST_PEAK_'+kind+'_REASSESSMENT_REQUIRED',marker);
                }
            }
            const accepted=startScheduledWorkout(cross,crossReq);
            assert.equal(accepted.status,'training_ready',JSON.stringify(accepted));
            const samePlan=startScheduledWorkout(w,req);
            const targetRows=x=>x.workspace.activeWorkout.rows.map(r=>({identity:r.identity,target:r.target}));
            assert.deepEqual(targetRows(accepted),targetRows(samePlan));
            assert.deepEqual(accepted.workspace.plans[0],source);
            assert.deepEqual(accepted.workspace.coachingReceipts,cross.coachingReceipts);
            assert.deepEqual(accepted.workspace.finishedWorkouts,cross.finishedWorkouts);
            assert.deepEqual(cross,crossBefore);
            console.log('CROSS_PLAN_PEAK_RESTORATION',JSON.stringify({source:source.id,destination:destination.id,
                restored:accepted.reviews.map(r=>({slot:r.slotId,reason:r.reason})),sourceUnchanged:true}));
        }
        const started=startScheduledWorkout(w,req);
        assert.equal(started.status,'training_ready',JSON.stringify(started));
        w=started.workspace;
        const first=w.activeWorkout.rows.find(r=>r.identity.slotId===identity.slotId);
        const acc=w.activeWorkout.rows.filter(r=>r.identity.slotId===accessory.slotId);
        trace.push({week:i+1,primary:first?{load:first.target.load,reps:first.target.reps,rir:first.target.rir,
            reason:started.reviews.find(r=>r.slotId===identity.slotId).reason}:null,
            accessory:{load:acc[0].target.load,reps:acc[0].target.reps,rir:acc[0].target.rir,sets:acc.length,
                reason:started.reviews.find(r=>r.slotId===accessory.slotId).reason}});
        const apply=(type,extra={})=>{
            const live=w.activeWorkout,result=applyScheduledWorkoutEvent(w,{expectedWorkspaceRevision:w.revision,today,
                event:{id:'e'+live.revision,type,workoutId:live.workoutId,expectedRevision:live.revision,
                    at:live.lastEventAt+1000,...extra}});
            assert.equal(result.status,'training_ready',JSON.stringify(result));w=result.workspace;
        };
        for(const row of w.activeWorkout.rows)apply('complete',{rowId:row.id,actual:{
            load:row.target.load,reps:row.target.reps,rir:row.target.rir,unit:'lb'}});
        assert.deepEqual(restoreWorkout(w.activeWorkout).state,w.activeWorkout);
        apply('finish');
    }
    // Peak week 2 runs RIR 1, a light exposure one RIR easier (Dec 25 2026 rules).
    assert.equal(trace[1].primary.rir,2);
    // A curve's test week is a primer: reps plus reserve of eleven (Dec 25 2026).
    assert.equal(trace[2].primary.rir,style==='default'?4:10,'a light exposure primes with ten in reserve');
    if(style==='light_curve')assert.equal(trace[2].primary.reason,'PEAK_TAPER_REDUCED_DEMAND');
    assert.ok(trace[2].primary.load<=trace[1].primary.load);
    assert.equal(trace[2].accessory.rir,4);
    assert.equal(trace[2].accessory.sets,2);
    assert.ok(trace[2].accessory.load<trace[1].accessory.load);
    assert.equal(trace[3].primary.reason,'RESTORE_PRE_PEAK_STRENGTH_CAPACITY');
    assert.equal(trace[3].primary.reps,5);
    assert.equal(trace[3].primary.rir,3);
    const source=trace[1].primary;
    const expected=Math.floor(Math.min(source.load,source.load*(30+source.reps+source.rir)/(30+5+3))/5)*5;
    assert.equal(trace[3].primary.load,expected);
    if(style==='light_curve')assert.ok(trace[3].primary.load>=trace[2].primary.load);
    assert.equal(trace[3].accessory.load,trace[1].accessory.load);
    assert.equal(trace[3].accessory.rir,2);
    assert.equal(trace[3].accessory.sets,3);
    assert.equal(trace[3].accessory.reason,'RESTORE_PRE_PEAK_ACCESSORY_BASELINE');
    assert.equal(w.finishedWorkouts.length,4);
    assert.deepEqual(w.plans[0].weeks.map(x=>x.sessions),plan.weeks.map(x=>x.sessions));
    console.log('LIGHT_AND_ACCESSORY_TAPER_JOURNEY',JSON.stringify({style,trace}));
});
