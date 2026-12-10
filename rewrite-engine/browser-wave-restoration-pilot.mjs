// Development-only mounted acceptance against actual completed native
// predecessor evidence exported by the existing canonical runtime test.
export async function runMountedWaveRestoration(fixture){
    const {openBrowserWorkspaceStore,REWRITE_WORKSPACE_DB}=await import('./browser-workspace-store.mjs');
    const {createAppStorageOwnership}=await import('../modules/app-storage-ownership.js');
    const {fingerprint}=await import('./plan-operations.mjs');
    const {createBrowserTrainingController}=await import('./browser-training-controller.mjs');
    const {createTrainingScreenSession}=await import('./browser-training-screen.mjs');
    const {restoreWorkout,workoutReceipts}=await import('./session-runtime.mjs');
    const {RewriteTrainingScreen}=await import('./browser-training-view.mjs');
    const {createElement}=await import('react'),{createRoot}=await import('react-dom/client');
    const {navigateTrainingPage}=await import('./browser-ui-navigation-pilot.mjs');
    const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),check=(v,m)=>{if(!v)throw Error(m);};
    const {workspace:source,request,expected,expectedWorking,postPeak=false,crossCycle=false}=fixture;
    check(!source.activeWorkout&&!source.legacyPercentageShadow&&expected.length>0,'actual native completed fixture');
    const plan=source.plans.find(p=>p.id===request.planId),entry=plan.calendar.entries.find(e=>e.id===request.sessionId);
    const visit=plan.weeks.find(w=>w.id===entry.weekId).sessions.find(s=>s.dayId===entry.dayId);
    check(entry.status==='planned'&&expected.every(r=>[r.productive,r.recovery].every(e=>{
        const snap=source.finishedWorkouts.find(x=>x.workoutId===e.workoutId),replay=restoreWorkout(snap);
        return replay.status==='session_ready'&&same(replay.state,snap)&&workoutReceipts(replay.state).receipts.some(x=>x.receiptId===e.receiptId);
    })),'actual replayed productive and recovery sources');
    const owner=createAppStorageOwnership(navigator.locks);await owner.acquire();
    const dbName=REWRITE_WORKSPACE_DB+(crossCycle?'-mounted-cross-peak-restoration':postPeak?'-mounted-post-peak-restoration':'-mounted-wave-restoration'),handles=new Set(),connections=new Set();
    let store,root,host,ownedFixtureRoot,disposeMotion,disposeLayout;
    try{
        const raw=JSON.stringify({schemaVersion:1,workspace:source,fingerprint:await fingerprint(source)});
        await new Promise((resolve,reject)=>{const req=indexedDB.open(dbName,1);
            req.onupgradeneeded=()=>req.result.createObjectStore('workspace');req.onerror=()=>reject(req.error);
            req.onsuccess=()=>{const db=req.result,tx=db.transaction('workspace','readwrite');
                tx.oncomplete=()=>{db.close();resolve();};tx.onabort=()=>{db.close();reject(tx.error);};tx.objectStore('workspace').put(raw,'current');};});
        const open=async()=>{const s=await openBrowserWorkspaceStore({ownership:owner,indexedDB:{open:(name,version)=>{
            check(name===REWRITE_WORKSPACE_DB,'isolated database contract');
            const req=indexedDB.open(dbName,version);req.addEventListener('success',()=>connections.add(req.result));return req;
        }}});handles.add(s);return s;};
        store=await open();check(same(await store.read(),source),'exact source imported to isolated database');
        const controller=createBrowserTrainingController(store);
        // Register the stock actually used by the source fixture. No loads
        // or identities are inferred from catalog defaults.
        const {EXERCISES}=await import('../modules/next-engine/exercise-db.js');
        const gyms=[];
        for(const b of request.equipment){
            const exerciseId=visit.exercises.find(e=>e.slotId===b.slotId).exerciseId;
            let gym=gyms.find(g=>g.id===b.gymId);
            if(!gym){gym={id:b.gymId,label:'Verified training gym '+(gyms.length+1),active:true,equipment:postPeak?['barbell','bench','rack','cable','dumbbell','machine','smith','inclinebench','leg_press','bands']:['barbell','bench','rack','cable','dumbbell','machine'],stocks:[],movements:[]};gyms.push(gym);}
            let movement=gym.movements.find(m=>m.exerciseId===exerciseId);
            if(!movement){movement={exerciseId,defaultId:b.equipmentInstanceId,variants:[]};gym.movements.push(movement);}
            let variant=movement.variants.find(v=>v.id===b.equipmentInstanceId);
            if(!variant){
                const stockId='stock-'+gym.stocks.length;
                gym.stocks.push({id:stockId,label:stockId,inventory:structuredClone(b.inventory)});
                variant={id:b.equipmentInstanceId,label:(EXERCISES.find(e=>e.id===exerciseId)?.name??'Registered equipment')+' · station '+(movement.variants.length+1),active:true,stockId,attachments:[b.attachmentId],defaultAttachmentId:b.attachmentId};
                movement.variants.push(variant);
            }else{
                check(same(gym.stocks.find(s=>s.id===variant.stockId).inventory,b.inventory),'exact duplicate stock');
                if(!variant.attachments.includes(b.attachmentId))variant.attachments.push(b.attachmentId);
            }
        }
        const gymRequest={operationId:'mounted-wave-stock',expectedWorkspaceRevision:source.revision,expectedRegistryRevision:0,defaultGymId:gyms[0].id,gyms};
        const gr=await controller.reviewGyms(gymRequest);check(gr.status==='gym_registry_review','actual registry review '+JSON.stringify(gr));
        check((await controller.saveGyms({request:gymRequest,review:gr,approval:{accepted:true,fingerprint:gr.approvalFingerprint}})).status==='gym_registry_update_ready','actual stock registration');
        let serial=0;const sample={timebaseId:'mounted-wave-restore',wallMs:request.issuedAt,elapsedMs:0};
        const ui=createTrainingScreenSession(controller,{today:()=>request.today,clock:()=>sample,newId:()=> 'wave-restore-ui-'+(++serial)});
        await ui.select(plan.id);const before=await store.read();
        check(same(before.finishedWorkouts,source.finishedWorkouts)&&same(before.coachingReceipts,source.coachingReceipts),'stock registration and selection preserve history');
        const direct={...structuredClone(request),expectedWorkspaceRevision:before.revision};
        const reference=await controller.reviewStart(direct);
        check(reference.status==='workout_start_review'&&same(reference.waveRestorationReviews,expected)&&same(before,await store.read()),'canonical review exact after registered stock '+JSON.stringify({reason:reference.reason,detail:reference.detail}));
        // A standalone phase journey retains its themed fixture root between
        // the native, post-peak and cross-cycle mounts. Never adopt an installed
        // application root or another still-mounted restoration.
        let fixture=document.getElementById('root');
        if(fixture){
            check(fixture.dataset.standalonePilotRoot==='true'&&fixture.childElementCount===0,
                'only an empty isolated fixture root may be reused');
        }else{
            fixture=document.createElement('div');fixture.id='root';fixture.dataset.standalonePilotRoot='true';
            document.body.append(fixture);ownedFixtureRoot=fixture;
            const {readPresentationTheme,applyPresentationTheme}=await import('../modules/presentation-theme.js');
            applyPresentationTheme(readPresentationTheme(),{storage:{setItem(){}}});
            const {installAppMotion}=await import('../modules/ui-motion.js');
            const {installNoticeLayout}=await import('../modules/ui-layout.js');
            disposeMotion=installAppMotion(fixture);disposeLayout=installNoticeLayout(fixture);
        }
        host=document.createElement('div');fixture.append(host);root=createRoot(host);
        window.scrollTo(0,0);
        const wait=async(fn,msg)=>{const end=Date.now()+30000;while(Date.now()<end){const r=fn();if(r)return r;await new Promise(r=>setTimeout(r,25));}throw Error(msg+' '+host.textContent.slice(-3000));};
        const button=(title,enabled=true)=>[...host.querySelectorAll('button')].find(b=>b.textContent.trim()===title&&(!enabled||!b.disabled));
        const change=(el,value)=>{const proto=el.tagName==='SELECT'?HTMLSelectElement.prototype:HTMLInputElement.prototype;
            Object.getOwnPropertyDescriptor(proto,'value').set.call(el,String(value));el.dispatchEvent(new Event(el.tagName==='SELECT'?'change':'input',{bubbles:true}));};
        root.render(createElement(RewriteTrainingScreen,{session:ui}));await navigateTrainingPage(host,'Home');
        (await wait(()=>button('Review workout'),'open actual workout review')).click();
        for(const b of request.equipment){
            const area=()=>[...host.querySelectorAll('[data-start-equipment-slot]')].find(e=>e.dataset.startEquipmentSlot===b.slotId);
            await wait(()=>area(),'actual slot '+b.slotId);
            for(const [title,value,key] of [['Gym',b.gymId,'startEquipmentGym'],['Machine or equipment',b.equipmentInstanceId,'startEquipmentInstance'],['Attachment',b.attachmentId,'startEquipmentAttachment']]){
                if(area()?.dataset[key]===value)continue;
                const el=await wait(()=>{const e=area()?.querySelector('[data-start-equipment-field="'+title+'"]');return e&&!e.disabled&&[...e.options].some(o=>o.value===value)?e:null;},'exact '+title+' '+b.slotId);
                change(el,value);await wait(()=>area()?.dataset[key]===value,'settled '+title);
            }
            await wait(()=>area()?.dataset.startEquipmentStatus==='gym_binding_ready','verified stock '+b.slotId);
            if(b.calibrationLoad!==undefined){
                const input=await wait(()=>[...area().querySelectorAll('input')].find(e=>e.name===b.slotId&&!e.disabled),'ordinary load field');
                change(input,b.calibrationLoad);
            }
        }
        (await wait(()=>button('Review prescribed sets'),'submit mounted restoration review')).click();
        const panel=await wait(()=>host.querySelector('[data-wave-restoration-consent]'),'actual restoration review');
        const cards=[...panel.querySelectorAll('[data-wave-restoration-slot]')];
        check(cards.length===expected.length&&expected.every(r=>{
            const card=cards.find(x=>x.dataset.waveRestorationSlot===r.slotId);
            return card&&same([...card.querySelectorAll('[data-wave-restoration-source]')].map(x=>x.dataset.waveRestorationSource),[r.productive.receiptId,r.recovery.receiptId])&&
                same([...card.querySelectorAll('[data-wave-restoration-load]')].map(x=>Number(x.dataset.waveRestorationLoad)),r.targets.map(t=>t.load))&&
                card.querySelector('[data-wave-restoration-equipment]')?.dataset.waveRestorationEquipment===r.identity.equipmentInstanceId&&
                card.querySelector('[data-wave-restoration-equipment]')?.textContent.includes(reference.waveRestorationLabels[r.slotId].equipment)&&
                card.querySelector('[data-wave-restoration-equipment]')?.textContent.includes(reference.waveRestorationLabels[r.slotId].gym)&&
                !card.querySelector('[data-wave-restoration-equipment]')?.textContent.includes(r.identity.equipmentInstanceId)&&
                card.querySelector('[data-wave-restoration-summary]')?.textContent.length>0;
        })&&same(before,await store.read()),'exact mounted sources, equipment and productive targets');
        if(postPeak){
            check(panel.textContent.includes('Peak taper loads do not replace your productive baseline')&&
                panel.textContent.includes(crossCycle?'I approve these reviewed targets from my previous cycle.':'I approve these reviewed post-peak targets.')&&
                cards.every(c=>c.textContent.includes('Peak taper workout'))&&
                expected.some(r=>r.reason==='RESTORE_PRE_PEAK_STRENGTH_CAPACITY')&&
                expected.some(r=>r.reason==='RESTORE_PRE_PEAK_ACCESSORY_BASELINE'),'truthful mounted strength and accessory post-peak wording');
        }
        if(crossCycle)check(expected.every(r=>{
            const card=cards.find(x=>x.dataset.waveRestorationSlot===r.slotId),e=card?.querySelector('[data-restoration-source-plan]');
            return e?.dataset.restorationSourcePlan===r.crossPlan.sourcePlanId&&e.dataset.restorationDestinationPlan===r.crossPlan.destinationPlanId&&
                e.textContent.includes(reference.waveRestorationLabels[r.slotId].sourcePlan)&&e.textContent.includes(reference.waveRestorationLabels[r.slotId].destinationPlan);
        }),'exact named source and destination cycle disclosure');
        const start=()=>button('Start reviewed workout',false),ack=panel.querySelector('[data-wave-restoration-acknowledgement]');
        check(start()?.disabled&&ack&&!ack.checked,'start locked before consent');
        check((await ui.acceptStart()).reason==='EXACT_WAVE_RESTORATION_APPROVAL_REQUIRED','missing consent refused');
        const wrong=structuredClone(expected);wrong[0].targets[0].load+=5;
        check((await ui.acceptStart({waveRestorationAccepted:true,waveRestorationReviews:wrong})).reason==='EXACT_WAVE_RESTORATION_APPROVAL_REQUIRED'&&same(before,await store.read()),'wrong consent refused and unchanged');
        ack.click();await wait(()=>!start()?.disabled,'explicit approval enables start');
        ack.click();await wait(()=>start()?.disabled,'revoked approval disables start');
        check(same(before,await store.read()),'revocation unchanged');
        // Inspect the actual styled review rather than the Today header.
        // The scroll container is the production training pane.
        const pane=host.querySelector('[data-rewrite-page]'),chrome=pane.querySelector('.wpb-rewrite-chrome');
        const reveal=async(el,name)=>{
            pane.scrollTop=Math.max(0,pane.scrollTop+el.getBoundingClientRect().top-pane.getBoundingClientRect().top-(chrome?.getBoundingClientRect().height??0)-12);
            await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
            const r=el.getBoundingClientRect(),bounds=pane.getBoundingClientRect(),header=chrome?.getBoundingClientRect();
            check(r.top>=Math.max(bounds.top,header?.bottom??bounds.top)-2&&r.top<bounds.bottom&&r.bottom>bounds.top,
                'screenshot target must be visible '+name+' '+JSON.stringify({top:r.top,bottom:r.bottom,pane:bounds.bottom,header:header?.bottom}));
            const top=Math.max(r.top,0,header?.bottom??0),bottom=Math.min(r.bottom,window.innerHeight),left=Math.max(r.left,0),right=Math.min(r.right,window.innerWidth);
            check(bottom>top&&right>left,'screenshot target intersects actual viewport '+name);
            const hit=document.elementFromPoint((left+right)/2,Math.min(top+8,(top+bottom)/2));
            check(hit&&(hit===el||el.contains(hit)),'screenshot target not obstructed '+name);
            await globalThis.captureWaveRestoration?.(name);
        };
        const primary=host.querySelector('.wpb-rewrite-navigation .wpb-tabbar');
        const opaque=el=>{const c=getComputedStyle(el).backgroundColor;return c!=='transparent'&&!/^rgba\(.*,[ ]*0\)$/.test(c);};
        const paneBounds=pane.getBoundingClientRect(),navBounds=primary.getBoundingClientRect();
        check(getComputedStyle(pane).overflowY==='auto'&&
            getComputedStyle(document.documentElement).getPropertyValue('--wpb-theme-bg').trim()&&
            opaque(chrome)&&opaque(primary)&&navBounds.height>0&&
            (navBounds.top>=paneBounds.bottom-1||navBounds.right<=paneBounds.left+1),
            'production themed scroll, opaque chrome and separated navigation');
        const capturePrefix=crossCycle?'native-cross-peak':postPeak?'native-post-peak':'native-wave-restoration';
        await reveal(panel.querySelector('h3'),capturePrefix+'-review');
        const evidenceDetails=cards[0].querySelector('details');
        evidenceDetails.open=true;for(const e of evidenceDetails.querySelectorAll('details'))e.open=true;
        await reveal(evidenceDetails.querySelector('[data-wave-restoration-source]'),capturePrefix+'-exact-evidence');
        evidenceDetails.open=false;
        await reveal(ack,capturePrefix+'-consent-revoked');
        ack.click();(await wait(()=>button('Start reviewed workout'),'exact approval starts')).click();
        await wait(()=>host.querySelector('[data-row-id]'),'actual mounted issued workout');
        let w=await store.read();
        check(same(w.activeWorkout.rows.filter(r=>r.kind==='working').map(r=>({identity:r.identity,target:r.target})),expectedWorking)&&
            same(w.finishedWorkouts,before.finishedWorkouts)&&same(w.coachingReceipts,before.coachingReceipts),'exact issued working targets and immutable history');
        const issuedCold=await open();try{check(same(w,await issuedCold.read()),'active issuance cold replay');}finally{issuedCold.close();}
        root.unmount();root=null;
        const workoutId=w.activeWorkout.workoutId;
        const apply=async(type,extra={})=>{const a=w.activeWorkout,anchor=w.workoutClockAnchor;
            const r=await controller.event({expectedWorkspaceRevision:w.revision,today:request.today,
                clockSample:{timebaseId:anchor.timebaseId,wallMs:anchor.wallMs+1000,elapsedMs:anchor.elapsedMs+1000},
                event:{id:workoutId+':'+(a.revision+1),type,workoutId,expectedRevision:a.revision,at:a.lastEventAt+1000,...extra}});
            check(r.status==='training_ready','actual '+type+' '+JSON.stringify(r).slice(0,2000));w=await store.read();};
        for(const row of [...w.activeWorkout.rows])await apply('complete',{rowId:row.id,actual:{load:row.target.load,reps:row.target.reps,rir:row.target.rir,unit:row.target.unit}});
        await apply('finish');
        const finished=w.finishedWorkouts.find(x=>x.workoutId===workoutId),replay=restoreWorkout(finished),receipts=workoutReceipts(replay.state).receipts;
        check(replay.status==='session_ready'&&same(replay.state,finished)&&receipts.length===visit.exercises.length&&
            receipts.every(r=>w.coachingReceipts.some(x=>same(x,r)))&&same(w.finishedWorkouts.slice(0,before.finishedWorkouts.length),before.finishedWorkouts)&&
            same(w.coachingReceipts.slice(0,before.coachingReceipts.length),before.coachingReceipts),'exact completed receipts and immutable predecessors');
        const cold=await open();try{check(same(w,await cold.read()),'completed cold replay');}finally{cold.close();}
        return {actual:true,...(postPeak?{postPeak:true,exactPostPeakWording:true}:{}),...(crossCycle?{crossCycle:true,exactCycleDisclosure:true}:{}),sourceWorkouts:source.finishedWorkouts.length,restoredSlots:expected.length,exactSources:true,exactEquipment:true,exactTargets:true,registeredLabels:true,compactTargets:true,
            missingRefused:true,wrongRefused:true,revocation:true,actualIssuance:true,actualCompletion:true,exactReceipts:true,coldReplay:true,historyUnchanged:true};
    }finally{
        root?.unmount();host?.remove();disposeLayout?.();disposeMotion?.();ownedFixtureRoot?.remove();
        window.scrollTo(0,0);for(const h of handles)h.close();for(const c of connections)c.close();owner.release();
    }
}
