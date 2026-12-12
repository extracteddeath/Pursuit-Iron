// Real mounted start, logger and History using an approved portable cycle.
// No history or receipt seeding; each of the three workouts is completed in UI.
export async function runBrowserReducedDosePilot(method){
    const {openBrowserWorkspaceStore}=await import('./browser-workspace-store.mjs');
    const {createAppStorageOwnership}=await import('../modules/app-storage-ownership.js');
    const {createBrowserTrainingController}=await import('./browser-training-controller.mjs');
    const {createTrainingScreenSession}=await import('./browser-training-screen.mjs');
    const {RewriteTrainingScreen}=await import('./browser-training-view.mjs');
    const {exportSharedCycle}=await import('./program-sharing.mjs');
    const {restoreWorkout,workoutReceipts}=await import('./session-runtime.mjs');
    const {createElement}=await import('react'),{createRoot}=await import('react-dom/client');
    const {readPresentationTheme,applyPresentationTheme}=await import('../modules/presentation-theme.js');
    const {installAppMotion}=await import('../modules/ui-motion.js'),{installNoticeLayout}=await import('../modules/ui-layout.js');
    const check=(v,m)=>{if(!v)throw Error(m);},same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
    check(['double','dynamic'].includes(method),'ordinary method');
    const owner=createAppStorageOwnership(navigator.locks);await owner.acquire();
    const open=()=>openBrowserWorkspaceStore({indexedDB,ownership:owner});
    let store,controller,root,host,disposeMotion,disposeLayout,serial=0,timers=0;
    const unmount=()=>{root?.unmount();disposeLayout?.();disposeMotion?.();host?.remove();root=null;host=null;disposeLayout=null;disposeMotion=null;};
    const legacy=localStorage.getItem('wpb:v1'),live=localStorage.getItem('wpb:live');
    const wait=async(fn,msg)=>{const until=performance.now()+15000;
        while(performance.now()<until){const v=fn();if(v)return v;await new Promise(r=>setTimeout(r,25));}
        throw Error(msg+' '+(host?.innerText??'').slice(-7000));};
    const button=title=>[...host.querySelectorAll('button')].find(b=>b.textContent===title&&!b.disabled);
    const click=async title=>(await wait(()=>button(title),title)).click();
    const idle=()=>wait(()=>host.querySelector('[data-rewrite-page][aria-busy="false"]'),'settled screen');
    const capture=async(name,el)=>{el?.scrollIntoView({block:'center',behavior:'instant'});await new Promise(r=>setTimeout(r,160));
        if(globalThis.captureReducedDose)await globalThis.captureReducedDose(method+'-'+name);};
    const planId='mounted-reduced-dose',exerciseId='db_curl',slot=planId+':slot-1';
    const initial=method==='dynamic'?[40,35,30,25]:[40,40,40,40],held=initial.slice(0,2),earned=held.map(n=>n+2.5);
    try{
        store=await open();check(await store.initializeEmpty({accepted:true}),'empty isolated workspace');
        controller=createBrowserTrainingController(store);
        const gym={id:'g',label:'Dumbbell gym',active:true,equipment:['dumbbell'],
            stocks:[{id:'stock',label:'Stock',inventory:{kind:'grid',unit:'lb',minimum:20,maximum:60,increment:2.5}}],
            movements:[{exerciseId,defaultId:'A',variants:[{id:'A',label:'Dumbbells',stockId:'stock',active:true,attachments:['none'],defaultAttachmentId:'none'}]}]};
        const gq={operationId:'reduced-dose-gym',expectedWorkspaceRevision:(await store.read()).revision,expectedRegistryRevision:0,gyms:[gym],defaultGymId:'g'};
        const gr=await controller.reviewGyms(gq);check(gr.status==='gym_registry_review',JSON.stringify(gr));
        check((await controller.saveGyms({request:gq,review:gr,approval:{accepted:true,fingerprint:gr.approvalFingerprint}})).status==='gym_registry_update_ready','registered exact stock');
        const source={id:'source',kind:'cycle',revision:1,policyVersion:'rewrite-v1',preferences:{},weeks:[1,2,3].map(n=>({
            id:'source-'+n,absoluteWeek:n,weekInBlock:n,blockId:'h',phase:'hypertrophy_accumulation',status:'planned',protectedSlotIds:[],
            sessions:[{dayId:'upper',exercises:[{slotId:'source-curl',exerciseId,sets:n===1?4:2,activeSeconds:35,setupSeconds:45,
                prescription:{role:'hypertrophy_isolation',reps:n===1?[8,12]:[10,12],rir:2,restSeconds:90,progressionMethod:method}}]}]}))};
        const shared=await exportSharedCycle(source,'Reduced dose cycle');check(shared.status==='program_cycle_share_ready',JSON.stringify(shared));
        const created=await controller.reviewPlan({operation:'import_shared_cycle',expectedWorkspaceRevision:(await store.read()).revision,
            targetPolicyVersion:'rewrite-v1',newPlanId:planId,code:shared.code,equipment:['dumbbell'],allowBodyweight:false,
            allowSupersets:false,includeWarmups:false,maximumSessionSeconds:1800,calendar:{}});
        check(created.status==='operation_review',JSON.stringify(created).slice(0,4000));
        check((await controller.acceptPlan(created,{accepted:true,fingerprint:created.approvalFingerprint},'reduced-dose-plan')).status==='transaction_committed','saved exact cycle');
        const baseline=await store.read(),sessions=baseline.plans[0].weeks.map(w=>w.sessions);
        check(same(sessions.map(s=>s[0].exercises[0].sets),[4,2,2]),'approved dose sequence');
        for(const [index,day] of ['2026-12-01','2026-12-08','2026-12-15'].entries()){
            let sample={timebaseId:'reduced-dose-'+index,wallMs:Date.parse(day+'T15:00Z'),elapsedMs:0};
            let presented;
            const mount=async()=>{
                const session=createTrainingScreenSession(controller,{today:()=>day,clock:()=>sample,newId:()=> 'reduced-dose-ui-'+(++serial)});
                let selected=await session.read();
                if(!selected.selectionLocked&&selected.selectedPlanId!==planId)selected=await session.select(planId);
                check(selected.status==='training_screen_ready'&&selected.selectedPlanId===planId,'selected exact cycle');
                host=document.createElement('div');host.id='root';document.body.append(host);
                applyPresentationTheme(readPresentationTheme(),{storage:{setItem(){}}});
                disposeMotion=installAppMotion(host);disposeLayout=installNoticeLayout(host);root=createRoot(host);
                presented={...session,reviewStart:async request=>{const result=await session.reviewStart(request);
                    if(result.status==='workout_start_review')presented.lastStartReview=structuredClone(result);return result;}};
                root.render(createElement(RewriteTrainingScreen,{session:presented}));await idle();
            };
            await mount();const predecessor=await store.read();
            await click('Review workout');
            await wait(()=>host.querySelector('select[name=sessionDuration]:not(:disabled)'),'equipment selection');
            if(index===0){const load=await wait(()=>[...host.querySelectorAll('input')].find(e=>e.name===slot&&!e.disabled),'calibration');load.value='40';}
            await click('Review prescribed sets');await wait(()=>button('Start reviewed workout'),'reviewed start');await idle();
            const reviewed=presented.lastStartReview;
            check(reviewed?.status==='workout_start_review'&&same(predecessor,await store.read()),'exact read-only preview');
            const targets=index===0?Array(4).fill(40):index===1?held:earned;
            check(same(reviewed.rows.map(r=>r.target.load),targets),'exact reviewed targets '+JSON.stringify(reviewed.rows));
            if(index>0){
                check(reviewed.reviews[0].referenceId===predecessor.coachingReceipts.at(-1).receiptId,'exact prior reference');
                if(index===1)check(reviewed.reviews[0].reason==='PRESCRIPTION_CHANGE_HOLD_VERIFIED_LOAD'&&
                    reviewed.reviews[0].performanceReference.actualSets.length===4,'actual full-dose reference');
                await capture(index===1?'hold-preview':'earned-preview',host.querySelector('[data-preview-row]'));
            }
            await click('Start reviewed workout');await wait(()=>host.querySelector('[data-row-id]'),'original logger');await idle();
            const active=(await store.read()).activeWorkout;
            check(same(active.rows.map(r=>r.issuedTarget.load),targets)&&active.rows.every(r=>r.kind==='working'&&r.issuedTarget.restSeconds===90),'issued exact loads and rest');
            for(const [position,row] of active.rows.entries()){
                const rowEl=()=>[...host.querySelectorAll('[data-row-id]')].find(e=>e.dataset.rowId===row.id);
                const form=await wait(()=>rowEl()?.querySelector('form button[type=submit]:not(:disabled)')?.form,'working row form');
                form.elements.load.value=String(index===0?initial[position]:targets[position]);
                form.elements.reps.value='12';form.elements.rir.value=index===1?'4':'2';
                sample={...sample,wallMs:sample.wallMs+180000,elapsedMs:sample.elapsedMs+180000};
                form.requestSubmit();await wait(()=>rowEl()?.dataset.rowStatus==='performed','performed set');await idle();
                const saved=await store.read();
                if(position<active.rows.length-1){
                    check(saved.activeWorkout.timer.deadline-saved.activeWorkout.timer.startedAt===90000,'exact rest timer');timers++;
                }
                if(index===1&&position===0){
                    await capture('hold-logger',rowEl());unmount();store.close();store=await open();controller=createBrowserTrainingController(store);
                    await mount();await wait(()=>host.querySelector('[data-row-id]'),'cold logger');check(same(saved,await store.read()),'cold active replay');
                }
            }
            await click('Finish workout');await wait(()=>host.querySelector('[data-workout-completion]'),'actual completion');await idle();
            const done=await store.read(),finished=done.finishedWorkouts.at(-1),receipt=done.coachingReceipts.at(-1);
            check(same(workoutReceipts(finished).receipts,[receipt])&&same(restoreWorkout(finished).state,finished),'exact receipt and event replay');
            check(same(receipt.sets.map(r=>r.load),index===0?initial:targets),'exact actual loads');
            check(same(done.finishedWorkouts.slice(0,-1),predecessor.finishedWorkouts??[])&&same(done.coachingReceipts.slice(0,-1),predecessor.coachingReceipts??[]),'immutable predecessors');
            check(same(done.plans[0].weeks.map(w=>w.sessions),sessions),'immutable saved prescriptions');
            (await wait(()=>host.querySelector('[data-workout-completion-history]:not(:disabled)'),'completion History')).click();
            const card=await wait(()=>host.querySelector('[data-history-workout="'+finished.workoutId+'"]'),'actual History');
            const details=card.querySelector('[data-history-recorded-rows]');details.open=true;
            check(details.querySelectorAll('[data-history-row]').length===targets.length,'exact recorded rows');
            if(index===2)await capture('earned-history',details);
            check(same(done,await store.read()),'History read only');
            unmount();store.close();store=await open();controller=createBrowserTrainingController(store);
            check(same(done,await store.read()),'cold completed workspace');
        }
        const final=await store.read(),sets=final.finishedWorkouts.flatMap(w=>w.rows.filter(r=>r.kind==='working'));
        check(final.finishedWorkouts.length===3&&sets.length===8&&sets.every(r=>r.status==='performed')&&final.coachingReceipts.length===3&&timers===5,'three completed workouts');
        check(legacy===localStorage.getItem('wpb:v1')&&live===localStorage.getItem('wpb:live'),'original storage unchanged');
        return {method,actual:true,workouts:3,sets:8,receipts:3,heldLoads:held,earnedLoads:earned,exactReferences:2,timers,
            readOnlyReview:true,history:true,coldReplay:true,immutable:true};
    }finally{unmount();store?.close();owner.release();}
}
