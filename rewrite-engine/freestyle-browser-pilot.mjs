// Actual Chromium/IndexedDB mounted Freestyle acceptance, separate pristine
// fixture origin. No scheduled plan and no incumbent storage mutation.
export async function runFreestyleBrowserPilot(peakFixture=null){
    const {openBrowserWorkspaceStore}=await import('./browser-workspace-store.mjs');
    const {createAppStorageOwnership}=await import('../modules/app-storage-ownership.js');
    const {createBrowserTrainingController}=await import('./browser-training-controller.mjs');
    const {createTrainingScreenSession}=await import('./browser-training-screen.mjs');
    const {RewriteTrainingScreen}=await import('./browser-training-view.mjs');
    const {createElement}=await import('react'),{createRoot}=await import('react-dom/client');
    const {navigateTrainingPage}=await import('./browser-ui-navigation-pilot.mjs');
    const {readPresentationTheme,applyPresentationTheme}=await import('../modules/presentation-theme.js');
    const {nextWorkoutFocusRow}=await import('./pair-runtime.mjs');
    const {bodyweightBandsMovementMode:priorMovementMode}=await import('./bodyweight-bands-starter.mjs');
    const check=(x,m)=>{if(!x)throw Error(m);},same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
    function verifyChangedPrescription(details,source){
        if(source.reason!=='CHANGED_PRESCRIPTION_CONSERVATIVE_HOLD')return;
        const reductions=source.current.flatMap(target=>{
            const previous=source.previous.find(row=>row.position===target.position);
            return previous&&target.load<previous.load?[{position:target.position,from:previous.load,to:target.load}]:[];
        });
        const reason=details.querySelector('[data-issuance-reason]');
        const message=reductions.length?'The prescription changed. A lower registered load fits the reviewed capacity and new set targets.':
            'The set or rep prescription changed. Follow the reviewed weights and new targets.';
        check(reason?.dataset.issuanceReason===source.reason&&reason.textContent==='Load decision: '+message,'exact changed-prescription reason and explanation for '+source.slotId);
        const rows=[...details.querySelectorAll('[data-boundary-reduced-position]')];
        check(rows.length===reductions.length&&rows.every((row,index)=>{
            const {position,from,to}=reductions[index];
            return Number(row.dataset.boundaryReducedPosition)===position&&row.textContent==='Set '+position+' · '+from+' → '+to+' lb';
        }),'exact changed-prescription reductions for '+source.slotId);
    }
    const old=[localStorage.getItem('wpb:v1'),localStorage.getItem('wpb:live')],owner=createAppStorageOwnership(navigator.locks);
    await owner.acquire();
    const {installAppMotion}=await import('../modules/ui-motion.js'),{installNoticeLayout}=await import('../modules/ui-layout.js');
    let store,controller,session,root,host,disposeMotion,disposeLayout,ids=0,elapsed=0,lastStartReview,lastRoutineReview;
    const wall=peakFixture?Date.parse(peakFixture.date+'T15:00:00Z'):Date.now()-3600000,clock=()=>({wallMs:wall+elapsed,elapsedMs:elapsed,timebaseId:'freestyle-mounted'});
    const open=async()=>{store=await openBrowserWorkspaceStore({indexedDB,ownership:owner});controller=createBrowserTrainingController(store);
        session=createTrainingScreenSession(controller,{clock,today:()=>new Date(clock().wallMs).toISOString().slice(0,10),newId:()=> 'freestyle-ui-'+(peakFixture?.kind?'chain-'+peakFixture.weekIndex+'-':'')+(++ids)});};
    const unmount=()=>{root?.unmount();disposeLayout?.();disposeMotion?.();host?.remove();root=null;host=null;};
    const mount=()=>{host=document.createElement('div');host.id='root';document.body.append(host);
        applyPresentationTheme(readPresentationTheme(),{storage:{setItem(){}}});disposeMotion=installAppMotion(host);disposeLayout=installNoticeLayout(host);
        const mountedSession={...session,
            reviewFreestyleStart:async q=>{const r=await session.reviewFreestyleStart(q);if(r.status==='freestyle_issuance_review')lastStartReview=structuredClone(r);return r;},
            reviewFreestyleRoutineChange:async q=>{const r=await session.reviewFreestyleRoutineChange(q);if(r.status==='freestyle_routine_change_review')lastRoutineReview=structuredClone(r);return r;}};
        root=createRoot(host);root.render(createElement(RewriteTrainingScreen,{session:mountedSession}));};
    const wait=async(pred,msg)=>{const end=performance.now()+12000;while(performance.now()<end){
        const r=pred();if(r)return r;await new Promise(resolve=>setTimeout(resolve,20));}
        throw Error(msg+' '+host?.textContent?.slice(-4500));};
    const idle=()=>wait(()=>host?.querySelector('main[aria-busy="false"]'),'screen settles');
    const button=selector=>wait(()=>host?.querySelector(selector+':not(:disabled)'),'enabled '+selector);
    const click=async selector=>{(await button(selector)).click();};
    const field=(el,value)=>{const proto=el instanceof HTMLSelectElement?HTMLSelectElement.prototype:HTMLInputElement.prototype;
        Object.getOwnPropertyDescriptor(proto,'value').set.call(el,String(value));el.dispatchEvent(new Event(el instanceof HTMLSelectElement?'change':'input',{bubbles:true}));};
    const capture=async name=>{await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));if(typeof window.captureFreestyle==='function')await window.captureFreestyle(name);};
    const activeRows=()=>[...host.querySelectorAll('[data-row-id]')];
    async function logOne(delta=100000,observed=null){
        await idle();
        const before=await store.read(),row=nextWorkoutFocusRow(before.activeWorkout);
        check(row,'pending actual row');
        const node=await wait(()=>activeRows().find(n=>n.dataset.rowId===row.id&&n.dataset.rowStatus==='pending'&&!n.closest('[hidden]')),'visible active row');
        const form=node.querySelector('form');check(form,'actual set form');
        const reps=observed?.reps??row.target.reps+1,rir=observed?.rir??row.target.rir;
        form.elements.load.value=String(row.target.load);form.elements.reps.value=String(reps);form.elements.rir.value=rir===null?'':String(rir);
        elapsed+=delta;form.requestSubmit();
        await wait(()=>activeRows().find(n=>n.dataset.rowId===row.id)?.dataset.rowStatus==='performed','actual performed');
        await idle();
        const saved=await store.read(),actual=saved.activeWorkout.rows.find(r=>r.id===row.id);
        check(actual.actual.reps===reps&&actual.actual.load===row.target.load,'exact actual persisted');
        return saved;
    }
    async function finish(){
        await click('[data-workout-header-control="finish"]');
        await wait(()=>host.querySelector('[data-workout-completion]'),'completion mounted');await idle();
        return store.read();
    }
    async function prepareRecap(el,expected){
        check(el,'recap available');el.open=true;
        check(el.querySelectorAll('[data-recap-line]')[expected.index].textContent===expected.text,'exact recap totals');
        el.querySelector('[data-recap-prepare]').click();
        const a=await wait(()=>el.querySelector('[data-recap-download]'),'actual prepared recap');
        const png=await(await fetch(a.href)).blob(),bitmap=await createImageBitmap(png);
        check(png.type==='image/png'&&bitmap.width===1080&&bitmap.height>=900,'PNG generated');bitmap.close();
        const actions=el.querySelector('.wpb-rewrite-recap-actions'),bounds=actions?.getBoundingClientRect();
        const controls=[...actions?.querySelectorAll('a,button')??[]].map(node=>{
            const r=node.getBoundingClientRect();return {label:node.textContent.trim(),width:r.width,height:r.height,
                contained:r.left>=bounds.left-1&&r.right<=bounds.right+1};
        });
        check(!!actions&&controls.length>=2&&controls.every(x=>x.width>=47.9&&x.height>=47.9&&x.contained),'recap action touch geometry '+JSON.stringify(controls));
        check(a.hasAttribute('download')&&!el.querySelector('[data-recap-prepare]')&&controls[0].label==='Download image','single primary export action and native download');
        const privacy=el.querySelector('.wpb-rewrite-recap-privacy'),privacyHeight=privacy.getBoundingClientRect().height;
        check(privacyHeight>=47.9,'recap privacy touch target');
        const style=getComputedStyle(a);
        const lum=color=>{
            const rgb=color.match(/[\d.]+/g)?.slice(0,3).map(Number);
            check(rgb?.length===3,'computed recap color '+color);
            return rgb.map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((n,v,i)=>n+v*[.2126,.7152,.0722][i],0);
        };
        const fg=lum(style.color),bg=lum(style.backgroundColor),contrast=(Math.max(fg,bg)+.05)/(Math.min(fg,bg)+.05);
        check(contrast>=4.5&&Number(style.opacity)===1,'native primary recap download AA contrast '+JSON.stringify({contrast,fg:style.color,bg:style.backgroundColor,opacity:style.opacity}));
        console.log('M3E_RECAP_EXPORT_GEOMETRY',JSON.stringify({actual:true,kind:el.dataset.rewriteRecap,width:window.innerWidth,controls,privacyHeight,nativeDownload:true,exactPng:true,contrast}));
        if(expected.capture){el.querySelector('[data-recap-ready]').scrollIntoView({block:'center',behavior:'instant'});await capture(expected.capture);}
        el.querySelector('[data-recap-discard]').click();await wait(()=>!el.querySelector('[data-recap-ready]')&&el.querySelector('[data-recap-prepare]'),'recap discarded and prepare restored');
    }
        // Side-view projections use fixed supports and connected segments.
        const auditBarbellFigures=async baseline=>{
            const cases=[
                ['barbell_bench','barbell_bench','flat-bench','bench-rack',[['bench-upper',26],['bench-forearm',26]]],
                ['back_squat','barbell_rack','squat-foot','squat-rack',[['squat-shin',34],['squat-thigh',34],['squat-trunk',42]]],
                ...['conventional_deadlift','rdl'].map(id=>[id,'barbell','lift-foot',null,[['lift-shin',34],['lift-thigh',34],['lift-back',42],['lift-arm',50]]]),
                ['barbell_ohp','barbell_rack','press-stance','press-rack',[['press-upper',24],['press-forearm',24]]]
            ];
            const illustrated=['db_curl','cable_curl','db_lateral_raise','cable_lateral_raise','cable_triceps',
                'db_rdl','db-floor-press','incline_db_press','pullup','db_calf_raise',...cases.map(([id])=>id)].sort();
            const ids=()=>[...host.querySelectorAll('.wpb-library [data-exercise-id]')].map(e=>e.dataset.exerciseId).sort();
            const filter='[data-library-saved-filters] select';
            const restoredRow=async id=>wait(()=>{
                const row=host.querySelector('.wpb-library [data-exercise-id="'+id+'"]');
                if(!row||document.activeElement!==row)return false;
                const r=row.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
                return r.width>0&&r.height>0&&x>=0&&x<innerWidth&&y>=0&&y<innerHeight&&row.contains(document.elementFromPoint(x,y));
            },'return to visible focused exercise '+id);
            const list=await button(filter),before=ids();
            field(list,'illustrated');
            await wait(()=>same(ids(),illustrated),'only exact illustrated movements');
            list.scrollIntoView({block:'center'});await capture('exercise-offline-illustrations');
            const search=await button('input[aria-label="Search exercises"]');
            field(search,'deadlift');
            await wait(()=>same(ids(),['conventional_deadlift','db_rdl','rdl']),'search within illustrated movements');
            field(search,'');
            await wait(()=>same(ids(),illustrated),'clear illustration search');
            for(const [id,equipment,support,rackId,segments] of cases){
                const motion=id;
                await click('[data-exercise-id="'+id+'"]');
                const panel=await wait(()=>host.querySelector('[data-exercise-illustration="'+id+'"]'),'exact barbell figure '+id);
                check(!panel.querySelector('svg')&&host.querySelector('[data-exercise-form-reference="'+id+'"] [data-exercise-form-link]'),'external resource default '+id);
                await click('[data-figure-toggle]');
                const drawing=await wait(()=>panel.querySelector('[data-figure-motion="'+motion+'"]'),'actual barbell drawing '+id);
                const part=name=>drawing.querySelector('[data-figure-'+name+']');
                const fixed=part(support),rack=rackId&&part(rackId),weight=part('barbell-end'),first=part(segments[0][0]);
                check(drawing.dataset.figurePhase==='0.000'&&drawing.dataset.figureEquipment===equipment&&fixed&&(!rackId||rack)&&weight&&
                    segments.every(([name])=>part(name))&&!drawing.querySelector('[data-figure-dumbbell],[data-figure-cable]'),'exact apparatus '+id);
                const coords=(node,attr='d')=>node.getAttribute(attr).match(/-?[0-9.]+(?:e[+-]?[0-9]+)?/gi).map(Number);
                const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
                const initial={fixed:fixed.getAttribute('d'),rack:rack?.getAttribute('d'),first:first.getAttribute('d'),weight:weight.getAttribute('transform')};
                const geometry=()=>{
                    const at=coords(weight,'transform'),phase=Number(drawing.dataset.figurePhase);
                    check(fixed.getAttribute('d')===initial.fixed&&rack?.getAttribute('d')===initial.rack,'fixed support and rack '+id);
                    let joint;
                    for(const [name,length] of segments){
                        const line=coords(part(name)),end=line.slice(2);
                        check(Math.abs(distance(line,end)-length)<.01&&(!joint||distance(joint,line)<.01),'fixed connected limb '+name);
                        joint=end;
                    }
                    if(id==='back_squat')check(distance(at,[joint[0]-5,joint[1]])<.01,'squat bar remains at shoulder');
                    else check(distance(at,joint)<.01,'bar stays in hand '+id);
                    if(id==='barbell_bench'){
                        const arm=coords(part('bench-forearm'));
                        check(Math.abs(arm[0]-arm[2])<.01,'bench forearm vertical');
                    }else if(id==='barbell_ohp'){
                        check(distance(coords(fixed).slice(-2),coords(first))<.01,'shoulder anchored to torso');
                        if(phase===0)check(at[0]>115&&at[1]>65,'press begins in front of shoulder');
                        if(phase===1)check(Math.abs(at[0]-98)<.1&&at[1]<24,'press ends above shoulder');
                    }else if(!rackId){
                        check(at[0]===105&&distance(coords(fixed).slice(2),coords(first))<.01,'vertical bar and fixed ankle '+id);
                        if(id==='rdl')check(at[1]<127&&((phase!==0||at[1]<91)&&(phase!==1||at[1]>120)),'Romanian lift starts standing and never touches floor');
                        else check((phase!==0||Math.abs(at[1]+14.5-156)<1)&&(phase!==1||at[1]<91),'conventional lift from floor to standing');
                    }
                };
                geometry();drawing.scrollIntoView({block:'center'});await capture('exercise-'+motion+'-start');
                await click('[data-figure-end]');await wait(()=>drawing.dataset.figurePhase==='1.000','barbell endpoint '+id);geometry();
                check(first.getAttribute('d')!==initial.first&&weight.getAttribute('transform')!==initial.weight,'actual bar and limb movement '+id);
                drawing.scrollIntoView({block:'center'});await capture('exercise-'+motion+'-end');
                await click('[data-figure-play]');await wait(()=>Number(drawing.dataset.figurePhase)>.25&&Number(drawing.dataset.figurePhase)<.75,'barbell animation '+id);geometry();
                await click('[data-figure-play]');await wait(()=>panel.querySelector('[data-figure-play]')?.getAttribute('aria-pressed')==='false','barbell pause');
                const held=drawing.dataset.figurePhase;await new Promise(resolve=>setTimeout(resolve,120));check(drawing.dataset.figurePhase===held,'barbell stable pause');
                await click('[data-figure-play]');
                await wait(()=>drawing.dataset.figurePhase!==held,'barbell resumes '+id);
                const resumed=Number(drawing.dataset.figurePhase);
                check(resumed>0&&resumed<Number(held)&&Number(held)-resumed<.4,'resume from visible pose toward start '+id);
                await window.setFreestyleReducedMotion(true);await wait(()=>panel.querySelector('[data-figure-reduced-motion]')&&!panel.querySelector('[data-figure-play]'),'barbell reduced motion');
                await click('[data-figure-start]');await wait(()=>drawing.dataset.figurePhase==='0.000','barbell reduced static pose');
                await window.setFreestyleReducedMotion(false);await wait(()=>panel.querySelector('[data-figure-play]')?.getAttribute('aria-pressed')==='false','barbell no autoplay');
                check(same(baseline,await store.read()),'barbell figure is read-only '+id);
                (await wait(()=>[...host.querySelectorAll('button')].find(b=>b.textContent==='Back to exercises'&&!b.disabled),'back after barbell '+id)).click();
                await wait(()=>host.querySelector(filter)?.value==='illustrated'&&same(ids(),illustrated),'illustration filter retained after '+id);
                await restoredRow(id);
            }
            // The incline dumbbell reference must not be a renamed flat
            // bench, floor press, Smith press, or inferred personal variant.
            const inclineId='incline_db_press';
            await click('[data-exercise-id="'+inclineId+'"]');
            const incline=await wait(()=>host.querySelector('[data-exercise-illustration="'+inclineId+'"]'),'exact incline dumbbell reference');
            check(!incline.querySelector('svg')&&host.querySelector('[data-exercise-form-reference="'+inclineId+'"] [data-exercise-form-link]'),'incline video remains default');
            await click('[data-figure-toggle]');
            const drawing=await wait(()=>incline.querySelector('[data-figure-motion="'+inclineId+'"]'),'actual incline drawing');
            const part=name=>drawing.querySelector('[data-figure-'+name+']');
            const coords=(node,attr='d')=>node.getAttribute(attr).match(/-?[0-9.]+(?:e[+-]?[0-9]+)?/gi).map(Number);
            const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
            const back=part('incline-backrest'),seat=part('incline-seat'),body=part('incline-body'),upper=part('incline-upper'),forearm=part('incline-forearm'),weight=part('dumbbell');
            check(back&&seat&&body&&upper&&forearm&&weight&&drawing.dataset.figureEquipment==='dumbbell_bench'&&drawing.dataset.figurePhase==='0.000'&&!drawing.querySelector('[data-figure-barbell-end],[data-figure-flat-bench],[data-figure-cable]'),'exact incline apparatus');
            const initial={back:back.getAttribute('d'),seat:seat.getAttribute('d'),body:body.getAttribute('d'),weight:weight.getAttribute('transform')};
            const geometry=()=>{
                const a=coords(upper),b=coords(forearm),w=coords(weight,'transform'),support=coords(back),torso=coords(body);
                check(back.getAttribute('d')===initial.back&&seat.getAttribute('d')===initial.seat&&body.getAttribute('d')===initial.body,'fixed incline support and torso');
                check(Math.abs(Math.atan2(support[3]-support[1],support[2]-support[0])*180/Math.PI-30)<.01,'exact thirty-degree schematic');
                check(dist(a,torso)<.01&&Math.abs(dist(a,a.slice(2))-26)<.01&&dist(a.slice(2),b)<.01&&Math.abs(dist(b,b.slice(2))-26)<.01&&dist(b.slice(2),w)<.01,'incline connected fixed-length arm and exact dumbbell grip');
                check(Math.abs(b[0]-b[2])<.01,'incline forearm remains vertical');
            };
            geometry();drawing.scrollIntoView({block:'center'});await capture('exercise-incline-db-press-start');
            await click('[data-figure-end]');await wait(()=>drawing.dataset.figurePhase==='1.000','incline end pose');geometry();
            check(weight.getAttribute('transform')!==initial.weight,'incline weight changes position');
            drawing.scrollIntoView({block:'center'});await capture('exercise-incline-db-press-end');
            await click('[data-figure-play]');await wait(()=>Number(drawing.dataset.figurePhase)>.25&&Number(drawing.dataset.figurePhase)<.75,'incline actual animation');geometry();
            await window.setFreestyleReducedMotion(true);await wait(()=>incline.querySelector('[data-figure-reduced-motion]')&&!incline.querySelector('[data-figure-play]'),'incline reduced motion');
            await click('[data-figure-start]');await wait(()=>drawing.dataset.figurePhase==='0.000','incline static start');geometry();
            await window.setFreestyleReducedMotion(false);await wait(()=>incline.querySelector('[data-figure-play]')?.getAttribute('aria-pressed')==='false','incline no autoplay');
            check(same(baseline,await store.read()),'incline figure immutable');
            (await wait(()=>[...host.querySelectorAll('button')].find(b=>b.textContent==='Back to exercises'&&!b.disabled),'back after incline')).click();
            await wait(()=>host.querySelector(filter)?.value==='illustrated'&&same(ids(),illustrated),'incline filter retained');
            await restoredRow(inclineId);
            await click('[data-library-clear-filters]');
            await wait(()=>host.querySelector(filter)?.value==='all'&&same(ids(),before),'restore original exercise list');
            for(const id of ['machine_ohp','paused_bench','incline_smith']){
                await click('[data-exercise-id="'+id+'"]');
                await wait(()=>host.querySelector('[data-library-exercise-detail="'+id+'"]'),'unsupported figure variant '+id);
                check(!host.querySelector('[data-exercise-illustration]')&&host.querySelector('[data-exercise-form-reference="'+id+'"] [data-exercise-form-link]')&&same(baseline,await store.read()),'unsupported variant never guessed and history immutable');
                (await wait(()=>[...host.querySelectorAll('button')].find(b=>b.textContent==='Back to exercises'&&!b.disabled),'back after '+id)).click();
                await restoredRow(id);
            }
            check(same(baseline,await store.read()),'library return focus preserves exact workspace');
            return {libraryReturnFocus:true,exactInclineDumbbellPress:true,inclineFixedSupport:true,inclineFixedLengths:true,inclineAnimation:true,inclineReducedMotion:true,exactBarbellBench:true,benchFixedSupport:true,benchFixedLengths:true,benchAnimation:true,exactBackSquat:true,squatFixedFoot:true,squatFixedLengths:true,squatBarContact:true,squatAnimation:true,barbellReducedMotion:true,barbellImmutable:true,variantNotGuessed:true,exactConventionalDeadlift:true,exactRomanianDeadlift:true,exactOverheadPress:true,barbellResume:true,illustrationFilter:true,supported:illustrated.length};
        };
    try{
        await open();check(await store.initializeEmpty({accepted:true}),'fresh workspace');
        let focusedFigureEvidence=null;
        if(peakFixture?.kind==='barbell-figures'){
            const baseline=await store.read();mount();await idle();await navigateTrainingPage(document,'Exercises');await idle();
            focusedFigureEvidence=await auditBarbellFigures(baseline);
            unmount();store.close();await open();
        }
        if(peakFixture?.kind&&!focusedFigureEvidence){
            const {fingerprint}=await import('./plan-operations.mjs'),{calendarToday}=await import('./training-calendar.mjs'),
                {restoreWorkout,workoutReceipts}=await import('./session-runtime.mjs'),{resolveLoadInventory}=await import('./load-inventory.mjs');
            const {workspace,planId,kind,weekIndex}=peakFixture,plan=workspace.plans.find(p=>p.id===planId),week=plan.weeks[weekIndex],empty=await store.read();
            const expected=kind==='advanced'?[163,163,160,157,165,159,160,107,87]:[131,133,130,130];
            check(week&&plan.weeks.length===expected.length&&(workspace.finishedWorkouts?.length??0)===weekIndex*6,'exact chain predecessor count');
            const {EXERCISES}=await import('../modules/next-engine/exercise-db.js');
            check(await store.compareAndSwapRestore({revision:empty.revision,fingerprint:await fingerprint(empty)},workspace),'restore isolated chain checkpoint');
            const reopen=async()=>{unmount();store.close();await open();await session.select(planId);mount();await idle();};
            const named=async name=>(await wait(()=>[...host.querySelectorAll('button')].find(b=>b.textContent===name&&!b.disabled),name)).click();
            const startForm=async loads=>{
                await navigateTrainingPage(document,'Home');await idle();await named('Start workout');
                const row=await wait(()=>host.querySelector('[data-start-equipment-slot]'),'equipment bindings');await idle();
                const form=row.closest('form');for(const c of loads){const field=form.elements.namedItem(c.slotId);check(field,'exact calibration field');field.value=String(c.load);}
                form.requestSubmit();
            };
            const exactIdentity=(a,b)=>['exerciseId','slotId','gymId','equipmentInstanceId','attachmentId'].every(k=>a?.[k]===b?.[k]);
            const prefix='chain-'+kind+'-week-'+(weekIndex+1),days=[];
            let stockReviewed=false;
            for(const [index,day] of week.sessions.entries()){
                if(index)elapsed+=86400000;await reopen();await navigateTrainingPage(document,'Home');await idle();
                let before=await store.read(),sc=await session.read();
                check(sc.view.nextSession.weekId===week.id&&sc.view.nextSession.session.dayId===day.dayId,'exact next chain day');
                const today=sc.view.calendar.today,heading=host.querySelector('[data-home-calendar-date]');
                check(heading?.dataset.homeCalendarDate===today&&heading.textContent===new Date(today+'T00:00:00Z').toLocaleDateString(undefined,{weekday:'long',month:'long',day:'numeric',timeZone:'UTC'}),'Today heading matches canonical calendar');

                const sets=day.exercises.reduce((n,e)=>n+e.sets,0);
                check(Number((await wait(()=>host.querySelector('[data-game-plan-working-sets]'),'exact Home working dose')).dataset.gamePlanWorkingSets)===sets,'Home exact chain dose');
                const bindings=await session.reviewEquipment({selections:[]});
                check(bindings.status==='screen_equipment_review'&&bindings.bindings.length===day.exercises.length,'exact equipment review');
                const refs=new Map(),calibrations=[];
                for(const e of day.exercises){
                    const binding=bindings.bindings.find(b=>b.slotId===e.slotId)?.review?.binding;check(binding,'registered chain binding');
                    const identity={...binding,exerciseId:e.exerciseId};
                    const prior=(before.coachingReceipts??[]).filter(r=>r.planId===planId&&r.dayId===day.dayId&&r.verified===true&&r.completed===true&&exactIdentity(r.identity,identity)).sort((a,b)=>b.completedAt-a.completedAt)[0];
                    if(prior)refs.set(e.slotId,prior);
                    else{
                        const gym=before.gymRegistry.gyms.find(g=>g.id===binding.gymId),movement=gym.movements.find(m=>m.exerciseId===e.exerciseId),variant=movement.variants.find(v=>v.id===binding.equipmentInstanceId);
                        calibrations.push({slotId:e.slotId,load:variant.stockId==='barbell'?100:25,...(e.prescription.strengthScheme?{kind:'initial_top_set'}:{})});
                    }
                }
                if(kind==='advanced'&&weekIndex===8&&index===0){
                    await startForm(calibrations);
                    await wait(()=>host.textContent.includes('at least 10.5 lb')&&host.textContent.includes('at most 14.64 lb')&&host.textContent.includes('10 lb and 15 lb')&&host.textContent.includes('Workout not started'),'chain stock refusal');await idle();
                    check(same(before,await store.read()),'refusal immutable');
                    const refusal=await wait(()=>{
                const n=host.querySelector('[data-start-load-issue]'),rect=n?.getBoundingClientRect();
                return n&&n.textContent.includes('at least 10.5 lb')&&n.textContent.includes('Workout not started')&&document.activeElement===n&&rect.top>=0&&rect.bottom<=window.innerHeight?n:null;
            },'automatically focused visible inline refusal status');
                    refusal.scrollIntoView({block:'center',behavior:'instant'});await capture(prefix+'-stock-refusal');
                    await navigateTrainingPage(document,'Gyms');await idle();
                    const select=await wait(()=>host.querySelector('[data-gym-select]'),'gym selector');field(select,before.gymRegistry.defaultGymId);
                    await click('[data-gym-section="loads"]');
                    const editor=await wait(()=>host.querySelector('[data-stock-editor="external"]'),'registered external stock');editor.open=true;
                    const increment=[...editor.querySelectorAll('label')].find(n=>n.textContent==='Increment').querySelector('input');
                    check(increment.value==='5','original stock');field(increment,2.5);
                    await named('Review gym changes');await wait(()=>host.querySelector('[data-gym-review]'),'separate gym consent');await idle();
                    check(same(before,await store.read()),'review immutable');host.querySelector('[data-gym-review]').scrollIntoView({block:'center',behavior:'instant'});await capture(prefix+'-stock-review');
                    await named('Apply reviewed gym changes');await idle();
                    const revised=await store.read();
                    check(revised.gymRegistry.revision===before.gymRegistry.revision+1&&same(revised.plans,before.plans)&&same(revised.finishedWorkouts,before.finishedWorkouts)&&same(revised.coachingReceipts,before.coachingReceipts),'stock update exact predecessor continuity');
                    before=revised;stockReviewed=true;await reopen();sc=await session.read();
                }
                const proposal=await session.reviewStart({workspaceRevision:sc.workspaceRevision,selections:[],calibrations});
                check(proposal.status==='workout_start_review'&&same(before,await store.read()),'independent exact review '+JSON.stringify({reason:proposal.reason,detail:proposal.detail}).slice(0,5000));
                check(proposal.rows.filter(r=>r.kind==='working').length===sets,'exact reviewed dose');
                const registered=await session.reviewEquipment({selections:[]});
                for(const row of proposal.rows){
                    const binding=registered.bindings.find(b=>b.slotId===row.identity.slotId)?.review?.binding;
                    check(binding&&['gymId','equipmentInstanceId','attachmentId'].every(k=>binding[k]===row.identity[k])&&resolveLoadInventory(binding.inventory).loads.includes(Math.round(row.target.load*100))&&row.target.unit===binding.inventory.unit,'exact registered row stock');
                }
                for(const e of day.exercises){
                    const d=proposal.reviews.find(r=>r.slotId===e.slotId),prior=refs.get(e.slotId);
                    check(d,'exact reviewed movement');
                    if(prior){
                        const proof=d.performanceReference;
                        check(d.referenceId===prior.receiptId&&proof?.receiptId===prior.receiptId&&proof.completedAt===prior.completedAt&&proof.unit===prior.unit&&same(proof.previousPrescription,prior.strengthScheme??prior.progressionContext)&&same(proof.actualSets,[...prior.sets].sort((a,b)=>a.position-b.position).map(s=>({position:s.position,load:s.load,reps:s.reps,rir:s.rir,...(s.strengthSetKind?{strengthSetKind:s.strengthSetKind}:{})}))),'exact same-day prior proof '+e.slotId);
                    }else check(!d.referenceId&&!d.performanceReference,'new slot isolated '+e.slotId);
                }
                await startForm(calibrations);await wait(()=>host.querySelector('[data-preview-row]'),'mounted chain review');await idle();
                check(same([...host.querySelectorAll('[data-preview-row]')].map(n=>n.dataset.previewRow),proposal.rows.map(r=>r.id))&&same(before,await store.read()),'exact mounted review rows');
                for(const [slot,prior] of refs){
                    const details=host.querySelector('[data-prescription-explanation="'+slot+'"]');check(details,'mounted explanation');details.open=true;
                    const rows=[...details.querySelectorAll('[data-performance-reference-position]')];
                    const decision=proposal.reviews.find(r=>r.slotId===slot),proof=decision.performanceReference;
                    const movement=EXERCISES.find(e=>e.id===prior.identity.exerciseId);
                    check(rows.length===proof.actualSets.length&&rows.every((n,i)=>{
                        const p=proof.actualSets[i],name=p.strengthSetKind==='top'?'Top set':p.strengthSetKind==='backoff'?'Back-off set '+p.position:'Set '+p.position;
                        const expected=name+' · '+p.load+' '+(proof.loadingMode==='bodyweight'?'added ':'')+proof.unit+(priorMovementMode(movement)==='external_load'?' nominal resistance':'')+' × '+p.reps+(p.rir===null?'':' @ '+p.rir+' RIR');
                        return Number(n.dataset.performanceReferencePosition)===p.position&&n.textContent===expected;
                    })&&details.querySelector('[data-issuance-reason]')?.dataset.issuanceReason===decision.reason,'mounted exact prior rows');
                    if(stockReviewed&&index===0&&slot==='d1:neutral_pulldown'){
                        check(details.querySelector('[data-issuance-reason]')?.textContent.includes('lower registered load')&&[...details.querySelectorAll('[data-boundary-reduced-position]')].length===3&&[...details.querySelectorAll('[data-boundary-reduced-position]')].every((n,i)=>Number(n.dataset.boundaryReducedPosition)===i+1&&n.textContent.includes('15 → 12.5 lb')),'exact three reduced loads and accurate explanation');
                        details.scrollIntoView({block:'center',behavior:'instant'});await capture(prefix+'-reduced-pullover');
                    }
                    if(index===0&&slot===[...refs.keys()][0]){details.scrollIntoView({block:'center',behavior:'instant'});await capture(prefix+'-prior');}details.open=false;
                }
                if(stockReviewed&&index===0){
                    const pulley=proposal.rows.filter(r=>r.identity.slotId==='d1:neutral_pulldown'&&r.kind==='working');
                    check(pulley.length===4&&pulley.every(r=>r.target.load===12.5),'exact reviewed recovery load');
                }
                await named('Start reviewed workout');await wait(()=>host.querySelector('[data-workout-exercise-heading]'),'original logger');await idle();
                const active=(await store.read()).activeWorkout;
                check(active.issuance.planId===planId&&active.issuance.weekId===week.id&&active.issuance.dayId===day.dayId&&same(active.rows.map(r=>({id:r.id,target:r.issuedTarget,identity:r.identity})),proposal.rows.map(r=>({id:r.id,target:r.target,identity:r.identity})))&&host.querySelector('[data-workout-lineup-trigger]')&&host.querySelector('[data-workout-navigation]'),'original logger exact reviewed issuance');
                if(index===0)await capture(prefix+'-logger');
                for(let i=0;i<active.rows.length;i++){
                    const row=nextWorkoutFocusRow((await store.read()).activeWorkout),recorded=await logOne(300000,{reps:row.target.reps,rir:row.target.rir});
                    if(!index&&!i){await reopen();await wait(()=>host.querySelector('[data-workout-exercise-heading]'),'active cold replay');check(same(recorded,await store.read()),'active snapshot retained');}
                }
                const done=await finish(),snapshot=done.finishedWorkouts.at(-1),replayed=restoreWorkout(snapshot),derived=workoutReceipts(snapshot),receipts=done.coachingReceipts.filter(r=>r.workoutId===active.workoutId);
                check(snapshot.workoutId===active.workoutId&&snapshot.rows.every(r=>r.status==='performed'&&['load','reps','rir','unit'].every(k=>r.actual[k]===r.issuedTarget[k]))&&replayed.status==='session_ready'&&same(replayed.state,snapshot)&&derived.status==='receipts_ready'&&same(derived.receipts,receipts)&&receipts.length===day.exercises.length,'exact actual and replay-derived receipts');
                check(same(done.finishedWorkouts.slice(0,-1),before.finishedWorkouts??[])&&same(done.coachingReceipts.slice(0,before.coachingReceipts?.length??0),before.coachingReceipts??[])&&same(done.gymRegistry,before.gymRegistry)&&same(done.plans.find(p=>p.id===planId).weeks.map(w=>w.sessions),plan.weeks.map(w=>w.sessions)),'immutable chain predecessors and prescriptions');
                await click('[data-workout-completion-history]');await idle();
                const history=await wait(()=>host.querySelector('[data-history-workout="'+active.workoutId+'"]'),'actual History');
                check(history.querySelectorAll('[data-history-row]').length===snapshot.rows.length,'all original rows');
                if(index===0){const detail=history.querySelector('[data-history-recorded-rows]');detail.open=true;detail.scrollIntoView({block:'start',behavior:'instant'});await capture(prefix+'-history');}
                days.push({dayId:day.dayId,workingSets:sets,receipts:receipts.length,exactReferences:refs.size,calibrations:calibrations.length});
            }
            const completed=await store.read();await reopen();check(same(completed,await store.read()),'exact cold week replay');
            const current=completed.plans.find(p=>p.id===planId),totalSets=completed.finishedWorkouts.flatMap(w=>w.rows.filter(r=>r.kind==='working')).length;
            const date=new Date(Date.UTC(2026,11,1+7*(weekIndex+1))).toISOString().slice(0,10),next=calendarToday(current,date).next;
            check(current.weeks[weekIndex].status==='completed'&&completed.finishedWorkouts.length===(weekIndex+1)*6&&totalSets===expected.slice(0,weekIndex+1).reduce((a,b)=>a+b,0)&&days.reduce((a,b)=>a+b.workingSets,0)===expected[weekIndex],'exact cumulative completed dose');
            check(same(completed.history,workspace.history)&&same(current.constructionRecipe,plan.constructionRecipe)&&same(current.weeks.map(w=>w.sessions),plan.weeks.map(w=>w.sessions)),'unchanged archive and construction');
            check(weekIndex===expected.length-1?next===null:next?.weekId===plan.weeks[weekIndex+1].id&&next.dayId==='d1','exact next or terminal calendar');
            await navigateTrainingPage(document,'Home');await idle();await capture(prefix+'-next');
            return {workspace:completed,evidence:{actual:true,exactStock:true,exactPrior:true,independentReview:true,originalLogger:true,history:true,coldReplay:true,immutable:true,datesConsistent:true,kind,week:weekIndex+1,mountedWorkouts:6,workingSets:expected[weekIndex],totalWorkouts:completed.finishedWorkouts.length,totalWorkingSets:totalSets,totalReceipts:completed.coachingReceipts.length,stockReviewed,terminalCalendar:next===null,days}};
        }
        if(peakFixture&&!focusedFigureEvidence){
            const {fingerprint}=await import('./plan-operations.mjs');
            const empty=await store.read(),{workspace,prior,planId,calibrations}=peakFixture;
            check(workspace.finishedWorkouts.length===48&&workspace.coachingReceipts.length===300,'48 verified fixture predecessors');
            check(await store.compareAndSwapRestore({revision:empty.revision,fingerprint:await fingerprint(empty)},workspace),'initialize isolated peak checkpoint');
            const reopen=async()=>{unmount();store.close();await open();await session.select(planId);mount();await idle();};
            const named=async name=>(await wait(()=>[...host.querySelectorAll('button')].find(b=>b.textContent===name&&!b.disabled),name)).click();
            const reviewWorkout=async(startingLoads=calibrations)=>{
                await navigateTrainingPage(document,'Home');await idle();await named('Start workout');
                const row=await wait(()=>host.querySelector('[data-start-equipment-slot]'),'equipment bindings');
                await idle();const form=row.closest('form');
                for(const c of startingLoads)form.elements.namedItem(c.slotId).value=String(c.load);
                form.requestSubmit();
            };
            await reopen();await reviewWorkout();
            await wait(()=>host.textContent.includes('at least 10.5 lb')&&host.textContent.includes('at most 14.64 lb')&&host.textContent.includes('10 lb and 15 lb')&&host.textContent.includes('Workout not started'),'original-stock refusal');await idle();
            check(same(await store.read(),workspace),'refused review leaves workspace intact');
            const refusal=await wait(()=>{
                const n=host.querySelector('[data-start-load-issue]'),rect=n?.getBoundingClientRect();
                return n&&n.textContent.includes('at least 10.5 lb')&&n.textContent.includes('Workout not started')&&document.activeElement===n&&rect.top>=0&&rect.bottom<=window.innerHeight?n:null;
            },'automatically focused visible inline refusal status');
            refusal.scrollIntoView({block:'center',behavior:'instant'});await capture('advanced-arnold-stock-refusal');
            await navigateTrainingPage(document,'Gyms');await idle();
            const select=await wait(()=>host.querySelector('[data-gym-select]'),'gym selector');field(select,prior.identity.gymId);
            await click('[data-gym-section="loads"]');
            const editor=await wait(()=>host.querySelector('[data-stock-editor="external"]'),'registered external stock');editor.open=true;
            const increment=[...editor.querySelectorAll('label')].find(n=>n.textContent==='Increment').querySelector('input');
            check(increment.value==='5','original registered increment');field(increment,2.5);
            await named('Review gym changes');await wait(()=>host.querySelector('[data-gym-review]'),'review gym changes');
            check(same(await store.read(),workspace),'stock requires separate approval');
            host.querySelector('[data-gym-review]').scrollIntoView({block:'center',behavior:'instant'});await capture('advanced-arnold-stock-approval');await named('Apply reviewed gym changes');await idle();
            const revised=await store.read();check(revised.gymRegistry.revision===workspace.gymRegistry.revision+1&&same(revised.plans,workspace.plans)&&same(revised.coachingReceipts,workspace.coachingReceipts)&&same(revised.finishedWorkouts,workspace.finishedWorkouts),'separate approved stock preserves history');
            await reopen();
            const screen=await session.read();await session.reviewEquipment({selections:[]});
            const proposal=await session.reviewStart({workspaceRevision:screen.workspaceRevision,selections:[],calibrations});
            const decision=proposal.reviews?.find(r=>r.slotId===prior.identity.slotId);
            check(decision?.referenceId===prior.receiptId&&decision.performanceReference?.receiptId===prior.receiptId,'exact previous verified receipt');
            await reviewWorkout();await wait(()=>host.querySelector('[data-preview-row]'),'mounted reviewed issuance');await idle();
            const details=host.querySelector('[data-prescription-explanation="'+prior.identity.slotId+'"]');details.open=true;
            const proofRows=[...details.querySelectorAll('[data-performance-reference-position]')];
            check(proofRows.length===prior.sets.length&&proofRows.every((n,i)=>Number(n.dataset.performanceReferencePosition)===prior.sets[i].position&&n.textContent.includes(prior.sets[i].load+' lb × '+prior.sets[i].reps)),'mounted exact previous set rows');
            check(details.querySelector('[data-issuance-reason]')?.textContent.includes('lower registered load')&&[...details.querySelectorAll('[data-boundary-reduced-position]')].length===3&&[...details.querySelectorAll('[data-boundary-reduced-position]')].every((n,i)=>Number(n.dataset.boundaryReducedPosition)===i+1&&n.textContent.includes('15 → 12.5 lb')),'exact three reduced loads and accurate explanation');
            details.scrollIntoView({block:'center',behavior:'instant'});await capture('advanced-arnold-reviewed-peak');await named('Start reviewed workout');await wait(()=>host.querySelector('[data-workout-exercise-heading]'),'original peak logger');await idle();
            const active=(await store.read()).activeWorkout,rows=active.rows.filter(r=>r.kind==='working'&&r.identity.slotId===prior.identity.slotId);
            await capture('advanced-arnold-peak-logger');
            check(rows.length===4&&rows.every(r=>r.issuedTarget.load===12.5&&r.issuedTarget.unit==='lb'&&r.identity.equipmentInstanceId===prior.identity.equipmentInstanceId),'four exact registered pulldown sets');
            for(let i=0;i<active.rows.length;i++){
                const row=nextWorkoutFocusRow((await store.read()).activeWorkout);
                await logOne(30000,{reps:row.target.reps,rir:row.target.rir});
            }
            const done=await finish();check(done.finishedWorkouts.length===49&&same(done.finishedWorkouts.slice(0,-1),workspace.finishedWorkouts)&&same(done.coachingReceipts.slice(0,300),workspace.coachingReceipts),'mounted peak completion preserves all predecessors');
            await reopen();check(same(done,await store.read()),'peak completion survives cold reopen');
            let previous=done;
            const plan=workspace.plans.find(p=>p.id===planId),week=plan.weeks[8];
            for(const day of week.sessions.slice(1)){
                elapsed+=86400000;await reopen();
                const sc=await session.read();
                check(sc.view.nextSession.weekId===week.id&&sc.view.nextSession.session.dayId===day.dayId,'exact next peak day');
                await reviewWorkout([]);
                await named('Start reviewed workout');await wait(()=>host.querySelector('[data-workout-exercise-heading]'),'original peak workout logger');await idle();
                const issued=(await store.read()).activeWorkout;
                check(issued.issuance.dayId===day.dayId&&issued.rows.filter(r=>r.kind==='working').length===day.exercises.reduce((sum,e)=>sum+e.sets,0),'exact reviewed peak dose');
                for(let i=0;i<issued.rows.length;i++){
                    const row=nextWorkoutFocusRow((await store.read()).activeWorkout);
                    await logOne(30000,{reps:row.target.reps,rir:row.target.rir});
                }
                const finished=await finish();
                check(same(finished.finishedWorkouts.slice(0,-1),previous.finishedWorkouts)&&same(finished.coachingReceipts.slice(0,previous.coachingReceipts.length),previous.coachingReceipts),'peak day preserves preceding actuals');
                previous=finished;
            }
            await reopen();
            const final=await store.read(),completedPlan=final.plans.find(p=>p.id===planId);
            const {calendarToday}=await import('./training-calendar.mjs');
            check(same(final,previous)&&calendarToday(completedPlan,'2027-02-02').next===null,'cold terminal peak calendar');
            check(final.finishedWorkouts.length===54&&final.coachingReceipts.length===330&&final.finishedWorkouts.flatMap(w=>w.rows.filter(r=>r.kind==='working')).length===1321,'exact final working sets and receipts');
            check(same(completedPlan.weeks.map(w=>w.sessions),plan.weeks.map(w=>w.sessions))&&same(final.history,workspace.history),'unchanged prescriptions and archived history');
            await navigateTrainingPage(document,'Home');await idle();await capture('advanced-arnold-terminal');
            return {actual:true,sourcePredecessors:48,mountedWorkouts:6,mountedWorkingSets:87,completedWorkouts:54,totalWorkingSets:1321,totalReceipts:330,registeredLoad:12.5,priorReceipt:prior.receiptId,coldReplay:true,terminalCalendar:true,inlineRefusalFocused:true,exactReducedLoadExplanation:true};

        }
        const before=await store.read();
        const gym={id:'free-gym',label:'Training gym',active:true,equipment:['dumbbell','cable'],
            stocks:[{id:'db-stock',label:'Dumbbells',inventory:{kind:'exact',unit:'lb',loads:[20,25,30]}},
                {id:'cable-stock',label:'Cable stack',inventory:{kind:'exact',unit:'lb',loads:[25,30,35]}}],
            movements:[{exerciseId:'db_curl',defaultId:'db',variants:[{id:'db',label:'Dumbbells',stockId:'db-stock',active:true,attachments:['none'],defaultAttachmentId:'none'}]},
                {exerciseId:'cable_curl',defaultId:'cable',variants:[{id:'cable',label:'Cable',stockId:'cable-stock',active:true,attachments:['rope'],defaultAttachmentId:'rope'}]}]};
        if(focusedFigureEvidence){
            gym.equipment.push('bench');
            gym.movements.push({exerciseId:'incline_db_press',defaultId:'incline-30',variants:[
                {id:'incline-30',label:'Adjustable bench',stockId:'db-stock',active:true,attachments:['none'],defaultAttachmentId:'none',benchAngleDegrees:30},
                {id:'incline-45',label:'Adjustable bench',stockId:'db-stock',active:true,attachments:['none'],defaultAttachmentId:'none',benchAngleDegrees:45},
                {id:'incline-unrecorded',label:'Original bench',stockId:'db-stock',active:true,attachments:['none'],defaultAttachmentId:'none'}]});
            gym.movements.find(m=>m.exerciseId==='cable_curl').variants[0].attachments=['rope','straight','straight_bar','default','personal-cuff'];
        }
        const q={operationId:'free-gym-create',expectedWorkspaceRevision:before.revision,expectedRegistryRevision:0,gyms:[gym],defaultGymId:gym.id};
        const gr=await controller.reviewGyms(q);check(gr.status==='gym_registry_review',JSON.stringify(gr));
        check((await controller.saveGyms({request:q,review:gr,approval:{accepted:true,fingerprint:gr.approvalFingerprint}})).status==='gym_registry_update_ready','gym persisted');
        const baseline=await store.read();check(baseline.plans.length===0,'no selected plan');
        mount();await idle();
        if(focusedFigureEvidence){
            await navigateTrainingPage(document,'Exercises');await idle();
            await click('[data-exercise-id="incline_db_press"]');
            const setup=await wait(()=>host.querySelector('[data-library-registered-setups="incline_db_press"]'),'registered incline setups');
            const setupText=id=>setup.querySelector('[data-registered-equipment="'+id+'"]')?.textContent??'';
            check(setupText('incline-30').includes('Adjustable bench · Incline · 30°')&&setupText('incline-30').includes('Default')&&
                setupText('incline-45').includes('Adjustable bench · Incline · 45°')&&setupText('incline-unrecorded').includes('Original bench')&&
                !setupText('incline-unrecorded').includes('30°')&&!setupText('incline-unrecorded').includes('45°'),'distinct registered angles, no inferred angle');
            setup.scrollIntoView({block:'center'});await capture('registered-incline-angle-setups');
            (await wait(()=>[...host.querySelectorAll('button')].find(b=>b.textContent==='Back to exercises'&&!b.disabled),'back to library')).click();
            await click('[data-exercise-id="cable_curl"]');
            const cable=await wait(()=>host.querySelector('[data-library-registered-setups="cable_curl"]'),'registered cable attachments');
            check(cable.textContent.includes('Rope')&&cable.textContent.includes('Straight bar (straight)')&&cable.textContent.includes('Straight bar (straight_bar)')&&
                cable.textContent.includes('Default attachment (unspecified)'),'friendly attachment labels and disambiguated exact IDs');
            check(cable.querySelector('[data-attachment-figure="rope"]')&&cable.querySelector('[data-attachment-figure="straight"]')&&cable.querySelector('[data-attachment-figure="straight_bar"]')&&cable.textContent.includes('personal-cuff')&&!cable.querySelector('[data-attachment-figure="personal-cuff"]')&&!cable.querySelector('[data-attachment-figure="default"]'),'known schematic references, no guessed custom attachment illustration');
            cable.scrollIntoView({block:'center'});await capture('registered-cable-attachment-setups');
            check(same(baseline,await store.read()),'registered exercise setup discovery is read only');
            await navigateTrainingPage(document,'Home');await idle();
        }
        await click('[data-freestyle-open]');
        await wait(()=>host.querySelector('[data-freestyle-panel]'),'Freestyle panel');await idle();
        await click('[data-freestyle-empty-start]');await wait(()=>host.querySelector('[data-freestyle-start-review]'),'empty start review to close');await idle();
        const closedStartReview=lastStartReview;check(closedStartReview?.status==='freestyle_issuance_review','actual mounted approval captured');
        (await wait(()=>[...host.querySelectorAll('button')].find(b=>b.textContent==='Close Freestyle'&&!b.disabled),'close Freestyle review')).click();
        await wait(()=>!host.querySelector('[data-freestyle-panel]'),'Freestyle review closed');await idle();
        check((await session.acceptFreestyleStart({review:closedStartReview,accepted:true})).reason==='EXACT_FREESTYLE_APPROVAL_REQUIRED'&&same(baseline,await store.read()),'closed mounted review cannot issue or change workspace');
        await click('[data-freestyle-open]');await wait(()=>host.querySelector('[data-freestyle-panel]'),'reopened Freestyle');await idle();
        const select=host.querySelector('[data-freestyle-exercise]');
        if(focusedFigureEvidence){
            const options=[...select.options].map(o=>o.textContent);
            check(options.some(t=>t.includes('Incline · 30°'))&&options.some(t=>t.includes('Incline · 45°'))&&
                options.some(t=>t.includes('Original bench')&&!t.includes('30°')&&!t.includes('45°'))&&
                options.some(t=>t.includes('Rope'))&&options.some(t=>t.includes('Straight bar')),'exact separate angle and attachment options are presented at start');
        }
        const idx=[...select.options].find(o=>o.textContent.startsWith('Dumbbell Curl')&&o.value!=='')?.value;
        check(idx!==undefined,'exact catalog option');field(select,idx);
        const form=await wait(()=>host.querySelector('[data-freestyle-exercise-form]'),'draft exercise form');
        form.elements.sets.value='3';form.elements.load.value='25';form.elements.reps.value='8';form.elements.rir.value='2';form.elements.rest.value='90';
        form.requestSubmit();await wait(()=>host.querySelector('[data-freestyle-draft]'),'authored draft');
        await click('[data-freestyle-review-start]');await wait(()=>host.querySelector('[data-freestyle-start-review]'),'start review');await idle();
        check(same(baseline,await store.read()),'review immutable');
        const summary=host.querySelector('[data-freestyle-start-review] li')?.textContent??'';
        check(summary.includes('3 sets')&&summary.includes('25 lb × 8 @ 2 RIR · 90s rest')&&summary.split('25 lb × 8').length===2,'compact identical targets without lost dose');
        const focusedFreestyleStartReview=host.querySelector('main[data-freestyle-focused-review="true"]');
        check(focusedFreestyleStartReview&&focusedFreestyleStartReview.querySelector('[data-freestyle-start-review]')&&!focusedFreestyleStartReview.querySelector('[data-training-library],[data-game-plan],[data-home-gallery-open],[data-today-start-review]')&&host.querySelector('[aria-label="Primary"]'),'review owns the task without hiding navigation');
        check(same(baseline,await store.read()),'focused review is presentation only');
        await capture('freestyle-review');
        const cancelledStartReview=lastStartReview;
        (await wait(()=>[...host.querySelectorAll('button')].find(b=>b.textContent==='Cancel Freestyle review'&&!b.disabled),'cancel review')).click();
        await wait(()=>!host.querySelector('[data-freestyle-start-review]')&&host.querySelector('[data-freestyle-draft]'),'retained draft');await idle();
        check(!host.querySelector('[data-freestyle-focused-review]')&&host.querySelector('[data-home-gallery-open]'),'cancel restores ordinary Today and authored draft');
        console.log('M3E_FREESTYLE_FOCUSED_REVIEW',JSON.stringify({actual:true,exclusive:true,navigation:true,retainedDraft:true,return:true,immutable:true}));
        check(cancelledStartReview?.status==='freestyle_issuance_review'&&(await session.acceptFreestyleStart({review:cancelledStartReview,accepted:true})).reason==='EXACT_FREESTYLE_APPROVAL_REQUIRED'&&same(baseline,await store.read()),'cancel revokes actual approval, immutable');
        await click('[data-freestyle-review-start]');await wait(()=>host.querySelector('[data-freestyle-start-review]'),'renewed review');await idle();
        await click('[data-freestyle-confirm-start]');await wait(()=>host.querySelector('[data-freestyle-active]'),'mounted logger');await idle();
        const started=await store.read(),id=started.activeWorkout.workoutId;
        check(started.plans.length===0&&!started.activeWorkout.issuance.planId&&started.activeWorkout.rows.length===3&&started.workoutClockAnchor,'real independent clocked issuance');
        check(host.querySelector('[data-workout-lineup-trigger]')&&host.querySelector('[data-workout-navigation]')&&host.querySelector('[data-workout-exercise-heading]'),'original logger hierarchy');
        await capture('freestyle-workout');
        await click('[data-workout-tool="info"]');
        const workoutInfo=await wait(()=>host.querySelector('[data-workout-exercise-info]'),'original exercise info');
        const formReference=workoutInfo.querySelector('[data-workout-form-reference="db_curl"]');
        const issuedSetup=workoutInfo.querySelector('[data-workout-registered-setups]');
        check(issuedSetup?.textContent.includes('Training gym · Dumbbells · No attachment')&&issuedSetup.textContent.includes('0 logged · 3 pending · 3 working sets · lb'),'actual workout info shows exact issued scope, not a guessed catalog setup');
        check(formReference&&!formReference.open&&!formReference.querySelector('svg,[data-exercise-form-link]'),'exact collapsed canonical form reference');
        const infoDialog=workoutInfo.closest('[role="dialog"]');
        check(infoDialog?.matches('.wpb-session-dialog'),'original accessible information dialog');
        const settledInfo=()=>wait(()=>{
            const style=getComputedStyle(infoDialog);
            const opacity=Number(style.getPropertyValue('--pi-surface-opacity').trim());
            const y=parseFloat(style.getPropertyValue('--pi-surface-y'));
            return infoDialog.isConnected&&infoDialog.dataset.piSurface==='1'&&opacity>=.999&&Math.abs(y)<.5&&Number(style.opacity)>=.999;
        },'information sheet settled at its visible final position');
        formReference.querySelector('summary').click();
        await wait(()=>formReference.open&&formReference.querySelector('[data-exercise-form-link]'),'explicitly open external reference');
        await settledInfo();
        formReference.querySelector('[data-exercise-form-link]').scrollIntoView({block:'nearest',behavior:'instant'});
        await capture('workout-form-reference');
        (await wait(()=>formReference.querySelector('[data-figure-toggle]'),'opt-in workout illustration')).click();
        const workoutFigure=await wait(()=>formReference.querySelector('[data-figure-motion="curl"]'),'actual inline figure');
        check(workoutFigure.dataset.figureEquipment==='dumbbell'&&workoutFigure.dataset.figurePhase==='0.000'&&same(started,await store.read()),'exact workout illustration, unchanged active state');
        (await wait(()=>formReference.querySelector('[data-figure-end]'),'static end pose')).click();
        await wait(()=>workoutFigure.dataset.figurePhase==='1.000','actual workout end pose');
        await settledInfo();workoutFigure.scrollIntoView({block:'center',behavior:'instant'});await capture('workout-form-illustration');
        (await wait(()=>formReference.querySelector('[data-figure-play]'),'play workout illustration')).click();
        await wait(()=>Number(workoutFigure.dataset.figurePhase)>0&&Number(workoutFigure.dataset.figurePhase)<1,'actual workout animation');
        formReference.open=false;await wait(()=>!formReference.querySelector('[data-exercise-illustration]'),'closed disclosure unmounts playback');
        formReference.open=true;await wait(()=>formReference.querySelector('[data-figure-toggle]'),'reopen clean figure control');
        check(formReference.querySelector('[data-figure-toggle]').getAttribute('aria-expanded')==='false'&&
            !formReference.querySelector('[data-figure-panel],[data-figure-motion],[data-figure-play]')&&
            formReference.querySelector('[data-exercise-form-link]')&&same(started,await store.read()),'reopened form does not autoplay or mutate workout');

        (await wait(()=>[...workoutInfo.querySelectorAll('button')].find(b=>b.textContent==='Close exercise info'&&!b.disabled),'close original info')).click();
        await wait(()=>!host.querySelector('[data-workout-exercise-info]'),'return to original logger');await idle();
        check(same(started,await store.read())&&host.querySelector('[data-workout-lineup-trigger]')&&host.querySelector('[data-workout-navigation]'),'form help leaves active rows and logger untouched');
        const workoutFormEvidence={actual:true,exactCanonical:true,collapsed:true,externalReference:true,explicitOptIn:true,staticPose:true,readOnly:true,originalLogger:true,closeStopsPlayback:true,noReopenAutoplay:true};
        const first=await logOne();unmount();store.close();await open();mount();
        await wait(()=>host.querySelector('[data-freestyle-active]'),'cold active resume');await idle();
        check(same(first,await store.read())&&activeRows().some(n=>n.dataset.rowStatus==='performed'),'cold active actual preserved');
        await logOne();await logOne();const complete=await finish();
        check(!complete.activeWorkout&&complete.plans.length===0&&complete.finishedWorkouts.length===1&&complete.coachingReceipts.length===1,'completed independent receipts');
        if(focusedFigureEvidence){
            await navigateTrainingPage(document,'Home');await idle();
            const angleWorkouts=[];
            for(const [degrees,instance] of [[30,'incline-30'],[45,'incline-45']]){
                await click('[data-freestyle-open]');
                const choices=await wait(()=>host.querySelector('[data-freestyle-exercise]'),'angle workout options');
                const choice=[...choices.options].find(o=>o.textContent.includes('Incline · '+degrees+'°'));
                check(choice,'exact registered angle choice '+degrees);await idle();field(choices,choice.value);
                const entry=await wait(()=>{const form=host.querySelector('[data-freestyle-exercise-form]');
                    return form?.dataset.freestyleSetupInstance===instance&&form.dataset.freestyleSetupAttachment==='none'&&
                        [...form.elements].every(el=>!el.disabled)&&form.querySelector('[data-freestyle-selected-setup]')?.textContent.includes('Incline · '+degrees+'°')?form:null;
                },'exact enabled angle workout form');
                const values={sets:'2',load:'25',reps:'8',rir:'2',rest:'90'};
                for(const [k,v] of Object.entries(values))field(entry.elements[k],v);
                check(Object.entries(values).every(([k,v])=>entry.elements[k].value===v)&&entry.checkValidity(),'exact valid entered angle targets');
                const predecessor=await store.read();
                await click('[data-freestyle-exercise-form] [data-freestyle-add-draft]');
                const draft=await wait(()=>host.querySelector('[data-freestyle-draft]'),'angle draft');
                check(draft.textContent.includes('Incline · '+degrees+'°')&&draft.textContent.includes('2 sets')&&draft.textContent.includes('25 lb × 8 @ 2 RIR')&&same(predecessor,await store.read()),'exact authored angle draft disclosure, no writes');
                await click('[data-freestyle-review-start]');const angleStartReview=await wait(()=>host.querySelector('[data-freestyle-start-review]'),'angle review');await idle();
                check(angleStartReview.textContent.includes('Incline · '+degrees+'°')&&angleStartReview.textContent.includes('25 lb × 8 @ 2 RIR'),'exact angle review disclosure');
                check(same(predecessor,await store.read()),'angle review remains read only');
                await click('[data-freestyle-confirm-start]');await wait(()=>host.querySelector('[data-freestyle-active]'),'angle issued');await idle();
                const issued=await store.read();
                check(issued.activeWorkout.rows.length===2&&issued.activeWorkout.rows.every(row=>row.identity.equipmentInstanceId===instance&&row.identity.attachmentId==='none'),'exact angle issuance');
                await click('[data-workout-tool="info"]');
                const info=await wait(()=>host.querySelector('[data-workout-registered-setups]'),'issued angle info');
                check(info.textContent.includes('Training gym · Adjustable bench · Incline · '+degrees+'° · No attachment')&&
                    !info.textContent.includes('Incline · '+(degrees===30?45:30)+'°'),'only actual selected setup is shown in workout info');
                const panel=info.closest('[role="dialog"]');
                await wait(()=>{const st=getComputedStyle(panel);return panel.dataset.piSurface==='1'&&Number(st.getPropertyValue('--pi-surface-opacity'))>=.999&&Math.abs(parseFloat(st.getPropertyValue('--pi-surface-y')))<.5&&Number(st.opacity)>=.999;},'angle information sheet settled');
                info.scrollIntoView({block:'center',behavior:'instant'});await capture('workout-registered-angle-'+degrees);
                (await wait(()=>[...host.querySelectorAll('button')].find(b=>b.textContent==='Close exercise info'&&!b.disabled),'close angle info')).click();
                await wait(()=>!host.querySelector('[data-workout-exercise-info]'),'close angle info');
                await logOne();await logOne();const done=await finish();
                const receipts=done.coachingReceipts.filter(x=>x.workoutId===issued.activeWorkout.workoutId);
                check(receipts.length===1&&receipts[0].identity.equipmentInstanceId===instance&&receipts[0].sets.length===2&&
                    same(done.finishedWorkouts.slice(0,-1),predecessor.finishedWorkouts)&&same(done.gymRegistry,baseline.gymRegistry),'exact angle receipt, prior workouts and registry unchanged');
                angleWorkouts.push({degrees,instance,workoutId:issued.activeWorkout.workoutId,receiptId:receipts[0].receiptId});
                await navigateTrainingPage(document,'Home');await idle();
            }
            const saved=await store.read();
            const setupReceipts=saved.coachingReceipts.filter(x=>angleWorkouts.some(y=>y.workoutId===x.workoutId));
            check(setupReceipts.length===2&&new Set(setupReceipts.map(x=>x.identity.equipmentInstanceId)).size===2&&same(saved.finishedWorkouts[0],complete.finishedWorkouts[0]),'separate recorded angle scopes');
            // Actual gym UI registration. Neither the draft nor cancellation
            // may relabel the existing 30/45-degree or unknown-angle history.
            await navigateTrainingPage(document,'Gyms');await idle();
            await wait(()=>host.querySelector('[data-gym-dashboard]'),'registered gym settings');await click('[data-gym-section="machines"]');
            const named=async(name,scope=host)=>(await wait(()=>[...scope.querySelectorAll('button')].find(b=>b.textContent===name&&!b.disabled),name)).click();
            const variant=async id=>{
                const node=await wait(()=>host.querySelector('[data-gym-variant="'+id+'"]'),'gym variant '+id);
                const parent=node.closest('details');if(parent)parent.open=true;
                return node;
            };
            const draftAngle=async()=>{
                const node=await variant('incline-30');
                const input=node.querySelector('[data-duplicate-setup-angle="incline-30"]');input.closest('details').open=true;
                const preset=node.querySelector('[data-bench-angle-preset="60"]');check(preset,'actual bench angle preset');
                preset.click();await wait(()=>input.value==='60'&&preset.getAttribute('aria-pressed')==='true','preset fills numeric draft');
                check(same(saved,await store.read()),'angle preset does not register or modify workspace');
                await named('Add separate angle setup',node);
            };
            await draftAngle();
            const cableNode=await variant('cable'),pulley=cableNode.querySelector('[data-pulley-position-field="cable"]');
            pulley.closest('details').open=true;field(pulley,'low');await named('Add separate pulley setup',cableNode);
            await named('Review gym changes');await wait(()=>host.querySelector('[data-gym-review]'),'setup registration review');await idle();
            check(same(saved,await store.read()),'registration review is read only');
            await named('Cancel gym review');await wait(()=>!host.querySelector('[data-gym-review]'),'registration cancel');await idle();
            check(same(saved,await store.read()),'registration cancel is read only');
            await named('Review gym changes');await wait(()=>host.querySelector('[data-gym-review]'),'renewed setup registration review');await idle();
            await named('Apply reviewed gym changes');await idle();
            const registered=await store.read(),newGym=registered.gymRegistry.gyms.find(g=>g.id==='free-gym');
            const sixty=newGym.movements.find(m=>m.exerciseId==='incline_db_press').variants.find(v=>v.benchAngleDegrees===60);
            const low=newGym.movements.find(m=>m.exerciseId==='cable_curl').variants.find(v=>v.pulleyPosition==='low');
            check(sixty&&low&&sixty.id!=='incline-30'&&low.id!=='cable'&&sixty.stockId==='db-stock'&&low.stockId==='cable-stock'&&
                same(low.attachments,gym.movements.find(m=>m.exerciseId==='cable_curl').variants[0].attachments)&&
                newGym.movements.find(m=>m.exerciseId==='incline_db_press').variants.find(v=>v.id==='incline-unrecorded').benchAngleDegrees===undefined&&
                newGym.movements.find(m=>m.exerciseId==='cable_curl').variants.find(v=>v.id==='cable').pulleyPosition===undefined&&
                same(registered.finishedWorkouts,saved.finishedWorkouts)&&same(registered.coachingReceipts,saved.coachingReceipts),'exact new setup registration, retained unknown settings and original receipts');
            const pass='registered setup isolated fixture passphrase';
            const encrypted=await session.exportBackup({workspaceRevision:registered.revision,password:pass});
            check(encrypted.status==='encrypted_backup_ready'&&!encrypted.backup.includes('Adjustable bench')&&!encrypted.backup.includes('personal-cuff'),'actual encrypted setup backup');
            // Create a newer registry change to prove restoration actually
            // replaces data, rather than merely validating an identical copy.
            await navigateTrainingPage(document,'Gyms');await idle();await click('[data-gym-section="machines"]');
            const lowNode=await variant(low.id),lowField=lowNode.querySelector('[data-pulley-position-field="'+low.id+'"]');
            lowField.closest('details').open=true;field(lowField,'high');await named('Add separate pulley setup',lowNode);
            await named('Review gym changes');await wait(()=>host.querySelector('[data-gym-review]'),'newer setup review');await named('Apply reviewed gym changes');await idle();
            const newer=await store.read();
            check(newer.gymRegistry.gyms[0].movements.find(m=>m.exerciseId==='cable_curl').variants.some(v=>v.pulleyPosition==='high'),'newer high setup actually committed');
            const safety=await session.exportBackup({workspaceRevision:newer.revision,password:pass});check(safety.status==='encrypted_backup_ready','actual current safety copy');
            const request={workspaceRevision:newer.revision,backup:encrypted.backup,password:pass};
            const restore=await session.reviewRestore(request);check(restore.status==='workspace_restore_review','setup restore review '+JSON.stringify(restore).slice(0,500));
            const restoreArgs={...request,safetyBackup:safety.backup,safetyPassword:pass,fingerprint:restore.approvalFingerprint,accepted:true,safetySaved:true};
            check((await session.acceptRestore({...restoreArgs,accepted:false})).status!=='workspace_restored'&&same(newer,await store.read()),'setup restore without consent refused');
            const renewed=await session.reviewRestore(request);
            check(renewed.status==='workspace_restore_review'&&(await session.acceptRestore({...restoreArgs,fingerprint:renewed.approvalFingerprint})).status==='workspace_restored','actual approved setup restoration');
            unmount();store.close();await open();mount();await idle();
            const restored=await store.read();
            check(same(restored.gymRegistry,registered.gymRegistry)&&same(restored.finishedWorkouts,registered.finishedWorkouts)&&same(restored.coachingReceipts,registered.coachingReceipts)&&
                !restored.gymRegistry.gyms[0].movements.find(m=>m.exerciseId==='cable_curl').variants.some(v=>v.pulleyPosition==='high'),'cold exact restored registry, metadata and receipts');
            await navigateTrainingPage(document,'Exercises');await idle();await click('[data-exercise-id="cable_curl"]');
            const restoredSetup=await wait(()=>host.querySelector('[data-library-registered-setups="cable_curl"]'),'restored registered setup');
            check(restoredSetup.textContent.includes('Low pulley')&&restoredSetup.textContent.includes('Pulley position not recorded')&&!restoredSetup.textContent.includes('High pulley')&&same(restored,await store.read()),'mounted restored exact pulley metadata');
            const shared=restoredSetup.querySelector('[data-registered-setup-group]');
            check(shared?.querySelector('[data-registered-equipment="cable"]')&&shared.querySelector('[data-registered-equipment="'+low.id+'"]')&&
                shared.querySelectorAll('[data-shared-registered-attachments]').length===1&&shared.querySelectorAll('[data-attachment-figure="rope"]').length===1&&
                shared.querySelectorAll('[data-attachment-figure="straight"]').length===1&&shared.querySelectorAll('[data-attachment-figure="straight_bar"]').length===1&&
                shared.querySelector('[data-registered-equipment="cable"]').textContent.includes('Default attachment: Rope')&&
                shared.querySelector('[data-registered-equipment="'+low.id+'"]').textContent.includes('Default attachment: Rope')&&same(restored,await store.read()),'shared exact attachment references without merging registered setup IDs or defaults');
            restoredSetup.scrollIntoView({block:'center'});await capture('restored-registered-pulley-and-attachments');
            // Construct a small audited real scheduled program using the
            // native explicit builder. No fabricated active rows or receipts.
            const {EXERCISES:setupCatalog}=await import('../modules/next-engine/exercise-db.js');
            const preferences={split:'full_body',focus:['chest','biceps'],allowSupersets:false};
            const visit=(id,exerciseId,role,restSeconds)=>({id,exerciseId,dayId:'upper',requiredSets:3,minimumVisitSets:3,maximumSets:3,setupSeconds:45,activeSeconds:35,restSeconds,role});
            const construction={kind:'explicit',preferences,input:{policyVersion:'explicit-phase-curves-v1',catalog:setupCatalog,
                equipment:['dumbbell','bench','cable'],allowBodyweight:false,excludedExerciseIds:[],
                athleteDoseBounds:['chest','biceps'].map(m=>({id:'direct.'+m,min:3000,preferred:3000,max:3000,weight:3})),
                phases:[{id:'setup-h',phase:'hypertrophy_accumulation',weeks:4,doseCurve:{entryPermille:1000,exitPermille:1000},
                    days:[{id:'upper',maximumSeconds:1800,overheadSeconds:60,maxVisits:4,maxBarbellVisits:0}],
                    visits:[visit('setup:press','incline_db_press','hypertrophy_compound',150),visit('setup:curl','cable_curl','hypertrophy_isolation',90)],
                    minimumWorkingSets:6,maximumWorkingSets:6,minimumPreviousSetRatioPermille:0,maximumPreviousSetRatioPermille:null}]}};
            const planReq={operation:'create_program',expectedWorkspaceRevision:restored.revision,targetPolicyVersion:'rewrite-v1',newPlanId:'setup-switch-program',preferences,construction,calendar:{},recordConstructionRecipe:true};
            const planReview=await controller.reviewPlan(planReq);check(planReview.status==='operation_review','audited setup switch plan '+JSON.stringify(planReview).slice(0,600));
            check((await controller.acceptPlan(planReview,{accepted:true,fingerprint:planReview.approvalFingerprint},'setup-switch-plan-create',{selectPlan:true})).status==='transaction_committed','actual approved scheduled plan');
            unmount();store.close();await open();await session.select(planReq.newPlanId);mount();await idle();await navigateTrainingPage(document,'Home');await idle();
            await named('Start workout');
            const pressStart=await wait(()=>host.querySelector('[data-start-equipment-slot="setup:press"]'),'scheduled angle start');
            const curlStart=await wait(()=>host.querySelector('[data-start-equipment-slot="setup:curl"]'),'scheduled attachment start');
            check(pressStart.querySelector('[data-start-setup-summary]').textContent.includes('Incline · 30°')&&curlStart.querySelector('[data-start-setup-summary]').textContent.includes('Rope'),'exact initial scheduled setup disclosures');
            const beforeStart=await store.read();
            const currentPress=()=>host.querySelector('[data-start-equipment-slot="setup:press"]');
            const pressLoad=()=>currentPress()?.closest('form')?.elements.namedItem('setup:press');
            field(pressLoad(),30);
            await click('[data-start-equipment-slot="setup:press"] [data-start-angle-choice="incline-45"]');
            await wait(()=>currentPress()?.dataset.startEquipmentInstance==='incline-45'&&pressLoad()?.value===''&&
                currentPress().querySelector('[data-start-angle-choice="incline-45"]')?.getAttribute('aria-pressed')==='true','pre-workout angle choice resets calibration and syncs selected setup');
            check(same(beforeStart,await store.read()),'pre-workout choice does not issue workout');
            await click('[data-start-equipment-slot="setup:press"] [data-start-angle-choice="incline-30"]');
            await wait(()=>currentPress()?.dataset.startEquipmentInstance==='incline-30'&&currentPress().querySelector('[data-start-equipment-field="Machine or equipment"]')?.value==='incline-30','pre-workout exact original angle reselected');
            await idle();check(same(beforeStart,await store.read()),'pre-workout setup reselection read only');
            currentPress().scrollIntoView({block:'center',behavior:'instant'});await capture('scheduled-start-angle-picker');
            const currentCurl=()=>host.querySelector('[data-start-equipment-slot="setup:curl"]');
            const curlLoad=()=>currentCurl()?.closest('form')?.elements.namedItem('setup:curl');
            const startVisual=currentCurl().querySelector('[data-attachment-choices]');
            check(startVisual?.querySelector('[data-start-attachment-choice="rope"]')?.getAttribute('aria-pressed')==='true'&&
                startVisual.querySelector('[data-start-attachment-choice="straight"] [data-attachment-figure="straight"]')&&
                !startVisual.querySelector('[data-start-attachment-choice="personal-cuff"] svg'),'pre-workout exact visual and custom attachment choices');
            field(curlLoad(),35);
            await click('[data-start-attachment-choice="straight"]');
            await wait(()=>currentCurl()?.dataset.startEquipmentAttachment==='straight'&&curlLoad()?.value===''&&
                currentCurl().querySelector('[data-start-equipment-field="Attachment"]')?.value==='straight','pre-workout attachment clears calibration and syncs selector');
            await idle();check(same(beforeStart,await store.read()),'pre-workout attachment review immutable');
            currentCurl().querySelector('[data-attachment-choices]').scrollIntoView({block:'center',behavior:'instant'});await capture('scheduled-start-attachment-picker');
            await click('[data-start-attachment-choice="rope"]');
            await wait(()=>currentCurl()?.dataset.startEquipmentAttachment==='rope','pre-workout original attachment reselected');
            await idle();check(same(beforeStart,await store.read()),'pre-workout exact attachment reselection immutable');
            const startForm=currentPress().closest('form');startForm.elements.namedItem('setup:press').value='20';startForm.elements.namedItem('setup:curl').value='25';startForm.requestSubmit();
            await named('Start reviewed workout');await wait(()=>host.querySelector('[data-workout-exercise-heading]'),'actual scheduled setup logger');await idle();
            const start=await store.read(),activeId=start.activeWorkout.workoutId;
            check(start.activeWorkout.issuance.planId===planReq.newPlanId&&start.activeWorkout.rows.filter(r=>r.kind==='working').length===6,'exact scheduled setup issuance');
            const openSwitch=async()=>{
                const current=await store.read(),pendingRow=nextWorkoutFocusRow(current.activeWorkout);
                check(pendingRow?.identity.slotId,'actual pending scheduled exercise');
                const slot=pendingRow.identity.slotId;
                await click('[data-workout-exercise-heading="'+slot+'"] [data-workout-tool="info"]');
                const info=await wait(()=>host.querySelector('[data-workout-exercise-info="'+slot+'"]'),'scheduled exercise information for '+slot);
                await named('Switch equipment',info);await wait(()=>host.querySelector('[data-workout-equipment]'),'mounted setup switch');await idle();
            };
            const changeSetup=async id=>{
                field(await button('[data-switch-variant]'),id);
                await wait(()=>host.querySelector('[data-switch-variant]')?.value===id&&host.querySelector('[data-switch-calibration]')?.value==='','changed setup clears entered calibration');
            };
            const selectPermission=async key=>{
                const el=await button('[data-switch-permission="'+key+'"]');el.closest('details').open=true;if(!el.checked)el.click();
            };
            check(nextWorkoutFocusRow(start.activeWorkout).identity.exerciseId==='incline_db_press','scheduled compound first');
            await openSwitch();
            field(await button('[data-switch-calibration]'),30);await changeSetup(sixty.id);
            await named('View last sets on this setup');
            const absent=await wait(()=>host.querySelector('[data-switch-setup-history-result]'),'exact absent angle history');
            check(absent.textContent.includes('No verified completed sets'),'new sixty-degree setup does not borrow thirty or forty-five history');
            const angleChoices=await wait(()=>host.querySelector('[data-registered-angle-choices]'),'compact registered angle choices');
            const groupedSelect=host.querySelector('[data-switch-variant]');
            check(groupedSelect.querySelector('optgroup[label="Bench angles"] option[value="incline-30"]')&&
                groupedSelect.querySelector('optgroup[label="Other registered equipment"] option[value="incline-unrecorded"]')&&
                [...groupedSelect.options].find(o=>o.value==='incline-30')?.textContent.includes('Current'),'exact grouped options and issued current label');
            check(angleChoices.querySelector('[data-switch-angle-choice="incline-30"]')&&angleChoices.querySelector('[data-switch-angle-choice="incline-45"]')&&
                angleChoices.querySelector('[data-switch-angle-choice="'+sixty.id+'"]')?.getAttribute('aria-pressed')==='true','exact registered angle choices and current selection');
            field(await button('[data-switch-calibration]'),30);
            await selectPermission('allowWarmups');await selectPermission('allowRampResize');
            check(host.querySelector('[data-switch-permission="allowWarmups"]').checked&&host.querySelector('[data-switch-permission="allowRampResize"]').checked,'draft permissions explicitly selected');
            await click('[data-switch-angle-choice="incline-45"]');
            await wait(()=>host.querySelector('[data-switch-variant]')?.value==='incline-45'&&host.querySelector('[data-switch-calibration]')?.value===''&&
                host.querySelector('[data-switch-angle-choice="incline-45"]')?.getAttribute('aria-pressed')==='true','compact angle choice shares selector and clears calibration');
            check(!host.querySelector('[data-switch-setup-history-result]')&&[...host.querySelectorAll('[data-switch-permission]')].every(el=>!el.checked)&&same(start,await store.read()),'changed selection clears old history and permissions without changing workout');
            angleChoices.scrollIntoView({block:'center',behavior:'instant'});await capture('scheduled-compact-angle-picker');
            await named('View last sets on this setup');
            const prior=await wait(()=>host.querySelector('[data-switch-setup-history-result]'),'exact prior angle history');
            check(prior.textContent.includes('25 lb × 9')&&prior.textContent.includes('Reference only'),'exact earlier forty-five-degree performance displayed without automatic load transfer');
            field(await button('[data-switch-calibration]'),25);
            if(start.activeWorkout.rows.some(r=>r.kind==='warmup'&&r.identity.slotId==='setup:press')){await selectPermission('allowWarmups');await selectPermission('allowRampResize');}
            await named('Review equipment switch');const angleReview=await wait(()=>host.querySelector('[data-workout-equipment-review]'),'actual angle switch review');await idle();
            check(angleReview.textContent.includes('Incline · 45°')&&same(start,await store.read()),'angle review immutable');
            angleReview.scrollIntoView({block:'center',behavior:'instant'});await capture('scheduled-angle-switch-review');
            await named('Apply reviewed equipment change');await wait(()=>host.querySelector('[data-workout-exercise-heading]'),'return after angle switch');await idle();
            const switched=await store.read();check(same(switched.activeWorkout.issuance,start.activeWorkout.issuance)&&switched.activeWorkout.rows.filter(r=>r.identity.slotId==='setup:press'&&r.kind==='working').every(r=>r.identity.equipmentInstanceId==='incline-45'&&r.target.load===25),'actual angle switch exact remaining rows');
            let afterPress=switched;
            while(nextWorkoutFocusRow(afterPress.activeWorkout)?.identity.exerciseId==='incline_db_press')afterPress=await logOne();
            const firstCable=await logOne(),firstCableRow=firstCable.activeWorkout.rows.find(r=>r.identity.slotId==='setup:curl'&&r.kind==='working'&&r.status==='performed');
            check(firstCableRow?.identity.attachmentId==='rope','actual rope set before attachment switch');
            await openSwitch();
            const visual=await wait(()=>host.querySelector('[data-attachment-choices]'),'actual visual attachment picker');
            check(visual.querySelector('[data-attachment-choice="rope"]').getAttribute('aria-pressed')==='true'&&visual.querySelector('[data-attachment-choice="straight"] [data-attachment-figure="straight"]')&&
                visual.querySelector('[data-attachment-choice="straight_bar"]').textContent.includes('(straight_bar)')&&!visual.querySelector('[data-attachment-choice="personal-cuff"] svg'),'exact visual choices and custom fallback');
            await selectPermission('allowPartial');
            check(host.querySelector('[data-switch-permission="allowPartial"]').checked,'explicit draft partial permission');
            field(await button('[data-switch-calibration]'),35);await click('[data-attachment-choice="straight"]');
            await wait(()=>host.querySelector('[data-switch-calibration]')?.value===''&&host.querySelector('[data-attachment-choice="straight"]')?.getAttribute('aria-pressed')==='true','attachment change clears calibration');
            check([...host.querySelectorAll('[data-switch-permission]')].every(el=>!el.checked)&&same(firstCable,await store.read()),'attachment change clears previous permissions and leaves completed work unchanged');
            await named('View last sets on this setup');await wait(()=>host.querySelector('[data-switch-setup-history-result]')?.textContent.includes('No verified completed sets'),'no borrowed attachment history');
            field(await button('[data-switch-calibration]'),30);await selectPermission('allowPartial');
            visual.scrollIntoView({block:'center',behavior:'instant'});await capture('scheduled-visual-attachment-picker');
            await named('Review equipment switch');const attachmentReview=await wait(()=>host.querySelector('[data-workout-equipment-review]'),'actual attachment switch review');await idle();
            check(attachmentReview.textContent.includes('Straight bar')&&attachmentReview.textContent.includes('1 completed rows preserved')&&same(firstCable,await store.read()),'attachment review preserves completed actual and remains read only');
            attachmentReview.scrollIntoView({block:'center',behavior:'instant'});await capture('scheduled-attachment-switch-review');
            // Capture the exact session-owned approval for this mounted draft.
            const switchConsentRequest={workspaceRevision:firstCable.revision,workoutRevision:firstCable.activeWorkout.revision,slotId:'setup:curl',equipmentInstanceId:'cable',attachmentId:'straight',calibrationLoad:30,allowPartial:true};
            const cancelledSwitchApproval=await session.reviewWorkoutEquipment(switchConsentRequest);
            check(cancelledSwitchApproval.status==='equipment_switch_review','exact session switch approval '+JSON.stringify(cancelledSwitchApproval));
            await named('Cancel equipment review');await wait(()=>!host.querySelector('[data-workout-equipment-review]'),'cancel attachment review');check(same(firstCable,await store.read()),'switch cancellation unchanged');
            const revokedSwitchResult=await session.acceptWorkoutEquipment({workspaceRevision:firstCable.revision,review:cancelledSwitchApproval,accepted:true});
            check(revokedSwitchResult.reason==='EXACT_EQUIPMENT_SWITCH_APPROVAL_REQUIRED'&&same(firstCable,await store.read()),'cancelled approval refused by session');
            await named('Review equipment switch');await wait(()=>host.querySelector('[data-workout-equipment-review]'),'renewed attachment switch review');await idle();
            const navigationSwitchApproval=await session.reviewWorkoutEquipment(switchConsentRequest);
            check(navigationSwitchApproval.status==='equipment_switch_review','exact approval before navigation');
            await named('Back to workout');await wait(()=>host.querySelector('[data-workout-exercise-heading]'),'navigate from switch review');await idle();
            check((await session.acceptWorkoutEquipment({workspaceRevision:firstCable.revision,review:navigationSwitchApproval,accepted:true})).reason==='EXACT_EQUIPMENT_SWITCH_APPROVAL_REQUIRED'&&same(firstCable,await store.read()),'navigation revokes exact switch approval');
            await openSwitch();await click('[data-attachment-choice="straight"]');field(await button('[data-switch-calibration]'),30);await selectPermission('allowPartial');
            await named('Review equipment switch');await wait(()=>host.querySelector('[data-workout-equipment-review]'),'renewed attachment switch after navigation');
            await named('Apply reviewed equipment change');await wait(()=>host.querySelector('[data-workout-exercise-heading]'),'return after attachment switch');await idle();
            const mixed=await store.read(),mixedRows=mixed.activeWorkout.rows.filter(r=>r.identity.slotId==='setup:curl'&&r.kind==='working');
            check(same(mixedRows[0],firstCableRow)&&mixedRows.slice(1).every(r=>r.identity.attachmentId==='straight'&&r.target.load===30)&&same(mixed.activeWorkout.issuance,start.activeWorkout.issuance),'actual attachment switch keeps original logged rope set and exact remaining targets');
            await click('[data-workout-exercise-heading="setup:curl"] [data-workout-tool="info"]');
            const mixedInfo=await wait(()=>host.querySelector('[data-workout-registered-setups="setup:curl"]'),'mixed actual setup information');
            check(mixedInfo.textContent.includes('Rope')&&mixedInfo.textContent.includes('Straight bar (straight)')&&
                mixedInfo.textContent.includes('1 logged · 0 pending · 1 working sets')&&mixedInfo.textContent.includes('0 logged · 2 pending · 2 working sets')&&same(mixed,await store.read()),'exact separate mixed setup display and counts');
            const mixedPanel=mixedInfo.closest('[role="dialog"]');
            await wait(()=>{const st=getComputedStyle(mixedPanel);return mixedPanel.dataset.piSurface==='1'&&Number(st.getPropertyValue('--pi-surface-opacity'))>=.999&&Math.abs(parseFloat(st.getPropertyValue('--pi-surface-y')))<.5&&Number(st.opacity)>=.999;},'mixed information sheet settled');
            mixedInfo.scrollIntoView({block:'center',behavior:'instant'});await capture('scheduled-mixed-attachment-info');
            await named('Close exercise info');await wait(()=>!host.querySelector('[data-workout-exercise-info]'),'close mixed setup info');
            unmount();store.close();await open();mount();await idle();await wait(()=>host.querySelector('[data-workout-exercise-heading]'),'cold scheduled switch replay');
            check(same(mixed,await store.read()),'cold active mixed setup snapshot');
            await logOne();await logOne();const scheduledDone=await finish(),scheduledReceipts=scheduledDone.coachingReceipts.filter(r=>r.workoutId===activeId);
            const performed=receipt=>receipt?.sets.filter(r=>r.status==='performed')??[];
            const angleReceipt=scheduledReceipts.find(r=>r.identity.equipmentInstanceId==='incline-45'),ropeReceipt=scheduledReceipts.find(r=>r.identity.attachmentId==='rope'),straightReceipt=scheduledReceipts.find(r=>r.identity.attachmentId==='straight');
            check(scheduledReceipts.length===3&&performed(angleReceipt).length===3&&performed(angleReceipt).every(r=>r.load===25)&&performed(ropeReceipt).length===1&&performed(ropeReceipt)[0].load===25&&performed(straightReceipt).length===2&&performed(straightReceipt).every(r=>r.load===30)&&
                same(scheduledDone.finishedWorkouts.slice(0,-1),restored.finishedWorkouts)&&same(scheduledDone.coachingReceipts.filter(r=>r.workoutId!==activeId),restored.coachingReceipts)&&same(scheduledDone.gymRegistry,restored.gymRegistry),'six actual scheduled working sets and three separate exact receipts');
            const setupEvidence={actual:true,library:true,attachmentDisambiguation:true,exactStartChoices:true,exactWorkoutInfo:true,angleWorkouts:2,workingSets:4,distinctReceipts:true,originalWorkoutUnchanged:true,registryUnchanged:true,
                scheduledAngleSwitch:true,scheduledAttachmentSwitch:true,visualPicker:true,compactAnglePicker:true,groupedSetupChoices:true,angleRegistrationPreset:true,preWorkoutAnglePicker:true,preWorkoutAttachmentPicker:true,sharedAttachmentReferences:true,freestyleExactSetupDraft:true,mixedSetupDisclosure:true,selectionPermissionReset:true,switchConsentRevoked:true,switchNavigationRevoked:true,calibrationReset:true,exactSelectedHistory:true,noBorrowedHistory:true,switchCancel:true,mixedReceiptPartition:true,coldSwitchReplay:true,scheduledWorkingSets:6,scheduledReceipts:3,
                visualAttachments:true,unknownAttachmentNotGuessed:true,actualRegistration:true,registrationCancel:true,exactSharedStock:true,pulleyRegistration:true,unknownSettingsPreserved:true,actualEncryptedRestore:true,coldSetupReplay:true,restoredReceipts:true};
            console.log('M3E_MOUNTED_REGISTERED_SETUP',JSON.stringify(setupEvidence));
            return {actual:true,defaultVideo:true,explicitOptIn:true,noAutoplay:true,...focusedFigureEvidence,workoutFormEvidence,actualWorkoutCompletion:true,freestyleCloseConsentRevoked:true,freestyleCancelConsentRevoked:true,setupEvidence};
        }
        await click('[data-workout-completion-history]');const history=await wait(()=>host.querySelector('[data-history-workout]'),'completed History');await idle();
        check(history.dataset.historyWorkout===id&&history.textContent.includes('Freestyle')&&history.querySelectorAll('[data-history-row]').length===3,'exact History rows');
        const firstRecap=history.querySelector('[data-rewrite-recap="workout-recap"]');firstRecap.open=true;
        const recapLines=[...firstRecap.querySelectorAll('[data-recap-line]')].map(n=>n.textContent);
        check(recapLines.includes('5m 0s recorded timer')&&recapLines.includes('1 recorded equipment group')&&recapLines.some(l=>l.includes('Dumbbell Curl')&&l.includes('25 lb × 9')&&l.includes('estimated 1RM 32.5 lb')),'exact replayed elapsed timer and engine estimate '+JSON.stringify(recapLines));
        check(firstRecap.querySelector('[data-recap-preview]').textContent.includes('not a tested maximum or personal record')&&!firstRecap.querySelector('[data-recap-preview]').textContent.includes('free-gym'),'recap honest estimate and no identifiers');
        check(!recapLines.some(l=>l.includes('verified personal-record'))&&!recapLines.includes('0 kg × reps'),'first exposure not a PR, unused unit omitted');
        await prepareRecap(firstRecap,{index:0,text:'3 working sets · 27 reps',capture:'freestyle-rich-workout-recap'});
        check(same(complete,await store.read()),'history and recap immutable');
        await navigateTrainingPage(document,'Progress');await idle();
        const total=await wait(()=>host.querySelector('[data-overview-working-sets]'),'Progress overview');
        check(total.dataset.overviewWorkingSets==='3'&&host.querySelector('[data-overview-reps]').dataset.overviewReps==='27','Progress exact unscheduled actuals');
        const firstWeeklyRecap=host.querySelector('[data-rewrite-recap="weekly-recap"]');
        check([...firstWeeklyRecap.querySelectorAll('[data-recap-line]')].some(n=>n.textContent==='1 of 7 days trained'),'weekly recap exact trained day');
        const firstWeeklyLines=[...firstWeeklyRecap.querySelectorAll('[data-recap-line]')].map(n=>n.textContent);check(firstWeeklyLines[0]==='1 completed workout'&&!firstWeeklyLines.includes('0 kg × reps'),'weekly singular grammar and unused unit');
        await prepareRecap(firstWeeklyRecap,{index:1,text:'3 working sets · 27 reps',capture:'freestyle-rich-weekly-recap'});
        const richRecapEvidence={actual:true,exactWorkingRows:true,exactTimer:true,exactStrength:true,estimateDisclosure:true,identifiersExcluded:true,weeklyTrainedDays:true,actualPng:true,discard:true,readOnly:same(complete,await store.read()),durationMs:300000,estimated1RM:3250};
        (await wait(()=>[...host.querySelectorAll('button')].find(b=>b.textContent==='View training volume'&&!b.disabled),'open verified volume')).click();
        const recovery=await wait(()=>host.querySelector('[data-muscle-recovery-evidence]'),'mounted recovery evidence');await idle();
        const direct=[...recovery.querySelectorAll('[data-muscle-recovery-row]')];
        check(direct.length>0&&direct.every(r=>r.dataset.recoverySets==='3'&&r.dataset.recoverySessions==='1'&&Number(r.dataset.recoveryLastCompleted)===complete.finishedWorkouts[0].finishedAt),'exact direct recovery exposure');
        check(recovery.textContent.includes('not a recovery score')&&same(complete,await store.read()),'recovery disclosure and immutable actuals');
        const firstRecovery=direct.map(r=>({id:r.dataset.muscleRecoveryRow,sets:Number(r.dataset.recoverySets)}));
        check(firstRecovery.some(r=>r.id==='direct.biceps'&&r.sets===3),'exact first biceps exposure');
        await capture('freestyle-recovery-single');
        await navigateTrainingPage(document,'Home');await idle();await click('[data-freestyle-open]');await idle();
        const sf=await wait(()=>host.querySelector('[data-freestyle-save-form]'),'save completed routine');
        field(sf.querySelector('[data-freestyle-source]'),id);field(sf.elements.routineName,'Curl day');
        await click('[data-freestyle-save]');await wait(()=>host.querySelector('[data-freestyle-routine-review="save"]'),'routine review');await idle();
        check(host.querySelector('[data-freestyle-focused-review="true"]')&&!host.querySelector('[data-home-gallery-open],[data-training-library],[data-game-plan]'),'routine review has focused context');
        const abandonedRoutineReview=lastRoutineReview;check(abandonedRoutineReview?.status==='freestyle_routine_change_review','actual mounted routine approval captured');
        await navigateTrainingPage(document,'Progress');await idle();
        check(!host.querySelector('[data-freestyle-panel]')&&(await session.acceptFreestyleRoutineChange({review:abandonedRoutineReview,accepted:true})).reason==='EXACT_FREESTYLE_ROUTINE_APPROVAL_REQUIRED'&&same(complete,await store.read()),'navigation revokes routine consent and preserves workout');
        await navigateTrainingPage(document,'Home');await idle();await click('[data-freestyle-open]');await idle();
        const reopenedSave=await wait(()=>host.querySelector('[data-freestyle-save-form]'),'fresh routine form');
        field(reopenedSave.querySelector('[data-freestyle-source]'),id);field(reopenedSave.elements.routineName,'Curl day');
        await click('[data-freestyle-save]');await wait(()=>host.querySelector('[data-freestyle-routine-review="save"]'),'renewed routine review');await idle();
        await click('[data-freestyle-confirm-routine]');await wait(()=>host.querySelector('[data-freestyle-routine]'),'saved routine');await idle();
        const withRoutine=await store.read();check(same(withRoutine.finishedWorkouts,complete.finishedWorkouts),'routine source immutable');
        await capture('freestyle-routines');
        await click('[data-freestyle-reuse]');await wait(()=>host.querySelector('[data-freestyle-start-review]'),'routine reuse review');await idle();
        await click('[data-freestyle-confirm-start]');await wait(()=>host.querySelector('[data-freestyle-active]'),'routine workout issued');await idle();
        const repeated=await store.read();check(same(repeated.activeWorkout.issuance.exercises,started.activeWorkout.issuance.exercises),'exact routine reissuance '+JSON.stringify({expected:started.activeWorkout.issuance.exercises,actual:repeated.activeWorkout.issuance.exercises}));
        const initialRows=structuredClone(repeated.activeWorkout.rows);
        await click('[data-live-addition-open]');await idle();
        const liveSelect=await wait(()=>host.querySelector('[data-live-addition-option]'),'live addition choices');
        const cable=[...liveSelect.options].find(o=>o.value!==''&&o.textContent.includes('Cable'))?.value;check(cable!==undefined,'exact live addition scope');field(liveSelect,cable);
        const addForm=await wait(()=>host.querySelector('[data-live-addition-form]'),'actual live addition form');
        addForm.elements.load.value='30';addForm.elements.sets.value='2';addForm.elements.reps.value='10';addForm.elements.rir.value='2';addForm.elements.restSeconds.value='90';
        addForm.requestSubmit();await wait(()=>host.querySelector('[data-live-addition-review]'),'review live exercise');await idle();
        check(same(repeated,await store.read()),'addition review immutable');
        (await wait(()=>[...host.querySelectorAll('button')].find(b=>b.textContent==='Cancel addition review'&&!b.disabled),'cancel live addition')).click();
        await wait(()=>!host.querySelector('[data-live-addition-review]'),'cancel leaves draft');
        const renewedForm=await wait(()=>host.querySelector('[data-live-addition-form]'),'remounted live addition draft');
        check(renewedForm.isConnected&&renewedForm!==addForm,'review remounts the form');
        renewedForm.elements.load.value='30';renewedForm.elements.sets.value='2';renewedForm.elements.reps.value='10';renewedForm.elements.rir.value='2';renewedForm.elements.restSeconds.value='90';
        renewedForm.requestSubmit();await wait(()=>host.querySelector('[data-live-addition-review]'),'renewed live review');await idle();
        (await wait(()=>[...host.querySelectorAll('button')].find(b=>b.textContent==='Add reviewed exercise'&&!b.disabled),'approve live addition')).click();
        await idle();await wait(()=>host.querySelectorAll('[data-row-id]').length===5,'new live rows');
        const added=await store.read();check(same(added.activeWorkout.rows.slice(0,3),initialRows)&&added.activeWorkout.rows.length===5&&added.activeWorkout.liveAddedExercises.length===1,'original rows unchanged');
        // Reopen after the addition; the normal executable focus points to
        // the first pending row, then moves to the added slot automatically.
        unmount();store.close();await open();mount();await wait(()=>host.querySelector('[data-freestyle-active]'),'cold reopen added rows');await idle();
        check(same(added,await store.read()),'live addition cold replay exact');
        for(let i=0;i<5;i++)await logOne();
        const twice=await finish();
        check(twice.coachingReceipts.length===3&&twice.finishedWorkouts[1].rows.length===5,'added exercise receipt');
        const candidate=await controller.readFreestyleDashboard();check(candidate.sources.some(x=>x.workoutId===twice.finishedWorkouts[1].workoutId&&x.workingSets===5&&x.exerciseCount===2),'added exercise available in source routine');
        check(twice.finishedWorkouts.length===2&&same(twice.finishedWorkouts[0],complete.finishedWorkouts[0]),'both completed workouts preserved');
        const password='freestyle mounted backup passphrase',backup=await session.exportBackup({workspaceRevision:twice.revision,password});
        check(backup.status==='encrypted_backup_ready','encrypted routine backup');
        await click('[data-freestyle-open]');await idle();await click('[data-freestyle-remove]');
        await wait(()=>host.querySelector('[data-freestyle-routine-review="remove"]'),'routine removal review');await idle();
        await click('[data-freestyle-confirm-routine]');await wait(()=>!host.querySelector('[data-freestyle-routine]')&&!host.querySelector('[data-freestyle-routine-review]'),'routine removed');await idle();
        const removed=await store.read();check(same(removed.finishedWorkouts,twice.finishedWorkouts),'removal retains actuals');
        const safety=await session.exportBackup({workspaceRevision:removed.revision,password});check(safety.status==='encrypted_backup_ready','safety backup');
        const review=await session.reviewRestore({workspaceRevision:removed.revision,backup:backup.backup,password});
        check(review.status==='workspace_restore_review','restore reviewed');
        const restore=await session.acceptRestore({workspaceRevision:removed.revision,backup:backup.backup,password,safetyBackup:safety.backup,safetyPassword:password,
            fingerprint:review.approvalFingerprint,accepted:true,safetySaved:true});
        check(restore.status==='workspace_restored',JSON.stringify(restore));
        unmount();store.close();await open();mount();await idle();await click('[data-freestyle-open]');await idle();
        await wait(()=>host.querySelector('[data-freestyle-routine]'),'restored routine cold reopen');
        const after=await store.read();
        check(same(after.finishedWorkouts,twice.finishedWorkouts)&&same(after.coachingReceipts,twice.coachingReceipts)&&after.plans.length===0,'restored exact history');
        check(same(old,[localStorage.getItem('wpb:v1'),localStorage.getItem('wpb:live')]),'original storage unchanged');
        await navigateTrainingPage(document,'Progress');await idle();
        await wait(()=>host.querySelector('[data-overview-working-sets]'),'restored Progress');
        (await wait(()=>[...host.querySelectorAll('button')].find(b=>b.textContent==='View training volume'&&!b.disabled),'open restored volume')).click();
        const restoredRecovery=await wait(()=>host.querySelector('[data-muscle-recovery-evidence]'),'restored recovery evidence');await idle();
        await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
        const rail=host.querySelector('.wpb-rewrite-progress-tabs'),tabs=[...rail.querySelectorAll('[role="tab"]')];
        const selected=tabs.filter(t=>t.getAttribute('aria-selected')==='true');
        check(tabs.length===5&&selected.length===1&&selected[0].textContent.trim()==='Volume','exact semantic Volume tab');
        check(getComputedStyle(rail,'::before').display==='none'||getComputedStyle(rail,'::before').content==='none','no displaced shared selection track');
        check(!['transparent','rgba(0, 0, 0, 0)'].includes(getComputedStyle(selected[0]).backgroundColor),'selected button owns its fill');
        check(tabs.every((t,i)=>i===0||tabs[i-1].getBoundingClientRect().right<=t.getBoundingClientRect().left+1),'tab targets do not overlap');
        const biceps=restoredRecovery.querySelector('[data-muscle-recovery-row="direct.biceps"]');
        check(biceps&&biceps.dataset.recoverySets==='8'&&biceps.dataset.recoverySessions==='2'&&
            Number(biceps.dataset.recoveryLastCompleted)===twice.finishedWorkouts[1].finishedAt,'exact two distinct direct exposures and latest completion');
        check(restoredRecovery.textContent.includes('not a recovery score')&&same(after,await store.read()),'restored recovery read-only and uncertainty');
        await capture('freestyle-recovery-restored');
        // Separate third workout preserves the exact accepted two-workout recovery fixture.
        // Returning from Progress may retain the already-open routine picker.
        await navigateTrainingPage(document,'Home');await idle();
        if(!host.querySelector('[data-freestyle-panel]')){await click('[data-freestyle-open]');await idle();}
        await wait(()=>host.querySelector('[data-freestyle-routine]'),'retained or reopened routine picker');
        await click('[data-freestyle-reuse]');await wait(()=>host.querySelector('[data-freestyle-start-review]'),'third routine review');await idle();
        await click('[data-freestyle-confirm-start]');await wait(()=>host.querySelector('[data-freestyle-active]'),'third routine active');await idle();
        for(let i=0;i<3;i++)await logOne();
        const base=await store.read(),slot=base.activeWorkout.rows[0].identity.slotId;
        await click('[data-add-live-set]');await wait(()=>host.querySelector('[data-live-set-review]'),'Freestyle added set review');await idle();
        check(host.querySelector('[data-live-set-review]').textContent.includes('Workout working sets 3 → 4')&&same(base,await store.read()),'exact review dose and immutable state');
        await new Promise(resolve=>setTimeout(resolve,350));
        await capture('freestyle-added-set-review');
        (await wait(()=>[...host.querySelectorAll('button')].find(b=>b.textContent==='Cancel added set'&&!b.disabled),'cancel added set')).click();
        await wait(()=>!host.querySelector('[data-live-set-review]'),'cancelled set review');check(same(base,await store.read()),'cancel immutable');
        async function addSet(){
            await click('[data-add-live-set]');await wait(()=>host.querySelector('[data-live-set-review]'),'renewed set review');await idle();
            (await wait(()=>[...host.querySelectorAll('button')].find(b=>b.textContent==='Add reviewed set'&&!b.disabled),'approve added set')).click();
            await wait(()=>host.querySelector('[data-remove-live-set]'),'added set mounted');await idle();
            return store.read();
        }
        const pending=await addSet();
        check(pending.activeWorkout.rows.length===4&&same(pending.activeWorkout.rows.slice(0,3),base.activeWorkout.rows)&&
            pending.activeWorkout.rows[3].manualSupplementalSet===true,'exact extra row and original actuals');
        await click('[data-remove-live-set]');await wait(()=>!host.querySelector('[data-remove-live-set]'),'pending extra removed');await idle();
        check(same((await store.read()).activeWorkout.rows,base.activeWorkout.rows),'pending removal preserves base rows');
        const readded=await addSet();
        unmount();store.close();await open();mount();await wait(()=>host.querySelector('[data-freestyle-active]'),'extra set cold reopen');await idle();
        check(same(readded,await store.read()),'extra set exact cold replay');
        await logOne();const third=await finish(),receipt=third.coachingReceipts.find(r=>r.workoutId===third.finishedWorkouts[2].workoutId);
        check(receipt?.sets.length===3&&receipt.supplementalSets?.length===1&&receipt.supplementalSets[0].actual.reps===9&&
            receipt.supplementalSets[0].actual.load===25&&receipt.supplementalSets[0].target.owner==='manual','separate supplemental receipt');
        check(same(third.finishedWorkouts.slice(0,2),after.finishedWorkouts)&&third.plans.length===0,'prior history immutable');
        const extraDashboard=await controller.readFreestyleDashboard();
        check(extraDashboard.sources.some(x=>x.workoutId===third.finishedWorkouts[2].workoutId&&x.workingSets===4),'supplemental routine source');
        await click('[data-workout-completion-history]');await wait(()=>host.querySelector('[data-history-workout]'),'extra History');await idle();
        check(host.querySelector('[data-history-workout]').querySelectorAll('[data-history-row]').length===4,'four actual History rows');
        const firstExtraHistoryLabel=host.querySelector('[data-history-extra-work="supplemental"]');
        firstExtraHistoryLabel.closest('[data-history-recorded-rows]').open=true;
        firstExtraHistoryLabel.scrollIntoView({block:'center',behavior:'instant'});
        check(firstExtraHistoryLabel.getBoundingClientRect().height>0,'supplemental actual visible before capture');
        await new Promise(resolve=>setTimeout(resolve,350));
        await capture('freestyle-added-set-history');
        // Fourth workout: one extra in each of two independent slots,
        // including a live-added exercise. Keep the accepted third intact.
        await navigateTrainingPage(document,'Home');await idle();
        if(!host.querySelector('[data-freestyle-panel]')){await click('[data-freestyle-open]');await idle();}
        await click('[data-freestyle-reuse]');await wait(()=>host.querySelector('[data-freestyle-start-review]'),'fourth routine review');await idle();
        await click('[data-freestyle-confirm-start]');await wait(()=>host.querySelector('[data-freestyle-active]'),'fourth routine active');await idle();
        for(let i=0;i<3;i++)await logOne();
        const fourthBase=await store.read(),firstSlot=fourthBase.activeWorkout.rows[0].identity.slotId;
        await addSet();await logOne();
        const firstExtra=await store.read();
        const duplicate=await controller.reviewLiveSetAddition({expectedWorkspaceRevision:firstExtra.revision,
            expectedRevision:firstExtra.activeWorkout.revision,choice:{slotId:firstSlot}});
        check(duplicate.status!=='live_set_addition_review'&&same(firstExtra,await store.read()),'same-slot second extra refused');
        await click('[data-live-addition-open]');await idle();
        const fourthSelect=await wait(()=>host.querySelector('[data-live-addition-option]'),'fourth live addition choices');
        const fourthCable=[...fourthSelect.options].find(o=>o.value!==''&&o.textContent.includes('Cable'))?.value;
        check(fourthCable!==undefined,'fourth exact cable scope');field(fourthSelect,fourthCable);
        const fourthForm=await wait(()=>host.querySelector('[data-live-addition-form]'),'fourth addition form');
        fourthForm.elements.load.value='30';fourthForm.elements.sets.value='2';fourthForm.elements.reps.value='10';fourthForm.elements.rir.value='2';fourthForm.elements.restSeconds.value='90';
        fourthForm.requestSubmit();await wait(()=>host.querySelector('[data-live-addition-review]'),'fourth addition review');await idle();
        (await wait(()=>[...host.querySelectorAll('button')].find(b=>b.textContent==='Add reviewed exercise'&&!b.disabled),'approve fourth live addition')).click();
        await wait(()=>host.querySelectorAll('[data-row-id]').length===6,'six rows after live addition');await idle();
        await logOne();await logOne();
        const beforeCableExtra=await store.read(),cableSlot=beforeCableExtra.activeWorkout.liveAddedExercises[0].identity.slotId;
        await click('[data-add-live-set="'+CSS.escape(cableSlot)+'"]');await wait(()=>host.querySelector('[data-live-set-review]'),'live-added slot extra review');await idle();
        check(host.querySelector('[data-live-set-review]').textContent.includes('Workout working sets 6 → 7')&&same(beforeCableExtra,await store.read()),'live-added slot exact dose and read-only review');
        (await wait(()=>[...host.querySelectorAll('button')].find(b=>b.textContent==='Add reviewed set'&&!b.disabled),'approve cable extra')).click();
        await wait(()=>host.querySelectorAll('[data-row-id]').length===7,'seven actual rows');await idle();
        const twoExtras=await store.read();
        check(twoExtras.activeWorkout.rows.filter(r=>r.manualSupplementalSet).length===2&&
            same(twoExtras.activeWorkout.rows.slice(0,6),beforeCableExtra.activeWorkout.rows),'separate slot extras preserve original rows');
        unmount();store.close();await open();mount();await wait(()=>host.querySelector('[data-freestyle-active]'),'two extra slots cold reopen');await idle();
        check(same(twoExtras,await store.read()),'two extras exact cold replay');
        await logOne();const fourth=await finish(),fourthId=fourth.finishedWorkouts[3].workoutId;
        const scopedReceipts=fourth.coachingReceipts.filter(r=>r.workoutId===fourthId);
        check(scopedReceipts.length===2&&scopedReceipts.every(r=>r.supplementalSets?.length===1)&&
            scopedReceipts.some(r=>r.identity.slotId===cableSlot&&r.sets.length===2&&r.supplementalSets[0].actual.load===30&&r.supplementalSets[0].actual.reps===11)&&
            scopedReceipts.some(r=>r.identity.slotId===firstSlot&&r.sets.length===3&&r.supplementalSets[0].actual.load===25),'two separate exact scoped receipts');
        check(same(fourth.finishedWorkouts.slice(0,3),third.finishedWorkouts),'all prior actuals immutable');
        const fourthDashboard=await controller.readFreestyleDashboard();
        check(fourthDashboard.sources.some(x=>x.workoutId===fourthId&&x.workingSets===7&&x.exerciseCount===2),'seven-set two-slot routine source');
        await click('[data-workout-completion-history]');await wait(()=>host.querySelector('[data-history-workout]'),'two extra slots History');await idle();
        check(host.querySelector('[data-history-workout]').querySelectorAll('[data-history-row]').length===7&&
            host.querySelector('[data-history-workout]').querySelectorAll('[data-history-extra-work="supplemental"]').length===2,'all seven actuals with both supplemental labels');
        const secondExtra=host.querySelectorAll('[data-history-extra-work="supplemental"]')[1];
        secondExtra.closest('[data-history-recorded-rows]').open=true;
        secondExtra.scrollIntoView({block:'center',behavior:'instant'});
        check(secondExtra.getBoundingClientRect().height>0,'multi-slot supplemental actual visible before capture');
        await new Promise(resolve=>setTimeout(resolve,350));await capture('freestyle-multi-slot-extra-history');
        // Gallery remains a read-only source; starters enter the exact same
        // mounted builder and never execute an original generation seed.
        await navigateTrainingPage(document,'Home');await idle();await click('[data-home-gallery-open]');await idle();
        const gallery=await wait(()=>host.querySelector('[data-program-gallery] [data-gallery-count="12"]')?.closest('[data-program-gallery]'),'original twelve gallery entries');
        check(gallery.querySelectorAll('[data-gallery-entry]').length===12&&gallery.querySelectorAll('[data-gallery-supported="true"]').length===12&&
            gallery.querySelectorAll('[data-gallery-legacy-disclosure]').length===0&&gallery.querySelectorAll('[data-gallery-use]').length===12,'exact inventory and bounded supported mappings');
        check(same(fourth,await store.read()),'gallery read-only');
        const emptyCreate=host.querySelector('[data-program-create-options="empty"]');
        const emptyControls=[...emptyCreate?.querySelectorAll('button')??[]].map(node=>({label:node.textContent.trim(),height:node.getBoundingClientRect().height,width:node.getBoundingClientRect().width}));
        check(!!emptyCreate&&!host.querySelector('[data-program-section-directory]')&&!host.querySelector('[data-program-directory-shortcut]')&&
            emptyControls.length===2&&emptyControls[0].label==='Create plan'&&emptyControls[1].label==='Browse program gallery'&&
            emptyControls.every(c=>c.width>=47.9&&c.height>=47.9)&&emptyCreate.querySelector('[data-gallery-open]').getAttribute('aria-expanded')==='true',
            'empty Program has one direct creation surface and no redundant directory '+JSON.stringify(emptyControls));
        console.log('M3E_EMPTY_PROGRAM_CREATION',JSON.stringify({actual:true,controls:emptyControls,duplicateDirectory:false,galleryOpen:true,immutable:true}));
        await capture('program-gallery-inventory');
        field(gallery.querySelector('[data-gallery-filter]'),'legacy');
        await wait(()=>gallery.querySelectorAll('[data-gallery-entry]').length===0&&gallery.textContent.includes('No matching programs.'),'all twelve original entries have audited starter mappings');
        check(!gallery.querySelector('[data-gallery-use]')&&same(fourth,await store.read()),'legacy-only empty filter is read-only and cannot issue original seed');
        await capture('program-gallery-legacy-filter-empty');
        field(gallery.querySelector('[data-gallery-filter]'),'all');
        field(gallery.querySelector('[data-gallery-search]'),'Upper / Lower — 4 day');
        await wait(()=>gallery.querySelectorAll('[data-gallery-entry]').length===1,'exact search result');
        await click('[data-gallery-use="PI-6RCM-C60F-ZR00-000E-JF50-4M"]');
        const builder=await wait(()=>host.querySelector('.wpb-rewrite-builder'),'canonical starter draft');await idle();
        const value=title=>[...builder.querySelectorAll('label')].find(l=>l.firstChild?.textContent===title)?.querySelector('input,select')?.value;
        check(value('Plan name')==='Upper / Lower — 4 day'&&value('Weekly split')==='upper_lower'&&value('Days per week')==='4'&&value('Maximum minutes per workout')==='90'&&
            value('Experience')==='intermediate'&&value('Volume approach')==='balanced'&&same(fourth,await store.read()),'exact starter intent and immutable workspace');
        await click('[data-plan-creation] .wpb-rewrite-chrome button[aria-label="Back"]');await idle();
        await click('[data-gallery-open]');await wait(()=>host.querySelector('[data-gallery-draft-protected]'),'existing draft protected');await idle();
        await wait(()=>host.querySelector('[data-gallery-count="12"]'),'protected gallery inventory');
        check([...host.querySelectorAll('[data-gallery-use]')].every(b=>b.disabled),'all starter choices disabled with existing draft');
        await capture('program-gallery-protected');
        await click('[data-gallery-close]');
        (await wait(()=>[...host.querySelectorAll('button')].find(b=>b.textContent==='Resume plan draft'&&!b.disabled),'resume protected draft')).click();
        await wait(()=>host.querySelector('.wpb-rewrite-builder'),'retained starter draft');await idle();
        check([...host.querySelectorAll('.wpb-rewrite-builder label')].find(l=>l.firstChild?.textContent==='Plan name')?.querySelector('input')?.value==='Upper / Lower — 4 day','original starter draft retained');
        await click('[data-builder-go-to="6"]');await wait(()=>host.querySelector('[data-builder-choice-details]'),'starter choices review');await idle();
        await capture('program-gallery-starter-choices');
        (await wait(()=>[...host.querySelectorAll('button')].find(b=>b.textContent==='Review new plan'&&!b.disabled),'construct reviewed starter')).click();
        const reviewed=await wait(()=>host.querySelector('[data-settings-review]'),'canonical engine review');await idle();
        check(reviewed.querySelectorAll('[data-reviewed-week-card]').length===4&&reviewed.querySelectorAll('[data-reviewed-day]').length===16&&
            reviewed.querySelectorAll('[data-reviewed-slot]').length>0&&same(fourth,await store.read()),'actual four-week canonical review, exact day count and read-only history');
        await capture('program-gallery-engine-review');
        (await wait(()=>[...host.querySelectorAll('button')].find(b=>b.textContent==='Cancel review'&&!b.disabled),'cancel starter review')).click();
        await wait(()=>!host.querySelector('[data-settings-review]')&&host.querySelector('.wpb-rewrite-builder'),'cancel keeps starter draft');await idle();
        check(same(fourth,await store.read()),'cancel preserves exact prior actuals and workspace');
        const discard=host.querySelector('.wpb-rewrite-draft-discard');
        check(discard,'explicit original starter draft discard');discard.open=true;
        (await wait(()=>[...discard.querySelectorAll('button')].find(b=>b.textContent==='Discard plan draft'&&!b.disabled),'discard starter draft')).click();
        await idle();await click('[data-gallery-open]');await wait(()=>host.querySelector('[data-gallery-count="12"]'),'new gallery inventory');await idle();
        const focused=host.querySelector('[data-gallery-entry="PI-B8P4-C680-0000-FWJV-04EE-0AP"]');
        check(focused?.querySelector('[data-gallery-focus]')?.textContent.includes('Hamstrings'),'focused starter disclosure');
        await click('[data-gallery-use="PI-B8P4-C680-0000-FWJV-04EE-0AP"]');
        const focusedBuilder=await wait(()=>host.querySelector('.wpb-rewrite-builder'),'hamstring focused draft');await idle();
        const focusedValue=title=>[...focusedBuilder.querySelectorAll('label')].find(l=>l.firstChild?.textContent===title)?.querySelector('input,select')?.value;
        check(focusedValue('Plan name')==='PPL — hamstring emphasis'&&focusedValue('Weekly split')==='ppl'&&focusedValue('Days per week')==='6'&&focusedValue('Hamstrings')==='high','exact editable focused choices');
        await click('[data-builder-go-to="6"]');await wait(()=>host.querySelector('[data-builder-choice-details]'),'focused choice review');await idle();
        await capture('program-gallery-hamstring-choices');
        (await wait(()=>[...host.querySelectorAll('button')].find(b=>b.textContent==='Review new plan'&&!b.disabled),'construct focused starter')).click();
        const focusedReview=await wait(()=>host.querySelector('[data-settings-review]'),'canonical focused engine review');await idle();
        check(focusedReview.querySelectorAll('[data-reviewed-week-card]').length===4&&focusedReview.querySelectorAll('[data-reviewed-day]').length===24&&
            focusedReview.querySelectorAll('[data-reviewed-slot]').length>0&&same(fourth,await store.read()),'actual focused four-week canonical review and unchanged actuals');
        await capture('program-gallery-hamstring-review');
        (await wait(()=>[...host.querySelectorAll('button')].find(b=>b.textContent==='Cancel review'&&!b.disabled),'cancel focused review')).click();
        await wait(()=>!host.querySelector('[data-settings-review]')&&host.querySelector('.wpb-rewrite-builder'),'focused draft retained');await idle();
        check(same(fourth,await store.read()),'focused gallery cancel immutable');
        // Review a new mixed-phase starter using the exact same canonical
        // constructor as ordinary creation. Never execute the original seed.
        const hybridDiscard=host.querySelector('.wpb-rewrite-draft-discard');check(hybridDiscard,'explicit prior draft discard');hybridDiscard.open=true;
        (await wait(()=>[...hybridDiscard.querySelectorAll('button')].find(b=>b.textContent==='Discard plan draft'&&!b.disabled),'discard focused draft for hybrid')).click();
        await idle();await click('[data-gallery-open]');await wait(()=>host.querySelector('[data-gallery-count="12"]'),'hybrid gallery inventory');await idle();
        const hybridEntry=host.querySelector('[data-gallery-entry="PI-6S5M-C60F-ZR00-000F-2GC0-4W"]');
        check(hybridEntry?.querySelector('[data-gallery-hybrid]')?.textContent.includes('Required bench press on Day 1 and back squat on Day 2')&&hybridEntry.textContent.includes('4 weeks Strength + hypertrophy'),'exact hybrid intent and mixed phase disclosure');
        await click('[data-gallery-use="PI-6S5M-C60F-ZR00-000F-2GC0-4W"]');
        const hybridBuilder=await wait(()=>host.querySelector('.wpb-rewrite-builder'),'hybrid editable draft');await idle();
        const hybridValue=title=>[...hybridBuilder.querySelectorAll('label')].find(l=>l.firstChild?.textContent===title)?.querySelector('input,select')?.value;
        check(hybridValue('Plan name')==='Hybrid Strength + Size'&&hybridValue('Weekly split')==='ulppl'&&hybridValue('Days per week')==='5'&&hybridValue('Maximum minutes per workout')==='90','exact hybrid five day choices');
        await click('[data-builder-go-to="6"]');await wait(()=>host.querySelector('[data-builder-choice-details]'),'hybrid choices');await idle();
        const hybridChoices=host.querySelector('[data-builder-choice-details]');
        check([...hybridChoices.querySelectorAll('.wpb-builder-review-blocks>li')].some(row=>row.querySelector('strong')?.textContent==='Strength + hypertrophy'&&row.querySelector('span')?.textContent==='4 weeks')&&hybridChoices.textContent.includes('d1 · Barbell Bench · 3 sets')&&hybridChoices.textContent.includes('d2 · Back Squat · 3 sets'),'exact mixed phase and explicit strength anchors');
        const hybridDetails=hybridChoices.querySelector('details');if(hybridDetails)hybridDetails.open=true;
        await capture('program-gallery-hybrid-choices');
        (await wait(()=>[...host.querySelectorAll('button')].find(b=>b.textContent==='Review new plan'&&!b.disabled),'construct hybrid')).click();
        await wait(()=>host.querySelector('[data-settings-review]')||host.querySelector('[data-builder-review-refusal]'),'hybrid canonical review or explicit refusal');await idle();
        const hybridReview=host.querySelector('[data-settings-review]');
        check(hybridReview,'hybrid construction must succeed, not refuse: '+host.querySelector('[data-builder-review-refusal]')?.textContent);
        const hybridWeeks=[...hybridReview.querySelectorAll('[data-reviewed-week-card]')];
        const hybridCatalog=(await import('../modules/next-engine/exercise-db.js')).EXERCISES;
        const readHybridRows=weeks=>weeks.map(w=>[...w.querySelectorAll('[data-reviewed-day]')].map(d=>({
            dayId:d.dataset.reviewedDay,minutes:Number(d.querySelector('[data-reviewed-session-minutes]')?.textContent.match(/([0-9]+(?:[.,][0-9]+)?) min/)?.[1]?.replace(',','.')),
            slots:[...d.querySelectorAll('[data-reviewed-slot]')].map(s=>({id:s.dataset.reviewedExercise,role:s.dataset.reviewedRole,sets:Number(s.querySelector('[data-reviewed-core]')?.textContent.match(/^([0-9]+) working sets/)?.[1]),reps:s.querySelector('[data-reviewed-core]')?.textContent}))
        })));
        const hybridRows=readHybridRows(hybridWeeks);
        check(hybridWeeks.length===4&&hybridWeeks.every(w=>w.querySelector('h3')?.textContent.includes('Strength + hypertrophy'))&&hybridRows.every(days=>days.map(d=>d.dayId).join(',')==='d1,d2,d3,d4,d5'),'actual audited four mixed weeks and five stable days');
        check(hybridRows.every(days=>days[0].slots.some(s=>s.id==='barbell_bench'&&s.role==='primary_strength'&&s.sets===3)&&days[1].slots.some(s=>s.id==='back_squat'&&s.role==='primary_strength'&&s.sets===3)&&days.slice(2).every(d=>d.slots.length>0&&d.slots.every(s=>['hypertrophy_compound','hypertrophy_isolation'].includes(s.role)))),'early exact anchors, late hypertrophy roles '+JSON.stringify(hybridRows));
        check(hybridRows.every(days=>days.every(d=>Number.isFinite(d.minutes)&&d.minutes<=90&&d.slots.every(s=>s.sets>=2&&hybridCatalog.some(e=>e.id===s.id&&!e.flags.bodyweight)))),'audited time, canonical IDs and productive dose');
        const hybridTotals=hybridRows.map(days=>days.reduce((n,d)=>n+d.slots.reduce((m,s)=>m+s.sets,0),0));
        check(same(fourth,await store.read()),'hybrid review is read-only');
        hybridReview.querySelector('[data-reviewed-week]')?.setAttribute('open','');
        hybridReview.querySelector('[data-reviewed-week-card]')?.scrollIntoView({block:'start',behavior:'instant'});await capture('program-gallery-hybrid-review');
        (await wait(()=>[...host.querySelectorAll('button')].find(b=>b.textContent==='Cancel review'&&!b.disabled),'cancel hybrid review')).click();
        await wait(()=>!host.querySelector('[data-settings-review]')&&host.querySelector('.wpb-rewrite-builder'),'hybrid draft retained');await idle();
        check(same(fourth,await store.read()),'hybrid cancellation immutable');
        const hybridEvidence={actual:true,exactSeedIdentity:true,editableChoices:true,mixedPhase:true,canonicalReview:true,earlyAnchors:true,lateHypertrophy:true,canonicalIds:true,productiveSets:true,timeCap:true,cancel:true,readOnly:true,weeks:4,sessions:20,weeklySets:hybridTotals};
        // Restore the previously retained focused draft for the remainder
        // of the existing independent gallery commit acceptance.
        const hd=host.querySelector('.wpb-rewrite-draft-discard');check(hd,'hybrid draft discard');hd.open=true;
        (await wait(()=>[...hd.querySelectorAll('button')].find(b=>b.textContent==='Discard plan draft'&&!b.disabled),'discard hybrid draft')).click();
        await idle();await click('[data-gallery-open]');await wait(()=>host.querySelector('[data-gallery-count="12"]'),'restore focused gallery choices');await idle();
        await click('[data-gallery-use="PI-B8P4-C680-0000-FWJV-04EE-0AP"]');await wait(()=>host.querySelector('.wpb-rewrite-builder'),'restored focused draft');await idle();
        // Empty active sessions have zero issuance rows and use the same clock
        // and exact live addition authority. No synthetic exercise is issued.
        await navigateTrainingPage(document,'Home');await idle();
        if(!host.querySelector('[data-freestyle-panel]')){await click('[data-freestyle-open]');await idle();}
        await click('[data-freestyle-empty-start]');await wait(()=>host.querySelector('[data-freestyle-start-review]'),'empty review');await idle();
        check(host.querySelector('[data-freestyle-start-review]').textContent.includes('0 working sets')&&same(fourth,await store.read()),'empty reviewed without writes');
        await click('[data-freestyle-confirm-start]');await wait(()=>host.querySelector('[data-empty-freestyle-active]'),'empty active workout');await idle();
        const empty=await store.read();
        check(empty.activeWorkout.rows.length===0&&empty.activeWorkout.issuance.exercises.length===0&&empty.activeWorkout.issuance.freestyle.emptyGymId===gym.id&&
            empty.workoutClockAnchor&&host.querySelector('[data-workout-header-control="finish"]').disabled,'exact empty clocked issuance and finish refusal');
        await capture('freestyle-empty-active');
        unmount();store.close();await open();mount();await wait(()=>host.querySelector('[data-empty-freestyle-active]'),'empty cold reopen');await idle();
        check(same(empty,await store.read()),'empty exact cold resume');
        await click('[data-empty-freestyle-discard]');await click('[data-empty-freestyle-cancel-discard]');await idle();
        check(same(empty,await store.read()),'discard cancel unchanged');
        await click('[data-empty-freestyle-discard]');await click('[data-empty-freestyle-confirm-discard]');await idle();
        await wait(()=>!host.querySelector('[data-empty-freestyle-active]'),'discard persisted');
        const discarded=await store.read();
        check(!discarded.activeWorkout&&!discarded.workoutClockAnchor&&same(discarded.finishedWorkouts,fourth.finishedWorkouts)&&same(discarded.coachingReceipts,fourth.coachingReceipts),'empty discard publishes no receipt or history');
        if(!host.querySelector('[data-freestyle-panel]')){await click('[data-freestyle-open]');await idle();}
        await click('[data-freestyle-empty-start]');await wait(()=>host.querySelector('[data-freestyle-start-review]'),'second empty review');await idle();
        await click('[data-freestyle-confirm-start]');await wait(()=>host.querySelector('[data-empty-freestyle-active]'),'second empty active');await idle();
        const secondEmpty=await store.read();
        await click('[data-live-addition-open]');await idle();
        const emptySelect=await wait(()=>host.querySelector('[data-live-addition-option]'),'empty first exercise choice');
        field(emptySelect,[...emptySelect.options].find(o=>o.value!==''&&o.textContent.includes('Cable')).value);
        const emptyForm=await wait(()=>host.querySelector('[data-live-addition-form]'),'empty first exercise form');
        emptyForm.elements.load.value='30';emptyForm.elements.sets.value='2';emptyForm.elements.reps.value='10';emptyForm.elements.rir.value='2';emptyForm.elements.restSeconds.value='90';
        emptyForm.requestSubmit();await wait(()=>host.querySelector('[data-live-addition-review]'),'empty first exercise review');await idle();
        check(same(secondEmpty,await store.read()),'first addition review unchanged');
        (await wait(()=>[...host.querySelectorAll('button')].find(b=>b.textContent==='Add reviewed exercise'&&!b.disabled),'approve first exercise')).click();
        await wait(()=>host.querySelectorAll('[data-row-id]').length===2,'first two live rows');await idle();
        check(!host.querySelector('[data-empty-freestyle-active]')&&host.querySelector('[data-workout-exercise-heading]'),'original logger after empty start');
        const addedFromEmpty=await store.read();
        check(addedFromEmpty.activeWorkout.issuance.exercises.length===0&&addedFromEmpty.activeWorkout.liveAddedExercises.length===1&&
            addedFromEmpty.activeWorkout.rows.length===2,'first added exercise retains empty issuance provenance');
        await capture('freestyle-empty-first-exercise');
        await logOne();await logOne();const fifth=await finish(),fifthId=fifth.finishedWorkouts[4].workoutId;
        check(fifth.finishedWorkouts.length===5&&same(fifth.finishedWorkouts.slice(0,4),fourth.finishedWorkouts)&&
            fifth.coachingReceipts.filter(r=>r.workoutId===fifthId).length===1&&fifth.finishedWorkouts[4].rows.every(r=>r.actual?.load===30&&r.actual?.reps===11),'actual empty-start completion and immutable predecessors');
        // Opt-in local illustrations preserve the original external form resource.
        await navigateTrainingPage(document,'Exercises');await idle();
        await click('[data-exercise-id="db_curl"]');
        const figure=await wait(()=>host.querySelector('[data-exercise-illustration="db_curl"]'),'exact dumbbell illustration');
        check(!figure.querySelector('svg')&&host.querySelector('[data-exercise-form-reference="db_curl"] [data-exercise-form-link]'),'video default and local opt-in');
        await click('[data-figure-toggle]');await wait(()=>figure.querySelector('[data-figure-dumbbell]'),'dumbbell schematic');
        const svg=figure.querySelector('svg');check(svg.dataset.figurePhase==='0.000','start pose');
        await click('[data-figure-end]');await wait(()=>svg.dataset.figurePhase==='1.000','end pose');
        check(!figure.querySelector('[data-figure-cable]'),'exact dumbbell equipment');
        await capture('exercise-dumbbell-curl-figure');
        await click('[data-figure-play]');await wait(()=>Number(svg.dataset.figurePhase)>0&&Number(svg.dataset.figurePhase)<1,'actual animation frames');
        await click('[data-figure-play]');await wait(()=>figure.querySelector('[data-figure-play]').getAttribute('aria-pressed')==='false','paused animation');
        const held=svg.dataset.figurePhase;await new Promise(resolve=>setTimeout(resolve,120));check(svg.dataset.figurePhase===held,'paused pose stable');
        // Exercise the real browser media query, not an alternate component.
        check(typeof window.setFreestyleReducedMotion==='function','browser media test bridge');
        await click('[data-figure-play]');
        await window.setFreestyleReducedMotion(true);
        await wait(()=>figure.querySelector('[data-figure-reduced-motion]')&&!figure.querySelector('[data-figure-play]'),'reduced motion stops playback');
        await click('[data-figure-start]');await wait(()=>svg.dataset.figurePhase==='0.000','reduced static start');
        await click('[data-figure-end]');await wait(()=>svg.dataset.figurePhase==='1.000','reduced static end');
        await capture('exercise-curl-reduced-motion');
        await window.setFreestyleReducedMotion(false);
        await wait(()=>figure.querySelector('[data-figure-play]')?.getAttribute('aria-pressed')==='false','reduced motion removal does not autoplay');
        // Deterministic visibility event injection: test the mounted handler
        // without relying on headless Chromium's foreground heuristics.
        const hiddenDescriptor=Object.getOwnPropertyDescriptor(document,'hidden');
        try{
            await click('[data-figure-play]');await wait(()=>Number(svg.dataset.figurePhase)>0&&Number(svg.dataset.figurePhase)<1,'playing before visibility event');
            Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});
            document.dispatchEvent(new Event('visibilitychange'));
            await wait(()=>figure.querySelector('[data-figure-play]')?.getAttribute('aria-pressed')==='false','hidden document pauses');
            const hiddenPhase=svg.dataset.figurePhase;
            await new Promise(resolve=>setTimeout(resolve,150));check(svg.dataset.figurePhase===hiddenPhase,'hidden phase stable');
        }finally{
            if(hiddenDescriptor)Object.defineProperty(document,'hidden',hiddenDescriptor);else delete document.hidden;
            document.dispatchEvent(new Event('visibilitychange'));
        }
        await new Promise(resolve=>setTimeout(resolve,150));check(figure.querySelector('[data-figure-play]').getAttribute('aria-pressed')==='false','visible again does not autoplay');
        await click('[data-figure-play]');await wait(()=>Number(svg.dataset.figurePhase)>0&&Number(svg.dataset.figurePhase)<1,'playing before hiding');
        await click('[data-figure-toggle]');await wait(()=>!figure.querySelector('svg'),'hide stops and removes drawing');
        await click('[data-figure-toggle]');const reopenedFigure=await wait(()=>figure.querySelector('svg'),'reopened illustration');
        await new Promise(resolve=>setTimeout(resolve,150));check(reopenedFigure.dataset.figurePhase==='0.000'&&figure.querySelector('[data-figure-play]').getAttribute('aria-pressed')==='false','reopen remains at static start, no autoplay');
        (await wait(()=>[...host.querySelectorAll('button')].find(b=>b.textContent==='Back to exercises'&&!b.disabled),'back to exercise list')).click();
        await click('[data-exercise-id="cable_curl"]');await wait(()=>host.querySelector('[data-exercise-illustration="cable_curl"]'),'exact cable illustration');
        await click('[data-figure-toggle]');await wait(()=>host.querySelector('[data-figure-cable]'),'cable schematic');
        check(!host.querySelector('[data-figure-dumbbell]')&&host.querySelector('[data-exercise-form-reference="cable_curl"] [data-exercise-form-link]'),'distinct equipment and form reference');
        await capture('exercise-cable-curl-figure');
        (await wait(()=>[...host.querySelectorAll('button')].find(b=>b.textContent==='Back to exercises'&&!b.disabled),'back to exercise list')).click();
        await click('[data-exercise-id="db_lateral_raise"]');
        const lateral=await wait(()=>host.querySelector('[data-exercise-illustration="db_lateral_raise"]'),'exact lateral raise figure');
        check(!lateral.querySelector('svg')&&host.querySelector('[data-exercise-form-reference="db_lateral_raise"] [data-exercise-form-link]'),'lateral raise video default');
        await click('[data-figure-toggle]');const lateralSvg=await wait(()=>lateral.querySelector('[data-figure-motion="lateral_raise"]'),'actual distinct front view');
        check(lateralSvg.dataset.figurePhase==='0.000'&&lateralSvg.querySelectorAll('[data-figure-raise-arm]').length===2&&lateralSvg.querySelectorAll('[data-figure-dumbbell]').length===2&&!lateralSvg.querySelector('[data-figure-cable]'),'exact two dumbbells and fixed arm motion');
        lateralSvg.scrollIntoView({block:'center'});await capture('exercise-dumbbell-lateral-raise-start');
        await click('[data-figure-end]');await wait(()=>lateralSvg.dataset.figurePhase==='1.000','lateral end pose');
        lateral.querySelector('.wpb-rewrite-figure-controls').scrollIntoView({block:'end'});await capture('exercise-dumbbell-lateral-raise-end');
        await click('[data-figure-play]');await wait(()=>Number(lateralSvg.dataset.figurePhase)>0&&Number(lateralSvg.dataset.figurePhase)<1,'lateral animation actual frames');
        await click('[data-figure-play]');await wait(()=>lateral.querySelector('[data-figure-play]')?.getAttribute('aria-pressed')==='false','lateral paused control committed');const lateralHeld=lateralSvg.dataset.figurePhase;
        await new Promise(resolve=>setTimeout(resolve,120));check(lateralSvg.dataset.figurePhase===lateralHeld,'lateral pause');
        (await wait(()=>[...host.querySelectorAll('button')].find(b=>b.textContent==='Back to exercises'&&!b.disabled),'back after lateral raise')).click();
        await click('[data-exercise-id="cable_lateral_raise"]');
        const cableRaise=await wait(()=>host.querySelector('[data-exercise-illustration="cable_lateral_raise"]'),'exact cable lateral raise');
        check(!cableRaise.querySelector('svg')&&host.querySelector('[data-exercise-form-reference="cable_lateral_raise"] [data-exercise-form-link]'),'cable lateral raise default video');
        await click('[data-figure-toggle]');const cableRaiseSvg=await wait(()=>cableRaise.querySelector('[data-figure-motion="lateral_raise"]'),'single-arm cable model');
        const line=cableRaiseSvg.querySelector('[data-figure-cable-line]'),startLine=line.getAttribute('d'),fixedArm=cableRaiseSvg.querySelector('[data-figure-raise-arm="-1"] path').getAttribute('d');
        check(cableRaiseSvg.dataset.figurePhase==='0.000'&&cableRaiseSvg.querySelectorAll('[data-figure-cable]').length===1&&!cableRaiseSvg.querySelector('[data-figure-dumbbell]'),'exact one cable and no dumbbells');
        cableRaiseSvg.scrollIntoView({block:'center'});await capture('exercise-cable-lateral-raise-start');
        await click('[data-figure-end]');await wait(()=>cableRaiseSvg.dataset.figurePhase==='1.000','cable raise endpoint');
        check(line.getAttribute('d')!==startLine&&cableRaiseSvg.querySelector('[data-figure-raise-arm="-1"] path').getAttribute('d')===fixedArm,'cable follows working arm only');
        cableRaise.querySelector('.wpb-rewrite-figure-controls').scrollIntoView({block:'end'});await capture('exercise-cable-lateral-raise-end');
        await click('[data-figure-play]');await wait(()=>Number(cableRaiseSvg.dataset.figurePhase)>0&&Number(cableRaiseSvg.dataset.figurePhase)<1,'actual cable raise animation');
        await click('[data-figure-play]');await wait(()=>cableRaise.querySelector('[data-figure-play]')?.getAttribute('aria-pressed')==='false','cable raise paused control committed');const cableRaiseHeld=cableRaiseSvg.dataset.figurePhase;
        await new Promise(resolve=>setTimeout(resolve,120));check(cableRaiseSvg.dataset.figurePhase===cableRaiseHeld,'cable raise pause');
        (await wait(()=>[...host.querySelectorAll('button')].find(b=>b.textContent==='Back to exercises'&&!b.disabled),'back after cable lateral raise')).click();
        await click('[data-exercise-id="cable_triceps"]');
        const pushdown=await wait(()=>host.querySelector('[data-exercise-illustration="cable_triceps"]'),'exact cable triceps figure');
        check(!pushdown.querySelector('svg')&&host.querySelector('[data-exercise-form-reference="cable_triceps"] [data-exercise-form-link]'),'pushdown defaults to form resource');
        await click('[data-figure-toggle]');const pushSvg=await wait(()=>pushdown.querySelector('[data-figure-motion="pushdown"]'),'high pulley pushdown');
        const pushCable=pushSvg.querySelector('[data-figure-cable-line]'),pushStart=pushCable.getAttribute('d'),pushArm=pushSvg.querySelector('[data-figure-fixed-upper-arm]'),pushFixed=pushArm.getAttribute('d'),pushForearm=pushSvg.querySelector('[data-figure-moving-forearm]'),pushForearmStart=pushForearm.getAttribute('d');
        check(pushSvg.dataset.figurePhase==='0.000'&&pushSvg.querySelectorAll('[data-figure-cable]').length===1&&!pushSvg.querySelector('[data-figure-dumbbell]')&&pushStart.startsWith('M166 35 L'),'exact high pulley and no dumbbell');
        pushSvg.scrollIntoView({block:'center'});await capture('exercise-cable-triceps-start');
        await click('[data-figure-end]');await wait(()=>pushSvg.dataset.figurePhase==='1.000','pushdown endpoint');
        check(pushCable.getAttribute('d')!==pushStart&&pushArm.getAttribute('d')===pushFixed&&pushForearm.getAttribute('d')!==pushForearmStart,'stationary upper arm and moving cable and forearm');
        pushdown.querySelector('.wpb-rewrite-figure-controls').scrollIntoView({block:'end'});await capture('exercise-cable-triceps-end');
        await click('[data-figure-play]');await wait(()=>Number(pushSvg.dataset.figurePhase)>0&&Number(pushSvg.dataset.figurePhase)<1,'actual pushdown animation');
        await click('[data-figure-play]');await wait(()=>pushdown.querySelector('[data-figure-play]')?.getAttribute('aria-pressed')==='false','pushdown paused control committed');const pushHeld=pushSvg.dataset.figurePhase;
        await new Promise(resolve=>setTimeout(resolve,120));check(pushSvg.dataset.figurePhase===pushHeld,'pushdown pause');
        (await wait(()=>[...host.querySelectorAll('button')].find(b=>b.textContent==='Back to exercises'&&!b.disabled),'back after cable pushdown')).click();
        // Exact compound illustrations use distinct movement geometry and
        // retain the same opt-in playback and external reference contract.
        for(const [id,motion,fixedSelector,movingSelector] of [
            ['db_rdl','hip_hinge','[data-figure-fixed-foot]','[data-figure-hinge-trunk]'],
            ['db-floor-press','floor_press','[data-figure-floor-supported-body]','[data-figure-press-upper-arm]']
        ]){
            await click('[data-exercise-id="'+id+'"]');
            const compound=await wait(()=>host.querySelector('[data-exercise-illustration="'+id+'"]'),'exact compound figure '+id);
            check(!compound.querySelector('svg')&&host.querySelector('[data-exercise-form-reference="'+id+'"] [data-exercise-form-link]'),'compound video default '+id);
            await click('[data-figure-toggle]');
            const drawing=await wait(()=>compound.querySelector('[data-figure-motion="'+motion+'"]'),'actual compound movement '+id);
            const fixed=drawing.querySelector(fixedSelector),moving=drawing.querySelector(movingSelector),weight=drawing.querySelector('[data-figure-dumbbell]');
            check(drawing.dataset.figurePhase==='0.000'&&fixed&&moving&&weight&&!drawing.querySelector('[data-figure-cable]'),'exact initial equipment and geometry '+id);
            const initial={fixed:fixed.getAttribute('d'),moving:moving.getAttribute('d'),weight:weight.getAttribute('transform')};
            drawing.scrollIntoView({block:'center'});await capture('exercise-'+motion+'-start');
            await click('[data-figure-end]');await wait(()=>drawing.dataset.figurePhase==='1.000','actual compound end '+id);
            check(fixed.getAttribute('d')===initial.fixed&&moving.getAttribute('d')!==initial.moving&&weight.getAttribute('transform')!==initial.weight,'fixed support and moving weight '+id);
            if(motion==='hip_hinge'){
                const arm=drawing.querySelector('[data-figure-hinge-arm]').getAttribute('d').match(/-?[0-9.]+/g).map(Number);
                check(Math.abs(arm[0]-arm[2])<.01&&Math.abs(arm[3]-arm[1]-45)<.01,'hinge arms hang vertically at fixed length');
            }else{
                const upper=drawing.querySelector('[data-figure-press-upper-arm]').getAttribute('d').match(/-?[0-9.]+/g).map(Number);
                const fore=drawing.querySelector('[data-figure-press-forearm]').getAttribute('d').match(/-?[0-9.]+/g).map(Number);
                check(Math.abs(upper[0]-upper[2])<.01&&Math.abs(fore[0]-fore[2])<.01&&Math.abs(upper[3]-fore[1])<.01,'floor press stacked upper arm and forearm at top');
            }
            drawing.scrollIntoView({block:'center'});await capture('exercise-'+motion+'-end');
            await click('[data-figure-play]');await wait(()=>Number(drawing.dataset.figurePhase)>0&&Number(drawing.dataset.figurePhase)<1,'actual compound animation '+id);
            await click('[data-figure-play]');await wait(()=>compound.querySelector('[data-figure-play]')?.getAttribute('aria-pressed')==='false','compound pause '+id);
            const held=drawing.dataset.figurePhase;await new Promise(resolve=>setTimeout(resolve,120));check(drawing.dataset.figurePhase===held,'compound stable pause '+id);
            await window.setFreestyleReducedMotion(true);await wait(()=>compound.querySelector('[data-figure-reduced-motion]')&&!compound.querySelector('[data-figure-play]'),'compound reduced motion '+id);
            await click('[data-figure-start]');await wait(()=>drawing.dataset.figurePhase==='0.000','compound reduced static pose '+id);
            await window.setFreestyleReducedMotion(false);await wait(()=>compound.querySelector('[data-figure-play]')?.getAttribute('aria-pressed')==='false','compound no autoplay '+id);
            check(same(fifth,await store.read()),'compound figure immutable '+id);
            (await wait(()=>[...host.querySelectorAll('button')].find(b=>b.textContent==='Back to exercises'&&!b.disabled),'back after compound '+id)).click();
        }
        // Exact pull-up and standing calf-raise setups. Check stationary
        // contact points and fixed segment lengths, not just changing SVG pixels.
        for(const [id,motion] of [['pullup','pullup'],['db_calf_raise','calf_raise']]){
            await click('[data-exercise-id="'+id+'"]');
            const panel=await wait(()=>host.querySelector('[data-exercise-illustration="'+id+'"]'),'exact new illustration '+id);
            check(!panel.querySelector('svg')&&host.querySelector('[data-exercise-form-reference="'+id+'"] [data-exercise-form-link]'),'new illustration default external resource');
            await click('[data-figure-toggle]');const drawing=await wait(()=>panel.querySelector('[data-figure-motion="'+motion+'"]'),'new actual movement '+id);
            const coords=n=>n.getAttribute('d').match(/-?[0-9.]+(?:e[+-]?[0-9]+)?/gi).map(Number),length=(a,i=0)=>Math.hypot(a[i+2]-a[i],a[i+3]-a[i+1]);
            const pull=motion==='pullup',fixed=pull?drawing.querySelector('[data-figure-fixed-bar]'):drawing.querySelector('[data-figure-fixed-toe]'),
                moving=pull?drawing.querySelector('[data-figure-pull-torso]'):drawing.querySelector('[data-figure-calf-foot]'),
                contacts=()=>pull?[...drawing.querySelectorAll('[data-figure-fixed-grip]')].map(n=>[n.getAttribute('cx'),n.getAttribute('cy')]):[[fixed.getAttribute('cx'),fixed.getAttribute('cy')]],
                beforeContacts=contacts(),initial=moving.getAttribute('d'),weight=drawing.querySelector('[data-figure-dumbbell]'),initialWeight=weight?.getAttribute('transform');
            check(drawing.dataset.figurePhase==='0.000'&&fixed&&moving&&drawing.dataset.figureEquipment===(pull?'pullup_bar':'dumbbell')&&(pull?!weight&&beforeContacts.length===2:!!weight)&&!drawing.querySelector('[data-figure-cable]'),'exact new initial equipment '+id);
            const geometry=()=>{
                if(pull){
                    for(const side of [-1,1]){
                        const upper=coords(drawing.querySelector('[data-figure-pull-upper="'+side+'"]')),fore=coords(drawing.querySelector('[data-figure-pull-forearm="'+side+'"]'));
                        check(Math.abs(length(upper)-35)<.01&&Math.abs(length(fore)-35)<.01&&Math.hypot(upper[2]-fore[0],upper[3]-fore[1])<.01,'pull-up fixed segment lengths and joined elbow');
                    }
                }else{
                    const foot=coords(moving);check(Math.abs(length(foot)-8)<.01&&Math.abs(length(foot,2)-25)<.01,'calf ankle-foot lengths retained');
                }
            };
            geometry();drawing.scrollIntoView({block:'center'});await capture('exercise-'+motion+'-start');
            await click('[data-figure-end]');await wait(()=>drawing.dataset.figurePhase==='1.000','new illustration endpoint '+id);
            geometry();check(same(beforeContacts,contacts())&&moving.getAttribute('d')!==initial&&(pull||weight.getAttribute('transform')!==initialWeight),'fixed apparatus/contact and actual moving geometry');
            drawing.scrollIntoView({block:'center'});await capture('exercise-'+motion+'-end');
            await click('[data-figure-play]');await wait(()=>Number(drawing.dataset.figurePhase)>0&&Number(drawing.dataset.figurePhase)<1,'new real animation '+id);
            geometry();await click('[data-figure-play]');await wait(()=>panel.querySelector('[data-figure-play]')?.getAttribute('aria-pressed')==='false','new pause');
            const held=drawing.dataset.figurePhase;await new Promise(resolve=>setTimeout(resolve,120));check(drawing.dataset.figurePhase===held,'new stable pause');
            await window.setFreestyleReducedMotion(true);await wait(()=>panel.querySelector('[data-figure-reduced-motion]')&&!panel.querySelector('[data-figure-play]'),'new reduced motion');
            await click('[data-figure-start]');await wait(()=>drawing.dataset.figurePhase==='0.000','new reduced static pose');
            await window.setFreestyleReducedMotion(false);await wait(()=>panel.querySelector('[data-figure-play]')?.getAttribute('aria-pressed')==='false','new no autoplay');
            check(same(fifth,await store.read()),'new illustration read-only '+id);
            (await wait(()=>[...host.querySelectorAll('button')].find(b=>b.textContent==='Back to exercises'&&!b.disabled),'back after new illustration '+id)).click();
        }
        const barbellFigureEvidence=await auditBarbellFigures(fifth);
        await navigateTrainingPage(document,'Home');await idle();
        if(!host.querySelector('[data-freestyle-panel]')){await click('[data-freestyle-open]');await idle();}
        const routine=(await controller.readFreestyleDashboard()).routines[0];
        check(routine&&routine.choices[0].targets[0].reps===8,'authored routine intact');
        const {reviewSavedFreestyleIssuance,acceptFreestyleIssuanceReview}=await import('./scheduled-workout.mjs');
        const request={routineId:routine.routineId,workoutId:'progression-probe',issuedAt:clock().wallMs,expectedWorkspaceRevision:fifth.revision,progression:true};
        const probe=reviewSavedFreestyleIssuance(fifth,request);
        check(probe.status==='freestyle_issuance_review'&&probe.progression.decisions[0].sourceWorkoutId===fourth.finishedWorkouts[3].workoutId&&
            probe.progression.decisions[0].actualSets.length===3&&probe.progression.decisions[0].action==='reps'&&probe.request.choices[0].targets.every(t=>t.load===25&&t.reps===9),'exact three latest base sets and conservative rep progression '+JSON.stringify(probe));
        const altered=structuredClone(probe.request);altered.choices[0].targets[0].reps=10;
        check(acceptFreestyleIssuanceReview(fifth,altered,probe,{accepted:true}).status!=='freestyle_runtime_candidate_ready'&&
            acceptFreestyleIssuanceReview(fifth,probe.request,probe,{accepted:false}).status!=='freestyle_runtime_candidate_ready','tamper and consent refusal');
        const damaged=structuredClone(fifth);damaged.coachingReceipts=damaged.coachingReceipts.filter(r=>r.workoutId!==fourth.finishedWorkouts[3].workoutId);
        check(reviewSavedFreestyleIssuance(damaged,request).status!=='freestyle_issuance_review','missing receipt refusal');
        await click('[data-freestyle-progress-routine]');await wait(()=>host.querySelector('[data-freestyle-progression-review]'),'mounted progression review');await idle();
        check(host.querySelector('[data-freestyle-progression-review]').textContent.includes('25 lb × 8 → 25 lb × 9')&&same(fifth,await store.read()),'exact review no writes');
        await capture('freestyle-progression-review');
        (await wait(()=>[...host.querySelectorAll('button')].find(b=>b.textContent==='Cancel Freestyle review'&&!b.disabled),'cancel progression')).click();
        await wait(()=>!host.querySelector('[data-freestyle-progression-review]'),'progression canceled');await idle();
        check(same(fifth,await store.read()),'cancel unchanged');
        await click('[data-freestyle-reuse]');await wait(()=>host.querySelector('[data-freestyle-start-review]'),'ordinary reuse review');await idle();
        check(!host.querySelector('[data-freestyle-progression-review]')&&host.querySelector('[data-freestyle-start-review]').textContent.includes('25 lb × 8'),'ordinary reuse unchanged');
        (await wait(()=>[...host.querySelectorAll('button')].find(b=>b.textContent==='Cancel Freestyle review'&&!b.disabled),'cancel ordinary review')).click();
        await wait(()=>!host.querySelector('[data-freestyle-start-review]'),'ordinary review canceled');await idle();
        await click('[data-freestyle-progress-routine]');await wait(()=>host.querySelector('[data-freestyle-progression-review]'),'renewed progression');await idle();
        await click('[data-freestyle-confirm-start]');await wait(()=>host.querySelector('[data-freestyle-active]'),'progressed issuance');await idle();
        const progressed=await store.read();
        check(progressed.activeWorkout.rows.length===3&&progressed.activeWorkout.rows.every(r=>r.issuedTarget.load===25&&r.issuedTarget.reps===9)&&
            same(progressed.freestyleRoutineEvents,fifth.freestyleRoutineEvents),'actual progressed targets and saved intent intact');
        unmount();store.close();await open();mount();await wait(()=>host.querySelector('[data-freestyle-active]'),'progression cold reopen');await idle();
        check(same(progressed,await store.read()),'exact progression cold replay');await capture('freestyle-progression-issued');
        await logOne();await logOne();await logOne();const sixth=await finish();
        check(sixth.finishedWorkouts.length===6&&same(sixth.finishedWorkouts.slice(0,5),fifth.finishedWorkouts)&&
            same(sixth.freestyleRoutineEvents,fifth.freestyleRoutineEvents)&&sixth.finishedWorkouts[5].rows.every(r=>r.actual?.load===25&&r.actual?.reps===10),'actual completion and immutable history');
        const next=reviewSavedFreestyleIssuance(sixth,{...request,workoutId:'progression-next-probe',issuedAt:clock().wallMs,expectedWorkspaceRevision:sixth.revision});
        check(next.status==='freestyle_issuance_review'&&next.request.choices[0].targets.every(t=>t.load===25&&t.reps===10),'next rep without large stock jump');
        check(next.progression.decisions[0].stockEvidence.nextRegisteredLoad===30&&!next.progression.decisions[0].stockEvidence.withinTenPercent,'actual next registered stock exceeds ten percent');
        const openProgression=async()=>{
            await navigateTrainingPage(document,'Home');await idle();
            if(!host.querySelector('[data-freestyle-panel]')){await click('[data-freestyle-open]');await idle();}
            await click('[data-freestyle-progress-routine]');
            await wait(()=>host.querySelector('[data-freestyle-progression-review]'),'actual next progression review');await idle();
            return host.querySelector('[data-freestyle-progression-review]');
        };
        const nextReview=await openProgression();
        check(nextReview.textContent.includes('25 lb × 9 → 25 lb × 10')&&nextReview.querySelector('[data-progression-stock]').textContent.includes('30 lb · exceeds 10%')&&same(sixth,await store.read()),'mounted conservative second rep and stock disclosure');
        await click('[data-freestyle-confirm-start]');await wait(()=>host.querySelector('[data-freestyle-active]'),'second rep issuance');await idle();
        const secondRep=await store.read();check(secondRep.activeWorkout.rows.every(r=>r.issuedTarget.load===25&&r.issuedTarget.reps===10),'second rep targets');
        await logOne();await logOne();await logOne();const seventh=await finish();
        check(seventh.finishedWorkouts.length===7&&same(seventh.finishedWorkouts.slice(0,6),sixth.finishedWorkouts),'second rep actual and predecessors preserved');
        const registered=await controller.readGyms(),newGyms=structuredClone(registered.registry.gyms);
        newGyms.find(g=>g.id==='free-gym').stocks.find(s=>s.id==='db-stock').inventory.loads=[20,25,27,30];
        const stockRequest={operationId:'freestyle-progression-stock-update',expectedWorkspaceRevision:seventh.revision,
            expectedRegistryRevision:registered.registry.revision,gyms:newGyms,defaultGymId:registered.registry.defaultGymId};
        const stockReview=await controller.reviewGyms(stockRequest);check(stockReview.status==='gym_registry_review','explicit physical stock review');
        check((await controller.saveGyms({request:stockRequest,review:stockReview,approval:{accepted:true,fingerprint:stockReview.approvalFingerprint}})).status==='gym_registry_update_ready','new registered stock persisted');
        const withStock=await store.read();
        check(same(withStock.finishedWorkouts,seventh.finishedWorkouts)&&same(withStock.freestyleRoutineEvents,seventh.freestyleRoutineEvents),'stock update leaves immutable records and routine');
        const loadRequest={...request,workoutId:'progression-load-probe',issuedAt:clock().wallMs,expectedWorkspaceRevision:withStock.revision};
        const loadProbe=reviewSavedFreestyleIssuance(withStock,loadRequest),decision=loadProbe.progression?.decisions[0];
        check(loadProbe.status==='freestyle_issuance_review'&&decision.action==='load'&&decision.stockEvidence.nextRegisteredLoad===27&&decision.stockEvidence.withinTenPercent&&decision.stockEvidence.registryRevision===withStock.gymRegistry.revision&&
            decision.sourceWorkoutId===seventh.finishedWorkouts[6].workoutId&&loadProbe.request.choices[0].targets.every(t=>t.load===27&&t.reps===8),'exact small registered load and reset reps '+JSON.stringify(loadProbe));
        const stale=reviewSavedFreestyleIssuance(seventh,{...loadRequest,expectedWorkspaceRevision:seventh.revision});
        check(stale.status==='freestyle_issuance_review'&&acceptFreestyleIssuanceReview(withStock,stale.request,stale,{accepted:true}).status!=='freestyle_runtime_candidate_ready','stale stock/revision approval refused');
        unmount();store.close();await open();mount();await idle();
        const loadReview=await openProgression();
        check(loadReview.textContent.includes('25 lb × 10 → 27 lb × 8')&&loadReview.querySelector('[data-progression-stock]').textContent.includes('27 lb · within 10%')&&same(withStock,await store.read()),'mounted exact weight increase disclosure');
        await capture('freestyle-progression-load-review');
        await click('[data-freestyle-confirm-start]');await wait(()=>host.querySelector('[data-freestyle-active]'),'actual load progression');await idle();
        const loadIssued=await store.read();
        check(loadIssued.activeWorkout.rows.length===3&&loadIssued.activeWorkout.rows.every(r=>r.issuedTarget.load===27&&r.issuedTarget.reps===8)&&
            loadIssued.activeWorkout.issuance.freestyle.inventory[0].inventory.loads.includes(27),'exact issued registered stock and dose');
        unmount();store.close();await open();mount();await wait(()=>host.querySelector('[data-freestyle-active]'),'load cold replay');await idle();
        check(same(loadIssued,await store.read()),'load issuance cold replay');
        await capture('freestyle-progression-load-issued');
        await logOne();await logOne();await logOne();const eighth=await finish();
        check(eighth.finishedWorkouts.length===8&&same(eighth.finishedWorkouts.slice(0,7),seventh.finishedWorkouts)&&
            same(eighth.freestyleRoutineEvents,fifth.freestyleRoutineEvents)&&eighth.finishedWorkouts[7].rows.every(r=>r.actual?.load===27&&r.actual?.reps===9),'load actual completion and immutable predecessors');
        const afterLoad=reviewSavedFreestyleIssuance(eighth,{...request,workoutId:'progression-after-load',issuedAt:clock().wallMs,expectedWorkspaceRevision:eighth.revision});
        check(afterLoad.status==='freestyle_issuance_review'&&afterLoad.request.choices[0].targets.every(t=>t.load===27&&t.reps===9),'next progression retains verified load instead of dropping');
        const {verifyFreestyleProgressionProvenance,reviewFinishedReceiptRepair}=await import('./scheduled-workout.mjs');
        const approved=eighth.finishedWorkouts[7],proof=approved.issuance.freestyle.progression;
        check(proof?.accepted===true&&proof.routineId===routine.routineId&&proof.saveOperationId===routine.saveOperationId&&
            same(proof.decisions,loadProbe.progression.decisions)&&proof.workspaceRevision===withStock.revision&&
            verifyFreestyleProgressionProvenance(eighth,approved),'durable exact reviewed approval provenance');
        check(eighth.coachingReceipts.some(r=>r.workoutId===approved.workoutId&&same(r.freestyleProgression,proof)),'completion receipt retains exact approval');
        const changed=structuredClone(eighth);changed.finishedWorkouts[7].issuance.freestyle.progression.decisions[0].sourceRevision+=1;
        check(!verifyFreestyleProgressionProvenance(changed,changed.finishedWorkouts[7])&&reviewFinishedReceiptRepair(changed,approved.workoutId).status!=='receipt_repair_not_needed','altered historical provenance refused');
        await click('[data-workout-completion-history]');const approvedHistory=await wait(()=>host.querySelector('[data-history-workout]'),'approved progression History');await idle();
        const approvalDetails=approvedHistory.querySelector('[data-history-freestyle-progression]');
        check(approvedHistory.dataset.historyWorkout===approved.workoutId&&approvalDetails?.textContent.includes('25 lb × 10 → 27 lb × 8'),'actual mounted historical approval');
        approvalDetails.open=true;approvalDetails.scrollIntoView({block:'center'});await capture('freestyle-progression-history');
        check(same(eighth,await store.read()),'read-only history approval');
        const prRecap=approvedHistory.querySelector('[data-rewrite-recap="workout-recap"]');prRecap.open=true;
        const prLines=[...prRecap.querySelectorAll('[data-recap-line]')].map(n=>n.textContent);
        const historyAll=await controller.readHistory(),historyExact=await controller.readHistory({filter:{workoutId:approved.workoutId}});
        const prModel=historyExact.workouts[0].recapEvidence.records;
        check(prModel.available&&same(prModel,historyAll.workouts.find(w=>w.workoutId===approved.workoutId).recapEvidence.records)&&prModel.groups.some(g=>g.metrics.some(m=>m.metric==='heaviestLoad'&&m.previous===2500&&m.value===2700)),'exact full-history record independent of filtered page');
        check(prLines.some(l=>l.includes('verified personal-record'))&&prLines.includes('Dumbbell Curl · Heaviest load: 25 lb → 27 lb')&&!prRecap.querySelector('[data-recap-preview]').textContent.includes('free-gym')&&!prRecap.querySelector('[data-recap-preview]').textContent.includes(approved.workoutId),'actual scoped record disclosure without identifiers '+JSON.stringify(prLines));
        const {reviewPRNotifications}=await import('./performance-records.mjs');
        const prEvents=(await controller.reviewPerformance()).events;
        const coverageProbe=reviewPRNotifications({events:prEvents,workoutId:approved.workoutId,unknownHistoricalCoverage:true});
        check(coverageProbe.status==='pr_notifications_ready'&&coverageProbe.notifications.length===0&&coverageProbe.withheldEventIds.length>0,'canonical unknown legacy coverage withholds actual record events');
        await prepareRecap(prRecap,{index:0,text:'3 working sets · 27 reps',capture:'freestyle-verified-pr-recap'});
        const prRecapEvidence={actual:true,firstExposureNoRecord:true,exactHeaviestLoad:true,fullHistory:true,filteredPageInvariant:true,unknownCoverageRefused:true,identifiersExcluded:true,unusedUnitOmitted:true,singularGrammar:true,actualPng:true,discard:true,readOnly:same(eighth,await store.read()),previousLoad:2500,newLoad:2700};
        const progressionBackup=await session.exportBackup({workspaceRevision:eighth.revision,password});
        check(progressionBackup.status==='encrypted_backup_ready','progression evidence exported');
        const {reviewWorkspaceRestore}=await import('./workspace-backup.mjs');
        const backupReview=await reviewWorkspaceRestore(eighth,progressionBackup.backup,password);
        check(backupReview.status==='workspace_restore_review','progression evidence backup review '+JSON.stringify(backupReview).slice(0,400));
        unmount();store.close();await open();mount();await idle();
        check(same(eighth,await store.read())&&verifyFreestyleProgressionProvenance(await store.read(),approved),'cold durable provenance replay');
        // Restore an actual encrypted copy after a separately approved
        // routine removal. Historical approvals must survive removal and
        // must not depend on the routine remaining active today.
        await navigateTrainingPage(document,'Home');await idle();
        if(!host.querySelector('[data-freestyle-panel]')){await click('[data-freestyle-open]');await idle();}
        await click('[data-freestyle-remove]');
        await wait(()=>host.querySelector('[data-freestyle-routine-review="remove"]'),'progression routine removal review');await idle();
        await click('[data-freestyle-confirm-routine]');
        await wait(()=>!host.querySelector('[data-freestyle-routine]')&&!host.querySelector('[data-freestyle-routine-review]'),'progression routine removed');await idle();
        const removedProgression=await store.read();
        check(same(removedProgression.finishedWorkouts,eighth.finishedWorkouts)&&same(removedProgression.coachingReceipts,eighth.coachingReceipts)&&
            verifyFreestyleProgressionProvenance(removedProgression,approved),'removed routine retains historical approval');
        const progressionSafety=await session.exportBackup({workspaceRevision:removedProgression.revision,password});
        check(progressionSafety.status==='encrypted_backup_ready','removed routine and approved progression safety backup');
        const restoreRequest={workspaceRevision:removedProgression.revision,backup:progressionBackup.backup,password};
        const restoreReview=await session.reviewRestore(restoreRequest);
        check(restoreReview.status==='workspace_restore_review','exact progression restoration review');
        const restoreArgs={...restoreRequest,safetyBackup:progressionSafety.backup,safetyPassword:password,
            fingerprint:restoreReview.approvalFingerprint,accepted:true,safetySaved:true};
        const rejected=await session.acceptRestore({...restoreArgs,accepted:false});
        check(rejected.status!=='workspace_restored'&&same(removedProgression,await store.read()),'progression restore without consent refused');
        const freshRestore=await session.reviewRestore(restoreRequest);
        check(freshRestore.status==='workspace_restore_review','renewed progression restore review');
        const restored=await session.acceptRestore({...restoreArgs,fingerprint:freshRestore.approvalFingerprint});
        check(restored.status==='workspace_restored','actual approved encrypted progression restore '+JSON.stringify(restored));
        unmount();store.close();await open();mount();await idle();
        const restoredProgression=await store.read();
        check(same(restoredProgression.finishedWorkouts,eighth.finishedWorkouts)&&same(restoredProgression.coachingReceipts,eighth.coachingReceipts)&&
            same(restoredProgression.freestyleRoutineEvents,eighth.freestyleRoutineEvents)&&verifyFreestyleProgressionProvenance(restoredProgression,approved),'exact restored snapshots receipts and routine');
        await click('[data-freestyle-open]');await idle();
        await wait(()=>host.querySelector('[data-freestyle-routine]'),'restored progression routine mounted');
        await click('[data-freestyle-progress-routine]');await wait(()=>host.querySelector('[data-freestyle-progression-review]'),'restored next progression mounted');await idle();
        check(host.querySelector('[data-freestyle-progression-review]').textContent.includes('27 lb × 8 → 27 lb × 9')&&same(restoredProgression,await store.read()),'restored next weight continuity and read-only review');
        await capture('freestyle-progression-restored-review');
        (await wait(()=>[...host.querySelectorAll('button')].find(b=>b.textContent==='Cancel Freestyle review'&&!b.disabled),'cancel restored next proposal')).click();
        await wait(()=>!host.querySelector('[data-freestyle-progression-review]'),'restored proposal canceled');await idle();
        check(same(restoredProgression,await store.read()),'restore review cancel preserves workspace');
        // Separate new-plan creation from the no-plan workout and backup
        // journeys. Compare every committed set count and movement with the
        // actual mounted canonical review, not the original legacy seed.
        await navigateTrainingPage(document,'Home');await idle();
        await click('[data-home-gallery-open]');await wait(()=>host.querySelector('[data-gallery-count="12"]'),'gallery after restored workout history');await idle();
        await click('[data-gallery-use="PI-B8P4-C680-0000-FWJV-04EE-0AP"]');
        await wait(()=>host.querySelector('.wpb-rewrite-builder'),'gallery-origin creation draft');await idle();
        await click('[data-builder-go-to="6"]');await wait(()=>host.querySelector('[data-builder-choice-details]'),'gallery-origin choices');await idle();
        (await wait(()=>[...host.querySelectorAll('button')].find(b=>b.textContent==='Review new plan'&&!b.disabled),'review gallery creation')).click();
        await wait(()=>host.querySelector('[data-settings-review]'),'actual gallery creation review');await idle();
        const galleryCommitReview=host.querySelector('[data-settings-review]');
        const rosterFromReview=[...galleryCommitReview.querySelectorAll('[data-reviewed-week-card]')].map(w=>[...w.querySelectorAll('[data-reviewed-day]')].map(d=>({
            dayId:d.dataset.reviewedDay,slots:[...d.querySelectorAll('[data-reviewed-slot]')].map(s=>({slotId:s.dataset.reviewedSlot,exerciseId:s.dataset.reviewedExercise,
                sets:Number(s.querySelector('[data-reviewed-core]').textContent.match(/^(\d+) working sets/)[1])}))
        })));
        check(rosterFromReview.length===4&&rosterFromReview.every(w=>w.length===6)&&same(restoredProgression,await store.read()),'exact 24 reviewed sessions before commit');
        (await wait(()=>[...(host.querySelector('[data-settings-review]')?.querySelectorAll('button')??[])].find(b=>b.textContent==='Apply reviewed plan'&&!b.disabled),'approve gallery plan')).click();
        await wait(()=>!host.querySelector('[data-settings-review]')&&!host.querySelector('.wpb-rewrite-builder'),'gallery commit mounted');await idle();
        const galleryCommitted=await store.read(),createdPlan=galleryCommitted.plans[0];
        check(galleryCommitted.plans.length===1&&(createdPlan.preferences.name??createdPlan.name)==='PPL — hamstring emphasis'&&createdPlan.preferences.musclePriorities.hamstrings==='high'&&
            same(createdPlan.weeks.map(w=>w.sessions.map(s=>({dayId:s.dayId,slots:s.exercises.map(e=>({slotId:e.slotId,exerciseId:e.exerciseId,sets:e.sets}))}))),rosterFromReview)&&
            !!createdPlan.constructionRecipe,'exact gallery-origin committed roster and canonical recipe');
        check(same(galleryCommitted.finishedWorkouts,restoredProgression.finishedWorkouts)&&same(galleryCommitted.coachingReceipts,restoredProgression.coachingReceipts)&&
            same(galleryCommitted.freestyleRoutineEvents,restoredProgression.freestyleRoutineEvents),'gallery commit preserves actual workouts, receipts and routine');
        await capture('program-gallery-committed');
        unmount();store.close();await open();mount();await idle();
        check(same(galleryCommitted,await store.read()),'gallery-origin exact cold reopen');
        await navigateTrainingPage(document,'Program');await idle();
        await click('[data-gallery-open]');await wait(()=>host.querySelector('[data-gallery-count="12"]'),'equipment-limited gallery inventory');await idle();
        const dumbbellEntry=host.querySelector('[data-gallery-entry="PI-6RK4-C400-1G00-000F-46K0-JG"]');
        check(dumbbellEntry?.querySelector('[data-gallery-equipment]')?.textContent.includes('Dumbbell, Bench, Inclinebench'),'explicit limited equipment disclosure');
        await click('[data-gallery-use="PI-6RK4-C400-1G00-000F-46K0-JG"]');await wait(()=>host.querySelector('.wpb-rewrite-builder'),'dumbbell starter draft');await idle();
        const dbBuilder=host.querySelector('.wpb-rewrite-builder'),dbValue=title=>[...dbBuilder.querySelectorAll('label')].find(l=>l.firstChild?.textContent===title)?.querySelector('input,select')?.value;
        check(dbValue('Plan name')==='Dumbbell Push / Pull / Legs'&&dbValue('Weekly split')==='ppl'&&dbValue('Days per week')==='3','exact dumbbell starter intent');
        await click('[data-builder-go-to="6"]');await wait(()=>host.querySelector('[data-builder-choice-details]'),'equipment-limited choices');await idle();
        await capture('program-gallery-dumbbell-choices');
        (await wait(()=>[...host.querySelectorAll('button')].find(b=>b.textContent==='Review new plan'&&!b.disabled),'construct equipment-limited plan')).click();
        await wait(()=>host.querySelector('[data-settings-review]'),'dumbbell canonical review');await idle();
        const dbReview=host.querySelector('[data-settings-review]'),{EXERCISES}=await import('../modules/next-engine/exercise-db.js'),stock=new Set(['dumbbell','bench','inclinebench']);
        const dbSlots=[...dbReview.querySelectorAll('[data-reviewed-slot]')];
        check(dbReview.querySelectorAll('[data-reviewed-week-card]').length===4&&dbReview.querySelectorAll('[data-reviewed-day]').length===12&&dbSlots.length>0&&
            dbSlots.every(slot=>{const e=EXERCISES.find(x=>x.id===slot.dataset.reviewedExercise);return e&&[e.equipment,...(e.equipmentAlternatives??[])].some(req=>Array.isArray(req)&&req.every(v=>stock.has(v)));})&&
            same(galleryCommitted,await store.read()),'actual 12-session review restricted to selected physical equipment');
        const calfReview=dbReview.querySelector('[data-calf-coverage-repair]');
        // Budgeted Builder plans cover calves directly; the compact PPL calf repair is only for the unbudgeted reviewed path.
        const calfWeeks=[...dbReview.querySelectorAll('[data-reviewed-week-card]')].map(c=>[...c.querySelectorAll('[data-reviewed-slot]')].filter(x=>EXERCISES.find(e=>e.id===x.dataset.reviewedExercise)?.movementFamily==='calf').length);
        check(!calfReview&&calfWeeks.length===4&&calfWeeks.every(n=>n>=1),'equipment-limited plan covers calves every week without a repair: '+JSON.stringify(calfWeeks));
        await capture('program-gallery-dumbbell-review');
        (await wait(()=>[...host.querySelectorAll('button')].find(b=>b.textContent==='Cancel review'&&!b.disabled),'cancel dumbbell starter review')).click();
        await wait(()=>!host.querySelector('[data-settings-review]'),'dumbbell review canceled');await idle();
        check(same(galleryCommitted,await store.read()),'equipment-limited review immutable');
        // One-pair gallery uses existing canonical stable identities.
        // No bench/rack/bodyweight allowance, no new volume floor or cap.
        const dbDiscard=host.querySelector('.wpb-rewrite-draft-discard');check(dbDiscard,'explicit dumbbell draft discard');dbDiscard.open=true;
        (await wait(()=>[...dbDiscard.querySelectorAll('button')].find(b=>b.textContent==='Discard plan draft'&&!b.disabled),'discard prior dumbbell draft')).click();
        await idle();await click('[data-gallery-open]');await wait(()=>host.querySelector('[data-gallery-count="12"]'),'one-pair gallery inventory');await idle();
        const onePairEntry=host.querySelector('[data-gallery-entry="PI-6R32-C400-0G00-000F-4CG0-S0"]');
        check(onePairEntry?.querySelector('[data-gallery-equipment]')?.textContent.includes('Equipment: Dumbbell.')&&onePairEntry.querySelector('[data-gallery-fixed-stock]').textContent.includes('does not assume adjustable weights'),'exact equipment and fixed stock disclosure');
        const canonicalFloorPress=EXERCISES.find(e=>e.id==='db-floor-press'),canonicalGoblet=EXERCISES.find(e=>e.id==='goblet'),canonicalRow=EXERCISES.find(e=>e.id==='kroc-row');
        check([canonicalFloorPress,canonicalGoblet,canonicalRow].every(e=>e&&same(e.equipment,['dumbbell'])&&!e.flags.barbell&&!e.flags.bodyweight)&&canonicalFloorPress.movementFamily==='horizontal_press'&&canonicalGoblet.movementFamily==='squat'&&canonicalRow.movementFamily==='horizontal_pull','existing canonical bench-free identities');
        await click('[data-gallery-use="PI-6R32-C400-0G00-000F-4CG0-S0"]');await wait(()=>host.querySelector('.wpb-rewrite-builder'),'one pair starter draft');await idle();
        const onePairBuilder=host.querySelector('.wpb-rewrite-builder'),onePairValue=title=>[...onePairBuilder.querySelectorAll('label')].find(l=>l.firstChild?.textContent===title)?.querySelector('input,select')?.value;
        check(onePairValue('Plan name')==='One Pair of Dumbbells'&&onePairValue('Weekly split')==='full_body'&&onePairValue('Days per week')==='3'&&onePairValue('Experience')==='novice','exact one pair builder intent');
        await click('[data-builder-go-to="6"]');await wait(()=>host.querySelector('[data-builder-choice-details]'),'one pair choices');await idle();
        await capture('program-gallery-one-pair-choices');
        (await wait(()=>[...host.querySelectorAll('button')].find(b=>b.textContent==='Review new plan'&&!b.disabled),'construct one pair plan')).click();
        await wait(()=>host.querySelector('[data-settings-review]'),'canonical one pair review');await idle();
        const onePairReview=host.querySelector('[data-settings-review]'),onePairWeeks=[...onePairReview.querySelectorAll('[data-reviewed-week-card]')];
        const onePairSlots=[...onePairReview.querySelectorAll('[data-reviewed-slot]')];
        const onePairMovement=slot=>EXERCISES.find(e=>e.id===slot.dataset.reviewedExercise);
        check(onePairWeeks.length===4&&onePairReview.querySelectorAll('[data-reviewed-day]').length===12&&onePairSlots.length>0&&onePairSlots.every(slot=>{
            const e=onePairMovement(slot);return e&&!e.flags.barbell&&!e.flags.bodyweight&&[e.equipment,...(e.equipmentAlternatives??[])].some(req=>Array.isArray(req)&&req.length>0&&req.every(v=>v==='dumbbell'))&&
                Number(slot.querySelector('[data-reviewed-core]')?.textContent.match(/^([0-9]+) working sets/)?.[1])>=2;}),'actual 12-session canonical bench-free equipment and productive dose');
        const readGalleryRoster=review=>[...review.querySelectorAll('[data-reviewed-week-card]')].map(w=>[...w.querySelectorAll('[data-reviewed-day]')].map(d=>({dayId:d.dataset.reviewedDay,slots:[...d.querySelectorAll('[data-reviewed-slot]')].map(s=>({slotId:s.dataset.reviewedSlot,exerciseId:s.dataset.reviewedExercise,sets:Number(s.querySelector('[data-reviewed-core]').textContent.match(/^(\d+) working sets/)[1])}))})));
        const onePairRoster=readGalleryRoster(onePairReview);
        const onePairFamilies=onePairWeeks.map(w=>[...new Set([...w.querySelectorAll('[data-reviewed-slot]')].map(slot=>onePairMovement(slot).movementFamily))].sort());
        check(onePairFamilies.every(fs=>['horizontal_press','horizontal_pull','squat','hip_hinge','calf'].every(f=>fs.includes(f))),'exact weekly productive movement coverage '+JSON.stringify(onePairFamilies));
        check([...onePairReview.querySelectorAll('[data-reviewed-session-minutes]')].every(n=>Number(n.textContent.match(/([0-9]+(?:[.,][0-9]+)?) min/)?.[1]?.replace(',','.'))<=90),'canonical audited time cap');
        check(same(galleryCommitted,await store.read()),'one pair review immutable');
        await capture('program-gallery-one-pair-review');
        (await wait(()=>[...host.querySelectorAll('button')].find(b=>b.textContent==='Cancel review'&&!b.disabled),'cancel one pair review')).click();
        await wait(()=>!host.querySelector('[data-settings-review]'),'one pair review canceled');await idle();
        check(same(galleryCommitted,await store.read()),'one pair cancel immutable');
        const onePairGalleryEvidence={actual:true,exactCanonicalIds:true,fixedStockDisclosure:true,exactChoices:true,canonicalReview:true,noBenchOrRack:true,productiveSets:true,weeklyMovementCoverage:true,timeCap:true,cancel:true,readOnly:true,weeks:4,sessions:12,families:onePairFamilies};
        // Bodyweight remains an explicitly registered external-load-zero
        // scope, independent of any measured athlete mass.
        const bodyRegistry=await controller.readGyms(),bodyGyms=structuredClone(bodyRegistry.registry.gyms);
        const bodyGym=bodyGyms.find(g=>g.id==='free-gym');
        bodyGym.equipment.push('bodyweight');
        bodyGym.stocks.push({id:'body-zero',label:'Bodyweight only',inventory:{kind:'exact',unit:'lb',loads:[0]}},
            {id:'body-mixed',label:'Incompatible mixed stock',inventory:{kind:'exact',unit:'lb',loads:[0,10]}});
        bodyGym.movements.push({exerciseId:'bodyweight_crunch',defaultId:'body-mat',variants:[
            {id:'body-mat',label:'Mat',stockId:'body-zero',active:true,attachments:['none'],defaultAttachmentId:'none'},
            {id:'body-invalid',label:'Mixed stock',stockId:'body-mixed',active:true,attachments:['none'],defaultAttachmentId:'none'}]});
        const bodyRegistryRequest={operationId:'freestyle-bodyweight-register',expectedWorkspaceRevision:galleryCommitted.revision,
            expectedRegistryRevision:bodyRegistry.registry.revision,gyms:bodyGyms,defaultGymId:bodyRegistry.registry.defaultGymId};
        const bodyRegistryReview=await controller.reviewGyms(bodyRegistryRequest);
        check(bodyRegistryReview.status==='gym_registry_review','bodyweight equipment reviewed');
        check((await controller.saveGyms({request:bodyRegistryRequest,review:bodyRegistryReview,approval:{accepted:true,fingerprint:bodyRegistryReview.approvalFingerprint}})).status==='gym_registry_update_ready','explicit zero stock registered');
        const bodyBase=await store.read(),bodyDashboard=await controller.readFreestyleDashboard();
        const bodyOption=bodyDashboard.options.find(o=>o.exerciseId==='bodyweight_crunch');
        check(bodyOption?.equipmentInstanceId==='body-mat'&&same(bodyOption.loads,[0])&&
            !bodyDashboard.options.some(o=>o.equipmentInstanceId==='body-invalid')&&bodyDashboard.options.filter(o=>o.exerciseId==='db_curl').every(o=>o.loads.every(n=>n>0)),'exact zero-only option, incompatible mixed stock and loaded zero excluded');
        const {reviewFreestyleIssuance}=await import('./scheduled-workout.mjs');
        const bodyChoice={exerciseId:'bodyweight_crunch',slotId:'body-test',gymId:'free-gym',equipmentInstanceId:'body-mat',attachmentId:'none',
            targets:Array.from({length:2},()=>({load:0,reps:10,rir:2,restSeconds:90,unit:'lb'}))};
        const bodyRequest={workoutId:'body-stock-probe',issuedAt:clock().wallMs,expectedWorkspaceRevision:bodyBase.revision,choices:[bodyChoice]};
        const badBody=structuredClone(bodyRequest);badBody.choices[0].targets[0].load=10;
        const badMixed=structuredClone(bodyRequest);badMixed.choices[0].equipmentInstanceId='body-invalid';
        const badLoaded=structuredClone(bodyRequest);Object.assign(badLoaded.choices[0],{exerciseId:'db_curl',equipmentInstanceId:'db'});
        check([badBody,badMixed,badLoaded].every(q=>reviewFreestyleIssuance(bodyBase,q).status!=='freestyle_issuance_review')&&same(bodyBase,await store.read()),'positive bodyweight, mixed stock and zero loaded targets refused');
        unmount();store.close();await open();mount();await idle();
        await navigateTrainingPage(document,'Home');await idle();await click('[data-freestyle-open]');await idle();
        const bodySelect=await wait(()=>host.querySelector('[data-freestyle-exercise]'),'bodyweight draft option');
        const bodyIndex=[...bodySelect.options].find(o=>o.value!==''&&o.textContent.includes('Bodyweight Crunch')&&o.textContent.includes('Mat'))?.value;
        check(bodyIndex!==undefined,'mounted exact bodyweight option');field(bodySelect,bodyIndex);
        const bodyForm=await wait(()=>host.querySelector('[data-freestyle-exercise-form]'),'bodyweight draft form');
        bodyForm.elements.sets.value='2';bodyForm.elements.load.value='0';bodyForm.elements.reps.value='10';bodyForm.elements.rir.value='2';bodyForm.elements.rest.value='90';
        bodyForm.requestSubmit();await wait(()=>host.querySelector('[data-freestyle-draft]'),'bodyweight draft');
        await click('[data-freestyle-review-start]');await wait(()=>host.querySelector('[data-freestyle-start-review]'),'bodyweight review');await idle();
        check(host.querySelector('[data-freestyle-start-review]').textContent.includes('Bodyweight (0 added lb)')&&same(bodyBase,await store.read()),'plain-language zero added load review and immutable');
        await wait(()=>{const h=host.querySelector('[data-freestyle-start-review] h3'),r=h?.getBoundingClientRect();return r&&r.top>=0&&r.bottom<=window.innerHeight;},'freestyle-bodyweight-review review visible in selected-plan Home');
        await capture('freestyle-bodyweight-review');
        await click('[data-freestyle-confirm-start]');await wait(()=>host.querySelector('[data-freestyle-active]'),'bodyweight original logger');await idle();
        const bodyIssued=await store.read(),bodyId=bodyIssued.activeWorkout.workoutId;
        check(bodyIssued.activeWorkout.rows.length===2&&bodyIssued.activeWorkout.rows.every(r=>r.issuedTarget.load===0&&r.issuedTarget.reps===10)&&
            !bodyIssued.activeWorkout.issuance.planId&&same(bodyIssued.plans,bodyBase.plans),'actual bodyweight issuance independent of selected plan');
        await capture('freestyle-bodyweight-logger');
        const bodyFirst=await logOne();unmount();store.close();await open();mount();
        await wait(()=>host.querySelector('[data-freestyle-active]'),'bodyweight cold active reopen');await idle();
        check(same(bodyFirst,await store.read()),'bodyweight actual cold replay');await logOne();const bodyDone=await finish();
        const bodyReceipt=bodyDone.coachingReceipts.find(r=>r.workoutId===bodyId);
        check(bodyReceipt?.sets.length===2&&bodyReceipt.sets.every(t=>t.load===0&&t.reps===11)&&
            same(bodyDone.finishedWorkouts.slice(0,8),bodyBase.finishedWorkouts)&&same(bodyDone.plans,bodyBase.plans),'exact zero external load receipts and prior actuals immutable');
        await click('[data-workout-completion-history]');await wait(()=>host.querySelector('[data-history-workout="'+bodyId+'"]'),'bodyweight history');await idle();
        const bodyHistory=host.querySelector('[data-history-workout="'+bodyId+'"]');bodyHistory.querySelector('[data-history-recorded-rows]').open=true;
        check(bodyHistory.querySelectorAll('[data-history-row]').length===2&&bodyHistory.textContent.includes('Actual: 0 lb · 11 reps'),'exact bodyweight history');
        bodyHistory.querySelector('[data-history-row]').scrollIntoView({block:'center',behavior:'instant'});await capture('freestyle-bodyweight-history');
        await navigateTrainingPage(document,'Home');await idle();if(!host.querySelector('[data-freestyle-panel]')){await click('[data-freestyle-open]');await idle();}
        const bodySave=await wait(()=>host.querySelector('[data-freestyle-save-form]'),'save bodyweight routine');
        field(bodySave.querySelector('[data-freestyle-source]'),bodyId);field(bodySave.elements.routineName,'Bodyweight core');
        await click('[data-freestyle-save]');await wait(()=>host.querySelector('[data-freestyle-routine-review="save"]'),'bodyweight routine save review');await idle();
        await click('[data-freestyle-confirm-routine]');await idle();
        const bodySaved=await store.read(),bodyRoutine=(await controller.readFreestyleDashboard()).routines.find(r=>r.name==='Bodyweight core');
        check(bodyRoutine?.choices[0].targets.every(t=>t.load===0&&t.reps===10)&&same(bodySaved.finishedWorkouts,bodyDone.finishedWorkouts),'exact authored zero-load routine');
        const bodyProgress=reviewSavedFreestyleIssuance(bodySaved,{routineId:bodyRoutine.routineId,workoutId:'body-progression-probe',issuedAt:clock().wallMs,expectedWorkspaceRevision:bodySaved.revision,progression:true});
        check(bodyProgress.status==='freestyle_issuance_review'&&bodyProgress.progression.decisions[0].action==='reps'&&
            bodyProgress.progression.decisions[0].stockEvidence.nextRegisteredLoad===null&&bodyProgress.request.choices[0].targets.every(t=>t.load===0&&t.reps===11),'verified rep-only bodyweight progression');
        await click('[data-freestyle-progress-routine="'+bodyRoutine.routineId+'"]');await wait(()=>host.querySelector('[data-freestyle-progression-review]'),'bodyweight progression mounted');await idle();
        check(host.querySelector('[data-freestyle-progression-review]').textContent.includes('Bodyweight only · rep progression, no added weight')&&same(bodySaved,await store.read()),'explicit rep-only consent review');
        await wait(()=>{const h=host.querySelector('[data-freestyle-start-review] h3'),r=h?.getBoundingClientRect();return r&&r.top>=0&&r.bottom<=window.innerHeight;},'freestyle-bodyweight-progression review visible in selected-plan Home');
        await capture('freestyle-bodyweight-progression');
        await click('[data-freestyle-confirm-start]');await wait(()=>host.querySelector('[data-freestyle-active]'),'bodyweight progressed issuance');await idle();
        const bodyProgressIssued=await store.read();
        check(bodyProgressIssued.activeWorkout.rows.every(r=>r.issuedTarget.load===0&&r.issuedTarget.reps===11),'actual progressed zero external load issuance');
        await logOne();await logOne();const bodyProgressDone=await finish(),bodyProof=bodyProgressDone.finishedWorkouts.at(-1);
        check(bodyProgressDone.coachingReceipts.some(r=>r.workoutId===bodyProof.workoutId&&r.sets.every(t=>t.load===0&&t.reps===12)&&r.freestyleProgression?.decisions[0].action==='reps')&&
            verifyFreestyleProgressionProvenance(bodyProgressDone,bodyProof)&&same(bodyProgressDone.freestyleRoutineEvents,bodySaved.freestyleRoutineEvents),'exact progressed receipt and immutable saved routine');
        const bodyBackup=await session.exportBackup({workspaceRevision:bodyProgressDone.revision,password});
        check(bodyBackup.status==='encrypted_backup_ready','bodyweight backup');
        unmount();store.close();await open();mount();await idle();
        check(same(bodyProgressDone,await store.read())&&verifyFreestyleProgressionProvenance(await store.read(),bodyProof),'cold completed bodyweight replay');
        await navigateTrainingPage(document,'Home');await idle();if(!host.querySelector('[data-freestyle-panel]')){await click('[data-freestyle-open]');await idle();}
        await click('[data-freestyle-remove="'+bodyRoutine.routineId+'"]');await wait(()=>host.querySelector('[data-freestyle-routine-review="remove"]'),'bodyweight routine removal review');await idle();
        await click('[data-freestyle-confirm-routine]');await idle();
        const bodyRemoved=await store.read(),bodySafety=await session.exportBackup({workspaceRevision:bodyRemoved.revision,password});
        check(bodySafety.status==='encrypted_backup_ready'&&same(bodyRemoved.finishedWorkouts,bodyProgressDone.finishedWorkouts),'bodyweight safety backup and immutable removal');
        const bodyRestoreRequest={workspaceRevision:bodyRemoved.revision,backup:bodyBackup.backup,password},bodyRestoreReview=await session.reviewRestore(bodyRestoreRequest);
        check(bodyRestoreReview.status==='workspace_restore_review','bodyweight restore review');
        const bodyRestore=await session.acceptRestore({...bodyRestoreRequest,safetyBackup:bodySafety.backup,safetyPassword:password,fingerprint:bodyRestoreReview.approvalFingerprint,accepted:true,safetySaved:true});
        check(bodyRestore.status==='workspace_restored','actual encrypted bodyweight restore');
        unmount();store.close();await open();mount();await idle();
        const bodyRestored=await store.read();
        check(same(bodyRestored.finishedWorkouts,bodyProgressDone.finishedWorkouts)&&same(bodyRestored.coachingReceipts,bodyProgressDone.coachingReceipts)&&
            same(bodyRestored.freestyleRoutineEvents,bodyProgressDone.freestyleRoutineEvents)&&same(bodyRestored.plans,bodyBase.plans)&&verifyFreestyleProgressionProvenance(bodyRestored,bodyProof),'exact restored bodyweight proof, receipts, routines and original plan');
        const bodyNext=reviewSavedFreestyleIssuance(bodyRestored,{routineId:bodyRoutine.routineId,workoutId:'body-restored-next',issuedAt:clock().wallMs,expectedWorkspaceRevision:bodyRestored.revision,progression:true});
        check(bodyNext.status==='freestyle_issuance_review'&&bodyNext.request.choices[0].targets.every(t=>t.load===0&&t.reps===12),'restored next rep continuity');
        // The same unweighted slot can be added during a loaded workout.
        // Separate extra-set evidence must never rewrite the base targets.
        await navigateTrainingPage(document,'Home');await idle();
        if(!host.querySelector('[data-freestyle-panel]')){await click('[data-freestyle-open]');await idle();}
        await click('[data-freestyle-reuse="'+routine.routineId+'"]');await wait(()=>host.querySelector('[data-freestyle-start-review]'),'mixed workout review');await idle();
        await click('[data-freestyle-confirm-start]');await wait(()=>host.querySelector('[data-freestyle-active]'),'mixed loaded workout active');await idle();
        for(let i=0;i<3;i++)await logOne();
        const bodyLiveBase=await store.read();
        await click('[data-live-addition-open]');await idle();
        const bodyLiveSelect=await wait(()=>host.querySelector('[data-live-addition-option]'),'bodyweight live choices');
        const bodyLiveIndex=[...bodyLiveSelect.options].find(o=>o.value!==''&&o.textContent.includes('Bodyweight Crunch')&&o.textContent.includes('Mat'))?.value;
        check(bodyLiveIndex!==undefined&&![...bodyLiveSelect.options].some(o=>o.textContent.includes('Mixed stock')),'live exact zero scope and mixed refusal');
        field(bodyLiveSelect,bodyLiveIndex);
        const fillBodyLive=async()=>{
            const f=await wait(()=>host.querySelector('[data-live-addition-form]'),'bodyweight live form');
            check([...f.elements.load.options].filter(o=>o.value!=='').map(o=>o.value).join(',')==='0','zero-only live load selection');
            f.elements.load.value='0';f.elements.sets.value='2';f.elements.reps.value='10';f.elements.rir.value='2';f.elements.restSeconds.value='90';f.requestSubmit();
            await wait(()=>host.querySelector('[data-live-addition-review]'),'bodyweight live addition review');await idle();
        };
        await fillBodyLive();
        check(host.querySelector('[data-live-addition-review]').textContent.includes('bodyweight (0 added lb)')&&same(bodyLiveBase,await store.read()),'explicit bodyweight live review is read-only');
        const visibleAddition=async()=>{
            const panel=await wait(()=>host.querySelector('[data-live-addition-review]'),'actual addition panel');
            panel.scrollIntoView({block:'center',behavior:'instant'});
            await wait(()=>{const a=panel.querySelector('[data-live-addition-confirm]'),r=a?.getBoundingClientRect(),p=panel.getBoundingClientRect();
                return r&&p.top>=0&&r.top>=0&&r.bottom<=window.innerHeight&&a.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));},'actual live addition review and confirmation visible');
        };
        await visibleAddition();
        await capture('freestyle-bodyweight-live-review');
        (await wait(()=>[...host.querySelectorAll('button')].find(b=>b.textContent==='Cancel addition review'&&!b.disabled),'cancel bodyweight addition')).click();
        await wait(()=>!host.querySelector('[data-live-addition-review]'),'bodyweight addition canceled');await idle();
        check(same(bodyLiveBase,await store.read()),'live cancellation immutable');
        await fillBodyLive();
        (await wait(()=>[...host.querySelectorAll('button')].find(b=>b.textContent==='Add reviewed exercise'&&!b.disabled),'approve bodyweight addition')).click();
        await wait(()=>host.querySelectorAll('[data-row-id]').length===5,'bodyweight live rows');await idle();
        const bodyLiveAdded=await store.read(),bodyLiveSlot=bodyLiveAdded.activeWorkout.liveAddedExercises[0].identity.slotId;
        check(same(bodyLiveAdded.activeWorkout.rows.slice(0,3),bodyLiveBase.activeWorkout.rows)&&
            bodyLiveAdded.activeWorkout.rows.slice(3).every(r=>r.identity.slotId===bodyLiveSlot&&r.issuedTarget.load===0&&r.issuedTarget.reps===10),'exact bodyweight addition preserves loaded rows');
        await logOne();await logOne();
        const bodyExtraBase=await store.read();
        await click('[data-add-live-set="'+CSS.escape(bodyLiveSlot)+'"]');await wait(()=>host.querySelector('[data-live-set-review]'),'bodyweight supplemental review');await idle();
        check(host.querySelector('[data-live-set-review]').textContent.includes('Workout working sets 5 → 6')&&same(bodyExtraBase,await store.read()),'exact bodyweight extra review');
        await new Promise(resolve=>setTimeout(resolve,350));
        await capture('freestyle-bodyweight-extra-review');
        (await wait(()=>[...host.querySelectorAll('button')].find(b=>b.textContent==='Cancel added set'&&!b.disabled),'cancel bodyweight extra')).click();
        await wait(()=>!host.querySelector('[data-live-set-review]'),'bodyweight extra canceled');await idle();
        check(same(bodyExtraBase,await store.read()),'bodyweight extra cancellation immutable');
        await click('[data-add-live-set="'+CSS.escape(bodyLiveSlot)+'"]');await wait(()=>host.querySelector('[data-live-set-review]'),'renewed bodyweight extra');await idle();
        (await wait(()=>[...host.querySelectorAll('button')].find(b=>b.textContent==='Add reviewed set'&&!b.disabled),'approve bodyweight extra')).click();
        await wait(()=>host.querySelectorAll('[data-row-id]').length===6,'bodyweight supplemental row');await idle();
        const bodyExtra=await store.read();
        check(same(bodyExtra.activeWorkout.rows.slice(0,5),bodyExtraBase.activeWorkout.rows)&&bodyExtra.activeWorkout.rows[5].manualSupplementalSet===true&&bodyExtra.activeWorkout.rows[5].issuedTarget.load===0,'zero-only supplemental target preserves base actuals');
        await click('[data-remove-live-set]');await wait(()=>host.querySelectorAll('[data-row-id]').length===5,'bodyweight pending extra removed');await idle();
        check(same((await store.read()).activeWorkout.rows,bodyExtraBase.activeWorkout.rows),'bodyweight pending removal exact');
        await click('[data-add-live-set="'+CSS.escape(bodyLiveSlot)+'"]');await wait(()=>host.querySelector('[data-live-set-review]'),'bodyweight extra reapproval');await idle();
        (await wait(()=>[...host.querySelectorAll('button')].find(b=>b.textContent==='Add reviewed set'&&!b.disabled),'approve renewed bodyweight extra')).click();
        await wait(()=>host.querySelectorAll('[data-row-id]').length===6,'renewed bodyweight supplemental row');await idle();
        const bodyExtraPending=await store.read();
        check(bodyExtraPending.activeWorkout.rows.filter(r=>r.manualSupplementalSet).length===1&&bodyExtraPending.activeWorkout.rows.some(r=>r.manualSupplementalSet&&r.identity.slotId===bodyLiveSlot&&r.issuedTarget.load===0&&r.status==='pending'),'exact readded bodyweight slot');
        unmount();store.close();await open();mount();await wait(()=>host.querySelector('[data-freestyle-active]'),'bodyweight extra cold reopen');await idle();
        check(same(bodyExtraPending,await store.read()),'exact extra cold replay');
        await logOne();
        const bodyExtraPerformed=await store.read();
        const bodyDuplicate=await controller.reviewLiveSetAddition({expectedWorkspaceRevision:bodyExtraPerformed.revision,expectedRevision:bodyExtraPerformed.activeWorkout.revision,choice:{slotId:bodyLiveSlot}});
        check(bodyExtraPerformed.activeWorkout.rows.some(r=>r.manualSupplementalSet&&r.identity.slotId===bodyLiveSlot&&r.status==='performed'&&r.actual.load===0)&&bodyDuplicate.status!=='live_set_addition_review'&&same(bodyExtraPerformed,await store.read()),'duplicate bodyweight extra refused '+JSON.stringify({review:bodyDuplicate,extras:bodyExtraPerformed.activeWorkout.rows.filter(r=>r.manualSupplementalSet)}));
        const bodyLiveDone=await finish(),bodyLiveId=bodyLiveDone.finishedWorkouts.at(-1).workoutId;
        const bodyLiveReceipt=bodyLiveDone.coachingReceipts.find(r=>r.workoutId===bodyLiveId&&r.identity.slotId===bodyLiveSlot);
        check(bodyLiveReceipt?.liveAddition===true&&bodyLiveReceipt.sets.length===2&&bodyLiveReceipt.sets.every(t=>t.load===0&&t.reps===11)&&
            bodyLiveReceipt.supplementalSets?.length===1&&bodyLiveReceipt.supplementalSets[0].actual.load===0&&bodyLiveReceipt.supplementalSets[0].actual.reps===11&&
            same(bodyLiveDone.finishedWorkouts.slice(0,-1),bodyRestored.finishedWorkouts)&&same(bodyLiveDone.plans,bodyRestored.plans)&&same(bodyLiveDone.freestyleRoutineEvents,bodyRestored.freestyleRoutineEvents),'exact separate zero-load receipts and immutable predecessors');
        const bodyLiveDashboard=await controller.readFreestyleDashboard();
        check(bodyLiveDashboard.sources.some(s=>s.workoutId===bodyLiveId&&s.exerciseCount===2&&s.workingSets===6),'actual mixed workout routine source');
        await click('[data-workout-completion-history]');await wait(()=>host.querySelector('[data-history-workout="'+bodyLiveId+'"]'),'bodyweight extra History');await idle();
        const bodyExtraHistory=host.querySelector('[data-history-workout="'+bodyLiveId+'"]');
        bodyExtraHistory.querySelector('[data-history-recorded-rows]').open=true;
        const bodyExtraLabel=bodyExtraHistory.querySelector('[data-history-extra-work="supplemental"]');
        check(bodyExtraHistory.querySelectorAll('[data-history-row]').length===6&&bodyExtraLabel&&bodyExtraHistory.textContent.includes('Actual: 0 lb · 11 reps'),'exact six actual rows and bodyweight extra History');
        bodyExtraLabel.scrollIntoView({block:'center',behavior:'instant'});await capture('freestyle-bodyweight-extra-history');
        // Custom definition and exact stock registration through the existing
        // reviewed profile and gym authorities, then actual mounted Freestyle.
        const customId='custom:freestyle-curl',customName='Personal Freestyle Curl';
        const customBefore=await store.read();
        const customDefinition={exerciseId:customId,name:customName,baseExerciseId:'cable_curl',notes:'Exact rope setup',archived:false};
        const customProfile=await controller.reviewProfileChange({workspaceRevision:customBefore.revision,id:'free-custom-definition',at:clock().wallMs,type:'custom_exercise',value:customDefinition,previousEventId:null});
        check(customProfile.status==='profile_change_review','custom definition review '+JSON.stringify(customProfile));
        check((await controller.saveProfileEvent(customProfile.proposal.request)).status==='profile_event_ready','custom definition persisted');
        const customGymState=await controller.readGyms(),customGyms=structuredClone(customGymState.registry.gyms);
        customGyms.find(g=>g.id==='free-gym').movements.push({exerciseId:customId,defaultId:'custom-rope',variants:[{id:'custom-rope',label:'Personal rope',stockId:'cable-stock',active:true,attachments:['rope'],defaultAttachmentId:'rope'}]});
        const customGymRequest={operationId:'free-custom-register',expectedWorkspaceRevision:(await store.read()).revision,expectedRegistryRevision:customGymState.registry.revision,gyms:customGyms,defaultGymId:customGymState.registry.defaultGymId};
        const customGymReview=await controller.reviewGyms(customGymRequest);
        check(customGymReview.status==='gym_registry_review','custom exact gym review');
        check((await controller.saveGyms({request:customGymRequest,review:customGymReview,approval:{accepted:true,fingerprint:customGymReview.approvalFingerprint}})).status==='gym_registry_update_ready','custom gym registration');
        unmount();store.close();await open();mount();await idle();
        await navigateTrainingPage(document,'Home');await idle();
        if(!host.querySelector('[data-freestyle-panel]')){await click('[data-freestyle-open]');await idle();}
        const customBase=await store.read(),customSelect=await wait(()=>host.querySelector('[data-freestyle-exercise]'),'custom Freestyle picker');
        const customIndex=[...customSelect.options].find(o=>o.textContent.includes(customName)&&o.textContent.includes('Personal rope'))?.value;
        check(customIndex!==undefined,'exact named personal equipment option');field(customSelect,customIndex);
        const customForm=await wait(()=>host.querySelector('[data-freestyle-exercise-form]'),'custom authored form');
        customForm.elements.sets.value='2';customForm.elements.load.value='30';customForm.elements.reps.value='10';customForm.elements.rir.value='2';customForm.elements.rest.value='90';customForm.requestSubmit();
        await wait(()=>host.querySelector('[data-freestyle-draft]'),'custom authored draft');
        await click('[data-freestyle-review-start]');await wait(()=>host.querySelector('[data-freestyle-start-review]'),'custom start review');await idle();
        check(host.querySelector('[data-freestyle-start-review]').textContent.includes(customName)&&same(customBase,await store.read()),'custom review named and immutable');
        await capture('freestyle-custom-review');
        await click('[data-freestyle-confirm-start]');await wait(()=>host.querySelector('[data-freestyle-active]'),'custom logger');await idle();
        const customActive=await store.read(),customIssued=customActive.activeWorkout.issuance.exercises[0];
        check(customIssued.customCatalog.entry.name===customName&&customIssued.customCatalog.definition.eventId==='free-custom-definition'&&customActive.activeWorkout.rows.every(r=>r.identity.exerciseId===customId&&r.issuedTarget.load===30),'exact custom snapshot and issued targets');
        check(host.querySelector('[data-workout-exercise-heading]').textContent.includes(customName),'custom logger title');
        await capture('freestyle-custom-logger');
        const {issueWorkout:issueCustomProbe}=await import('./session-runtime.mjs');
        const forgedCustom=structuredClone(customActive.activeWorkout.issuance);
        forgedCustom.exercises[0].customCatalog.entry.flags.compound=true;
        check(issueCustomProbe(forgedCustom).status!=='session_ready','altered custom snapshot refused');
        unmount();store.close();await open();mount();await wait(()=>host.querySelector('[data-freestyle-active]'),'custom cold active');await idle();
        check(same(customActive,await store.read()),'exact custom active replay');
        await logOne();await logOne();const customDone=await finish(),customWorkoutId=customDone.finishedWorkouts.at(-1).workoutId;
        check(customDone.coachingReceipts.some(r=>r.workoutId===customWorkoutId&&r.identity.exerciseId===customId&&r.sets.length===2&&r.sets.every(t=>t.load===30&&t.reps===11))&&same(customDone.finishedWorkouts.slice(0,-1),customBase.finishedWorkouts)&&same(customDone.plans,customBase.plans),'exact custom actuals and unchanged predecessors');
        await click('[data-workout-completion-history]');await wait(()=>host.querySelector('[data-history-workout="'+customWorkoutId+'"]'),'custom History');await idle();
        const customHistory=host.querySelector('[data-history-workout="'+customWorkoutId+'"]');customHistory.querySelector('[data-history-recorded-rows]').open=true;
        check(customHistory.textContent.includes(customName)&&customHistory.querySelectorAll('[data-history-row]').length===2,'custom historical name and rows');
        customHistory.querySelector('[data-history-row]').scrollIntoView({block:'center',behavior:'instant'});await capture('freestyle-custom-history');
        // Save the original authored personal routine and reuse its exact
        // physical identity before separately consenting to progression.
        await navigateTrainingPage(document,'Home');await idle();
        if(!host.querySelector('[data-freestyle-panel]')){await click('[data-freestyle-open]');await idle();}
        const customSave=await wait(()=>host.querySelector('[data-freestyle-save-form]'),'custom routine save');
        field(customSave.querySelector('[data-freestyle-source]'),customWorkoutId);field(customSave.elements.routineName,'Personal curl routine');
        await click('[data-freestyle-save]');await wait(()=>host.querySelector('[data-freestyle-routine-review="save"]'),'custom save review');await idle();
        check(host.querySelector('[data-freestyle-routine-review]').textContent.includes(customName)&&same(customDone,await store.read()),'named custom routine review immutable');
        await click('[data-freestyle-confirm-routine]');await idle();
        const customSaved=await store.read(),customRoutine=(await controller.readFreestyleDashboard()).routines.find(r=>r.name==='Personal curl routine');
        check(customRoutine?.choices[0].exerciseId===customId&&customRoutine.choices[0].targets.every(t=>t.load===30&&t.reps===10),'custom saved exact authored targets');
        await click('[data-freestyle-reuse="'+customRoutine.routineId+'"]');await wait(()=>host.querySelector('[data-freestyle-start-review]'),'ordinary custom reuse review');await idle();
        check(host.querySelector('[data-freestyle-start-review]').textContent.includes(customName)&&!host.querySelector('[data-freestyle-progression-review]')&&same(customSaved,await store.read()),'ordinary custom reuse unchanged');
        await click('[data-freestyle-confirm-start]');await wait(()=>host.querySelector('[data-freestyle-active]'),'ordinary custom reuse issued');await idle();
        const customReused=await store.read();
        check(same(customReused.activeWorkout.issuance.exercises[0],customIssued),'exact authored custom reuse');
        await logOne();await logOne();const customReuseDone=await finish();
        await navigateTrainingPage(document,'Home');await idle();
        if(!host.querySelector('[data-freestyle-panel]')){await click('[data-freestyle-open]');await idle();}
        const customProbe=reviewSavedFreestyleIssuance(customReuseDone,{routineId:customRoutine.routineId,workoutId:'custom-probe',issuedAt:clock().wallMs,expectedWorkspaceRevision:customReuseDone.revision,progression:true});
        check(customProbe.status==='freestyle_issuance_review'&&customProbe.progression.decisions[0].action==='reps'&&customProbe.request.choices[0].targets.every(t=>t.load===30&&t.reps===11),'custom exact reviewed rep progression '+JSON.stringify(customProbe));
        await click('[data-freestyle-progress-routine="'+customRoutine.routineId+'"]');await wait(()=>host.querySelector('[data-freestyle-progression-review]'),'custom progression mounted');await idle();
        check(host.querySelector('[data-freestyle-progression-review]').textContent.includes(customName)&&same(customReuseDone,await store.read()),'named consent and immutable review');
        await capture('freestyle-custom-progression');
        await click('[data-freestyle-confirm-start]');await wait(()=>host.querySelector('[data-freestyle-active]'),'custom progressed logger');await idle();
        const customProgressIssued=await store.read();
        check(customProgressIssued.activeWorkout.rows.every(r=>r.issuedTarget.load===30&&r.issuedTarget.reps===11)&&same(customProgressIssued.activeWorkout.issuance.exercises[0].customCatalog,customIssued.customCatalog),'exact progressed custom targets');
        await logOne();await logOne();const customProgressDone=await finish(),customProof=customProgressDone.finishedWorkouts.at(-1);
        check(verifyFreestyleProgressionProvenance(customProgressDone,customProof)&&customProgressDone.coachingReceipts.some(r=>r.workoutId===customProof.workoutId&&r.sets.every(t=>t.load===30&&t.reps===12)&&r.freestyleProgression?.decisions[0].action==='reps')&&same(customProgressDone.freestyleRoutineEvents,customSaved.freestyleRoutineEvents),'custom receipt proof and immutable routine');
        const forgedDefinition=structuredClone(customProgressDone);
        forgedDefinition.profileEvents.find(e=>e.id==='free-custom-definition').value.notes='Altered setup';
        check(!verifyFreestyleProgressionProvenance(forgedDefinition,customProof),'altered historical definition refused');
        // Add the same personal exercise to a distinct loaded workout.
        await navigateTrainingPage(document,'Home');await idle();
        if(!host.querySelector('[data-freestyle-panel]')){await click('[data-freestyle-open]');await idle();}
        await click('[data-freestyle-reuse="'+routine.routineId+'"]');await wait(()=>host.querySelector('[data-freestyle-start-review]'),'custom live base review');await idle();
        await click('[data-freestyle-confirm-start]');await wait(()=>host.querySelector('[data-freestyle-active]'),'custom live base logger');await idle();
        for(let i=0;i<3;i++)await logOne();
        const customLiveBase=await store.read();
        await click('[data-live-addition-open]');await idle();
        const customLiveSelect=await wait(()=>host.querySelector('[data-live-addition-option]'),'custom live option');
        const customLiveIndex=[...customLiveSelect.options].find(o=>o.textContent.includes(customName))?.value;
        check(customLiveIndex!==undefined,'custom live exact picker');field(customLiveSelect,customLiveIndex);
        const fillCustomLive=async()=>{const f=await wait(()=>host.querySelector('[data-live-addition-form]'),'custom live form');
            f.elements.sets.value='2';f.elements.load.value='30';f.elements.reps.value='10';f.elements.rir.value='2';f.elements.restSeconds.value='90';f.requestSubmit();
            await wait(()=>host.querySelector('[data-live-addition-review]'),'custom live review');await idle();};
        await fillCustomLive();
        check(host.querySelector('[data-live-addition-review]').textContent.includes(customName)&&same(customLiveBase,await store.read()),'custom addition review named and immutable');
        await visibleAddition();await capture('freestyle-custom-live-review');
        (await wait(()=>[...host.querySelectorAll('button')].find(b=>b.textContent==='Cancel addition review'&&!b.disabled),'custom addition cancel')).click();
        await wait(()=>!host.querySelector('[data-live-addition-review]'),'custom canceled');await idle();
        check(same(customLiveBase,await store.read()),'custom addition cancellation immutable');
        await fillCustomLive();await click('[data-live-addition-confirm]');await wait(()=>host.querySelectorAll('[data-row-id]').length===5,'custom live rows');await idle();
        const customLiveIssued=await store.read(),customLiveEx=customLiveIssued.activeWorkout.liveAddedExercises[0];
        check(same(customLiveIssued.activeWorkout.rows.slice(0,3),customLiveBase.activeWorkout.rows)&&same(customLiveEx.customCatalog,customIssued.customCatalog),'custom live original rows and snapshot preserved');
        unmount();store.close();await open();mount();await wait(()=>host.querySelector('[data-freestyle-active]'),'custom live cold replay');await idle();
        check(same(customLiveIssued,await store.read()),'exact custom live cold replay');
        await logOne();await logOne();const customLiveDone=await finish(),customLiveWorkout=customLiveDone.finishedWorkouts.at(-1);
        check(customLiveDone.coachingReceipts.some(r=>r.workoutId===customLiveWorkout.workoutId&&r.identity.exerciseId===customId&&r.liveAddition===true&&r.sets.length===2&&r.sets.every(t=>t.load===30&&t.reps===11))&&same(customLiveDone.finishedWorkouts.slice(0,-1),customProgressDone.finishedWorkouts),'custom live exact receipt');
        // The most recent live visit has a different slot and must not be
        // silently substituted for the saved routine progression source.
        const customAfterLive=reviewSavedFreestyleIssuance(customLiveDone,{routineId:customRoutine.routineId,workoutId:'custom-after-live',issuedAt:clock().wallMs,expectedWorkspaceRevision:customLiveDone.revision,progression:true});
        check(customAfterLive.status!=='freestyle_issuance_review'||customAfterLive.progression.decisions[0].action==='hold','different custom slot does not advance saved routine');
        const customBackup=await session.exportBackup({workspaceRevision:customLiveDone.revision,password});
        check(customBackup.status==='encrypted_backup_ready','custom encrypted backup');
        const archiveReview=await controller.reviewProfileChange({workspaceRevision:customLiveDone.revision,id:'free-custom-archive',at:clock().wallMs,type:'custom_exercise',value:{...customDefinition,archived:true},previousEventId:'free-custom-definition'});
        check(archiveReview.status==='profile_change_review','custom archive review');
        check((await controller.saveProfileEvent(archiveReview.proposal.request)).status==='profile_event_ready','custom archive committed');
        const customArchived=await store.read();
        check(!(await controller.readFreestyleDashboard()).options.some(o=>o.exerciseId===customId)&&same(customArchived.finishedWorkouts,customLiveDone.finishedWorkouts)&&verifyFreestyleProgressionProvenance(customArchived,customProof),'archive preserves historical custom proof and removes picker');
        for(const progression of [false,true])check(reviewSavedFreestyleIssuance(customArchived,{routineId:customRoutine.routineId,workoutId:'archived-custom-'+progression,issuedAt:clock().wallMs,expectedWorkspaceRevision:customArchived.revision,progression}).status!=='freestyle_issuance_review','archived routine issuance refused');
        const customSafety=await session.exportBackup({workspaceRevision:customArchived.revision,password});
        check(customSafety.status==='encrypted_backup_ready','archived custom safety backup');
        const customRestoreRequest={workspaceRevision:customArchived.revision,backup:customBackup.backup,password},customRestoreReview=await session.reviewRestore(customRestoreRequest);
        check(customRestoreReview.status==='workspace_restore_review','custom encrypted restore review');
        check((await session.acceptRestore({...customRestoreRequest,safetyBackup:customSafety.backup,safetyPassword:password,fingerprint:customRestoreReview.approvalFingerprint,accepted:true,safetySaved:true})).status==='workspace_restored','actual custom restore');
        unmount();store.close();await open();mount();await idle();
        const customRestored=await store.read();
        check(same(customRestored.profileEvents,customLiveDone.profileEvents)&&same(customRestored.finishedWorkouts,customLiveDone.finishedWorkouts)&&same(customRestored.coachingReceipts,customLiveDone.coachingReceipts)&&same(customRestored.freestyleRoutineEvents,customLiveDone.freestyleRoutineEvents)&&same(customRestored.plans,customBase.plans)&&verifyFreestyleProgressionProvenance(customRestored,customProof),'custom encrypted restored lineage and exact historical evidence');
        check((await controller.readFreestyleDashboard()).options.some(o=>o.exerciseId===customId),'restored custom picker');
        // Deferred stock is explicit per-workout evidence; never promote
        // a partial list into the saved gym or an automatic progression.
        const deferredRegistry=await controller.readGyms(),deferredGyms=structuredClone(deferredRegistry.registry.gyms);
        const deferredGym=deferredGyms.find(g=>g.id==='free-gym');
        deferredGym.stocks.push({id:'deferred-cable',label:'Unconfirmed cable',inventory:{kind:'deferred',unit:'lb',scope:'freestyle-cable',convention:'cable_stack',minimum:20,maximum:50,increment:5}},
            {id:'deferred-ceiling',label:'Cable limit',inventory:{kind:'deferred',unit:'lb',scope:'limit:machine',maximum:40}});
        deferredGym.movements.find(m=>m.exerciseId==='cable_curl').variants.push({id:'free-deferred',label:'Unconfirmed cable',stockId:'deferred-cable',active:true,attachments:['rope'],defaultAttachmentId:'rope'});
        const deferredGymRequest={operationId:'free-deferred-register',expectedWorkspaceRevision:customRestored.revision,expectedRegistryRevision:deferredRegistry.registry.revision,gyms:deferredGyms,defaultGymId:deferredRegistry.registry.defaultGymId};
        const deferredGymReview=await controller.reviewGyms(deferredGymRequest);check(deferredGymReview.status==='gym_registry_review','deferred stock registry review');
        check((await controller.saveGyms({request:deferredGymRequest,review:deferredGymReview,approval:{accepted:true,fingerprint:deferredGymReview.approvalFingerprint}})).status==='gym_registry_update_ready','deferred stock registry persisted');
        unmount();store.close();await open();mount();await idle();
        await navigateTrainingPage(document,'Home');await idle();
        if(!host.querySelector('[data-freestyle-panel]')){await click('[data-freestyle-open]');await idle();}
        const deferredBase=await store.read(),deferredTarget={load:30,unit:'lb',reps:10,rir:2,restSeconds:90},
            deferredChoice={exerciseId:'cable_curl',slotId:'deferred-probe-slot',gymId:'free-gym',equipmentInstanceId:'free-deferred',attachmentId:'rope',targets:[deferredTarget,deferredTarget]},
            deferredRequest={workoutId:'deferred-probe',expectedWorkspaceRevision:deferredBase.revision,issuedAt:clock().wallMs,choices:[deferredChoice]};
        const deferredManual={kind:'exact',unit:'lb',loads:[25,30,35]};
        const deferredProbe=(choice)=>reviewFreestyleIssuance(deferredBase,{...deferredRequest,choices:[choice]});
        check(deferredProbe(deferredChoice).status!=='freestyle_issuance_review','missing stock confirmation refused');
        for(const m of [{...deferredManual,loads:[30,45]},{...deferredManual,loads:[30,32]},{...deferredManual,unit:'kg'},{...deferredManual,loads:[0,30]}])
            check(deferredProbe({...deferredChoice,manualInventory:m}).status!=='freestyle_issuance_review','wrong stock unit, limits, increment or zero refused '+JSON.stringify(m));
        check(deferredProbe({...deferredChoice,equipmentInstanceId:'cable',manualInventory:deferredManual}).status!=='freestyle_issuance_review','verified stock override refused');
        const deferredPicker=await wait(()=>host.querySelector('[data-freestyle-exercise]'),'deferred picker');
        const deferredIndex=[...deferredPicker.options].find(o=>o.textContent.includes('Unconfirmed cable')&&o.textContent.includes('Confirm loads'))?.value;
        check(deferredIndex!==undefined,'explicit unconfirmed equipment picker');field(deferredPicker,deferredIndex);
        const deferredForm=await wait(()=>host.querySelector('[data-freestyle-exercise-form]'),'deferred authored form');
        const fillDeferredForm=(form)=>{form.elements.sets.value='2';form.elements.manualLoads.value='25, 30, 35';form.elements.load.value='30';form.elements.reps.value='10';form.elements.rir.value='2';form.elements.confirmManualStock.checked=true;
            (form.elements.rest??form.elements.restSeconds).value='90';form.requestSubmit();};
        check(deferredForm.querySelector('[data-freestyle-manual-stock]'),'actual manual stock fields');
        fillDeferredForm(deferredForm);await wait(()=>host.querySelector('[data-freestyle-draft]'),'deferred draft');
        await click('[data-freestyle-review-start]');await wait(()=>host.querySelector('[data-freestyle-start-review]'),'deferred stock review');await idle();
        check(host.querySelector('[data-freestyle-start-review]').textContent.includes('This workout only: 25, 30, 35 lb')&&same(deferredBase,await store.read()),'exact stock review read-only');
        await capture('freestyle-deferred-review');
        (await wait(()=>[...host.querySelectorAll('button')].find(b=>b.textContent==='Cancel Freestyle review'&&!b.disabled),'cancel deferred review')).click();
        await wait(()=>!host.querySelector('[data-freestyle-start-review]'),'deferred review canceled');await idle();
        check(same(deferredBase,await store.read()),'deferred cancellation immutable');
        await click('[data-freestyle-review-start]');await wait(()=>host.querySelector('[data-freestyle-start-review]'),'renewed deferred review');await idle();
        await click('[data-freestyle-confirm-start]');await wait(()=>host.querySelector('[data-freestyle-active]'),'deferred actual logger');await idle();
        const deferredIssued=await store.read(),deferredBinding=deferredIssued.activeWorkout.issuance.freestyle.inventory[0],deferredSlot=deferredBinding.slotId;
        check(same(deferredBinding.inventory,deferredManual)&&deferredBinding.manualStock?.accepted===true&&deferredBinding.manualStock.limits.length===1&&
            same(deferredIssued.gymRegistry,deferredBase.gymRegistry),'durable manual stock, ceiling and unchanged registry');
        const alteredManual=structuredClone(deferredIssued.activeWorkout.issuance);alteredManual.freestyle.inventory[0].inventory.loads.push(45);
        check(issueCustomProbe(alteredManual).status!=='session_ready','altered approved inventory refusal');
        await capture('freestyle-deferred-logger');
        unmount();store.close();await open();mount();await wait(()=>host.querySelector('[data-freestyle-active]'),'deferred cold active');await idle();
        check(same(deferredIssued,await store.read()),'exact deferred active replay');
        await logOne();await logOne();
        await click('[data-add-live-set="'+CSS.escape(deferredSlot)+'"]');await wait(()=>host.querySelector('[data-live-set-review]'),'deferred supplemental review');await idle();
        await click('[data-live-set-review] button');await wait(()=>host.querySelectorAll('[data-row-id]').length===3,'deferred supplemental row');await idle();
        await logOne();const deferredDone=await finish(),deferredId=deferredDone.finishedWorkouts.at(-1).workoutId;
        check(deferredDone.coachingReceipts.some(r=>r.workoutId===deferredId&&r.sets.length===2&&r.sets.every(t=>t.load===30&&t.reps===11)&&r.supplementalSets?.[0].actual.load===30)&&same(deferredDone.gymRegistry,deferredBase.gymRegistry)&&same(deferredDone.finishedWorkouts.slice(0,-1),deferredBase.finishedWorkouts),'deferred exact receipts and immutable registry');
        await navigateTrainingPage(document,'Home');await idle();
        if(!host.querySelector('[data-freestyle-panel]')){await click('[data-freestyle-open]');await idle();}
        const deferredSave=await wait(()=>host.querySelector('[data-freestyle-save-form]'),'deferred routine save');
        field(deferredSave.querySelector('[data-freestyle-source]'),deferredId);field(deferredSave.elements.routineName,'Unconfirmed cable routine');
        await click('[data-freestyle-save]');await wait(()=>host.querySelector('[data-freestyle-routine-review="save"]'),'deferred routine review');await idle();
        await click('[data-freestyle-confirm-routine]');await idle();
        const deferredSaved=await store.read(),deferredRoutine=(await controller.readFreestyleDashboard()).routines.find(r=>r.name==='Unconfirmed cable routine');
        check(deferredRoutine?.choices[0].manualInventory===undefined,'routine does not retain workout-local confirmation');
        for(const progression of [false,true])check(reviewSavedFreestyleIssuance(deferredSaved,{routineId:deferredRoutine.routineId,workoutId:'deferred-routine-'+progression,issuedAt:clock().wallMs,expectedWorkspaceRevision:deferredSaved.revision,progression}).status!=='freestyle_issuance_review','unconfirmed routine refuses silent reuse');
        await click('[data-freestyle-reuse="'+routine.routineId+'"]');await wait(()=>host.querySelector('[data-freestyle-start-review]'),'deferred live base');await idle();
        await click('[data-freestyle-confirm-start]');await wait(()=>host.querySelector('[data-freestyle-active]'),'deferred live base active');await idle();
        for(let i=0;i<3;i++)await logOne();
        const deferredLiveBase=await store.read();
        await click('[data-live-addition-open]');await idle();
        const deferredLivePicker=await wait(()=>host.querySelector('[data-live-addition-option]'),'deferred live picker');
        const deferredLiveIndex=[...deferredLivePicker.options].find(o=>o.textContent.includes('Unconfirmed cable')&&o.textContent.includes('Confirm loads'))?.value;
        check(deferredLiveIndex!==undefined,'deferred live exact option');field(deferredLivePicker,deferredLiveIndex);
        const deferredLiveForm=await wait(()=>host.querySelector('[data-live-addition-form]'),'deferred live form');fillDeferredForm(deferredLiveForm);
        await wait(()=>host.querySelector('[data-live-addition-review]'),'deferred live review');await idle();
        check(host.querySelector('[data-freestyle-manual-confirmation]').textContent.includes('25, 30, 35 lb')&&same(deferredLiveBase,await store.read()),'exact deferred live consent');
        await visibleAddition();await capture('freestyle-deferred-live-review');
        await click('[data-live-addition-confirm]');await wait(()=>host.querySelectorAll('[data-row-id]').length===5,'deferred live issued');await idle();
        const deferredLiveIssued=await store.read(),deferredLiveEx=deferredLiveIssued.activeWorkout.liveAddedExercises[0];
        check(same(deferredLiveEx.manualStock,deferredBinding.manualStock)&&same(deferredLiveEx.inventory,deferredManual)&&same(deferredLiveIssued.activeWorkout.rows.slice(0,3),deferredLiveBase.activeWorkout.rows),'live confirmation and prior exact rows');
        unmount();store.close();await open();mount();await wait(()=>host.querySelector('[data-freestyle-active]'),'deferred live cold replay');await idle();
        check(same(deferredLiveIssued,await store.read()),'exact deferred live cold replay');
        await logOne();await logOne();const deferredLiveDone=await finish(),deferredLiveId=deferredLiveDone.finishedWorkouts.at(-1).workoutId;
        check(deferredLiveDone.coachingReceipts.some(r=>r.workoutId===deferredLiveId&&r.liveAddition===true&&r.sets.length===2&&r.sets.every(t=>t.load===30&&t.reps===11))&&same(deferredLiveDone.gymRegistry,deferredBase.gymRegistry)&&same(deferredLiveDone.plans,customBase.plans)&&same(deferredLiveDone.finishedWorkouts.slice(0,-1),deferredSaved.finishedWorkouts),'deferred live actual receipt and preserved plan');
        await navigateTrainingPage(document,'Home');await idle();
        if(!host.querySelector('[data-freestyle-panel]')){await click('[data-freestyle-open]');await idle();}
        const reconfirmBase=await store.read(),reconfirmSlot=deferredRoutine.choices[0].slotId,
            reconfirmRequest={routineId:deferredRoutine.routineId,workoutId:'routine-stock-probe',issuedAt:clock().wallMs,expectedWorkspaceRevision:reconfirmBase.revision};
        const confirmation={slotId:reconfirmSlot,manualInventory:{kind:'exact',unit:'lb',loads:[20,30,40]}};
        for(const stockConfirmations of [[],[{...confirmation,slotId:'wrong-slot'}],[confirmation,confirmation],[{...confirmation,manualInventory:{...confirmation.manualInventory,loads:[20,40]}}]]){
            check(reviewSavedFreestyleIssuance(reconfirmBase,{...reconfirmRequest,stockConfirmations}).status!=='freestyle_issuance_review','invalid reconfirmation refused');
        }
        check(reviewSavedFreestyleIssuance(reconfirmBase,{...reconfirmRequest,stockConfirmations:[confirmation],progression:true}).status!=='freestyle_issuance_review','no automatic progression on local stock');
        const reconfirmProbe=reviewSavedFreestyleIssuance(reconfirmBase,{...reconfirmRequest,stockConfirmations:[confirmation]});
        check(reconfirmProbe.status==='freestyle_issuance_review'&&reconfirmProbe.state.issuance.freestyle.reconfirmedRoutine.routineId===deferredRoutine.routineId,'fresh exact routine provenance');
        const tamperedRoutine=structuredClone(reconfirmProbe.request);tamperedRoutine.choices[0].targets[0].reps++;
        check(reviewFreestyleIssuance(reconfirmBase,tamperedRoutine).status!=='freestyle_issuance_review','authored target tamper refused');
        check(acceptFreestyleIssuanceReview(reconfirmBase,reconfirmProbe.request,reconfirmProbe,{accepted:false}).status!=='freestyle_runtime_candidate_ready','missing consent refused');
        const reconfirmForm=await wait(()=>host.querySelector('[data-freestyle-routine-stock="'+deferredRoutine.routineId+'"]'),'mounted reconfirm routine form');
        check(!host.querySelector('[data-freestyle-progress-routine="'+deferredRoutine.routineId+'"]')&&!host.querySelector('[data-freestyle-reuse="'+deferredRoutine.routineId+'"]'),'no silent reuse or progression control');
        reconfirmForm.elements['stock-0'].value='20, 40';reconfirmForm.elements['confirm-0'].checked=true;reconfirmForm.requestSubmit();await idle();
        check(reconfirmForm.querySelector('[role="alert"]')?.textContent.includes('Every saved working weight')&&same(reconfirmBase,await store.read()),'missing authored weight mounted refusal');
        reconfirmForm.elements['stock-0'].value='20, 30, 40';reconfirmForm.requestSubmit();
        await wait(()=>host.querySelector('[data-freestyle-reconfirmed-routine]'),'mounted reconfirmed review');await idle();
        check(host.querySelector('[data-freestyle-start-review]').textContent.includes('This workout only: 20, 30, 40 lb')&&same(reconfirmBase,await store.read()),'exact fresh stock and immutable review');
        await capture('freestyle-deferred-routine-review');
        (await wait(()=>[...host.querySelectorAll('button')].find(b=>b.textContent==='Cancel Freestyle review'&&!b.disabled),'cancel routine confirmation')).click();
        await wait(()=>!host.querySelector('[data-freestyle-start-review]'),'routine confirmation canceled');await idle();
        check(same(reconfirmBase,await store.read()),'reconfirmation cancel immutable');
        const renewedStockForm=await wait(()=>host.querySelector('[data-freestyle-routine-stock="'+deferredRoutine.routineId+'"]'),'fresh reconfirm form');
        renewedStockForm.elements['stock-0'].value='20, 30, 40';renewedStockForm.elements['confirm-0'].checked=true;renewedStockForm.requestSubmit();
        await wait(()=>host.querySelector('[data-freestyle-reconfirmed-routine]'),'renewed routine confirmation');await idle();
        await click('[data-freestyle-confirm-start]');await wait(()=>host.querySelector('[data-freestyle-active]'),'reconfirmed routine actual logger');await idle();
        const reconfirmIssued=await store.read(),reconfirmedState=reconfirmIssued.activeWorkout;
        check(same(reconfirmedState.issuance.freestyle.inventory[0].inventory,confirmation.manualInventory)&&reconfirmedState.issuance.freestyle.reconfirmedRoutine.accepted===true&&
            reconfirmedState.rows.every(r=>r.identity.slotId===reconfirmSlot&&r.issuedTarget.load===30&&r.issuedTarget.reps===10)&&verifyFreestyleProgressionProvenance(reconfirmIssued,reconfirmedState),'exact routine issuance and durable source');
        await capture('freestyle-deferred-routine-logger');
        unmount();store.close();await open();mount();await wait(()=>host.querySelector('[data-freestyle-active]'),'reconfirmed routine cold replay');await idle();
        check(same(reconfirmIssued,await store.read()),'exact cold active reconfirmation');
        check(reconfirmedState.rows.length===3&&deferredRoutine.choices[0].targets.length===3,'all three saved sets including prior supplemental set preserved');
        for(let i=0;i<3;i++)await logOne();const reconfirmDone=await finish(),reconfirmProof=reconfirmDone.finishedWorkouts.at(-1);
        check(verifyFreestyleProgressionProvenance(reconfirmDone,reconfirmProof)&&reconfirmDone.coachingReceipts.some(r=>r.workoutId===reconfirmProof.workoutId&&r.sets.length===3&&r.sets.every(t=>t.load===30&&t.reps===11))&&
            same(reconfirmDone.gymRegistry,reconfirmBase.gymRegistry)&&same(reconfirmDone.freestyleRoutineEvents,reconfirmBase.freestyleRoutineEvents)&&same(reconfirmDone.finishedWorkouts.slice(0,-1),reconfirmBase.finishedWorkouts)&&same(reconfirmDone.plans,reconfirmBase.plans),'exact actuals and immutable registry, routine, plan and predecessors');
        const alteredRoutineProof=structuredClone(reconfirmProof);alteredRoutineProof.issuance.freestyle.reconfirmedRoutine.saveOperationId='forged-save';
        check(!verifyFreestyleProgressionProvenance(reconfirmDone,alteredRoutineProof),'altered routine lineage refused');
        // Actual encrypted recovery of the reconfirmed routine and its
        // historical event lineage after a real removal.
        const reconfirmBackup=await session.exportBackup({workspaceRevision:reconfirmDone.revision,password});
        check(reconfirmBackup.status==='encrypted_backup_ready','reconfirmed encrypted backup');
        await navigateTrainingPage(document,'Home');await idle();
        if(!host.querySelector('[data-freestyle-panel]')){await click('[data-freestyle-open]');await idle();}
        await click('[data-freestyle-remove="'+deferredRoutine.routineId+'"]');
        await wait(()=>host.querySelector('[data-freestyle-routine-review="remove"]'),'actual removal review');await idle();
        await click('[data-freestyle-confirm-routine]');await idle();
        const reconfirmRemoved=await store.read();
        check(!(await controller.readFreestyleDashboard()).routines.some(r=>r.routineId===deferredRoutine.routineId)&&verifyFreestyleProgressionProvenance(reconfirmRemoved,reconfirmProof)&&same(reconfirmRemoved.finishedWorkouts,reconfirmDone.finishedWorkouts),'routine removed, historical proof retained');
        const reconfirmSafety=await session.exportBackup({workspaceRevision:reconfirmRemoved.revision,password});
        check(reconfirmSafety.status==='encrypted_backup_ready','removed routine safety backup');
        const reconfirmRestoreRequest={workspaceRevision:reconfirmRemoved.revision,backup:reconfirmBackup.backup,password},reconfirmRestoreReview=await session.reviewRestore(reconfirmRestoreRequest);
        check(reconfirmRestoreReview.status==='workspace_restore_review','encrypted reconfirmed restoration review');
        check((await session.acceptRestore({...reconfirmRestoreRequest,safetyBackup:reconfirmSafety.backup,safetyPassword:password,fingerprint:reconfirmRestoreReview.approvalFingerprint,accepted:true,safetySaved:true})).status==='workspace_restored','actual reconfirmed restore');
        unmount();store.close();await open();mount();await idle();
        const reconfirmRestored=await store.read();
        check(same(reconfirmRestored.finishedWorkouts,reconfirmDone.finishedWorkouts)&&same(reconfirmRestored.coachingReceipts,reconfirmDone.coachingReceipts)&&same(reconfirmRestored.freestyleRoutineEvents,reconfirmDone.freestyleRoutineEvents)&&same(reconfirmRestored.gymRegistry,reconfirmDone.gymRegistry)&&same(reconfirmRestored.plans,reconfirmDone.plans)&&verifyFreestyleProgressionProvenance(reconfirmRestored,reconfirmProof),'restored exact reconfirmed source, stock and actuals');
        check(reviewSavedFreestyleIssuance(reconfirmRestored,{...reconfirmRequest,workoutId:'reconfirmed-restored-probe',expectedWorkspaceRevision:reconfirmRestored.revision,issuedAt:clock().wallMs,stockConfirmations:[confirmation]}).status==='freestyle_issuance_review','restored explicit reconfirmation remains available');
        // Actual reviewed preparatory work on the restored routine uses
        // the exact confirmed workout stock, not a different saved grid.
        await navigateTrainingPage(document,'Home');await idle();
        if(!host.querySelector('[data-freestyle-panel]')){await click('[data-freestyle-open]');await idle();}
        const warmStockForm=await wait(()=>host.querySelector('[data-freestyle-routine-stock="'+deferredRoutine.routineId+'"]'),'restored routine confirmation form');
        warmStockForm.elements['stock-0'].value='20, 30, 40';warmStockForm.elements['confirm-0'].checked=true;warmStockForm.requestSubmit();
        await wait(()=>host.querySelector('[data-freestyle-reconfirmed-routine]'),'restored routine review');await idle();
        await click('[data-freestyle-confirm-start]');await wait(()=>host.querySelector('[data-freestyle-active]'),'warmup fixture actual workout');await idle();
        const warmBase=await store.read(),warmSlot=warmBase.activeWorkout.rows[0].identity.slotId;
        const warmTool=await wait(()=>[...host.querySelectorAll('button')].find(b=>b.textContent.trim()==='Warm-up'&&!b.disabled&&!b.closest('[hidden]')),'enabled Freestyle warmup tool');
        warmTool.click();const warmForm=await wait(()=>host.querySelector('[data-manual-warmup-form]'),'mounted warmup form');
        warmForm.elements.warmupLoad.value='25';warmForm.requestSubmit();await idle();
        check(warmForm.closest('[data-manual-warmup-panel]').querySelector('[role="alert"]')&&same(warmBase,await store.read()),'unconfirmed lighter stock refused');
        const addWarm=async()=>{const f=await wait(()=>host.querySelector('[data-manual-warmup-form]'),'warmup form ready');f.elements.warmupLoad.value='20';f.elements.warmupReps.value='5';f.elements.warmupRest.value='60';f.requestSubmit();await wait(()=>host.querySelector('[data-row-kind="warmup"]'),'warmup issued');await idle();};
        await addWarm();const warmAdded=await store.read();
        check(warmAdded.activeWorkout.rows.length===4&&same(warmAdded.activeWorkout.rows.filter(r=>r.kind==='working'),warmBase.activeWorkout.rows)&&warmAdded.activeWorkout.rows[0].target.load===20,'warmup exact dose and original working rows');
        await click('[data-remove-added-warmup]');await wait(()=>!host.querySelector('[data-row-kind="warmup"]'),'unperformed warmup removed');await idle();
        check(same((await store.read()).activeWorkout.rows,warmBase.activeWorkout.rows),'warmup removal preserves original targets');
        await addWarm();const warmIssued=await store.read();
        await capture('freestyle-manual-warmup');
        unmount();store.close();await open();mount();await wait(()=>host.querySelector('[data-freestyle-active]'),'warmup cold replay');await idle();
        check(same(warmIssued,await store.read()),'exact warmup cold replay');
        await logOne();for(let i=0;i<3;i++)await logOne();
        const warmDone=await finish(),warmProof=warmDone.finishedWorkouts.at(-1),warmReceipt=warmDone.warmupReceipts.find(r=>r.workoutId===warmProof.workoutId);
        check(warmReceipt?.actual.load===20&&warmReceipt.actual.reps===6&&warmReceipt.target.reps===5&&warmDone.coachingReceipts.some(r=>r.workoutId===warmProof.workoutId&&r.sets.length===3)&&same(warmDone.finishedWorkouts.slice(0,-1),reconfirmRestored.finishedWorkouts),'separate actual warmup receipt and three working sets');
        const {reviewFreestyleRoutine}=await import('./scheduled-workout.mjs');
        const warmRoutine=reviewFreestyleRoutine(warmProof,'Warmup source');
        check(warmRoutine.status==='freestyle_routine_review'&&warmRoutine.choices[0].targets.length===3&&warmRoutine.choices[0].targets.every(t=>t.load===30),'warmup excluded from saved working routine');
        // New ordinary unequal sequential pair, using exact original
        // logger controls and the existing runtime group/order authority.
        await navigateTrainingPage(document,'Home');await idle();
        if(!host.querySelector('[data-freestyle-panel]')){await click('[data-freestyle-open]');await idle();}
        const appendPairDraft=async(name,sets,load,reps,rest)=>{
            const picker=await wait(()=>host.querySelector('[data-freestyle-exercise]'),'pair draft picker');
            const v=[...picker.options].find(o=>o.value!==''&&o.textContent.includes(name)&&!o.textContent.includes('Confirm loads'))?.value;
            check(v!==undefined,'pair exact stock choice '+name);field(picker,v);
            const form=await wait(()=>host.querySelector('[data-freestyle-exercise-form]'),'pair authored form');
            form.elements.sets.value=String(sets);form.elements.load.value=String(load);form.elements.reps.value=String(reps);form.elements.rir.value='2';form.elements.rest.value=String(rest);form.requestSubmit();await idle();
        };
        await appendPairDraft('Dumbbell Curl',3,25,8,90);await appendPairDraft('Cable Curl',2,30,10,120);
        await click('[data-freestyle-review-start]');await wait(()=>host.querySelector('[data-freestyle-start-review]'),'pair draft review');await idle();
        await click('[data-freestyle-confirm-start]');await wait(()=>host.querySelector('[data-freestyle-active]'),'pair actual logger');await idle();
        const pairBase=await store.read(),pairFirst=pairBase.activeWorkout.rows[0].identity.slotId,pairSecond=pairBase.activeWorkout.rows.at(-1).identity.slotId;
        check(pairBase.activeWorkout.rows.length===5&&pairFirst!==pairSecond,'unequal pair base');
        const sequenceEditor=await wait(()=>host.querySelector('[data-live-sequence-editor]'),'mounted Freestyle pair editor');sequenceEditor.open=true;
        const pairAdd=()=>sequenceEditor.querySelector('[data-live-sequence-slot="'+pairFirst+'"] [data-live-sequence-add]');
        check([...sequenceEditor.querySelectorAll('[data-live-superset-add]')].every(b=>b.disabled),'unequal interfering pair cannot alternate');
        pairAdd().click();await wait(()=>sequenceEditor.querySelector('[data-live-sequence-review]'),'actual pair review');await idle();
        check(same(pairBase,await store.read()),'pair review immutable');
        const pairPanel=sequenceEditor.querySelector('[data-live-sequence-review]');pairPanel.scrollIntoView({block:'center',behavior:'instant'});
        await wait(()=>{const a=pairPanel.querySelector('[data-live-sequence-confirm]'),r=a?.getBoundingClientRect();return r&&r.top>=0&&r.bottom<=window.innerHeight&&a.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));},'unobscured pair confirmation');
        await capture('freestyle-sequential-pair-review');
        const seqButton=async title=>(await wait(()=>[...sequenceEditor.querySelectorAll('button')].find(b=>b.textContent===title&&!b.disabled),'pair button '+title)).click();
        await seqButton('Cancel sequential pair change');await wait(()=>!sequenceEditor.querySelector('[data-live-sequence-review]'),'pair cancellation');
        check(same(pairBase,await store.read()),'pair cancellation immutable');
        pairAdd().click();await wait(()=>sequenceEditor.querySelector('[data-live-sequence-review]'),'pair renewed review');await seqButton('Apply sequential pair change');await idle();
        const pairIssued=await store.read(),pairGroup=pairIssued.activeWorkout.executionGroups[0];
        check(pairGroup?.kind==='ordered_sequence'&&pairGroup.schedule===null&&same(pairGroup.optionIds,[pairFirst,pairSecond])&&same(pairGroup.rowIds,pairBase.activeWorkout.rows.map(r=>r.id))&&same(pairIssued.activeWorkout.rows,pairBase.activeWorkout.rows),'exact unequal serial rows and normal rest');
        const {groupAllowsResolve}=await import('./pair-runtime.mjs');
        check(!groupAllowsResolve(pairIssued.activeWorkout,pairIssued.activeWorkout.rows.at(-1)),'B blocked before A');
        unmount();store.close();await open();mount();await wait(()=>host.querySelector('[data-freestyle-active]'),'pair cold replay');await idle();
        check(same(pairIssued,await store.read()),'exact cold pair replay');
        for(let i=0;i<3;i++)await logOne();
        const pairAComplete=await store.read();
        check(pairAComplete.activeWorkout.timer?.deadline-pairAComplete.activeWorkout.timer?.startedAt===90000&&pairAComplete.activeWorkout.timer?.nextRowId===pairBase.activeWorkout.rows[3].id,'normal 90s rest before B');
        for(let i=0;i<2;i++)await logOne();
        const pairDone=await finish(),pairProof=pairDone.finishedWorkouts.at(-1);
        const pairReceipts=pairDone.coachingReceipts.filter(r=>r.workoutId===pairProof.workoutId);
        check(pairReceipts.length===2&&pairReceipts[0].sets.length===3&&pairReceipts[1].sets.length===2&&same(pairDone.finishedWorkouts.slice(0,-1),warmDone.finishedWorkouts)&&same(pairDone.plans,warmDone.plans)&&same(pairDone.gymRegistry,warmDone.gymRegistry),'exact pair receipts and immutable predecessors');
        const pairedSource=reviewFreestyleRoutine(pairProof,'Paired source');
        check(pairedSource.status==='freestyle_routine_review'&&same(pairedSource.executionGroups[0].optionIds,[pairFirst,pairSecond]),'paired routine retains exact group, never flattened');
        await navigateTrainingPage(document,'Home');await idle();
        if(!host.querySelector('[data-freestyle-panel]')){await click('[data-freestyle-open]');await idle();}
        const pairSave=await wait(()=>host.querySelector('[data-freestyle-save-form]'),'paired routine save');
        field(pairSave.querySelector('[data-freestyle-source]'),pairProof.workoutId);field(pairSave.elements.routineName,'Unequal curl pair');
        await click('[data-freestyle-save]');await wait(()=>host.querySelector('[data-freestyle-routine-review="save"] [data-freestyle-saved-pairs]'),'exact pair save review');await idle();
        check(host.querySelector('[data-freestyle-saved-pairs]').textContent.includes('Dumbbell Curl (3 sets) → Cable Curl (2 sets)')&&same(pairDone,await store.read()),'pair save disclosure and immutable history');
        await click('[data-freestyle-confirm-routine]');await idle();
        const pairSaved=await store.read(),savedPair=(await controller.readFreestyleDashboard()).routines.find(r=>r.name==='Unequal curl pair');
        check(savedPair&&same(savedPair.executionGroups,pairedSource.executionGroups)&&same(savedPair.choices,pairedSource.choices),'durable exact saved pair');
        const pairRequest={routineId:savedPair.routineId,workoutId:'saved-pair-probe',issuedAt:clock().wallMs,expectedWorkspaceRevision:pairSaved.revision};
        const firstPairedProgress=reviewSavedFreestyleIssuance(pairSaved,{...pairRequest,progression:true});
        check(firstPairedProgress.status==='freestyle_issuance_review'&&same(firstPairedProgress.progression.decisions.map(d=>d.next.reps),[9,11]),'exact paired source supports opt-in progression');
        const pairProbe=reviewSavedFreestyleIssuance(pairSaved,pairRequest);
        check(pairProbe.status==='freestyle_issuance_review'&&same(pairProbe.state.issuance.executionGroups,savedPair.executionGroups),'exact saved paired issuance');
        const forgedPair=structuredClone(pairProbe.state.issuance);forgedPair.executionGroups[0].optionIds.reverse();
        check(issueCustomProbe(forgedPair).status!=='session_ready','tampered pair order refused');
        const alteredPairRequest=structuredClone(pairProbe.request);alteredPairRequest.choices[0].targets[0].reps++;
        check(reviewFreestyleIssuance(pairSaved,alteredPairRequest).status!=='freestyle_issuance_review','tampered paired dose refused');
        await click('[data-freestyle-reuse="'+savedPair.routineId+'"]');await wait(()=>host.querySelector('[data-freestyle-start-review] [data-freestyle-saved-pairs]'),'mounted saved pair review');await idle();
        check(same(pairSaved,await store.read())&&!host.querySelector('[data-freestyle-progression-review]'),'ordinary saved pair read-only approval');
        await capture('freestyle-saved-pair-review');
        await click('[data-freestyle-confirm-start]');await wait(()=>host.querySelector('[data-freestyle-active]'),'saved pair actual logger');await idle();
        const pairReused=await store.read();check(same(pairReused.activeWorkout.issuance.executionGroups,savedPair.executionGroups)&&same(pairReused.activeWorkout.executionGroups[0].rowIds,pairReused.activeWorkout.rows.map(r=>r.id))&&verifyFreestyleProgressionProvenance(pairReused,pairReused.activeWorkout),'durable pair provenance and exact order');
        const removeEditor=await wait(()=>host.querySelector('[data-live-sequence-editor]'),'saved pair removal editor');removeEditor.open=true;
        await click('[data-live-sequence-slot="'+pairFirst+'"] [data-live-sequence-remove]');await wait(()=>removeEditor.querySelector('[data-live-sequence-review]'),'saved pair unpair review');await idle();
        check(same(pairReused,await store.read()),'unpair review immutable');
        await click('[data-live-sequence-confirm]');await idle();
        const pairUnpaired=await store.read();check(pairUnpaired.activeWorkout.executionGroups.length===0&&same(pairUnpaired.activeWorkout.rows,pairReused.activeWorkout.rows)&&same(pairUnpaired.freestyleRoutineEvents,pairSaved.freestyleRoutineEvents),'unpair workout only, saved routine preserved');
        await click('[data-live-sequence-slot="'+pairFirst+'"] [data-live-sequence-add]');await wait(()=>removeEditor.querySelector('[data-live-sequence-review]'),'pair reapply review');await click('[data-live-sequence-confirm]');await idle();
        const pairReapplied=await store.read();check(pairReapplied.activeWorkout.executionGroups.length===1&&same(pairReapplied.activeWorkout.rows,pairReused.activeWorkout.rows),'exact re-pairing');
        unmount();store.close();await open();mount();await wait(()=>host.querySelector('[data-freestyle-active]'),'saved pair cold replay');await idle();check(same(pairReapplied,await store.read()),'saved pair cold replay exact');
        for(let i=0;i<5;i++)await logOne();const pairedCompleted=await finish(),pairedCompletedProof=pairedCompleted.finishedWorkouts.at(-1);
        check(verifyFreestyleProgressionProvenance(pairedCompleted,pairedCompletedProof)&&same(pairedCompleted.freestyleRoutineEvents,pairSaved.freestyleRoutineEvents)&&same(pairedCompleted.finishedWorkouts.slice(0,-1),pairSaved.finishedWorkouts)&&same(pairedCompleted.plans,pairSaved.plans)&&same(pairedCompleted.gymRegistry,pairSaved.gymRegistry),'saved pair actual completed with immutable data');
        const forgedPairLineage=structuredClone(pairedCompletedProof);forgedPairLineage.issuance.freestyle.pairedRoutine.saveOperationId='wrong-saved-pair';
        check(!verifyFreestyleProgressionProvenance(pairedCompleted,forgedPairLineage),'paired lineage tamper refused');
        const pairBackup=await session.exportBackup({workspaceRevision:pairedCompleted.revision,password});
        check(pairBackup.status==='encrypted_backup_ready','paired routine encrypted backup');
        await navigateTrainingPage(document,'Home');await idle();
        if(!host.querySelector('[data-freestyle-panel]')){await click('[data-freestyle-open]');await idle();}
        await click('[data-freestyle-remove="'+savedPair.routineId+'"]');await wait(()=>host.querySelector('[data-freestyle-routine-review="remove"]'),'paired routine actual removal review');await idle();
        await click('[data-freestyle-confirm-routine]');await idle();
        const pairRemoved=await store.read();
        check(!(await controller.readFreestyleDashboard()).routines.some(r=>r.routineId===savedPair.routineId)&&verifyFreestyleProgressionProvenance(pairRemoved,pairedCompletedProof)&&same(pairRemoved.finishedWorkouts,pairedCompleted.finishedWorkouts),'removed paired routine preserves completed provenance');
        check(reviewSavedFreestyleIssuance(pairRemoved,{...pairRequest,expectedWorkspaceRevision:pairRemoved.revision,issuedAt:clock().wallMs}).status!=='freestyle_issuance_review','removed paired routine reuse refused');
        const pairSafety=await session.exportBackup({workspaceRevision:pairRemoved.revision,password});
        check(pairSafety.status==='encrypted_backup_ready','removed pair safety backup');
        const pairRestoreRequest={workspaceRevision:pairRemoved.revision,backup:pairBackup.backup,password},pairRestoreReview=await session.reviewRestore(pairRestoreRequest);
        check(pairRestoreReview.status==='workspace_restore_review','actual paired restore review');
        check((await session.acceptRestore({...pairRestoreRequest,safetyBackup:pairSafety.backup,safetyPassword:password,fingerprint:pairRestoreReview.approvalFingerprint,accepted:true,safetySaved:true})).status==='workspace_restored','actual encrypted pair restore');
        unmount();store.close();await open();mount();await idle();
        const pairRestored=await store.read();
        check(same(pairRestored.finishedWorkouts,pairedCompleted.finishedWorkouts)&&same(pairRestored.coachingReceipts,pairedCompleted.coachingReceipts)&&same(pairRestored.warmupReceipts,pairedCompleted.warmupReceipts)&&same(pairRestored.freestyleRoutineEvents,pairedCompleted.freestyleRoutineEvents)&&same(pairRestored.gymRegistry,pairedCompleted.gymRegistry)&&same(pairRestored.plans,pairedCompleted.plans)&&verifyFreestyleProgressionProvenance(pairRestored,pairedCompletedProof),'restored exact paired receipts, warmups, routine lineage, history, gym and plan');
        const restoredPairProbe=reviewSavedFreestyleIssuance(pairRestored,{...pairRequest,workoutId:'restored-pair-probe',expectedWorkspaceRevision:pairRestored.revision,issuedAt:clock().wallMs});
        check(restoredPairProbe.status==='freestyle_issuance_review'&&same(restoredPairProbe.state.issuance.executionGroups,savedPair.executionGroups)&&same(restoredPairProbe.state.issuance.exercises,pairReused.activeWorkout.issuance.exercises),'restored exact pair reissuance');
        await navigateTrainingPage(document,'Home');await idle();
        if(!host.querySelector('[data-freestyle-panel]')){await click('[data-freestyle-open]');await idle();}
        await click('[data-freestyle-reuse="'+savedPair.routineId+'"]');await wait(()=>host.querySelector('[data-freestyle-start-review] [data-freestyle-saved-pairs]'),'restored mounted pair review');await idle();
        check(host.querySelector('[data-freestyle-start-review] [data-freestyle-saved-pairs]').textContent.includes('Dumbbell Curl (3 sets) → Cable Curl (2 sets)')&&same(pairRestored,await store.read()),'restored mounted exact pair review immutable');
        await capture('freestyle-restored-saved-pair-review');
        (await wait(()=>[...host.querySelectorAll('button')].find(b=>b.textContent==='Cancel Freestyle review'&&!b.disabled),'restored pair cancel')).click();await wait(()=>!host.querySelector('[data-freestyle-start-review]'),'restored pair canceled');await idle();
        check(same(pairRestored,await store.read()),'restored pair cancellation immutable');
        const pairProgressBase=await store.read(),pairProgressRequest={...pairRequest,workoutId:'paired-progress-probe',expectedWorkspaceRevision:pairProgressBase.revision,issuedAt:clock().wallMs,progression:true};
        const pairProgress=reviewSavedFreestyleIssuance(pairProgressBase,pairProgressRequest);
        check(pairProgress.status==='freestyle_issuance_review'&&same(pairProgress.progression.decisions.map(d=>d.next.reps),[9,11])&&pairProgress.progression.decisions.every(d=>d.sourceWorkoutId===pairedCompletedProof.workoutId&&d.action==='reps'),'both members use same latest exact completed pair');
        const badPairSource=structuredClone(pairProgressBase);badPairSource.coachingReceipts=badPairSource.coachingReceipts.filter(r=>!(r.workoutId===pairedCompletedProof.workoutId&&r.identity.slotId===pairSecond));
        check(reviewSavedFreestyleIssuance(badPairSource,pairProgressRequest).status!=='freestyle_issuance_review','missing paired receipt refused');
        const badPairDecision=structuredClone(pairProgress.request);badPairDecision.choices[1].targets[0].reps++;
        check(reviewFreestyleIssuance(pairProgressBase,badPairDecision).status!=='freestyle_issuance_review','tampered progressed dose refused');
        await click('[data-freestyle-progress-routine="'+savedPair.routineId+'"]');await wait(()=>host.querySelector('[data-freestyle-paired-progression]'),'mounted paired progression');await idle();
        check(same(pairProgressBase,await store.read())&&host.querySelector('[data-freestyle-saved-pairs]')?.textContent.includes('3 sets'),'pair progression review immutable');
        await capture('freestyle-paired-progression-review');
        host.querySelector('[data-freestyle-confirm-start]').scrollIntoView({block:'center',behavior:'instant'});await idle();await capture('freestyle-paired-progression-approval');
        (await wait(()=>[...host.querySelectorAll('button')].find(b=>b.textContent==='Cancel Freestyle review'&&!b.disabled),'cancel paired progression')).click();await wait(()=>!host.querySelector('[data-freestyle-start-review]'),'pair progression canceled');await idle();
        check(same(pairProgressBase,await store.read()),'paired progression cancellation immutable');
        await click('[data-freestyle-progress-routine="'+savedPair.routineId+'"]');await wait(()=>host.querySelector('[data-freestyle-paired-progression]'),'renewed paired progression');await idle();
        await click('[data-freestyle-confirm-start]');await wait(()=>host.querySelector('[data-freestyle-active]'),'actual paired progression logger');await idle();
        const pairProgressIssued=await store.read();
        check(same(pairProgressIssued.activeWorkout.issuance.executionGroups,savedPair.executionGroups)&&same(pairProgressIssued.activeWorkout.rows.map(r=>[r.target.load,r.target.reps,r.target.restSeconds]),[[25,9,90],[25,9,90],[25,9,90],[30,11,120],[30,11,120]])&&verifyFreestyleProgressionProvenance(pairProgressIssued,pairProgressIssued.activeWorkout),'exact progressed 3+2 issuance and rest');
        const {reviewLiveSequence}=await import('./session-runtime.mjs');check(reviewLiveSequence(pairProgressIssued.activeWorkout,{slotId:pairFirst,action:'remove'}).status!=='live_sequence_review','progressed group topology protected');
        unmount();store.close();await open();mount();await wait(()=>host.querySelector('[data-freestyle-active]'),'progressed pair cold replay');await idle();check(same(pairProgressIssued,await store.read()),'exact progressed pair cold replay');
        for(let i=0;i<5;i++)await logOne();const pairProgressDone=await finish(),pairProgressProof=pairProgressDone.finishedWorkouts.at(-1);
        check(verifyFreestyleProgressionProvenance(pairProgressDone,pairProgressProof)&&pairProgressDone.coachingReceipts.filter(r=>r.workoutId===pairProgressProof.workoutId).length===2&&pairProgressDone.coachingReceipts.filter(r=>r.workoutId===pairProgressProof.workoutId).every(r=>r.freestyleProgression&&r.sets.every(t=>t.reps===(r.identity.slotId===pairFirst?10:12)))&&same(pairProgressDone.finishedWorkouts.slice(0,-1),pairProgressBase.finishedWorkouts)&&same(pairProgressDone.freestyleRoutineEvents,pairProgressBase.freestyleRoutineEvents)&&same(pairProgressDone.plans,pairProgressBase.plans)&&same(pairProgressDone.gymRegistry,pairProgressBase.gymRegistry),'actual paired progression receipts and immutable predecessors');
        const pairNext=reviewSavedFreestyleIssuance(pairProgressDone,{...pairProgressRequest,workoutId:'paired-next-probe',expectedWorkspaceRevision:pairProgressDone.revision,issuedAt:clock().wallMs});
        check(pairNext.status==='freestyle_issuance_review'&&same(pairNext.progression.decisions.map(d=>d.next.reps),[10,12]),'next exact pair progression');
        // A real unpaired reuse of the same saved slots must supersede
        // the earlier matched source without being treated as a pair.
        await navigateTrainingPage(document,'Home');await idle();
        if(!host.querySelector('[data-freestyle-panel]')){await click('[data-freestyle-open]');await idle();}
        await click('[data-freestyle-reuse="'+savedPair.routineId+'"]');await wait(()=>host.querySelector('[data-freestyle-start-review]'),'unpaired source ordinary review');await idle();
        await click('[data-freestyle-confirm-start]');await wait(()=>host.querySelector('[data-freestyle-active]'),'unpaired source actual logger');await idle();
        const unpairedEditor=await wait(()=>host.querySelector('[data-live-sequence-editor]'),'unpaired source editor');unpairedEditor.open=true;
        await click('[data-live-sequence-slot="'+pairFirst+'"] [data-live-sequence-remove]');await wait(()=>unpairedEditor.querySelector('[data-live-sequence-review]'),'unpair source review');
        await click('[data-live-sequence-confirm]');await idle();check((await store.read()).activeWorkout.executionGroups.length===0,'actual unpaired source issued');
        for(let i=0;i<5;i++)await logOne();const unpairedDone=await finish();
        check(reviewSavedFreestyleIssuance(unpairedDone,{...pairProgressRequest,workoutId:'unpaired-source-probe',expectedWorkspaceRevision:unpairedDone.revision,issuedAt:clock().wallMs}).status!=='freestyle_issuance_review','latest actual unpaired source refuses paired progression');
        // Update only the synthetic fixture gym. The physical variant stays
        // identical but its registered loads are now explicitly incomplete.
        const pairStockRegistry=await controller.readGyms(),pairStockGyms=structuredClone(pairStockRegistry.registry.gyms),pairStockGym=pairStockGyms.find(g=>g.id==='free-gym');
        const cableChoice=savedPair.choices[1],cableVariant=pairStockGym.movements.find(m=>m.exerciseId===cableChoice.exerciseId).variants.find(v=>v.id===cableChoice.equipmentInstanceId);
        const cableStock=pairStockGym.stocks.find(st=>st.id===cableVariant.stockId);
        cableStock.inventory={kind:'deferred',unit:'lb',scope:'paired-cable-stock',convention:'cable_stack',minimum:20,maximum:40,increment:5};
        const pairStockUpdate={operationId:'paired-stock-deferred',expectedWorkspaceRevision:unpairedDone.revision,expectedRegistryRevision:pairStockRegistry.registry.revision,gyms:pairStockGyms,defaultGymId:pairStockRegistry.registry.defaultGymId};
        const pairStockReview=await controller.reviewGyms(pairStockUpdate);check(pairStockReview.status==='gym_registry_review','paired stock registry review');
        check((await controller.saveGyms({request:pairStockUpdate,review:pairStockReview,approval:{accepted:true,fingerprint:pairStockReview.approvalFingerprint}})).status==='gym_registry_update_ready','paired stock registry committed');
        unmount();store.close();await open();mount();await idle();
        await navigateTrainingPage(document,'Home');await idle();
        if(!host.querySelector('[data-freestyle-panel]')){await click('[data-freestyle-open]');await idle();}
        const pairDeferredBase=await store.read(),pairDeferredRequest={...pairRequest,workoutId:'paired-deferred-probe',expectedWorkspaceRevision:pairDeferredBase.revision,issuedAt:clock().wallMs};
        const pairConfirmation={slotId:pairSecond,manualInventory:{kind:'exact',unit:'lb',loads:[20,30,40]}};
        check(reviewSavedFreestyleIssuance(pairDeferredBase,pairDeferredRequest).status!=='freestyle_issuance_review','paired silent reuse refused with deferred stock');
        for(const stockConfirmations of [[],[{...pairConfirmation,slotId:pairFirst}],[{...pairConfirmation,manualInventory:{...pairConfirmation.manualInventory,loads:[20,40]}}],[{...pairConfirmation,manualInventory:{...pairConfirmation.manualInventory,loads:[30,45]}}]]){
            check(reviewSavedFreestyleIssuance(pairDeferredBase,{...pairDeferredRequest,stockConfirmations}).status!=='freestyle_issuance_review','paired wrong scope, missing weight or bounds refusal');
        }
        check(reviewSavedFreestyleIssuance(pairDeferredBase,{...pairDeferredRequest,stockConfirmations:[pairConfirmation],progression:true}).status!=='freestyle_issuance_review','paired local stock progression refused');
        const pairDeferredProbe=reviewSavedFreestyleIssuance(pairDeferredBase,{...pairDeferredRequest,stockConfirmations:[pairConfirmation]});
        check(pairDeferredProbe.status==='freestyle_issuance_review'&&same(pairDeferredProbe.state.issuance.executionGroups,savedPair.executionGroups)&&pairDeferredProbe.state.issuance.freestyle.reconfirmedRoutine.routineId===savedPair.routineId&&pairDeferredProbe.state.issuance.freestyle.pairedRoutine.routineId===savedPair.routineId,'exact combined pair and fresh confirmation');
        const forgedDeferredPair=structuredClone(pairDeferredProbe.state.issuance);delete forgedDeferredPair.freestyle.pairedRoutine;delete forgedDeferredPair.executionGroups;
        const forgedDeferredState=issueCustomProbe(forgedDeferredPair);
        check(forgedDeferredState.status!=='session_ready'||!verifyFreestyleProgressionProvenance({...pairDeferredBase,revision:pairDeferredBase.revision+1},forgedDeferredState.state),'flattened reconfirmed pair refused by provenance');
        const pairDeferredForm=await wait(()=>host.querySelector('[data-freestyle-routine-stock="'+savedPair.routineId+'"]'),'mounted paired stock form');
        check(pairDeferredForm.querySelectorAll('[data-routine-stock-slot]').length===1&&pairDeferredForm.querySelector('[data-routine-stock-slot]').dataset.routineStockSlot===pairSecond&&!host.querySelector('[data-freestyle-progress-routine="'+savedPair.routineId+'"]'),'only exact deferred member requires fresh confirmation');
        pairDeferredForm.elements['stock-0'].value='20, 30, 40';pairDeferredForm.elements['confirm-0'].checked=true;pairDeferredForm.requestSubmit();
        await wait(()=>host.querySelector('[data-freestyle-reconfirmed-routine]'),'paired deferred review');await idle();
        check(host.querySelector('[data-freestyle-start-review] [data-freestyle-saved-pairs]')&&host.querySelector('[data-freestyle-start-review]').textContent.includes('This workout only: 20, 30, 40 lb')&&same(pairDeferredBase,await store.read()),'exact combined mounted review and immutable workspace');
        await capture('freestyle-deferred-pair-review');
        (await wait(()=>[...host.querySelectorAll('button')].find(b=>b.textContent==='Cancel Freestyle review'&&!b.disabled),'cancel paired confirmation')).click();await wait(()=>!host.querySelector('[data-freestyle-start-review]'),'paired stock canceled');await idle();
        check(same(pairDeferredBase,await store.read()),'paired stock cancellation immutable');
        const pairDeferredRenew=await wait(()=>host.querySelector('[data-freestyle-routine-stock="'+savedPair.routineId+'"]'),'renewed stock form');
        pairDeferredRenew.elements['stock-0'].value='20, 30, 40';pairDeferredRenew.elements['confirm-0'].checked=true;pairDeferredRenew.requestSubmit();
        await wait(()=>host.querySelector('[data-freestyle-reconfirmed-routine]'),'renewed pair stock review');await idle();await click('[data-freestyle-confirm-start]');await wait(()=>host.querySelector('[data-freestyle-active]'),'paired deferred logger');await idle();
        const pairDeferredIssued=await store.read(),pairDeferredState=pairDeferredIssued.activeWorkout;
        check(same(pairDeferredState.issuance.executionGroups,savedPair.executionGroups)&&same(pairDeferredState.rows.map(r=>[r.target.load,r.target.reps,r.target.restSeconds]),[[25,8,90],[25,8,90],[25,8,90],[30,10,120],[30,10,120]])&&same(pairDeferredState.issuance.freestyle.inventory[1].inventory,pairConfirmation.manualInventory)&&!pairDeferredState.issuance.freestyle.inventory[0].manualStock&&verifyFreestyleProgressionProvenance(pairDeferredIssued,pairDeferredState),'exact authored 3+2 and mixed registered/local stock');
        unmount();store.close();await open();mount();await wait(()=>host.querySelector('[data-freestyle-active]'),'paired deferred cold replay');await idle();
        check(same(pairDeferredIssued,await store.read()),'exact paired deferred cold replay');
        for(let i=0;i<5;i++)await logOne();const pairDeferredDone=await finish(),pairDeferredProof=pairDeferredDone.finishedWorkouts.at(-1);
        check(verifyFreestyleProgressionProvenance(pairDeferredDone,pairDeferredProof)&&pairDeferredDone.coachingReceipts.filter(r=>r.workoutId===pairDeferredProof.workoutId).length===2&&same(pairDeferredDone.finishedWorkouts.slice(0,-1),pairDeferredBase.finishedWorkouts)&&same(pairDeferredDone.gymRegistry,pairDeferredBase.gymRegistry)&&same(pairDeferredDone.freestyleRoutineEvents,pairDeferredBase.freestyleRoutineEvents)&&same(pairDeferredDone.plans,pairDeferredBase.plans),'actual deferred paired receipts and immutable workspace');
        const localPairRoutine=reviewFreestyleRoutine(pairDeferredProof,'Local paired routine');
        check(localPairRoutine.status==='freestyle_routine_review'&&same(localPairRoutine.executionGroups,savedPair.executionGroups)&&localPairRoutine.choices.every(q=>!Object.hasOwn(q,'manualInventory')),'local paired source retains topology but not confirmation');
        await navigateTrainingPage(document,'Home');await idle();
        if(!host.querySelector('[data-freestyle-panel]')){await click('[data-freestyle-open]');await idle();}
        const localPairSave=await wait(()=>host.querySelector('[data-freestyle-save-form]'),'local paired routine save');field(localPairSave.querySelector('[data-freestyle-source]'),pairDeferredProof.workoutId);field(localPairSave.elements.routineName,'Local paired routine');
        await click('[data-freestyle-save]');await wait(()=>host.querySelector('[data-freestyle-routine-review="save"] [data-freestyle-saved-pairs]'),'local paired save review');await idle();await click('[data-freestyle-confirm-routine]');await idle();
        const localPairSaved=await store.read(),localSavedPair=(await controller.readFreestyleDashboard()).routines.find(r=>r.name==='Local paired routine');
        check(localSavedPair&&same(localSavedPair.executionGroups,savedPair.executionGroups)&&localSavedPair.choices.every(q=>!Object.hasOwn(q,'manualInventory')),'saved local-stock pair exact topology, no permanent confirmation');
        check(reviewSavedFreestyleIssuance(localPairSaved,{...pairDeferredRequest,routineId:localSavedPair.routineId,workoutId:'local-pair-reuse',expectedWorkspaceRevision:localPairSaved.revision,issuedAt:clock().wallMs,stockConfirmations:[pairConfirmation]}).status==='freestyle_issuance_review','fresh confirmation available for newly saved local pair');
        // Register a distinct canonical isolation station in the synthetic
        // fixture. No real gym or personal data is touched.
        const superReg=await controller.readGyms(),superGyms=structuredClone(superReg.registry.gyms),superGym=superGyms.find(g=>g.id==='free-gym');
        superGym.stocks.push({id:'super-triceps-stock',label:'Triceps station stock',inventory:{kind:'exact',unit:'lb',loads:[20,25,30]}});
        superGym.movements.push({exerciseId:'cable_triceps',defaultId:'super-triceps',variants:[{id:'super-triceps',label:'Triceps station',stockId:'super-triceps-stock',active:true,attachments:['rope'],defaultAttachmentId:'rope'}]});
        const superGymRequest={operationId:'freestyle-super-gym',expectedWorkspaceRevision:localPairSaved.revision,expectedRegistryRevision:superReg.registry.revision,gyms:superGyms,defaultGymId:superReg.registry.defaultGymId};
        const superGymReview=await controller.reviewGyms(superGymRequest);check(superGymReview.status==='gym_registry_review','superset fixture gym review');
        check((await controller.saveGyms({request:superGymRequest,review:superGymReview,approval:{accepted:true,fingerprint:superGymReview.approvalFingerprint}})).status==='gym_registry_update_ready','superset fixture registered');
        unmount();store.close();await open();mount();await idle();await navigateTrainingPage(document,'Home');await idle();
        if(!host.querySelector('[data-freestyle-panel]')){await click('[data-freestyle-open]');await idle();}
        await appendPairDraft('Dumbbell Curl',3,25,8,180);await appendPairDraft('Cable Triceps Extension',3,25,10,180);
        await click('[data-freestyle-review-start]');await wait(()=>host.querySelector('[data-freestyle-start-review]'),'superset authored review');await idle();
        await click('[data-freestyle-confirm-start]');await wait(()=>host.querySelector('[data-freestyle-active]'),'actual superset base');await idle();
        const superBase=await store.read(),superA=superBase.activeWorkout.rows[0].identity.slotId,superB=superBase.activeWorkout.rows.at(-1).identity.slotId;
        const superChoice={action:'add_superset',slotId:superA},superProbe=reviewLiveSequence(superBase.activeWorkout,superChoice);
        check(superProbe.status==='live_sequence_review'&&superProbe.schedule.rounds===3&&superProbe.schedule.recoverySecondsA>=180&&superProbe.schedule.recoverySecondsB>=180,'exact equal noninterfering reviewed schedule');
        const unequalSuperIssuance=structuredClone(superBase.activeWorkout.issuance);unequalSuperIssuance.exercises[1].targets.pop();
        const unequalSuper=issueCustomProbe(unequalSuperIssuance);
        check(unequalSuper.status==='session_ready'&&reviewLiveSequence(unequalSuper.state,superChoice).status!=='live_sequence_review','otherwise compatible 3+2 superset independently refused');
        const incompatible=structuredClone(superBase.activeWorkout);incompatible.issuance.exercises[1].identity.exerciseId='db_curl';
        check(reviewLiveSequence(incompatible,superChoice).status!=='live_sequence_review','interfering muscles refused');
        const {reduceWorkout}=await import('./session-runtime.mjs');
        check(reduceWorkout(superBase.activeWorkout,{type:'edit_live_sequence',sequenceChange:superChoice,approved:false,id:'super-unapproved',workoutId:superBase.activeWorkout.workoutId,expectedRevision:superBase.activeWorkout.revision,at:superBase.activeWorkout.lastEventAt}).status!=='session_ready','no approval refused');
        const superEditor=await wait(()=>host.querySelector('[data-live-sequence-editor]'),'superset actual editor');superEditor.open=true;
        const superButton='[data-live-sequence-slot="'+superA+'"] [data-live-superset-add]';
        await click(superButton);await wait(()=>superEditor.querySelector('[data-live-sequence-review]'),'mounted alternating review');await idle();
        check(superEditor.querySelector('[data-live-sequence-review]').textContent.includes('Alternating superset')&&same(superBase,await store.read()),'explicit read-only alternating review');
        const superReviewPanel=superEditor.querySelector('[data-live-sequence-review]');superReviewPanel.scrollIntoView({block:'center',behavior:'instant'});await idle();
        check(superReviewPanel.querySelector('[data-live-sequence-confirm]').textContent==='Apply alternating superset'&&superReviewPanel.querySelector('[data-superset-rounds]').textContent==='3 rounds · 3 sets per exercise','correct explicit alternating approval and round count');
        await wait(()=>{const a=superReviewPanel.querySelector('[data-live-sequence-confirm]'),r=a?.getBoundingClientRect();return r&&r.top>=0&&r.bottom<=window.innerHeight&&a.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));},'superset approval visible');
        await capture('freestyle-superset-review');
        (await wait(()=>[...superEditor.querySelectorAll('button')].find(b=>b.textContent==='Cancel superset review'&&!b.disabled),'superset cancel')).click();await wait(()=>!superEditor.querySelector('[data-live-sequence-review]'),'superset canceled');await idle();
        check(same(superBase,await store.read()),'cancel no mutation');
        await click(superButton);await wait(()=>superEditor.querySelector('[data-live-sequence-review]'),'renewed alternating review');await click('[data-live-sequence-confirm]');await idle();
        const superIssued=await store.read(),superGroup=superIssued.activeWorkout.executionGroups[0],expectedSuperOrder=superBase.activeWorkout.rows.slice(0,3).flatMap((r,i)=>[r.id,superBase.activeWorkout.rows[i+3].id]);
        check(superGroup.kind==='superset'&&same(superGroup.rowIds,expectedSuperOrder)&&same(superGroup.schedule,superProbe.schedule)&&same(superIssued.activeWorkout.rows,superBase.activeWorkout.rows),'actual alternating row order, unchanged targets');
        unmount();store.close();await open();mount();await wait(()=>host.querySelector('[data-freestyle-active]'),'superset cold replay');await idle();check(same(superIssued,await store.read()),'exact superset cold replay');
        const superFirst=await logOne();check(superFirst.activeWorkout.timer.nextRowId===expectedSuperOrder[1]&&superFirst.activeWorkout.timer.deadline-superFirst.activeWorkout.timer.startedAt===20000,'actual transition 20s');
        const superSecond=await logOne();const firstActual=superSecond.activeWorkout.rows.find(r=>r.id===expectedSuperOrder[0]);
        check(superSecond.activeWorkout.timer.nextRowId===expectedSuperOrder[2]&&superSecond.activeWorkout.timer.deadline===firstActual.completedAt+180000,'actual same-member 180s recovery retained');
        await capture('freestyle-superset-logger');
        for(let i=2;i<6;i++)await logOne();const superDone=await finish(),superProof=superDone.finishedWorkouts.at(-1),superReceipts=superDone.coachingReceipts.filter(r=>r.workoutId===superProof.workoutId);
        check(same(superProof.events.filter(e=>e.type==='complete').map(e=>e.rowId),expectedSuperOrder)&&superReceipts.length===2&&superReceipts.every(r=>r.sets.length===3)&&same(superDone.finishedWorkouts.slice(0,-1),superBase.finishedWorkouts)&&same(superDone.plans,superBase.plans)&&same(superDone.gymRegistry,superBase.gymRegistry),'actual A1 B1 A2 B2 A3 B3 and immutable prior records');
        const superSource=reviewFreestyleRoutine(superProof,'Alternating arms');check(superSource.status==='freestyle_routine_review'&&superSource.executionGroups[0].kind==='superset'&&same(superSource.executionGroups[0].schedule,superGroup.schedule),'completed superset source retains exact schedule');
        await navigateTrainingPage(document,'Home');await idle();if(!host.querySelector('[data-freestyle-panel]')){await click('[data-freestyle-open]');await idle();}
        const superSave=await wait(()=>host.querySelector('[data-freestyle-save-form]'),'superset save');field(superSave.querySelector('[data-freestyle-source]'),superProof.workoutId);field(superSave.elements.routineName,'Alternating arms');
        await click('[data-freestyle-save]');await wait(()=>host.querySelector('[data-freestyle-routine-review="save"] [data-freestyle-saved-pairs]'),'superset save review');await idle();
        check(host.querySelector('[data-freestyle-saved-pairs]').textContent.includes('alternate sets')&&same(superDone,await store.read()),'explicit alternating save disclosure');
        await click('[data-freestyle-confirm-routine]');await idle();
        const superSaved=await store.read(),superRoutine=(await controller.readFreestyleDashboard()).routines.find(r=>r.name==='Alternating arms');
        check(superRoutine&&same(superRoutine.executionGroups,superSource.executionGroups)&&same(superRoutine.choices,superSource.choices),'durable saved superset');
        const superRequest={routineId:superRoutine.routineId,workoutId:'superset-routine-probe',expectedWorkspaceRevision:superSaved.revision,issuedAt:clock().wallMs};
        const initialSuperProgress=reviewSavedFreestyleIssuance(superSaved,{...superRequest,progression:true});
        check(initialSuperProgress.status==='freestyle_issuance_review'&&same(initialSuperProgress.progression.decisions.map(d=>d.next.reps),[9,11]),'exact eligible alternating source supports separate progression');
        const superReuse=reviewSavedFreestyleIssuance(superSaved,superRequest);
        check(superReuse.status==='freestyle_issuance_review'&&same(superReuse.state.issuance.executionGroups,superRoutine.executionGroups),'exact saved superset issuance');
        const forgedSuper=structuredClone(superReuse.state.issuance);forgedSuper.executionGroups[0].schedule.waitSeconds--;
        check(issueCustomProbe(forgedSuper).status!=='session_ready','tampered recovery schedule refused');
        await click('[data-freestyle-reuse="'+superRoutine.routineId+'"]');await wait(()=>host.querySelector('[data-freestyle-start-review] [data-freestyle-saved-pairs]'),'mounted saved superset review');await idle();
        check(host.querySelector('[data-freestyle-saved-pairs]').textContent.includes('alternate sets')&&same(superSaved,await store.read()),'saved alternating review immutable');
        await capture('freestyle-saved-superset-review');
        await click('[data-freestyle-confirm-start]');await wait(()=>host.querySelector('[data-freestyle-active]'),'saved superset logger');await idle();
        const superReissued=await store.read();check(same(superReissued.activeWorkout.issuance.executionGroups,superRoutine.executionGroups)&&verifyFreestyleProgressionProvenance(superReissued,superReissued.activeWorkout),'saved superset exact lineage');
        for(let i=0;i<6;i++)await logOne();const superRepeated=await finish(),superRepeatProof=superRepeated.finishedWorkouts.at(-1);
        check(verifyFreestyleProgressionProvenance(superRepeated,superRepeatProof)&&same(superRepeated.freestyleRoutineEvents,superSaved.freestyleRoutineEvents)&&same(superRepeated.finishedWorkouts.slice(0,-1),superSaved.finishedWorkouts),'saved superset actual completion and immutable routine');
        const superBackup=await session.exportBackup({workspaceRevision:superRepeated.revision,password});
        check(superBackup.status==='encrypted_backup_ready','actual superset encrypted backup');
        await navigateTrainingPage(document,'Home');await idle();if(!host.querySelector('[data-freestyle-panel]')){await click('[data-freestyle-open]');await idle();}
        await click('[data-freestyle-remove="'+superRoutine.routineId+'"]');await wait(()=>host.querySelector('[data-freestyle-routine-review="remove"]'),'superset removal review');await idle();
        await click('[data-freestyle-confirm-routine]');await idle();
        const superRemoved=await store.read();
        check(!(await controller.readFreestyleDashboard()).routines.some(r=>r.routineId===superRoutine.routineId)&&verifyFreestyleProgressionProvenance(superRemoved,superRepeatProof)&&same(superRemoved.finishedWorkouts,superRepeated.finishedWorkouts),'removed superset retains historical proof');
        check(reviewSavedFreestyleIssuance(superRemoved,{...superRequest,expectedWorkspaceRevision:superRemoved.revision,issuedAt:clock().wallMs}).status!=='freestyle_issuance_review','removed superset reuse refused');
        const superSafety=await session.exportBackup({workspaceRevision:superRemoved.revision,password});
        check(superSafety.status==='encrypted_backup_ready','superset safety backup');
        const superRestoreRequest={workspaceRevision:superRemoved.revision,backup:superBackup.backup,password},superRestoreReview=await session.reviewRestore(superRestoreRequest);
        check(superRestoreReview.status==='workspace_restore_review','actual encrypted superset restoration review');
        check((await session.acceptRestore({...superRestoreRequest,safetyBackup:superSafety.backup,safetyPassword:password,fingerprint:superRestoreReview.approvalFingerprint,accepted:true,safetySaved:true})).status==='workspace_restored','actual encrypted superset restore');
        unmount();store.close();await open();mount();await idle();
        const superRestored=await store.read();
        check(same(superRestored.finishedWorkouts,superRepeated.finishedWorkouts)&&same(superRestored.coachingReceipts,superRepeated.coachingReceipts)&&same(superRestored.warmupReceipts,superRepeated.warmupReceipts)&&same(superRestored.freestyleRoutineEvents,superRepeated.freestyleRoutineEvents)&&same(superRestored.plans,superRepeated.plans)&&same(superRestored.gymRegistry,superRepeated.gymRegistry)&&verifyFreestyleProgressionProvenance(superRestored,superRepeatProof),'exact restored superset group, receipts, saved lineage and previous records');
        await navigateTrainingPage(document,'Home');await idle();if(!host.querySelector('[data-freestyle-panel]')){await click('[data-freestyle-open]');await idle();}
        await click('[data-freestyle-reuse="'+superRoutine.routineId+'"]');await wait(()=>host.querySelector('[data-freestyle-start-review] [data-freestyle-saved-pairs]'),'restored mounted superset review');await idle();
        check(host.querySelector('[data-freestyle-saved-pairs]').textContent.includes('Alternating supersets')&&host.querySelector('[data-freestyle-saved-pairs]').textContent.includes('20s transition')&&same(superRestored,await store.read()),'restored exact review immutable');
        await capture('freestyle-restored-superset-review');
        (await wait(()=>[...host.querySelectorAll('button')].find(b=>b.textContent==='Cancel Freestyle review'&&!b.disabled),'restored superset cancel')).click();await wait(()=>!host.querySelector('[data-freestyle-start-review]'),'restored superset canceled');await idle();
        check(same(superRestored,await store.read()),'restored superset cancellation immutable');
        await click('[data-freestyle-reuse="'+superRoutine.routineId+'"]');await wait(()=>host.querySelector('[data-freestyle-start-review] [data-freestyle-saved-pairs]'),'renewed restored superset review');
        await click('[data-freestyle-confirm-start]');await wait(()=>host.querySelector('[data-freestyle-active]'),'restored actual superset logger');await idle();
        const superRestoredActive=await store.read();check(same(superRestoredActive.activeWorkout.issuance.executionGroups,superRoutine.executionGroups)&&verifyFreestyleProgressionProvenance(superRestoredActive,superRestoredActive.activeWorkout),'restored exact issued group');
        const superRestoredA=await logOne();
        check(superRestoredA.activeWorkout.timer.nextRowId===superRestoredA.activeWorkout.executionGroups[0].rowIds[1]&&superRestoredA.activeWorkout.timer.deadline-superRestoredA.activeWorkout.timer.startedAt===20000,'restored actual first transition');
        unmount();store.close();await open();mount();await wait(()=>host.querySelector('[data-freestyle-active]'),'mid-superset cold reopen');await idle();
        check(same(superRestoredA,await store.read()),'mid-superset exact actual and timer replay');
        for(let i=1;i<6;i++)await logOne();const superRestoredDone=await finish(),superRestoredProof=superRestoredDone.finishedWorkouts.at(-1);
        check(verifyFreestyleProgressionProvenance(superRestoredDone,superRestoredProof)&&same(superRestoredProof.events.filter(e=>e.type==='complete').map(e=>e.rowId),superRestoredActive.activeWorkout.executionGroups[0].rowIds)&&superRestoredDone.coachingReceipts.filter(r=>r.workoutId===superRestoredProof.workoutId).length===2&&same(superRestoredDone.finishedWorkouts.slice(0,-1),superRestored.finishedWorkouts)&&same(superRestoredDone.freestyleRoutineEvents,superRestored.freestyleRoutineEvents)&&same(superRestoredDone.gymRegistry,superRestored.gymRegistry)&&same(superRestoredDone.plans,superRestored.plans),'actual restored six-set alternating completion and immutable predecessors');
        await navigateTrainingPage(document,'Home');await idle();if(!host.querySelector('[data-freestyle-panel]')){await click('[data-freestyle-open]');await idle();}
        const superProgressRequest={...superRequest,workoutId:'super-progression-probe',expectedWorkspaceRevision:superRestoredDone.revision,issuedAt:clock().wallMs,progression:true};
        const superProgress=reviewSavedFreestyleIssuance(superRestoredDone,superProgressRequest);
        check(superProgress.status==='freestyle_issuance_review'&&same(superProgress.progression.decisions.map(d=>d.next.reps),[9,11])&&superProgress.progression.decisions.every(d=>d.sourceWorkoutId===superRestoredProof.workoutId&&d.action==='reps'),'latest restored exact alternating source with recorded intervals');
        const superMissingReceipt=structuredClone(superRestoredDone);superMissingReceipt.coachingReceipts=superMissingReceipt.coachingReceipts.filter(r=>!(r.workoutId===superRestoredProof.workoutId&&r.identity.slotId===superB));
        check(reviewSavedFreestyleIssuance(superMissingReceipt,superProgressRequest).status!=='freestyle_issuance_review','missing alternating receipt refused');
        const superDoseTamper=structuredClone(superProgress.request);superDoseTamper.choices[0].targets[0].reps++;
        check(reviewFreestyleIssuance(superRestoredDone,superDoseTamper).status!=='freestyle_issuance_review','altered alternating dose refused');
        await click('[data-freestyle-progress-routine="'+superRoutine.routineId+'"]');await wait(()=>host.querySelector('[data-freestyle-superset-progression]'),'mounted alternating progression');await idle();
        check(same(superRestoredDone,await store.read())&&host.querySelector('[data-freestyle-superset-progression]').textContent.includes('do not prove time spent resting'),'actual immutable alternating review and honest time disclosure');
        await capture('freestyle-superset-progression-review');
        const superApprove=await wait(()=>host.querySelector('[data-freestyle-confirm-start]:not([disabled])'),'alternating progression approval');
        superApprove.scrollIntoView({block:'center'});await capture('freestyle-superset-progression-approval');
        (await wait(()=>[...host.querySelectorAll('button')].find(b=>b.textContent==='Cancel Freestyle review'&&!b.disabled),'superset progression cancel')).click();await wait(()=>!host.querySelector('[data-freestyle-start-review]'),'superset progression canceled');await idle();
        check(same(superRestoredDone,await store.read()),'alternating progression cancellation immutable');
        await click('[data-freestyle-progress-routine="'+superRoutine.routineId+'"]');await wait(()=>host.querySelector('[data-freestyle-superset-progression]'),'renewed alternating progression');await idle();
        await click('[data-freestyle-confirm-start]');await wait(()=>host.querySelector('[data-freestyle-active]'),'actual progressed superset');await idle();
        const superProgressIssued=await store.read(),superProgressState=superProgressIssued.activeWorkout;
        check(same(superProgressState.issuance.executionGroups,superRoutine.executionGroups)&&same(superProgressState.rows.map(r=>[r.target.load,r.target.reps,r.target.restSeconds]),[[25,9,180],[25,9,180],[25,9,180],[25,11,180],[25,11,180],[25,11,180]])&&verifyFreestyleProgressionProvenance(superProgressIssued,superProgressState)&&reviewLiveSequence(superProgressState,{slotId:superA,action:'remove'}).status!=='live_sequence_review','exact progressed alternating dose and protected topology');
        for(let i=0;i<2;i++)await logOne();const superProgressMid=await store.read();
        unmount();store.close();await open();mount();await wait(()=>host.querySelector('[data-freestyle-active]'),'progressed superset cold replay');await idle();
        check(same(superProgressMid,await store.read()),'progressed alternating actuals and recovery timer cold replay');
        for(let i=2;i<6;i++)await logOne();const superProgressDone=await finish(),superProgressProof=superProgressDone.finishedWorkouts.at(-1);
        const superProgressReceipts=superProgressDone.coachingReceipts.filter(r=>r.workoutId===superProgressProof.workoutId);
        check(verifyFreestyleProgressionProvenance(superProgressDone,superProgressProof)&&superProgressReceipts.length===2&&superProgressReceipts.every(r=>r.freestyleProgression&&r.sets.length===3&&r.sets.every(t=>t.reps===(r.identity.slotId===superA?10:12)))&&same(superProgressDone.finishedWorkouts.slice(0,-1),superRestoredDone.finishedWorkouts)&&same(superProgressDone.freestyleRoutineEvents,superRestoredDone.freestyleRoutineEvents)&&same(superProgressDone.gymRegistry,superRestoredDone.gymRegistry)&&same(superProgressDone.plans,superRestoredDone.plans),'actual progressed alternating receipts and immutable predecessors');
        const superNext=reviewSavedFreestyleIssuance(superProgressDone,{...superProgressRequest,workoutId:'super-next-probe',expectedWorkspaceRevision:superProgressDone.revision,issuedAt:clock().wallMs});
        check(superNext.status==='freestyle_issuance_review'&&same(superNext.progression.decisions.map(d=>d.next.reps),[10,12]),'exact next alternating progression');
        // Log an actual subsequent ordinary alternating visit with short
        // completion intervals. History is valid; progression is not.
        await navigateTrainingPage(document,'Home');await idle();if(!host.querySelector('[data-freestyle-panel]')){await click('[data-freestyle-open]');await idle();}
        await click('[data-freestyle-reuse="'+superRoutine.routineId+'"]');await wait(()=>host.querySelector('[data-freestyle-start-review]'),'short-interval source review');await idle();
        await click('[data-freestyle-confirm-start]');await wait(()=>host.querySelector('[data-freestyle-active]'),'short-interval source active');await idle();
        for(let i=0;i<6;i++)await logOne(1000);
        const superShort=await finish(),superShortProof=superShort.finishedWorkouts.at(-1);
        check(superShort.coachingReceipts.filter(r=>r.workoutId===superShortProof.workoutId).length===2&&same(superShort.finishedWorkouts.slice(0,-1),superProgressDone.finishedWorkouts),'actual short-interval visit preserved');
        check(reviewSavedFreestyleIssuance(superShort,{...superProgressRequest,workoutId:'short-interval-probe',expectedWorkspaceRevision:superShort.revision,issuedAt:clock().wallMs}).status!=='freestyle_issuance_review','actual short recorded intervals refuse progression');
        // Change only the synthetic triceps station stock to deferred.
        const localSuperReg=await controller.readGyms(),localSuperGyms=structuredClone(localSuperReg.registry.gyms),localSuperGym=localSuperGyms.find(g=>g.id==='free-gym');
        localSuperGym.stocks.find(st=>st.id==='super-triceps-stock').inventory={kind:'deferred',unit:'lb',scope:'superset-cable-stock',convention:'cable_stack',minimum:20,maximum:40,increment:5};
        const localSuperGymRequest={operationId:'freestyle-super-deferred-gym',expectedWorkspaceRevision:superShort.revision,expectedRegistryRevision:localSuperReg.registry.revision,gyms:localSuperGyms,defaultGymId:localSuperReg.registry.defaultGymId};
        const localSuperGymReview=await controller.reviewGyms(localSuperGymRequest);check(localSuperGymReview.status==='gym_registry_review','deferred superset gym review');
        check((await controller.saveGyms({request:localSuperGymRequest,review:localSuperGymReview,approval:{accepted:true,fingerprint:localSuperGymReview.approvalFingerprint}})).status==='gym_registry_update_ready','deferred superset fixture registered');
        unmount();store.close();await open();mount();await idle();await navigateTrainingPage(document,'Home');await idle();
        if(!host.querySelector('[data-freestyle-panel]')){await click('[data-freestyle-open]');await idle();}
        const localSuperBase=await store.read(),localSuperRequest={...superRequest,workoutId:'deferred-super-probe',expectedWorkspaceRevision:localSuperBase.revision,issuedAt:clock().wallMs};
        const localSuperConfirmation={slotId:superB,manualInventory:{kind:'exact',unit:'lb',loads:[20,25,30]}};
        check(reviewSavedFreestyleIssuance(localSuperBase,localSuperRequest).status!=='freestyle_issuance_review','silent alternating local reuse refused');
        for(const stockConfirmations of [[],[{...localSuperConfirmation,slotId:superA}],[{...localSuperConfirmation,manualInventory:{...localSuperConfirmation.manualInventory,loads:[20,30]}}],[{...localSuperConfirmation,manualInventory:{...localSuperConfirmation.manualInventory,loads:[25,45]}}]]){
            check(reviewSavedFreestyleIssuance(localSuperBase,{...localSuperRequest,stockConfirmations}).status!=='freestyle_issuance_review','alternating wrong scope, missing load or bounds refused');
        }
        check(reviewSavedFreestyleIssuance(localSuperBase,{...localSuperRequest,stockConfirmations:[localSuperConfirmation],progression:true}).status!=='freestyle_issuance_review','local alternating progression refused');
        const localSuperProbe=reviewSavedFreestyleIssuance(localSuperBase,{...localSuperRequest,stockConfirmations:[localSuperConfirmation]});
        check(localSuperProbe.status==='freestyle_issuance_review'&&same(localSuperProbe.state.issuance.executionGroups,superRoutine.executionGroups)&&localSuperProbe.state.issuance.freestyle.reconfirmedRoutine.routineId===superRoutine.routineId&&localSuperProbe.state.issuance.freestyle.pairedRoutine.routineId===superRoutine.routineId,'combined local stock and alternating lineage');
        const flatLocalSuper=structuredClone(localSuperProbe.state.issuance);delete flatLocalSuper.executionGroups;delete flatLocalSuper.freestyle.pairedRoutine;
        const flatLocalState=issueCustomProbe(flatLocalSuper);
        check(flatLocalState.status!=='session_ready'||!verifyFreestyleProgressionProvenance({...localSuperBase,revision:localSuperBase.revision+1},flatLocalState.state),'local alternating flattening refused');
        const localSuperForm=await wait(()=>host.querySelector('[data-freestyle-routine-stock="'+superRoutine.routineId+'"]'),'mounted alternating stock form');
        check(localSuperForm.querySelectorAll('[data-routine-stock-slot]').length===1&&localSuperForm.querySelector('[data-routine-stock-slot]').dataset.routineStockSlot===superB&&!host.querySelector('[data-freestyle-progress-routine="'+superRoutine.routineId+'"]'),'one deferred member and no automatic progression');
        localSuperForm.elements['stock-0'].value='20, 25, 30';localSuperForm.elements['confirm-0'].checked=true;localSuperForm.requestSubmit();
        await wait(()=>host.querySelector('[data-freestyle-reconfirmed-routine]'),'alternating local review');await idle();
        check(host.querySelector('[data-freestyle-saved-pairs]').textContent.includes('alternate sets')&&host.querySelector('[data-freestyle-start-review]').textContent.includes('This workout only: 20, 25, 30 lb')&&same(localSuperBase,await store.read()),'exact combined mounted alternating review');
        await capture('freestyle-deferred-superset-review');
        (await wait(()=>[...host.querySelectorAll('button')].find(b=>b.textContent==='Cancel Freestyle review'&&!b.disabled),'cancel local alternating review')).click();await wait(()=>!host.querySelector('[data-freestyle-start-review]'),'local alternating cancel');await idle();
        check(same(localSuperBase,await store.read()),'local alternating cancellation immutable');
        const renewLocalSuper=await wait(()=>host.querySelector('[data-freestyle-routine-stock="'+superRoutine.routineId+'"]'),'renewed alternating stock form');
        renewLocalSuper.elements['stock-0'].value='20, 25, 30';renewLocalSuper.elements['confirm-0'].checked=true;renewLocalSuper.requestSubmit();
        await wait(()=>host.querySelector('[data-freestyle-reconfirmed-routine]'),'renewed local alternating review');await idle();await click('[data-freestyle-confirm-start]');await wait(()=>host.querySelector('[data-freestyle-active]'),'local alternating actual logger');await idle();
        const localSuperIssued=await store.read(),localSuperActive=localSuperIssued.activeWorkout;
        check(same(localSuperActive.issuance.executionGroups,superRoutine.executionGroups)&&same(localSuperActive.rows.map(r=>[r.target.load,r.target.reps,r.target.restSeconds]),[[25,8,180],[25,8,180],[25,8,180],[25,10,180],[25,10,180],[25,10,180]])&&same(localSuperActive.issuance.freestyle.inventory[1].inventory,localSuperConfirmation.manualInventory)&&!localSuperActive.issuance.freestyle.inventory[0].manualStock&&verifyFreestyleProgressionProvenance(localSuperIssued,localSuperActive),'exact 3+3 mixed stock issuance and lineage');
        const localFirst=await logOne();check(localFirst.activeWorkout.timer.deadline-localFirst.activeWorkout.timer.startedAt===20000,'local alternating transition');
        const localSecond=await logOne(),localFirstRow=localSecond.activeWorkout.rows.find(r=>r.id===localSuperActive.executionGroups[0].rowIds[0]);
        check(localSecond.activeWorkout.timer.deadline===localFirstRow.completedAt+180000,'local alternating same-member recovery');
        unmount();store.close();await open();mount();await wait(()=>host.querySelector('[data-freestyle-active]'),'local alternating cold replay');await idle();check(same(localSecond,await store.read()),'exact local alternating timer and actual cold replay');
        for(let i=2;i<6;i++)await logOne();const localSuperDone=await finish(),localSuperProof=localSuperDone.finishedWorkouts.at(-1);
        check(verifyFreestyleProgressionProvenance(localSuperDone,localSuperProof)&&same(localSuperProof.events.filter(e=>e.type==='complete').map(e=>e.rowId),localSuperActive.executionGroups[0].rowIds)&&localSuperDone.coachingReceipts.filter(r=>r.workoutId===localSuperProof.workoutId).length===2&&same(localSuperDone.finishedWorkouts.slice(0,-1),localSuperBase.finishedWorkouts)&&same(localSuperDone.gymRegistry,localSuperBase.gymRegistry)&&same(localSuperDone.freestyleRoutineEvents,localSuperBase.freestyleRoutineEvents)&&same(localSuperDone.plans,localSuperBase.plans),'actual mixed alternating receipts, order and immutable predecessors');
        const localSuperSource=reviewFreestyleRoutine(localSuperProof,'Local alternating arms');check(localSuperSource.status==='freestyle_routine_review'&&same(localSuperSource.executionGroups,superRoutine.executionGroups)&&localSuperSource.choices.every(q=>!Object.hasOwn(q,'manualInventory')),'local alternating source preserves schedule but not confirmation');
        await navigateTrainingPage(document,'Home');await idle();if(!host.querySelector('[data-freestyle-panel]')){await click('[data-freestyle-open]');await idle();}
        const localSuperSave=await wait(()=>host.querySelector('[data-freestyle-save-form]'),'local alternating save form');field(localSuperSave.querySelector('[data-freestyle-source]'),localSuperProof.workoutId);field(localSuperSave.elements.routineName,'Local alternating arms');
        await click('[data-freestyle-save]');await wait(()=>host.querySelector('[data-freestyle-routine-review="save"] [data-freestyle-saved-pairs]'),'local alternating save review');await idle();await click('[data-freestyle-confirm-routine]');await idle();
        const localSuperSaved=await store.read(),localSuperRoutine=(await controller.readFreestyleDashboard()).routines.find(r=>r.name==='Local alternating arms');
        check(localSuperRoutine&&same(localSuperRoutine.executionGroups,superRoutine.executionGroups)&&localSuperRoutine.choices.every(q=>!Object.hasOwn(q,'manualInventory')),'durable local alternating routine with no retained stock');
        const localFresh={...localSuperRequest,routineId:localSuperRoutine.routineId,workoutId:'fresh-local-super-probe',expectedWorkspaceRevision:localSuperSaved.revision,issuedAt:clock().wallMs};
        check(reviewSavedFreestyleIssuance(localSuperSaved,localFresh).status!=='freestyle_issuance_review'&&reviewSavedFreestyleIssuance(localSuperSaved,{...localFresh,stockConfirmations:[localSuperConfirmation]}).status==='freestyle_issuance_review','fresh local alternating reuse confirmation required');
        // Actual encrypted recovery of a locally confirmed alternating routine.
        const localSuperBackup=await session.exportBackup({workspaceRevision:localSuperSaved.revision,password});
        check(localSuperBackup.status==='encrypted_backup_ready','local alternating encrypted backup');
        await click('[data-freestyle-remove="'+localSuperRoutine.routineId+'"]');await wait(()=>host.querySelector('[data-freestyle-routine-review="remove"]'),'local alternating removal review');await idle();
        await click('[data-freestyle-confirm-routine]');await idle();
        const localSuperRemoved=await store.read();
        check(!(await controller.readFreestyleDashboard()).routines.some(r=>r.routineId===localSuperRoutine.routineId)&&verifyFreestyleProgressionProvenance(localSuperRemoved,localSuperProof)&&same(localSuperRemoved.finishedWorkouts,localSuperSaved.finishedWorkouts),'removed local routine retains actual proof');
        check(reviewSavedFreestyleIssuance(localSuperRemoved,{...localFresh,expectedWorkspaceRevision:localSuperRemoved.revision,issuedAt:clock().wallMs,stockConfirmations:[localSuperConfirmation]}).status!=='freestyle_issuance_review','removed local routine refused even with stock');
        const localSuperSafety=await session.exportBackup({workspaceRevision:localSuperRemoved.revision,password});
        check(localSuperSafety.status==='encrypted_backup_ready','local alternating safety backup');
        const localSuperRestoreRequest={workspaceRevision:localSuperRemoved.revision,backup:localSuperBackup.backup,password},localSuperRestoreReview=await session.reviewRestore(localSuperRestoreRequest);
        check(localSuperRestoreReview.status==='workspace_restore_review','encrypted local alternating review');
        check((await session.acceptRestore({...localSuperRestoreRequest,safetyBackup:localSuperSafety.backup,safetyPassword:password,fingerprint:localSuperRestoreReview.approvalFingerprint,accepted:true,safetySaved:true})).status==='workspace_restored','actual encrypted local alternating restore');
        unmount();store.close();await open();mount();await idle();
        const localSuperRestored=await store.read();
        check(same(localSuperRestored.finishedWorkouts,localSuperSaved.finishedWorkouts)&&same(localSuperRestored.coachingReceipts,localSuperSaved.coachingReceipts)&&same(localSuperRestored.warmupReceipts,localSuperSaved.warmupReceipts)&&same(localSuperRestored.freestyleRoutineEvents,localSuperSaved.freestyleRoutineEvents)&&same(localSuperRestored.gymRegistry,localSuperSaved.gymRegistry)&&same(localSuperRestored.plans,localSuperSaved.plans)&&verifyFreestyleProgressionProvenance(localSuperRestored,localSuperProof),'restored exact local proof and immutable predecessors');
        await navigateTrainingPage(document,'Home');await idle();if(!host.querySelector('[data-freestyle-panel]')){await click('[data-freestyle-open]');await idle();}
        const restoredLocalForm=await wait(()=>host.querySelector('[data-freestyle-routine-stock="'+localSuperRoutine.routineId+'"]'),'restored local stock form');
        check(restoredLocalForm.elements['stock-0'].value===''&&!restoredLocalForm.elements['confirm-0'].checked,'restoration does not restore consent');
        restoredLocalForm.elements['stock-0'].value='20, 25, 30';restoredLocalForm.elements['confirm-0'].checked=true;restoredLocalForm.requestSubmit();
        await wait(()=>host.querySelector('[data-freestyle-reconfirmed-routine]'),'restored local alternating review');await idle();
        check(host.querySelector('[data-freestyle-saved-pairs]').textContent.includes('alternate sets')&&same(localSuperRestored,await store.read()),'restored exact mounted alternating review');
        await capture('freestyle-restored-deferred-superset-review');
        (await wait(()=>[...host.querySelectorAll('button')].find(b=>b.textContent==='Cancel Freestyle review'&&!b.disabled),'restored local cancel')).click();await wait(()=>!host.querySelector('[data-freestyle-start-review]'),'restored local canceled');await idle();
        check(same(localSuperRestored,await store.read()),'restored local cancellation immutable');
        // Start a new ordinary Freestyle with fresh physical stock, then
        // pair the initial slots in the original live logger.
        await appendPairDraft('Dumbbell Curl',3,25,8,180);
        const liveLocalPicker=await wait(()=>host.querySelector('[data-freestyle-exercise]'),'live local alternating picker');
        const liveLocalChoice=[...liveLocalPicker.options].find(o=>o.textContent.includes('Cable Triceps Extension')&&o.textContent.includes('Confirm loads'))?.value;
        check(liveLocalChoice!==undefined,'exact local triceps option');field(liveLocalPicker,liveLocalChoice);
        const liveLocalForm=await wait(()=>host.querySelector('[data-freestyle-exercise-form]'),'initial local triceps form');
        liveLocalForm.elements.sets.value='3';liveLocalForm.elements.manualLoads.value='20, 25, 30';liveLocalForm.elements.load.value='25';liveLocalForm.elements.reps.value='10';liveLocalForm.elements.rir.value='2';liveLocalForm.elements.rest.value='180';liveLocalForm.elements.confirmManualStock.checked=true;liveLocalForm.requestSubmit();await idle();
        await click('[data-freestyle-review-start]');await wait(()=>host.querySelector('[data-freestyle-start-review]'),'initial local review');await idle();
        check(host.querySelector('[data-freestyle-start-review]').textContent.includes('This workout only: 20, 25, 30 lb')&&same(localSuperRestored,await store.read()),'initial local stock exact review');
        await click('[data-freestyle-confirm-start]');await wait(()=>host.querySelector('[data-freestyle-active]'),'initial local active');await idle();
        const liveLocalBase=await store.read(),liveLocalA=liveLocalBase.activeWorkout.rows[0].identity.slotId,liveLocalB=liveLocalBase.activeWorkout.rows.at(-1).identity.slotId;
        check(liveLocalBase.activeWorkout.executionGroups.length===0&&same(liveLocalBase.activeWorkout.issuance.freestyle.inventory[1].inventory,localSuperConfirmation.manualInventory),'ordinary mixed stock initially unpaired');
        const liveLocalProbe=reviewLiveSequence(liveLocalBase.activeWorkout,{slotId:liveLocalA,action:'add_superset'});
        check(liveLocalProbe.status==='live_sequence_review'&&same(liveLocalProbe.schedule,superRoutine.executionGroups[0].schedule),'live local exact schedule');
        const invalidLiveLocal=structuredClone(liveLocalBase.activeWorkout);invalidLiveLocal.issuance.freestyle.inventory[1].inventory.loads.push(45);
        check(reviewLiveSequence(invalidLiveLocal,{slotId:liveLocalA,action:'add_superset'}).status!=='live_sequence_review','tampered live local stock refused');
        const liveLocalEditor=await wait(()=>host.querySelector('[data-live-sequence-editor]'),'live local editor');liveLocalEditor.open=true;
        const liveLocalButton='[data-live-sequence-slot="'+liveLocalA+'"] [data-live-superset-add]';
        await click(liveLocalButton);await wait(()=>liveLocalEditor.querySelector('[data-superset-local-stock]'),'live local explicit review');await idle();
        check(same(liveLocalBase,await store.read())&&liveLocalEditor.querySelector('[data-superset-local-stock]').textContent.includes('not save the stock confirmation'),'live local disclosure and immutable review');
        liveLocalEditor.querySelector('[data-live-sequence-confirm]').scrollIntoView({block:'center',behavior:'instant'});await idle();await capture('freestyle-live-deferred-superset-review');
        (await wait(()=>[...liveLocalEditor.querySelectorAll('button')].find(b=>b.textContent==='Cancel superset review'&&!b.disabled),'live local cancel')).click();await wait(()=>!liveLocalEditor.querySelector('[data-live-sequence-review]'),'live local canceled');await idle();
        check(same(liveLocalBase,await store.read()),'live local cancel immutable');
        await click(liveLocalButton);await wait(()=>liveLocalEditor.querySelector('[data-superset-local-stock]'),'renew live local review');await click('[data-live-sequence-confirm]');await idle();
        const liveLocalIssued=await store.read(),liveLocalGroup=liveLocalIssued.activeWorkout.executionGroups[0];
        check(liveLocalGroup?.kind==='superset'&&same(liveLocalGroup.schedule,liveLocalProbe.schedule)&&same(liveLocalIssued.activeWorkout.rows,liveLocalBase.activeWorkout.rows)&&same(liveLocalIssued.activeWorkout.issuance,liveLocalBase.activeWorkout.issuance),'live local changes topology only');
        await logOne();const liveLocalMid=await logOne(),liveLocalFirst=liveLocalMid.activeWorkout.rows.find(r=>r.id===liveLocalGroup.rowIds[0]);
        check(liveLocalMid.activeWorkout.timer.deadline===liveLocalFirst.completedAt+180000,'live local recovery retained');
        unmount();store.close();await open();mount();await wait(()=>host.querySelector('[data-freestyle-active]'),'live local cold replay');await idle();check(same(liveLocalMid,await store.read()),'live local mid-group cold replay');
        for(let i=2;i<6;i++)await logOne();const liveLocalDone=await finish(),liveLocalProof=liveLocalDone.finishedWorkouts.at(-1);
        check(same(liveLocalProof.events.filter(e=>e.type==='complete').map(e=>e.rowId),liveLocalGroup.rowIds)&&liveLocalDone.coachingReceipts.filter(r=>r.workoutId===liveLocalProof.workoutId).length===2&&same(liveLocalDone.finishedWorkouts.slice(0,-1),localSuperRestored.finishedWorkouts)&&same(liveLocalDone.freestyleRoutineEvents,localSuperRestored.freestyleRoutineEvents)&&same(liveLocalDone.gymRegistry,localSuperRestored.gymRegistry)&&same(liveLocalDone.plans,localSuperRestored.plans),'live local exact actual receipts and immutable data');
        const liveLocalSource=reviewFreestyleRoutine(liveLocalProof,'Live local arms');check(liveLocalSource.status==='freestyle_routine_review'&&liveLocalSource.executionGroups[0].kind==='superset'&&same(liveLocalSource.executionGroups[0].schedule,liveLocalGroup.schedule)&&liveLocalSource.choices.every(q=>!Object.hasOwn(q,'manualInventory')),'live local source can save exact group without stock');
        // Build an authentic fingerprinted legacy archive in a separate,
        // synthetic memory store, then mount a read-only copy of the eight
        // actual prior workouts with that reference-only source. No legacy
        // localStorage or real workspace data is changed.
        const {reviewLegacyLibraryInventory}=await import('./legacy-app-source.mjs');
        const {reviewLibraryStage,commitLibraryStage,verifyLibraryStageArchive}=await import('./legacy-library-stage.mjs');
        const {fingerprint}=await import('./plan-operations.mjs');
        const {STORE_VERSION,EXERCISES:legacyCatalog}=await import('../modules/engine-api.js');
        const archivedRow={id:'recap-legacy-orphan',programId:'recap-removed-program',date:1000,unit:'lb'};
        const archiveRaw=JSON.stringify({v:STORE_VERSION,savedAt:1000,saved:[],cycles:[],history:[archivedRow],custom:[],drafts:{},pinnedId:null,unit:'lb'});
        const archiveStorage={getItem:k=>k==='wpb:v1'?archiveRaw:null};
        const archiveInventory=await reviewLegacyLibraryInventory(archiveStorage,{ownership:owner});
        check(archiveInventory.status==='legacy_library_inventory_ready'&&archiveInventory.packet.history.total===1&&archiveInventory.packet.history.deletedOrUnknownSource===1,'exact history-only legacy inventory '+JSON.stringify(archiveInventory));
        let archiveBase={revision:0,plans:[],history:[],activeWorkout:null};
        const archiveStageStore={read:async()=>structuredClone(archiveBase),compareAndSwap:async(expected,next)=>{
            if(expected.revision!==archiveBase.revision||expected.fingerprint!==await fingerprint(archiveBase))return false;
            archiveBase=structuredClone(next);return true;}};
        const archiveOpts={ownership:owner,inventory:archiveInventory,baseCatalog:legacyCatalog,requests:[]};
        const archiveStageReview=await reviewLibraryStage(archiveBase,archiveStorage,archiveOpts);
        check(archiveStageReview.status==='library_stage_review','actual legacy archive review '+JSON.stringify(archiveStageReview));
        const archiveCommit=await commitLibraryStage(archiveStageStore,archiveStorage,{...archiveOpts,review:archiveStageReview,approval:{accepted:true,fingerprint:archiveStageReview.approvalFingerprint},operationId:'recap-history-only-stage'});
        check(archiveCommit.status==='library_stage_committed'&&await verifyLibraryStageArchive(archiveBase),'actual exact legacy archive commit '+JSON.stringify(archiveCommit).slice(0,500));
        const archiveFixture={...structuredClone(eighth),legacyLibraryStage:structuredClone(archiveBase.legacyLibraryStage)};
        const archiveFixtureBefore=structuredClone(archiveFixture);
        check(await verifyLibraryStageArchive(archiveFixture)&&same(archiveFixture.finishedWorkouts,eighth.finishedWorkouts)&&same(archiveFixture.coachingReceipts,eighth.coachingReceipts),'actual completed predecessors plus verified reference archive');
        let archiveWrites=0;
        const archiveController=createBrowserTrainingController({read:async()=>structuredClone(archiveFixture),compareAndSwap:async()=>{archiveWrites++;throw Error('READ_ONLY_RECAP_ARCHIVE_FIXTURE');}});
        const exactArchiveHistory=await archiveController.readHistory({filter:{workoutId:approved.workoutId}});
        check(exactArchiveHistory.status==='training_history_ready'&&exactArchiveHistory.archive.records.length===1&&exactArchiveHistory.archive.records[0].record.id===archivedRow.id&&exactArchiveHistory.archive.records[0].replayVerified===false&&exactArchiveHistory.archive.records[0].mayAuthorizeLoad===false,'actual reference-only archive projection');
        const archiveRecapModel=exactArchiveHistory.workouts[0].recapEvidence;
        check(archiveRecapModel.records.available&&archiveRecapModel.records.withheld>0&&archiveRecapModel.records.groups.length===0&&same(archiveRecapModel.strength,historyExact.workouts[0].recapEvidence.strength)&&same(exactArchiveHistory.workouts[0].rows,historyExact.workouts[0].rows),'withheld canonical record, exact current actuals and estimate retained');
        const asOf=eighth.finishedWorkouts.at(-1).finishedAt,zone='UTC';
        const archivePerformance=await archiveController.readPerformanceDashboard({overviewAsOf:asOf,timeZone:zone});
        const completePerformance=await createBrowserTrainingController({read:async()=>structuredClone(eighth),compareAndSwap:async()=>{archiveWrites++;throw Error('READ_ONLY_COMPLETE_RECAP_FIXTURE');}}).readPerformanceDashboard({overviewAsOf:asOf,timeZone:zone});
        const archivedOverview=archivePerformance.overview,completeOverview=completePerformance.overview;
        check(archivedOverview?.status==='ready'&&completeOverview?.status==='ready'&&archivedOverview.improvementCount>0&&archivedOverview.improvementCount===completeOverview.improvementCount&&
            archivedOverview.verifiedRecordCount===0&&archivedOverview.withheldRecordCount===archivedOverview.improvementCount&&completeOverview.verifiedRecordCount===completeOverview.improvementCount&&completeOverview.withheldRecordCount===0&&same(archivedOverview.week,completeOverview.week),'weekly same verified actual totals, PR coverage distinction');
        unmount();
        const primarySession=session;session=createTrainingScreenSession(archiveController,{clock:()=>({wallMs:asOf,elapsedMs:0,timebaseId:'recap-archive-copy'}),today:()=>new Date(asOf).toISOString().slice(0,10),newId:()=> 'recap-archive-'+(++ids)});
        mount();await idle();await navigateTrainingPage(document,'History');await idle();
        const archiveWorkout=await wait(()=>host.querySelector('[data-history-workout="'+approved.workoutId+'"]'),'mounted archived PR workout');
        const archiveRecap=archiveWorkout.querySelector('[data-rewrite-recap="workout-recap"]');archiveRecap.open=true;
        const archiveLines=[...archiveRecap.querySelectorAll('[data-recap-line]')].map(n=>n.textContent);
        check(archiveLines.includes('Some record claims withheld: earlier history is incomplete.')&&!archiveLines.some(l=>l.includes('verified personal-record')||l.includes('Heaviest load: 25 lb'))&&archiveLines.some(l=>l.includes('estimated 1RM 35.1 lb'))&&!archiveRecap.querySelector('[data-recap-preview]').textContent.includes(archivedRow.id),'mounted workout recap withholding and retained exact actuals');
        await prepareRecap(archiveRecap,{index:0,text:'3 working sets · 27 reps',capture:'freestyle-archive-withheld-workout-recap'});
        await navigateTrainingPage(document,'Progress');await idle();
        const archivedWeekly=await wait(()=>host.querySelector('[data-rewrite-recap="weekly-recap"]'),'mounted archived weekly recap');archivedWeekly.open=true;
        const weeklyArchiveLines=[...archivedWeekly.querySelectorAll('[data-recap-line]')].map(n=>n.textContent);
        check(weeklyArchiveLines.includes(archivedOverview.improvementCount+' improved metrics')&&weeklyArchiveLines.includes(archivedOverview.withheldRecordCount+' record claims withheld: earlier history is incomplete.')&&!weeklyArchiveLines.some(l=>l.includes('verified personal-record')),'mounted weekly PR withholding without hiding verified improvements');
        await prepareRecap(archivedWeekly,{index:1,text:archivedOverview.week.workingSets+' working sets · '+archivedOverview.week.totalReps+' reps',capture:'freestyle-archive-withheld-weekly-recap'});
        check(archiveWrites===0&&same(archiveFixture,archiveFixtureBefore)&&same(liveLocalDone,await store.read())&&localStorage.getItem('wpb:v1')===old[0]&&localStorage.getItem('wpb:live')===old[1],'both source and actual workspace immutable');
        unmount();session=primarySession;
        // Commit only after every earlier exercise/recap fixture has
        // finished. The actual independent workout history and original
        // hamstring plan remain byte-for-byte untouched.
        mount();await idle();await navigateTrainingPage(document,'Program');await idle();
        const existingDraft=host.querySelector('.wpb-rewrite-draft-discard');
        if(existingDraft){existingDraft.open=true;(await wait(()=>[...existingDraft.querySelectorAll('button')].find(b=>b.textContent==='Discard plan draft'&&!b.disabled),'explicit prior draft discard')).click();await idle();}
        await click('[data-gallery-open]');await wait(()=>host.querySelector('[data-gallery-count="12"]'),'one pair commit gallery');await idle();
        await click('[data-gallery-use="PI-6R32-C400-0G00-000F-4CG0-S0"]');await wait(()=>host.querySelector('.wpb-rewrite-builder'),'one pair commit draft');await idle();
        await click('[data-builder-go-to="6"]');await wait(()=>host.querySelector('[data-builder-choice-details]'),'one pair durable choices');await idle();
        const equipmentSummary=host.querySelector('[data-builder-equipment-list]');
        check(equipmentSummary?.querySelector('h5')?.textContent==='Selected equipment'&&same([...equipmentSummary.querySelectorAll('li')].map(n=>n.textContent),['Dumbbell'])&&equipmentSummary.querySelector('p')?.textContent==='Bodyweight movements excluded.'&&host.querySelector('[data-builder-dumbbell-stock]')?.textContent.includes('single fixed weight may not suit every movement'),'equipment and fixed stock still explicit at final choices');
        host.querySelector('[data-builder-dumbbell-stock]').scrollIntoView({block:'center',behavior:'instant'});await capture('program-gallery-one-pair-equipment-disclosure');
        (await wait(()=>[...host.querySelectorAll('button')].find(b=>b.textContent==='Review new plan'&&!b.disabled),'review one pair commit')).click();
        const onePairCommitReview=await wait(()=>host.querySelector('[data-settings-review]'),'one pair commit review');await idle();
        check(same(readGalleryRoster(onePairCommitReview),onePairRoster)&&same(liveLocalDone,await store.read()),'independent exact repeated gallery review before commit');
        (await wait(()=>[...onePairCommitReview.querySelectorAll('button')].find(b=>b.textContent==='Apply reviewed plan'&&!b.disabled),'approve one pair plan')).click();
        await wait(()=>!host.querySelector('[data-settings-review]')&&!host.querySelector('.wpb-rewrite-builder'),'one pair saved');await idle();
        const onePairCommitted=await store.read(),onePairPlan=onePairCommitted.plans.find(p=>!liveLocalDone.plans.some(s=>s.id===p.id));
        const durableRoster=weeks=>weeks.map(w=>w.sessions.map(s=>({dayId:s.dayId,slots:s.exercises.map(e=>({slotId:e.slotId,exerciseId:e.exerciseId,sets:e.sets}))})));
        check(onePairCommitted.plans.length===liveLocalDone.plans.length+1&&onePairPlan&&same(durableRoster(onePairPlan.weeks),onePairRoster)&&same(onePairPlan.preferences.equipment,['dumbbell'])&&onePairPlan.preferences.barbellCap===0&&onePairPlan.preferences.allowBodyweight===false,'exact committed roster and equipment');
        check(liveLocalDone.plans.every(p=>same(p,onePairCommitted.plans.find(n=>n.id===p.id)))&&same(liveLocalDone.finishedWorkouts,onePairCommitted.finishedWorkouts)&&same(liveLocalDone.coachingReceipts,onePairCommitted.coachingReceipts)&&same(liveLocalDone.freestyleRoutineEvents,onePairCommitted.freestyleRoutineEvents)&&same(liveLocalDone.gymRegistry,onePairCommitted.gymRegistry),'commit only adds new reviewed plan');
        await capture('program-gallery-one-pair-committed');
        const {restoreSavedConstruction}=await import('./plan-operations.mjs'),{planAutomaticCycle}=await import('./automatic-intent.mjs');
        const onePairRecipe=await restoreSavedConstruction(onePairPlan,EXERCISES);
        check(onePairRecipe.status==='saved_construction_ready'&&onePairRecipe.construction.kind==='automatic'&&same(onePairRecipe.construction.input.equipment,['dumbbell'])&&onePairRecipe.construction.input.allowBodyweight===false,'exact persisted canonical recipe');
        const onePairReplay=planAutomaticCycle(onePairRecipe.construction.input);
        check(onePairReplay.status==='cycle_constructed_for_review'&&same(durableRoster(onePairReplay.proposal.weeks),onePairRoster)&&onePairReplay.proposal.weeks.every(w=>w.audit.status==='pass'&&w.audit.days.every(d=>d.seconds<=5400)),'independent strict canonical reconstruction '+JSON.stringify(onePairReplay).slice(0,500));
        unmount();store.close();await open();mount();await idle();check(same(onePairCommitted,await store.read()),'durable gallery cold reopen');
        await navigateTrainingPage(document,'Program');await idle();
        for(const op of ['Optimize','Refresh']){
            const scope=await wait(()=>host.querySelector('[data-reconstruction-scope]'),'one pair reconstruction scope');
            check(scope.querySelector('[data-reconstruction-selected-count]')?.textContent==='4','exact four-week unissued reconstruction scope');
            (await wait(()=>[...scope.querySelectorAll('button')].find(b=>b.textContent===op&&!b.disabled),'mounted '+op)).click();
            // Identical successful reconstruction is not an edit. Require
            // the exact canonical replay evidence from the actual mounted
            // command, not generic "already up to date" or refusal.
            const expected=op+': verified reconstruction of 4 weeks, 12 sessions and 311 working sets. Exact saved prescriptions and audits match. No changes saved.';
            const proof=await wait(()=>[...host.querySelectorAll('[role="status"]')].find(n=>n.textContent===expected),'actual '+op+' canonical reconstruction evidence');
            await idle();check(!host.querySelector('[data-settings-review]')&&same(onePairCommitted,await store.read()),'verified no-change reconstruction writes nothing');
            proof.scrollIntoView({block:'center',behavior:'instant'});await capture('program-gallery-one-pair-'+op.toLowerCase());
            // Independently invoke the controller's ordinary review
            // boundary to confirm exact scope, counts and audited limits.
            const result=await controller.reviewPlan({operation:op.toLowerCase(),expectedWorkspaceRevision:onePairCommitted.revision,
                sourcePlanId:onePairPlan.id,expectedPlanRevision:onePairPlan.revision,targetPolicyVersion:onePairPlan.policyVersion,
                construction:onePairRecipe.construction,recordConstructionRecipe:true,scopeWeekIds:onePairPlan.weeks.map(w=>w.id)});
            const e=result.evidence;
            check(result.status==='operation_unchanged'&&e?.kind==='saved_automatic_recipe_reconstructed'&&e.operation===op.toLowerCase()&&
                e.exactExecutable===true&&e.exactAudit===true&&e.weeks===4&&e.sessions===12&&e.workingSets===311&&
                same(e.weekIds,onePairPlan.weeks.map(w=>w.id))&&same(e.equipment,['dumbbell'])&&e.maximumSessionSeconds<=5400&&
                e.recipeFingerprint===await fingerprint(onePairPlan.constructionRecipe)&&same(onePairCommitted,await store.read()),'independent exact '+op+' evidence '+JSON.stringify(result).slice(0,1000));
        }
        const onePairCommitEvidence={actual:true,finalEquipmentDisclosure:true,exactRepeatedReview:true,actualCommit:true,exactRoster:true,canonicalRecipe:true,strictReconstruction:true,coldReplay:true,optimize:true,refresh:true,scopeAndTime:true,cancel:true,immutablePredecessors:true,weeks:4,sessions:12,workingSets:onePairPlan.weeks.reduce((n,w)=>n+w.audit.workingSets,0)};
        // Scheduled execution of the accepted gallery program, using a
        // deliberately synthetic single-weight gym. Never create a stock
        // from the program's movement family or infer suitable loads.
        const firstDay=onePairPlan.weeks[0].sessions[0],firstWorkingSets=firstDay.exercises.reduce((n,e)=>n+e.sets,0);
        const beforeGym=await controller.readGyms();
        const homeGym={id:'one-pair-test-gym',label:'Fixed dumbbell test gym',active:true,equipment:['dumbbell'],
            stocks:[{id:'one-pair-stock',label:'One fixed pair',inventory:{kind:'exact',unit:'lb',loads:[20]}}],
            movements:[...new Set(onePairPlan.weeks.flatMap(w=>w.sessions.flatMap(d=>d.exercises.map(e=>e.exerciseId))))].map(exerciseId=>({
                exerciseId,defaultId:'one-pair-'+exerciseId,variants:[{id:'one-pair-'+exerciseId,label:'Fixed dumbbell pair',stockId:'one-pair-stock',active:true,attachments:['none'],defaultAttachmentId:'none'}]}))};
        const missing=await controller.reviewGymBinding({slotId:firstDay.exercises[0].slotId,exerciseId:firstDay.exercises[0].exerciseId,gymId:homeGym.id});
        check(missing.status!=='gym_binding_ready'&&same(onePairCommitted,await store.read()),'missing physical gym refused before registration');
        const gymRequest={operationId:'gallery-one-pair-fixed-gym',expectedWorkspaceRevision:onePairCommitted.revision,expectedRegistryRevision:beforeGym.registry.revision,
            gyms:[...structuredClone(beforeGym.registry.gyms),homeGym],defaultGymId:homeGym.id};
        const gymReview=await controller.reviewGyms(gymRequest);
        check(gymReview.status==='gym_registry_review','exact fixed-weight gym review');
        check((await controller.saveGyms({request:gymRequest,review:gymReview,approval:{accepted:true,fingerprint:gymReview.approvalFingerprint}})).status==='gym_registry_update_ready','actual fixed-weight gym registered');
        const registeredOnePair=await store.read();
        check(same(registeredOnePair.plans,onePairCommitted.plans)&&same(registeredOnePair.finishedWorkouts,onePairCommitted.finishedWorkouts)&&same(registeredOnePair.coachingReceipts,onePairCommitted.coachingReceipts),'gym registration preserves programming and actuals');
        const wrong=await controller.reviewGymBinding({slotId:firstDay.exercises[0].slotId,exerciseId:firstDay.exercises[0].exerciseId,gymId:homeGym.id,manualInventory:{kind:'exact',unit:'lb',loads:[25]}});
        check(wrong.reason==='VERIFIED_STOCK_CANNOT_BE_OVERRIDDEN','verified fixed-stock override refused');
        unmount();store.close();await open();await session.select(onePairPlan.id);mount();await idle();await navigateTrainingPage(document,'Home');await idle();
        const homeGame=await wait(()=>host.querySelector('[data-game-plan-working-sets]'),'one-pair actual scheduled game plan');
        check(Number(homeGame.dataset.gamePlanWorkingSets)===firstWorkingSets,'exact first scheduled working dose');
        (await wait(()=>[...host.querySelectorAll('button')].find(b=>b.textContent==='Start workout'&&!b.disabled),'mounted scheduled review')).click();
        await wait(()=>host.querySelectorAll('[data-start-fixed-stock]').length===firstDay.exercises.length,'actual fixed-stock disclosures');await idle();
        const equipmentRows=[...host.querySelectorAll('[data-start-equipment-slot]')];
        check(equipmentRows.length===firstDay.exercises.length&&equipmentRows.every(r=>r.dataset.startEquipmentStatus==='gym_binding_ready'&&r.dataset.startEquipmentGym===homeGym.id&&r.querySelector('[data-start-fixed-stock]').textContent.includes('Registered fixed weight: 20 lb. No lighter or heavier weight')),'every slot physically registered and disclosed');
        equipmentRows[0].scrollIntoView({block:'center',behavior:'instant'});await capture('program-gallery-one-pair-fixed-stock');
        const loadForm=equipmentRows[0].closest('form');
        for(const e of firstDay.exercises)loadForm.elements.namedItem(e.slotId).value='20';
        loadForm.requestSubmit();
        const scheduledStart=await wait(()=>[...host.querySelectorAll('button')].find(b=>b.textContent==='Start reviewed workout'&&!b.disabled),'actual scheduled fixed-stock issuance review');await idle();
        const previewRows=[...host.querySelectorAll('[data-preview-row]')];
        check(previewRows.length>=firstWorkingSets&&previewRows.every(r=>r.textContent.includes('20 lb'))&&same(registeredOnePair,await store.read()),'exact fixed-weight preview, no invented stock, no writes '+JSON.stringify(previewRows.map(r=>r.textContent)));
        scheduledStart.scrollIntoView({block:'center',behavior:'instant'});await capture('program-gallery-one-pair-scheduled-review');
        scheduledStart.click();await wait(()=>host.querySelector('[data-workout-exercise-heading]')&&host.querySelector('[data-row-id]'),'actual scheduled logger');await idle();
        const scheduledIssued=await store.read(),scheduledActive=scheduledIssued.activeWorkout,scheduledId=scheduledActive.workoutId;
        check(scheduledActive.issuance.planId===onePairPlan.id&&scheduledActive.issuance.weekId===onePairPlan.weeks[0].id&&scheduledActive.issuance.dayId===firstDay.dayId&&scheduledIssued.workoutClockAnchor&&
            same(scheduledActive.rows.map(r=>r.id),previewRows.map(r=>r.dataset.previewRow))&&scheduledActive.rows.every(r=>r.identity.gymId===homeGym.id&&r.target.load===20&&r.target.unit==='lb')&&
            scheduledActive.rows.filter(r=>r.kind==='working').length===firstWorkingSets,'exact canonical issued working rows and scope');
        check(host.querySelector('[data-workout-lineup-trigger]')&&host.querySelector('[data-workout-navigation]'),'original scheduled logger retained');
        await capture('program-gallery-one-pair-scheduled-logger');
        const afterScheduledFirst=await logOne();unmount();store.close();await open();mount();await wait(()=>host.querySelector('[data-workout-exercise-heading]'),'actual cold scheduled resume');await idle();
        check(same(afterScheduledFirst,await store.read()),'exact active cold replay');
        for(let i=1;i<scheduledActive.rows.length;i++)await logOne();
        const scheduledDone=await finish(),scheduledSnapshot=scheduledDone.finishedWorkouts.find(w=>w.workoutId===scheduledId);
        const scheduledReceipts=scheduledDone.coachingReceipts.filter(r=>r.workoutId===scheduledId);
        check(!scheduledDone.activeWorkout&&scheduledSnapshot&&scheduledSnapshot.issuance.planId===onePairPlan.id&&scheduledSnapshot.rows.filter(r=>r.kind==='working').length===firstWorkingSets&&
            scheduledSnapshot.rows.every(r=>r.actual?.load===20&&r.actual?.unit==='lb')&&scheduledReceipts.length===firstDay.exercises.length&&scheduledReceipts.reduce((n,r)=>n+r.sets.length,0)===firstWorkingSets&&scheduledReceipts.every(r=>r.sets.every(s=>s.load===20)),'actual scheduled completion and exact receipt rows');
        check(same(scheduledDone.finishedWorkouts.slice(0,-1),registeredOnePair.finishedWorkouts)&&same(scheduledDone.coachingReceipts.filter(r=>r.workoutId!==scheduledId),registeredOnePair.coachingReceipts)&&same(scheduledDone.freestyleRoutineEvents,registeredOnePair.freestyleRoutineEvents)&&same(scheduledDone.gymRegistry,registeredOnePair.gymRegistry)&&
            registeredOnePair.plans.filter(p=>p.id!==onePairPlan.id).every(p=>same(p,scheduledDone.plans.find(n=>n.id===p.id)))&&same(scheduledDone.plans.find(p=>p.id===onePairPlan.id).weeks.map(w=>w.sessions),onePairPlan.weeks.map(w=>w.sessions)),'actual completion preserves authored prescriptions and all earlier sources');
        await click('[data-workout-completion-history]');await idle();
        const scheduledHistory=await wait(()=>host.querySelector('[data-history-workout="'+scheduledId+'"]'),'actual scheduled history');
        check(scheduledHistory.querySelectorAll('[data-history-row]').length===scheduledActive.rows.length,'complete actual History rows');
        const historyDetails=scheduledHistory.querySelector('[data-history-recorded-rows]');check(historyDetails,'actual History row disclosure');historyDetails.open=true;
        await idle();check(historyDetails.open&&[...historyDetails.querySelectorAll('[data-history-row]')].every(n=>n.getClientRects().length>0),'actual expanded History working rows');
        historyDetails.scrollIntoView({block:'start',behavior:'instant'});await capture('program-gallery-one-pair-scheduled-history');
        const onePairExecutionEvidence={actual:true,missingGymRefused:true,registeredFixedStock:true,overrideRefused:true,exactHomeDose:true,stockDisclosure:true,readOnlyReview:true,exactIssuance:true,originalLogger:true,coldReplay:true,actualCompletion:true,exactReceipts:true,history:true,immutablePredecessors:true,workingSets:firstWorkingSets,physicalWeight:20,receiptCount:scheduledReceipts.length};
        // Actual next two flexible sessions then repeat the first day of
        // week two. Every new slot receives a separately entered calibration;
        // existing same-scope slots must use authentic completed receipts.
        const roundResults=[];
        const firstWeekSource=scheduledDone;
        for(const [step,expectedWeek,expectedDay] of [[1,1,2],[2,1,3],[3,2,1]]){
            elapsed+=2*86400000;
            unmount();store.close();await open();mount();await idle();await navigateTrainingPage(document,'Home');await idle();
            const beforeRound=await store.read(),screenBefore=await session.read();
            const expectedSession=onePairPlan.weeks[expectedWeek-1].sessions[expectedDay-1];
            check(screenBefore.status==='training_screen_ready'&&screenBefore.selectedPlanId===onePairPlan.id&&screenBefore.view.nextSession.weekId===onePairPlan.weeks[expectedWeek-1].id&&screenBefore.view.nextSession.session.dayId===expectedSession.dayId,'exact next scheduled session '+step);
            const expectedSlots=expectedSession.exercises.map(e=>e.slotId);
            const equipmentReview=await session.reviewEquipment({selections:[]});
            check(equipmentReview.status==='screen_equipment_review'&&equipmentReview.bindings.length===expectedSlots.length&&equipmentReview.bindings.every(b=>b.review.status==='gym_binding_ready'&&same(b.review.binding.inventory,{kind:'exact',unit:'lb',loads:[20]})),'exact single registered stock on every next session');
            const priorBySlot=new Map(beforeRound.coachingReceipts.filter(r=>r.planId===onePairPlan.id&&r.identity.gymId===homeGym.id).map(r=>[r.identity.slotId,r]));
            const calibrations=expectedSession.exercises.filter(e=>!priorBySlot.has(e.slotId)).map(e=>({slotId:e.slotId,load:20}));
            const reviewed=await session.reviewStart({workspaceRevision:screenBefore.workspaceRevision,selections:[],calibrations});
            check(reviewed.status==='workout_start_review'&&reviewed.rows.every(r=>r.target.load===20&&r.target.unit==='lb')&&same(beforeRound,await store.read()),'actual next exact review '+step+' '+JSON.stringify(reviewed).slice(0,1200));
            const repeatReviews=reviewed.reviews.filter(r=>r.referenceId!==null);
            check(repeatReviews.every(r=>priorBySlot.get(r.slotId)?.receiptId===r.referenceId),'each reference points to actual same-slot fixed-stock receipt');
            let repeatedSlot=null,repeatProof=null;
            if(step===3){
                // A fixed-weight starter may use ordinary double progression rather
                // than dynamic positional loading, and the canonical weekly effort
                // prescription may change. Test the actual saved method and context;
                // never force a different method just to obtain positional evidence.
                const selected=reviewed.issuance.exercises.find(e=>{
                    const c=e.progressionContext,prior=priorBySlot.get(e.identity.slotId);
                    return c&&['double','dynamic','linear'].includes(c.method)&&prior?.workoutId===scheduledId&&
                        prior.progressionContext?.method===c.method&&prior.sets.length===c.sets&&
                        repeatReviews.some(r=>r.slotId===e.identity.slotId&&r.referenceId===prior.receiptId);
                });
                check(selected,'actual repeated fixed-stock source in second week '+JSON.stringify(reviewed.issuance.exercises.map(e=>({slot:e.identity.slotId,context:e.progressionContext,prior:priorBySlot.get(e.identity.slotId)?.progressionContext,review:repeatReviews.find(r=>r.slotId===e.identity.slotId)}))).slice(0,9000));
                repeatedSlot=selected.identity.slotId;
                const prior=priorBySlot.get(repeatedSlot),decision=repeatReviews.find(r=>r.slotId===repeatedSlot),ctx=selected.progressionContext;
                const priorRows=prior.sets,issued=reviewed.rows.filter(r=>r.identity.slotId===repeatedSlot&&r.kind==='working');
                const {reviewProgression}=await import('./double-progression.mjs');
                const canonical=reviewProgression({identity:selected.identity,prescription:ctx,progressionContext:ctx,loadingMode:'external_load',
                    asOf:reviewed.issuance.issuedAt,inventory:{kind:'exact',unit:'lb',loads:[20]},history:beforeRound.coachingReceipts});
                check(canonical.status==='progression_review'&&canonical.referenceId===prior.receiptId&&canonical.reason===decision.reason&&
                    canonical.targets.length===issued.length&&issued.every((r,i)=>r.target.load===20&&r.target.load===canonical.targets[i].load&&
                        r.target.reps===canonical.targets[i].reps&&r.target.rir===canonical.targets[i].rir)&&
                    priorRows.every(r=>r.status==='performed'&&r.load===20),'actual same-scope canonical rep continuity without recalibration '+JSON.stringify({decision,canonical,priorContext:prior.progressionContext,ctx}));
                if(same(prior.progressionContext,ctx)){
                    check(issued.every((r,i)=>r.target.reps===Math.max(ctx.reps[0],Math.min(ctx.reps[1],priorRows[i].reps+(priorRows[i].rir>ctx.rir?1:0)))),'exact unchanged-context rep continuity');
                    if(ctx.method==='dynamic')check(decision.positionDecisions?.length===issued.length&&decision.positionDecisions.every((d,i)=>d.observedLoad===20&&d.observedReps===priorRows[i].reps),'exact positional observations');
                }else{
                    check(decision.reason==='PRESCRIPTION_CHANGE_HOLD_VERIFIED_LOAD'&&issued.every(r=>r.target.reps===ctx.reps[0]&&r.target.rir===ctx.rir),'changed weekly prescription conservatively holds fixed load and exact new effort');
                }
                const exactSource={load:20,unit:'lb',previousContext:prior.progressionContext,currentContext:ctx,
                    actualSets:[...priorRows].sort((a,b)=>a.position-b.position).map(s=>({position:s.position,load:s.load,reps:s.reps,rir:s.rir}))};
                check(same(decision.fixedStockReference,exactSource),'exact fixed stock review source and effort contexts '+JSON.stringify(decision));
                repeatProof={slotId:repeatedSlot,method:ctx.method,decision:decision.reason,previousContext:prior.progressionContext,currentContext:ctx,priorReps:priorRows.map(r=>r.reps),issuedReps:issued.map(r=>r.target.reps),priorReceiptId:prior.receiptId};
                // Re-enter exact mounted Home path independently. No direct
                // preview is used as a substitute for the actual UI review.
                (await wait(()=>[...host.querySelectorAll('button')].find(b=>b.textContent==='Start workout'&&!b.disabled),'second week mounted review')).click();
                await wait(()=>host.querySelectorAll('[data-start-fixed-stock]').length===expectedSlots.length,'second week stock');await idle();
                const form=host.querySelector('[data-start-equipment-slot]').closest('form');
                for(const c of calibrations)form.elements.namedItem(c.slotId).value=String(c.load);
                form.requestSubmit();
                const actualStart=await wait(()=>[...host.querySelectorAll('button')].find(b=>b.textContent==='Start reviewed workout'&&!b.disabled),'second week actual mounted issuance');await idle();
                const explanation=host.querySelector('[data-prescription-explanation="'+repeatedSlot+'"]');explanation.open=true;
                check(explanation.querySelector('[data-issuance-reason]')?.dataset.issuanceReason===decision.reason&&explanation.textContent.includes('recorded performance exposure'),'actual mounted canonical decision and recorded source visible');
                const repeatedName=(await import('../modules/next-engine/exercise-db.js')).EXERCISES.find(x=>x.id===(selected.identity?.exerciseId??selected.exerciseId))?.name;
                check(repeatedName&&explanation.querySelector('summary')?.textContent.includes(repeatedName)&&
                    explanation.querySelector('[data-issuance-reason]')?.textContent.includes('Keep the verified weight; follow the new prescription.'),
                    'specific exercise explanation and readable weekly effort decision '+JSON.stringify({exercise:selected.identity?.exerciseId??selected.exerciseId,repeatedName,summary:explanation.querySelector('summary')?.textContent,reason:explanation.querySelector('[data-issuance-reason]')?.textContent}));
                const fixedReference=explanation.querySelector('[data-fixed-stock-reference]');
                const actualNodes=[...(fixedReference?.querySelectorAll('[data-fixed-stock-actual-position]')??[])];
                check(fixedReference?.textContent.includes('Single registered weight: 20 lb')&&
                    fixedReference.querySelector('[data-fixed-stock-effort]')?.textContent.includes('Current: '+ctx.reps.join('–')+' reps · '+ctx.rir+' RIR')&&
                    actualNodes.length===priorRows.length&&actualNodes.every((n,i)=>Number(n.dataset.fixedStockActualPosition)===exactSource.actualSets[i].position&&n.textContent.includes('Previous actual: 20 lb × '+exactSource.actualSets[i].reps)),
                    'actual mounted fixed stock, previous positional actuals and exact effort disclosure');
                if(decision.positionDecisions?.length){
                    const positionNodes=[...explanation.querySelectorAll('[data-position-decision]')];
                    check(positionNodes.length===issued.length&&positionNodes.every((n,i)=>n.dataset.positionReason===decision.positionDecisions[i].reason&&n.textContent.includes('Previous: 20 lb × '+priorRows[i].reps)),'actual positional decisions and prior evidence visible');
                }
                explanation.scrollIntoView({block:'start',behavior:'instant'});await capture('program-gallery-one-pair-repeat-progression');
                check(same(beforeRound,await store.read()),'second week mounted read-only review');actualStart.click();
            }else{
                check(repeatReviews.length===0,'different day slots are independent');
                check((await session.acceptStart()).status==='training_ready','actual scheduled day '+expectedDay+' issuance');
                unmount();mount();
            }
            await wait(()=>host.querySelector('[data-workout-exercise-heading]')&&host.querySelector('[data-row-id]'),'actual scheduled repeat logger');await idle();
            const activeRound=(await store.read()).activeWorkout;
            check(activeRound.issuance.dayId===expectedSession.dayId&&activeRound.issuance.weekId===onePairPlan.weeks[expectedWeek-1].id&&activeRound.rows.every(r=>r.target.load===20)&&
                activeRound.rows.filter(r=>r.kind==='working').length===expectedSession.exercises.reduce((n,e)=>n+e.sets,0),'actual round exact prescribed dose');
            for(let i=0;i<activeRound.rows.length;i++){
                const current=await store.read(),row=nextWorkoutFocusRow(current.activeWorkout);
                const ctx=activeRound.issuance.exercises.find(e=>e.identity.slotId===row.identity.slotId)?.progressionContext;
                // Reach the upper nominal range only on the repeated,
                // actual synthetic test slot, with the exact target RIR.
                await logOne(100000,step===3&&row.identity.slotId===repeatedSlot&&row.kind==='working'?{reps:ctx.reps[1],rir:ctx.rir}:null);
            }
            const round=await finish(),roundSnapshot=round.finishedWorkouts.find(w=>w.workoutId===activeRound.workoutId);
            const receipts=round.coachingReceipts.filter(r=>r.workoutId===activeRound.workoutId);
            check(roundSnapshot&&receipts.length===expectedSlots.length&&receipts.every(r=>r.sets.every(s=>s.load===20))&&same(round.finishedWorkouts.slice(0,-1),beforeRound.finishedWorkouts)&&same(round.coachingReceipts.filter(r=>r.workoutId!==activeRound.workoutId),beforeRound.coachingReceipts),'actual repeat receipts and immutable predecessors');
            if(step===3){
                const receipt=receipts.find(r=>r.identity.slotId===repeatedSlot),ctx=receipt.progressionContext;
                const {reviewProgression}=await import('./double-progression.mjs');
                const ceiling=reviewProgression({identity:receipt.identity,prescription:ctx,progressionContext:ctx,loadingMode:'external_load',asOf:receipt.completedAt+1,
                    inventory:{kind:'exact',unit:'lb',loads:[20]},history:round.coachingReceipts});
                check(ceiling.status==='progression_review'&&ceiling.referenceId===receipt.receiptId&&ceiling.targets.every(r=>r.load===20&&r.reps===ctx.reps[1])&&(ctx.method==='dynamic'?ceiling.evidence?.length===ctx.sets&&ceiling.evidence.every(d=>d.reason==='EQUIPMENT_MAXIMUM_REACHED'):ceiling.reason==='EQUIPMENT_MAXIMUM_REACHED'),'actual upper-range receipt holds fixed maximum without inventing stock '+JSON.stringify(ceiling));
                repeatProof={...repeatProof,maximumReps:ctx.reps[1],maximumRows:ceiling.targets.length,latestReceiptId:receipt.receiptId};
            }
            roundResults.push({week:expectedWeek,day:expectedDay,sets:receipts.reduce((n,r)=>n+r.sets.length,0),receiptCount:receipts.length,repeatProof});
        }
        const repeatedDone=await store.read();
        check(roundResults.length===3&&roundResults[2].repeatProof&&same(repeatedDone.finishedWorkouts.slice(0,firstWeekSource.finishedWorkouts.length),firstWeekSource.finishedWorkouts)&&same(repeatedDone.gymRegistry,firstWeekSource.gymRegistry)&&same(repeatedDone.freestyleRoutineEvents,firstWeekSource.freestyleRoutineEvents)&&same(repeatedDone.plans.find(p=>p.id===onePairPlan.id).weeks.map(w=>w.sessions),onePairPlan.weeks.map(w=>w.sessions)),'all four actual sessions, no changed prescriptions or previous history');
        unmount();store.close();await open();mount();await idle();check(same(repeatedDone,await store.read()),'fixed-stock progression cold replay');
        const onePairProgressionEvidence={actual:true,threeAdditionalSessions:true,dayIndependent:true,exactStock:true,actualRepeat:true,verifiedReceipt:true,noExtraCalibration:true,positionDisclosure:true,exactRepContinuity:true,actualUpperRange:true,maximumHeld:true,immutableHistory:true,coldReplay:true,roundResults};
        // Durable Hybrid commit after all existing actual workout tests.
        // A second mounted construction must reproduce the exact reviewed
        // roster, roles, effort and timing, not merely the weekly set count.
        await navigateTrainingPage(document,'Program');await idle();
        const previousHybridDraft=host.querySelector('.wpb-rewrite-draft-discard');
        if(previousHybridDraft){previousHybridDraft.open=true;(await wait(()=>[...previousHybridDraft.querySelectorAll('button')].find(b=>b.textContent==='Discard plan draft'&&!b.disabled),'discard explicit prior draft')).click();await idle();}
        await click('[data-gallery-open]');await wait(()=>host.querySelector('[data-gallery-count="12"]'),'hybrid commit gallery');await idle();
        await click('[data-gallery-use="PI-6S5M-C60F-ZR00-000F-2GC0-4W"]');await wait(()=>host.querySelector('.wpb-rewrite-builder'),'hybrid commit draft');await idle();
        await click('[data-builder-go-to="6"]');await wait(()=>host.querySelector('[data-builder-choice-details]'),'hybrid durable choices');await idle();
        const hybridAnchorDetails=host.querySelector('[data-builder-choice-details] details');
        check(hybridAnchorDetails,'explicit required lifts at final review');hybridAnchorDetails.open=true;hybridAnchorDetails.scrollIntoView({block:'center',behavior:'instant'});
        await capture('program-gallery-hybrid-anchor-disclosure');
        (await wait(()=>[...host.querySelectorAll('button')].find(b=>b.textContent==='Review new plan'&&!b.disabled),'review hybrid commit')).click();
        const hybridCommitReview=await wait(()=>host.querySelector('[data-settings-review]'),'hybrid commit review');await idle();
        check(same(readHybridRows([...hybridCommitReview.querySelectorAll('[data-reviewed-week-card]')]),hybridRows)&&same(repeatedDone,await store.read()),'independent exact mixed phase review, roles, prescriptions, timing and no writes');
        const secondHybridRoster=readGalleryRoster(hybridCommitReview);
        (await wait(()=>[...hybridCommitReview.querySelectorAll('button')].find(b=>b.textContent==='Apply reviewed plan'&&!b.disabled),'approve hybrid plan')).click();
        await wait(()=>!host.querySelector('[data-settings-review]')&&!host.querySelector('.wpb-rewrite-builder'),'hybrid saved');await idle();
        const hybridCommitted=await store.read(),hybridPlan=hybridCommitted.plans.find(p=>!repeatedDone.plans.some(s=>s.id===p.id));
        const authoredAnchors=[{dayId:'d1',exerciseId:'barbell_bench',sets:3,role:'primary_strength'},{dayId:'d2',exerciseId:'back_squat',sets:3,role:'primary_strength'}];
        const sameHybridDose=weeks=>weeks.length===4&&weeks.every((w,i)=>w.phase==='mixed_accumulation'&&w.audit.status==='pass'&&w.audit.workingSets===hybridTotals[i]&&w.audit.days.every(d=>d.seconds<=5400));
        check(hybridCommitted.plans.length===repeatedDone.plans.length+1&&hybridPlan&&same(durableRoster(hybridPlan.weeks),secondHybridRoster)&&sameHybridDose(hybridPlan.weeks)&&same(hybridPlan.preferences.anchors,authoredAnchors)&&hybridPlan.preferences.split==='ulppl'&&hybridPlan.preferences.days===5,'exact committed mixed phase, roster, anchors and audits');
        check(repeatedDone.plans.every(p=>same(p,hybridCommitted.plans.find(n=>n.id===p.id)))&&same(repeatedDone.finishedWorkouts,hybridCommitted.finishedWorkouts)&&same(repeatedDone.coachingReceipts,hybridCommitted.coachingReceipts)&&same(repeatedDone.freestyleRoutineEvents,hybridCommitted.freestyleRoutineEvents)&&same(repeatedDone.gymRegistry,hybridCommitted.gymRegistry),'hybrid commit only adds reviewed new plan');
        await capture('program-gallery-hybrid-committed');
        const hybridRecipe=await restoreSavedConstruction(hybridPlan,EXERCISES);
        check(hybridRecipe.status==='saved_construction_ready'&&hybridRecipe.construction.kind==='automatic'&&hybridRecipe.construction.input.phases.length===1&&hybridRecipe.construction.input.phases[0].phase==='mixed_accumulation'&&same(hybridRecipe.construction.input.phases[0].anchors,authoredAnchors),'persisted exact mixed phase and anchor recipe');
        const hybridReplay=planAutomaticCycle(hybridRecipe.construction.input);
        check(hybridReplay.status==='cycle_constructed_for_review'&&same(durableRoster(hybridReplay.proposal.weeks),secondHybridRoster)&&sameHybridDose(hybridReplay.proposal.weeks),'independent strict hybrid canonical reconstruction');
        unmount();store.close();await open();await session.select(hybridPlan.id);mount();await idle();check(same(hybridCommitted,await store.read()),'hybrid cold reopen exact');
        await navigateTrainingPage(document,'Program');await idle();
        for(const op of ['Optimize','Refresh']){
            const scope=await wait(()=>host.querySelector('[data-reconstruction-scope]'),'hybrid reconstruction scope');
            check(scope.querySelector('[data-reconstruction-selected-count]')?.textContent==='4','hybrid exact unissued scope');
            (await wait(()=>[...scope.querySelectorAll('button')].find(b=>b.textContent===op&&!b.disabled),'hybrid mounted '+op)).click();
            const hybridSets=hybridPlan.weeks.reduce((a,w)=>a+w.sessions.reduce((b,s)=>b+s.exercises.reduce((c,e)=>c+e.sets,0),0),0);
            const expected=op+': verified reconstruction of 4 weeks, 20 sessions and '+hybridSets+' working sets. Exact saved prescriptions and audits match. No changes saved.';
            const proof=await wait(()=>[...host.querySelectorAll('[role="status"]')].find(n=>n.textContent===expected),'actual hybrid '+op+' reconstruction evidence');await idle();
            check(!host.querySelector('[data-settings-review]')&&same(hybridCommitted,await store.read()),'actual hybrid '+op+' no writes');
            proof.scrollIntoView({block:'center',behavior:'instant'});await capture('program-gallery-hybrid-'+op.toLowerCase());
            const result=await controller.reviewPlan({operation:op.toLowerCase(),expectedWorkspaceRevision:hybridCommitted.revision,
                sourcePlanId:hybridPlan.id,expectedPlanRevision:hybridPlan.revision,targetPolicyVersion:hybridPlan.policyVersion,
                construction:hybridRecipe.construction,recordConstructionRecipe:true,scopeWeekIds:hybridPlan.weeks.map(w=>w.id)});
            const e=result.evidence;
            check(result.status==='operation_unchanged'&&e?.kind==='saved_automatic_recipe_reconstructed'&&e.operation===op.toLowerCase()&&
                e.exactExecutable===true&&e.exactAudit===true&&e.weeks===4&&e.sessions===20&&e.workingSets===hybridSets&&same(e.weekIds,hybridPlan.weeks.map(w=>w.id))&&
                same(e.equipment,hybridPlan.preferences.equipment)&&e.maximumSessionSeconds<=5400&&e.recipeFingerprint===await fingerprint(hybridPlan.constructionRecipe)&&same(hybridCommitted,await store.read()),'independent exact hybrid '+op+' evidence '+JSON.stringify(result).slice(0,1000));
        }
        const hybridCommitEvidence={actual:true,exactRepeatedReview:true,actualCommit:true,exactRoster:true,exactAnchors:true,exactAudits:true,canonicalRecipe:true,strictReconstruction:true,coldReplay:true,optimize:true,refresh:true,immutablePredecessors:true,weeks:4,sessions:20,workingSets:hybridTotals.reduce((a,b)=>a+b,0),weeklySets:hybridTotals};
        // Full first-week Hybrid execution. These are synthetic physical
        // stocks deliberately registered for the exact canonical movements.
        // No load assumption or inventory is added to a real athlete's gym.
        const hybridWeek=hybridPlan.weeks[0],hybridGymId='hybrid-test-gym';
        const plates=[{weight:45,pairs:2},{weight:25,pairs:1},{weight:10,pairs:1},{weight:5,pairs:1},{weight:2.5,pairs:1}];
        const stockSpecs={
            barbell:{inventory:{kind:'barbell',unit:'lb',barWeight:45,platePairs:plates},load:135,label:'Synthetic bar and plates'},
            dumbbell:{inventory:{kind:'exact',unit:'lb',loads:[10,15,20,25,30,35,40,45,50]},load:30,label:'Synthetic dumbbell rack'},
            cable:{inventory:{kind:'grid',unit:'lb',minimum:10,maximum:150,increment:5},load:50,label:'Synthetic cable stack'},
            machine:{inventory:{kind:'grid',unit:'lb',minimum:10,maximum:200,increment:5},load:50,label:'Synthetic machine stack'},
            smith:{inventory:{kind:'smith',unit:'lb',barWeight:15,platePairs:plates},load:65,label:'Synthetic Smith and plates'},
            leg_press:{inventory:{kind:'grid',unit:'lb',minimum:20,maximum:300,increment:10},load:90,label:'Synthetic leg press'},
            bands:{inventory:{kind:'exact',unit:'lb',loads:[10,20,30]},load:20,label:'Synthetic measured resistance'}
        };
        const stockByExercise=new Map();
        for(const exerciseId of new Set(hybridPlan.weeks.flatMap(w=>w.sessions.flatMap(s=>s.exercises.map(e=>e.exerciseId))))){
            const ex=EXERCISES.find(e=>e.id===exerciseId);
            check(ex&&!ex.flags.bodyweight,'exact loaded Hybrid movement '+exerciseId);
            const req=[ex.equipment,...(ex.equipmentAlternatives??[])].find(req=>Array.isArray(req)&&req.every(k=>hybridPlan.preferences.equipment.includes(k))&&req.some(k=>Object.hasOwn(stockSpecs,k)));
            check(req,'explicit eligible physical fixture '+exerciseId);
            const kind=['barbell','smith','leg_press','dumbbell','cable','machine','bands'].find(k=>req.includes(k));
            check(kind&&(!ex.flags.barbell||kind==='barbell'),'matching physical load convention '+exerciseId);
            stockByExercise.set(exerciseId,{kind,...stockSpecs[kind]});
        }
        const hybridGym={id:hybridGymId,label:'Hybrid synthetic full gym',active:true,equipment:[...hybridPlan.preferences.equipment],
            stocks:[...stockByExercise].map(([id,s])=>({id:'hybrid-stock-'+id,label:s.label,inventory:structuredClone(s.inventory)})),
            movements:[...stockByExercise].map(([id,s])=>({exerciseId:id,defaultId:'hybrid-'+id,variants:[{id:'hybrid-'+id,label:s.label,stockId:'hybrid-stock-'+id,active:true,attachments:['none'],defaultAttachmentId:'none'}]}))};
        const firstHybrid=hybridWeek.sessions[0],firstAnchor=firstHybrid.exercises.find(e=>e.exerciseId==='barbell_bench');
        check(firstAnchor&&stockByExercise.get('barbell_bench').kind==='barbell'&&stockByExercise.get('back_squat').kind==='barbell','two authentic synthetic barbell anchors');
        const missingHybrid=await controller.reviewGymBinding({slotId:firstAnchor.slotId,exerciseId:firstAnchor.exerciseId,gymId:hybridGymId});
        check(missingHybrid.status!=='gym_binding_ready'&&same(hybridCommitted,await store.read()),'missing hybrid gym refusal');
        const priorGyms=await controller.readGyms(),hybridGymRequest={operationId:'gallery-hybrid-physical-gym',expectedWorkspaceRevision:hybridCommitted.revision,expectedRegistryRevision:priorGyms.registry.revision,
            gyms:[...structuredClone(priorGyms.registry.gyms),hybridGym],defaultGymId:hybridGymId};
        const hybridGymReview=await controller.reviewGyms(hybridGymRequest);
        check(hybridGymReview.status==='gym_registry_review','review exact Hybrid physical stock');
        check((await controller.saveGyms({request:hybridGymRequest,review:hybridGymReview,approval:{accepted:true,fingerprint:hybridGymReview.approvalFingerprint}})).status==='gym_registry_update_ready','durable Hybrid physical registry');
        const hybridRegistered=await store.read();
        check(same(hybridRegistered.plans,hybridCommitted.plans)&&same(hybridRegistered.finishedWorkouts,hybridCommitted.finishedWorkouts)&&same(hybridRegistered.coachingReceipts,hybridCommitted.coachingReceipts),'registry change preserves existing plans and actuals');
        check((await controller.reviewGymBinding({slotId:firstAnchor.slotId,exerciseId:firstAnchor.exerciseId,gymId:hybridGymId,manualInventory:{kind:'exact',unit:'lb',loads:[140]}})).reason==='VERIFIED_STOCK_CANNOT_BE_OVERRIDDEN','registered barbell stock override refusal');
        const {resolveLoadInventory:resolveHybridInventory}=await import('./load-inventory.mjs');
        const {restoreWorkout:restoreHybridWorkout,workoutReceipts:deriveHybridReceipts}=await import('./session-runtime.mjs');
        const hybridResults=[];
        for(const [index,expectedSession] of hybridWeek.sessions.entries()){
            elapsed+=86400000;
            unmount();store.close();await open();await session.select(hybridPlan.id);mount();await idle();await navigateTrainingPage(document,'Home');await idle();
            const before=await store.read(),sc=await session.read(),workingSets=expectedSession.exercises.reduce((n,e)=>n+e.sets,0);
            check(sc.status==='training_screen_ready'&&sc.selectedPlanId===hybridPlan.id&&sc.view.nextSession.weekId===hybridWeek.id&&sc.view.nextSession.session.dayId===expectedSession.dayId,'exact next Hybrid scheduled day '+index);
            const game=await wait(()=>host.querySelector('[data-game-plan-working-sets]'),'Hybrid actual Home dose');
            check(Number(game.dataset.gamePlanWorkingSets)===workingSets,'exact Home scheduled dose');
            const bindings=await session.reviewEquipment({selections:[]});
            check(bindings.status==='screen_equipment_review'&&bindings.bindings.length===expectedSession.exercises.length&&bindings.bindings.every(b=>{
                const e=expectedSession.exercises.find(e=>e.slotId===b.slotId),s=stockByExercise.get(e?.exerciseId);
                return s&&b.review.status==='gym_binding_ready'&&b.review.binding.gymId===hybridGymId&&same(b.review.binding.inventory,s.inventory);
            }),'actual physical scope and inventory per slot');
            const calibrations=expectedSession.exercises.map(e=>({slotId:e.slotId,load:stockByExercise.get(e.exerciseId).load,...(e.prescription.strengthScheme?{kind:'initial_top_set'}:{})}));
            if(index===0){
                const refused=await session.reviewStart({workspaceRevision:sc.workspaceRevision,selections:[],calibrations:calibrations.map(c=>c.slotId===firstAnchor.slotId?{...c,load:136}:c)});
                check(refused.status!=='workout_start_review'&&same(before,await store.read()),'unregistered barbell calibration refusal');
            }
            const reviewed=await session.reviewStart({workspaceRevision:sc.workspaceRevision,selections:[],calibrations});
            check(reviewed.status==='workout_start_review'&&reviewed.reviews.every(r=>r.referenceId===null||r.referenceId===undefined)&&same(before,await store.read()),'new independent day reviewed without borrowed receipts '+index+' '+JSON.stringify(reviewed).slice(0,2500));
            const inStock=row=>{
                const s=stockByExercise.get(row.identity.exerciseId),inventory=resolveHybridInventory(s.inventory);
                return row.identity.gymId===hybridGymId&&row.identity.equipmentInstanceId==='hybrid-'+row.identity.exerciseId&&row.identity.attachmentId==='none'&&row.target.unit==='lb'&&inventory.loads.includes(Math.round(row.target.load*100));
            };
            check(reviewed.rows.every(inStock)&&reviewed.rows.filter(r=>r.kind==='working').length===workingSets,'all working and warmup rows use registered stock');
            const anchorExercise=index<2?expectedSession.exercises.find(e=>e.exerciseId===(index===0?'barbell_bench':'back_squat')):null;
            if(index<2){
                const issued=reviewed.issuance.exercises.find(e=>e.identity.slotId===anchorExercise?.slotId);
                check(anchorExercise?.prescription.role==='primary_strength'&&anchorExercise.sets===3&&issued?.role==='primary_strength'&&issued.targets.filter(t=>t.kind==='working').length===3&&issued.targets.some(t=>t.kind==='warmup')&&issued.targets.filter(t=>t.kind==='warmup').every(t=>t.load<135),'exact early strength anchor and real plate warmup');
            }else check(reviewed.issuance.exercises.every(e=>['hypertrophy_compound','hypertrophy_isolation'].includes(e.role)&&e.targets.every(t=>t.kind==='working')),'late days hypertrophy only');
            // Independently review the same targets via mounted Home for
            // all five days, then accept the actual mounted button.
            (await wait(()=>[...host.querySelectorAll('button')].find(b=>b.textContent==='Start workout'&&!b.disabled),'Hybrid mounted equipment review')).click();
            await wait(()=>host.querySelectorAll('[data-start-equipment-slot]').length===expectedSession.exercises.length,'Hybrid mounted physical binding');await idle();
            const equipmentRows=[...host.querySelectorAll('[data-start-equipment-slot]')];
            check(equipmentRows.every(r=>r.dataset.startEquipmentStatus==='gym_binding_ready'&&r.dataset.startEquipmentGym===hybridGymId),'mounted exact physical gym');
            const form=equipmentRows[0].closest('form');
            for(const c of calibrations)form.elements.namedItem(c.slotId).value=String(c.load);
            form.requestSubmit();
            const start=await wait(()=>[...host.querySelectorAll('button')].find(b=>b.textContent==='Start reviewed workout'&&!b.disabled),'Hybrid actual mounted issuance review');await idle();
            const preview=[...host.querySelectorAll('[data-preview-row]')];
            check(preview.length===reviewed.rows.length&&same(preview.map(r=>r.dataset.previewRow),reviewed.rows.map(r=>r.id))&&same(before,await store.read()),'actual mounted identical row identities, no writes');
            if(index===0||index===2){start.scrollIntoView({block:'center',behavior:'instant'});await capture('program-gallery-hybrid-day-'+(index+1)+'-issuance');}
            start.click();await wait(()=>host.querySelector('[data-workout-exercise-heading]')&&host.querySelector('[data-row-id]'),'actual Hybrid logger');await idle();
            const active=(await store.read()).activeWorkout;
            check(active.issuance.planId===hybridPlan.id&&active.issuance.weekId===hybridWeek.id&&active.issuance.dayId===expectedSession.dayId&&same(active.rows.map(r=>({id:r.id,target:r.issuedTarget,identity:r.identity})),reviewed.rows.map(r=>({id:r.id,target:r.target,identity:r.identity})))&&active.rows.every(inStock),'exact canonical issued targets and physical identity');
            check(host.querySelector('[data-workout-lineup-trigger]')&&host.querySelector('[data-workout-navigation]'),'original Hybrid logger');
            if(index===0||index===2)await capture('program-gallery-hybrid-day-'+(index+1)+'-logger');
            for(let i=0;i<active.rows.length;i++){
                const current=await store.read(),row=nextWorkoutFocusRow(current.activeWorkout);
                check(row,'pending actual Hybrid row');
                const saved=await logOne(300000,{reps:row.target.reps,rir:row.target.rir});
                if(index===0&&i===0){unmount();store.close();await open();mount();await wait(()=>host.querySelector('[data-workout-exercise-heading]'),'Hybrid cold active replay');await idle();check(same(saved,await store.read()),'exact active Hybrid cold replay');}
            }
            const done=await finish(),snapshot=done.finishedWorkouts.find(w=>w.workoutId===active.workoutId),receipts=done.coachingReceipts.filter(r=>r.workoutId===active.workoutId);
            const replay=restoreHybridWorkout(snapshot),derived=deriveHybridReceipts(replay.state);
            check(snapshot&&snapshot.rows.every(r=>r.status==='performed'&&same(Object.keys(r.actual??{}).sort(),r.issuedTarget.rir===null?['load','reps','rir','unit']:['load','reps','rir','rirSource','unit'])&&(r.issuedTarget.rir===null||r.actual.rirSource==='prefilled')&&['load','reps','rir','unit'].every(k=>r.actual[k]===r.issuedTarget[k]))&&replay.status==='session_ready'&&same(replay.state,snapshot)&&derived.status==='receipts_ready'&&same(derived.receipts,receipts)&&receipts.length===expectedSession.exercises.length&&receipts.reduce((n,r)=>n+r.sets.length,0)===workingSets,'exact actual completed sets and independently replayed receipts '+index+' '+JSON.stringify({actuals:snapshot?.rows.map(r=>({kind:r.kind,status:r.status,actual:r.actual,target:r.issuedTarget})),replayStatus:replay.status,replayEqual:same(replay.state,snapshot),receiptStatus:derived.status,receiptEqual:same(derived.receipts,receipts),receiptCount:receipts.length,expectedCount:expectedSession.exercises.length,workingSets}).slice(0,12000));
            check(same(derived.warmupReceipts,(done.warmupReceipts??[]).filter(r=>r.workoutId===active.workoutId))&&same(done.finishedWorkouts.slice(0,-1),before.finishedWorkouts)&&same(done.coachingReceipts.filter(r=>r.workoutId!==active.workoutId),before.coachingReceipts)&&same(done.gymRegistry,hybridRegistered.gymRegistry)&&same(done.freestyleRoutineEvents,before.freestyleRoutineEvents)&&same(done.plans.find(p=>p.id===hybridPlan.id).weeks.map(w=>w.sessions),hybridPlan.weeks.map(w=>w.sessions)),'exact warmups, preserved prescriptions, gym, routines and predecessor actuals');
            await click('[data-workout-completion-history]');await idle();
            const history=await wait(()=>host.querySelector('[data-history-workout="'+active.workoutId+'"]'),'Hybrid actual History');
            check(history.querySelectorAll('[data-history-row]').length===snapshot.rows.length,'all exact Hybrid recorded rows visible in History');
            const detail=history.querySelector('[data-history-recorded-rows]');check(detail,'Hybrid History disclosure');detail.open=true;
            if(index===0||index===2){detail.scrollIntoView({block:'start',behavior:'instant'});await capture('program-gallery-hybrid-day-'+(index+1)+'-history');}
            hybridResults.push({dayId:expectedSession.dayId,workingSets,warmupSets:snapshot.rows.filter(r=>r.kind==='warmup').length,receiptCount:receipts.length,anchor:anchorExercise?.exerciseId??null,anchorSets:anchorExercise?.sets??0});
        }
        const hybridExecuted=await store.read();
        check(hybridResults.length===5&&hybridResults.reduce((n,r)=>n+r.workingSets,0)===hybridTotals[0]&&hybridResults[0].anchor==='barbell_bench'&&hybridResults[1].anchor==='back_squat'&&hybridResults.slice(2).every(r=>r.anchor===null&&r.warmupSets===0)&&hybridExecuted.finishedWorkouts.length===hybridRegistered.finishedWorkouts.length+5,'exact actual full first week Hybrid');
        check(same(hybridExecuted.finishedWorkouts.slice(0,hybridRegistered.finishedWorkouts.length),hybridRegistered.finishedWorkouts)&&hybridRegistered.plans.filter(p=>p.id!==hybridPlan.id).every(p=>same(p,hybridExecuted.plans.find(q=>q.id===p.id))),'all other plans and preceding actuals unchanged');
        unmount();store.close();await open();mount();await idle();check(same(hybridExecuted,await store.read()),'full Hybrid week cold replay');
        const hybridExecutionEvidence={actual:true,missingGymRefused:true,physicalStock:true,overrideRefused:true,unregisteredRefused:true,exactHome:true,earlyStrength:true,realWarmups:true,lateHypertrophy:true,independentDays:true,readOnlyReview:true,exactIssuance:true,originalLogger:true,coldActiveReplay:true,actualCompletion:true,exactReceipts:true,history:true,immutablePredecessors:true,coldReplay:true,workouts:5,workingSets:hybridTotals[0],days:hybridResults};
        // Actual next-week continuity: the two early strength anchors and
        // the first later hypertrophy session must use the completed exact
        // same-day, same-equipment receipts, never another day's similar lift.
        async function completeHybridWeek(weekIndex){
        const week=hybridPlan.weeks[weekIndex],days=[];
        for(const [index,expectedSession] of week.sessions.entries()){
            elapsed+=86400000;
            unmount();store.close();await open();await session.select(hybridPlan.id);mount();await idle();await navigateTrainingPage(document,'Home');await idle();
            const before=await store.read(),sc=await session.read();
            check(sc.status==='training_screen_ready'&&sc.selectedPlanId===hybridPlan.id&&sc.view.nextSession.weekId===week.id&&sc.view.nextSession.session.dayId===expectedSession.dayId,'exact repeat-week Hybrid scheduled day '+index);
            const previousBySlot=new Map(before.coachingReceipts.filter(r=>r.planId===hybridPlan.id&&r.dayId===expectedSession.dayId&&r.identity.gymId===hybridGymId&&r.identity.attachmentId==='none'&&r.completed&&r.verified).sort((a,b)=>a.completedAt-b.completedAt).map(r=>[JSON.stringify([r.identity.slotId,r.identity.exerciseId,r.identity.equipmentInstanceId]),r]));
            const matching=e=>previousBySlot.get(JSON.stringify([e.slotId,e.exerciseId,'hybrid-'+e.exerciseId]));
            const calibrations=expectedSession.exercises.filter(e=>!matching(e)).map(e=>({slotId:e.slotId,load:stockByExercise.get(e.exerciseId).load,...(e.prescription.strengthScheme?{kind:'initial_top_set'}:{})}));
            const reviewed=await session.reviewStart({workspaceRevision:sc.workspaceRevision,selections:[],calibrations});
            check(reviewed.status==='workout_start_review'&&same(before,await store.read()),'actual next-week reviewed continuation '+index+' '+JSON.stringify(reviewed).slice(0,9000));
            const references=[];
            for(const e of expectedSession.exercises){
                const prior=matching(e),decision=reviewed.reviews.find(r=>r.slotId===e.slotId);
                const issued=reviewed.issuance.exercises.find(r=>r.identity.slotId===e.slotId);
                check(decision&&issued&&issued.identity.gymId===hybridGymId&&issued.identity.equipmentInstanceId==='hybrid-'+e.exerciseId&&issued.identity.attachmentId==='none','exact continuation physical scope');
                const working=reviewed.rows.filter(r=>r.identity.slotId===e.slotId&&r.kind==='working');
                const stock=resolveHybridInventory(stockByExercise.get(e.exerciseId).inventory);
                check(working.length===e.sets&&working.every(r=>r.target.unit==='lb'&&stock.loads.includes(Math.round(r.target.load*100))),'exact saved working dose and registered loads');
                if(prior){
                    check(decision.referenceId===prior.receiptId&&prior.verified===true&&prior.completed===true&&prior.sets.every(s=>s.status==='performed'),'same-day exact completed predecessor '+JSON.stringify({decision,prior}).slice(0,6000));
                    const proof=decision.performanceReference;
                    const actualSets=[...prior.sets].sort((a,b)=>a.position-b.position).map(s=>({position:s.position,load:s.load,reps:s.reps,rir:s.rir,...(s.strengthSetKind?{strengthSetKind:s.strengthSetKind}:{})}));
                    check(proof&&proof.receiptId===prior.receiptId&&proof.completedAt===prior.completedAt&&proof.unit===prior.unit&&proof.previousKind===(prior.strengthScheme?'top_backoff':'ordinary')&&same(proof.previousPrescription,prior.strengthScheme??prior.progressionContext)&&same(proof.actualSets,actualSets),'exact prior prescription and every actual working set '+JSON.stringify({proof,prior}).slice(0,6000));
                    references.push({slotId:e.slotId,exerciseId:e.exerciseId,role:issued.role,reason:decision.reason,receiptId:prior.receiptId,previous:actualSets,current:working.map(r=>({position:r.position,load:r.target.load,reps:r.target.reps,rir:r.target.rir,...(r.target.strengthSetKind?{strengthSetKind:r.target.strengthSetKind}:{})}))});
                }else check(!decision.referenceId&&!decision.performanceReference,'new slot cannot borrow history from another day');
            }
            const anchorId=index===0?'barbell_bench':index===1?'back_squat':null;
            if(anchorId)check(references.some(r=>r.exerciseId===anchorId&&r.role==='primary_strength'&&r.previous.length===3&&r.current.length===3),'actual repeated strength anchor with exact three prior/current working sets');
            else check(references.some(r=>['hypertrophy_compound','hypertrophy_isolation'].includes(r.role)),'actual repeated later hypertrophy source');
            (await wait(()=>[...host.querySelectorAll('button')].find(b=>b.textContent==='Start workout'&&!b.disabled),'repeat-week mounted review')).click();
            await wait(()=>host.querySelectorAll('[data-start-equipment-slot]').length===expectedSession.exercises.length,'repeat-week mounted physical scope');await idle();
            const form=host.querySelector('[data-start-equipment-slot]').closest('form');
            for(const c of calibrations)form.elements.namedItem(c.slotId).value=String(c.load);
            form.requestSubmit();
            const start=await wait(()=>[...host.querySelectorAll('button')].find(b=>b.textContent==='Start reviewed workout'&&!b.disabled),'repeat-week actual reviewed issuance');await idle();
            check(same([...host.querySelectorAll('[data-preview-row]')].map(n=>n.dataset.previewRow),reviewed.rows.map(r=>r.id))&&same(before,await store.read()),'independent mounted review exact identities and no writes');
            const selected=anchorId?references.find(r=>r.exerciseId===anchorId):references.find(r=>r.role==='hypertrophy_isolation')??references[0];
            for(const source of references){
                const details=host.querySelector('[data-prescription-explanation="'+source.slotId+'"]');
                check(details,'named actual explanation');details.open=true;
                const block=details.querySelector('[data-performance-reference]');
                const nodes=[...(block?.querySelectorAll('[data-performance-reference-position]')??[])];
                check(block&&nodes.length===source.previous.length&&nodes.every((n,i)=>{
                    const p=source.previous[i],name=p.strengthSetKind==='top'?'Top set':p.strengthSetKind==='backoff'?'Back-off set '+p.position:'Set '+p.position;
                    return Number(n.dataset.performanceReferencePosition)===p.position&&n.textContent===name+' · '+p.load+(priorMovementMode(EXERCISES.find(e=>e.id===source.exerciseId))==='external_load'?' lb nominal resistance × ':' lb × ')+p.reps+(p.rir===null?'':' @ '+p.rir+' RIR');
                })&&details.querySelector('[data-issuance-reason]')?.dataset.issuanceReason===source.reason,'mounted exact previous actual rows and canonical reason '+JSON.stringify({exerciseId:source.exerciseId,reason:source.reason,expected:source.previous,actual:nodes.map(n=>n.textContent)}));
                verifyChangedPrescription(details,source);
                if(source.slotId!==selected.slotId)details.open=false;
            }
            host.querySelector('[data-prescription-explanation="'+selected.slotId+'"]').scrollIntoView({block:'start',behavior:'instant'});
            await capture('program-gallery-hybrid-week'+(weekIndex+1)+'-day-'+(index+1)+'-prior-actuals');
            start.click();await wait(()=>host.querySelector('[data-workout-exercise-heading]')&&host.querySelector('[data-row-id]'),'actual repeat-week Hybrid logger');await idle();
            const active=(await store.read()).activeWorkout;
            check(active.issuance.weekId===week.id&&active.issuance.dayId===expectedSession.dayId&&same(active.rows.map(r=>({id:r.id,target:r.issuedTarget,identity:r.identity})),reviewed.rows.map(r=>({id:r.id,target:r.target,identity:r.identity}))),'actual issued reviewed repeat rows');
            for(let i=0;i<active.rows.length;i++){
                const row=nextWorkoutFocusRow((await store.read()).activeWorkout);
                const saved=await logOne(300000,{reps:row.target.reps,rir:row.target.rir});
                if(index===1&&i===0){unmount();store.close();await open();mount();await wait(()=>host.querySelector('[data-workout-exercise-heading]'),'repeat-week active cold replay');await idle();check(same(saved,await store.read()),'exact cold active repeat');}
            }
            const done=await finish(),snapshot=done.finishedWorkouts.find(w=>w.workoutId===active.workoutId),receipts=done.coachingReceipts.filter(r=>r.workoutId===active.workoutId);
            const replay=restoreHybridWorkout(snapshot),derived=deriveHybridReceipts(replay.state);
            check(snapshot&&snapshot.rows.every(r=>r.status==='performed'&&['load','reps','rir','unit'].every(k=>r.actual[k]===r.issuedTarget[k]))&&replay.status==='session_ready'&&same(replay.state,snapshot)&&derived.status==='receipts_ready'&&same(derived.receipts,receipts)&&same(derived.warmupReceipts,(done.warmupReceipts??[]).filter(r=>r.workoutId===active.workoutId)),'exact completed repeated working and warmup receipts');
            check(same(done.finishedWorkouts.slice(0,-1),before.finishedWorkouts)&&same(done.coachingReceipts.filter(r=>r.workoutId!==active.workoutId),before.coachingReceipts)&&same(done.gymRegistry,hybridExecuted.gymRegistry)&&same(done.plans.find(p=>p.id===hybridPlan.id).weeks.map(w=>w.sessions),hybridPlan.weeks.map(w=>w.sessions)),'immutable prior actuals and saved prescriptions after repeat');
            await click('[data-workout-completion-history]');await idle();
            const history=await wait(()=>host.querySelector('[data-history-workout="'+active.workoutId+'"]'),'actual Hybrid History');
            check(history.querySelectorAll('[data-history-row]').length===snapshot.rows.length,'complete original Hybrid History rows');
            if(index===0){history.querySelector('[data-history-recorded-rows]').open=true;history.scrollIntoView({block:'start',behavior:'instant'});await capture('program-gallery-hybrid-week'+(weekIndex+1)+'-history');}
            days.push({dayId:expectedSession.dayId,workingSets:receipts.reduce((n,r)=>n+r.sets.length,0),receiptCount:receipts.length,calibrations:calibrations.length,references,anchor:anchorId});
        }
        return days;
        }
        const hybridProgressDays=await completeHybridWeek(1);
        const hybridRepeated=await store.read();
        check(hybridRepeated.finishedWorkouts.length===hybridExecuted.finishedWorkouts.length+5&&same(hybridRepeated.finishedWorkouts.slice(0,hybridExecuted.finishedWorkouts.length),hybridExecuted.finishedWorkouts)&&hybridExecuted.plans.filter(p=>p.id!==hybridPlan.id).every(p=>same(p,hybridRepeated.plans.find(q=>q.id===p.id))),'five further actual workouts and every other plan immutable');
        unmount();store.close();await open();mount();await idle();check(same(hybridRepeated,await store.read()),'actual repeat cold replay');
        const nextHybrid=await session.read();
        check(hybridProgressDays.reduce((sum,day)=>sum+day.workingSets,0)===hybridTotals[1]&&nextHybrid.view.nextSession.weekId===hybridPlan.weeks[2].id&&nextHybrid.view.nextSession.session.dayId==='d1','complete second Hybrid week and exact next scheduled day');
        const hybridProgressionEvidence={actual:true,exactSameDay:true,exactPhysicalScope:true,knownReceipts:true,newSlotIsolation:true,earlyStrength:true,lateHypertrophy:true,priorActualDisclosure:true,priorPrescriptionDisclosure:true,canonicalMountedReview:true,readOnly:true,exactIssuance:true,actualCompletion:true,exactReceipts:true,immutablePredecessors:true,coldActiveReplay:true,coldReplay:true,workouts:5,days:hybridProgressDays};
        const finalHybridDays=[...await completeHybridWeek(2),...await completeHybridWeek(3)];
        const hybridFinal=await store.read(),completedHybrid=hybridFinal.plans.find(p=>p.id===hybridPlan.id);
        const {calendarToday:hybridCalendar}=await import('./training-calendar.mjs');
        const hybridReceipts=hybridFinal.coachingReceipts.filter(r=>r.planId===hybridPlan.id),hybridActuals=hybridFinal.finishedWorkouts.filter(w=>w.issuance.planId===hybridPlan.id);
        check(finalHybridDays.length===10&&finalHybridDays.reduce((n,d)=>n+d.workingSets,0)===hybridTotals[2]+hybridTotals[3]&&hybridActuals.length===20&&
            hybridReceipts.reduce((n,r)=>n+r.sets.length,0)===hybridTotals.reduce((a,b)=>a+b,0)&&completedHybrid.weeks.every(w=>w.status==='completed')&&
            same(completedHybrid.weeks.map(w=>w.sessions),hybridPlan.weeks.map(w=>w.sessions))&&same(completedHybrid.constructionRecipe,hybridPlan.constructionRecipe)&&
            same(hybridFinal.finishedWorkouts.slice(0,hybridRepeated.finishedWorkouts.length),hybridRepeated.finishedWorkouts)&&
            same(hybridFinal.coachingReceipts.slice(0,hybridRepeated.coachingReceipts.length),hybridRepeated.coachingReceipts)&&
            hybridRepeated.plans.filter(p=>p.id!==hybridPlan.id).every(p=>same(p,hybridFinal.plans.find(q=>q.id===p.id)))&&
            hybridCalendar(completedHybrid,new Date(clock().wallMs).toISOString().slice(0,10)).next===null,'complete actual Hybrid cycle and terminal calendar');
        unmount();store.close();await open();await session.select(hybridPlan.id);mount();await idle();await navigateTrainingPage(document,'Home');await idle();
        check(same(hybridFinal,await store.read())&&(await session.read()).view.nextSession===null,'complete Hybrid cold terminal reopen');
        await capture('program-gallery-hybrid-terminal');
        const hybridFullCycleEvidence={actual:true,mountedWorkouts:20,workingSets:hybridTotals.reduce((a,b)=>a+b,0),totalReceipts:hybridReceipts.length,finalWeeksWorkingSets:hybridTotals[2]+hybridTotals[3],terminalCalendar:true,coldReplay:true,exactPrior:true,exactStock:true,immutable:true,weeklySets:hybridTotals};
        // Source-audited four-day PHUL starter; mounted review, cancellation,
        // independent repeat, durable consent and strict reconstruction.
        await navigateTrainingPage(document,'Program');await idle();
        const phulDraft=host.querySelector('.wpb-rewrite-draft-discard');
        if(phulDraft){phulDraft.open=true;(await wait(()=>[...phulDraft.querySelectorAll('button')].find(b=>b.textContent==='Discard plan draft'&&!b.disabled),'discard prior explicit draft')).click();await idle();}
        await click('[data-gallery-open]');await wait(()=>host.querySelector('[data-gallery-count="12"]'),'PHUL gallery');await idle();
        const phulEntry=host.querySelector('[data-gallery-entry="PI-6SCM-C60F-ZR00-000E-2970-D0"]');
        check(phulEntry?.querySelector('[data-gallery-phul]')?.textContent.includes('Day 1 bench press and barbell row; Day 2 back squat and Romanian deadlift')&&phulEntry.textContent.includes('4 weeks Strength + hypertrophy'),'exact source identity and transparent new PHUL intent');
        await click('[data-gallery-use="PI-6SCM-C60F-ZR00-000E-2970-D0"]');
        const phulBuilder=await wait(()=>host.querySelector('.wpb-rewrite-builder'),'editable PHUL draft');await idle();
        const phulValue=title=>[...phulBuilder.querySelectorAll('label')].find(l=>l.firstChild?.textContent===title)?.querySelector('input,select')?.value;
        check(phulValue('Plan name')==='PHUL — power & hypertrophy'&&phulValue('Weekly split')==='upper_lower'&&phulValue('Days per week')==='4'&&phulValue('Maximum minutes per workout')==='90','exact editable PHUL choices');
        await click('[data-builder-go-to="6"]');await wait(()=>host.querySelector('[data-builder-choice-details]'),'PHUL final choices');await idle();
        const phulChoices=host.querySelector('[data-builder-choice-details]');
        const phulBlocks=[...phulChoices.querySelectorAll('.wpb-builder-review-blocks > li')];
        const phulLiftRows=[...phulChoices.querySelectorAll('[data-builder-review-section="4"] details li')].map(li=>li.textContent);
        check(phulBlocks.length===1&&phulBlocks[0].querySelector('strong')?.textContent==='Strength + hypertrophy'&&phulBlocks[0].querySelector('span')?.textContent==='4 weeks'&&phulLiftRows.length===4&&['d1 · Barbell Bench · 3 sets','d1 · Barbell Row · 3 sets','d2 · Back Squat · 3 sets','d2 · Rdl · 3 sets'].every(s=>phulLiftRows.some(t=>t===s||t.startsWith(s+' · '))),'exact reviewed choices and early required lifts');
        const phulDetails=phulChoices.querySelector('details');check(phulDetails,'PHUL detailed choices');phulDetails.open=true;phulDetails.scrollIntoView({block:'center',behavior:'instant'});await capture('program-gallery-phul-choices');
        const reviewPhul=async()=>{
            (await wait(()=>[...host.querySelectorAll('button')].find(b=>b.textContent==='Review new plan'&&!b.disabled),'construct PHUL')).click();
            await wait(()=>host.querySelector('[data-settings-review]')||host.querySelector('[data-builder-review-refusal]'),'PHUL actual construction');await idle();
            const panel=host.querySelector('[data-settings-review]');check(panel,'PHUL must construct, not refuse '+host.querySelector('[data-builder-review-refusal]')?.textContent);return panel;
        };
        const firstPhul=await reviewPhul(),phulWeeks=[...firstPhul.querySelectorAll('[data-reviewed-week-card]')],phulRows=readHybridRows(phulWeeks);
        const phulAnchors=[{dayId:'d1',exerciseId:'barbell_bench',sets:3,role:'primary_strength'},{dayId:'d1',exerciseId:'barbell_row',sets:3,role:'secondary_strength'},{dayId:'d2',exerciseId:'back_squat',sets:3,role:'primary_strength'},{dayId:'d2',exerciseId:'rdl',sets:3,role:'secondary_strength'}];
        const sortAnchors=a=>[...a].sort((a,b)=>(a.dayId+a.exerciseId).localeCompare(b.dayId+b.exerciseId));
        check(phulWeeks.length===4&&phulWeeks.every(w=>w.querySelector('h3')?.textContent.includes('Strength + hypertrophy'))&&phulRows.every(d=>d.map(x=>x.dayId).join(',')==='d1,d2,d3,d4'),'four mixed-phase weeks, four stable days');
        check(phulRows.every(days=>same(sortAnchors(days.flatMap(d=>d.slots.filter(s=>s.role.endsWith('_strength')).map(s=>({dayId:d.dayId,exerciseId:s.id,sets:s.sets,role:s.role})))),sortAnchors(phulAnchors))&&days.slice(2).every(d=>d.slots.length&&d.slots.every(s=>['hypertrophy_compound','hypertrophy_isolation'].includes(s.role)))),'exact four strength anchors and late hypertrophy');
        check(phulRows.every(days=>days.every(d=>Number.isFinite(d.minutes)&&d.minutes<=90&&d.slots.every(s=>s.sets>=2&&EXERCISES.some(e=>e.id===s.id&&!e.flags.bodyweight)))),'canonical IDs, productive sets and audited time');
        const phulTotals=phulRows.map(days=>days.reduce((n,d)=>n+d.slots.reduce((m,s)=>m+s.sets,0),0));
        check(same(phulTotals,[87,90,90,90])&&same(hybridFinal,await store.read()),'exact source audited volume and read-only review');
        firstPhul.querySelector('[data-reviewed-week]')?.setAttribute('open','');firstPhul.querySelector('[data-reviewed-week-card]')?.scrollIntoView({block:'start',behavior:'instant'});await capture('program-gallery-phul-review');
        (await wait(()=>[...firstPhul.querySelectorAll('button')].find(b=>b.textContent==='Cancel review'&&!b.disabled),'cancel PHUL review')).click();
        await wait(()=>!host.querySelector('[data-settings-review]')&&host.querySelector('.wpb-rewrite-builder'),'PHUL editable draft retained');await idle();
        check(same(hybridFinal,await store.read()),'PHUL cancellation immutable');
        const secondPhul=await reviewPhul(),phulRoster=readGalleryRoster(secondPhul);
        check(same(readHybridRows([...secondPhul.querySelectorAll('[data-reviewed-week-card]')]),phulRows)&&same(hybridFinal,await store.read()),'independent exact repeated PHUL review');
        (await wait(()=>[...secondPhul.querySelectorAll('button')].find(b=>b.textContent==='Apply reviewed plan'&&!b.disabled),'approve PHUL plan')).click();
        await wait(()=>!host.querySelector('[data-settings-review]')&&!host.querySelector('.wpb-rewrite-builder'),'PHUL saved');await idle();
        const phulSaved=await store.read(),phulPlan=phulSaved.plans.find(p=>!hybridFinal.plans.some(s=>s.id===p.id));
        const exactPhulWeeks=weeks=>weeks.length===4&&weeks.every((w,i)=>w.phase==='mixed_accumulation'&&w.audit.status==='pass'&&w.audit.workingSets===phulTotals[i]&&w.audit.days.every(d=>d.seconds<=5400));
        check(phulPlan&&phulSaved.plans.length===hybridFinal.plans.length+1&&same(durableRoster(phulPlan.weeks),phulRoster)&&exactPhulWeeks(phulPlan.weeks)&&same(phulPlan.preferences.anchors,phulAnchors)&&phulPlan.preferences.split==='upper_lower'&&phulPlan.preferences.days===4,'exact durable PHUL program and anchors');
        check(hybridFinal.plans.every(p=>same(p,phulSaved.plans.find(q=>q.id===p.id)))&&same(hybridFinal.finishedWorkouts,phulSaved.finishedWorkouts)&&same(hybridFinal.coachingReceipts,phulSaved.coachingReceipts)&&same(hybridFinal.freestyleRoutineEvents,phulSaved.freestyleRoutineEvents)&&same(hybridFinal.gymRegistry,phulSaved.gymRegistry),'only new PHUL plan added');
        await capture('program-gallery-phul-committed');
        const phulRecipe=await restoreSavedConstruction(phulPlan,EXERCISES);
        check(phulRecipe.status==='saved_construction_ready'&&phulRecipe.construction.kind==='automatic'&&same(phulRecipe.construction.input.phases[0].anchors,phulAnchors),'exact persisted PHUL recipe');
        const phulReplay=planAutomaticCycle(phulRecipe.construction.input);
        check(phulReplay.status==='cycle_constructed_for_review'&&same(durableRoster(phulReplay.proposal.weeks),phulRoster)&&exactPhulWeeks(phulReplay.proposal.weeks),'strict independent PHUL reconstruction');
        unmount();store.close();await open();await session.select(phulPlan.id);mount();await idle();check(same(phulSaved,await store.read()),'PHUL cold reopen');
        await navigateTrainingPage(document,'Program');await idle();
        for(const op of ['Optimize','Refresh']){
            const scope=await wait(()=>host.querySelector('[data-reconstruction-scope]'),'PHUL reconstruction scope');
            check(scope.querySelector('[data-reconstruction-selected-count]')?.textContent==='4','exact PHUL scope');
            (await wait(()=>[...scope.querySelectorAll('button')].find(b=>b.textContent===op&&!b.disabled),'mounted PHUL '+op)).click();
            const expected=op+': verified reconstruction of 4 weeks, 16 sessions and 357 working sets. Exact saved prescriptions and audits match. No changes saved.';
            const proof=await wait(()=>[...host.querySelectorAll('[role="status"]')].find(n=>n.textContent===expected),'actual PHUL '+op+' proof');await idle();
            check(!host.querySelector('[data-settings-review]')&&same(phulSaved,await store.read()),'PHUL no writes');proof.scrollIntoView({block:'center',behavior:'instant'});await capture('program-gallery-phul-'+op.toLowerCase());
            const result=await controller.reviewPlan({operation:op.toLowerCase(),expectedWorkspaceRevision:phulSaved.revision,sourcePlanId:phulPlan.id,expectedPlanRevision:phulPlan.revision,targetPolicyVersion:phulPlan.policyVersion,construction:phulRecipe.construction,recordConstructionRecipe:true,scopeWeekIds:phulPlan.weeks.map(w=>w.id)});
            const e=result.evidence;
            check(result.status==='operation_unchanged'&&e?.kind==='saved_automatic_recipe_reconstructed'&&e.operation===op.toLowerCase()&&e.exactExecutable===true&&e.exactAudit===true&&e.weeks===4&&e.sessions===16&&e.workingSets===357&&same(e.weekIds,phulPlan.weeks.map(w=>w.id))&&same(e.equipment,phulPlan.preferences.equipment)&&e.maximumSessionSeconds<=5400&&e.recipeFingerprint===await fingerprint(phulPlan.constructionRecipe)&&same(phulSaved,await store.read()),'independent exact PHUL '+op+' evidence');
        }
        const phulEvidence={actual:true,exactIdentity:true,editableChoices:true,canonicalReview:true,earlyAnchors:true,lateHypertrophy:true,productiveSets:true,timeCap:true,cancel:true,exactRepeatedReview:true,actualCommit:true,exactRoster:true,canonicalRecipe:true,strictReconstruction:true,coldReplay:true,optimize:true,refresh:true,immutablePredecessors:true,weeks:4,sessions:16,workingSets:336,weeklySets:phulTotals};
        // Complete the actual first PHUL week using a separate registered
        // synthetic gym. Both primary and secondary strength anchors use
        // the real plate inventory. Never infer a real athlete's load.
        const phulWeek=phulPlan.weeks[0],phulGymId='phul-test-gym',phulStock=new Map();
        for(const exerciseId of new Set(phulPlan.weeks.flatMap(w=>w.sessions.flatMap(s=>s.exercises.map(e=>e.exerciseId))))){
            const ex=EXERCISES.find(e=>e.id===exerciseId);
            check(ex&&!ex.flags.bodyweight,'exact PHUL loaded movement');
            const req=[ex.equipment,...(ex.equipmentAlternatives??[])].find(req=>Array.isArray(req)&&req.every(k=>phulPlan.preferences.equipment.includes(k))&&req.some(k=>Object.hasOwn(stockSpecs,k)));
            check(req,'PHUL physical fixture exists '+exerciseId);
            const kind=['barbell','smith','leg_press','dumbbell','cable','machine','bands'].find(k=>req.includes(k));
            check(kind&&(!ex.flags.barbell||kind==='barbell'),'exact PHUL loading convention');
            phulStock.set(exerciseId,{kind,...stockSpecs[kind]});
        }
        const phulGym={id:phulGymId,label:'PHUL synthetic full gym',active:true,equipment:[...phulPlan.preferences.equipment],
            stocks:[...phulStock].map(([id,s])=>({id:'phul-stock-'+id,label:s.label,inventory:structuredClone(s.inventory)})),
            movements:[...phulStock].map(([id,s])=>({exerciseId:id,defaultId:'phul-'+id,variants:[{id:'phul-'+id,label:s.label,stockId:'phul-stock-'+id,active:true,attachments:['none'],defaultAttachmentId:'none'}]}))};
        check(phulAnchors.every(a=>phulStock.get(a.exerciseId)?.kind==='barbell'),'all four strength anchors have actual bar and plates');
        const firstPhulAnchor=phulWeek.sessions[0].exercises.find(e=>e.exerciseId==='barbell_bench');
        check((await controller.reviewGymBinding({slotId:firstPhulAnchor.slotId,exerciseId:firstPhulAnchor.exerciseId,gymId:phulGymId})).status!=='gym_binding_ready'&&same(phulSaved,await store.read()),'missing PHUL gym refusal');
        const phulPriorGyms=await controller.readGyms(),phulGymRequest={operationId:'gallery-phul-physical-gym',expectedWorkspaceRevision:phulSaved.revision,expectedRegistryRevision:phulPriorGyms.registry.revision,
            gyms:[...structuredClone(phulPriorGyms.registry.gyms),phulGym],defaultGymId:phulGymId};
        const phulGymReview=await controller.reviewGyms(phulGymRequest);
        check(phulGymReview.status==='gym_registry_review'&&(await controller.saveGyms({request:phulGymRequest,review:phulGymReview,approval:{accepted:true,fingerprint:phulGymReview.approvalFingerprint}})).status==='gym_registry_update_ready','durable PHUL registry');
        const phulRegistered=await store.read();
        check(same(phulRegistered.plans,phulSaved.plans)&&same(phulRegistered.finishedWorkouts,phulSaved.finishedWorkouts)&&same(phulRegistered.coachingReceipts,phulSaved.coachingReceipts),'PHUL registry preserves previous plans and actuals');
        check((await controller.reviewGymBinding({slotId:firstPhulAnchor.slotId,exerciseId:firstPhulAnchor.exerciseId,gymId:phulGymId,manualInventory:{kind:'exact',unit:'lb',loads:[136]}})).reason==='VERIFIED_STOCK_CANNOT_BE_OVERRIDDEN','verified plate stock cannot be overridden');
        const phulExecutionDays=[];
        for(const [index,expectedSession] of phulWeek.sessions.entries()){
            elapsed+=86400000;
            unmount();store.close();await open();await session.select(phulPlan.id);mount();await idle();await navigateTrainingPage(document,'Home');await idle();
            const before=await store.read(),sc=await session.read(),workingSets=expectedSession.exercises.reduce((n,e)=>n+e.sets,0);
            check(sc.status==='training_screen_ready'&&sc.selectedPlanId===phulPlan.id&&sc.view.nextSession.weekId===phulWeek.id&&sc.view.nextSession.session.dayId===expectedSession.dayId,'exact next PHUL day');
            const game=await wait(()=>host.querySelector('[data-game-plan-working-sets]'),'PHUL Home dose');
            check(Number(game.dataset.gamePlanWorkingSets)===workingSets,'exact PHUL Home sets');
            const bindings=await session.reviewEquipment({selections:[]});
            check(bindings.status==='screen_equipment_review'&&bindings.bindings.length===expectedSession.exercises.length&&bindings.bindings.every(b=>{
                const e=expectedSession.exercises.find(e=>e.slotId===b.slotId),s=phulStock.get(e?.exerciseId);
                return s&&b.review.status==='gym_binding_ready'&&b.review.binding.gymId===phulGymId&&same(b.review.binding.inventory,s.inventory);
            }),'exact PHUL physical bindings');
            const calibrations=expectedSession.exercises.map(e=>({slotId:e.slotId,load:phulStock.get(e.exerciseId).load,...(e.prescription.strengthScheme?{kind:'initial_top_set'}:{})}));
            if(index===0){
                const bad=await session.reviewStart({workspaceRevision:sc.workspaceRevision,selections:[],calibrations:calibrations.map(c=>c.slotId===firstPhulAnchor.slotId?{...c,load:136}:c)});
                check(bad.status!=='workout_start_review'&&same(before,await store.read()),'unregistered PHUL barbell load refusal');
            }
            const reviewed=await session.reviewStart({workspaceRevision:sc.workspaceRevision,selections:[],calibrations});
            check(reviewed.status==='workout_start_review'&&reviewed.reviews.every(r=>r.referenceId===null||r.referenceId===undefined)&&same(before,await store.read()),'new PHUL day cannot borrow previous plan or day receipts '+JSON.stringify(reviewed).slice(0,4000));
            const inStock=row=>{
                const s=phulStock.get(row.identity.exerciseId),inventory=resolveHybridInventory(s.inventory);
                return row.identity.gymId===phulGymId&&row.identity.equipmentInstanceId==='phul-'+row.identity.exerciseId&&row.identity.attachmentId==='none'&&row.target.unit==='lb'&&inventory.loads.includes(Math.round(row.target.load*100));
            };
            check(reviewed.rows.every(inStock)&&reviewed.rows.filter(r=>r.kind==='working').length===workingSets,'all PHUL targets use actual registered stock');
            const dayAnchors=phulAnchors.filter(a=>a.dayId===expectedSession.dayId),issuedAnchors=reviewed.issuance.exercises.filter(e=>e.role.endsWith('_strength'));
            check(issuedAnchors.length===dayAnchors.length,'exact strength exposure count');
            const anchorEvidence=[];
            for(const a of dayAnchors){
                const issued=issuedAnchors.find(e=>e.identity.exerciseId===a.exerciseId&&e.role===a.role);
                const work=issued?.targets.filter(t=>t.kind==='working')??[],warm=issued?.targets.filter(t=>t.kind==='warmup')??[];
                check(work.length===3&&work.every(t=>t.load===135)&&warm.length===(a.role==='primary_strength'?3:2)&&warm.every(t=>t.load<135),'exact primary/secondary working and warmup targets '+JSON.stringify({a,work,warm}));
                anchorEvidence.push({exerciseId:a.exerciseId,role:a.role,workingSets:work.length,warmups:warm.map(t=>t.load)});
            }
            if(index>=2)check(reviewed.issuance.exercises.every(e=>['hypertrophy_compound','hypertrophy_isolation'].includes(e.role)&&e.targets.every(t=>t.kind==='working')),'two later PHUL hypertrophy days');
            (await wait(()=>[...host.querySelectorAll('button')].find(b=>b.textContent==='Start workout'&&!b.disabled),'PHUL mounted review')).click();
            await wait(()=>host.querySelectorAll('[data-start-equipment-slot]').length===expectedSession.exercises.length,'PHUL mounted stock');await idle();
            const rows=[...host.querySelectorAll('[data-start-equipment-slot]')];
            check(rows.every(r=>r.dataset.startEquipmentStatus==='gym_binding_ready'&&r.dataset.startEquipmentGym===phulGymId),'mounted exact PHUL gym');
            const form=rows[0].closest('form');for(const c of calibrations)form.elements.namedItem(c.slotId).value=String(c.load);
            form.requestSubmit();const start=await wait(()=>[...host.querySelectorAll('button')].find(b=>b.textContent==='Start reviewed workout'&&!b.disabled),'PHUL mounted issuance');await idle();
            check(same([...host.querySelectorAll('[data-preview-row]')].map(n=>n.dataset.previewRow),reviewed.rows.map(r=>r.id))&&same(before,await store.read()),'identical mounted review and no writes');
            if(index===0||index===2){start.scrollIntoView({block:'center',behavior:'instant'});await capture('program-gallery-phul-day-'+(index+1)+'-issuance');}
            start.click();await wait(()=>host.querySelector('[data-workout-exercise-heading]')&&host.querySelector('[data-row-id]'),'actual PHUL logger');await idle();
            const active=(await store.read()).activeWorkout;
            check(active.issuance.planId===phulPlan.id&&active.issuance.weekId===phulWeek.id&&active.issuance.dayId===expectedSession.dayId&&same(active.rows.map(r=>({id:r.id,target:r.issuedTarget,identity:r.identity})),reviewed.rows.map(r=>({id:r.id,target:r.target,identity:r.identity})))&&active.rows.every(inStock),'exact actual PHUL issued rows');
            check(host.querySelector('[data-workout-lineup-trigger]')&&host.querySelector('[data-workout-navigation]'),'original logger retained');
            if(index===0||index===2)await capture('program-gallery-phul-day-'+(index+1)+'-logger');
            for(let i=0;i<active.rows.length;i++){
                const row=nextWorkoutFocusRow((await store.read()).activeWorkout),saved=await logOne(300000,{reps:row.target.reps,rir:row.target.rir});
                if(index===0&&i===0){unmount();store.close();await open();mount();await wait(()=>host.querySelector('[data-workout-exercise-heading]'),'PHUL active cold replay');await idle();check(same(saved,await store.read()),'PHUL active exact replay');}
            }
            const done=await finish(),snapshot=done.finishedWorkouts.find(w=>w.workoutId===active.workoutId),receipts=done.coachingReceipts.filter(r=>r.workoutId===active.workoutId);
            const replay=restoreHybridWorkout(snapshot),derived=deriveHybridReceipts(replay.state);
            check(snapshot&&snapshot.rows.every(r=>r.status==='performed'&&['load','reps','rir','unit'].every(k=>r.actual[k]===r.issuedTarget[k]))&&replay.status==='session_ready'&&same(replay.state,snapshot)&&derived.status==='receipts_ready'&&same(derived.receipts,receipts)&&same(derived.warmupReceipts,(done.warmupReceipts??[]).filter(r=>r.workoutId===active.workoutId))&&receipts.length===expectedSession.exercises.length&&receipts.reduce((n,r)=>n+r.sets.length,0)===workingSets,'exact PHUL completed and independently regenerated receipts');
            check(same(done.finishedWorkouts.slice(0,-1),before.finishedWorkouts)&&same(done.coachingReceipts.filter(r=>r.workoutId!==active.workoutId),before.coachingReceipts)&&same(done.gymRegistry,phulRegistered.gymRegistry)&&same(done.freestyleRoutineEvents,before.freestyleRoutineEvents)&&same(done.plans.find(p=>p.id===phulPlan.id).weeks.map(w=>w.sessions),phulPlan.weeks.map(w=>w.sessions)),'immutable PHUL predecessors, routines, stock and saved prescriptions');
            await click('[data-workout-completion-history]');await idle();const history=await wait(()=>host.querySelector('[data-history-workout="'+active.workoutId+'"]'),'actual PHUL History');
            check(history.querySelectorAll('[data-history-row]').length===snapshot.rows.length,'every actual PHUL History row');
            const detail=history.querySelector('[data-history-recorded-rows]');check(detail,'PHUL History detail');detail.open=true;
            if(index===0||index===2){detail.scrollIntoView({block:'start',behavior:'instant'});await capture('program-gallery-phul-day-'+(index+1)+'-history');}
            phulExecutionDays.push({dayId:expectedSession.dayId,workingSets,warmupSets:snapshot.rows.filter(r=>r.kind==='warmup').length,receiptCount:receipts.length,anchors:anchorEvidence});
        }
        const phulExecuted=await store.read();
        check(phulExecutionDays.length===4&&phulExecutionDays.reduce((n,d)=>n+d.workingSets,0)===87&&phulExecutionDays.reduce((n,d)=>n+d.warmupSets,0)===10&&phulExecuted.finishedWorkouts.length===phulRegistered.finishedWorkouts.length+4,'actual complete PHUL first week and ten warmups');
        check(same(phulExecuted.finishedWorkouts.slice(0,phulRegistered.finishedWorkouts.length),phulRegistered.finishedWorkouts)&&phulRegistered.plans.filter(p=>p.id!==phulPlan.id).every(p=>same(p,phulExecuted.plans.find(q=>q.id===p.id))),'all other plans and completed predecessors preserved');
        unmount();store.close();await open();mount();await idle();check(same(phulExecuted,await store.read()),'actual PHUL final cold replay');
        const phulExecutionEvidence={actual:true,missingGymRefused:true,physicalStock:true,overrideRefused:true,unregisteredRefused:true,exactHome:true,primaryStrength:true,secondaryStrength:true,realWarmups:true,lateHypertrophy:true,independentDays:true,readOnlyReview:true,exactIssuance:true,originalLogger:true,coldActiveReplay:true,actualCompletion:true,exactReceipts:true,history:true,immutablePredecessors:true,coldReplay:true,workouts:4,workingSets:80,warmupSets:10,days:phulExecutionDays};
        async function completePhulWeek(weekIndex){
            const week=phulPlan.weeks[weekIndex],days=[];
            for(const [index,expectedSession] of week.sessions.entries()){
                elapsed+=86400000;
                unmount();store.close();await open();await session.select(phulPlan.id);mount();await idle();await navigateTrainingPage(document,'Home');await idle();
                const before=await store.read(),sc=await session.read();
                check(sc.status==='training_screen_ready'&&sc.selectedPlanId===phulPlan.id&&sc.view.nextSession.weekId===week.id&&sc.view.nextSession.session.dayId===expectedSession.dayId,'exact repeat-week PHUL scheduled day '+index);
                const previousBySlot=new Map(before.coachingReceipts.filter(r=>r.planId===phulPlan.id&&r.dayId===expectedSession.dayId&&r.identity.gymId===phulGymId&&r.identity.attachmentId==='none'&&r.completed&&r.verified).sort((a,b)=>a.completedAt-b.completedAt).map(r=>[JSON.stringify([r.identity.slotId,r.identity.exerciseId,r.identity.equipmentInstanceId]),r]));
                const matching=e=>previousBySlot.get(JSON.stringify([e.slotId,e.exerciseId,'phul-'+e.exerciseId]));
                const calibrations=expectedSession.exercises.filter(e=>!matching(e)).map(e=>({slotId:e.slotId,load:phulStock.get(e.exerciseId).load,...(e.prescription.strengthScheme?{kind:'initial_top_set'}:{})}));
                const reviewed=await session.reviewStart({workspaceRevision:sc.workspaceRevision,selections:[],calibrations});
                check(reviewed.status==='workout_start_review'&&same(before,await store.read()),'actual next-week reviewed continuation '+index+' '+JSON.stringify(reviewed).slice(0,9000));
                const references=[];
                for(const e of expectedSession.exercises){
                    const prior=matching(e),decision=reviewed.reviews.find(r=>r.slotId===e.slotId);
                    const issued=reviewed.issuance.exercises.find(r=>r.identity.slotId===e.slotId);
                    check(decision&&issued&&issued.identity.gymId===phulGymId&&issued.identity.equipmentInstanceId==='phul-'+e.exerciseId&&issued.identity.attachmentId==='none','exact continuation physical scope');
                    const working=reviewed.rows.filter(r=>r.identity.slotId===e.slotId&&r.kind==='working');
                    const stock=resolveHybridInventory(phulStock.get(e.exerciseId).inventory);
                    check(working.length===e.sets&&working.every(r=>r.target.unit==='lb'&&stock.loads.includes(Math.round(r.target.load*100))),'exact saved working dose and registered loads');
                    if(prior){
                        check(decision.referenceId===prior.receiptId&&prior.verified===true&&prior.completed===true&&prior.sets.every(s=>s.status==='performed'),'same-day exact completed predecessor '+JSON.stringify({decision,prior}).slice(0,6000));
                        const proof=decision.performanceReference;
                        const actualSets=[...prior.sets].sort((a,b)=>a.position-b.position).map(s=>({position:s.position,load:s.load,reps:s.reps,rir:s.rir,...(s.strengthSetKind?{strengthSetKind:s.strengthSetKind}:{})}));
                        check(proof&&proof.receiptId===prior.receiptId&&proof.completedAt===prior.completedAt&&proof.unit===prior.unit&&proof.previousKind===(prior.strengthScheme?'top_backoff':'ordinary')&&same(proof.previousPrescription,prior.strengthScheme??prior.progressionContext)&&same(proof.actualSets,actualSets),'exact prior prescription and every actual working set '+JSON.stringify({proof,prior}).slice(0,6000));
                        references.push({slotId:e.slotId,exerciseId:e.exerciseId,role:issued.role,reason:decision.reason,receiptId:prior.receiptId,previous:actualSets,current:working.map(r=>({position:r.position,load:r.target.load,reps:r.target.reps,rir:r.target.rir,...(r.target.strengthSetKind?{strengthSetKind:r.target.strengthSetKind}:{})}))});
                    }else check(!decision.referenceId&&!decision.performanceReference,'new slot cannot borrow history from another day');
                }
                const dayAnchors=phulAnchors.filter(a=>a.dayId===expectedSession.dayId);
                const anchorId=dayAnchors.find(a=>a.role==='primary_strength')?.exerciseId??null;
                check(dayAnchors.every(a=>references.some(r=>r.exerciseId===a.exerciseId&&r.role===a.role&&r.previous.length===3&&r.current.length===3)),'all repeated primary and secondary anchors have exact prior and current three-set doses');
                if(!anchorId)check(references.some(r=>['hypertrophy_compound','hypertrophy_isolation'].includes(r.role))&&reviewed.issuance.exercises.every(e=>['hypertrophy_compound','hypertrophy_isolation'].includes(e.role)),'actual repeated later hypertrophy source with no strength role');
                (await wait(()=>[...host.querySelectorAll('button')].find(b=>b.textContent==='Start workout'&&!b.disabled),'repeat-week mounted review')).click();
                await wait(()=>host.querySelectorAll('[data-start-equipment-slot]').length===expectedSession.exercises.length,'repeat-week mounted physical scope');await idle();
                const form=host.querySelector('[data-start-equipment-slot]').closest('form');
                for(const c of calibrations)form.elements.namedItem(c.slotId).value=String(c.load);
                form.requestSubmit();
                const start=await wait(()=>[...host.querySelectorAll('button')].find(b=>b.textContent==='Start reviewed workout'&&!b.disabled),'repeat-week actual reviewed issuance');await idle();
                check(same([...host.querySelectorAll('[data-preview-row]')].map(n=>n.dataset.previewRow),reviewed.rows.map(r=>r.id))&&same(before,await store.read()),'independent mounted review exact identities and no writes');
                const selected=anchorId?references.find(r=>r.exerciseId===anchorId):references.find(r=>r.role==='hypertrophy_isolation')??references[0];
                for(const source of references){
                    const details=host.querySelector('[data-prescription-explanation="'+source.slotId+'"]');
                    check(details,'named actual explanation');details.open=true;
                    const block=details.querySelector('[data-performance-reference]');
                    const nodes=[...(block?.querySelectorAll('[data-performance-reference-position]')??[])];
                    check(block&&nodes.length===source.previous.length&&nodes.every((n,i)=>Number(n.dataset.performanceReferencePosition)===source.previous[i].position&&n.textContent.includes(source.previous[i].load+(priorMovementMode(EXERCISES.find(e=>e.id===source.exerciseId))==='external_load'?' lb nominal resistance × ':' lb × ')+source.previous[i].reps))&&details.querySelector('[data-issuance-reason]')?.dataset.issuanceReason===source.reason,'mounted exact previous actual rows and canonical reason '+JSON.stringify({exerciseId:source.exerciseId,reason:source.reason,expected:source.previous,actual:nodes.map(n=>n.textContent)}));
                    verifyChangedPrescription(details,source);
                    if(source.slotId!==selected.slotId)details.open=false;
                }
                host.querySelector('[data-prescription-explanation="'+selected.slotId+'"]').scrollIntoView({block:'start',behavior:'instant'});
                await capture('program-gallery-phul-week'+(weekIndex+1)+'-day-'+(index+1)+'-prior-actuals');
                start.click();await wait(()=>host.querySelector('[data-workout-exercise-heading]')&&host.querySelector('[data-row-id]'),'actual repeat-week PHUL logger');await idle();
                const active=(await store.read()).activeWorkout;
                check(active.issuance.weekId===week.id&&active.issuance.dayId===expectedSession.dayId&&same(active.rows.map(r=>({id:r.id,target:r.issuedTarget,identity:r.identity})),reviewed.rows.map(r=>({id:r.id,target:r.target,identity:r.identity}))),'actual issued reviewed repeat rows');
                for(let i=0;i<active.rows.length;i++){
                    const row=nextWorkoutFocusRow((await store.read()).activeWorkout);
                    const saved=await logOne(300000,{reps:row.target.reps,rir:row.target.rir});
                    if(index===1&&i===0){unmount();store.close();await open();mount();await wait(()=>host.querySelector('[data-workout-exercise-heading]'),'repeat-week active cold replay');await idle();check(same(saved,await store.read()),'exact cold active repeat');}
                }
                const done=await finish(),snapshot=done.finishedWorkouts.find(w=>w.workoutId===active.workoutId),receipts=done.coachingReceipts.filter(r=>r.workoutId===active.workoutId);
                const replay=restoreHybridWorkout(snapshot),derived=deriveHybridReceipts(replay.state);
                check(snapshot&&snapshot.rows.every(r=>r.status==='performed'&&['load','reps','rir','unit'].every(k=>r.actual[k]===r.issuedTarget[k]))&&replay.status==='session_ready'&&same(replay.state,snapshot)&&derived.status==='receipts_ready'&&same(derived.receipts,receipts)&&same(derived.warmupReceipts,(done.warmupReceipts??[]).filter(r=>r.workoutId===active.workoutId)),'exact completed repeated working and warmup receipts');
                check(same(done.finishedWorkouts.slice(0,-1),before.finishedWorkouts)&&same(done.coachingReceipts.filter(r=>r.workoutId!==active.workoutId),before.coachingReceipts)&&same(done.gymRegistry,phulExecuted.gymRegistry)&&same(done.plans.find(p=>p.id===phulPlan.id).weeks.map(w=>w.sessions),phulPlan.weeks.map(w=>w.sessions)),'immutable prior actuals and saved prescriptions after repeat');
                days.push({dayId:expectedSession.dayId,workingSets:receipts.reduce((n,r)=>n+r.sets.length,0),receiptCount:receipts.length,calibrations:calibrations.length,references,anchor:anchorId,anchors:dayAnchors.map(a=>({exerciseId:a.exerciseId,role:a.role}))});
            }
            return days;
        }
        const phulProgressDays=await completePhulWeek(1);
        const phulRepeated=await store.read();
        check(phulRepeated.finishedWorkouts.length===phulExecuted.finishedWorkouts.length+4&&phulProgressDays.length===4&&phulProgressDays.reduce((n,d)=>n+d.workingSets,0)===90&&same(phulRepeated.finishedWorkouts.slice(0,phulExecuted.finishedWorkouts.length),phulExecuted.finishedWorkouts)&&phulExecuted.plans.filter(p=>p.id!==phulPlan.id).every(p=>same(p,phulRepeated.plans.find(q=>q.id===p.id))),'four further actual workouts, 84 sets and every other plan immutable');
        unmount();store.close();await open();mount();await idle();check(same(phulRepeated,await store.read()),'actual repeat cold replay');
        const phulProgressionEvidence={actual:true,exactSameDay:true,exactPhysicalScope:true,knownReceipts:true,newSlotIsolation:true,earlyStrength:true,lateHypertrophy:true,priorActualDisclosure:true,priorPrescriptionDisclosure:true,canonicalMountedReview:true,readOnly:true,exactIssuance:true,actualCompletion:true,exactReceipts:true,immutablePredecessors:true,coldActiveReplay:true,coldReplay:true,primaryStrength:true,secondaryStrength:true,workouts:4,workingSets:84,days:phulProgressDays};
        const finalPhulDays=[...await completePhulWeek(2),...await completePhulWeek(3)];
        const phulFinal=await store.read(),completedPhul=phulFinal.plans.find(p=>p.id===phulPlan.id);
        const {calendarToday:phulCalendar}=await import('./training-calendar.mjs');
        const phulReceipts=phulFinal.coachingReceipts.filter(r=>r.planId===phulPlan.id);
        check(finalPhulDays.length===8&&finalPhulDays.reduce((sum,d)=>sum+d.workingSets,0)===180&&
            phulFinal.finishedWorkouts.length===phulRegistered.finishedWorkouts.length+16&&
            phulReceipts.reduce((sum,r)=>sum+r.sets.length,0)===357&&
            phulCalendar(completedPhul,new Date(clock().wallMs).toISOString().slice(0,10)).next===null,'complete PHUL cycle and terminal calendar');
        unmount();store.close();await open();mount();await idle();
        check(same(phulFinal,await store.read()),'complete PHUL cycle survives cold reopen');
        const phulFullCycleEvidence={mountedWorkouts:16,workingSets:357,totalReceipts:phulReceipts.length,finalWeeksWorkingSets:180,terminalCalendar:true,coldReplay:true};
        // Exact source-audited bodyweight and bands starter; a new
        // editable recipe, never execution of the original encoded seed.
        await navigateTrainingPage(document,'Program');await idle();
        const bandsDraft=host.querySelector('.wpb-rewrite-draft-discard');
        if(bandsDraft){bandsDraft.open=true;(await wait(()=>[...bandsDraft.querySelectorAll('button')].find(b=>b.textContent==='Discard plan draft'&&!b.disabled),'discard previous explicit draft')).click();await idle();}
        await click('[data-gallery-open]');await wait(()=>host.querySelector('[data-gallery-count="12"]'),'bands gallery');await idle();
        const bandsEntry=host.querySelector('[data-gallery-entry="PI-6R32-C408-0000-000F-AJP0-H4"]');
        const {bodyweightBandsStarterAudit,bodyweightBandsMovementMode}=await import('./bodyweight-bands-starter.mjs');
        const bandsAudit=bodyweightBandsStarterAudit(EXERCISES);check(bandsAudit?.floorBridgeAvailable,'actual audited catalog');
        const setup=bandsEntry?.querySelector('[data-gallery-bodyweight-bands]');
        check(setup?.textContent.includes('resistance bands and eligible bodyweight movements')&&setup.textContent.includes(bandsAudit.setupDisclosure)&&bandsEntry.querySelector('[data-gallery-equipment]')?.textContent.includes('Bands')&&same(phulFinal,await store.read()),'exact original identity, support disclosure and explicit new starter equipment');
        setup.scrollIntoView({block:'center',behavior:'instant'});await capture('program-gallery-bodyweight-bands-setup');
        await click('[data-gallery-use="PI-6R32-C408-0000-000F-AJP0-H4"]');
        const bandsBuilder=await wait(()=>host.querySelector('.wpb-rewrite-builder'),'editable bands draft');await idle();
        const bandsValue=title=>[...bandsBuilder.querySelectorAll('label')].find(l=>l.firstChild?.textContent===title)?.querySelector('input,select')?.value;
        check(bandsValue('Plan name')==='Bodyweight & Bands'&&bandsValue('Weekly split')==='full_body'&&bandsValue('Days per week')==='3'&&bandsValue('Maximum minutes per workout')==='90'&&bandsValue('Experience')==='novice','exact editable source-audited choices');
        await click('[data-builder-go-to="6"]');await wait(()=>host.querySelector('[data-builder-choice-details]'),'bands final choices');await idle();
        const bandsEquipment=host.querySelector('[data-builder-equipment-list]');
        check(bandsEquipment?.querySelector('h5')?.textContent==='Selected equipment'&&JSON.stringify([...bandsEquipment.querySelectorAll('li')].map(x=>x.textContent))===JSON.stringify(["Bands"])&&bandsEquipment.querySelector('p')?.textContent==='Bodyweight movements allowed.'&&host.querySelector('[data-builder-band-setup]')?.textContent===bandsAudit.setupDisclosure&&host.querySelector('[data-builder-choice-details]').textContent.includes('Excluded exercises: '+bandsAudit.excludedExerciseIds.length),'exact band-only and enabled bodyweight disclosure '+bandsEquipment?.textContent);
        bandsEquipment.scrollIntoView({block:'center',behavior:'instant'});await capture('program-gallery-bodyweight-bands-choices');
        const reviewBands=async()=>{
            (await wait(()=>[...host.querySelectorAll('button')].find(b=>b.textContent==='Review new plan'&&!b.disabled),'construct bands starter')).click();
            await wait(()=>host.querySelector('[data-settings-review]')||host.querySelector('[data-builder-review-refusal]'),'actual bands construction');await idle();
            const panel=host.querySelector('[data-settings-review]');check(panel,'bands must construct, not refuse '+host.querySelector('[data-builder-review-refusal]')?.textContent);return panel;
        };
        const bandLookup=new Map(EXERCISES.map(e=>[e.id,e]));
        const bandEligible=id=>!!bodyweightBandsMovementMode(bandLookup.get(id))&&!bandsAudit.excludedExerciseIds.includes(id);
        const firstBands=await reviewBands(),bandRows=readHybridRows([...firstBands.querySelectorAll('[data-reviewed-week-card]')]),bandRoster=readGalleryRoster(firstBands);
        const bandTotals=bandRows.map(days=>days.reduce((n,d)=>n+d.slots.reduce((m,s)=>m+s.sets,0),0));
        const bandIds=bandRows.flatMap(days=>days.flatMap(d=>d.slots.map(s=>s.id)));
        check(bandRows.length===4&&bandRows.every(days=>days.map(d=>d.dayId).join(',')==='d1,d2,d3'&&days.every(d=>Number.isFinite(d.minutes)&&d.minutes<=90&&d.slots.length&&d.slots.every(s=>s.sets>=2&&bandEligible(s.id))))&&same(bandTotals,[74,74,73,72]),'exact source-audited weekly volume, eligibility and time');
        check(bandIds.includes('bodyweight-floor-glute-bridge')&&bandIds.some(id=>bodyweightBandsMovementMode(bandLookup.get(id))==='bodyweight')&&bandIds.some(id=>bodyweightBandsMovementMode(bandLookup.get(id))==='external_load')&&same(phulFinal,await store.read()),'both loading modes realized and read-only');
        firstBands.querySelector('[data-reviewed-week]')?.setAttribute('open','');firstBands.querySelector('[data-reviewed-week-card]')?.scrollIntoView({block:'start',behavior:'instant'});await capture('program-gallery-bodyweight-bands-review');
        (await wait(()=>[...firstBands.querySelectorAll('button')].find(b=>b.textContent==='Cancel review'&&!b.disabled),'cancel bands review')).click();
        await wait(()=>!host.querySelector('[data-settings-review]')&&host.querySelector('.wpb-rewrite-builder'),'bands draft retained');await idle();
        check(same(phulFinal,await store.read()),'bands cancellation immutable');
        const secondBands=await reviewBands();
        check(same(readHybridRows([...secondBands.querySelectorAll('[data-reviewed-week-card]')]),bandRows)&&same(readGalleryRoster(secondBands),bandRoster)&&same(phulFinal,await store.read()),'independent repeated exact bands review');
        (await wait(()=>[...secondBands.querySelectorAll('button')].find(b=>b.textContent==='Apply reviewed plan'&&!b.disabled),'approve bands plan')).click();
        await wait(()=>!host.querySelector('[data-settings-review]')&&!host.querySelector('.wpb-rewrite-builder'),'bands plan saved');await idle();
        const bandsSaved=await store.read(),bandsPlan=bandsSaved.plans.find(p=>!phulFinal.plans.some(q=>q.id===p.id));
        const exactBandsWeeks=weeks=>weeks.length===4&&weeks.every((w,i)=>w.phase==='hypertrophy_accumulation'&&w.audit.status==='pass'&&w.audit.workingSets===bandTotals[i]&&w.audit.days.every(d=>d.seconds<=5400)&&w.sessions.length===3&&w.sessions.every(s=>s.exercises.every(e=>bandEligible(e.exerciseId)&&e.sets>=2&&e.prescription.loadingMode===(bandLookup.get(e.exerciseId).flags.bodyweight?'bodyweight':'external_load'))));
        check(bandsPlan&&bandsSaved.plans.length===phulFinal.plans.length+1&&same(durableRoster(bandsPlan.weeks),bandRoster)&&exactBandsWeeks(bandsPlan.weeks)&&same(bandsPlan.preferences.equipment,['bands'])&&bandsPlan.preferences.allowBodyweight===true&&bandsPlan.preferences.barbellCap===0,'exact saved canonical bodyweight and band loading modes');
        check(phulFinal.plans.every(p=>same(p,bandsSaved.plans.find(q=>q.id===p.id)))&&same(phulFinal.finishedWorkouts,bandsSaved.finishedWorkouts)&&same(phulFinal.coachingReceipts,bandsSaved.coachingReceipts)&&same(phulFinal.freestyleRoutineEvents,bandsSaved.freestyleRoutineEvents)&&same(phulFinal.gymRegistry,bandsSaved.gymRegistry),'only new bands plan added');
        await capture('program-gallery-bodyweight-bands-committed');
        const bandsRecipe=await restoreSavedConstruction(bandsPlan,EXERCISES);
        check(bandsRecipe.status==='saved_construction_ready'&&bandsRecipe.construction.kind==='automatic'&&same(bandsRecipe.construction.input.equipment,['bands'])&&bandsRecipe.construction.input.allowBodyweight===true&&same(bandsRecipe.construction.input.excludedExerciseIds,bandsAudit.excludedExerciseIds),'exact stored bands recipe and physical exclusions');
        const bandsReplay=planAutomaticCycle(bandsRecipe.construction.input);
        check(bandsReplay.status==='cycle_constructed_for_review'&&same(durableRoster(bandsReplay.proposal.weeks),bandRoster)&&exactBandsWeeks(bandsReplay.proposal.weeks),'independent exact reconstruction');
        unmount();store.close();await open();await session.select(bandsPlan.id);mount();await idle();check(same(bandsSaved,await store.read()),'bands cold reopen');
        await navigateTrainingPage(document,'Program');await idle();
        for(const op of ['Optimize','Refresh']){
            const scope=await wait(()=>host.querySelector('[data-reconstruction-scope]'),'bands reconstruction scope');
            check(scope.querySelector('[data-reconstruction-selected-count]')?.textContent==='4','exact bands scope');
            (await wait(()=>[...scope.querySelectorAll('button')].find(b=>b.textContent===op&&!b.disabled),'mounted bands '+op)).click();
            const expected=op+': verified reconstruction of 4 weeks, 12 sessions and 293 working sets. Exact saved prescriptions and audits match. No changes saved.';
            const proof=await wait(()=>[...host.querySelectorAll('[role="status"]')].find(n=>n.textContent===expected),'actual bands '+op+' proof');await idle();
            check(!host.querySelector('[data-settings-review]')&&same(bandsSaved,await store.read()),'bands reconstruction no writes');proof.scrollIntoView({block:'center',behavior:'instant'});await capture('program-gallery-bodyweight-bands-'+op.toLowerCase());
            const result=await controller.reviewPlan({operation:op.toLowerCase(),expectedWorkspaceRevision:bandsSaved.revision,sourcePlanId:bandsPlan.id,expectedPlanRevision:bandsPlan.revision,targetPolicyVersion:bandsPlan.policyVersion,construction:bandsRecipe.construction,recordConstructionRecipe:true,scopeWeekIds:bandsPlan.weeks.map(w=>w.id)});
            const e=result.evidence;
            check(result.status==='operation_unchanged'&&e?.kind==='saved_automatic_recipe_reconstructed'&&e.operation===op.toLowerCase()&&e.exactExecutable===true&&e.exactAudit===true&&e.weeks===4&&e.sessions===12&&e.workingSets===293&&same(e.weekIds,bandsPlan.weeks.map(w=>w.id))&&same(e.equipment,['bands'])&&e.maximumSessionSeconds<=5400&&e.recipeFingerprint===await fingerprint(bandsPlan.constructionRecipe)&&same(bandsSaved,await store.read()),'independent exact bands '+op+' proof');
        }
        const bandsEvidence={actual:true,setupDisclosure:true,exactPhysicalEligibility:true,exactExclusions:true,floorBridge:true,exactIdentity:true,editableChoices:true,exactEquipment:true,usesBodyweight:true,usesBands:true,productiveSets:true,timeCap:true,cancel:true,exactRepeatedReview:true,actualCommit:true,exactRoster:true,canonicalRecipe:true,strictReconstruction:true,coldReplay:true,optimize:true,refresh:true,immutablePredecessors:true,weeks:4,sessions:12,workingSets:293,weeklySets:bandTotals};
        const {bandsExecutionEvidence,bandsProgressionEvidence,bandsFullCycleEvidence}=await (async()=>{
            // Use actual saved gallery prescriptions and exact registered physical stock.
            const bandGymId='gallery-bands-home',bandWeek=bandsPlan.weeks[0];
            const body=id=>bodyweightBandsMovementMode(bandLookup.get(id))==='bodyweight';
            const stock=id=>({kind:'exact',unit:'lb',loads:body(id)?[0]:[10,20,30]});
            const bandGym={id:bandGymId,label:'Synthetic home bands and supports',active:true,equipment:['bands','bodyweight'],
                stocks:[{id:'zero',label:'Zero added weight',inventory:stock('bodyweight-floor-glute-bridge')},
                    {id:'bands',label:'Nominal band resistance',inventory:stock('band-curl')}],
                movements:[...new Set(bandIds)].map(id=>({exerciseId:id,defaultId:'home-'+id,variants:[{id:'home-'+id,
                    label:body(id)?'Registered bodyweight setup':'Registered band and anchor',stockId:body(id)?'zero':'bands',
                    active:true,attachments:['none'],defaultAttachmentId:'none'}]}))};
            const firstSlot=bandWeek.sessions[0].exercises[0];
            check((await controller.reviewGymBinding({slotId:firstSlot.slotId,exerciseId:firstSlot.exerciseId,gymId:bandGymId})).status!=='gym_binding_ready'&&same(bandsSaved,await store.read()),'missing bands gym refused');
            const oldGyms=await controller.readGyms(),gymRequest={operationId:'gallery-bands-register',expectedWorkspaceRevision:bandsSaved.revision,
                expectedRegistryRevision:oldGyms.registry.revision,gyms:[...structuredClone(oldGyms.registry.gyms),bandGym],defaultGymId:bandGymId};
            const gymReview=await controller.reviewGyms(gymRequest);
            check(gymReview.status==='gym_registry_review'&&(await controller.saveGyms({request:gymRequest,review:gymReview,approval:{accepted:true,fingerprint:gymReview.approvalFingerprint}})).status==='gym_registry_update_ready','registered mixed stock');
            const bandRegistered=await store.read();
            check(same(bandRegistered.plans,bandsSaved.plans)&&same(bandRegistered.finishedWorkouts,bandsSaved.finishedWorkouts)&&same(bandRegistered.coachingReceipts,bandsSaved.coachingReceipts),'stock preserves previous plans and actuals');
            check((await controller.reviewGymBinding({slotId:firstSlot.slotId,exerciseId:firstSlot.exerciseId,gymId:bandGymId,manualInventory:{kind:'exact',unit:'lb',loads:[99]}})).reason==='VERIFIED_STOCK_CANNOT_BE_OVERRIDDEN','verified stock override refused');
            const bandDays=[];
            for(const [index,day] of bandWeek.sessions.entries()){
                elapsed+=86400000;
                unmount();store.close();await open();await session.select(bandsPlan.id);mount();await idle();await navigateTrainingPage(document,'Home');await idle();
                const before=await store.read(),sc=await session.read(),sets=day.exercises.reduce((n,e)=>n+e.sets,0);
                check(sc.status==='training_screen_ready'&&sc.selectedPlanId===bandsPlan.id&&sc.view.nextSession.weekId===bandWeek.id&&sc.view.nextSession.session.dayId===day.dayId,'exact next mixed day');
                check(Number((await wait(()=>host.querySelector('[data-game-plan-working-sets]'),'bands Home dose')).dataset.gamePlanWorkingSets)===sets,'Home exact dose');
                const binding=await session.reviewEquipment({selections:[]});
                check(binding.status==='screen_equipment_review'&&binding.bindings.length===day.exercises.length&&binding.bindings.every(b=>{
                    const e=day.exercises.find(e=>e.slotId===b.slotId);
                    return e&&b.review.status==='gym_binding_ready'&&b.review.binding.gymId===bandGymId&&same(b.review.binding.inventory,stock(e.exerciseId));
                }),'exact mixed registered bindings');
                const calibrations=day.exercises.map(e=>({slotId:e.slotId,load:body(e.exerciseId)?0:20}));
                if(index===0){
                    const bw=day.exercises.find(e=>body(e.exerciseId)),bd=day.exercises.find(e=>!body(e.exerciseId));
                    check(bw&&bd,'mixed day');
                    for(const invalid of [{slotId:bw.slotId,load:10},{slotId:bd.slotId,load:0},{slotId:bd.slotId,load:25}]){
                        const bad=await session.reviewStart({workspaceRevision:sc.workspaceRevision,selections:[],calibrations:calibrations.map(c=>c.slotId===invalid.slotId?invalid:c)});
                        check(bad.status!=='workout_start_review'&&same(before,await store.read()),'wrong loading convention or unregistered stock refused');
                    }
                }
                const review=await session.reviewStart({workspaceRevision:sc.workspaceRevision,selections:[],calibrations});
                check(review.status==='workout_start_review'&&review.reviews.every(r=>r.referenceId==null)&&same(before,await store.read()),'independent exact first exposure');
                const exact=r=>r.identity.gymId===bandGymId&&r.identity.equipmentInstanceId==='home-'+r.identity.exerciseId&&r.identity.attachmentId==='none'&&r.target.unit==='lb'&&r.target.load===(body(r.identity.exerciseId)?0:20);
                check(review.rows.every(exact)&&review.rows.filter(r=>r.kind==='working').length===sets,'exact reviewed working targets');
                (await wait(()=>[...host.querySelectorAll('button')].find(b=>b.textContent==='Start workout'&&!b.disabled),'mounted bands review')).click();
                await wait(()=>host.querySelectorAll('[data-start-equipment-slot]').length===day.exercises.length,'mounted mixed stock');await idle();
                const rows=[...host.querySelectorAll('[data-start-equipment-slot]')];
                check(rows.every(r=>r.dataset.startEquipmentStatus==='gym_binding_ready'&&r.dataset.startEquipmentGym===bandGymId),'mounted registered home');
                for(const e of day.exercises){
                    const row=rows.find(r=>r.dataset.startEquipmentSlot===e.slotId);
                    check(body(e.exerciseId)?row.querySelector('[data-start-bodyweight-stock]')?.textContent.includes('0 added lb'):row.querySelector('[data-start-band-stock]')?.textContent.includes('nominal resistance'),'visible physical loading');
                }
                if(index===0){rows.find(r=>r.querySelector('[data-start-band-stock]')).scrollIntoView({block:'start',behavior:'instant'});await capture('program-gallery-bands-stock');}
                const form=rows[0].closest('form');for(const c of calibrations)form.elements.namedItem(c.slotId).value=String(c.load);
                form.requestSubmit();const start=await wait(()=>[...host.querySelectorAll('button')].find(b=>b.textContent==='Start reviewed workout'&&!b.disabled),'mounted bands issuance');await idle();
                const previews=[...host.querySelectorAll('[data-preview-row]')];
                check(same(previews.map(n=>n.dataset.previewRow),review.rows.map(r=>r.id))&&previews.every((n,i)=>body(review.rows[i].identity.exerciseId)?
                    n.hasAttribute('data-preview-bodyweight')&&n.textContent.includes('Bodyweight (0 added lb)'):n.hasAttribute('data-preview-band-nominal')&&n.textContent.includes('nominal resistance'))&&same(before,await store.read()),'exact read-only mounted loading review');
                if(index===0)for(const [selector,name] of [['[data-preview-bodyweight]','bodyweight'],['[data-preview-band-nominal]','band']]){
                    host.querySelector(selector).scrollIntoView({block:'center',behavior:'instant'});await capture('program-gallery-bands-'+name+'-review');
                }
                start.click();await wait(()=>host.querySelector('[data-workout-exercise-heading]')&&host.querySelector('[data-row-id]'),'actual bands logger');await idle();
                const active=(await store.read()).activeWorkout;
                check(active.issuance.planId===bandsPlan.id&&active.issuance.weekId===bandWeek.id&&active.issuance.dayId===day.dayId&&same(active.rows.map(r=>({id:r.id,target:r.issuedTarget,identity:r.identity})),review.rows.map(r=>({id:r.id,target:r.target,identity:r.identity})))&&active.rows.every(exact),'actual issuance identical');
                check(host.querySelector('[data-workout-lineup-trigger]')&&host.querySelector('[data-workout-navigation]'),'original logger');
                if(index===0)await capture('program-gallery-bands-logger');
                for(let i=0;i<active.rows.length;i++){
                    const row=nextWorkoutFocusRow((await store.read()).activeWorkout),saved=await logOne(300000,{reps:row.target.reps,rir:row.target.rir});
                    if(index===0&&i===0){unmount();store.close();await open();mount();await wait(()=>host.querySelector('[data-workout-exercise-heading]'),'active bands cold replay');await idle();check(same(saved,await store.read()),'exact active cold replay');}
                }
                const done=await finish(),snapshot=done.finishedWorkouts.find(w=>w.workoutId===active.workoutId),receipts=done.coachingReceipts.filter(r=>r.workoutId===active.workoutId),replayed=restoreHybridWorkout(snapshot),derived=deriveHybridReceipts(replayed.state);
                check(snapshot.rows.every(r=>r.status==='performed'&&['load','reps','rir','unit'].every(k=>r.actual[k]===r.issuedTarget[k]))&&replayed.status==='session_ready'&&same(replayed.state,snapshot)&&derived.status==='receipts_ready'&&same(derived.receipts,receipts)&&receipts.length===day.exercises.length&&receipts.reduce((n,r)=>n+r.sets.length,0)===sets,'actual completed rows and exact receipts');
                check(same(done.finishedWorkouts.slice(0,-1),before.finishedWorkouts)&&same(done.coachingReceipts.filter(r=>r.workoutId!==active.workoutId),before.coachingReceipts)&&same(done.gymRegistry,bandRegistered.gymRegistry)&&same(done.freestyleRoutineEvents,before.freestyleRoutineEvents)&&same(done.plans.find(p=>p.id===bandsPlan.id).weeks.map(w=>w.sessions),bandsPlan.weeks.map(w=>w.sessions)),'immutable predecessors and prescriptions');
                await click('[data-workout-completion-history]');await idle();const history=await wait(()=>host.querySelector('[data-history-workout="'+active.workoutId+'"]'),'actual mixed History');
                check(history.querySelectorAll('[data-history-row]').length===snapshot.rows.length,'all mixed History rows');
                const detail=history.querySelector('[data-history-recorded-rows]');check(detail,'History detail');detail.open=true;
                for(const recorded of snapshot.rows){
                    const node=[...history.querySelectorAll('[data-history-row]')].find(n=>n.dataset.historyRow===recorded.id);
                    const convention=body(recorded.identity.exerciseId)?'Zero added weight':'Nominal band resistance';
                    for(const [field,t] of [['issued',recorded.issuedTarget],['actual',recorded.actual]]){
                        const value=node?.querySelector('[data-history-'+field+']')?.textContent;
                        check(value?.includes(t.load+' '+t.unit+' · '+t.reps+' reps')&&value.endsWith(' · '+convention),'recorded History preserves exact mixed load and physical meaning '+JSON.stringify({field,expected:t,actual:value}));
                    }
                }
                if(index===0){
                    for(const mode of [true,false]){
                        const recorded=snapshot.rows.find(r=>r.kind==='working'&&body(r.identity.exerciseId)===mode);
                        const node=[...history.querySelectorAll('[data-history-row]')].find(n=>n.dataset.historyRow===recorded.id);node.scrollIntoView({block:'center',behavior:'instant'});
                        await capture('program-gallery-bands-history-'+(mode?'bodyweight':'nominal'));
                    }
                }
                bandDays.push({dayId:day.dayId,workingSets:sets,receipts:receipts.length,bodyweightSets:snapshot.rows.filter(r=>r.kind==='working'&&body(r.identity.exerciseId)).length,bandSets:snapshot.rows.filter(r=>r.kind==='working'&&!body(r.identity.exerciseId)).length});
            }
            const bandExecuted=await store.read();
            check(same(bandDays.map(d=>d.workingSets),[24,25,25])&&bandDays.every(d=>d.receipts>0)&&bandDays.reduce((n,d)=>n+d.bodyweightSets,0)>0&&bandDays.reduce((n,d)=>n+d.bandSets,0)>0&&bandDays.reduce((n,d)=>n+d.bodyweightSets+d.bandSets,0)===74&&bandExecuted.finishedWorkouts.length===bandRegistered.finishedWorkouts.length+3,'actual first week exact totals');
            check(same(bandExecuted.finishedWorkouts.slice(0,bandRegistered.finishedWorkouts.length),bandRegistered.finishedWorkouts)&&bandRegistered.plans.filter(p=>p.id!==bandsPlan.id).every(p=>same(p,bandExecuted.plans.find(q=>q.id===p.id))),'other plans preserved');
            unmount();store.close();await open();mount();await idle();check(same(bandExecuted,await store.read()),'final cold replay');
            const bandsExecutionEvidence={actual:true,missingGymRefused:true,physicalStock:true,overrideRefused:true,positiveBodyweightRefused:true,zeroBandRefused:true,unregisteredBandRefused:true,exactHome:true,independentDays:true,visibleLoadConvention:true,readOnlyReview:true,exactIssuance:true,originalLogger:true,coldActiveReplay:true,actualCompletion:true,exactReceipts:true,history:true,immutablePredecessors:true,coldReplay:true,workouts:3,workingSets:74,bodyweightSets:bandDays.reduce((n,d)=>n+d.bodyweightSets,0),bandSets:bandDays.reduce((n,d)=>n+d.bandSets,0),receipts:bandDays.reduce((n,d)=>n+d.receipts,0),days:bandDays};
            const executeMixedWeek=async(week,weekStart,weekNumber)=>{
            const progressDays=[];
            for(const [index,day] of week.sessions.entries()){
                elapsed+=86400000;
                unmount();store.close();await open();await session.select(bandsPlan.id);mount();await idle();await navigateTrainingPage(document,'Home');await idle();
                const before=await store.read(),sc=await session.read();
                check(sc.status==='training_screen_ready'&&sc.selectedPlanId===bandsPlan.id&&sc.view.nextSession.weekId===week.id&&sc.view.nextSession.session.dayId===day.dayId,'exact mixed next-week scheduled day');
                const previous=new Map(weekStart.coachingReceipts.filter(r=>r.planId===bandsPlan.id&&r.dayId===day.dayId&&r.identity.gymId===bandGymId&&r.identity.attachmentId==='none'&&r.verified===true&&r.completed===true).sort((a,b)=>a.completedAt-b.completedAt).map(r=>[r.identity.slotId,r]));
                const matching=e=>{const r=previous.get(e.slotId);return r?.identity.exerciseId===e.exerciseId&&r.identity.equipmentInstanceId==='home-'+e.exerciseId?r:null;};
                const calibrations=day.exercises.filter(e=>!matching(e)).map(e=>({slotId:e.slotId,load:body(e.exerciseId)?0:20}));
                const reviewed=await session.reviewStart({workspaceRevision:sc.workspaceRevision,selections:[],calibrations});
                check(reviewed.status==='workout_start_review'&&same(before,await store.read()),'exact mixed repeat read-only review '+JSON.stringify(reviewed).slice(0,4000));
                const references=[];
                for(const e of day.exercises){
                    const prior=matching(e),decision=reviewed.reviews.find(r=>r.slotId===e.slotId),issued=reviewed.issuance.exercises.find(r=>r.identity.slotId===e.slotId);
                    const rows=reviewed.rows.filter(r=>r.identity.slotId===e.slotId&&r.kind==='working');
                    check(decision&&issued&&issued.identity.gymId===bandGymId&&issued.identity.equipmentInstanceId==='home-'+e.exerciseId&&issued.identity.attachmentId==='none'&&rows.length===e.sets&&rows.every(r=>r.target.unit==='lb'&&stock(e.exerciseId).loads.includes(r.target.load)),'exact mixed repeat scope and dose');
                    if(prior){
                        const proof=decision.performanceReference,previousActuals=[...prior.sets].sort((a,b)=>a.position-b.position).map(s=>({position:s.position,load:s.load,reps:s.reps,rir:s.rir}));
                        check(decision.referenceId===prior.receiptId&&prior.verified===true&&prior.completed===true&&prior.sets.every(s=>s.status==='performed')&&decision.reason!=='EXPLICIT_CALIBRATION','same-day exact prior receipt');
                        check(proof&&proof.receiptId===prior.receiptId&&proof.completedAt===prior.completedAt&&proof.unit===prior.unit&&proof.previousKind==='ordinary'&&same(proof.previousPrescription,prior.progressionContext)&&same(proof.actualSets,previousActuals)&&(!body(e.exerciseId)||proof.loadingMode==='bodyweight'&&previousActuals.every(s=>s.load===0)),'exact prior actual and prescription disclosure '+JSON.stringify({decision,prior}).slice(0,5000));
                        references.push({slotId:e.slotId,exerciseId:e.exerciseId,reason:decision.reason,receiptId:prior.receiptId,previous:previousActuals,current:rows.map(r=>({position:r.position,load:r.target.load,reps:r.target.reps,rir:r.target.rir}))});
                    }else check(decision.reason==='EXPLICIT_CALIBRATION'&&!decision.referenceId&&!decision.performanceReference,'new slot calibration cannot borrow any predecessor');
                }
                (await wait(()=>[...host.querySelectorAll('button')].find(b=>b.textContent==='Start workout'&&!b.disabled),'mounted mixed repeat review')).click();
                await wait(()=>host.querySelectorAll('[data-start-equipment-slot]').length===day.exercises.length,'mounted repeat stock');await idle();
                const form=host.querySelector('[data-start-equipment-slot]').closest('form');
                for(const c of calibrations)form.elements.namedItem(c.slotId).value=String(c.load);
                form.requestSubmit();const start=await wait(()=>[...host.querySelectorAll('button')].find(b=>b.textContent==='Start reviewed workout'&&!b.disabled),'mounted mixed repeat issuance');await idle();
                check(same([...host.querySelectorAll('[data-preview-row]')].map(n=>n.dataset.previewRow),reviewed.rows.map(r=>r.id))&&same(before,await store.read()),'exact mounted repeat rows and immutable review');
                const selected=[references.find(r=>body(r.exerciseId)),references.find(r=>!body(r.exerciseId))].filter(Boolean);
                for(const source of references){
                    const details=host.querySelector('[data-prescription-explanation="'+source.slotId+'"]');check(details,'named mixed prior review');details.open=true;
                    const proof=details.querySelector('[data-performance-reference]'),nodes=[...(proof?.querySelectorAll('[data-performance-reference-position]')??[])];
                    check(proof&&nodes.length===source.previous.length&&nodes.every((n,i)=>Number(n.dataset.performanceReferencePosition)===source.previous[i].position&&n.textContent.includes(source.previous[i].load+' '+(body(source.exerciseId)?'added lb':'lb nominal resistance')+' × '+source.previous[i].reps))&&details.querySelector('[data-issuance-reason]')?.dataset.issuanceReason===source.reason,'mounted every previous actual and canonical reason');
                    const current=details.querySelectorAll('[data-issued-physical-target]');
                    check(current.length===source.current.length&&[...current].every((n,i)=>n.textContent.includes(source.current[i].load+' lb · '+source.current[i].reps+' reps')&&n.textContent.includes(body(source.exerciseId)?'Zero added weight':'Nominal band resistance')),'issued review retains physical meaning and exact current targets');
                    if(selected.includes(source)){details.scrollIntoView({block:'start',behavior:'instant'});await capture('program-gallery-bands-week'+weekNumber+'-day-'+(index+1)+(body(source.exerciseId)?'-bodyweight':'-band')+'-prior');}
                    details.open=false;
                }
                start.click();await wait(()=>host.querySelector('[data-workout-exercise-heading]')&&host.querySelector('[data-row-id]'),'actual mixed repeat logger');await idle();
                const active=(await store.read()).activeWorkout;
                check(active.issuance.weekId===week.id&&active.issuance.dayId===day.dayId&&same(active.rows.map(r=>({id:r.id,target:r.issuedTarget,identity:r.identity})),reviewed.rows.map(r=>({id:r.id,target:r.target,identity:r.identity}))),'exact actual mixed repeat issuance');
                for(let i=0;i<active.rows.length;i++){
                    const row=nextWorkoutFocusRow((await store.read()).activeWorkout),saved=await logOne(300000,{reps:row.target.reps,rir:row.target.rir});
                    if(index===1&&i===0){unmount();store.close();await open();mount();await wait(()=>host.querySelector('[data-workout-exercise-heading]'),'repeat mixed active cold replay');await idle();check(same(saved,await store.read()),'exact repeat cold active replay');}
                }
                const done=await finish(),snapshot=done.finishedWorkouts.find(w=>w.workoutId===active.workoutId),receipts=done.coachingReceipts.filter(r=>r.workoutId===active.workoutId),replay=restoreHybridWorkout(snapshot),derived=deriveHybridReceipts(replay.state);
                check(snapshot.rows.every(r=>r.status==='performed'&&['load','reps','rir','unit'].every(k=>r.actual[k]===r.issuedTarget[k]))&&replay.status==='session_ready'&&same(replay.state,snapshot)&&derived.status==='receipts_ready'&&same(derived.receipts,receipts)&&receipts.length===day.exercises.length,'exact actual repeat completion and receipts');
                check(same(done.finishedWorkouts.slice(0,-1),before.finishedWorkouts)&&same(done.coachingReceipts.filter(r=>r.workoutId!==active.workoutId),before.coachingReceipts)&&same(done.gymRegistry,bandExecuted.gymRegistry)&&same(done.plans.find(p=>p.id===bandsPlan.id).weeks.map(w=>w.sessions),bandsPlan.weeks.map(w=>w.sessions)),'immutable repeat predecessor and saved prescriptions');
                progressDays.push({dayId:day.dayId,workingSets:snapshot.rows.filter(r=>r.kind==='working').length,receiptCount:receipts.length,calibrations:calibrations.length,references,bodyweightSets:snapshot.rows.filter(r=>r.kind==='working'&&body(r.identity.exerciseId)).length,bandSets:snapshot.rows.filter(r=>r.kind==='working'&&!body(r.identity.exerciseId)).length});
            }
            return progressDays;
            };
            const progressDays=await executeMixedWeek(bandsPlan.weeks[1],bandExecuted,2);
            const repeated=await store.read();
            const sum=key=>progressDays.reduce((n,d)=>n+d[key],0);
            check(same(progressDays.map(d=>d.workingSets),[24,25,25])&&progressDays.every(d=>d.receiptCount>0)&&sum('bodyweightSets')>0&&sum('bandSets')>0&&sum('bodyweightSets')+sum('bandSets')===74&&progressDays.reduce((n,d)=>n+d.references.length,0)>0,'exact week-two totals');
            check(repeated.finishedWorkouts.length===bandExecuted.finishedWorkouts.length+3&&same(repeated.finishedWorkouts.slice(0,bandExecuted.finishedWorkouts.length),bandExecuted.finishedWorkouts)&&bandExecuted.plans.filter(p=>p.id!==bandsPlan.id).every(p=>same(p,repeated.plans.find(q=>q.id===p.id))),'immutable all prior workouts and other plans');
            unmount();store.close();await open();mount();await idle();check(same(repeated,await store.read()),'exact mixed repeat cold replay');
            const bandsProgressionEvidence={actual:true,exactSameDay:true,exactPhysicalScope:true,knownReceipts:true,newSlotIsolation:true,zeroBodyweight:true,registeredBandStock:true,priorActualDisclosure:true,priorPrescriptionDisclosure:true,canonicalMountedReview:true,readOnly:true,exactIssuance:true,actualCompletion:true,exactReceipts:true,immutablePredecessors:true,coldActiveReplay:true,coldReplay:true,workouts:3,workingSets:74,bodyweightSets:sum('bodyweightSets'),bandSets:sum('bandSets'),receipts:progressDays.reduce((n,d)=>n+d.receiptCount,0),exactReferences:progressDays.reduce((n,d)=>n+d.references.length,0),newCalibrations:6,days:progressDays};
            const finalWeeks=[];
            for(let j=2;j<4;j++){
                const weekStart=await store.read(),days=await executeMixedWeek(bandsPlan.weeks[j],weekStart,j+1),after=await store.read();
                const saved=after.plans.find(p=>p.id===bandsPlan.id);
                check(saved.weeks[j].status==='completed'&&same(saved.weeks.map(w=>w.sessions),bandsPlan.weeks.map(w=>w.sessions))&&same(saved.constructionRecipe,bandsPlan.constructionRecipe),'actual final week complete with unchanged recipe and prescriptions');
                check(same(after.finishedWorkouts.slice(0,weekStart.finishedWorkouts.length),weekStart.finishedWorkouts)&&same(after.coachingReceipts.slice(0,weekStart.coachingReceipts.length),weekStart.coachingReceipts),'immutable all earlier actuals and receipts');
                finalWeeks.push({week:j+1,workingSets:days.reduce((n,d)=>n+d.workingSets,0),days});
            }
            const final=await store.read(),finalPlan=final.plans.find(p=>p.id===bandsPlan.id);
            const finalDays=finalWeeks.flatMap(w=>w.days),total=key=>finalDays.reduce((n,d)=>n+d[key],0);
            const cycleWorkouts=final.finishedWorkouts.filter(w=>w.issuance.planId===bandsPlan.id),cycleReceipts=final.coachingReceipts.filter(r=>r.planId===bandsPlan.id);
            check(same(finalWeeks.map(w=>w.workingSets),[73,72])&&same(finalDays.map(d=>d.workingSets),[24,24,25,24,24,24])&&total('bodyweightSets')>0&&total('bandSets')>0&&total('bodyweightSets')+total('bandSets')===145&&finalDays.reduce((n,d)=>n+d.references.length,0)>0,'exact remaining mixed volume, latest references and new-only calibrations');
            check(cycleWorkouts.length===12&&cycleWorkouts.flatMap(w=>w.rows.filter(r=>r.kind==='working')).length===293&&cycleReceipts.length>0&&finalPlan.weeks.every(w=>w.status==='completed')&&!final.activeWorkout&&same(finalPlan.constructionRecipe,bandsPlan.constructionRecipe),'entire actual mounted four-week cycle');
            check(same(final.finishedWorkouts.slice(0,repeated.finishedWorkouts.length),repeated.finishedWorkouts)&&same(final.coachingReceipts.slice(0,repeated.coachingReceipts.length),repeated.coachingReceipts)&&repeated.plans.filter(p=>p.id!==bandsPlan.id).every(p=>same(p,final.plans.find(q=>q.id===p.id)))&&same(final.gymRegistry,repeated.gymRegistry),'all first-half and unrelated data immutable');
            unmount();store.close();await open();await session.select(bandsPlan.id);mount();await idle();await navigateTrainingPage(document,'Home');await idle();
            const terminal=await session.read();
            check(terminal.status==='training_screen_ready'&&!terminal.view.nextSession&&host.textContent.includes('No remaining workouts')&&same(final,await store.read()),'terminal Home and cold replay');
            await capture('program-gallery-bands-completed-cycle');
            const bandsFullCycleEvidence={actual:true,allWeeksCompleted:true,exactSameDay:true,exactPhysicalScope:true,latestVerifiedReference:true,newSlotIsolation:true,zeroBodyweight:true,registeredBandStock:true,exactReceipts:true,coldReplay:true,immutablePredecessors:true,immutablePrescriptions:true,terminalCalendar:true,workouts:12,workingSets:293,additionalWorkouts:6,additionalSets:145,bodyweightSets:total('bodyweightSets'),bandSets:total('bandSets'),exactReferences:finalDays.reduce((n,d)=>n+d.references.length,0),newCalibrations:total('calibrations'),totalReceipts:cycleReceipts.length,finalWeeks};
            return {bandsExecutionEvidence,bandsProgressionEvidence,bandsFullCycleEvidence};
        })();
        // Actual editable Garage Gym mapping, after the accepted mixed cycle.
        const garageEvidence=await (async()=>{
            const garageBefore=await store.read(),{GARAGE_GYM_EQUIPMENT,garageGymStarterAudit,garageGymMovementEligible}=await import('./garage-gym-starter.mjs');
            const audit=garageGymStarterAudit(EXERCISES);check(audit,'actual garage physical audit');
            await navigateTrainingPage(document,'Program');await idle();
            const draft=host.querySelector('.wpb-rewrite-draft-discard');
            if(draft){draft.open=true;(await wait(()=>[...draft.querySelectorAll('button')].find(b=>b.textContent==='Discard plan draft'&&!b.disabled),'discard previous explicit garage draft')).click();await idle();}
            await click('[data-gallery-open]');await wait(()=>host.querySelector('[data-gallery-count="12"]'),'garage gallery');await idle();
            field(host.querySelector('[data-gallery-search]'),'Garage Gym');
            const entry=await wait(()=>host.querySelector('[data-gallery-entry="PI-6RCM-G601-1R00-000F-THR0-24"]'),'exact garage identity');await idle();
            const disclosure=entry.querySelector('[data-gallery-garage-setup]');
            check(entry.dataset.gallerySupported==='true'&&entry.querySelector('h3')?.textContent==='Garage Gym'&&disclosure?.textContent.includes(audit.setupDisclosure)&&entry.querySelector('[data-gallery-equipment]')?.textContent.includes('Pullup Bar')&&same(garageBefore,await store.read()),'garage identity, physical setup and read-only gallery');
            disclosure.scrollIntoView({block:'center',behavior:'instant'});await capture('program-gallery-garage-setup');
            await click('[data-gallery-use="PI-6RCM-G601-1R00-000F-THR0-24"]');
            const builder=await wait(()=>host.querySelector('.wpb-rewrite-builder'),'editable garage draft');await idle();
            const value=title=>[...builder.querySelectorAll('label')].find(l=>l.firstChild?.textContent===title)?.querySelector('input,select')?.value;
            check(value('Plan name')==='Garage Gym'&&value('Weekly split')==='upper_lower'&&value('Days per week')==='4'&&value('Maximum minutes per workout')==='90'&&value('Experience')==='intermediate','garage editable direction');
            await click('[data-builder-go-to="6"]');await wait(()=>host.querySelector('[data-builder-choice-details]'),'garage final choices');await idle();
            const equipment=host.querySelector('[data-builder-equipment-list]');
            check(equipment?.querySelector('h5')?.textContent==='Selected equipment'&&JSON.stringify([...equipment.querySelectorAll('li')].map(x=>x.textContent))===JSON.stringify(["Barbell","Bench","Dumbbell","Pullup Bar"])&&equipment.querySelector('p')?.textContent==='Bodyweight movements allowed.'&&host.querySelector('[data-builder-garage-setup]')?.textContent===audit.setupDisclosure&&host.querySelector('[data-builder-choice-details]').textContent.includes('Excluded exercises: '+audit.excludedExerciseIds.length),'garage exact equipment and exclusions '+equipment?.textContent);
            equipment.scrollIntoView({block:'center',behavior:'instant'});await capture('program-gallery-garage-choices');
            const reviewGarage=async()=>{
                (await wait(()=>[...host.querySelectorAll('button')].find(b=>b.textContent==='Review new plan'&&!b.disabled),'construct garage starter')).click();
                await wait(()=>host.querySelector('[data-settings-review]')||host.querySelector('[data-builder-review-refusal]'),'actual garage construction');await idle();
                const panel=host.querySelector('[data-settings-review]');check(panel,'garage must construct '+host.querySelector('[data-builder-review-refusal]')?.textContent);return panel;
            };
            const lookup=new Map(EXERCISES.map(e=>[e.id,e])),eligible=id=>garageGymMovementEligible(lookup.get(id))&&!audit.excludedExerciseIds.includes(id);
            const first=await reviewGarage(),rows=readHybridRows([...first.querySelectorAll('[data-reviewed-week-card]')]),roster=readGalleryRoster(first);
            const totals=rows.map(days=>days.reduce((n,d)=>n+d.slots.reduce((m,s)=>m+s.sets,0),0));
            const pullups=rows.map(days=>days.flatMap(d=>d.slots).filter(s=>s.id==='pullup').reduce((n,s)=>n+s.sets,0));
            check(rows.length===4&&rows.every(days=>days.map(d=>d.dayId).join(',')==='d1,d2,d3,d4'&&days.every(d=>Number.isFinite(d.minutes)&&d.minutes<=90&&d.slots.length&&d.slots.every(s=>s.sets>=2&&eligible(s.id))))&&same(totals,[88,90,89,90])&&same(pullups,[4,4,4,4])&&same(garageBefore,await store.read()),'exact garage reviewed roster and volume');
            first.querySelector('[data-reviewed-week]')?.setAttribute('open','');first.querySelector('[data-reviewed-week-card]')?.scrollIntoView({block:'center',behavior:'instant'});await capture('program-gallery-garage-review');
            (await wait(()=>[...first.querySelectorAll('button')].find(b=>b.textContent==='Cancel review'&&!b.disabled),'cancel garage review')).click();
            await wait(()=>!host.querySelector('[data-settings-review]')&&host.querySelector('.wpb-rewrite-builder'),'garage draft retained');await idle();
            check(same(garageBefore,await store.read()),'garage cancellation immutable');
            const second=await reviewGarage();
            check(same(readHybridRows([...second.querySelectorAll('[data-reviewed-week-card]')]),rows)&&same(readGalleryRoster(second),roster)&&same(garageBefore,await store.read()),'repeat exact garage review');
            (await wait(()=>[...second.querySelectorAll('button')].find(b=>b.textContent==='Apply reviewed plan'&&!b.disabled),'approve garage plan')).click();
            await wait(()=>!host.querySelector('[data-settings-review]')&&!host.querySelector('.wpb-rewrite-builder'),'garage plan saved');await idle();
            const saved=await store.read(),plan=saved.plans.find(p=>!garageBefore.plans.some(q=>q.id===p.id));
            const exactWeeks=weeks=>weeks.length===4&&weeks.every((w,i)=>w.phase==='mixed_accumulation'&&w.audit.status==='pass'&&w.audit.workingSets===totals[i]&&w.audit.days.every(d=>d.seconds<=5400)&&w.sessions.length===4&&w.sessions.every(s=>s.exercises.every(e=>eligible(e.exerciseId)&&e.sets>=2&&e.prescription.loadingMode===(lookup.get(e.exerciseId).flags.bodyweight?'bodyweight':'external_load')))&&same(w.sessions.flatMap(d=>d.exercises.filter(e=>e.prescription.role.endsWith('_strength')).map(e=>[d.dayId,e.exerciseId,e.sets,e.prescription.role])),[['d1','barbell_row',3,'primary_strength'],['d2','rdl',3,'primary_strength']])&&w.sessions.slice(2).every(d=>d.exercises.every(e=>e.prescription.role.startsWith('hypertrophy_'))));
            check(plan&&saved.plans.length===garageBefore.plans.length+1&&same(durableRoster(plan.weeks),roster)&&exactWeeks(plan.weeks)&&same(plan.preferences.equipment,GARAGE_GYM_EQUIPMENT)&&plan.preferences.allowBodyweight===true,'exact garage durable roster, anchors and loading modes');
            check(garageBefore.plans.every(p=>same(p,saved.plans.find(q=>q.id===p.id)))&&same(garageBefore.finishedWorkouts,saved.finishedWorkouts)&&same(garageBefore.coachingReceipts,saved.coachingReceipts)&&same(garageBefore.freestyleRoutineEvents,saved.freestyleRoutineEvents)&&same(garageBefore.gymRegistry,saved.gymRegistry),'only garage plan added');
            await capture('program-gallery-garage-committed');
            const recipe=await restoreSavedConstruction(plan,EXERCISES);
            check(recipe.status==='saved_construction_ready'&&recipe.construction.kind==='automatic'&&same(recipe.construction.input.equipment,GARAGE_GYM_EQUIPMENT)&&recipe.construction.input.allowBodyweight===true&&same(recipe.construction.input.excludedExerciseIds,audit.excludedExerciseIds),'exact garage recipe');
            const replay=planAutomaticCycle(recipe.construction.input);
            check(replay.status==='cycle_constructed_for_review'&&same(durableRoster(replay.proposal.weeks),roster)&&exactWeeks(replay.proposal.weeks),'independent garage reconstruction');
            unmount();store.close();await open();await session.select(plan.id);mount();await idle();check(same(saved,await store.read()),'garage cold reopen');
            await navigateTrainingPage(document,'Program');await idle();
            for(const op of ['Optimize','Refresh']){
                const scope=await wait(()=>host.querySelector('[data-reconstruction-scope]'),'garage reconstruction scope');
                check(scope.querySelector('[data-reconstruction-selected-count]')?.textContent==='4','exact garage scope');
                (await wait(()=>[...scope.querySelectorAll('button')].find(b=>b.textContent===op&&!b.disabled),'mounted garage '+op)).click();
                const expected=op+': verified reconstruction of 4 weeks, 16 sessions and 357 working sets. Exact saved prescriptions and audits match. No changes saved.';
                const proof=await wait(()=>[...host.querySelectorAll('[role="status"]')].find(n=>n.textContent===expected),'actual garage '+op+' proof');await idle();
                check(!host.querySelector('[data-settings-review]')&&same(saved,await store.read()),'garage reconstruction no writes');proof.scrollIntoView({block:'center',behavior:'instant'});await capture('program-gallery-garage-'+op.toLowerCase());
                const result=await controller.reviewPlan({operation:op.toLowerCase(),expectedWorkspaceRevision:saved.revision,sourcePlanId:plan.id,expectedPlanRevision:plan.revision,targetPolicyVersion:plan.policyVersion,construction:recipe.construction,recordConstructionRecipe:true,scopeWeekIds:plan.weeks.map(w=>w.id)});
                const e=result.evidence;
                check(result.status==='operation_unchanged'&&e?.kind==='saved_automatic_recipe_reconstructed'&&e.operation===op.toLowerCase()&&e.exactExecutable===true&&e.exactAudit===true&&e.weeks===4&&e.sessions===16&&e.workingSets===357&&same(e.weekIds,plan.weeks.map(w=>w.id))&&same(e.equipment,GARAGE_GYM_EQUIPMENT)&&e.maximumSessionSeconds<=5400&&e.recipeFingerprint===await fingerprint(plan.constructionRecipe)&&same(saved,await store.read()),'independent exact garage '+op+' proof');
            }
            // Mounted actual first and second weeks on the exact newly saved plan.
            const gymId='gallery-garage-home',body=id=>lookup.get(id).flags.bodyweight,bar=id=>lookup.get(id).flags.barbell;
            const stockId=id=>body(id)?'zero':bar(id)?'barbell':'dumbbell';
            const stocks=[{id:'zero',label:'Zero added weight',inventory:{kind:'exact',unit:'lb',loads:[0]}},
                {id:'barbell',label:'Synthetic bar and plates',inventory:{kind:'grid',unit:'lb',minimum:45,maximum:225,increment:5}},
                {id:'dumbbell',label:'Synthetic dumbbells',inventory:{kind:'grid',unit:'lb',minimum:5,maximum:100,increment:5}}];
            const inventory=id=>stocks.find(s=>s.id===stockId(id)).inventory;
            const ids=[...new Set(plan.weeks.flatMap(w=>w.sessions.flatMap(d=>d.exercises.map(e=>e.exerciseId))))];
            const gym={id:gymId,label:'Synthetic garage setup',active:true,equipment:[...GARAGE_GYM_EQUIPMENT,'bodyweight'],stocks,
                movements:ids.map(id=>({exerciseId:id,defaultId:'garage-'+id,variants:[{id:'garage-'+id,label:'Registered '+lookup.get(id).name,stockId:stockId(id),active:true,attachments:['none'],defaultAttachmentId:'none'}]}))};
            const firstSlot=plan.weeks[0].sessions[0].exercises[0];
            check((await controller.reviewGymBinding({slotId:firstSlot.slotId,exerciseId:firstSlot.exerciseId,gymId})).status!=='gym_binding_ready'&&same(saved,await store.read()),'garage missing gym refused');
            const oldGyms=await controller.readGyms(),request={operationId:'gallery-garage-register',expectedWorkspaceRevision:saved.revision,
                expectedRegistryRevision:oldGyms.registry.revision,gyms:[...structuredClone(oldGyms.registry.gyms),gym],defaultGymId:gymId};
            const gymReview=await controller.reviewGyms(request);
            check(gymReview.status==='gym_registry_review'&&(await controller.saveGyms({request,review:gymReview,approval:{accepted:true,fingerprint:gymReview.approvalFingerprint}})).status==='gym_registry_update_ready','garage exact registered stock');
            const registered=await store.read();
            check(same(registered.plans,saved.plans)&&same(registered.finishedWorkouts,saved.finishedWorkouts)&&same(registered.coachingReceipts,saved.coachingReceipts),'registration preserves original data');
            check((await controller.reviewGymBinding({slotId:firstSlot.slotId,exerciseId:firstSlot.exerciseId,gymId,manualInventory:{kind:'exact',unit:'lb',loads:[99]}})).reason==='VERIFIED_STOCK_CANNOT_BE_OVERRIDDEN','garage verified stock override refused');
            const completedWeeks=[];
            for(let weekIndex=0;weekIndex<4;weekIndex++){
                const week=plan.weeks[weekIndex],weekStart=await store.read(),days=[];
                for(const [index,day] of week.sessions.entries()){
                    elapsed+=86400000;
                    unmount();store.close();await open();await session.select(plan.id);mount();await idle();await navigateTrainingPage(document,'Home');await idle();
                    const before=await store.read(),sc=await session.read(),sets=day.exercises.reduce((n,e)=>n+e.sets,0);
                    check(sc.status==='training_screen_ready'&&sc.selectedPlanId===plan.id&&sc.view.nextSession.weekId===week.id&&sc.view.nextSession.session.dayId===day.dayId,'exact garage scheduled day');
                    check(Number((await wait(()=>host.querySelector('[data-game-plan-working-sets]'),'garage Home dose')).dataset.gamePlanWorkingSets)===sets,'garage Home exact dose');
                    const bindings=await session.reviewEquipment({selections:[]});
                    check(bindings.status==='screen_equipment_review'&&bindings.bindings.length===day.exercises.length&&bindings.bindings.every(b=>{
                        const e=day.exercises.find(e=>e.slotId===b.slotId);return e&&b.review.status==='gym_binding_ready'&&b.review.binding.gymId===gymId&&same(b.review.binding.inventory,inventory(e.exerciseId));
                    }),'garage exact physical bindings');
                    const previous=new Map(weekStart.coachingReceipts.filter(r=>r.planId===plan.id&&r.dayId===day.dayId&&r.identity.gymId===gymId&&r.identity.attachmentId==='none'&&r.verified===true&&r.completed===true).sort((a,b)=>a.completedAt-b.completedAt).map(r=>[r.identity.slotId,r]));
                    const matching=e=>{const p=previous.get(e.slotId);return p?.identity.exerciseId===e.exerciseId&&p.identity.equipmentInstanceId==='garage-'+e.exerciseId?p:null;};
                    const calibrations=day.exercises.filter(e=>!matching(e)).map(e=>({slotId:e.slotId,load:body(e.exerciseId)?0:bar(e.exerciseId)?100:25,...(e.prescription.strengthScheme?{kind:'initial_top_set'}:{})}));
                    if(weekIndex===0){
                        const pu=day.exercises.find(e=>e.exerciseId==='pullup');
                        if(pu){const bad=await session.reviewStart({workspaceRevision:sc.workspaceRevision,selections:[],calibrations:calibrations.map(c=>c.slotId===pu.slotId?{...c,load:10}:c)});
                            check(bad.status!=='workout_start_review'&&same(before,await store.read()),'positive pullup calibration refused');}
                    }
                    const review=await session.reviewStart({workspaceRevision:sc.workspaceRevision,selections:[],calibrations});
                    check(review.status==='workout_start_review'&&same(before,await store.read()),'garage read-only exact issuance '+JSON.stringify(review).slice(0,4000));
                    const inStock=r=>r.identity.gymId===gymId&&r.identity.equipmentInstanceId==='garage-'+r.identity.exerciseId&&r.identity.attachmentId==='none'&&r.target.unit==='lb'&&resolveHybridInventory(inventory(r.identity.exerciseId)).loads.includes(Math.round(r.target.load*100));
                    check(review.rows.every(inStock)&&review.rows.filter(r=>r.kind==='working').length===sets,'garage exact target stock and working dose');
                    const references=[];
                    for(const e of day.exercises){
                        const p=matching(e),decision=review.reviews.find(r=>r.slotId===e.slotId),issued=review.issuance.exercises.find(r=>r.identity.slotId===e.slotId);
                        check(decision&&issued&&issued.identity.exerciseId===e.exerciseId&&issued.targets.filter(t=>t.kind==='working').length===e.sets,'exact garage exercise scope');
                        if(p){
                            const proof=decision.performanceReference,actualSets=[...p.sets].sort((a,b)=>a.position-b.position).map(s=>({position:s.position,load:s.load,reps:s.reps,rir:s.rir,...(s.strengthSetKind?{strengthSetKind:s.strengthSetKind}:{})}));
                            check(decision.referenceId===p.receiptId&&p.sets.every(s=>s.status==='performed')&&proof&&proof.receiptId===p.receiptId&&proof.completedAt===p.completedAt&&proof.unit===p.unit&&proof.previousKind===(p.strengthScheme?'top_backoff':'ordinary')&&same(proof.previousPrescription,p.strengthScheme??p.progressionContext)&&same(proof.actualSets,actualSets),'garage exact same-day and physical previous actuals '+JSON.stringify({decision,p}).slice(0,6000));
                            if(body(e.exerciseId))check(proof.loadingMode==='bodyweight'&&actualSets.every(s=>s.load===0),'garage bodyweight receipt proof');
                            references.push({slotId:e.slotId,exerciseId:e.exerciseId,reason:decision.reason,receiptId:p.receiptId,previous:actualSets});
                        }else check(!decision.referenceId&&!decision.performanceReference,'new garage slot never borrows another day');
                    }
                    if(index<2){const id=index===0?'barbell_row':'rdl',anchor=review.issuance.exercises.find(e=>e.identity.exerciseId===id&&e.role==='primary_strength');
                        check(anchor&&anchor.targets.filter(t=>t.kind==='working').length===3&&anchor.targets.some(t=>t.kind==='warmup'),'garage real strength warmups and anchor');
                        if(weekIndex)check(references.some(r=>r.exerciseId===id&&r.previous.length===3),'garage repeat strength receipt');
                    }else check(review.issuance.exercises.every(e=>e.role.startsWith('hypertrophy_')&&e.targets.every(t=>t.kind==='working')),'garage later hypertrophy only');
                    (await wait(()=>[...host.querySelectorAll('button')].find(b=>b.textContent==='Start workout'&&!b.disabled),'garage mounted equipment review')).click();
                    await wait(()=>host.querySelectorAll('[data-start-equipment-slot]').length===day.exercises.length,'garage mounted exact stock');await idle();
                    const rows=[...host.querySelectorAll('[data-start-equipment-slot]')];
                    check(rows.every(r=>r.dataset.startEquipmentStatus==='gym_binding_ready'&&r.dataset.startEquipmentGym===gymId),'garage mounted registered gym');
                    for(const e of day.exercises.filter(e=>body(e.exerciseId)))check(rows.find(r=>r.dataset.startEquipmentSlot===e.slotId)?.querySelector('[data-start-bodyweight-stock]')?.textContent.includes('0 added lb'),'zero-added-weight stock visible');
                    const form=rows[0].closest('form');for(const c of calibrations)form.elements.namedItem(c.slotId).value=String(c.load);
                    form.requestSubmit();const begin=await wait(()=>[...host.querySelectorAll('button')].find(b=>b.textContent==='Start reviewed workout'&&!b.disabled),'garage mounted issuance');await idle();
                    const previews=[...host.querySelectorAll('[data-preview-row]')];
                    check(same(previews.map(n=>n.dataset.previewRow),review.rows.map(r=>r.id))&&same(before,await store.read()),'garage exact independent mounted review');
                    check(previews.every((n,i)=>!body(review.rows[i].identity.exerciseId)||n.hasAttribute('data-preview-bodyweight')&&n.textContent.includes('Bodyweight (0 added lb)')),'garage exact bodyweight preview');
                    if(!weekIndex&&index===0){begin.scrollIntoView({block:'center',behavior:'instant'});await capture('program-gallery-garage-first-issuance');}
                    for(const source of references){
                        const details=host.querySelector('[data-prescription-explanation="'+source.slotId+'"]');check(details,'garage named prior explanation');details.open=true;
                        const nodes=[...(details.querySelector('[data-performance-reference]')?.querySelectorAll('[data-performance-reference-position]')??[])];
                        check(nodes.length===source.previous.length&&nodes.every((n,i)=>Number(n.dataset.performanceReferencePosition)===source.previous[i].position&&n.textContent.includes(source.previous[i].load+' '+(body(source.exerciseId)?'added lb':'lb')+' × '+source.previous[i].reps))&&details.querySelector('[data-issuance-reason]')?.dataset.issuanceReason===source.reason,'garage mounted exact previous actual rows and reason');
                        if(source.exerciseId==='pullup'||index<2&&source.exerciseId===(index===0?'barbell_row':'rdl')){details.scrollIntoView({block:'center',behavior:'instant'});await capture('program-gallery-garage-week'+(weekIndex+1)+'-day-'+(index+1)+'-'+source.exerciseId+'-prior');}
                        details.open=false;
                    }
                    begin.click();await wait(()=>host.querySelector('[data-workout-exercise-heading]')&&host.querySelector('[data-row-id]'),'garage original logger');await idle();
                    const active=(await store.read()).activeWorkout;
                    check(active.issuance.planId===plan.id&&active.issuance.weekId===week.id&&active.issuance.dayId===day.dayId&&same(active.rows.map(r=>({id:r.id,target:r.issuedTarget,identity:r.identity})),review.rows.map(r=>({id:r.id,target:r.target,identity:r.identity})))&&host.querySelector('[data-workout-lineup-trigger]')&&host.querySelector('[data-workout-navigation]'),'garage exact issued rows and original logger');
                    if(!weekIndex&&index===0)await capture('program-gallery-garage-logger');
                    for(let i=0;i<active.rows.length;i++){
                        const row=nextWorkoutFocusRow((await store.read()).activeWorkout),recorded=await logOne(300000,{reps:row.target.reps,rir:row.target.rir});
                        if(index===0&&i===0){unmount();store.close();await open();mount();await wait(()=>host.querySelector('[data-workout-exercise-heading]'),'garage active cold replay');await idle();check(same(recorded,await store.read()),'garage exact active replay');}
                    }
                    const done=await finish(),snapshot=done.finishedWorkouts.find(w=>w.workoutId===active.workoutId),receipts=done.coachingReceipts.filter(r=>r.workoutId===active.workoutId),replayed=restoreHybridWorkout(snapshot),derived=deriveHybridReceipts(replayed.state);
                    check(snapshot.rows.every(r=>r.status==='performed'&&['load','reps','rir','unit'].every(k=>r.actual[k]===r.issuedTarget[k]))&&replayed.status==='session_ready'&&same(replayed.state,snapshot)&&derived.status==='receipts_ready'&&same(derived.receipts,receipts)&&same(derived.warmupReceipts,(done.warmupReceipts??[]).filter(r=>r.workoutId===active.workoutId))&&receipts.length===day.exercises.length&&receipts.reduce((n,r)=>n+r.sets.length,0)===sets,'garage exact completed and warmup receipts');
                    check(same(done.finishedWorkouts.slice(0,-1),before.finishedWorkouts)&&same(done.coachingReceipts.filter(r=>r.workoutId!==active.workoutId),before.coachingReceipts)&&same(done.gymRegistry,registered.gymRegistry)&&same(done.plans.find(p=>p.id===plan.id).weeks.map(w=>w.sessions),plan.weeks.map(w=>w.sessions)),'garage immutable preceding actuals and prescriptions');
                    await click('[data-workout-completion-history]');await idle();const history=await wait(()=>host.querySelector('[data-history-workout="'+active.workoutId+'"]'),'garage actual History');
                    check(history.querySelectorAll('[data-history-row]').length===snapshot.rows.length,'all garage original history rows');
                    const detail=history.querySelector('[data-history-recorded-rows]');check(detail,'garage History disclosure');detail.open=true;
                    for(const recorded of snapshot.rows.filter(r=>body(r.identity.exerciseId))){
                        const node=[...history.querySelectorAll('[data-history-row]')].find(n=>n.dataset.historyRow===recorded.id);
                        check(node?.querySelector('[data-history-actual]')?.textContent.endsWith(' · Zero added weight')&&recorded.actual.load===0,'exact zero added History');
                        if(recorded.identity.exerciseId==='pullup'&&recorded.position===1){node.scrollIntoView({block:'center',behavior:'instant'});await capture('program-gallery-garage-week'+(weekIndex+1)+'-day'+(index+1)+'-pullup-history');}
                    }
                    days.push({dayId:day.dayId,workingSets:sets,receiptCount:receipts.length,warmupSets:snapshot.rows.filter(r=>r.kind==='warmup').length,pullupSets:snapshot.rows.filter(r=>r.kind==='working'&&r.identity.exerciseId==='pullup').length,references:references.length,calibrations:calibrations.length});
                }
                const completed=await store.read();
                check(completed.plans.find(p=>p.id===plan.id).weeks[weekIndex].status==='completed'&&same(completed.finishedWorkouts.slice(0,weekStart.finishedWorkouts.length),weekStart.finishedWorkouts)&&same(completed.coachingReceipts.slice(0,weekStart.coachingReceipts.length),weekStart.coachingReceipts),'garage completed week immutable');
                completedWeeks.push({week:weekIndex+1,days,workingSets:days.reduce((n,d)=>n+d.workingSets,0),receiptCount:days.reduce((n,d)=>n+d.receiptCount,0),pullupSets:days.reduce((n,d)=>n+d.pullupSets,0),warmupSets:days.reduce((n,d)=>n+d.warmupSets,0),references:days.reduce((n,d)=>n+d.references,0),calibrations:days.reduce((n,d)=>n+d.calibrations,0)});
            }
            const executed=await store.read(),[firstWeek,secondWeek,...finalWeeks]=completedWeeks;
            check(firstWeek.workingSets===88&&firstWeek.receiptCount===25&&firstWeek.pullupSets===4&&firstWeek.warmupSets===6&&firstWeek.references===0&&firstWeek.calibrations===firstWeek.receiptCount&&same(firstWeek.days.map(d=>d.workingSets),[23,21,24,20]),'exact source first-week garage actuals');
            check(secondWeek.workingSets===90&&secondWeek.pullupSets===4&&secondWeek.references>0&&secondWeek.references+secondWeek.calibrations===secondWeek.receiptCount&&secondWeek.warmupSets===6&&executed.finishedWorkouts.length===registered.finishedWorkouts.length+16,'actual second-week garage progression');
            check(same(executed.finishedWorkouts.slice(0,registered.finishedWorkouts.length),registered.finishedWorkouts)&&registered.plans.filter(p=>p.id!==plan.id).every(p=>same(p,executed.plans.find(q=>q.id===p.id)))&&same(executed.plans.find(p=>p.id===plan.id).constructionRecipe,plan.constructionRecipe),'garage unrelated plans and original recipe preserved');
            unmount();store.close();await open();mount();await idle();check(same(executed,await store.read()),'garage completed cold replay');
            const finalPlan=executed.plans.find(p=>p.id===plan.id),allWorkouts=executed.finishedWorkouts.filter(w=>w.issuance.planId===plan.id),allReceipts=executed.coachingReceipts.filter(r=>r.planId===plan.id);
            const sum=(rows,k)=>rows.reduce((n,d)=>n+d[k],0);
            check(same(finalWeeks.map(w=>w.workingSets),[89,90])&&same(finalWeeks.map(w=>w.pullupSets),[4,4])&&finalWeeks.every(w=>w.references+w.calibrations===w.receiptCount&&w.references>0&&w.warmupSets===6),'exact final two garage weeks');
            check(finalPlan.weeks.every(w=>w.status==='completed')&&allWorkouts.length===16&&allWorkouts.flatMap(w=>w.rows.filter(r=>r.kind==='working')).length===357&&allReceipts.length===sum(completedWeeks,'receiptCount')&&!executed.activeWorkout,'full actual garage cycle exact');
            await session.select(plan.id);await navigateTrainingPage(document,'Home');await idle();
            const terminal=await session.read();check(terminal.status==='training_screen_ready'&&!terminal.view.nextSession&&host.textContent.includes('No remaining workouts')&&same(executed,await store.read()),'terminal garage Home and cold replay');
            await capture('program-gallery-garage-complete');
            const fullCycle={actual:true,allWeeksCompleted:true,exactSameDay:true,exactPhysicalScope:true,latestVerifiedReference:true,newSlotIsolation:true,zeroBodyweight:true,registeredStock:true,exactReceipts:true,exactWarmupReceipts:true,coldReplay:true,immutablePredecessors:true,immutablePrescriptions:true,terminalCalendar:true,workouts:16,workingSets:357,totalReceipts:allReceipts.length,warmupSets:sum(completedWeeks,'warmupSets'),pullupSets:sum(completedWeeks,'pullupSets'),additionalWorkouts:8,additionalSets:179,exactReferences:sum(finalWeeks,'references'),newCalibrations:sum(finalWeeks,'calibrations'),finalWeeks};
            const execution={actual:true,missingGymRefused:true,physicalStock:true,overrideRefused:true,positivePullupRefused:true,exactHome:true,earlyStrength:true,realWarmups:true,lateHypertrophy:true,readOnlyReview:true,exactIssuance:true,originalLogger:true,coldActiveReplay:true,actualCompletion:true,exactReceipts:true,history:true,immutablePredecessors:true,coldReplay:true,exactSameDay:true,exactPhysicalScope:true,priorActualDisclosure:true,newSlotIsolation:true,workouts:8,workingSets:178,firstWeek,secondWeek};
            return {actual:true,exactIdentity:true,setupDisclosure:true,editableChoices:true,exactEquipment:true,exactExclusions:true,physicalEligibility:true,pullupWork:true,productiveSets:true,timeCap:true,exactAnchors:true,lateHypertrophy:true,cancel:true,exactRepeatedReview:true,actualCommit:true,exactRoster:true,canonicalRecipe:true,strictReconstruction:true,coldReplay:true,optimize:true,refresh:true,immutablePredecessors:true,weeks:4,sessions:16,workingSets:357,weeklySets:totals,pullupWeeks:pullups,execution,fullCycle};
        })();
        // Actual editable Dumbbell Upper / Lower — 2 day mapping, after the accepted mixed cycle.
        const twoDayEvidence=await (async()=>{
            const twoDayBefore=await store.read(),{TWO_DAY_DUMBBELL_EQUIPMENT,twoDayDumbbellStarterAudit,twoDayDumbbellMovementEligible}=await import('./garage-gym-starter.mjs');
            const audit=twoDayDumbbellStarterAudit(EXERCISES);check(audit,'actual two-day physical audit');
            await navigateTrainingPage(document,'Program');await idle();
            const draft=host.querySelector('.wpb-rewrite-draft-discard');
            if(draft){draft.open=true;(await wait(()=>[...draft.querySelectorAll('button')].find(b=>b.textContent==='Discard plan draft'&&!b.disabled),'discard previous explicit two-day draft')).click();await idle();}
            await click('[data-gallery-open]');await wait(()=>host.querySelector('[data-gallery-count="12"]'),'two-day gallery');await idle();
            field(host.querySelector('[data-gallery-search]'),'Dumbbell Upper / Lower — 2 day');
            const entry=await wait(()=>host.querySelector('[data-gallery-entry="PI-6RAJ-C400-1G00-000F-EW90-4M"]'),'exact two-day identity');await idle();
            const disclosure=entry.querySelector('[data-gallery-two-day-setup]');
            check(entry.dataset.gallerySupported==='true'&&entry.querySelector('h3')?.textContent==='Dumbbell Upper / Lower — 2 day'&&disclosure?.textContent.includes(audit.setupDisclosure)&&entry.querySelector('[data-gallery-equipment]')?.textContent.includes('Dumbbell, Bench')&&same(twoDayBefore,await store.read()),'two-day identity, physical setup and read-only gallery');
            disclosure.scrollIntoView({block:'center',behavior:'instant'});await capture('program-gallery-two-day-setup');
            await click('[data-gallery-use="PI-6RAJ-C400-1G00-000F-EW90-4M"]');
            const builder=await wait(()=>host.querySelector('.wpb-rewrite-builder'),'editable two-day draft');await idle();
            const value=title=>[...builder.querySelectorAll('label')].find(l=>l.firstChild?.textContent===title)?.querySelector('input,select')?.value;
            check(value('Plan name')==='Dumbbell Upper / Lower — 2 day'&&value('Weekly split')==='upper_lower'&&value('Days per week')==='2'&&value('Maximum minutes per workout')==='90'&&value('Experience')==='novice'&&value('Volume approach')==='minimalist','two-day editable direction');
            await click('[data-builder-go-to="6"]');await wait(()=>host.querySelector('[data-builder-choice-details]'),'two-day final choices');await idle();
            const equipment=host.querySelector('[data-builder-equipment-list]');
            check(equipment?.querySelector('h5')?.textContent==='Selected equipment'&&JSON.stringify([...equipment.querySelectorAll('li')].map(x=>x.textContent))===JSON.stringify(["Dumbbell","Bench"])&&equipment.querySelector('p')?.textContent==='Bodyweight movements excluded.'&&host.querySelector('[data-builder-two-day-setup]')?.textContent===audit.setupDisclosure&&host.querySelector('[data-builder-choice-details]').textContent.includes('Excluded exercises: '+audit.excludedExerciseIds.length),'two-day exact equipment and exclusions '+equipment?.textContent);
            equipment.scrollIntoView({block:'center',behavior:'instant'});await capture('program-gallery-two-day-choices');
            const reviewTwoDay=async()=>{
                (await wait(()=>[...host.querySelectorAll('button')].find(b=>b.textContent==='Review new plan'&&!b.disabled),'construct two-day starter')).click();
                await wait(()=>host.querySelector('[data-settings-review]')||host.querySelector('[data-builder-review-refusal]'),'actual two-day construction');await idle();
                const panel=host.querySelector('[data-settings-review]');check(panel,'two-day must construct '+host.querySelector('[data-builder-review-refusal]')?.textContent);return panel;
            };
            const lookup=new Map(EXERCISES.map(e=>[e.id,e])),eligible=id=>twoDayDumbbellMovementEligible(lookup.get(id))&&!audit.excludedExerciseIds.includes(id);
            const first=await reviewTwoDay(),rows=readHybridRows([...first.querySelectorAll('[data-reviewed-week-card]')]),roster=readGalleryRoster(first);
            const totals=rows.map(days=>days.reduce((n,d)=>n+d.slots.reduce((m,s)=>m+s.sets,0),0));
            const daySets=rows.map(days=>days.map(d=>d.slots.reduce((n,s)=>n+s.sets,0)));
            check(rows.length===4&&rows.every(days=>days.map(d=>d.dayId).join(',')==='d1,d2'&&days.every(d=>Number.isFinite(d.minutes)&&d.minutes<=90&&d.slots.length&&d.slots.every(s=>s.sets>=2&&eligible(s.id))))&&same(totals,[47,47,48,48])&&same(daySets,[[26,21],[26,21],[27,21],[27,21]])&&same(twoDayBefore,await store.read()),'exact two-day reviewed roster and volume');
            check([...first.querySelectorAll('[data-reviewed-week-card]')].every(card=>same([...card.querySelectorAll('[data-reviewed-day-intent]')].map(n=>n.dataset.reviewedDayIntent),['upper','lower'])&&same([...card.querySelectorAll('[data-reviewed-day-intent]')].map(n=>n.querySelector('h4')?.textContent),['Day 1 · Upper','Day 2 · Lower'])),'named exact two-day review');
            first.querySelector('[data-reviewed-week]')?.setAttribute('open','');first.querySelector('[data-reviewed-week-card]')?.scrollIntoView({block:'center',behavior:'instant'});await capture('program-gallery-two-day-review');
            (await wait(()=>[...first.querySelectorAll('button')].find(b=>b.textContent==='Cancel review'&&!b.disabled),'cancel two-day review')).click();
            await wait(()=>!host.querySelector('[data-settings-review]')&&host.querySelector('.wpb-rewrite-builder'),'two-day draft retained');await idle();
            check(same(twoDayBefore,await store.read()),'two-day cancellation immutable');
            const second=await reviewTwoDay();
            check(same(readHybridRows([...second.querySelectorAll('[data-reviewed-week-card]')]),rows)&&same(readGalleryRoster(second),roster)&&same(twoDayBefore,await store.read()),'repeat exact two-day review');
            (await wait(()=>[...second.querySelectorAll('button')].find(b=>b.textContent==='Apply reviewed plan'&&!b.disabled),'approve two-day plan')).click();
            await wait(()=>!host.querySelector('[data-settings-review]')&&!host.querySelector('.wpb-rewrite-builder'),'two-day plan saved');await idle();
            const saved=await store.read(),plan=saved.plans.find(p=>!twoDayBefore.plans.some(q=>q.id===p.id));
            const exactWeeks=weeks=>weeks.length===4&&weeks.every((w,i)=>w.phase==='hypertrophy_accumulation'&&w.audit.status==='pass'&&w.audit.workingSets===totals[i]&&w.audit.days.every(d=>d.seconds<=5400)&&w.sessions.length===2&&w.sessions.every(s=>s.exercises.every(e=>eligible(e.exerciseId)&&e.sets>=2&&e.prescription.loadingMode==='external_load'&&e.prescription.role.startsWith('hypertrophy_')))&&['chest','back','side_delts','rear_delts','biceps','triceps','quads','hamstrings','glutes','calves','core'].every(m=>w.sessions.some(s=>s.exercises.some(e=>lookup.get(e.exerciseId).muscles[m]?.credit===1))));
            check(plan&&saved.plans.length===twoDayBefore.plans.length+1&&same(durableRoster(plan.weeks),roster)&&exactWeeks(plan.weeks)&&same(plan.preferences.equipment,TWO_DAY_DUMBBELL_EQUIPMENT)&&plan.preferences.allowBodyweight===false,'exact two-day durable roster, anchors and loading modes');
            check(twoDayBefore.plans.every(p=>same(p,saved.plans.find(q=>q.id===p.id)))&&same(twoDayBefore.finishedWorkouts,saved.finishedWorkouts)&&same(twoDayBefore.coachingReceipts,saved.coachingReceipts)&&same(twoDayBefore.freestyleRoutineEvents,saved.freestyleRoutineEvents)&&same(twoDayBefore.gymRegistry,saved.gymRegistry),'only two-day plan added');
            await capture('program-gallery-two-day-committed');
            const recipe=await restoreSavedConstruction(plan,EXERCISES);
            check(recipe.status==='saved_construction_ready'&&recipe.construction.kind==='automatic'&&same(recipe.construction.input.equipment,TWO_DAY_DUMBBELL_EQUIPMENT)&&recipe.construction.input.allowBodyweight===false&&same(recipe.construction.input.excludedExerciseIds,audit.excludedExerciseIds),'exact two-day recipe');
            const replay=planAutomaticCycle(recipe.construction.input);
            check(replay.status==='cycle_constructed_for_review'&&same(durableRoster(replay.proposal.weeks),roster)&&exactWeeks(replay.proposal.weeks),'independent two-day reconstruction');
            unmount();store.close();await open();await session.select(plan.id);mount();await idle();check(same(saved,await store.read()),'two-day cold reopen');
            await navigateTrainingPage(document,'Program');await idle();
            for(const op of ['Optimize','Refresh']){
                const scope=await wait(()=>host.querySelector('[data-reconstruction-scope]'),'two-day reconstruction scope');
                check(scope.querySelector('[data-reconstruction-selected-count]')?.textContent==='4','exact two-day scope');
                (await wait(()=>[...scope.querySelectorAll('button')].find(b=>b.textContent===op&&!b.disabled),'mounted two-day '+op)).click();
                const expected=op+': verified reconstruction of 4 weeks, 8 sessions and 190 working sets. Exact saved prescriptions and audits match. No changes saved.';
                const proof=await wait(()=>[...host.querySelectorAll('[role="status"]')].find(n=>n.textContent===expected),'actual two-day '+op+' proof');await idle();
                check(!host.querySelector('[data-settings-review]')&&same(saved,await store.read()),'two-day reconstruction no writes');proof.scrollIntoView({block:'center',behavior:'instant'});await capture('program-gallery-two-day-'+op.toLowerCase());
                const result=await controller.reviewPlan({operation:op.toLowerCase(),expectedWorkspaceRevision:saved.revision,sourcePlanId:plan.id,expectedPlanRevision:plan.revision,targetPolicyVersion:plan.policyVersion,construction:recipe.construction,recordConstructionRecipe:true,scopeWeekIds:plan.weeks.map(w=>w.id)});
                const e=result.evidence;
                check(result.status==='operation_unchanged'&&e?.kind==='saved_automatic_recipe_reconstructed'&&e.operation===op.toLowerCase()&&e.exactExecutable===true&&e.exactAudit===true&&e.weeks===4&&e.sessions===8&&e.workingSets===190&&same(e.weekIds,plan.weeks.map(w=>w.id))&&same(e.equipment,TWO_DAY_DUMBBELL_EQUIPMENT)&&e.maximumSessionSeconds<=5400&&e.recipeFingerprint===await fingerprint(plan.constructionRecipe)&&same(saved,await store.read()),'independent exact two-day '+op+' proof');
            }
            // Mounted actual first and second weeks on the exact newly saved plan.
            const gymId='gallery-two-day-home',body=id=>false;
            const stocks=[{id:'dumbbell',label:'Synthetic registered dumbbell stock',inventory:{kind:'grid',unit:'lb',minimum:5,maximum:100,increment:5}}],stockId=id=>'dumbbell',inventory=id=>stocks[0].inventory;
            const ids=[...new Set(plan.weeks.flatMap(w=>w.sessions.flatMap(d=>d.exercises.map(e=>e.exerciseId))))];
            const gym={id:gymId,label:'Synthetic two-day setup',active:true,equipment:[...TWO_DAY_DUMBBELL_EQUIPMENT],stocks,
                movements:ids.map(id=>({exerciseId:id,defaultId:'two-day-'+id,variants:[{id:'two-day-'+id,label:'Registered '+lookup.get(id).name,stockId:stockId(id),active:true,attachments:['none'],defaultAttachmentId:'none'}]}))};
            const firstSlot=plan.weeks[0].sessions[0].exercises[0];
            check((await controller.reviewGymBinding({slotId:firstSlot.slotId,exerciseId:firstSlot.exerciseId,gymId})).status!=='gym_binding_ready'&&same(saved,await store.read()),'two-day missing gym refused');
            const oldGyms=await controller.readGyms(),request={operationId:'gallery-two-day-register',expectedWorkspaceRevision:saved.revision,
                expectedRegistryRevision:oldGyms.registry.revision,gyms:[...structuredClone(oldGyms.registry.gyms),gym],defaultGymId:gymId};
            const gymReview=await controller.reviewGyms(request);
            check(gymReview.status==='gym_registry_review'&&(await controller.saveGyms({request,review:gymReview,approval:{accepted:true,fingerprint:gymReview.approvalFingerprint}})).status==='gym_registry_update_ready','two-day exact registered stock');
            const registered=await store.read();
            check(same(registered.plans,saved.plans)&&same(registered.finishedWorkouts,saved.finishedWorkouts)&&same(registered.coachingReceipts,saved.coachingReceipts),'registration preserves original data');
            check((await controller.reviewGymBinding({slotId:firstSlot.slotId,exerciseId:firstSlot.exerciseId,gymId,manualInventory:{kind:'exact',unit:'lb',loads:[99]}})).reason==='VERIFIED_STOCK_CANNOT_BE_OVERRIDDEN','two-day verified stock override refused');
            const completedWeeks=[];
            for(let weekIndex=0;weekIndex<4;weekIndex++){
                const week=plan.weeks[weekIndex],weekStart=await store.read(),days=[];
                for(const [index,day] of week.sessions.entries()){
                    elapsed+=86400000;
                    unmount();store.close();await open();await session.select(plan.id);mount();await idle();await navigateTrainingPage(document,'Home');await idle();
                    const before=await store.read(),sc=await session.read(),sets=day.exercises.reduce((n,e)=>n+e.sets,0);
                    check(sc.status==='training_screen_ready'&&sc.selectedPlanId===plan.id&&sc.view.nextSession.weekId===week.id&&sc.view.nextSession.session.dayId===day.dayId,'exact two-day scheduled day');
                    check(Number((await wait(()=>host.querySelector('[data-game-plan-working-sets]'),'two-day Home dose')).dataset.gamePlanWorkingSets)===sets,'two-day Home exact dose');
                    const bindings=await session.reviewEquipment({selections:[]});
                    check(bindings.status==='screen_equipment_review'&&bindings.bindings.length===day.exercises.length&&bindings.bindings.every(b=>{
                        const e=day.exercises.find(e=>e.slotId===b.slotId);return e&&b.review.status==='gym_binding_ready'&&b.review.binding.gymId===gymId&&same(b.review.binding.inventory,inventory(e.exerciseId));
                    }),'two-day exact physical bindings');
                    const previous=new Map(weekStart.coachingReceipts.filter(r=>r.planId===plan.id&&r.dayId===day.dayId&&r.identity.gymId===gymId&&r.identity.attachmentId==='none'&&r.verified===true&&r.completed===true).sort((a,b)=>a.completedAt-b.completedAt).map(r=>[r.identity.slotId,r]));
                    const matching=e=>{const p=previous.get(e.slotId);return p?.identity.exerciseId===e.exerciseId&&p.identity.equipmentInstanceId==='two-day-'+e.exerciseId?p:null;};
                    const calibrations=day.exercises.filter(e=>!matching(e)).map(e=>({slotId:e.slotId,load:25}));
                    if(weekIndex===0){
                        const bad=await session.reviewStart({workspaceRevision:sc.workspaceRevision,selections:[],calibrations:calibrations.map((c,i)=>i===0?{...c,load:27}:c)});
                        check(bad.status!=='workout_start_review'&&same(before,await store.read()),'unregistered dumbbell load refused');
                    }
                    const review=await session.reviewStart({workspaceRevision:sc.workspaceRevision,selections:[],calibrations});
                    check(review.status==='workout_start_review'&&same(before,await store.read()),'two-day read-only exact issuance '+JSON.stringify(review).slice(0,4000));
                    const inStock=r=>r.identity.gymId===gymId&&r.identity.equipmentInstanceId==='two-day-'+r.identity.exerciseId&&r.identity.attachmentId==='none'&&r.target.unit==='lb'&&resolveHybridInventory(inventory(r.identity.exerciseId)).loads.includes(Math.round(r.target.load*100));
                    check(review.rows.every(inStock)&&review.rows.filter(r=>r.kind==='working').length===sets,'two-day exact target stock and working dose');
                    const references=[];
                    for(const e of day.exercises){
                        const p=matching(e),decision=review.reviews.find(r=>r.slotId===e.slotId),issued=review.issuance.exercises.find(r=>r.identity.slotId===e.slotId);
                        check(decision&&issued&&issued.identity.exerciseId===e.exerciseId&&issued.targets.filter(t=>t.kind==='working').length===e.sets,'exact two-day exercise scope');
                        if(p){
                            const proof=decision.performanceReference,actualSets=[...p.sets].sort((a,b)=>a.position-b.position).map(s=>({position:s.position,load:s.load,reps:s.reps,rir:s.rir,...(s.strengthSetKind?{strengthSetKind:s.strengthSetKind}:{})}));
                            check(decision.referenceId===p.receiptId&&p.sets.every(s=>s.status==='performed')&&proof&&proof.receiptId===p.receiptId&&proof.completedAt===p.completedAt&&proof.unit===p.unit&&proof.previousKind===(p.strengthScheme?'top_backoff':'ordinary')&&same(proof.previousPrescription,p.strengthScheme??p.progressionContext)&&same(proof.actualSets,actualSets),'two-day exact same-day and physical previous actuals '+JSON.stringify({decision,p}).slice(0,6000));
                            if(body(e.exerciseId))check(proof.loadingMode==='bodyweight'&&actualSets.every(s=>s.load===0),'two-day bodyweight receipt proof');
                            references.push({slotId:e.slotId,exerciseId:e.exerciseId,reason:decision.reason,receiptId:p.receiptId,previous:actualSets});
                        }else check(!decision.referenceId&&!decision.performanceReference,'new two-day slot never borrows another day');
                    }
                    check(review.issuance.exercises.every(e=>e.role.startsWith('hypertrophy_')&&e.targets.every(t=>t.kind==='working')),'two-day productive hypertrophy only');
                    (await wait(()=>[...host.querySelectorAll('button')].find(b=>b.textContent==='Start workout'&&!b.disabled),'two-day mounted equipment review')).click();
                    await wait(()=>host.querySelectorAll('[data-start-equipment-slot]').length===day.exercises.length,'two-day mounted exact stock');await idle();
                    const rows=[...host.querySelectorAll('[data-start-equipment-slot]')];
                    check(rows.every(r=>r.dataset.startEquipmentStatus==='gym_binding_ready'&&r.dataset.startEquipmentGym===gymId),'two-day mounted registered gym');
                    for(const e of day.exercises.filter(e=>body(e.exerciseId)))check(rows.find(r=>r.dataset.startEquipmentSlot===e.slotId)?.querySelector('[data-start-bodyweight-stock]')?.textContent.includes('0 added lb'),'zero-added-weight stock visible');
                    const form=rows[0].closest('form');for(const c of calibrations)form.elements.namedItem(c.slotId).value=String(c.load);
                    form.requestSubmit();const begin=await wait(()=>[...host.querySelectorAll('button')].find(b=>b.textContent==='Start reviewed workout'&&!b.disabled),'two-day mounted issuance');await idle();
                    const previews=[...host.querySelectorAll('[data-preview-row]')];
                    check(same(previews.map(n=>n.dataset.previewRow),review.rows.map(r=>r.id))&&same(before,await store.read()),'two-day exact independent mounted review');
                    check(previews.every((n,i)=>!body(review.rows[i].identity.exerciseId)||n.hasAttribute('data-preview-bodyweight')&&n.textContent.includes('Bodyweight (0 added lb)')),'two-day exact bodyweight preview');
                    if(!weekIndex&&index===0){begin.scrollIntoView({block:'center',behavior:'instant'});await capture('program-gallery-two-day-first-issuance');}
                    for(const source of references){
                        const details=host.querySelector('[data-prescription-explanation="'+source.slotId+'"]');check(details,'two-day named prior explanation');details.open=true;
                        const nodes=[...(details.querySelector('[data-performance-reference]')?.querySelectorAll('[data-performance-reference-position]')??[])];
                        check(nodes.length===source.previous.length&&nodes.every((n,i)=>Number(n.dataset.performanceReferencePosition)===source.previous[i].position&&n.textContent.includes(source.previous[i].load+' '+(body(source.exerciseId)?'added lb':'lb')+' × '+source.previous[i].reps))&&details.querySelector('[data-issuance-reason]')?.dataset.issuanceReason===source.reason,'two-day mounted exact previous actual rows and reason');
                        if(references[0]===source&&(weekIndex===1||weekIndex===3)){details.scrollIntoView({block:'center',behavior:'instant'});await capture('program-gallery-two-day-week'+(weekIndex+1)+'-day-'+(index+1)+'-'+source.exerciseId+'-prior');}
                        details.open=false;
                    }
                    begin.click();await wait(()=>host.querySelector('[data-workout-exercise-heading]')&&host.querySelector('[data-row-id]'),'two-day original logger');await idle();
                    const active=(await store.read()).activeWorkout;
                    check(active.issuance.planId===plan.id&&active.issuance.weekId===week.id&&active.issuance.dayId===day.dayId&&same(active.rows.map(r=>({id:r.id,target:r.issuedTarget,identity:r.identity})),review.rows.map(r=>({id:r.id,target:r.target,identity:r.identity})))&&host.querySelector('[data-workout-lineup-trigger]')&&host.querySelector('[data-workout-navigation]'),'two-day exact issued rows and original logger');
                    if(!weekIndex&&index===0)await capture('program-gallery-two-day-logger');
                    for(let i=0;i<active.rows.length;i++){
                        const row=nextWorkoutFocusRow((await store.read()).activeWorkout),recorded=await logOne(300000,{reps:row.target.reps,rir:row.target.rir});
                        if(index===0&&i===0){unmount();store.close();await open();mount();await wait(()=>host.querySelector('[data-workout-exercise-heading]'),'two-day active cold replay');await idle();check(same(recorded,await store.read()),'two-day exact active replay');}
                    }
                    const done=await finish(),snapshot=done.finishedWorkouts.find(w=>w.workoutId===active.workoutId),receipts=done.coachingReceipts.filter(r=>r.workoutId===active.workoutId),replayed=restoreHybridWorkout(snapshot),derived=deriveHybridReceipts(replayed.state);
                    check(snapshot.rows.every(r=>r.status==='performed'&&['load','reps','rir','unit'].every(k=>r.actual[k]===r.issuedTarget[k]))&&replayed.status==='session_ready'&&same(replayed.state,snapshot)&&derived.status==='receipts_ready'&&same(derived.receipts,receipts)&&same(derived.warmupReceipts,(done.warmupReceipts??[]).filter(r=>r.workoutId===active.workoutId))&&receipts.length===day.exercises.length&&receipts.reduce((n,r)=>n+r.sets.length,0)===sets,'two-day exact completed and warmup receipts');
                    check(same(done.finishedWorkouts.slice(0,-1),before.finishedWorkouts)&&same(done.coachingReceipts.filter(r=>r.workoutId!==active.workoutId),before.coachingReceipts)&&same(done.gymRegistry,registered.gymRegistry)&&same(done.plans.find(p=>p.id===plan.id).weeks.map(w=>w.sessions),plan.weeks.map(w=>w.sessions)),'two-day immutable preceding actuals and prescriptions');
                    await click('[data-workout-completion-history]');await idle();const history=await wait(()=>host.querySelector('[data-history-workout="'+active.workoutId+'"]'),'two-day actual History');
                    check(history.querySelectorAll('[data-history-row]').length===snapshot.rows.length,'all two-day original history rows');
                    const detail=history.querySelector('[data-history-recorded-rows]');check(detail,'two-day History disclosure');detail.open=true;
                    for(const recorded of snapshot.rows){
                        const node=[...history.querySelectorAll('[data-history-row]')].find(n=>n.dataset.historyRow===recorded.id);
                        check(node?.querySelector('[data-history-actual]')?.textContent.includes(recorded.actual.load+' lb · '+recorded.actual.reps+' reps'),'exact two-day actual History');
                    }
                    if(index===0&&(weekIndex===0||weekIndex===3)){detail.scrollIntoView({block:'start',behavior:'instant'});await capture('program-gallery-two-day-week'+(weekIndex+1)+'-history');}
                    days.push({dayId:day.dayId,workingSets:sets,receiptCount:receipts.length,warmupSets:snapshot.rows.filter(r=>r.kind==='warmup').length,pullupSets:snapshot.rows.filter(r=>r.kind==='working'&&r.identity.exerciseId==='pullup').length,references:references.length,calibrations:calibrations.length});
                }
                const completed=await store.read();
                check(completed.plans.find(p=>p.id===plan.id).weeks[weekIndex].status==='completed'&&same(completed.finishedWorkouts.slice(0,weekStart.finishedWorkouts.length),weekStart.finishedWorkouts)&&same(completed.coachingReceipts.slice(0,weekStart.coachingReceipts.length),weekStart.coachingReceipts),'two-day completed week immutable');
                completedWeeks.push({week:weekIndex+1,days,workingSets:days.reduce((n,d)=>n+d.workingSets,0),receiptCount:days.reduce((n,d)=>n+d.receiptCount,0),pullupSets:days.reduce((n,d)=>n+d.pullupSets,0),warmupSets:days.reduce((n,d)=>n+d.warmupSets,0),references:days.reduce((n,d)=>n+d.references,0),calibrations:days.reduce((n,d)=>n+d.calibrations,0)});
            }
            const executed=await store.read(),[firstWeek,...remaining]=completedWeeks,sum=(rows,k)=>rows.reduce((n,d)=>n+d[k],0);
            check(firstWeek.workingSets===47&&firstWeek.receiptCount===14&&firstWeek.references===0&&firstWeek.calibrations===14&&same(firstWeek.days.map(d=>d.workingSets),[26,21]),'exact source first-week two-day actuals');
            check(same(completedWeeks.map(w=>w.workingSets),[47,47,48,48])&&same(completedWeeks.map(w=>w.days.map(d=>d.workingSets)),daySets)&&sum(remaining,'references')===42&&sum(remaining,'calibrations')===0&&sum(completedWeeks,'receiptCount')===56&&completedWeeks.every(w=>w.warmupSets===0&&w.pullupSets===0),'exact complete two-day source progression and productive dose');
            check(same(executed.finishedWorkouts.slice(0,registered.finishedWorkouts.length),registered.finishedWorkouts)&&registered.plans.filter(p=>p.id!==plan.id).every(p=>same(p,executed.plans.find(q=>q.id===p.id)))&&same(executed.plans.find(p=>p.id===plan.id).constructionRecipe,plan.constructionRecipe),'two-day unrelated plans and original recipe preserved');
            const finalPlan=executed.plans.find(p=>p.id===plan.id),allWorkouts=executed.finishedWorkouts.filter(w=>w.issuance.planId===plan.id),allReceipts=executed.coachingReceipts.filter(r=>r.planId===plan.id);
            check(finalPlan.weeks.every(w=>w.status==='completed')&&allWorkouts.length===8&&allWorkouts.flatMap(w=>w.rows.filter(r=>r.kind==='working')).length===190&&allReceipts.length===56&&!executed.activeWorkout,'complete mounted two-day actual cycle');
            unmount();store.close();await open();await session.select(plan.id);mount();await idle();await navigateTrainingPage(document,'Home');await idle();
            const terminal=await session.read();check(terminal.status==='training_screen_ready'&&!terminal.view.nextSession&&host.textContent.includes('No remaining workouts')&&same(executed,await store.read()),'terminal two-day Home and cold replay');
            await capture('program-gallery-two-day-complete');
            const fullCycle={actual:true,allWeeksCompleted:true,missingGymRefused:true,overrideRefused:true,unregisteredLoadRefused:true,exactHome:true,exactSameDay:true,exactPhysicalScope:true,latestVerifiedReference:true,newSlotIsolation:true,priorPrescription:true,priorActuals:true,exactStock:true,readOnlyReview:true,exactIssuance:true,originalLogger:true,exactReceipts:true,history:true,coldReplay:true,immutablePredecessors:true,immutablePrescriptions:true,terminalCalendar:true,workouts:8,workingSets:190,totalReceipts:56,exactReferences:42,newCalibrations:0,completedWeeks};
            return {actual:true,exactIdentity:true,setupDisclosure:true,editableChoices:true,exactEquipment:true,exactExclusions:true,physicalEligibility:true,wholeBodyDirectCoverage:true,productiveSets:true,timeCap:true,exactTopology:true,minimalistIntent:true,cancel:true,exactRepeatedReview:true,actualCommit:true,exactRoster:true,canonicalRecipe:true,strictReconstruction:true,coldReplay:true,optimize:true,refresh:true,immutablePredecessors:true,weeks:4,sessions:8,workingSets:190,weeklySets:totals,daySets,fullCycle};
        })();
        const arnoldEvidence=await (async()=>{
            const arnoldBefore=await store.read(),{DEFAULT_BUILDER_EQUIPMENT}=await import('./browser-builder-choices.mjs');
            const intents=['chest_back','shoulders_arms','legs','chest_back','shoulders_arms','legs'];
            await navigateTrainingPage(document,'Program');await idle();
            const draft=host.querySelector('.wpb-rewrite-draft-discard');
            if(draft){draft.open=true;(await wait(()=>[...draft.querySelectorAll('button')].find(b=>b.textContent==='Discard plan draft'&&!b.disabled),'discard previous explicit Arnold draft')).click();await idle();}
            await click('[data-gallery-open]');await wait(()=>host.querySelector('[data-gallery-count="12"]'),'Arnold gallery');await idle();
            field(host.querySelector('[data-gallery-search]'),'Arnold Split — 6 day');
            const entry=await wait(()=>host.querySelector('[data-gallery-entry="PI-6T66-C60F-ZR00-000F-VP70-RW"]'),'exact Arnold identity');await idle();
            const disclosure=entry.querySelector('[data-gallery-arnold-setup]');
            check(entry.dataset.gallerySupported==='true'&&entry.querySelector('h3')?.textContent==='Arnold Split — 6 day'&&disclosure?.textContent.includes('Chest + Back / Shoulders + Arms / Legs')&&disclosure.textContent.includes('not a copy of the original seed')&&same(arnoldBefore,await store.read()),'exact Arnold identity, six-day disclosure and read-only gallery');
            disclosure.scrollIntoView({block:'center',behavior:'instant'});await capture('program-gallery-arnold-setup');
            await click('[data-gallery-use="PI-6T66-C60F-ZR00-000F-VP70-RW"]');
            const builder=await wait(()=>host.querySelector('.wpb-rewrite-builder'),'editable Arnold draft');await idle();
            const value=title=>[...builder.querySelectorAll('label')].find(l=>l.firstChild?.textContent===title)?.querySelector('input,select')?.value;
            check(value('Plan name')==='Arnold Split — 6 day'&&value('Weekly split')==='arnold'&&value('Days per week')==='6'&&value('Maximum minutes per workout')==='90'&&value('Experience')==='advanced'&&value('Volume approach')==='high_volume','Arnold editable direction');
            await click('[data-builder-go-to="6"]');await wait(()=>host.querySelector('[data-builder-choice-details]'),'Arnold final choices');await idle();
            const equipment=host.querySelector('[data-builder-equipment-list]');
            check(equipment?.querySelector('h5')?.textContent==='Selected equipment'&&JSON.stringify([...equipment.querySelectorAll('li')].map(x=>x.textContent))===JSON.stringify(["Barbell","Bench","Rack","Dumbbell","Machine","Cable","Smith","Inclinebench","Leg Press"])&&equipment.querySelector('p')?.textContent==='Bodyweight movements excluded.'&&host.querySelector('[data-builder-arnold-order]')?.textContent.includes('Day 6 Legs')&&host.querySelector('[data-builder-choice-details]').textContent.includes('Excluded exercises: 0'),'exact Arnold equipment and topology '+equipment?.textContent);
            equipment.scrollIntoView({block:'center',behavior:'instant'});await capture('program-gallery-arnold-choices');
            const reviewArnold=async()=>{
                (await wait(()=>[...host.querySelectorAll('button')].find(b=>b.textContent==='Review new plan'&&!b.disabled),'construct Arnold starter')).click();
                await wait(()=>host.querySelector('[data-settings-review]')||host.querySelector('[data-builder-review-refusal]'),'actual Arnold construction');await idle();
                const panel=host.querySelector('[data-settings-review]');check(panel,'Arnold must construct '+host.querySelector('[data-builder-review-refusal]')?.textContent);return panel;
            };
            const lookup=new Map(EXERCISES.map(e=>[e.id,e])),allowed={chest_back:['chest','back','traps'],shoulders_arms:['side_delts','rear_delts','front_delts','biceps','triceps','forearms','neck'],legs:['quads','hamstrings','glutes','calves','core','adductors','abductors','lower_back']};
            const eligible=(id,dayId)=>{const ex=lookup.get(id),intent=intents[Number(dayId.slice(1))-1];return ex&&!ex.flags.bodyweight&&[ex.equipment,...(ex.equipmentAlternatives??[])].some(a=>a.every(k=>DEFAULT_BUILDER_EQUIPMENT.includes(k)))&&Object.entries(ex.muscles).some(([m,c])=>c.credit===1&&allowed[intent].includes(m));};
            const first=await reviewArnold(),rows=readHybridRows([...first.querySelectorAll('[data-reviewed-week-card]')]),roster=readGalleryRoster(first);
            const totals=rows.map(days=>days.reduce((n,d)=>n+d.slots.reduce((m,s)=>m+s.sets,0),0));
            const daySets=rows.map(days=>days.map(d=>d.slots.reduce((n,s)=>n+s.sets,0)));
            check(rows.length===4&&rows.every(days=>days.map(d=>d.dayId).join(',')==='d1,d2,d3,d4,d5,d6'&&days.every(d=>Number.isFinite(d.minutes)&&d.minutes<=90&&d.slots.length&&d.slots.every(s=>s.sets>=2&&eligible(s.id,d.dayId))))&&same(totals,[131,133,130,130])&&same(daySets,[[16,25,22,18,25,25],[19,25,22,16,25,26],[16,22,22,19,25,26],[17,21,23,18,25,26]])&&same(arnoldBefore,await store.read()),'exact Arnold reviewed topology, productive volume and exercise placement');
            check([...first.querySelectorAll('[data-reviewed-week-card]')].every(card=>same([...card.querySelectorAll('[data-reviewed-day-intent]')].map(n=>n.dataset.reviewedDayIntent),intents)&&same([...card.querySelectorAll('[data-reviewed-day-intent]')].map(n=>n.querySelector('h4')?.textContent),['Day 1 · Chest + Back','Day 2 · Shoulders + Arms','Day 3 · Legs','Day 4 · Chest + Back','Day 5 · Shoulders + Arms','Day 6 · Legs'])),'named six-day review uses canonical intent, never guessed day names');
            first.querySelector('[data-reviewed-week]')?.setAttribute('open','');first.querySelector('[data-reviewed-week-card]')?.scrollIntoView({block:'center',behavior:'instant'});await capture('program-gallery-arnold-review');
            (await wait(()=>[...first.querySelectorAll('button')].find(b=>b.textContent==='Cancel review'&&!b.disabled),'cancel Arnold review')).click();
            await wait(()=>!host.querySelector('[data-settings-review]')&&host.querySelector('.wpb-rewrite-builder'),'Arnold draft retained');await idle();
            check(same(arnoldBefore,await store.read()),'Arnold cancellation immutable');
            const second=await reviewArnold();
            check(same(readHybridRows([...second.querySelectorAll('[data-reviewed-week-card]')]),rows)&&same(readGalleryRoster(second),roster)&&same(arnoldBefore,await store.read()),'repeat exact Arnold review');
            (await wait(()=>[...second.querySelectorAll('button')].find(b=>b.textContent==='Apply reviewed plan'&&!b.disabled),'approve Arnold plan')).click();
            await wait(()=>!host.querySelector('[data-settings-review]')&&!host.querySelector('.wpb-rewrite-builder'),'Arnold plan saved');await idle();
            const saved=await store.read(),plan=saved.plans.find(p=>!arnoldBefore.plans.some(q=>q.id===p.id));
            const exactWeeks=weeks=>weeks.length===4&&weeks.every((w,i)=>w.phase==='hypertrophy_accumulation'&&w.audit.status==='pass'&&w.audit.workingSets===totals[i]&&w.audit.days.every(d=>d.seconds<=5400&&d.barbellVisits<=2)&&w.sessions.length===6&&w.sessions.every(s=>s.exercises.every(e=>eligible(e.exerciseId,s.dayId)&&e.sets>=2&&e.prescription.loadingMode==='external_load'&&e.prescription.role.startsWith('hypertrophy_'))&&((intents[Number(s.dayId.slice(1))-1]==='chest_back'?['chest','back']:intents[Number(s.dayId.slice(1))-1]==='shoulders_arms'?['side_delts','biceps','triceps']:['quads','hamstrings','glutes','calves']).every(m=>s.exercises.some(e=>lookup.get(e.exerciseId).muscles[m]?.credit===1)))));
            check(plan&&saved.plans.length===arnoldBefore.plans.length+1&&same(durableRoster(plan.weeks),roster)&&exactWeeks(plan.weeks)&&same(plan.preferences.equipment,DEFAULT_BUILDER_EQUIPMENT)&&plan.preferences.allowBodyweight===false,'exact Arnold durable roster, anchors and loading modes');
            check(arnoldBefore.plans.every(p=>same(p,saved.plans.find(q=>q.id===p.id)))&&same(arnoldBefore.finishedWorkouts,saved.finishedWorkouts)&&same(arnoldBefore.coachingReceipts,saved.coachingReceipts)&&same(arnoldBefore.freestyleRoutineEvents,saved.freestyleRoutineEvents)&&same(arnoldBefore.gymRegistry,saved.gymRegistry),'only Arnold plan added');
            await capture('program-gallery-arnold-committed');
            const recipe=await restoreSavedConstruction(plan,EXERCISES);
            check(recipe.status==='saved_construction_ready'&&recipe.construction.kind==='automatic'&&same(recipe.construction.input.equipment,DEFAULT_BUILDER_EQUIPMENT)&&recipe.construction.input.allowBodyweight===false&&same(recipe.construction.input.excludedExerciseIds,[])&&same(recipe.construction.input.days.map(d=>d.intent),intents),'exact Arnold recipe and distinct day intents');
            const replay=planAutomaticCycle(recipe.construction.input);
            check(replay.status==='cycle_constructed_for_review'&&same(durableRoster(replay.proposal.weeks),roster)&&exactWeeks(replay.proposal.weeks),'independent Arnold reconstruction');
            unmount();store.close();await open();await session.select(plan.id);mount();await idle();check(same(saved,await store.read()),'Arnold cold reopen');
            await navigateTrainingPage(document,'Program');await idle();
            for(const op of ['Optimize','Refresh']){
                const scope=await wait(()=>host.querySelector('[data-reconstruction-scope]'),'Arnold reconstruction scope');
                check(scope.querySelector('[data-reconstruction-selected-count]')?.textContent==='4','exact Arnold scope');
                (await wait(()=>[...scope.querySelectorAll('button')].find(b=>b.textContent===op&&!b.disabled),'mounted Arnold '+op)).click();
                const expected=op+': verified reconstruction of 4 weeks, 24 sessions and 524 working sets. Exact saved prescriptions and audits match. No changes saved.';
                const proof=await wait(()=>[...host.querySelectorAll('[role="status"]')].find(n=>n.textContent===expected),'actual Arnold '+op+' proof');await idle();
                check(!host.querySelector('[data-settings-review]')&&same(saved,await store.read()),'Arnold reconstruction no writes');proof.scrollIntoView({block:'center',behavior:'instant'});await capture('program-gallery-arnold-'+op.toLowerCase());
                const result=await controller.reviewPlan({operation:op.toLowerCase(),expectedWorkspaceRevision:saved.revision,sourcePlanId:plan.id,expectedPlanRevision:plan.revision,targetPolicyVersion:plan.policyVersion,construction:recipe.construction,recordConstructionRecipe:true,scopeWeekIds:plan.weeks.map(w=>w.id)});
                const e=result.evidence;
                check(result.status==='operation_unchanged'&&e?.kind==='saved_automatic_recipe_reconstructed'&&e.operation===op.toLowerCase()&&e.exactExecutable===true&&e.exactAudit===true&&e.weeks===4&&e.sessions===24&&e.workingSets===524&&same(e.weekIds,plan.weeks.map(w=>w.id))&&same(e.equipment,DEFAULT_BUILDER_EQUIPMENT)&&e.maximumSessionSeconds<=5400&&e.recipeFingerprint===await fingerprint(plan.constructionRecipe)&&same(saved,await store.read()),'independent exact Arnold '+op+' proof');
            }
            // Mounted actual first and second weeks on the exact newly saved plan.
            const gymId='gallery-arnold-home',body=id=>false;
            const stocks=[{id:'barbell',label:'Synthetic bar and plates',inventory:{kind:'grid',unit:'lb',minimum:45,maximum:225,increment:5}},
                {id:'external',label:'Synthetic registered external loading',inventory:{kind:'grid',unit:'lb',minimum:5,maximum:200,increment:5}}];
            const stockId=id=>lookup.get(id).flags.barbell?'barbell':'external',inventory=id=>stocks.find(s=>s.id===stockId(id)).inventory;
            const ids=[...new Set(plan.weeks.flatMap(w=>w.sessions.flatMap(d=>d.exercises.map(e=>e.exerciseId))))];
            const gym={id:gymId,label:'Synthetic Arnold full gym',active:true,equipment:[...DEFAULT_BUILDER_EQUIPMENT],stocks,
                movements:ids.map(id=>({exerciseId:id,defaultId:'arnold-'+id,variants:[{id:'arnold-'+id,label:'Registered '+lookup.get(id).name,stockId:stockId(id),active:true,attachments:['none'],defaultAttachmentId:'none'}]}))};
            const firstSlot=plan.weeks[0].sessions[0].exercises[0];
            check((await controller.reviewGymBinding({slotId:firstSlot.slotId,exerciseId:firstSlot.exerciseId,gymId})).status!=='gym_binding_ready'&&same(saved,await store.read()),'arnold missing gym refused');
            const oldGyms=await controller.readGyms(),request={operationId:'gallery-arnold-register',expectedWorkspaceRevision:saved.revision,
                expectedRegistryRevision:oldGyms.registry.revision,gyms:[...structuredClone(oldGyms.registry.gyms),gym],defaultGymId:gymId};
            const gymReview=await controller.reviewGyms(request);
            check(gymReview.status==='gym_registry_review'&&(await controller.saveGyms({request,review:gymReview,approval:{accepted:true,fingerprint:gymReview.approvalFingerprint}})).status==='gym_registry_update_ready','arnold exact registered stock');
            const registered=await store.read();
            check(same(registered.plans,saved.plans)&&same(registered.finishedWorkouts,saved.finishedWorkouts)&&same(registered.coachingReceipts,saved.coachingReceipts),'registration preserves original data');
            check((await controller.reviewGymBinding({slotId:firstSlot.slotId,exerciseId:firstSlot.exerciseId,gymId,manualInventory:{kind:'exact',unit:'lb',loads:[99]}})).reason==='VERIFIED_STOCK_CANNOT_BE_OVERRIDDEN','arnold verified stock override refused');
            const completedWeeks=[];
            for(let weekIndex=0;weekIndex<2;weekIndex++){
                const week=plan.weeks[weekIndex],weekStart=await store.read(),days=[];
                for(const [index,day] of week.sessions.entries()){
                    elapsed+=86400000;
                    unmount();store.close();await open();await session.select(plan.id);mount();await idle();await navigateTrainingPage(document,'Home');await idle();
                    const before=await store.read(),sc=await session.read(),sets=day.exercises.reduce((n,e)=>n+e.sets,0);
                    check(sc.status==='training_screen_ready'&&sc.selectedPlanId===plan.id&&sc.view.nextSession.weekId===week.id&&sc.view.nextSession.session.dayId===day.dayId,'exact arnold scheduled day');
                    check(Number((await wait(()=>host.querySelector('[data-game-plan-working-sets]'),'arnold Home dose')).dataset.gamePlanWorkingSets)===sets,'arnold Home exact dose');
                    const bindings=await session.reviewEquipment({selections:[]});
                    check(bindings.status==='screen_equipment_review'&&bindings.bindings.length===day.exercises.length&&bindings.bindings.every(b=>{
                        const e=day.exercises.find(e=>e.slotId===b.slotId);return e&&b.review.status==='gym_binding_ready'&&b.review.binding.gymId===gymId&&same(b.review.binding.inventory,inventory(e.exerciseId));
                    }),'arnold exact physical bindings');
                    const previous=new Map(weekStart.coachingReceipts.filter(r=>r.planId===plan.id&&r.dayId===day.dayId&&r.identity.gymId===gymId&&r.identity.attachmentId==='none'&&r.verified===true&&r.completed===true).sort((a,b)=>a.completedAt-b.completedAt).map(r=>[r.identity.slotId,r]));
                    const matching=e=>{const p=previous.get(e.slotId);return p?.identity.exerciseId===e.exerciseId&&p.identity.equipmentInstanceId==='arnold-'+e.exerciseId?p:null;};
                    const calibrations=day.exercises.filter(e=>!matching(e)).map(e=>({slotId:e.slotId,load:stockId(e.exerciseId)==='barbell'?100:25}));
                    if(weekIndex===0){
                        const bad=await session.reviewStart({workspaceRevision:sc.workspaceRevision,selections:[],calibrations:calibrations.map((c,i)=>i===0?{...c,load:27}:c)});
                        check(bad.status!=='workout_start_review'&&same(before,await store.read()),'unregistered Arnold load refused');
                    }
                    const review=await session.reviewStart({workspaceRevision:sc.workspaceRevision,selections:[],calibrations});
                    check(review.status==='workout_start_review'&&same(before,await store.read()),'arnold read-only exact issuance '+JSON.stringify(review).slice(0,4000));
                    const inStock=r=>r.identity.gymId===gymId&&r.identity.equipmentInstanceId==='arnold-'+r.identity.exerciseId&&r.identity.attachmentId==='none'&&r.target.unit==='lb'&&resolveHybridInventory(inventory(r.identity.exerciseId)).loads.includes(Math.round(r.target.load*100));
                    check(review.rows.every(inStock)&&review.rows.filter(r=>r.kind==='working').length===sets,'arnold exact target stock and working dose');
                    const references=[];
                    for(const e of day.exercises){
                        const p=matching(e),decision=review.reviews.find(r=>r.slotId===e.slotId),issued=review.issuance.exercises.find(r=>r.identity.slotId===e.slotId);
                        check(decision&&issued&&issued.identity.exerciseId===e.exerciseId&&issued.targets.filter(t=>t.kind==='working').length===e.sets,'exact arnold exercise scope');
                        if(p){
                            const proof=decision.performanceReference,actualSets=[...p.sets].sort((a,b)=>a.position-b.position).map(s=>({position:s.position,load:s.load,reps:s.reps,rir:s.rir,...(s.strengthSetKind?{strengthSetKind:s.strengthSetKind}:{})}));
                            check(decision.referenceId===p.receiptId&&p.sets.every(s=>s.status==='performed')&&proof&&proof.receiptId===p.receiptId&&proof.completedAt===p.completedAt&&proof.unit===p.unit&&proof.previousKind===(p.strengthScheme?'top_backoff':'ordinary')&&same(proof.previousPrescription,p.strengthScheme??p.progressionContext)&&same(proof.actualSets,actualSets),'arnold exact same-day and physical previous actuals '+JSON.stringify({decision,p}).slice(0,6000));
                            if(body(e.exerciseId))check(proof.loadingMode==='bodyweight'&&actualSets.every(s=>s.load===0),'arnold bodyweight receipt proof');
                            references.push({slotId:e.slotId,exerciseId:e.exerciseId,reason:decision.reason,receiptId:p.receiptId,previous:actualSets});
                        }else check(!decision.referenceId&&!decision.performanceReference,'new arnold slot never borrows another day');
                    }
                    check(review.issuance.exercises.every(e=>e.role.startsWith('hypertrophy_')&&e.targets.every(t=>t.kind==='working')),'arnold productive hypertrophy only');
                    (await wait(()=>[...host.querySelectorAll('button')].find(b=>b.textContent==='Start workout'&&!b.disabled),'arnold mounted equipment review')).click();
                    await wait(()=>host.querySelectorAll('[data-start-equipment-slot]').length===day.exercises.length,'arnold mounted exact stock');await idle();
                    const rows=[...host.querySelectorAll('[data-start-equipment-slot]')];
                    check(rows.every(r=>r.dataset.startEquipmentStatus==='gym_binding_ready'&&r.dataset.startEquipmentGym===gymId),'arnold mounted registered gym');
                    for(const e of day.exercises.filter(e=>body(e.exerciseId)))check(rows.find(r=>r.dataset.startEquipmentSlot===e.slotId)?.querySelector('[data-start-bodyweight-stock]')?.textContent.includes('0 added lb'),'zero-added-weight stock visible');
                    const form=rows[0].closest('form');for(const c of calibrations)form.elements.namedItem(c.slotId).value=String(c.load);
                    form.requestSubmit();const begin=await wait(()=>[...host.querySelectorAll('button')].find(b=>b.textContent==='Start reviewed workout'&&!b.disabled),'arnold mounted issuance');await idle();
                    const previews=[...host.querySelectorAll('[data-preview-row]')];
                    check(same(previews.map(n=>n.dataset.previewRow),review.rows.map(r=>r.id))&&same(before,await store.read()),'arnold exact independent mounted review');
                    check(previews.every((n,i)=>!body(review.rows[i].identity.exerciseId)||n.hasAttribute('data-preview-bodyweight')&&n.textContent.includes('Bodyweight (0 added lb)')),'arnold exact bodyweight preview');
                    if(!weekIndex&&index===0){begin.scrollIntoView({block:'center',behavior:'instant'});await capture('program-gallery-arnold-first-issuance');}
                    for(const source of references){
                        const details=host.querySelector('[data-prescription-explanation="'+source.slotId+'"]');check(details,'arnold named prior explanation');details.open=true;
                        const nodes=[...(details.querySelector('[data-performance-reference]')?.querySelectorAll('[data-performance-reference-position]')??[])];
                        const unit=priorMovementMode(lookup.get(source.exerciseId))==='external_load'?'lb nominal resistance':'lb';
                        check(nodes.length===source.previous.length&&nodes.every((n,i)=>{
                            const prior=source.previous[i];
                            const expected='Set '+prior.position+' · '+prior.load+' '+unit+' × '+prior.reps+(prior.rir===null?'':' @ '+prior.rir+' RIR');
                            return Number(n.dataset.performanceReferencePosition)===prior.position&&n.textContent===expected;
                        })&&details.querySelector('[data-issuance-reason]')?.dataset.issuanceReason===source.reason,'arnold mounted exact previous actual rows and reason '+JSON.stringify({exerciseId:source.exerciseId,expected:source.previous,unit,reason:source.reason,rows:nodes.map(n=>n.textContent),shownReason:details.querySelector('[data-issuance-reason]')?.dataset.issuanceReason}));
                        if(references[0]===source&&weekIndex===1){details.scrollIntoView({block:'center',behavior:'instant'});await capture('program-gallery-arnold-week'+(weekIndex+1)+'-day-'+(index+1)+'-'+source.exerciseId+'-prior');}
                        details.open=false;
                    }
                    begin.click();await wait(()=>host.querySelector('[data-workout-exercise-heading]')&&host.querySelector('[data-row-id]'),'arnold original logger');await idle();
                    const active=(await store.read()).activeWorkout;
                    check(active.issuance.planId===plan.id&&active.issuance.weekId===week.id&&active.issuance.dayId===day.dayId&&same(active.rows.map(r=>({id:r.id,target:r.issuedTarget,identity:r.identity})),review.rows.map(r=>({id:r.id,target:r.target,identity:r.identity})))&&host.querySelector('[data-workout-lineup-trigger]')&&host.querySelector('[data-workout-navigation]'),'arnold exact issued rows and original logger');
                    if(!weekIndex&&index===0)await capture('program-gallery-arnold-logger');
                    for(let i=0;i<active.rows.length;i++){
                        const row=nextWorkoutFocusRow((await store.read()).activeWorkout),recorded=await logOne(300000,{reps:row.target.reps,rir:row.target.rir});
                        if(index===0&&i===0){unmount();store.close();await open();mount();await wait(()=>host.querySelector('[data-workout-exercise-heading]'),'arnold active cold replay');await idle();check(same(recorded,await store.read()),'arnold exact active replay');}
                    }
                    const done=await finish(),snapshot=done.finishedWorkouts.find(w=>w.workoutId===active.workoutId),receipts=done.coachingReceipts.filter(r=>r.workoutId===active.workoutId),replayed=restoreHybridWorkout(snapshot),derived=deriveHybridReceipts(replayed.state);
                    check(snapshot.rows.every(r=>r.status==='performed'&&['load','reps','rir','unit'].every(k=>r.actual[k]===r.issuedTarget[k]))&&replayed.status==='session_ready'&&same(replayed.state,snapshot)&&derived.status==='receipts_ready'&&same(derived.receipts,receipts)&&same(derived.warmupReceipts,(done.warmupReceipts??[]).filter(r=>r.workoutId===active.workoutId))&&receipts.length===day.exercises.length&&receipts.reduce((n,r)=>n+r.sets.length,0)===sets,'arnold exact completed and warmup receipts');
                    check(same(done.finishedWorkouts.slice(0,-1),before.finishedWorkouts)&&same(done.coachingReceipts.filter(r=>r.workoutId!==active.workoutId),before.coachingReceipts)&&same(done.gymRegistry,registered.gymRegistry)&&same(done.plans.find(p=>p.id===plan.id).weeks.map(w=>w.sessions),plan.weeks.map(w=>w.sessions)),'arnold immutable preceding actuals and prescriptions');
                    await click('[data-workout-completion-history]');await idle();const history=await wait(()=>host.querySelector('[data-history-workout="'+active.workoutId+'"]'),'arnold actual History');
                    check(history.querySelectorAll('[data-history-row]').length===snapshot.rows.length,'all arnold original history rows');
                    const detail=history.querySelector('[data-history-recorded-rows]');check(detail,'arnold History disclosure');detail.open=true;
                    for(const recorded of snapshot.rows){
                        const node=[...history.querySelectorAll('[data-history-row]')].find(n=>n.dataset.historyRow===recorded.id);
                        check(node?.querySelector('[data-history-actual]')?.textContent.includes(recorded.actual.load+' lb · '+recorded.actual.reps+' reps'),'exact arnold actual History');
                    }
                    if((index===0||index===1||index===2)&&(weekIndex===0||weekIndex===1)){detail.scrollIntoView({block:'start',behavior:'instant'});await capture('program-gallery-arnold-week'+(weekIndex+1)+'-history');}
                    days.push({dayId:day.dayId,workingSets:sets,receiptCount:receipts.length,warmupSets:snapshot.rows.filter(r=>r.kind==='warmup').length,pullupSets:snapshot.rows.filter(r=>r.kind==='working'&&r.identity.exerciseId==='pullup').length,references:references.length,calibrations:calibrations.length});
                }
                const completed=await store.read();
                check(completed.plans.find(p=>p.id===plan.id).weeks[weekIndex].status==='completed'&&same(completed.finishedWorkouts.slice(0,weekStart.finishedWorkouts.length),weekStart.finishedWorkouts)&&same(completed.coachingReceipts.slice(0,weekStart.coachingReceipts.length),weekStart.coachingReceipts),'arnold completed week immutable');
                completedWeeks.push({week:weekIndex+1,days,workingSets:days.reduce((n,d)=>n+d.workingSets,0),receiptCount:days.reduce((n,d)=>n+d.receiptCount,0),pullupSets:days.reduce((n,d)=>n+d.pullupSets,0),warmupSets:days.reduce((n,d)=>n+d.warmupSets,0),references:days.reduce((n,d)=>n+d.references,0),calibrations:days.reduce((n,d)=>n+d.calibrations,0)});
            }
            const executed=await store.read(),[firstWeek,secondWeek]=completedWeeks;
            check(firstWeek.workingSets===131&&firstWeek.receiptCount===32&&firstWeek.references===0&&firstWeek.calibrations===32&&same(firstWeek.days.map(d=>d.workingSets),[16,25,22,18,25,25])&&same(firstWeek.days.map(d=>d.receiptCount),[5,5,6,5,5,6]),'exact first-week Arnold source dose and receipts');
            check(secondWeek.workingSets===133&&same(secondWeek.days.map(d=>d.workingSets),[19,25,22,16,25,26])&&secondWeek.references>0&&secondWeek.references+secondWeek.calibrations===secondWeek.receiptCount&&completedWeeks.every(w=>w.warmupSets===0&&w.pullupSets===0),'actual Arnold second-week progression '+JSON.stringify({sets:secondWeek.workingSets,days:secondWeek.days.map(d=>d.workingSets),references:secondWeek.references,receipts:secondWeek.receiptCount,calibrations:secondWeek.calibrations}));
            check(same(executed.finishedWorkouts.slice(0,registered.finishedWorkouts.length),registered.finishedWorkouts)&&registered.plans.filter(p=>p.id!==plan.id).every(p=>same(p,executed.plans.find(q=>q.id===p.id)))&&same(executed.plans.find(p=>p.id===plan.id).constructionRecipe,plan.constructionRecipe),'Arnold unrelated plans and original recipe preserved');
            const finalPlan=executed.plans.find(p=>p.id===plan.id),allWorkouts=executed.finishedWorkouts.filter(w=>w.issuance.planId===plan.id),allReceipts=executed.coachingReceipts.filter(r=>r.planId===plan.id);
            check(finalPlan.weeks.slice(0,2).every(w=>w.status==='completed')&&allWorkouts.length===12&&allWorkouts.flatMap(w=>w.rows.filter(r=>r.kind==='working')).length===264&&allReceipts.length===firstWeek.receiptCount+secondWeek.receiptCount&&!executed.activeWorkout,'actual Arnold first two weeks');
            unmount();store.close();await open();await session.select(plan.id);mount();await idle();await navigateTrainingPage(document,'Home');await idle();
            const next=await session.read();check(next.status==='training_screen_ready'&&next.view.nextSession.weekId===plan.weeks[2].id&&next.view.nextSession.session.dayId==='d1'&&same(executed,await store.read()),'exact Arnold next week and cold replay');
            await capture('program-gallery-arnold-week3-next');
            const execution={actual:true,firstTwoWeeksCompleted:true,missingGymRefused:true,overrideRefused:true,unregisteredLoadRefused:true,exactHome:true,exactSameDay:true,exactPhysicalScope:true,latestVerifiedReference:true,newSlotIsolation:true,priorPrescription:true,priorActuals:true,exactStock:true,readOnlyReview:true,exactIssuance:true,originalLogger:true,exactReceipts:true,history:true,coldReplay:true,immutablePredecessors:true,immutablePrescriptions:true,exactNextWeek:true,workouts:12,workingSets:264,totalReceipts:allReceipts.length,exactReferences:secondWeek.references,newCalibrations:secondWeek.calibrations,firstWeek,secondWeek};
            return {actual:true,exactIdentity:true,setupDisclosure:true,editableChoices:true,exactEquipment:true,barbellCap:true,physicalEligibility:true,directDayCoverage:true,productiveSets:true,timeCap:true,exactTopology:true,highVolumeIntent:true,cancel:true,exactRepeatedReview:true,actualCommit:true,exactRoster:true,canonicalRecipe:true,strictReconstruction:true,coldReplay:true,optimize:true,refresh:true,immutablePredecessors:true,weeks:4,sessions:24,workingSets:524,weeklySets:totals,daySets,execution};
        })();
        const archiveRecapEvidence={actual:true,verifiedArchive:true,referenceOnly:true,exactEarlierActuals:true,workoutWithheld:true,estimateRetained:true,weeklyTotalsRetained:true,weeklyClaimsWithheld:true,completeCoverageVerified:true,identifiersExcluded:true,actualWorkoutPng:true,actualWeeklyPng:true,discard:true,readOnly:true,archiveRows:1,withheldWorkout:archiveRecapModel.records.withheld,withheldWeekly:archivedOverview.withheldRecordCount};
        const liveSuperDeferredEvidence={actual:true,encryptedRestore:true,removedReuseRefused:true,removedHistoryRetained:true,restoredExactReceipts:true,restoredFreshConsent:true,restoredReview:true,restoredCancel:true,initialStockReview:true,initialUnpaired:true,exactSchedule:true,tamperRefused:true,liveReview:true,liveCancel:true,topologyOnly:true,recovery:true,coldReplay:true,actualReceipts:true,savableSource:true,immutableHistory:true,immutableRoutine:true,immutableGym:true,immutablePlan:true,sets:[3,3],confirmedLoads:[20,25,30]};
        const superDeferredEvidence={actual:true,silentReuseRefused:true,wrongStockRefused:true,progressionRefused:true,combinedLineage:true,flatteningRefused:true,oneMemberConfirmation:true,exactReview:true,cancel:true,exactIssuance:true,transition:true,recovery:true,coldReplay:true,actualReceipts:true,savedLocalSource:true,confirmationNotPersisted:true,freshReuse:true,immutableRoutine:true,immutableGym:true,immutablePlan:true,immutableHistory:true,sets:[3,3],confirmedLoads:[20,25,30],restSeconds:180,transitionSeconds:20};
        const supersetProgressEvidence={actual:true,latestSameSource:true,missingReceiptRefused:true,doseTamperRefused:true,intervalDisclosure:true,reviewImmutable:true,cancel:true,exactIssuance:true,topologyProtected:true,midGroupColdReplay:true,actualReceipts:true,nextContinuity:true,shortIntervalActualRetained:true,shortIntervalRefused:true,immutableRoutine:true,immutableRegistry:true,immutablePlan:true,immutableHistory:true,sets:[3,3],issuedReps:[9,11],actualReps:[10,12],restSeconds:180};
        const supersetEvidence={encryptedRestore:true,removedReuseRefused:true,removedHistoryRetained:true,restoredExactReceipts:true,restoredReview:true,restoredCancel:true,midGroupColdReplay:true,restoredActualCompletion:true,correctConsentLabel:true,actual:true,compatible:true,interferenceRefused:true,unequalRefused:true,consentRequired:true,reviewImmutable:true,cancel:true,exactAlternation:true,coldReplay:true,transition:true,recovery:true,actualReceipts:true,savedSource:true,savedReview:true,durableRoutine:true,savedReuse:true,scheduleTamperRefused:true,progressionReviewed:true,actualRepeat:true,immutableHistory:true,immutableRegistry:true,immutablePlan:true,sets:[3,3],restSeconds:180,transitionSeconds:20};
        const pairedDeferredEvidence={actual:true,unpairedSourceRefused:true,silentReuseRefused:true,wrongStockRefused:true,progressionRefused:true,flatteningRefused:true,exactCombinedReview:true,oneMemberConfirmation:true,cancel:true,exactIssuance:true,coldReplay:true,actualReceipts:true,savedLocalSource:true,confirmationNotPersisted:true,freshReuse:true,immutableRoutine:true,immutableGym:true,immutablePlan:true,immutableHistory:true,sets:[3,2],confirmedLoads:[20,30,40]};
        const pairedProgressEvidence={actual:true,sameSource:true,missingReceiptRefused:true,doseTamperRefused:true,reviewImmutable:true,cancel:true,exactIssuance:true,topologyProtected:true,coldReplay:true,actualReceipts:true,nextContinuity:true,immutableRoutine:true,immutableRegistry:true,immutablePlan:true,immutableHistory:true,sets:[3,2],issuedReps:[9,11],actualReps:[10,12]};
        const savedPairEvidence={actual:true,encryptedRestore:true,removedReuseRefused:true,removedHistoryRetained:true,restoredReceipts:true,restoredExactReview:true,restoredCancel:true,exactSource:true,saveReview:true,durableRoutine:true,progressionReviewed:true,orderTamperRefused:true,doseTamperRefused:true,exactReuse:true,unpairReview:true,unpairWorkoutOnly:true,reapply:true,coldReplay:true,completion:true,immutableHistory:true,immutableRoutine:true,immutablePlan:true,immutableRegistry:true,lineageTamperRefused:true,sets:[3,2]};
        const warmPairEvidence={actual:true,encryptedReconfirmRestore:true,restoredContinuity:true,removedRoutineHistory:true,warmupStockRefused:true,warmupAdd:true,warmupRemove:true,warmupColdReplay:true,warmupReceipt:true,warmupRoutineExclusion:true,pairReview:true,pairCancel:true,pairUnequal:true,pairOrder:true,pairNormalRest:true,pairColdReplay:true,pairReceipts:true,pairedRoutinePreserved:true,immutablePlan:true,immutableRegistry:true,immutablePriorActuals:true,warmupLoad:20,warmupReps:6,pairSets:[3,2]};
        const reconfirmEvidence={actual:true,invalidConfirmationRefused:true,progressionRefused:true,targetTamperRefused:true,missingConsentRefused:true,exactReview:true,missingLoadRefused:true,cancel:true,issued:true,durableLineage:true,coldReplay:true,exactReceipt:true,lineageTamperRefused:true,immutableRoutine:true,immutableRegistry:true,immutableActuals:true,immutablePlan:true,confirmedLoads:[20,30,40],workingLoad:30,savedSets:3,actualSets:3};
        const deferredEvidence={actual:true,missingRefused:true,boundsRefused:true,incrementRefused:true,unitRefused:true,loadedZeroRefused:true,verifiedOverrideRefused:true,exactReview:true,cancel:true,issued:true,durableProof:true,tamperRefused:true,coldReplay:true,supplemental:true,exactReceipt:true,routineStockNotPersisted:true,routineReuseRefused:true,progressionRefused:true,liveReview:true,liveIssued:true,liveColdReplay:true,liveReceipt:true,immutableRegistry:true,immutableActuals:true,immutablePlan:true,load:30,confirmedLoads:[25,30,35]};
        const customEvidence={actual:true,canonicalSnapshot:true,namedReview:true,originalLogger:true,tamperRefused:true,coldReplay:true,exactReceipts:true,history:true,routineSave:true,ordinaryReuse:true,reviewedProgression:true,progressionReceipt:true,definitionTamperRefused:true,liveAddition:true,liveCancel:true,liveColdReplay:true,liveReceipt:true,distinctSlotRefused:true,archiveRefused:true,archiveHistory:true,actualEncryptedRestore:true,restoredPicker:true,immutablePriorActuals:true,immutablePlan:true,load:30,initialReps:10,issuedReps:11,actualReps:12};
        const bodyweightLiveEvidence={actual:true,exactStock:true,mixedRefused:true,additionCancel:true,additionCommit:true,baseRowsPreserved:true,extraReview:true,extraCancel:true,pendingRemoval:true,coldReplay:true,duplicateRefused:true,separateReceipts:true,routineSource:true,history:true,immutablePriorActuals:true,immutablePlan:true,baseSets:5,actualSets:6,load:0};
        const bodyweightEvidence={actual:true,exactZeroStock:true,mixedRefused:true,loadedZeroRefused:true,positiveRefused:true,originalLogger:true,coldActiveReplay:true,exactReceipts:true,history:true,routine:true,repOnly:true,approvedProgression:true,durableProof:true,immutablePriorActuals:true,immutablePlan:true,coldReplay:true,actualEncryptedRestore:true,restoredContinuity:true,load:0,initialReps:10,issuedReps:11,actualReps:12};
        const progressionEvidence={actual:true,exactScope:true,verifiedReceipts:true,supplementalExcluded:true,conservativeReps:true,largeJumpAvoided:true,
            removedRoutineProof:true,restoreConsentRefused:true,actualEncryptedProgressionRestore:true,restoredExactReceipts:true,restoredProgressionContinuity:true,
            durableApproval:true,provenanceReceipt:true,provenanceTamperRefused:true,provenanceHistory:true,provenanceBackupReview:true,provenanceColdReplay:true,
            stockDisclosure:true,smallLoadIssued:true,stockRevisionRefusal:true,loadColdReplay:true,loadCompletion:true,loadContinuity:true,smallLoad:27,resetReps:8,actualAfterLoad:9,
            tamperedRefused:true,missingConsentRefused:true,cancel:true,ordinaryReuse:true,issued:true,coldReplay:true,completion:true,immutableRoutine:true,immutableActuals:true,
            sourceSets:3,previousReps:8,issuedReps:9,nextReps:10,load:25};
        const figureEvidence={actual:true,exactDumbbell:true,exactCable:true,defaultVideo:true,explicitOptIn:true,staticPoses:true,animated:true,pause:true,unsupportedNotGuessed:true,readOnly:true,reducedMotion:true,visibilityEvent:true,noAutoplay:true,exactLateralRaise:true,lateralAnimation:true,exactCableLateralRaise:true,cableLateralAnimation:true,hideReopen:true,exactCableTriceps:true,pushdownAnimation:true,exactHipHinge:true,hipHingeAnimation:true,exactFloorPress:true,floorPressAnimation:true,compoundReducedMotion:true,compoundImmutable:true,exactPullup:true,pullupFixedGrip:true,pullupAnimation:true,exactCalfRaise:true,calfFixedToe:true,calfAnimation:true,newReducedMotion:true,newImmutable:true,...barbellFigureEvidence,workoutFormEvidence};
        const emptyEvidence={actual:true,zeroIssuance:true,clocked:true,coldResume:true,finishDisabled:true,discardCancel:true,discardNoHistory:true,
            firstAddition:true,originalLogger:true,completion:true,immutableActuals:true,workingSets:2};
        const galleryEvidence={actual:true,inventory:12,supported:12,unsupported:0,dumbbellStarter:true,dumbbellEquipmentExact:true,dumbbellReviewedDays:12,calfCoverageRepair:false,calfWeeks,hamstringStarter:true,hamstringCanonicalReview:true,hamstringReviewedDays:24,galleryCommit:true,exactCommittedRoster:true,canonicalRecipe:true,commitColdReplay:true,commitImmutableActuals:true,search:true,filter:true,exactMapping:true,draftProtected:true,
            canonicalReview:true,reviewedWeeks:4,reviewedDays:16,cancel:true,immutableActuals:true};
        const multiSlotEvidence={actual:true,liveAddedSlot:true,distinctSlots:true,duplicateRefused:true,exactReceipts:true,coldReplay:true,routineSource:true,history:true,immutableActuals:true,baseSets:5,actualSets:7};
        const supplementalEvidence={actual:true,reviewCancel:true,pendingRemoval:true,coldReplay:true,exactReceipt:true,originalActuals:true,routineSource:true,history:true,baseSets:3,actualSets:4};
        const recoveryEvidence={actual:true,exactDirectSets:true,exactCompletion:true,distinctWorkouts:true,uncertainty:true,readOnly:true,
            encryptedColdReplay:true,firstDirectSets:3,restoredDirectSets:8,restoredWorkoutCount:2};
        return {actual:true,noPlan:true,reviewCancel:true,freestyleCloseConsentRevoked:true,freestyleCancelConsentRevoked:true,freestyleRoutineNavigationRevoked:true,clocked:true,originalLogger:true,coldResume:true,history:true,progress:true,recap:true,routineSave:true,routineReuse:true,routineRemove:true,encryptedRestore:true,immutableActuals:true,originalStorageUnchanged:true,completedWorkouts:2,workingSets:8,liveAddition:true,liveAdditionColdReplay:true,liveAdditionRoutineSource:true,recoveryEvidence,supplementalEvidence,multiSlotEvidence,galleryEvidence,hybridEvidence,hybridCommitEvidence,hybridExecutionEvidence,hybridProgressionEvidence,hybridFullCycleEvidence,phulEvidence,phulExecutionEvidence,phulProgressionEvidence,phulFullCycleEvidence,bandsEvidence,bandsExecutionEvidence,bandsProgressionEvidence,bandsFullCycleEvidence,garageEvidence,twoDayEvidence,arnoldEvidence,emptyEvidence,figureEvidence,progressionEvidence,bodyweightEvidence,bodyweightLiveEvidence,customEvidence,deferredEvidence,reconfirmEvidence,warmPairEvidence,savedPairEvidence,pairedProgressEvidence,pairedDeferredEvidence,supersetEvidence,supersetProgressEvidence,superDeferredEvidence,liveSuperDeferredEvidence,richRecapEvidence,prRecapEvidence,archiveRecapEvidence,onePairGalleryEvidence,onePairCommitEvidence,onePairExecutionEvidence,onePairProgressionEvidence};
    }finally{unmount();store?.close();owner.release();}
}
