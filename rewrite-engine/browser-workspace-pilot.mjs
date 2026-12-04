// Real Chromium IndexedDB journey; no mock storage or network dependency
// after modules load. Invoked by the isolated mobile browser harness.
export async function runBrowserWorkspacePilot(){
    const {openBrowserWorkspaceStore}=await import('./browser-workspace-store.mjs');
    const {createAppStorageOwnership}=await import('../modules/app-storage-ownership.js');
    const {EXERCISES}=await import('../modules/next-engine/exercise-db.js');
    const {fingerprint}=await import('./plan-operations.mjs');
    const {createBrowserTrainingController}=await import('./browser-training-controller.mjs');
    const {calendarToday}=await import('./training-calendar.mjs');
    const check=(v,m)=>{if(!v)throw Error(m);};
    const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
    const owner=createAppStorageOwnership(navigator.locks);
    await owner.acquire();
    let store,controller;
    const legacy=localStorage.getItem('wpb:v1'),live=localStorage.getItem('wpb:live');
    const open=()=>openBrowserWorkspaceStore({indexedDB,ownership:owner});
    try{
        store=await open();controller=createBrowserTrainingController(store);
        let absent=false;
        try{await store.read();}catch(e){absent=e.code==='WORKSPACE_NOT_INITIALIZED';}
        check(absent,'uninitialized workspace must not silently reset');
        check(await store.initializeEmpty({accepted:true}),'explicit initialization');
        check(!await store.initializeEmpty({accepted:true}),'cannot overwrite existing workspace');
        const prefs={focus:['triceps'],includeWarmups:false};
        const construction={kind:'explicit',preferences:prefs,input:{
            policyVersion:'explicit-phase-curves-v1',catalog:EXERCISES,equipment:['cable'],
            excludedExerciseIds:[],allowBodyweight:false,
            athleteDoseBounds:[{id:'direct.triceps',min:3000,preferred:3000,max:3000,weight:3}],
            phases:[{id:'h',phase:'hypertrophy_accumulation',weeks:2,
                doseCurve:{entryPermille:1000,exitPermille:1000},
                days:[{id:'upper',maximumSeconds:1200,overheadSeconds:60,maxVisits:4,maxBarbellVisits:0}],
                visits:[{id:'upper:triceps',exerciseId:'overhead_cable_triceps',dayId:'upper',
                    requiredSets:3,minimumVisitSets:3,maximumSets:3,setupSeconds:45,
                    activeSeconds:35,restSeconds:90,role:'hypertrophy_isolation'}],
                minimumWorkingSets:3,maximumWorkingSets:3,minimumPreviousSetRatioPermille:1000,
                maximumPreviousSetRatioPermille:1000}]}};
        const initial=await store.read();
        const review=await controller.reviewPlan({operation:'create_program',expectedWorkspaceRevision:0,
            targetPolicyVersion:'rewrite-v1',newPlanId:'browser-plan',preferences:prefs,construction,calendar:{}});
        check(review.status==='operation_review',JSON.stringify(review));
        const approval={accepted:true,fingerprint:review.approvalFingerprint};
        check(same(initial,await store.read()),'review is read only');
        const committed=await controller.acceptPlan(review,approval,'browser-create');
        check(committed.status==='transaction_committed',JSON.stringify(committed));
        const duplicate=await controller.acceptPlan(review,approval,'browser-create');
        check(duplicate.status==='transaction_already_applied','create retry');
        let w=await store.read(),p=w.plans[0],today='2026-12-01';
        const next=calendarToday(p,today).next;
        const start={expectedWorkspaceRevision:w.revision,expectedPlanRevision:p.revision,planId:p.id,
            workoutId:'browser-workout-1',sessionId:next.id,today,issuedAt:Date.parse(today+'T15:00Z'),
            equipment:[{slotId:p.weeks[0].sessions[0].exercises[0].slotId,gymId:'g',
                equipmentInstanceId:'cable-a',attachmentId:'rope',
                inventory:{kind:'grid',unit:'lb',minimum:20,maximum:100,increment:2.5},calibrationLoad:40}]};
        const beforeView=await controller.readView({planId:p.id,today});
        check(beforeView.status==='training_view_ready'&&beforeView.canStart&&
            same(beforeView.nextSession.session,p.weeks[0].sessions[0]),'canonical plan and today projection');
        const preview=await controller.reviewStart(start);
        check(preview.status==='workout_start_review'&&preview.mayAutoApply===false,'read-only issuance review');
        check(same(w,await store.read()),'start review did not issue');
        const issued=await controller.start(start);
        check(same(preview.rows,issued.workspace?.activeWorkout?.rows),'preview matches issued rows');
        check(issued.status==='training_ready',JSON.stringify(issued));
        w=await store.read();
        const command=(type,extra={})=>({expectedWorkspaceRevision:w.revision,today,
            event:{id:w.activeWorkout.workoutId+':'+(w.activeWorkout.revision+1),workoutId:w.activeWorkout.workoutId,
                type,expectedRevision:w.activeWorkout.revision,at:w.activeWorkout.lastEventAt+1000,...extra}});
        const first=w.activeWorkout.rows[0],complete=command('complete',{rowId:first.id,
            actual:{load:first.issuedTarget.load,unit:'lb',reps:12,rir:2}});
        const completed=await controller.event(complete);
        check(completed.status==='training_ready',JSON.stringify(completed));
        w=await store.read();
        const snapshot=structuredClone(w);
        store.close();store=await open();
        check(same(await store.read(),snapshot),'cold active workout reopen');
        controller=createBrowserTrainingController(store);
        const resumed=await controller.readView({planId:p.id,today});
        check(resumed.canResume&&!resumed.canStart&&same(resumed.activeWorkout,snapshot.activeWorkout),
            'application resumes exact persisted rows');
        const retry=await controller.event(complete);
        check(retry.reason==='ALREADY_APPLIED','no duplicate completion');
        for(const row of w.activeWorkout.rows.filter(r=>r.status==='pending')){
            const done=await controller.event(command('complete',{rowId:row.id,
                actual:{load:row.issuedTarget.load,unit:'lb',reps:12,rir:2}}));
            check(done.status==='training_ready',JSON.stringify(done));w=await store.read();
        }
        const finish=command('finish'),finished=await controller.event(finish);
        check(finished.status==='training_ready',JSON.stringify(finished));w=await store.read();
        check(w.activeWorkout===null&&w.finishedWorkouts.length===1&&w.coachingReceipts.length===1,'atomic finish');
        const saved=structuredClone(w);
        store.close();store=await open();
        check(same(await store.read(),saved),'cold finished reopen');
        controller=createBrowserTrainingController(store);
        const nextView=await controller.readView({planId:p.id,today});
        check(nextView.canStart&&!nextView.canResume&&nextView.nextSession.absoluteWeek===2,
            'completed workout advances exact plan cursor');
        const performance=await controller.reviewPerformance();
        check(performance.status==='performance_review','read-only measured performance');
        check(same(await store.read(),saved),'projection does not write');
        const second=await open(),expected={revision:w.revision,fingerprint:await fingerprint(w)};
        const a={...structuredClone(w),revision:w.revision+1,history:[{id:'one'}]};
        const b={...structuredClone(w),revision:w.revision+1,history:[{id:'two'}]};
        const writes=await Promise.all([store.compareAndSwap(expected,a),second.compareAndSwap(expected,b)]);
        check(writes.filter(Boolean).length===1,'exactly one concurrent transaction wins');
        const final=await store.read();
        check(same(final,writes[0]?a:b),'no lost update');
        second.close();
        check(localStorage.getItem('wpb:v1')===legacy&&localStorage.getItem('wpb:live')===live,'legacy keys untouched');
        owner.release();
        let refused=false;try{await store.read();}catch(e){refused=e.code==='WORKSPACE_OWNERSHIP_REQUIRED';}
        check(refused,'released ownership must refuse read');
        return {controllerJourney:true,revision:final.revision,finishedWorkouts:final.finishedWorkouts.length,
            receipts:final.coachingReceipts.length,coldActiveResume:true,atomicFinish:true,
            concurrentWrites:writes,legacyUnchanged:true};
    }finally{store?.close();owner.release();}
}
