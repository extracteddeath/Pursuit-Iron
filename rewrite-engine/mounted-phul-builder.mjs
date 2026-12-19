import {createElement} from 'react';
import {createRoot} from 'react-dom/client';
import {createAppStorageOwnership} from '../modules/app-storage-ownership.js';
import {openBrowserWorkspaceStore} from './browser-workspace-store.mjs';
import {createBrowserTrainingController} from './browser-training-controller.mjs';
import {createTrainingScreenSession} from './browser-training-screen.mjs';
import {RewriteTrainingScreen} from './browser-training-view.mjs';
import {restoreWorkout} from './session-runtime.mjs';

export async function runMountedPhulBuilder({split='phul'}={}){
    if(!['phul','phat','five_three_one','texas'].includes(split))throw Error('Unsupported mounted method');
    const wave=split==='five_three_one',texas=split==='texas',percentage=wave||texas,title=wave?'Main-Lift Waves':texas?'Texas Method':split.toUpperCase(),count=texas?3:split==='phat'?5:4;
    const check=(condition,message)=>{if(!condition)throw Error(message);};
    const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
    const owner=createAppStorageOwnership(navigator.locks);
    await owner.acquire();
    const host=document.createElement('div');document.body.append(host);
    let store,root,serial=0,creation,start;
    const button=name=>[...host.querySelectorAll('button')].find(b=>b.textContent===name&&!b.disabled&&b.getClientRects().length);
    const wait=async(fn,label)=>{
        const until=performance.now()+15000;
        while(performance.now()<until){const hit=fn();if(hit)return hit;await new Promise(r=>setTimeout(r,25));}
        throw Error(label+' '+JSON.stringify({creation:creation?.reason,start:start?.reason,detail:start?.detail})+' '+host.innerText.slice(-1800));
    };
    const press=async name=>(await wait(()=>button(name),name)).click();
    const change=(field,value)=>{
        const proto=field.tagName==='SELECT'?HTMLSelectElement.prototype:HTMLInputElement.prototype;
        Object.getOwnPropertyDescriptor(proto,'value').set.call(field,value);
        field.dispatchEvent(new Event(field.tagName==='SELECT'?'change':'input',{bubbles:true}));
    };
    const field=label=>[...host.querySelectorAll('label')].find(el=>el.firstChild?.textContent===label)?.querySelector('input,select');
    const step=async n=>{
        (await wait(()=>host.querySelector('[data-builder-go-to="'+n+'"]:not(:disabled)'),'builder step '+n)).click();
        await wait(()=>host.querySelector('.wpb-rewrite-builder')?.dataset.builderStep===String(n),'selected step '+n);
    };
    const mount=controller=>{
        const session=createTrainingScreenSession(controller,{today:()=> '2026-12-01',newId:()=> 'mounted-phul-'+(++serial),
            clock:()=>({timebaseId:'phul-clock',elapsedMs:1000,wallMs:Date.UTC(2026,11,1,12)})});
        // Observe only requests made through the rendered controls.
        const observed={...session,async reviewCreatePlan(q){creation=await session.reviewCreatePlan(q);return creation;},
            async reviewStart(q){start=await session.reviewStart(q);return start;}};
        root=createRoot(host);root.render(createElement(RewriteTrainingScreen,{session:observed}));
    };
    try{
        store=await openBrowserWorkspaceStore({indexedDB,ownership:owner});
        check(await store.initializeEmpty({accepted:true}),'initialize synthetic fresh workspace');
        const controller=createBrowserTrainingController(store);
        const initial=await store.read();mount(controller);
        await press('Create your first plan');
        change(await wait(()=>field('Plan name'),'plan name'),title+' from split picker');
        await step(1);
        const picker=await wait(()=>field('Weekly split'),'weekly split');
        check([...picker.options].some(o=>o.value===split),title+' option present');
        change(picker,split);
        await wait(()=>picker.value===split&&field('Days per week')?.value===String(count),title+' selected frequency');
        await step(4);
        const anchors=[...host.querySelectorAll('[data-builder-strength-exposure]')].map(e=>e.dataset.builderStrengthExposure);
        check(same(anchors,texas?['d1:back_squat','d1:barbell_bench','d2:back_squat','d2:barbell_bench','d3:back_squat','d3:barbell_bench']:wave?['d1:barbell_ohp','d2:conventional_deadlift','d3:barbell_bench','d4:back_squat']:['d1:barbell_bench','d1:barbell_row','d2:back_squat','d2:rdl']),'editable anchors '+JSON.stringify(anchors));
        await step(6);await press('Review new plan');
        await wait(()=>host.querySelector('[data-settings-review]')&&button('Apply reviewed plan'),'plan preview');
        const preview=creation?.proposal?.plan;
        check(preview?.preferences.split===split&&preview.weeks.length===(texas?1:4),'review '+title+' plan');
        for(const week of preview.weeks){
            check(week.sessions.length===count,'exact '+title+' frequency');
            if(texas)check(week.sessions.every((d,i)=>d.exercises.filter(e=>e.prescription.percentageProtocol?.scheme==='texas'&&e.sets===[5,2,1][i]).length===2),'two canonical linked lifts per day');
            else if(wave)check(week.sessions.every(d=>d.exercises.filter(e=>e.prescription.percentageProtocol?.scheme==='531').length===1),'canonical main lift per day');
            else{
                check(week.sessions.slice(0,2).every(d=>d.exercises.some(e=>e.prescription.role==='primary_strength')),'first two power days');
                check(week.sessions.slice(2).every(d=>d.exercises.every(e=>e.prescription.role.startsWith('hypertrophy_'))),'remaining hypertrophy days');
            }
        }
        check(same(await store.read(),initial),'preview read only');
        await press('Apply reviewed plan');
        await wait(()=>!host.querySelector('[data-settings-review]')&&host.innerText.includes(title+' from split picker'),'plan saved');
        const saved=await store.read(),plan=saved.plans[0],day=plan.weeks[0].sessions[0];
        check(saved.plans.length===1&&same(plan.weeks,preview.weeks)&&saved.selectedTrainingPlanId===plan.id,'approved plan saved exactly');
        // Register synthetic stock with the gym owner, then reopen the saved plan.
        const gym={id:'phul-gym',label:'Fixture gym',active:true,equipment:plan.preferences.equipment,
            stocks:[{id:'stock',label:'Fixture stock',inventory:{kind:'grid',unit:'lb',minimum:5,maximum:200,increment:2.5}}],
            movements:(percentage?[...new Map(plan.weeks.flatMap(w=>w.sessions.flatMap(d=>d.exercises)).map(e=>[e.exerciseId,e])).values()]:day.exercises).map(e=>({exerciseId:e.exerciseId,defaultId:'fixture-'+e.exerciseId,
                variants:[{id:'fixture-'+e.exerciseId,label:'Fixture equipment',active:true,stockId:'stock',attachments:['none'],defaultAttachmentId:'none'}]}))};
        const request={operationId:'register-phul',expectedWorkspaceRevision:saved.revision,
            expectedRegistryRevision:saved.gymRegistry?.revision??0,defaultGymId:gym.id,gyms:[gym]};
        const gr=await controller.reviewGyms(request);
        check(gr.status==='gym_registry_review','gym owner '+gr.reason);
        const applied=await controller.saveGyms({request,review:gr,approval:{accepted:true,fingerprint:gr.approvalFingerprint}});
        check(applied.status==='gym_registry_update_ready','register stock '+applied.reason);
        root.unmount();root=null;mount(controller);
        if(percentage){
            const {navigateTrainingPage}=await import('./browser-ui-navigation-pilot.mjs');
            await navigateTrainingPage(document,'Program');
            for(let i=0;i<(texas?2:4);i++){
                await press(texas?'Load shared basis options':'Load initial basis options');
                const scope=await wait(()=>{const el=host.querySelector('[data-percentage-scope]');return el&&!el.disabled&&el.options.length>1?el:null;},'initial lift scope');
                change(scope,scope.options[1].value);
                const binding=await wait(()=>{const el=host.querySelector('[data-percentage-binding]');return el&&!el.disabled&&el.options.length>1?el:null;},'registered equipment');
                change(binding,binding.options[1].value);
                change(await wait(()=>host.querySelector('[data-percentage-load]:not(:disabled)'),'basis load'),'100');
                const before=await store.read();
                await press(texas?'Review initial shared basis':'Review initial percentage basis');
                const review=await wait(()=>host.querySelector('[data-initial-percentage-review]'),'basis review');
                check((texas?review.querySelectorAll('[data-reviewed-shared-slot]').length===3:review.querySelectorAll('[data-percentage-forecast-week]').length===4)&&same(before,await store.read()),'basis forecast read-only');
                await press('Apply reviewed settings');
                await wait(()=>host.querySelectorAll('[data-saved-percentage-basis]').length===(i+1)*(texas?3:1)&&!host.querySelector('[data-settings-review]'),'basis approved');
            }
            const based=await store.read();check(based.plans[0].trainingMaxBases.length===(texas?6:4)&&based.plans[0].trainingMaxBases.every(b=>b.load===100),'four exact reviewed bases');
            check(same(based.plans[0].weeks,plan.weeks)&&same(based.history,saved.history),'basis changes do not change plan or history');
            await navigateTrainingPage(document,'Home');
        }
        await press('Start workout');
        const prep=await wait(()=>host.querySelector('[data-scheduled-preparation]:not([hidden])'),'workout setup');
        for(const e of day.exercises){
            if(percentage&&e.prescription.percentageProtocol)continue;
            const input=await wait(()=>[...prep.querySelectorAll('[data-start-equipment-status="gym_binding_ready"] input')].find(f=>f.name===e.slotId&&!f.disabled),'registered slot '+e.slotId);
            change(input,'40');
        }
        const beforeIssue=await store.read();
        await press('Review prescribed sets');await wait(()=>button('Start reviewed workout'),'workout preview');
        check(start.status==='workout_start_review'&&same(await store.read(),beforeIssue),'review without issue');
        await press('Start reviewed workout');await wait(()=>host.querySelector('[data-workout-header]')&&host.querySelector('[data-row-id]'),'first issued logger');
        const issued=await store.read(),active=issued.activeWorkout,work=active.rows.filter(r=>r.kind==='working');
        const expected=day.exercises.flatMap(e=>Array(e.sets).fill(e.slotId));
        check(same(work.map(r=>r.identity.slotId),expected)&&work.length===(split==='phul'?19:expected.length)&&work.length>0,'exact first-day working rows');
        check(same(restoreWorkout(active).state,active)&&same(issued.history,beforeIssue.history),'issued replay and history');
        if(texas){const main=work.filter(r=>anchors.slice(0,2).includes(r.identity.slotId));check(main.length===10&&main.every(r=>r.target.load===90),'exact shared volume day loads');}
        if(wave){const main=work.filter(r=>r.identity.slotId===anchors[0]);check(same(main.map(r=>r.target.load),[65,75,85]),'exact main-lift loads');}
        return {split:plan.preferences.split,previewWeeks:preview.weeks.length,approvedPlan:plan.id,powerAnchors:anchors,
            firstDay:day.dayId,workingSets:work.length,registeredMovements:day.exercises.length,loggerMounted:true,exactReplay:true,...(texas?{reviewedBases:6,atomicGroups:2,mainWorkingSets:10,exactMainLoad:90}:wave?{reviewedBases:4,exactMainLoads:[65,75,85]}:{})};
    }finally{root?.unmount();store?.close();host.remove();owner.release();}
}
