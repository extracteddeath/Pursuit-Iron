// Real Chromium IndexedDB journey; no mock storage or network dependency
// after modules load. Invoked by the isolated mobile browser harness.
export async function runBrowserWorkspacePilot(){
    const {openBrowserWorkspaceStore}=await import('./browser-workspace-store.mjs');
    const {createAppStorageOwnership}=await import('../modules/app-storage-ownership.js');
    const {EXERCISES}=await import('../modules/next-engine/exercise-db.js');
    const {fingerprint}=await import('./plan-operations.mjs');
    const {createBrowserTrainingController}=await import('./browser-training-controller.mjs');
    const {createTrainingScreenSession}=await import('./browser-training-screen.mjs');
    const {addCalendarDays,calendarToday}=await import('./training-calendar.mjs');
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
            targetPolicyVersion:'rewrite-v1',newPlanId:'browser-plan',preferences:prefs,construction,calendar:{},recordConstructionRecipe:true});
        check(review.status==='operation_review',JSON.stringify(review));
        const approval={accepted:true,fingerprint:review.approvalFingerprint};
        check(same(initial,await store.read()),'review is read only');
        const committed=await controller.acceptPlan(review,approval,'browser-create');
        check(committed.status==='transaction_committed',JSON.stringify(committed));
        const duplicate=await controller.acceptPlan(review,approval,'browser-create');
        check(duplicate.status==='transaction_already_applied','create retry');
        let w=await store.read(),p=w.plans[0],today='2026-12-01';
        const {restoreSavedConstruction}=await import('./plan-operations.mjs');
        check(p.constructionRecipe&&!Object.hasOwn(p.constructionRecipe.input,'catalog'),'compact reviewed recipe persists');
        const restoredRecipe=await restoreSavedConstruction(p,EXERCISES);
        check(restoredRecipe.status==='saved_construction_ready'&&await fingerprint(restoredRecipe.construction)===await fingerprint(construction),
            'exact creation request restored from durable recipe');
        check((await restoreSavedConstruction(p,EXERCISES.slice(1))).reason==='SAVED_CONSTRUCTION_STALE',
            'mismatched catalog cannot regenerate');
        const alteredRecipe=structuredClone(p);
        alteredRecipe.constructionRecipe.input.phases[0].weeks++;
        check((await restoreSavedConstruction(alteredRecipe,EXERCISES)).reason==='SAVED_CONSTRUCTION_STALE',
            'altered saved input cannot regenerate');
        const recipeMutation=structuredClone(p);recipeMutation.weeks[0].sessions[0].exercises[0].sets++;
        check((await restoreSavedConstruction(recipeMutation,EXERCISES)).reason==='SAVED_CONSTRUCTION_STALE',
            'unreviewed programming change cannot reuse recipe');
        let recipeIds=0;
        const recipeUI=createTrainingScreenSession(controller,{today:()=>today,
            clock:()=>({timebaseId:'recipe-ui',wallMs:Date.parse(today+'T12:00Z'),elapsedMs:0}),
            newId:()=> 'recipe-ui-'+(++recipeIds)});
        await recipeUI.select(p.id);
        const unchanged=await recipeUI.reviewReconstruction({workspaceRevision:w.revision,operation:'optimize'});
        check(unchanged.status==='operation_unchanged'&&same(w,await store.read()),'unchanged optimize does not write or reduce volume');
        const restart=await recipeUI.reviewReconstruction({workspaceRevision:w.revision,operation:'restart',calendar:{mode:'flexible'}});
        check(restart.status==='operation_review'&&same(w,await store.read()),'restart review read only');
        check((await recipeUI.acceptPlanSettings({fingerprint:restart.approvalFingerprint,accepted:false})).reason===
            'EXACT_PLAN_SETTINGS_APPROVAL_REQUIRED','restart requires exact consent');
        const restarted=await recipeUI.acceptPlanSettings({fingerprint:restart.approvalFingerprint,accepted:true});
        check(restarted.status==='transaction_committed','restart committed through reviewed screen boundary');
        const copy=restarted.workspace.plans.find(x=>x.id!==p.id);
        check(copy&&same(copy.weeks.map(x=>x.sessions),p.weeks.map(x=>x.sessions))&&
            copy.weeks.every(x=>x.status==='planned')&&same(restarted.workspace.plans.find(x=>x.id===p.id),p),
            'restart copies full exact prescriptions without modifying source');
        check((await recipeUI.read()).selectedPlanId===copy.id,'copy selected after approval');
        const undone=await recipeUI.undoPlanSettings({workspaceRevision:restarted.workspace.revision,accepted:true});
        check(undone.status==='transaction_undone'&&(await recipeUI.read()).selectedPlanId===p.id,'copy undo restores source selection');
        w=await store.read();p=w.plans[0];
        let settingsSearchEvidence,strictCreationEvidence,automaticFixture,durableRestEvidence,calculatorEvidence,inlinePlateEvidence,originalWorkoutToolsEvidence,stockStepperEvidence,durationEvidence,scopeComparisonEvidence,pendingEditEvidence,manualWarmupEvidence;
        // Exercise the actual automatic builder form, not the explicit
        // fixture above. Match a validated novice/full-body intent.
        {
            const {RewriteTrainingScreen}=await import('./browser-training-view.mjs');
            const {createElement}=await import('react');
            const {createRoot}=await import('react-dom/client');
            const host=document.createElement('div');document.body.append(host);
            const root=createRoot(host);
            const waitFor=async(predicate,message)=>{
                const until=globalThis.performance.now()+30000;
                while(globalThis.performance.now()<until){
                    const result=predicate();if(result)return result;
                    await new Promise(resolve=>setTimeout(resolve,30));
                }
                throw Error(message+' '+host.textContent);
            };
            const button=text=>[...host.querySelectorAll('button')].find(b=>b.textContent===text&&!b.disabled);
            const field=text=>[...host.querySelectorAll('label')].find(l=>l.firstChild?.textContent===text)?.querySelector('input,select');
            const change=(el,value)=>{
                // React's controlled input value tracker observes real
                // browser setter/event semantics, not direct state writes.
                const proto=el instanceof HTMLSelectElement?HTMLSelectElement.prototype:HTMLInputElement.prototype;
                Object.getOwnPropertyDescriptor(proto,'value').set.call(el,String(value));
                el.dispatchEvent(new Event(el instanceof HTMLSelectElement?'change':'input',{bubbles:true}));
            };
            const baseline=structuredClone(w);
            try{
                root.render(createElement(RewriteTrainingScreen,{session:recipeUI}));
                const {navigateTrainingPage}=await import('/rewrite-engine/browser-ui-navigation-pilot.mjs');
                const creationBack=()=>host.querySelector('[data-plan-creation] .wpb-rewrite-chrome button[aria-label="Back"]');
                // The original explicit plan is genuinely flexible, not an
                // invented schedule. Verify the same mounted export surface.
                check(baseline.plans[0].calendar?.mode==='flexible'&&baseline.plans[0].calendar.entries.every(e=>e.date===null),
                    'flexible export fixture has no assigned dates');
                await navigateTrainingPage(document,'Settings');
                const settingsSearch=await waitFor(()=>host.querySelector('[data-settings-search]'),'actual Settings search');
                const directoryIds=()=>[...host.querySelectorAll('[data-settings-directory-key]')].map(e=>e.dataset.settingsDirectoryKey);
                const originalDirectory=directoryIds();
                check(originalDirectory.length===10,'all original Settings destinations');
                change(settingsSearch,'SAVED MACHINES');
                // Multi-token search matches the actual supporting text, regardless of case.
                await waitFor(()=>same(directoryIds(),['gyms']),'exact equipment settings search');
                change(settingsSearch,'no-matching-setting-fixture');
                await waitFor(()=>!directoryIds().length&&host.querySelector('[data-settings-search-empty]'),'exact empty Settings result');
                (await waitFor(()=>button('Clear settings search'),'clear Settings search')).click();
                await waitFor(()=>same(directoryIds(),originalDirectory),'all Settings restored in original order');
                change(settingsSearch,'calendar');
                await waitFor(()=>same(directoryIds(),['reminders']),'exact calendar destination');
                check(same(baseline,await store.read()),'settings search preserves full workspace');
                (await waitFor(()=>host.querySelector('[data-settings-directory-key="reminders"]:not(:disabled)'),'open flexible reminders')).click();
                const flexibleExport=await waitFor(()=>host.querySelector('[data-training-calendar-export] [data-calendar-export-unavailable]'),'explicit flexible export refusal');
                const flexiblePanel=flexibleExport.closest('[data-training-calendar-export]');
                check(flexibleExport.textContent.includes('Flexible training has no assigned dates')&&
                    !flexiblePanel.querySelector('select,a[download],[data-calendar-export-ready],[data-calendar-export-date]')&&
                    !button('Prepare calendar file'),'flexible mode cannot prepare or download invented dates');
                check(same(baseline,await store.read()),'flexible calendar refusal is read-only');
                const settingsBack=()=>host.querySelector('.wpb-rewrite-chrome button[aria-label="Back"]:not(:disabled)');
                (await waitFor(settingsBack,'return from reminders')).click();
                await waitFor(()=>host.querySelector('[data-settings-search]')?.value==='calendar'&&same(directoryIds(),['reminders'])&&document.activeElement===host.querySelector('[data-settings-directory-key="reminders"]'),'retained exact search and focus after Settings detail');
                check(host.querySelector('[data-settings-search-count]')?.textContent==='1 matching setting','exact singular count');
                change(host.querySelector('[data-settings-search]'),'saved machines');
                (await waitFor(()=>host.querySelector('[data-settings-directory-key="gyms"]:not(:disabled)'),'open filtered gyms')).click();
                await waitFor(()=>host.querySelector('[data-rewrite-page="Gyms"]')&&!host.querySelector('[aria-busy="true"]'),'actual gyms route');
                (await waitFor(settingsBack,'return from gyms')).click();
                await waitFor(()=>host.querySelector('[data-settings-search]')?.value==='saved machines'&&same(directoryIds(),['gyms'])&&document.activeElement===host.querySelector('[data-settings-directory-key="gyms"]'),'retained search and focus after separate gyms route');
                (await waitFor(settingsBack,'leave Settings directory')).click();
                await waitFor(()=>host.querySelector('[data-rewrite-page="Profile"]'),'return to profile');
                await navigateTrainingPage(document,'Settings');
                await waitFor(()=>host.querySelector('[data-settings-search]')?.value===''&&same(directoryIds(),originalDirectory),'fresh settings visit resets search');
                change(host.querySelector('[data-settings-search]'),'calendar');
                (await waitFor(()=>host.querySelector('[data-settings-directory-key="reminders"]:not(:disabled)'),'reopen flexible reminders')).click();
                await waitFor(()=>host.querySelector('[data-training-calendar-export] [data-calendar-export-unavailable]'),'reopened flexible reminders');
                check(same(baseline,await store.read()),'directory and both return routes leave full workspace unchanged');
                settingsSearchEvidence={actual:true,originalDestinations:10,multiToken:true,empty:true,restored:true,exactDestination:true,detailReturn:true,separateRouteReturn:true,focusRestored:true,freshVisitReset:true,readOnly:true};
                (await waitFor(()=>button('Manage training schedule'),'actual schedule management shortcut')).click();
                await waitFor(()=>host.querySelector('[data-rewrite-page="Program"]'),'calendar schedule shortcut reaches Program');
                check(same(baseline,await store.read()),'schedule navigation cannot write');
                const flexibleCalendarRefusal=true;
                await navigateTrainingPage(document,'Program');
                (await waitFor(()=>button('Create plan'),'open real builder')).click();
                change(await waitFor(()=>field('Plan name'),'name field'),'Browser automatic plan');
                change(field('Experience'),'novice');change(field('Volume approach'),'minimalist');
                change(field('Weekly split'),'full_body');
                await waitFor(()=>field('Weekly split')?.value==='full_body','full body choice');
                change(field('Days per week'),3);change(field('Maximum minutes per workout'),60);
                const stage=async index=>{
                    (await waitFor(()=>host.querySelector('[data-builder-go-to="'+index+'"]'),'builder stage '+index)).click();
                    await waitFor(()=>host.querySelector('.wpb-rewrite-builder')?.dataset.builderStep===String(index),'visible stage '+index);
                    const stages=[...host.querySelectorAll('[aria-label="Plan creation stages"] button')];
                    check(stages.length===5&&stages.filter(b=>b.getAttribute('aria-current')==='step').length===1&&
                        stages[index].getAttribute('aria-current')==='step'&&stages.every(b=>b.getAttribute('aria-label')?.startsWith('Step ')),
                        'compact builder stage navigation retains complete accessible names and current state');
                };
                await stage(3);
                change(field('Weeks'),2);
                const chooseLift=async(day,exercise)=>{
                    change(field('Training day'),day);change(field('Exercise'),exercise);
                    (await waitFor(()=>button('Add lift exposure'),'add explicit lift')).click();
                    await waitFor(()=>host.textContent.includes(day+' · '+exercise.replaceAll('_',' ').replace(/\b\w/g,c=>c.toUpperCase())),
                        'lift exposure recorded');
                };
                await chooseLift('d1','barbell_bench');
                await chooseLift('d1','back_squat');
                await chooseLift('d2','incline_db_press');
                await chooseLift('d3','back_squat');
                await stage(1);
                change(field('Days per week'),4);
                await waitFor(()=>field('Days per week').value==='4','expanded schedule');
                change(field('Days per week'),3);
                await waitFor(()=>field('Days per week').value==='3','restored schedule');
                change(field('Scheduling mode'),'strict');
                await waitFor(()=>field('First training week'),'strict creation fields');
                change(field('First training week'),'2026-12-02');
                for(const [i,n] of [[1,0],[2,2],[3,4]])change(field('Day '+i+' date offset'),n);
                await waitFor(()=>field('Day 3 date offset')?.value==='4','explicit strict date offsets');
                await stage(3);
                check([...host.querySelectorAll('.wpb-rewrite-builder button')].filter(el=>el.textContent==='Remove exposure').length===4,'schedule edits retain authored lift exposures');
                await navigateTrainingPage(document,'Home');
                await navigateTrainingPage(document,'Program');
                await waitFor(()=>field('Plan name')?.value==='Browser automatic plan','builder choices survive a route change');
                check(!host.querySelector('[data-training-library]')&&!button('Compare training blocks'),'creation has its own workspace without program management');
                (await waitFor(creationBack,'close unfinished builder')).click();
                (await waitFor(()=>button('Resume plan draft'),'reopen unfinished builder')).click();
                await waitFor(()=>field('Plan name')?.value==='Browser automatic plan','draft name survives reopening');
                check(field('Weekly split').value==='full_body'&&field('Days per week').value==='3'&&field('Weeks').value==='2'&&
                    field('Exercise').value==='back_squat'&&host.textContent.includes('d2 · Incline Db Press')&&
                    [...host.querySelectorAll('.wpb-rewrite-builder button')].filter(el=>el.textContent==='Remove exposure').length===4,
                    'draft preserves schedule, blocks and authored lift exposures');
                check(field('Scheduling mode').value==='strict'&&field('First training week').value==='2026-12-02'&&field('Day 2 date offset').value==='2'&&field('Day 3 date offset').value==='4','strict schedule choices survive route and builder reopen');
                check(same(baseline,await store.read()),'builder draft leaves persisted training intact');
                await stage(4);
                check(host.querySelector('[data-builder-choice-details]')?.textContent.includes('Browser automatic plan'),'review stage reflects draft choices');
                (await waitFor(()=>button('Review new plan'),'review builder choices')).click();
                await waitFor(()=>button('Apply reviewed plan'),'actual automatic construction preview');
                const prescriptions=host.querySelector('[data-reviewed-prescriptions]');
                check(prescriptions&&prescriptions.textContent.includes('working sets')&&prescriptions.textContent.includes('reps')&&
                    prescriptions.textContent.includes('RIR')&&prescriptions.textContent.includes('s rest'),
                    'real builder review includes executable prescription details');
                const phaseSummary=host.querySelector('[data-review-phase-summary]');
                const dose=host.querySelector('[data-review-dose-comparison]');
                check(phaseSummary?.textContent.includes('working sets/week')&&phaseSummary.textContent.includes('min/session')&&
                    host.querySelector('[data-reviewed-session-minutes]'),'actual creation review includes block dose and audited time');
                check(dose?.querySelector('[data-review-dose-kind="direct"]')&&dose.querySelector('[data-review-dose-kind="fractional"]'),
                    'direct work and fractional credits have distinct tables');
                const exactDates=['2026-12-02','2026-12-04','2026-12-06','2026-12-09','2026-12-11','2026-12-13'];
                const calendarReview=host.querySelector('[data-reviewed-creation-calendar]');
                check(calendarReview?.textContent.includes(exactDates[0])&&calendarReview.textContent.includes(exactDates[1])&&calendarReview.textContent.includes(exactDates[2])&&calendarReview.textContent.includes(exactDates.at(-1)),'actual reviewed strict creation dates');
                check(same(baseline,await store.read()),'builder review does not write');
                (await waitFor(()=>button('Apply reviewed plan'),'apply builder review')).click();
                await waitFor(()=>button('Undo last settings change'),'builder commit');
                const created=await store.read(),plan=created.plans.find(x=>x.preferences.name==='Browser automatic plan');
                check(plan?.constructionRecipe?.kind==='automatic'&&plan.weeks.length===2&&
                    plan.weeks.every(x=>x.audit.status==='pass'&&x.sessions.length===3)&&
                    plan.preferences.experience==='novice'&&plan.preferences.volumeApproach==='minimalist'&&
                    same(created.plans.find(x=>x.id===p.id),p),
                    'actual builder persists audited automatic plan without modifying original');
                check(plan.calendar.mode==='strict'&&same(plan.calendar.entries.map(e=>e.date),exactDates)&&calendarToday(plan,today).issueEligible===false&&calendarToday(plan,exactDates[0]).issueEligible===true,'exact strict dates persisted, no early issuance');
                strictCreationEvidence={dates:exactDates,review:true,draftRetention:true,earlyIssueRefused:true,sourceUnchanged:true};
                // Calendar export is an actual local Blob based on the
                // selected durable strict plan, never a training mutation.
                await navigateTrainingPage(document,'Settings');
                (await waitFor(()=>host.querySelector('[data-settings-directory-key="reminders"]:not(:disabled)'),'open reminders directory')).click();
                const exportPanel=await waitFor(()=>host.querySelector('[data-training-calendar-export]'),'calendar export panel');
                const range=exportPanel.querySelector('select');
                change(range,7);
                const expectedDates=plan.calendar.entries.filter(e=>e.status==='planned'&&e.date>=today&&e.date<=addCalendarDays(today,6)).map(e=>e.date);
                check(expectedDates.length>0,'strict calendar fixture must contain exportable dates');
                await waitFor(()=>exportPanel.querySelector('[data-calendar-export-count]')?.dataset.calendarExportCount===String(expectedDates.length),'actual upcoming count');
                check(same([...exportPanel.querySelectorAll('[data-calendar-export-date]')].map(el=>el.dataset.calendarExportDate),expectedDates),'exact displayed export dates');
                (await waitFor(()=>button('Prepare calendar file'),'prepare actual calendar snapshot')).click();
                const file=await waitFor(()=>exportPanel.querySelector('a[download="pursuit-iron-training.ics"]'),'actual calendar Blob');
                const response=await fetch(file.href),blob=await response.blob(),bytes=await blob.text();
                check(blob.type.startsWith('text/calendar')&&bytes.endsWith('END:VCALENDAR\r\n'),'calendar MIME and CRLF');
                const lines=bytes.replace(/\r\n /g,'').split('\r\n');
                check(same(lines.filter(x=>x.startsWith('DTSTART;VALUE=DATE:')).map(x=>x.split(':')[1]),expectedDates.map(x=>x.replaceAll('-','')))&&
                    same(lines.filter(x=>x.startsWith('DTEND;VALUE=DATE:')).map(x=>x.split(':')[1]),expectedDates.map(x=>addCalendarDays(x,1).replaceAll('-',''))),'actual exact all-day event dates and exclusive end');
                const uids=lines.filter(x=>x.startsWith('UID:'));
                check(uids.length===expectedDates.length&&new Set(uids).size===uids.length&&lines.filter(x=>x==='SUMMARY:Pursuit Iron workout').length===expectedDates.length&&
                    !bytes.includes(plan.id)&&!bytes.includes(plan.preferences.name)&&!bytes.includes('VALARM'),'generic event privacy and unique IDs');
                (await waitFor(()=>button('Discard calendar file'),'discard actual calendar file')).click();
                await waitFor(()=>!exportPanel.querySelector('[data-calendar-export-ready]'),'discard revokes download');
                (await waitFor(()=>button('Prepare calendar file'),'repeat calendar export')).click();
                const repeat=await waitFor(()=>exportPanel.querySelector('a[download="pursuit-iron-training.ics"]'),'repeat calendar Blob');
                const repeated=(await (await fetch(repeat.href)).text()).replace(/\r\n /g,'').split('\r\n');
                check(same(repeated.filter(x=>x.startsWith('UID:')),uids),'stable event identity across exports');
                change(range,14);await waitFor(()=>!exportPanel.querySelector('[data-calendar-export-ready]'),'changed range discards old file');
                check(same(created,await store.read()),'calendar export and discard are read-only');
                strictCreationEvidence.calendarExport={actualBlob:true,dates:expectedDates,privacy:true,stableIdentity:true,discard:true,rangeInvalidation:true,flexibleRefusal:flexibleCalendarRefusal,scheduleShortcut:true,readOnly:true};
                console.log('M3E_CALENDAR_EXPORT_ACCEPTANCE',JSON.stringify(strictCreationEvidence.calendarExport));
                await navigateTrainingPage(document,'Program');
                const automaticSaved=await restoreSavedConstruction(plan,EXERCISES);
                check(automaticSaved.status==='saved_construction_ready','builder recipe supports reconstruction');
                automaticFixture=automaticSaved.construction;
                (await waitFor(()=>button('Undo last settings change'),'undo newly created plan')).click();
                await waitFor(()=>!button('Undo last settings change')&&button('Create plan'),'builder undo');
                button('Create plan').click();
                await waitFor(()=>field('Plan name')?.value==='','completed creation clears draft');
                (await waitFor(creationBack,'return from fresh builder')).click();
                w=await store.read();p=w.plans[0];
                check(w.plans.length===1&&same(w.plans[0],baseline.plans[0]),'builder undo restores original library');
                // Reuse the existing unissued explicit cable block and UI
                // mount; no extra training or independent storage fixture.
                const beforeSwap=structuredClone(w),beforePlan=beforeSwap.plans[0];
                await (await import('/rewrite-engine/browser-ui-navigation-pilot.mjs')).navigateTrainingPage(document,'Plan');
                (await waitFor(()=>button('Find alternatives'),'open compatible exercise search')).click();
                const alternatives=await waitFor(()=>host.querySelector('[data-exercise-alternatives]')&&
                    host.querySelector('main')?.getAttribute('aria-busy')==='false'&&
                    host.querySelector('[data-exercise-alternatives]'),'ready alternative ranking');
                const candidates=await controller.readExerciseAlternatives({workspaceRevision:w.revision,planId:p.id,
                    weekId:p.weeks[0].id,dayId:'upper',slotId:'upper:triceps',catalog:EXERCISES,asOf:Date.parse(today+'T12:00Z')});
                check(candidates.status==='swap_review_ready'&&candidates.replacementScope==='entire_unissued_explicit_block'&&
                    candidates.candidates.length>0&&same([...alternatives.querySelectorAll('[data-alternative-id]')].map(e=>e.dataset.alternativeId),
                    candidates.candidates.map(c=>c.exerciseId)),'rendered ranking equals canonical ordered alternatives');
                const search=field('Search compatible exercises');
                check(search,'compatible search control');
                change(search,'not-a-real-exercise');
                await waitFor(()=>alternatives.textContent.includes('No matching compatible exercise'),'search empty state');
                check(!alternatives.querySelector('[data-alternative-id]'),'no fabricated search result');
                change(search,'Rope Pushdown');
                const chosen=await waitFor(()=>alternatives.querySelector('[data-alternative-id="rope-pushdown"]'),'exact compatible cable alternative');
                const swapButton=()=>[...chosen.querySelectorAll('button')].find(b=>b.textContent==='Review replacement for unissued block'&&!b.disabled);
                (await waitFor(swapButton,'review exact compatible replacement')).click();
                await waitFor(()=>button('Cancel replacement'),'interactive replacement approval');
                check(same(beforeSwap,await store.read()),'replacement preview read only');
                (await waitFor(()=>button('Cancel replacement'),'cancel exact replacement')).click();
                await waitFor(()=>!host.querySelector('[data-swap-review]'),'replacement review cancelled');
                check(same(beforeSwap,await store.read()),'cancellation does not change programming');
                (await waitFor(swapButton,'reopen exact replacement review')).click();
                (await waitFor(()=>button('Apply reviewed replacement'),'consent to exact replacement')).click();
                await waitFor(()=>button('Undo last plan change'),'replacement committed');
                const swapped=await store.read(),swappedPlan=swapped.plans[0];
                check(swapped.revision===beforeSwap.revision+1&&swappedPlan.weeks.length===beforePlan.weeks.length&&
                    swappedPlan.weeks.every((week,i)=>{
                        const old=beforePlan.weeks[i],row=week.sessions[0].exercises[0],prior=old.sessions[0].exercises[0];
                        return same(row,{...prior,exerciseId:'rope-pushdown'})&&week.audit.status==='pass'&&
                            same(week.audit.ledgers.map(x=>[x.id,x.actual]),old.audit.ledgers.map(x=>[x.id,x.actual]))&&
                            week.protectedSlotIds.includes(row.slotId)&&week.exerciseSwapSelections?.some(e=>e.slotId===row.slotId&&e.exerciseId===row.exerciseId);
                    })&&same(swapped.finishedWorkouts??[],beforeSwap.finishedWorkouts??[]),'actual swap retains exact dose, prescriptions and history');
                (await waitFor(()=>button('Undo last plan change'),'undo actual replacement')).click();
                await waitFor(()=>!button('Undo last plan change')&&button('Find alternatives'),'replacement undo');
                w=await store.read();p=w.plans[0];
                check(w.revision===swapped.revision+1&&same({...p,revision:beforePlan.revision},beforePlan),
                    'replacement undo restores original plan at monotonic revision');
                console.log('REWRITE_BROWSER_EXERCISE_SWAP',{ranked:true,search:true,cancelUnchanged:true,consented:true,protected:true,undo:true});

            }finally{root.unmount();host.remove();}
        }
        const gym={id:'g',label:'Browser gym',active:true,equipment:['cable'],
            stocks:[{id:'cable-stock',label:'Cable stack',inventory:{kind:'grid',unit:'lb',minimum:20,maximum:100,increment:2.5}},
                {id:'saved-bar',label:'35 lb saved bar',inventory:{kind:'barbell',unit:'lb',barWeight:35,platePairs:[{weight:25,pairs:1},{weight:5,pairs:2}]}}],
            movements:[{exerciseId:'overhead_cable_triceps',defaultId:'cable-a',variants:[{id:'cable-a',label:'Cable A',active:true,
                stockId:'cable-stock',attachments:['rope'],defaultAttachmentId:'rope'},{id:'cable-b',label:'Cable B',active:true,
                stockId:'cable-stock',attachments:['rope'],defaultAttachmentId:'rope'},{id:'cable-c',label:'Cable C',active:true,
                stockId:'cable-stock',attachments:['rope'],defaultAttachmentId:'rope'}]}]};
        const gymRequest={operationId:'browser-gym',expectedWorkspaceRevision:w.revision,expectedRegistryRevision:0,defaultGymId:'g',gyms:[gym]};
        const gymReview=await controller.reviewGyms(gymRequest);
        check(gymReview.status==='gym_registry_review',JSON.stringify(gymReview));
        const gymSaved=await controller.saveGyms({request:gymRequest,review:gymReview,approval:{accepted:true,fingerprint:gymReview.approvalFingerprint}});
        check(gymSaved.status==='gym_registry_update_ready',JSON.stringify(gymSaved));w=await store.read();p=w.plans[0];
        // Detached fixture: use a real constructed plan, registered gym,
        // real controller CAS and mounted browser controls without changing
        // the primary IndexedDB workspace or later fixture counts.
        {
            let detached=structuredClone(w),ids=0;
            const detachedStore={read:async()=>structuredClone(detached),compareAndSwap:async(expected,next)=>{
                if(detached.revision!==expected.revision||await fingerprint(detached)!==expected.fingerprint)return false;
                detached=structuredClone(next);return true;
            }};
            const dc=createBrowserTrainingController(detachedStore),spec=structuredClone(construction);
            spec.input.athleteDoseBounds[0].max=4000;spec.input.phases[0].weeks=1;spec.preferences.experience='advanced';
            const created=await dc.reviewPlan({operation:'create_program',expectedWorkspaceRevision:detached.revision,targetPolicyVersion:'rewrite-v1',
                newPlanId:'browser-supplemental',preferences:spec.preferences,construction:spec,calendar:{},recordConstructionRecipe:true});
            check(created.status==='operation_review','supplemental constructed fixture '+JSON.stringify(created).slice(0,800));
            check((await dc.acceptPlan(created,{accepted:true,fingerprint:created.approvalFingerprint},'supplemental-create')).status==='transaction_committed','supplemental plan saved');
            const dp=detached.plans.find(x=>x.id==='browser-supplemental'),slot=dp.weeks[0].sessions[0].exercises[0].slotId;
            const b=await dc.reviewGymBinding({slotId:slot,exerciseId:'overhead_cable_triceps'});
            let sample={timebaseId:'supplemental-ui',wallMs:Date.parse(today+'T15:00Z'),elapsedMs:0};
            const req={expectedWorkspaceRevision:detached.revision,expectedPlanRevision:dp.revision,planId:dp.id,sessionId:calendarToday(dp,today).next.id,
                workoutId:'browser-supplemental-workout',today,issuedAt:sample.wallMs,clockSample:sample,equipment:[{...b.binding,calibrationLoad:40}]};
            check((await dc.start(req)).status==='training_ready','supplemental audited start');
            const makeSession=()=>createTrainingScreenSession(dc,{today:()=>today,clock:()=>sample,newId:()=> 'supplemental-event-'+(++ids)});
            let ui=makeSession();await ui.select(dp.id);
            const tick=()=>{sample={...sample,wallMs:sample.wallMs+1000,elapsedMs:sample.elapsedMs+1000};};
            for(const r of detached.activeWorkout.rows){tick();check((await ui.event({workspaceRevision:detached.revision,workoutRevision:detached.activeWorkout.revision,type:'complete',rowId:r.id,actual:{load:40,reps:r.target.reps,rir:2,unit:'lb'}})).status==='training_ready','supplemental base completed');}
            const original=structuredClone(detached),baseSample=structuredClone(sample);
            const {createElement}=await import('react'),{createRoot}=await import('react-dom/client'),{RewriteTrainingScreen}=await import('./browser-training-view.mjs');
            const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
            const wait=async(fn,msg)=>{const end=globalThis.performance.now()+8000;while(globalThis.performance.now()<end){const e=fn();if(e)return e;await new Promise(r=>setTimeout(r,20));}throw Error(msg+' '+host.textContent.slice(-3000));};
            const button=t=>[...host.querySelectorAll('button')].find(b=>b.textContent===t&&!b.disabled);
            try{
                root.render(createElement(RewriteTrainingScreen,{session:ui}));
                const add=()=>wait(()=>host.querySelector('[data-add-live-set]:not(:disabled)'),'original Add set control');
                const resume=await wait(()=>button('Resume workout')||host.querySelector('[data-add-live-set]'),'supplemental workout mount');
                if(resume.textContent==='Resume workout')resume.click();
                (await add()).click();await wait(()=>host.querySelector('[data-live-set-review]'),'exact supplemental review');
                check(same(detached,original),'supplemental review is read only');
                (await wait(()=>button('Cancel added set'),'cancel supplemental')).click();
                await wait(()=>!host.querySelector('[data-live-set-review]'),'cancelled supplemental');check(same(detached,original),'cancel is read only');
                (await add()).click();(await wait(()=>button('Add reviewed set'),'confirm supplemental')).click();
                const remove=()=>wait(()=>host.querySelector('[data-remove-live-set]:not(:disabled)'),'pending supplemental removal');
                await remove();check(detached.activeWorkout.rows.length===original.activeWorkout.rows.length+1&&same(detached.activeWorkout.rows.filter(r=>!r.manualSupplementalSet),original.activeWorkout.rows)&&same(detached.plans,original.plans),'actual add preserves issued work');
                (await remove()).click();await add();check(same(detached.activeWorkout.rows,original.activeWorkout.rows),'actual removal restores rows');
                (await add()).click();(await wait(()=>button('Add reviewed set'),'reconfirm supplemental')).click();await remove();
            }finally{root.unmount();host.remove();}
            const saved=JSON.parse(JSON.stringify(detached)),extra=saved.activeWorkout.rows.find(r=>r.manualSupplementalSet);
            detached=saved;ui=makeSession();await ui.select(dp.id);
            check(same((await ui.read()).view.activeWorkout,saved.activeWorkout),'supplemental cold controller replay');
            tick();check((await ui.event({workspaceRevision:detached.revision,workoutRevision:detached.activeWorkout.revision,type:'complete',rowId:extra.id,actual:{load:40,reps:extra.target.reps,rir:1,unit:'lb'}})).status==='training_ready','supplemental actual logged');
            tick();check((await ui.event({workspaceRevision:detached.revision,workoutRevision:detached.activeWorkout.revision,type:'finish'})).status==='training_ready','supplemental finished');
            const receipt=detached.coachingReceipts.find(r=>r.workoutId===req.workoutId);
            check(receipt.plannedWorkingSets===3&&receipt.sets.length===3&&receipt.supplementalSets[0].actual.load===40,'prescribed receipt unchanged; extra separately retained');
            check(same((await store.read()),w),'detached fixture cannot mutate primary workspace');
            const performance=await dc.readPerformanceDashboard({volumeAsOf:sample.wallMs,catalog:EXERCISES});
            check(performance.loggedVolume?.status==='ready'&&performance.loggedVolume.workingSets===4,'supplemental actual volume '+JSON.stringify(performance.loggedVolume));
            const {reviewObservedVolume}=await import('./observed-volume.mjs');
            const observation=reviewObservedVolume({workspace:detached,planId:dp.id,catalog:EXERCISES,asOf:sample.wallMs});
            check(observation.status==='volume_observation_ready'&&observation.weeks[0].workingSets===4&&observation.comparableWeeks===0,'supplemental counted but not a controlled dose exposure '+JSON.stringify(observation).slice(0,2000));
            const extraHistory=await dc.readHistory({filter:{planId:dp.id}});
            check(extraHistory.status==='training_history_ready'&&extraHistory.workouts[0].rows.some(r=>r.manualSupplementalSet&&r.status==='performed'&&r.actual.load===40),'supplemental exact verified history');
            const {previousWorkoutActuals}=await import('./browser-training-controller.mjs');
            const future=structuredClone(original.activeWorkout),futureRow={...future.rows.at(-1),id:'future-fourth-prescribed',position:4};
            future.rows.push(futureRow);
            const prior=previousWorkoutActuals(detached,future);
            check(prior.status==='previous_actuals_ready'&&prior.byRowId[future.rows[0].id]?.actual.load===40&&!prior.byRowId[futureRow.id],'supplemental history cannot populate future prescribed Last value');
            console.log('M3E_LIVE_SET_ADDITION',JSON.stringify({actualToolbar:true,review:true,cancel:true,added:true,removed:true,coldReplay:true,receipt:true,originalSets:3,extraSets:1,actualVolume:4,sourceUnchanged:true}));
            // Each manual technique gets its own independent cloned active
            // baseline, not a mutation or replay of a finished live workout.
            for(const type of ['drop_set','myo_reps']){
                detached=structuredClone(original);sample=structuredClone(baseSample);
                ui=makeSession();await ui.select(dp.id);
                const ampHost=document.createElement('div');document.body.append(ampHost);const ampRoot=createRoot(ampHost);
                const waitAmp=async(fn,msg)=>{const end=globalThis.performance.now()+8000;while(globalThis.performance.now()<end){const e=fn();if(e)return e;await new Promise(r=>setTimeout(r,20));}throw Error(msg+' '+ampHost.textContent.slice(-3000));};
                const ampButton=t=>[...ampHost.querySelectorAll('button')].find(b=>b.textContent===t&&!b.disabled);
                try{
                    ampRoot.render(createElement(RewriteTrainingScreen,{session:ui}));
                    const resume=await waitAmp(()=>ampButton('Resume workout')||ampHost.querySelector('[data-manual-amplifier]'),'amplifier workout mount');
                    if(resume.textContent==='Resume workout')resume.click();
                    const open=()=>waitAmp(()=>ampHost.querySelector('[data-manual-amplifier="'+type+'"]:not(:disabled)'),'original amplifier action');
                    (await open()).click();await waitAmp(()=>ampHost.querySelector('[data-manual-amplifier-review="'+type+'"]'),'exact amplifier review');
                    check(same(detached,original),'amplifier preview read only');
                    (await waitAmp(()=>ampButton('Cancel amplifier'),'cancel amplifier')).click();
                    await waitAmp(()=>!ampHost.querySelector('[data-manual-amplifier-review]'),'cancelled amplifier');check(same(detached,original),'amplifier cancel read only');
                    (await open()).click();(await waitAmp(()=>ampButton('Start reviewed amplifier'),'confirm amplifier')).click();
                    await waitAmp(()=>detached.activeWorkout.rows.some(r=>r.manualAmplifier)&&ampHost.querySelector('main')?.getAttribute('aria-busy')==='false','actual amplifier rows');
                }finally{ampRoot.unmount();ampHost.remove();}
                const active=structuredClone(detached.activeWorkout),extensions=active.rows.filter(r=>r.manualAmplifier);
                check(same(active.issuance,original.activeWorkout.issuance)&&same(detached.plans,original.plans)&&same(detached.coachingReceipts,original.coachingReceipts),'amplifier preserves prior history and prescription');
                check(same(extensions.map(r=>r.target.load),type==='drop_set'?[30,22.5]:[40,40,40])&&active.timer.startedAt===original.activeWorkout.rows.at(-1).completedAt,'actual final load and original timer origin');
                detached=JSON.parse(JSON.stringify(detached));ui=makeSession();await ui.select(dp.id);
                check(same((await ui.read()).view.activeWorkout,active),'manual amplifier cold replay');
                tick();check((await ui.event({workspaceRevision:detached.revision,workoutRevision:detached.activeWorkout.revision,type:'complete',rowId:extensions[0].id,actual:{load:extensions[0].target.load,reps:extensions[0].target.reps,rir:1,unit:'lb'}})).status==='training_ready','manual amplifier actual logged');
                tick();check((await ui.event({workspaceRevision:detached.revision,workoutRevision:detached.activeWorkout.revision,type:'stop_extensions',rowId:extensions[1].id})).status==='training_ready','manual amplifier stop');
                tick();check((await ui.event({workspaceRevision:detached.revision,workoutRevision:detached.activeWorkout.revision,type:'finish'})).status==='training_ready','manual amplifier finish');
                const actual=detached.extensionReceipts.filter(r=>r.workoutId===req.workoutId);
                check(actual.length===extensions.length&&actual.every(r=>r.manualAmplifier)&&actual[0].status==='performed'&&actual.slice(1).every(r=>r.status==='skipped')&&detached.coachingReceipts.find(r=>r.workoutId===req.workoutId).plannedWorkingSets===3,'manual amplifier receipt isolation');
                console.log('M3E_MANUAL_AMPLIFIER_ACCEPTANCE',JSON.stringify({type,actualToolbar:true,review:true,cancel:true,loads:extensions.map(r=>r.target.load),timerOrigin:true,coldReplay:true,receipt:true,sourceUnchanged:true}));
            }
            check(same(await store.read(),w),'detached amplifier fixtures cannot mutate primary workspace');
        }
        const bound=await controller.reviewGymBinding({slotId:p.weeks[0].sessions[0].exercises[0].slotId,exerciseId:'overhead_cable_triceps'});
        check(bound.status==='gym_binding_ready',JSON.stringify(bound));
        const next=calendarToday(p,today).next;
        const start={expectedWorkspaceRevision:w.revision,expectedPlanRevision:p.revision,planId:p.id,
            workoutId:'browser-workout-1',sessionId:next.id,today,issuedAt:Date.parse(today+'T15:00Z'),
            equipment:[{...bound.binding,calibrationLoad:40}]};
        const firstScreen=await controller.readTrainingScreen({planId:p.id,today});
        check(firstScreen.status==='training_screen_ready'&&firstScreen.library.length===1&&
            firstScreen.workspaceRevision===w.revision&&!firstScreen.selectionLocked,'single-snapshot Home and Plan');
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
        const activeScreen=await controller.readTrainingScreen({planId:'other-plan',today});
        check(activeScreen.status==='training_screen_ready'&&activeScreen.selectedPlanId===p.id&&activeScreen.selectionLocked&&
            same(activeScreen.view.activeWorkout,snapshot.activeWorkout),'active workout owns screen selection');
        const resumed=await controller.readView({planId:p.id,today});
        check(resumed.canResume&&!resumed.canStart&&same(resumed.activeWorkout,snapshot.activeWorkout),
            'application resumes exact persisted rows');
        const retry=await controller.event(complete);
        check(retry.reason==='ALREADY_APPLIED','no duplicate completion');
        const injuryAt=w.activeWorkout.lastEventAt+1000,parts={overhead_cable_triceps:['triceps']};
        const injury=await controller.saveInjury({expectedWorkspaceRevision:w.revision,event:{id:'browser-report',injuryId:'browser-injury',
            previousEventId:null,at:injuryAt,action:'report',report:{region:'elbow',side:'left',level:'sharp',impact:'skip',note:'Test restriction'}}});
        check(injury.status==='injury_event_ready',JSON.stringify(injury));w=await store.read();
        const beforeAdjustment=structuredClone(w);
        const restriction=await controller.reviewCatalogInjuryRestrictions();
        check(restriction.slots[0].proposedSkipRowIds.length===2,'two remaining rows only');
        const iq={operationId:'browser-injury-apply',action:'apply',slotIds:[restriction.slots[0].slotId],expectedWorkspaceRevision:w.revision};
        const ir=await controller.reviewCatalogInjuryAdjustment(iq);
        const ia={request:iq,review:ir,approval:{accepted:true,fingerprint:ir.approvalFingerprint},exerciseParts:parts,at:injuryAt};
        const appliedInjury=await controller.applyCatalogInjuryAdjustment(ia);
        check(appliedInjury.status==='injury_adjustment_ready',JSON.stringify(appliedInjury));w=await store.read();
        check(w.revision===beforeAdjustment.revision+1&&w.activeWorkout.rows.filter(r=>r.status==='skipped').length===2,'atomic multi-row IndexedDB revision');
        store.close();store=await open();controller=createBrowserTrainingController(store);
        check(same(w,await store.read()),'injury adjustment survives cold reopen');
        check((await controller.applyCatalogInjuryAdjustment(ia)).status==='injury_adjustment_already_applied','injury retry is idempotent');
        const uq={operationId:'browser-injury-undo',action:'undo',sourceOperationId:iq.operationId,expectedWorkspaceRevision:w.revision};
        const ur=await controller.reviewCatalogInjuryAdjustment(uq);
        const undoInjury=await controller.applyCatalogInjuryAdjustment({request:uq,review:ur,approval:{accepted:true,fingerprint:ur.approvalFingerprint},exerciseParts:parts,at:injuryAt+1000});
        check(undoInjury.status==='injury_adjustment_ready',JSON.stringify(undoInjury));w=await store.read();
        check(same(w.activeWorkout.rows,beforeAdjustment.activeWorkout.rows),'undo preserves actuals and exact row targets');
        const resolved=await controller.saveInjury({expectedWorkspaceRevision:w.revision,event:{id:'browser-resolve',injuryId:'browser-injury',previousEventId:'browser-report',at:injuryAt+1000,action:'resolve',report:null}});
        check(resolved.status==='injury_event_ready',JSON.stringify(resolved));w=await store.read();
        const switchRequest={expectedWorkspaceRevision:w.revision,expectedRevision:w.activeWorkout.revision,
            slotId:first.identity.slotId,equipmentInstanceId:'cable-b',attachmentId:'rope',calibrationLoad:25,allowPartial:true};
        const switchedReview=await controller.reviewEquipmentSwitch(switchRequest);
        check(switchedReview.status==='equipment_switch_review',JSON.stringify(switchedReview));
        const switchTimer=structuredClone(w.activeWorkout.timer),switchCommand=command('switch_equipment',{review:switchedReview,approved:true});
        const switched=await controller.event(switchCommand);
        check(switched.status==='training_ready',JSON.stringify(switched));w=await store.read();
        check(same(w.activeWorkout.timer,switchTimer),'switch preserves rest timer');
        check(same(w.activeWorkout.rows.map(r=>r.identity.equipmentInstanceId),['cable-a','cable-b','cable-b']),'switch retains performed machine identity');
        store.close();store=await open();controller=createBrowserTrainingController(store);
        check(same(w,await store.read()),'mixed equipment active workout survives cold reopen');
        check((await controller.event(switchCommand)).reason==='ALREADY_APPLIED','switch retry is idempotent');
        const switchUndoRequest={expectedWorkspaceRevision:w.revision,expectedRevision:w.activeWorkout.revision,
            slotId:first.identity.slotId,sourceEventId:switchCommand.event.id};
        const switchUndo=await controller.reviewEquipmentSwitchUndo(switchUndoRequest);
        check(switchUndo.status==='equipment_switch_undo_review',JSON.stringify(switchUndo));
        const switchUndoCommand=command('undo_equipment_switch',{review:switchUndo,approved:true});
        const reversed=await controller.event(switchUndoCommand);
        check(reversed.status==='training_ready',JSON.stringify(reversed));w=await store.read();
        check(same(w.activeWorkout.timer,switchTimer),'switch undo preserves exact timer');
        check(w.activeWorkout.rows.every(r=>r.identity.equipmentInstanceId==='cable-a'),'switch undo restores physical scope');
        store.close();store=await open();controller=createBrowserTrainingController(store);
        check(same(w,await store.read()),'equipment undo survives cold reopen');
        check((await controller.event(switchUndoCommand)).reason==='ALREADY_APPLIED','equipment undo retry is idempotent');
        const again=await controller.reviewEquipmentSwitch({...switchRequest,expectedWorkspaceRevision:w.revision,expectedRevision:w.activeWorkout.revision});
        check(again.status==='equipment_switch_review',JSON.stringify(again));
        const reapplied=await controller.event(command('switch_equipment',{review:again,approved:true}));
        check(reapplied.status==='training_ready',JSON.stringify(reapplied));w=await store.read();
        for(const row of w.activeWorkout.rows.filter(r=>r.status==='pending')){
            const done=await controller.event(command('complete',{rowId:row.id,
                actual:{load:row.issuedTarget.load,unit:'lb',reps:12,rir:2}}));
            check(done.status==='training_ready',JSON.stringify(done));w=await store.read();
        }
        const finish=command('finish'),finished=await controller.event(finish);
        check(finished.status==='training_ready',JSON.stringify(finished));w=await store.read();
        check(w.activeWorkout===null&&w.finishedWorkouts.length===1&&w.coachingReceipts.length===2,'atomic mixed equipment finish');
        check(same(w.coachingReceipts.map(r=>r.sets.filter(s=>s.status==='performed').map(s=>s.load)),[[40],[25,25]]),'separate actual load receipts');
        const loggedVolume=await controller.readPerformanceDashboard({volumeAsOf:w.finishedWorkouts[0].finishedAt+1000,catalog:EXERCISES});
        check(loggedVolume.loggedVolume?.status==='ready'&&loggedVolume.loggedVolume.workingSets===3&&
            loggedVolume.loggedVolume.workouts===1&&loggedVolume.loggedVolume.direct.find(r=>r.id==='direct.triceps')?.sets===3&&
            same(w,await store.read()),'logged Progress volume uses three actual sets across both physical machines, no writes');
        const exerciseScope={kind:'exercise',exerciseId:'overhead_cable_triceps'};
        const note=await controller.saveNote({operationId:'browser-note',noteId:'browser-pinned',action:'save',
            scope:exerciseScope,text:'Controlled eccentric',pinned:true,expectedWorkspaceRevision:w.revision,
            expectedNoteRevision:0,at:Date.parse(today+'T17:00Z')});
        check(note.status==='training_note_ready',JSON.stringify(note));w=await store.read();
        const saved=structuredClone(w);
        store.close();store=await open();
        check(same(await store.read(),saved),'cold finished reopen');
        controller=createBrowserTrainingController(store);
        const nextView=await controller.readView({planId:p.id,today});
        check(nextView.canStart&&!nextView.canResume&&nextView.nextSession.absoluteWeek===2,
            'completed workout advances exact plan cursor');
        const comparison=await controller.compareBlocks({planId:p.id,catalog:EXERCISES});
        check(comparison.status==='plan_comparison_ready',JSON.stringify(comparison));
        check(comparison.weeks[0].planned.workingSets===3&&comparison.weeks[0].observed.workingSets===3&&
            comparison.weeks[0].observed.milliSets['direct.triceps']===3000&&comparison.weeks[0].coverage.completeWeek,
            'actual working dose from replay matches completed workout');
        check(comparison.weeks[1].observed===null&&comparison.blocks[0].observedAverageWorkingSets===3,
            'untrained week excluded from observed average');
        const performance=await controller.reviewPerformance();
        check(performance.status==='performance_review','read-only measured performance');
        check(same(await store.read(),saved),'projection does not write');
        const second=await open(),expected={revision:w.revision,fingerprint:await fingerprint(w)};
        const a={...structuredClone(w),revision:w.revision+1,history:[{id:'one'}]};
        const b={...structuredClone(w),revision:w.revision+1,history:[{id:'two'}]};
        const writes=await Promise.all([store.compareAndSwap(expected,a),second.compareAndSwap(expected,b)]);
        check(writes.filter(Boolean).length===1,'exactly one concurrent transaction wins');
        const raceResult=await store.read();
        check(same(raceResult,writes[0]?a:b),'no lost update');
        second.close();
        const password='browser test passphrase only';
        check((await controller.readNotes(exerciseScope)).notes[0].text==='Controlled eccentric','pinned note survives reopen');
        const exported=await controller.exportBackup(password);
        check(exported.status==='encrypted_backup_ready',JSON.stringify(exported));
        const modified=await controller.saveNote({operationId:'browser-note-edit',noteId:'browser-pinned',action:'save',
            scope:exerciseScope,text:'Modified after backup',pinned:false,
            expectedWorkspaceRevision:raceResult.revision,expectedNoteRevision:1,at:Date.parse(today+'T18:00Z')});
        check(modified.status==='training_note_ready',JSON.stringify(modified));
        const dataSession=createTrainingScreenSession(controller,{today:()=>today,
            clock:()=>({wallMs:Date.parse(today+'T18:00Z'),elapsedMs:0,timebaseId:'data-screen'}),newId:()=>crypto.randomUUID()});
        const dataScreen=await dataSession.select(p.id);
        const safety=await dataSession.exportBackup({workspaceRevision:dataScreen.workspaceRevision,password});
        check(safety.status==='encrypted_backup_ready','screen safety backup');
        const restore=await dataSession.reviewRestore({workspaceRevision:dataScreen.workspaceRevision,backup:exported.backup,password});
        check(restore.status==='workspace_restore_review',JSON.stringify(restore));
        check(restore.proposal.after.finishedWorkouts===1&&restore.proposal.after.notes===1&&
            restore.proposal.after.gyms===1&&restore.proposal.after.injuryReports===1&&restore.proposal.after.injuryAdjustments===2,'restore preview counts');
        const restoreArgs={workspaceRevision:dataScreen.workspaceRevision,backup:exported.backup,password,
            fingerprint:restore.approvalFingerprint,safetyBackup:safety.backup,safetyPassword:password,accepted:true};
        check((await dataSession.acceptRestore({...restoreArgs,safetySaved:false})).reason==='EXACT_RESTORE_APPROVAL_AND_SAFETY_COPY_REQUIRED',
            'screen requires safety copy confirmation');
        check(same(modified.workspace,await store.read()),'screen restore preview and refusal are read only');
        const restored=await dataSession.acceptRestore({...restoreArgs,safetySaved:true});
        check(restored.status==='workspace_restored'&&!restored.notifyNewPR,JSON.stringify(restored));
        store.close();store=await open();controller=createBrowserTrainingController(store);
        const final=await store.read();
        const expectedRestored={...structuredClone(raceResult),revision:modified.workspace.revision+1};
        delete expectedRestored.operationUndo;
        check(same(final,expectedRestored),'encrypted restore preserved exact saved actuals and notes');
        check((await controller.readNotes(exerciseScope)).notes[0].pinned,'restored note ownership');
        check((await controller.readGyms()).registry.defaultGymId==='g'&&(await controller.readInjuries()).active.length===0,
            'restored gym and resolved injury');
        check(localStorage.getItem('wpb:v1')===legacy&&localStorage.getItem('wpb:live')===live,'legacy keys untouched');
        const shared=await controller.exportSharedWeek({planId:p.id,weekId:p.weeks[0].id,title:'Shared triceps'});
        check(shared.status==='program_share_ready',JSON.stringify(shared));
        let shareIds=0;
        const shareSession=createTrainingScreenSession(controller,{today:()=>today,
            clock:()=>({wallMs:Date.parse(today+'T18:00Z'),elapsedMs:0,timebaseId:'share-screen'}),
            newId:()=>++shareIds===1?'browser-shared':'browser-share-import'});
        await shareSession.select(p.id);
        const exportedFromScreen=await shareSession.exportProgramShare({workspaceRevision:final.revision,kind:'week',weekId:p.weeks[0].id,title:'Shared triceps'});
        check(exportedFromScreen.status==='program_share_ready'&&exportedFromScreen.code===shared.code,'exact screen share code');
        let shareFileEvidence;
        {
            const {createElement}=await import('react'),{createRoot}=await import('react-dom/client'),{RewriteTrainingScreen}=await import('./browser-training-view.mjs');
            const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
            const wait=async(fn,msg)=>{const end=globalThis.performance.now()+10000;while(globalThis.performance.now()<end){const v=fn();if(v)return v;await new Promise(r=>setTimeout(r,25));}throw Error(msg+' '+host.innerText.slice(-2500));};
            const button=t=>[...host.querySelectorAll('button')].find(e=>e.textContent===t&&!e.disabled);
            const setField=(field,value)=>{Object.getOwnPropertyDescriptor(field.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype,'value').set.call(field,value);field.dispatchEvent(new Event('input',{bubbles:true}));};
            try{
                root.render(createElement(RewriteTrainingScreen,{session:shareSession}));
                await (await import('/rewrite-engine/browser-ui-navigation-pilot.mjs')).navigateTrainingPage(document,'Data');
                const title=await wait(()=>host.querySelector('[data-share-title]:not(:disabled)'),'actual share title');
                setField(title,'Shared triceps');
                (await wait(()=>button('Prepare program share'),'prepare actual share')).click();
                const link=await wait(()=>host.querySelector('[data-share-code] a[download="pursuit-iron-program.txt"]'),'actual program code download');
                const blob=await (await fetch(link.href)).blob();
                check(blob.type==='text/plain'&&await blob.text()===shared.code,'download exact controller share code');
                const input=await wait(()=>host.querySelector('[data-share-import-code]'),'actual import draft');
                setField(input,'existing draft');
                await wait(()=>[...host.querySelectorAll('button')].some(e=>e.textContent==='Use code in empty import draft'&&e.disabled),'existing import draft protected');
                setField(input,'');
                (await wait(()=>button('Use code in empty import draft'),'copy to empty import draft')).click();
                await wait(()=>input.value===shared.code,'exact import draft code');
                check(!host.querySelector('[data-share-import-review]')&&same(final,await store.read()),'copy never reviews or imports');
                (await wait(()=>button('Discard prepared share'),'discard share file')).click();
                await wait(()=>!host.querySelector('[data-share-code]'),'prepared download discarded');
                check(input.value===shared.code&&same(final,await store.read()),'discard preserves independent draft and workspace');
                shareFileEvidence={actualBlob:true,exactCode:true,existingDraftProtected:true,explicitCopy:true,discard:true,noImport:true,readOnly:true};
                const fileField=host.querySelector('[data-share-file-input]');
                check(fileField.disabled,'existing import draft prevents file selection');
                setField(input,'');
                await wait(()=>!fileField.disabled,'empty draft allows file selection');
                const chooseFile=(text,name='program.txt')=>{
                    const dt=new DataTransfer();dt.items.add(new File([text],name,{type:'text/plain'}));
                    fileField.files=dt.files;fileField.dispatchEvent(new Event('change',{bubbles:true}));
                };
                chooseFile('not a share code');
                await wait(()=>host.querySelector('[data-share-file-error]')&&!host.querySelector('[data-share-file-staged]'),'invalid file refused');
                check(input.value===''&&same(final,await store.read()),'invalid file does not mutate draft or workspace');
                chooseFile(await blob.text());
                await wait(()=>host.querySelector('[data-share-file-staged]'),'actual valid file staged');
                check(input.value===''&&!host.querySelector('[data-share-import-review]'),'file staged without automatic copy or import');
                (await wait(()=>button('Discard selected file'),'discard selected file')).click();
                await wait(()=>!host.querySelector('[data-share-file-staged]'),'selected file discarded');
                chooseFile(await blob.text());
                await wait(()=>host.querySelector('[data-share-file-staged]'),'stage actual exported file again');
                setField(input,'independent draft');
                await wait(()=>[...host.querySelectorAll('button')].some(e=>e.textContent==='Use file in empty import draft'&&e.disabled),'staged file cannot overwrite new draft');
                setField(input,'');
                (await wait(()=>button('Use file in empty import draft'),'explicit file transfer')).click();
                await wait(()=>input.value===shared.code&&!host.querySelector('[data-share-file-staged]'),'exact file bytes copied into draft');
                check(!host.querySelector('[data-share-import-review]')&&same(final,await store.read()),'file transfer never imports or modifies training');
                shareFileEvidence.fileIntake={actualFile:true,invalidRefused:true,staged:true,discard:true,draftProtected:true,exactCode:true,noImport:true,readOnly:true};
                // Original PI2 envelope fixture, encoded without the legacy
                // engine. Actual decoder and screen route must preserve all slots.
                const raw={n:'Original prescription fixture',w:6,d:[['Upper',[['db_curl',3,'8-12','2',90],['retired_unknown_fixture',2,'12','']],0]],c:['hypertrophy','advanced','s60',0]};
                const body='j'+btoa(JSON.stringify(raw)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
                let hash=0x811c9dc5;for(let i=0;i<body.length;i++){hash^=body.charCodeAt(i);hash=Math.imul(hash,0x01000193)>>>0;}
                const originalCode='PI2-'+body+'-'+(hash%1679616).toString(36).padStart(4,'0');
                const source=await controller.decodeSharedWeek(originalCode);
                check(source.status==='legacy_share_decoded'&&source.mayAutoApply===false&&source.days[0].slots[1].canonicalCandidates.length===0,'actual original decoder with unknown slot');
                setField(input,originalCode);
                (await wait(()=>button('Inspect original PI2 code'),'inspect original PI2')).click();
                const inspected=await wait(()=>host.querySelector('[data-legacy-share-status="legacy_share_decoded"]'),'actual legacy inspection');
                check(inspected.querySelector('[data-legacy-share-fingerprint]').dataset.legacyShareFingerprint===source.sourceFingerprint&&Number(inspected.querySelector('[data-legacy-share-weeks]').dataset.legacyShareWeeks)===source.sourceWeeks,'exact original source identity');
                const rows=[...inspected.querySelectorAll('[data-legacy-share-slot]')].map(e=>({id:e.dataset.legacyExercise,sets:Number(e.querySelector('[data-legacy-slot-sets]').dataset.legacySlotSets),reps:e.querySelector('[data-legacy-slot-reps]').dataset.legacySlotReps,rir:e.querySelector('[data-legacy-slot-rir]').dataset.legacySlotRir,rest:e.querySelector('[data-legacy-slot-rest]').dataset.legacySlotRest,candidates:JSON.parse(e.querySelector('[data-legacy-slot-candidates]').dataset.legacySlotCandidates)}));
                check(same(rows,source.days[0].slots.map(r=>({id:r.legacyExerciseId,sets:r.sets,reps:r.reps.join('-'),rir:String(r.rir??'missing'),rest:String(r.restSeconds??'missing'),candidates:r.canonicalCandidates})))&&![...host.querySelectorAll('button')].some(b=>b.textContent==='Review shared program'&&!b.disabled),'original slots, missing values and unknown retained; import remains blocked');
                (await wait(()=>button('Close original inspection'),'close PI2 inspection')).click();
                await wait(()=>!host.querySelector('[data-legacy-share-status]'),'original inspection closed');
                setField(input,originalCode.slice(0,-1)+(originalCode.endsWith('0')?'1':'0'));
                (await wait(()=>button('Inspect original PI2 code'),'inspect tampered original')).click();
                await wait(()=>host.querySelector('[data-legacy-share-status="legacy_share_unresolved"]'),'tampered source refused');
                check(same(final,await store.read()),'original inspection and refusal immutable workspace');
                shareFileEvidence.legacyInspection={actual:true,exactSource:true,exactSlots:true,unknownRetained:true,missingPreserved:true,importBlocked:true,close:true,tamperRefused:true,readOnly:true};
                // Complete a separate supported original source, keeping
                // the unknown-source refusal and portable file proof above.
                const supported={...raw,n:'Supported original fixture',d:[['Upper',[['db_curl',3,'8-12','2',90]],0]]};
                const sb='j'+btoa(JSON.stringify(supported)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
                let sh=0x811c9dc5;for(let i=0;i<sb.length;i++){sh^=sb.charCodeAt(i);sh=Math.imul(sh,0x01000193)>>>0;}
                const sc='PI2-'+sb+'-'+(sh%1679616).toString(36).padStart(4,'0');
                setField(input,sc);
                const db=host.querySelector('[data-share-equipment="dumbbell"]');if(!db.checked)db.click();
                (await wait(()=>button('Inspect original PI2 code'),'inspect supported original')).click();
                await wait(()=>host.querySelector('[data-legacy-share-status="legacy_share_decoded"]'),'supported decoded');
                (await wait(()=>button('Map original prescriptions'),'open explicit mapping')).click();
                const mp=await wait(()=>host.querySelector('[data-legacy-mapping]'),'actual mapping form');
                const slot=mp.querySelector('[data-legacy-mapping-slot="0:0"]');slot.open=true;
                check(!button('Review mapped original program'),'incomplete mapping refused');
                const selectValue=(el,value)=>{Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(el,value);el.dispatchEvent(new Event('change',{bubbles:true}));};
                selectValue(mp.querySelector('[data-legacy-mapping-phase]'),'hypertrophy_accumulation');
                for(const [key,value] of Object.entries({exerciseId:'db_curl',role:'hypertrophy_isolation',method:'double',loadingMode:'external_load'})){
                    selectValue(slot.querySelector('[data-legacy-map-field="'+key+'"]'),value);
                    await new Promise(r=>requestAnimationFrame(r));
                }
                setField(slot.querySelector('[data-legacy-map-field="activeSeconds"]'),'40');
                setField(slot.querySelector('[data-legacy-map-field="setupSeconds"]'),'30');
                (await wait(()=>button('Review mapped original program'),'complete explicit mapping')).click();
                const review=await wait(()=>host.querySelector('[data-share-import-review]'),'audited original conversion review');
                check(review.textContent.includes('1 weeks')&&review.textContent.includes('Dumbbell Curl')&&same(final,await store.read()),'actual reviewed conversion and immutable workspace');
                const supportedSource=await controller.decodeSharedWeek(sc);
                const reviewSlot=review.querySelector('[data-share-review-prescription]');
                check(review.querySelector('[data-share-review-source]').dataset.shareReviewSource===supportedSource.sourceFingerprint&&same(JSON.parse(reviewSlot.dataset.shareReviewPrescription),{sets:3,reps:[8,12],rir:2,restSeconds:90,method:'double',loadingMode:'external_load',activeSeconds:40,setupSeconds:30})&&review.textContent.includes('independent calibration'),'exact mapped source and reviewed prescription disclosure');
                (await wait(()=>button('Cancel share review'),'cancel mapped conversion')).click();
                await wait(()=>!host.querySelector('[data-share-import-review]'),'conversion review cancelled');
                check(same(final,await store.read()),'cancel leaves original and training unchanged');
                shareFileEvidence.legacyMapping={actual:true,explicitFields:true,incompleteRefused:true,auditedReview:true,exactReviewDisclosure:true,cancel:true,readOnly:true};


            }finally{root.unmount();host.remove();}
        }
        const shareReview=await shareSession.reviewProgramShare({workspaceRevision:final.revision,
            code:shared.code,repeatWeeks:2,equipment:['cable'],
            allowBodyweight:false,allowSupersets:false,includeWarmups:false,maximumSessionSeconds:1800});
        check(shareReview.status==='operation_review',JSON.stringify(shareReview));
        check(same(final,await store.read()),'share review read only');
        const shareApproval={accepted:true,fingerprint:shareReview.approvalFingerprint};
        const imported=await shareSession.acceptPlanSettings(shareApproval);
        check(imported.status==='transaction_committed',JSON.stringify(imported));
        const sharedSnapshot=await store.read();
        check(sharedSnapshot.plans.length===final.plans.length+1&&same(sharedSnapshot.plans[0],final.plans[0])&&
            same(sharedSnapshot.finishedWorkouts,final.finishedWorkouts)&&same(sharedSnapshot.coachingReceipts,final.coachingReceipts),
            'shared plan does not duplicate history or alter original');
        {
            const {createElement}=await import('react'),{createRoot}=await import('react-dom/client'),{RewriteTrainingScreen}=await import('./browser-training-view.mjs');
            const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
            try{
                const importedPlan=sharedSnapshot.plans.find(x=>x.id===imported.receipt.planId);
                check(!!importedPlan?.sharedImport,'actual committed source metadata');
                root.render(createElement(RewriteTrainingScreen,{session:shareSession}));
                await (await import('./browser-ui-navigation-pilot.mjs')).navigateTrainingPage(document,'Program');
                const until=globalThis.performance.now()+10000;
                while(!host.querySelector('[data-imported-program-source]')&&globalThis.performance.now()<until)await new Promise(r=>setTimeout(r,25));
                const details=host.querySelector('[data-imported-program-source]');
                check(details,'saved import source actual Program panel');details.open=true;
                check(details.dataset.importedProgramSource===importedPlan.sharedImport.sourceFingerprint&&Number(details.querySelector('[data-imported-repeat-weeks]').dataset.importedRepeatWeeks)===2&&details.querySelector('[data-imported-calibration-required]')&&details.querySelector('[data-imported-history-excluded]'),'exact saved provenance and safety disclosures');
                check(same(sharedSnapshot,await store.read()),'source inspection is read only');
                shareFileEvidence.savedProvenance={actual:true,exactFingerprint:true,repeatWeeks:true,independentCalibration:true,historyExcluded:true,readOnly:true};
            }finally{root.unmount();host.remove();}
        }
        store.close();store=await open();controller=createBrowserTrainingController(store);
        check(same(sharedSnapshot,await store.read()),'shared import survives cold reopen');
        check((await controller.acceptPlan(shareReview,shareApproval,'browser-share-import')).status==='transaction_already_applied','import retry');
        const shareUndo=await controller.undoPlan({operationId:'browser-share-import',undoId:'browser-share-undo',accepted:true,expectedWorkspaceRevision:sharedSnapshot.revision});
        check(shareUndo.status==='transaction_undone',JSON.stringify(shareUndo));
        const afterShare=await store.read();
        check(same(afterShare.plans,final.plans)&&same(afterShare.finishedWorkouts,final.finishedWorkouts),'share undo preserves original plans and actuals');
        check(localStorage.getItem('wpb:v1')===legacy&&localStorage.getItem('wpb:live')===live,'sharing leaves incumbent keys untouched');
        const portable=await controller.exportSharedCycle({planId:p.id,title:'Shared two-week program'});
        check(portable.status==='program_cycle_share_ready'&&portable.weekCount===2,JSON.stringify(portable));
        const decoded=await controller.decodeSharedCycle(portable.code);
        check(decoded.status==='shared_cycle_decoded'&&same(decoded.payload,portable.payload),'exact multiweek decode');
        const cycleReview=await controller.reviewPlan({operation:'import_shared_cycle',expectedWorkspaceRevision:afterShare.revision,
            targetPolicyVersion:'rewrite-v1',newPlanId:'browser-shared-cycle',code:portable.code,equipment:['cable'],
            allowBodyweight:false,allowSupersets:false,includeWarmups:false,maximumSessionSeconds:1800,calendar:{}});
        check(cycleReview.status==='operation_review',JSON.stringify(cycleReview));
        check(same(afterShare,await store.read()),'multiweek import review is read only');
        const cycleApproval={accepted:true,fingerprint:cycleReview.approvalFingerprint};
        const cycleApplied=await controller.acceptPlan(cycleReview,cycleApproval,'browser-cycle-import');
        check(cycleApplied.status==='transaction_committed',JSON.stringify(cycleApplied));
        const cycleSnapshot=await store.read(),received=cycleSnapshot.plans.find(x=>x.id==='browser-shared-cycle');
        check(received.weeks.length===2&&received.weeks.every(x=>x.status==='planned')&&
            received.weeks[0].sessions[0].exercises[0].slotId===received.weeks[1].sessions[0].exercises[0].slotId,
            'independent planned weeks preserve slot lineage');
        check(same(cycleSnapshot.finishedWorkouts,afterShare.finishedWorkouts)&&same(cycleSnapshot.coachingReceipts,afterShare.coachingReceipts),
            'multiweek import leaves actual history untouched');
        store.close();store=await open();controller=createBrowserTrainingController(store);
        check(same(cycleSnapshot,await store.read()),'multiweek import survives cold reopen');
        check((await controller.acceptPlan(cycleReview,cycleApproval,'browser-cycle-import')).status==='transaction_already_applied',
            'multiweek import retry');
        const cycleUndo=await controller.undoPlan({operationId:'browser-cycle-import',undoId:'browser-cycle-undo',
            accepted:true,expectedWorkspaceRevision:cycleSnapshot.revision});
        check(cycleUndo.status==='transaction_undone',JSON.stringify(cycleUndo));
        let finalShare=await store.read();
        check(same(finalShare.plans,afterShare.plans)&&same(finalShare.finishedWorkouts,afterShare.finishedWorkouts),
            'multiweek import undo preserves original programs and history');
        // Separate reviewed legacy import uses its own screen session and
        // generated identifiers. The preceding portable-share fixture is untouched.
        let mappedImportEvidence;
        {
            const before=structuredClone(finalShare);
            const original={n:'Audited original import fixture',w:6,d:[['Upper',[['db_curl',3,'8-12','2',90],['db_overhead_triceps',2,'10-15','']],0]],c:['hypertrophy','advanced','s60',0]};
            const encode=raw=>{const body='j'+btoa(JSON.stringify(raw)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');let hash=0x811c9dc5;for(let i=0;i<body.length;i++){hash^=body.charCodeAt(i);hash=Math.imul(hash,0x01000193)>>>0;}return 'PI2-'+body+'-'+(hash%1679616).toString(36).padStart(4,'0');};
            // Use exact catalog identities from the fixture, not a guessed alias.
            const triceps=EXERCISES.find(e=>e.id==='db_overhead_triceps');
            check(!!triceps,'supported original triceps fixture identity');
            const code=encode(original),source=await controller.decodeSharedWeek(code);
            check(source.status==='legacy_share_decoded'&&source.days[0].slots.every(s=>s.canonicalCandidates.includes(s.legacyExerciseId)),'exact supported original identities');
            let ids=0;
            const ui=createTrainingScreenSession(controller,{today:()=>today,clock:()=>({wallMs:Date.parse(today+'T18:00Z'),elapsedMs:0,timebaseId:'mapped-import-screen'}),newId:()=> 'browser-pi2-import-'+(++ids)});
            const view=await ui.select(p.id),baseline=await store.read();
            check(same(before,baseline),'select original unchanged');
            const mapping={sourceFingerprint:source.sourceFingerprint,phase:'hypertrophy_accumulation',resolutions:[
                {dayIndex:0,slotIndex:0,exerciseId:'db_curl',role:'hypertrophy_isolation',method:'double',loadingMode:'external_load',activeSeconds:40,setupSeconds:30},
                {dayIndex:0,slotIndex:1,exerciseId:triceps.id,role:'hypertrophy_isolation',method:'double',loadingMode:'external_load',activeSeconds:45,setupSeconds:30,rir:3,restSeconds:100}
            ]};
            const args={workspaceRevision:view.workspaceRevision,code,repeatWeeks:2,equipment:['dumbbell'],allowBodyweight:false,allowSupersets:false,includeWarmups:false,maximumSessionSeconds:3600,legacyMapping:mapping};
            check((await ui.reviewProgramShare({...args,legacyMapping:{...mapping,sourceFingerprint:'not-the-source'}})).reason==='LEGACY_SHARE_SOURCE_MISMATCH','mismatched original fingerprint refused');
            const missing=await ui.reviewProgramShare({...args,legacyMapping:{...mapping,resolutions:mapping.resolutions.slice(0,1)}});
            check(missing.status!=='operation_review','incomplete original mapping refused');
            const unknown=await ui.reviewProgramShare({...args,legacyMapping:{...mapping,resolutions:[mapping.resolutions[0],{...mapping.resolutions[1],exerciseId:'unverified-exercise'}]}});
            check(unknown.status!=='operation_review'&&same(baseline,await store.read()),'unsupported replacement refused without writes');
            const review=await ui.reviewProgramShare(args);
            check(review.status==='operation_review',JSON.stringify(review));
            const plan=review.proposal.plan;
            check(plan.sharedImport.sourceFingerprint===source.sourceFingerprint&&plan.sharedImport.legacySource.format==='PI2'&&plan.sharedImport.legacySource.sourceWeeks===6&&same(plan.sharedImport.legacySource.sourceConfig,source.sourceConfig)&&plan.sharedImport.independentLoadCalibrationRequired===true&&plan.sharedImport.originalHistoryNotImported===true,'exact original provenance and independent calibration');
            check(plan.weeks.length===2&&plan.weeks.every(w=>w.status==='planned'&&w.sessions.length===1&&same(w.sessions[0].exercises.map(e=>({id:e.exerciseId,sets:e.sets,reps:e.prescription.reps,rir:e.prescription.rir,rest:e.prescription.restSeconds,method:e.prescription.progressionMethod,loadStatus:e.prescription.loadStatus})),[
                {id:'db_curl',sets:3,reps:[8,12],rir:2,rest:90,method:'double',loadStatus:'calibration_or_verified_history_required'},
                {id:triceps.id,sets:2,reps:[10,15],rir:3,rest:100,method:'double',loadStatus:'calibration_or_verified_history_required'}])),'exact original and explicitly completed prescriptions');
            check((await ui.acceptPlanSettings({accepted:true,fingerprint:'wrong-fingerprint'})).reason==='EXACT_PLAN_SETTINGS_APPROVAL_REQUIRED'&&same(baseline,await store.read()),'wrong approval refused');
            const applied=await ui.acceptPlanSettings({accepted:true,fingerprint:review.approvalFingerprint});
            check(applied.status==='transaction_committed',JSON.stringify(applied));
            const committed=await store.read();
            const protectedFields=w=>({plans:w.plans.filter(x=>x.id!==plan.id),finishedWorkouts:w.finishedWorkouts,coachingReceipts:w.coachingReceipts,history:w.history,profileEvents:w.profileEvents,gyms:w.gyms});
            check(same(committed.plans.find(x=>x.id===plan.id),plan)&&same(protectedFields(committed),protectedFields(baseline)),'mapped import exact plan and protected existing history');
            // Independently reopen a second IndexedDB connection while the
            // original screen retains its reviewed undo authority.
            const cold=await open();
            try{check(same(committed,await cold.read()),'mapped original import durable cold reopen');}
            finally{cold.close();}
            const undo=await ui.undoPlanSettings({workspaceRevision:committed.revision,accepted:true});
            check(undo.status==='transaction_undone',JSON.stringify(undo));
            const undone=await store.read();
            check(same(protectedFields(undone),protectedFields(baseline))&&!undone.plans.some(x=>x.id===plan.id),'undo restores original plans and history');
            // Exercise the complete mounted Program -> share -> mapped
            // import -> saved provenance -> undo path with the same source.
            let mountedEvidence,mountedUndone;
            {
                const {createElement}=await import('react'),{createRoot}=await import('react-dom/client'),{RewriteTrainingScreen}=await import('./browser-training-view.mjs');
                const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
                const wait=async(fn,msg)=>{const end=globalThis.performance.now()+15000;while(globalThis.performance.now()<end){const v=fn();if(v)return v;await new Promise(r=>setTimeout(r,25));}throw Error(msg+' '+host.innerText.slice(-3000));};
                const button=t=>[...host.querySelectorAll('button')].find(e=>e.textContent===t&&!e.disabled);
                const field=(el,value)=>{
                    const proto=el instanceof HTMLSelectElement?HTMLSelectElement.prototype:el instanceof HTMLTextAreaElement?HTMLTextAreaElement.prototype:HTMLInputElement.prototype;
                    Object.getOwnPropertyDescriptor(proto,'value').set.call(el,String(value));
                    el.dispatchEvent(new Event(el instanceof HTMLSelectElement?'change':'input',{bubbles:true}));
                };
                const navigate=(await import('./browser-ui-navigation-pilot.mjs')).navigateTrainingPage;
                try{
                    root.render(createElement(RewriteTrainingScreen,{session:ui}));
                    await navigate(document,'Program');
                    (await wait(()=>button('Share or import program'),'Program share shortcut')).click();
                    await wait(()=>host.querySelector('[data-program-sharing]'),'direct share workspace');
                    check(!host.querySelector('[data-archived-note-inventory]'),'share shortcut does not mix backup and archive panels');
                    (await wait(()=>host.querySelector('.wpb-rewrite-chrome button[aria-label="Back"]:not(:disabled)'),'share Back')).click();
                    await wait(()=>host.querySelector('[data-rewrite-page="Program"]'),'share returns to Program');
                    (await wait(()=>button('Share or import program'),'reopen direct share')).click();
                    const codeField=await wait(()=>host.querySelector('[data-share-import-code]'),'mounted import field');
                    field(codeField,code);
                    (await wait(()=>button('Inspect original PI2 code'),'inspect exact mapped source')).click();
                    await wait(()=>host.querySelector('[data-legacy-share-status="legacy_share_decoded"]'),'mounted original decoded');
                    (await wait(()=>button('Map original prescriptions'),'open complete mapping')).click();
                    const mp=await wait(()=>host.querySelector('[data-legacy-mapping]'),'mounted mapping');
                    field(mp.querySelector('[data-legacy-mapping-phase]'),mapping.phase);
                    const equipmentField=host.querySelector('[data-share-equipment="dumbbell"]');if(!equipmentField.checked)equipmentField.click();
                    const warmups=[...host.querySelectorAll('label')].find(l=>l.textContent==='Include warmups')?.querySelector('input');
                    check(warmups,'actual warmup import choice');if(warmups.checked)warmups.click();
                    for(const resolution of mapping.resolutions){
                        const slot=mp.querySelector('[data-legacy-mapping-slot="'+resolution.dayIndex+':'+resolution.slotIndex+'"]');slot.open=true;
                        for(const [key,value] of Object.entries(resolution)){
                            if(key==='dayIndex'||key==='slotIndex')continue;
                            field(slot.querySelector('[data-legacy-map-field="'+key+'"]'),value);
                            await new Promise(r=>requestAnimationFrame(r));
                        }
                    }
                    (await wait(()=>button('Review mapped original program'),'review mapped one-week import')).click();
                    await wait(()=>host.querySelector('[data-share-import-review]'),'first mounted mapped review');
                    field(host.querySelector('[data-share-repeat-weeks]'),2);
                    await wait(()=>!host.querySelector('[data-share-import-review]')&&host.querySelector('[data-legacy-mapping-complete="true"]')&&button('Review mapped original program'),'option edit invalidates approval but retains complete mapping');
                    check(host.querySelector('[data-legacy-mapping-phase]').value===mapping.phase&&mapping.resolutions.every(r=>Object.entries(r).every(([key,value])=>key==='dayIndex'||key==='slotIndex'||host.querySelector('[data-legacy-mapping-slot="'+r.dayIndex+':'+r.slotIndex+'"] [data-legacy-map-field="'+key+'"]')?.value===String(value))),'all explicit fields retained after option change');
                    check(same(undone,await store.read()),'mapping option change is read only');
                    (await wait(()=>button('Review mapped original program'),'review revised two-week import')).click();
                    const reviewPanel=await wait(()=>host.querySelector('[data-share-import-review]'),'new exact two-week review');
                    check(reviewPanel.querySelector('[data-share-review-source]').dataset.shareReviewSource===source.sourceFingerprint&&reviewPanel.querySelectorAll('[data-share-review-slot]').length===4,'new review contains both exact weeks');
                    const expectedRows=mapping.resolutions.map((r,i)=>({sets:i===0?3:2,reps:i===0?[8,12]:[10,15],rir:i===0?2:3,restSeconds:i===0?90:100,method:r.method,loadingMode:r.loadingMode,activeSeconds:r.activeSeconds,setupSeconds:r.setupSeconds}));
                    check(same([...reviewPanel.querySelectorAll('[data-share-review-prescription]')].map(e=>JSON.parse(e.dataset.shareReviewPrescription)),[...expectedRows,...expectedRows]),'new review exact source and completed prescriptions');
                    (await wait(()=>button('Import reviewed program'),'confirm mounted mapped import')).click();
                    const provenance=await wait(()=>host.querySelector('[data-imported-program-source]')&&button('Undo last settings change')&&!host.querySelector('[aria-busy="true"]')&&host.querySelector('[data-imported-program-source]'),'actual mapped Program and undo');
                    provenance.open=true;
                    const snapshot=await store.read(),added=snapshot.plans.find(x=>!undone.plans.some(y=>y.id===x.id));
                    check(added&&snapshot.plans.length===undone.plans.length+1&&same(added.sharedImport,plan.sharedImport)&&added.weeks.length===2&&same(snapshot.plans.filter(x=>x.id!==added.id),undone.plans)&&same(snapshot.finishedWorkouts,undone.finishedWorkouts)&&same(snapshot.coachingReceipts,undone.coachingReceipts)&&same(snapshot.history,undone.history)&&same(snapshot.profileEvents,undone.profileEvents)&&same(snapshot.gyms,undone.gyms),'actual mounted commit preserves exact source and existing data');
                    check(provenance.dataset.importedProgramSource===source.sourceFingerprint&&Number(provenance.querySelector('[data-imported-repeat-weeks]').dataset.importedRepeatWeeks)===2&&Number(provenance.querySelector('[data-imported-original-weeks]').dataset.importedOriginalWeeks)===6&&same(JSON.parse(provenance.querySelector('[data-imported-original-config]').dataset.importedOriginalConfig),source.sourceConfig)&&provenance.querySelector('[data-imported-calibration-required]')&&provenance.querySelector('[data-imported-history-excluded]'),'mounted exact saved legacy source settings and safety disclosures');
                    const connection=await open();try{check(same(snapshot,await connection.read()),'mounted import cold replay');}finally{connection.close();}
                    (await wait(()=>button('Undo last settings change'),'undo actual mounted import')).click();
                    await wait(()=>!host.querySelector('[data-imported-program-source]')&&!button('Undo last settings change')&&!host.querySelector('[aria-busy="true"]'),'mounted import undo settled');
                    mountedUndone=await store.read();
                    check(same(mountedUndone.plans,undone.plans)&&same(mountedUndone.finishedWorkouts,undone.finishedWorkouts)&&same(mountedUndone.coachingReceipts,undone.coachingReceipts)&&same(mountedUndone.history,undone.history)&&same(mountedUndone.profileEvents,undone.profileEvents)&&same(mountedUndone.gyms,undone.gyms),'mounted undo protects all prior data');
                    mountedEvidence={actual:true,programShortcut:true,back:true,retainedMapping:true,approvalInvalidated:true,exactReviewedWeeks:2,actualCommit:true,savedLegacyProvenance:true,coldReplay:true,undo:true,immutableHistory:true};
                }finally{root.unmount();host.remove();}
            }
            store.close();store=await open();controller=createBrowserTrainingController(store);
            check(same(mountedUndone,await store.read())&&localStorage.getItem('wpb:v1')===legacy&&localStorage.getItem('wpb:live')===live,'mapped undo cold replay and legacy keys unchanged');
            finalShare=mountedUndone;
            mappedImportEvidence={actualCommit:true,sourceFingerprint:true,exactPrescriptions:true,missingFieldsCompleted:true,independentCalibration:true,wrongApprovalRefused:true,incompleteRefused:true,unsupportedRefused:true,immutableHistory:true,coldReplay:true,undo:true,undoColdReplay:true,mounted:mountedEvidence};
        }
        // Independently verify the new local measurement journal through the
        // same durable browser controller, rather than only its pure kernel.
        let measurementWorkspace=finalShare;
        const observedAt=Date.parse('2026-12-01T12:00Z'),laterAt=Date.parse('2026-12-08T12:00Z');
        const saveMeasurement=async event=>{
            const saved=await controller.saveProfileEvent({expectedWorkspaceRevision:measurementWorkspace.revision,event});
            check(saved.status==='profile_event_ready',JSON.stringify(saved));measurementWorkspace=await store.read();
        };
        await saveMeasurement({id:'browser-measure-1',at:observedAt,type:'body_measurement',previousEventId:null,
            value:{measurementId:'browser-circumference-1',observedAt,site:'waist',measurement:{value:30,unit:'in'}}});
        await saveMeasurement({id:'browser-measure-2',at:laterAt,type:'body_measurement',previousEventId:null,
            value:{measurementId:'browser-circumference-2',observedAt:laterAt,site:'waist',measurement:{value:80,unit:'cm'}}});
        let receiptRepairEvidence,profileObservationChartEvidence;
        // Simulate a missing derived receipt only in this isolated disposable
        // IndexedDB pilot. No live or original archive bytes are touched.
        {
            const intact=await store.read(),target=intact.coachingReceipts.find(r=>intact.finishedWorkouts.some(w=>w.workoutId===r.workoutId));
            check(!intact.activeWorkout&&!!target,'completed source for missing receipt repair');
            const damaged={...structuredClone(intact),revision:intact.revision+1};
            damaged.coachingReceipts=damaged.coachingReceipts.filter(r=>r.receiptId!==target.receiptId);
            check(damaged.coachingReceipts.length===intact.coachingReceipts.length-1&&await store.compareAndSwap({revision:intact.revision,fingerprint:await fingerprint(intact)},damaged),'isolated missing projection fixture committed');
            const {createElement}=await import('react'),{createRoot}=await import('react-dom/client'),{RewriteTrainingScreen}=await import('./browser-training-view.mjs');
            const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
            const wait=async(fn,msg)=>{const until=Date.now()+12000;while(Date.now()<until){const r=fn();if(r)return r;await new Promise(r=>setTimeout(r,25));}throw Error(msg+' '+host.innerText.slice(-2000));};
            const button=(panel,title)=>[...panel.querySelectorAll('button')].find(b=>b.textContent===title&&!b.disabled);
            const repairSession=createTrainingScreenSession(controller,{today:()=> '2026-12-08',clock:()=>({timebaseId:'receipt-repair',wallMs:laterAt+200,elapsedMs:0}),newId:()=>crypto.randomUUID()});
            try{
                const review=await repairSession.reviewReceiptRepair({workspaceRevision:damaged.revision,workoutId:target.workoutId});
                check(review.status==='receipt_repair_review'&&same(review.missing.coachingReceipts,[target]),'exact missing derived receipt');
                const wrong=structuredClone(review);wrong.missing.coachingReceipts=[];
                check((await repairSession.acceptReceiptRepair({review:wrong,accepted:true})).reason==='EXACT_RECEIPT_REPAIR_APPROVAL_REQUIRED'&&same(damaged,await store.read()),'tampered approval refused');
                await repairSession.cancelReceiptRepair();
                check((await repairSession.acceptReceiptRepair({review,accepted:true})).reason==='EXACT_RECEIPT_REPAIR_APPROVAL_REQUIRED','cancelled approval refused');
                root.render(createElement(RewriteTrainingScreen,{session:repairSession}));
                await (await import('./browser-ui-navigation-pilot.mjs')).navigateTrainingPage(document,'History');
                let panel=await wait(()=>host.querySelector('[data-history-receipt-repair="'+target.workoutId+'"]'),'actual history record repair panel');
                panel.open=true;
                (await wait(()=>button(panel,'Check workout records'),'check missing records')).click();
                await wait(()=>panel.querySelector('[data-receipt-repair-review]')&&panel.querySelector('[data-receipt-repair-count="coachingReceipts"]')?.dataset.missingCount==='1','exact missing count reviewed');
                check(same(damaged,await store.read()),'mounted review read only');
                (await wait(()=>button(panel,'Cancel record repair'),'cancel repair')).click();
                await wait(()=>!panel.querySelector('[data-receipt-repair-review]')&&button(panel,'Check workout records'),'cancelled mounted repair');
                check(same(damaged,await store.read()),'cancel read only');
                button(panel,'Check workout records').click();
                (await wait(()=>button(panel,'Apply reviewed record repair'),'exact repair confirmation')).click();
                await wait(()=>host.textContent.includes('Derived training records restored.')&&host.querySelector('main')?.getAttribute('aria-busy')==='false','durable repair accepted');
                const repaired=await store.read(),expected={...intact,revision:damaged.revision+1};
                check(same(repaired,expected),'restored exact canonical receipt and all other workspace bytes');
                panel=await wait(()=>host.querySelector('[data-history-receipt-repair="'+target.workoutId+'"]'),'healthy panel after repair');
                panel.open=true;button(panel,'Check workout records').click();
                await wait(()=>panel.querySelector('[data-receipt-repair-not-needed]'),'healthy no-op');
                check(same(repaired,await store.read()),'healthy check does not write');
                measurementWorkspace=repaired;
            }finally{root.unmount();host.remove();}
            store.close();store=await open();controller=createBrowserTrainingController(store);
            check(same(measurementWorkspace,await store.read()),'receipt repair cold replay exact');
            receiptRepairEvidence={actual:true,exactMissing:true,tamperRefused:true,cancel:true,actualCommit:true,healthyNoOp:true,immutableActualsAndArchive:true,coldReplay:true};
        }
        const persistedMeasurements=structuredClone(measurementWorkspace);
        store.close();store=await open();controller=createBrowserTrainingController(store);
        check(same(persistedMeasurements,await store.read()),'measurement history survives cold reopen');
        const measurementTrend=await controller.bodyMeasurementTrend({site:'waist',displayUnit:'cm'});
        check(measurementTrend.status==='body_measurement_trend_ready'&&measurementTrend.rows.length===2&&
            Math.abs(measurementTrend.summary.change-3.8)<1e-9,'mixed units survive actual durable browser history');
        {
            const {createElement}=await import('react'),{createRoot}=await import('react-dom/client');
            const {RewriteTrainingScreen}=await import('./browser-training-view.mjs');
            const {navigateTrainingPage}=await import('./browser-ui-navigation-pilot.mjs');
            const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
            try{
                const profileSession=createTrainingScreenSession(controller,{today:()=> '2026-12-08',
                    clock:()=>({timebaseId:'profile-chart',wallMs:laterAt+500,elapsedMs:0}),newId:()=>crypto.randomUUID()});
                root.render(createElement(RewriteTrainingScreen,{session:profileSession}));
                await navigateTrainingPage(document,'Body');
                const deadline=Date.now()+15000;
                while(!host.querySelector('[data-profile-observation-chart="waist"]')&&Date.now()<deadline)await new Promise(r=>setTimeout(r,25));
                const chart=host.querySelector('[data-profile-observation-chart="waist"]');
                check(chart,'actual waist chart rendered');
                chart.closest('details').open=true;
                const points=[...chart.querySelectorAll('[data-profile-chart-point]')].map(e=>({id:e.dataset.profileChartPoint,at:Number(e.dataset.observationAt),value:Number(e.dataset.observationValue)}));
                const expected=await controller.readProfileDashboard({asOf:laterAt+500,displayUnit:'lb'});
                check(expected.status==='profile_dashboard_ready'&&same(points,expected.measurements.find(m=>m.site==='waist').rows.map(r=>({id:r.measurementId,at:r.observedAt,value:r.value}))),
                    'chart matches exact converted controller observations');
                check(chart.querySelectorAll('tbody tr').length===2&&chart.querySelector('svg').getAttribute('aria-label').includes('Waist')&&
                    chart.querySelectorAll('polyline,line').length===0&&same(persistedMeasurements,await store.read()),
                    'accessible observation table, no gap interpolation, read-only workspace');
                const chartWait=async(fn,msg)=>{const until=Date.now()+8000;while(Date.now()<until){if(fn())return;await new Promise(r=>setTimeout(r,25));}throw Error(msg+' '+chart.innerText);};
                const pick=(field,value)=>{Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(field,value);field.dispatchEvent(new Event('change',{bubbles:true}));};
                const actualPoints=()=>[...chart.querySelectorAll('[data-profile-chart-point]')].map(e=>({id:e.dataset.profileChartPoint,at:Number(e.dataset.observationAt),value:Number(e.dataset.observationValue)}));
                const selected=()=>chart.querySelector('[data-profile-chart-selected]');
                const summary=chart.parentElement.textContent;
                pick(chart.querySelector('[data-profile-chart-inspect]'),points[0].id);
                await chartWait(()=>selected()?.dataset.profileChartSelected===points[0].id&&Number(selected().dataset.profileSelectedAt)===points[0].at&&Number(selected().dataset.profileSelectedValue)===points[0].value,'inspect exact mixed-unit observation');
                pick(chart.querySelector('[data-profile-chart-window]'),'1');
                await chartWait(()=>same(actualPoints(),points.slice(-1))&&chart.querySelectorAll('tbody tr').length===1&&selected()?.dataset.profileChartSelected===points.at(-1).id,'latest observation window and valid selection');
                check(chart.parentElement.querySelectorAll('[data-profile-observation-id]').length===2&&same(persistedMeasurements,await store.read()),'chart window does not filter journal or mutate observations');
                const exportPanel=host.querySelector('[data-body-journal-export]');
                check(!!exportPanel,'actual body observation export panel');exportPanel.open=true;
                const exportButton=title=>[...exportPanel.querySelectorAll('button')].find(b=>b.textContent===title);
                const scope=exportPanel.querySelector('[data-body-export-scope]');
                check(exportButton('Prepare body observation export').disabled,'explicit body series required');
                pick(scope,'site:waist');
                await chartWait(()=>exportPanel.querySelector('[data-body-export-count]')?.dataset.bodyExportCount==='2','full selected series count despite one-point chart');
                const prepare=async()=>{
                    exportButton('Prepare body observation export').click();
                    await chartWait(()=>!!exportPanel.querySelector('[data-body-export-ready] a[download="pursuit-iron-body-journal.json"]'),'actual body observation Blob');
                    return exportPanel.querySelector('[data-body-export-ready] a');
                };
                const link=await prepare(),blob=await (await fetch(link.href)).blob(),snapshot=JSON.parse(await blob.text());
                const waist=expected.measurements.find(m=>m.site==='waist');
                check(blob.type==='application/json'&&same(Object.keys(snapshot).sort(),['format','series','observations'].sort())&&snapshot.format==='pursuit-iron-body-journal-v1'&&same(snapshot.series,{kind:'body_measurement',site:'waist',displayUnit:waist.displayUnit}),'body export root and series allowlist');
                check(same(snapshot.observations,waist.rows.map(row=>{const raw=expected.profile.bodyMeasurements.find(r=>r.measurementId===row.measurementId);return {observedAt:row.observedAt,recordedValue:raw.measurement.value,recordedUnit:raw.measurement.unit,displayValue:row.value,displayUnit:row.unit};})), 'full exact raw and converted dated measurements, no unrelated profile fields');
                check(same(persistedMeasurements,await store.read()),'body export read only');
                exportButton('Discard body observation export').click();
                await chartWait(()=>!exportPanel.querySelector('[data-body-export-ready]'),'body export discarded');
                await prepare();pick(scope,'');
                await chartWait(()=>!exportPanel.querySelector('[data-body-export-ready]')&&exportButton('Prepare body observation export').disabled,'scope change invalidates prepared body export');
                pick(chart.querySelector('[data-profile-chart-window]'),'all');
                await chartWait(()=>same(actualPoints(),points)&&chart.querySelectorAll('tbody tr').length===2,'restore exact mixed-unit chart');
                check(chart.querySelectorAll('polyline,line').length===0&&same(persistedMeasurements,await store.read()),'chart inspection remains read-only and noninterpolated');
                profileObservationChartEvidence={observations:2,exactProjection:true,accessibleTable:true,noInterpolation:true,readOnly:true,inspection:true,latestWindow:true,allRestored:true,journalPreserved:true,export:{actualBlob:true,explicitScope:true,rawAndConverted:true,fullSeries:true,allowlist:true,discard:true,scopeInvalidation:true,readOnly:true}};
                console.log('M3E_PROFILE_OBSERVATION_CHART',JSON.stringify(profileObservationChartEvidence));
            }finally{root.unmount();host.remove();}
        }
        await saveMeasurement({id:'browser-measure-correction',at:laterAt+1000,type:'body_measurement',previousEventId:'browser-measure-2',
            value:{measurementId:'browser-circumference-2',observedAt:laterAt,site:'waist',measurement:{value:31,unit:'in'}}});
        check((await controller.bodyMeasurementTrend({site:'waist',displayUnit:'in'})).summary.change===1,
            'corrected historical observation retained');
        const measurementBackup=await controller.exportBackup(password);
        check(measurementBackup.status==='encrypted_backup_ready'&&measurementBackup.summary.bodyMeasurements===2,
            'measurement history included in encrypted backup');
        const measurementRestore=await controller.reviewRestore(measurementBackup.backup,password);
        check(measurementRestore.status==='workspace_restore_review'&&measurementRestore.proposal.after.bodyMeasurements===2,
            'measurement history included in authenticated restore preview');
        await saveMeasurement({id:'browser-measure-remove',at:laterAt+2000,type:'remove_body_measurement',
            previousEventId:'browser-measure-correction',value:{measurementId:'browser-circumference-2'}});
        check((await controller.bodyMeasurementTrend({site:'waist'})).rows.length===1,'measurement removal keeps other observations');
        check(same(measurementWorkspace.plans,finalShare.plans)&&same(measurementWorkspace.finishedWorkouts,finalShare.finishedWorkouts)&&
            same(measurementWorkspace.coachingReceipts,finalShare.coachingReceipts),'profile mutations do not alter programming or workout history');
        // Continue the same actual plan in a clock-aware workout. This is
        // the browser controller/IndexedDB boundary, not a memory-only test.
        w=await store.read();p=w.plans.find(x=>x.id==='browser-plan');
        today='2026-12-09';
        const secondNext=calendarToday(p,today).next;
        check(secondNext,'second session available');
        const secondSlot=p.weeks.find(x=>x.id===secondNext.weekId).sessions.find(s=>s.dayId===secondNext.dayId).exercises[0];
        const secondBinding=await controller.reviewGymBinding({slotId:secondSlot.slotId,exerciseId:secondSlot.exerciseId});
        check(secondBinding.status==='gym_binding_ready',JSON.stringify(secondBinding));
        const wall=Date.parse(today+'T15:00Z');
        const sample=(elapsedMs,wallMs=wall+elapsedMs,timebaseId='browser-clock-a')=>({elapsedMs,wallMs,timebaseId});
        const clockStart={expectedWorkspaceRevision:w.revision,expectedPlanRevision:p.revision,planId:p.id,
            workoutId:'browser-workout-clock',sessionId:secondNext.id,today,issuedAt:wall,
            equipment:[{...secondBinding.binding,calibrationLoad:40}],clockSample:sample(0)};
        // The first session mixed machines. Preserve the refusal on that
        // incomplete equipment exposure; do not bypass it with a new clock.
        const mixedPreview=await controller.reviewStart(clockStart);
        check(mixedPreview.reason==='LOAD_REVIEW_REQUIRED'&&mixedPreview.detail?.reviewed?.reason==='MIXED_EQUIPMENT_EXPOSURE_REQUIRES_REVIEW',
            'clocked start retains mixed-equipment progression guard');
        // Explicitly choose a previously unused machine identity and its
        // own calibration, never fabricate comparable previous sets.
        const freshBinding=await controller.reviewGymBinding({slotId:secondSlot.slotId,exerciseId:secondSlot.exerciseId,equipmentInstanceId:'cable-c'});
        check(freshBinding.status==='gym_binding_ready',JSON.stringify(freshBinding));
        clockStart.equipment=[{...freshBinding.binding,calibrationLoad:40}];
        const clockPreview=await controller.reviewStart(clockStart);
        check(clockPreview.status==='workout_start_review'&&clockPreview.clockAnchor&&clockPreview.mayAutoApply===false,JSON.stringify(clockPreview));
        check(same(w,await store.read()),'clocked start preview is read only');
        check((await controller.reviewStart({...clockStart,clockSample:sample(1)})).reason==='EXACT_ISSUANCE_CLOCK_SAMPLE_REQUIRED',
            'clocked preview rejects mismatched issuance sample');
        let uiSample=sample(0),uiIds=0;
        const ui=createTrainingScreenSession(controller,{today:()=>today,clock:()=>uiSample,
            newId:()=>uiIds++===0?'browser-workout-clock':'browser-screen-event-'+uiIds});
        const uiSelected=await ui.select(p.id);
        check(uiSelected.status==='training_screen_ready'&&uiSelected.view.canStart,'screen selected current plan');
        const selections=[{slotId:secondSlot.slotId,equipmentInstanceId:'cable-c'}];
        const bindings=await ui.reviewEquipment({selections});
        check(bindings.status==='screen_equipment_review'&&same(bindings.bindings[0].review.binding,freshBinding.binding),'screen uses exact registered inventory');
        const uiPreview=await ui.reviewStart({workspaceRevision:uiSelected.workspaceRevision,selections,
            calibrations:[{slotId:secondSlot.slotId,load:40}]});
        check(uiPreview.status==='workout_start_review'&&same(uiPreview.rows,clockPreview.rows),'screen review matches canonical issuance');
        // The direct preview above is deliberately never accepted. Mount
        // a fresh screen session and drive selection, review and consent
        // through the real interface using the same deterministic clock.
        const {createElement}=await import('react');
        const {createRoot}=await import('react-dom/client');
        const {RewriteTrainingScreen}=await import('./browser-training-view.mjs');
        let visualIds=0;
        const visual=createTrainingScreenSession(controller,{today:()=>today,clock:()=>uiSample,
            newId:()=>visualIds++===0?'browser-workout-clock':'browser-visual-event-'+visualIds});
        await visual.select(p.id);
        const host=document.createElement('div');document.body.append(host);
        const root=createRoot(host);
        const waitFor=async(predicate,message)=>{
            const until=globalThis.performance.now()+5000;
            while(globalThis.performance.now()<until){
                const result=predicate();if(result)return result;
                await new Promise(resolve=>setTimeout(resolve,20));
            }
            throw Error(message+' '+host.textContent);
        };
        const button=text=>[...host.querySelectorAll('button')].find(b=>b.textContent===text&&!b.disabled);
        const selectByOption=value=>[...host.querySelectorAll('select')].find(s=>!s.disabled&&
            [...s.options].some(o=>o.value===value));
        const rowElement=id=>[...host.querySelectorAll('[data-row-id]')].find(n=>n.getAttribute('data-row-id')===id);
        try{
            // Rebind while a prior mount read is still outstanding.
            // This reproduces the effect cleanup/replay race even in the
            // production React bundle (which does not double-run effects).
            let entered=false,releaseRead;
            const gate=new Promise(resolve=>{releaseRead=resolve;});
            const delayed={...visual,read:async()=>{entered=true;await gate;return visual.read();}};
            const beforeMount=await store.read();
            root.render(createElement(RewriteTrainingScreen,{session:delayed}));
            await waitFor(()=>entered,'first mounted read is pending');
            root.render(createElement(RewriteTrainingScreen,{session:visual}));
            // Let React commit the second render while the first read is
            // genuinely pending. Both screen generations are read only.
            await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
            releaseRead();
            const game=await waitFor(()=>host.querySelector('[data-game-plan]'),'game plan from actual saved week');
            const strip=host.querySelector('[data-home-week-strip]');
            check(strip&&strip.querySelectorAll('.wpb-home-strip-day').length===7&&strip.querySelectorAll('[data-today="true"]').length===1,'original calendar strip renders seven civil days and exactly one today');
            const savedWeek=beforeMount.plans.find(p=>p.id===clockPreview.issuance.planId).weeks.find(w=>w.id===clockPreview.issuance.weekId);
            const savedDay=savedWeek.sessions.find(s=>s.dayId===clockPreview.issuance.dayId);
            check(Number(game.querySelector('[data-game-plan-working-sets]').dataset.gamePlanWorkingSets)===savedDay.exercises.reduce((n,e)=>n+e.sets,0),'game plan exact prescribed sets');
            (await waitFor(()=>button('Review workout'),'remounted home workout review')).click();
            check(same(beforeMount,await store.read()),'remount cannot write or leave a stale busy lock');
            const machine=await waitFor(()=>selectByOption('cable-c'),'registered machine selection');
            machine.value='cable-c';machine.dispatchEvent(new Event('change',{bubbles:true}));
            const calibration=await waitFor(()=>{
                const selected=selectByOption('cable-c');
                const input=[...host.querySelectorAll('input')].find(i=>i.name===secondSlot.slotId&&!i.disabled);
                return selected?.value==='cable-c'&&input&&button('Review prescribed sets')&&input;
            },'reviewed equipment calibration');
            calibration.value='40';
            calibration.form.requestSubmit();
            const startButton=await waitFor(()=>button('Start reviewed workout'),'visual prescription preview');
            const explanations=[...host.querySelectorAll('[data-prescription-explanation]')];
            check(explanations.length===clockPreview.issuance.exercises.length&&explanations.every(e=>e.querySelector('[data-issuance-reason]')),'preview explanations use exact reviewed load decisions');
            check(same(beforeMount,await store.read()),'game plan and prescription explanation are read only');
            startButton.click();
            await waitFor(()=>host.querySelector('[data-row-id]'),'visual workout start');
            w=await store.read();
            check(same(w.workoutClockAnchor,clockPreview.clockAnchor)&&same(w.activeWorkout.rows,clockPreview.rows),
                'visual equipment review and consent issue the exact canonical targets');
            check(host.querySelectorAll('[data-row-id]').length===w.activeWorkout.rows.length,'visual workout shows exact issued row count');
            const rail=[...host.querySelectorAll('.wpb-ex-nav-step')];
            const slots=[...new Set(w.activeWorkout.rows.map(r=>r.identity.slotId))];
            const visibleSlotRows=()=>[...host.querySelectorAll('[data-workout-slot]:not([hidden])')];
            check(visibleSlotRows().length===w.activeWorkout.rows.filter(r=>r.identity.slotId===slots[0]).length&&
                visibleSlotRows().every(el=>el.dataset.workoutSlot===slots[0]),'normal workout shows exactly the selected exercise');
            check(visibleSlotRows()[0]?.querySelector('[data-workout-exercise-context]')?.dataset.workoutExerciseContext===w.activeWorkout.rows[0].identity.exerciseId,'selected context uses the actual issued movement');
            check(rail.length===slots.length&&rail.every((b,i)=>{
                const rows=w.activeWorkout.rows.filter(r=>r.identity.slotId===slots[i]&&r.kind==='working');
                return b.querySelector('.wpb-ex-nav-count')?.textContent===rows.filter(r=>r.status==='performed').length+'/'+rows.length;
            }),'original exercise navigation shows exact issued working set counts');
            const inputs=host.querySelector('.wpb-rewrite-set-inputs'),loggingForm=inputs?.closest('form');
            check(inputs&&loggingForm&&loggingForm.querySelectorAll('input[type=number]').length===3&&
                ['load','reps'].every(name=>{const el=loggingForm.elements.namedItem(name);return el&&!el.disabled&&el.getBoundingClientRect().width>0&&el.getBoundingClientRect().height>0;})&&
                loggingForm.elements.rir?.getBoundingClientRect().height===0&&
                ['load','reps'].every(name=>inputs.querySelector('[name="'+name+'"]'))&&loggingForm.querySelector('[data-effort-picker] [aria-label="RIR (optional)"]'),
                'compact logging retains both visible numeric fields and exact effort draft behind original Reps left label');
            const initialDraft=JSON.stringify(await store.read());
            const initialReps=Number(loggingForm.elements.reps.value),initialLoad=Number(loggingForm.elements.load.value);
            const steps=loggingForm.querySelector('[data-actual-steppers]');
            check(steps?.dataset.verifiedStepStock==='yes','known registered stock supplies actual entry choices');
            const stock=(await visual.read()).view.actualEntryStock.bySlotId[w.activeWorkout.rows[0].identity.slotId];
            const up=stock.loads.find(n=>n>initialLoad*100),down=[...stock.loads].reverse().find(n=>n<initialLoad*100);
            const move=(name,dir)=>loggingForm.querySelector('[aria-label="'+(dir>0?'Increase ':'Decrease ')+name+'"]').click();
            move('reps',1);check(Number(loggingForm.elements.reps.value)===Math.min(100,initialReps+1),'reps step uses current draft');
            loggingForm.elements.reps.value=String(initialReps);
            if(up!==undefined){move('load',1);check(Number(loggingForm.elements.load.value)===up/100,'next actual stock load');}
            loggingForm.elements.load.value=String(initialLoad);
            if(down!==undefined){move('load',-1);check(Number(loggingForm.elements.load.value)===down/100,'previous actual stock load');}
            loggingForm.elements.load.value=String(initialLoad);
            check(JSON.stringify(await store.read())===initialDraft,'steppers never commit or modify issued rows');
            check(up!==undefined||down!==undefined,'registered fixture provides at least one exact stock increment');
            stockStepperEvidence={unit:stock.unit,initialLoad,next:up===undefined?null:up/100,previous:down===undefined?null:down/100,sourceUnchanged:true};console.log('M3E_EXACT_STOCK_STEPPERS',JSON.stringify(stockStepperEvidence));
            const repsDraft=loggingForm.elements.reps.value;
            const effortChoice=loggingForm.querySelector('[data-effort-picker] button[aria-label="2 reps left"]');
            check(effortChoice,'original effort choice is available');
            effortChoice.click();
            await waitFor(()=>loggingForm.elements.rir.value==='2','effort choice updates exact draft');
            check(loggingForm.elements.reps.value===repsDraft&&JSON.stringify(await store.read())===initialDraft,
                'effort draft changes neither reps nor durable state until logging');
            const progress=host.querySelector('.wpb-rewrite-workout-progress progress');
            check(progress&&progress.max===Math.max(1,w.activeWorkout.rows.filter(r=>r.kind==='working').length)&&progress.value===w.activeWorkout.rows.filter(r=>r.kind==='working'&&r.status!=='pending').length,'workout progress uses exact resolved working rows');
            check(host.querySelectorAll('[data-prescription-explanation]').length===w.activeWorkout.issuance.exercises.length,'issued workout explanations visible');
            const clockRow=w.activeWorkout.rows[0];
            const dock=host.querySelector('[data-workout-navigation]');
            check(dock&&!host.querySelector('.wpb-tabbar')&&dock.querySelector('[aria-label="Previous exercise"]').disabled,'active workout owns a single action dock with bounded previous navigation');
            check(!host.querySelector('.wpb-rewrite-rest-card')&&host.querySelector('[data-workout-rest-preferences]'),'idle rest timer does not consume first-set space; rest preferences remain available');
            await waitFor(()=>host.querySelector('[data-workout-session-age="0"]'),'exact issued session clock');
            uiSample=sample(65000);
            await waitFor(()=>host.querySelector('[data-workout-session-age="65"]')?.textContent.includes('0:01:05'),'canonical elapsed time in workout header');
            uiSample=sample(0);
            await waitFor(()=>host.querySelector('[data-workout-session-age="0"]'),'reset disposable sample before continuing the established journey');
            check(same(w,await store.read()),'session age display never writes training state');
            // Focused replay/clock tests on the actual issued fixture without
            // modifying the durable journey's time samples or training rows.
            const {reduceWorkout,restoreWorkout}=await import('./session-runtime.mjs');
            const {captureWorkoutClock,projectWorkoutClock,projectWorkoutDuration,reviewWorkoutClockRecovery}=await import('./workout-clock.mjs');
            let durationState=structuredClone(w.activeWorkout);
            const origin=durationState.issuedAt;
            const durationEvent=(type,offset,extra={})=>({id:'duration-test-'+durationState.revision,workoutId:durationState.workoutId,
                expectedRevision:durationState.revision,type,at:origin+offset,...extra});
            const durationApply=(type,offset,extra={})=>{
                const e=durationEvent(type,offset,extra),r=reduceWorkout(durationState,e);
                check(r.status==='session_ready','duration event '+type+': '+r.reason);
                durationState=r.state;return e;
            };
            const pauseEvent=durationApply('pause_workout_duration',10000);
            check(projectWorkoutDuration(durationState,origin+45000).durationMs===10000,'paused duration excludes break');
            check(reduceWorkout(durationState,pauseEvent).reason==='ALREADY_APPLIED','duration retry idempotent');
            check(reduceWorkout(durationState,durationEvent('pause_workout_duration',45000)).reason==='WORKOUT_DURATION_STATE_CHANGED','duplicate pause refused');
            durationApply('resume_workout_duration',45000);
            check(projectWorkoutDuration(durationState,origin+50000).durationMs===15000,'resume continues measured duration');
            durationApply('reset_workout_duration',50000);
            check(projectWorkoutDuration(durationState,origin+55000).durationMs===5000,'reset creates running measurement epoch');
            durationApply('pause_workout_duration',55000);
            durationApply('reset_workout_duration',60000);
            check(projectWorkoutDuration(durationState,origin+70000).durationPaused&&projectWorkoutDuration(durationState,origin+70000).durationMs===0,'reset while paused stays paused');
            durationApply('resume_workout_duration',70000);
            const anchor=captureWorkoutClock(durationState,sample(70000)).anchor;
            const projected=projectWorkoutClock(durationState,anchor,sample(75000,wall-3600000));
            check(projected.durationMs===5000&&projected.wallDiscontinuity,'duration uses monotonic time across wall rollback');
            const newSample=sample(0,wall+600000,'duration-clock-b');
            check(projectWorkoutClock(durationState,anchor,newSample).status==='workout_clock_unresolved','duration refuses unknown continuity');
            const recovery=reviewWorkoutClockRecovery(durationState,anchor,newSample,'restart_remaining');
            check(recovery.status==='workout_clock_recovery_review','duration recovery requires review');
            durationApply('recover_clock',recovery.at-origin,{recovery,approved:true});
            const restoredDuration=restoreWorkout(durationState);
            check(restoredDuration.status==='session_ready'&&same(restoredDuration.state,durationState),'duration cold replay exact');
            const afterRecovery=projectWorkoutClock(restoredDuration.state,captureWorkoutClock(restoredDuration.state,newSample).anchor,
                {...newSample,wallMs:newSample.wallMs+4000,elapsedMs:4000});
            check(afterRecovery.durationMs===4000&&afterRecovery.durationIncomplete,'unknown recovery gap excluded, measurement resumes');
            check(same(durationState.rows,w.activeWorkout.rows)&&same(durationState.timer,w.activeWorkout.timer),'duration events leave rows and rest unchanged');
            // Actual screen command/CAS round trip at the current fixture time.
            // Keep the established later sample sequence unchanged.
            const durationButton=()=>host.querySelector('[data-workout-duration-state]');
            const durationTap=async state=>{
                const control=await waitFor(()=>{const el=durationButton();return el&&!el.disabled?el:null;},'duration control');
                control.click();
                await waitFor(()=>durationButton()?.dataset.workoutDurationState===state&&!durationButton().disabled,'duration '+state);
            };
            const durationBefore=await store.read();
            const preservedDraft=loggingForm.elements.reps.value;
            await durationTap('paused');
            check((await store.read()).activeWorkout.events.at(-1).type==='pause_workout_duration','actual pause persisted');
            const menu=host.querySelector('[data-workout-header-control="options"]')?.closest('details');
            check(menu,'workout options available');
            if(!menu.open)menu.querySelector('summary').click();
            const durationOptions=await waitFor(()=>menu.querySelector('[data-workout-duration-options]'),'duration options');
            if(!durationOptions.open)durationOptions.querySelector('summary').click();
            const reset=await waitFor(()=>{const el=durationOptions.querySelector('[data-workout-duration-reset]');return el&&!el.disabled?el:null;},'explicit reset action available');
            const revisionBeforeReset=(await store.read()).revision;
            reset.click();
            let afterReset;
            const resetDeadline=globalThis.performance.now()+5000;
            while(globalThis.performance.now()<resetDeadline){
                afterReset=await store.read();
                if(afterReset.revision===revisionBeforeReset+1&&afterReset.activeWorkout.events.at(-1).type==='reset_workout_duration')break;
                await new Promise(resolve=>setTimeout(resolve,20));
            }
            check(afterReset?.revision===revisionBeforeReset+1&&afterReset.activeWorkout.events.at(-1).type==='reset_workout_duration','actual reset persisted: '+host.textContent);
            await waitFor(()=>durationButton()?.dataset.workoutDurationState==='paused'&&!durationButton().disabled&&host.querySelector('main')?.getAttribute('aria-busy')==='false','reset clock projection settled');
            if(menu.open)menu.querySelector('summary').click();
            await durationTap('running');
            w=await store.read();
            check(w.activeWorkout.events.at(-1).type==='resume_workout_duration'&&same(w.activeWorkout.rows,durationBefore.activeWorkout.rows)&&
                same(w.activeWorkout.timer,durationBefore.activeWorkout.timer)&&same(w.coachingReceipts,durationBefore.coachingReceipts)&&
                loggingForm.isConnected&&loggingForm.elements.reps.value===preservedDraft,'duration controls preserve rows, rest, receipts and mounted draft');
            durationEvidence={pause:true,resume:true,reset:true,recovery:true,rowsUnchanged:true,draftRetained:true};console.log('M3E_DURABLE_WORKOUT_DURATION',JSON.stringify(durationEvidence));
            check(!button('Show last performance'),'no duplicate global reference toggle');
            (await waitFor(()=>host.querySelector('.wpb-m3-set-reference-toggle[aria-label="Show previous workout values"]'),'set-table last performance control')).click();
            await waitFor(()=>host.querySelector('[data-last-performance]'),'last-performance display');
            check([...host.querySelectorAll('[data-last-performance]')].every(e=>e.textContent.includes('No verified matching previous set')),
                'fresh machine does not inherit actuals from previous machines');
            check(same(w,await store.read()),'last performance view is read only');
            (await waitFor(()=>host.querySelector('.wpb-m3-set-reference-toggle[aria-label="Show prescribed targets"]'),'set-table target display control')).click();
            check(host.querySelector('[data-workout-lineup-trigger]')?.textContent==='Exercise 1 of '+new Set(w.activeWorkout.rows.map(r=>r.identity.slotId)).size,'original exercise count link reflects issued slots');
            const exerciseRail=host.querySelector('[aria-label="Workout exercises"]');
            const railButtons=[...exerciseRail.querySelectorAll('button')];
            const slotOrder=[...new Set(w.activeWorkout.rows.map(r=>r.identity.slotId))];
            const focusedIndex=slotOrder.indexOf(clockRow.identity.slotId);
            const manuallySelected=railButtons.findIndex((b,i)=>i!==focusedIndex);
            if(manuallySelected>=0){
                check(manuallySelected===focusedIndex+1,'fixture next exercise is adjacent');
                const next=await waitFor(()=>host.querySelector('[data-workout-next-exercise]:not(:disabled)'),'workout dock next exercise');
                check(next.textContent.includes(railButtons[manuallySelected].querySelector('.wpb-ex-nav-name')?.textContent?.trim()??'Next exercise'),'dock exposes the upcoming exercise');
                next.click();
                await waitFor(()=>railButtons[manuallySelected].getAttribute('aria-current')==='step'&&
                    visibleSlotRows().length>0&&visibleSlotRows().every(el=>el.dataset.workoutSlot===slotOrder[manuallySelected]),'manual exercise selection');
                railButtons[focusedIndex].click();
                await waitFor(()=>visibleSlotRows().every(el=>el.dataset.workoutSlot===clockRow.identity.slotId)&&loggingForm.elements.rir.value==='2','return restores unsaved effort draft');
                check(loggingForm.isConnected,'ordinary exercise selection retains the exact mounted form');
                railButtons[manuallySelected].click();
                await waitFor(()=>railButtons[manuallySelected].getAttribute('aria-current')==='step','browse second exercise again');
            }
            (await waitFor(()=>button('Focus mode'),'focus control')).click();
            await waitFor(()=>button('Exit focus mode')&&host.querySelector('[data-workout-focus="focused"]'),'focused workout');
            check([...exerciseRail.querySelectorAll('button')].findIndex(b=>b.getAttribute('aria-current')==='step')===focusedIndex,
                'focus highlights executable slot even after manually browsing another exercise');
            check(visibleSlotRows().every(e=>e.dataset.workoutSlot===clockRow.identity.slotId),
                'focus displays only current slot without changing issuance');
            check(host.querySelector('[data-workout-dock-log]')?.textContent==='Log set','focus dock exposes the existing native set submit path');
            (await waitFor(()=>button('Exit focus mode'),'exit focus')).click();
            await waitFor(()=>host.querySelectorAll('[data-row-id]').length===w.activeWorkout.rows.length,'normal canvas drafts restored');
            if(manuallySelected>=0)check([...exerciseRail.querySelectorAll('button')].findIndex(b=>b.getAttribute('aria-current')==='step')===manuallySelected,
                'leaving focus restores the previous browsed exercise');
            check(same(w,await store.read()),'focus mode is presentation only');
            const tools=[...host.querySelectorAll('.wpb-workout-tools')];
            check(tools.length===slots.length,'original tool rail appears once per issued slot');
            check(tools.every(t=>t.querySelector('[data-workout-tool="ss"]').disabled&&
                !t.querySelector('[data-workout-tool="pin"]').disabled&&!t.querySelector('[data-workout-tool="session-note"]').disabled),
                'unsupported live edits remain disabled and original notes stay available');
            exerciseRail.querySelectorAll('button')[focusedIndex].click();
            await waitFor(()=>visibleSlotRows().length>0&&visibleSlotRows().every(el=>el.dataset.workoutSlot===clockRow.identity.slotId),'return to first exercise tools');
            const firstTools=visibleSlotRows()[0].querySelector('.wpb-workout-tools');
            firstTools.querySelector('[data-workout-tool="pin"]').click();
            await waitFor(()=>host.querySelector('[data-workout-notes]')&&host.querySelector('[data-note-scope]')?.value===w.activeWorkout.rows[0].identity.exerciseId,'original exercise note opens exact scope');
            (await waitFor(()=>button('Back to workout'),'return from original exercise notes')).click();
            await waitFor(()=>host.querySelector('[data-row-id]'),'return to issued rows');
            (await waitFor(()=>host.querySelector('.wpb-workout-tools [data-workout-tool="session-note"]:not(:disabled)'),'original session note')).click();
            await waitFor(()=>host.querySelector('[data-workout-notes]')&&host.querySelector('[data-note-scope]')?.value==='','original session note opens whole workout');
            (await waitFor(()=>button('Back to workout'),'return from original session note')).click();
            await waitFor(()=>host.querySelector('[data-row-id]'),'return to issued logger');
            check(same(w,await store.read()),'opening original note tools does not change workspace, issuance or active rows');
            originalWorkoutToolsEvidence={slots:slots.length,exerciseNotes:true,sessionNotes:true,unavailableLiveEditsProtected:true,workspaceUnchanged:true};
            const warmButton=await waitFor(()=>visibleSlotRows()[0]?.querySelector('[data-workout-tool="warm"]:not(:disabled)'),'available ordinary warm-up editor');
            warmButton.click();const warmForm=await waitFor(()=>host.querySelector('[data-manual-warmup-form]'),'manual warm-up form');
            check(same(w,await store.read()),'warm-up review does not write');
            const warmupCommand={workspaceRevision:w.revision,workoutRevision:w.activeWorkout.revision,type:'edit_manual_warmup',
                warmupChange:{slotId:clockRow.identity.slotId,action:'add',target:{load:0.01,reps:5,rir:null,unit:'lb',restSeconds:60}}};
            const refusedWarm=await visual.event(warmupCommand);
            check(refusedWarm.reason==='MANUAL_WARMUP_REQUIRES_VERIFIED_STOCK'&&same(w,await store.read()),'unverified warm-up weight refused: '+JSON.stringify(refusedWarm));
            warmForm.requestSubmit();
            await waitFor(()=>host.querySelector('[data-remove-added-warmup]')&&host.querySelector('main')?.getAttribute('aria-busy')==='false','added manual warm-up');
            const addedWarm=await store.read(),addedRow=addedWarm.activeWorkout.rows.find(r=>r.manualWarmup);
            check(addedRow?.status==='pending'&&same(addedWarm.activeWorkout.rows.filter(r=>!r.manualWarmup),w.activeWorkout.rows)&&
                same(addedWarm.activeWorkout.issuance,w.activeWorkout.issuance)&&same(addedWarm.plans,w.plans)&&same(addedWarm.coachingReceipts,w.coachingReceipts)&&same(addedWarm.activeWorkout.timer,w.activeWorkout.timer),'added warm-up preserves original working dose and history');
            (await waitFor(()=>host.querySelector('[data-remove-added-warmup]:not(:disabled)'),'remove unperformed warm-up')).click();
            await waitFor(()=>!host.querySelector('[data-remove-added-warmup]')&&host.querySelector('main')?.getAttribute('aria-busy')==='false','removed added warm-up');
            const removedWarm=await store.read();
            check(removedWarm.revision===w.revision+2&&same(removedWarm.activeWorkout.rows,w.activeWorkout.rows)&&same(removedWarm.activeWorkout.issuance,w.activeWorkout.issuance)&&same(removedWarm.plans,w.plans)&&same(removedWarm.coachingReceipts,w.coachingReceipts),'remove restores exact issued rows');
            const closeWarm=button('Close warm-up editor');if(closeWarm)closeWarm.click();
            manualWarmupEvidence={added:true,removed:true,stockRefused:true,workingRowsUnchanged:true,historyUnchanged:true};
            w=removedWarm;
            uiSample=sample(1000);
            check((await visual.select('other-plan')).reason==='ACTIVE_WORKOUT_OWNS_SELECTION','screen cannot switch active workout');
            check((await visual.event({workspaceRevision:w.revision-1,workoutRevision:w.activeWorkout.revision,type:'complete',
                rowId:clockRow.id,actual:{load:clockRow.issuedTarget.load,unit:'lb',reps:12,rir:2}})).reason==='WORKOUT_VIEW_STALE','stale screen command refused');
            await (await import('/rewrite-engine/browser-ui-navigation-pilot.mjs')).navigateTrainingPage(document,'Plan');
            await waitFor(()=>host.querySelector('.wpb-original-plan-embedded [data-plan-session]'),'original Plan view from same persisted workspace');
            await (await import('/rewrite-engine/browser-ui-navigation-pilot.mjs')).navigateTrainingPage(document,'Program');
            const cycleList=await waitFor(()=>host.querySelector('[data-program-cycle-list]'),'compact cycle list');
            const cycleRows=[...cycleList.querySelectorAll('[data-program-block]')];
            check(cycleRows.length>0&&cycleRows.every(row=>row.querySelector('progress')?.max>0&&row.querySelector('progress').value<=row.querySelector('progress').max),'cycle list exposes completed-week progress and real destinations');
            check(cycleRows.filter(row=>row.dataset.currentBlock==='true').length===1,'active workout identifies exactly one current block');
            const comparisonScope=await waitFor(()=>host.querySelector('[data-block-comparison-scope]'),'block comparison scope');
            const options=[...comparisonScope.querySelectorAll('[data-compare-block-id]')];
            check(options.length===cycleRows.length&&options.every(x=>x.checked),'default scope uses current active blocks');
            comparisonScope.querySelector('summary').click();
            for(const box of options)box.click();
            await waitFor(()=>!button('Compare training blocks'),'empty comparison scope is disabled');
            (await waitFor(()=>button('Reset block selection'),'reset comparison scope')).click();
            await waitFor(()=>options.every(x=>x.checked),'scope reset restores active blocks');
            (await waitFor(()=>button('Compare training blocks'),'block comparison action')).click();
            const comparison=await waitFor(()=>host.querySelector('[data-block-comparison]'),'rendered block comparison');
            check(comparison.textContent.includes('Planned: 3 working sets/week')&&
                comparison.textContent.includes('direct sets/week'),'program comparison reflects canonical dose');
            check(same(w,await store.read()),'program comparison is read only during active workout');
            check(comparisonScope.querySelector('[data-compared-scope]')?.textContent.includes('Reviewed '+options.length+' selected'),'comparison reports exact reviewed scope');
            {
                const panel=await waitFor(()=>comparison.querySelector('[data-all-muscle-comparison]'),'all-muscle comparison');
                panel.open=true;
                const authoritative=await visual.comparePlan({workspaceRevision:w.revision,blockIds:options.map(o=>o.dataset.compareBlockId)});
                check(authoritative.status==='plan_comparison_ready','authoritative selected block comparison');
                const choice=panel.querySelector('[data-all-muscle-block]');
                check(same([...choice.options].map(o=>o.value),authoritative.blocks.map(b=>b.blockId)),'all-muscle selector exact reviewed blocks');
                const attr=(el,key)=>el.hasAttribute(key)?Number(el.getAttribute(key)):null;
                const keys=[...new Set(authoritative.blocks.flatMap(b=>Object.keys(b.plannedAverageMilliSets).filter(k=>k.startsWith('direct.')).map(k=>k.slice(7))))];
                for(const block of authoritative.blocks){
                    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(choice,block.blockId);
                    choice.dispatchEvent(new Event('change',{bubbles:true}));
                    const table=await waitFor(()=>panel.querySelector('[data-all-muscle-volume="'+block.blockId+'"]'),'selected reviewed block all muscles');
                    const rows=[...table.querySelectorAll('tbody tr')];
                    check(same(rows.map(r=>r.dataset.volumeRow),keys),'all canonical direct muscle keys retained');
                    for(const r of rows){
                        const id=r.dataset.volumeRow,direct='direct.'+id,credited=(['lats','upper_back'].includes(id)?'region.':'fractional.')+id;
                        const cells=['data-dose-direct','data-dose-credited','data-dose-observed','data-dose-observed-credited'].map(k=>attr(r.querySelectorAll('td')[['data-dose-direct','data-dose-credited','data-dose-observed','data-dose-observed-credited'].indexOf(k)],k));
                        check(same(cells,[block.plannedAverageMilliSets[direct]??null,block.plannedAverageMilliSets[credited]??null,block.observedAverageMilliSets?.[direct]??null,block.observedAverageMilliSets?.[credited]??null]),'all-muscle exact planned and observed milli-sets');
                    }
                    check(Number(panel.querySelector('[data-all-muscle-coverage]').dataset.allMuscleCoverage)===block.completedObservedWeeks,'exact observed week coverage');
                }
                check(same(w,await store.read()),'all-muscle comparison is read only');
            }
            options[0].click();
            await waitFor(()=>!host.querySelector('[data-block-comparison]'),'scope change clears stale comparison');
            check(same(w,await store.read()),'comparison scope changes are presentation only');
            scopeComparisonEvidence={options:options.length,reset:true,emptyDisabled:true,staleCleared:true,allMuscles:{actual:true,exactReviewedBlocks:true,exactPlannedAndObserved:true,coverage:true,readOnly:true},sourceUnchanged:true};console.log('M3E_SCOPED_BLOCK_COMPARISON',JSON.stringify(scopeComparisonEvidence));
            await (await import('/rewrite-engine/browser-ui-navigation-pilot.mjs')).navigateTrainingPage(document,'Exercises');
            (await waitFor(()=>host.querySelector('.wpb-library-tool[data-tool="plates"]'),'original calculator opener')).click();
            const target=await waitFor(()=>host.querySelector('#calculator-target:not(:disabled)'),'confirmed saved bar inventory');
            const type=(el,value)=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,value);el.dispatchEvent(new Event('input',{bubbles:true}));};
            type(target,'92..5');await waitFor(()=>host.querySelector('.wpb-calculator-error'),'invalid load rejected');
            type(target,'100');await waitFor(()=>host.querySelector('[data-load-result="closest"]'),'confirmed lower load');
            const plates=Array.from(host.querySelectorAll('.wpb-visual-plate')).map(el=>Number(el.dataset.plate));
            check(same(plates,[25,5])&&host.querySelector('[data-load-result]').textContent.includes('95 lb')&&host.querySelector('[data-load-result]').textContent.includes('105 lb'),'exact saved 35 lb bar and limited plates, not default legacy stock');
            (await waitFor(()=>host.querySelector('[aria-label="Close Calculators"]'),'close calculator')).click();
            await waitFor(()=>!host.querySelector('.wpb-loading-calculator'),'calculator closes');
            check(same(w,await store.read()),'calculator read-only during active workout');
            calculatorEvidence={gym:'g',stock:'saved-bar',target:100,lower:95,upper:105,plates,workspaceUnchanged:true};
            // Mount the real inline presentation against the same reviewed
            // saved bar, not a guessed 45 lb bar or a second loading solver.
            const {InlineWorkoutPlateStrip}=await import('./browser-training-view.mjs');
            const barHost=document.createElement('div');document.body.append(barHost);
            const barRoot=createRoot(barHost);
            const inventory=gym.stocks.find(s=>s.id==='saved-bar').inventory;
            let opened=0;
            try{
                const render=load=>barRoot.render(createElement(InlineWorkoutPlateStrip,{inventory,unit:'lb',draftLoad:load,busy:false,rowId:'reviewed-bar-fixture',onOpen:()=>opened++}));
                const barWait=async status=>waitFor(()=>barHost.querySelector('[data-inline-plate-status="'+status+'"]'),'inline plate '+status);
                render('100');
                let strip=await barWait('closest');
                check(strip.dataset.inlinePlateLoad==='95'&&strip.textContent.includes('105 lb')&&
                    same([...strip.querySelectorAll('[data-inline-plate]')].map(el=>[Number(el.dataset.inlinePlate),Number(el.dataset.plateCount)]),[[25,1],[5,1]]),'inline reviewed physical plate breakdown');
                strip.click();check(opened===1,'inline strip is a calculator action');
                render('105');strip=await barWait('exact');check(strip.dataset.inlinePlateLoad==='105','changed draft recomputes exact plate load');
                render('30');await barWait('below_bar');
                render('');await barWait('empty');
                check(same(w,await store.read()),'inline strip never changes training');
                inlinePlateEvidence={physicalBar:35,lower:95,upper:105,exact:105,belowBar:true,empty:true,action:true,readOnly:true,componentMount:true};
            }finally{barRoot.unmount();barHost.remove();}
            await (await import('/rewrite-engine/browser-ui-navigation-pilot.mjs')).navigateTrainingPage(document,'Home');
            await waitFor(()=>host.querySelector('[data-next-session]'),'visual home from same persisted workspace');
            (await waitFor(()=>button('Resume workout'),'resume action')).click();
            await waitFor(()=>rowElement(clockRow.id)?.querySelector('form'),'resumed set form');
            (await waitFor(()=>button('Focus mode'),'focus before dock log')).click();
            const form=await waitFor(()=>host.querySelector('[data-workout-dock-log]')&&rowElement(clockRow.id)?.querySelector('form'),'focused exact set form');
            const dockLog=host.querySelector('[data-workout-dock-log]');
            form.elements.reps.value='';
            check(!form.checkValidity(),'invalid native set draft');
            dockLog.click();
            await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
            check(same(w,await store.read()),'focus dock respects native form validation and never logs an invalid draft');
            form.elements.reps.value='12';form.elements.rir.value='2';
            dockLog.click();
            await waitFor(()=>rowElement(clockRow.id)?.getAttribute('data-row-status')==='performed','visual set completion');
            const saved=await store.read();
            if(clockRow.kind==='working'&&saved.activeWorkout.rows.some(r=>r.kind==='working'&&r.position===clockRow.position+1)){
                const previousRir=await waitFor(()=>host.querySelector('[data-previous-set-rir]'),'previous RIR visible');
                check(previousRir.textContent==='Previous set RIR: 2','previous set uses actual recorded RIR');
            }
            check(saved.activeWorkout.rows.find(r=>r.id===clockRow.id)?.actual?.reps===12,
                'visual set actual persisted through controller');
            const initialClock=await controller.reviewClock(sample(1000));
            const timerText=()=>host.querySelector('[data-rest-timer]')?.textContent;
            await waitFor(()=>timerText()===initialClock.remainingSeconds+' seconds remaining','rendered exact rest countdown');
            uiSample=sample(2000);
            await waitFor(()=>timerText()===(initialClock.remainingSeconds-1)+' seconds remaining','rendered countdown advances without a workout write');
            check(same(saved,await store.read()),'countdown presentation is read only');
            const restCard=host.querySelector('[data-rest-card]');
            check(restCard&&restCard.parentElement===host.querySelector('[data-workout-navigation]')&&restCard.querySelector('.wpb-rest-ring svg'),'original rest card is docked above workout navigation with retained countdown ring');
            check(!host.querySelector('.wpb-m3-workout-logger [data-rest-card]'),'rest card does not scroll with exercise rows');
            const originalRestActions=host.querySelector('.wpb-rest-actions');
            check(originalRestActions&&['Reduce rest by 15 seconds','Add 15 seconds to rest','Restart rest','Pause rest','Skip rest'].every(name=>{
                const control=originalRestActions.querySelector('button[aria-label="'+name+'"]');
                // This independent controller fixture mounts on an intentionally unstyled document.
                // The actual installed app's M3E_ACTIVE_REST_GEOMETRY gate owns pointer geometry.
                return control&&!control.disabled;
            }),'original rest actions expose the guarded adjustment and dismissal commands');
            const restInput=await waitFor(()=>[...host.querySelectorAll('input')].find(i=>i.name==='remainingSeconds'&&!i.disabled),'rendered manual rest adjustment');
            restInput.value='75';restInput.form.requestSubmit();
            await waitFor(()=>timerText()==='75 seconds remaining','rendered adjusted countdown');
            const adjusted=await store.read();
            check(adjusted.activeWorkout.timer.deadline===adjusted.activeWorkout.lastEventAt+75000&&
                same(adjusted.activeWorkout.rows,saved.activeWorkout.rows),'rest adjustment changes only exact countdown authority');
            const restAction=async name=>{
                const b=await waitFor(()=>{const el=host.querySelector('.wpb-rest-actions button[aria-label="'+name+'"]');return el&&!el.disabled?el:null;},name);
                b.click();
            };
            await restAction('Pause rest');
            await waitFor(()=>timerText()==='75 seconds remaining · Paused','paused countdown');
            const paused=await store.read();
            uiSample=sample(3000);
            await waitFor(()=>timerText()==='75 seconds remaining · Paused','paused countdown remains frozen');
            check(same(paused,await store.read()),'pause display never writes ticks');
            await restAction('Restart rest');
            const maximum=Math.max(initialClock.remainingSeconds,75);
            await waitFor(()=>timerText()===maximum+' seconds remaining · Paused','restart retains original maximum while paused');
            await restAction('Resume rest');
            await waitFor(()=>timerText()===maximum+' seconds remaining','resume original countdown');
            const resumed=await store.read();
            check(same(resumed.activeWorkout.rows,saved.activeWorkout.rows)&&resumed.activeWorkout.timer.control.pausedRemainingMs===null,
                'original rest controls persist only timer state');
            durableRestEvidence={paused:true,restarted:true,resumed:true,maximum,rowsUnchanged:true};
            console.log('ORIGINAL_DURABLE_REST_ACCEPTANCE',JSON.stringify(durableRestEvidence));
            const pending=resumed.activeWorkout.rows.find(r=>r.status==='pending'&&r.kind==='working');
            check(pending,'pending ordinary target fixture');
            const editor=await waitFor(()=>rowElement(pending.id)?.querySelector('[data-pending-target-editor] button:not(:disabled)'),'pending target editor');
            editor.click();
            const targetForm=await waitFor(()=>rowElement(pending.id)?.querySelector('[data-pending-target-form]'),'manual target form');
            targetForm.elements.targetReps.value=String(pending.target.reps===100?99:pending.target.reps+1);
            check(same(resumed,await store.read()),'editing a target draft does not write');
            const pendingStock=(await visual.read()).view.actualEntryStock.bySlotId[pending.identity.slotId];
            const stockSet=new Set(pendingStock.loads);let unavailable=0;while(unavailable<=500000&&stockSet.has(unavailable))unavailable++;
            if(unavailable>500000)throw Error('fixture has no absent valid stock load');
            check(Number.isInteger(unavailable),'fixture contains a valid numeric load missing from exact stock');
            const q={workspaceRevision:resumed.revision,workoutRevision:resumed.activeWorkout.revision,type:'edit_pending',rowId:pending.id};
            const candidate={load:unavailable/100,reps:8,rir:2,unit:pending.target.unit,restSeconds:90};
            const invalid=await visual.event({...q,target:{...candidate,load:9999.99}});
            check(invalid.reason==='INVALID_PENDING_EDIT'&&same(resumed,await store.read()),'out-of-domain load refused: '+JSON.stringify(invalid));
            const bad=await visual.event({...q,target:candidate});
            check(bad.reason==='PENDING_TARGET_REQUIRES_EXACT_STOCK'&&same(resumed,await store.read()),'valid unavailable weight refused: '+JSON.stringify(bad));
            const stale=await visual.event({...q,workspaceRevision:resumed.revision-1,target:candidate});
            check(stale.reason==='WORKOUT_VIEW_STALE'&&same(resumed,await store.read()),'stale pending target cannot write');
            const mixed=await visual.event({...q,target:candidate,actual:candidate});
            check(mixed.reason==='UNEXPECTED_PENDING_ACTUAL'&&same(resumed,await store.read()),'target edit cannot mix in actuals');
            targetForm.elements.targetLoad.value=String(unavailable/100);
            targetForm.requestSubmit();
            await waitFor(()=>targetForm.querySelector('[role="alert"]')?.textContent.includes('exact equipment'),'unavailable draft visibly refused');
            check(targetForm.isConnected&&same(resumed,await store.read()),'invalid draft retained without writes');
            (await waitFor(()=>[...targetForm.querySelectorAll('button')].find(b=>b.textContent==='Cancel target edit'&&!b.disabled),'cancel pending target draft')).click();
            await waitFor(()=>!rowElement(pending.id)?.querySelector('[data-pending-target-form]'),'target draft cancelled');
            check(same(resumed,await store.read()),'cancel leaves workspace unchanged');
            (await waitFor(()=>rowElement(pending.id)?.querySelector('[data-pending-target-editor] button:not(:disabled)'),'reopen pending target editor')).click();
            const validForm=await waitFor(()=>rowElement(pending.id)?.querySelector('[data-pending-target-form]'),'reopened target form');
            validForm.elements.targetReps.value=String(pending.target.reps===100?99:pending.target.reps+1);
            const expectedReps=pending.target.reps===100?99:pending.target.reps+1;
            validForm.requestSubmit();
            // The editor's explanatory paragraph contains "Manual targets".
            // Never mistake that transient draft for a committed row.
            await waitFor(()=>{const el=rowElement(pending.id);return el?.dataset.targetOwner==='manual'&&Number(el.dataset.targetReps)===expectedReps&&
                !el.querySelector('[data-pending-target-form]')&&host.querySelector('main')?.getAttribute('aria-busy')==='false';},'committed manual pending target');
            const edited=await store.read(),newRow=edited.activeWorkout.rows.find(r=>r.id===pending.id);
            const protection={revision:edited.revision===resumed.revision+1,event:edited.activeWorkout.events.at(-1)?.type==='edit_pending',
                target:newRow.target.owner==='manual'&&newRow.target.reps===expectedReps,issuedTarget:same(newRow.issuedTarget,pending.issuedTarget),
                issuance:same(edited.activeWorkout.issuance,resumed.activeWorkout.issuance),
                otherRows:same(edited.activeWorkout.rows.filter(r=>r.id!==pending.id),resumed.activeWorkout.rows.filter(r=>r.id!==pending.id)),
                timer:same(edited.activeWorkout.timer,resumed.activeWorkout.timer),plans:same(edited.plans,resumed.plans),
                receipts:same(edited.coachingReceipts,resumed.coachingReceipts),
                finished:same(edited.finishedWorkouts,resumed.finishedWorkouts),
                extensions:same(edited.extensionReceipts,resumed.extensionReceipts),warmups:same(edited.warmupReceipts,resumed.warmupReceipts)};
            check(Object.values(protection).every(Boolean),'pending edit protection: '+JSON.stringify(protection));
            console.log('M3E_PENDING_TARGET_PROTECTION',JSON.stringify(protection));
            pendingEditEvidence={rowId:pending.id,originalPreserved:true,otherRowsUnchanged:true,timerUnchanged:true,stockRefused:true,invalidRefused:true,staleRefused:true,cancelled:true,sourceUnchanged:true};
        }finally{root.unmount();host.remove();}

        w=await store.read();
        const clockSnapshot=structuredClone(w),initialAlert=await controller.reviewRestAlert(sample(3000));
        check(initialAlert.schedule&&w.activeWorkout.timer,'rest scheduled from exact completion');
        store.close();store=await open();controller=createBrowserTrainingController(store);
        check(same(await store.read(),clockSnapshot),'clock anchor and timer survive cold reopen');
        check(pendingEditEvidence&&clockSnapshot.activeWorkout.rows.find(r=>r.id===pendingEditEvidence.rowId)?.target.owner==='manual','cold reopen retains the committed pending manual target');
        pendingEditEvidence.coldRecovery=true;
        check(manualWarmupEvidence&&clockSnapshot.activeWorkout.events.filter(e=>e.type==='edit_manual_warmup').length===2,'warm-up edit events survive exact cold recovery');manualWarmupEvidence.coldRecovery=true;
        const rolled=await controller.reviewClock(sample(31000,wall-3600000));
        check(rolled.status==='workout_clock_ready'&&rolled.wallDiscontinuity&&rolled.remainingSeconds>0,
            'wall rollback cannot extend or expire rest incorrectly');
        const expiry=initialAlert.schedule.deadlineElapsedMs;
        const early=await controller.acknowledgeRestAlert({expectedWorkspaceRevision:w.revision,clockSample:sample(31000),
            alertId:initialAlert.schedule.id});
        check(early.reason==='STALE_OR_EARLY_REST_ALERT','early alert cannot be acknowledged');
        const due=await controller.reviewRestAlert(sample(expiry),initialAlert.schedule);
        check(due.dueAlert?.id===initialAlert.schedule.id,'exact timer expiry survives reopen');
        // Mount at the reviewed deadline after reopening. Verify the alert
        // is a visible read-only projection until explicitly acknowledged.
        uiSample=sample(expiry);
        const alertSession=createTrainingScreenSession(controller,{today:()=>today,clock:()=>uiSample,
            newId:()=> 'browser-alert-'+(++visualIds)});
        await alertSession.select(p.id);
        const alertHost=document.createElement('div');document.body.append(alertHost);
        const alertRoot=createRoot(alertHost);
        const waitAlert=async(predicate,message)=>{
            const until=globalThis.performance.now()+5000;
            while(globalThis.performance.now()<until){
                const value=predicate();if(value)return value;
                await new Promise(resolve=>setTimeout(resolve,20));
            }
            throw Error(message+' '+alertHost.textContent);
        };
        try{
            alertRoot.render(createElement(RewriteTrainingScreen,{session:alertSession}));
            await waitAlert(()=>alertHost.querySelector('[data-rest-alert]'),'rest completion shown on reopened workout');
            check(same(w,await store.read()),'expiry alone makes no durable training write');
            const acknowledge=await waitAlert(()=>[...alertHost.querySelectorAll('button')].find(b=>
                b.textContent==='Acknowledge rest alert'&&!b.disabled),'explicit rest acknowledgement');
            acknowledge.click();
            await waitAlert(()=>!alertHost.querySelector('[data-rest-alert]'),'acknowledged alert disappears');
            const acknowledged=await store.read();
            check(acknowledged.revision===w.revision+1&&acknowledged.restAlertAcknowledgedId===due.dueAlert.id&&
                same(acknowledged.activeWorkout,w.activeWorkout),'acknowledgement persists exactly without changing rows or timer');
            await new Promise(resolve=>setTimeout(resolve,1100));
            check(!alertHost.querySelector('[data-rest-alert]')&&same(acknowledged,await store.read()),'next timer sample does not duplicate acknowledgement');
        }finally{alertRoot.unmount();alertHost.remove();}
        w=await store.read();
        store.close();store=await open();controller=createBrowserTrainingController(store);
        check(!(await controller.reviewRestAlert(sample(expiry+1000),initialAlert.schedule)).dueAlert,
            'cold reopen cannot reissue acknowledged alert');
        const recoverySample=sample(100,wall+3600000,'browser-clock-b');
        const clockRecovery=await controller.reviewClockRecovery(recoverySample,'restart_remaining');
        check(clockRecovery.status==='workout_clock_recovery_review'&&clockRecovery.measuredElapsedTime===false,JSON.stringify(clockRecovery));
        const recoveryCommand={...command('recover_clock',{at:clockRecovery.at,recovery:clockRecovery,approved:true}),clockSample:recoverySample};
        const recovered=await controller.event(recoveryCommand);
        check(recovered.status==='training_ready'&&same(recovered.workspace.activeWorkout.rows,w.activeWorkout.rows),
            'explicit clock recovery does not change issued or actual rows');
        w=await store.read();
        let elapsed=recoverySample.elapsedMs;
        for(const row of w.activeWorkout.rows.filter(r=>r.status==='pending')){
            elapsed+=1000;
            const s=sample(elapsed,recoverySample.wallMs+elapsed-recoverySample.elapsedMs,'browser-clock-b');
            const projected=await controller.reviewClock(s);
            const q={...command('complete',{at:projected.logicalNow,rowId:row.id,
                actual:{load:row.issuedTarget.load,unit:'lb',reps:12,rir:2}}),clockSample:s};
            check((await controller.event(q)).status==='training_ready','clocked completion after explicit recovery');
            w=await store.read();
        }
        elapsed+=1000;
        const endSample=sample(elapsed,recoverySample.wallMs+elapsed-recoverySample.elapsedMs,'browser-clock-b');
        const endClock=await controller.reviewClock(endSample);
        const end=await controller.event({...command('finish',{at:endClock.logicalNow}),clockSample:endSample});
        check(end.status==='training_ready'&&end.workspace.activeWorkout===null&&!end.workspace.workoutClockAnchor&&
            end.workspace.finishedWorkouts.length===2,'clock-aware finish clears active timer authority and persists history');
        // Exercise the actual Program-screen removal transaction against a
        // separate fixed cycle, retaining the two finished workouts above.
        const deloadConstruction=structuredClone(construction);
        const productive=deloadConstruction.input.phases[0];
        productive.minimumPreviousSetRatioPermille=0;
        productive.maximumPreviousSetRatioPermille=null;
        deloadConstruction.input.phases.push({...structuredClone(productive),id:'recovery',phase:'recovery',weeks:1});
        const beforeDeloadCreate=await store.read();
        const deloadReview=await controller.reviewPlan({operation:'create_cycle',
            expectedWorkspaceRevision:beforeDeloadCreate.revision,targetPolicyVersion:'rewrite-v1',
            newPlanId:'browser-deload-cycle',preferences:prefs,construction:deloadConstruction,
            calendar:{},recordConstructionRecipe:true});
        check(deloadReview.status==='operation_review',JSON.stringify(deloadReview));
        const deloadCreated=await controller.acceptPlan(deloadReview,
            {accepted:true,fingerprint:deloadReview.approvalFingerprint},'browser-deload-create');
        check(deloadCreated.status==='transaction_committed',JSON.stringify(deloadCreated));
        let deloadBaseline=await store.read();
        const deloadPlan=deloadBaseline.plans.find(x=>x.id==='browser-deload-cycle');
        check(deloadPlan?.weeks.length===3&&deloadPlan.weeks.at(-1).phase==='recovery','fixed cycle has terminal deload');
        const deloadSession=createTrainingScreenSession(controller,{today:()=>today,clock:()=>endSample,
            newId:()=> 'browser-deload-'+(++visualIds)});
        const selectedDeload=await deloadSession.select(deloadPlan.id);
        check(selectedDeload.status==='training_screen_ready','explicit deload plan selection');
        const beforeSelection=deloadBaseline;
        deloadBaseline=await store.read();
        check(deloadBaseline.selectedTrainingPlanId===deloadPlan.id&&
            same(beforeSelection.plans,deloadBaseline.plans)&&same(beforeSelection.finishedWorkouts,deloadBaseline.finishedWorkouts),
            'selection changes preference only before review');
        const deloadHost=document.createElement('div');document.body.append(deloadHost);
        const deloadRoot=createRoot(deloadHost);
        const deloadButton=text=>[...deloadHost.querySelectorAll('button')].find(b=>b.textContent===text&&!b.disabled);
        const waitDeload=async(predicate,message)=>{
            const until=globalThis.performance.now()+10000;
            while(globalThis.performance.now()<until){
                const value=predicate();if(value)return value;
                await new Promise(resolve=>setTimeout(resolve,20));
            }
            throw Error(message+' '+deloadHost.textContent);
        };
        try{
            deloadRoot.render(createElement(RewriteTrainingScreen,{session:deloadSession}));
            await (await import('/rewrite-engine/browser-ui-navigation-pilot.mjs')).navigateTrainingPage(document,'Program');
            (await waitDeload(()=>deloadButton('Review final deload removal'),'deload review')).click();
            await waitDeload(()=>deloadButton('Remove reviewed deload'),'deload removal preview');
            check(deloadHost.textContent.includes('3 → 0 working sets (removed)')&&
                same(deloadBaseline,await store.read()),'deload preview displays exact removed dose without writing');
            (await waitDeload(()=>deloadButton('Cancel review'),'cancel deload review')).click();
            await waitDeload(()=>deloadButton('Review final deload removal')&&!deloadHost.querySelector('[data-settings-review]'),'cancelled deload review');
            check(same(deloadBaseline,await store.read()),'cancellation preserves cycle');
            (await waitDeload(()=>deloadButton('Review final deload removal'),'review removal again')).click();
            (await waitDeload(()=>deloadButton('Remove reviewed deload'),'approve deload removal')).click();
            await waitDeload(()=>deloadButton('Undo last settings change')&&!deloadHost.querySelector('[data-settings-review]'),'deload committed');
            const removed=await store.read(),shortened=removed.plans.find(x=>x.id===deloadPlan.id);
            check(same(shortened.weeks,deloadPlan.weeks.slice(0,-1))&&
                same(removed.finishedWorkouts,deloadBaseline.finishedWorkouts)&&
                same(removed.coachingReceipts,deloadBaseline.coachingReceipts)&&
                same(removed.plans.filter(x=>x.id!==deloadPlan.id),deloadBaseline.plans.filter(x=>x.id!==deloadPlan.id)),
                'removal retains productive weeks, other plans and actual workout evidence');
            const shortenedRecipe=await restoreSavedConstruction(shortened,EXERCISES);
            check(shortenedRecipe.status==='saved_construction_ready'&&shortenedRecipe.construction.input.phases.length===1,
                'removed deload cannot silently return during reconstruction');
            check(!deloadButton('Review final deload removal'),'no duplicate removal action');
            (await waitDeload(()=>deloadButton('Undo last settings change'),'undo deload')).click();
            await waitDeload(()=>deloadButton('Review final deload removal')&&!deloadButton('Undo last settings change'),'deload undo');
            const restored=await store.read(),restoredPlan=restored.plans.find(x=>x.id===deloadPlan.id);
            check(same(restoredPlan.weeks,deloadPlan.weeks)&&same(restoredPlan.calendar,deloadPlan.calendar)&&
                same(restoredPlan.constructionRecipe,deloadPlan.constructionRecipe)&&
                same(restored.finishedWorkouts,deloadBaseline.finishedWorkouts),'undo restores exact weeks, calendar and construction recipe');
        }finally{deloadRoot.unmount();deloadHost.remove();}
        const afterDeload=await store.read();
        store.close();store=await open();controller=createBrowserTrainingController(store);
        check(same(afterDeload,await store.read()),'deload undo survives cold reopen');
        // Reuse the actual automatic builder recipe in the same persisted
        // workspace, which now has completed training and other saved plans.
        // The swap is not authorized by a synthetic template or fake audit.
        const autoBaseline=await store.read();
        const autoCreate=await controller.reviewPlan({operation:'create_program',expectedWorkspaceRevision:autoBaseline.revision,
            targetPolicyVersion:'rewrite-v1',newPlanId:'browser-automatic-swap',preferences:automaticFixture.preferences,
            construction:automaticFixture,calendar:{mode:'flexible'},recordConstructionRecipe:true});
        check(autoCreate.status==='operation_review','automatic swap fixture '+JSON.stringify(autoCreate).slice(0,1500));
        const autoCreated=await controller.acceptPlan(autoCreate,{accepted:true,fingerprint:autoCreate.approvalFingerprint},'browser-automatic-swap-create');
        check(autoCreated.status==='transaction_committed','automatic swap fixture committed');
        const autoSession=createTrainingScreenSession(controller,{today:()=>today,clock:()=>endSample,
            newId:()=> 'automatic-swap-ui-'+(++visualIds)});
        await autoSession.select('browser-automatic-swap');
        const autoBefore=await store.read(),autoPlan=autoBefore.plans.find(p=>p.id==='browser-automatic-swap');
        const firstWeek=autoPlan.weeks[0],asOf=endSample.wallMs;
        let exactChoice=null,refusals=[];
        for(const day of firstWeek.sessions)for(const row of day.exercises){
            if(exactChoice||!['hypertrophy_compound','hypertrophy_isolation'].includes(row.prescription.role))continue;
            const scope={workspaceRevision:autoBefore.revision,planId:autoPlan.id,weekId:firstWeek.id,dayId:day.dayId,slotId:row.slotId,catalog:EXERCISES,asOf};
            const ranked=await controller.readExerciseAlternatives(scope);
            if(ranked.replacementScope!=='unissued_automatic_block')continue;
            for(const candidate of ranked.candidates){
                const request={...scope,exerciseId:candidate.exerciseId};
                const review=await controller.reviewSavedExerciseSwap(request);
                if(review.status==='operation_review'){exactChoice={request,review,row};break;}
                refusals.push({slot:row.slotId,exercise:candidate.exerciseId,reason:review.reason,detail:review.detail});
            }
        }
        check(exactChoice,'no actual compatible automatic block replacement: '+JSON.stringify(refusals).slice(0,16000));
        check(same(autoBefore,await store.read()),'all automatic swap reviews remain read only');
        const autoHost=document.createElement('div');document.body.append(autoHost);
        const autoRoot=createRoot(autoHost);
        const autoButton=text=>[...autoHost.querySelectorAll('button')].find(b=>b.textContent===text&&!b.disabled);
        const waitAuto=async(predicate,message)=>{
            const until=globalThis.performance.now()+30000;
            while(globalThis.performance.now()<until){const x=predicate();if(x)return x;await new Promise(r=>setTimeout(r,30));}
            throw Error(message+' '+autoHost.textContent.slice(0,3000));
        };
        let autoSwapEvidence,scopedReconstructionEvidence;
        try{
            autoRoot.render(createElement(RewriteTrainingScreen,{session:autoSession}));
            await (await import('/rewrite-engine/browser-ui-navigation-pilot.mjs')).navigateTrainingPage(document,'Plan');
            const slot=()=>[...autoHost.querySelectorAll('[data-plan-slot]')].find(e=>e.dataset.planSlot===exactChoice.request.slotId);
            const slotAction=()=>[...slot()?.querySelectorAll('button')??[]].find(b=>b.textContent==='Find alternatives'&&!b.disabled);
            (await waitAuto(slotAction,'automatic selected slot alternatives')).click();
            const candidateAction=()=>[...autoHost.querySelectorAll('[data-alternative-id]')].find(e=>e.dataset.alternativeId===exactChoice.request.exerciseId)
                ?.querySelector('button:not(:disabled)');
            (await waitAuto(candidateAction,'automatic ranked candidate')).click();
            (await waitAuto(()=>autoButton('Apply reviewed replacement'),'automatic exact review')).click();
            await waitAuto(()=>autoButton('Undo last plan change'),'automatic durable swap');
            const swapped=await store.read(),plan=swapped.plans.find(p=>p.id===autoPlan.id);
            check(plan.constructionRecipe.kind==='automatic'&&same(plan.constructionRecipe.input,autoPlan.constructionRecipe.input)&&
                (await restoreSavedConstruction(plan,EXERCISES)).status==='saved_construction_ready','automatic intent stays intact');
            check(same(swapped.finishedWorkouts,autoBefore.finishedWorkouts)&&same(swapped.coachingReceipts,autoBefore.coachingReceipts)&&
                same(swapped.plans.filter(p=>p.id!==plan.id),autoBefore.plans.filter(p=>p.id!==plan.id)),'swap retains all historical data and unrelated plans');
            const verifyChoice=p=>p.weeks.every((w,i)=>{
                const original=autoPlan.weeks[i],old=original.sessions.flatMap(s=>s.exercises).find(e=>e.slotId===exactChoice.row.slotId);
                const row=w.sessions.flatMap(s=>s.exercises).find(e=>e.slotId===exactChoice.row.slotId);
                return row&&same(row,{...old,exerciseId:exactChoice.request.exerciseId})&&
                    w.protectedSlotIds.includes(row.slotId)&&w.audit.status==='pass'&&
                    w.audit.workingSets>=original.audit.workingSets;
            });
            check(verifyChoice(plan),'automatic swap exact rows and protected choice');
            const reconstructed=[];
            // Exercise the actual management UI on the already swapped plan,
            // with no extra reconstruction loop. Inspect the review and cancel.
            await (await import('/rewrite-engine/browser-ui-navigation-pilot.mjs')).navigateTrainingPage(document,'Program');
            const jumpLinks=await waitAuto(()=>autoHost.querySelector('[data-program-section-directory]'),'program section directory');
            const jumpKeys=[...jumpLinks.querySelectorAll('[data-program-section-link]')].map(b=>b.dataset.programSectionLink);
            check(['cycle','week','management','schedule','create'].every(k=>jumpKeys.includes(k))&&
                new Set(jumpKeys).size===jumpKeys.length,'exact available program section shortcuts');
            for(const key of jumpKeys){
                const link=jumpLinks.querySelector('[data-program-section-link="'+key+'"]');
                const target=autoHost.querySelector('[data-program-section="'+key+'"]');
                check(target&&link&&!link.disabled,'program navigation has real destination '+key);
                link.click();
                await waitAuto(()=>document.activeElement===target,'program jump focus '+key);
                check(same(swapped,await store.read()),'program section navigation is read-only');
            }
            console.log('M3E_PROGRAM_SECTION_NAVIGATION',JSON.stringify({sections:jumpKeys,focus:true,readOnly:true,allEditorsMounted:true}));
            const weekSelector=await waitAuto(()=>autoHost.querySelector('[data-program-edit-week]:not(:disabled)'),'program week editor selector');
            const alternatives=[...weekSelector.options].filter(o=>o.value!==weekSelector.value&&plan.weeks.some(w=>w.id===o.value&&w.status==='planned'));
            if(alternatives.length){
                const other=plan.weeks.find(w=>w.id===alternatives[0].value);
                Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(weekSelector,other.id);
                weekSelector.dispatchEvent(new Event('change',{bubbles:true}));
                await waitAuto(()=>autoHost.querySelector('[data-exercise-pair-editor] summary')?.textContent.includes('Week '+other.absoluteWeek),'pairing editor follows selected unissued week');
                check(same(swapped,await store.read()),'week management selection preserves source');
            }
            const scopeSelector=await waitAuto(()=>autoHost.querySelector('[data-reconstruction-start-week]:not(:disabled)'),'reconstruction scope selector');
            const lastWeek=plan.weeks.at(-1);
            const invalidScope=await autoSession.reviewReconstruction({workspaceRevision:swapped.revision,operation:'optimize',fromWeekId:'missing-week'});
            check(invalidScope.reason==='INVALID_RECONSTRUCTION_SUFFIX'&&same(swapped,await store.read()),'invalid scope refused without writes');
            Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(scopeSelector,lastWeek.id);
            scopeSelector.dispatchEvent(new Event('change',{bubbles:true}));
            await waitAuto(()=>autoHost.querySelector('[data-reconstruction-selected-count]')?.textContent==='1','exact selected week count');
            const scopedResults=[];
            for(const operation of ['optimize','refresh']){
                const buttonLabel=operation[0].toUpperCase()+operation.slice(1);
                (await waitAuto(()=>autoButton(buttonLabel),'visible '+operation)).click();
                const visible=await waitAuto(()=>autoHost.querySelector('[data-reconstruction-overview]')||
                    [...autoHost.querySelectorAll('[role="status"]')].find(n=>n.textContent.includes(buttonLabel+': already up to date')),
                    'visible '+operation+' proposal or no-op');
                check(same(swapped,await store.read()),'visible reconstruction review remains read only');
                if(visible.hasAttribute('data-reconstruction-overview')){
                    const region=autoHost.querySelector('[data-settings-review]');
                    check(region&&region.getAttribute('aria-label')==='Reviewed plan proposal'&&visible.textContent.includes('Working sets across reviewed weeks'),
                        'review overview exposes scoped working-set comparison');
                    check(region.querySelector('[data-review-phase-summary]')&&region.querySelector('[data-reviewed-week-card]'),
                        'Optimize/Refresh review exposes actual phase and week evidence');
                    check(region.querySelectorAll('[data-reviewed-week-card]').length===1&&region.querySelector('[data-reviewed-week-card]').dataset.reviewedWeekCard===String(lastWeek.absoluteWeek)&&visible.querySelector('[data-reviewed-reconstruction-scope]')?.textContent.includes('Reviewed weeks: '+lastWeek.absoluteWeek),'exact requested suffix only');
                    scopedResults.push({operation,week:lastWeek.absoluteWeek,review:true});
                    const weekly=visible.querySelector('[data-reconstruction-all-weeks]');
                    check(weekly&&weekly.querySelectorAll('[data-reconstruction-week-dose]').length>0&&[...weekly.querySelectorAll('[data-reconstruction-week-dose]')].every(row=>{const cells=row.querySelectorAll('td');return cells.length===3&&Number(cells[1].textContent)-Number(cells[0].textContent)===Number(cells[2].textContent);}), 'Every comparable weekly dose is exposed with its exact before/after difference');
                    const reviewSelect=region.querySelector('[data-reconstruction-week-navigation] select');
                    const reviewTarget=region.querySelector('[data-reviewed-week-card]:last-child')??region.querySelector('[data-reviewed-week-card]');
                    check(reviewSelect&&reviewTarget,'review navigation exists');
                    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(reviewSelect,reviewTarget.dataset.reviewedWeekCard);
                    reviewSelect.dispatchEvent(new Event('change',{bubbles:true}));
                    (await waitAuto(()=>autoButton('Go to reviewed week'),'review week navigation')).click();
                    await waitAuto(()=>document.activeElement===reviewTarget,'review week focus');
                    check(same(swapped,await store.read()),'review navigation does not alter proposal source');
                    (await waitAuto(()=>autoButton('Cancel review'),'cancel '+operation)).click();
                    await waitAuto(()=>!autoHost.querySelector('[data-settings-review]'),'review closed');
                }
                if(!visible.hasAttribute('data-reconstruction-overview'))scopedResults.push({operation,week:lastWeek.absoluteWeek,unchanged:true});
                reconstructed.push({operation,status:visible.hasAttribute('data-reconstruction-overview')?'operation_review':'operation_unchanged',rendered:true});
            }
            check(same(swapped,await store.read()),'reconstruction previews do not mutate source');
            scopedReconstructionEvidence={selectedWeek:lastWeek.absoluteWeek,reviewed:scopedResults,invalidRefused:true,sourceUnchanged:true,programSectionNavigation:{sections:jumpKeys,focus:true,readOnly:true,allEditorsMounted:true}};
            await (await import('/rewrite-engine/browser-ui-navigation-pilot.mjs')).navigateTrainingPage(document,'Plan');
            (await waitAuto(()=>autoButton('Undo last plan change'),'automatic swap undo')).click();
            // A disabled Undo button is not evidence of completion. Wait for
            // the current command to settle and the actual Undo control to leave.
            await waitAuto(()=>autoHost.querySelector('main')?.getAttribute('aria-busy')==='false'&&
                ![...autoHost.querySelectorAll('button')].some(b=>b.textContent==='Undo last plan change'),'automatic swap restored and command settled');
            const undone=await store.read(),restored=undone.plans.find(p=>p.id===plan.id);
            check(same({...restored,revision:autoPlan.revision},autoPlan)&&same(undone.finishedWorkouts,autoBefore.finishedWorkouts),
                'automatic swap undo restores exact original recipe and history');
            // The exact undo above was tested through the visible screen.
            // Reapply by the same owned screen command, then actually
            // commit the reconstruction rather than only inspect previews.
            const replay=await autoSession.reviewSavedExerciseSwap({...exactChoice.request,workspaceRevision:undone.revision});
            check(replay.status==='operation_review','repeat consented automatic swap '+JSON.stringify(replay).slice(0,4000));
            const reapplied=await autoSession.acceptPlanSettings({fingerprint:replay.approvalFingerprint,accepted:true});
            check(reapplied.status==='transaction_committed','repeat exact automatic swap committed');
            let reconstructionState=await store.read();
            const scopedCommits=[];
            for(const operation of ['optimize','refresh']){
                const before=structuredClone(reconstructionState),source=before.plans.find(p=>p.id===plan.id);
                const suffix=source.weeks.at(-1),outside=source.weeks.slice(0,-1);
                const review=await autoSession.reviewReconstruction({workspaceRevision:before.revision,operation,fromWeekId:suffix.id});
                check(review.status==='operation_review','actual scoped '+operation+' review '+JSON.stringify(review).slice(0,4000));
                check(same(review.proposal.plan.weeks.slice(0,-1),outside)&&same(before,await store.read()),'scoped '+operation+' exact outside weeks and read-only review');
                const accepted=await autoSession.acceptPlanSettings({accepted:true,fingerprint:review.approvalFingerprint});
                check(accepted.status==='transaction_committed','scoped '+operation+' commit '+JSON.stringify(accepted).slice(0,4000));
                const committed=await store.read(),saved=committed.plans.find(p=>p.id===plan.id);
                check(same(saved.weeks,review.proposal.plan.weeks)&&same(saved.weeks.slice(0,-1),outside)&&verifyChoice(saved)&&
                    (await restoreSavedConstruction(saved,EXERCISES)).status==='saved_construction_ready'&&
                    same(committed.plans.filter(p=>p.id!==plan.id),before.plans.filter(p=>p.id!==plan.id))&&
                    same(committed.finishedWorkouts,before.finishedWorkouts)&&same(committed.coachingReceipts,before.coachingReceipts),
                    'scoped '+operation+' durable proposed weeks, intact recipe, protected history and other plans');
                const undoneScope=await autoSession.undoPlanSettings({accepted:true,workspaceRevision:committed.revision});
                check(undoneScope.status==='transaction_undone','scoped '+operation+' undo '+JSON.stringify(undoneScope).slice(0,4000));
                reconstructionState=await store.read();
                const restoredScope=reconstructionState.plans.find(p=>p.id===plan.id);
                check(same({...restoredScope,revision:source.revision},source)&&
                    same(reconstructionState.finishedWorkouts,before.finishedWorkouts)&&same(reconstructionState.coachingReceipts,before.coachingReceipts),
                    'scoped '+operation+' undo restores exact prior plan and history');
                scopedCommits.push({operation,week:suffix.absoluteWeek,committed:true,undo:true,outsideUnchanged:true,recipeReady:true,historyUnchanged:true});
            }
            scopedReconstructionEvidence.commits=scopedCommits;
            const committedReconstructions=[];
            for(const operation of ['optimize','refresh']){
                const reviewed=await autoSession.reviewReconstruction({workspaceRevision:reconstructionState.revision,operation});
                check(['operation_unchanged','operation_review'].includes(reviewed.status),
                    'actual '+operation+' review '+JSON.stringify(reviewed).slice(0,14000));
                if(reviewed.status==='operation_review'){
                    check(verifyChoice(reviewed.proposal.plan),'actual '+operation+' retains selected row');
                    const applied=await autoSession.acceptPlanSettings({accepted:true,fingerprint:reviewed.approvalFingerprint});
                    check(applied.status==='transaction_committed','actual '+operation+' commit '+JSON.stringify(applied).slice(0,3000));
                }
                reconstructionState=await store.read();
                const saved=reconstructionState.plans.find(p=>p.id===plan.id);
                check(verifyChoice(saved)&&saved.constructionRecipe.kind==='automatic'&&
                    (await restoreSavedConstruction(saved,EXERCISES)).status==='saved_construction_ready'&&
                    same(reconstructionState.finishedWorkouts,autoBefore.finishedWorkouts)&&
                    same(reconstructionState.coachingReceipts,autoBefore.coachingReceipts),
                    operation+' durable result preserves selected exercise, dose, recipe and actuals');
                committedReconstructions.push({operation,status:reviewed.status==='operation_review'?'transaction_committed':'operation_unchanged',
                    sets:saved.weeks.map(w=>w.audit.workingSets)});
            }
            autoSwapEvidence={source:exactChoice.row.exerciseId,replacement:exactChoice.request.exerciseId,
                weeks:plan.weeks.length,independentAudit:true,historyUnchanged:true,reconstructed,committedReconstructions,undo:true,refusedCandidates:refusals.length};
        }finally{autoRoot.unmount();autoHost.remove();}
        // Exact two-movement explicit plan: real reviewed order, consent, undo and cold persistence.
        const orderBase=await store.read(),orderConstruction=structuredClone(construction),orderPhase=orderConstruction.input.phases[0];
        orderConstruction.input.equipment.push('dumbbell');
        orderConstruction.input.athleteDoseBounds.push({id:'direct.biceps',min:3000,preferred:3000,max:3000,weight:3});
        orderPhase.visits.push({...orderPhase.visits[0],id:'upper:curl',exerciseId:'db_curl'});
        orderPhase.days[0].maximumSeconds=1800;orderPhase.minimumWorkingSets=orderPhase.maximumWorkingSets=6;
        const orderCreate=await controller.reviewPlan({operation:'create_program',expectedWorkspaceRevision:orderBase.revision,targetPolicyVersion:'rewrite-v1',newPlanId:'browser-manual-order',
            preferences:orderConstruction.preferences,construction:orderConstruction,calendar:{},recordConstructionRecipe:true});
        check(orderCreate.status==='operation_review','order fixture '+JSON.stringify(orderCreate).slice(0,1600));
        check((await controller.acceptPlan(orderCreate,{accepted:true,fingerprint:orderCreate.approvalFingerprint},'browser-order-create')).status==='transaction_committed','order fixture saved');
        const orderSession=createTrainingScreenSession(controller,{today:()=>today,clock:()=>endSample,newId:()=> 'browser-order-'+(++visualIds)});
        await orderSession.select('browser-manual-order');
        let orderBefore=await store.read();const orderPlan=orderBefore.plans.find(p=>p.id==='browser-manual-order'),orderWeek=orderPlan.weeks[0],originalRows=orderWeek.sessions[0].exercises;
        const orderHost=document.createElement('div');document.body.append(orderHost);const orderRoot=createRoot(orderHost);
        const waitOrder=async(fn,msg)=>{const until=globalThis.performance.now()+8000;while(globalThis.performance.now()<until){const v=fn();if(v)return v;await new Promise(r=>setTimeout(r,20));}throw Error(msg+' '+JSON.stringify({status:[...orderHost.querySelectorAll('[role="status"]')].map(e=>e.innerText),busy:orderHost.querySelector('main')?.getAttribute('aria-busy'),visibleText:orderHost.innerText.slice(-12000)}));};
        const orderButton=t=>[...orderHost.querySelectorAll('button')].find(b=>b.textContent===t&&!b.disabled);
        let orderEvidence,restEditEvidence,manualPrescriptionEvidence,workoutPermissionsEvidence,progressionMethodEvidence,programLibraryEvidence,programNameEvidence;
        try{
            orderRoot.render(createElement(RewriteTrainingScreen,{session:orderSession}));
            await (await import('/rewrite-engine/browser-ui-navigation-pilot.mjs')).navigateTrainingPage(document,'Program');
            (await waitOrder(()=>orderButton('Switch program'),'open program library')).click();
            const chooser=await waitOrder(()=>orderHost.querySelector('[data-program-chooser]'),'program chooser');
            const mode=chooser.querySelector('[data-library-mode-filter]'),status=chooser.querySelector('[data-library-status-filter]');
            const chooseFilter=async(el,value)=>{el.value=value;el.dispatchEvent(new Event('change',{bubbles:true}));await new Promise(r=>requestAnimationFrame(r));};
            const shown=()=>[...chooser.querySelectorAll('[data-library-plan]')].map(e=>e.dataset.libraryPlan).sort();
            const expected=fn=>orderBefore.plans.filter(fn).map(p=>p.id).sort();
            check(same(shown(),expected(()=>true)),'all saved plans shown');
            await chooseFilter(mode,'fixed_cycle');
            await waitOrder(()=>same(shown(),expected(p=>!p.continuous&&!p.legacyContinuousMode&&p.kind==='cycle')),'fixed cycle filter');
            await chooseFilter(mode,'all');await chooseFilter(status,'remaining');
            await waitOrder(()=>same(shown(),expected(p=>p.weeks.some(w=>w.status==='planned'||w.status==='issued'))),'remaining filter');
            await chooseFilter(status,'completed');
            await waitOrder(()=>same(shown(),expected(p=>p.weeks.every(w=>w.status==='completed'))),'completed filter');
            (await waitOrder(()=>orderButton('Clear program filters'),'clear library filters')).click();
            await waitOrder(()=>same(shown(),expected(()=>true)),'all programs restored');
            for(const p of orderBefore.plans){const row=[...chooser.querySelectorAll('[data-library-plan]')].find(e=>e.dataset.libraryPlan===p.id);
                check(row.querySelector('[data-library-plan-progress]').textContent.includes(p.weeks.filter(w=>w.status==='completed').length+' of '+p.weeks.length+' current weeks complete'),'exact program progress');}
            const orderChoice=chooser.querySelector('[data-library-order]');
            const exactLibrary=(await orderSession.read()).library;
            const idsInOrder=()=>[...chooser.querySelectorAll('[data-library-plan]')].map(e=>e.dataset.libraryPlan);
            const byName=(a,b)=>a.name.localeCompare(b.name)||a.id.localeCompare(b.id);
            check(same(idsInOrder(),exactLibrary.map(p=>p.id)),'original saved order');
            await chooseFilter(orderChoice,'name');
            await waitOrder(()=>same(idsInOrder(),[...exactLibrary].sort(byName).map(p=>p.id)),'exact name ordering');
            await chooseFilter(orderChoice,'current');
            await waitOrder(()=>same(idsInOrder(),[...exactLibrary].sort((a,b)=>Number(b.id===orderPlan.id)-Number(a.id===orderPlan.id)||byName(a,b)).map(p=>p.id)),'current plan first without switching');
            await chooseFilter(orderChoice,'remaining');
            await waitOrder(()=>same(idsInOrder(),[...exactLibrary].sort((a,b)=>(b.plannedWeeks+b.issuedWeeks)-(a.plannedWeeks+a.issuedWeeks)||byName(a,b)).map(p=>p.id)),'exact remaining week order');
            await chooseFilter(status,'remaining');
            await waitOrder(()=>same(idsInOrder(),[...exactLibrary].filter(p=>p.plannedWeeks+p.issuedWeeks>0).sort((a,b)=>(b.plannedWeeks+b.issuedWeeks)-(a.plannedWeeks+a.issuedWeeks)||byName(a,b)).map(p=>p.id)),'order combined with status filter');
            (await waitOrder(()=>orderButton('Clear program filters'),'reset ordering and status')).click();
            await waitOrder(()=>same(idsInOrder(),exactLibrary.map(p=>p.id))&&orderChoice.value==='saved','original saved order restored');
            check(same(orderBefore,await store.read()),'program order and filters never change selected plan or workspace');
            const {projectOriginalWeekVolume:projectPreviewVolume}=await import('./original-plan-read-model.mjs');
            const {planCustomCatalog:previewCatalog}=await import('./custom-exercise-catalog.mjs');
            const other=orderBefore.plans.find(p=>p.id!==orderPlan.id&&p.weeks.length>0&&projectPreviewVolume(p.weeks[0],previewCatalog(p,EXERCISES)).status==='ready');
            check(!!other,'inactive program preview fixture exists');
            const stale=await orderSession.readLibraryPlan({workspaceRevision:orderBefore.revision-1,planId:other.id});
            check(stale.reason==='LIBRARY_PREVIEW_STALE_OR_ACTIVE','stale library preview refused');
            const missing=await orderSession.readLibraryPlan({workspaceRevision:orderBefore.revision,planId:'missing-preview-plan'});
            check(missing.reason==='LIBRARY_PLAN_NOT_FOUND','unknown library plan refused');
            const previewButton=[...chooser.querySelectorAll('[data-preview-library-plan]')].find(b=>b.dataset.previewLibraryPlan===other.id);
            check(!!previewButton&&!previewButton.disabled,'actual inactive preview action');previewButton.click();
            const inspected=await waitOrder(()=>{const p=chooser.querySelector('[data-library-preview]');return p?.dataset.libraryPreview===other.id&&orderHost.querySelector('main')?.getAttribute('aria-busy')==='false'&&p;},'inactive program preview mounted');
            check(Number(inspected.dataset.libraryPreviewRevision)===orderBefore.revision,'preview exact revision');
            const previewWeeks=[...(other.archivedBlocks??[]).flatMap(b=>b.weeks),...other.weeks];
            const picker=inspected.querySelector('[data-library-preview-week]');
            check(same([...picker.options].map(o=>o.value),previewWeeks.map(w=>w.id)),'exact preview week options');
            let readyVolumeCount=0;
            for(const week of [...new Map([previewWeeks[0],other.weeks[0],previewWeeks.at(-1)].map(w=>[w.id,w])).values()]){
                await chooseFilter(picker,week.id);
                const roster=await waitOrder(()=>{const p=inspected.querySelector('[data-library-preview-roster]');return p?.dataset.libraryPreviewRoster===week.id&&p;},'preview exact week');
                check(same([...roster.querySelectorAll('[data-reviewed-day]')].map(e=>e.dataset.reviewedDay),week.sessions.map(s=>s.dayId)),'exact preview day order');
                check(same([...roster.querySelectorAll('[data-reviewed-slot]')].map(e=>[e.dataset.reviewedSlot,e.dataset.reviewedExercise]),week.sessions.flatMap(s=>s.exercises.map(e=>[e.slotId,e.exerciseId]))),'exact preview exercise identities');
                const rows=[...roster.querySelectorAll('[data-reviewed-core]')];
                check(rows.every((r,i)=>r.textContent.includes(week.sessions.flatMap(s=>s.exercises)[i].sets+' working sets')),'exact preview working sets');
                const expectedVolume=projectPreviewVolume(week,previewCatalog(other,EXERCISES));
                const volumePanel=roster.querySelector('[data-library-preview-volume]');
                const toggle=volumePanel.querySelector('button[aria-expanded]');
                check(!!toggle,'actual preview volume disclosure');
                if(toggle.getAttribute('aria-expanded')!=='true')toggle.click();
                await waitOrder(()=>volumePanel.dataset.libraryVolumeStatus===expectedVolume.status,'canonical preview volume result');
                if(expectedVolume.status==='ready'){
                    readyVolumeCount++;
                    const values=kind=>[...volumePanel.querySelectorAll('[aria-label="'+kind+'"] [role="meter"]')].map(e=>Number(e.getAttribute('aria-valuenow')));
                    check(same(values('Direct sets'),expectedVolume.direct.map(r=>r.sets))&&same(values('Estimated muscle credits'),expectedVolume.credited.map(r=>r.sets)),'exact separate direct and credited volume for inspected week');
                    check(volumePanel.textContent.includes(expectedVolume.workingSets+' working sets'),'exact planned working-set total');
                }else{
                    check(!volumePanel.querySelector('[role="meter"]')&&volumePanel.textContent.includes('No zero-volume estimate has been substituted.'),'unavailable volume is disclosed, not fabricated');
                }
            }
            check(readyVolumeCount>0,'real verified preview volume exercised');
            check(same(orderBefore,await store.read()),'preview retains selected plan, all prescriptions, history and undo');
            (await waitOrder(()=>orderButton('Close program preview'),'close program preview')).click();
            await waitOrder(()=>!chooser.querySelector('[data-library-preview]'),'preview closed');
            check(same(orderBefore,await store.read()),'closing preview read only');
            (await waitOrder(()=>orderButton('Close programs'),'close program library')).click();
            check(same(orderBefore,await store.read()),'program filtering is read only');
            programLibraryEvidence={mode:true,status:true,progress:true,readOnly:true,plans:orderBefore.plans.length,order:{name:true,currentFirst:true,remaining:true,combined:true,restored:true},preview:{actual:true,exactWeeks:true,exactRoster:true,workingSets:true,volume:{actual:true,verifiedWeeks:readyVolumeCount,directAndCredited:true,unavailableExplicit:true},staleRefused:true,unknownRefused:true,closed:true,readOnly:true}};
            const originalName=orderPlan.preferences.name??orderPlan.name??orderPlan.id,newName='Reviewed program name';
            const submitName=async()=>{const panel=await waitOrder(()=>orderHost.querySelector('[data-program-name-editor]'),'name editor');panel.open=true;
                const field=panel.querySelector('input[name="programName"]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(field,newName);
                field.dispatchEvent(new Event('input',{bubbles:true}));
                (await waitOrder(()=>orderButton('Review program name'),'review name')).click();
                await waitOrder(()=>orderHost.querySelector('[data-program-name-review]')&&orderHost.querySelector('main')?.getAttribute('aria-busy')==='false','review exact name');};
            await submitName();check(same(orderBefore,await store.read()),'name preview read only');
            (await waitOrder(()=>orderButton('Cancel review'),'cancel name')).click();
            await waitOrder(()=>!orderHost.querySelector('[data-program-name-review]'),'name cancelled');
            await submitName();(await waitOrder(()=>orderButton('Apply reviewed settings'),'apply name')).click();
            await waitOrder(()=>orderHost.querySelector('[data-active-program-name]')?.textContent===newName&&orderHost.querySelector('main')?.getAttribute('aria-busy')==='false','new name applied');
            const named=await store.read(),namedPlan=named.plans.find(p=>p.id===orderPlan.id);
            check(namedPlan.preferences.name===newName&&same(namedPlan.weeks,orderPlan.weeks)&&same(named.finishedWorkouts,orderBefore.finishedWorkouts)&&same(named.coachingReceipts,orderBefore.coachingReceipts)&&same(named.plans.filter(p=>p.id!==orderPlan.id),orderBefore.plans.filter(p=>p.id!==orderPlan.id)),'rename preserves exact training and other plans');
            (await waitOrder(()=>orderButton('Undo last settings change'),'undo name')).click();
            await waitOrder(()=>orderHost.querySelector('[data-active-program-name]')?.textContent===originalName&&orderHost.querySelector('main')?.getAttribute('aria-busy')==='false','name undone');
            orderBefore=await store.read();
            check(same(orderBefore.plans.find(p=>p.id===orderPlan.id).preferences,orderPlan.preferences),'undo exact original preferences');
            programNameEvidence={review:true,cancel:true,applied:true,undo:true,historyUnchanged:true};
            const orderDetails=await waitOrder(()=>orderHost.querySelector('[data-program-exercise-order]'),'program order editor');orderDetails.open=true;
            const choose=()=>waitOrder(()=>orderHost.querySelector('[data-program-order-slot="'+originalRows[0].slotId+'"] [data-order-direction="1"]:not(:disabled)'),'move first isolation later');
            (await choose()).click();await waitOrder(()=>orderHost.querySelector('[data-exercise-order-review]'),'reviewed exact order');
            check(same(orderBefore,await store.read()),'order review read only');
            (await waitOrder(()=>orderButton('Cancel review'),'cancel order review')).click();
            await waitOrder(()=>!orderHost.querySelector('[data-exercise-order-review]'),'order review cancelled');
            check(same(orderBefore,await store.read()),'cancel no write');
            (await choose()).click();(await waitOrder(()=>orderButton('Apply reviewed settings'),'apply exact order')).click();
            await waitOrder(()=>orderButton('Undo last settings change')&&!orderHost.querySelector('[data-exercise-order-review]')&&orderHost.querySelector('main')?.getAttribute('aria-busy')==='false','manual order applied');
            const orderSaved=await store.read(),savedPlan=orderSaved.plans.find(p=>p.id===orderPlan.id);
            check(same(savedPlan.weeks[0].sessions[0].exercises,[originalRows[1],originalRows[0]])&&same(savedPlan.weeks[0].audit,orderWeek.audit)&&
                same(savedPlan.weeks[1],orderPlan.weeks[1])&&same(orderSaved.finishedWorkouts,orderBefore.finishedWorkouts)&&same(orderSaved.coachingReceipts,orderBefore.coachingReceipts),
                'manual order preserves prescriptions, audit, other week and history');
            (await waitOrder(()=>orderButton('Undo last settings change'),'undo order')).click();
            await waitOrder(()=>!orderButton('Undo last settings change')&&orderHost.querySelector('main')?.getAttribute('aria-busy')==='false','manual order undone');
            const undone=await store.read();
            check(same(undone.plans.find(p=>p.id===orderPlan.id).weeks,orderPlan.weeks),'undo restores exact original order');
            orderEvidence={review:true,cancel:true,applied:true,unchangedDose:true,historyUnchanged:true,undo:true};
            // Verify the exact same two-movement fixture against the authoritative
            // review before exercising the UI. The review itself cannot write.
            const undonePlan=undone.plans.find(p=>p.id===orderPlan.id);
            const restChoice={weekId:orderWeek.id,dayId:orderWeek.sessions[0].dayId,slotId:originalRows[0].slotId,restSeconds:120};
            const restPreflight=await controller.reviewPlan({operation:'edit_program_rest',expectedWorkspaceRevision:undone.revision,
                sourcePlanId:undonePlan.id,expectedPlanRevision:undonePlan.revision,targetPolicyVersion:undonePlan.policyVersion,catalog:EXERCISES,restEdit:restChoice});
            check(restPreflight.status==='operation_review','manual rest two-movement authority '+JSON.stringify(restPreflight).slice(0,5000));
            check(same(undone,await store.read()),'rest preflight is read only');
            const submitRest=async()=>{
                const restPanel=await waitOrder(()=>orderHost.querySelector('[data-program-rest-editor]'),'program rest editor');
                check(orderHost.querySelectorAll('[data-program-rest-editor]').length===1,'exactly one live rest editor after revision transition');
                check(restPanel.querySelectorAll('[data-program-rest-slot]').length===originalRows.length,'exactly one rest form per eligible slot');restPanel.open=true;
                const form=await waitOrder(()=>{const f=orderHost.querySelector('[data-program-rest-slot="'+originalRows[0].slotId+'"]');return f&&f.querySelector('button[type="submit"]:not(:disabled)')&&f.elements.restSeconds&&!f.elements.restSeconds.disabled?f:null;},'enabled ordinary rest form');
                const field=form.elements.restSeconds;
                field.value='120';
                check(form.checkValidity()&&new FormData(form).get('restSeconds')==='120','rest form carries exact requested seconds');
                form.querySelector('button[type="submit"]').click();
                await waitOrder(()=>orderHost.querySelector('[data-program-rest-review]'),'program rest review');
            };
            await submitRest();check(same(undone,await store.read()),'rest review is read only');
            (await waitOrder(()=>orderButton('Cancel review'),'cancel rest review')).click();await waitOrder(()=>!orderHost.querySelector('[data-program-rest-review]'),'rest review cancelled');
            check(same(undone,await store.read()),'rest cancel no write');
            await submitRest();(await waitOrder(()=>orderButton('Apply reviewed settings'),'apply rest change')).click();
            await waitOrder(()=>orderButton('Undo last settings change')&&!orderHost.querySelector('[data-program-rest-review]')&&orderHost.querySelector('main')?.getAttribute('aria-busy')==='false','rest applied');
            const restSaved=await store.read(),restPlan=restSaved.plans.find(p=>p.id===orderPlan.id),restWeek=restPlan.weeks[0];
            check(restWeek.sessions[0].exercises[0].prescription.restSeconds===120&&restWeek.audit.workingSets===orderWeek.audit.workingSets&&restWeek.audit.days[0].seconds===orderWeek.audit.days[0].seconds+60&&same(restWeek.sessions[0].exercises[1],originalRows[1])&&same(restPlan.weeks[1],orderPlan.weeks[1])&&same(restSaved.coachingReceipts,undone.coachingReceipts)&&same(restSaved.finishedWorkouts,undone.finishedWorkouts),'exact reviewed rest and independent dose/time audit');
            (await waitOrder(()=>orderButton('Undo last settings change'),'undo rest')).click();
            await waitOrder(()=>!orderButton('Undo last settings change')&&orderHost.querySelector('main')?.getAttribute('aria-busy')==='false','rest undone');
            check(same((await store.read()).plans.find(p=>p.id===orderPlan.id).weeks,orderPlan.weeks),'rest undo restores original prescriptions');
            restEditEvidence={review:true,cancel:true,applied:true,unchangedDose:true,addedSeconds:60,undo:true,historyUnchanged:true};
            const prescriptionBefore=await store.read(),prescriptionPlan=prescriptionBefore.plans.find(p=>p.id===orderPlan.id),baseRow=prescriptionPlan.weeks[0].sessions[0].exercises[0];
            const submitPrescription=async()=>{
                const panel=await waitOrder(()=>orderHost.querySelector('[data-program-prescription-editor]'),'manual prescription editor');
                check(orderHost.querySelectorAll('[data-program-prescription-editor]').length===1,'single live prescription editor');panel.open=true;
                const form=await waitOrder(()=>{const f=panel.querySelector('[data-program-prescription-slot="'+baseRow.slotId+'"]');return f?.querySelector('button[type="submit"]:not(:disabled)')?f:null;},'enabled prescription form');
                form.elements.repMin.value='10';form.elements.repMax.value='12';form.elements.rir.value='1';
                check(form.checkValidity()&&new FormData(form).get('repMax')==='12','exact valid manual prescription form');
                form.querySelector('button[type="submit"]').click();
                await waitOrder(()=>orderHost.querySelector('[data-program-prescription-review]'),'program prescription review');
            };
            await submitPrescription();check(same(prescriptionBefore,await store.read()),'manual prescription review is read only');
            (await waitOrder(()=>orderButton('Cancel review'),'cancel prescription review')).click();
            await waitOrder(()=>!orderHost.querySelector('[data-program-prescription-review]')&&orderHost.querySelector('main')?.getAttribute('aria-busy')==='false','prescription cancelled');
            check(same(prescriptionBefore,await store.read()),'prescription cancel is read only');
            await submitPrescription();(await waitOrder(()=>orderButton('Apply reviewed settings'),'apply prescription')).click();
            await waitOrder(()=>orderButton('Undo last settings change')&&!orderHost.querySelector('[data-program-prescription-review]')&&orderHost.querySelector('main')?.getAttribute('aria-busy')==='false','prescription applied');
            const manualSaved=await store.read(),manualPlan=manualSaved.plans.find(p=>p.id===orderPlan.id),manualRow=manualPlan.weeks[0].sessions[0].exercises[0];
            check(same(manualRow.prescription.reps,[10,12])&&manualRow.prescription.rir===1&&manualRow.prescription.progressionMethod===baseRow.prescription.progressionMethod&&
                manualRow.sets===baseRow.sets&&manualRow.userOwned===true&&same(manualPlan.weeks[1],prescriptionPlan.weeks[1])&&
                same(manualSaved.finishedWorkouts,prescriptionBefore.finishedWorkouts)&&same(manualSaved.coachingReceipts,prescriptionBefore.coachingReceipts),'exact reviewed prescription and protected history');
            (await waitOrder(()=>orderButton('Undo last settings change'),'undo prescription')).click();
            await waitOrder(()=>!orderButton('Undo last settings change')&&orderHost.querySelector('main')?.getAttribute('aria-busy')==='false','prescription undone');
            check(same((await store.read()).plans.find(p=>p.id===orderPlan.id).weeks,prescriptionPlan.weeks),'prescription undo restores original bytes');
            manualPrescriptionEvidence={review:true,cancel:true,applied:true,reps:[10,12],rir:1,progressionUnchanged:true,historyUnchanged:true,undo:true};
            const methodBefore=await store.read(),methodPlan=methodBefore.plans.find(p=>p.id===orderPlan.id),methodRow=methodPlan.weeks[0].sessions[0].exercises[0];
            const submitMethod=async()=>{
                const panel=await waitOrder(()=>orderHost.querySelector('[data-program-prescription-editor]'),'progression editor');panel.open=true;
                const f=await waitOrder(()=>panel.querySelector('[data-program-prescription-slot="'+methodRow.slotId+'"]'),'progression form');
                f.elements.method.value='dynamic';
                check(f.checkValidity()&&new FormData(f).get('method')==='dynamic','exact method choice');
                f.querySelector('button[type="submit"]').click();
                await waitOrder(()=>orderHost.querySelector('[data-reviewed-progression-method]'),'reviewed method');
            };
            await submitMethod();check(same(methodBefore,await store.read()),'progression review read only');
            (await waitOrder(()=>orderButton('Cancel review'),'cancel method')).click();
            await waitOrder(()=>!orderHost.querySelector('[data-reviewed-progression-method]')&&orderHost.querySelector('main')?.getAttribute('aria-busy')==='false','cancelled method');
            check(same(methodBefore,await store.read()),'method cancel read only');
            await submitMethod();(await waitOrder(()=>orderButton('Apply reviewed settings'),'apply method')).click();
            await waitOrder(()=>orderButton('Undo last settings change')&&!orderHost.querySelector('[data-reviewed-progression-method]')&&orderHost.querySelector('main')?.getAttribute('aria-busy')==='false','method applied');
            const methodAfter=await store.read(),changedPlan=methodAfter.plans.find(p=>p.id===orderPlan.id),changedRow=changedPlan.weeks[0].sessions[0].exercises[0];
            const expectedMethod=structuredClone(methodRow.prescription);expectedMethod.progressionMethod='dynamic';
            expectedMethod.progressionSelection={status:'method_selected',method:'dynamic',source:'manual',reason:'EXPLICIT_METHOD_RETAINED'};expectedMethod.loadingMode='external_load';
            check(same(changedRow.prescription,expectedMethod)&&changedRow.sets===methodRow.sets&&same(changedPlan.weeks[0].audit,methodPlan.weeks[0].audit)&&
                same(changedPlan.weeks[1],methodPlan.weeks[1])&&same(methodAfter.coachingReceipts,methodBefore.coachingReceipts)&&same(methodAfter.finishedWorkouts,methodBefore.finishedWorkouts),'method only, exact other bytes');
            (await waitOrder(()=>orderButton('Undo last settings change'),'undo method')).click();
            await waitOrder(()=>!orderButton('Undo last settings change')&&orderHost.querySelector('main')?.getAttribute('aria-busy')==='false','method undone');
            check(same((await store.read()).plans.find(p=>p.id===orderPlan.id).weeks,methodPlan.weeks),'method undo restores exact weeks');
            progressionMethodEvidence={review:true,cancel:true,applied:true,method:'dynamic',unchangedDose:true,historyUnchanged:true,undo:true};

            // Use the same program and actual Settings route; no test-only
            // controls. Save permissions without touching executable weeks.
            await (await import('/rewrite-engine/browser-ui-navigation-pilot.mjs')).navigateTrainingPage(document,'Settings');
            (await waitOrder(()=>orderHost.querySelector('[data-settings-directory-key="workout"]:not(:disabled)'),'workout settings directory row')).click();
            await waitOrder(()=>orderHost.querySelector('[data-rewrite-workout-preferences]'),'workout settings destination');
            const permissionsBefore=await store.read(),permissionsPlan=permissionsBefore.plans.find(p=>p.id===orderPlan.id);
            const submitPermissions=async()=>{
                const f=await waitOrder(()=>orderHost.querySelector('[data-workout-review-preferences]'),'workout permissions form');
                for(const key of ['liveAdjustmentEnabled','adaptiveRestEnabled'])if(!f.elements[key].checked)f.elements[key].click();
                await waitOrder(()=>f.querySelector('button[type="submit"]:not(:disabled)'),'enabled permissions review');
                f.querySelector('button[type="submit"]').click();
                await waitOrder(()=>orderHost.querySelector('[data-workout-permissions-review]'),'reviewed permissions');
            };
            await submitPermissions();check(same(permissionsBefore,await store.read()),'permissions review read only');
            (await waitOrder(()=>orderButton('Cancel review'),'cancel permissions')).click();
            await waitOrder(()=>!orderHost.querySelector('[data-workout-permissions-review]')&&orderHost.querySelector('main')?.getAttribute('aria-busy')==='false','cancelled permissions');
            check(same(permissionsBefore,await store.read()),'cancel permissions read only');
            await submitPermissions();(await waitOrder(()=>orderButton('Apply reviewed settings'),'apply permissions')).click();
            await waitOrder(()=>orderButton('Undo last settings change')&&!orderHost.querySelector('[data-workout-permissions-review]')&&orderHost.querySelector('main')?.getAttribute('aria-busy')==='false','permissions applied');
            const permissionsAfter=await store.read(),updatedPermissions=permissionsAfter.plans.find(p=>p.id===orderPlan.id);
            check(updatedPermissions.preferences.liveAdjustmentEnabled===true&&updatedPermissions.preferences.adaptiveRestEnabled===true&&
                same(updatedPermissions.weeks,permissionsPlan.weeks)&&same(updatedPermissions.calendar,permissionsPlan.calendar)&&
                updatedPermissions.constructionRecipe.executionFingerprint===permissionsPlan.constructionRecipe.executionFingerprint&&
                same(permissionsAfter.coachingReceipts,permissionsBefore.coachingReceipts)&&same(permissionsAfter.finishedWorkouts,permissionsBefore.finishedWorkouts),'permissions metadata only');
            (await waitOrder(()=>orderButton('Undo last settings change'),'undo permissions')).click();
            await waitOrder(()=>!orderButton('Undo last settings change')&&orderHost.querySelector('main')?.getAttribute('aria-busy')==='false','permissions undone');
            const permissionsUndo=(await store.read()).plans.find(p=>p.id===orderPlan.id);
            check(same(permissionsUndo.preferences,permissionsPlan.preferences)&&same(permissionsUndo.weeks,permissionsPlan.weeks)&&same(permissionsUndo.constructionRecipe,permissionsPlan.constructionRecipe),'undo permissions restores source');
            workoutPermissionsEvidence={review:true,cancel:true,applied:true,undo:true,historyUnchanged:true,recipeUnchanged:true};


        }finally{orderRoot.unmount();orderHost.remove();}
        let liveAdditionEvidence,customAdditionEvidence;
        for(const customCase of [false,true]){
        // Independent ordinary workout with a distinct registered movement,
        // exact stock and space inside the actual saved session audit.
        const fixtureId=customCase?'browser-custom-add':'browser-live-add',exerciseId=customCase?'custom:browser-curl':'db_curl',variant=customCase?'custom-db-a':'live-db-a';
        const priorState=await store.read(),latest=Math.max(...priorState.coachingReceipts.map(r=>r.completedAt));
        const addDate=customCase?new Date((Math.floor(latest/86400000)+1)*86400000).toISOString().slice(0,10):today;
        if(customCase){const value={exerciseId,name:'Personal dumbbell curl',baseExerciseId:'db_curl',notes:'Exact custom setup',archived:false};
            const preview=await controller.reviewProfileChange({workspaceRevision:priorState.revision,id:'custom-add-definition',type:'custom_exercise',at:Date.parse(addDate+'T12:00Z'),previousEventId:null,value});
            check(preview.status==='profile_change_review','custom reference review '+JSON.stringify(preview));
            check((await controller.saveProfileEvent(preview.proposal.request)).status==='profile_event_ready','custom reference saved');}
        const addGym=await controller.readGyms(),addGyms=structuredClone(addGym.registry.gyms),gAdd=addGyms.find(g=>g.id==='g');
        if(!gAdd.equipment.includes('dumbbell'))gAdd.equipment.push('dumbbell');
        if(!customCase)gAdd.stocks.push({id:'live-db-stock',label:'Live DB stock',inventory:{kind:'exact',unit:'lb',loads:[20,25,30]}});
        gAdd.movements.push({exerciseId,defaultId:variant,variants:[{id:variant,label:customCase?'Custom Dumbbell A':'Dumbbell A',active:true,stockId:'live-db-stock',attachments:['none'],defaultAttachmentId:'none'}]});
        const addGymReq={operationId:fixtureId+'-gym',expectedWorkspaceRevision:addGym.workspaceRevision,expectedRegistryRevision:addGym.registry.revision,defaultGymId:'g',gyms:addGyms};
        const addGymReview=await controller.reviewGyms(addGymReq);check(addGymReview.status==='gym_registry_review',JSON.stringify(addGymReview));
        check((await controller.saveGyms({request:addGymReq,review:addGymReview,approval:{accepted:true,fingerprint:addGymReview.approvalFingerprint}})).status==='gym_registry_update_ready','live addition gym saved');
        const addConstruction=structuredClone(construction);addConstruction.input.equipment.push('dumbbell');addConstruction.input.phases[0].weeks=1;
        const addBase=await store.read(),addCreate=await controller.reviewPlan({operation:'create_program',expectedWorkspaceRevision:addBase.revision,targetPolicyVersion:'rewrite-v1',
            newPlanId:fixtureId,preferences:addConstruction.preferences,construction:addConstruction,calendar:{},recordConstructionRecipe:true});
        check(addCreate.status==='operation_review',JSON.stringify(addCreate));check((await controller.acceptPlan(addCreate,{accepted:true,fingerprint:addCreate.approvalFingerprint},fixtureId+'-create')).status==='transaction_committed','live addition fixture saved');
        let addState=await store.read(),addPlan=addState.plans.find(p=>p.id===fixtureId);
        const issuanceOriginal=structuredClone(addPlan);
        const issuancePermissions=await controller.reviewPlan({operation:'configure_workout_reviews',expectedWorkspaceRevision:addState.revision,sourcePlanId:addPlan.id,
            expectedPlanRevision:addPlan.revision,targetPolicyVersion:addPlan.policyVersion,workoutReviews:{liveAdjustmentEnabled:true,adaptiveRestEnabled:true}});
        check(issuancePermissions.status==='operation_review','actual issuance permission review '+JSON.stringify(issuancePermissions));
        check((await controller.acceptPlan(issuancePermissions,{accepted:true,fingerprint:issuancePermissions.approvalFingerprint},fixtureId+'-permissions')).status==='transaction_committed','actual issuance permissions applied');
        addState=await store.read();addPlan=addState.plans.find(p=>p.id===fixtureId);
        check(same(addPlan.weeks,issuanceOriginal.weeks),'future issuance source prescriptions unchanged');
        const addDay=calendarToday(addPlan,addDate).next,addBound=await controller.reviewGymBinding({slotId:addPlan.weeks[0].sessions[0].exercises[0].slotId,exerciseId:'overhead_cable_triceps'});
        let addClock={timebaseId:fixtureId,wallMs:Date.parse(addDate+'T20:00Z'),elapsedMs:0};
        const addStart={expectedWorkspaceRevision:addState.revision,expectedPlanRevision:addPlan.revision,planId:addPlan.id,sessionId:addDay.id,
            workoutId:fixtureId+'-workout',today:addDate,issuedAt:addClock.wallMs,clockSample:addClock,equipment:[{...addBound.binding,calibrationLoad:40}]};
        check((await controller.reviewStart(addStart)).status==='workout_start_review','live addition real start review');
        check((await controller.start(addStart)).status==='training_ready','live addition real workout started');
        addState=await store.read();
        const issuedPermission=addState.activeWorkout.issuance.exercises[0];
        check(issuedPermission.livePolicy?.enabled===true&&issuedPermission.livePolicy.adaptiveRest===true&&issuedPermission.progressionContext.method===issuanceOriginal.weeks[0].sessions[0].exercises[0].prescription.progressionMethod&&
            same(addState.plans.find(p=>p.id===addPlan.id).weeks[0].sessions,issuanceOriginal.weeks[0].sessions),'edited permissions actually reach eligible issued workout with unchanged source prescriptions');
        workoutPermissionsEvidence.eligibleIssuance=true;
        const addOriginal=structuredClone(addState),addChoice={exerciseId,gymId:'g',equipmentInstanceId:variant,attachmentId:'none',unit:'lb',load:25,sets:2,reps:12,rir:2,restSeconds:90};
        const directAddition=choice=>controller.reviewLiveExerciseAddition({expectedWorkspaceRevision:addState.revision,expectedRevision:addState.activeWorkout.revision,choice:{...choice,slotId:'live-add:direct-fixture'}});
        check((await directAddition({...addChoice,load:26})).reason==='LIVE_ADDITION_EXACT_STOCK_REQUIRED','forged load refused');
        check((await directAddition({...addChoice,attachmentId:'wrong'})).reason==='LIVE_ADDITION_CATALOG_OR_SCOPE_REFUSED','wrong attachment refused');
        const directReview=await directAddition(addChoice);check(directReview.status==='live_exercise_addition_review','exact live addition authority '+JSON.stringify(directReview));
        const badReview=structuredClone(directReview);badReview.audit.afterSeconds++;
        const badEvent=await controller.event({expectedWorkspaceRevision:addState.revision,today:addDate,clockSample:addClock,event:{id:fixtureId+'-forged',workoutId:addState.activeWorkout.workoutId,
            expectedRevision:addState.activeWorkout.revision,at:addClock.wallMs,type:'add_live_exercise',review:badReview,approved:true}});
        check(badEvent.reason==='EXACT_LIVE_ADDITION_APPROVAL_REQUIRED'&&same(addOriginal,await store.read()),'forged review refused with no write '+JSON.stringify(badEvent));
        const makeAddSession=()=>createTrainingScreenSession(controller,{today:()=>addDate,clock:()=>addClock,newId:()=> fixtureId+'-ui-'+(++visualIds)});
        let additionSession=makeAddSession();await additionSession.select(addPlan.id);
        const additionHost=document.createElement('div');document.body.append(additionHost);const additionRoot=createRoot(additionHost);
        const waitAdd=async(fn,msg)=>{const until=globalThis.performance.now()+10000;while(globalThis.performance.now()<until){const v=fn();if(v)return v;await new Promise(r=>setTimeout(r,20));}throw Error(msg+' '+additionHost.innerText.slice(-6000));};
        const additionButton=t=>[...additionHost.querySelectorAll('button')].find(b=>b.textContent===t&&!b.disabled);
        let addedSlot;
        try{
            additionRoot.render(createElement(RewriteTrainingScreen,{session:additionSession}));
            const resume=await waitAdd(()=>additionButton('Resume workout')||additionHost.querySelector('[data-live-addition-open]'),'active addition screen');if(resume.textContent==='Resume workout')resume.click();
            (await waitAdd(()=>additionHost.querySelector('[data-live-addition-open]:not(:disabled)'),'open add exercise')).click();
            // A dashboard may be rendered by the command callback before
            // its final screen refresh settles. A disabled native form
            // cannot accept the real click; await the interactive state.
            const additionSettled=()=>additionHost.querySelector('main')?.getAttribute('aria-busy')==='false';
            const select=await waitAdd(()=>additionSettled()&&additionHost.querySelector('[data-live-addition-option]:not(:disabled)'),'exact enabled addition options');
            const option=[...select.options].find(o=>o.textContent.includes(customCase?'Personal dumbbell curl':'Dumbbell Curl')&&o.textContent.includes(customCase?'Custom Dumbbell A':'Dumbbell A'));
            check(!!option,'registered distinct movement option');
            select.value=option.value;select.dispatchEvent(new Event('change',{bubbles:true}));
            const submit=async()=>{
                const form=await waitAdd(()=>{
                    const candidate=additionHost.querySelector('[data-live-addition-form]');
                    return additionSettled()&&candidate&&candidate.querySelector('button[type="submit"]:not(:disabled)')&&
                        [...candidate.elements].filter(x=>x.name).every(x=>!x.disabled)?candidate:null;
                },'enabled addition form');
                form.elements.load.value='25';form.elements.reps.value='12';form.elements.rir.value='2';
                check(form.checkValidity()&&form.elements.load.value==='25'&&form.elements.reps.value==='12'&&form.elements.rir.value==='2','exact addition form valid');
                form.querySelector('button[type="submit"]').click();
                await waitAdd(()=>additionHost.querySelector('[data-live-addition-review]'),'addition review');
                await waitAdd(additionSettled,'addition review command settled');
            };
            await submit();check(same(addOriginal,await store.read()),'addition preview read only');
            (await waitAdd(()=>additionButton('Cancel addition review'),'cancel addition review')).click();await waitAdd(()=>!additionHost.querySelector('[data-live-addition-review]')&&additionHost.querySelector('main')?.getAttribute('aria-busy')==='false','addition cancelled');
            check(same(addOriginal,await store.read()),'addition cancel read only');
            await submit();(await waitAdd(()=>additionButton('Add reviewed exercise'),'confirm addition')).click();
            await waitAdd(()=>additionHost.querySelector('[data-live-added-exercise]')&&additionHost.querySelector('main')?.getAttribute('aria-busy')==='false','live addition displayed');
            addState=await store.read();const added=addState.activeWorkout.liveAddedExercises[0];addedSlot=added.identity.slotId;
            check(added.identity.equipmentInstanceId===variant&&added.identity.attachmentId==='none'&&added.targets.length===2&&
                same(addState.activeWorkout.issuance,addOriginal.activeWorkout.issuance)&&same(addState.activeWorkout.rows.filter(r=>!r.liveAddition),addOriginal.activeWorkout.rows)&&
                same(addState.plans,addOriginal.plans)&&same(addState.coachingReceipts,addOriginal.coachingReceipts)&&same(addState.finishedWorkouts,addOriginal.finishedWorkouts)&&
                same(addState.activeWorkout.timer,addOriginal.activeWorkout.timer),'add preserves exact issuance, plan, rows, timer and history');
        }finally{additionRoot.unmount();additionHost.remove();}
        const addedSnapshot=await store.read();store.close();store=await open();controller=createBrowserTrainingController(store);
        check(same(addedSnapshot,await store.read()),'added exercise cold store recovery');
        additionSession=makeAddSession();const additionRecovered=await additionSession.read();
        check(additionRecovered.view.activeWorkout.rows.filter(r=>r.liveAddition).length===2&&same(additionRecovered.view.activeWorkout,addedSnapshot.activeWorkout),'cold replay of added rows');
        for(const r of additionRecovered.view.activeWorkout.rows){
            addState=await store.read();addClock={...addClock,wallMs:addClock.wallMs+1000,elapsedMs:addClock.elapsedMs+1000};
            const logged=await additionSession.event({workspaceRevision:addState.revision,workoutRevision:addState.activeWorkout.revision,type:'complete',rowId:r.id,
                actual:{load:r.target.load,reps:r.target.reps,rir:r.target.rir,unit:r.target.unit}});
            check(logged.status==='training_ready','actual added workout row '+JSON.stringify(logged).slice(0,1500));
        }
        addState=await store.read();addClock={...addClock,wallMs:addClock.wallMs+1000,elapsedMs:addClock.elapsedMs+1000};
        const finishedAddition=await additionSession.event({workspaceRevision:addState.revision,workoutRevision:addState.activeWorkout.revision,type:'finish'});
        check(finishedAddition.status==='training_ready'&&finishedAddition.reason==='WORKOUT_COMPLETED','live addition workout completed');
        const finishedState=await store.read(),addedReceipt=finishedState.coachingReceipts.find(r=>r.workoutId===fixtureId+'-workout'&&r.identity.slotId===addedSlot);
        check(addedReceipt?.liveAddition===true&&addedReceipt.identity.equipmentInstanceId===variant&&addedReceipt.plannedWorkingSets===2&&addedReceipt.progressionContext===undefined&&
            addedReceipt.sets.every(r=>r.status==='performed'&&r.load===25&&r.nonComparable===true)&&
            same(finishedState.coachingReceipts.slice(0,addOriginal.coachingReceipts.length),addOriginal.coachingReceipts),'independent actual manual receipt and protected earlier receipts');
        const completedPlan=finishedState.plans.find(p=>p.id===addPlan.id);
        check(same(completedPlan.weeks[0].sessions,addPlan.weeks[0].sessions),'finish does not add exercise to the saved program');
        const evidence={review:true,cancel:true,added:true,stockRefused:true,scopeRefused:true,forgedRefused:true,coldRecovery:true,
            receipt:true,sets:2,load:25,unit:'lb',planUnchanged:true,earlierHistoryUnchanged:true};
        if(customCase){const snapshot=finishedState.finishedWorkouts.find(x=>x.workoutId===fixtureId+'-workout'),entry=snapshot.liveAddedExercises[0].customCatalog;
            check(entry?.entry.id===exerciseId&&entry.definition.baseExerciseId==='db_curl'&&addedReceipt.identity.exerciseId===exerciseId,'custom catalog snapshot and independent receipt');
            const volume=await controller.readPerformanceDashboard({volumeAsOf:addClock.wallMs,catalog:EXERCISES});
            check(volume.loggedVolume?.status==='ready'&&volume.loggedVolume.direct.some(x=>x.id==='direct.biceps'&&x.sets>=2),'custom verified volume projection');
            const scope=JSON.stringify([exerciseId,'g',variant,'none','lb']),records=await controller.readPerformanceDashboard({scope});
            check(records.status==='performance_dashboard_ready'&&records.selected?.id===scope&&records.records.heaviestLoad?.value===2500&&records.records.heaviestLoad?.workoutId===fixtureId+'-workout'&&records.records.workingSets?.value===2,'custom exact performance scope (hundredths of receipt unit) '+JSON.stringify({selected:records.selected,records:records.records,reason:records.reason}));
            check(records.selected.exerciseName==='Personal dumbbell curl'&&records.selected.customArchived===false,'custom current name in exact performance scope');
            const {reviewCustomLiveAdditionReference}=await import('/rewrite-engine/scheduled-workout.mjs');
            const exactScope={exerciseId,gymId:'g',equipmentInstanceId:variant,attachmentId:'none',unit:'lb'};
            const priorActual=reviewCustomLiveAdditionReference(finishedState,exactScope,addClock.wallMs);
            check(priorActual.status==='reference_ready'&&priorActual.receiptId===addedReceipt.receiptId&&priorActual.workoutId===snapshot.workoutId&&priorActual.mayAutoApply===false&&priorActual.sets.length===2&&priorActual.sets.every(x=>x.load===25&&x.reps===12&&x.rir===2),'exact manual prior actual reference '+JSON.stringify(priorActual));
            for(const other of [{...exactScope,equipmentInstanceId:'other-machine'},{...exactScope,attachmentId:'other'},{...exactScope,unit:'kg'},{...exactScope,gymId:'other-gym'}])
                check(reviewCustomLiveAdditionReference(finishedState,other,addClock.wallMs).status==='no_verified_reference','no cross-equipment reference');
            const forgedHistory=structuredClone(finishedState);
            forgedHistory.coachingReceipts.find(r=>r.receiptId===addedReceipt.receiptId).sets[0].load=30;
            check(reviewCustomLiveAdditionReference(forgedHistory,exactScope,addClock.wallMs).status==='unavailable','forged reference refused');
            const originalHistory=await controller.readHistory({filter:{planId:fixtureId}});
            check(originalHistory.status==='training_history_ready'&&originalHistory.workouts[0].customExerciseNames[addedSlot]==='Personal dumbbell curl','completed history uses issued snapshot name');
            let profileState=finishedState,previous=entry.definition.eventId;
            for(const [suffix,name,archived] of [['rename','Renamed personal curl',false],['archive','Renamed personal curl',true]]){
                addClock={...addClock,wallMs:addClock.wallMs+1000,elapsedMs:addClock.elapsedMs+1000};
                const preview=await controller.reviewProfileChange({workspaceRevision:profileState.revision,id:fixtureId+'-'+suffix,at:addClock.wallMs,type:'custom_exercise',previousEventId:previous,value:{exerciseId,name,baseExerciseId:'db_curl',notes:'Exact custom setup',archived}});
                check(preview.status==='profile_change_review','custom history lifecycle review '+JSON.stringify(preview));
                check((await controller.saveProfileEvent(preview.proposal.request)).status==='profile_event_ready','custom history lifecycle commit');
                profileState=await store.read();previous=preview.proposal.request.event.id;
                const renamed=await controller.readPerformanceDashboard({scope,volumeAsOf:addClock.wallMs,catalog:EXERCISES});
                check(renamed.selected?.id===scope&&renamed.selected.exerciseName===name&&renamed.selected.customArchived===archived&&same(renamed.records,records.records)&&same(renamed.loggedVolume,volume.loggedVolume),'rename/archive preserves scoped actual records and dose');
                const historical=await controller.readHistory({filter:{planId:fixtureId}});
                check(same(historical.workouts,originalHistory.workouts),'rename/archive preserves executed snapshot display');
                const gymView=await controller.readGyms();
                check(gymView.customMovementNames.some(x=>x.id===exerciseId&&x.name===name&&x.archived===archived)&&gymView.customMovements.some(x=>x.id===exerciseId)===!archived,'archive hides new equipment registration only');
                check(same(profileState.plans,finishedState.plans)&&same(profileState.finishedWorkouts,finishedState.finishedWorkouts)&&same(profileState.coachingReceipts,finishedState.coachingReceipts)&&same(profileState.gymRegistry,finishedState.gymRegistry),'custom rename/archive preserves all training and gym records');
            }
            const historyHost=document.createElement('div');document.body.append(historyHost);const historyRoot=createRoot(historyHost);
            const historyWait=async(fn,msg)=>{const until=globalThis.performance.now()+10000;while(globalThis.performance.now()<until){const v=fn();if(v)return v;await new Promise(r=>setTimeout(r,20));}throw Error(msg+' '+historyHost.innerText.slice(-5000));};
            try{
                const historySession=makeAddSession();await historySession.select(fixtureId);
                const selectedWorkspace=await store.read();
                check(selectedWorkspace.selectedTrainingPlanId===fixtureId&&same(selectedWorkspace.plans,profileState.plans)&&same(selectedWorkspace.finishedWorkouts,profileState.finishedWorkouts)&&same(selectedWorkspace.coachingReceipts,profileState.coachingReceipts)&&same(selectedWorkspace.profileEvents,profileState.profileEvents)&&same(selectedWorkspace.gymRegistry,profileState.gymRegistry),'explicit selection changes presentation only');
                historyRoot.render(createElement(RewriteTrainingScreen,{session:historySession}));
                await historyWait(()=>historyHost.querySelector('main')?.getAttribute('aria-busy')==='false','custom history mounted');
                await (await import('/rewrite-engine/browser-ui-navigation-pilot.mjs')).navigateTrainingPage(document,'Progress');
                const select=await historyWait(()=>historyHost.querySelector('[data-performance-scope]:not(:disabled)'),'custom Progress scope');
                check([...select.options].some(o=>o.value===scope&&o.textContent.includes('Renamed personal curl (archived)')),'archived custom scope visible by current name');
                Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(select,scope);select.dispatchEvent(new Event('change',{bubbles:true}));
                await historyWait(()=>historyHost.querySelector('[data-performance-scope]')?.value===scope&&historyHost.querySelector('[data-performance-metric="heaviestLoad"]'),'custom record visible');
                const search=historyHost.querySelector('[data-performance-scope-search] input');
                Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(search,'Renamed personal curl');search.dispatchEvent(new Event('input',{bubbles:true}));
                await historyWait(()=>historyHost.querySelector('[data-performance-search-count="1"]'),'custom current name searchable');
                check(same(selectedWorkspace,await store.read()),'custom progress selection and search read only');
                await (await import('/rewrite-engine/browser-ui-navigation-pilot.mjs')).navigateTrainingPage(document,'History');
                const moveFilter=await historyWait(()=>historyHost.querySelector('[data-history-exercise-filter]:not(:disabled)'),'historical personal movement filter');
                check([...moveFilter.options].some(o=>o.value===exerciseId&&o.textContent==='Personal dumbbell curl'),'archived personal movement filter retains actual snapshot name');
                Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(moveFilter,exerciseId);
                moveFilter.dispatchEvent(new Event('change',{bubbles:true}));
                (await historyWait(()=>[...historyHost.querySelectorAll('button')].find(b=>b.textContent==='Apply history filters'&&!b.disabled),'apply archived movement filter')).click();
                await historyWait(()=>historyHost.querySelector('[data-history-match-count="1"]')&&historyHost.querySelector('main')?.getAttribute('aria-busy')==='false'&&historyHost.querySelector('[data-history-workout="'+snapshot.workoutId+'"]'),'actual personal historical workout');
                check(historyHost.querySelector('[data-history-workout="'+snapshot.workoutId+'"]').querySelectorAll('[data-history-row]').length===snapshot.rows.length&&
                    [...historyHost.querySelectorAll('[data-history-row] h4')].some(e=>e.textContent.includes('Personal dumbbell curl'))&&
                    same(selectedWorkspace,await store.read()),'personal historical filter retains all rows, historical names and exact workspace');
                await (await import('/rewrite-engine/browser-ui-navigation-pilot.mjs')).navigateTrainingPage(document,'Exercises');
                const catalogFilter=await historyWait(()=>historyHost.querySelector('[data-library-saved-filters] select:not(:disabled)'),'personal catalog filters');
                check(![...historyHost.querySelectorAll('[data-exercise-id]')].some(e=>e.dataset.exerciseId===exerciseId),'archived personal exercise excluded from default catalog');
                Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(catalogFilter,'archived_personal');catalogFilter.dispatchEvent(new Event('change',{bubbles:true}));
                const personalRow=await historyWait(()=>[...historyHost.querySelectorAll('[data-exercise-id]')].find(e=>e.dataset.exerciseId===exerciseId),'archived personal catalog row');
                check(personalRow.textContent.includes('Renamed personal curl'),'current personal name in main catalog');
                personalRow.click();
                await historyWait(()=>historyHost.querySelector('[data-library-personal-detail]')?.textContent.includes('Archived personal exercise'),'archived personal detail');
                check(historyHost.querySelector('[data-library-personal-detail]').textContent.includes('Exact custom setup'),'personal setup notes');
                check(same(selectedWorkspace,await store.read()),'archived personal library discovery read only');
            }finally{historyRoot.unmount();historyHost.remove();}
            customAdditionEvidence={...evidence,customIdentity:true,catalogSnapshot:true,verifiedVolume:true,exactPerformance:true,currentName:true,archivedScope:true,immutableSnapshotName:true,searchable:true,exactPriorActual:true,forgedReferenceRefused:true,mainCatalogArchivedDetail:true,archivedHistoryFilter:true};
            console.log('M3E_CUSTOM_EXERCISE_EXECUTION',JSON.stringify(customAdditionEvidence));
        }else liveAdditionEvidence=evidence;
        }
        // Exercise personal replacement through the actual automatic builder
        // recipe and mounted Plan interface, with real IndexedDB commits.
        const personalId='custom:browser-automatic',personalPlanId='browser-personal-automatic';
        const personalBase=await store.read(),personalAt=Math.max(...personalBase.finishedWorkouts.map(x=>x.finishedAt))+86400000;
        const personalDate=new Date(personalAt).toISOString().slice(0,10);
        const personalCreate=await controller.reviewPlan({operation:'create_program',expectedWorkspaceRevision:personalBase.revision,
            targetPolicyVersion:'rewrite-v1',newPlanId:personalPlanId,preferences:automaticFixture.preferences,
            construction:automaticFixture,calendar:{mode:'flexible'},recordConstructionRecipe:true});
        check(personalCreate.status==='operation_review','personal automatic fixture '+JSON.stringify(personalCreate).slice(0,2000));
        check((await controller.acceptPlan(personalCreate,{accepted:true,fingerprint:personalCreate.approvalFingerprint},'personal-auto-create')).status==='transaction_committed','personal automatic plan saved');
        const originalPersonal=(await store.read()).plans.find(p=>p.id===personalPlanId),personalWeek=originalPersonal.weeks[0];
        const personalChoice=personalWeek.sessions.flatMap(s=>s.exercises.map(e=>({s,e}))).find(({s,e})=>{
            const def=EXERCISES.find(x=>x.id===e.exerciseId);
            return def?.flags?.compound===false&&!def.flags.barbell&&!def.flags.bodyweight&&e.prescription.role==='hypertrophy_isolation'&&
                originalPersonal.weeks.every(w=>w.phase==='hypertrophy_accumulation'&&w.sessions.find(x=>x.dayId===s.dayId)?.exercises.some(x=>x.slotId===e.slotId&&x.exerciseId===e.exerciseId&&x.sets>=2&&['double','dynamic'].includes(x.prescription.progressionMethod)&&!x.prescription.advancedTechnique&&!w.protectedSlotIds.includes(x.slotId)));
        });
        check(personalChoice,'actual automatic isolation slot required');
        const {s:personalDay,e:personalRow}=personalChoice,personalName='Personal automatic '+EXERCISES.find(e=>e.id===personalRow.exerciseId).name;
        const personalProfile=await controller.reviewProfileChange({workspaceRevision:(await store.read()).revision,id:'personal-auto-definition',type:'custom_exercise',at:personalAt,previousEventId:null,
            value:{exerciseId:personalId,name:personalName,baseExerciseId:personalRow.exerciseId,notes:'Exact machine',archived:false}});
        check(personalProfile.status==='profile_change_review','personal automatic definition review');
        check((await controller.saveProfileEvent(personalProfile.proposal.request)).status==='profile_event_ready','personal automatic definition saved');
        const personalGyms=await controller.readGyms(),personalRegistry=structuredClone(personalGyms.registry.gyms),pg=personalRegistry.find(g=>g.id==='g');
        pg.stocks.push({id:'personal-auto-stock',label:'Personal stock',inventory:{kind:'exact',unit:'lb',loads:[20,25,30]}});
        pg.movements.push({exerciseId:personalId,defaultId:'personal-auto-a',variants:[{id:'personal-auto-a',label:'Personal machine',active:true,stockId:'personal-auto-stock',attachments:['none'],defaultAttachmentId:'none'}]});
        const personalGymRequest={operationId:'personal-auto-gym',expectedWorkspaceRevision:personalGyms.workspaceRevision,expectedRegistryRevision:personalGyms.registry.revision,defaultGymId:'g',gyms:personalRegistry};
        const personalGymReview=await controller.reviewGyms(personalGymRequest);check(personalGymReview.status==='gym_registry_review',JSON.stringify(personalGymReview));
        check((await controller.saveGyms({request:personalGymRequest,review:personalGymReview,approval:{accepted:true,fingerprint:personalGymReview.approvalFingerprint}})).status==='gym_registry_update_ready','personal automatic stock saved');
        const personalSession=createTrainingScreenSession(controller,{today:()=>personalDate,clock:()=>({timebaseId:'personal-auto',wallMs:personalAt,elapsedMs:0}),newId:()=> 'personal-auto-ui-'+(++visualIds)});
        await personalSession.select(personalPlanId);
        const personalBefore=await store.read(),personalHost=document.createElement('div');document.body.append(personalHost);const personalRoot=createRoot(personalHost);
        const waitPersonal=async(fn,msg)=>{const until=globalThis.performance.now()+12000;while(globalThis.performance.now()<until){const x=fn();if(x)return x;await new Promise(r=>setTimeout(r,30));}throw Error(msg+' '+personalHost.innerText.slice(-6000));};
        const personalButton=title=>[...personalHost.querySelectorAll('button')].find(b=>b.textContent===title&&!b.disabled);
        let personalEvidence;
        try{
            personalRoot.render(createElement(RewriteTrainingScreen,{session:personalSession}));
            await (await import('/rewrite-engine/browser-ui-navigation-pilot.mjs')).navigateTrainingPage(document,'Plan');
            const personalSlot=()=>[...personalHost.querySelectorAll('[data-plan-slot]')].find(e=>e.dataset.planSlot===personalRow.slotId);
            (await waitPersonal(()=>[...personalSlot()?.querySelectorAll('button')??[]].find(b=>b.textContent==='Find alternatives'&&!b.disabled),'personal automatic alternatives')).click();
            const card=await waitPersonal(()=>[...personalHost.querySelectorAll('[data-alternative-id]')].find(e=>e.dataset.alternativeId===personalId),'personal automatic candidate');
            check(card.textContent.includes(personalName)&&card.textContent.includes('Registered equipment'),'personal name and exact stock visible');
            const choosePersonal=()=>card.querySelector('button:not(:disabled)');
            (await waitPersonal(choosePersonal,'review personal replacement')).click();
            await waitPersonal(()=>personalButton('Cancel replacement'),'personal replacement review');
            check(same(personalBefore,await store.read()),'personal automatic preview read only');
            personalButton('Cancel replacement').click();await waitPersonal(()=>!personalHost.querySelector('[data-swap-review]'),'personal replacement cancel');
            check(same(personalBefore,await store.read()),'personal replacement cancellation read only');
            (await waitPersonal(choosePersonal,'reopen personal replacement')).click();
            (await waitPersonal(()=>personalButton('Apply reviewed replacement'),'approve personal replacement')).click();
            await waitPersonal(()=>personalButton('Undo last plan change'),'personal replacement committed');
            const changed=await store.read(),plan=changed.plans.find(p=>p.id===personalPlanId);
            check(plan.customCatalogSnapshots?.[0]?.entry.name===personalName&&plan.weeks.every((w,i)=>w.audit.workingSets===originalPersonal.weeks[i].audit.workingSets&&w.sessions.find(s=>s.dayId===personalDay.dayId)?.exercises.find(e=>e.slotId===personalRow.slotId)?.exerciseId===personalId),'personal automatic exact dose and roster');
            check((await restoreSavedConstruction(plan,EXERCISES)).status==='saved_construction_ready','personal automatic recipe ready');
            check(same(changed.finishedWorkouts,personalBefore.finishedWorkouts)&&same(changed.coachingReceipts,personalBefore.coachingReceipts)&&same(changed.plans.filter(p=>p.id!==plan.id),personalBefore.plans.filter(p=>p.id!==plan.id)),'personal automatic history and unrelated plans protected');
            await waitPersonal(()=>personalHost.querySelector('[data-plan-session]')?.textContent.includes(personalName)||[...personalHost.querySelectorAll('[data-plan-session]')].some(x=>x.textContent.includes(personalName)),'personal name rendered in original Plan');
            await waitPersonal(()=>!personalHost.textContent.includes('Volume check unavailable')&&personalHost.textContent.includes(plan.weeks[0].audit.workingSets+' working sets'),'personal planned volume visible');
            const {projectOriginalWeekVolume}=await import('./original-plan-read-model.mjs');
            const {planCustomCatalog}=await import('./custom-exercise-catalog.mjs');
            const volume=projectOriginalWeekVolume(plan.weeks[0],planCustomCatalog(plan,EXERCISES));
            check(volume.status==='ready'&&volume.workingSets===plan.weeks[0].audit.workingSets,'personal exact selected week planned volume');
            const comparison=await controller.compareBlocks({planId:plan.id,catalog:EXERCISES,blockIds:[plan.weeks[0].blockId]});
            check(comparison.status==='plan_comparison_ready'&&comparison.weeks.every((w,i)=>w.planned.workingSets===plan.weeks[i].audit.workingSets),'personal exact block comparison '+JSON.stringify(comparison).slice(0,2000));
            (await waitPersonal(()=>personalButton('Undo last plan change'),'undo personal replacement')).click();
            await waitPersonal(()=>!personalButton('Undo last plan change')&&personalHost.querySelector('main')?.getAttribute('aria-busy')==='false','personal automatic undo');
            const restored=(await store.read()).plans.find(p=>p.id===personalPlanId);
            check(same({...restored,revision:originalPersonal.revision},originalPersonal),'personal automatic undo restores exact plan');
            personalEvidence={review:true,cancel:true,applied:true,undo:true,recipeReady:true,exactDose:true,historyUnchanged:true,nameVisible:true,volumeReady:true,comparisonReady:true,automatic:true,weeks:plan.weeks.length,sets:plan.weeks.map(w=>w.audit.workingSets)};
            console.log('M3E_PLANNED_CUSTOM_AUTOMATIC_REPLACEMENT',JSON.stringify(personalEvidence));
            // Reapply through the owned screen command, then exercise the
            // exact suffix operations on the already reviewed personal row.
            const restoredState=await store.read();
            const repeat=await personalSession.reviewSavedExerciseSwap({workspaceRevision:restoredState.revision,weekId:restored.weeks[0].id,dayId:personalDay.dayId,slotId:personalRow.slotId,exerciseId:personalId,gymId:'g'});
            check(repeat.status==='operation_review','personal reconstruction seed '+JSON.stringify(repeat).slice(0,5000));
            check((await personalSession.acceptPlanSettings({accepted:true,fingerprint:repeat.approvalFingerprint})).status==='transaction_committed','personal reconstruction seed committed');
            const commits=[];
            for(const operation of ['optimize','refresh']){
                const before=await store.read(),source=before.plans.find(p=>p.id===personalPlanId),suffix=source.weeks.at(-1),outside=source.weeks.slice(0,-1);
                const review=await personalSession.reviewReconstruction({workspaceRevision:before.revision,operation,fromWeekId:suffix.id});
                check(['operation_review','operation_unchanged'].includes(review.status),'personal scoped '+operation+' '+JSON.stringify(review).slice(0,12000));
                check(same(before,await store.read()),'personal scoped review read only');
                if(review.status==='operation_unchanged'){
                    commits.push({operation,week:suffix.absoluteWeek,unchanged:true});continue;
                }
                check(same(review.proposal.plan.weeks.slice(0,-1),outside),'personal exact reconstruction outside scope');
                const accepted=await personalSession.acceptPlanSettings({accepted:true,fingerprint:review.approvalFingerprint});
                check(accepted.status==='transaction_committed','personal scoped commit '+JSON.stringify(accepted).slice(0,3000));
                const saved=await store.read(),result=saved.plans.find(p=>p.id===personalPlanId);
                check(same(result.weeks,review.proposal.plan.weeks)&&same(result.weeks.slice(0,-1),outside)&&same(result.customCatalogSnapshots,source.customCatalogSnapshots)&&
                    result.weeks.every(w=>w.sessions.find(s=>s.dayId===personalDay.dayId)?.exercises.some(e=>e.slotId===personalRow.slotId&&e.exerciseId===personalId)&&w.protectedSlotIds.includes(personalRow.slotId))&&
                    (await restoreSavedConstruction(result,EXERCISES)).status==='saved_construction_ready'&&same(saved.finishedWorkouts,before.finishedWorkouts)&&same(saved.coachingReceipts,before.coachingReceipts)&&same(saved.plans.filter(p=>p.id!==personalPlanId),before.plans.filter(p=>p.id!==personalPlanId)),'personal protected roster, recipe, history and other plans preserved');
                const undo=await personalSession.undoPlanSettings({accepted:true,workspaceRevision:saved.revision});
                check(undo.status==='transaction_undone','personal scoped undo '+JSON.stringify(undo).slice(0,3000));
                const reverted=await store.read(),revertedPlan=reverted.plans.find(p=>p.id===personalPlanId);
                check(same({...revertedPlan,revision:source.revision},source)&&same(reverted.finishedWorkouts,before.finishedWorkouts)&&same(reverted.coachingReceipts,before.coachingReceipts),'personal scoped undo exact source and history');
                commits.push({operation,week:suffix.absoluteWeek,committed:true,undo:true,outsideUnchanged:true,recipeReady:true,historyUnchanged:true});
            }
            personalEvidence.reconstruction=commits;
            // Actual mounted fixed-program pair editor: choose a supported
            // personal pair from the existing reviewed rows, not new doses.
            const pairBefore=await store.read(),pairSource=pairBefore.plans.find(p=>p.id===personalPlanId);
            const pairWeek=pairSource.weeks[0],pairDay=pairWeek.sessions.find(d=>d.dayId===personalDay.dayId);
            const pairCatalog=planCustomCatalog(pairSource,EXERCISES);
            let partner=null;
            for(const candidate of pairDay.exercises.filter(e=>e.slotId!==personalRow.slotId&&e.prescription.role==='hypertrophy_isolation')){
                const probe=await controller.reviewPlan({operation:'edit_exercise_pair',expectedWorkspaceRevision:pairBefore.revision,
                    sourcePlanId:pairSource.id,expectedPlanRevision:pairSource.revision,targetPolicyVersion:pairSource.policyVersion,catalog:pairCatalog,
                    pairEdit:{action:'upsert',weekIds:[pairWeek.id],dayId:pairDay.dayId,groupId:'personal-pair-probe',kind:'ordered_sequence',optionIds:[personalRow.slotId,candidate.slotId]}});
                if(probe.status==='operation_review'){partner=candidate;break;}
            }
            check(partner&&same(pairBefore,await store.read()),'eligible personal fixed pair probe is read only');
            // The preceding suffix operations used the screen command adapter
            // directly, outside the mounted React run() state refresh. Prove
            // the selected durable plan, then reopen the actual screen so its
            // rendered roster comes from the new revision rather than stale
            // props from the earlier replacement undo.
            const pairRead=await personalSession.read();
            check(pairRead.status==='training_screen_ready'&&pairRead.selectedPlanId===pairSource.id&&
                pairRead.workspaceRevision===pairBefore.revision&&same(pairRead.view.plan,pairSource),
                'personal pairing reopened exact durable plan '+JSON.stringify({status:pairRead.status,selected:pairRead.selectedPlanId,revision:pairRead.workspaceRevision,expected:pairBefore.revision}));
            const priorMain=personalHost.querySelector('main');
            personalRoot.render(createElement(RewriteTrainingScreen,{key:'mounted-personal-pair',session:personalSession}));
            await waitPersonal(()=>personalHost.querySelector('main')!==priorMain&&personalHost.querySelector('main')?.getAttribute('aria-busy')==='false','fresh personal plan screen');
            await (await import('/rewrite-engine/browser-ui-navigation-pilot.mjs')).navigateTrainingPage(personalHost,'Program');
            const changePairSelect=(select,value)=>{
                Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(select,value);
                select.dispatchEvent(new Event('change',{bubbles:true}));
            };
            const weekSelect=await waitPersonal(()=>personalHost.querySelector('[data-program-edit-week]:not(:disabled)'),'personal pair week selector');
            if(weekSelect.value!==pairWeek.id)changePairSelect(weekSelect,pairWeek.id);
            const orderLabel=await waitPersonal(()=>[...personalHost.querySelectorAll('[data-program-order-slot]')].find(el=>el.dataset.programOrderSlot===personalRow.slotId),'personal order editor');
            check(orderLabel.textContent.includes(personalName)&&[...orderLabel.querySelectorAll('button')].every(b=>b.getAttribute('aria-label').includes(personalName)),
                'personal program order uses immutable plan exercise name');
            const pairEditor=await waitPersonal(()=>[...personalHost.querySelectorAll('[data-exercise-pair-editor]')].find(el=>el.querySelector('summary')?.textContent==='Edit exercise pairs · Week '+pairWeek.absoluteWeek),'personal fixed pair editor');
            pairEditor.open=true;
            const field=title=>[...personalHost.querySelectorAll('[data-exercise-pair-editor] label')].find(l=>l.firstChild?.textContent===title)?.querySelector('select');
            const workoutSelect=await waitPersonal(()=>field('Workout'),'pair workout selector');
            if(workoutSelect.value!==pairDay.dayId)changePairSelect(workoutSelect,pairDay.dayId);
            await waitPersonal(()=>[...field('First exercise')?.options??[]].some(o=>o.value===personalRow.slotId&&o.textContent.includes(personalName)),'personal name in pair member selector');
            changePairSelect(field('First exercise'),personalRow.slotId);
            await waitPersonal(()=>field('First exercise')?.value===personalRow.slotId,'first personal member selected');
            changePairSelect(field('Second exercise'),partner.slotId);
            await waitPersonal(()=>field('Second exercise')?.value===partner.slotId,'second personal member selected');
            changePairSelect(field('Scope'),'week');
            await waitPersonal(()=>field('Scope')?.value==='week','personal week scope selected');
            for(const key of ['management','week']){
                const target=personalHost.querySelector('[data-program-section="'+key+'"]');
                personalHost.querySelector('[data-program-section-link="'+key+'"]').click();
                await waitPersonal(()=>document.activeElement===target,'personal program section focus '+key);
            }
            check(pairEditor.open&&field('First exercise').value===personalRow.slotId&&field('Second exercise').value===partner.slotId&&field('Scope').value==='week'&&same(pairBefore,await store.read()),
                'actual pair form draft survives Program navigation');
            (await waitPersonal(()=>personalButton('Review pair change'),'personal fixed pair review button')).click();
            const pairReview=await waitPersonal(()=>personalHost.querySelector('[data-pair-edit-review]'),'mounted personal pair review');
            check(pairReview.textContent.includes(personalName)&&pairReview.textContent.includes('Reviewed order:')&&same(pairBefore,await store.read()),'personal pair reviewed name and read-only state');
            personalButton('Cancel review').click();
            await waitPersonal(()=>!personalHost.querySelector('[data-pair-edit-review]'),'personal pair review cancel');
            check(same(pairBefore,await store.read()),'personal pair cancellation read only');
            (await waitPersonal(()=>personalButton('Review pair change'),'reopen personal pair')).click();
            (await waitPersonal(()=>personalButton('Apply reviewed settings'),'approve personal pair')).click();
            await waitPersonal(()=>personalButton('Undo last settings change'),'personal pair committed');
            const pairSaved=await store.read(),paired=pairSaved.plans.find(p=>p.id===pairSource.id);
            const pairedDay=paired.weeks[0].sessions.find(d=>d.dayId===pairDay.dayId);
            check(pairedDay.executionGroups.some(g=>g.kind==='ordered_sequence'&&same(g.optionIds,[personalRow.slotId,partner.slotId]))&&
                paired.weeks[0].audit.workingSets===pairWeek.audit.workingSets&&same(paired.weeks.slice(1),pairSource.weeks.slice(1))&&
                same(pairSaved.finishedWorkouts,pairBefore.finishedWorkouts)&&same(pairSaved.coachingReceipts,pairBefore.coachingReceipts)&&
                same(pairSaved.plans.filter(p=>p.id!==pairSource.id),pairBefore.plans.filter(p=>p.id!==pairSource.id))&&
                (await restoreSavedConstruction(paired,EXERCISES)).status==='saved_construction_ready','mounted personal pair exact scope, dose, history and recipe');
            await (await import('/rewrite-engine/browser-ui-navigation-pilot.mjs')).navigateTrainingPage(personalHost,'Plan');
            await waitPersonal(()=>[...personalHost.querySelectorAll('[data-planned-pair]')].some(e=>e.textContent.includes(personalName)),'personal name in Plan pair summary');
            (await waitPersonal(()=>personalButton('Undo last plan change'),'undo personal pair')).click();
            await waitPersonal(()=>!personalButton('Undo last plan change')&&personalHost.querySelector('main')?.getAttribute('aria-busy')==='false','personal pair undone');
            const pairAfter=await store.read(),unpaired=pairAfter.plans.find(p=>p.id===pairSource.id);
            check(same({...unpaired,revision:pairSource.revision},pairSource)&&same(pairAfter.finishedWorkouts,pairBefore.finishedWorkouts)&&same(pairAfter.coachingReceipts,pairBefore.coachingReceipts),'personal pair exact undo');
            personalEvidence.mountedFixedPair={review:true,cancel:true,committed:true,undo:true,recipeReady:true,historyUnchanged:true,namesVisible:true,programOrderName:true,sectionDraftRetained:true,scope:'week'};
            console.log('M3E_MOUNTED_FIXED_PERSONAL_PAIR',JSON.stringify(personalEvidence.mountedFixedPair));

            console.log('M3E_PLANNED_CUSTOM_SCOPED_RECONSTRUCTION',JSON.stringify(commits));
            // Use the real builder with the same proven automatic intent.
            const draftChoices={name:'Personal builder cycle',operation:'create_cycle',preset:'auto_coach',goal:'manual',experience:automaticFixture.preferences.experience,
                volumeApproach:automaticFixture.preferences.volumeApproach,split:automaticFixture.preferences.split,count:automaticFixture.preferences.days,minutes:automaticFixture.preferences.minutes,
                barbellCap:automaticFixture.preferences.barbellCap,equipment:automaticFixture.preferences.equipment,musclePriorities:automaticFixture.preferences.musclePriorities,
                allowBodyweight:automaticFixture.preferences.allowBodyweight,allowTricepsOnLower:automaticFixture.preferences.allowTricepsOnLower,allowSupersets:false,includeWarmups:true,
                automaticPairing:'none',liveAdjustmentEnabled:false,adaptiveRestEnabled:false,scheduleMode:'flexible',strengthStyle:automaticFixture.preferences.strengthStyle,
                phases:automaticFixture.input.phases.map(p=>({phase:p.phase,weeks:p.weeks})),anchors:automaticFixture.preferences.anchors,excludedExerciseIds:automaticFixture.preferences.excludedExerciseIds};
            const {normalizeBuilderChoices}=await import('./browser-builder-choices.mjs');
            const normalized=normalizeBuilderChoices({...draftChoices,personalExerciseIds:[personalId]});
            check(normalized.status==='builder_ready','personal builder choices normalize');
            const builderBefore=await store.read(),builderSession=createTrainingScreenSession(controller,{today:()=>personalDate,clock:()=>({timebaseId:'personal-builder',wallMs:personalAt,elapsedMs:0}),newId:()=> 'personal-builder-ui-'+(++visualIds)});
            await builderSession.select(personalPlanId);
            const builderBase=await store.read();
            const builderReview=await builderSession.reviewCreatePlan({workspaceRevision:builderBase.revision,...normalized});
            check(builderReview.status==='operation_review','actual personal builder cycle review '+JSON.stringify(builderReview).slice(0,7000));
            const builderPlan=builderReview.proposal.plan;
            check(builderPlan.customCatalogSnapshots?.[0]?.entry.id===personalId&&builderPlan.weeks.every(w=>w.audit.status==='pass')&&
                builderPlan.weeks.some(w=>w.sessions.some(s=>s.exercises.some(e=>e.exerciseId===personalId&&w.protectedSlotIds.includes(e.slotId))))&&
                same(builderBase,await store.read()),'builder actual protected personal prescriptions and read-only review');
            const builderApplied=await builderSession.acceptPlanSettings({accepted:true,fingerprint:builderReview.approvalFingerprint});
            check(builderApplied.status==='transaction_committed','personal builder cycle committed '+JSON.stringify(builderApplied).slice(0,2500));
            const builderSaved=await store.read(),savedCycle=builderSaved.plans.find(p=>p.id===builderPlan.id);
            check((await restoreSavedConstruction(savedCycle,EXERCISES)).status==='saved_construction_ready'&&same(builderSaved.finishedWorkouts,builderBase.finishedWorkouts)&&same(builderSaved.coachingReceipts,builderBase.coachingReceipts),'personal builder cycle recipe and history');
            const builderUndo=await builderSession.undoPlanSettings({accepted:true,workspaceRevision:builderSaved.revision});
            check(builderUndo.status==='transaction_undone'&&same((await store.read()).plans,builderBase.plans),'personal builder cycle undo');
            personalEvidence.builder={review:true,applied:true,undo:true,recipeReady:true,historyUnchanged:true,weeks:builderPlan.weeks.length,sets:builderPlan.weeks.map(w=>w.audit.workingSets)};
            console.log('M3E_PLANNED_CUSTOM_BUILDER',JSON.stringify(personalEvidence.builder));
            // Use the real staged form for a separate, genuinely multi-block
            // cycle. The only seeded state is an ordinary editable draft.
            const {openBuilderDraftStore}=await import('./browser-builder-draft.mjs');
            const multiChoices={...draftChoices,name:'Personal mounted cycle',phases:[...draftChoices.phases,{phase:'strength_accumulation',weeks:2}],
                personalExerciseIds:[],automaticPairing:'ordered_sequence'};
            const draftStore=openBuilderDraftStore({scope:'personal-builder-multiblock'});
            check(draftStore.write({choices:multiChoices,lift:null,step:2}),'seed editable personal builder draft');
            const makeMultiSession=()=>createTrainingScreenSession(controller,{today:()=>personalDate,clock:()=>({timebaseId:'personal-multi',wallMs:personalAt,elapsedMs:0}),newId:()=> 'personal-multi-ui-'+(++visualIds)});
            let multiSession=makeMultiSession();await multiSession.select(personalPlanId);
            const renderMulti=key=>personalRoot.render(createElement(RewriteTrainingScreen,{key,session:multiSession,builderDraftStore:draftStore}));
            const openDraft=async()=>{
                await (await import('/rewrite-engine/browser-ui-navigation-pilot.mjs')).navigateTrainingPage(document,'Program');
                (await waitPersonal(()=>personalButton('Resume plan draft'),'resume personal cycle draft')).click();
                await waitPersonal(()=>personalHost.querySelector('[data-builder-personal-exercise]'),'mounted personal options');
            };
            renderMulti('personal-multi-first');await openDraft();
            const checkbox=()=>[...personalHost.querySelectorAll('[data-builder-personal-exercise]')].find(x=>x.dataset.builderPersonalExercise===personalId);
            const choice=await waitPersonal(checkbox,'registered personal exercise preference');
            check(!choice.checked&&choice.closest('label').textContent.includes(personalName),'personal option begins unchecked and shows name');
            choice.click();
            await waitPersonal(()=>checkbox()?.checked&&draftStore.read()?.choices.personalExerciseIds.includes(personalId),'actual checkbox and persisted draft');
            const beforeRemount=await store.read();
            multiSession=makeMultiSession();renderMulti('personal-multi-remount');await openDraft();
            await waitPersonal(()=>checkbox()?.checked,'personal choice recovered after remount');
            check(same(beforeRemount,await store.read()),'personal builder draft remount read-only');
            (await waitPersonal(()=>personalHost.querySelector('[data-builder-go-to="4"]'),'personal builder summary stage')).click();
            await waitPersonal(()=>personalHost.querySelector('[data-builder-personal-summary]')?.textContent.includes(personalName),'personal name on builder summary');
            const multiBefore=await store.read();
            (await waitPersonal(()=>personalButton('Review new plan'),'review actual personal multiblock')).click();
            await waitPersonal(()=>personalButton('Apply reviewed plan'),'personal multiblock proposal');
            const proposalRows=[...personalHost.querySelectorAll('[data-reviewed-exercise]')].filter(x=>x.dataset.reviewedExercise===personalId);
            check(proposalRows.length>0&&proposalRows.every(x=>x.textContent.includes(personalName)),'reviewed personal prescription names');
            check(same(multiBefore,await store.read()),'personal multi review read-only');
            (await waitPersonal(()=>personalButton('Cancel review'),'cancel personal cycle review')).click();
            await waitPersonal(()=>personalButton('Review new plan'),'review cancellation returns to draft');
            check(same(multiBefore,await store.read())&&draftStore.read()?.choices.personalExerciseIds.includes(personalId),'cancel retains choices and history');
            personalButton('Review new plan').click();
            (await waitPersonal(()=>personalButton('Apply reviewed plan'),'approve reviewed personal cycle')).click();
            await waitPersonal(()=>personalButton('Undo last settings change'),'actual personal multiblock commit');
            const multiSaved=await store.read(),cycle=multiSaved.plans.find(p=>p.preferences.name===multiChoices.name);
            check(cycle?.kind==='cycle'&&cycle.weeks.length===4&&new Set(cycle.weeks.map(w=>w.blockId)).size===2&&
                cycle.weeks.every(w=>w.audit.status==='pass')&&cycle.weeks.some(w=>w.phase==='hypertrophy_accumulation'&&w.sessions.some(s=>s.exercises.some(e=>e.exerciseId===personalId&&w.protectedSlotIds.includes(e.slotId))))&&
                cycle.weeks.filter(w=>w.phase==='strength_accumulation').every(w=>w.sessions.every(s=>s.exercises.every(e=>e.exerciseId!==personalId))),
                'actual personal productive block and ordinary strength block audited');
            const groups=cycle.weeks.flatMap(w=>w.sessions.flatMap(s=>(s.executionGroups??[]).map(g=>({g,s}))));
            check(groups.length>0&&groups.every(({g,s})=>g.kind==='ordered_sequence'&&g.optionIds.every(id=>s.exercises.find(e=>e.slotId===id)?.exerciseId!==personalId)),'ordinary sequential pairs generated without pairing personal rows');
            check((await restoreSavedConstruction(cycle,EXERCISES)).status==='saved_construction_ready'&&
                same(multiSaved.finishedWorkouts,multiBefore.finishedWorkouts)&&same(multiSaved.coachingReceipts,multiBefore.coachingReceipts)&&
                same(multiSaved.plans.filter(p=>p.id!==cycle.id),multiBefore.plans),'personal multiblock recipe and protected history');
            (await waitPersonal(()=>personalButton('Undo last settings change'),'undo personal multiblock creation')).click();
            await waitPersonal(()=>!personalButton('Undo last settings change')&&personalHost.querySelector('main')?.getAttribute('aria-busy')==='false','personal cycle undo settled');
            check(same((await store.read()).plans,multiBefore.plans)&&same((await store.read()).finishedWorkouts,multiBefore.finishedWorkouts),'personal multiblock undo restores library');
            check(draftStore.write(null),'remove isolated test draft');
            personalEvidence.mountedBuilder={checked:true,remount:true,review:true,cancel:true,applied:true,undo:true,recipeReady:true,historyUnchanged:true,
                phases:[...new Set(cycle.weeks.map(w=>w.phase))],weeks:cycle.weeks.length,sets:cycle.weeks.map(w=>w.audit.workingSets),ordinaryPairs:groups.length,personalUnpaired:true};
            console.log('M3E_PLANNED_CUSTOM_MULTIBLOCK_BUILDER',JSON.stringify(personalEvidence.mountedBuilder));
            // A second ordinary pairing mode is reviewed independently.
            const supersetChoices={...draftChoices,name:'Personal ordinary superset fixture',personalExerciseIds:[personalId],automaticPairing:'superset',allowSupersets:true};
            const supersetInput=normalizeBuilderChoices(supersetChoices);
            check(supersetInput.status==='builder_ready','personal ordinary superset preferences normalize');
            const supersetSession=makeMultiSession();await supersetSession.select(personalPlanId);
            const supersetBefore=await store.read(),supersetReview=await supersetSession.reviewCreatePlan({workspaceRevision:supersetBefore.revision,...supersetInput});
            check(supersetReview.status==='operation_review','personal ordinary superset review '+JSON.stringify(supersetReview).slice(0,7000));
            const supersetPlan=supersetReview.proposal.plan,supersetGroups=supersetPlan.weeks.flatMap(w=>w.sessions.flatMap(s=>(s.executionGroups??[]).map(g=>({g,s}))));
            check(supersetGroups.every(({g,s})=>g.kind==='superset'&&g.optionIds.every(id=>s.exercises.find(e=>e.slotId===id)?.exerciseId!==personalId))&&
                supersetPlan.weeks.every(w=>w.audit.status==='pass')&&same(supersetBefore,await store.read()),'ordinary superset generation preserves personal unpaired scope');
            const supersetApplied=await supersetSession.acceptPlanSettings({accepted:true,fingerprint:supersetReview.approvalFingerprint});
            check(supersetApplied.status==='transaction_committed','personal ordinary superset committed');
            const supersetSaved=await store.read();
            check((await restoreSavedConstruction(supersetSaved.plans.find(p=>p.id===supersetPlan.id),EXERCISES)).status==='saved_construction_ready','superset personal recipe');
            check((await supersetSession.undoPlanSettings({accepted:true,workspaceRevision:supersetSaved.revision})).status==='transaction_undone'&&
                same((await store.read()).plans,supersetBefore.plans)&&same((await store.read()).finishedWorkouts,supersetBefore.finishedWorkouts),'personal superset creation undo');
            personalEvidence.ordinarySupersets={review:true,applied:true,undo:true,groups:supersetGroups.length,personalUnpaired:true,recipeReady:true};
            console.log('M3E_PLANNED_CUSTOM_ORDINARY_SUPERSETS',JSON.stringify(personalEvidence.ordinarySupersets));
            // Create continuous training through the mounted automatic
            // builder; novice straight prescriptions avoid unsupported
            // block-scoped top/back-off protocols in this maintenance fixture.
            const coachChoices={...draftChoices,name:'Personal automatic Coach',operation:'create_continuous',goal:'manual',preset:'auto_coach',strengthStyle:'straight_curve',
                includeWarmups:false,automaticPairing:'none',personalExerciseIds:[]};
            check(draftStore.write({choices:coachChoices,lift:null,step:2}),'seed continuous editable draft');
            multiSession=makeMultiSession();await multiSession.select(personalPlanId);
            renderMulti('personal-coach-builder');await openDraft();
            (await waitPersonal(checkbox,'continuous personal preference')).click();
            await waitPersonal(()=>checkbox()?.checked&&draftStore.read()?.choices.personalExerciseIds.includes(personalId),'continuous choice persisted');
            (await waitPersonal(()=>personalHost.querySelector('[data-builder-go-to="4"]'),'continuous review stage')).click();
            await waitPersonal(()=>personalHost.querySelector('[data-builder-personal-summary]')?.textContent.includes(personalName),'continuous choice summary');
            const coachBefore=await store.read();
            (await waitPersonal(()=>personalButton('Review new plan'),'review continuous personal plan')).click();
            (await waitPersonal(()=>personalButton('Apply reviewed plan'),'approve continuous personal plan')).click();
            await waitPersonal(()=>personalButton('Undo last settings change'),'continuous personal plan committed');
            let coachState=await store.read(),coachPlan=coachState.plans.find(p=>p.preferences.name===coachChoices.name);
            check(coachPlan?.continuous?.preset==='auto_coach'&&!coachPlan.continuous.permissions.phase&&coachPlan.customCatalogSnapshots?.some(s=>s.entry.id===personalId)&&
                coachPlan.weeks.length===2&&coachPlan.weeks.every(w=>w.audit.status==='pass')&&same(coachState.finishedWorkouts,coachBefore.finishedWorkouts),
                'actual continuous builder productive scope');
            const coachReconstruction=[];
            for(const operation of ['optimize','refresh']){
                const before=await store.read(),source=before.plans.find(p=>p.id===coachPlan.id),suffix=source.weeks.at(-1);
                const command=makeMultiSession();await command.select(source.id);
                const selected=await store.read(),review=await command.reviewReconstruction({workspaceRevision:selected.revision,operation,fromWeekId:suffix.id});
                check(['operation_review','operation_unchanged'].includes(review.status),'personal continuous initial '+operation+' '+JSON.stringify(review).slice(0,9000));
                check(same(selected,await store.read()),'continuous initial reconstruction review read only');
                if(review.status==='operation_unchanged'){coachReconstruction.push({operation,unchanged:true});continue;}
                check(same(review.proposal.plan.weeks[0],source.weeks[0])&&same(review.proposal.plan.continuous,source.continuous),'continuous initial outside scope and permissions');
                check((await command.acceptPlanSettings({accepted:true,fingerprint:review.approvalFingerprint})).status==='transaction_committed','continuous initial reconstruction commit');
                const saved=await store.read(),plan=saved.plans.find(p=>p.id===source.id);
                check(same(plan.customCatalogSnapshots,source.customCatalogSnapshots)&&same(saved.finishedWorkouts,selected.finishedWorkouts)&&same(saved.coachingReceipts,selected.coachingReceipts)&&
                    (await restoreSavedConstruction(plan,EXERCISES)).status==='saved_construction_ready','continuous initial reconstruction history and recipe');
                check((await command.undoPlanSettings({accepted:true,workspaceRevision:saved.revision})).status==='transaction_undone','continuous initial reconstruction undo');
                const reverted=await store.read(),restored=reverted.plans.find(p=>p.id===source.id);
                check(same({...restored,revision:source.revision},source),'continuous initial exact undo');
                coachReconstruction.push({operation,committed:true,undo:true,recipeReady:true,historyUnchanged:true,outsideUnchanged:true});
            }
            personalEvidence.continuousInitialReconstruction=coachReconstruction;
            coachState=await store.read();coachPlan=coachState.plans.find(p=>p.id===coachPlan.id);
            const coachGymId='personal-coach-gym',coachGymRegistry=coachState.gymRegistry,coachInventory={kind:'grid',unit:'lb',minimum:5,maximum:500,increment:2.5};
            const coachMovements=[...new Set(coachPlan.weeks.flatMap(w=>w.sessions.flatMap(s=>s.exercises.map(e=>e.exerciseId))))];
            const coachGym={id:coachGymId,label:'Personal Coach gym',active:true,equipment:coachChoices.equipment,
                stocks:[{id:'coach-stock',label:'Coach exact grid',inventory:coachInventory}],
                movements:coachMovements.map(id=>({exerciseId:id,defaultId:id,variants:[{id,label:id,active:true,stockId:'coach-stock',attachments:['none'],defaultAttachmentId:'none'}]}))};
            const coachGymRequest={operationId:'personal-coach-gym',expectedWorkspaceRevision:coachState.revision,expectedRegistryRevision:coachGymRegistry.revision,
                defaultGymId:coachGymRegistry.defaultGymId,gyms:[...coachGymRegistry.gyms,coachGym]};
            const coachGymReview=await controller.reviewGyms(coachGymRequest);
            check(coachGymReview.status==='gym_registry_review','personal Coach registered gym review '+JSON.stringify(coachGymReview).slice(0,4000));
            check((await controller.saveGyms({request:coachGymRequest,review:coachGymReview,approval:{accepted:true,fingerprint:coachGymReview.approvalFingerprint}})).status==='gym_registry_update_ready','personal Coach registered gym saved');
            const coachDates=[0,2,4,7,9,11].map(offset=>new Date(personalAt+offset*86400000).toISOString().slice(0,10));
            for(const [i,today] of coachDates.entries()){
                coachState=await store.read();coachPlan=coachState.plans.find(p=>p.id===coachPlan.id);
                const next=calendarToday(coachPlan,today).next,day=coachPlan.weeks.find(w=>w.id===next.weekId).sessions.find(s=>s.dayId===next.dayId);
                const bindings=[];
                for(const e of day.exercises){
                    const binding=await controller.reviewGymBinding({slotId:e.slotId,exerciseId:e.exerciseId,gymId:coachGymId});
                    check(binding.status==='gym_binding_ready','personal Coach exact binding '+JSON.stringify(binding).slice(0,2000));
                    bindings.push({...binding.binding,calibrationLoad:25});
                }
                const started=await controller.start({expectedWorkspaceRevision:coachState.revision,expectedPlanRevision:coachPlan.revision,planId:coachPlan.id,sessionId:next.id,
                    workoutId:'personal-coach-workout-'+i,today,issuedAt:Date.parse(today+'T15:00Z'),equipment:bindings});
                check(started.status==='training_ready','personal Coach actual start '+JSON.stringify(started).slice(0,5000));
                coachState=await store.read();
                const event=async(type,extra={})=>{
                    const active=coachState.activeWorkout,logged=await controller.event({expectedWorkspaceRevision:coachState.revision,today,event:{
                        id:active.workoutId+':'+active.revision,workoutId:active.workoutId,expectedRevision:active.revision,at:active.lastEventAt+1000,type,...extra}});
                    check(logged.status==='training_ready','personal Coach actual event '+JSON.stringify(logged).slice(0,3000));coachState=await store.read();
                };
                for(const row of coachState.activeWorkout.rows)await event('complete',{rowId:row.id,actual:{load:row.target.load,reps:row.target.reps,rir:row.target.rir,unit:row.target.unit}});
                await event('finish');
            }
            const coachReviewDate=new Date(personalAt+12*86400000).toISOString().slice(0,10);
            multiSession=createTrainingScreenSession(controller,{today:()=>coachReviewDate,clock:()=>({timebaseId:'personal-coach-renewal',wallMs:Date.parse(coachReviewDate+'T15:00Z'),elapsedMs:0}),newId:()=> 'personal-coach-renewal-'+(++visualIds)});
            await multiSession.select(coachPlan.id);
            renderMulti('personal-coach-renewal');
            await (await import('/rewrite-engine/browser-ui-navigation-pilot.mjs')).navigateTrainingPage(document,'Program');
            (await waitPersonal(()=>personalButton('Open coaching workspace'),'open personal Coach')).click();
            const completed=await store.read(),completedPlan=completed.plans.find(p=>p.id===coachPlan.id);
            check(completedPlan.weeks.every(w=>w.status==='completed')&&completed.finishedWorkouts.filter(w=>w.issuance.planId===coachPlan.id).length===6&&
                completed.coachingReceipts.some(r=>r.identity.exerciseId===personalId&&r.identity.gymId===coachGymId),'six actual personal Coach workouts and receipts');
            // Independent real command probe, before the mounted review.
            // On failure surface structured engine diagnostics rather than
            // timing out with only the generic visible refusal label.
            const probeSession=createTrainingScreenSession(controller,{today:()=>coachReviewDate,
                clock:()=>({timebaseId:'personal-coach-probe',wallMs:Date.parse(coachReviewDate+'T15:00Z'),elapsedMs:0}),
                newId:()=> 'personal-coach-probe-'+(++visualIds)});
            await probeSession.select(coachPlan.id);
            const probe=await probeSession.reviewNextBlock({workspaceRevision:completed.revision});
            const probeResult=probe.status==='renewal_review_ready'?{status:probe.status,action:probe.action,sets:probe.review.proposal.plan.weeks.map(w=>w.audit.workingSets)}:
                {status:probe.status,reason:probe.reason,review:probe.detail?.review??probe.detail};
            console.log('M3E_PERSONAL_COACH_RENEWAL_PROBE',JSON.stringify(probeResult));
            check(probe.status==='renewal_review_ready'&&same(completed,await store.read()),'personal Coach direct renewal probe '+JSON.stringify(probeResult).slice(0,12000));
            const reviewCoach=async()=>{
                (await waitPersonal(()=>personalButton('Review next training block'),'personal Coach review boundary')).click();
                await waitPersonal(()=>personalButton('Apply reviewed plan'),'personal Coach renewal proposal');
            };
            await reviewCoach();
            check([...personalHost.querySelectorAll('[data-reviewed-exercise]')].some(x=>x.dataset.reviewedExercise===personalId&&x.textContent.includes(personalName))&&same(completed,await store.read()),'personal renewal reviewed name and read-only preview');
            (await waitPersonal(()=>personalButton('Cancel review'),'cancel personal Coach')).click();
            await waitPersonal(()=>!personalButton('Apply reviewed plan')&&personalButton('Review next training block'),'personal Coach cancel settled');
            check(same(completed,await store.read()),'personal Coach cancellation read only');
            await reviewCoach();personalButton('Apply reviewed plan').click();
            await waitPersonal(()=>personalButton('Undo last settings change'),'personal Coach actual renewal commit');
            const renewedState=await store.read(),renewedPlan=renewedState.plans.find(p=>p.id===coachPlan.id);
            check(renewedPlan.weeks.length===3&&same(renewedPlan.weeks.slice(0,2),completedPlan.weeks)&&
                same(renewedPlan.customCatalogSnapshots,completedPlan.customCatalogSnapshots)&&
                same(renewedPlan.weeks[2].sessions,completedPlan.weeks[1].sessions)&&
                same(renewedPlan.weeks[2].protectedSlotIds,completedPlan.weeks[1].protectedSlotIds)&&
                renewedPlan.weeks[2].audit.workingSets===completedPlan.weeks[1].audit.workingSets&&
                same(renewedState.finishedWorkouts,completed.finishedWorkouts)&&same(renewedState.coachingReceipts,completed.coachingReceipts)&&
                (await restoreSavedConstruction(renewedPlan,EXERCISES)).status==='saved_construction_ready','personal automatic Coach exact renewal and recipe');
            (await waitPersonal(()=>personalButton('Undo last settings change'),'personal Coach actual undo')).click();
            await waitPersonal(()=>!personalButton('Undo last settings change')&&personalHost.querySelector('main')?.getAttribute('aria-busy')==='false','personal Coach undo settled');
            const coachReverted=await store.read(),coachRestored=coachReverted.plans.find(p=>p.id===coachPlan.id);
            check(same({...coachRestored,revision:completedPlan.revision},completedPlan)&&same(coachReverted.finishedWorkouts,completed.finishedWorkouts)&&same(coachReverted.coachingReceipts,completed.coachingReceipts),'personal Coach exact undo and immutable actuals');
            personalEvidence.mountedCoach={builder:true,actualWorkouts:6,review:true,cancel:true,committed:true,undo:true,recipeReady:true,historyUnchanged:true,exactPrescriptions:true,originalLocksOnly:true,sets:renewedPlan.weeks.map(w=>w.audit.workingSets)};
            console.log('M3E_PLANNED_CUSTOM_CONTINUOUS_BUILDER',JSON.stringify(personalEvidence.mountedCoach));
            // Compiler-only strength/peak reservation probe against the
            // actual completed unpaired personal source. It must never
            // imply phase readiness or write an executable plan.
            const {compileAutomaticIntent}=await import('./automatic-intent.mjs');
            const destinationEvidence=[];
            const probeDestination=async(completedPlan,phases)=>{
            const verifiedPersonalRecipe=await restoreSavedConstruction(completedPlan,EXERCISES);
            check(verifiedPersonalRecipe.status==='saved_construction_ready','verified source recipe for destination probe');
            const sourceWeek=completedPlan.weeks.at(-1),personalRows=sourceWeek.sessions.flatMap(s=>s.exercises.filter(e=>e.exerciseId===personalId).map(e=>({dayId:s.dayId,e})));
            const beforeDestination=await store.read();
            check(personalRows.length>0&&sourceWeek.status==='completed','actual completed personal source');
            for(const phase of phases){
                const intent=structuredClone(verifiedPersonalRecipe.construction.input),sourcePhase=intent.phases[0];
                intent.phases=[{...sourcePhase,id:'personal-destination-'+phase,phase,weeks:phase==='peak'?2:3}];
                const compiled=compileAutomaticIntent(intent,{personalPhaseSource:sourceWeek});
                check(compiled.status==='automatic_intent_compiled','personal destination reservation '+phase+' '+JSON.stringify(compiled).slice(0,8000));
                const selected=compiled.contract.phases[0].visits.filter(v=>v.exerciseId===personalId);
                check(selected.length===personalRows.length&&personalRows.every(({dayId,e})=>selected.some(v=>v.dayId===dayId&&v.id===e.slotId&&
                    v.requiredSets===(phase==='peak'?Math.max(2,Math.ceil(e.sets*.67)):e.sets)&&v.requiredSets===v.maximumSets&&
                    v.minimumVisitSets===v.requiredSets&&v.role==='hypertrophy_isolation'&&v.balanceProtected)),
                    'destination protects exact identity and real phase dose');
                const forged=structuredClone(sourceWeek);forged.protectedSlotIds=[];
                check(compileAutomaticIntent(intent,{personalPhaseSource:forged}).status!=='automatic_intent_compiled','unprotected source refused');
                const excluded=structuredClone(intent);excluded.excludedExerciseIds.push(personalRows[0].e.exerciseId);
                check(compileAutomaticIntent(excluded,{personalPhaseSource:sourceWeek}).status!=='automatic_intent_compiled','excluded source refused');
                check(same(beforeDestination,await store.read()),'destination compiler does not mutate training data');
                destinationEvidence.push({phase,sourceWeekId:sourceWeek.id,actualCompletedSource:true,slots:selected.map(v=>v.id),
                    sets:selected.map(v=>v.requiredSets),sourceProtected:true,forgedRefused:true,excludedRefused:true,readOnly:true});
            }
            };
            await probeDestination(completedPlan,['strength_accumulation']);
            const incompatibleRecipe=await restoreSavedConstruction(completedPlan,EXERCISES);
            const incompatibleIntent=structuredClone(incompatibleRecipe.construction.input);
            incompatibleIntent.phases=[{...incompatibleIntent.phases[0],id:'incompatible-personal-peak',phase:'peak',weeks:2}];
            const incompatibleBefore=await store.read(),incompatible=compileAutomaticIntent(incompatibleIntent,{personalPhaseSource:completedPlan.weeks.at(-1)});
            check(incompatible.reason==='ANCHOR_PRESCRIPTION_UNAVAILABLE'&&incompatible.detail?.exerciseId==='incline_db_press'&&
                incompatible.detail?.role==='primary_strength'&&same(incompatibleBefore,await store.read()),
                'incompatible primary peak anchor explicitly refused '+JSON.stringify(incompatible).slice(0,4000));
            personalEvidence.incompatiblePeakAnchorRefused=true;
            // Separate actual four-week automatic phase fixture; no
            // synthetic completed-week status or receipt injection.
            const pairedPhaseEvidence=[],pairedStrengthEvidence=[],pairedRotationEvidence=[];
            for(const phasePairKind of ['ordered_sequence','superset','unpaired_peak_source']){
            const peakSource=phasePairKind==='unpaired_peak_source';
            const phaseChoices={...coachChoices,name:'Personal hypertrophy rotation '+phasePairKind,goal:'hypertrophy',preset:'auto_coach',allowSupersets:phasePairKind==='superset',
                anchors:coachChoices.anchors.map(a=>a.exerciseId==='incline_db_press'?{...a,role:'secondary_strength'}:{...a}),
                personalExerciseIds:[personalId],phases:[{phase:'hypertrophy_accumulation',weeks:4}]};
            const latestActual=Math.max(Date.parse(coachReviewDate+'T15:00Z'),...(await store.read()).coachingReceipts.map(r=>r.completedAt));
            const phaseDate=new Date(latestActual+86400000).toISOString().slice(0,10);
            let phaseNow=phaseDate,phaseSerial=0;
            const phaseSession=createTrainingScreenSession(controller,{today:()=>phaseNow,clock:()=>({timebaseId:'personal-phase',wallMs:Date.parse(phaseNow+'T15:00Z'),elapsedMs:0}),newId:()=> 'personal-phase-'+phasePairKind+'-'+(++phaseSerial)});
            await phaseSession.select(coachPlan.id);
            const phaseNormalized=normalizeBuilderChoices(phaseChoices);
            check(phaseNormalized.status==='builder_ready','personal hypertrophy strategy normalizes');
            const phaseBefore=await store.read(),phaseCreation=await phaseSession.reviewCreatePlan({workspaceRevision:phaseBefore.revision,...phaseNormalized});
            check(phaseCreation.status==='operation_review','personal hypertrophy rotation creation '+JSON.stringify(phaseCreation).slice(0,10000));
            check(same(phaseBefore,await store.read()),'personal phase creation review read only');
            check((await phaseSession.acceptPlanSettings({accepted:true,fingerprint:phaseCreation.approvalFingerprint})).status==='transaction_committed','personal phase creation committed');
            const phasePlanId=phaseCreation.proposal.plan.id;
            let phaseState=await store.read(),phasePlan=phaseState.plans.find(p=>p.id===phasePlanId);
            check(phasePlan.weeks.length===4&&phasePlan.preferences.goal==='hypertrophy'&&phasePlan.continuous.permissions.phase&&phasePlan.weeks.every(w=>w.audit.status==='pass'),'four productive audited weeks');
            if(!peakSource){
            const phaseExit=phasePlan.weeks.at(-1);let pairProposal=null;
            // Choose a compatible actual personal row using the engine's
            // independent reviewed pair gate, not a hard-coded catalog alias.
            for(const day of phaseExit.sessions){
                for(const a of day.exercises.filter(e=>e.exerciseId===personalId)){
                    for(const b of day.exercises.filter(e=>e.slotId!==a.slotId&&e.prescription.role==='hypertrophy_isolation')){
                        const candidate=await phaseSession.reviewPlanSettings({workspaceRevision:phaseState.revision,kind:'edit_exercise_pair',
                            pairEdit:{action:'upsert',weekId:phaseExit.id,scope:'week',dayId:day.dayId,kind:phasePairKind,optionIds:[a.slotId,b.slotId],
                                ...(phasePairKind==='superset'?{transitionSeconds:10}:{})}});
                        if(candidate.status==='operation_review'){pairProposal=candidate;break;}
                    }if(pairProposal)break;
                }if(pairProposal)break;
            }
            check(pairProposal&&same(phaseState,await store.read()),'eligible personal phase pair '+phasePairKind);
            check((await phaseSession.acceptPlanSettings({accepted:true,fingerprint:pairProposal.approvalFingerprint})).status==='transaction_committed','personal phase pair committed');
            phaseState=await store.read();phasePlan=phaseState.plans.find(p=>p.id===phasePlanId);
            }
            const sourceGroups=phasePlan.weeks.at(-1).sessions.flatMap(s=>s.executionGroups??[]);
            check(peakSource?sourceGroups.length===0:sourceGroups.length===1&&sourceGroups[0].kind===phasePairKind,'reviewed personal exit group scope');
            const phaseGymId='personal-phase-gym-'+phasePairKind,phaseRegistry=phaseState.gymRegistry,phaseMovements=[...new Set(phasePlan.weeks.flatMap(w=>w.sessions.flatMap(s=>s.exercises.map(e=>e.exerciseId))))];
            const phaseGym={...coachGym,id:phaseGymId,label:'Personal phase gym',movements:phaseMovements.map(id=>({exerciseId:id,defaultId:id,variants:[{id,label:id,active:true,stockId:'coach-stock',attachments:['none'],defaultAttachmentId:'none'}]}))};
            const phaseGymRequest={operationId:'personal-phase-gym-'+phasePairKind,expectedWorkspaceRevision:phaseState.revision,expectedRegistryRevision:phaseRegistry.revision,
                defaultGymId:phaseRegistry.defaultGymId,gyms:[...phaseRegistry.gyms,phaseGym]};
            const phaseGymReview=await controller.reviewGyms(phaseGymRequest);
            check(phaseGymReview.status==='gym_registry_review','phase fixture gym review '+JSON.stringify(phaseGymReview).slice(0,4000));
            check((await controller.saveGyms({request:phaseGymRequest,review:phaseGymReview,approval:{accepted:true,fingerprint:phaseGymReview.approvalFingerprint}})).status==='gym_registry_update_ready','phase fixture gym saved');
            for(let i=0;i<12;i++){
                phaseNow=new Date(Date.parse(phaseDate+'T15:00Z')+(Math.floor(i/3)*7+i%3*2)*86400000).toISOString().slice(0,10);
                phaseState=await store.read();phasePlan=phaseState.plans.find(p=>p.id===phasePlanId);
                const next=calendarToday(phasePlan,phaseNow).next,day=phasePlan.weeks.find(w=>w.id===next.weekId).sessions.find(s=>s.dayId===next.dayId),bindings=[];
                for(const e of day.exercises){
                    const binding=await controller.reviewGymBinding({slotId:e.slotId,exerciseId:e.exerciseId,gymId:phaseGymId});
                    check(binding.status==='gym_binding_ready','phase exact binding '+JSON.stringify(binding).slice(0,2000));
                    bindings.push({...binding.binding,calibrationLoad:25});
                }
                const start=await controller.start({expectedWorkspaceRevision:phaseState.revision,expectedPlanRevision:phasePlan.revision,planId:phasePlanId,sessionId:next.id,
                    workoutId:'personal-phase-workout-'+phasePairKind+'-'+i,today:phaseNow,issuedAt:Date.parse(phaseNow+'T15:00Z'),equipment:bindings});
                check(start.status==='training_ready','phase actual start '+JSON.stringify(start).slice(0,5000));
                phaseState=await store.read();
                const log=async(type,extra={})=>{
                    const active=phaseState.activeWorkout,result=await controller.event({expectedWorkspaceRevision:phaseState.revision,today:phaseNow,event:{
                        id:active.workoutId+':'+active.revision,workoutId:active.workoutId,expectedRevision:active.revision,at:active.lastEventAt+1000,type,...extra}});
                    check(result.status==='training_ready','phase actual event '+JSON.stringify(result).slice(0,2500));phaseState=await store.read();
                };
                const issued=phaseState.activeWorkout,seenGroups=new Set(),executionRows=[];
                for(const row of issued.rows){const g=issued.executionGroups?.find(x=>x.rowIds.includes(row.id));
                    if(!g)executionRows.push(row);else if(!seenGroups.has(g.id)){seenGroups.add(g.id);executionRows.push(...g.rowIds.map(id=>issued.rows.find(x=>x.id===id)));}}
                for(const row of executionRows)await log('complete',{rowId:row.id,actual:{load:row.target.load,reps:row.target.reps,rir:row.target.rir,unit:row.target.unit}});
                await log('finish');
            }
            phaseNow=new Date(Date.parse(phaseNow+'T15:00Z')+86400000).toISOString().slice(0,10);
            const phaseCompleted=await store.read(),phaseSource=phaseCompleted.plans.find(p=>p.id===phasePlanId);
            check(phaseSource.weeks.every(w=>w.status==='completed')&&phaseCompleted.finishedWorkouts.filter(w=>w.issuance.planId===phasePlanId).length===12,'actual twelve phase evidence workouts');
            const executeBlock=async(phase,count,{namespace='',missFrom=count,missMode='severe',allowCapacityRefusal=false}={})=>{
                    let live=await store.read(),plan=live.plans.find(p=>p.id===phasePlanId);
                    const remaining=plan.weeks.filter(w=>w.status==='planned');
                    check(remaining.length*3===count&&remaining.every(w=>w.phase===phase),'exact pending phase '+phase);
                    // Explicit fixture equipment registration for the actual
                    // reviewed roster; all existing stocks/identities retained.
                    const gym=live.gymRegistry.gyms.find(g=>g.id===phaseGymId);
                    const movements=[...new Set(remaining.flatMap(w=>w.sessions.flatMap(s=>s.exercises.map(e=>e.exerciseId))))];
                    const added=movements.filter(id=>!gym.movements.some(m=>m.exerciseId===id));
                    if(added.length){
                        const replacement={...gym,movements:[...gym.movements,...added.map(id=>({exerciseId:id,defaultId:id,
                            variants:[{id,label:id,active:true,stockId:'coach-stock',attachments:['none'],defaultAttachmentId:'none'}]}))]};
                        const request={operationId:'personal-phase-stock-'+phasePairKind+'-'+phase,expectedWorkspaceRevision:live.revision,expectedRegistryRevision:live.gymRegistry.revision,
                            defaultGymId:live.gymRegistry.defaultGymId,gyms:live.gymRegistry.gyms.map(g=>g.id===phaseGymId?replacement:g)};
                        const reviewed=await controller.reviewGyms(request);
                        check(reviewed.status==='gym_registry_review','phase roster stock review');
                        check((await controller.saveGyms({request,review:reviewed,approval:{accepted:true,fingerprint:reviewed.approvalFingerprint}})).status==='gym_registry_update_ready','phase roster stock registered');
                        live=await store.read();
                    }
                    const startDay=Date.parse(phaseNow+'T15:00Z')+86400000,actualReceipts=[],restorationStarts=[];
                    for(let i=0;i<count;i++){
                        phaseNow=new Date(startDay+(Math.floor(i/3)*7+i%3*2)*86400000).toISOString().slice(0,10);
                        live=await store.read();plan=live.plans.find(p=>p.id===phasePlanId);
                        const next=calendarToday(plan,phaseNow).next,w=plan.weeks.find(w=>w.id===next.weekId),day=w.sessions.find(s=>s.dayId===next.dayId),equipment=[];
                        check(w.phase===phase,'actual phase issuance');
                        for(const e of day.exercises){
                            const binding=await controller.reviewGymBinding({slotId:e.slotId,exerciseId:e.exerciseId,gymId:phaseGymId});
                            check(binding.status==='gym_binding_ready','phase exact binding');
                            equipment.push({...binding.binding,calibrationLoad:25});
                        }
                        const workoutId='personal-powerbuilding-'+phasePairKind+'-'+phase+'-'+namespace+i;
                        const startRequest={expectedWorkspaceRevision:live.revision,expectedPlanRevision:plan.revision,planId:plan.id,
                            sessionId:next.id,workoutId,today:phaseNow,issuedAt:Date.parse(phaseNow+'T15:00Z'),equipment};
                        let started;
                        if(namespace==='restored-'){
                            // The actual UI calls reviewStart before accepting issuance.
                            // The original direct call deliberately lacks the exact receipt pair.
                            const refused=await controller.start(startRequest);
                            check(refused.status==='training_unresolved'&&refused.reason==='EXACT_PRODUCTIVE_RESTORATION_START_REVIEW_REQUIRED'&&
                                same(live,await store.read()),'unreviewed restoration cannot issue '+JSON.stringify(refused).slice(0,4000));
                            const preview=await controller.reviewStart(startRequest);
                            if(allowCapacityRefusal&&i===0&&preview.status==='training_unresolved'&&preview.reason==='LOAD_REVIEW_REQUIRED'&&
                                preview.detail?.restoration?.approved===true&&preview.detail.reviewed?.reason==='BOUNDARY_LOAD_REQUIRES_CALIBRATION'){
                                const detail=preview.detail,source=live.coachingReceipts.find(r=>r.receiptId===detail.restoration.productiveReceiptId),
                                    recovery=live.coachingReceipts.find(r=>r.receiptId===detail.restoration.recoveryReceiptId);
                                check(source?.planId===plan.id&&recovery?.planId===plan.id&&source.identity.slotId===detail.slotId&&
                                    recovery.identity.slotId===detail.slotId&&detail.reviewed.detail?.caps?.length>0&&
                                    !live.activeWorkout&&same(live,await store.read()),'severe restoration capacity refusal is read-only and source-bound');
                                const evidence={slotId:detail.slotId,reason:detail.reviewed.reason,caps:detail.reviewed.detail.caps,
                                    productiveReps:source.sets.map(s=>s.reps),productiveLoads:source.sets.map(s=>s.load),readOnly:true};
                                console.log('STRENGTH_SEVERE_RESTORATION_REFUSAL',JSON.stringify(evidence));
                                return {capacityRefusal:evidence};
                            }
                            check(preview.status==='workout_start_review'&&preview.mayAutoApply===false&&same(live,await store.read()),
                                'actual read-only restoration start preview '+JSON.stringify(preview).slice(0,8000));
                            const approvals=preview.request.equipment.filter(b=>b.restoration?.approved===true);
                            const first=approvals.find(b=>b.slotId===refused.detail.slotId);
                            const disclosed=preview.waveRestorationReviews?.filter(r=>r.ordinaryRecovery===true)??[];
                            check(disclosed.length===approvals.length&&disclosed.every(r=>{
                                const b=approvals.find(x=>x.slotId===r.slotId),issued=preview.issuance.exercises.find(x=>x.identity.slotId===r.slotId);
                                const a=live.coachingReceipts.find(x=>x.receiptId===r.productive.receiptId),z=live.coachingReceipts.find(x=>x.receiptId===r.recovery.receiptId);
                                return b&&issued&&a&&z&&b.restoration.productiveReceiptId===r.productive.receiptId&&b.restoration.recoveryReceiptId===r.recovery.receiptId&&
                                    same(a.identity,r.identity)&&same(z.identity,r.identity)&&same(issued.identity,r.identity)&&
                                    same(r.targets,issued.targets.filter(t=>t.kind==='working'));
                            }),'exact ordinary recovery load consent disclosure');
                            check(approvals.length>0&&first&&same(first.restoration,refused.detail.restoration)&&
                                approvals.every(b=>live.coachingReceipts.some(r=>r.receiptId===b.restoration.recoveryReceiptId&&r.planId===plan.id)&&
                                    live.coachingReceipts.some(r=>r.receiptId===b.restoration.productiveReceiptId&&r.planId===plan.id)),
                                'restoration preview binds actual reviewed receipt pairs');
                            const forged=structuredClone(preview.request);
                            forged.equipment.find(b=>b.slotId===first.slotId).restoration.productiveReceiptId='forged-productive-receipt';
                            const rejected=await controller.start(forged);
                            check(rejected.status!=='training_ready'&&same(live,await store.read()),'forged productive receipt cannot issue');
                            const customApprovals=approvals.filter(b=>day.exercises.some(e=>e.slotId===b.slotId&&e.exerciseId.startsWith('custom:')));
                            for(const custom of customApprovals){
                                const invalid=structuredClone(preview.request);
                                invalid.equipment.find(b=>b.slotId===custom.slotId).restoration.recoveryReceiptId='forged-custom-recovery-receipt';
                                const denied=await controller.start(invalid);
                                check(denied.reason==='CUSTOM_PLANNED_RESTORATION_APPROVAL_MISMATCH'&&same(live,await store.read()),
                                    'custom restoration forged recovery receipt refused '+JSON.stringify(denied).slice(0,3000));
                            }
                            // Fixture explicitly accepts the exact reviewed request. Do
                            // not substitute the prior weight or manufacture readiness.
                            started=await controller.start(preview.request);
                            check(started.status==='training_ready'&&same(preview.rows,started.workspace.activeWorkout.rows),
                                'accepted restoration issuance equals reviewed rows '+JSON.stringify(started).slice(0,8000));
                            restorationStarts.push({review:true,unreviewedRefused:true,forgeryRefused:true,exactRows:true,approvals:approvals.length,
                                customApprovals:customApprovals.length,customForgeryRefused:true,
                                firstSlot:refused.detail.slotId,priorFirstLoad:refused.detail.reviewed.evidence.priorFirstLoad,
                                reviewedFirstLoad:refused.detail.reviewed.evidence.selectedFirstLoad});
                        }else started=await controller.start(startRequest);
                        check(started.status==='training_ready','actual '+phase+' start '+JSON.stringify(started).slice(0,8000));live=await store.read();
                        const event=async(type,extra={})=>{
                            const active=live.activeWorkout,result=await controller.event({expectedWorkspaceRevision:live.revision,today:phaseNow,
                                event:{id:active.workoutId+':'+active.revision,workoutId:active.workoutId,expectedRevision:active.revision,at:active.lastEventAt+1000,type,...extra}});
                            check(result.status==='training_ready','actual '+phase+' event '+JSON.stringify(result).slice(0,5000));live=await store.read();
                        };
                        const issued=live.activeWorkout,seen=new Set(),rows=[];
                        for(const row of issued.rows){const group=issued.executionGroups?.find(g=>g.rowIds.includes(row.id));
                            if(!group)rows.push(row);else if(!seen.has(group.id)){seen.add(group.id);rows.push(...group.rowIds.map(id=>issued.rows.find(r=>r.id===id)));}}
                        for(const row of rows){
                            const prescription=day.exercises.find(e=>e.slotId===row.identity.slotId)?.prescription;
                            const minimum=prescription?.strengthScheme?row.target.repRange?.[0]??row.target.reps:prescription?.reps[0]??row.target.reps;
                            const missed=missMode==='near'?Math.max(1,Math.min(minimum,row.target.reps)-1):1;
                            await event('complete',{rowId:row.id,actual:{load:row.target.load,reps:i>=missFrom?missed:row.target.reps,rir:i>=missFrom?0:row.target.rir,unit:row.target.unit}});
                        }
                        await event('finish');
                        actualReceipts.push(...live.coachingReceipts.filter(r=>r.workoutId===workoutId));
                    }
                    phaseNow=new Date(Date.parse(phaseNow+'T15:00Z')+86400000).toISOString().slice(0,10);
                    const state=await store.read(),completed=state.plans.find(p=>p.id===phasePlanId);
                    check(completed.weeks.every(w=>w.status==='completed')&&actualReceipts.length>0&&
                        (await restoreSavedConstruction(completed,EXERCISES)).status==='saved_construction_ready','actual '+phase+' completed and recipe ready');
                    return {state,plan:completed,receipts:actualReceipts.length,restorationStarts};
                };
            if(peakSource){
                check(phaseSource.weeks.at(-1).sessions.some(day=>day.exercises.some(e=>e.exerciseId==='incline_db_press'&&e.prescription.role==='secondary_strength')),
                    'compatible source anchor authored before any execution');
                await probeDestination(phaseSource,['peak']);
                // The actual compatible hypertrophy boundary now enters
                // reviewed powerbuilding. Strategy and permission remain
                // separate transactions; exercise identities are not
                // edited to manufacture readiness.
                const original=await store.read();
                const off=await phaseSession.reviewPlanSettings({workspaceRevision:original.revision,kind:'coaching',preset:'auto_coach',permissions:{phase:false}});
                check(off.status==='operation_review','personal powerbuilding phase permission off review');
                check((await phaseSession.acceptPlanSettings({accepted:true,fingerprint:off.approvalFingerprint})).status==='transaction_committed','personal powerbuilding permission off');
                const beforeStrategy=await store.read(),strategy=await phaseSession.reviewPlanSettings({workspaceRevision:beforeStrategy.revision,
                    kind:'configure_phase_strategy',phaseStrategy:{goal:'powerbuilding',phases:[{phase:'hypertrophy_accumulation',weeks:4},
                        {phase:'strength_accumulation',weeks:3},{phase:'peak',weeks:2}]}});
                check(strategy.status==='operation_review'&&same(beforeStrategy,await store.read()),'personal powerbuilding strategy review '+JSON.stringify(strategy).slice(0,8000));
                check((await phaseSession.acceptPlanSettings({accepted:true,fingerprint:strategy.approvalFingerprint})).status==='transaction_committed','personal powerbuilding strategy committed');
                const configured=await store.read(),configuredPlan=configured.plans.find(p=>p.id===phasePlanId);
                check(configuredPlan.preferences.goal==='powerbuilding'&&!configuredPlan.continuous.permissions.phase&&same(configuredPlan.weeks,phaseSource.weeks),
                    'powerbuilding strategy does not authorize phase advancement');
                const blocked=await phaseSession.reviewNextBlock({workspaceRevision:configured.revision});
                check(blocked.action!=='review_next_phase'&&same(configured,await store.read()),'no strength renewal without permission');
                const on=await phaseSession.reviewPlanSettings({workspaceRevision:configured.revision,kind:'coaching',preset:'auto_coach',permissions:{phase:true}});
                check(on.status==='operation_review','personal powerbuilding permission enable review');
                check((await phaseSession.acceptPlanSettings({accepted:true,fingerprint:on.approvalFingerprint})).status==='transaction_committed','personal powerbuilding permission enabled');
                const beforeStrength=await store.read(),prior=beforeStrength.plans.find(p=>p.id===phasePlanId),exit=prior.weeks.at(-1);
                const strength=await phaseSession.reviewNextBlock({workspaceRevision:beforeStrength.revision});
                check(strength.status==='renewal_review_ready'&&strength.action==='review_next_phase','personal actual strength renewal '+JSON.stringify(strength).slice(0,16000));
                const next=strength.review.proposal.plan,appended=next.weeks.slice(prior.weeks.length);
                const identity=w=>w.sessions.flatMap(s=>s.exercises.filter(e=>e.exerciseId===personalId).map(e=>[s.dayId,e.slotId,e.exerciseId,e.sets])).sort();
                check(appended.length===3&&appended.every(w=>w.phase==='strength_accumulation'&&w.audit.status==='pass'&&
                    same(identity(w),identity(exit))&&same(w.protectedSlotIds,exit.protectedSlotIds))&&same(next.weeks.slice(0,4),prior.weeks)&&same(beforeStrength,await store.read()),
                    'strength destination audited exact personal identities and productive sets');
                check((await phaseSession.acceptPlanSettings({accepted:true,fingerprint:strength.review.approvalFingerprint})).status==='transaction_committed','actual personal strength committed');
                const afterStrength=await store.read(),strengthPlan=afterStrength.plans.find(p=>p.id===phasePlanId);
                const rotationReconstruction=[];
                const reconstructRotation=async(state,plan,phase,offset,baselineId)=>{
                    const pending=plan.weeks.filter(w=>w.status==='planned');
                    for(const [operation,index] of [['optimize',0],['refresh',pending.length-1]]){
                        const command=createTrainingScreenSession(controller,{today:()=>phaseNow,clock:()=>({timebaseId:'personal-rotation-reconstruction',
                            wallMs:Date.parse(phaseNow+'T15:00Z'),elapsedMs:0}),newId:()=> 'personal-rotation-reconstruct-'+(++phaseSerial)});
                        const reopened=await command.read();check(reopened.selectedPlanId===phasePlanId,'rotation reconstruction plan selected');
                        const replay=await command.reviewReconstruction({workspaceRevision:state.revision,operation,fromWeekId:pending[index].id});
                        check(replay.status==='operation_unchanged'&&replay.evidence?.kind==='renewed_personal_phase_reconstructed'&&
                            replay.evidence.phase===phase&&replay.evidence.productiveBaselineWeekId===baselineId&&
                            replay.evidence.completedPrefix===offset&&replay.evidence.weekIds.length===pending.length-index&&
                            same(replay.evidence.workingSets,pending.map(w=>w.audit.workingSets))&&same(state,await store.read()),
                            'actual '+phase+' '+operation+' reconstruction '+JSON.stringify(replay).slice(0,10000));
                        rotationReconstruction.push({phase,operation,scope:replay.evidence.weekIds.length,baseline:baselineId,
                            actualReplay:true,noOp:true,historyUnchanged:true,recipeUnchanged:true});
                    }
                };
                await reconstructRotation(afterStrength,strengthPlan,'strength_accumulation',4,exit.id);
                check((await restoreSavedConstruction(strengthPlan,EXERCISES)).status==='saved_construction_ready'&&
                    same(afterStrength.finishedWorkouts,beforeStrength.finishedWorkouts)&&same(afterStrength.coachingReceipts,beforeStrength.coachingReceipts),'strength recipe and immutable history');
                check((await phaseSession.undoPlanSettings({accepted:true,workspaceRevision:afterStrength.revision})).status==='transaction_undone','actual personal strength undo');
                const reverted=await store.read();
                check(same({...reverted.plans.find(p=>p.id===phasePlanId),revision:prior.revision},prior)&&same(reverted.finishedWorkouts,beforeStrength.finishedWorkouts)&&
                    same(reverted.coachingReceipts,beforeStrength.coachingReceipts),'strength exact undo');
                personalEvidence.personalStrength={actualSourceWorkouts:12,strategy:true,independentPermission:true,review:true,committed:true,undo:true,
                    exactIdentity:true,recipeReady:true,historyUnchanged:true,sets:strengthPlan.weeks.map(w=>w.audit.workingSets)};
                console.log('M3E_PERSONAL_POWERBUILDING_STRENGTH',JSON.stringify(personalEvidence.personalStrength));
                // Re-review and commit the same strength block, then use
                // actual issuance, exact stock and chronological execution
                // to establish the next phase's independent evidence.
                const again=await phaseSession.reviewNextBlock({workspaceRevision:reverted.revision});
                check(again.status==='renewal_review_ready'&&again.action==='review_next_phase','strength renewal after undo');
                check((await phaseSession.acceptPlanSettings({accepted:true,fingerprint:again.review.approvalFingerprint})).status==='transaction_committed','strength re-applied');
                const completedStrength=await executeBlock('strength_accumulation',9),productive=completedStrength.plan.weeks.at(-1);
                const peak=await phaseSession.reviewNextBlock({workspaceRevision:completedStrength.state.revision});
                check(peak.status==='renewal_review_ready'&&peak.action==='review_next_phase','actual personal peak review '+JSON.stringify(peak).slice(0,16000));
                const peakPlan=peak.review.proposal.plan,peakWeeks=peakPlan.weeks.slice(completedStrength.plan.weeks.length);
                const personalRows=w=>w.sessions.flatMap(s=>s.exercises.filter(e=>e.exerciseId===personalId).map(e=>({day:s.dayId,slot:e.slotId,id:e.exerciseId,sets:e.sets,rir:e.prescription.rir})));
                const sourceRows=personalRows(productive);
                check(peakWeeks.length===2&&peakWeeks.every(w=>w.phase==='peak'&&w.audit.status==='pass'&&personalRows(w).length===sourceRows.length&&
                    sourceRows.every(r=>personalRows(w).some(x=>x.day===r.day&&x.slot===r.slot&&x.id===r.id&&x.sets===Math.max(2,Math.ceil(r.sets*.67)))))&&
                    peakWeeks.at(-1).sessions.every(s=>s.exercises.filter(e=>e.exerciseId===personalId).every(e=>e.prescription.rir>=4))&&
                    same(peakPlan.weeks.slice(0,7),completedStrength.plan.weeks)&&same(completedStrength.state,await store.read()),'peak exact identity, taper and immutable source');
                check((await phaseSession.acceptPlanSettings({accepted:true,fingerprint:peak.review.approvalFingerprint})).status==='transaction_committed','actual personal peak commit');
                const peakSaved=await store.read();
                await reconstructRotation(peakSaved,peakSaved.plans.find(p=>p.id===phasePlanId),'peak',7,productive.id);
                check(same(peakSaved.finishedWorkouts,completedStrength.state.finishedWorkouts)&&same(peakSaved.coachingReceipts,completedStrength.state.coachingReceipts),'peak commit preserves actuals');
                check((await phaseSession.undoPlanSettings({accepted:true,workspaceRevision:peakSaved.revision})).status==='transaction_undone','peak undo');
                const afterPeakUndo=await store.read(),peakAgain=await phaseSession.reviewNextBlock({workspaceRevision:afterPeakUndo.revision});
                check(peakAgain.status==='renewal_review_ready'&&peakAgain.action==='review_next_phase','peak re-review');
                check((await phaseSession.acceptPlanSettings({accepted:true,fingerprint:peakAgain.review.approvalFingerprint})).status==='transaction_committed','peak reapplied');
                const completedPeak=await executeBlock('peak',6);
                const restoration=await phaseSession.reviewNextBlock({workspaceRevision:completedPeak.state.revision});
                check(restoration.status==='renewal_review_ready'&&restoration.action==='review_next_phase','personal post-peak restoration '+JSON.stringify(restoration).slice(0,16000));
                const restored=restoration.review.proposal.plan,restoredWeeks=restored.weeks.slice(completedPeak.plan.weeks.length);
                check(restoredWeeks.length===4&&restoredWeeks.every(w=>w.phase==='hypertrophy_accumulation'&&w.audit.status==='pass'&&
                    same(identity(w),identity(productive)))&&same(restored.weeks.slice(0,9),completedPeak.plan.weeks)&&same(completedPeak.state,await store.read()),'productive personal dose restored from strength, not peak');
                check((await phaseSession.acceptPlanSettings({accepted:true,fingerprint:restoration.review.approvalFingerprint})).status==='transaction_committed','post-peak restoration committed');
                const restoredState=await store.read(),restoredPlan=restoredState.plans.find(p=>p.id===phasePlanId);
                await reconstructRotation(restoredState,restoredPlan,'hypertrophy_accumulation',9,productive.id);
                check((await restoreSavedConstruction(restoredPlan,EXERCISES)).status==='saved_construction_ready'&&
                    same(restoredState.finishedWorkouts,completedPeak.state.finishedWorkouts)&&same(restoredState.coachingReceipts,completedPeak.state.coachingReceipts),'restoration recipe and immutable history');
                check((await phaseSession.undoPlanSettings({accepted:true,workspaceRevision:restoredState.revision})).status==='transaction_undone','restoration undo');
                personalEvidence.personalPeakRotation={strengthWorkouts:9,peakWorkouts:6,strengthReceipts:completedStrength.receipts,peakReceipts:completedPeak.receipts,
                    exactPersonalIdentity:true,productiveRestoration:true,taper:true,historyUnchanged:true,recipeReady:true,undo:true,reconstruction:rotationReconstruction,
                    sets:restoredPlan.weeks.map(w=>w.audit.workingSets)};
                console.log('M3E_PERSONAL_PEAK_ROTATION',JSON.stringify(personalEvidence.personalPeakRotation));
                continue;
            }
            const disabled=await phaseSession.reviewPlanSettings({workspaceRevision:phaseCompleted.revision,kind:'coaching',preset:'auto_coach',permissions:{phase:false}});
            check(disabled.status==='operation_review','separate phase permission review '+JSON.stringify(disabled).slice(0,2500));
            check((await phaseSession.acceptPlanSettings({accepted:true,fingerprint:disabled.approvalFingerprint})).status==='transaction_committed','phase permission off');
            const disabledState=await store.read(),noPhase=await phaseSession.reviewNextBlock({workspaceRevision:disabledState.revision});
            check(noPhase.status==='renewal_review_ready'&&noPhase.action!=='review_next_phase'&&same(disabledState,await store.read()),'no phase advancement without phase permission '+JSON.stringify(noPhase).slice(0,5000));
            const enabled=await phaseSession.reviewPlanSettings({workspaceRevision:disabledState.revision,kind:'coaching',preset:'auto_coach',permissions:{phase:true}});
            check(enabled.status==='operation_review','separate phase permission enable review');
            check((await phaseSession.acceptPlanSettings({accepted:true,fingerprint:enabled.approvalFingerprint})).status==='transaction_committed','phase permission enabled');
            const phaseBoundary=await store.read(),phasePrior=phaseBoundary.plans.find(p=>p.id===phasePlanId);
            const phaseReview=await phaseSession.reviewNextBlock({workspaceRevision:phaseBoundary.revision});
            check(phaseReview.status==='renewal_review_ready'&&phaseReview.action==='review_next_phase','personal phase renewal '+JSON.stringify(phaseReview).slice(0,18000));
            const phaseNext=phaseReview.review.proposal.plan;
            check(phaseNext.weeks.slice(4).every(w=>w.reviewedPairEdit===true&&same(w.sessions.flatMap(s=>s.executionGroups??[]),sourceGroups)),
                'every renewed phase week retains exact authored personal pair '+phasePairKind);
            check(phaseNext.weeks.length===8&&same(phaseNext.weeks.slice(0,4),phasePrior.weeks)&&same(phaseNext.customCatalogSnapshots,phasePrior.customCatalogSnapshots)&&
                phaseNext.weeks.slice(4).every(w=>w.audit.status==='pass'&&same(w.protectedSlotIds,phasePrior.weeks[3].protectedSlotIds))&&
                same(phaseBoundary,await store.read()),'phase productive review exact scope and protected rows');
            check((await phaseSession.acceptPlanSettings({accepted:true,fingerprint:phaseReview.review.approvalFingerprint})).status==='transaction_committed','personal phase renewal commit');
            const phaseSaved=await store.read(),phaseRenewed=phaseSaved.plans.find(p=>p.id===phasePlanId);
            check((await restoreSavedConstruction(phaseRenewed,EXERCISES)).status==='saved_construction_ready'&&same(phaseSaved.finishedWorkouts,phaseBoundary.finishedWorkouts)&&
                same(phaseSaved.coachingReceipts,phaseBoundary.coachingReceipts),'personal phase renewal recipe and immutable history');
            const reconstructionEvidence=[];
            for(const operation of ['optimize','refresh']){
                const command=createTrainingScreenSession(controller,{today:()=>phaseNow,clock:()=>({timebaseId:'personal-phase-reconstruction',
                    wallMs:Date.parse(phaseNow+'T15:00Z'),elapsedMs:0}),newId:()=> 'personal-phase-reconstruct-'+phasePairKind+'-'+(++phaseSerial)});
                const reopened=await command.read();
                check(reopened.selectedPlanId===phasePlanId,'exact renewed phase selected');
                const fromWeekId=phaseRenewed.weeks[operation==='optimize'?4:6].id;
                const rebuilt=await command.reviewReconstruction({workspaceRevision:phaseSaved.revision,operation,fromWeekId});
                check(rebuilt.status==='operation_unchanged'&&rebuilt.evidence?.kind==='renewed_personal_phase_reconstructed'&&
                    rebuilt.evidence.roundWeeks===4&&same(rebuilt.evidence.workingSets,phaseRenewed.weeks.slice(4).map(w=>w.audit.workingSets))&&
                    same(phaseSaved,await store.read()),'actual renewed phase '+operation+' '+JSON.stringify(rebuilt).slice(0,10000));
                reconstructionEvidence.push({operation,actualReplay:true,scope:rebuilt.evidence.weekIds.length,noOp:true,historyUnchanged:true,recipeUnchanged:true});
            }
            check((await phaseSession.undoPlanSettings({accepted:true,workspaceRevision:phaseSaved.revision})).status==='transaction_undone','personal phase renewal undo');
            const phaseUndone=await store.read();
            check(same({...phaseUndone.plans.find(p=>p.id===phasePlanId),revision:phasePrior.revision},phasePrior)&&same(phaseUndone.finishedWorkouts,phaseBoundary.finishedWorkouts)&&same(phaseUndone.coachingReceipts,phaseBoundary.coachingReceipts),'personal phase exact undo');
            pairedPhaseEvidence.push({kind:phasePairKind,actualWorkouts:12,phasePermission:true,review:true,committed:true,undo:true,protectedPersonalRows:true,exactGroups:true,historyUnchanged:true,recipeReady:true,reconstruction:reconstructionEvidence,sets:phaseRenewed.weeks.map(w=>w.audit.workingSets)});
            // Reuse the actual completed paired boundary after verified undo.
            // No synthesized receipts, source prescriptions or replacement
            // groups. Peak remains fenced for paired plans in this batch.
            const strategy=await phaseSession.reviewPlanSettings({workspaceRevision:phaseUndone.revision,
                kind:'configure_phase_strategy',phaseStrategy:{goal:'powerbuilding',phases:[{phase:'hypertrophy_accumulation',weeks:4},
                    {phase:'strength_accumulation',weeks:3},{phase:'peak',weeks:2}]}});
            check(strategy.status==='operation_review'&&same(phaseUndone,await store.read()),'paired powerbuilding strategy '+JSON.stringify(strategy).slice(0,8000));
            check((await phaseSession.acceptPlanSettings({accepted:true,fingerprint:strategy.approvalFingerprint})).status==='transaction_committed','paired powerbuilding strategy commit');
            const before=await store.read(),prior=before.plans.find(p=>p.id===phasePlanId),exit=prior.weeks.at(-1);
            const strength=await phaseSession.reviewNextBlock({workspaceRevision:before.revision});
            check(strength.status==='renewal_review_ready'&&strength.action==='review_next_phase','paired personal strength review '+JSON.stringify(strength).slice(0,16000));
            const strengthWeeks=strength.review.proposal.plan.weeks.slice(4);
            const {samePairIntentAfterDoseChange}=await import('./pair-policy.mjs');
            const personal=w=>w.sessions.flatMap(s=>s.exercises.filter(e=>e.exerciseId===personalId).map(e=>[s.dayId,e.slotId,e.exerciseId,e.sets])).sort();
            check(strengthWeeks.length===3&&strengthWeeks.every(w=>w.phase==='strength_accumulation'&&w.audit.status==='pass'&&w.reviewedPairEdit===true&&
                same(w.protectedSlotIds,exit.protectedSlotIds)&&same(personal(w),personal(exit))&&
                exit.sessions.every(s=>samePairIntentAfterDoseChange(s,w.sessions.find(x=>x.dayId===s.dayId),{allowPhaseTimingChange:true})))&&
                same(strength.review.proposal.plan.weeks.slice(0,4),prior.weeks)&&same(before,await store.read()),
                'paired strength exact group intent, independent timing and productive dose');
            check((await phaseSession.acceptPlanSettings({accepted:true,fingerprint:strength.review.approvalFingerprint})).status==='transaction_committed','paired strength commit');
            const after=await store.read(),strengthPlan=after.plans.find(p=>p.id===phasePlanId);
            check((await restoreSavedConstruction(strengthPlan,EXERCISES)).status==='saved_construction_ready'&&
                same(after.finishedWorkouts,before.finishedWorkouts)&&same(after.coachingReceipts,before.coachingReceipts),'paired strength immutable history and recipe');
            const reconstructions=[];
            for(const [operation,index] of [['optimize',4],['refresh',6]]){
                const command=createTrainingScreenSession(controller,{today:()=>phaseNow,clock:()=>({timebaseId:'paired-strength-reconstruction',
                    wallMs:Date.parse(phaseNow+'T15:00Z'),elapsedMs:0}),newId:()=> 'paired-strength-reconstruct-'+phasePairKind+'-'+(++phaseSerial)});
                check((await command.read()).selectedPlanId===phasePlanId,'paired strength reconstruction selected');
                const reconstructed=await command.reviewReconstruction({workspaceRevision:after.revision,operation,fromWeekId:strengthPlan.weeks[index].id});
                check(reconstructed.status==='operation_unchanged'&&reconstructed.evidence?.phase==='strength_accumulation'&&
                    reconstructed.evidence.productiveBaselineWeekId===exit.id&&reconstructed.evidence.weekIds.length===7-index&&
                    same(after,await store.read()),'paired strength '+operation+' actual replay '+JSON.stringify(reconstructed).slice(0,8000));
                reconstructions.push({operation,scope:7-index,actualReplay:true,noOp:true});
            }
            check((await phaseSession.undoPlanSettings({accepted:true,workspaceRevision:after.revision})).status==='transaction_undone','paired strength undo');
            const undone=await store.read();
            check(same({...undone.plans.find(p=>p.id===phasePlanId),revision:prior.revision},prior)&&same(undone.finishedWorkouts,before.finishedWorkouts)&&
                same(undone.coachingReceipts,before.coachingReceipts),'paired strength exact undo');
            pairedStrengthEvidence.push({kind:phasePairKind,actualSourceWorkouts:12,review:true,committed:true,undo:true,
                exactPersonalIdentity:true,exactGroupIntent:true,auditedDose:true,historyUnchanged:true,recipeReady:true,reconstructions,
                sets:strengthPlan.weeks.map(w=>w.audit.workingSets)});
            const again=await phaseSession.reviewNextBlock({workspaceRevision:undone.revision});
            check(again.status==='renewal_review_ready'&&again.action==='review_next_phase','paired strength re-review');
            check((await phaseSession.acceptPlanSettings({accepted:true,fingerprint:again.review.approvalFingerprint})).status==='transaction_committed','paired strength reapplied');
            const strengthStartDate=phaseNow;
            const completedStrength=await executeBlock('strength_accumulation',9),productive=completedStrength.plan.weeks.at(-1);
            // Test-only historical forks use separate real IndexedDB names.
            // Copy a verified browser snapshot byte-for-byte; do not edit
            // completed weeks/receipts to fabricate recovery observations.
            // The main accepted rotation remains in its original database.
            const withStrengthFork=async(label,snapshot,date,run)=>{
                const mainStore=store,mainController=controller,mainDate=phaseNow,mainState=await mainStore.read();
                const {REWRITE_WORKSPACE_DB}=await import('./browser-workspace-store.mjs');
                const dbName=REWRITE_WORKSPACE_DB+'-personal-strength-'+phasePairKind+'-'+label;
                const raw=JSON.stringify({schemaVersion:1,workspace:structuredClone(snapshot),fingerprint:await fingerprint(snapshot)});
                const seeded=await new Promise((resolve,reject)=>{
                    const req=indexedDB.open(dbName,1);
                    req.onupgradeneeded=()=>req.result.createObjectStore('workspace');
                    req.onerror=()=>reject(req.error);
                    req.onsuccess=()=>{
                        const db=req.result,tx=db.transaction('workspace','readwrite');
                        tx.oncomplete=()=>{db.close();resolve(true);};
                        tx.onabort=()=>{db.close();reject(tx.error??Error('fork seed aborted'));};
                        tx.objectStore('workspace').put(raw,'current');
                    };
                });
                check(seeded,'isolated strength fixture seeded');
                const openFork=()=>openBrowserWorkspaceStore({indexedDB:{open:(name,version)=>{
                    check(name===REWRITE_WORKSPACE_DB,'fork database name contract');return indexedDB.open(dbName,version);
                }},ownership:owner});
                let forkSerial=0,forkStore=null;
                try{
                    forkStore=await openFork();store=forkStore;controller=createBrowserTrainingController(store);phaseNow=date;
                    check(same(snapshot,await store.read()),'exact fork initial snapshot');
                    const session=createTrainingScreenSession(controller,{today:()=>phaseNow,clock:()=>({timebaseId:'strength-fork-'+label,
                        wallMs:Date.parse(phaseNow+'T15:00Z'),elapsedMs:0}),newId:()=> 'strength-fork-'+phasePairKind+'-'+label+'-'+(++forkSerial)});
                    check((await session.read()).selectedPlanId===phasePlanId,'isolated fork selected plan');
                    const result=await run(session);
                    const saved=await store.read();
                    store.close();forkStore=await openFork();store=forkStore;
                    check(same(saved,await store.read()),'isolated fork cold reopen exact');
                    return {...result,coldReplay:true,isolated:true};
                }finally{
                    forkStore?.close();store=mainStore;controller=mainController;phaseNow=mainDate;
                    check(same(mainState,await mainStore.read()),'main accepted rotation untouched by fork');
                    await new Promise((resolve,reject)=>{const req=indexedDB.deleteDatabase(dbName);
                        req.onsuccess=()=>resolve();req.onerror=()=>reject(req.error);req.onblocked=()=>reject(Error('fork cleanup blocked'));});
                }
            };
            const runStrengthRecovery=(missMode,allowCapacityRefusal)=>withStrengthFork('recovery-'+missMode,after,strengthStartDate,async(session)=>{
                // The prior 2.5 lb grid can straddle both the conservative
                // boundary ceiling and the minimum continuity ratio.
                // Review fractional fixture stock before any new issuance.
                // Retain every existing weight, stock/variant identity and
                // completed receipt; never change the load authority.
                const original=await store.read(),registry=original.gymRegistry;
                const gym=registry.gyms.find(g=>g.id===phaseGymId);
                const replacement={...gym,stocks:gym.stocks.map(s=>s.id==='coach-stock'?
                    {...s,inventory:{kind:'grid',unit:'lb',minimum:5,maximum:500,increment:.5}}:s)};
                const request={operationId:'strength-recovery-fine-stock-'+phasePairKind,
                    expectedWorkspaceRevision:original.revision,expectedRegistryRevision:registry.revision,
                    defaultGymId:registry.defaultGymId,gyms:registry.gyms.map(g=>g.id===phaseGymId?replacement:g)};
                const stock=await controller.reviewGyms(request);
                check(stock.status==='gym_registry_review'&&same(original,await store.read()),'reviewed recovery fixture fractional stock');
                check((await controller.saveGyms({request,review:stock,approval:{accepted:true,fingerprint:stock.approvalFingerprint}})).status==='gym_registry_update_ready','fractional recovery fixture stock saved');
                const saved=await store.read();
                check(same(saved.finishedWorkouts,original.finishedWorkouts)&&same(saved.coachingReceipts,original.coachingReceipts)&&
                    same(saved.plans,original.plans),'stock update retains actual history and plans');
                const hard=await executeBlock('strength_accumulation',9,{namespace:'hard-',missFrom:3,missMode}),baseline=hard.plan.weeks.at(-1);
                const hardWeeks=hard.plan.weeks.slice(-2),hardReceipts=hard.state.coachingReceipts.filter(r=>r.planId===hard.plan.id&&hardWeeks.some(w=>w.id===r.weekId));
                check(hardReceipts.length>0&&hardReceipts.every(r=>r.sets.every(s=>{
                    const prescription=r.strengthScheme?.rows[s.position-1]??r.progressionContext;
                    return s.status==='performed'&&s.rir===0&&s.reps<prescription.reps[0];
                })),'six actual hard-miss workouts retain genuine below-range evidence');
                const review=await session.reviewNextBlock({workspaceRevision:hard.state.revision});
                check(review.status==='renewal_review_ready'&&review.action==='review_recovery_week'&&same(hard.state,await store.read()),
                    'actual strength recovery review '+JSON.stringify(review).slice(0,16000));
                const recovered=review.review.proposal.plan,week=recovered.weeks.at(-1);
                check(week.phase==='recovery'&&week.audit.status==='pass'&&week.audit.workingSets<baseline.audit.workingSets&&
                    same(week.protectedSlotIds,baseline.protectedSlotIds)&&week.reviewedPairEdit===true&&
                    baseline.sessions.every(s=>samePairIntentAfterDoseChange(s,week.sessions.find(d=>d.dayId===s.dayId)))&&
                    week.audit.workingSets*100<=baseline.audit.workingSets*75&&week.audit.workingSets*100>=baseline.audit.workingSets*50&&
                    week.sessions.every(s=>s.exercises.every(e=>e.prescription.rir===5&&
                        (e.sets>=2||e.sets===1&&['primary_strength','secondary_strength'].includes(e.prescription.role)&&
                            !week.protectedSlotIds.includes(e.slotId)&&!(s.executionGroups??[]).some(g=>g.optionIds.includes(e.slotId)))))&&
                    same(recovered.weeks.slice(0,-1),hard.plan.weeks),'actual strength recovery dose, group intent and 5 RIR');
                const reducedStrength=week.sessions.flatMap(s=>s.exercises.filter(e=>e.sets===1).map(e=>({slot:e.slotId,role:e.prescription.role})));
                check(reducedStrength.length===2&&week.audit.workingSets===36,'minimal necessary strength-only recovery reductions '+JSON.stringify({reducedStrength,sets:week.audit.workingSets}));
                check((await session.acceptPlanSettings({accepted:true,fingerprint:review.review.approvalFingerprint})).status==='transaction_committed','strength recovery commit');
                const recoverySaved=await store.read();
                check(same(recoverySaved.finishedWorkouts,hard.state.finishedWorkouts)&&same(recoverySaved.coachingReceipts,hard.state.coachingReceipts),
                    'recovery commit immutable history');
                const recoveryDone=await executeBlock('recovery',3,{namespace:'deload-'});
                const restored=await session.reviewNextBlock({workspaceRevision:recoveryDone.state.revision});
                check(restored.status==='renewal_review_ready'&&restored.action==='review_productive_restoration'&&same(recoveryDone.state,await store.read()),
                    'actual strength productive restoration '+JSON.stringify(restored).slice(0,16000));
                const restoredWeek=restored.review.proposal.plan.weeks.at(-1);
                check(restoredWeek.phase==='strength_accumulation'&&restoredWeek.audit.status==='pass'&&
                    same(restoredWeek.sessions,baseline.sessions)&&same(restoredWeek.protectedSlotIds,baseline.protectedSlotIds)&&
                    restoredWeek.audit.workingSets===baseline.audit.workingSets,'exact strength productive restoration');
                check((await session.acceptPlanSettings({accepted:true,fingerprint:restored.review.approvalFingerprint})).status==='transaction_committed','strength restoration commit');
                const restoredSaved=await store.read(),restoredPlan=restoredSaved.plans.find(p=>p.id===phasePlanId),replays=[];
                check((await restoreSavedConstruction(restoredPlan,EXERCISES)).status==='saved_construction_ready'&&
                    same(restoredSaved.finishedWorkouts,recoveryDone.state.finishedWorkouts)&&same(restoredSaved.coachingReceipts,recoveryDone.state.coachingReceipts),'strength restoration recipe and history');
                const reconstruct=async(state,week,label)=>{
                    for(const operation of ['optimize','refresh']){
                        const adapter=createTrainingScreenSession(controller,{today:()=>phaseNow,clock:()=>({timebaseId:'strength-fork-reconstruction',
                            wallMs:Date.parse(phaseNow+'T15:00Z'),elapsedMs:0}),newId:()=> 'strength-fork-reconstruct-'+phasePairKind+'-'+(++phaseSerial)});
                        const result=await adapter.reviewReconstruction({workspaceRevision:state.revision,operation,fromWeekId:week.id});
                        check(result.status==='operation_unchanged'&&result.evidence?.kind==='renewed_personal_round_reconstructed'&&
                            result.evidence.workingSets===baseline.audit.workingSets&&same(state,await store.read()),
                            'actual strength '+label+' '+operation+' '+JSON.stringify(result).slice(0,8000));
                        replays.push({label,operation,actualReplay:true,noOp:true});
                    }
                };
                await reconstruct(restoredSaved,restoredWeek,'restoration');
                const restoredDone=await executeBlock('strength_accumulation',3,{namespace:'restored-',allowCapacityRefusal});
                if(restoredDone.capacityRefusal)return {capacityRefusal:restoredDone.capacityRefusal,hardWindowWorkouts:6,
                    recoveryWorkouts:3,sets:[baseline.audit.workingSets,week.audit.workingSets,restoredWeek.audit.workingSets],replays};
                check(restoredDone.restorationStarts.length===3&&restoredDone.restorationStarts.every(x=>x.review&&x.unreviewedRefused&&x.forgeryRefused&&x.exactRows&&x.customForgeryRefused)&&
                    restoredDone.restorationStarts.some(x=>x.customApprovals>0),
                    'all three restored strength workouts have explicit exact start reviews, including personal exercise approval');
                const bridge=await session.reviewNextBlock({workspaceRevision:restoredDone.state.revision});
                check(bridge.status==='renewal_review_ready'&&bridge.action==='review_evidence_maintenance'&&same(restoredDone.state,await store.read()),
                    'strength post-recovery evidence bridge '+JSON.stringify(bridge).slice(0,16000));
                const bridgeWeek=bridge.review.proposal.plan.weeks.at(-1);
                check(bridgeWeek.phase==='strength_accumulation'&&same(bridgeWeek.sessions,baseline.sessions)&&
                    bridgeWeek.audit.workingSets===baseline.audit.workingSets,'evidence bridge exact productive rows');
                check((await session.acceptPlanSettings({accepted:true,fingerprint:bridge.review.approvalFingerprint})).status==='transaction_committed','strength evidence bridge committed');
                const bridgeSaved=await store.read();
                check(same(bridgeSaved.finishedWorkouts,restoredDone.state.finishedWorkouts)&&same(bridgeSaved.coachingReceipts,restoredDone.state.coachingReceipts),'evidence bridge immutable history');
                await reconstruct(bridgeSaved,bridgeWeek,'evidence_bridge');
                check((await session.undoPlanSettings({accepted:true,workspaceRevision:bridgeSaved.revision})).status==='transaction_undone','strength evidence bridge undo');
                const undone=await store.read();
                check(same({...undone.plans.find(p=>p.id===phasePlanId),revision:restoredDone.plan.revision},restoredDone.plan)&&
                    same(undone.finishedWorkouts,restoredDone.state.finishedWorkouts)&&same(undone.coachingReceipts,restoredDone.state.coachingReceipts),'exact bridge undo');
                return {hardWindowWorkouts:6,totalStrengthWorkouts:9,recoveryWorkouts:3,restoredWorkouts:3,
                    receipts:hard.receipts+recoveryDone.receipts+restoredDone.receipts,sets:[baseline.audit.workingSets,week.audit.workingSets,restoredWeek.audit.workingSets],
                    recoveryRir:5,reviewedFractionalStock:true,reducedStrength,accessoryMinimum:2,exactGroups:true,exactProductiveRows:true,recipeReady:true,historyUnchanged:true,evidenceBridge:true,undo:true,replays,restorationStarts:restoredDone.restorationStarts};
            });
            // Retain the severe actual refusal as separate evidence. A second
            // isolated fixture may exercise a feasible restoration only when
            // the first was blocked by the unchanged capacity/stock envelope.
            const severeRecovery=await runStrengthRecovery('severe',true);
            const strengthRecovery=severeRecovery.capacityRefusal?
                {...await runStrengthRecovery('near',false),severeRefusal:severeRecovery}:severeRecovery;
            check(!strengthRecovery.capacityRefusal&&strengthRecovery.restoredWorkouts===3&&strengthRecovery.coldReplay,
                'actual feasible restoration acceptance remains mandatory');
            // Separate reviewed maintenance from phase advancement.
            const off=await phaseSession.reviewPlanSettings({workspaceRevision:completedStrength.state.revision,kind:'coaching',preset:'auto_coach',permissions:{phase:false}});
            check(off.status==='operation_review','paired strength maintenance permission review');
            check((await phaseSession.acceptPlanSettings({accepted:true,fingerprint:off.approvalFingerprint})).status==='transaction_committed','paired strength phase permission disabled');
            const beforeMaintenance=await store.read(),maintenance=await phaseSession.reviewNextBlock({workspaceRevision:beforeMaintenance.revision});
            check(maintenance.status==='renewal_review_ready'&&maintenance.action==='review_maintain_structure',
                'actual paired strength maintenance '+JSON.stringify(maintenance).slice(0,16000));
            const maintained=maintenance.review.proposal.plan,weeks=maintained.weeks;
            check(weeks.length===8&&weeks.at(-1).phase==='strength_accumulation'&&weeks.at(-1).audit.status==='pass'&&
                same(weeks.at(-1).sessions,productive.sessions)&&same(weeks.at(-1).protectedSlotIds,productive.protectedSlotIds)&&
                weeks.at(-1).audit.workingSets===productive.audit.workingSets&&same(beforeMaintenance,await store.read()),'strength maintenance exact productive rows');
            check((await phaseSession.acceptPlanSettings({accepted:true,fingerprint:maintenance.review.approvalFingerprint})).status==='transaction_committed','strength maintenance commit');
            const maintenanceState=await store.read(),maintenancePlan=maintenanceState.plans.find(p=>p.id===phasePlanId);
            check((await restoreSavedConstruction(maintenancePlan,EXERCISES)).status==='saved_construction_ready'&&
                same(maintenanceState.finishedWorkouts,beforeMaintenance.finishedWorkouts)&&same(maintenanceState.coachingReceipts,beforeMaintenance.coachingReceipts),'strength maintenance history and recipe');
            const maintenanceExecution=await withStrengthFork('maintenance',maintenanceState,phaseNow,async()=>{
                const issued=await executeBlock('strength_accumulation',3,{namespace:'maintenance-'});
                check(same(issued.plan.weeks.at(-1).sessions,productive.sessions)&&issued.plan.weeks.at(-1).status==='completed','actual maintained strength week exact productive rows');
                return {workouts:3,receipts:issued.receipts,exactRows:true};
            });
            const maintenanceReplay=[];
            for(const operation of ['optimize','refresh']){
                const command=createTrainingScreenSession(controller,{today:()=>phaseNow,clock:()=>({timebaseId:'paired-strength-maintenance',
                    wallMs:Date.parse(phaseNow+'T15:00Z'),elapsedMs:0}),newId:()=> 'paired-strength-maintenance-'+phasePairKind+'-'+(++phaseSerial)});
                check((await command.read()).selectedPlanId===phasePlanId,'strength maintenance replay selection');
                const replay=await command.reviewReconstruction({workspaceRevision:maintenanceState.revision,operation,fromWeekId:maintenancePlan.weeks.at(-1).id});
                check(replay.status==='operation_unchanged'&&replay.evidence?.kind==='renewed_personal_round_reconstructed'&&same(maintenanceState,await store.read()),
                    'strength maintenance actual '+operation+' '+JSON.stringify(replay).slice(0,8000));
                maintenanceReplay.push({operation,actualReplay:true,noOp:true});
            }
            check((await phaseSession.undoPlanSettings({accepted:true,workspaceRevision:maintenanceState.revision})).status==='transaction_undone','strength maintenance undo');
            const maintenanceUndo=await store.read();
            check(same(maintenanceUndo.plans.find(p=>p.id===phasePlanId).weeks,completedStrength.plan.weeks)&&
                same(maintenanceUndo.finishedWorkouts,completedStrength.state.finishedWorkouts)&&same(maintenanceUndo.coachingReceipts,completedStrength.state.coachingReceipts),
                'strength maintenance exact undo');
            const on=await phaseSession.reviewPlanSettings({workspaceRevision:maintenanceUndo.revision,kind:'coaching',preset:'auto_coach',permissions:{phase:true}});
            check(on.status==='operation_review','paired strength phase permission enable review');
            check((await phaseSession.acceptPlanSettings({accepted:true,fingerprint:on.approvalFingerprint})).status==='transaction_committed','paired strength phase permission reenabled');
            const peakBoundary=await store.read();
            const exactPairs=(baseline,w,taper)=>baseline.sessions.every(s=>{
                const next=w.sessions.find(d=>d.dayId===s.dayId);
                return next&&samePairIntentAfterDoseChange(s,next,{allowPhaseTimingChange:true})&&
                    (s.executionGroups??[]).every(g=>g.optionIds.every(id=>{
                        const a=s.exercises.find(e=>e.slotId===id),b=next.exercises.find(e=>e.slotId===id);
                        return a&&b&&a.exerciseId===b.exerciseId&&b.sets===(taper?Math.max(2,Math.ceil(a.sets*.67)):a.sets);
                    }));
            });
            const peak=await phaseSession.reviewNextBlock({workspaceRevision:peakBoundary.revision});
            check(peak.status==='renewal_review_ready'&&peak.action==='review_next_phase','paired actual peak review '+JSON.stringify(peak).slice(0,16000));
            const peakPlan=peak.review.proposal.plan,peakWeeks=peakPlan.weeks.slice(7);
            check(peakWeeks.length===2&&peakWeeks.every(w=>w.phase==='peak'&&w.audit.status==='pass'&&w.reviewedPairEdit===true&&exactPairs(productive,w,true))&&
                peakWeeks.at(-1).sessions.every(s=>s.exercises.filter(e=>e.exerciseId===personalId).every(e=>e.prescription.rir>=4))&&
                same(peakPlan.weeks.slice(0,7),completedStrength.plan.weeks)&&same(peakBoundary,await store.read()),'paired joint peak taper and exact identity');
            check((await phaseSession.acceptPlanSettings({accepted:true,fingerprint:peak.review.approvalFingerprint})).status==='transaction_committed','paired peak committed');
            const peakSaved=await store.read();
            const pairedReconstruction=[];
            const reconstructPairedPhase=async(state,plan,phase,offset)=>{
                for(const [operation,index] of [['optimize',offset],['refresh',plan.weeks.length-1]]){
                    const command=createTrainingScreenSession(controller,{today:()=>phaseNow,clock:()=>({timebaseId:'paired-rotation-reconstruction',
                        wallMs:Date.parse(phaseNow+'T15:00Z'),elapsedMs:0}),newId:()=> 'paired-rotation-reconstruct-'+phasePairKind+'-'+(++phaseSerial)});
                    check((await command.read()).selectedPlanId===phasePlanId,'paired rotation reconstruction selected');
                    const replay=await command.reviewReconstruction({workspaceRevision:state.revision,operation,fromWeekId:plan.weeks[index].id});
                    check(replay.status==='operation_unchanged'&&replay.evidence?.phase===phase&&replay.evidence.completedPrefix===offset&&
                        replay.evidence.productiveBaselineWeekId===productive.id&&replay.evidence.weekIds.length===plan.weeks.length-index&&
                        same(replay.evidence.workingSets,plan.weeks.slice(offset).map(w=>w.audit.workingSets))&&same(state,await store.read()),
                        'paired '+phase+' '+operation+' actual replay '+JSON.stringify(replay).slice(0,10000));
                    pairedReconstruction.push({phase,operation,scope:replay.evidence.weekIds.length,baseline:productive.id,actualReplay:true,noOp:true,
                        historyUnchanged:true,recipeUnchanged:true});
                }
            };
            await reconstructPairedPhase(peakSaved,peakSaved.plans.find(p=>p.id===phasePlanId),'peak',7);
            check((await restoreSavedConstruction(peakSaved.plans.find(p=>p.id===phasePlanId),EXERCISES)).status==='saved_construction_ready'&&
                same(peakSaved.finishedWorkouts,completedStrength.state.finishedWorkouts)&&same(peakSaved.coachingReceipts,completedStrength.state.coachingReceipts),'paired peak recipe and history');
            const completedPeak=await executeBlock('peak',6);
            const restoration=await phaseSession.reviewNextBlock({workspaceRevision:completedPeak.state.revision});
            check(restoration.status==='renewal_review_ready'&&restoration.action==='review_next_phase','paired productive restoration '+JSON.stringify(restoration).slice(0,16000));
            const restored=restoration.review.proposal.plan,restoredWeeks=restored.weeks.slice(9);
            check(restoredWeeks.length===4&&restoredWeeks.every(w=>w.phase==='hypertrophy_accumulation'&&w.audit.status==='pass'&&
                w.reviewedPairEdit===true&&exactPairs(productive,w,false)&&same(personal(w),personal(productive)))&&
                same(restored.weeks.slice(0,9),completedPeak.plan.weeks)&&same(completedPeak.state,await store.read()),'paired exact productive dose restoration');
            check((await phaseSession.acceptPlanSettings({accepted:true,fingerprint:restoration.review.approvalFingerprint})).status==='transaction_committed','paired restoration committed');
            const restoredState=await store.read(),restoredPlan=restoredState.plans.find(p=>p.id===phasePlanId);
            await reconstructPairedPhase(restoredState,restoredPlan,'hypertrophy_accumulation',9);
            check((await restoreSavedConstruction(restoredPlan,EXERCISES)).status==='saved_construction_ready'&&
                same(restoredState.finishedWorkouts,completedPeak.state.finishedWorkouts)&&same(restoredState.coachingReceipts,completedPeak.state.coachingReceipts),'paired restoration recipe and history');
            check((await phaseSession.undoPlanSettings({accepted:true,workspaceRevision:restoredState.revision})).status==='transaction_undone','paired restoration undo');
            const restoredUndo=await store.read();
            check(same({...restoredUndo.plans.find(p=>p.id===phasePlanId),revision:completedPeak.plan.revision},completedPeak.plan)&&
                same(restoredUndo.finishedWorkouts,completedPeak.state.finishedWorkouts)&&same(restoredUndo.coachingReceipts,completedPeak.state.coachingReceipts),'paired restoration exact undo');
            pairedRotationEvidence.push({kind:phasePairKind,strengthWorkouts:9,peakWorkouts:6,strengthReceipts:completedStrength.receipts,peakReceipts:completedPeak.receipts,
                exactGroupIntent:true,jointTaper:true,productiveRestoration:true,historyUnchanged:true,recipeReady:true,undo:true,
                maintenance:{sets:productive.audit.workingSets,review:true,committed:true,undo:true,exactRows:true,reconstruction:maintenanceReplay,execution:maintenanceExecution},strengthRecovery,
                reconstruction:pairedReconstruction,sets:restoredPlan.weeks.map(w=>w.audit.workingSets)});
            }
            personalEvidence.pairedRotation=pairedRotationEvidence;
            console.log('M3E_PERSONAL_PAIRED_PEAK_ROTATION',JSON.stringify(pairedRotationEvidence));
            personalEvidence.pairedPhaseStrategy=pairedPhaseEvidence;
            personalEvidence.pairedStrength=pairedStrengthEvidence;
            console.log('M3E_PERSONAL_PAIRED_STRENGTH',JSON.stringify(pairedStrengthEvidence));
            personalEvidence.destinationCompiler=destinationEvidence;
            console.log('M3E_PERSONAL_PAIRED_PHASE_ACCEPTANCE',JSON.stringify(pairedPhaseEvidence));
            console.log('M3E_PERSONAL_DESTINATION_COMPILER',JSON.stringify(destinationEvidence));
        }finally{personalRoot.unmount();personalHost.remove();}
        const finalAuto=await store.read();
        store.close();store=await open();controller=createBrowserTrainingController(store);
        check(same(finalAuto,await store.read()),'automatic swap and reconstructed recipe survive cold reopen');
        // Independent real issued barbell session, after all existing
        // acceptance and cold-reopen checks. Preserve prior history bytes.
        const barBefore=await store.read(),barPrefs={name:'Physical bar fixture',focus:['chest'],includeWarmups:false};
        const barPlanId='browser-physical-bar',barGymId='browser-physical-bar-gym';
        const barConstruction={kind:'explicit',preferences:barPrefs,input:{
            policyVersion:'explicit-phase-curves-v1',catalog:EXERCISES,equipment:['barbell','bench','rack'],
            excludedExerciseIds:[],allowBodyweight:false,
            athleteDoseBounds:[{id:'direct.chest',min:3000,preferred:3000,max:3000,weight:3}],
            phases:[{id:'h',phase:'hypertrophy_accumulation',weeks:2,doseCurve:{entryPermille:1000,exitPermille:1000},
                days:[{id:'upper',maximumSeconds:1800,overheadSeconds:60,maxVisits:4,maxBarbellVisits:1}],
                visits:[{id:'upper:bench',exerciseId:'barbell_bench',dayId:'upper',requiredSets:3,minimumVisitSets:3,maximumSets:3,
                    setupSeconds:60,activeSeconds:40,restSeconds:150,role:'hypertrophy_compound'}],
                minimumWorkingSets:3,maximumWorkingSets:3,minimumPreviousSetRatioPermille:1000,maximumPreviousSetRatioPermille:1000}]}};
        const barReview=await controller.reviewPlan({operation:'create_program',expectedWorkspaceRevision:barBefore.revision,targetPolicyVersion:'rewrite-v1',
            newPlanId:barPlanId,preferences:barPrefs,construction:barConstruction,calendar:{},recordConstructionRecipe:true});
        check(barReview.status==='operation_review','physical bar plan review '+JSON.stringify(barReview).slice(0,3000));
        check((await controller.acceptPlan(barReview,{accepted:true,fingerprint:barReview.approvalFingerprint},'physical-bar-create')).status==='transaction_committed','physical bar plan committed');
        let bw=await store.read();
        const inventory={kind:'barbell',unit:'lb',barWeight:35,platePairs:[{weight:25,pairs:1},{weight:5,pairs:2}]};
        const barGym={id:barGymId,label:'Verified 35 lb bar gym',active:true,equipment:['barbell','bench','rack'],
            stocks:[{id:'physical-bar',label:'Verified 35 lb bar',inventory}],
            movements:[{exerciseId:'barbell_bench',defaultId:'physical-bench',variants:[{id:'physical-bench',label:'Physical bench',
                active:true,stockId:'physical-bar',attachments:['none'],defaultAttachmentId:'none'}]}]};
        const br={operationId:'physical-bar-gym',expectedWorkspaceRevision:bw.revision,expectedRegistryRevision:bw.gymRegistry.revision,
            defaultGymId:bw.gymRegistry.defaultGymId,gyms:[...bw.gymRegistry.gyms,barGym]};
        const gr=await controller.reviewGyms(br);check(gr.status==='gym_registry_review','physical bar gym review');
        check((await controller.saveGyms({request:br,review:gr,approval:{accepted:true,fingerprint:gr.approvalFingerprint}})).status==='gym_registry_update_ready','physical bar gym commit');
        bw=await store.read();
        const latest=Math.max(...bw.coachingReceipts.map(r=>r.completedAt).filter(Number.isFinite));
        const barDay=new Date(Math.floor(latest/86400000)*86400000+86400000).toISOString().slice(0,10),barWall=Date.parse(barDay+'T15:00Z');
        const barClock={timebaseId:'physical-bar-clock',wallMs:barWall,elapsedMs:0};
        let barSerial=0;
        const barUI=createTrainingScreenSession(controller,{today:()=>barDay,clock:()=>barClock,newId:()=> 'physical-bar-ui-'+(++barSerial)});
        await barUI.select(barPlanId);bw=await store.read();
        const bp=bw.plans.find(p=>p.id===barPlanId),bn=calendarToday(bp,barDay).next,be=bp.weeks[0].sessions[0].exercises[0];
        const bb=await controller.reviewGymBinding({gymId:barGymId,slotId:be.slotId,exerciseId:be.exerciseId,equipmentInstanceId:'physical-bench'});
        check(bb.status==='gym_binding_ready'&&bb.binding.gymId===barGymId,'exact physical bar binding');
        // Mounted initial top-set calibration and native finite wave append.
        // Each uses a separately constructed real plan, exact registered stock,
        // and scheduled runtime completions; no fabricated completed snapshots.
        let mountedTopSetEvidence,nativeWaveAppendEvidence;
        for(const mode of ['top-set','native-wave']){
            const {REWRITE_WORKSPACE_DB}=await import('./browser-workspace-store.mjs'),dbName=REWRITE_WORKSPACE_DB+'-actual-'+mode;
            const raw=JSON.stringify({schemaVersion:1,workspace:structuredClone(bw),fingerprint:await fingerprint(bw)});
            await new Promise((resolve,reject)=>{const req=indexedDB.open(dbName,1);
                req.onupgradeneeded=()=>req.result.createObjectStore('workspace');req.onerror=()=>reject(req.error);
                req.onsuccess=()=>{const db=req.result,tx=db.transaction('workspace','readwrite');tx.oncomplete=()=>{db.close();resolve();};tx.onabort=()=>{db.close();reject(tx.error);};tx.objectStore('workspace').put(raw,'current');};});
            const connections=new Set(),handles=new Set();
            const openFork=async()=>{const handle=await openBrowserWorkspaceStore({indexedDB:{open:(name,version)=>{
                const req=indexedDB.open(dbName,version);req.addEventListener('success',()=>connections.add(req.result));return req;
            }},ownership:owner});handles.add(handle);return handle;};
            let fork=await openFork(),pc=createBrowserTrainingController(fork),primaryError;
            const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
            const wait=async(fn,msg)=>{const until=Date.now()+30000;while(Date.now()<until){const r=fn();if(r)return r;await new Promise(r=>setTimeout(r,25));}throw Error(msg+' '+host.textContent.slice(-3500));};
            const button=title=>[...host.querySelectorAll('button')].find(b=>b.textContent===title&&!b.disabled);
            const change=(el,value)=>{const proto=el.tagName==='SELECT'?HTMLSelectElement.prototype:HTMLInputElement.prototype;
                Object.getOwnPropertyDescriptor(proto,'value').set.call(el,String(value));el.dispatchEvent(new Event(el.tagName==='SELECT'?'change':'input',{bubbles:true}));};
            const {navigateTrainingPage}=await import('./browser-ui-navigation-pilot.mjs'),{restoreWorkout:replayWorkout,workoutReceipts:readReceipts}=await import('./session-runtime.mjs');
            const planId='mounted-'+mode,slotId=mode+':bench',gymId='mounted-'+mode+'-gym',equipmentInstanceId='mounted-'+mode+'-bench',attachmentId='none',
                inventory={kind:'grid',unit:'lb',minimum:5,maximum:500,increment:.5};
            let date=barDay,serial=0,clock=()=>({...barClock,wallMs:Date.parse(date+'T15:00Z')});
            const makeUI=()=>createTrainingScreenSession(pc,{today:()=>date,clock,newId:()=>mode+'-'+(++serial)});
            let ui=makeUI();
            const mount=async page=>{
                root.render(null);await wait(()=>!host.querySelector('[data-rewrite-page]'),'isolated mounted acceptance unmount');
                ui=makeUI();root.render(createElement(RewriteTrainingScreen,{key:mode+'-'+(++serial),session:ui}));
                await wait(()=>host.querySelector('[data-rewrite-page]')?.getAttribute('aria-busy')==='false','actual mounted screen settled');
                await navigateTrainingPage(host,page);
            };
            const selectStock=async()=>{
                (await wait(()=>button('Review workout'),'open mounted equipment')).click();
                const area=()=>host.querySelector('[data-start-equipment-slot="'+slotId+'"]');
                const gym=await wait(()=>{const e=area()?.querySelector('[data-start-equipment-field="Gym"]');return e&&!e.disabled&&[...e.options].some(o=>o.value===gymId)?e:null;},'exact gym choice');
                change(gym,gymId);
                return wait(()=>{const e=area(),input=[...(e?.querySelectorAll('input')??[])].find(i=>i.name===slotId&&!i.disabled);
                    return e?.dataset.startEquipmentStatus==='gym_binding_ready'&&e.dataset.startEquipmentGym===gymId&&e.dataset.startEquipmentInstance===equipmentInstanceId&&input&&button('Review prescribed sets')?input:null;},'exact mounted equipment and calibration');
            };
            const finish=async()=>{
                let w=await fork.read();const workoutId=w.activeWorkout.workoutId;
                const apply=async(type,extra={})=>{
                    const a=w.activeWorkout,anchor=w.workoutClockAnchor,
                        clockSample=anchor?{timebaseId:anchor.timebaseId,wallMs:anchor.wallMs+1000,elapsedMs:anchor.elapsedMs+1000}:undefined;
                    const result=await pc.event({expectedWorkspaceRevision:w.revision,today:date,...(clockSample?{clockSample}:{}),event:{
                    id:workoutId+':'+(a.revision+1),type,workoutId,expectedRevision:a.revision,at:a.lastEventAt+1000,...extra}});
                    check(result.status==='training_ready',mode+' '+type+' '+JSON.stringify(result).slice(0,1800));w=await fork.read();};
                for(const r of [...w.activeWorkout.rows])await apply('complete',{rowId:r.id,actual:{load:r.target.load,reps:r.target.reps+(r.target.amrap?4:0),rir:r.target.rir,unit:r.target.unit}});
                await apply('finish');
                const actual=w.finishedWorkouts.find(x=>x.workoutId===workoutId),replay=replayWorkout(actual),receipt=replay.status==='session_ready'?readReceipts(replay.state):null,
                    stored=w.coachingReceipts.filter(x=>x.workoutId===workoutId);
                check(replay.status==='session_ready'&&same(actual,replay.state)&&receipt?.status==='receipts_ready'&&stored.length===receipt.receipts.length&&stored.length>0&&receipt.receipts.every(r=>stored.some(x=>same(x,r))),mode+' exact actual receipts');
                return workoutId;
            };
            try{
                const construction=structuredClone(barConstruction),phase=construction.input.phases[0];
                construction.preferences.name='Mounted '+mode;phase.id=mode;phase.phase='strength_accumulation';phase.weeks=mode==='top-set'?2:4;
                Object.assign(phase.visits[0],{id:slotId,role:'primary_strength',restSeconds:240,
                    ...(mode==='top-set'?{strengthStyle:'top_backoff',strengthExperience:'advanced'}:{percentage:{scheme:'531',tier:'t1'},loadingMode:'external_load',
                        progressionSelection:{status:'method_selected',method:'double',source:'auto',reason:'BROWSER_PERCENTAGE_FIXTURE'}})});
                const created=await pc.reviewPlan({operation:'create_program',expectedWorkspaceRevision:bw.revision,targetPolicyVersion:'rewrite-v1',newPlanId:planId,
                    preferences:construction.preferences,construction,calendar:{},recordConstructionRecipe:true});
                check(created.status==='operation_review',mode+' actual construction '+JSON.stringify(created).slice(0,3000));
                check((await pc.acceptPlan(created,{accepted:true,fingerprint:created.approvalFingerprint},mode+'-create')).status==='transaction_committed',mode+' creation committed');
                let w=await fork.read();
                const gym={id:gymId,label:'Mounted verified stock',active:true,equipment:['barbell','bench','rack'],
                    stocks:[{id:'verified-stock',label:'Half-pound stock',inventory}],movements:[{exerciseId:'barbell_bench',defaultId:equipmentInstanceId,
                        variants:[{id:equipmentInstanceId,label:'Verified bench',active:true,stockId:'verified-stock',attachments:[attachmentId],defaultAttachmentId:attachmentId}]}]};
                const gymRequest={operationId:mode+'-register',expectedWorkspaceRevision:w.revision,expectedRegistryRevision:w.gymRegistry.revision,
                    defaultGymId:w.gymRegistry.defaultGymId,gyms:[...w.gymRegistry.gyms,gym]};
                const gr=await pc.reviewGyms(gymRequest);check(gr.status==='gym_registry_review',mode+' gym review');
                check((await pc.saveGyms({request:gymRequest,review:gr,approval:{accepted:true,fingerprint:gr.approvalFingerprint}})).status==='gym_registry_update_ready',mode+' gym commit');
                await ui.select(planId);w=await fork.read();
                if(mode==='top-set'){
                    const first=w,firstPlan=w.plans.find(p=>p.id===planId),firstSlot=firstPlan.weeks[0].sessions[0].exercises[0];
                    check(firstSlot.prescription.strengthScheme?.kind==='top_backoff','actual ordinary top-backoff prescription retained');
                    await mount('Home');
                    let input=await selectStock();
                    check(!!host.querySelector('[data-initial-top-set-calibration="'+slotId+'"]')&&input.value===''&&same(first,await fork.read()),'mounted initial top-set field blank and read only');
                    (await wait(()=>button('Review prescribed sets'),'review missing top-set')).click();
                    await wait(()=>host.textContent.includes('Complete Boundary Exposure Required')||host.textContent.toLowerCase().includes('complete boundary exposure required'),'missing initial basis refused');
                    check(!button('Start reviewed workout')&&same(first,await fork.read()),'missing first top-set immutable');
                    change(input,25);(await wait(()=>button('Review prescribed sets'),'review initial top-set')).click();
                    await wait(()=>button('Start reviewed workout'),'actual reviewed initial top-set');
                    check(same(first,await fork.read()),'first top-set review immutable');
                    (await wait(()=>button('Start reviewed workout'),'confirm initial top-set')).click();
                    await wait(()=>host.querySelector('[data-row-id]'),'first mounted workout issued');
                    w=await fork.read();const loads=w.activeWorkout.rows.filter(r=>r.kind==='working').map(r=>r.target.load);
                    check(same(loads,[25,22.5,22.5]),'exact mounted top and backoff loads');
                    root.render(null);await wait(()=>!host.querySelector('[data-rewrite-page]'),'unmount first top-set');
                    const firstWorkout=await finish(),completed=await fork.read(),receipt=completed.coachingReceipts.find(r=>r.workoutId===firstWorkout);
                    check(receipt?.strengthScheme?.kind==='top_backoff','actual initial top-set receipt');
                    date=addCalendarDays(barDay,7);
                    await mount('Home');input=await selectStock();
                    check(input.value==='','next top-set does not prefill calibration');
                    change(input,25);(await wait(()=>button('Review prescribed sets'),'attempt recalibration with history')).click();
                    await wait(()=>host.textContent.toLowerCase().includes('approved top set basis required'),'existing history initial calibration refusal');
                    check(!button('Start reviewed workout')&&same(completed,await fork.read()),'existing history cannot be overwritten');
                    change(input,'');(await wait(()=>button('Review prescribed sets'),'review verified history with blank field')).click();
                    await wait(()=>button('Start reviewed workout'),'history-driven progression review');
                    const plan=completed.plans.find(p=>p.id===planId),entry=calendarToday(plan,date).next;
                    const exact=await pc.reviewStart({expectedWorkspaceRevision:completed.revision,expectedPlanRevision:plan.revision,planId,sessionId:entry.id,
                        workoutId:'top-history-reference',today:date,issuedAt:clock().wallMs,equipment:[{slotId,gymId,equipmentInstanceId,attachmentId,inventory}]});
                    check(exact.status==='workout_start_review'&&exact.reviews.some(r=>r.slotId===slotId&&r.referenceId===receipt.receiptId)&&same(completed,await fork.read()),'blank canonical history reference');
                    (await wait(()=>button('Start reviewed workout'),'confirm history-driven workout')).click();await wait(()=>host.querySelector('[data-row-id]'),'mounted history-driven issuance');
                    w=await fork.read();check(same(w.activeWorkout.rows.filter(r=>r.kind==='working').map(r=>r.target.load),exact.rows.filter(r=>r.kind==='working').map(r=>r.target.load))&&
                        same(w.finishedWorkouts,completed.finishedWorkouts)&&same(w.coachingReceipts,completed.coachingReceipts),'exact history-driven issuance');
                    const cold=await openFork();try{check(same(w,await cold.read()),'top-set cold replay');}finally{cold.close();}
                    mountedTopSetEvidence={actual:true,initialLoads:loads,missingRefused:true,historyRefused:true,blankHistory:true,actualIssuance:2,exactReceipts:true,coldReplay:true,historyUnchanged:true};
                    console.log('M3E_INITIAL_TOP_SET_CALIBRATION',JSON.stringify(mountedTopSetEvidence));
                }else{
                    const early=await ui.readNativeWaveOptions({workspaceRevision:w.revision});
                    check(early.status!=='native_wave_options_ready'&&same(w,await fork.read()),'uncompleted native wave refused');
                    const available=await ui.readInitialPercentageOptions({workspaceRevision:w.revision}),scope=available.scopes[0],binding=scope?.bindings.find(b=>b.gymId===gymId);
                    check(!!binding&&scope.slotId===slotId,'native wave exact initial basis options');
                    const initial=await ui.reviewInitialPercentageBasis({workspaceRevision:w.revision,scopeId:scope.id,gymId,equipmentInstanceId,attachmentId,load:100});
                    check(initial.status==='operation_review'&&(await ui.acceptPlanSettings({accepted:true,fingerprint:initial.approvalFingerprint})).status==='transaction_committed','native wave initial basis committed');
                    const completedIds=[];
                    for(let i=0;i<4;i++){
                        date=addCalendarDays(barDay,i*7);w=await fork.read();
                        const current=w.plans.find(p=>p.id===planId),entry=calendarToday(current,date).next;
                        const review=await pc.reviewStart({expectedWorkspaceRevision:w.revision,expectedPlanRevision:current.revision,planId,sessionId:entry.id,
                            workoutId:'native-wave-source-'+i,today:date,issuedAt:clock().wallMs,equipment:[{slotId,gymId,equipmentInstanceId,attachmentId,inventory}]});
                        check(review.status==='workout_start_review'&&same(w,await fork.read()),'native actual predecessor preview '+JSON.stringify(review).slice(0,2000));
                        check((await pc.start(review.request)).status==='training_ready','native predecessor issued');
                        completedIds.push(await finish());
                    }
                    const before=await fork.read(),plan=before.plans.find(p=>p.id===planId);
                    date=addCalendarDays(barDay,28);
                    check(plan.weeks.length===4&&plan.weeks.every(w=>w.status==='completed'),'native exact completed wave boundary');
                    await mount('Program');
                    const opts=await pc.readNativeWaveOptions({workspaceRevision:before.revision,planId});
                    check(opts.status==='native_wave_options_ready'&&same(opts.sourceWeeks,[1,2,3,4])&&opts.lifts.length===1&&opts.lifts[0].slotId===slotId&&opts.lifts[0].load===100&&same(before,await fork.read()),'native exact options '+JSON.stringify(opts).slice(0,2000));
                    const args={workspaceRevision:before.revision,planId,choices:[{slotId,increment:5}],blockId:'native-wave-reference',basisRevision:'native-wave-basis-reference',asOf:clock().wallMs};
                    const canonical=await pc.reviewNativeWaveAppend(args);
                    check(canonical.status==='operation_review'&&canonical.proposal.transition.appendedWeekIds.length===4&&same(before,await fork.read()),'canonical native append '+JSON.stringify(canonical).slice(0,2500));
                    check((await pc.reviewNativeWaveAppend({...args,choices:[]})).status!=='operation_review'&&
                        (await pc.reviewNativeWaveAppend({...args,choices:[{slotId,increment:100}]})).status!=='operation_review'&&
                        (await pc.reviewNativeWaveAppend({...args,workspaceRevision:before.revision-1})).status!=='operation_review'&&same(before,await fork.read()),'native incomplete, oversized and stale choices refused');
                    (await wait(()=>button('Load completed 5/3/1 wave options'),'load actual native options')).click();
                    const increment=await wait(()=>{const e=host.querySelector('[data-native-wave-increment="'+slotId+'"]');return e&&!e.disabled?e:null;},'native mounted increment');
                    check(increment.value===''&&!button('Review next 5/3/1 wave'),'native explicit increment required');
                    change(increment,100);(await wait(()=>button('Review next 5/3/1 wave'),'oversized native review')).click();
                    await wait(()=>host.querySelector('[data-native-wave-refusal]'),'native mounted refusal');
                    check(increment.value==='100'&&!button('Apply reviewed settings')&&same(before,await fork.read()),'native refusal retains draft and workspace');
                    change(increment,5);
                    const review=async()=>{(await wait(()=>button('Review next 5/3/1 wave'),'review native wave')).click();
                        return wait(()=>host.querySelector('[data-native-wave-review]'),'actual four-week native review');};
                    const panel=await review(),approved=canonical.proposal.plan.trainingMaxBases.at(-1);
                    check(same([...panel.querySelectorAll('[data-native-wave-week]')].map(e=>Number(e.dataset.nativeWaveWeek)),[5,6,7,8])&&
                        panel.querySelector('[data-native-wave-reviewed-basis="'+slotId+'"]')?.textContent.includes(String(approved.load)+' lb')&&
                        panel.querySelectorAll('[data-reviewed-percentage-protocol="531"]').length===4&&
                        same([...panel.querySelectorAll('[data-native-wave-source]')].map(e=>e.dataset.nativeWaveSource),completedIds)&&
                        panel.querySelector('[data-native-wave-equipment="'+equipmentInstanceId+'"]')&&
                        same([...panel.querySelectorAll('[data-native-wave-forecast-week]')].map(el=>[...el.querySelectorAll('[data-native-wave-forecast-load]')].map(e=>Number(e.dataset.nativeWaveForecastLoad))),
                            canonical.nativeWaveForecast.forecasts[0].weeks.map(w=>w.targets.map(t=>t.load)))&&
                        panel.querySelectorAll('[data-native-wave-day-limit]').length===4&&same(before,await fork.read()),'exact mounted appended weeks, basis, evidence, registered equipment, day limits and load forecasts');
                    (await wait(()=>button('Cancel review'),'cancel native wave')).click();await wait(()=>!host.querySelector('[data-settings-review]'),'native cancellation settled');
                    check(same(before,await fork.read()),'native cancel immutable');
                    await review();(await wait(()=>button('Apply reviewed settings'),'commit native append')).click();
                    await wait(()=>button('Undo last settings change')&&!host.querySelector('[data-settings-review]'),'native append committed');
                    const saved=await fork.read(),appended=saved.plans.find(p=>p.id===planId);
                    check(appended.weeks.length===8&&same(appended.weeks.slice(0,4),plan.weeks)&&
                        same(appended.weeks.slice(4).map(w=>[w.audit.status,w.audit.workingSets]),canonical.proposal.plan.weeks.slice(4).map(w=>[w.audit.status,w.audit.workingSets]))&&
                        appended.trainingMaxBases.length===2&&same(appended.trainingMaxBases[0],plan.trainingMaxBases[0])&&appended.trainingMaxBases[1].load===approved.load&&
                        same(saved.finishedWorkouts,before.finishedWorkouts)&&same(saved.coachingReceipts,before.coachingReceipts),'native durable exact append and history');
                    const cold=await openFork();try{check(same(saved,await cold.read()),'native append cold replay');}finally{cold.close();}
                    (await wait(()=>button('Undo last settings change'),'undo native wave')).click();
                    await wait(()=>!button('Undo last settings change')&&button('Load completed 5/3/1 wave options'),'native undo settled');
                    const undone=await fork.read(),restored=undone.plans.find(p=>p.id===planId);
                    check(same(restored.weeks,plan.weeks)&&same(restored.calendar,plan.calendar)&&same(restored.trainingMaxBases,plan.trainingMaxBases)&&same(undone.finishedWorkouts,before.finishedWorkouts)&&same(undone.coachingReceipts,before.coachingReceipts),'native exact undo');
                    const again=await ui.reviewNativeWaveAppend({workspaceRevision:undone.revision,choices:[{slotId,increment:5}]});
                    check(again.status==='operation_review'&&(await ui.acceptPlanSettings({accepted:true,fingerprint:again.approvalFingerprint})).status==='transaction_committed','native exact reviewed reapplication');
                    w=await fork.read();const ready=w.plans.find(p=>p.id===planId),entry=calendarToday(ready,date).next,week=ready.weeks[4],row=week.sessions[0].exercises[0];
                    const {reviewProtocolLoads}=await import('./percentage-prescription.mjs'),expected=reviewProtocolLoads({protocol:row.prescription.percentageProtocol,basis:ready.trainingMaxBases[1],identity:ready.trainingMaxBases[1].identity,inventory,planId,asOf:clock().wallMs});
                    const next=await pc.reviewStart({expectedWorkspaceRevision:w.revision,expectedPlanRevision:ready.revision,planId,sessionId:entry.id,
                        workoutId:'native-wave-next',today:date,issuedAt:clock().wallMs,equipment:[{slotId,gymId,equipmentInstanceId,attachmentId,inventory}]});
                    check(expected.status==='progression_review'&&next.status==='workout_start_review'&&same(next.rows.filter(r=>r.kind==='working').map(r=>r.target.load),expected.targets.map(t=>t.load))&&same(w,await fork.read()),'exact native next issuance review');
                    check((await pc.start(next.request)).status==='training_ready','native actual next wave issued');w=await fork.read();
                    check(same(w.activeWorkout.issuance.exercises[0].percentageBasis,ready.trainingMaxBases[1])&&same(w.finishedWorkouts,before.finishedWorkouts)&&same(w.coachingReceipts,before.coachingReceipts),'native exact issued basis and immutable receipts');
                    const nextCold=await openFork();try{check(same(w,await nextCold.read()),'native next issuance cold replay');}finally{nextCold.close();}
                    nativeWaveAppendEvidence={actual:true,completedIds,exactReceipts:true,exactEquipment:true,missingRefused:true,oversizedRefused:true,staleRefused:true,
                        draftRetained:true,appendedWeeks:[5,6,7,8],previous:100,next:approved.load,cancel:true,commit:true,undo:true,reapply:true,actualIssuance:true,coldReplay:true,historyUnchanged:true};
                    console.log('M3E_NATIVE_531_WAVE_APPEND',JSON.stringify(nativeWaveAppendEvidence));
                }
                check(same(bw,await store.read()),mode+' fork retains original workspace');
            }catch(error){primaryError=error;console.error('M3E_MOUNTED_WAVE_OR_TOP_PRIMARY_ERROR',mode,error?.stack??String(error));throw error;}
            finally{
                root.unmount();host.remove();for(const handle of handles)handle.close();for(const connection of connections)connection.close();
                try{await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('mounted fork cleanup timeout')),10000),req=indexedDB.deleteDatabase(dbName);
                    req.onsuccess=()=>{clearTimeout(timer);resolve();};req.onerror=()=>{clearTimeout(timer);reject(req.error);};});}catch(error){if(!primaryError)throw error;}
            }
        }
        // Separate browser fixture: construct a real peak block and exercise
        // metadata, explicit timing acknowledgement and actual scheduled issuance.
        let peakEventEvidence;
        {
            const {REWRITE_WORKSPACE_DB}=await import('./browser-workspace-store.mjs');
            const dbName=REWRITE_WORKSPACE_DB+'-peak-event-ui';
            const raw=JSON.stringify({schemaVersion:1,workspace:structuredClone(bw),fingerprint:await fingerprint(bw)});
            await new Promise((resolve,reject)=>{const req=indexedDB.open(dbName,1);
                req.onupgradeneeded=()=>req.result.createObjectStore('workspace');req.onerror=()=>reject(req.error);
                req.onsuccess=()=>{const db=req.result,tx=db.transaction('workspace','readwrite');
                    tx.oncomplete=()=>{db.close();resolve();};tx.onabort=()=>{db.close();reject(tx.error);};tx.objectStore('workspace').put(raw,'current');};});
            const openFork=()=>openBrowserWorkspaceStore({indexedDB:{open:(name,version)=>indexedDB.open(dbName,version)},ownership:owner});
            let fork=await openFork();const pc=createBrowserTrainingController(fork);
            const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
            const wait=async(fn,msg)=>{const until=Date.now()+15000;while(Date.now()<until){const r=fn();if(r)return r;await new Promise(r=>setTimeout(r,25));}throw Error(msg+' '+host.textContent.slice(-3500));};
            const button=title=>[...host.querySelectorAll('button')].find(b=>b.textContent===title&&!b.disabled);
            try{
                const peakConstruction=structuredClone(barConstruction),phase=peakConstruction.input.phases[0];
                peakConstruction.preferences.name='Peak event fixture';phase.id='peak';phase.phase='peak';phase.weeks=3;
                Object.assign(phase.visits[0],{role:'primary_strength',id:'peak:bench',restSeconds:240,
                    strengthStyle:'straight_curve',strengthExperience:'advanced'});
                const made=await pc.reviewPlan({operation:'create_program',expectedWorkspaceRevision:bw.revision,targetPolicyVersion:'rewrite-v1',
                    newPlanId:'browser-peak-event',preferences:peakConstruction.preferences,construction:peakConstruction,calendar:{},recordConstructionRecipe:true});
                check(made.status==='operation_review','peak event constructed fixture '+JSON.stringify(made).slice(0,2500));
                check((await pc.acceptPlan(made,{accepted:true,fingerprint:made.approvalFingerprint},'peak-event-create')).status==='transaction_committed','peak event fixture saved');
                let serial=0;
                const ui=createTrainingScreenSession(pc,{today:()=>barDay,clock:()=>barClock,newId:()=> 'peak-event-ui-'+(++serial)});
                await ui.select('browser-peak-event');
                const before=await fork.read(),plan=before.plans.find(p=>p.id==='browser-peak-event');
                const view=await ui.read(),choice=view.view.peakEventChoices[0];
                check(choice?.exerciseIds.includes('barbell_bench'),'exact compatible peak choice');
                root.render(createElement(RewriteTrainingScreen,{session:ui}));
                await (await import('./browser-ui-navigation-pilot.mjs')).navigateTrainingPage(document,'Program');
                const panel=await wait(()=>host.querySelector('[data-peak-event-editor]'),'actual peak event panel');
                const date=panel.querySelector('[data-peak-date]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(date,barDay);date.dispatchEvent(new Event('input',{bubbles:true}));
                panel.querySelector('[data-peak-lift="barbell_bench"]').click();
                (await wait(()=>button('Review peak event'),'peak event review')).click();
                await wait(()=>host.querySelector('[data-peak-event-review] [data-peak-event-assessment]'),'exact event review');
                check(same(before,await fork.read()),'peak event review read only');
                (await wait(()=>button('Cancel review'),'cancel peak event')).click();
                await wait(()=>!host.querySelector('[data-settings-review]'),'peak event cancelled');
                check(same(before,await fork.read()),'peak cancel read only');
                (await wait(()=>button('Review peak event'),'re-review peak event')).click();
                (await wait(()=>button('Apply reviewed settings'),'apply peak event')).click();
                await wait(()=>!host.querySelector('[data-settings-review]')&&host.querySelector('[data-peak-event-editor] [data-peak-event-assessment]'),'peak event saved');
                const saved=await fork.read(),configured=saved.plans.find(p=>p.id===plan.id);
                check(configured.peakEvent.date===barDay&&same(configured.weeks,plan.weeks)&&same(configured.calendar,plan.calendar)&&same(saved.finishedWorkouts,before.finishedWorkouts)&&same(saved.coachingReceipts,before.coachingReceipts),'event metadata only');
                (await wait(()=>button('Review clearing peak event'),'review clear event')).click();
                (await wait(()=>button('Apply reviewed settings'),'apply clear event')).click();
                await wait(()=>!host.querySelector('[data-settings-review]')&&!host.querySelector('[data-peak-event-editor] [data-peak-event-assessment]'),'clear saved');
                check(!(await fork.read()).plans.find(p=>p.id===plan.id).peakEvent,'event cleared');
                (await wait(()=>button('Undo last settings change'),'undo event clear')).click();
                await wait(()=>host.querySelector('[data-peak-event-editor] [data-peak-event-assessment]')&&!button('Undo last settings change'),'clear undo');
                const restored=await fork.read(),rp=restored.plans.find(p=>p.id===plan.id);
                check(same(rp.peakEvent,configured.peakEvent)&&same(rp.weeks,plan.weeks)&&same(rp.calendar,plan.calendar),'exact event restored');
                const row=rp.weeks[0].sessions[0].exercises[0],selection={slotId:row.slotId,gymId:barGymId,equipmentInstanceId:'physical-bench',attachmentId:'none'};
                const preview=await ui.reviewStart({workspaceRevision:restored.revision,selections:[selection],calibrations:[{slotId:row.slotId,load:95}]});
                check(preview.status==='workout_start_review'&&preview.request.peakEvent?.review.conflicts.some(c=>c.kind==='TRAINING_INSIDE_REST_WINDOW'),'exact conflict issuance preview '+JSON.stringify(preview).slice(0,3000));
                check((await ui.acceptStart()).reason==='EXACT_PEAK_EVENT_TIMING_APPROVAL_REQUIRED'&&
                    (await ui.acceptStart({peakEventAccepted:true,peakEventReview:{...preview.request.peakEvent.review,conflicts:[]}})).reason==='EXACT_PEAK_EVENT_TIMING_APPROVAL_REQUIRED'&&same(restored,await fork.read()),'missing and wrong timing consent refused');
                const forecastPanel=host.querySelector('[data-peak-forecast]');check(!!forecastPanel,'flexible forecast panel');forecastPanel.open=true;
                const forecastField=forecastPanel.querySelector('[data-peak-forecast-session]');
                Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(forecastField,barDay);forecastField.dispatchEvent(new Event('input',{bubbles:true}));
                (await wait(()=>button('Review hypothetical peak dates'),'review hypothetical dates')).click();
                const forecastResult=await wait(()=>forecastPanel.querySelector('[data-peak-forecast-result="peak_event_review"]'),'actual forecast review');
                check(!!forecastResult.querySelector('[data-peak-conflict="TRAINING_INSIDE_REST_WINDOW"]')&&same(restored,await fork.read()),'forecast exact conflict and unchanged dates');
                (await wait(()=>button('Discard peak forecast'),'discard forecast')).click();
                await wait(()=>!forecastPanel.querySelector('[data-peak-forecast-result]'),'forecast discarded');
                const testPanel=host.querySelector('[data-peak-strength-test]');check(!!testPanel,'optional test panel');testPanel.open=true;
                const lift=testPanel.querySelector('[data-peak-test-lift]');lift.value='barbell_bench';lift.dispatchEvent(new Event('change',{bubbles:true}));
                (await wait(()=>button('Review optional strength test'),'optional test review')).click();
                await wait(()=>testPanel.querySelector('[data-peak-test-reason="COMPLETED_ALIGNED_TEST_EVENT_REQUIRED"]')?.textContent.includes('Complete the aligned peak and taper'),'premature test refused');
                check(same(restored,await fork.read()),'test refusal is read only');
                await (await import('./browser-ui-navigation-pilot.mjs')).navigateTrainingPage(document,'Home');
                (await wait(()=>button('Review workout'),'open peak workout review')).click();
                const equipmentSlot=()=>[...host.querySelectorAll('[data-start-equipment-slot]')].find(e=>e.dataset.startEquipmentSlot===row.slotId);
                const gym=await wait(()=>{const g=equipmentSlot()?.querySelector('[data-start-equipment-field="Gym"]');
                    return g&&!g.disabled&&[...g.options].some(o=>o.value===barGymId)?g:null;},'settled exact gym choice');
                Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(gym,barGymId);gym.dispatchEvent(new Event('change',{bubbles:true}));
                const calibration=await wait(()=>{const b=equipmentSlot();
                    if(b?.dataset.startEquipmentStatus!=='gym_binding_ready'||b.dataset.startEquipmentGym!==barGymId||
                        b.dataset.startEquipmentInstance!=='physical-bench'||b.dataset.startEquipmentAttachment!=='none')return null;
                    const field=[...b.querySelectorAll('input')].find(e=>e.name===row.slotId&&!e.disabled);
                    return field&&button('Review prescribed sets')?field:null;},'actual peak calibration with exact ready binding');
                check(same(restored,await fork.read()),'equipment choice remains read only');
                Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(calibration,'95');calibration.dispatchEvent(new Event('input',{bubbles:true}));
                (await wait(()=>button('Review prescribed sets'),'submit actual peak calibration')).click();
                const consent=await wait(()=>host.querySelector('[data-peak-start-consent]'),'actual mounted timing consent');
                const start=()=>[...consent.querySelectorAll('button')].find(b=>b.textContent==='Start reviewed workout');
                check(start().disabled&&same(restored,await fork.read()),'start disabled before timing consent');
                const ack=consent.querySelector('[data-peak-start-acknowledgement]');
                ack.click();await wait(()=>!start().disabled,'explicit timing acknowledgement enables start');
                ack.click();await wait(()=>start().disabled,'revoking timing acknowledgement disables start');
                ack.click();(await wait(()=>!start().disabled&&start(),'accept timing and start')).click();
                await wait(()=>host.querySelector('[data-row-id]'),'actual mounted peak workout issued');
                const issued=await fork.read();
                check(same(issued.activeWorkout.issuance.peakEvent,preview.request.peakEvent.review),'exact approved event issued via checkbox');
                const persisted=await fork.read();fork.close();fork=await openFork();
                check(same(persisted,await fork.read())&&same(persisted.finishedWorkouts,before.finishedWorkouts)&&same(persisted.coachingReceipts,before.coachingReceipts),'event issuance cold replay and immutable prior actuals');
                peakEventEvidence={actualConfig:true,exactChoices:true,cancel:true,clear:true,undo:true,metadataOnly:true,exactTimingPreview:true,missingRefused:true,wrongRefused:true,actualIssuance:true,mountedConsent:true,revocation:true,forecast:{actual:true,conflict:true,discard:true,readOnly:true},testReview:{actualRefusal:true,readOnly:true},coldReplay:true,historyUnchanged:true};
                // Independently exercise a positive aligned event on a
                // verified pre-event snapshot. The conflict fixture and
                // main workspace remain unchanged. Only the actual
                // scheduled runtime may create the finished workouts.
                const alignedName=dbName+'-aligned',alignedRaw=JSON.stringify({schemaVersion:1,workspace:structuredClone(before),fingerprint:await fingerprint(before)});
                await new Promise((resolve,reject)=>{const req=indexedDB.open(alignedName,1);
                    req.onupgradeneeded=()=>req.result.createObjectStore('workspace');req.onerror=()=>reject(req.error);
                    req.onsuccess=()=>{const db=req.result,tx=db.transaction('workspace','readwrite');
                        tx.oncomplete=()=>{db.close();resolve();};tx.onabort=()=>{db.close();reject(tx.error);};tx.objectStore('workspace').put(alignedRaw,'current');};});
                const openAligned=()=>openBrowserWorkspaceStore({indexedDB:{open:(name,version)=>{
                    check(name===REWRITE_WORKSPACE_DB,'aligned event database name contract');return indexedDB.open(alignedName,version);
                }},ownership:owner});
                let aligned=await openAligned();
                try{
                    let ac=createBrowserTrainingController(aligned),aw=await aligned.read();
                    check(same(aw,before),'aligned fork exact saved initial snapshot');
                    const gymId='peak-aligned-gym',equipmentInstanceId='peak-aligned-bench',attachmentId='none',
                        stock={kind:'grid',unit:'lb',minimum:5,maximum:500,increment:.5};
                    const gym={id:gymId,label:'Aligned peak verified stock',active:true,equipment:['barbell','bench','rack'],
                        stocks:[{id:'peak-stock',label:'Verified half-pound increments',inventory:stock}],
                        movements:[{exerciseId:'barbell_bench',defaultId:equipmentInstanceId,variants:[{id:equipmentInstanceId,label:'Aligned bench',active:true,stockId:'peak-stock',attachments:[attachmentId],defaultAttachmentId:attachmentId}]}]};
                    const gymRequest={operationId:'peak-aligned-register',expectedWorkspaceRevision:aw.revision,expectedRegistryRevision:aw.gymRegistry.revision,
                        defaultGymId:aw.gymRegistry.defaultGymId,gyms:[...aw.gymRegistry.gyms,gym]};
                    const gymReview=await ac.reviewGyms(gymRequest);
                    check(gymReview.status==='gym_registry_review'&&same(aw,await aligned.read()),'aligned stock reviewed without writes');
                    check((await ac.saveGyms({request:gymRequest,review:gymReview,approval:{accepted:true,fingerprint:gymReview.approvalFingerprint}})).status==='gym_registry_update_ready','aligned exact stock registered');
                    aw=await aligned.read();
                    let alignedDate=barDay,alignedSerial=0;
                    const makeAlignedSession=()=>createTrainingScreenSession(ac,{today:()=>alignedDate,clock:()=>({timebaseId:'aligned-peak-clock',wallMs:Date.parse(alignedDate+'T15:00Z'),elapsedMs:0}),newId:()=> 'peak-aligned-ui-'+(++alignedSerial)});
                    let au=makeAlignedSession();
                    const eventDate=addCalendarDays(barDay,18),trainingDates=[barDay,addCalendarDays(barDay,7),addCalendarDays(barDay,14)];
                    const eventReview=await au.reviewPlanSettings({workspaceRevision:aw.revision,kind:'peak_event',
                        peakEvent:{action:'set',blockId:choice.blockId,date:eventDate,kind:'strength_test',exerciseIds:['barbell_bench'],minimumRestDays:2}});
                    check(eventReview.status==='operation_review'&&same(aw,await aligned.read()),'aligned event exact metadata review');
                    check((await au.acceptPlanSettings({accepted:true,fingerprint:eventReview.approvalFingerprint})).status==='transaction_committed','aligned event committed');
                    const alignedInitial=await aligned.read(),sourcePlan=alignedInitial.plans.find(p=>p.id===plan.id);
                    const {reviewPeakEvent,reviewEventStrengthTest}=await import('./peak-event.mjs');
                    const {restoreWorkout:restorePeakWorkout,workoutReceipts:peakReceipts}=await import('./session-runtime.mjs');
                    const hypothesis=trainingDates.map((date,i)=>({sessionId:sourcePlan.calendar.entries[i].id,date}));
                    const forecast=await au.readPeakForecast({workspaceRevision:alignedInitial.revision,forecast:hypothesis});
                    check(forecast.status==='peak_event_review'&&forecast.state==='forecast_aligned'&&same(alignedInitial,await aligned.read()),'aligned forecast does not assign real dates');
                    const completedIds=[];
                    for(const [i,date] of trainingDates.entries()){
                        alignedDate=date;aw=await aligned.read();
                        const current=aw.plans.find(p=>p.id===plan.id),next=calendarToday(current,date).next;
                        const session=current.weeks.find(w=>w.id===next.weekId).sessions.find(s=>s.dayId===next.dayId);
                        check(session.exercises.length===1&&session.exercises[0].exerciseId==='barbell_bench','exact isolated peak fixture roster');
                        const exercise=session.exercises[0],binding=await ac.reviewGymBinding({exerciseId:exercise.exerciseId,slotId:exercise.slotId,gymId,equipmentInstanceId,attachmentId});
                        check(binding.status==='gym_binding_ready'&&same(binding.binding.inventory,stock),'exact registered peak stock');
                        const start={expectedWorkspaceRevision:aw.revision,expectedPlanRevision:current.revision,planId:current.id,sessionId:next.id,
                            today:date,workoutId:'peak-aligned-workout-'+i,issuedAt:Date.parse(date+'T15:00Z'),equipment:[{...binding.binding,...(i===0?{calibrationLoad:95}:{})}]};
                        const reviewed=await ac.reviewStart(start);
                        check(reviewed.status==='workout_start_review'&&!reviewed.request.peakEvent&&same(aw,await aligned.read()),'aligned workout preview '+JSON.stringify(reviewed).slice(0,2500));
                        const issuedAligned=await ac.start(reviewed.request);
                        check(issuedAligned.status==='training_ready'&&same(issuedAligned.workspace.activeWorkout.rows,reviewed.rows),'aligned actual issuance '+JSON.stringify(issuedAligned).slice(0,2000));
                        aw=await aligned.read();
                        const apply=async(type,extra={})=>{
                            const active=aw.activeWorkout;
                            const result=await ac.event({expectedWorkspaceRevision:aw.revision,today:date,event:{id:active.workoutId+':'+(active.revision+1),
                                type,workoutId:active.workoutId,expectedRevision:active.revision,at:active.lastEventAt+1000,...extra}});
                            check(result.status==='training_ready','aligned workout '+type+' '+JSON.stringify(result).slice(0,1800));aw=await aligned.read();
                        };
                        for(const r of [...aw.activeWorkout.rows]){
                            check(r.kind==='working','fixture has ordinary working sets only');
                            await apply('complete',{rowId:r.id,actual:{load:r.target.load,reps:r.target.reps,rir:r.target.rir,unit:stock.unit}});
                        }
                        await apply('finish');
                        const finished=aw.finishedWorkouts.find(w=>w.workoutId===start.workoutId),replay=restorePeakWorkout(finished);
                        check(replay.status==='session_ready'&&same(replay.state,finished)&&!aw.activeWorkout,'actual completed peak replay');
                        const receipts=peakReceipts(replay.state),stored=aw.coachingReceipts.filter(r=>r.workoutId===start.workoutId);
                        check(receipts.status==='receipts_ready'&&stored.length===receipts.receipts.length&&stored.length>0&&
                            receipts.receipts.every(r=>stored.some(x=>same(x,r))),'actual exact coaching receipts');
                        completedIds.push(start.workoutId);
                    }
                    const completed=await aligned.read(),completedPlan=completed.plans.find(p=>p.id===plan.id);
                    check(completedPlan.weeks.every(w=>w.status==='completed')&&same(completedPlan.weeks.map(w=>w.sessions),sourcePlan.weeks.map(w=>w.sessions))&&
                        same(completed.finishedWorkouts.slice(0,alignedInitial.finishedWorkouts.length),alignedInitial.finishedWorkouts)&&
                        same(completed.coachingReceipts.slice(0,alignedInitial.coachingReceipts.length),alignedInitial.coachingReceipts),'actual aligned peak completed, earlier history and prescriptions unchanged');
                    alignedDate=eventDate;
                    const schedule=reviewPeakEvent({plan:completedPlan,today:eventDate});
                    check(schedule.state==='planned_peak_completed'&&schedule.conflicts.length===0,'completed aligned taper '+JSON.stringify(schedule));
                    const identity={exerciseId:'barbell_bench',slotId:schedule.lifts[0].productive.slotId,gymId,equipmentInstanceId,attachmentId};
                    const asOf=Date.parse(eventDate+'T15:00Z'),expected=reviewEventStrengthTest({plan:completedPlan,today:eventDate,asOf,finishedWorkouts:completed.finishedWorkouts,identity,inventory:stock});
                    check(expected.status==='event_strength_test_review'&&expected.target.reps===1&&expected.target.rir===2&&
                        expected.referenceWorkouts.map(r=>r.workoutId).join('|')===completedIds.slice(1).join('|')&&
                        expected.testAutomaticallyAuthorized===false&&expected.mayAutoApply===false,'canonical optional single '+JSON.stringify(expected).slice(0,3000));
                    aligned.close();aligned=await openAligned();ac=createBrowserTrainingController(aligned);au=makeAlignedSession();
                    check(same(completed,await aligned.read()),'completed peak cold replay exact');
                    const actual=await au.readPeakStrengthTest({workspaceRevision:completed.revision,exerciseId:identity.exerciseId});
                    check(same(actual,expected),'screen exact canonical optional test result '+JSON.stringify(actual).slice(0,3000));
                    check((await au.readPeakStrengthTest({workspaceRevision:completed.revision,exerciseId:'unknown-lift'})).reason==='EXACT_TEST_LIFT_REQUIRED','wrong test lift refused');
                    check((await au.readPeakStrengthTest({workspaceRevision:completed.revision-1,exerciseId:identity.exerciseId})).reason==='PEAK_EVENT_VIEW_STALE_OR_ACTIVE','stale test refused');
                    root.render(null);await wait(()=>!host.querySelector('[data-rewrite-page]'),'unmount conflicting fixture');
                    root.render(createElement(RewriteTrainingScreen,{session:au}));
                    await (await import('./browser-ui-navigation-pilot.mjs')).navigateTrainingPage(document,'Program');
                    const positivePanel=await wait(()=>host.querySelector('[data-peak-strength-test]'),'actual completed peak test panel');
                    positivePanel.open=true;const positiveLift=positivePanel.querySelector('[data-peak-test-lift]');
                    positiveLift.value=identity.exerciseId;positiveLift.dispatchEvent(new Event('change',{bubbles:true}));
                    (await wait(()=>button('Review optional strength test'),'actual positive optional test review')).click();
                    const positive=await wait(()=>positivePanel.querySelector('[data-peak-test-result="event_strength_test_review"]'),'positive canonical result mounted');
                    const displayed=positive.querySelector('[data-peak-test-target]');
                    check(displayed&&Number(displayed.dataset.peakTestTarget)===expected.target.load&&displayed.dataset.peakTestUnit===expected.target.unit&&
                        Number(displayed.dataset.peakTestReps)===1&&Number(displayed.dataset.peakTestRir)===2&&
                        same([...positive.querySelectorAll('[data-peak-test-source]')].map(e=>e.dataset.peakTestSource),expected.referenceWorkouts.map(r=>r.workoutId))&&
                        positive.textContent.includes(gymId)&&positive.textContent.includes(equipmentInstanceId),'exact mounted stock target and source disclosure');
                    check(same(completed,await aligned.read())&&!(await aligned.read()).activeWorkout,'optional test is never issued or logged');
                    (await wait(()=>button('Close strength test review'),'close positive test')).click();
                    await wait(()=>!positivePanel.querySelector('[data-peak-test-result]'),'positive test closed');
                    check(same(completed,await aligned.read()),'positive test close immutable');
                    peakEventEvidence.testReview.positive={actual:true,completedWorkouts:3,exactReceipts:true,registeredStock:true,matchingEquipment:true,adequateRest:true,
                        canonicalTarget:expected.target,sourceWorkouts:expected.referenceWorkouts.map(r=>r.workoutId),coldReplay:true,staleRefused:true,wrongLiftRefused:true,closed:true,noIssuance:true,readOnly:true};
                }finally{
                    root.render(null);aligned.close();await new Promise((resolve,reject)=>{const req=indexedDB.deleteDatabase(alignedName);
                        req.onsuccess=()=>resolve();req.onerror=()=>reject(req.error);req.onblocked=()=>reject(Error('aligned peak fork cleanup blocked'));});
                }
                check(same(persisted,await fork.read()),'conflicting event fixture unchanged by aligned fixture');
                console.log('M3E_PEAK_EVENT',JSON.stringify(peakEventEvidence));
            }finally{root.unmount();host.remove();fork.close();await new Promise((resolve,reject)=>{const req=indexedDB.deleteDatabase(dbName);req.onsuccess=()=>resolve();req.onerror=()=>reject(req.error);req.onblocked=()=>reject(Error('peak fork cleanup blocked'));});}
            check(same(bw,await store.read()),'peak event fork retains original workspace');
        }
        let initialPercentageEvidence,percentageRebindEvidence,percentageAdvanceEvidence,percentageRecalibrationEvidence;
        let interruptionSource,hardPercentageSource,percentageHardRecoveryEvidence,sharedReturnSource,texasHardSource;
        const sharedRecoveryEvidence=[],otherProtocolEvidence=[];
        const sharedPercentageEvidence=[];
        // Actual initial percentage basis review in an independent
        // disposable store. No changes to the existing peak or main fixture.
        {
            const {REWRITE_WORKSPACE_DB}=await import('./browser-workspace-store.mjs'),dbName=REWRITE_WORKSPACE_DB+'-initial-percentage-ui';
            const raw=JSON.stringify({schemaVersion:1,workspace:structuredClone(bw),fingerprint:await fingerprint(bw)});
            await new Promise((resolve,reject)=>{const req=indexedDB.open(dbName,1);
                req.onupgradeneeded=()=>req.result.createObjectStore('workspace');req.onerror=()=>reject(req.error);
                req.onsuccess=()=>{const db=req.result,tx=db.transaction('workspace','readwrite');
                    tx.oncomplete=()=>{db.close();resolve();};tx.onabort=()=>{db.close();reject(tx.error);};tx.objectStore('workspace').put(raw,'current');};});
            const openFork=()=>openBrowserWorkspaceStore({indexedDB:{open:(name,version)=>indexedDB.open(dbName,version)},ownership:owner});
            let fork=await openFork();let pc=createBrowserTrainingController(fork);
            const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
            const wait=async(fn,msg)=>{const until=Date.now()+15000;while(Date.now()<until){const r=fn();if(r)return r;await new Promise(r=>setTimeout(r,25));}throw Error(msg+' '+host.textContent.slice(-3500));};
            const button=title=>[...host.querySelectorAll('button')].find(b=>b.textContent===title&&!b.disabled);
            try{
                const construction=structuredClone(barConstruction),phase=construction.input.phases[0];
                construction.preferences.name='Individual percentage fixture';phase.id='percentage';phase.phase='strength_accumulation';phase.weeks=4;
                Object.assign(phase.visits[0],{id:'percentage:bench',role:'primary_strength',restSeconds:240,
                    percentage:{scheme:'531',tier:'t1'},loadingMode:'external_load',
                    progressionSelection:{status:'method_selected',method:'double',source:'auto',reason:'BROWSER_PERCENTAGE_FIXTURE'}});
                construction.input.phases.push({...structuredClone(phase),id:'percentage-next'});
                const made=await pc.reviewPlan({operation:'create_cycle',expectedWorkspaceRevision:bw.revision,targetPolicyVersion:'rewrite-v1',
                    newPlanId:'browser-initial-percentage',preferences:construction.preferences,construction,calendar:{},recordConstructionRecipe:true});
                check(made.status==='operation_review','initial percentage constructed fixture '+JSON.stringify(made).slice(0,2500));
                check((await pc.acceptPlan(made,{accepted:true,fingerprint:made.approvalFingerprint},'percentage-fixture-create')).status==='transaction_committed','percentage fixture saved');
                let w=await fork.read();
                const gymId='percentage-basis-gym',equipmentInstanceId='percentage-basis-bench',replacementId='percentage-replacement-bench',attachmentId='none',
                    inventory={kind:'grid',unit:'lb',minimum:5,maximum:500,increment:.5};
                const gym={id:gymId,label:'Percentage verified stock',active:true,equipment:['barbell','bench','rack'],
                    stocks:[{id:'percentage-stock',label:'Half-pound stock',inventory}],movements:[{exerciseId:'barbell_bench',
                        defaultId:equipmentInstanceId,variants:[{id:equipmentInstanceId,label:'Percentage bench',active:true,stockId:'percentage-stock',attachments:[attachmentId],defaultAttachmentId:attachmentId},
                            {id:replacementId,label:'Percentage replacement bench',active:true,stockId:'percentage-stock',attachments:[attachmentId],defaultAttachmentId:attachmentId}]}]};
                const gymRequest={operationId:'percentage-register',expectedWorkspaceRevision:w.revision,expectedRegistryRevision:w.gymRegistry.revision,
                    defaultGymId:w.gymRegistry.defaultGymId,gyms:[...w.gymRegistry.gyms,gym]};
                const gymReview=await pc.reviewGyms(gymRequest);
                check(gymReview.status==='gym_registry_review','percentage stock review');
                check((await pc.saveGyms({request:gymRequest,review:gymReview,approval:{accepted:true,fingerprint:gymReview.approvalFingerprint}})).status==='gym_registry_update_ready','percentage stock committed');
                let serial=0,basisWall=barWall;const ui=createTrainingScreenSession(pc,{today:()=>barDay,clock:()=>({...barClock,wallMs:basisWall}),newId:()=> 'percentage-ui-'+(++serial)});
                await ui.select('browser-initial-percentage');const before=await fork.read(),plan=before.plans.find(p=>p.id==='browser-initial-percentage');
                const options=await ui.readInitialPercentageOptions({workspaceRevision:before.revision});
                check(options.status==='initial_percentage_options_ready'&&options.scopes.length===1&&same(before,await fork.read()),'exact percentage discovery read only');
                const scope=options.scopes[0],binding=scope.bindings.find(b=>b.gymId===gymId&&b.equipmentInstanceId===equipmentInstanceId);
                check(binding?.equipmentInstanceId===equipmentInstanceId&&binding.unit==='lb','registered exact percentage binding');
                const args={workspaceRevision:before.revision,scopeId:scope.id,gymId,equipmentInstanceId,attachmentId,load:100};
                check((await ui.reviewInitialPercentageBasis({...args,gymId:'missing-gym'})).reason==='EXACT_PERCENTAGE_STOCK_REQUIRED'&&
                    (await ui.reviewInitialPercentageBasis({...args,workspaceRevision:before.revision-1})).reason==='PERCENTAGE_BASIS_VIEW_STALE_OR_ACTIVE'&&same(before,await fork.read()),'invalid and stale percentage requests refused');
                root.render(createElement(RewriteTrainingScreen,{session:ui}));
                await (await import('./browser-ui-navigation-pilot.mjs')).navigateTrainingPage(document,'Program');
                const fill=async()=>{
                    (await wait(()=>button('Load initial basis options'),'load percentage options')).click();
                    const select=await wait(()=>{const e=host.querySelector('[data-percentage-scope]');return e&&!e.disabled?e:null;},'actual settled scope selection');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(select,scope.id);select.dispatchEvent(new Event('change',{bubbles:true}));
                    const stock=await wait(()=>{const e=host.querySelector('[data-percentage-binding]');return e&&!e.disabled?e:null;},'actual settled stock selection');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(stock,binding.id);stock.dispatchEvent(new Event('change',{bubbles:true}));
                    const field=await wait(()=>{const e=host.querySelector('[data-percentage-load]');return e&&!e.disabled?e:null;},'actual percentage basis input');
                    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(field,'100');field.dispatchEvent(new Event('input',{bubbles:true}));
                    (await wait(()=>button('Review initial percentage basis'),'review initial basis')).click();
                    return wait(()=>host.querySelector('[data-initial-percentage-review]'),'mounted exact percentage review');
                };
                const panel=await fill();
                const {reviewProtocolLoads}=await import('./percentage-prescription.mjs');
                const identity={exerciseId:'barbell_bench',slotId:scope.slotId,gymId,equipmentInstanceId,attachmentId};
                const displayed=[...panel.querySelectorAll('[data-percentage-forecast-week]')];
                check(displayed.length===4&&Number(panel.querySelector('[data-reviewed-percentage-basis]').dataset.reviewedPercentageBasis)===100&&
                    panel.textContent.includes('Percentage verified stock')&&panel.textContent.includes('Percentage bench')&&same(before,await fork.read()),'exact mounted four-week percentage disclosure');
                const expectedBasis={approved:true,planId:plan.id,blockId:scope.blockId,kind:scope.basisKind,identity,revision:'expected-basis',
                    approvedAt:barWall,load:100,unit:'lb'};
                const expected=plan.weeks.filter(w=>w.blockId===scope.blockId).map(week=>reviewProtocolLoads({protocol:week.sessions[0].exercises[0].prescription.percentageProtocol,basis:expectedBasis,
                    identity,planId:plan.id,inventory,asOf:barWall}));
                check(expected.every(r=>r.status==='progression_review')&&displayed.every((el,i)=>same([...el.querySelectorAll('[data-percentage-forecast-load]')].map(e=>Number(e.dataset.percentageForecastLoad)),expected[i].targets.map(t=>t.load))),'exact canonical stock forecasts');
                check((await ui.acceptPlanSettings({accepted:true,fingerprint:'wrong'})).reason==='EXACT_PLAN_SETTINGS_APPROVAL_REQUIRED'&&same(before,await fork.read()),'incorrect basis approval refused');
                (await wait(()=>button('Cancel review'),'cancel percentage review')).click();
                await wait(()=>!host.querySelector('[data-settings-review]'),'cancel closed');check(same(before,await fork.read()),'basis cancellation immutable');
                (await wait(()=>button('Review initial percentage basis'),'re-review basis')).click();
                (await wait(()=>button('Apply reviewed settings'),'apply basis')).click();
                await wait(()=>host.querySelector('[data-saved-percentage-basis]')&&!host.querySelector('[data-settings-review]'),'actual basis saved');
                const saved=await fork.read(),savedPlan=saved.plans.find(p=>p.id===plan.id),basis=savedPlan.trainingMaxBases[0];
                check(basis.load===100&&same(basis.identity,identity)&&same(savedPlan.weeks,plan.weeks)&&same(savedPlan.calendar,plan.calendar)&&
                    same(saved.finishedWorkouts,before.finishedWorkouts)&&same(saved.coachingReceipts,before.coachingReceipts),'basis only committed');
                (await wait(()=>button('Undo last settings change'),'undo basis')).click();
                await wait(()=>!host.querySelector('[data-saved-percentage-basis]')&&!button('Undo last settings change'),'basis undone');
                const undone=await fork.read(),undonePlan=undone.plans.find(p=>p.id===plan.id);
                check(same(undonePlan.weeks,plan.weeks)&&same(undonePlan.calendar,plan.calendar)&&same(undonePlan.trainingMaxBases,plan.trainingMaxBases)&&
                    same(undone.finishedWorkouts,before.finishedWorkouts),'exact basis undo');
                await fill();(await wait(()=>button('Apply reviewed settings'),'reapply basis')).click();
                await wait(()=>host.querySelector('[data-saved-percentage-basis]')&&!host.querySelector('[data-settings-review]'),'basis reapplied');
                const reboundBefore=await fork.read(),reboundPlan=reboundBefore.plans.find(p=>p.id===plan.id),previousBasis=reboundPlan.trainingMaxBases[0];
                basisWall=barWall+1000;
                const rebindOptions=await ui.readInitialPercentageOptions({workspaceRevision:reboundBefore.revision});
                const rebindScope=rebindOptions.rebindScopes?.find(s=>s.id===scope.id),destination=rebindScope?.bindings.find(b=>b.equipmentInstanceId===replacementId);
                check(!rebindOptions.scopes.length&&rebindScope&&same(rebindScope.previousBasis,previousBasis)&&destination?.gymId===gymId&&
                    rebindScope.bindings.every(b=>b.gymId===gymId&&b.unit==='lb'&&b.equipmentInstanceId!==equipmentInstanceId)&&same(reboundBefore,await fork.read()),'exact rebind options');
                const rebindArgs={...args,workspaceRevision:reboundBefore.revision,mode:'rebind',load:90};
                check((await ui.reviewInitialPercentageBasis(rebindArgs)).reason==='PERCENTAGE_EQUIPMENT_REBIND_UNRESOLVED'&&
                    (await ui.reviewInitialPercentageBasis({...rebindArgs,gymId:barGymId,equipmentInstanceId:'physical-bench'})).reason==='PERCENTAGE_EQUIPMENT_REBIND_UNRESOLVED'&&
                    same(reboundBefore,await fork.read()),'same equipment and other gym rebind refused');
                const selectEnabled=async(selector,value)=>{
                    const field=await wait(()=>{const e=host.querySelector(selector);return e&&!e.disabled?e:null;},'settled '+selector);
                    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(field,value);field.dispatchEvent(new Event('change',{bubbles:true}));
                };
                (await wait(()=>button('Load equipment rebind options'),'actual rebind options')).click();
                await wait(()=>host.querySelector('[data-percentage-mode="rebind"]'),'mounted rebind mode');
                await selectEnabled('[data-percentage-scope]',scope.id);await selectEnabled('[data-percentage-binding]',destination.id);
                const rebindLoad=await wait(()=>{const e=host.querySelector('[data-percentage-load]');return e&&!e.disabled?e:null;},'explicit new rebind load');
                check(rebindLoad.value==='','old numerical basis not carried forward');
                Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(rebindLoad,'90');rebindLoad.dispatchEvent(new Event('input',{bubbles:true}));
                const reviewRebind=async()=>{(await wait(()=>button('Review percentage equipment rebind'),'review rebind')).click();return wait(()=>host.querySelector('[data-percentage-rebind-review]'),'actual rebind review');};
                const rebindPanel=await reviewRebind(),newIdentity={...identity,equipmentInstanceId:replacementId};
                const newBasis={...expectedBasis,identity:newIdentity,load:90,approvedAt:basisWall};
                const rebindExpected=plan.weeks.filter(w=>w.blockId===scope.blockId).map(week=>reviewProtocolLoads({protocol:week.sessions[0].exercises[0].prescription.percentageProtocol,basis:newBasis,
                    identity:newIdentity,planId:plan.id,inventory,asOf:basisWall}));
                check(Number(rebindPanel.querySelector('[data-reviewed-previous-percentage-basis]').dataset.reviewedPreviousPercentageBasis)===100&&
                    Number(rebindPanel.querySelector('[data-reviewed-percentage-basis]').dataset.reviewedPercentageBasis)===90&&
                    (rebindPanel.textContent.includes(replacementId)||rebindPanel.textContent.includes('Percentage replacement bench')),'explicit before/destination disclosure');
                const forecastRows=[...rebindPanel.querySelectorAll('[data-percentage-forecast-week]')];
                check(forecastRows.length===4&&rebindExpected.every(r=>r.status==='progression_review')&&forecastRows.every((el,i)=>
                    same([...el.querySelectorAll('[data-percentage-forecast-load]')].map(e=>Number(e.dataset.percentageForecastLoad)),rebindExpected[i].targets.map(t=>t.load)))&&
                    same(reboundBefore,await fork.read()),'exact rebind canonical forecasts read only');
                (await wait(()=>button('Cancel review'),'cancel rebind')).click();
                await wait(()=>!host.querySelector('[data-settings-review]'),'rebind cancelled');check(same(reboundBefore,await fork.read()),'rebind cancel immutable');
                await reviewRebind();(await wait(()=>button('Apply reviewed settings'),'apply rebind')).click();
                await wait(()=>Number(host.querySelector('[data-saved-percentage-basis]')?.dataset.basisLoad)===90&&!host.querySelector('[data-settings-review]'),'rebind committed');
                const rebound=await fork.read(),newPlan=rebound.plans.find(p=>p.id===plan.id);
                check(newPlan.trainingMaxBases.length===1&&same(newPlan.trainingMaxBases[0].identity,newIdentity)&&newPlan.trainingMaxBases[0].load===90&&
                    same(newPlan.weeks,reboundPlan.weeks)&&same(newPlan.calendar,reboundPlan.calendar)&&same(rebound.finishedWorkouts,reboundBefore.finishedWorkouts)&&
                    same(rebound.coachingReceipts,reboundBefore.coachingReceipts),'rebind changes only basis');
                const coldRebind=await openFork();try{check(same(rebound,await coldRebind.read()),'rebind cold replay');}finally{coldRebind.close();}
                (await wait(()=>button('Undo last settings change'),'undo rebind')).click();
                await wait(()=>Number(host.querySelector('[data-saved-percentage-basis]')?.dataset.basisLoad)===100&&!button('Undo last settings change'),'rebind undone');
                const rebindUndone=await fork.read(),restoredPlan=rebindUndone.plans.find(p=>p.id===plan.id);
                check(same(restoredPlan.trainingMaxBases,reboundPlan.trainingMaxBases)&&same(restoredPlan.weeks,reboundPlan.weeks)&&
                    same(restoredPlan.calendar,reboundPlan.calendar)&&same(rebindUndone.finishedWorkouts,reboundBefore.finishedWorkouts),'exact basis restored');
                percentageRebindEvidence={actual:true,explicitNewBasis:true,exactOptions:true,sameEquipmentRefused:true,otherGymRefused:true,
                    canonicalForecasts:4,cancel:true,commit:true,coldReplay:true,undo:true,historyUnchanged:true};
                basisWall=barWall+1000;
                w=await fork.read();const issuedPlan=w.plans.find(p=>p.id===plan.id),next=calendarToday(issuedPlan,barDay).next;
                const start=await pc.reviewStart({expectedWorkspaceRevision:w.revision,expectedPlanRevision:issuedPlan.revision,
                    planId:plan.id,sessionId:next.id,workoutId:'percentage-basis-workout',today:barDay,issuedAt:barWall,
                    equipment:[{slotId:scope.slotId,gymId,equipmentInstanceId,attachmentId,inventory}]});
                check(start.status==='workout_start_review'&&same(start.rows.filter(r=>r.kind==='working').map(r=>r.target.load),expected[0].targets.map(t=>t.load))&&same(w,await fork.read()),'registered basis exact workout preview '+JSON.stringify(start).slice(0,2200));
                check((await pc.start(start.request)).status==='training_ready','actual registered basis issuance');
                const issued=await fork.read();hardPercentageSource=structuredClone(issued);fork.close();fork=await openFork();
                check(same(issued,await fork.read())&&same(issued.finishedWorkouts,before.finishedWorkouts)&&same(issued.coachingReceipts,before.coachingReceipts),'basis and issuance cold replay');
                initialPercentageEvidence={actual:true,canonicalForecasts:4,stock:true,invalidRefused:true,staleRefused:true,wrongApprovalRefused:true,
                    cancel:true,commit:true,undo:true,actualIssuance:true,coldReplay:true,historyUnchanged:true};
                root.render(null);await wait(()=>!host.querySelector('[data-rewrite-page]'),'unmount initial percentage fixture');
                pc=createBrowserTrainingController(fork);
                const {restoreWorkout:restorePercentage,workoutReceipts:percentageReceipts}=await import('./session-runtime.mjs');
                const completedIds=[];
                for(let i=0;i<4;i++){
                    const date=addCalendarDays(barDay,i*7);
                    w=await fork.read();
                    if(i>0){
                        const current=w.plans.find(p=>p.id===plan.id),entry=calendarToday(current,date).next;
                        const reviewed=await pc.reviewStart({expectedWorkspaceRevision:w.revision,expectedPlanRevision:current.revision,
                            planId:plan.id,sessionId:entry.id,workoutId:'percentage-exposure-'+i,today:date,issuedAt:Date.parse(date+'T15:00Z'),
                            equipment:[{slotId:scope.slotId,gymId,equipmentInstanceId,attachmentId,inventory}]});
                        check(reviewed.status==='workout_start_review'&&same(w,await fork.read()),'percentage successor actual preview '+JSON.stringify(reviewed).slice(0,2500));
                        check((await pc.start(reviewed.request)).status==='training_ready','percentage successor issued');
                        w=await fork.read();
                    }
                    const workoutId=w.activeWorkout.workoutId;
                    const apply=async(type,extra={})=>{
                        const a=w.activeWorkout,result=await pc.event({expectedWorkspaceRevision:w.revision,today:date,
                            event:{id:a.workoutId+':'+(a.revision+1),type,workoutId:a.workoutId,expectedRevision:a.revision,at:a.lastEventAt+1000,...extra}});
                        check(result.status==='training_ready','percentage completed '+type+' '+JSON.stringify(result).slice(0,1800));w=await fork.read();
                    };
                    for(const r of [...w.activeWorkout.rows])await apply('complete',{rowId:r.id,actual:{load:r.target.load,reps:r.target.reps+(r.target.amrap?4:0),rir:r.target.rir,unit:'lb'}});
                    await apply('finish');
                    const snapshot=w.finishedWorkouts.find(x=>x.workoutId===workoutId),replay=restorePercentage(snapshot);
                    check(replay.status==='session_ready'&&same(replay.state,snapshot),'percentage exact completed replay');
                    const receipts=percentageReceipts(replay.state),stored=w.coachingReceipts.filter(x=>x.workoutId===workoutId);
                    check(receipts.status==='receipts_ready'&&stored.length===receipts.receipts.length&&stored.length>0&&receipts.receipts.every(r=>stored.some(x=>same(x,r))),'percentage exact receipt replay');
                    completedIds.push(workoutId);
                    if(i===0)interruptionSource=structuredClone(w);
                }
                const advanceBefore=await fork.read(),advancePlan=advanceBefore.plans.find(p=>p.id===plan.id);
                check(advancePlan.weeks.slice(0,4).every(w=>w.status==='completed')&&advancePlan.weeks.slice(4).every(w=>w.status==='planned'),'actual predecessor completed, future untouched');
                const date=addCalendarDays(barDay,28),wall=Date.parse(date+'T15:00Z');
                let advanceSerial=0;const advanceUI=createTrainingScreenSession(pc,{today:()=>date,clock:()=>({...barClock,wallMs:wall}),newId:()=> 'percentage-advance-'+(++advanceSerial)});
                await advanceUI.read();
                const available=await advanceUI.readInitialPercentageOptions({workspaceRevision:advanceBefore.revision});
                const target=available.advanceScopes?.[0],targetBinding=target?.bindings[0];
                check(available.advanceScopes?.length===1&&target.previousBasis.load===100&&targetBinding?.equipmentInstanceId===equipmentInstanceId&&target.bindings.length===1&&same(advanceBefore,await fork.read()),'exact next basis discovery');
                const advanceArgs={workspaceRevision:advanceBefore.revision,scopeId:target.id,gymId,equipmentInstanceId,attachmentId,mode:'advance',load:5};
                check((await advanceUI.reviewInitialPercentageBasis({...advanceArgs,equipmentInstanceId:replacementId})).reason==='EXACT_PREDECESSOR_PERCENTAGE_EQUIPMENT_REQUIRED'&&
                    (await advanceUI.reviewInitialPercentageBasis({...advanceArgs,load:100})).reason==='TRAINING_MAX_REVIEW_UNRESOLVED'&&same(advanceBefore,await fork.read()),'wrong equipment and oversized increment refused');
                const canonical=await advanceUI.reviewInitialPercentageBasis(advanceArgs);
                check(canonical.status==='operation_review'&&canonical.initialPercentageForecast.evidence.samples.length===4&&
                    same(canonical.initialPercentageForecast.evidence.samples.map(x=>x.workoutId),completedIds)&&canonical.initialPercentageForecast.evidence.samples[3].estimated1RM===null&&
                    same(advanceBefore,await fork.read()),'actual next basis canonical evidence '+JSON.stringify(canonical).slice(0,3000));
                root.render(createElement(RewriteTrainingScreen,{session:advanceUI}));
                await (await import('./browser-ui-navigation-pilot.mjs')).navigateTrainingPage(document,'Program');
                (await wait(()=>button('Load next 5/3/1 basis options'),'next block options')).click();
                await wait(()=>host.querySelector('[data-percentage-mode="advance"]'),'mounted advance mode');
                await selectEnabled('[data-percentage-scope]',target.id);await selectEnabled('[data-percentage-binding]',targetBinding.id);
                const increment=await wait(()=>{const e=host.querySelector('[data-percentage-load]');return e&&!e.disabled?e:null;},'next block increment');
                Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(increment,'5');increment.dispatchEvent(new Event('input',{bubbles:true}));
                const reviewNext=async()=>{(await wait(()=>button('Review next 5/3/1 basis'),'review next basis')).click();return wait(()=>host.querySelector('[data-percentage-advance-review]'),'mounted next basis review');};
                const nextPanel=await reviewNext(),forecast=canonical.initialPercentageForecast;
                check(Number(nextPanel.querySelector('[data-reviewed-percentage-basis]').dataset.reviewedPercentageBasis)===forecast.basis.load&&
                    same([...nextPanel.querySelectorAll('[data-percentage-advance-source]')].map(e=>e.dataset.percentageAdvanceSource),completedIds)&&
                    same([...nextPanel.querySelectorAll('[data-percentage-forecast-week]')].map(el=>[...el.querySelectorAll('[data-percentage-forecast-load]')].map(e=>Number(e.dataset.percentageForecastLoad))),forecast.forecasts.map(f=>f.targets.map(t=>t.load)))&&
                    same(advanceBefore,await fork.read()),'exact mounted earned or held basis and forecasts');
                (await wait(()=>button('Cancel review'),'cancel advance')).click();await wait(()=>!host.querySelector('[data-settings-review]'),'advance cancelled');
                check(same(advanceBefore,await fork.read()),'advance cancellation read only');
                await reviewNext();(await wait(()=>button('Apply reviewed settings'),'apply next basis')).click();
                await wait(()=>host.querySelectorAll('[data-saved-percentage-basis]').length===2&&!host.querySelector('[data-settings-review]'),'next basis saved');
                const advanced=await fork.read(),advancedPlan=advanced.plans.find(p=>p.id===plan.id);
                check(advancedPlan.trainingMaxBases.length===2&&same(advancedPlan.trainingMaxBases[0],advancePlan.trainingMaxBases[0])&&advancedPlan.trainingMaxBases[1].load===forecast.basis.load&&
                    same(advancedPlan.weeks,advancePlan.weeks)&&same(advancedPlan.calendar,advancePlan.calendar)&&same(advanced.finishedWorkouts,advanceBefore.finishedWorkouts)&&same(advanced.coachingReceipts,advanceBefore.coachingReceipts),'only next basis committed');
                const coldAdvance=await openFork();try{check(same(advanced,await coldAdvance.read()),'advance cold replay');}finally{coldAdvance.close();}
                (await wait(()=>button('Undo last settings change'),'undo advance')).click();
                await wait(()=>host.querySelectorAll('[data-saved-percentage-basis]').length===1&&!button('Undo last settings change'),'next basis undone');
                const undoneAdvance=await fork.read(),undoneAdvancePlan=undoneAdvance.plans.find(p=>p.id===plan.id);
                check(same(undoneAdvancePlan.trainingMaxBases,advancePlan.trainingMaxBases)&&same(undoneAdvancePlan.weeks,advancePlan.weeks)&&
                    same(undoneAdvancePlan.calendar,advancePlan.calendar)&&same(undoneAdvance.finishedWorkouts,advanceBefore.finishedWorkouts),'advance exact undo');
                const appliedAgain=await advanceUI.reviewInitialPercentageBasis({...advanceArgs,workspaceRevision:undoneAdvance.revision});
                check(appliedAgain.status==='operation_review'&&same(appliedAgain.initialPercentageForecast.forecasts,forecast.forecasts)&&
                    (await advanceUI.acceptPlanSettings({accepted:true,fingerprint:appliedAgain.approvalFingerprint})).status==='transaction_committed','exact next individual basis reapplied');
                w=await fork.read();const readyPlan=w.plans.find(p=>p.id===plan.id),nextEntry=calendarToday(readyPlan,date).next;
                const nextWorkout=await pc.reviewStart({expectedWorkspaceRevision:w.revision,expectedPlanRevision:readyPlan.revision,planId:plan.id,
                    sessionId:nextEntry.id,workoutId:'percentage-next-issued',today:date,issuedAt:wall,
                    equipment:[{slotId:scope.slotId,gymId,equipmentInstanceId,attachmentId,inventory}]});
                check(nextWorkout.status==='workout_start_review'&&same(nextWorkout.rows.filter(r=>r.kind==='working').map(r=>r.target.load),
                    forecast.forecasts[0].targets.map(t=>t.load))&&same(w,await fork.read()),'exact advanced individual issuance review');
                check((await pc.start(nextWorkout.request)).status==='training_ready','actual next individual block issued');
                const issuedNext=await fork.read(),replayedNext=restorePercentage(issuedNext.activeWorkout);
                check(replayedNext.status==='session_ready'&&same(replayedNext.state,issuedNext.activeWorkout)&&
                    same(issuedNext.activeWorkout.issuance.exercises[0].percentageBasis,readyPlan.trainingMaxBases[1])&&
                    same(issuedNext.finishedWorkouts,advanceBefore.finishedWorkouts)&&same(issuedNext.coachingReceipts,advanceBefore.coachingReceipts),'actual next individual basis, unchanged receipts and replay');
                root.render(null);await wait(()=>!host.querySelector('[data-rewrite-page]'),'unmount next individual fixture');
                fork.close();fork=await openFork();check(same(issuedNext,await fork.read()),'next individual active issuance cold replay');
                percentageAdvanceEvidence={actual:true,completedWorkouts:4,exactReceipts:true,exactEquipment:true,oversizedRefused:true,wrongEquipmentRefused:true,
                    previous:100,next:forecast.basis.load,reason:forecast.evidence.reason,canonicalForecasts:4,actualCommit:true,cancel:true,undo:true,coldReplay:true,
                    reapply:true,nextIssuance:true,nextColdReplay:true,historyUnchanged:true};
            }finally{root.unmount();host.remove();fork.close();await new Promise((resolve,reject)=>{const req=indexedDB.deleteDatabase(dbName);
                req.onsuccess=()=>resolve();req.onerror=()=>reject(req.error);req.onblocked=()=>reject(Error('percentage fork cleanup blocked'));});}
            check(same(bw,await store.read()),'initial percentage fork retains original workspace');
        }
        // Independent fork of the real completed first exposure: returning
        // after four weeks must not mutate the accepted advancement journey.
        {
            const {REWRITE_WORKSPACE_DB}=await import('./browser-workspace-store.mjs'),dbName=REWRITE_WORKSPACE_DB+'-percentage-return';
            const raw=JSON.stringify({schemaVersion:1,workspace:interruptionSource,fingerprint:await fingerprint(interruptionSource)});
            await new Promise((resolve,reject)=>{const req=indexedDB.open(dbName,1);req.onupgradeneeded=()=>req.result.createObjectStore('workspace');req.onerror=()=>reject(req.error);
                req.onsuccess=()=>{const db=req.result,tx=db.transaction('workspace','readwrite');tx.oncomplete=()=>{db.close();resolve();};tx.onabort=()=>reject(tx.error);tx.objectStore('workspace').put(raw,'current');};});
            const openFork=()=>openBrowserWorkspaceStore({indexedDB:{open:(name,version)=>indexedDB.open(dbName,version)},ownership:owner});
            let fork=await openFork();const pc=createBrowserTrainingController(fork),host=document.createElement('div');document.body.append(host);const root=createRoot(host);
            const wait=async(fn,msg)=>{const until=Date.now()+15000;while(Date.now()<until){const r=fn();if(r)return r;await new Promise(r=>setTimeout(r,25));}throw Error(msg+' '+host.textContent.slice(-3000));};
            const button=title=>[...host.querySelectorAll('button')].find(b=>b.textContent===title&&!b.disabled);
            try{
                const before=await fork.read(),plan=before.plans.find(p=>p.id==='browser-initial-percentage'),basis=plan.trainingMaxBases[0],identity=basis.identity,
                    {gymId,equipmentInstanceId,attachmentId}=identity,inventory={kind:'grid',unit:'lb',minimum:5,maximum:500,increment:.5};
                let date=addCalendarDays(barDay,7),serial=0;
                const ui=createTrainingScreenSession(pc,{today:()=>date,clock:()=>({...barClock,wallMs:Date.parse(date+'T15:00Z')}),newId:()=> 'percentage-return-'+(++serial)});
                await ui.select(plan.id);
                const options=await ui.readInitialPercentageOptions({workspaceRevision:before.revision}),scope=options.recalibrationScopes[0],binding=scope.bindings[0];
                check(options.recalibrationScopes.length===1&&scope.fromWeek===2&&scope.bindings.length===1&&same(scope.previousBasis,basis)&&same(before,await fork.read()),'exact partial percentage block options');
                const args={workspaceRevision:before.revision,scopeId:scope.id,gymId,equipmentInstanceId,attachmentId,mode:'return_recalibrate',load:90};
                const premature=await ui.reviewInitialPercentageBasis(args),clean=await ui.reviewInitialPercentageBasis({...args,mode:'recalibrate'});
                check(premature.reason==='PERCENTAGE_RECALIBRATION_UNRESOLVED'&&premature.detail.reason==='INTERRUPTION_GAP_REVIEW_REQUIRED'&&
                    clean.reason==='PERCENTAGE_RECALIBRATION_UNRESOLVED'&&clean.detail.reason==='ACTUAL_EFFORT_SHORTFALL_REQUIRED'&&same(before,await fork.read()),'short gap and clean effort reduction refused');
                date=addCalendarDays(barDay,28);
                const excessive=await ui.reviewInitialPercentageBasis({...args,load:99});
                check(excessive.reason==='PERCENTAGE_RECALIBRATION_UNRESOLVED'&&excessive.detail.reason==='BOUNDED_RECALIBRATION_LOAD_REQUIRED'&&same(before,await fork.read()),'excessive return basis refused');
                const canonical=await ui.reviewInitialPercentageBasis(args),f=canonical.initialPercentageForecast;
                check(canonical.status==='operation_review'&&f.record.basis.load===90&&f.effectiveWeek===2&&f.forecasts.length===3&&
                    f.record.interruption.days>=21&&same(f.evidence.forecasts.map(r=>r.targets.map(t=>({...t,percentage:true}))),f.forecasts.map(r=>r.targets))&&same(before,await fork.read()),'canonical return reduction '+JSON.stringify(canonical).slice(0,2000));
                root.render(createElement(RewriteTrainingScreen,{session:ui}));await (await import('./browser-ui-navigation-pilot.mjs')).navigateTrainingPage(document,'Program');
                (await wait(()=>button('Review return after time off'),'actual return options')).click();
                await wait(()=>host.querySelector('[data-percentage-mode="return_recalibrate"]'),'actual return mode');
                for(const [selector,value] of [['[data-percentage-scope]',scope.id],['[data-percentage-binding]',binding.id]]){
                    const field=await wait(()=>{const e=host.querySelector(selector);return e&&!e.disabled?e:null;},selector);
                    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(field,value);field.dispatchEvent(new Event('change',{bubbles:true}));
                }
                const field=await wait(()=>{const e=host.querySelector('[data-percentage-load]');return e&&!e.disabled?e:null;},'return load');
                Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(field,'90');field.dispatchEvent(new Event('input',{bubbles:true}));
                const review=async()=>{(await wait(()=>button('Review reduced remaining basis'),'review return reduction')).click();return wait(()=>host.querySelector('[data-percentage-recalibration-review]'),'mounted return review');};
                const panel=await review();
                check(panel.querySelector('[data-effective-percentage-week]').dataset.effectivePercentageWeek==='2'&&
                    panel.textContent.includes(String(f.record.interruption.days)+' days')&&
                    same([...panel.querySelectorAll('[data-percentage-forecast-week]')].map(el=>[...el.querySelectorAll('[data-percentage-forecast-load]')].map(t=>Number(t.dataset.percentageForecastLoad))),f.forecasts.map(r=>r.targets.map(t=>t.load)))&&same(before,await fork.read()),'actual exact return disclosure');
                (await wait(()=>button('Cancel review'),'cancel return')).click();await wait(()=>!host.querySelector('[data-settings-review]'),'return cancelled');
                check(same(before,await fork.read()),'return cancel read only');
                await review();(await wait(()=>button('Apply reviewed settings'),'apply return')).click();
                await wait(()=>host.querySelector('[data-saved-percentage-recalibration]')&&!host.querySelector('[data-settings-review]'),'return record saved');
                const committed=await fork.read(),cp=committed.plans.find(p=>p.id===plan.id);
                check(cp.percentageRecalibrations.length===1&&cp.percentageRecalibrations[0].basis.load===90&&same(cp.trainingMaxBases,plan.trainingMaxBases)&&
                    same(cp.weeks,plan.weeks)&&same(cp.calendar,plan.calendar)&&same(committed.finishedWorkouts,before.finishedWorkouts)&&
                    same(committed.coachingReceipts,before.coachingReceipts),'append recalibration only');
                const cold=await openFork();try{check(same(committed,await cold.read()),'return cold replay');}finally{cold.close();}
                (await wait(()=>button('Undo last settings change'),'undo return')).click();
                await wait(()=>!host.querySelector('[data-saved-percentage-recalibration]')&&!button('Undo last settings change'),'return undone');
                const undone=await fork.read(),up=undone.plans.find(p=>p.id===plan.id);
                check(same(up.trainingMaxBases,plan.trainingMaxBases)&&same(up.percentageRecalibrations,plan.percentageRecalibrations)&&same(up.weeks,plan.weeks)&&
                    same(up.calendar,plan.calendar)&&same(undone.finishedWorkouts,before.finishedWorkouts)&&same(undone.coachingReceipts,before.coachingReceipts),'exact return undo');
                const again=await ui.reviewInitialPercentageBasis({...args,workspaceRevision:undone.revision});
                check(again.status==='operation_review'&&(await ui.acceptPlanSettings({accepted:true,fingerprint:again.approvalFingerprint})).status==='transaction_committed','return reduction reapplied');
                const ready=await fork.read(),rp=ready.plans.find(p=>p.id===plan.id),next=calendarToday(rp,date).next;
                const start=await pc.reviewStart({expectedWorkspaceRevision:ready.revision,expectedPlanRevision:rp.revision,planId:plan.id,
                    sessionId:next.id,workoutId:'percentage-return-issued',today:date,issuedAt:Date.parse(date+'T15:00Z'),
                    equipment:[{slotId:identity.slotId,gymId,equipmentInstanceId,attachmentId,inventory}]});
                check(start.status==='workout_start_review'&&same(start.rows.filter(r=>r.kind==='working').map(r=>r.target.load),f.forecasts[0].targets.map(t=>t.load))&&
                    same(ready,await fork.read()),'actual resumed percentage forecast');
                check((await pc.start(start.request)).status==='training_ready','return actual issuance');
                const issued=await fork.read();root.render(null);await wait(()=>!host.querySelector('[data-rewrite-page]'),'unmount return');
                fork.close();fork=await openFork();check(same(issued,await fork.read())&&same(issued.finishedWorkouts,before.finishedWorkouts)&&
                    same(issued.coachingReceipts,before.coachingReceipts),'return active cold replay preserves completed history');
                percentageRecalibrationEvidence={actual:true,previous:100,next:90,fromWeek:2,days:f.record.interruption.days,canonicalForecasts:3,shortGapRefused:true,
                    cleanEffortRefused:true,excessiveBasisRefused:true,cancel:true,commit:true,undo:true,reapply:true,actualIssuance:true,coldReplay:true,historyUnchanged:true};
            }finally{root.unmount();host.remove();fork.close();await new Promise((resolve,reject)=>{const req=indexedDB.deleteDatabase(dbName);req.onsuccess=()=>resolve();req.onerror=()=>reject(req.error);req.onblocked=()=>reject(Error('return fork cleanup blocked'));});}
            check(same(bw,await store.read()),'return fork retains original workspace');
        }
        // Fork the actual first issued percentage workout, record a hard
        // miss through the runtime, then review reduction and recovery.
        {
            const {REWRITE_WORKSPACE_DB}=await import('./browser-workspace-store.mjs'),dbName=REWRITE_WORKSPACE_DB+'-percentage-hard-recovery';
            const raw=JSON.stringify({schemaVersion:1,workspace:hardPercentageSource,fingerprint:await fingerprint(hardPercentageSource)});
            await new Promise((resolve,reject)=>{const req=indexedDB.open(dbName,1);
                req.onupgradeneeded=()=>req.result.createObjectStore('workspace');req.onerror=()=>reject(req.error);
                req.onsuccess=()=>{const db=req.result,tx=db.transaction('workspace','readwrite');
                    tx.oncomplete=()=>{db.close();resolve();};tx.onabort=()=>{db.close();reject(tx.error);};tx.objectStore('workspace').put(raw,'current');};});
            const openFork=()=>openBrowserWorkspaceStore({indexedDB:{open:(name,version)=>indexedDB.open(dbName,version)},ownership:owner});
            let fork=await openFork(),pc=createBrowserTrainingController(fork),w=await fork.read(),date=barDay;
            const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
            const wait=async(fn,msg)=>{const until=Date.now()+15000;while(Date.now()<until){const r=fn();if(r)return r;await new Promise(r=>setTimeout(r,25));}throw Error(msg+' '+host.textContent.slice(-3500));};
            const button=title=>[...host.querySelectorAll('button')].find(b=>b.textContent===title&&!b.disabled);
            const {restoreWorkout:replay,workoutReceipts:receipts}=await import('./session-runtime.mjs');
            const source=w,planId='browser-initial-percentage',plan=source.plans.find(p=>p.id===planId),original=plan.trainingMaxBases[0],identity=original.identity,
                {gymId,equipmentInstanceId,attachmentId,slotId}=identity,inventory={kind:'grid',unit:'lb',minimum:5,maximum:500,increment:.5};
            const completedIds=[];
            const finish=async(hard=false,strongTop=false)=>{
                const workoutId=w.activeWorkout.workoutId;
                const apply=async(type,extra={})=>{
                    const a=w.activeWorkout,r=await pc.event({expectedWorkspaceRevision:w.revision,today:date,event:{
                        id:workoutId+':'+(a.revision+1),type,workoutId,expectedRevision:a.revision,at:a.lastEventAt+1000,...extra}});
                    check(r.status==='training_ready','hard recovery '+type+' '+JSON.stringify(r).slice(0,1800));w=await fork.read();
                };
                for(const row of [...w.activeWorkout.rows]){
                    const miss=hard&&row.position===3;
                    await apply('complete',{rowId:row.id,actual:{load:row.target.load,reps:miss?3:row.target.reps+(strongTop&&row.kind==='working'&&row.position===3?1:0),rir:miss?0:row.target.rir,unit:row.target.unit}});
                }
                await apply('finish');
                const snapshot=w.finishedWorkouts.find(x=>x.workoutId===workoutId),r=replay(snapshot),stored=w.coachingReceipts.filter(x=>x.workoutId===workoutId);
                const actual=r.status==='session_ready'?receipts(r.state):null;
                check(r.status==='session_ready'&&same(r.state,snapshot)&&actual?.status==='receipts_ready'&&stored.length===actual.receipts.length&&stored.length>0&&
                    actual.receipts.every(x=>stored.some(y=>same(x,y))),'hard recovery exact completed receipts');
                completedIds.push(workoutId);
            };
            const reviewStart=async(id)=>{
                const current=w.plans.find(p=>p.id===planId),entry=calendarToday(current,date).next;
                return pc.reviewStart({expectedWorkspaceRevision:w.revision,expectedPlanRevision:current.revision,planId,sessionId:entry.id,
                    workoutId:id,today:date,issuedAt:Date.parse(date+'T15:00Z'),equipment:[{slotId,gymId,equipmentInstanceId,attachmentId,inventory}]});
            };
            try{
                await finish(true);date=addCalendarDays(barDay,7);
                const before=w,failedPlan=before.plans.find(p=>p.id===planId),blocked=await reviewStart('hard-recovery-blocked');
                check(blocked.status!=='workout_start_review'&&JSON.stringify(blocked).includes('PERCENTAGE_EXPOSURE_REVIEW_REQUIRED')&&same(before,await fork.read()),'actual failed exposure blocks next issuance');
                let serial=0;const ui=createTrainingScreenSession(pc,{today:()=>date,clock:()=>({...barClock,wallMs:Date.parse(date+'T15:00Z')}),newId:()=> 'hard-recovery-ui-'+(++serial)});
                await ui.select(planId);
                const choices=await ui.readInitialPercentageOptions({workspaceRevision:before.revision}),scope=choices.recalibrationScopes[0],binding=scope.bindings[0];
                check(choices.recalibrationScopes.length===1&&scope.fromWeek===2&&same(scope.previousBasis,original)&&binding.equipmentInstanceId===equipmentInstanceId,'hard exact suffix and stock');
                const args={workspaceRevision:before.revision,scopeId:scope.id,gymId,equipmentInstanceId,attachmentId,mode:'recalibrate',load:88};
                const excessive=await ui.reviewInitialPercentageBasis({...args,load:99});
                check(excessive.reason==='PERCENTAGE_RECALIBRATION_UNRESOLVED'&&excessive.detail.reason==='BOUNDED_RECALIBRATION_LOAD_REQUIRED','hard reduction bound refused');
                const reviewed=await ui.reviewInitialPercentageBasis(args),f=reviewed.initialPercentageForecast;
                check(reviewed.status==='operation_review'&&f.record.basis.load===88&&f.effectiveWeek===2&&f.forecasts.length===3&&
                    same(f.evidence.hardPositions,[3])&&f.evidence.workoutId===completedIds[0]&&same(f.evidence.forecasts.map(r=>r.targets.map(t=>({...t,percentage:true}))),f.forecasts.map(r=>r.targets))&&
                    same(before,await fork.read()),'canonical hard miss reduction '+JSON.stringify(reviewed).slice(0,2200));
                root.render(createElement(RewriteTrainingScreen,{session:ui}));await (await import('./browser-ui-navigation-pilot.mjs')).navigateTrainingPage(document,'Program');
                const fill=async(title,mode,scope,binding,load,reviewTitle,marker)=>{
                    (await wait(()=>button(title),'load '+mode)).click();await wait(()=>host.querySelector('[data-percentage-mode="'+mode+'"]'),'actual '+mode);
                    for(const [selector,value] of [['[data-percentage-scope]',scope.id],['[data-percentage-binding]',binding.id]]){
                        const field=await wait(()=>{const e=host.querySelector(selector);return e&&!e.disabled?e:null;},selector);
                        Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(field,value);field.dispatchEvent(new Event('change',{bubbles:true}));
                    }
                    const field=await wait(()=>{const e=host.querySelector('[data-percentage-load]');return e&&!e.disabled?e:null;},'load '+mode);
                    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(field,String(load));field.dispatchEvent(new Event('input',{bubbles:true}));
                    const review=async()=>{(await wait(()=>button(reviewTitle),'review '+mode)).click();return wait(()=>host.querySelector(marker),'actual review '+mode);};
                    return {panel:await review(),review};
                };
                const mounted=await fill('Review a mid-block reduction','recalibrate',scope,binding,88,'Review reduced remaining basis','[data-percentage-recalibration-review]');
                check(mounted.panel.textContent.includes('Verified hard set positions: 3')&&mounted.panel.textContent.includes(completedIds[0])&&
                    same([...mounted.panel.querySelectorAll('[data-percentage-forecast-week]')].map(el=>[...el.querySelectorAll('[data-percentage-forecast-load]')].map(t=>Number(t.dataset.percentageForecastLoad))),f.forecasts.map(r=>r.targets.map(t=>t.load)))&&
                    same(before,await fork.read()),'mounted hard source and canonical forecasts');
                (await wait(()=>button('Cancel review'),'cancel hard reduction')).click();await wait(()=>!host.querySelector('[data-settings-review]'),'hard cancelled');
                check(same(before,await fork.read()),'hard cancel read only');
                await mounted.review();(await wait(()=>button('Apply reviewed settings'),'apply hard reduction')).click();
                await wait(()=>host.querySelector('[data-saved-percentage-recalibration]')&&!host.querySelector('[data-settings-review]'),'hard record saved');
                const committed=await fork.read(),cp=committed.plans.find(p=>p.id===planId);
                check(cp.percentageRecalibrations.length===1&&cp.percentageRecalibrations[0].basis.load===88&&same(cp.trainingMaxBases,failedPlan.trainingMaxBases)&&
                    same(cp.weeks,failedPlan.weeks)&&same(cp.calendar,failedPlan.calendar)&&same(committed.finishedWorkouts,before.finishedWorkouts)&&same(committed.coachingReceipts,before.coachingReceipts),'hard record append only');
                const cold=await openFork();try{check(same(committed,await cold.read()),'hard record cold replay');}finally{cold.close();}
                (await wait(()=>button('Undo last settings change'),'undo hard reduction')).click();await wait(()=>!host.querySelector('[data-saved-percentage-recalibration]')&&!button('Undo last settings change'),'hard undone');
                const undone=await fork.read(),up=undone.plans.find(p=>p.id===planId);
                check(same(up.percentageRecalibrations,failedPlan.percentageRecalibrations)&&same(up.trainingMaxBases,failedPlan.trainingMaxBases)&&same(up.weeks,failedPlan.weeks)&&
                    same(up.calendar,failedPlan.calendar)&&same(undone.finishedWorkouts,before.finishedWorkouts)&&same(undone.coachingReceipts,before.coachingReceipts),'hard exact undo');
                const again=await ui.reviewInitialPercentageBasis({...args,workspaceRevision:undone.revision});
                check(again.status==='operation_review'&&(await ui.acceptPlanSettings({accepted:true,fingerprint:again.approvalFingerprint})).status==='transaction_committed','hard basis reapplied');
                root.render(null);await wait(()=>!host.querySelector('[data-rewrite-page]'),'unmount hard review');
                for(let i=0;i<3;i++){
                    date=addCalendarDays(barDay,(i+1)*7);w=await fork.read();
                    const next=await reviewStart('hard-recovery-resumed-'+i);
                    check(next.status==='workout_start_review'&&same(next.rows.filter(r=>r.kind==='working').map(r=>r.target.load),f.forecasts[i].targets.map(t=>t.load))&&same(w,await fork.read()),'hard exact resumed preview '+JSON.stringify(next).slice(0,1800));
                    check((await pc.start(next.request)).status==='training_ready','hard actual resumed issuance');w=await fork.read();
                    check(w.activeWorkout.issuance.exercises[0].percentageBasis.load===88,'actual reduced basis retained');
                    // The productive 5/3/1 top set must demonstrate the next opening capacity.
                    // At half-pound stock, prescribed 83.5 x 1 @ 2 is below 74.5 x 5 @ 2 in the canonical capacity comparison.
                    await finish(false,i===1);
                }
                const completed=w,completedPlan=w.plans.find(p=>p.id===planId),productiveTop=completed.finishedWorkouts.find(x=>x.workoutId===completedIds[2]).rows.find(r=>r.kind==='working'&&r.position===3);
                check(productiveTop.actual.reps===productiveTop.issuedTarget.reps+1&&productiveTop.actual.load===productiveTop.issuedTarget.load&&productiveTop.actual.rir===productiveTop.issuedTarget.rir,'actual productive top set establishes opening capacity');
                date=addCalendarDays(barDay,28);
                const opts=await ui.readInitialPercentageOptions({workspaceRevision:completed.revision}),target=opts.recoverScopes[0],stock=target.bindings[0];
                check(opts.recoverScopes.length===1&&target.previousBasis.load===88&&stock.equipmentInstanceId===equipmentInstanceId&&same(completed,await fork.read()),'next recovery scope effective reduced basis');
                const recoverArgs={...args,mode:'recover',scopeId:target.id,workspaceRevision:completed.revision};
                const increase=await ui.reviewInitialPercentageBasis({...recoverArgs,load:90});
                check(increase.reason==='TRAINING_MAX_REVIEW_UNRESOLVED'&&increase.detail.reason==='RECOVERY_BOUNDED_BASIS_REQUIRED','recovery increase refused');
                const next=await ui.reviewInitialPercentageBasis(recoverArgs),nf=next.initialPercentageForecast;
                check(next.status==='operation_review'&&nf.basis.load===88&&nf.evidence.reason==='RECOVERY_CARRY_REDUCED_BASIS'&&
                    same(nf.evidence.workoutIds,completedIds)&&nf.forecasts.length===4&&same(nf.evidence.forecasts.map(rows=>rows.map(t=>({...t,percentage:true}))),nf.forecasts.map(r=>r.targets))&&same(completed,await fork.read()),'canonical recovery carry '+JSON.stringify(next).slice(0,2200));
                root.render(createElement(RewriteTrainingScreen,{session:ui}));await (await import('./browser-ui-navigation-pilot.mjs')).navigateTrainingPage(document,'Program');
                const mr=await fill('Load recovery block options','recover',target,stock,88,'Review next recovery basis','[data-percentage-recovery-review]');
                check(mr.panel.querySelector('[data-percentage-recovery-reason]').dataset.percentageRecoveryReason===nf.evidence.reason&&
                    same([...mr.panel.querySelectorAll('[data-percentage-recovery-source]')].map(x=>x.dataset.percentageRecoverySource),completedIds)&&
                    same([...mr.panel.querySelectorAll('[data-percentage-forecast-week]')].map(el=>[...el.querySelectorAll('[data-percentage-forecast-load]')].map(t=>Number(t.dataset.percentageForecastLoad))),nf.forecasts.map(r=>r.targets.map(t=>t.load)))&&
                    same(completed,await fork.read()),'mounted recovery carry exact review');
                (await wait(()=>button('Cancel review'),'cancel recovery carry')).click();await wait(()=>!host.querySelector('[data-settings-review]'),'carry cancelled');
                check(same(completed,await fork.read()),'carry cancel read only');
                await mr.review();(await wait(()=>button('Apply reviewed settings'),'apply recovery carry')).click();
                await wait(()=>host.querySelectorAll('[data-saved-percentage-basis]').length===2&&!host.querySelector('[data-settings-review]'),'carry committed');
                const carried=await fork.read(),carriedPlan=carried.plans.find(p=>p.id===planId);
                check(carriedPlan.trainingMaxBases[1].load===88&&same(carriedPlan.trainingMaxBases[0],original)&&
                    same(carriedPlan.percentageRecalibrations,completedPlan.percentageRecalibrations)&&same(carriedPlan.weeks,completedPlan.weeks)&&
                    same(carriedPlan.calendar,completedPlan.calendar)&&same(carried.finishedWorkouts,completed.finishedWorkouts)&&same(carried.coachingReceipts,completed.coachingReceipts),'carry append only');
                const coldCarry=await openFork();try{check(same(carried,await coldCarry.read()),'carry cold replay');}finally{coldCarry.close();}
                (await wait(()=>button('Undo last settings change'),'undo carry')).click();await wait(()=>host.querySelectorAll('[data-saved-percentage-basis]').length===1&&!button('Undo last settings change'),'carry undone');
                const restore=await fork.read(),restored=restore.plans.find(p=>p.id===planId);
                check(same(restored.trainingMaxBases,completedPlan.trainingMaxBases)&&same(restored.percentageRecalibrations,completedPlan.percentageRecalibrations)&&
                    same(restored.weeks,completedPlan.weeks)&&same(restored.calendar,completedPlan.calendar)&&same(restore.finishedWorkouts,completed.finishedWorkouts)&&
                    same(restore.coachingReceipts,completed.coachingReceipts),'carry exact undo');
                const reapplied=await ui.reviewInitialPercentageBasis({...recoverArgs,workspaceRevision:restore.revision});
                check(reapplied.status==='operation_review'&&(await ui.acceptPlanSettings({accepted:true,fingerprint:reapplied.approvalFingerprint})).status==='transaction_committed','carry reapplied');
                w=await fork.read();const issuance=await reviewStart('hard-recovery-next-issued');
                check(issuance.status==='workout_start_review'&&same(issuance.rows.filter(r=>r.kind==='working').map(r=>r.target.load),nf.forecasts[0].targets.map(t=>t.load))&&
                    same(w,await fork.read()),'carry next preview');
                check((await pc.start(issuance.request)).status==='training_ready','carry next actual issuance');
                const final=await fork.read();root.render(null);await wait(()=>!host.querySelector('[data-rewrite-page]'),'unmount carry');
                fork.close();fork=await openFork();check(same(final,await fork.read())&&same(final.finishedWorkouts,completed.finishedWorkouts)&&
                    same(final.coachingReceipts,completed.coachingReceipts)&&final.activeWorkout.issuance.exercises[0].percentageBasis.load===88,'carry actual next cold replay');
                percentageHardRecoveryEvidence={actual:true,hardPositions:[3],previous:100,reduced:88,effectiveWeek:2,completedWorkouts:4,exactReceipts:true,blockedBeforeReview:true,
                    reductionBoundRefused:true,remainingForecasts:3,reductionCommit:true,reductionUndo:true,reductionColdReplay:true,actualResumed:3,
                    carry:88,productiveTopActual:{load:productiveTop.actual.load,reps:productiveTop.actual.reps,rir:productiveTop.actual.rir},carryForecasts:4,carryIncreaseRefused:true,carryCommit:true,carryUndo:true,carryReapply:true,carryActualIssuance:true,carryColdReplay:true,historyUnchanged:true};
            }finally{root.unmount();host.remove();fork.close();await new Promise((resolve,reject)=>{const req=indexedDB.deleteDatabase(dbName);req.onsuccess=()=>resolve();req.onerror=()=>reject(req.error);req.onblocked=()=>reject(Error('hard recovery fork cleanup blocked'));});}
            check(same(bw,await store.read()),'hard recovery fork retains original workspace');
        }
        // Real constructed shared blocks in isolated forks, with one
        // reviewed basis for every saved linked slot. No fabricated actuals.
        for(const groupKind of ['531beg-fsl-v1','texas-v1']){
            const supplemental=groupKind==='531beg-fsl-v1',scheme=supplemental?'531beg':'texas',parts=supplemental?['t1','t2']:['tx_volume','tx_recovery','tx_intensity'],
                days=supplemental?['main','supplemental']:['volume','recovery','intensity'],sets=supplemental?[3,5]:[5,2,1],weeks=supplemental?4:1;
            const {REWRITE_WORKSPACE_DB}=await import('./browser-workspace-store.mjs'),dbName=REWRITE_WORKSPACE_DB+'-shared-'+scheme;
            const raw=JSON.stringify({schemaVersion:1,workspace:structuredClone(bw),fingerprint:await fingerprint(bw)});
            await new Promise((resolve,reject)=>{const req=indexedDB.open(dbName,1);
                req.onupgradeneeded=()=>req.result.createObjectStore('workspace');req.onerror=()=>reject(req.error);
                req.onsuccess=()=>{const db=req.result,tx=db.transaction('workspace','readwrite');
                    tx.oncomplete=()=>{db.close();resolve();};tx.onabort=()=>{db.close();reject(tx.error);};tx.objectStore('workspace').put(raw,'current');};});
            const openFork=()=>openBrowserWorkspaceStore({indexedDB:{open:(name,version)=>indexedDB.open(dbName,version)},ownership:owner});
            let fork=await openFork();let pc=createBrowserTrainingController(fork);
            const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
            const wait=async(fn,msg)=>{const until=Date.now()+15000;while(Date.now()<until){const r=fn();if(r)return r;await new Promise(r=>setTimeout(r,25));}throw Error(msg+' '+host.textContent.slice(-3500));};
            const button=title=>[...host.querySelectorAll('button')].find(b=>b.textContent===title&&!b.disabled);
            const choose=async(selector,value)=>{
                const field=await wait(()=>{const e=host.querySelector(selector);return e&&!e.disabled?e:null;},selector);
                Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(field,value);field.dispatchEvent(new Event('change',{bubbles:true}));
            };
            try{
                const construction=structuredClone(barConstruction),phase=construction.input.phases[0],total=sets.reduce((a,b)=>a+b,0),
                    planId='browser-shared-'+scheme,exerciseId='barbell_bench',gymId=barGymId,equipmentInstanceId='physical-bench',attachmentId='none';
                construction.preferences.name='Shared '+scheme+' fixture';
                construction.input.athleteDoseBounds=[{id:'direct.chest',min:total*1000,preferred:total*1000,max:total*1000,weight:3}];
                Object.assign(phase,{id:'shared-first',phase:'strength_accumulation',weeks,minimumWorkingSets:total,maximumWorkingSets:total,
                    days:days.map(id=>({id,maximumSeconds:3600,overheadSeconds:60,maxVisits:4,maxBarbellVisits:1})),
                    visits:days.map((dayId,i)=>({id:'shared-'+scheme+':'+dayId,exerciseId,dayId,requiredSets:sets[i],minimumVisitSets:sets[i],maximumSets:sets[i],
                        setupSeconds:60,activeSeconds:40,restSeconds:supplemental&&i===1?180:240,role:supplemental&&i===1?'secondary_strength':'primary_strength',
                        percentage:{scheme,...(supplemental?{tier:parts[i]}:{dayType:parts[i]})},loadingMode:'external_load',
                        progressionSelection:{status:'method_selected',method:'double',source:'auto',reason:'BROWSER_SHARED_PERCENTAGE_FIXTURE'}}))});
                construction.input.phases.push({...structuredClone(phase),id:'shared-next'});
                const made=await pc.reviewPlan({operation:'create_cycle',expectedWorkspaceRevision:bw.revision,targetPolicyVersion:'rewrite-v1',
                    newPlanId:planId,preferences:construction.preferences,construction,calendar:{},recordConstructionRecipe:true});
                check(made.status==='operation_review','shared '+scheme+' constructed fixture '+JSON.stringify(made).slice(0,2600));
                check((await pc.acceptPlan(made,{accepted:true,fingerprint:made.approvalFingerprint},'shared-'+scheme+'-create')).status==='transaction_committed','shared fixture saved');
                let w=await fork.read();
                // Register a distinct, exact half-pound stock gym for the
                // shared fixtures; the physical plate fixture is unchanged.
                const sharedGymId='shared-'+scheme+'-gym',sharedVariant='shared-'+scheme+'-bench',
                    stock={kind:'grid',unit:'lb',minimum:5,maximum:500,increment:.5};
                const gym={id:sharedGymId,label:'Shared '+scheme+' verified gym',active:true,equipment:['barbell','bench','rack'],
                    stocks:[{id:'shared-stock',label:'Half-pound stock',inventory:stock}],movements:[{exerciseId,
                        defaultId:sharedVariant,variants:[{id:sharedVariant,label:'Shared verified bench',active:true,stockId:'shared-stock',attachments:[attachmentId],defaultAttachmentId:attachmentId}]}]};
                const gymRequest={operationId:'shared-'+scheme+'-register',expectedWorkspaceRevision:w.revision,expectedRegistryRevision:w.gymRegistry.revision,
                    defaultGymId:w.gymRegistry.defaultGymId,gyms:[...w.gymRegistry.gyms,gym]};
                const gymReview=await pc.reviewGyms(gymRequest);check(gymReview.status==='gym_registry_review','shared stock review');
                check((await pc.saveGyms({request:gymRequest,review:gymReview,approval:{accepted:true,fingerprint:gymReview.approvalFingerprint}})).status==='gym_registry_update_ready','shared stock committed');
                let serial=0,date=barDay;
                const ui=createTrainingScreenSession(pc,{today:()=>date,clock:()=>({...barClock,wallMs:Date.parse(date+'T15:00Z')}),newId:()=> 'shared-'+scheme+'-'+(++serial)});
                await ui.select(planId);
                const before=await fork.read(),plan=before.plans.find(p=>p.id===planId),options=await ui.readInitialPercentageOptions({workspaceRevision:before.revision});
                const scope=options.sharedInitialScopes?.[0],binding=scope?.bindings.find(b=>b.gymId===sharedGymId);
                check(options.status==='initial_percentage_options_ready'&&options.sharedInitialScopes.length===1&&!options.sharedAdvanceScopes.length&&!options.scopes.length&&
                    scope.groupKind===groupKind&&scope.members.length===parts.length&&same(scope.members.map(m=>m.part),parts)&&binding?.equipmentInstanceId===sharedVariant&&same(before,await fork.read()),'exact atomic shared initial discovery');
                const args={workspaceRevision:before.revision,scopeId:scope.id,gymId:sharedGymId,equipmentInstanceId:sharedVariant,attachmentId,mode:'shared_initialize',load:100};
                check((await ui.reviewInitialPercentageBasis({...args,gymId:'missing-gym'})).reason==='EXACT_SHARED_PERCENTAGE_EQUIPMENT_REQUIRED'&&
                    (await ui.reviewInitialPercentageBasis({...args,workspaceRevision:before.revision-1})).reason==='PERCENTAGE_BASIS_VIEW_STALE_OR_ACTIVE'&&
                    (await ui.reviewInitialPercentageBasis({...args,scopeId:'partial-group'})).reason==='EXACT_SHARED_PERCENTAGE_SCOPE_REQUIRED'&&same(before,await fork.read()),'shared incomplete, stale, unknown equipment refused');
                const canonical=await ui.reviewInitialPercentageBasis(args),f=canonical.initialPercentageForecast;
                check(canonical.status==='operation_review'&&f.bases.length===parts.length&&f.bases.every(b=>b.sharedGroup===groupKind&&b.load===100)&&
                    same(f.bases.map(b=>b.identity.slotId),scope.members.map(m=>m.slotId))&&f.forecasts.length===weeks*parts.length&&same(before,await fork.read()),'shared canonical complete basis review '+JSON.stringify(canonical).slice(0,2000));
                const {reviewProtocolLoads}=await import('./percentage-prescription.mjs');
                for(const forecast of f.forecasts){
                    const row=plan.weeks.find(w=>w.id===forecast.weekId).sessions.flatMap(s=>s.exercises).find(e=>e.slotId===forecast.slotId),
                        basis=f.bases.find(b=>b.identity.slotId===forecast.slotId),expected=reviewProtocolLoads({protocol:row.prescription.percentageProtocol,basis,
                            identity:basis.identity,planId,inventory:stock,asOf:Date.parse(date+'T15:00Z')});
                    check(expected.status==='progression_review'&&same(expected.targets,forecast.targets),'every shared forecast canonical');
                }
                root.render(createElement(RewriteTrainingScreen,{session:ui}));
                await (await import('./browser-ui-navigation-pilot.mjs')).navigateTrainingPage(document,'Program');
                (await wait(()=>button('Load shared basis options'),'load shared options')).click();
                await wait(()=>host.querySelector('[data-percentage-mode="shared_initialize"]'),'shared actual mode');
                await choose('[data-percentage-scope]',scope.id);await choose('[data-percentage-binding]',binding.id);
                const input=await wait(()=>{const e=host.querySelector('[data-percentage-load]');return e&&!e.disabled?e:null;},'explicit shared input');
                Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,'100');input.dispatchEvent(new Event('input',{bubbles:true}));
                const reviewInitial=async()=>{(await wait(()=>button('Review initial shared basis'),'review shared initial')).click();
                    return wait(()=>host.querySelector('[data-shared-percentage-review="'+groupKind+'"]'),'mounted shared review');};
                const panel=await reviewInitial();
                check(same([...panel.querySelectorAll('[data-reviewed-shared-slot]')].map(e=>e.dataset.reviewedSharedSlot),scope.members.map(m=>m.slotId))&&
                    same([...panel.querySelectorAll('[data-shared-forecast-slot]')].map(e=>[e.dataset.sharedForecastSlot,[...e.querySelectorAll('[data-percentage-forecast-load]')].map(t=>Number(t.dataset.percentageForecastLoad))]),
                        f.forecasts.map(x=>[x.slotId,x.targets.map(t=>t.load)]))&&same(before,await fork.read()),'actual shared member and every forecast disclosure');
                check((await ui.acceptPlanSettings({accepted:true,fingerprint:'wrong'})).reason==='EXACT_PLAN_SETTINGS_APPROVAL_REQUIRED','shared wrong approval refused');
                (await wait(()=>button('Cancel review'),'cancel shared')).click();await wait(()=>!host.querySelector('[data-settings-review]'),'shared cancel closed');
                check(same(before,await fork.read()),'shared cancel immutable');
                await reviewInitial();(await wait(()=>button('Apply reviewed settings'),'apply shared group')).click();
                await wait(()=>host.querySelectorAll('[data-saved-percentage-basis]').length===parts.length&&!host.querySelector('[data-settings-review]'),'all shared bases saved');
                const committed=await fork.read(),cp=committed.plans.find(p=>p.id===planId);
                check(cp.trainingMaxBases.length===parts.length&&cp.trainingMaxBases.every(b=>b.sharedGroup===groupKind&&b.load===100)&&
                    same(cp.weeks,plan.weeks)&&same(cp.calendar,plan.calendar)&&same(committed.finishedWorkouts,before.finishedWorkouts)&&same(committed.coachingReceipts,before.coachingReceipts),'atomic group commit only');
                const cold=await openFork();try{check(same(committed,await cold.read()),'shared group cold replay');}finally{cold.close();}
                (await wait(()=>button('Undo last settings change'),'undo group')).click();await wait(()=>!host.querySelector('[data-saved-percentage-basis]')&&!button('Undo last settings change'),'whole shared group undone');
                const undone=await fork.read(),up=undone.plans.find(p=>p.id===planId);
                check(same(up.weeks,plan.weeks)&&same(up.calendar,plan.calendar)&&same(up.trainingMaxBases,plan.trainingMaxBases)&&
                    same(undone.finishedWorkouts,before.finishedWorkouts)&&same(undone.coachingReceipts,before.coachingReceipts),'atomic undo and immutable source');
                const again=await ui.reviewInitialPercentageBasis({...args,workspaceRevision:undone.revision});
                check(again.status==='operation_review'&&(await ui.acceptPlanSettings({accepted:true,fingerprint:again.approvalFingerprint})).status==='transaction_committed','reapply shared group');
                root.render(null);await wait(()=>!host.querySelector('[data-rewrite-page]'),'unmount before completing group');
                const {restoreWorkout:replayWorkout,workoutReceipts:readReceipts}=await import('./session-runtime.mjs'),ids=[];
                for(let i=0;i<weeks*parts.length;i++){
                    date=addCalendarDays(barDay,Math.floor(i/parts.length)*7+(i%parts.length)*2);
                    w=await fork.read();const current=w.plans.find(p=>p.id===planId),entry=calendarToday(current,date).next,
                        session=current.weeks.find(w=>w.id===entry.weekId).sessions.find(s=>s.dayId===entry.dayId),slot=session.exercises[0].slotId;
                    const reviewed=await pc.reviewStart({expectedWorkspaceRevision:w.revision,expectedPlanRevision:current.revision,planId,
                        sessionId:entry.id,workoutId:'shared-'+scheme+'-workout-'+i,today:date,issuedAt:Date.parse(date+'T15:00Z'),
                        equipment:[{slotId:slot,gymId:sharedGymId,equipmentInstanceId:sharedVariant,attachmentId,inventory:stock}]});
                    check(reviewed.status==='workout_start_review'&&same(reviewed.rows.filter(r=>r.kind==='working').map(r=>r.target.load),
                        f.forecasts.find(x=>x.weekId===entry.weekId&&x.slotId===slot).targets.map(t=>t.load))&&same(w,await fork.read()),'exact actual shared issuance preview '+JSON.stringify(reviewed).slice(0,1800));
                    check((await pc.start(reviewed.request)).status==='training_ready','actual shared issuance');
                    w=await fork.read();const workoutId=w.activeWorkout.workoutId;
                    if(!supplemental&&i===2)texasHardSource=structuredClone(w);
                    const apply=async(type,extra={})=>{
                        const a=w.activeWorkout,result=await pc.event({expectedWorkspaceRevision:w.revision,today:date,event:{
                            id:workoutId+':'+(a.revision+1),type,workoutId,expectedRevision:a.revision,at:a.lastEventAt+1000,...extra}});
                        check(result.status==='training_ready','shared '+type+' '+JSON.stringify(result).slice(0,1800));w=await fork.read();
                    };
                    for(const row of [...w.activeWorkout.rows])await apply('complete',{rowId:row.id,actual:{load:row.target.load,
                        reps:row.target.reps,rir:row.target.rir,unit:row.target.unit}});
                    await apply('finish');
                    const actual=w.finishedWorkouts.find(x=>x.workoutId===workoutId),replay=replayWorkout(actual),receipt=replay.status==='session_ready'?readReceipts(replay.state):null,
                        stored=w.coachingReceipts.filter(x=>x.workoutId===workoutId);
                    check(replay.status==='session_ready'&&same(replay.state,actual)&&receipt?.status==='receipts_ready'&&stored.length===receipt.receipts.length&&
                        stored.length>0&&receipt.receipts.every(r=>stored.some(x=>same(x,r))),'exact shared completed replay and receipts');
                    ids.push(workoutId);
                    if(supplemental&&i===1)sharedReturnSource=structuredClone(w);
                }
                const completed=await fork.read(),completedPlan=completed.plans.find(p=>p.id===planId);
                date=addCalendarDays(barDay,weeks*7);
                const available=await ui.readInitialPercentageOptions({workspaceRevision:completed.revision}),target=available.sharedAdvanceScopes?.[0],destination=target?.bindings[0];
                check(available.sharedAdvanceScopes?.length===1&&!available.sharedInitialScopes.length&&target.groupKind===groupKind&&
                    target.bindings.length===1&&destination.gymId===sharedGymId&&destination.equipmentInstanceId===sharedVariant&&same(completed,await fork.read()),'exact next shared scope and stock');
                const nextArgs={...args,workspaceRevision:completed.revision,scopeId:target.id,mode:'shared_advance',load:1};
                check((await ui.reviewInitialPercentageBasis({...nextArgs,gymId,equipmentInstanceId})).reason==='EXACT_SHARED_PERCENTAGE_EQUIPMENT_REQUIRED'&&same(completed,await fork.read()),'changed shared stock refused');
                const nextReview=await ui.reviewInitialPercentageBasis(nextArgs),nf=nextReview.initialPercentageForecast;
                check(nextReview.status==='operation_review'&&nf.bases.length===parts.length&&nf.bases.every(b=>b.load===nf.basis.load)&&
                    nf.forecasts.length===weeks*parts.length&&same(completed,await fork.read()),'canonical next atomic basis review '+JSON.stringify(nextReview).slice(0,2500));
                const sources=(nf.evidence.completed??nf.evidence.workouts??[]).map(x=>x.workoutId);
                check(sources.length===ids.length&&new Set(sources).size===ids.length&&ids.every(id=>sources.includes(id)),'all actual shared exposure sources');
                root.render(createElement(RewriteTrainingScreen,{session:ui}));await (await import('./browser-ui-navigation-pilot.mjs')).navigateTrainingPage(document,'Program');
                (await wait(()=>button('Load next shared basis options'),'next shared options')).click();
                await wait(()=>host.querySelector('[data-percentage-mode="shared_advance"]'),'actual shared advance mode');
                await choose('[data-percentage-scope]',target.id);await choose('[data-percentage-binding]',destination.id);
                const inc=await wait(()=>{const e=host.querySelector('[data-percentage-load]');return e&&!e.disabled?e:null;},'explicit shared increment');
                Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(inc,'1');inc.dispatchEvent(new Event('input',{bubbles:true}));
                const reviewNext=async()=>{(await wait(()=>button('Review next shared basis'),'review next shared')).click();
                    return wait(()=>host.querySelector('[data-shared-percentage-mode="shared_advance"]'),'mounted next shared review');};
                const advancedPanel=await reviewNext();
                check(advancedPanel.querySelector('[data-shared-advance-reason]').dataset.sharedAdvanceReason===nf.evidence.reason&&
                    same([...advancedPanel.querySelectorAll('[data-shared-advance-source]')].map(e=>e.dataset.sharedAdvanceSource),sources)&&
                    same([...advancedPanel.querySelectorAll('[data-shared-forecast-slot]')].map(e=>[e.dataset.sharedForecastSlot,[...e.querySelectorAll('[data-percentage-forecast-load]')].map(t=>Number(t.dataset.percentageForecastLoad))]),
                        nf.forecasts.map(x=>[x.slotId,x.targets.map(t=>t.load)]))&&same(completed,await fork.read()),'exact shared next disclosure');
                (await wait(()=>button('Cancel review'),'cancel shared next')).click();await wait(()=>!host.querySelector('[data-settings-review]'),'next shared cancel');
                check(same(completed,await fork.read()),'next group cancel immutable');
                await reviewNext();(await wait(()=>button('Apply reviewed settings'),'apply next shared group')).click();
                await wait(()=>host.querySelectorAll('[data-saved-percentage-basis]').length===parts.length*2&&!host.querySelector('[data-settings-review]'),'next group atomically saved');
                const advanced=await fork.read(),ap=advanced.plans.find(p=>p.id===planId);
                check(same(ap.trainingMaxBases.slice(0,parts.length),completedPlan.trainingMaxBases)&&ap.trainingMaxBases.slice(parts.length).every(b=>b.load===nf.basis.load&&b.sharedGroup===groupKind)&&
                    same(ap.weeks,completedPlan.weeks)&&same(ap.calendar,completedPlan.calendar)&&same(advanced.finishedWorkouts,completed.finishedWorkouts)&&same(advanced.coachingReceipts,completed.coachingReceipts),'next group append only');
                const coldNext=await openFork();try{check(same(advanced,await coldNext.read()),'next shared cold replay');}finally{coldNext.close();}
                (await wait(()=>button('Undo last settings change'),'undo next shared')).click();await wait(()=>host.querySelectorAll('[data-saved-percentage-basis]').length===parts.length&&!button('Undo last settings change'),'next shared undone');
                const restored=await fork.read(),rp=restored.plans.find(p=>p.id===planId);
                check(same(rp.trainingMaxBases,completedPlan.trainingMaxBases)&&same(rp.weeks,completedPlan.weeks)&&same(rp.calendar,completedPlan.calendar)&&
                    same(restored.finishedWorkouts,completed.finishedWorkouts)&&same(restored.coachingReceipts,completed.coachingReceipts),'exact shared advancement undo');
                const againNext=await ui.reviewInitialPercentageBasis({...nextArgs,workspaceRevision:restored.revision});
                check(againNext.status==='operation_review'&&same(againNext.initialPercentageForecast.forecasts,nf.forecasts)&&
                    (await ui.acceptPlanSettings({accepted:true,fingerprint:againNext.approvalFingerprint})).status==='transaction_committed','exact shared next basis reapplied');
                root.render(null);await wait(()=>!host.querySelector('[data-rewrite-page]'),'unmount shared next fixture');
                const issuedMembers=[];
                for(let i=0;i<parts.length;i++){
                    date=addCalendarDays(barDay,weeks*7+i*2);
                    w=await fork.read();const current=w.plans.find(p=>p.id===planId),entry=calendarToday(current,date).next,
                        exercise=current.weeks.find(w=>w.id===entry.weekId).sessions.find(s=>s.dayId===entry.dayId).exercises[0],slot=exercise.slotId;
                    const next=await pc.reviewStart({expectedWorkspaceRevision:w.revision,expectedPlanRevision:current.revision,planId,
                        sessionId:entry.id,workoutId:'shared-'+scheme+'-next-'+i,today:date,issuedAt:Date.parse(date+'T15:00Z'),
                        equipment:[{slotId:slot,gymId:sharedGymId,equipmentInstanceId:sharedVariant,attachmentId,inventory:stock}]});
                    const exact=nf.forecasts.find(f=>f.weekId===entry.weekId&&f.slotId===slot);
                    check(next.status==='workout_start_review'&&exact&&same(next.rows.filter(r=>r.kind==='working').map(r=>r.target.load),exact.targets.map(t=>t.load))&&
                        same(w,await fork.read()),'exact shared next member issuance review');
                    check((await pc.start(next.request)).status==='training_ready','actual shared next member issued');
                    w=await fork.read();const active=w.activeWorkout,replay=replayWorkout(active),basis=current.trainingMaxBases.find(b=>b.blockId===target.blockId&&b.identity.slotId===slot);
                    check(replay.status==='session_ready'&&same(replay.state,active)&&same(active.issuance.exercises[0].percentageBasis,basis)&&
                        basis.sharedGroup===groupKind&&basis.load===nf.basis.load,'exact issued shared member basis');
                    issuedMembers.push(slot);
                    const apply=async(type,extra={})=>{
                        const a=w.activeWorkout,result=await pc.event({expectedWorkspaceRevision:w.revision,today:date,event:{
                            id:a.workoutId+':'+(a.revision+1),type,workoutId:a.workoutId,expectedRevision:a.revision,at:a.lastEventAt+1000,...extra}});
                        check(result.status==='training_ready','next shared '+type+' '+JSON.stringify(result).slice(0,1500));w=await fork.read();
                    };
                    for(const row of [...w.activeWorkout.rows])await apply('complete',{rowId:row.id,actual:{load:row.target.load,reps:row.target.reps,rir:row.target.rir,unit:row.target.unit}});
                    await apply('finish');
                    const snapshot=w.finishedWorkouts.find(x=>x.workoutId===active.workoutId),restoredWorkout=replayWorkout(snapshot),receipts=readReceipts(restoredWorkout.state),
                        stored=w.coachingReceipts.filter(r=>r.workoutId===active.workoutId);
                    check(restoredWorkout.status==='session_ready'&&same(restoredWorkout.state,snapshot)&&receipts.status==='receipts_ready'&&
                        stored.length===receipts.receipts.length&&stored.length>0&&receipts.receipts.every(r=>stored.some(x=>same(x,r))),'next shared exact completed replay and receipts');
                }
                check(same([...issuedMembers].sort(),target.members.map(m=>m.slotId).sort())&&
                    same(w.finishedWorkouts.slice(0,completed.finishedWorkouts.length),completed.finishedWorkouts)&&
                    same(w.coachingReceipts.slice(0,completed.coachingReceipts.length),completed.coachingReceipts)&&
                    same(w.plans.find(p=>p.id===planId).weeks.map(w=>w.sessions),completedPlan.weeks.map(w=>w.sessions)),'all next shared members issued, earlier history and prescriptions retained');
                const finalShared=w;fork.close();fork=await openFork();check(same(finalShared,await fork.read()),'next shared issuance cold replay');
                sharedPercentageEvidence.push({groupKind,actual:true,members:parts.length,forecasts:weeks*parts.length,exactEquipment:true,partialRefused:true,staleRefused:true,
                    wrongApprovalRefused:true,initialCommit:true,initialUndo:true,completedWorkouts:ids.length,exactReceipts:true,nextReview:true,nextCommit:true,nextUndo:true,
                    previous:100,next:nf.basis.load,reason:nf.evidence.reason,cancel:true,coldReplay:true,reapply:true,nextIssuance:issuedMembers.length,nextColdReplay:true,historyUnchanged:true});
            }finally{root.unmount();host.remove();fork.close();await new Promise((resolve,reject)=>{const req=indexedDB.deleteDatabase(dbName);req.onsuccess=()=>resolve();req.onerror=()=>reject(req.error);req.onblocked=()=>reject(Error('shared fork cleanup blocked'));});}
            check(same(bw,await store.read()),'shared percentage fork retains original workspace');
        }
        // Preserve clean shared acceptance and fork its real issued/completed
        // source snapshots for linked return and hard-effort recovery.
        for(const supplemental of [true,false]){
            const scheme=supplemental?'531beg':'texas',groupKind=supplemental?'531beg-fsl-v1':'texas-v1',
                source=supplemental?sharedReturnSource:texasHardSource,planId='browser-shared-'+scheme,
                {REWRITE_WORKSPACE_DB}=await import('./browser-workspace-store.mjs'),dbName=REWRITE_WORKSPACE_DB+'-shared-recovery-'+scheme;
            const raw=JSON.stringify({schemaVersion:1,workspace:source,fingerprint:await fingerprint(source)});
            await new Promise((resolve,reject)=>{const req=indexedDB.open(dbName,1);
                req.onupgradeneeded=()=>req.result.createObjectStore('workspace');req.onerror=()=>reject(req.error);
                req.onsuccess=()=>{const db=req.result,tx=db.transaction('workspace','readwrite');
                    tx.oncomplete=()=>{db.close();resolve();};tx.onabort=()=>{db.close();reject(tx.error);};tx.objectStore('workspace').put(raw,'current');};});
            const openFork=()=>openBrowserWorkspaceStore({indexedDB:{open:(name,version)=>indexedDB.open(dbName,version)},ownership:owner});
            let fork=await openFork(),pc=createBrowserTrainingController(fork),w=await fork.read(),date=addCalendarDays(barDay,supplemental?9:4);
            const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
            const wait=async(fn,msg)=>{const until=Date.now()+15000;while(Date.now()<until){const r=fn();if(r)return r;await new Promise(r=>setTimeout(r,25));}throw Error(msg+' '+host.textContent.slice(-3500));};
            const button=title=>[...host.querySelectorAll('button')].find(b=>b.textContent===title&&!b.disabled);
            const initial=w.plans.find(p=>p.id===planId),bases=initial.trainingMaxBases,identity=bases[0].identity,
                {gymId,equipmentInstanceId,attachmentId}=identity,inventory={kind:'grid',unit:'lb',minimum:5,maximum:500,increment:.5};
            const {restoreWorkout:replayWorkout,workoutReceipts:readReceipts}=await import('./session-runtime.mjs');
            const finish=async(hard=false)=>{
                const workoutId=w.activeWorkout.workoutId;
                const apply=async(type,extra={})=>{
                    const a=w.activeWorkout,r=await pc.event({expectedWorkspaceRevision:w.revision,today:date,event:{
                        id:workoutId+':'+(a.revision+1),type,workoutId,expectedRevision:a.revision,at:a.lastEventAt+1000,...extra}});
                    check(r.status==='training_ready','shared recovery '+type+' '+JSON.stringify(r).slice(0,1500));w=await fork.read();
                };
                for(const row of [...w.activeWorkout.rows])await apply('complete',{rowId:row.id,actual:{load:row.target.load,
                    reps:hard?row.target.reps-1:row.target.reps,rir:hard?0:row.target.rir,unit:row.target.unit}});
                await apply('finish');
                const actual=w.finishedWorkouts.find(x=>x.workoutId===workoutId),r=replayWorkout(actual),receipts=r.status==='session_ready'?readReceipts(r.state):null,
                    stored=w.coachingReceipts.filter(x=>x.workoutId===workoutId);
                check(r.status==='session_ready'&&same(r.state,actual)&&receipts?.status==='receipts_ready'&&stored.length===receipts.receipts.length&&stored.length>0&&
                    receipts.receipts.every(x=>stored.some(y=>same(x,y))),'shared recovery exact completed replay');
                return workoutId;
            };
            const start=async(id,forecast)=>{
                w=await fork.read();const current=w.plans.find(p=>p.id===planId),entry=calendarToday(current,date).next,
                    slotId=current.weeks.find(x=>x.id===entry.weekId).sessions.find(s=>s.dayId===entry.dayId).exercises[0].slotId;
                const expected=forecast.forecasts.find(f=>f.weekId===entry.weekId&&f.slotId===slotId);
                const r=await pc.reviewStart({expectedWorkspaceRevision:w.revision,expectedPlanRevision:current.revision,planId,sessionId:entry.id,
                    workoutId:id,today:date,issuedAt:Date.parse(date+'T15:00Z'),equipment:[{slotId,gymId,equipmentInstanceId,attachmentId,inventory}]});
                check(expected&&r.status==='workout_start_review'&&same(r.rows.filter(x=>x.kind==='working').map(x=>x.target.load),expected.targets.map(x=>x.load))&&
                    same(w,await fork.read()),'shared recovered exact issuance preview '+JSON.stringify(r).slice(0,1800));
                check((await pc.start(r.request)).status==='training_ready','shared recovered actual issuance');w=await fork.read();
                check(w.activeWorkout.issuance.exercises[0].percentageBasis.load===90&&w.activeWorkout.issuance.exercises[0].percentageBasis.sharedGroup===groupKind,'shared recovered effective basis');
            };
            try{
                let hardId;if(!supplemental)hardId=await finish(true);
                let serial=0;const ui=createTrainingScreenSession(pc,{today:()=>date,clock:()=>({...barClock,wallMs:Date.parse(date+'T15:00Z')}),newId:()=> 'shared-recovery-'+scheme+'-'+(++serial)});
                await ui.select(planId);
                const fill=async(title,mode,scope,binding,reviewTitle,marker)=>{
                    (await wait(()=>button(title),'load '+mode)).click();await wait(()=>host.querySelector('[data-percentage-mode="'+mode+'"]'),'actual '+mode);
                    for(const [selector,value] of [['[data-percentage-scope]',scope.id],['[data-percentage-binding]',binding.id]]){
                        const field=await wait(()=>{const e=host.querySelector(selector);return e&&!e.disabled?e:null;},selector);
                        Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(field,value);field.dispatchEvent(new Event('change',{bubbles:true}));
                    }
                    const field=await wait(()=>{const e=host.querySelector('[data-percentage-load]');return e&&!e.disabled?e:null;},'explicit recovery basis');
                    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(field,'90');field.dispatchEvent(new Event('input',{bubbles:true}));
                    const review=async()=>{(await wait(()=>button(reviewTitle),'review '+mode)).click();return wait(()=>host.querySelector(marker),'mounted '+mode);};
                    return {panel:await review(),review};
                };
                const mountedForecasts=(panel,f)=>same([...panel.querySelectorAll('[data-shared-forecast-slot]')].map(el=>[el.dataset.sharedForecastSlot,
                    [...el.querySelectorAll('[data-percentage-forecast-load]')].map(x=>Number(x.dataset.percentageForecastLoad))]),f.forecasts.map(x=>[x.slotId,x.targets.map(t=>t.load)]));
                let returnEvidence=null;
                if(supplemental){
                    const before=w,beforePlan=before.plans.find(p=>p.id===planId),options=await ui.readInitialPercentageOptions({workspaceRevision:before.revision}),
                        scope=options.sharedRecalibrationScopes[0],binding=scope.bindings[0];
                    check(options.sharedRecalibrationScopes.length===1&&scope.fromWeek===2&&scope.members.length===2&&scope.bindings.length===1&&
                        !options.recalibrationScopes.length&&same(before,await fork.read()),'shared return exact pair and suffix');
                    const args={workspaceRevision:before.revision,scopeId:scope.id,gymId,equipmentInstanceId,attachmentId,mode:'shared_return_recalibrate',load:90};
                    const premature=await ui.reviewInitialPercentageBasis(args),clean=await ui.reviewInitialPercentageBasis({...args,mode:'shared_recalibrate'});
                    check(premature.reason==='PERCENTAGE_RECALIBRATION_UNRESOLVED'&&clean.reason==='PERCENTAGE_RECALIBRATION_UNRESOLVED'&&same(before,await fork.read()),'shared clean and short gap refused');
                    date=addCalendarDays(barDay,30);
                    const reviewed=await ui.reviewInitialPercentageBasis(args),f=reviewed.initialPercentageForecast;
                    check(reviewed.status==='operation_review'&&f.records.length===2&&f.records.every(r=>r.basis.load===90&&r.fromWeek===2&&r.interruption.days>=21)&&
                        f.forecasts.length===6&&f.evidence.members.every(m=>same(m.forecasts.map(x=>x.targets.map(t=>({...t,percentage:true}))),f.forecasts.filter(x=>x.slotId===m.slotId).map(x=>x.targets)))&&same(before,await fork.read()),
                        'canonical atomic return '+JSON.stringify(reviewed).slice(0,2400));
                    root.render(createElement(RewriteTrainingScreen,{session:ui}));await (await import('./browser-ui-navigation-pilot.mjs')).navigateTrainingPage(document,'Program');
                    const mounted=await fill('Review linked return after time off','shared_return_recalibrate',scope,binding,'Review reduced remaining basis','[data-percentage-recalibration-review]');
                    check(mounted.panel.querySelector('[data-effective-percentage-week]').dataset.effectivePercentageWeek==='2'&&
                        same([...mounted.panel.querySelectorAll('[data-shared-recalibration-source]')].map(e=>e.dataset.sharedRecalibrationSource),f.evidence.members.map(m=>m.workoutId))&&
                        mountedForecasts(mounted.panel,f)&&same(before,await fork.read()),'mounted shared return exact sources and forecasts');
                    (await wait(()=>button('Cancel review'),'cancel linked return')).click();await wait(()=>!host.querySelector('[data-settings-review]'),'linked return cancelled');
                    check(same(before,await fork.read()),'linked return cancel immutable');
                    await mounted.review();(await wait(()=>button('Apply reviewed settings'),'apply linked return')).click();
                    await wait(()=>host.querySelectorAll('[data-saved-percentage-recalibration]').length===2&&!host.querySelector('[data-settings-review]'),'two linked return records committed');
                    const committed=await fork.read(),cp=committed.plans.find(p=>p.id===planId);
                    check(cp.percentageRecalibrations.length===2&&cp.percentageRecalibrations.every(r=>r.basis.load===90)&&same(cp.trainingMaxBases,bases)&&
                        same(cp.weeks,beforePlan.weeks)&&same(cp.calendar,beforePlan.calendar)&&same(committed.finishedWorkouts,before.finishedWorkouts)&&
                        same(committed.coachingReceipts,before.coachingReceipts),'atomic return append only');
                    const cold=await openFork();try{check(same(committed,await cold.read()),'linked return cold replay');}finally{cold.close();}
                    (await wait(()=>button('Undo last settings change'),'undo linked return')).click();await wait(()=>!host.querySelector('[data-saved-percentage-recalibration]')&&!button('Undo last settings change'),'linked return undone');
                    const undone=await fork.read(),up=undone.plans.find(p=>p.id===planId);
                    check(same(up.percentageRecalibrations,beforePlan.percentageRecalibrations)&&same(up.weeks,beforePlan.weeks)&&same(up.calendar,beforePlan.calendar)&&
                        same(undone.finishedWorkouts,before.finishedWorkouts)&&same(undone.coachingReceipts,before.coachingReceipts),'linked return exact undo');
                    const again=await ui.reviewInitialPercentageBasis({...args,workspaceRevision:undone.revision});
                    check(again.status==='operation_review'&&(await ui.acceptPlanSettings({accepted:true,fingerprint:again.approvalFingerprint})).status==='transaction_committed','linked return reapplied');
                    root.render(null);await wait(()=>!host.querySelector('[data-rewrite-page]'),'unmount linked return');
                    for(let i=0;i<6;i++){
                        date=addCalendarDays(barDay,30+Math.floor(i/2)*7+(i%2)*2);await start('shared-return-resumed-'+i,f);await finish();
                    }
                    check(same(w.finishedWorkouts.slice(0,before.finishedWorkouts.length),before.finishedWorkouts)&&same(w.coachingReceipts.slice(0,before.coachingReceipts.length),before.coachingReceipts),'linked return retained earlier history');
                    returnEvidence={members:2,days:f.records[0].interruption.days,fromWeek:2,forecasts:6,actualResumed:6,cancel:true,commit:true,undo:true,reapply:true,coldReplay:true};
                    date=addCalendarDays(barDay,51);
                }else date=addCalendarDays(barDay,7);
                w=await fork.read();const before=w,bp=before.plans.find(p=>p.id===planId),options=await ui.readInitialPercentageOptions({workspaceRevision:before.revision}),
                    scope=options.sharedRecoverScopes[0],binding=scope.bindings[0];
                check(options.sharedRecoverScopes.length===1&&scope.members.length===bases.length&&scope.previousBasis.load===(supplemental?90:100)&&binding.equipmentInstanceId===equipmentInstanceId&&
                    scope.bindings.length===1&&same(before,await fork.read()),'shared recovery exact effective predecessor');
                const args={workspaceRevision:before.revision,scopeId:scope.id,gymId,equipmentInstanceId,attachmentId,mode:'shared_recover',load:90};
                check((await ui.reviewInitialPercentageBasis({...args,load:101})).reason==='TRAINING_MAX_REVIEW_UNRESOLVED'&&same(before,await fork.read()),'shared recovery increase refused');
                const canonical=await ui.reviewInitialPercentageBasis(args),f=canonical.initialPercentageForecast;
                check(canonical.status==='operation_review'&&f.bases.length===bases.length&&f.bases.every(b=>b.load===90&&b.sharedGroup===groupKind)&&
                    f.evidence.reason===(supplemental?'SHARED_RECOVERY_RENEWAL':'SHARED_RECOVERY_APPROVED_REDUCTION')&&
                    (supplemental?f.evidence.members.length===2:f.evidence.hardPositions.some(x=>x.workoutId===hardId))&&
                    f.forecasts.length===(supplemental?8:3)&&same(before,await fork.read()),'canonical linked recovery '+JSON.stringify(canonical).slice(0,2600));
                root.render(createElement(RewriteTrainingScreen,{session:ui}));await (await import('./browser-ui-navigation-pilot.mjs')).navigateTrainingPage(document,'Program');
                const mounted=await fill('Load shared recovery options','shared_recover',scope,binding,'Review next recovery basis','[data-shared-recovery-reason]');
                check(mounted.panel.dataset.sharedRecoveryReason===f.evidence.reason||mounted.panel.querySelector('[data-shared-recovery-reason]')?.dataset.sharedRecoveryReason===f.evidence.reason,'exact shared recovery reason');
                const panel=host.querySelector('[data-shared-percentage-review]');check(mountedForecasts(panel,f)&&same(before,await fork.read()),'exact shared recovery forecasts');
                (await wait(()=>button('Cancel review'),'cancel shared recovery')).click();await wait(()=>!host.querySelector('[data-settings-review]'),'shared recovery cancelled');
                check(same(before,await fork.read()),'shared recovery cancel immutable');
                await mounted.review();(await wait(()=>button('Apply reviewed settings'),'apply shared recovery')).click();
                await wait(()=>host.querySelectorAll('[data-saved-percentage-basis]').length===bases.length*2&&!host.querySelector('[data-settings-review]'),'shared recovery committed');
                const committed=await fork.read(),cp=committed.plans.find(p=>p.id===planId);
                check(same(cp.trainingMaxBases.slice(0,bases.length),bp.trainingMaxBases)&&cp.trainingMaxBases.slice(bases.length).every(b=>b.load===90)&&
                    same(cp.percentageRecalibrations,bp.percentageRecalibrations)&&same(cp.weeks,bp.weeks)&&same(cp.calendar,bp.calendar)&&
                    same(committed.finishedWorkouts,before.finishedWorkouts)&&same(committed.coachingReceipts,before.coachingReceipts),'shared recovery append only');
                const cold=await openFork();try{check(same(committed,await cold.read()),'shared recovery cold replay');}finally{cold.close();}
                (await wait(()=>button('Undo last settings change'),'undo shared recovery')).click();await wait(()=>host.querySelectorAll('[data-saved-percentage-basis]').length===bases.length&&!button('Undo last settings change'),'shared recovery undone');
                const undone=await fork.read(),up=undone.plans.find(p=>p.id===planId);
                check(same(up.trainingMaxBases,bp.trainingMaxBases)&&same(up.percentageRecalibrations,bp.percentageRecalibrations)&&same(up.weeks,bp.weeks)&&same(up.calendar,bp.calendar)&&
                    same(undone.finishedWorkouts,before.finishedWorkouts)&&same(undone.coachingReceipts,before.coachingReceipts),'exact shared recovery undo');
                const again=await ui.reviewInitialPercentageBasis({...args,workspaceRevision:undone.revision});
                check(again.status==='operation_review'&&(await ui.acceptPlanSettings({accepted:true,fingerprint:again.approvalFingerprint})).status==='transaction_committed','shared recovery reapplied');
                root.render(null);await wait(()=>!host.querySelector('[data-rewrite-page]'),'unmount linked recovery');
                const firstDate=date;
                for(let i=0;i<bases.length;i++){
                    date=addCalendarDays(firstDate,i*2);await start('shared-recovered-next-'+scheme+'-'+i,f);await finish();
                }
                const final=w;fork.close();fork=await openFork();check(same(final,await fork.read())&&
                    same(final.finishedWorkouts.slice(0,before.finishedWorkouts.length),before.finishedWorkouts)&&
                    same(final.coachingReceipts.slice(0,before.coachingReceipts.length),before.coachingReceipts),'shared recovered next issuance cold replay and prior history');
                sharedRecoveryEvidence.push({actual:true,groupKind,returnEvidence,hardId:hardId??null,previous:scope.previousBasis.load,next:90,
                    reason:f.evidence.reason,forecasts:f.forecasts.length,increaseRefused:true,cancel:true,commit:true,undo:true,reapply:true,nextIssuance:bases.length,coldReplay:true,historyUnchanged:true});
            }finally{root.unmount();host.remove();fork.close();await new Promise((resolve,reject)=>{const req=indexedDB.deleteDatabase(dbName);
                req.onsuccess=()=>resolve();req.onerror=()=>reject(req.error);req.onblocked=()=>reject(Error('shared recovery fork cleanup blocked'));});}
            check(same(bw,await store.read()),'shared recovery fork retains original workspace');
        }
        // Actual renewal journeys use the existing protocol-specific authorities.
        // Single-exposure and corresponding-ordinal wave reviews share the mounted contract.
        for(const scenario of ['nsuns','madcow','gvt','rippler','jt','gzclp','gzclp-staged']){
            const staged=scenario==='gzclp-staged',scheme=staged?'gzclp':scenario,
                wave=['rippler','jt'].includes(scheme),weeks=wave?3:1,
                sets={nsuns:9,madcow:5,gvt:10,rippler:5,jt:6,gzclp:5}[scheme],
                earned=!['nsuns','madcow'].includes(scheme),expectedBasis=scheme==='gzclp'?100.5:earned?101:100,
                planId='browser-renew-'+scenario,
                {REWRITE_WORKSPACE_DB}=await import('./browser-workspace-store.mjs'),dbName=REWRITE_WORKSPACE_DB+'-renew-'+scenario;
            const raw=JSON.stringify({schemaVersion:1,workspace:structuredClone(bw),fingerprint:await fingerprint(bw)});
            await new Promise((resolve,reject)=>{const req=indexedDB.open(dbName,1);
                req.onupgradeneeded=()=>req.result.createObjectStore('workspace');req.onerror=()=>reject(req.error);
                req.onsuccess=()=>{const db=req.result,tx=db.transaction('workspace','readwrite');tx.oncomplete=()=>{db.close();resolve();};tx.onabort=()=>{db.close();reject(tx.error);};tx.objectStore('workspace').put(raw,'current');};});
            const openFork=()=>openBrowserWorkspaceStore({indexedDB:{open:(name,version)=>indexedDB.open(dbName,version)},ownership:owner});
            let fork=await openFork(),pc=createBrowserTrainingController(fork),date=barDay;
            const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
            const wait=async(fn,msg)=>{const until=Date.now()+15000;while(Date.now()<until){const r=fn();if(r)return r;await new Promise(r=>setTimeout(r,25));}throw Error(msg+' '+host.textContent.slice(-3500));};
            const button=title=>[...host.querySelectorAll('button')].find(b=>b.textContent===title&&!b.disabled);
            try{
                const construction=structuredClone(barConstruction),phase=construction.input.phases[0],slotId='renew-'+scheme+':bench',exerciseId='barbell_bench';
                construction.preferences.name='Reviewed '+scheme+' renewal';
                construction.input.athleteDoseBounds=[{id:'direct.chest',min:sets*1000,preferred:sets*1000,max:sets*1000,weight:3}];
                Object.assign(phase,{id:'first',phase:scheme==='gvt'?'hypertrophy_accumulation':'strength_accumulation',weeks,minimumWorkingSets:sets,maximumWorkingSets:sets});
                phase.days[0].maximumSeconds=3600;
                Object.assign(phase.visits[0],{id:slotId,role:'primary_strength',restSeconds:240,requiredSets:sets,minimumVisitSets:sets,maximumSets:sets,
                    percentage:{scheme,tier:'t1',...(scheme==='gzclp'?{stage:1}:{})},loadingMode:'external_load',progressionSelection:{status:'method_selected',method:'double',source:'auto',reason:'BROWSER_PROTOCOL_RENEWAL'}});
                if(staged){
                    construction.input.athleteDoseBounds=[{id:'direct.chest',min:5000,preferred:5000,max:10000,weight:3}];
                    Object.assign(phase,{minimumPreviousSetRatioPermille:0,maximumPreviousSetRatioPermille:3000});
                    for(const [index,stage] of [2,3,1].entries()){
                        const next=structuredClone(phase),count=[5,6,10][stage-1];
                        Object.assign(next,{id:'stage-'+(index+2),minimumWorkingSets:count,maximumWorkingSets:count});
                        Object.assign(next.visits[0],{requiredSets:count,minimumVisitSets:count,maximumSets:count,percentage:{scheme,tier:'t1',stage}});
                        construction.input.phases.push(next);
                    }
                }else construction.input.phases.push({...structuredClone(phase),id:'next'});
                const made=await pc.reviewPlan({operation:'create_cycle',expectedWorkspaceRevision:bw.revision,targetPolicyVersion:'rewrite-v1',
                    newPlanId:planId,preferences:construction.preferences,construction,calendar:{},recordConstructionRecipe:true});
                check(made.status==='operation_review','actual '+scheme+' construction '+JSON.stringify(made).slice(0,2200));
                check((await pc.acceptPlan(made,{accepted:true,fingerprint:made.approvalFingerprint},'renew-'+scheme+'-create')).status==='transaction_committed','actual protocol plan saved');
                let w=await fork.read();
                const gymId='renew-'+scheme+'-gym',equipmentInstanceId='renew-'+scheme+'-bench',attachmentId='none',inventory={kind:'grid',unit:'lb',minimum:5,maximum:500,increment:.5};
                const gym={id:gymId,label:'Protocol '+scheme+' gym',active:true,equipment:['barbell','bench','rack'],
                    stocks:[{id:'renew-stock',label:'Half-pound stock',inventory}],movements:[{exerciseId,defaultId:equipmentInstanceId,
                        variants:[{id:equipmentInstanceId,label:'Reviewed bench',active:true,stockId:'renew-stock',attachments:[attachmentId],defaultAttachmentId:attachmentId}]}]};
                const gymRequest={operationId:'renew-'+scheme+'-register',expectedWorkspaceRevision:w.revision,expectedRegistryRevision:w.gymRegistry.revision,
                    defaultGymId:w.gymRegistry.defaultGymId,gyms:[...w.gymRegistry.gyms,gym]};
                const gr=await pc.reviewGyms(gymRequest);check(gr.status==='gym_registry_review','protocol gym review');
                check((await pc.saveGyms({request:gymRequest,review:gr,approval:{accepted:true,fingerprint:gr.approvalFingerprint}})).status==='gym_registry_update_ready','protocol stock registered');
                let serial=0;const ui=createTrainingScreenSession(pc,{today:()=>date,clock:()=>({...barClock,wallMs:Date.parse(date+'T15:00Z')}),newId:()=> 'renew-'+scheme+'-'+(++serial)});
                await ui.select(planId);w=await fork.read();
                const options=await ui.readInitialPercentageOptions({workspaceRevision:w.revision}),first=options.scopes[0];
                check(options.scopes.length===1&&!options.protocolAdvanceScopes.length&&first.bindings.some(b=>b.gymId===gymId),'initial and premature successor options');
                const args={workspaceRevision:w.revision,scopeId:first.id,gymId,equipmentInstanceId,attachmentId,load:100};
                const initial=await ui.reviewInitialPercentageBasis(args);check(initial.status==='operation_review','initial protocol review');
                check((await ui.acceptPlanSettings({accepted:true,fingerprint:initial.approvalFingerprint})).status==='transaction_committed','initial protocol basis saved');
                const start=async(id,forecast,ordinal=0)=>{
                    w=await fork.read();const plan=w.plans.find(p=>p.id===planId),entry=calendarToday(plan,date).next;
                    const r=await pc.reviewStart({expectedWorkspaceRevision:w.revision,expectedPlanRevision:plan.revision,planId,sessionId:entry.id,workoutId:id,today:date,
                        issuedAt:Date.parse(date+'T15:00Z'),equipment:[{slotId,gymId,equipmentInstanceId,attachmentId,inventory}]});
                    check(r.status==='workout_start_review'&&same(r.rows.filter(x=>x.kind==='working').map(x=>x.target.load),forecast.forecasts[ordinal].targets.map(x=>x.load))&&
                        same(w,await fork.read()),'protocol exact actual issuance preview '+JSON.stringify(r).slice(0,1800));
                    check((await pc.start(r.request)).status==='training_ready','actual protocol issuance');w=await fork.read();
                };
                const {restoreWorkout,workoutReceipts}=await import('./session-runtime.mjs'),workoutIds=[];
                if(staged){
                    const trace=[],source=await fork.read(),sourcePlan=source.plans.find(p=>p.id===planId);
                    let forecast=initial.initialPercentageForecast;
                    for(const [index,stage] of [1,2,3,1].entries()){
                        date=addCalendarDays(barDay,index*7);
                        await start('gz-staged-'+index,forecast);
                        const workoutId=w.activeWorkout.workoutId,active=w.activeWorkout,issued=active.issuance.exercises[0];
                        check(issued.percentageProtocol.stage===stage&&active.rows.filter(r=>r.kind==='working').length===[5,6,10][stage-1]&&
                            issued.percentageBasis.load===(index===3?85:100),'staged exact actual issuance');
                        const apply=async(type,extra={})=>{
                            const a=w.activeWorkout,r=await pc.event({expectedWorkspaceRevision:w.revision,today:date,event:{
                                id:workoutId+':'+(a.revision+1),type,workoutId,expectedRevision:a.revision,at:a.lastEventAt+1000,...extra}});
                            check(r.status==='training_ready','staged '+type+' '+JSON.stringify(r).slice(0,1500));w=await fork.read();
                        };
                        for(const row of [...active.rows]){
                            const hard=index<3&&row.kind==='working'&&row.target.amrap;
                            await apply('complete',{rowId:row.id,actual:{load:row.target.load,reps:row.target.reps-(hard&&stage<3?1:0),rir:hard?0:row.target.rir,unit:row.target.unit}});
                        }
                        await apply('finish');
                        const snap=w.finishedWorkouts.find(x=>x.workoutId===workoutId),replay=restoreWorkout(snap),
                            receipts=workoutReceipts(replay.state),stored=w.coachingReceipts.filter(x=>x.workoutId===workoutId);
                        check(replay.status==='session_ready'&&same(replay.state,snap)&&receipts.status==='receipts_ready'&&stored.length===receipts.receipts.length&&
                            stored.length>0&&receipts.receipts.every(x=>stored.some(y=>same(x,y))),'staged exact completed receipts');
                        trace.push({stage,sets:[5,6,10][stage-1],load:issued.percentageBasis.load,workoutId});
                        if(index===3)break;
                        date=addCalendarDays(barDay,(index+1)*7);
                        const before=w,plan=before.plans.find(p=>p.id===planId),reset=index===2,mode=reset?'protocol_reset':'protocol_advance',nextStage=[2,3,1][index],
                            opts=await ui.readInitialPercentageOptions({workspaceRevision:before.revision}),scopes=reset?opts.protocolResetScopes:opts.protocolAdvanceScopes,
                            scope=scopes[0],binding=scope?.bindings[0],load=reset?85:1;
                        check(scopes.length===1&&scope.priorStage===stage&&scope.nextStage===nextStage&&scope.bindings.length===1&&binding.gymId===gymId&&
                            same(before,await fork.read()),'staged exact compatible scope');
                        const req={...args,workspaceRevision:before.revision,scopeId:scope.id,mode,load};
                        if(reset)check((await ui.reviewInitialPercentageBasis({...req,load:100})).reason==='TRAINING_MAX_REVIEW_UNRESOLVED'&&same(before,await fork.read()),'unsafe reset refused');
                        const canonical=await ui.reviewInitialPercentageBasis(req),f=canonical.initialPercentageForecast;
                        check(canonical.status==='operation_review'&&f.evidence.workoutId===workoutId&&f.evidence.previousStage===stage&&f.evidence.nextStage===nextStage&&
                            f.evidence.reason===(reset?'GZCLP_APPROVED_CONSERVATIVE_RESET':'GZCLP_STAGE_ADVANCE_SAME_LOAD')&&
                            f.basis.load===(reset?85:100)&&same(before,await fork.read()),'canonical staged transition '+JSON.stringify(canonical).slice(0,2000));
                        root.render(createElement(RewriteTrainingScreen,{session:ui}));await (await import('./browser-ui-navigation-pilot.mjs')).navigateTrainingPage(document,'Program');
                        (await wait(()=>button(reset?'Load GZCLP reset options':'Load next protocol options'),'staged actual options')).click();
                        await wait(()=>host.querySelector('[data-percentage-mode="'+mode+'"]'),'staged mode');
                        for(const [selector,value] of [['[data-percentage-scope]',scope.id],['[data-percentage-binding]',binding.id]]){
                            const field=await wait(()=>{const e=host.querySelector(selector);return e&&!e.disabled?e:null;},selector);
                            Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(field,value);field.dispatchEvent(new Event('change',{bubbles:true}));
                        }
                        check(host.querySelector('[data-protocol-stage-pair]')?.dataset.protocolStagePair===stage+':'+nextStage,'saved stage pair visible');
                        const field=await wait(()=>{const e=host.querySelector('[data-percentage-load]');return e&&!e.disabled?e:null;},'staged load');
                        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(field,String(load));field.dispatchEvent(new Event('input',{bubbles:true}));
                        const review=async()=>{(await wait(()=>button('Review next protocol basis'),'staged review')).click();return wait(()=>host.querySelector('[data-protocol-advance-reason]'),'staged mounted evidence');};
                        const panel=await review();
                        check(panel.dataset.protocolAdvanceReason===f.evidence.reason&&panel.querySelector('[data-protocol-reviewed-stage]')?.dataset.protocolReviewedStage===stage+':'+nextStage&&
                            panel.querySelector('[data-protocol-advance-source]')?.dataset.protocolAdvanceSource===workoutId&&
                            same([...host.querySelectorAll('[data-initial-percentage-review] [data-percentage-forecast-load]')].map(e=>Number(e.dataset.percentageForecastLoad)),f.forecasts[0].targets.map(t=>t.load))&&
                            same(before,await fork.read()),'staged exact mounted forecast');
                        (await wait(()=>button('Cancel review'),'staged cancel')).click();await wait(()=>!host.querySelector('[data-settings-review]'),'staged cancelled');
                        check(same(before,await fork.read()),'staged cancel immutable');
                        await review();(await wait(()=>button('Apply reviewed settings'),'staged apply')).click();
                        await wait(()=>host.querySelectorAll('[data-saved-percentage-basis]').length===index+2&&!host.querySelector('[data-settings-review]'),'staged committed');
                        const committed=await fork.read(),cp=committed.plans.find(p=>p.id===planId);
                        check(same(cp.trainingMaxBases.slice(0,-1),plan.trainingMaxBases)&&cp.trainingMaxBases.at(-1).load===f.basis.load&&
                            same(cp.weeks,plan.weeks)&&same(cp.calendar,plan.calendar)&&same(committed.finishedWorkouts,before.finishedWorkouts)&&
                            same(committed.coachingReceipts,before.coachingReceipts),'staged append only');
                        const cold=await openFork();try{check(same(committed,await cold.read()),'staged commit cold replay');}finally{cold.close();}
                        (await wait(()=>button('Undo last settings change'),'staged undo')).click();
                        await wait(()=>host.querySelectorAll('[data-saved-percentage-basis]').length===index+1&&!button('Undo last settings change'),'staged undone');
                        const undone=await fork.read(),up=undone.plans.find(p=>p.id===planId);
                        check(same(up.trainingMaxBases,plan.trainingMaxBases)&&same(up.weeks,plan.weeks)&&same(up.calendar,plan.calendar)&&
                            same(undone.finishedWorkouts,before.finishedWorkouts)&&same(undone.coachingReceipts,before.coachingReceipts),'staged exact undo');
                        const again=await ui.reviewInitialPercentageBasis({...req,workspaceRevision:undone.revision});
                        check(again.status==='operation_review'&&(await ui.acceptPlanSettings({accepted:true,fingerprint:again.approvalFingerprint})).status==='transaction_committed','staged reapply');
                        root.render(null);await wait(()=>!host.querySelector('[data-rewrite-page]'),'staged unmount');forecast=f;
                    }
                    const final=await fork.read(),fp=final.plans.find(p=>p.id===planId);
                    check(same(fp.weeks.map(x=>x.sessions),sourcePlan.weeks.map(x=>x.sessions))&&same(final.finishedWorkouts.slice(0,source.finishedWorkouts.length),source.finishedWorkouts)&&
                        same(final.coachingReceipts.slice(0,source.coachingReceipts.length),source.coachingReceipts),'staged prescriptions and original history immutable');
                    fork.close();fork=await openFork();check(same(final,await fork.read()),'staged final cold replay');
                    otherProtocolEvidence.push({actual:true,scheme:'gzclp-staged',trace,exactReceipts:true,exactForecast:true,unsafeResetRefused:true,cancel:true,commit:true,undo:true,reapply:true,nextIssuance:true,coldReplay:true,historyUnchanged:true});
                    check(same(bw,await store.read()),'staged fork retains original workspace');
                    continue;
                }
                for(let ordinal=0;ordinal<weeks;ordinal++){
                    date=addCalendarDays(barDay,ordinal*7);
                    await start('renew-'+scheme+'-first'+(ordinal?'-'+ordinal:''),initial.initialPercentageForecast,ordinal);
                    const workoutId=w.activeWorkout.workoutId;
                    const apply=async(type,extra={})=>{
                        const a=w.activeWorkout,r=await pc.event({expectedWorkspaceRevision:w.revision,today:date,event:{
                            id:workoutId+':'+(a.revision+1),type,workoutId,expectedRevision:a.revision,at:a.lastEventAt+1000,...extra}});
                        check(r.status==='training_ready','protocol '+type+' '+JSON.stringify(r).slice(0,1500));w=await fork.read();
                    };
                    for(const row of [...w.activeWorkout.rows])await apply('complete',{rowId:row.id,actual:{load:row.target.load,
                        reps:row.target.reps+(wave?2:scheme==='gzclp'?1:0),rir:row.target.rir+(scheme==='gvt'?1:0),unit:row.target.unit}});
                    await apply('finish');
                    const snapshot=w.finishedWorkouts.find(x=>x.workoutId===workoutId),replay=restoreWorkout(snapshot),
                        receipt=workoutReceipts(replay.state),stored=w.coachingReceipts.filter(x=>x.workoutId===workoutId);
                    check(replay.status==='session_ready'&&same(replay.state,snapshot)&&receipt.status==='receipts_ready'&&stored.length===receipt.receipts.length&&
                        stored.length>0&&receipt.receipts.every(x=>stored.some(y=>same(x,y))),'exact protocol predecessor receipts');
                    workoutIds.push(workoutId);
                    if(ordinal+1<weeks){
                        const incomplete=await ui.readInitialPercentageOptions({workspaceRevision:w.revision});
                        check(!incomplete.protocolAdvanceScopes.length&&same(w,await fork.read()),'partial wave cannot renew');
                    }
                }
                date=addCalendarDays(barDay,weeks*7);
                const before=w,plan=before.plans.find(p=>p.id===planId),choices=await ui.readInitialPercentageOptions({workspaceRevision:before.revision}),
                    scope=choices.protocolAdvanceScopes[0],binding=scope.bindings[0];
                check(choices.protocolAdvanceScopes.length===1&&scope.scheme===scheme&&scope.bindings.length===1&&binding.gymId===gymId&&
                    !choices.advanceScopes.length&&same(before,await fork.read()),'exact separate protocol successor scope');
                const nextArgs={...args,workspaceRevision:before.revision,scopeId:scope.id,mode:'protocol_advance',load:1};
                check((await ui.reviewInitialPercentageBasis({...nextArgs,load:50})).reason==='TRAINING_MAX_REVIEW_UNRESOLVED'&&same(before,await fork.read()),'oversized protocol step refused');
                const canonical=await ui.reviewInitialPercentageBasis(nextArgs),f=canonical.initialPercentageForecast;
                check(canonical.status==='operation_review'&&same(f.evidence.workoutIds??[f.evidence.workoutId],workoutIds)&&f.forecasts.length===weeks&&
                    f.basis.load===expectedBasis&&f.evidence.reason.includes(earned?'EARNED':'HOLD')&&same(before,await fork.read()),'canonical renewal after actual protocol evidence '+JSON.stringify(canonical).slice(0,2200));
                root.render(createElement(RewriteTrainingScreen,{session:ui}));await (await import('./browser-ui-navigation-pilot.mjs')).navigateTrainingPage(document,'Program');
                (await wait(()=>button('Load next protocol options'),'actual protocol options')).click();await wait(()=>host.querySelector('[data-percentage-mode="protocol_advance"]'),'protocol mode');
                for(const [selector,value] of [['[data-percentage-scope]',scope.id],['[data-percentage-binding]',binding.id]]){
                    const field=await wait(()=>{const e=host.querySelector(selector);return e&&!e.disabled?e:null;},selector);
                    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(field,value);field.dispatchEvent(new Event('change',{bubbles:true}));
                }
                const field=await wait(()=>{const e=host.querySelector('[data-percentage-load]');return e&&!e.disabled?e:null;},'protocol increment');
                Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(field,'1');field.dispatchEvent(new Event('input',{bubbles:true}));
                const review=async()=>{(await wait(()=>button('Review next protocol basis'),'review protocol basis')).click();return wait(()=>host.querySelector('[data-protocol-advance-reason]'),'actual protocol review');};
                const reason=await review(),panel=host.querySelector('[data-initial-percentage-review]');
                check(reason.dataset.protocolAdvanceReason===f.evidence.reason&&reason.dataset.protocolAdvanceScheme===scheme&&
                    same([...reason.querySelectorAll('[data-protocol-advance-source]')].map(e=>e.dataset.protocolAdvanceSource),workoutIds)&&
                    same([...panel.querySelectorAll('[data-percentage-forecast-week]')].map(el=>[...el.querySelectorAll('[data-percentage-forecast-load]')].map(e=>Number(e.dataset.percentageForecastLoad))),f.forecasts.map(x=>x.targets.map(t=>t.load)))&&
                    (!wave||same([...reason.querySelectorAll('[data-protocol-wave-week]')].map(e=>Number(e.dataset.protocolWaveWeek)),[1,2,3]))&&
                    (scheme!=='gzclp'||reason.querySelector('[data-protocol-reviewed-stage]')?.dataset.protocolReviewedStage==='1:1')&&
                    same(before,await fork.read()),'actual exact protocol evidence and forecast');
                (await wait(()=>button('Cancel review'),'cancel protocol')).click();await wait(()=>!host.querySelector('[data-settings-review]'),'protocol cancelled');
                check(same(before,await fork.read()),'protocol cancel immutable');
                await review();(await wait(()=>button('Apply reviewed settings'),'apply protocol')).click();
                await wait(()=>host.querySelectorAll('[data-saved-percentage-basis]').length===2&&!host.querySelector('[data-settings-review]'),'protocol basis saved');
                const committed=await fork.read(),cp=committed.plans.find(p=>p.id===planId);
                check(same(cp.trainingMaxBases[0],plan.trainingMaxBases[0])&&cp.trainingMaxBases[1].load===f.basis.load&&same(cp.weeks,plan.weeks)&&same(cp.calendar,plan.calendar)&&
                    same(committed.finishedWorkouts,before.finishedWorkouts)&&same(committed.coachingReceipts,before.coachingReceipts),'protocol append only');
                (await wait(()=>button('Undo last settings change'),'undo protocol')).click();await wait(()=>host.querySelectorAll('[data-saved-percentage-basis]').length===1&&!button('Undo last settings change'),'protocol undone');
                const undone=await fork.read(),up=undone.plans.find(p=>p.id===planId);
                check(same(up.trainingMaxBases,plan.trainingMaxBases)&&same(up.weeks,plan.weeks)&&same(up.calendar,plan.calendar)&&same(undone.finishedWorkouts,before.finishedWorkouts)&&
                    same(undone.coachingReceipts,before.coachingReceipts),'protocol exact undo');
                const again=await ui.reviewInitialPercentageBasis({...nextArgs,workspaceRevision:undone.revision});
                check(again.status==='operation_review'&&(await ui.acceptPlanSettings({accepted:true,fingerprint:again.approvalFingerprint})).status==='transaction_committed','protocol reapplied');
                await start('renew-'+scheme+'-next',f);const issued=w;
                root.render(null);await wait(()=>!host.querySelector('[data-rewrite-page]'),'unmount protocol');
                fork.close();fork=await openFork();check(same(issued,await fork.read())&&same(issued.finishedWorkouts,before.finishedWorkouts)&&
                    same(issued.coachingReceipts,before.coachingReceipts),'protocol next issuance cold replay');
                otherProtocolEvidence.push({actual:true,scheme,sets,completedWorkouts:weeks,previous:100,next:f.basis.load,reason:f.evidence.reason,exactReceipts:true,exactForecast:true,
                    allSourceWorkouts:workoutIds,partialWaveRefused:wave,stage:scheme==='gzclp'?f.evidence.nextStage:undefined,
                    oversizedRefused:true,cancel:true,commit:true,undo:true,reapply:true,nextIssuance:true,coldReplay:true,historyUnchanged:true});
            }finally{root.unmount();host.remove();fork.close();await new Promise((resolve,reject)=>{const req=indexedDB.deleteDatabase(dbName);req.onsuccess=()=>resolve();req.onerror=()=>reject(req.error);req.onblocked=()=>reject(Error('protocol fork cleanup blocked'));});}
            check(same(bw,await store.read()),'protocol fork retains original workspace');
        }
        // Actual percentage authoring starts with an ordinary editable draft,
        // not a preconstructed percentage plan. All approvals use the real UI.
        let percentageBuilderEvidence,stagedPercentageBuilderEvidence,builderRefusalEvidence;
        const linkedBuilderEvidence=[];
        for(const authoring of ['531','gzclp','531beg','texas']){
            const staged=authoring==='gzclp',linked=['531beg','texas'].includes(authoring),
                linkedFixture=linked?(await import('./browser-linked-builder-fixture.mjs')).linkedBuilderFixture(authoring):null;
            const {REWRITE_WORKSPACE_DB}=await import('./browser-workspace-store.mjs'),dbName=REWRITE_WORKSPACE_DB+'-percentage-builder-'+authoring;
            const raw=JSON.stringify({schemaVersion:1,workspace:structuredClone(bw),fingerprint:await fingerprint(bw)});
            await new Promise((resolve,reject)=>{const req=indexedDB.open(dbName,1);
                req.onupgradeneeded=()=>req.result.createObjectStore('workspace');req.onerror=()=>reject(req.error);
                req.onsuccess=()=>{const db=req.result,tx=db.transaction('workspace','readwrite');tx.oncomplete=()=>{db.close();resolve();};tx.onabort=()=>{db.close();reject(tx.error);};tx.objectStore('workspace').put(raw,'current');};});
            // Track every isolated raw connection as well as store handles.
            // Cleanup must not hide the actual acceptance assertion.
            const connections=new Set(),handles=new Set();
            const openFork=async()=>{
                const handle=await openBrowserWorkspaceStore({indexedDB:{open:(name,version)=>{
                    const req=indexedDB.open(dbName,version);
                    req.addEventListener('success',()=>connections.add(req.result));
                    return req;
                }},ownership:owner});
                handles.add(handle);return handle;
            };
            let fork=await openFork(),pc=createBrowserTrainingController(fork),serial=0;
            const {openBuilderDraftStore}=await import('./browser-builder-draft.mjs'),draftStore=openBuilderDraftStore({scope:'percentage-builder-isolated-'+authoring}),
                {compilePercentagePrescription}=await import('./percentage-prescription.mjs'),{navigateTrainingPage}=await import('./browser-ui-navigation-pilot.mjs');
            const stagedProfile={...automaticFixture.preferences,experience:'advanced',volumeApproach:'high_volume',split:'ulppl',days:5,barbellCap:2,
                equipment:['barbell','bench','rack','dumbbell','machine','cable','smith','inclinebench','leg_press','bands'],
                musclePriorities:{chest:'specialization',triceps:'specialization',biceps:'high',traps:'high',forearms:'high',front_delts:'maintenance'},
                anchors:[{dayId:'d1',exerciseId:'barbell_bench',sets:3,role:'primary_strength'},{dayId:'d2',exerciseId:'back_squat',sets:3,role:'primary_strength'},
                    {dayId:'d3',exerciseId:'incline_db_press',sets:3,role:'secondary_strength'},{dayId:'d5',exerciseId:'back_squat',sets:3,role:'primary_strength'}],
                excludedExerciseIds:['conventional_deadlift','barbell_ohp'],allowBodyweight:false,allowTricepsOnLower:true,strengthStyle:'top_backoff'};
            const prefs=staged?stagedProfile:automaticFixture.preferences,exerciseId='barbell_bench',name=staged?'Mounted staged GZCLP builder':'Mounted 5/3/1 builder',baseAnchor=prefs.anchors.find(a=>a.exerciseId===exerciseId);
            const choices=linked?linkedFixture.choices:{name,operation:staged?'create_cycle':'create_program',preset:'auto_coach',goal:'manual',experience:prefs.experience,volumeApproach:prefs.volumeApproach,
                split:prefs.split,count:prefs.days,minutes:120,barbellCap:prefs.barbellCap,equipment:prefs.equipment,musclePriorities:prefs.musclePriorities,
                allowBodyweight:prefs.allowBodyweight,allowTricepsOnLower:prefs.allowTricepsOnLower,allowSupersets:false,includeWarmups:false,
                automaticPairing:'none',liveAdjustmentEnabled:false,adaptiveRestEnabled:false,scheduleMode:'flexible',strengthStyle:prefs.strengthStyle,
                phases:staged?[1,2,3,1].map(()=>({phase:'strength_accumulation',weeks:1})):[{phase:'strength_accumulation',weeks:2}],anchors:prefs.anchors.filter(a=>a!==baseAnchor),excludedExerciseIds:prefs.excludedExerciseIds};
            const lift=linked?{dayId:'d1',exerciseId:'barbell_bench',sets:3,role:'primary_strength'}:{...baseAnchor,sets:3,role:'primary_strength'};
            check((linked||!!baseAnchor)&&draftStore.write({choices,lift,step:3}),'ordinary editable percentage builder draft');
            const makeUI=()=>createTrainingScreenSession(pc,{today:()=>barDay,clock:()=>barClock,newId:()=> 'percentage-builder-'+(++serial)});
            let ui=makeUI();await ui.select(barPlanId);
            const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
            const wait=async(fn,msg)=>{const until=Date.now()+30000;while(Date.now()<until){const r=fn();if(r)return r;await new Promise(r=>setTimeout(r,25));}throw Error(msg+' '+host.textContent.slice(-3500));};
            const button=title=>[...host.querySelectorAll('button')].find(b=>b.textContent===title&&!b.disabled);
            const field=title=>[...host.querySelectorAll('.wpb-rewrite-builder label')].find(l=>l.firstChild?.textContent===title)?.querySelector('select,input');
            const change=(el,value)=>{const proto=el.tagName==='SELECT'?HTMLSelectElement.prototype:HTMLInputElement.prototype;
                Object.getOwnPropertyDescriptor(proto,'value').set.call(el,String(value));el.dispatchEvent(new Event(el.tagName==='SELECT'?'change':'input',{bubbles:true}));};
            const render=async key=>{
                root.render(null);await wait(()=>!host.querySelector('[data-rewrite-page]'),'isolated builder unmount');
                root.render(createElement(RewriteTrainingScreen,{key,session:ui,builderDraftStore:draftStore}));
                await wait(()=>host.querySelector('[data-rewrite-page]')?.getAttribute('aria-busy')==='false','isolated builder mounted and ready');
            };
            const openDraft=async()=>{await navigateTrainingPage(host,'Program');(await wait(()=>button('Resume plan draft'),'resume percentage draft')).click();
                await wait(()=>field('Lift loading protocol'),'actual percentage selector');};
            const go=async step=>{(await wait(()=>host.querySelector('[data-builder-go-to="'+step+'"]'),'builder step '+step)).click();
                await wait(()=>host.querySelector('.wpb-rewrite-builder')?.dataset.builderStep===String(step),'mounted builder step');};
            let primaryError;
            try{
                const before=await fork.read();
                // Both actual finite builders use the same reviewed initial-basis and issuance journey.
                const issueAuthoredPercentage=async(plan,expectedForecasts)=>{
                let w=await fork.read();
                const committedPlanId=plan.id,gymId='percentage-builder-gym',inventory={kind:'grid',unit:'lb',minimum:5,maximum:500,increment:.5},
                    movements=[...new Set(plan.weeks.flatMap(week=>week.sessions.flatMap(s=>s.exercises.map(e=>e.exerciseId))))];
                const gym={id:gymId,label:'Reviewed builder gym',active:true,equipment:choices.equipment,stocks:[{id:'builder-stock',label:'Reviewed half-pound stock',inventory}],
                    movements:movements.map(id=>({exerciseId:id,defaultId:id,variants:[{id,label:id,active:true,stockId:'builder-stock',attachments:['none'],defaultAttachmentId:'none'}]}))};
                const gymRequest={operationId:'percentage-builder-register',expectedWorkspaceRevision:w.revision,expectedRegistryRevision:w.gymRegistry.revision,
                    defaultGymId:w.gymRegistry.defaultGymId,gyms:[...w.gymRegistry.gyms,gym]};
                const gr=await pc.reviewGyms(gymRequest);check(gr.status==='gym_registry_review','actual builder equipment review');
                check((await pc.saveGyms({request:gymRequest,review:gr,approval:{accepted:true,fingerprint:gr.approvalFingerprint}})).status==='gym_registry_update_ready','actual builder stock saved');
                await ui.select(committedPlanId);w=await fork.read();plan=w.plans.find(p=>p.id===committedPlanId);
                const next=calendarToday(plan,barDay).next,day=plan.weeks[0].sessions.find(s=>s.dayId===next.dayId),slot=day.exercises.find(e=>e.prescription.percentageProtocol?.scheme===authoring);
                check(!!slot,'authored percentage lift is in actual next workout');
                const equipment=[];for(const e of day.exercises){const binding=await pc.reviewGymBinding({slotId:e.slotId,exerciseId:e.exerciseId,gymId});
                    check(binding.status==='gym_binding_ready','actual builder exact stock binding');equipment.push({...binding.binding,calibrationLoad:25});}
                const request=state=>({expectedWorkspaceRevision:state.revision,expectedPlanRevision:state.plans.find(p=>p.id===committedPlanId).revision,
                    planId:committedPlanId,sessionId:next.id,workoutId:'percentage-builder-workout',today:barDay,issuedAt:barWall,equipment});
                const missing=await pc.reviewStart(request(w));check(missing.status!=='workout_start_review'&&same(w,await fork.read()),'initial basis required before actual issuance');
                // Read the independent canonical reference before the UI starts
                // its exclusive command. Do not race the screen session's
                // asynchronous Load initial basis options action.
                const options=await pc.readInitialPercentageOptions({workspaceRevision:w.revision,planId:committedPlanId});
                check(options.status==='initial_percentage_options_ready','canonical authored options '+JSON.stringify(options).slice(0,2500));
                const scope=options.scopes.find(s=>s.slotId===slot.slotId),
                    binding=scope?.bindings.find(b=>b.gymId===gymId);
                check(!!binding&&scope.scheme===authoring&&same(w,await fork.read()),'exact authored scope and registered stock');
                const basisReview=await pc.reviewInitialPercentageBasis({workspaceRevision:w.revision,planId:committedPlanId,scopeId:scope.id,gymId,
                    equipmentInstanceId:binding.equipmentInstanceId,attachmentId:binding.attachmentId,load:100,asOf:barWall,basisRevision:'percentage-builder-reference'});
                check(basisReview.status==='operation_review'&&same(w,await fork.read()),'canonical authored basis review '+JSON.stringify(basisReview).slice(0,2500));
                await render('percentage-builder-basis');await navigateTrainingPage(host,'Program');
                (await wait(()=>button('Load initial basis options'),'actual initial basis options')).click();
                await wait(()=>host.querySelector('[data-initial-percentage-options]')?.dataset.percentageMode==='initialize','mounted basis options settled');
                for(const [selector,value] of [['[data-percentage-scope]',scope.id],['[data-percentage-binding]',binding.id],['[data-percentage-load]',100]]){
                    const el=await wait(()=>{const e=host.querySelector(selector);return e&&!e.disabled?e:null;},selector);change(el,value);}
                (await wait(()=>button('Review initial percentage basis'),'actual initial basis review')).click();
                const panel=await wait(()=>host.querySelector('[data-initial-percentage-review]'),'actual basis forecast');
                const forecast=basisReview.initialPercentageForecast;
                check(forecast.forecasts.length===expectedForecasts&&Number(panel.querySelector('[data-reviewed-percentage-basis]')?.dataset.reviewedPercentageBasis)===100&&
                    same([...panel.querySelectorAll('[data-percentage-forecast-week]')].map(el=>[...el.querySelectorAll('[data-percentage-forecast-load]')].map(e=>Number(e.dataset.percentageForecastLoad))),forecast.forecasts.map(f=>f.targets.map(t=>t.load)))&&
                    same(w,await fork.read()),'exact mounted basis forecasts');
                (await wait(()=>button('Apply reviewed settings'),'approve exact initial basis')).click();
                await wait(()=>host.querySelector('[data-saved-percentage-basis]')&&!host.querySelector('[data-settings-review]'),'actual basis committed');
                w=await fork.read();const preview=await pc.reviewStart(request(w));
                check(preview.status==='workout_start_review'&&same(preview.rows.filter(r=>r.kind==='working'&&r.identity.slotId===slot.slotId).map(r=>r.target.load),forecast.forecasts[0].targets.map(t=>t.load))&&
                    same(w,await fork.read()),'actual next workout matches reviewed basis');
                check((await pc.start(preview.request)).status==='training_ready','actual authored percentage workout issued');
                const issued=await fork.read(),active=issued.activeWorkout;
                check(active.issuance.exercises.find(e=>e.identity.slotId===slot.slotId).percentageBasis.load===100&&same(issued.finishedWorkouts,before.finishedWorkouts)&&
                    same(issued.coachingReceipts,before.coachingReceipts),'actual issuance exact approved basis and immutable history');
                check(same(active.rows.filter(r=>r.kind==='working'&&r.identity.slotId===slot.slotId).map(r=>r.target.load),forecast.forecasts[0].targets.map(t=>t.load)),'issued actual rows match canonical reviewed loads');
                root.render(null);await wait(()=>!host.querySelector('[data-rewrite-page]'),'builder unmount');fork.close();fork=await openFork();check(same(issued,await fork.read()),'authored percentage actual issuance cold replay');
                return {registeredStock:true,missingBasisRefused:true,actualBasisCommit:true,actualIssuance:true,issuedBasisForecasts:expectedForecasts,issuedWorkingSets:forecast.forecasts[0].targets.length,issuanceColdReplay:true};
                };
                await render('percentage-builder-first');await openDraft();
                if(linked){
                    const f=linkedFixture,{normalizeBuilderChoices}=await import('./browser-builder-choices.mjs'),
                        {planAutomaticCycle}=await import('./automatic-intent.mjs');
                    const addMember=async i=>{
                        const a=f.anchors[i];
                        change(field('Training day'),a.dayId);await wait(()=>draftStore.read()?.lift.dayId===a.dayId,'linked actual day');
                        change(field('Lift loading protocol'),f.keys[i]);
                        await wait(()=>same(draftStore.read()?.lift,a),'linked exact actual pending exposure');
                        (await wait(()=>button('Add lift exposure'),'add linked actual exposure')).click();
                        await wait(()=>draftStore.read()?.choices.anchors.some(x=>same(x,a)),'linked exact retained member');
                    };
                    await addMember(0);
                    const partial=structuredClone(draftStore.read().choices);
                    check(normalizeBuilderChoices(partial).reason==='BUILDER_LINKED_PERCENTAGE_GROUP_REQUIRED','canonical incomplete group refused');
                    ui=makeUI();await render('linked-partial-remount');await openDraft();
                    check(same(draftStore.read().choices,partial),'linked partial draft recovered');
                    await go(4);(await wait(()=>button('Review new plan'),'review partial group')).click();
                    await wait(()=>host.textContent.includes('For the same lift, add both Beginner main and FSL'),'mounted partial group refusal');
                    check(!button('Apply reviewed plan')&&same(before,await fork.read())&&same(partial,draftStore.read().choices),'mounted partial group refusal read only');
                    await go(3);for(let i=1;i<f.anchors.length;i++)await addMember(i);
                    const exactDraft=structuredClone(draftStore.read().choices);
                    check(same(exactDraft.anchors,[...choices.anchors,...f.anchors]),'all linked authored roles and day assignments');
                    const normalized=normalizeBuilderChoices(exactDraft);
                    check(normalized.status==='builder_ready','complete linked intent');
                    const canonical=planAutomaticCycle({...normalized.input,catalog:EXERCISES});
                    check(canonical.status==='cycle_constructed_for_review','linked canonical construction '+JSON.stringify({scheme:authoring,reason:canonical.reason,detail:canonical.detail}).slice(0,10000));
                    const expected=canonical.proposal.weeks.flatMap(w=>w.sessions.flatMap(s=>s.exercises.filter(e=>e.prescription.percentageProtocol?.scheme===authoring)));
                    check(expected.length===f.weeks*f.parts.length&&canonical.proposal.weeks.every(w=>w.audit.status==='pass'),'linked full audited proposal');
                    await go(4);
                    const review=async()=>{(await wait(()=>button('Review new plan'),'review linked builder')).click();
                        await wait(()=>{const rejected=host.querySelector('[data-builder-review-refusal]');if(rejected)throw Error(rejected.textContent);return button('Apply reviewed plan');},'actual linked audited proposal');};
                    await review();
                    const tables=[...host.querySelectorAll('[data-reviewed-percentage-protocol="'+authoring+'"]')];
                    check(tables.length===expected.length&&tables.every((el,i)=>el.closest('[data-reviewed-slot]')?.dataset.reviewedSlot===expected[i].slotId&&
                        same([...el.querySelectorAll('[data-reviewed-percentage-position]')].map(e=>[Number(e.dataset.reviewedPercentagePermille),Number(e.dataset.reviewedPercentageReps),Number(e.dataset.reviewedPercentageRir)]),
                            expected[i].prescription.percentageProtocol.rows.map(t=>[t.permille,t.reps,t.rir])))&&same(before,await fork.read()),'actual linked exact review tables');
                    (await wait(()=>button('Cancel review'),'cancel linked proposal')).click();await wait(()=>button('Review new plan'),'linked cancellation settled');
                    check(same(exactDraft,draftStore.read().choices)&&same(before,await fork.read()),'linked cancel retains exact draft');
                    await review();(await wait(()=>button('Apply reviewed plan'),'commit linked authored program')).click();
                    await wait(()=>button('Undo last settings change')&&host.querySelector('main')?.getAttribute('aria-busy')==='false','linked commit settled');
                    let w=await fork.read(),plan=w.plans.find(p=>p.preferences.name===choices.name);
                    const planId=plan?.id;
                    check(plan?.kind==='program'&&same(plan.preferences.anchors,exactDraft.anchors)&&
                        same(plan.weeks.map(w=>w.audit.workingSets),canonical.proposal.weeks.map(w=>w.audit.workingSets))&&
                        plan.weeks.every(w=>w.audit.status==='pass'&&w.sessions.flatMap(s=>s.exercises).some(e=>e.slotId===f.ordinary.dayId+':'+f.ordinary.exerciseId&&e.sets===f.ordinary.sets))&&
                        same(plan.weeks.flatMap(w=>w.sessions.flatMap(s=>s.exercises.filter(e=>e.prescription.percentageProtocol?.scheme===authoring).map(e=>[e.slotId,e.sets,e.prescription.percentageProtocol]))),
                            expected.map(e=>[e.slotId,e.sets,e.prescription.percentageProtocol]))&&
                        (await restoreSavedConstruction(plan,EXERCISES)).status==='saved_construction_ready'&&
                        same(w.plans.filter(p=>p.id!==planId),before.plans)&&same(w.finishedWorkouts,before.finishedWorkouts)&&same(w.coachingReceipts,before.coachingReceipts),'linked durable exact audited plan and recipe');
                    const gymId='linked-builder-gym',inventory={kind:'grid',unit:'lb',minimum:5,maximum:500,increment:.5},
                        movements=[...new Set(plan.weeks.flatMap(week=>week.sessions.flatMap(s=>s.exercises.map(e=>e.exerciseId))))];
                    const gym={id:gymId,label:'Linked builder verified gym',active:true,equipment:choices.equipment,stocks:[{id:'linked-stock',label:'Half-pound stock',inventory}],
                        movements:movements.map(id=>({exerciseId:id,defaultId:id,variants:[{id,label:id,active:true,stockId:'linked-stock',attachments:['none'],defaultAttachmentId:'none'}]}))};
                    const gymRequest={operationId:'linked-builder-register',expectedWorkspaceRevision:w.revision,expectedRegistryRevision:w.gymRegistry.revision,
                        defaultGymId:w.gymRegistry.defaultGymId,gyms:[...w.gymRegistry.gyms,gym]};
                    const gr=await pc.reviewGyms(gymRequest);check(gr.status==='gym_registry_review','linked stock review');
                    check((await pc.saveGyms({request:gymRequest,review:gr,approval:{accepted:true,fingerprint:gr.approvalFingerprint}})).status==='gym_registry_update_ready','linked stock registered');
                    await ui.select(planId);w=await fork.read();plan=w.plans.find(p=>p.id===planId);
                    const scopeView=await pc.readInitialPercentageOptions({workspaceRevision:w.revision,planId}),scope=scopeView.sharedInitialScopes?.[0],
                        binding=scope?.bindings.find(b=>b.gymId===gymId);
                    check(scopeView.status==='initial_percentage_options_ready'&&scopeView.sharedInitialScopes.length===1&&!scopeView.scopes.length&&
                        scope.groupKind===f.groupKind&&same(scope.members.map(m=>m.part),f.parts)&&!!binding&&same(w,await fork.read()),'actual authored atomic scope');
                    const baseArgs={workspaceRevision:w.revision,planId,scopeId:scope.id,gymId,equipmentInstanceId:binding.equipmentInstanceId,attachmentId:binding.attachmentId,
                        mode:'shared_initialize',load:100,asOf:barWall,basisRevision:'linked-builder-reference'};
                    const basis=await pc.reviewInitialPercentageBasis(baseArgs),forecast=basis.initialPercentageForecast;
                    check(basis.status==='operation_review'&&forecast.bases.length===f.parts.length&&forecast.forecasts.length===expected.length&&same(w,await fork.read()),'canonical linked initial basis');
                    await render('linked-builder-basis');await navigateTrainingPage(host,'Program');
                    (await wait(()=>button('Load shared basis options'),'load linked shared options')).click();
                    await wait(()=>host.querySelector('[data-percentage-mode="shared_initialize"]'),'linked shared mode');
                    for(const [selector,value] of [['[data-percentage-scope]',scope.id],['[data-percentage-binding]',binding.id],['[data-percentage-load]',100]]){
                        const el=await wait(()=>{const e=host.querySelector(selector);return e&&!e.disabled?e:null;},selector);change(el,value);
                    }
                    const reviewBasis=async()=>{(await wait(()=>button('Review initial shared basis'),'actual linked basis review')).click();
                        return wait(()=>host.querySelector('[data-shared-percentage-review="'+f.groupKind+'"]'),'linked basis panel');};
                    const panel=await reviewBasis();
                    check(same([...panel.querySelectorAll('[data-reviewed-shared-slot]')].map(e=>e.dataset.reviewedSharedSlot),scope.members.map(m=>m.slotId))&&
                        same([...panel.querySelectorAll('[data-shared-forecast-slot]')].map(e=>[e.dataset.sharedForecastSlot,[...e.querySelectorAll('[data-percentage-forecast-load]')].map(t=>Number(t.dataset.percentageForecastLoad))]),
                            forecast.forecasts.map(x=>[x.slotId,x.targets.map(t=>t.load)]))&&same(w,await fork.read()),'linked actual exact forecast and members');
                    (await wait(()=>button('Cancel review'),'cancel linked basis')).click();await wait(()=>!host.querySelector('[data-settings-review]'),'linked basis cancel settled');
                    check(same(w,await fork.read()),'linked basis cancel immutable');
                    await reviewBasis();(await wait(()=>button('Apply reviewed settings'),'apply linked shared basis')).click();
                    await wait(()=>host.querySelectorAll('[data-saved-percentage-basis]').length===f.parts.length&&!host.querySelector('[data-settings-review]'),'linked basis saved');
                    const committed=await fork.read(),saved=committed.plans.find(p=>p.id===planId);
                    check(saved.trainingMaxBases.length===f.parts.length&&saved.trainingMaxBases.every(b=>b.sharedGroup===f.groupKind&&b.load===100)&&same(saved.weeks,plan.weeks)&&same(saved.calendar,plan.calendar),'linked atomic basis commit');
                    const cold=await openFork();try{check(same(committed,await cold.read()),'linked basis cold replay');}finally{cold.close();}
                    (await wait(()=>button('Undo last settings change'),'undo linked shared basis')).click();
                    await wait(()=>!host.querySelector('[data-saved-percentage-basis]')&&!button('Undo last settings change'),'linked group undo settled');
                    const undone=await fork.read(),unbound=undone.plans.find(p=>p.id===planId);
                    check(same(unbound.trainingMaxBases,plan.trainingMaxBases)&&same(unbound.weeks,plan.weeks)&&same(undone.finishedWorkouts,before.finishedWorkouts)&&same(undone.coachingReceipts,before.coachingReceipts),'linked exact basis undo');
                    const again=await ui.reviewInitialPercentageBasis({workspaceRevision:undone.revision,scopeId:scope.id,gymId,equipmentInstanceId:binding.equipmentInstanceId,attachmentId:binding.attachmentId,mode:'shared_initialize',load:100});
                    check(again.status==='operation_review'&&(await ui.acceptPlanSettings({accepted:true,fingerprint:again.approvalFingerprint})).status==='transaction_committed','linked reviewed basis reapplied');
                    root.render(null);await wait(()=>!host.querySelector('[data-rewrite-page]'),'linked builder unmount');
                    const {restoreWorkout:replayWorkout,workoutReceipts:readReceipts}=await import('./session-runtime.mjs'),issuedMembers=[];
                    let ordinaryTopSetReviewed=false;
                    // Complete every actual workout in the first week, including ordinary exercises.
                    for(let i=0;i<3;i++){
                        const date=addCalendarDays(barDay,i*2),issuedAt=Date.parse(date+'T15:00Z');
                        w=await fork.read();const current=w.plans.find(p=>p.id===planId),entry=calendarToday(current,date).next,
                            session=current.weeks.find(w=>w.id===entry.weekId).sessions.find(s=>s.dayId===entry.dayId);
                        const equipment=[];for(const e of session.exercises){const b=await pc.reviewGymBinding({slotId:e.slotId,exerciseId:e.exerciseId,gymId});
                            check(b.status==='gym_binding_ready','linked exact exercise stock');equipment.push({...b.binding,calibrationLoad:25});}
                        const workoutId='linked-builder-'+authoring+'-'+i;
                        const startRequest={expectedWorkspaceRevision:w.revision,expectedPlanRevision:current.revision,planId,sessionId:entry.id,workoutId,today:date,issuedAt,equipment};
                        let preview;
                        const initialTop=session.exercises.filter(e=>e.prescription.strengthScheme);
                        if(initialTop.length){
                            // The actual original refusal is required before supplying
                            // explicit user-owned top-set calibration. Do not relax
                            // the boundary or substitute a straight-set prescription.
                            const missing=await pc.reviewStart(startRequest);
                            check(missing.reason==='LOAD_REVIEW_REQUIRED'&&missing.detail?.reviewed?.reason==='COMPLETE_BOUNDARY_EXPOSURE_REQUIRED'&&same(w,await fork.read()),'first top-backoff basis refusal preserves workspace');
                            // Exercise the real screen adapter, which translates an
                            // explicit first top-set choice into a revision-bound
                            // canonical basis and never reuses ordinary calibration.
                            const startUI=createTrainingScreenSession(pc,{today:()=>date,clock:()=>({...barClock,wallMs:issuedAt}),newId:()=>workoutId});
                            const screen=await startUI.read();check(screen.selectedPlanId===planId&&screen.workspaceRevision===w.revision,'linked screen exact selection');
                            preview=await startUI.reviewStart({workspaceRevision:w.revision,
                                selections:equipment.map(b=>({slotId:b.slotId,gymId:b.gymId,equipmentInstanceId:b.equipmentInstanceId,attachmentId:b.attachmentId})),
                                calibrations:session.exercises.filter(e=>!e.prescription.percentageProtocol).map(e=>({slotId:e.slotId,load:25,...(e.prescription.strengthScheme?{kind:'initial_top_set'}:{})}))});
                            check(preview.status==='workout_start_review'&&initialTop.every(e=>{
                                const b=preview.request.equipment.find(b=>b.slotId===e.slotId)?.strengthBasis,rows=preview.rows.filter(r=>r.kind==='working'&&r.identity.slotId===e.slotId);
                                return b?.referenceReceiptId===null&&b.load===25&&rows.length===e.sets&&rows[0].target.load===25&&rows.slice(1).every(r=>r.target.load===22.5);
                            })&&same(w,await fork.read()),'explicit initial top-set and backoff forecast '+JSON.stringify(preview).slice(0,1800));
                            ordinaryTopSetReviewed=true;
                        }else preview=await pc.reviewStart(startRequest);
                        check(preview.status==='workout_start_review'&&same(w,await fork.read()),'linked actual issuance preview '+JSON.stringify(preview).slice(0,1800));
                        for(const e of session.exercises.filter(e=>e.prescription.percentageProtocol?.scheme===authoring)){
                            const target=forecast.forecasts.find(x=>x.weekId===entry.weekId&&x.slotId===e.slotId);
                            check(!!target&&same(preview.rows.filter(r=>r.kind==='working'&&r.identity.slotId===e.slotId).map(r=>r.target.load),target.targets.map(t=>t.load)),'linked exact member forecast');
                            issuedMembers.push(e.slotId);
                        }
                        check((await pc.start(preview.request)).status==='training_ready','linked actual workout issued');w=await fork.read();
                        const apply=async(type,extra={})=>{
                            const a=w.activeWorkout,anchor=w.workoutClockAnchor,
                                clockSample=anchor?{timebaseId:anchor.timebaseId,wallMs:anchor.wallMs+1000,elapsedMs:anchor.elapsedMs+1000}:undefined;
                            const result=await pc.event({expectedWorkspaceRevision:w.revision,today:date,...(clockSample?{clockSample}:{}),event:{
                            id:workoutId+':'+(a.revision+1),type,workoutId,expectedRevision:a.revision,at:a.lastEventAt+1000,...extra}});
                            check(result.status==='training_ready','linked actual '+type+' '+JSON.stringify(result).slice(0,1800));w=await fork.read();};
                        for(const row of [...w.activeWorkout.rows])await apply('complete',{rowId:row.id,actual:{load:row.target.load,reps:row.target.reps,rir:row.target.rir,unit:row.target.unit}});
                        await apply('finish');
                        const actual=w.finishedWorkouts.find(x=>x.workoutId===workoutId),replay=replayWorkout(actual),receipt=replay.status==='session_ready'?readReceipts(replay.state):null,
                            stored=w.coachingReceipts.filter(x=>x.workoutId===workoutId);
                        check(replay.status==='session_ready'&&same(replay.state,actual)&&receipt?.status==='receipts_ready'&&stored.length===receipt.receipts.length&&
                            stored.length>0&&receipt.receipts.every(r=>stored.some(x=>same(x,r))),'linked exact actual replay and receipts');
                    }
                    check(ordinaryTopSetReviewed&&same(issuedMembers, f.anchors.map(a=>a.dayId+':'+a.exerciseId))&&same(w.finishedWorkouts.slice(0,before.finishedWorkouts.length),before.finishedWorkouts)&&
                        same(w.coachingReceipts.slice(0,before.coachingReceipts.length),before.coachingReceipts),'all actual linked members and immutable previous history');
                    const finalCold=await openFork();try{check(same(w,await finalCold.read()),'linked actual completed cold replay');}finally{finalCold.close();}
                    const evidence={actual:true,scheme:authoring,parts:f.parts,sets:f.sets,partialRefused:true,draftRetained:true,exactTables:expected.length,
                        auditedWeeks:f.weeks,weeklySets:plan.weeks.map(w=>w.audit.workingSets),ordinaryLiftRetained:true,cancel:true,commit:true,recipeReady:true,registeredStock:true,
                        sharedBasis:true,atomicUndo:true,reapply:true,ordinaryTopSetReviewed,actualIssuance:issuedMembers.length,completedWorkouts:3,exactReceipts:true,coldReplay:true,historyUnchanged:true};
                    linkedBuilderEvidence.push(evidence);console.log('M3E_LINKED_PERCENTAGE_BUILDER',JSON.stringify(evidence));
                    check(same(bw,await store.read()),'linked builder fork retains original workspace');
                    continue;
                }
                change(field('Lift loading protocol'),authoring);
                await wait(()=>host.querySelector('[data-builder-percentage-lift="'+authoring+'"]')&&draftStore.read()?.lift.percentage?.scheme===authoring,'actual protocol choice and persisted pending lift');
                (await wait(()=>button('Add lift exposure'),'add actual percentage lift')).click();
                await wait(()=>draftStore.read()?.choices.anchors.some(a=>a.percentage?.scheme===authoring),'saved authored exposure');
                let authored=draftStore.read().choices.anchors.find(a=>a.percentage?.scheme===authoring);
                check(authored.exerciseId===exerciseId&&authored.sets===(staged?5:3)&&authored.role==='primary_strength'&&same(before,await fork.read()),'actual authored exact intent');
                if(staged){
                    (await wait(()=>button('Choose stages by block'),'actual stage sequence editor')).click();
                    await wait(()=>field('Block 2 GZCLP stage'),'actual staged block choices');
                    change(field('Block 2 GZCLP stage'),3);
                    const get=()=>draftStore.read()?.choices.anchors.find(a=>a.percentage?.scheme===authoring);
                    await wait(()=>get()?.percentageStages?.[1]===3,'invalid stage choice persisted');
                    ui=makeUI();await render('staged-invalid-remount');await openDraft();
                    check(field('Block 2 GZCLP stage').value==='3','invalid authored draft remains editable after remount');
                    await go(4);(await wait(()=>button('Review new plan'),'invalid stage review')).click();
                    await wait(()=>host.textContent.includes('Review the explicit GZCLP stages'),'invalid sequence refusal');
                    check(!button('Apply reviewed plan')&&same(before,await fork.read()),'invalid sequence cannot construct');
                    await go(3);change(field('Block 2 GZCLP stage'),2);
                    await wait(()=>get()?.percentageStages?.[1]===2,'stage 2 retained');
                    change(field('Block 3 GZCLP stage'),3);
                    await wait(()=>same(get()?.percentageStages,[1,2,3,1]),'actual stage sequence persisted');
                    authored=get();
                    ui=makeUI();await render('staged-valid-remount');await openDraft();
                    check(same(get(),authored)&&field('Block 2 GZCLP stage').value==='2'&&field('Block 3 GZCLP stage').value==='3','all exact stages recovered');
                    await go(4);check(host.querySelector('[data-builder-choice-details]')?.textContent.includes('1 → 2 → 3 → 1'),'actual staged summary');
                    const {normalizeBuilderChoices}=await import('./browser-builder-choices.mjs');
                    const {planAutomaticCycle}=await import('./automatic-intent.mjs');
                    // Real invalid placement, not a mocked error or a reduced
                    // construction policy. An upper-body compound cannot be
                    // required on the lower day of this ULPPL split.
                    const validDraftRecord=structuredClone(draftStore.read()),validDraft=validDraftRecord.choices;
                    await go(3);change(field('Move Barbell Bench exposure'),'d2');
                    await wait(()=>get()?.dayId==='d2','actual incompatible required lift placement');
                    const invalidDraft=structuredClone(draftStore.read().choices);
                    const invalid=normalizeBuilderChoices(invalidDraft);
                    check(invalid.status==='builder_ready','placement reaches canonical construction');
                    const refusal=await pc.reviewPlan({operation:invalid.operation,expectedWorkspaceRevision:before.revision,targetPolicyVersion:'rewrite-v1',
                        newPlanId:'staged-placement-refusal-reference',preferences:invalid.preferences,
                        construction:{kind:invalid.kind,preferences:invalid.preferences,input:{...invalid.input,catalog:EXERCISES}},
                        calendar:invalid.calendar,recordConstructionRecipe:true});
                    check(refusal.reason==='CONSTRUCTION_UNRESOLVED'&&refusal.detail?.reason==='REQUIRED_LIFT_UNAVAILABLE'&&same(before,await fork.read()),
                        'canonical incompatible placement refused '+JSON.stringify({reason:refusal.reason,detail:refusal.detail?.reason}));
                    await go(4);(await wait(()=>button('Review new plan'),'actual incompatible placement review')).click();
                    const refusalPanel=await wait(()=>host.querySelector('[data-builder-review-refusal="CONSTRUCTION_UNRESOLVED"]'),'mounted refusal explanation');
                    await wait(()=>host.querySelector('main')?.getAttribute('aria-busy')==='false','refusal settled');
                    check(refusalPanel.textContent.includes('REQUIRED_LIFT_UNAVAILABLE')&&refusalPanel.textContent.includes('Nothing was saved')&&
                        !button('Apply reviewed plan')&&same(invalidDraft,draftStore.read().choices)&&same(before,await fork.read()),'actual refusal retains exact draft and workspace');
                    await go(3);change(field('Move Barbell Bench exposure'),'d1');
                    await wait(()=>same(draftStore.read()?.choices,validDraft),'corrected exact original placement');
                    await go(4);check(!host.querySelector('[data-builder-review-refusal]'),'stale refusal cleared after editing choices');
                    builderRefusalEvidence={actual:true,reason:'CONSTRUCTION_UNRESOLVED',detail:'REQUIRED_LIFT_UNAVAILABLE',draftRetained:true,workspaceUnchanged:true,correctedPlacement:true,staleRefusalCleared:true};
                    const normalized=normalizeBuilderChoices(draftStore.read().choices);
                    check(normalized.status==='builder_ready','actual staged normalized intent');
                    const exactCanonical=planAutomaticCycle({...normalized.input,catalog:EXERCISES});
                    check(exactCanonical.status==='cycle_constructed_for_review','actual staged draft canonical feasibility '+JSON.stringify({reason:exactCanonical.reason,detail:exactCanonical.detail}).slice(0,10000));
                    check(same(exactCanonical.proposal.weeks.map(w=>w.audit.workingSets),[123,123,125,122]),'same proven high-volume staged construction');
                    const review=async()=>{(await wait(()=>button('Review new plan'),'review staged GZCLP builder')).click();await wait(()=>{const rejected=host.querySelector('[data-builder-review-refusal]');if(rejected)throw Error('actual audited staged proposal: '+rejected.dataset.builderReviewRefusal+' '+rejected.textContent);return button('Apply reviewed plan');},'actual audited staged proposal');};
                    await review();
                    const preview=[...host.querySelectorAll('[data-reviewed-percentage-protocol="gzclp"]')],stages=[1,2,3,1];
                    check(preview.length===4&&preview.every((el,i)=>same([...el.querySelectorAll('[data-reviewed-percentage-position]')].map(e=>[
                        Number(e.dataset.reviewedPercentagePermille),Number(e.dataset.reviewedPercentageReps),Number(e.dataset.reviewedPercentageRir)]),
                        compilePercentagePrescription({scheme:'gzclp',tier:'t1',stage:stages[i],blockId:'block'+i,week:1,weeks:1,phase:'strength_accumulation'}).rows.map(t=>[t.permille,t.reps,t.rir])))&&
                        same(before,await fork.read()),'exact actual staged review tables');
                    (await wait(()=>button('Cancel review'),'cancel staged proposal')).click();await wait(()=>button('Review new plan'),'staged cancel returns draft');
                    check(same(before,await fork.read())&&same(get(),authored),'staged cancel exact intent');
                    await review();(await wait(()=>button('Apply reviewed plan'),'apply actual staged plan')).click();await wait(()=>button('Undo last settings change'),'staged plan committed');
                    const saved=await fork.read(),plan=saved.plans.find(p=>p.preferences.name===name);
                    const stageRows=plan?.weeks.map(w=>w.sessions.flatMap(s=>s.exercises).filter(e=>e.prescription.percentageProtocol?.scheme==='gzclp'));
                    check(plan?.kind==='cycle'&&plan.weeks.length===4&&plan.weeks.every(w=>w.audit.status==='pass'&&w.sessions.length===5)&&
                        same(plan.weeks.map(w=>w.audit.workingSets),exactCanonical.proposal.weeks.map(w=>w.audit.workingSets))&&stageRows.every(a=>a.length===1)&&
                        plan.weeks.every(w=>prefs.anchors.filter(a=>a.exerciseId!==exerciseId).every(a=>w.sessions.flatMap(s=>s.exercises).some(e=>e.slotId===a.dayId+':'+a.exerciseId&&e.sets===a.sets)))&&
                        same(stageRows.map(a=>[a[0].prescription.percentageProtocol.stage,a[0].sets]),[[1,5],[2,6],[3,10],[1,5]])&&
                        same(plan.preferences.anchors.find(a=>a.percentage?.scheme===authoring),authored)&&
                        (await restoreSavedConstruction(plan,EXERCISES)).status==='saved_construction_ready'&&same(saved.plans.filter(p=>p.id!==plan.id),before.plans)&&
                        same(saved.finishedWorkouts,before.finishedWorkouts)&&same(saved.coachingReceipts,before.coachingReceipts),'actual staged automatic audited construction and recipe');
                    const cold=await openFork();try{check(same(saved,await cold.read()),'staged builder cold replay');}finally{cold.close();}
                    (await wait(()=>button('Undo last settings change'),'undo staged creation')).click();await wait(()=>!button('Undo last settings change')&&host.querySelector('main')?.getAttribute('aria-busy')==='false','staged creation undo settled');
                    check(same((await fork.read()).plans,before.plans)&&same((await fork.read()).finishedWorkouts,before.finishedWorkouts),'staged creation exact undo');
                    check(same((await fork.read()).coachingReceipts,before.coachingReceipts),'staged creation undo preserves receipts');
                    // Exercise actual authored issuance without sacrificing the earlier exact creation undo.
                    check(draftStore.write({...validDraftRecord,step:3}),'restore exact reviewed draft after staged creation undo');
                    ui=makeUI();await ui.select(barPlanId);await render('staged-reapply-remount');await openDraft();
                    check(same(draftStore.read().choices,validDraft),'reapplied staged draft retains exact authored choices');
                    await go(4);await review();(await wait(()=>button('Apply reviewed plan'),'reapply actual staged plan')).click();
                    await wait(()=>button('Undo last settings change')&&host.querySelector('main')?.getAttribute('aria-busy')==='false','staged reapply settled');
                    const reapplyState=await fork.read(),reapplied=reapplyState.plans.find(p=>p.preferences.name===name);
                    check(reapplied?.kind==='cycle'&&same(reapplied.preferences,plan.preferences)&&
                        same(reapplied.weeks.map(w=>w.sessions.map(s=>s.exercises)),plan.weeks.map(w=>w.sessions.map(s=>s.exercises)))&&
                        same(reapplied.weeks.map(w=>w.audit.workingSets),[123,123,125,122])&&
                        (await restoreSavedConstruction(reapplied,EXERCISES)).status==='saved_construction_ready'&&
                        same(reapplyState.finishedWorkouts,before.finishedWorkouts)&&same(reapplyState.coachingReceipts,before.coachingReceipts),'exact staged reapplication and immutable history');
                    const issuedEvidence=await issueAuthoredPercentage(reapplied,1);
                    check(issuedEvidence.issuedWorkingSets===5,'actual first staged workout five reviewed working sets');
                    stagedPercentageBuilderEvidence={actual:true,stages,sets:[5,6,10,5],invalidSequenceRefused:true,invalidDraftRetained:true,validDraftRetained:true,
                        exactTables:4,auditedWeeks:4,weeklySets:plan.weeks.map(w=>w.audit.workingSets),ordinaryLiftsRetained:true,cancel:true,commit:true,recipeReady:true,coldReplay:true,undo:true,reapplied:true,...issuedEvidence,historyUnchanged:true};
                    console.log('M3E_STAGED_PERCENTAGE_BUILDER',JSON.stringify(stagedPercentageBuilderEvidence));
                }else{
                ui=makeUI();await render('percentage-builder-remount');await openDraft();
                check(field('Lift loading protocol').value==='531'&&draftStore.read()?.choices.anchors.some(a=>same(a,authored)),'cold component draft recovery');
                await go(4);(await wait(()=>button('Review new plan'),'incompatible review')).click();
                await wait(()=>host.textContent.includes('Every selected block must match the percentage protocol'),'explicit incompatible duration refusal');
                check(!button('Apply reviewed plan')&&same(before,await fork.read()),'incompatible duration cannot construct');
                await go(3);change(field('Weeks'),4);await wait(()=>draftStore.read()?.choices.phases[0].weeks===4,'compatible duration retained');
                await go(4);check(host.querySelector('[data-builder-choice-details]')?.textContent.includes(name),'actual choice summary');
                const review=async()=>{(await wait(()=>button('Review new plan'),'review percentage builder')).click();await wait(()=>{const rejected=host.querySelector('[data-builder-review-refusal]');if(rejected)throw Error('actual audited percentage proposal: '+rejected.dataset.builderReviewRefusal+' '+rejected.textContent);return button('Apply reviewed plan');},'actual audited percentage proposal');};
                await review();
                const previewRows=[...host.querySelectorAll('[data-reviewed-percentage-protocol="531"]')];
                check(previewRows.length===4&&previewRows.every((el,i)=>same([...el.querySelectorAll('[data-reviewed-percentage-position]')].map(e=>[
                    Number(e.dataset.reviewedPercentagePermille),Number(e.dataset.reviewedPercentageReps),Number(e.dataset.reviewedPercentageRir)]),
                    compilePercentagePrescription({scheme:'531',blockId:'block0',week:i+1,weeks:4,phase:'strength_accumulation'}).rows.map(t=>[t.permille,t.reps,t.rir])))&&
                    same(before,await fork.read()),'all four exact mounted prescription tables and read-only review');
                (await wait(()=>button('Cancel review'),'cancel authored plan')).click();await wait(()=>button('Review new plan'),'return editable plan');
                check(same(before,await fork.read())&&draftStore.read()?.choices.anchors.some(a=>same(a,authored)),'cancel preserves exact draft and workspace');
                await review();(await wait(()=>button('Apply reviewed plan'),'apply actual authored plan')).click();
                await wait(()=>button('Undo last settings change'),'actual builder commit');
                let w=await fork.read(),plan=w.plans.find(p=>p.preferences.name===name);
                check(plan?.constructionRecipe?.kind==='automatic'&&plan.weeks.length===4&&plan.weeks.every((week,i)=>week.audit.status==='pass'&&
                    week.sessions.flatMap(s=>s.exercises).filter(e=>e.prescription.percentageProtocol?.scheme==='531').length===1&&
                    week.sessions.flatMap(s=>s.exercises).find(e=>e.prescription.percentageProtocol?.scheme==='531').prescription.percentageProtocol.week===i+1)&&
                    same(w.plans.filter(p=>p.id!==plan.id),before.plans)&&same(w.finishedWorkouts,before.finishedWorkouts)&&
                    same(w.coachingReceipts,before.coachingReceipts)&&(await restoreSavedConstruction(plan,EXERCISES)).status==='saved_construction_ready','durable exact audited plan and recipe');
                const issuedEvidence=await issueAuthoredPercentage(plan,4);
                percentageBuilderEvidence={actual:true,protocol:'531',draftRetention:true,invalidDurationRefused:true,cancel:true,exactTables:4,auditedWeeks:4,recipeReady:true,
                    ...issuedEvidence,coldReplay:true,historyUnchanged:true};
                console.log('M3E_PERCENTAGE_BUILDER',JSON.stringify(percentageBuilderEvidence));
                }
            }catch(error){
                primaryError=error;
                console.error('M3E_PERCENTAGE_BUILDER_PRIMARY_ERROR',authoring,error?.stack??String(error));
                throw error;
            }finally{
                root.unmount();host.remove();draftStore.write(null);
                for(const handle of handles)handle.close();
                for(const connection of connections)connection.close();
                try{
                    await new Promise((resolve,reject)=>{
                        const timeout=setTimeout(()=>reject(Error('percentage builder fork cleanup timed out')),10000);
                        const req=indexedDB.deleteDatabase(dbName);
                        req.onsuccess=()=>{clearTimeout(timeout);resolve();};
                        req.onerror=()=>{clearTimeout(timeout);reject(req.error);};
                        // A closing connection may still have an outstanding transaction.
                        // Wait for deletion, but keep a hard timeout and fail if it never completes.
                        req.onblocked=()=>console.warn('M3E_PERCENTAGE_BUILDER_CLEANUP_WAIT',authoring);
                    });
                }catch(cleanupError){
                    console.error('M3E_PERCENTAGE_BUILDER_CLEANUP_ERROR',authoring,cleanupError?.stack??String(cleanupError));
                    if(!primaryError)throw cleanupError;
                }
            }
            check(same(bw,await store.read()),'percentage builder fork retains original workspace');
        }
        const bs={expectedWorkspaceRevision:bw.revision,expectedPlanRevision:bp.revision,planId:bp.id,sessionId:bn.id,today:barDay,
            workoutId:'physical-bar-workout',issuedAt:barWall,equipment:[{...bb.binding,calibrationLoad:95}],clockSample:barClock};
        const bpreview=await controller.reviewStart(bs);check(bpreview.status==='workout_start_review'&&same(bw,await store.read()),'physical bar issuance review');
        check((await controller.start(bs)).status==='training_ready','physical bar actual workout issued');
        const barIssued=await store.read();
        check(same(barIssued.finishedWorkouts,barBefore.finishedWorkouts)&&same(barIssued.coachingReceipts,barBefore.coachingReceipts),'physical fixture preserves prior history');
        const entry=await barUI.read();check(same(entry.view.actualEntryStock.bySlotId[be.slotId].plateInventory,inventory),'actual issued physical stock projection');
        // Stub only the OS capability. Exercise the actual Workout route and
        // preference, not a directly invoked lifecycle helper.
        const wakeDescriptor=Object.getOwnPropertyDescriptor(navigator,'wakeLock'),visibilityDescriptor=Object.getOwnPropertyDescriptor(document,'visibilityState');
        const oldPref=localStorage.getItem('wpb:keep-awake'),wake={requests:0,releases:0,active:0};let hidden=false,physicalPlateEvidence,wakeLockEvidence,restVibrationEvidence;
        const vibrationAPI=await import('/modules/mobile-lifecycle.js'),vibrationKey=vibrationAPI.REST_VIBRATION_DEVICE_KEY;
        const oldVibration=localStorage.getItem(vibrationKey),vibrationDescriptor=Object.getOwnPropertyDescriptor(navigator,'vibrate');
        let vibrationCalls=0;
        Object.defineProperty(navigator,'vibrate',{configurable:true,value:()=>{vibrationCalls++;return true;}});
        localStorage.removeItem(vibrationKey);
        check(!vibrationAPI.readRestVibrationPreference(),'rest vibration defaults to explicit opt-in');
        check(!vibrationAPI.writeRestVibrationPreference(true,{setItem(){throw Error('denied');}}),'denied vibration storage refused');
        Object.defineProperty(document,'visibilityState',{configurable:true,get:()=>hidden?'hidden':'visible'});
        Object.defineProperty(navigator,'wakeLock',{configurable:true,value:{request:async type=>{
            check(type==='screen','screen lock only');wake.requests++;wake.active++;
            const sentinel=Object.assign(new EventTarget(),{released:false,release:async()=>{if(sentinel.released)return;sentinel.released=true;wake.active--;wake.releases++;sentinel.dispatchEvent(new Event('release'));}});
            return sentinel;
        }}});
        localStorage.setItem('wpb:keep-awake','1');
        const bh=document.createElement('div');document.body.append(bh);const rootBar=createRoot(bh);
        const waitBar=async(fn,msg)=>{const end=globalThis.performance.now()+10000;while(globalThis.performance.now()<end){const v=fn();if(v)return v;await new Promise(r=>setTimeout(r,25));}throw Error(msg+' '+bh.textContent.slice(-3000));};
        const barButton=t=>[...bh.querySelectorAll('button')].find(b=>b.textContent===t&&!b.disabled);
        try{
            rootBar.render(createElement(RewriteTrainingScreen,{session:barUI}));
            const resume=await waitBar(()=>bh.querySelector('[data-rewrite-page="Workout"]')||barButton('Resume workout'),'physical workout mount');
            if(resume.tagName==='BUTTON')resume.click();
            const row=await waitBar(()=>bh.querySelector('[data-row-id][data-active="1"]'),'actual physical bar row');
            await waitBar(()=>wake.active===1,'actual wake lock acquired');
            const input=row.querySelector('input[name="load"]');
            const typeLoad=value=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,value);input.dispatchEvent(new Event('input',{bubbles:true}));};
            typeLoad('100');
            const strip=await waitBar(()=>row.querySelector('[data-inline-plate-status="closest"][data-inline-plate-load="95"]'),'actual typed load preview');
            check(strip.textContent.includes('105 lb'),'closest and upper verified load');
            strip.click();
            const field=await waitBar(()=>bh.querySelector('#calculator-target:not(:disabled)'),'contextual physical calculator');
            check(field.value==='100'&&bh.querySelector('[data-load-result="closest"]')?.textContent.includes('95 lb'),'same actual draft and inventory in calculator');
            (await waitBar(()=>bh.querySelector('[aria-label="Close Calculators"]'),'close actual calculator')).click();
            await waitBar(()=>!bh.querySelector('.wpb-loading-calculator'),'calculator closed');
            check(input.value==='100','calculator preserves exact draft');
            typeLoad('95');await waitBar(()=>row.querySelector('[data-inline-plate-status="exact"][data-inline-plate-load="95"]'),'actual exact load');
            const currentBarRow=()=>bh.querySelector('[data-row-id][data-active="1"]');
            const increase=await waitBar(()=>currentBarRow()?.querySelector('[aria-label="Increase load"]:not(:disabled)'),'enabled actual verified load stepper');
            check(currentBarRow()?.querySelector('input[name="load"]')?.value==='95','exact current load immediately before step');
            increase.click();
            try{
                await waitBar(()=>currentBarRow()?.querySelector('input[name="load"]')?.value==='105'&&currentBarRow()?.querySelector('[data-inline-plate-status="exact"][data-inline-plate-load="105"]'),'stepper updates inline plates');
            }catch(error){
                const live=currentBarRow(),strip=live?.querySelector('[data-inline-plate-status]');
                throw Error('physical stepper mismatch '+JSON.stringify({load:live?.querySelector('input[name="load"]')?.value,
                    plateStatus:strip?.dataset.inlinePlateStatus,plateLoad:strip?.dataset.inlinePlateLoad,
                    stepDisabled:live?.querySelector('[aria-label="Increase load"]')?.disabled,stock:live?.querySelector('[data-verified-step-stock]')?.dataset.verifiedStepStock})+' '+error.message);
            }
            hidden=true;document.dispatchEvent(new Event('visibilitychange'));await waitBar(()=>wake.active===0,'hidden releases lock');
            hidden=false;document.dispatchEvent(new Event('visibilitychange'));await waitBar(()=>wake.active===1&&wake.requests===2,'visible reacquires lock');
            bh.querySelector('[data-workout-header-control="options"]').click();
            (await waitBar(()=>bh.querySelector('[data-workout-keep-awake]:not(:disabled)'),'actual keep awake control')).click();
            await waitBar(()=>wake.active===0&&localStorage.getItem('wpb:keep-awake')==='0','off preference releases');
            (await waitBar(()=>bh.querySelector('[data-workout-keep-awake]:not(:disabled)'),'enable wake lock')).click();
            await waitBar(()=>wake.active===1&&localStorage.getItem('wpb:keep-awake')==='1','on preference reacquires');
            bh.querySelector('[data-workout-header-control="leave"]').click();
            await waitBar(()=>wake.active===0&&bh.querySelector('[data-rewrite-page="Home"]'),'leaving workout releases');
            (await waitBar(()=>barButton('Resume workout'),'resume physical workout')).click();
            await waitBar(()=>wake.active===1&&bh.querySelector('[data-rewrite-page="Workout"]'),'resumed workout reacquires');
            // Use the actual workout option and remount the entire screen.
            const openVibrationOptions=async()=>{
                const menu=await waitBar(()=>bh.querySelector('[data-workout-header-control="options"]'),'rest alert options');
                if(!menu.parentElement.open)menu.click();
                const rest=await waitBar(()=>bh.querySelector('[data-workout-rest-preferences]'),'rest alert disclosure');
                rest.open=true;
                return waitBar(()=>bh.querySelector('[data-workout-rest-vibration]:not(:disabled)'),'actual vibration switch');
            };
            const off=await openVibrationOptions();
            check(off.getAttribute('aria-pressed')==='false','workout vibration initially off');
            off.click();
            await waitBar(()=>localStorage.getItem(vibrationKey)==='1'&&bh.querySelector('[data-workout-rest-vibration]')?.getAttribute('aria-pressed')==='true','actual opt-in saved');
            rootBar.render(null);
            await waitBar(()=>!bh.querySelector('[data-rewrite-page]')&&wake.active===0,'cold preference remount releases wake lock');
            rootBar.render(createElement(RewriteTrainingScreen,{session:barUI}));
            const resumed=await waitBar(()=>bh.querySelector('[data-rewrite-page="Workout"]')||barButton('Resume workout'),'cold preference resume');
            if(resumed.tagName==='BUTTON')resumed.click();
            await waitBar(()=>bh.querySelector('[data-row-id][data-active="1"]'),'cold workout ready');
            const on=await openVibrationOptions();
            check(on.getAttribute('aria-pressed')==='true','vibration opt-in survives remount');
            on.click();
            await waitBar(()=>localStorage.getItem(vibrationKey)==='0'&&bh.querySelector('[data-workout-rest-vibration]')?.getAttribute('aria-pressed')==='false','actual opt-out saved');
            check(vibrationCalls===0,'no vibration without a due rest alert');
            check(same(barIssued,await store.read()),'actual plate calculations, wake lifecycle and vibration settings never change training storage');
            restVibrationEvidence={defaultOff:true,explicitOptIn:true,remount:true,optOut:true,deniedRefused:true,noSpuriousVibration:true,readOnly:true};
            physicalPlateEvidence={issued:true,inventory:true,typedDraft:true,calculator:true,stepper:true,readOnly:true};
            wakeLockEvidence={acquire:true,hiddenRelease:true,visibleReacquire:true,off:true,on:true,leave:true,resume:true,deviceOnly:true,readOnly:true};
        }finally{
            rootBar.unmount();bh.remove();
            if(wakeDescriptor)Object.defineProperty(navigator,'wakeLock',wakeDescriptor);else delete navigator.wakeLock;
            if(visibilityDescriptor)Object.defineProperty(document,'visibilityState',visibilityDescriptor);else delete document.visibilityState;
            if(oldPref===null)localStorage.removeItem('wpb:keep-awake');else localStorage.setItem('wpb:keep-awake',oldPref);
            if(oldVibration===null)localStorage.removeItem(vibrationKey);else localStorage.setItem(vibrationKey,oldVibration);
            if(vibrationDescriptor)Object.defineProperty(navigator,'vibrate',vibrationDescriptor);else delete navigator.vibrate;
        }
        check(wake.active===0,'unmount releases wake lock');
        check(localStorage.getItem('wpb:v1')===legacy&&localStorage.getItem('wpb:live')===live,'device preference does not change original storage');
        wakeLockEvidence.unmount=true;wakeLockEvidence.originalStorageUnchanged=true;
        owner.release();
        let refused=false;try{await store.read();}catch(e){refused=e.code==='WORKSPACE_OWNERSHIP_REQUIRED';}
        check(refused,'released ownership must refuse read');
        return {controllerJourney:true,M3E_INITIAL_TOP_SET_CALIBRATION:mountedTopSetEvidence,M3E_NATIVE_531_WAVE_APPEND:nativeWaveAppendEvidence,M3E_PEAK_EVENT:peakEventEvidence,M3E_INITIAL_PERCENTAGE_BASIS:initialPercentageEvidence,M3E_INITIAL_PERCENTAGE_REBIND:percentageRebindEvidence,M3E_PERCENTAGE_ADVANCEMENT:percentageAdvanceEvidence,M3E_PERCENTAGE_RECALIBRATION:percentageRecalibrationEvidence,M3E_PERCENTAGE_HARD_RECOVERY:percentageHardRecoveryEvidence,M3E_SHARED_PERCENTAGE_BASIS:sharedPercentageEvidence,M3E_SHARED_PERCENTAGE_RECOVERY:sharedRecoveryEvidence,M3E_PROTOCOL_RENEWAL:otherProtocolEvidence,M3E_PERCENTAGE_BUILDER:percentageBuilderEvidence,M3E_STAGED_PERCENTAGE_BUILDER:stagedPercentageBuilderEvidence,M3E_BUILDER_REVIEW_REFUSAL:builderRefusalEvidence,M3E_LINKED_PERCENTAGE_BUILDER:linkedBuilderEvidence,M3E_SETTINGS_DIRECTORY_SEARCH:settingsSearchEvidence,M3E_INLINE_PLATE_STRIP:inlinePlateEvidence,M3E_PHYSICAL_PLATE_WORKOUT:physicalPlateEvidence,M3E_WORKOUT_WAKE_LOCK:wakeLockEvidence,M3E_REST_VIBRATION_PREFERENCE:restVibrationEvidence,M3E_PROGRAM_LIBRARY_FILTERS:programLibraryEvidence,M3E_PROGRAM_NAME:programNameEvidence,M3E_BUILDER_STRICT_SCHEDULE:strictCreationEvidence,M3E_MANUAL_PROGRAM_REST:restEditEvidence,M3E_MANUAL_PROGRAM_PRESCRIPTION:manualPrescriptionEvidence,M3E_PROGRAM_PROGRESSION_METHOD:progressionMethodEvidence,M3E_WORKOUT_REVIEW_PERMISSIONS:workoutPermissionsEvidence,M3E_LIVE_EXERCISE_ADDITION:liveAdditionEvidence,M3E_CUSTOM_EXERCISE_EXECUTION:customAdditionEvidence,M3E_PLANNED_CUSTOM_AUTOMATIC_REPLACEMENT:personalEvidence,M3E_MANUAL_WARMUP_EDIT:manualWarmupEvidence,M3E_MANUAL_PROGRAM_ORDER:orderEvidence,M3E_PENDING_TARGET_EDIT:pendingEditEvidence,M3E_EXACT_STOCK_STEPPERS:stockStepperEvidence,M3E_DURABLE_WORKOUT_DURATION:durationEvidence,M3E_SCOPED_BLOCK_COMPARISON:scopeComparisonEvidence,automaticSwapEvidence:autoSwapEvidence,M3E_SCOPED_RECONSTRUCTION:scopedReconstructionEvidence,ORIGINAL_WORKOUT_TOOLS_ACCEPTANCE:originalWorkoutToolsEvidence,ORIGINAL_DURABLE_REST_ACCEPTANCE:durableRestEvidence,ORIGINAL_CALCULATOR_ACCEPTANCE:calculatorEvidence,ORIGINAL_LOGGED_VOLUME_ACCEPTANCE:{workingSets:loggedVolume.loggedVolume.workingSets,workouts:loggedVolume.loggedVolume.workouts,directTriceps:loggedVolume.loggedVolume.direct.find(r=>r.id==='direct.triceps').sets,workspaceUnchanged:true},clockedWorkoutJourney:true,clockedPreview:true,finalDeloadRemoval:true,restAlertRecovery:true,encryptedRestore:true,pinnedNotes:true,blockComparison:true,gymRegistry:true,injuryAdjustment:true,canonicalInjuryCatalog:true,sharedImportUndo:true,sharedCycleImportUndo:true,M3E_PROGRAM_SHARE_FILE:shareFileEvidence,M3E_LEGACY_MAPPED_IMPORT:mappedImportEvidence,bodyMeasurementJournal:true,M3E_PROFILE_OBSERVATION_CHART:profileObservationChartEvidence,M3E_HISTORY_RECEIPT_REPAIR:receiptRepairEvidence,mixedEquipment:true,equipmentUndo:true,revision:final.revision,finishedWorkouts:final.finishedWorkouts.length,
            receipts:final.coachingReceipts.length,coldActiveResume:true,atomicFinish:true,
            concurrentWrites:writes,legacyUnchanged:true};
    }finally{store?.close();owner.release();}
}


// Separate real-browser origin/DB for Auto Coach acceptance. Same controller
// and transaction owner as the main workout pilot. Actual issued rows and
// event replay, no synthetic receipts or mutation of completed week flags.
export async function runBrowserAutoCoachPilot(){
    const {openBrowserWorkspaceStore}=await import('./browser-workspace-store.mjs');
    const {createAppStorageOwnership}=await import('../modules/app-storage-ownership.js');
    const {EXERCISES}=await import('../modules/next-engine/exercise-db.js');
    const {createBrowserTrainingController}=await import('./browser-training-controller.mjs');
    const {continuousPreset}=await import('./continuous-policy.mjs');
    const {calendarToday}=await import('./training-calendar.mjs');
    const check=(v,m)=>{if(!v)throw Error(m);};
    const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
    const owner=createAppStorageOwnership(navigator.locks);await owner.acquire();
    let store,controller;
    const open=()=>openBrowserWorkspaceStore({indexedDB,ownership:owner});
    const legacy=localStorage.getItem('wpb:v1'),live=localStorage.getItem('wpb:live');
    try{
        store=await open();controller=createBrowserTrainingController(store);
        check(await store.initializeEmpty({accepted:true}),'initialize separate coach workspace');
        const preferences={split:'upper_lower',focus:['biceps','triceps'],includeWarmups:false};
        const exercises=['db_curl','overhead_cable_triceps'];
        const input={policyVersion:'explicit-phase-curves-v1',catalog:EXERCISES,equipment:['dumbbell','cable'],
            allowBodyweight:false,excludedExerciseIds:[],
            athleteDoseBounds:['biceps','triceps'].map(m=>({id:'direct.'+m,min:2000,preferred:4000,max:6000,weight:3})),
            phases:[{id:'h1',phase:'hypertrophy_accumulation',weeks:2,doseCurve:{entryPermille:1000,exitPermille:1000},
                days:[{id:'upper',maximumSeconds:1800,overheadSeconds:60,maxVisits:4,maxBarbellVisits:0}],
                visits:exercises.map(e=>({id:'upper:'+e,exerciseId:e,dayId:'upper',requiredSets:4,
                    minimumVisitSets:2,maximumSets:4,setupSeconds:45,activeSeconds:35,restSeconds:90,role:'hypertrophy_isolation',
                    ...(e==='db_curl'?{restSeconds:120,reviewedRestSeconds:120}:{})})),
                minimumWorkingSets:8,maximumWorkingSets:8,minimumPreviousSetRatioPermille:800,
                maximumPreviousSetRatioPermille:null,minimumPreviousDoseRatios:['biceps','triceps'].map(m=>({id:'direct.'+m,permille:700}))}]};
        const q={operation:'create_continuous',expectedWorkspaceRevision:0,targetPolicyVersion:'rewrite-v1',
            newPlanId:'browser-coach',preferences,configuration:continuousPreset('auto_coach').configuration,
            construction:{kind:'explicit',preferences,input},calendar:{},recordConstructionRecipe:true};
        const made=await controller.reviewPlan(q);check(made.status==='operation_review',JSON.stringify(made));
        const approved=r=>({accepted:true,fingerprint:r.approvalFingerprint});
        check((await controller.acceptPlan(made,approved(made),'coach-create')).status==='transaction_committed','create auto coach');
        let w=await store.read();
        // Real Program screen settings journey before coaching begins.
        // Both reviews and undo must preserve all existing prescriptions.
        const {createTrainingScreenSession}=await import('./browser-training-screen.mjs');
        const {RewriteTrainingScreen}=await import('./browser-training-view.mjs');
        const {createElement}=await import('react');
        const {createRoot}=await import('react-dom/client');
        let ids=0;
        const ui=createTrainingScreenSession(controller,{today:()=>'2026-12-01',
            clock:()=>({timebaseId:'coach-ui',wallMs:Date.parse('2026-12-01T12:00Z'),elapsedMs:0}),
            newId:()=> 'coach-ui-'+(++ids)});
        await ui.select('browser-coach');
        const host=document.createElement('div');document.body.append(host);
        const root=createRoot(host);
        const waitFor=async(predicate,message)=>{
            const until=globalThis.performance.now()+5000;
            while(globalThis.performance.now()<until){
                const result=predicate();if(result)return result;
                await new Promise(resolve=>setTimeout(resolve,20));
            }
            throw Error(message+' '+host.textContent);
        };
        const button=text=>[...host.querySelectorAll('button')].find(b=>b.textContent===text&&!b.disabled);
        const baseline=structuredClone(w.plans[0]);
        let futureEligibilityEvidence,individualScheduleEvidence;
        try{
            root.render(createElement(RewriteTrainingScreen,{session:ui}));
            await (await import('/rewrite-engine/browser-ui-navigation-pilot.mjs')).navigateTrainingPage(document,'Program');
            (await waitFor(()=>button('Open coaching workspace'),'open distinct coaching workspace')).click();
            await waitFor(()=>host.querySelector('[data-coach-workspace="auto_coach"]'),'coach workspace');
            check(host.querySelector('main').dataset.rewritePage==='Coach'&&!button('Optimize'),'coach has separate navigation and no program editor');
            check(same(w,await store.read()),'coach navigation is read only');
            const intent=await waitFor(()=>host.querySelector('[data-coach-preference-summary]'),'saved coach intent');
            check(intent.textContent.includes('Split')&&intent.textContent.includes('Volume approach')&&intent.textContent.includes('Barbell exercises per day')&&intent.textContent.includes('Allow supersets'),'coach displays saved preferences separately from permissions');
            const intentForm=await waitFor(()=>host.querySelector('[data-future-intent-editor] form'),'future eligibility form');
            const bodyweight=intentForm.elements.futureBodyweight;
            check(host.querySelector('[data-future-recorded-values]')?.textContent.includes('Allow bodyweight exercises'),'future editor shows recorded preference context');
            bodyweight.value='true';bodyweight.dispatchEvent(new Event('change',{bubbles:true}));
            await waitFor(()=>host.querySelector('[data-future-local-proposal]'),'unreviewed local preference comparison');
            (await waitFor(()=>button('Reset unsaved future changes'),'reset local future edit')).click();
            await waitFor(()=>bodyweight.value===''&&!host.querySelector('[data-future-local-proposal]'),'local future reset');
            check(same(w,await store.read()),'local reset cannot write training');
            bodyweight.value='true';bodyweight.dispatchEvent(new Event('change',{bubbles:true}));
            intentForm.elements.futureEditExclusions.click();
            const search=await waitFor(()=>intentForm.querySelector('input[type="search"]'),'future exclusion search');
            Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(search,'Back Squat');
            search.dispatchEvent(new Event('input',{bubbles:true}));
            (await waitFor(()=>button('Exclude Back Squat'),'exact future exclusion')).click();
            const visitCap=intentForm.elements.maxVisits;
            Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(visitCap,'3');
            visitCap.dispatchEvent(new Event('input',{bubbles:true}));
            await waitFor(()=>host.querySelector('[data-future-local-proposal]')?.textContent.includes('4 → 3'),'exercise limit local comparison');
            await waitFor(()=>host.querySelector('[data-future-local-proposal]')?.textContent.includes('Back Squat'),'exact exercise name in unreviewed draft');
            (await waitFor(()=>button('Review future preferences'),'future eligibility review')).click();
            await waitFor(()=>host.querySelector('[data-future-intent-draft-review]')&&host.querySelector('main')?.getAttribute('aria-busy')==='false','future eligibility review rendered');
            check(same(w,await store.read()),'future eligibility preview read only');
            check(host.querySelector('[data-future-intent-draft-review]').textContent.includes('Back Squat'),'review shows real exclusion name');
            (await waitFor(()=>button('Apply reviewed settings'),'save future eligibility draft')).click();
            await waitFor(()=>host.querySelector('[data-saved-future-intent]')&&host.querySelector('main')?.getAttribute('aria-busy')==='false','future eligibility draft saved');
            check(host.querySelector('[data-coach-future-draft-status="waiting"]')&&!host.querySelector('[data-coach-boundary-draft]')&&!button('Review future training limits'),'saved draft visible during current training but cannot advance early');
            const intentSaved=await store.read(),intentPlan=intentSaved.plans[0];
            check(same(intentPlan.futureBlockIntent.proposed,{maxVisits:3,allowBodyweight:true,excludedExerciseIds:['back_squat']})&&
                same(intentPlan.weeks,w.plans[0].weeks)&&same(intentPlan.preferences,w.plans[0].preferences)&&same(intentSaved.coachingReceipts,w.coachingReceipts),'draft keeps exact current programming');
            const savedForm=await waitFor(()=>host.querySelector('[data-future-intent-editor] form'),'saved future intent editor');
            savedForm.elements.futureBodyweight.value='false';savedForm.elements.futureBodyweight.dispatchEvent(new Event('change',{bubbles:true}));
            (await waitFor(()=>button('Reset unsaved future changes'),'reset back to saved draft')).click();
            await waitFor(()=>savedForm.elements.futureBodyweight.value==='true','restore saved future draft input');
            check(same(intentSaved,await store.read()),'reset to saved draft cannot write training');
            (await waitFor(()=>button('Review discarding draft'),'discard future eligibility')).click();
            await waitFor(()=>host.querySelector('[data-future-intent-draft-review]')&&host.querySelector('main')?.getAttribute('aria-busy')==='false','discard future review');
            (await waitFor(()=>button('Apply reviewed settings'),'apply discard')).click();
            await waitFor(()=>!host.querySelector('[data-saved-future-intent]')&&host.querySelector('main')?.getAttribute('aria-busy')==='false','future draft discarded');
            check(!host.querySelector('[data-coach-future-draft-status]'),'discard clears waiting overview');
            const intentRestored=await store.read();
            check(same(intentRestored.plans[0].weeks,w.plans[0].weeks)&&same(intentRestored.plans[0].preferences,w.plans[0].preferences)&&same(intentRestored.coachingReceipts,w.coachingReceipts),'discard protects current training');
            w=intentRestored;
            futureEligibilityEvidence={review:true,saved:true,discard:true,exactExclusion:'back_squat',bodyweight:true,sourceUnchanged:true,recordedContext:true,localComparison:true,resetUnsaved:true,resetToSaved:true,exerciseCap:3};
            const beforeEvidence=structuredClone(await store.read());
            (await waitFor(()=>button('Review training evidence'),'review coach evidence')).click();
            await waitFor(()=>host.querySelector('[data-coach-evidence="reviewed"]')&&host.querySelector('main')?.getAttribute('aria-busy')==='false','coach evidence read settled with current comparison');
            check(same(beforeEvidence,await store.read()),'evidence read cannot modify training');
            check(host.querySelector('[data-coach-workspace]')?.dataset.coachEvidence==='reviewed','coach reviews the exact current block');
            await waitFor(()=>host.querySelector('[data-coach-summary]'),'coach boundary status');
            check(host.querySelector('[data-coach-summary]').textContent.includes('Next assessment at a completed training boundary.'),'unassessed plan does not claim assessment');
            const coachProgress=host.querySelector('[data-coach-block-progress]');
            check(coachProgress&&coachProgress.value===baseline.weeks.filter(w=>w.blockId===baseline.weeks[0].blockId&&w.status==='completed').length&&
                coachProgress.max===baseline.weeks.filter(w=>w.blockId===baseline.weeks[0].blockId).length,'coach block progress matches saved week statuses');
            const permissionGrid=await waitFor(()=>{
                const grid=host.querySelector('.wpb-rewrite-permission-grid'),boxes=grid?[...grid.querySelectorAll('input[type="checkbox"]')]:[];
                return boxes.length&&boxes.every(b=>!b.disabled)?grid:null;
            },'interactive coach permission controls');
            const toggles=[...permissionGrid.querySelectorAll('input[type="checkbox"]')];
            const checked=toggles.map(x=>x.checked);
            toggles[0].click();
            await waitFor(()=>host.querySelector('[data-coach-permission-draft]'),'unsaved permission difference');
            (await waitFor(()=>button('Reset permission changes'),'reset permission draft')).click();
            await waitFor(()=>!host.querySelector('[data-coach-permission-draft]')&&toggles.every((el,i)=>el.checked===checked[i]),'reset restores exact permission choices');
            check(same(beforeEvidence,await store.read()),'reset permission draft is read only');
            toggles[0].click();
            await waitFor(()=>toggles[0].checked!==checked[0],'custom permission choice');
            const custom=toggles.map(x=>x.checked);
            (await waitFor(()=>button('Auto Coach'),'same coach preset choice')).click();
            check(same([...host.querySelectorAll('.wpb-rewrite-permission-grid input')].map(x=>x.checked),custom),'same preset retains unsaved custom permission choice');
            (await waitFor(()=>button('Guided'),'coach preset choice')).click();
            (await waitFor(()=>button('Review coaching permissions'),'coach settings review')).click();
            await waitFor(()=>host.querySelector('[data-settings-review]'),'coach permissions preview');
            check(same(w,await store.read()),'coaching preview is read only');
            (await waitFor(()=>button('Apply reviewed settings'),'apply coach permissions')).click();
            // Discarding the new intent draft also exposed Undo. Wait for
            // this specific proposal to settle, never the prior Undo control.
            await waitFor(()=>button('Undo last settings change')&&!host.querySelector('[data-settings-review]')&&host.querySelector('main')?.getAttribute('aria-busy')==='false','new coaching settings commit settled (not previous draft-discard undo)');
            let saved=await store.read();
            check(saved.plans[0].continuous.preset==='guided'&&same(saved.plans[0].weeks,baseline.weeks),'coaching settings retain all programmed weeks '+JSON.stringify({revision:saved.revision,priorRevision:w.revision,preset:saved.plans[0].continuous.preset,weeksEqual:same(saved.plans[0].weeks,baseline.weeks)}));
            (await waitFor(()=>button('Undo last settings change'),'coach settings undo')).click();
            await waitFor(()=>button('Auto Coach')&&!button('Undo last settings change'),'coach undo completed');
            saved=await store.read();
            check(same(saved.plans[0].continuous,baseline.continuous)&&same(saved.plans[0].weeks,baseline.weeks),'exact coaching configuration restored');
            (await waitFor(()=>button('Program management'),'return to program schedule')).click();
            (await waitFor(()=>button('Strict'),'strict schedule choice')).click();
            const offset=await waitFor(()=>[...host.querySelectorAll('select')].find(s=>[...s.options].some(o=>o.textContent==='Start date')),'strict day offset');
            offset.value='0';offset.dispatchEvent(new Event('change',{bubbles:true}));
            (await waitFor(()=>button('Review schedule mode'),'strict schedule review')).click();
            await waitFor(()=>host.querySelector('[data-settings-review]'),'strict schedule preview');
            check(same(saved,await store.read()),'calendar preview read only');
            (await waitFor(()=>button('Apply reviewed settings'),'apply strict calendar')).click();
            await waitFor(()=>button('Undo last settings change'),'strict calendar committed');
            saved=await store.read();
            check(saved.plans[0].calendar.mode==='strict'&&saved.plans[0].calendar.entries[0].date==='2026-12-01'&&
                same(saved.plans[0].weeks,baseline.weeks),'strict dates preserve all prescriptions');
            (await waitFor(()=>button('Undo last settings change'),'calendar undo')).click();
            await waitFor(()=>button('Strict')&&!button('Undo last settings change'),'calendar undo completed');
            w=await store.read();
            check(same(w.plans[0].calendar,baseline.calendar)&&same(w.plans[0].weeks,baseline.weeks),'flexible schedule restored exactly');
            (await waitFor(()=>button('Strict'),'strict choice for availability review')).click();
            const availabilityOffset=await waitFor(()=>[...host.querySelectorAll('select')].find(s=>[...s.options].some(o=>o.textContent==='Start date')),'availability offset');
            availabilityOffset.value='0';availabilityOffset.dispatchEvent(new Event('change',{bubbles:true}));
            (await waitFor(()=>button('Review schedule mode'),'availability strict review')).click();
            (await waitFor(()=>button('Apply reviewed settings'),'apply availability strict mode')).click();
            await waitFor(()=>button('Undo last settings change'),'availability strict mode committed');
            let strict=await store.read();
            const single=await waitFor(()=>host.querySelector('[data-individual-schedule-editor]'),'individual schedule editor');
            single.open=true;
            const pickDate=async(selector,date)=>{const f=await waitFor(()=>host.querySelector(selector),'date field '+selector);
                Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(f,date);f.dispatchEvent(new Event('input',{bubbles:true}));};
            await pickDate('[data-individual-date]','2026-12-02');
            (await waitFor(()=>button('Review single workout move'),'review single workout date')).click();
            await waitFor(()=>host.querySelector('[data-settings-review]'),'single workout review');
            const moveReview=host.querySelector('[data-exact-calendar-review]');
            check(!!moveReview&&same([...moveReview.querySelectorAll('[data-calendar-change-id]')].map(e=>e.dataset.calendarChangeId),[strict.plans[0].calendar.entries[0].id])&&moveReview.textContent.includes('2026-12-01 → 2026-12-02'),'exact moved session and dates disclosed before consent');
            check(same(strict,await store.read()),'single workout review read only');
            (await waitFor(()=>button('Apply reviewed settings'),'apply single workout move')).click();
            await waitFor(()=>!host.querySelector('[data-settings-review]')&&host.querySelector('main').getAttribute('aria-busy')==='false','single workout move committed');
            const moved=await store.read();
            check(moved.plans[0].calendar.entries[0].date==='2026-12-02'&&same(moved.plans[0].calendar.entries.slice(1),strict.plans[0].calendar.entries.slice(1))&&same(moved.plans[0].weeks,strict.plans[0].weeks),'single move changes exact date only');
            (await waitFor(()=>button('Undo last settings change'),'undo single workout move')).click();
            await waitFor(()=>!button('Undo last settings change')&&host.querySelector('main').getAttribute('aria-busy')==='false','single move undo');
            check(same((await store.read()).plans[0].calendar,strict.plans[0].calendar),'single move undo exact calendar');
            const beforeSkip=await store.read();
            const skipReason=await waitFor(()=>host.querySelector('[data-individual-skip-reason]'),'skip reason field');
            Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(skipReason,'Unavailable today');
            skipReason.dispatchEvent(new Event('input',{bubbles:true}));
            (await waitFor(()=>button('Review workout skip'),'review explicit skip')).click();
            await waitFor(()=>host.querySelector('[data-settings-review]'),'skip review');
            check(host.querySelector('[data-calendar-reviewed-skip-reason]')?.textContent.includes('Unavailable today'),'exact skip reason disclosed before consent');
            check(same(beforeSkip,await store.read()),'skip review read only');
            (await waitFor(()=>button('Apply reviewed settings'),'apply reviewed skip')).click();
            await waitFor(()=>!host.querySelector('[data-settings-review]')&&host.querySelector('main').getAttribute('aria-busy')==='false','skip committed');
            const skipped=await store.read(),skippedEntry=skipped.plans[0].calendar.entries[0];
            check(skippedEntry.status==='skipped'&&skippedEntry.skipReason==='Unavailable today'&&same(skipped.finishedWorkouts,beforeSkip.finishedWorkouts)&&same(skipped.coachingReceipts,beforeSkip.coachingReceipts),'skip is not a performed workout');
            const skippedHistory=await waitFor(()=>host.querySelector('[data-schedule-correction-history]'),'saved skip history');
            skippedHistory.open=true;
            check(skippedHistory.querySelector('[data-schedule-correction-session]')?.dataset.scheduleCorrectionSession===skippedEntry.id&&skippedHistory.querySelector('[data-current-skip-reason]')?.dataset.currentSkipReason===skippedEntry.skipReason,'exact saved skipped workout disclosure');
            (await waitFor(()=>button('Review skipped workout restoration'),'review eligible skipped workout')).click();
            await waitFor(()=>host.querySelector('[data-settings-review]'),'restore skip review');
            check(host.querySelector('[data-calendar-reviewed-restore-reason]')?.textContent.includes(skippedEntry.skipReason),'exact retained skip reason disclosed before restoration consent');
            check(same(skipped,await store.read()),'restore review read only');
            (await waitFor(()=>button('Apply reviewed settings'),'restore skipped workout')).click();
            await waitFor(()=>!host.querySelector('[data-settings-review]')&&host.querySelector('main').getAttribute('aria-busy')==='false','restore skip committed');
            const restored=await store.read(),restoredEntry=restored.plans[0].calendar.entries[0];
            check(restoredEntry.status==='planned'&&restoredEntry.id===skippedEntry.id&&restoredEntry.recoveredSkips.at(-1).skipReason==='Unavailable today'&&same(restored.plans[0].weeks,beforeSkip.plans[0].weeks)&&same(restored.finishedWorkouts,beforeSkip.finishedWorkouts)&&same(restored.coachingReceipts,beforeSkip.coachingReceipts),'restored exact prescription with retained skip lineage');
            (await waitFor(()=>button('Undo last settings change'),'undo restoration')).click();
            await waitFor(()=>!button('Undo last settings change')&&host.querySelector('main').getAttribute('aria-busy')==='false','restore undo settled');
            check(same((await store.read()).plans[0].calendar,skipped.plans[0].calendar),'restore undo exact skipped state');
            // Complete the original availability journey on its original
            // strict fixture: the undo of restoration retains the skip.
            // Restore again via the same reviewed command, then retain its
            // skip history in the downstream baseline calendar comparison.
            (await waitFor(()=>button('Review skipped workout restoration'),'restore skipped workout again')).click();
            (await waitFor(()=>button('Apply reviewed settings'),'apply second restoration')).click();
            await waitFor(()=>!host.querySelector('[data-settings-review]')&&host.querySelector('main').getAttribute('aria-busy')==='false','second restoration settled');
            strict=await store.read();
            const correctionPanel=await waitFor(()=>host.querySelector('[data-schedule-correction-history]'),'restored schedule history');
            correctionPanel.open=true;
            const historyRow=await waitFor(()=>correctionPanel.querySelector('[data-recovered-skip-reason]'),'retained skip record');
            const recovered=strict.plans[0].calendar.entries[0].recoveredSkips.at(-1);
            check(historyRow.dataset.recoveredSkipReason===recovered.skipReason&&historyRow.dataset.skipResolvedOn===recovered.resolvedOn&&historyRow.dataset.skipReopenedOn===recovered.reopenedOn,'exact recovered reason and dates');
            const filter=correctionPanel.querySelector('[data-schedule-correction-filter]');
            filter.value='skipped';filter.dispatchEvent(new Event('change',{bubbles:true}));
            await waitFor(()=>correctionPanel.querySelector('[data-schedule-correction-count]')?.dataset.scheduleCorrectionCount==='0','restored workout excluded from currently skipped filter');
            filter.value='restored';filter.dispatchEvent(new Event('change',{bubbles:true}));
            await waitFor(()=>correctionPanel.querySelector('[data-schedule-correction-count]')?.dataset.scheduleCorrectionCount==='1','restored workout shown by restored filter');
            check(same(strict,await store.read()),'schedule correction history and filtering read only');
            individualScheduleEvidence={actual:true,singleMove:true,otherDatesUnchanged:true,moveUndo:true,skip:true,restore:true,restoreUndo:true,skipLineage:true,historyUnchanged:true,readOnlyReviews:true,exactReviewDisclosure:true,correctionHistory:{actual:true,exactReasonAndDates:true,filters:true,readOnly:true}};
            const panel=await waitFor(()=>[...host.querySelectorAll('details')].find(d=>d.querySelector('summary')?.textContent==='Train on available dates'),'availability panel');
            panel.open=true;
            const chosen=await waitFor(()=>[...panel.querySelectorAll('label')].find(l=>l.textContent==='2026-12-02')?.querySelector('input'),'specific available date');
            chosen.click();
            (await waitFor(()=>button('Review available dates'),'review confirmed training dates')).click();
            const availabilityReview=await waitFor(()=>host.querySelector('[data-availability-review]'),'availability before/after preview');
            check(availabilityReview.textContent.includes('1 sessions fit confirmed dates'),'confirmed availability count');
            check(same(strict,await store.read()),'availability preview is read only');
            (await waitFor(()=>button('Apply reviewed settings'),'apply available dates')).click();
            await waitFor(()=>!host.querySelector('[data-settings-review]')&&button('Undo last settings change'),'availability commit');
            const rescheduled=await store.read();
            check(rescheduled.plans[0].calendar.entries[0].date==='2026-12-02'&&
                same(rescheduled.plans[0].weeks,strict.plans[0].weeks)&&same(rescheduled.coachingReceipts,strict.coachingReceipts),
                'availability changes dates only');
            (await waitFor(()=>button('Undo last settings change'),'undo availability')).click();
            await waitFor(()=>!button('Undo last settings change'),'availability undo');
            check(same((await store.read()).plans[0].calendar,strict.plans[0].calendar),'availability undo restores strict schedule');
            (await waitFor(()=>button('Flexible'),'restore flexible mode')).click();
            (await waitFor(()=>button('Review schedule mode'),'review flexible mode')).click();
            (await waitFor(()=>button('Apply reviewed settings'),'apply flexible mode')).click();
            await waitFor(()=>button('Undo last settings change')&&!host.querySelector('[data-settings-review]'),'flexible mode committed');
            w=await store.read();
            const flexibleBaseline=structuredClone(baseline.calendar);
            flexibleBaseline.entries[0].recoveredSkips=structuredClone(strict.plans[0].calendar.entries[0].recoveredSkips);
            check(same(w.plans[0].calendar,flexibleBaseline)&&same(w.plans[0].weeks,baseline.weeks),'availability journey preserves flexible programming and exact recovered skip lineage');
        }finally{root.unmount();host.remove();}
        const reopen=async()=>{const prior=structuredClone(w);store.close();store=await open();
            controller=createBrowserTrainingController(store);w=await store.read();check(same(w,prior),'coach cold reopen');};
        const dates=['2026-12-01','2026-12-08','2026-12-15','2026-12-22'];
        async function perform(i,miss){
            const p=w.plans[0],today=dates[i],next=calendarToday(p,today).next;
            check(next,'coach next session');
            const session=p.weeks.find(x=>x.id===next.weekId).sessions.find(s=>s.dayId===next.dayId);
            const start={expectedWorkspaceRevision:w.revision,expectedPlanRevision:p.revision,planId:p.id,
                sessionId:next.id,workoutId:'coach-workout-'+i,today,issuedAt:Date.parse(today+'T15:00Z'),
                equipment:session.exercises.map(e=>({slotId:e.slotId,gymId:'g',equipmentInstanceId:e.exerciseId,attachmentId:'none',
                    inventory:{kind:'grid',unit:'lb',minimum:10,maximum:100,increment:2.5},calibrationLoad:50,
                    ...(i===3?{restoration:{approved:true,
                        recoveryReceiptId:w.coachingReceipts.find(r=>r.weekId===p.weeks[2].id&&r.identity.slotId===e.slotId)?.receiptId,
                        productiveReceiptId:w.coachingReceipts.find(r=>r.weekId===p.weeks[1].id&&r.identity.slotId===e.slotId)?.receiptId}}:{})}))};
            const review=await controller.reviewStart(start);check(review.status==='workout_start_review',JSON.stringify(review));
            const issued=await controller.start(start);check(issued.status==='training_ready',JSON.stringify(issued));
            check(same(issued.workspace.activeWorkout.rows,review.rows),'coach preview matches issuance');w=await store.read();
            if(i===0){
                const locked=createTrainingScreenSession(controller,{today:()=>today,
                    clock:()=>({timebaseId:'locked-coach',wallMs:Date.parse(today+'T15:00Z'),elapsedMs:0}),
                    newId:()=> 'locked-coach-'+(++ids)});
                const active=await locked.read();
                check(active.selectionLocked,'active coach selection locked');
                for(const operation of ['optimize','refresh'])
                    check((await locked.reviewReconstruction({workspaceRevision:w.revision,operation})).reason==='ACTIVE_WORKOUT_LOCK',
                        operation+' cannot alter issued training');
                check(same(w,await store.read()),'locked reconstruction attempts are read only');
            }
            const trace=w.activeWorkout.rows.map(r=>r.target.load);
            const command=async(type,extra={})=>{
                const a=w.activeWorkout,request={expectedWorkspaceRevision:w.revision,today,
                    event:{id:a.workoutId+':'+(a.revision+1),type,workoutId:a.workoutId,expectedRevision:a.revision,at:a.lastEventAt+1000,...extra}};
                const r=await controller.event(request);check(r.status==='training_ready',JSON.stringify(r));w=await store.read();
                return request;
            };
            const rows=[...w.activeWorkout.rows];
            check(rows.filter(r=>r.identity.slotId==='upper:db_curl').every(r=>r.target.restSeconds===120),'reviewed rest retained');
            for(const [index,row] of rows.entries()){
                await command('complete',{rowId:row.id,actual:{load:row.target.load,reps:miss?6:row.target.reps,rir:miss?0:row.target.rir,unit:'lb'}});
                if(index===0){check(w.activeWorkout.timer.deadline-w.activeWorkout.timer.startedAt===row.target.restSeconds*1000,'coach timer');
                    await reopen();}
            }
            const finish=await command('finish');
            check((await controller.event(finish)).reason==='ALREADY_APPLIED','no duplicate coach history');
            check(w.plans[0].weeks.find(v=>v.id===next.weekId).status==='completed','coach completion');
            await reopen();return trace;
        }
        const request=(i,kind)=>({planId:'browser-coach',expectedWorkspaceRevision:w.revision,
            expectedPlanRevision:w.plans[0].revision,targetPolicyVersion:'rewrite-v1',asOf:Date.parse(dates[i]+'T12:00Z'),
            [kind]:{blockId:kind==='recoveryConstraints'?'auto-recovery':'auto-restoration',
                catalog:input.catalog,equipment:input.equipment,allowBodyweight:false,excludedExerciseIds:[],
                days:input.phases[0].days,athleteDoseBounds:input.athleteDoseBounds,...(kind==='restorationConstraints'?{weeks:1}:{})}});
        check((await controller.reviewRenewal(request(2,'recoveryConstraints'))).reason==='TRAINING_BOUNDARY_NOT_COMPLETED','premature renewal blocked');
        await perform(0,true);
        {
            const before=structuredClone(w),partial=createTrainingScreenSession(controller,{today:()=>dates[1],
                clock:()=>({timebaseId:'partial-coach',wallMs:Date.parse(dates[1]+'T12:00Z'),elapsedMs:0}),
                newId:()=> 'partial-coach-'+(++ids)});
            await partial.select('browser-coach');
            for(const operation of ['optimize','refresh']){
                const result=await partial.reviewReconstruction({workspaceRevision:w.revision,operation});
                check(['operation_unchanged','operation_review'].includes(result.status),operation+' of partially completed coach '+JSON.stringify(result));
                if(result.status==='operation_review'){
                    check(same(result.proposal.plan.weeks[0],before.plans[0].weeks[0])&&
                        result.proposal.plan.weeks[1].audit.workingSets>=before.plans[0].weeks[1].audit.workingSets&&
                        same(result.proposal.plan.weeks[1].sessions,before.plans[0].weeks[1].sessions),
                        operation+' preserves completed week and exact remaining same-intent prescriptions');
                }
                check(same(before,await store.read()),operation+' partial review remains read only');
            }
        }
        const second=await perform(1,true);
        // Use the mounted replacement screen to accept the evidence-driven
        // recovery and restoration; retain direct reviews only as an
        // independent comparison of the proposed dose.
        async function acceptRenderedRenewal(index,expectedSets){
            const before=structuredClone(w);
            const session=createTrainingScreenSession(controller,{today:()=>dates[index],
                clock:()=>({timebaseId:'coach-renewal',wallMs:Date.parse(dates[index]+'T12:00Z'),elapsedMs:0}),
                newId:()=> 'coach-renewal-'+(++ids)});
            await session.select('browser-coach');
            const host=document.createElement('div');document.body.append(host);
            const root=createRoot(host);
            const button=text=>[...host.querySelectorAll('button')].find(b=>b.textContent===text&&!b.disabled);
            const wait=async(predicate,message)=>{
                const until=globalThis.performance.now()+10000;
                while(globalThis.performance.now()<until){
                    const result=predicate();if(result)return result;
                    await new Promise(resolve=>setTimeout(resolve,20));
                }
                throw Error(message+' '+host.textContent);
            };
            try{
                root.render(createElement(RewriteTrainingScreen,{session}));
                await (await import('/rewrite-engine/browser-ui-navigation-pilot.mjs')).navigateTrainingPage(document,'Program');
                (await wait(()=>button('Open coaching workspace'),'open completed coaching workspace')).click();
                await wait(()=>host.querySelector('[data-coach-workspace]'),'completed coaching workspace');
                (await wait(()=>button('Review next training block'),'completed-boundary renewal')).click();
                await wait(()=>button('Apply reviewed plan'),'evidence-driven renewal preview');
                const prescriptionReview=host.querySelector('[data-reviewed-prescriptions]');
                check(prescriptionReview&&prescriptionReview.textContent.includes('RIR')&&prescriptionReview.textContent.includes('s rest'),
                    'renewal review displays actual proposed prescription');
                check(host.textContent.includes('→ '+expectedSets+' working sets')&&same(before,await store.read()),
                    'rendered renewal displays exact proposed dose and remains read only');
                (await wait(()=>button('Apply reviewed plan'),'renewal approval')).click();
                await wait(()=>button('Undo last settings change'),'renewal commit');
                const after=await store.read();
                check(after.plans[0].weeks.at(-1).audit.workingSets===expectedSets&&
                    same(after.coachingReceipts,before.coachingReceipts)&&
                    same(after.plans[0].weeks.slice(0,-1),before.plans[0].weeks),
                    'rendered renewal preserves completed weeks and receipts');
                return after;
            }finally{root.unmount();host.remove();}
        }
        const before=structuredClone(w),recovery=await controller.reviewRenewal(request(2,'recoveryConstraints'));
        check(recovery.status==='renewal_review_ready'&&recovery.action==='review_recovery_week'&&recovery.mayAutoApply===false,JSON.stringify(recovery));
        check(same(w,await store.read()),'recovery review read only');
        check(recovery.review.proposal.plan.weeks.at(-1).audit.workingSets===4,'recovery reduces eight sets to four');
        w=await acceptRenderedRenewal(2,4);check(same(w.coachingReceipts,before.coachingReceipts)&&same(w.plans[0].weeks.slice(0,2),before.plans[0].weeks),'recovery preserves actual history and issued weeks');
        await reopen();
        check((await controller.acceptPlan(recovery.review,approved(recovery.review),'coach-recovery')).reason==='STALE_REVIEW','old competing review cannot duplicate recovery block');
        const easy=await perform(2,false);check(easy.length===4&&easy.every(v=>v<=second[0]*.8),'recovery load and dose');
        const priorRestore=structuredClone(w),restoration=await controller.reviewRenewal(request(3,'restorationConstraints'));
        check(restoration.status==='renewal_review_ready'&&restoration.action==='review_productive_restoration',JSON.stringify(restoration));
        check(restoration.review.proposal.plan.weeks.at(-1).audit.workingSets===8,'restore productive dose, not recovery baseline');
        w=await acceptRenderedRenewal(3,8);check(same(w.coachingReceipts,priorRestore.coachingReceipts),'restoration preserves receipts');
        await reopen();await perform(3,false);
        check(w.finishedWorkouts.length===4&&w.coachingReceipts.length===8,'exactly four actual sessions and eight receipts');
        check(same(w.plans[0].weeks.map(v=>v.audit.workingSets),[8,8,4,8]),'complete dose sequence');
        check(localStorage.getItem('wpb:v1')===legacy&&localStorage.getItem('wpb:live')===live,'legacy untouched');
        // A separately reviewed fixed pair exercises the real runtime,
        // persisted clock, screen focus and completion controls. This is
        // not automatic application of the advisory-only pair suggestions.
        const coachFinished=structuredClone(w);
        // Exercise a logically archived completed prefix using an isolated
        // read-only copy of the real completed coaching journey. This is
        // not a write or a simulated new workout/receipt.
        const archivedFixture=structuredClone(coachFinished),archivedPlan=archivedFixture.plans[0];
        const firstBlock=archivedPlan.weeks[0].blockId;
        const prefix=archivedPlan.weeks.filter(x=>x.blockId===firstBlock);
        check(prefix.length>0&&prefix.length<archivedPlan.weeks.length&&prefix.every(x=>x.status==='completed'),'completed archive fixture');
        archivedPlan.archivedBlocks=[...(archivedPlan.archivedBlocks??[]),{blockId:firstBlock,weeks:prefix}];
        archivedPlan.weeks=archivedPlan.weeks.slice(prefix.length);
        archivedFixture.selectedTrainingPlanId=archivedPlan.id;
        let archiveWrites=0,archivedCycleEvidence;
        const archiveController=createBrowserTrainingController({read:async()=>structuredClone(archivedFixture),
            compareAndSwap:async()=>{archiveWrites++;throw Error('Read-only archive fixture');}});
        const archiveSession=createTrainingScreenSession(archiveController,{today:()=>dates[3],
            clock:()=>({timebaseId:'archive-inspection',wallMs:Date.parse(dates[3]+'T12:00Z'),elapsedMs:0}),newId:()=> 'archive-review-'+(++ids)});
        const archiveHost=document.createElement('div');document.body.append(archiveHost);
        const archiveRoot=createRoot(archiveHost);
        const archiveWait=async(predicate,message)=>{
            const until=globalThis.performance.now()+10000;
            while(globalThis.performance.now()<until){const result=predicate();if(result)return result;await new Promise(resolve=>setTimeout(resolve,20));}
            throw Error(message+' '+archiveHost.textContent);
        };
        try{
            archiveRoot.render(createElement(RewriteTrainingScreen,{session:archiveSession}));
            await (await import('/rewrite-engine/browser-ui-navigation-pilot.mjs')).navigateTrainingPage(document,'Program');
            const history=await archiveWait(()=>archiveHost.querySelector('[data-archived-cycle-history]'),'archived cycle history');
            const block=history.querySelector('[data-archived-cycle-block]');
            check(block?.dataset.archivedCycleBlock===firstBlock,'exact archived block identity');
            history.querySelector('summary').click();block.querySelector('summary').click();
            const selector=block.querySelector('[data-archived-cycle-week]');
            check(selector.options.length===prefix.length,'all archived weeks selectable');
            Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(selector,prefix.at(-1).id);
            selector.dispatchEvent(new Event('change',{bubbles:true}));
            await archiveWait(()=>block.querySelector('[data-archived-week-inspector]')?.dataset.archivedWeekInspector===prefix.at(-1).id,'exact archived week selection');
            const scope=archiveHost.querySelector('[data-block-comparison-scope]');
            scope.querySelector('summary').click();
            const choices=[...scope.querySelectorAll('[data-compare-block-id]')];
            for(const choice of choices){if(choice.checked!==(choice.dataset.compareBlockId===firstBlock)){choice.click();await new Promise(resolve=>requestAnimationFrame(resolve));}}
            await archiveWait(()=>choices.filter(x=>x.checked).length===1&&choices.find(x=>x.checked)?.dataset.compareBlockId===firstBlock,'archived-only comparison scope');
            (await archiveWait(()=>[...scope.querySelectorAll('button')].find(x=>x.textContent==='Compare training blocks'&&!x.disabled),'archive compare')).click();
            const result=await archiveWait(()=>archiveHost.querySelector('[data-block-comparison]'),'archived comparison result');
            check(result.textContent.includes('Planned: 8 working sets/week')&&result.textContent.includes('Observed: 8 working sets/week'),'actual archived planned and observed evidence');
            check(archiveWrites===0&&same(coachFinished,await store.read()),'historical inspection cannot write training');
            const allMuscles=result.querySelector('[data-all-muscle-comparison]');check(!!allMuscles,'archived all-muscle comparison');allMuscles.open=true;
            const actual=await archiveSession.comparePlan({workspaceRevision:archivedFixture.revision,blockIds:[firstBlock]});
            check(actual.status==='plan_comparison_ready'&&actual.blocks.length===1&&actual.blocks[0].completedObservedWeeks>0,'authoritative archived observed comparison');
            const archivedRows=[...allMuscles.querySelectorAll('[data-all-muscle-volume] tbody tr')],observed=actual.blocks[0].observedAverageMilliSets;
            check(archivedRows.length>0&&archivedRows.every(r=>{
                const id=r.dataset.volumeRow,credited=(['lats','upper_back'].includes(id)?'region.':'fractional.')+id;
                const values=r.querySelectorAll('td');
                const raw=(el,k)=>el.hasAttribute(k)?Number(el.getAttribute(k)):null;
                return raw(values[2],'data-dose-observed')===(observed?.['direct.'+id]??null)&&raw(values[3],'data-dose-observed-credited')===(observed?.[credited]??null);
            })&&archiveWrites===0&&same(coachFinished,await store.read()),'archived all-muscle observed values and immutable source');
            archivedCycleEvidence={blockId:firstBlock,weeks:prefix.length,scope:'archived only',writes:archiveWrites,sourceUnchanged:true,allMuscles:{actual:true,observedExact:true,readOnly:true}};
            console.log('M3E_ARCHIVED_CYCLE_COMPARISON',JSON.stringify(archivedCycleEvidence));
        }finally{archiveRoot.unmount();archiveHost.remove();}
        const pairPrefs={...preferences,allowSupersets:true};
        const pairInput=structuredClone(input);
        pairInput.allowSupersets=true;
        const pairPhase=pairInput.phases[0];
        pairPhase.id='paired-h';pairPhase.weeks=1;
        // Independent standard-rest pair fixture; do not carry the coach's
        // explicitly reviewed 120s straight-set override into a fixed pair.
        pairPhase.visits=pairPhase.visits.map(({reviewedRestSeconds,...v})=>({...v,restSeconds:90,requiredSets:3,minimumVisitSets:3,maximumSets:3}));
        pairPhase.minimumWorkingSets=pairPhase.maximumWorkingSets=6;
        pairPhase.pairs=[{id:'browser-arms',kind:'superset',optionIds:pairPhase.visits.map(v=>v.id),transitionSeconds:10}];
        const pairReview=await controller.reviewPlan({operation:'create_program',expectedWorkspaceRevision:w.revision,
            targetPolicyVersion:'rewrite-v1',newPlanId:'browser-pair',preferences:pairPrefs,
            construction:{kind:'explicit',preferences:pairPrefs,input:pairInput},calendar:{}});
        check(pairReview.status==='operation_review',JSON.stringify(pairReview));
        check((await controller.acceptPlan(pairReview,approved(pairReview),'browser-pair-create')).status==='transaction_committed','paired plan committed');
        const pairDay='2026-12-29',pairWall=Date.parse(pairDay+'T15:00Z');
        let pairSample={timebaseId:'paired-a',wallMs:pairWall,elapsedMs:0};
        const pairUI=()=>createTrainingScreenSession(controller,{today:()=>pairDay,clock:()=>pairSample,
            newId:()=> 'paired-ui-'+(++ids)});
        let pairedUI=pairUI();
        const chosen=await pairedUI.select('browser-pair');
        check(chosen.status==='training_screen_ready'&&chosen.selectedPlanId==='browser-pair','paired plan selected');
        const pairWorkspace=await store.read(),pairPlan=pairWorkspace.plans.find(p=>p.id==='browser-pair');
        const pairNext=calendarToday(pairPlan,pairDay).next,pairSession=pairPlan.weeks[0].sessions[0];
        check(pairSession.executionGroups?.length===1,'actual constructed pair schedule');
        const pairStart={expectedWorkspaceRevision:pairWorkspace.revision,expectedPlanRevision:pairPlan.revision,planId:pairPlan.id,
            sessionId:pairNext.id,workoutId:'browser-paired-workout',today:pairDay,issuedAt:pairWall,clockSample:pairSample,
            equipment:pairSession.exercises.map(e=>({slotId:e.slotId,gymId:'g',equipmentInstanceId:'pair-'+e.exerciseId,attachmentId:'none',
                inventory:{kind:'grid',unit:'lb',minimum:10,maximum:100,increment:2.5},calibrationLoad:50}))};
        const pairPreview=await controller.reviewStart(pairStart);
        check(pairPreview.status==='workout_start_review',JSON.stringify(pairPreview));
        check((await controller.start(pairStart)).status==='training_ready','paired issuance');
        const pairIssued=await store.read(),pairOrder=pairIssued.activeWorkout.executionGroups[0].rowIds;
        check(pairOrder.length===6&&same(pairPreview.rows,pairIssued.activeWorkout.rows),'exact paired issuance');
        const pairHost=document.createElement('div');document.body.append(pairHost);
        let pairRoot=createRoot(pairHost);
        const pairButton=title=>[...pairHost.querySelectorAll('button')].find(b=>b.textContent===title&&!b.disabled);
        const pairRow=id=>[...pairHost.querySelectorAll('[data-row-id]')].find(e=>e.dataset.rowId===id);
        const pairWait=async(predicate,message)=>{
            const until=globalThis.performance.now()+8000;
            while(globalThis.performance.now()<until){const v=predicate();if(v)return v;await new Promise(r=>setTimeout(r,20));}
            throw Error(message+' '+pairHost.textContent);
        };
        const tick=ms=>{pairSample={...pairSample,wallMs:pairSample.wallMs+ms,elapsedMs:pairSample.elapsedMs+ms};};
        const submit=async id=>{
            const form=await pairWait(()=>{const row=pairRow(id);return row?.dataset.rowStatus==='pending'&&row.querySelector('form button[type=submit]:not(:disabled)')&&row.querySelector('form');},'next executable pair member');
            form.requestSubmit();
            await pairWait(()=>pairRow(id)?.dataset.rowStatus==='performed'||!pairRow(id),'paired row resolved');
            const saved=await store.read();
            check(saved.activeWorkout.rows.find(r=>r.id===id).status==='performed','actual paired row persisted');
            return saved;
        };
        try{
            pairRoot.render(createElement(RewriteTrainingScreen,{session:pairedUI}));
            await pairWait(()=>pairRow(pairOrder[0])?.querySelector('form'),'paired workout rendered');
            check(!pairRow(pairOrder[1])?.querySelector('form')&&pairRow(pairOrder[1])?.querySelector('[data-group-order-blocked]'),
                'out of sequence member blocked before first set');
            const pairedSlots=[...new Set(pairIssued.activeWorkout.rows.map(r=>r.identity.slotId))];
            const initialSlot=pairIssued.activeWorkout.rows.find(r=>r.id===pairOrder[0]).identity.slotId;
            const nextSlot=pairIssued.activeWorkout.rows.find(r=>r.id===pairOrder[1]).identity.slotId;
            check(initialSlot!==nextSlot&&pairedSlots.length>=2,'multi-slot real pair fixture');
            const selectedSlot=()=>pairHost.querySelector('[data-selected-workout-slot]')?.dataset.selectedWorkoutSlot;
            const visibleSlot=slot=>{const rows=[...pairHost.querySelectorAll('[data-workout-slot]:not([hidden])')];
                return selectedSlot()===slot&&rows.length>0&&rows.every(el=>el.dataset.workoutSlot===slot);};
            const chooseSlot=slot=>pairHost.querySelectorAll('[aria-label="Workout exercises"] button')[pairedSlots.indexOf(slot)].click();
            const firstForm=pairRow(pairOrder[0]).querySelector('form');
            const savedReps=firstForm.elements.reps.value;
            const draftReps=String(Number(savedReps)===99?98:Number(savedReps)+1);
            firstForm.elements.reps.value=draftReps;
            chooseSlot(nextSlot);
            await pairWait(()=>visibleSlot(nextSlot),'normal mode visibly navigates to paired second slot');
            chooseSlot(initialSlot);
            await pairWait(()=>visibleSlot(initialSlot)&&firstForm.isConnected&&firstForm.elements.reps.value===draftReps,'normal navigation preserves exact unsaved set draft');
            chooseSlot(nextSlot);
            await pairWait(()=>visibleSlot(nextSlot),'manual second slot before focus');
            (await pairWait(()=>pairButton('Focus mode'),'paired focus')).click();
            await pairWait(()=>pairButton('Exit focus mode')&&visibleSlot(initialSlot),'focus selects actual executable first member');
            (await pairWait(()=>pairButton('Exit focus mode'),'paired focus exit')).click();
            await pairWait(()=>visibleSlot(nextSlot),'focus exit restores manually selected slot');
            chooseSlot(initialSlot);
            await pairWait(()=>visibleSlot(initialSlot)&&firstForm.isConnected&&firstForm.elements.reps.value===draftReps,'focus exit retains exact original unsaved draft');
            const readyForm=pairRow(pairOrder[0]).querySelector('form');
            readyForm.elements.reps.value=savedReps;
            check(same(pairIssued,await store.read()),'navigation and draft edits leave all durable data unchanged');
            tick(35000);
            const firstPair=await submit(pairOrder[0]);
            await pairWait(()=>visibleSlot(nextSlot)&&pairRow(pairOrder[1])?.querySelector('form'),'normal mode automatically follows the executable second member');
            console.log('M3E_SINGLE_EXERCISE_CANVAS',JSON.stringify({railCount:pairedSlots.length,selection:true,draftRetention:true,focusExit:true,automaticPairedSelection:true,sourceUnchanged:true}));
            (await pairWait(()=>pairButton('Focus mode'),'focus after automatic selection')).click();
            await pairWait(()=>pairButton('Exit focus mode')&&pairRow(pairOrder[1])?.querySelector('form'),'focused second exercise');
            check(firstPair.activeWorkout.timer.nextRowId===pairOrder[1]&&pairRow(pairOrder[2])?.closest('[data-workout-slot]')?.hidden===true,
                'focus and structured timer agree on next member');
            check([...pairHost.querySelectorAll('[aria-label="Workout exercises"] button')].findIndex(b=>b.getAttribute('aria-current')==='step')===pairedSlots.indexOf(nextSlot),
                'focused exercise rail follows the actual next superset member');
            check(pairHost.querySelector('[data-execution-group-progress]')?.textContent.includes('2 of 6'),
                'paired progress reflects actual sequence position');
            pairRoot.unmount();pairRoot=null;
            store.close();store=await open();controller=createBrowserTrainingController(store);
            check(same(firstPair,await store.read()),'paired rows and rest survive cold reopen');
            pairSample={timebaseId:'paired-b',wallMs:pairSample.wallMs+600000,elapsedMs:0};
            pairedUI=pairUI();pairRoot=createRoot(pairHost);
            pairRoot.render(createElement(RewriteTrainingScreen,{session:pairedUI}));
            const recoveryButton=await pairWait(()=>pairButton('Restart remaining rest'),'structured rest recovery rendered');
            check(!pairButton('Dismiss countdown'),'cannot dismiss unknown structured rest');
            recoveryButton.click();
            await pairWait(()=>!pairButton('Restart remaining rest')&&pairHost.querySelector('[data-rest-timer]')?.textContent.includes('seconds remaining'),
                'structured timer recovered');
            const recoveredPair=await store.read();
            check(same(recoveredPair.activeWorkout.rows,firstPair.activeWorkout.rows)&&
                recoveredPair.activeWorkout.timer.nextRowId===pairOrder[1],'recovery retains exact pair order and actuals');
            (await pairWait(()=>pairButton('Focus mode'),'focus on reopened workout')).click();
            await pairWait(()=>pairRow(pairOrder[1])?.querySelector('form'),'reopened focus selects second member');
            for(const id of pairOrder.slice(1)){tick(180000);await submit(id);}
            (await pairWait(()=>pairButton('Finish workout'),'all paired sets complete')).click();
            await pairWait(()=>pairHost.querySelector('[data-rewrite-page]')?.dataset.rewritePage==='Home'&&!pairHost.querySelector('[data-row-id]'),'paired finish');
            const completion=await pairWait(()=>pairHost.querySelector('[data-workout-completion]'),'committed workout summary');
            check(completion.textContent.includes('Workout saved')&&!completion.querySelector('[data-workout-pr]'),
                'new equipment baseline does not manufacture personal records');
            const pairedFinished=await store.read();
            check(!pairedFinished.activeWorkout&&pairedFinished.finishedWorkouts.length===coachFinished.finishedWorkouts.length+1&&
                pairedFinished.coachingReceipts.length===coachFinished.coachingReceipts.length+2&&
                same(pairedFinished.plans.find(p=>p.id==='browser-coach'),coachFinished.plans[0])&&
                same(pairedFinished.finishedWorkouts.slice(0,-1),coachFinished.finishedWorkouts),
                'paired finish adds real receipts and preserves coach history');
        }finally{pairRoot?.unmount();pairHost.remove();}
        // Independent straight-set progression with a deliberately coarse
        // equipment inventory. Same slot, exact equipment and effort context.
        w=await store.read();
        const flexPrefs={focus:['biceps'],includeWarmups:false};
        const flexInput=structuredClone(pairInput);
        delete flexInput.allowSupersets;
        flexInput.equipment=['dumbbell'];
        flexInput.athleteDoseBounds=flexInput.athleteDoseBounds.filter(t=>t.id==='direct.biceps');
        const flexPhase=flexInput.phases[0];
        delete flexPhase.pairs;
        flexPhase.id='flex-h';flexPhase.weeks=7;
        flexPhase.visits=flexPhase.visits.filter(v=>v.exerciseId==='db_curl').map(v=>({...v,
            // Isolate the bridge from a changing effort prescription. The
            // existing novice floor keeps this controlled fixture at 2 RIR.
            effortContext:{experience:'novice',volumeApproach:'balanced'}}));
        flexPhase.minimumWorkingSets=flexPhase.maximumWorkingSets=3;
        flexPhase.minimumPreviousDoseRatios=flexPhase.minimumPreviousDoseRatios.filter(t=>t.id==='direct.biceps');
        const flexReview=await controller.reviewPlan({operation:'create_program',expectedWorkspaceRevision:w.revision,
            targetPolicyVersion:'rewrite-v1',newPlanId:'browser-flex',preferences:flexPrefs,
            construction:{kind:'explicit',preferences:flexPrefs,input:flexInput},calendar:{}});
        check(flexReview.status==='operation_review',JSON.stringify(flexReview));
        check((await controller.acceptPlan(flexReview,approved(flexReview),'browser-flex-create')).status==='transaction_committed','flex program committed');
        const flexBaseline=await store.read();
        check(flexBaseline.plans.find(p=>p.id==='browser-flex').weeks.every(v=>
            v.sessions[0].exercises[0].prescription.rir===2),'constant effort bridge fixture');
        let setupWorkoutEvidence=null;
        async function performFlex(i,date){
            const expected=[null,[50,16,'build_above_range'],[50,16,'build_above_range'],[50,17,'build_above_range'],[50,18,'build_above_range'],[60,9,'enter_below_range'],[60,10,null]][i];
            const wall=Date.parse(date+'T15:00Z');
            let flexSample={timebaseId:'flex-'+i,wallMs:wall,elapsedMs:0};
            const ui=createTrainingScreenSession(controller,{today:()=>date,clock:()=>flexSample,
                newId:()=> 'flex-ui-'+(++ids)});
            check((await ui.select('browser-flex')).status==='training_screen_ready','flex selected');
            const before=await store.read(),plan=before.plans.find(p=>p.id==='browser-flex');
            const next=calendarToday(plan,date).next;
            const visit=plan.weeks[i].sessions[0].exercises[0];
            const start={expectedWorkspaceRevision:before.revision,expectedPlanRevision:plan.revision,
                planId:plan.id,sessionId:next.id,workoutId:'browser-flex-'+i,today:date,issuedAt:wall,
                clockSample:flexSample,equipment:[{slotId:visit.slotId,gymId:'g',equipmentInstanceId:'coarse-db',
                    attachmentId:'none',inventory:{kind:'exact',unit:'lb',loads:[50,60]},...(i===0?{calibrationLoad:50}:{})}]};
            const preview=await controller.reviewStart(start);
            check(preview.status==='workout_start_review',JSON.stringify(preview));
            if(expected)check(preview.rows.every(r=>r.target.load===expected[0]&&r.target.reps===expected[1]&&
                (r.target.repBridge?.kind??null)===expected[2]),'bounded bridge continuation '+i+' '+JSON.stringify(preview.rows));
            check((await controller.start(start)).status==='training_ready','flex workout issued');
            const host=document.createElement('div');document.body.append(host);
            const root=createRoot(host);
            const wait=async(fn,msg)=>{const until=globalThis.performance.now()+8000;
                while(globalThis.performance.now()<until){const v=fn();if(v)return v;await new Promise(r=>setTimeout(r,20));}
                throw Error(msg+' '+host.textContent);};
            try{
                root.render(createElement(RewriteTrainingScreen,{session:ui}));
                if(i===2){
                    const cues=await wait(()=>host.querySelector('[data-workout-setup-cues="db_curl"]'),'actual workout shows saved exercise setup cues');
                    const activeBefore=await store.read();
                    check(cues.closest('[data-workout-slot]:not([hidden])')&&same([...cues.querySelectorAll('dl div')].map(e=>({key:e.querySelector('dt').textContent,value:e.querySelector('dd').textContent})),[{key:'seat',value:'4'},{key:'retired_field',value:'Keep exact marker'}]),'exact setup fields on selected workout exercise');
                    cues.querySelector('summary').click();await wait(()=>cues.open,'setup disclosure opens');
                    cues.querySelector('summary').click();await wait(()=>!cues.open,'setup disclosure closes');
                    check(same(activeBefore,await store.read())&&same(activeBefore.activeWorkout.rows.map(r=>r.issuedTarget),preview.rows.map(r=>r.issuedTarget)),'workout cue reads do not change issuance or actuals');
                    setupWorkoutEvidence={actualWorkout:true,exactFields:true,selectedExercise:true,disclosure:true,immutableWorkout:true,coldReplay:true};
                    console.log('M3E_WORKOUT_SETUP_CUES',JSON.stringify(setupWorkoutEvidence));
                }
                if(expected?.[2])await wait(()=>host.querySelector('[data-rep-bridge="'+expected[2]+'"]'),'issued bridge visible in logger');
                if(i===6){
                    await wait(()=>host.querySelector('[data-row-id]'),'restored nominal workout rendered');
                    check(!host.querySelector('[data-rep-bridge]'),'nominal range restored');
                }
                for(const row of preview.rows){
                    const form=await wait(()=>[...host.querySelectorAll('[data-row-id]')].find(e=>e.dataset.rowId===row.id&&e.dataset.rowStatus==='pending')?.querySelector('form button[type=submit]:not(:disabled)')?.form,'log next straight set');
                    form.elements.reps.value=String(i===0?visit.prescription.reps[1]:expected[1]);
                    form.elements.rir.value=String(visit.prescription.rir);
                    flexSample={...flexSample,wallMs:flexSample.wallMs+180000,elapsedMs:flexSample.elapsedMs+180000};
                    form.requestSubmit();
                    await wait(()=>[...host.querySelectorAll('[data-row-id]')].find(e=>e.dataset.rowId===row.id)?.dataset.rowStatus==='performed','actual saved');
                }
                (await wait(()=>[...host.querySelectorAll('button')].find(b=>b.textContent==='Finish workout'&&!b.disabled),'finish flex')).click();
                const summary=await wait(()=>host.querySelector('[data-workout-completion]'),'flex completion summary');
                if(i<=1)check(i===0?!summary.querySelector('[data-workout-pr]'):
                    !!summary.querySelector('[data-workout-pr]')&&summary.textContent.includes('Total reps'),
                    'baseline versus earned PR distinction');
            }finally{root.unmount();host.remove();}
            w=await store.read();await reopen();
        }
        await performFlex(0,'2027-01-05');await performFlex(1,'2027-01-12');
        const flexPerformance=await controller.reviewPerformance();
        const flexScope=JSON.stringify(['db_curl','g','coarse-db','none','lb']);
        check(flexPerformance.status==='performance_review'&&flexPerformance.events.some(e=>e.scope===flexScope&&
            e.workoutId==='browser-flex-1'&&e.metric==='totalReps')&&
            !flexPerformance.events.some(e=>e.scope===flexScope&&e.metric==='heaviestLoad'),'real rep PR without a fabricated weight PR');
        check(Object.entries(flexPerformance.plateaus).some(([id,p])=>JSON.parse(id)[0]==='browser-flex'&&p.status==='progressing'),
            'real successive improvement is not a plateau');
        check(same(w.finishedWorkouts.slice(0,-2),flexBaseline.finishedWorkouts)&&
            same(w.plans.find(p=>p.id==='browser-coach'),coachFinished.plans[0]),'progression preserves prior workouts and plans');
        // Correct one recorded repetition in the later exposure through
        // the actual history editor, not a synthetic receipt replacement.
        const beforeCorrection=structuredClone(w),later=w.finishedWorkouts.find(x=>x.workoutId==='browser-flex-1');
        const correctedRow=later.rows.find(r=>r.kind==='working');
        let libraryDoseEvidence=null,exerciseGoalEvidence=null,historyCalendarEvidence=null;
        const correctionUI=createTrainingScreenSession(controller,{today:()=> '2027-01-13',
            clock:()=>({timebaseId:'history-review',wallMs:Date.parse('2027-01-13T15:00Z'),elapsedMs:0}),
            newId:()=> 'history-flex-'+(++ids)});
        {
            const host=document.createElement('div');document.body.append(host);
            const root=createRoot(host);
            const wait=async(fn,msg)=>{const until=globalThis.performance.now()+8000;
                while(globalThis.performance.now()<until){const v=fn();if(v)return v;await new Promise(r=>setTimeout(r,20));}
                throw Error(msg+' '+host.textContent);};
            const button=title=>[...host.querySelectorAll('button')].find(b=>b.textContent===title&&!b.disabled);
            try{
                root.render(createElement(RewriteTrainingScreen,{session:correctionUI}));
                await (await import('/rewrite-engine/browser-ui-navigation-pilot.mjs')).navigateTrainingPage(document,'History');
                const filterForm=await wait(()=>host.querySelector('[data-history-filter]'),'history filters');
                const planSelect=filterForm.querySelector('select');
                Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(planSelect,later.issuance.planId);
                planSelect.dispatchEvent(new Event('change',{bubbles:true}));
                (await wait(()=>button('Apply history filters'),'apply exact history plan filter')).click();
                const count=beforeCorrection.finishedWorkouts.filter(x=>x.issuance.planId===later.issuance.planId).length;
                await wait(()=>host.querySelector('[data-history-match-count]')?.dataset.historyMatchCount===String(count)&&host.querySelector('main')?.getAttribute('aria-busy')==='false','global history plan filter applied');
                check(same(beforeCorrection,await store.read()),'history plan filter never writes');
                const workout=await wait(()=>[...host.querySelectorAll('[data-history-workout]')].find(e=>e.dataset.historyWorkout===later.workoutId),'later workout');
                const form=await wait(()=>[...workout.querySelectorAll('[data-history-edit]')].find(e=>e.dataset.historyEdit===correctedRow.id&&
                    e.querySelector('button[type=submit]:not(:disabled)')),'historical actual editor ready');
                for(let p=form.parentElement;p&&p!==workout;p=p.parentElement)if(p.tagName==='DETAILS')p.open=true;
                form.elements.reps.value=String(correctedRow.actual.reps-1);
                form.querySelector('button[type=submit]').click();
                await wait(()=>host.querySelector('[data-history-correction-review]'),'review actual correction');
                check(same(beforeCorrection,await store.read()),'history preview read only');
                (await wait(()=>button('Apply reviewed correction'),'approve historical correction')).click();
                await wait(()=>!host.querySelector('[data-history-correction-review]')&&
                    [...host.querySelectorAll('[data-history-workout]')].some(e=>e.dataset.historyWorkout===later.workoutId),'correction applied');
                let after=await store.read();const changed=after.finishedWorkouts.find(x=>x.workoutId===later.workoutId);
                check(changed.rows.find(r=>r.id===correctedRow.id).actual.reps===correctedRow.actual.reps-1&&
                    changed.events.at(-1).type==='correct_finished_actual'&&same(changed.issuance,later.issuance)&&
                    changed.finishedAt===later.finishedAt&&same(after.plans,beforeCorrection.plans)&&
                    same(after.finishedWorkouts.filter(x=>x.workoutId!==later.workoutId),beforeCorrection.finishedWorkouts.filter(x=>x.workoutId!==later.workoutId)),
                    'reviewed actual correction preserves issued work and unrelated history');
                const reviewed=await controller.reviewPerformance();
                check(reviewed.status==='performance_review'&&reviewed.events.some(e=>e.workoutId===later.workoutId&&
                    e.metric==='totalReps'&&e.value===flexPerformance.events.find(x=>x.workoutId===later.workoutId&&x.metric==='totalReps').value-1),
                    'corrected actual rebuilds genuine rep PR without rewriting issuance');
                check(!host.querySelector('[data-workout-completion]'),'historical correction does not announce a new completion PR');
                check(host.querySelector('[data-history-filter] select').value===later.issuance.planId&&host.querySelector('[data-history-match-count]').dataset.historyMatchCount===String(count),'correction preserves exact history filter');
                const calendar=await wait(()=>host.querySelector('[data-history-calendar-navigation]'),'history calendar navigation');
                calendar.open=true;
                const localDate=ms=>{const parts=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(ms).map(p=>[p.type,p.value]));return parts.year+'-'+parts.month+'-'+parts.day;};
                const actualDay=localDate(later.finishedAt),actualMonth=actualDay.slice(0,7);
                const actualPlanWorkouts=after.finishedWorkouts.filter(x=>x.issuance.planId===later.issuance.planId);
                const dayCount=actualPlanWorkouts.filter(x=>localDate(x.finishedAt)===actualDay).length;
                const monthCount=actualPlanWorkouts.filter(x=>localDate(x.finishedAt).startsWith(actualMonth+'-')).length;
                const chooseCalendar=async(selector,value)=>{
                    const field=await wait(()=>calendar.querySelector(selector+':not(:disabled)'),'calendar field '+selector);
                    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(field,value);
                    field.dispatchEvent(new Event('input',{bubbles:true}));await new Promise(resolve=>requestAnimationFrame(resolve));
                };
                const settledHistory=(n,from,to)=>host.querySelector('main')?.getAttribute('aria-busy')==='false'&&
                    host.querySelector('[data-history-match-count]')?.dataset.historyMatchCount===String(n)&&
                    host.querySelector('[data-history-filter] input[type=date]')?.value===from&&
                    host.querySelectorAll('[data-history-filter] input[type=date]')[1]?.value===to&&
                    host.querySelector('[data-history-filter] select')?.value===later.issuance.planId;
                await chooseCalendar('[data-history-calendar-day]',actualDay);
                (await wait(()=>button('Show calendar day'),'calendar day action')).click();
                await wait(()=>settledHistory(dayCount,actualDay,actualDay),'calendar day exact result');
                check([...host.querySelectorAll('[data-history-workout]')].some(e=>e.dataset.historyWorkout===later.workoutId),'calendar day contains real corrected workout');
                await chooseCalendar('[data-history-calendar-month]',actualMonth);
                (await wait(()=>button('Show calendar month'),'calendar month action')).click();
                const monthEnd=new Date(Date.UTC(Number(actualMonth.slice(0,4)),Number(actualMonth.slice(5,7)),0)).toISOString().slice(0,10);
                await wait(()=>settledHistory(monthCount,actualMonth+'-01',monthEnd),'calendar month exact result');
                await chooseCalendar('[data-history-calendar-month]','2028-02');
                (await wait(()=>button('Show calendar month'),'calendar leap month action')).click();
                await wait(()=>settledHistory(0,'2028-02-01','2028-02-29'),'leap month exact civil bounds');
                (await wait(()=>button('Next month'),'next calendar month')).click();
                await wait(()=>settledHistory(0,'2028-03-01','2028-03-31'),'next calendar month exact range');
                (await wait(()=>button('Previous month'),'previous calendar month')).click();
                await wait(()=>settledHistory(0,'2028-02-01','2028-02-29'),'previous calendar month retains leap bounds');
                await chooseCalendar('[data-history-calendar-day]','2028-02-29');
                (await wait(()=>button('Next day'),'next calendar day')).click();
                await wait(()=>settledHistory(0,'2028-03-01','2028-03-01'),'calendar day advances across leap month');
                (await wait(()=>button('Previous day'),'previous calendar day')).click();
                await wait(()=>settledHistory(0,'2028-02-29','2028-02-29'),'calendar day returns across leap month');
                (await wait(()=>button('All dates in selected program'),'clear calendar dates only')).click();
                await wait(()=>settledHistory(count,'',''),'calendar dates cleared, program retained');
                check(same(after,await store.read()),'calendar queries never write training or archive');
                historyCalendarEvidence={day:actualDay,dayCount,month:actualMonth,monthCount,leapMonth:true,dayStep:true,monthStep:true,programRetained:true,sourceUnchanged:true};
                const moveId=correctedRow.identity.exerciseId;
                const movementFilter=await wait(()=>host.querySelector('[data-history-exercise-filter]:not(:disabled)'),'recorded exercise history filter');
                check([...movementFilter.options].some(o=>o.value===moveId),'actual corrected movement in filter');
                Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(movementFilter,moveId);
                movementFilter.dispatchEvent(new Event('change',{bubbles:true}));
                (await wait(()=>button('Apply history filters'),'apply movement filter')).click();
                const matched=actualPlanWorkouts.filter(w=>w.rows.some(r=>r.kind==='working'&&r.status==='performed'&&r.actual&&r.identity.exerciseId===moveId));
                await wait(()=>settledHistory(matched.length,'','')&&host.querySelector('[data-history-exercise-filter]').value===moveId,'combined program and exercise filter');
                check(matched.length>0&&[...host.querySelectorAll('[data-history-workout]')].every(e=>matched.some(w=>w.workoutId===e.dataset.historyWorkout)),'all displayed workouts match performed movement');
                await chooseCalendar('[data-history-calendar-day]',actualDay);
                (await wait(()=>button('Show calendar day'),'calendar day with movement')).click();
                await wait(()=>settledHistory(matched.filter(w=>localDate(w.finishedAt)===actualDay).length,actualDay,actualDay)&&host.querySelector('[data-history-exercise-filter]').value===moveId,'calendar retains exercise and program');
                (await wait(()=>button('All dates in selected program'),'clear calendar dates with movement')).click();
                await wait(()=>settledHistory(matched.length,'','')&&host.querySelector('[data-history-exercise-filter]').value===moveId,'clear dates retains movement');
                const missing=await controller.readHistory({filter:{exerciseId:'absent-verified-movement-id'}});
                check(missing.reason==='HISTORY_EXERCISE_UNAVAILABLE'&&same(after,await store.read()),'invalid movement refused and all history reads are read only');
                historyCalendarEvidence.exerciseFilter={exactMovement:true,combinedProgram:true,calendarRetained:true,invalidRefused:true,readOnly:true,matched:matched.length};
                const dateFields=host.querySelectorAll('[data-history-filter] input[type=date]');
                for(const field of dateFields){Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(field,'2099-01-01');field.dispatchEvent(new Event('input',{bubbles:true}));await new Promise(resolve=>requestAnimationFrame(resolve));}
                (await wait(()=>button('Apply history filters'),'apply empty future date range')).click();
                await wait(()=>host.querySelector('[data-history-match-count="0"]')&&!host.querySelector('[data-history-workout]'),'empty range matches no history');
                (await wait(()=>button('Clear history filters'),'clear history filters')).click();
                await wait(()=>host.querySelector('[data-history-match-count]')?.dataset.historyMatchCount===String(after.finishedWorkouts.length)&&host.querySelector('main')?.getAttribute('aria-busy')==='false','clear restores all verified workouts');
                check(same(after,await store.read()),'history date filtering remains read-only');
                await (await import('/rewrite-engine/browser-ui-navigation-pilot.mjs')).navigateTrainingPage(document,'Exercises');
                (await wait(()=>button('Load verified exercise history'),'library history read')).click();
                const filter=await wait(()=>host.querySelector('[data-library-saved-filters] select:not(:disabled) option[value="verified"]')?.parentElement,'verified library filter');
                const selectedPlan=after.plans.find(p=>p.id===(after.selectedTrainingPlanId??later.issuance.planId));
                if(selectedPlan&&filter.querySelector('option[value="planned"]')){
                    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(filter,'planned');
                    filter.dispatchEvent(new Event('change',{bubbles:true}));
                    const ids=[...new Set(selectedPlan.weeks.filter(w=>w.status==='planned').flatMap(w=>w.sessions.flatMap(s=>s.exercises.map(e=>e.exerciseId))))].filter(id=>EXERCISES.some(e=>e.id===id)).sort();
                    await wait(()=>filter.value==='planned'&&same([...host.querySelectorAll('[data-exercise-id]')].map(e=>e.dataset.exerciseId).sort(),ids),'planned movement list matches remaining exact prescriptions');
                    check(same(after,await store.read()),'planned movement filter read only');
                    if(ids.length){
                        const id=ids[0];
                        const matching=selectedPlan.weeks.filter(w=>w.status==='planned').map(w=>{
                            const sessions=w.sessions.map(s=>s.exercises.filter(x=>x.exerciseId===id)).filter(rows=>rows.length);
                            return {id:w.id,sessions:sessions.length,sets:sessions.flat().reduce((sum,x)=>sum+x.sets,0)};
                        }).filter(w=>w.sessions);
                        [...host.querySelectorAll('[data-exercise-id]')].find(e=>e.dataset.exerciseId===id).click();
                        const summary=await wait(()=>host.querySelector('[data-library-planned-summary]'),'exact upcoming exercise dose');
                        check(Number(summary.dataset.plannedWeeks)===matching.length&&
                            Number(summary.dataset.plannedSessions)===matching.reduce((sum,w)=>sum+w.sessions,0)&&
                            Number(summary.dataset.plannedSets)===matching.reduce((sum,w)=>sum+w.sets,0)&&
                            same([...host.querySelectorAll('[data-library-planned-week]')].map(e=>({id:e.dataset.libraryPlannedWeek,sets:Number(e.dataset.libraryPlannedWeekSets)})),matching.map(w=>({id:w.id,sets:w.sets}))),
                            'library upcoming dose matches exact saved unissued weekly sets and sessions');
                        (await wait(()=>button('View programmed exercises'),'return to programmed catalog')).click();
                        await wait(()=>host.querySelector('[data-library-saved-filters] select')?.value==='planned'&&same([...host.querySelectorAll('[data-exercise-id]')].map(e=>e.dataset.exerciseId).sort(),ids),'programmed list restored after detail');
                        check(same(after,await store.read()),'planned summary and navigation read only');
                        libraryDoseEvidence={weeks:matching.length,sessions:matching.reduce((sum,w)=>sum+w.sessions,0),sets:matching.reduce((sum,w)=>sum+w.sets,0),navigation:true,sourceUnchanged:true};
                    }
                }
                check(libraryDoseEvidence?.weeks>0,'exercise dose fixture must actually inspect a nonempty saved program');
                const currentFilter=await wait(()=>host.querySelector('[data-library-saved-filters] select:not(:disabled)'),'current catalog filter after detail');
                Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(currentFilter,'unplanned');
                currentFilter.dispatchEvent(new Event('change',{bubbles:true}));
                const remainingIds=new Set(selectedPlan.weeks.filter(w=>w.status==='planned').flatMap(w=>w.sessions.flatMap(s=>s.exercises.map(e=>e.exerciseId))));
                await wait(()=>currentFilter.value==='unplanned'&&same([...host.querySelectorAll('[data-exercise-id]')].map(e=>e.dataset.exerciseId).sort(),EXERCISES.filter(e=>!remainingIds.has(e.id)).map(e=>e.id).sort()),'unprogrammed catalog complement matches exact saved roster');
                check(same(after,await store.read()),'unprogrammed catalog filter is read only');
                libraryDoseEvidence.unprogrammedComplement=true;
                Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(currentFilter,'verified');
                currentFilter.dispatchEvent(new Event('change',{bubbles:true}));
                await wait(()=>currentFilter.value==='verified'&&host.querySelector('[data-exercise-id="db_curl"]'),'verified exercise rows');
                const expected=[...new Set(Object.keys(reviewed.records).map(id=>JSON.parse(id)[0]))].sort();
                const known=expected.filter(id=>EXERCISES.some(e=>e.id===id));
                check(same([...host.querySelectorAll('[data-exercise-id]')].map(e=>e.dataset.exerciseId).sort(),known),'library history currentFilter uses exact verified catalog scopes');
                const {restoreWorkout:restoreForRecency,workoutReceipts:receiptsForRecency}=await import('./session-runtime.mjs');
                const recency=new Map();
                for(const snapshot of after.finishedWorkouts){
                    const replay=restoreForRecency(snapshot);
                    check(replay.status==='session_ready','recency source replays');
                    const receiptResult=receiptsForRecency(replay.state);
                    check(receiptResult.status==='receipts_ready','recency source receipts');
                    for(const r of receiptResult.receipts)if(r.sets.some(s=>s.status==='performed'&&!s.pain&&!s.interrupted&&!s.techniqueBreakdown&&s.recordIneligible!==true)){
                        if(EXERCISES.some(e=>e.id===r.identity.exerciseId))recency.set(r.identity.exerciseId,Math.max(recency.get(r.identity.exerciseId)??0,r.completedAt));
                    }
                }
                check(new Set(recency.values()).size>1,'recency fixture contains distinct completion dates');
                Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(currentFilter,'recent');
                currentFilter.dispatchEvent(new Event('change',{bubbles:true}));
                const expectedRecency=[...recency].sort(([a,at],[b,bt])=>bt-at||
                    EXERCISES.find(e=>e.id===a).name.localeCompare(EXERCISES.find(e=>e.id===b).name)||a.localeCompare(b)).map(([id,at])=>({id,at}));
                const visibleRecency=()=>[...host.querySelectorAll('[data-exercise-id]')].map(e=>({id:e.dataset.exerciseId,at:Number(e.dataset.libraryLastVerified)}));
                await wait(()=>currentFilter.value==='recent'&&same(visibleRecency(),expectedRecency),'recent library exact replayed timestamp order');
                check(same(after,await store.read()),'recency reads do not alter training or archive');
                const recentFirst=expectedRecency[0];
                host.querySelector('[data-exercise-id="'+recentFirst.id+'"]').click();
                await wait(()=>host.querySelector('[data-library-latest-exposure]')?.dataset.libraryLatestExposure===String(recentFirst.at),'recency detail exact timestamp');
                (await wait(()=>button('Back to exercises'),'back to recent catalog')).click();
                await wait(()=>same(visibleRecency(),expectedRecency),'recent order retained on detail return');
                check(same(after,await store.read()),'recent detail navigation is read-only');
                libraryDoseEvidence.recency={exactReplay:true,sorted:true,detail:true,retained:true,readOnly:true,exercises:recency.size,distinctDates:new Set(recency.values()).size};
                console.log('M3E_LIBRARY_RECENCY_ACCEPTANCE',JSON.stringify(libraryDoseEvidence.recency));
                const resetFilter=await wait(()=>host.querySelector('[data-library-saved-filters] select:not(:disabled)'),'remounted catalog filter');
                (await wait(()=>button('Clear all filters'),'clear combined catalog filters')).click();
                await wait(()=>resetFilter.value==='all'&&!host.querySelector('[data-library-clear-filters]'),'catalog filters reset without losing history');
                check(same(after,await store.read()),'clearing catalog filters is presentation only');
                Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(resetFilter,'verified');
                resetFilter.dispatchEvent(new Event('change',{bubbles:true}));
                await wait(()=>resetFilter.value==='verified'&&host.querySelector('[data-exercise-id="db_curl"]'),'restore verified currentFilter');
                host.querySelector('[data-exercise-id="db_curl"]').click();
                const scope=await wait(()=>host.querySelector('[data-library-performance-scope] option')&&host.querySelector('[data-library-performance-scope]'),'exercise equipment scopes');
                Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(scope,flexScope);
                scope.dispatchEvent(new Event('change',{bubbles:true}));
                await wait(()=>host.querySelector('[data-library-verified-records]'),'exact equipment records');
                check(host.querySelector('[data-library-verified-records]').textContent.includes('Heaviest load')&&same(after,await store.read()),'exercise history is exact-scope and read only');
                const goalForm=await wait(()=>host.querySelector('[data-exercise-goal] form'),'exact scope goal editor');
                goalForm.elements.goalLoad.value='55';goalForm.requestSubmit();
                await wait(()=>host.querySelector('[data-exercise-goal-review]'),'goal review');
                check(same(after,await store.read()),'goal review is read only');
                (await wait(()=>button('Confirm exercise goal'),'confirm exact goal')).click();
                await wait(()=>host.querySelector('[data-exercise-goal]')?.dataset.goalLoad==='55'&&host.querySelector('main')?.getAttribute('aria-busy')==='false','saved goal and refreshed exact scope');
                const savedGoal=await store.read();
                check(savedGoal.revision===after.revision+1&&savedGoal.profileEvents.at(-1).type==='exercise_goal'&&same(savedGoal.profileEvents.at(-1).value,{scope:flexScope,targetLoad:55}),'goal event committed to canonical profile journal');
                const protectedWorkspace=({revision,profileEvents,...rest})=>rest;
                check(same(protectedWorkspace(after),protectedWorkspace(savedGoal)),'goal preserves plans, actuals, receipts and all other workspace fields');
                (await wait(()=>button('Back to exercises'),'back after goal')).click();
                await wait(()=>host.querySelector('[data-exercise-id="db_curl"]'),'catalog after goal');
                host.querySelector('[data-exercise-id="db_curl"]').click();
                await wait(()=>host.querySelector('[data-exercise-goal]')?.dataset.goalLoad==='55','goal retained after detail remount');
                (await wait(()=>button('Remove exercise goal'),'review goal removal')).click();
                await wait(()=>host.querySelector('[data-exercise-goal-review]'),'goal removal review');
                check(same(savedGoal,await store.read()),'removal review is read only');
                (await wait(()=>button('Confirm exercise goal'),'confirm goal removal')).click();
                await wait(()=>host.querySelector('[data-exercise-goal]')?.dataset.goalLoad===''&&host.querySelector('main')?.getAttribute('aria-busy')==='false','goal removed and dashboard reloaded');
                const removed=await store.read();
                check(removed.revision===savedGoal.revision+1&&removed.profileEvents.at(-1).previousEventId===savedGoal.profileEvents.at(-1).id&&removed.profileEvents.at(-1).value.targetLoad===null&&same(protectedWorkspace(after),protectedWorkspace(removed)),'removal retains lineage and protected workspace');
                after=removed;exerciseGoalEvidence={scope:flexScope,created:true,remount:true,removed:true,protectedWorkspace:true};
                await (await import('/rewrite-engine/browser-ui-navigation-pilot.mjs')).navigateTrainingPage(document,'Progress');
                const progressScope=await wait(()=>host.querySelector('[data-performance-scope]:not(:disabled)'),'verified Progress scope selector');
                const originalOptions=[...progressScope.options].filter(o=>o.value).map(o=>o.value);
                check(originalOptions.includes(flexScope),'Progress offers exact known equipment scope');
                Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(progressScope,flexScope);
                progressScope.dispatchEvent(new Event('change',{bubbles:true}));
                await wait(()=>host.querySelector('[data-performance-scope]:not(:disabled)')?.value===flexScope&&host.querySelector('[data-performance-metric]'),'selected Progress history ready');
                const recordTexts=[...host.querySelectorAll('[data-performance-metric]')].map(e=>e.textContent);
                const search=await wait(()=>host.querySelector('[data-performance-scope-search] input:not(:disabled)'),'Progress exact history search');
                const setSearch=value=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(search,value);search.dispatchEvent(new Event('input',{bubbles:true}));};
                setSearch('no-match-verified-scope-987654321');
                await wait(()=>host.querySelector('[data-performance-search-count="0"]')&&host.querySelector('[data-retained-performance-scope]')?.dataset.retainedPerformanceScope===flexScope,'current scope retained when search has no match');
                check(host.querySelector('[data-performance-scope]').value===flexScope&&same([...host.querySelectorAll('[data-performance-metric]')].map(e=>e.textContent),recordTexts)&&same(after,await store.read()),'search does not change selected scope, records or training');
                (await wait(()=>button('Clear history search'),'clear Progress history search')).click();
                await wait(()=>host.querySelector('[data-performance-search-count]')?.dataset.performanceSearchCount===String(originalOptions.length)&&!host.querySelector('[data-retained-performance-scope]'),'all verified scopes restored');
                check(same([...host.querySelector('[data-performance-scope]').options].filter(o=>o.value).map(o=>o.value),originalOptions)&&same(after,await store.read()),'clear search restores exact scope list without writing training');
                const recentScopes=await controller.readPerformanceDashboard({scope:flexScope});
                check(recentScopes.status==='performance_dashboard_ready'&&recentScopes.scopes.every(s=>Number.isSafeInteger(s.lastVerifiedAt)),'verified scope recency projection');
                const orderedIds=[...recentScopes.scopes].sort((a,b)=>b.lastVerifiedAt-a.lastVerifiedAt||a.id.localeCompare(b.id)).map(s=>s.id);
                const scopeOrder=await wait(()=>host.querySelector('[data-performance-scope-order]:not(:disabled)'),'Progress scope ordering');
                Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(scopeOrder,'recent');
                scopeOrder.dispatchEvent(new Event('change',{bubbles:true}));
                await wait(()=>same([...host.querySelectorAll('[data-performance-scope] option')].filter(o=>o.value).map(o=>o.value),orderedIds),'recent exact equipment scope order');
                check(host.querySelector('[data-performance-scope]').value===flexScope&&same([...host.querySelectorAll('[data-performance-metric]')].map(e=>e.textContent),recordTexts)&&
                    Number(host.querySelector('[data-performance-last-verified]')?.dataset.performanceLastVerified)===recentScopes.selected.lastVerifiedAt&&same(after,await store.read()),
                    'scope order preserves selection, actual timestamps, records and source');
                libraryDoseEvidence.progressScopeRecency={exactOrder:true,selectionPreserved:true,recordsPreserved:true,readOnly:true};
                // Inspect real replay-verified chart points without writing the workspace.
                let chartSource=recentScopes;
                // A verified hypertrophy history can legitimately have no 1–10 rep estimates.
                for(const candidate of recentScopes.scopes){
                    if(chartSource.strengthEvidence.length)break;
                    const read=await controller.readPerformanceDashboard({scope:candidate.id});
                    if(read.status==='performance_dashboard_ready'&&read.strengthEvidence.length)chartSource=read;
                }
                const evidence=chartSource.strengthEvidence;
                check(evidence.length>0,'verified strength chart has actual exposures');
                const chartScope=chartSource.selected.id;
                const selectChartScope=async id=>{
                    const field=await wait(()=>host.querySelector('[data-performance-scope]:not(:disabled)'),'chart exact scope selector');
                    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(field,id);field.dispatchEvent(new Event('change',{bubbles:true}));
                    await wait(()=>host.querySelector('[data-performance-scope]:not(:disabled)')?.value===id&&host.querySelector('[data-performance-metric]'),'chart scope loaded');
                };
                if(chartScope!==flexScope)await selectChartScope(chartScope);
                const chartRecordTexts=[...host.querySelectorAll('[data-performance-metric]')].map(e=>e.textContent);
                const chart=await wait(()=>host.querySelector('[data-strength-evidence-chart]'),'actual strength evidence chart');
                const chartRows=()=>[...chart.querySelectorAll('[data-strength-chart-row]')].map(e=>({id:e.dataset.strengthChartRow,value:Number(e.dataset.estimate),at:Number(e.dataset.completedAt)}));
                const exactChartRows=points=>points.map(p=>({id:p.workoutId,value:p.estimated1RM,at:p.completedAt}));
                check(same(chartRows(),exactChartRows(evidence)),'chart table exact controller values and timestamps');
                const chooseChart=(field,value)=>{Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(field,value);field.dispatchEvent(new Event('change',{bubbles:true}));};
                const inspect=chart.querySelector('[data-strength-chart-inspect]');
                chooseChart(inspect,evidence[0].workoutId);
                await wait(()=>{const row=chart.querySelector('[data-strength-chart-selected]');return row?.dataset.strengthChartSelected===evidence[0].workoutId&&Number(row.dataset.strengthChartValue)===evidence[0].estimated1RM&&Number(row.dataset.strengthChartAt)===evidence[0].completedAt;},'inspect exact first exposure');
                const chartWindow=chart.querySelector('[data-strength-chart-window]');
                chooseChart(chartWindow,'1');
                await wait(()=>same(chartRows(),exactChartRows(evidence.slice(-1)))&&chart.querySelector('[data-strength-chart-selected]')?.dataset.strengthChartSelected===evidence.at(-1).workoutId,'latest exposure filter and valid inspection');
                chooseChart(chartWindow,'all');
                await wait(()=>same(chartRows(),exactChartRows(evidence)),'restore all available exact exposures');
                check(host.querySelector('[data-performance-scope]').value===chartScope&&same([...host.querySelectorAll('[data-performance-metric]')].map(e=>e.textContent),chartRecordTexts)&&same(after,await store.read()),'chart inspection and filtering preserve selected scope, best records and entire workspace');
                {
                    // Local snapshot of the full available selected dashboard;
                    // chart-window filtering must not silently truncate the export.
                    const exportPanel=await wait(()=>host.querySelector('[data-performance-export]'),'actual performance export');
                    exportPanel.open=true;
                    chooseChart(chartWindow,'1');
                    await wait(()=>same(chartRows(),exactChartRows(evidence.slice(-1))),'chart window before export');
                    (await wait(()=>button('Prepare performance export'),'prepare scoped dashboard export')).click();
                    const link=await wait(()=>host.querySelector('[data-performance-export-ready] a[download="pursuit-iron-performance.json"]'),'actual scoped export Blob');
                    const blob=await (await fetch(link.href)).blob(),snapshot=JSON.parse(await blob.text());
                    check(blob.type==='application/json'&&snapshot.format==='pursuit-iron-verified-performance-v1'&&same(Object.keys(snapshot).sort(),['format','scope','coverage','records','estimatedStrength','improvements'].sort()),'exact export format and root allowlist');
                    const selected=chartSource.selected;
                    const currentRegistry=after.gymRegistry?.gyms?.find(g=>g.id===selected.gymId),currentVariant=currentRegistry?.movements.find(m=>m.exerciseId===selected.exerciseId)?.variants.find(v=>v.id===selected.equipmentInstanceId&&v.attachments.includes(selected.attachmentId));
                    check(same(selected.equipmentLabels,currentRegistry&&currentVariant?{gymLabel:currentRegistry.label,equipmentLabel:currentVariant.label,gymActive:currentRegistry.active,equipmentActive:currentVariant.active}:null)&&
                        host.querySelector('[data-performance-selected-equipment]')?.textContent.includes(selected.equipmentLabels?.gymLabel??selected.gymId)&&
                        host.querySelector('[data-performance-equipment-ids]')?.textContent===selected.gymId+' / '+selected.equipmentInstanceId+' / '+selected.attachmentId+' · '+selected.unit,
                        'exact current registry performance labels and original IDs');
                    check(same(snapshot.scope,{exerciseId:selected.exerciseId,exerciseName:selected.exerciseName??EXERCISES.find(e=>e.id===selected.exerciseId)?.name,gymId:selected.gymId,equipmentInstanceId:selected.equipmentInstanceId,attachmentId:selected.attachmentId,unit:selected.unit})&&same(snapshot.coverage,{scope:chartSource.historyCoverage.scope,replayedWorkouts:chartSource.historyCoverage.replayedWorkouts,sourceArchiveIncluded:false}),'exact selected equipment and history coverage');
                    check(same(snapshot.records.map(r=>({metric:r.metric,rawValue:r.rawValue,completedAt:r.completedAt})),Object.entries(chartSource.records).map(([metric,r])=>({metric,rawValue:r.value,completedAt:r.completedAt})))&&snapshot.records.every(r=>same(Object.keys(r).sort(),['metric','rawValue','displayValue','completedAt'].sort())),'actual records and field allowlist');
                    check(snapshot.estimatedStrength.available===chartSource.strengthEvidenceTotal&&snapshot.estimatedStrength.exported===evidence.length&&same(snapshot.estimatedStrength.exposures,evidence.map(p=>({completedAt:p.completedAt,estimated1RM:p.estimated1RM/100,unit:selected.unit})))&&snapshot.improvements.available===chartSource.eventTotal&&snapshot.improvements.exported===chartSource.events.length&&same(snapshot.improvements.events.map(e=>({metric:e.metric,previousRaw:e.previousRaw,valueRaw:e.valueRaw,completedAt:e.completedAt})),chartSource.events.map(e=>({metric:e.metric,previousRaw:e.previous,valueRaw:e.value,completedAt:e.completedAt}))), 'exact available estimates and improvements despite chart window');
                    check(same(after,await store.read()),'export preparation and Blob read do not mutate workspace');
                    (await wait(()=>button('Discard performance export'),'discard scoped export')).click();
                    await wait(()=>!host.querySelector('[data-performance-export-ready]'),'discard hides prepared export');
                    (await wait(()=>button('Prepare performance export'),'prepare before scope switch')).click();
                    await wait(()=>host.querySelector('[data-performance-export-ready] a[download]'),'second export prepared');
                    const otherScope=recentScopes.scopes.find(s=>s.id!==chartScope)?.id;
                    check(!!otherScope,'distinct exact scope for export isolation');
                    await selectChartScope(otherScope);
                    await wait(()=>!host.querySelector('[data-performance-export-ready]'),'changing exact equipment invalidates export');
                    await selectChartScope(chartScope);
                    check(!host.querySelector('[data-performance-export-ready]')&&same(after,await store.read()),'return to original scope does not restore old export');
                    // Use the actual controller-backed chart point to open its
                    // completed workout, not an inferred date or exercise match.
                    {
                        const chartNow=await wait(()=>host.querySelector('[data-strength-evidence-chart]'),'reopened exact strength chart');
                        const chosen=evidence[0];
                        chooseChart(chartNow.querySelector('[data-strength-chart-inspect]'),chosen.workoutId);
                        const sourceAction=await wait(()=>host.querySelector('[data-strength-source-workout="'+chosen.workoutId+'"]:not(:disabled)'),'exact chosen exposure source');
                        sourceAction.click();
                        const sourceHistory=await controller.readHistory({filter:{workoutId:chosen.workoutId,exerciseId:selected.exerciseId,equipmentScope:chartScope}});
                        check(sourceHistory.status==='training_history_ready'&&sourceHistory.workouts.length===1&&sourceHistory.workouts[0].workoutId===chosen.workoutId,'actual authoritative exact source workout');
                        await wait(()=>host.querySelector('[data-history-exact-workout="'+chosen.workoutId+'"]')&&host.querySelector('[data-history-match-count="1"]')&&host.querySelector('main')?.getAttribute('aria-busy')==='false','exact chart source History route');
                        const workout=host.querySelector('[data-history-workout="'+chosen.workoutId+'"]');
                        const actualRows=[...workout.querySelectorAll('[data-history-row]')].map(r=>r.dataset.historyRow);
                        const matchingSourceRows=sourceHistory.workouts[0].rows.filter(r=>r.status==='performed'&&r.kind==='working'&&r.actual?.unit===selected.unit&&['exerciseId','gymId','equipmentInstanceId','attachmentId'].every(k=>r.identity[k]===selected[k]));
                        check(same(actualRows,sourceHistory.workouts[0].rows.map(r=>r.id))&&matchingSourceRows.length>0&&
                            host.querySelector('[data-training-history]')?.dataset.historyAppliedEquipmentScope===chartScope&&
                            same([...workout.querySelectorAll('[data-history-matching-row]')].map(r=>r.dataset.historyMatchingRow),matchingSourceRows.map(r=>r.id)),
                            'all exact source rows and matching performed equipment retained and selected');
                        check(same(after,await store.read()),'chart source inspection is read only');
                        (await wait(()=>button('Return to selected performance'),'return to exact performance scope')).click();
                        await wait(()=>host.querySelector('[data-rewrite-page="Progress"]')&&host.querySelector('[data-performance-scope]:not(:disabled)')?.value===chartScope&&host.querySelector('[data-performance-metric]'),'exact performance scope restored');
                        check(same([...host.querySelectorAll('[data-performance-metric]')].map(e=>e.textContent),chartRecordTexts)&&!host.querySelector('[data-performance-export-ready]')&&same(after,await store.read()),'return preserves authoritative records without restoring stale export');
                        (await wait(()=>button('Open matching workout history'),'direct exact performance history')).click();
                        const allMatching=await controller.readHistory({filter:{exerciseId:selected.exerciseId,equipmentScope:chartScope}});
                        check(allMatching.status==='training_history_ready'&&allMatching.total>=1,'authoritative scoped workout history');
                        await wait(()=>host.querySelector('[data-training-history]')?.dataset.historyAppliedEquipmentScope===chartScope&&
                            host.querySelector('[data-history-match-count]')?.dataset.historyMatchCount===String(allMatching.total)&&
                            host.querySelector('main')?.getAttribute('aria-busy')==='false','direct matching history scope');
                        check(!host.querySelector('[data-history-exact-workout]')&&same([...host.querySelectorAll('[data-history-workout]')].map(n=>n.dataset.historyWorkout),allMatching.workouts.map(w=>w.workoutId))&&same(after,await store.read()),'matching scope retains all actual visits and immutable history');
                        (await wait(()=>button('Return to selected performance'),'return from all matching workouts')).click();
                        await wait(()=>host.querySelector('[data-rewrite-page="Progress"]')&&host.querySelector('[data-performance-scope]:not(:disabled)')?.value===chartScope&&host.querySelector('[data-performance-metric]'),'exact performance scope restored again');
                        check(same([...host.querySelectorAll('[data-performance-metric]')].map(e=>e.textContent),chartRecordTexts)&&same(after,await store.read()),'direct history return preserves records');
                        libraryDoseEvidence.performanceSourceWorkout={actual:true,exactWorkout:true,allRows:true,exactEquipment:true,scopeRestored:true,recordsPreserved:true,readOnly:true,exactSetHighlights:true,directScopeHistory:true,currentEquipmentLabels:true};
                        console.log('M3E_PERFORMANCE_EXACT_HISTORY',JSON.stringify(libraryDoseEvidence.performanceSourceWorkout));
                    }
                    if(chartScope!==flexScope)await selectChartScope(flexScope);
                    libraryDoseEvidence.scopedPerformanceExport={actualBlob:true,exactScope:true,rawRecords:true,exactAvailableEstimates:true,exactImprovements:true,coverage:true,privacyAllowlist:true,chartWindowIndependent:true,discard:true,scopeInvalidation:true,readOnly:true};
                }
                libraryDoseEvidence.strengthChart={actualExposures:evidence.length,exactValues:true,inspection:true,latestWindow:true,allRestored:true,scopePreserved:true,readOnly:true};
                console.log('M3E_STRENGTH_CHART_INSPECTION',JSON.stringify(libraryDoseEvidence.strengthChart));
                // Actual original preference bytes; no synthetic workout or
                // chart record. Unknown original IDs remain explicit.
                const pinAPI=await import('/modules/original-you-settings.js');
                const fake=new Map([[pinAPI.ORIGINAL_CHART_PIN_KEY,JSON.stringify(['db_curl','retired-chart-id'])]]);
                const fakeStorage={getItem:key=>fake.get(key)??null,setItem:(key,value)=>fake.set(key,value)};
                const oldPins=pinAPI.readChartPins(fakeStorage);
                check(oldPins.ready&&same(oldPins.original,['db_curl','retired-chart-id'])&&oldPins.raw===null,'original chart pin identity and order');
                check(!pinAPI.saveChartPins(['db_curl','db_curl'],null,fakeStorage).persisted,'duplicate chart pins refused');
                check(pinAPI.saveChartPins(oldPins.original,null,fakeStorage).persisted&&fake.get(pinAPI.ORIGINAL_CHART_PIN_KEY)===JSON.stringify(oldPins.original),'explicit chart copy preserves original bytes');
                check(!pinAPI.saveChartPins([],null,fakeStorage).persisted,'stale chart preference write refused');
                const originalPinRaw=localStorage.getItem(pinAPI.ORIGINAL_CHART_PIN_KEY),rewritePinRaw=localStorage.getItem(pinAPI.REWRITE_CHART_PIN_KEY);
                try{
                    const ids=[...new Set(recentScopes.scopes.map(s=>s.exerciseId))];
                    const other=ids.find(id=>id!=='db_curl');check(!!other,'distinct verified chart movement fixture');
                    const legacyPins=[other,'retired-chart-id','db_curl'];
                    localStorage.setItem(pinAPI.ORIGINAL_CHART_PIN_KEY,JSON.stringify(legacyPins));localStorage.removeItem(pinAPI.REWRITE_CHART_PIN_KEY);
                    await (await import('/rewrite-engine/browser-ui-navigation-pilot.mjs')).navigateTrainingPage(document,'Exercises');
                    await (await import('/rewrite-engine/browser-ui-navigation-pilot.mjs')).navigateTrainingPage(document,'Lifts');
                    const pins=await wait(()=>host.querySelector('[data-chart-pin-order]'),'actual chart order panel');pins.open=true;
                    (await wait(()=>button('Copy original chart pins to draft'),'copy original chart pins')).click();
                    await wait(()=>same([...pins.querySelectorAll('[data-chart-pin-row]')].map(e=>e.dataset.chartPinRow),legacyPins),'original chart order and unmatched reference retained in draft');
                    check(localStorage.getItem(pinAPI.REWRITE_CHART_PIN_KEY)===null&&same(after,await store.read()),'chart copy draft read-only');
                    (await wait(()=>button('Discard chart order draft'),'discard chart order')).click();
                    await wait(()=>!pins.querySelector('[data-chart-pin-row]'),'discard restores saved empty order');
                    (await wait(()=>button('Copy original chart pins to draft'),'copy chart pins again')).click();
                    (await wait(()=>button('Move retired-chart-id (no verified history) down'),'move original unknown chart pin')).click();
                    const expectedPins=[other,'db_curl','retired-chart-id'];
                    await wait(()=>same([...pins.querySelectorAll('[data-chart-pin-row]')].map(e=>e.dataset.chartPinRow),expectedPins),'chart pin reorder');
                    (await wait(()=>button('Save chart order'),'save chart order')).click();
                    await wait(()=>localStorage.getItem(pinAPI.REWRITE_CHART_PIN_KEY)===JSON.stringify(expectedPins),'chart order saved separately');
                    const order=await wait(()=>host.querySelector('[data-performance-scope-order]:not(:disabled)'),'chart order choice');
                    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(order,'pinned');order.dispatchEvent(new Event('change',{bubbles:true}));
                    const expectedScopes=[...recentScopes.scopes].sort((a,b)=>{const rank=id=>expectedPins.includes(id)?expectedPins.indexOf(id):Infinity;return rank(a.exerciseId)===rank(b.exerciseId)?0:rank(a.exerciseId)<rank(b.exerciseId)?-1:1;}).map(s=>s.id);
                    await wait(()=>same([...host.querySelectorAll('[data-performance-scope] option')].filter(o=>o.value).map(o=>o.value),expectedScopes),'pinned ordering preserves all exact equipment scopes');
                    await (await import('/rewrite-engine/browser-ui-navigation-pilot.mjs')).navigateTrainingPage(document,'Exercises');
                    await (await import('/rewrite-engine/browser-ui-navigation-pilot.mjs')).navigateTrainingPage(document,'Lifts');
                    await wait(()=>same([...host.querySelectorAll('[data-chart-pin-row]')].map(e=>e.dataset.chartPinRow),expectedPins),'saved chart order remount');
                    check(localStorage.getItem(pinAPI.ORIGINAL_CHART_PIN_KEY)===JSON.stringify(legacyPins)&&same(after,await store.read()),'chart order never writes original or training workspace');
                    libraryDoseEvidence.chartPins={original:true,unknownRetained:true,draft:true,discard:true,reorder:true,saved:true,exactScopes:true,remount:true,readOnlyWorkspace:true};
                }finally{
                    if(originalPinRaw===null)localStorage.removeItem(pinAPI.ORIGINAL_CHART_PIN_KEY);else localStorage.setItem(pinAPI.ORIGINAL_CHART_PIN_KEY,originalPinRaw);
                    if(rewritePinRaw===null)localStorage.removeItem(pinAPI.REWRITE_CHART_PIN_KEY);else localStorage.setItem(pinAPI.REWRITE_CHART_PIN_KEY,rewritePinRaw);
                }
                const searchFor=async(query,result)=>{
                    (await wait(()=>host.querySelector('button[aria-label="Search"]:not(:disabled)'),'global search header action')).click();
                    const field=await wait(()=>host.querySelector('[aria-label="Search exercises, programs, settings and app destinations"]'),'actual global search field');
                    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(field,query);field.dispatchEvent(new Event('input',{bubbles:true}));
                    return wait(()=>[...host.querySelectorAll('[data-search-result]')].find(e=>e.dataset.searchResult===result),'global search exact '+result);
                };
                (await searchFor('appearance','settings:appearance')).click();
                await wait(()=>host.querySelector('[data-rewrite-appearance]')&&!host.querySelector('[data-search-result]'),'search opens actual Settings detail');
                check(same(after,await store.read()),'search Settings navigation read only');
                (await searchFor('db_curl','exercises:db_curl')).click();
                await wait(()=>host.querySelector('[data-library-exercise-detail="db_curl"]'),'search opens exact exercise detail');
                check(same(after,await store.read()),'search exercise navigation read only');
                (await searchFor('Training history','places:History')).click();
                await wait(()=>host.querySelector('main[data-rewrite-page="History"][aria-busy="false"]'),'search opens actual History');
                check(same(after,await store.read()),'search History navigation read only');
                check(!!selectedPlan,'global search current program fixture');
                (await searchFor(selectedPlan.id,'programs:'+selectedPlan.id)).click();
                await wait(()=>host.querySelector('main[data-rewrite-page="Program"][aria-busy="false"]'),'current program result opens Program');
                check(same(after,await store.read()),'current program search does not mutate selection or history');
                const anotherPlan=after.plans.find(p=>p.id!==selectedPlan.id);
                check(!!anotherPlan,'global search has another saved program fixture');
                (await searchFor(anotherPlan.id,'programs:'+anotherPlan.id)).click();
                await wait(()=>host.querySelector('main[data-rewrite-page="Plan"]')&&host.querySelector('[data-library-exact-search]')?.dataset.libraryExactSearch===anotherPlan.id&&same([...host.querySelectorAll('[data-library-plan]')].map(e=>e.dataset.libraryPlan),[anotherPlan.id]),'other program search exact library result');
                check(same(after,await store.read()),'search result never silently switches saved program');
                (await wait(()=>button('Clear search'),'clear exact program search')).click();
                await wait(()=>!host.querySelector('[data-library-exact-search]')&&host.querySelectorAll('[data-library-plan]').length===after.plans.length,'clear exact search restores all programs');
                check(same(after,await store.read()),'clear program result read only');
                const workoutIndex=await controller.readWorkoutSearch({timeZone:Intl.DateTimeFormat().resolvedOptions().timeZone});
                check(workoutIndex.status==='workout_search_ready'&&workoutIndex.complete&&workoutIndex.total===after.finishedWorkouts.length&&workoutIndex.workouts.every(w=>after.finishedWorkouts.some(s=>s.workoutId===w.workoutId&&s.finishedAt===w.finishedAt)),'verified exact workout discovery index');
                const searchWorkout=workoutIndex.workouts.at(-1);
                check(!!searchWorkout,'actual finished workout search fixture');
                (await searchFor(searchWorkout.workoutId,'workouts:'+searchWorkout.workoutId)).click();
                await wait(()=>host.querySelector('main[data-rewrite-page="History"][aria-busy="false"]')&&host.querySelector('[data-history-exact-workout]')?.dataset.historyExactWorkout===searchWorkout.workoutId&&same([...host.querySelectorAll('[data-history-workout]')].map(e=>e.dataset.historyWorkout),[searchWorkout.workoutId]),'search opens exact verified completed workout');
                const exactSearchHistory=await controller.readHistory({filter:{workoutId:searchWorkout.workoutId}});
                check(exactSearchHistory.total===1&&exactSearchHistory.workouts[0].workoutId===searchWorkout.workoutId&&same(after,await store.read()),'exact selected workout replay and immutable source');
                const exportPanel=await wait(()=>host.querySelector('[data-history-export]'),'actual workout export');
                exportPanel.open=true;
                (await wait(()=>button('Prepare workout export'),'prepare exact workout export')).click();
                const download=await wait(()=>exportPanel.querySelector('a[download="pursuit-iron-workout.json"]'),'actual workout JSON Blob');
                const blob=await (await fetch(download.href)).blob(),exportedWorkout=JSON.parse(await blob.text()),sourceWorkout=exactSearchHistory.workouts[0];
                const exactValues=t=>t?{load:t.load??null,unit:t.unit??null,reps:t.reps??null,rir:t.rir??null}:null;
                check(blob.type==='application/json'&&same(Object.keys(exportedWorkout).sort(),['schemaVersion','source','workoutId','planId','dayId','finishedAt','rows'].sort())&&exportedWorkout.schemaVersion===1&&exportedWorkout.source==='verified_replayed_workout'&&exportedWorkout.workoutId===sourceWorkout.workoutId&&exportedWorkout.planId===sourceWorkout.planId&&exportedWorkout.dayId===sourceWorkout.dayId&&exportedWorkout.finishedAt===sourceWorkout.finishedAt,'single exact workout export metadata and privacy allowlist');
                check(same(exportedWorkout.rows,sourceWorkout.rows.map(r=>({rowId:r.id,exerciseId:r.identity.exerciseId,slotId:r.identity.slotId,gymId:r.identity.gymId,equipmentInstanceId:r.identity.equipmentInstanceId,attachmentId:r.identity.attachmentId,kind:r.kind,position:r.position??null,status:r.status,supplemental:r.manualSupplementalSet===true,manualAmplifier:r.manualAmplifier===true,techniqueType:r.techniqueType??null,stage:r.stage??null,issued:exactValues(r.issuedTarget),actual:r.status==='performed'?exactValues(r.actual):null}))),'exact issued and actual recorded row allowlist');
                (await wait(()=>button('Discard workout export'),'discard exact export')).click();
                await wait(()=>!exportPanel.querySelector('a[download]'),'discard removes download');
                check(same(after,await store.read()),'workout export and discard immutable workspace');
                libraryDoseEvidence.workoutExport={actualBlob:true,exactWorkout:true,exactRows:exportedWorkout.rows.length,allowlist:true,discard:true,readOnly:true};
                console.log('M3E_VERIFIED_WORKOUT_EXPORT',JSON.stringify(libraryDoseEvidence.workoutExport));
                check((await controller.readHistory({filter:{workoutId:'unknown-workout-search-id'}})).reason==='HISTORY_WORKOUT_UNAVAILABLE','unknown exact history ID refused');
                (await wait(()=>button('Show all completed workouts'),'clear exact workout search')).click();
                await wait(()=>!host.querySelector('[data-history-exact-workout]')&&host.querySelector('[data-history-match-count]')?.dataset.historyMatchCount===String(after.finishedWorkouts.length),'clear workout search restores full history');
                check(same(after,await store.read()),'clear exact workout search read only');
                libraryDoseEvidence.globalSearch={actualHeader:true,settings:true,exactExercise:true,historyRoute:true,currentProgram:true,exactOtherProgram:true,clear:true,readOnly:true,completedWorkout:true,exactReplay:true,unknownRefused:true,allHistoryRestored:true,indexed:workoutIndex.workouts.length};
                console.log('M3E_GLOBAL_SEARCH',JSON.stringify(libraryDoseEvidence.globalSearch));
                // Actual Volume route: same controller clock and exact non-additive ledgers.
                await (await import('/rewrite-engine/browser-ui-navigation-pilot.mjs')).navigateTrainingPage(document,'Volume');
                const expectedVolume=(await controller.readPerformanceDashboard({volumeAsOf:Date.parse('2027-01-13T15:00Z'),catalog:EXERCISES})).loggedVolume;
                check(expectedVolume?.status==='ready'&&expectedVolume.workingSets>0&&expectedVolume.direct.length>0&&expectedVolume.credited.length>0,'actual logged volume fixture has both ledgers');
                const volumePanel=await wait(()=>host.querySelector('[data-logged-volume]'),'actual logged volume');
                const volumeRows=id=>[...volumePanel.querySelectorAll('[data-volume-group="'+id+'"] [data-volume-row]')].map(e=>({id:e.dataset.volumeRow,sets:Number(e.dataset.volumeSets)}));
                const exactRows=rows=>rows.map(r=>({id:r.id,sets:r.sets})).sort((a,b)=>a.id.localeCompare(b.id));
                const sortId=rows=>[...rows].sort((a,b)=>a.id.localeCompare(b.id));
                check(Number(volumePanel.dataset.loggedVolume)===expectedVolume.workingSets&&same(sortId(volumeRows('direct')),exactRows(expectedVolume.direct))&&same(sortId(volumeRows('credited')),exactRows(expectedVolume.credited)),'exact authoritative volume ledgers');
                const chooseVolume=(selector,value)=>{const el=volumePanel.querySelector(selector);Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(el,value);el.dispatchEvent(new Event('change',{bubbles:true}));};
                chooseVolume('[data-volume-measurement]','direct');
                await wait(()=>!volumePanel.querySelector('[data-volume-group="credited"]')&&same(sortId(volumeRows('direct')),exactRows(expectedVolume.direct)),'direct-only exact rows');
                chooseVolume('[data-volume-order]','name');
                await wait(()=>{const labels=[...volumePanel.querySelectorAll('[data-volume-row] .wpb-volume-label')].map(e=>e.textContent);return labels.length===expectedVolume.direct.length&&labels.every((v,i)=>i===0||labels[i-1].localeCompare(v)<=0);},'actual muscle name order');
                const volumeSearch=volumePanel.querySelector('[data-volume-search]');
                const typeVolume=value=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(volumeSearch,value);volumeSearch.dispatchEvent(new Event('input',{bubbles:true}));};
                typeVolume('no-match-muscle-987654321');
                await wait(()=>volumeRows('direct').length===0&&volumePanel.textContent.includes('No muscles match this search.'),'volume empty filter');
                typeVolume('');
                chooseVolume('[data-volume-measurement]','credited');
                await wait(()=>!volumePanel.querySelector('[data-volume-group="direct"]')&&same(sortId(volumeRows('credited')),exactRows(expectedVolume.credited)),'credited-only exact rows');
                chooseVolume('[data-volume-measurement]','both');
                chooseVolume('[data-volume-order]','dose');
                await wait(()=>same(sortId(volumeRows('direct')),exactRows(expectedVolume.direct))&&same(sortId(volumeRows('credited')),exactRows(expectedVolume.credited)),'both volume groups restored');
                check(Number(volumePanel.dataset.loggedVolume)===expectedVolume.workingSets&&same(after,await store.read()),'volume filters and sort never write workspace or change period total');
                libraryDoseEvidence.volumeInspection={actual:true,workingSets:expectedVolume.workingSets,exactDirect:true,exactCredited:true,measurementFilter:true,nameOrder:true,emptySearch:true,restored:true,readOnly:true};
                console.log('M3E_LOGGED_VOLUME_INSPECTION',JSON.stringify(libraryDoseEvidence.volumeInspection));
                await (await import('/rewrite-engine/browser-ui-navigation-pilot.mjs')).navigateTrainingPage(document,'Exercises');
                const favoriteFilter=await wait(()=>host.querySelector('[data-library-saved-filters] select:not(:disabled)'),'favorite list filter');
                Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(favoriteFilter,'all');favoriteFilter.dispatchEvent(new Event('change',{bubbles:true}));
                (await wait(()=>host.querySelector('[data-exercise-id="db_curl"]'),'favorite exercise')).click();
                const favoriteState=value=>host.querySelector('[data-exercise-favorite="db_curl"]')?.dataset.favorited===String(value)&&host.querySelector('main')?.getAttribute('aria-busy')==='false';
                await wait(()=>favoriteState(false),'initial not favorite');
                (await wait(()=>button('Add to favorites'),'review favorite addition')).click();
                await wait(()=>host.querySelector('[data-exercise-favorite-review]'),'favorite reviewed');
                check(same(after,await store.read()),'favorite review read only');
                (await wait(()=>button('Cancel favorite change'),'cancel favorite review')).click();
                await wait(()=>favoriteState(false)&&!host.querySelector('[data-exercise-favorite-review]'),'favorite cancelled');
                check(same(after,await store.read()),'favorite cancellation read only');
                (await wait(()=>button('Add to favorites'),'review favorite again')).click();
                (await wait(()=>button('Confirm favorite change'),'confirm favorite')).click();
                await wait(()=>favoriteState(true),'favorite saved');
                const starred=await store.read(),star=starred.profileEvents.at(-1);
                check(starred.revision===after.revision+1&&star.type==='exercise_favorite'&&same(star.value,{exerciseId:'db_curl',favorite:true})&&same(protectedWorkspace(after),protectedWorkspace(starred)),'favorite journal and protected workspace');
                (await wait(()=>button('Back to exercises'),'back to favorite list')).click();
                const starFilter=await wait(()=>host.querySelector('[data-library-saved-filters] select:not(:disabled)'),'favorite filter remounted');
                Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(starFilter,'favorites');starFilter.dispatchEvent(new Event('change',{bubbles:true}));
                await wait(()=>same([...host.querySelectorAll('[data-exercise-id]')].map(e=>e.dataset.exerciseId),['db_curl']),'exact favorite filter');
                check(same(starred,await store.read()),'favorite filter read only');
                (await wait(()=>host.querySelector('[data-exercise-id="db_curl"]'),'favorite detail remount')).click();
                await wait(()=>favoriteState(true),'favorite retained after detail remount');
                await (await import('/rewrite-engine/browser-ui-navigation-pilot.mjs')).navigateTrainingPage(document,'Lifts');
                const liftSelect=await wait(()=>host.querySelector('[data-performance-scope]:not(:disabled)'),'Lifts exact equipment histories');
                Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(liftSelect,flexScope);liftSelect.dispatchEvent(new Event('change',{bubbles:true}));
                await wait(()=>host.querySelector('[data-performance-favorite="db_curl"]')?.dataset.favorited==='true'&&host.querySelector('main')?.getAttribute('aria-busy')==='false','shared favorite in Lifts');
                const liftRecords=[...host.querySelectorAll('[data-performance-metric]')].map(e=>e.textContent);
                const only=await wait(()=>host.querySelector('[data-performance-favorites-only]:not(:disabled)'),'favorite histories filter');
                only.click();
                const favoriteScopes=(await controller.readPerformanceDashboard({scope:flexScope})).scopes.filter(s=>s.exerciseId==='db_curl').map(s=>s.id);
                await wait(()=>same([...host.querySelectorAll('[data-performance-scope] option')].filter(o=>o.value).map(o=>o.value),favoriteScopes),'all exact favorite equipment scopes retained');
                check(same(starred,await store.read())&&host.querySelector('[data-performance-scope]').value===flexScope&&same(liftRecords,[...host.querySelectorAll('[data-performance-metric]')].map(e=>e.textContent)),'favorite scope filter read-only and exact records retained');
                (await wait(()=>button('Remove from favorites'),'review removal in Lifts')).click();await wait(()=>host.querySelector('[data-performance-favorite-review]'),'Lifts review');
                check(same(starred,await store.read()),'Lifts favorite review read-only');
                (await wait(()=>button('Cancel favorite change'),'cancel Lifts review')).click();await wait(()=>!host.querySelector('[data-performance-favorite-review]'),'cancel Lifts review complete');
                check(same(starred,await store.read()),'Lifts cancellation read-only');
                (await wait(()=>button('Remove from favorites'),'review Lifts removal again')).click();
                (await wait(()=>button('Confirm favorite change'),'confirm Lifts removal')).click();
                await wait(()=>host.querySelector('[data-performance-favorite="db_curl"]')?.dataset.favorited==='false'&&host.querySelector('main')?.getAttribute('aria-busy')==='false','Lifts removal saved');
                const liftUnstarred=await store.read(),liftEvent=liftUnstarred.profileEvents.at(-1);
                check(liftEvent.previousEventId===star.id&&same(liftEvent.value,{exerciseId:'db_curl',favorite:false})&&same(protectedWorkspace(starred),protectedWorkspace(liftUnstarred)),'Lifts removal exact lineage and protected workspace');
                await wait(()=>host.querySelector('[data-performance-search-count="0"]')&&host.querySelector('[data-retained-performance-scope]')?.dataset.retainedPerformanceScope===flexScope,'selected history retained after unfavorite');
                check(same(liftRecords,[...host.querySelectorAll('[data-performance-metric]')].map(e=>e.textContent)),'unfavorite does not change performance records');
                libraryDoseEvidence.liftFavorites={shared:true,exactScopes:true,filter:true,review:true,cancel:true,confirmed:true,retainedSelection:true,immutableRecords:true,lineage:true};
                await (await import('/rewrite-engine/browser-ui-navigation-pilot.mjs')).navigateTrainingPage(document,'Exercises');
                (await wait(()=>host.querySelector('[data-exercise-id="db_curl"]'),'return to exercise after Lifts removal')).click();
                await wait(()=>favoriteState(false),'Lifts removal reflected in Exercises');
                // Restore the favorite explicitly, so the existing independent
                // exercise-library removal/cold-replay proof still runs.
                (await wait(()=>button('Add to favorites'),'review restore shared favorite')).click();
                (await wait(()=>button('Confirm favorite change'),'confirm shared favorite restore')).click();
                await wait(()=>favoriteState(true),'shared favorite restored');
                const restarred=await store.read(),restar=restarred.profileEvents.at(-1);
                check(restar.previousEventId===liftEvent.id&&same(protectedWorkspace(liftUnstarred),protectedWorkspace(restarred)),'shared favorite restoration lineage');
                // The Exercises root was remounted after navigating to Lifts;
                // explicitly reselect Favorites before testing its empty state.
                (await wait(()=>button('Back to exercises'),'back to restored favorite list')).click();
                const restoredFilter=await wait(()=>host.querySelector('[data-library-saved-filters] select:not(:disabled)'),'restored library filter');
                Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(restoredFilter,'favorites');
                restoredFilter.dispatchEvent(new Event('change',{bubbles:true}));
                await wait(()=>same([...host.querySelectorAll('[data-exercise-id]')].map(e=>e.dataset.exerciseId),['db_curl']),'restored exact favorite filter');
                (await wait(()=>host.querySelector('[data-exercise-id="db_curl"]'),'open restored favorite from filtered list')).click();
                await wait(()=>favoriteState(true),'restored favorite visible in detail');
                (await wait(()=>button('Remove from favorites'),'review remove favorite')).click();
                (await wait(()=>button('Confirm favorite change'),'confirm favorite removal')).click();
                await wait(()=>favoriteState(false),'favorite removed');
                const unstarred=await store.read(),unstar=unstarred.profileEvents.at(-1);
                check(unstarred.revision===restarred.revision+1&&unstar.previousEventId===restar.id&&same(unstar.value,{exerciseId:'db_curl',favorite:false})&&same(protectedWorkspace(restarred),protectedWorkspace(unstarred)),'favorite removal retains exact journal lineage and protected workspace');
                (await wait(()=>button('Back to exercises'),'back to empty favorites')).click();
                await wait(()=>host.querySelector('[data-library-saved-filters] select')?.value==='favorites'&&!host.querySelector('[data-exercise-id]'),'empty favorites exact');
                check(same(unstarred,await store.read()),'favorite removal filter read only');
                after=unstarred;
                libraryDoseEvidence.favorites={review:true,cancel:true,save:true,filter:true,remount:true,remove:true,lineage:true,protectedWorkspace:true};
                console.log('M3E_EXERCISE_FAVORITES',JSON.stringify(libraryDoseEvidence.favorites));
                console.log('M3E_PROGRESS_EXACT_SCOPE_SEARCH',JSON.stringify({scopes:originalOptions.length,selectionPreserved:true,recordsPreserved:true,sourceUnchanged:true,recentScopeOrder:true}));
                w=after;
            }finally{root.unmount();host.remove();}
        }
        await reopen();
        if(libraryDoseEvidence?.favorites){
            const replayedFavorites=(await controller.readTrainingProfile(Date.parse('2027-01-19T15:00Z'))).exerciseFavorites;
            check(replayedFavorites?.some(x=>x.exerciseId==='db_curl'&&x.favorite===false&&x.eventId===w.profileEvents.at(-1).id),'cold reopen preserves exact favorite removal lineage');
            libraryDoseEvidence.favorites.coldReplay=true;
            console.log('M3E_EXERCISE_FAVORITES_COLD',JSON.stringify(libraryDoseEvidence.favorites));
        }
        // Save actual library setup fields, then exercise their cold-replayed
        // presentation during the existing real next-workout journey.
        {
            const before=await store.read(),date='2027-01-19',sample={timebaseId:'setup-cues',wallMs:Date.parse(date+'T14:30Z'),elapsedMs:0};
            const ui=createTrainingScreenSession(controller,{today:()=>date,clock:()=>sample,newId:()=> 'setup-ui-'+(++ids)});
            check((await ui.select('browser-flex')).status==='training_screen_ready','setup exercise program selected');
            const selected=await store.read();
            const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
            const wait=async(fn,msg)=>{const until=globalThis.performance.now()+8000;while(globalThis.performance.now()<until){const v=fn();if(v)return v;await new Promise(r=>setTimeout(r,20));}throw Error(msg+' '+host.textContent);};
            const button=title=>[...host.querySelectorAll('button')].find(b=>b.textContent.trim()===title&&!b.disabled);
            const fields=[{key:'seat',value:'4'},{key:'retired_field',value:'Keep exact marker'}];
            try{
                root.render(createElement(RewriteTrainingScreen,{session:ui}));
                await (await import('/rewrite-engine/browser-ui-navigation-pilot.mjs')).navigateTrainingPage(document,'Exercises');
                (await wait(()=>host.querySelector('[data-exercise-id="db_curl"]'),'exact setup exercise')).click();
                (await wait(()=>button('Edit setup cues'),'edit actual setup')).click();
                for(const [index,f] of fields.entries()){
                    (await wait(()=>button('Add setup field'),'add setup field')).click();
                    const inputs=await wait(()=>{const e=host.querySelector('[data-setup-field="'+index+'"]');return e?.querySelectorAll('input').length===2?e.querySelectorAll('input'):null;},'actual setup fields');
                    for(const [j,value] of [f.key,f.value].entries()){
                        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(inputs[j],value);inputs[j].dispatchEvent(new Event('input',{bubbles:true}));await new Promise(resolve=>requestAnimationFrame(resolve));
                    }
                }
                (await wait(()=>button('Review setup cues'),'review saved setup')).click();await wait(()=>host.querySelector('[data-setup-review]'),'setup review');
                check(same(selected,await store.read()),'setup review read-only');
                (await wait(()=>button('Confirm setup cues'),'confirm setup')).click();
                await wait(()=>host.querySelector('[data-saved-exercise-setup]')?.textContent.includes('Keep exact marker')&&host.querySelector('main')?.getAttribute('aria-busy')==='false','actual setup cues saved');
                const saved=await store.read(),event=saved.profileEvents.at(-1),protect=({revision,profileEvents,...rest})=>rest;
                check(event.type==='exercise_setup'&&same(event.value,{exerciseId:'db_curl',fields})&&saved.revision===selected.revision+1&&same(protect(saved),protect(selected)),'setup save changes only exact profile journal');
                w=saved;
            }finally{root.unmount();host.remove();}
            await reopen();
            const profile=await controller.readTrainingProfile(sample.wallMs);
            check(profile.exerciseSetups.some(e=>e.exerciseId==='db_curl'&&same(e.fields,fields)),'cold replay preserves saved setup cues');
        }
        // Replay the corrected weaker exposure, then earn each bounded
        // rep objective before entering the next available stock load.
        const correctedBaseline=structuredClone(w);
        for(const [index,date] of ['2027-01-19','2027-01-26','2027-02-02','2027-02-09','2027-02-16'].entries())
            await performFlex(index+2,date);
        check(setupWorkoutEvidence?.actualWorkout===true,'actual setup cue workout acceptance executed');
        libraryDoseEvidence.workoutSetup=setupWorkoutEvidence;
        const bridgePlan=w.plans.find(p=>p.id==='browser-flex'),bridgeRecords=await controller.reviewPerformance();
        check(bridgePlan.weeks.every(v=>v.status==='completed'&&v.sessions[0].exercises[0].prescription.reps.join(',')==='10,15')&&
            same(w.finishedWorkouts.slice(0,-5),correctedBaseline.finishedWorkouts)&&
            bridgeRecords.status==='performance_review'&&bridgeRecords.events.some(e=>e.workoutId==='browser-flex-5'&&e.metric==='heaviestLoad'&&e.scope===flexScope),
            'complete bridge returns to nominal range and preserves corrected history; actual new weight earns PR');
        // A reviewed myo-rep prescription with a different final actual
        // load from the first/top set and from the original issued target.
        for(const [ampType,ampDate,expectedLoads,firstRest] of [
            ['myo_reps','2027-02-23',[40,40,40],20],
            ['drop_set','2027-03-02',[30,22.5],10],
            ['lengthened_partials','2027-03-09',[40],0]
        ]){
        const ampPlanId='browser-amplifier-'+ampType,ampWorkoutId=ampPlanId+'-workout';
        const ampBefore=structuredClone(w),ampPrefs={focus:['triceps'],includeWarmups:false};
        const ampInput=structuredClone(pairInput);
        delete ampInput.allowSupersets;
        ampInput.equipment=['cable'];
        ampInput.athleteDoseBounds=ampInput.athleteDoseBounds.filter(t=>t.id==='direct.triceps');
        const ampPhase=ampInput.phases[0];
        delete ampPhase.pairs;
        ampPhase.id='amp-h';ampPhase.weeks=1;
        ampPhase.visits=ampPhase.visits.filter(v=>v.exerciseId==='overhead_cable_triceps').map(v=>({...v,
            techniqueType:ampType,techniquePhase:'hypertrophy_accumulation',techniqueExperience:'advanced',techniqueSource:'authored'}));
        ampPhase.minimumWorkingSets=ampPhase.maximumWorkingSets=3;
        ampPhase.minimumPreviousDoseRatios=ampPhase.minimumPreviousDoseRatios.filter(t=>t.id==='direct.triceps');
        const ampReview=await controller.reviewPlan({operation:'create_program',expectedWorkspaceRevision:w.revision,
            targetPolicyVersion:'rewrite-v1',newPlanId:ampPlanId,preferences:ampPrefs,
            construction:{kind:'explicit',preferences:ampPrefs,input:ampInput},calendar:{}});
        check(ampReview.status==='operation_review',JSON.stringify(ampReview));
        check((await controller.acceptPlan(ampReview,approved(ampReview),'browser-amp-create-'+ampType)).status==='transaction_committed','amplifier plan committed');
        const ampWall=Date.parse(ampDate+'T15:00Z');
        let ampSample={timebaseId:'amp-a',wallMs:ampWall,elapsedMs:0};
        const ampUI=()=>createTrainingScreenSession(controller,{today:()=>ampDate,clock:()=>ampSample,newId:()=> 'amp-ui-'+(++ids)});
        let ampSession=ampUI();
        check((await ampSession.select(ampPlanId)).status==='training_screen_ready','amplifier plan selected');
        const ampSaved=await store.read(),ampPlan=ampSaved.plans.find(p=>p.id===ampPlanId);
        const ampVisit=ampPlan.weeks[0].sessions[0].exercises[0],ampNext=calendarToday(ampPlan,ampDate).next;
        const ampStart={expectedWorkspaceRevision:ampSaved.revision,expectedPlanRevision:ampPlan.revision,
            planId:ampPlan.id,sessionId:ampNext.id,workoutId:ampWorkoutId,today:ampDate,issuedAt:ampWall,clockSample:ampSample,
            equipment:[{slotId:ampVisit.slotId,gymId:'g',equipmentInstanceId:'amp-cable-'+ampType,attachmentId:'none',
                inventory:{kind:'grid',unit:'lb',minimum:10,maximum:100,increment:2.5},calibrationLoad:50}]};
        const ampPreview=await controller.reviewStart(ampStart);
        check(ampPreview.status==='workout_start_review'&&ampPreview.issuance.exercises[0].technique?.protocol.type===ampType,
            JSON.stringify(ampPreview));
        check((await controller.start(ampStart)).status==='training_ready','amplifier workout issued');
        const host=document.createElement('div');document.body.append(host);
        let root=createRoot(host);
        const wait=async(fn,msg)=>{const until=globalThis.performance.now()+8000;
            while(globalThis.performance.now()<until){const v=fn();if(v)return v;await new Promise(r=>setTimeout(r,20));}
            throw Error(msg+' '+host.textContent);};
        const rowEl=id=>[...host.querySelectorAll('[data-row-id]')].find(e=>e.dataset.rowId===id);
        const button=title=>[...host.querySelectorAll('button')].find(b=>b.textContent===title&&!b.disabled);
        const advance=ms=>{ampSample={...ampSample,wallMs:ampSample.wallMs+ms,elapsedMs:ampSample.elapsedMs+ms};};
        const log=async(row,load,reps,rir)=>{
            const form=await wait(()=>rowEl(row.id)?.dataset.rowStatus==='pending'&&rowEl(row.id).querySelector('form button[type=submit]:not(:disabled)')?.form,'amplifier row ready');
            if(load!==undefined)form.elements.load.value=String(load);
            form.elements.reps.value=String(reps);form.elements.rir.value=String(rir);
            advance(row.kind==='extension'?30000:180000);form.requestSubmit();
            await wait(()=>rowEl(row.id)?.dataset.rowStatus==='performed','amplifier actual persisted');
            return store.read();
        };
        try{
            root.render(createElement(RewriteTrainingScreen,{session:ampSession}));
            for(const [i,row] of ampPreview.rows.entries()){
                w=await log(row,i===2?40:50,12,1);
                if(i<2)check(!w.activeWorkout.rows.some(r=>r.kind==='extension'),'no early amplifier trigger');
            }
            const base=w.activeWorkout.rows.filter(r=>r.kind==='working').at(-1);
            const extensions=w.activeWorkout.rows.filter(r=>r.kind==='extension');
            check(base.actual.load===40&&base.issuedTarget.load===50&&same(extensions.map(r=>r.issuedTarget.load),expectedLoads)&&
                extensions.every(r=>r.baseRowId===base.id),
                ampType+' uses final actual working load rather than top or issued load');
            await wait(()=>rowEl(extensions[0].id)?.querySelector('form'),'first extension controls');
            check(rowEl(extensions[0].id).querySelector('[data-extension-base]')?.textContent.includes('40 lb'),
                'amplifier displays the actual final working load basis');
            check((extensions.length===1||!rowEl(extensions[1].id)?.querySelector('form')&&rowEl(extensions[1].id)?.querySelector('[data-extension-order-blocked]'))&&
                !rowEl(base.id)?.querySelector('form'),'later stages and base actual edits protected');
            check(firstRest===0?w.activeWorkout.timer===null:w.activeWorkout.timer.deadline-w.activeWorkout.lastEventAt===firstRest*1000,
                'exact first extension rest');
            if(ampType==='lengthened_partials')check(extensions[0].issuedTarget.rangeOfMotion==='lengthened_partial','lengthened partial movement range retained');
            if(ampType==='myo_reps'){
            const ampClockSnapshot=structuredClone(w);
            root.unmount();root=null;
            await reopen();
            ampSample={timebaseId:'amp-b',wallMs:ampSample.wallMs+600000,elapsedMs:0};
            ampSession=ampUI();root=createRoot(host);root.render(createElement(RewriteTrainingScreen,{session:ampSession}));
            (await wait(()=>button('Restart remaining rest'),'amplifier clock recovery')).click();
            await wait(()=>!button('Restart remaining rest')&&host.querySelector('[data-rest-timer]')?.textContent.includes('seconds remaining'),'extension rest recovered');
            w=await store.read();
            check(same(w.activeWorkout.rows,ampClockSnapshot.activeWorkout.rows)&&
                w.activeWorkout.timer.deadline-w.activeWorkout.lastEventAt===20000,'recovery preserves extension rows and remaining rest');
            }
            for(const r of extensions)w=await log(r,undefined,r.issuedTarget.repRange[0]+1,0);
            (await wait(()=>button('Finish workout'),'finish amplifier workout')).click();
            await wait(()=>host.querySelector('[data-workout-completion]'),'amplifier completion committed');
            w=await store.read();
            check(!w.activeWorkout&&!w.workoutClockAnchor&&w.extensionReceipts.filter(r=>r.workoutId===ampWorkoutId).length===expectedLoads.length&&
                w.coachingReceipts.filter(r=>r.workoutId===ampWorkoutId).length===1&&
                same(w.finishedWorkouts.slice(0,-1),ampBefore.finishedWorkouts),'atomic extension receipts and preserved earlier actuals');
        }finally{root?.unmount();host.remove();}
        await reopen();
        }
        // Actual short-session review and consent using a registered gym,
        // then a full subsequent workout on exactly the same equipment.
        const shortBefore=structuredClone(w);
        const shortMovements=['cable_curl','cable_triceps','cable_lateral_raise','cable_fly'];
        const shortMuscles=['biceps','triceps','side_delts','chest'];
        const shortPrefs={focus:['biceps','triceps'],includeWarmups:false,allowSupersets:true};
        const shortInput={policyVersion:'explicit-phase-curves-v1',catalog:EXERCISES,equipment:['cable'],allowSupersets:true,
            excludedExerciseIds:[],allowBodyweight:false,
            athleteDoseBounds:shortMuscles.map(m=>({id:'direct.'+m,min:4000,preferred:4000,max:4000,weight:3})),
            phases:[{id:'short-h',phase:'hypertrophy_accumulation',weeks:2,doseCurve:{entryPermille:1000,exitPermille:1000},
                days:[{id:'upper',maximumSeconds:2700,overheadSeconds:420,maxVisits:4,maxBarbellVisits:0}],
                visits:shortMovements.map(e=>({id:'upper:'+e,exerciseId:e,dayId:'upper',requiredSets:4,
                    minimumVisitSets:4,maximumSets:4,setupSeconds:45,activeSeconds:35,restSeconds:90,role:'hypertrophy_isolation',
                    effortContext:{experience:'novice',volumeApproach:'balanced'}})),
                minimumWorkingSets:16,maximumWorkingSets:16,minimumPreviousSetRatioPermille:1000,
                maximumPreviousSetRatioPermille:1000}]};
        const shortReview=await controller.reviewPlan({operation:'create_program',expectedWorkspaceRevision:w.revision,
            targetPolicyVersion:'rewrite-v1',newPlanId:'browser-short',preferences:shortPrefs,
            construction:{kind:'explicit',preferences:shortPrefs,input:shortInput},calendar:{}});
        check(shortReview.status==='operation_review',JSON.stringify(shortReview));
        check((await controller.acceptPlan(shortReview,approved(shortReview),'browser-short-create')).status==='transaction_committed','short fixture plan saved');
        w=await store.read();
        const shortGym={id:'short-gym',label:'Short-session gym',active:true,equipment:['cable'],
            stocks:[{id:'short-stock',label:'Cable stock',inventory:{kind:'grid',unit:'lb',minimum:20,maximum:100,increment:2.5}}],
            movements:shortMovements.map(exerciseId=>({exerciseId,defaultId:'short-'+exerciseId,variants:[{
                id:'short-'+exerciseId,label:exerciseId,active:true,stockId:'short-stock',attachments:['rope'],defaultAttachmentId:'rope'}]}))};
        const shortGymRequest={operationId:'browser-short-gym',expectedWorkspaceRevision:w.revision,expectedRegistryRevision:0,
            defaultGymId:shortGym.id,gyms:[shortGym]};
        const gymReviewed=await controller.reviewGyms(shortGymRequest);
        check(gymReviewed.status==='gym_registry_review',JSON.stringify(gymReviewed));
        check((await controller.saveGyms({request:shortGymRequest,review:gymReviewed,approval:approved(gymReviewed)})).status===
            'gym_registry_update_ready','short fixture gym saved');
        const shortOutcomes=[];let liveOrderEvidence,liveSequenceEvidence,liveSupersetEvidence,liveRosterEvidence;
        for(const [index,date] of ['2027-03-16','2027-03-23'].entries()){
            const wall=Date.parse(date+'T15:00Z');
            let sample={timebaseId:'short-'+index,wallMs:wall,elapsedMs:0};
            const shortSession=createTrainingScreenSession(controller,{today:()=>date,clock:()=>sample,
                newId:()=> 'short-ui-'+(++ids)});
            check((await shortSession.select('browser-short')).status==='training_screen_ready','short plan selected');
            const before=await store.read(),source=before.plans.find(p=>p.id==='browser-short');
            const day=source.weeks[index].sessions[0];
            const host=document.createElement('div');document.body.append(host);
            const root=createRoot(host);
            const wait=async(fn,msg)=>{const until=globalThis.performance.now()+8000;
                while(globalThis.performance.now()<until){const v=fn();if(v)return v;await new Promise(r=>setTimeout(r,20));}
                throw Error(msg+' '+host.textContent);};
            const button=title=>[...host.querySelectorAll('button')].find(b=>b.textContent===title&&!b.disabled);
            const rowEl=id=>[...host.querySelectorAll('[data-row-id]')].find(e=>e.dataset.rowId===id);
            try{
                root.render(createElement(RewriteTrainingScreen,{session:shortSession}));
                (await wait(()=>button('Review workout'),'open short workout review')).click();
                const duration=await wait(()=>host.querySelector('select[name=sessionDuration]:not(:disabled)'),'session duration selector');
                for(const e of day.exercises){
                    const field=await wait(()=>[...host.querySelectorAll('input')].find(f=>f.name===e.slotId&&!f.disabled),'registered calibration');
                    if(index===0)field.value='40';
                }
                if(index===0){
                    for(const minutes of [20,45,30]){
                        duration.value=String(minutes);duration.dispatchEvent(new Event('change',{bubbles:true}));
                        (await wait(()=>button('Review prescribed sets'),'review requested duration')).click();
                        const review=await wait(()=>host.querySelector('[data-short-session-review]')?.textContent.includes(minutes+' minute session')&&
                            button('Start reviewed workout')&&host.querySelector('[data-short-session-review]'),'exact short review '+minutes);
                        const omitted=[...host.querySelectorAll('[data-preview-row]')].filter(r=>r.textContent.includes('Omitted for time')).length;
                        shortOutcomes.push({minutes,omitted});
                        check(review.textContent.includes(omitted+' working sets omitted')&&same(before,await store.read()),'duration review is read-only');
                    }
                    check(shortOutcomes[0].omitted>shortOutcomes[2].omitted&&shortOutcomes[2].omitted>0&&shortOutcomes[1].omitted===0,
                        '20/30/45 options have appropriate distinct workload');
                }else{
                    (await wait(()=>button('Review prescribed sets'),'full return review')).click();
                    await wait(()=>button('Start reviewed workout'),'full preview');
                    check(!host.querySelector('[data-short-session-review]'),'full prescribed session is default');
                }
                (await wait(()=>button('Start reviewed workout'),'explicit workout consent')).click();
                await wait(()=>host.querySelector('[data-row-id]'),'issued workout rendered');
                const issued=await store.read(),active=issued.activeWorkout;
                const omitted=active.rows.filter(r=>r.omissionReason==='TIME_LIMIT');
                check(same(issued.plans.find(p=>p.id==='browser-short').weeks[index].sessions,source.weeks[index].sessions),
                    'shortening never rewrites programmed sessions');
                check(index===0?omitted.length===shortOutcomes[2].omitted&&omitted.every(r=>r.status==='skipped'&&r.actual===null):
                    omitted.length===0&&active.rows.length===16&&active.rows.every(r=>r.status==='pending'&&r.issuedTarget.load===40),
                    'reviewed omissions or full restored targets without arbitrary load change');
                if(index===1){
                    const rosterSlots=[...new Set(active.rows.map(r=>r.identity.slotId))],rosterPanel=await wait(()=>host.querySelector('[data-live-roster-editor]'),'live roster editor');rosterPanel.open=true;
                    const omit=()=>wait(()=>rosterPanel.querySelector('[data-live-roster-slot="'+rosterSlots[0]+'"] [data-live-roster-action="omit"]:not(:disabled)'),'skip ordinary exercise');
                    rosterPanel.open=false;
                    const headingSkip=()=>wait(()=>host.querySelector('[data-workout-exercise-heading="'+rosterSlots[0]+'"] [data-workout-tool="skip-exercise"]:not(:disabled)'),'original heading skip');
                    (await headingSkip()).click();await wait(()=>host.querySelector('[data-heading-roster-review]'),'heading roster preview');check(same(issued,await store.read()),'heading roster review is read only');
                    (await wait(()=>button('Cancel exercise change'),'cancel roster')).click();await wait(()=>!host.querySelector('[data-heading-roster-review]'),'heading roster cancelled');check(same(issued,await store.read()),'heading roster cancel no write');
                    (await headingSkip()).click();(await wait(()=>button('Apply exercise change'),'apply heading omission')).click();
                    rosterPanel.open=true;
                    const restore=()=>wait(()=>rosterPanel.querySelector('[data-live-roster-slot="'+rosterSlots[0]+'"] [data-live-roster-action="restore"]:not(:disabled)')&&host.querySelector('main')?.getAttribute('aria-busy')==='false'&&rosterPanel.querySelector('[data-live-roster-slot="'+rosterSlots[0]+'"] [data-live-roster-action="restore"]'),'restore omitted exercise');
                    await restore();const omittedRoster=await store.read();check(omittedRoster.activeWorkout.rows.filter(r=>r.identity.slotId===rosterSlots[0]).every(r=>r.status==='skipped'&&r.actual===null&&r.manualRosterOmission)&&same(omittedRoster.activeWorkout.rows.filter(r=>r.identity.slotId!==rosterSlots[0]),active.rows.filter(r=>r.identity.slotId!==rosterSlots[0]))&&same(omittedRoster.activeWorkout.issuance,active.issuance)&&same(omittedRoster.plans,issued.plans)&&same(omittedRoster.coachingReceipts,issued.coachingReceipts),'omission retains original rows and protected workspace');
                    (await restore()).click();(await wait(()=>button('Apply exercise change'),'restore reviewed exercise')).click();await omit();await wait(()=>host.querySelector('main')?.getAttribute('aria-busy')==='false','roster restored');
                    const restoredRoster=await store.read();check(same(restoredRoster.activeWorkout.rows,active.rows)&&same(restoredRoster.plans,issued.plans),'restored exact rows');rosterPanel.open=false;
                    liveRosterEvidence={review:true,cancel:true,omitted:true,restored:true,protectedWorkspace:true,originalHeading:true};
                    const slots=[...new Set(active.rows.map(r=>r.identity.slotId))];
                    (await wait(()=>host.querySelector('[data-workout-lineup-trigger]'),'original exercise count link')).click();
                    const panel=await wait(()=>host.querySelector('[data-live-exercise-order]'),'live exercise order editor');
                    const choose=()=>wait(()=>panel.querySelector('[data-live-order-slot="'+slots[0]+'"] [data-live-order-direction="1"]:not(:disabled)'),'move unstarted exercise later');
                    (await choose()).click();await wait(()=>host.querySelector('[data-live-order-review]'),'live order preview');
                    check(same(restoredRoster,await store.read()),'live order preview is read only');
                    (await wait(()=>button('Cancel workout order'),'cancel live order')).click();await wait(()=>!host.querySelector('[data-live-order-review]'),'live order cancelled');
                    check(same(restoredRoster,await store.read()),'live order cancellation is read only');
                    (await choose()).click();(await wait(()=>button('Apply workout order'),'apply live order')).click();
                    await wait(()=>!host.querySelector('[data-live-order-review]')&&host.querySelector('main')?.getAttribute('aria-busy')==='false','live order settled');
                    const changed=await store.read(),expected=[slots[1],slots[0],...slots.slice(2)].flatMap(id=>active.rows.filter(r=>r.identity.slotId===id));
                    check(same(changed.activeWorkout.rows,expected)&&same(changed.activeWorkout.issuance,active.issuance)&&same(changed.activeWorkout.timer,active.timer)&&same(changed.plans,issued.plans)&&same(changed.coachingReceipts,issued.coachingReceipts)&&same(changed.finishedWorkouts,issued.finishedWorkouts),'live order exact row bytes and protected workspace');
                    const reverse=await wait(()=>panel.querySelector('[data-live-order-slot="'+slots[0]+'"] [data-live-order-direction="-1"]:not(:disabled)'),'reverse reviewed order');reverse.click();
                    (await wait(()=>button('Apply workout order'),'restore original order')).click();
                    await wait(()=>!host.querySelector('[data-live-order-review]')&&host.querySelector('main')?.getAttribute('aria-busy')==='false','restored live order settled');
                    const restored=await store.read();check(same(restored.activeWorkout.rows,active.rows)&&same(restored.plans,issued.plans),'explicit reverse restores original rows');(await wait(()=>host.querySelector('[aria-label="Close Today’s exercises"]'),'close original exercise list')).click();
                    liveOrderEvidence={review:true,cancel:true,applied:true,restored:true,protectedWorkspace:true};
                    const sequencePanel=await wait(()=>host.querySelector('[data-live-sequence-editor]'),'live sequential pair editor');sequencePanel.open=true;
                    const choosePair=()=>wait(()=>sequencePanel.querySelector('[data-live-sequence-slot="'+slots[0]+'"] [data-live-sequence-add]:not(:disabled)'),'pair first two exercises');
                    (await choosePair()).click();await wait(()=>host.querySelector('[data-live-sequence-review]'),'live sequence preview');
                    check(same(restored,await store.read()),'sequence review read only');
                    (await wait(()=>button('Cancel sequential pair change'),'cancel sequence')).click();await wait(()=>!host.querySelector('[data-live-sequence-review]'),'sequence cancelled');
                    check(same(restored,await store.read()),'sequence cancel read only');
                    (await choosePair()).click();(await wait(()=>button('Apply sequential pair change'),'apply sequence')).click();
                    const unpair=()=>wait(()=>sequencePanel.querySelector('[data-live-sequence-slot="'+slots[0]+'"] [data-live-sequence-remove]:not(:disabled)')&&host.querySelector('main')?.getAttribute('aria-busy')==='false'&&sequencePanel.querySelector('[data-live-sequence-slot="'+slots[0]+'"] [data-live-sequence-remove]'),'unpair untouched sequence');
                    await unpair();const paired=await store.read(),group=paired.activeWorkout.executionGroups.find(g=>g.kind==='ordered_sequence');
                    check(group&&same(group.optionIds,slots.slice(0,2))&&same(group.rowIds,active.rows.filter(r=>slots.slice(0,2).includes(r.identity.slotId)).map(r=>r.id))&&same(paired.activeWorkout.rows,active.rows)&&same(paired.activeWorkout.issuance,active.issuance)&&same(paired.activeWorkout.timer,active.timer)&&same(paired.plans,issued.plans)&&same(paired.coachingReceipts,issued.coachingReceipts),'live sequential pair exact scope and unchanged data');
                    (await unpair()).click();(await wait(()=>button('Apply sequential pair change'),'confirm unpair')).click();
                    await wait(()=>!host.querySelector('[data-live-sequence-review]')&&host.querySelector('main')?.getAttribute('aria-busy')==='false','unpair settled');
                    const unpaired=await store.read();check(same(unpaired.activeWorkout.executionGroups,active.executionGroups)&&same(unpaired.activeWorkout.rows,active.rows),'unpair restores original execution');
                    (await choosePair()).click();(await wait(()=>button('Apply sequential pair change'),'reapply sequence')).click();await unpair();sequencePanel.open=false;
                    liveSequenceEvidence={review:true,cancel:true,applied:true,unpaired:true,reapplied:true,protectedWorkspace:true};
                    const pairRail=[...host.querySelectorAll('.wpb-ex-nav-step')];check(pairRail.length===slots.length,'exact exercise rail for superset');pairRail[2].click();
                    (await wait(()=>host.querySelector('[data-workout-slot="'+slots[2]+'"]:not([hidden]) [data-workout-tool="ss"]:not(:disabled)'),'original Superset tool')).click();
                    const scope=()=>host.querySelector('[data-scoped-pair-editor="'+slots[2]+'"]');
                    const scoped=await wait(scope,'scoped original pairing editor');
                    check(scoped.querySelectorAll('[data-live-sequence-slot]').length===1,'toolbar opens only selected exercise pair');
                    const beforeSuperset=await store.read();
                    const reviewSuperset=async()=>{(await wait(()=>scope()?.querySelector('[data-live-superset-add]:not(:disabled)'),'review compatible live superset')).click();await wait(()=>host.querySelector('[data-live-sequence-review]')?.textContent.includes('Alternating superset'),'superset review');};
                    await reviewSuperset();
                    (await wait(()=>button('Cancel sequential pair change'),'cancel scoped superset review')).click();
                    await wait(()=>scope()&&!host.querySelector('[data-live-sequence-review]'),'scoped review cancelled');
                    check(same(beforeSuperset,await store.read()),'scoped superset review cancellation changes no durable state');
                    await reviewSuperset();
                    (await wait(()=>button('Close exercise pairing'),'close scoped pending review')).click();
                    await wait(()=>!scope(),'scoped editor dismissed');
                    check(same(beforeSuperset,await store.read()),'dismissed scoped pairing changes no durable state');
                    (await wait(()=>host.querySelector('[data-workout-slot="'+slots[2]+'"]:not([hidden]) [data-workout-tool="ss"]:not(:disabled)'),'reopen original Superset tool')).click();
                    await wait(scope,'reopened scoped editor');
                    await reviewSuperset();
                    (await wait(()=>button('Apply sequential pair change'),'apply alternating superset')).click();
                    await wait(()=>!host.querySelector('[data-live-sequence-review]')&&host.querySelector('main')?.getAttribute('aria-busy')==='false','superset applied');
                    const supersetted=await store.read(),ss=supersetted.activeWorkout.executionGroups.find(g=>g.kind==='superset');
                    check(ss&&same(ss.optionIds,slots.slice(2))&&ss.schedule.recoverySecondsA>=90&&ss.schedule.recoverySecondsB>=90&&same(supersetted.activeWorkout.rows,active.rows)&&same(supersetted.activeWorkout.issuance,active.issuance)&&same(supersetted.plans,beforeSuperset.plans)&&same(supersetted.coachingReceipts,beforeSuperset.coachingReceipts),'live superset preserves exact prescriptions and receipts');
                    liveSupersetEvidence={review:true,applied:true,protectedWorkspace:true,rounds:ss.schedule.rounds,originalToolbar:true,cancel:true,dismiss:true,reopen:true};
                    check(!host.querySelector('[data-scoped-pair-editor]'),'successful scoped pairing closes editor');
                }
                const orderedActive=(await store.read()).activeWorkout,executionRows=[],seenGroups=new Set();
                for(const r of orderedActive.rows){const g=orderedActive.executionGroups.find(g=>g.rowIds.includes(r.id));if(!g)executionRows.push(r);else if(!seenGroups.has(g.id)){seenGroups.add(g.id);executionRows.push(...g.rowIds.map(id=>orderedActive.rows.find(x=>x.id===id)));}}
                for(const row of executionRows.filter(r=>r.status==='pending')){
                    const form=await wait(()=>rowEl(row.id)?.dataset.rowStatus==='pending'&&rowEl(row.id).querySelector('form button[type=submit]:not(:disabled)')?.form,'log short/full actual');
                    form.elements.reps.value=String(row.target.reps);form.elements.rir.value=String(row.target.rir);
                    sample={...sample,wallMs:sample.wallMs+180000,elapsedMs:sample.elapsedMs+180000};
                    form.requestSubmit();
                    await wait(()=>rowEl(row.id)?.dataset.rowStatus==='performed','actual persisted');
                }
                (await wait(()=>button('Finish workout'),'finish short/full workout')).click();
                await wait(()=>host.querySelector('[data-workout-completion]'),'completion saved');
                w=await store.read();
                const receipts=w.coachingReceipts.filter(r=>r.workoutId===active.workoutId);
                check(!w.activeWorkout&&receipts.length===4&&receipts.flatMap(r=>r.sets).filter(r=>r.omissionReason==='TIME_LIMIT').length===omitted.length&&
                    receipts.flatMap(r=>r.sets).filter(r=>r.status==='performed').length===16-omitted.length&&
                    receipts.flatMap(r=>r.sets).filter(r=>r.omissionReason==='TIME_LIMIT').every(r=>r.status==='skipped'&&r.issuedLoad===40),
                    'atomic time-limited omissions are not fabricated performance');
                check(same(w.plans.find(p=>p.id==='browser-short').weeks.map(v=>v.sessions),source.weeks.map(v=>v.sessions))&&
                    same(w.finishedWorkouts.slice(0,-1),before.finishedWorkouts),'original prescription and preceding actuals preserved');
            }finally{root.unmount();host.remove();}
            await reopen();
        }
        check(same(w.finishedWorkouts.slice(0,-2),shortBefore.finishedWorkouts),'short journey preserves earlier coach, bridge and amplifier workouts');
        check(liveOrderEvidence&&w.finishedWorkouts.at(-1).events.filter(e=>e.type==='reorder_live_exercises').length===2,'completed order events survive cold replay');liveOrderEvidence.coldRecovery=true;
        check(liveSequenceEvidence&&w.finishedWorkouts.at(-1).events.filter(e=>e.type==='edit_live_sequence'&&e.sequenceChange.action!=='add_superset').length===3&&w.finishedWorkouts.at(-1).executionGroups.some(g=>g.kind==='ordered_sequence'),'completed sequential pair and events survive cold recovery');liveSequenceEvidence.coldRecovery=true;
        check(liveSupersetEvidence&&w.finishedWorkouts.at(-1).executionGroups.some(g=>g.kind==='superset'),'alternating superset survives completed cold replay');liveSupersetEvidence.coldRecovery=true;
        check(liveRosterEvidence&&w.finishedWorkouts.at(-1).events.filter(e=>e.type==='edit_live_roster').length===2,'whole exercise omission and restore events survive completed cold replay');liveRosterEvidence.coldRecovery=true;
        const futureTopologyEvidence=await runFutureTopologyBrowserJourney({store,controller,check,same,createTrainingScreenSession,RewriteTrainingScreen,createElement,createRoot,EXERCISES,calendarToday});
        const authoredTopologyEvidence=await runFutureTopologyBrowserJourney({store,controller,check,same,createTrainingScreenSession,RewriteTrainingScreen,createElement,createRoot,EXERCISES,calendarToday,anchored:true});
        const phaseStrategyEvidence=await runFutureTopologyBrowserJourney({store,controller,check,same,createTrainingScreenSession,RewriteTrainingScreen,createElement,createRoot,EXERCISES,calendarToday,anchored:true,phaseStrategy:true});
        w=coachFinished;
        return {coachJourney:true,M3E_INDIVIDUAL_SCHEDULE:individualScheduleEvidence,M3E_FUTURE_PHASE_STRATEGY:phaseStrategyEvidence,M3E_FUTURE_TOPOLOGY_AUTHORED_ANCHORS:authoredTopologyEvidence,M3E_FUTURE_TOPOLOGY:futureTopologyEvidence,M3E_FUTURE_EXERCISE_ELIGIBILITY:futureEligibilityEvidence,M3E_LIVE_ROSTER_OMISSION:liveRosterEvidence,M3E_LIVE_SUPERSET_EDIT:liveSupersetEvidence,M3E_LIVE_SEQUENCE_EDIT:liveSequenceEvidence,M3E_LIVE_EXERCISE_ORDER:liveOrderEvidence,M3E_HISTORY_CALENDAR:historyCalendarEvidence,M3E_LIBRARY_PLANNED_DOSE:libraryDoseEvidence,M3E_EXERCISE_GOAL:exerciseGoalEvidence,M3E_ARCHIVED_CYCLE_COMPARISON:archivedCycleEvidence,pairedWorkoutJourney:true,singleExerciseCanvas:{selection:true,draftRetention:true,focusExit:true,automaticPairedSelection:true,sourceUnchanged:true},actualRepBridgeJourney:true,repBridgeContinuationJourney:true,temporaryWorkoutJourney:true,shortOutcomes,earnedPRJourney:true,historyCorrectionJourney:true,amplifierActualLoadJourney:true,dropSetActualLoadJourney:true,lengthenedPartialActualLoadJourney:true,weeklySets:w.plans[0].weeks.map(v=>v.audit.workingSets),finishedWorkouts:w.finishedWorkouts.length,
            receipts:w.coachingReceipts.length,consentedRecovery:true,consentedRestoration:true,coldReopen:true,legacyUnchanged:true};
    }finally{store?.close();owner.release();}
}


// Real persisted review/consent journey using the accepted six-workout topology fixture.
async function runFutureTopologyBrowserJourney({store,controller,check,same,createTrainingScreenSession,RewriteTrainingScreen,createElement,createRoot,EXERCISES,calendarToday,anchored=false,phaseStrategy=false,renewed=false,initialReplay=false,rolling=false,advancedTopology=false,observedRecovery=false}){
    const {normalizeBuilderChoices}=await import('./browser-builder-choices.mjs');
    const suffix=advancedTopology?'-advanced':renewed?(anchored?'-renewed-anchored':'-renewed'):phaseStrategy?'-phase':anchored?'-anchored':'',fixtureId='browser-topology'+suffix,gymId='topology-gym'+suffix;
    const initialAnchors=anchored?[{dayId:'d1',exerciseId:'barbell_bench',sets:3,role:'primary_strength'},{dayId:'d3',exerciseId:'back_squat',sets:3,role:'primary_strength'}]:[];
    const n=normalizeBuilderChoices({name:'Topology fixture'+suffix,operation:'create_continuous',experience:advancedTopology?'advanced':'novice',volumeApproach:advancedTopology?'high_volume':'minimalist',
        split:advancedTopology?'ulppl':'full_body',count:advancedTopology?5:3,minutes:120,barbellCap:2,equipment:['barbell','bench','rack','dumbbell','machine','cable','smith','inclinebench','leg_press','bands'],
        musclePriorities:advancedTopology?{chest:'high'}:{},allowBodyweight:false,allowTricepsOnLower:false,allowSupersets:false,includeWarmups:false,automaticPairing:'none',
        strengthStyle:'straight_curve',phases:[{phase:'hypertrophy_accumulation',weeks:phaseStrategy?4:2}],anchors:initialAnchors,excludedExerciseIds:[],preset:'auto_coach',goal:'manual'});
    check(n.status==='builder_ready','topology builder fixture');
    if(rolling)n.input.phases[0].weeks=104;
    let w=await store.read();const planId=fixtureId;
    const made=await controller.reviewPlan({operation:'create_continuous',expectedWorkspaceRevision:w.revision,targetPolicyVersion:'rewrite-v1',newPlanId:planId,
        preferences:n.preferences,configuration:n.configuration,construction:{kind:'automatic',preferences:n.preferences,input:{...n.input,catalog:EXERCISES}},
        calendar:n.calendar,recordConstructionRecipe:true});
    check(made.status==='operation_review','topology create '+JSON.stringify(made).slice(0,3000));
    check((await controller.acceptPlan(made,{accepted:true,fingerprint:made.approvalFingerprint},fixtureId+'-create')).status==='transaction_committed','topology plan committed');
    w=await store.read();
    // The earlier short-session journey has already registered a gym.
    // Keep every existing identity and register the exact fixture stock
    // and all movements actually prescribed by this independent plan.
    const registered=w.gymRegistry,topologyInventory={kind:'grid',unit:'lb',minimum:5,maximum:500,increment:2.5};
    const movementIds=[...new Set(w.plans.find(p=>p.id===planId).weeks.flatMap(week=>week.sessions.flatMap(day=>day.exercises.map(e=>e.exerciseId))))];
    const topologyGym={id:gymId,label:'Topology fixture gym'+suffix,active:true,equipment:n.input.equipment,
        stocks:[{id:'topology-stock',label:'Fixture stock',inventory:topologyInventory}],
        movements:movementIds.map(exerciseId=>({exerciseId,defaultId:exerciseId,variants:[{
            id:exerciseId,label:exerciseId,active:true,stockId:'topology-stock',attachments:['none'],defaultAttachmentId:'none'}]}))};
    const gymRequest={operationId:fixtureId+'-gym',expectedWorkspaceRevision:w.revision,expectedRegistryRevision:registered?.revision??0,
        defaultGymId:registered?.defaultGymId??topologyGym.id,gyms:[...(registered?.gyms??[]),topologyGym]};
    const gymReview=await controller.reviewGyms(gymRequest);
    check(gymReview.status==='gym_registry_review','topology gym review '+JSON.stringify(gymReview).slice(0,3000));
    const gymSaved=await controller.saveGyms({request:gymRequest,review:gymReview,approval:{accepted:true,fingerprint:gymReview.approvalFingerprint}});
    check(gymSaved.status==='gym_registry_update_ready','topology gym saved '+JSON.stringify(gymSaved).slice(0,3000));
    w=await store.read();
    check(same(w.gymRegistry.gyms.filter(g=>g.id!==topologyGym.id),registered?.gyms??[]),'all original gym identities retained');
    // This fixture shares the persisted workspace with earlier journeys.
    // Start on the first civil UTC day after the latest actual receipt,
    // rather than replaying a historical date behind existing training.
    const latest=Math.max(...(w.coachingReceipts??[]).filter(r=>r.sets.some(s=>s.status==='performed')).map(r=>r.completedAt),
        ...(renewed||initialReplay?[Date.parse('2026-12-01T00:00Z')]:[]));
    check(Number.isFinite(latest),'topology previous actual chronology');
    const firstDay=Math.floor(latest/86400000)*86400000+86400000;
    const dateAt=offset=>new Date(firstDay+offset*86400000).toISOString().slice(0,10);
    const dates=(advancedTopology?[0,1,3,4,5,7,8,10,11,12]:[0,2,4,7,9,11,...(phaseStrategy?[14,16,18,21,23,25]:renewed?[14,16,18]:[])]).map(dateAt),
        reviewDate=dateAt(advancedTopology?14:phaseStrategy?26:renewed?19:12);
    if(rolling){
        // Resolve early historical slots via the real reviewed calendar
        // operation. These are explicit skips, never fabricated actuals.
        const count=102*3;
        for(let j=0;j<count;j++){
            const prior=w.plans.find(p=>p.id===planId),entry=prior.calendar.entries.find(x=>x.status==='planned');
            const review=await controller.reviewPlan({operation:'reschedule_calendar',sourcePlanId:planId,
                expectedWorkspaceRevision:w.revision,expectedPlanRevision:prior.revision,targetPolicyVersion:prior.policyVersion,
                calendar:{action:'skip',sessionId:entry.id,today:dateAt(-714+Math.floor(j/3)*7+(j%3)*2),reason:'Historical training unavailable'}});
            check(review.status==='operation_review','reviewed historical skip '+j+' '+JSON.stringify(review).slice(0,1000));
            check((await controller.acceptPlan(review,{accepted:true,fingerprint:review.approvalFingerprint},fixtureId+'-skip-'+j)).status==='transaction_committed','commit historical skip '+j);
            w=await store.read();
        }
        const prior=w.plans.find(p=>p.id===planId);
        check(prior.weeks.slice(0,102).every(x=>x.status==='completed')&&prior.calendar.entries.slice(0,count).every(x=>x.status==='skipped')&&
            !(w.finishedWorkouts??[]).length,'no actuals manufactured for archived skipped sessions');
    }
    check(Date.parse(dates[0]+'T15:00Z')>latest,'topology issuance follows earlier completed history');
    for(const [i,today] of dates.entries()){
        if(renewed&&i===6){
            const prior=w.plans.find(p=>p.id===planId);
            const {deriveBrowserRenewalInputs}=await import('./browser-renewal-inputs.mjs');
            const inputs=await deriveBrowserRenewalInputs(prior,EXERCISES,fixtureId+'-maintenance');
            check(inputs.status==='renewal_inputs_ready','topology maintenance inputs');
            const renewal=await controller.reviewRenewal({planId,expectedWorkspaceRevision:w.revision,expectedPlanRevision:prior.revision,
                targetPolicyVersion:prior.policyVersion,asOf:Date.parse(today+'T12:00Z'),templates:inputs.templates,
                recoveryConstraints:inputs.recoveryConstraints,restorationConstraints:inputs.restorationConstraints});
            check(renewal.status==='renewal_review_ready'&&renewal.action==='review_maintain_structure','actual topology maintenance '+JSON.stringify(renewal).slice(0,2500));
            check((await controller.acceptPlan(renewal.review,{accepted:true,fingerprint:renewal.review.approvalFingerprint},fixtureId+'-maintenance')).status==='transaction_committed','actual maintenance approval');
            w=await store.read();
            check(w.plans.find(p=>p.id===planId).weeks.at(-1).coachMaintenanceDecision?.action==='review_maintain_structure','native maintenance lineage');
        }
        const p=w.plans.find(p=>p.id===planId),next=calendarToday(p,today).next,day=p.weeks.find(x=>x.id===next.weekId).sessions.find(x=>x.dayId===next.dayId);
        const started=await controller.start({expectedWorkspaceRevision:w.revision,expectedPlanRevision:p.revision,planId:p.id,sessionId:next.id,
            workoutId:fixtureId+'-workout-'+i,today,issuedAt:Date.parse(today+'T15:00Z'),equipment:day.exercises.map(e=>({slotId:e.slotId,gymId,equipmentInstanceId:e.exerciseId,attachmentId:'none',
                inventory:{kind:'grid',unit:'lb',minimum:5,maximum:500,increment:2.5},calibrationLoad:50}))});
        check(started.status==='training_ready','topology workout start '+JSON.stringify(started).slice(0,3000));w=await store.read();
        const event=async(type,extra={})=>{const a=w.activeWorkout,r=await controller.event({expectedWorkspaceRevision:w.revision,today,event:{
            id:fixtureId+'-'+i+'-'+a.revision,type,workoutId:a.workoutId,expectedRevision:a.revision,at:a.lastEventAt+1000,...extra}});
            check(r.status==='training_ready','topology event '+JSON.stringify(r).slice(0,3000));w=await store.read();};
        for(const row of w.activeWorkout.rows)await event('complete',{rowId:row.id,actual:{load:row.target.load,reps:row.target.reps,rir:row.target.rir,unit:'lb'}});
        await event('finish');
    }
    let serial=0;
    const ui=createTrainingScreenSession(controller,{today:()=>reviewDate,clock:()=>({timebaseId:'topology-ui'+suffix,wallMs:Date.parse(reviewDate+'T12:00Z'),elapsedMs:0}),newId:()=> 'topology-ui'+suffix+'-'+(++serial)});
    await ui.select(planId);const before=await store.read(),p=before.plans.find(p=>p.id===planId);
    // Isolated topology uses the installed shell's root-scoped styles.
    // Other fixtures never replace the live app root.
    const host=document.querySelector('[data-topology-pilot-root]')??document.createElement('div');
    if(!host.isConnected)document.body.append(host);
    const root=createRoot(host);
    const button=t=>[...host.querySelectorAll('button')].find(b=>b.textContent===t&&!b.disabled);
    const wait=async(fn,msg)=>{const end=performance.now()+20000;while(performance.now()<end){const v=fn();if(v)return v;await new Promise(r=>setTimeout(r,25));}throw Error(msg+' '+host.textContent.slice(-6000));};
    const previousSets=renewed||rolling||advancedTopology?p.weeks.at(-1).audit.workingSets:anchored?53:51,
        destinationSplit=advancedTopology?'pplul':'upper_lower',destinationDays=advancedTopology?5:4;
    let nextSets=anchored?56:55,disclosedCapacity=[],disclosedDirectDose=[];
    if(advancedTopology)check(previousSets>=100&&p.preferences.volumeApproach==='high_volume'&&p.preferences.experience==='advanced'&&p.weeks.length===2&&
        before.finishedWorkouts.length===10,'real advanced high-volume predecessors '+previousSets);
    const select=(el,v)=>{el.value=v;el.dispatchEvent(new Event('change',{bubbles:true}));};
    try{
        root.render(createElement(RewriteTrainingScreen,{session:ui}));
        await (await import('/rewrite-engine/browser-ui-navigation-pilot.mjs')).navigateTrainingPage(document,'Program');
        (await wait(()=>button('Open coaching workspace'),'open topology Coach')).click();
        if(phaseStrategy){
            const {restoreSavedConstruction}=await import('./plan-operations.mjs');
            const settled=()=>host.querySelector('main')?.getAttribute('aria-busy')==='false';
            const protectedData=(a,b)=>same(a.finishedWorkouts,b.finishedWorkouts)&&same(a.coachingReceipts,b.coachingReceipts)&&same(a.gymRegistry,b.gymRegistry)&&same(a.plans.filter(x=>x.id!==planId),b.plans.filter(x=>x.id!==planId));
            const edit=async()=>{const editor=await wait(()=>host.querySelector('[data-phase-strategy-editor]'),'phase strategy editor');editor.open=true;
                const form=editor.querySelector('form');check(form,'eligible phase strategy form');
                select(form.elements.phaseStrategyGoal,'powerbuilding');
                await wait(()=>form.elements['phaseWeeks-strength_accumulation']?.value==='3','phase goal and minimum lengths');
                check(form.elements['phaseWeeks-hypertrophy_accumulation'].value==='4'&&form.elements['phaseWeeks-peak'].value==='1','phase durations');
                return form;};
            let form=await edit();select(form.elements['phaseWeeks-strength_accumulation'],'5');
            await wait(()=>form.elements['phaseWeeks-strength_accumulation'].value==='5','phase duration editing');
            (await wait(()=>button('Reset phase strategy'),'reset phase choices')).click();
            await wait(()=>form.elements.phaseStrategyGoal.value==='manual'&&!button('Review future phase strategy'),'phase reset');
            check(same(before,await store.read()),'phase local changes read only');
            await edit();
            const reviewStrategy=async()=>{(await wait(()=>button('Review future phase strategy'),'review phase strategy')).click();
                await wait(()=>host.querySelector('[data-phase-strategy-review]')&&settled(),'reviewed strategy');};
            await reviewStrategy();check(same(before,await store.read()),'phase strategy preview read only');
            check(host.querySelector('[data-phase-strategy-review]').textContent.toLowerCase().includes('coach phase permission required'),'permission refusal displayed');
            (await wait(()=>button('Cancel review'),'cancel phase strategy')).click();await wait(()=>!host.querySelector('[data-phase-strategy-review]'),'phase cancel settled');
            check(same(before,await store.read()),'phase strategy cancel read only');
            await reviewStrategy();(await wait(()=>button('Apply reviewed settings'),'apply phase strategy')).click();
            await wait(()=>button('Undo last settings change')&&!host.querySelector('[data-settings-review]')&&settled(),'phase strategy applied');
            const saved=await store.read(),configured=saved.plans.find(x=>x.id===planId);
            check(configured.preferences.goal==='powerbuilding'&&same(configured.preferences.phaseStrategy.weeksByPhase,{hypertrophy_accumulation:4,strength_accumulation:3,peak:1})&&!configured.continuous.permissions.phase&&same(configured.weeks,p.weeks)&&protectedData(saved,before),'strategy only, phase permission still disabled');
            check((await restoreSavedConstruction(configured,EXERCISES)).status==='saved_construction_ready','strategy recipe verified');
            (await wait(()=>button('Undo last settings change'),'undo strategy')).click();await wait(()=>!button('Undo last settings change')&&settled(),'strategy undo settled');
            const undone=await store.read(),restored=undone.plans.find(x=>x.id===planId);
            check(same(restored.preferences,p.preferences)&&same(restored.weeks,p.weeks)&&same(restored.constructionRecipe,p.constructionRecipe)&&protectedData(undone,before),'exact strategy undo');
            await edit();await reviewStrategy();(await wait(()=>button('Apply reviewed settings'),'reapply strategy')).click();
            await wait(()=>button('Undo last settings change')&&!host.querySelector('[data-settings-review]')&&settled(),'strategy reapplied');
            const permissionBefore=await store.read();
            const permission=await wait(()=>host.querySelector('input[name="coach-permission-phase"]:not(:disabled)'),'separate phase permission control');
            check(!permission.checked,'no implicit phase permission');permission.click();
            (await wait(()=>button('Review coaching permissions'),'review explicit phase permission')).click();
            await wait(()=>host.querySelector('[data-settings-review]')&&settled(),'permission reviewed');
            check(same(permissionBefore,await store.read()),'permission review read only');
            (await wait(()=>button('Apply reviewed settings'),'approve phase permission')).click();
            await wait(()=>!host.querySelector('[data-settings-review]')&&settled(),'permission applied');
            const granted=await store.read(),ready=granted.plans.find(x=>x.id===planId);
            check(ready.continuous.permissions.phase&&same(ready.weeks,p.weeks)&&protectedData(granted,before),'permission separately committed');
            const reviewRenewal=async()=>{(await wait(()=>button('Review next training block'),'review strength renewal')).click();
                await wait(()=>host.querySelector('[data-coach-phase-transition]')&&settled(),'strength renewal reviewed');};
            await reviewRenewal();
            const proposal=host.querySelector('[data-coach-phase-transition]');
            check(proposal.textContent.includes('53 → 41 → 43 → 45')&&host.querySelectorAll('[data-reviewed-week-card]').length===3,'actual strength block volume comparison');
            check(same(granted,await store.read()),'strength review read only');
            (await wait(()=>button('Cancel review'),'cancel strength renewal')).click();await wait(()=>!host.querySelector('[data-settings-review]'),'strength cancel settled');
            check(same(granted,await store.read()),'strength cancel read only');
            await reviewRenewal();(await wait(()=>button('Apply reviewed plan'),'approve strength renewal')).click();
            await wait(()=>button('Undo last settings change')&&!host.querySelector('[data-settings-review]')&&settled(),'strength applied');
            const applied=await store.read(),next=applied.plans.find(x=>x.id===planId),weeks=next.weeks.slice(p.weeks.length);
            check(same(weeks.map(x=>x.audit.workingSets),[41,43,45])&&weeks.every(x=>x.phase==='strength_accumulation'&&x.audit.status==='pass'&&initialAnchors.every(a=>x.sessions.find(s=>s.dayId===a.dayId).exercises.some(e=>e.exerciseId===a.exerciseId&&e.sets===a.sets&&e.prescription.role===a.role)))&&same(next.weeks.slice(0,p.weeks.length),p.weeks)&&protectedData(applied,before),'exact strength executable weeks and protected history');
            (await wait(()=>button('Undo last settings change'),'undo strength renewal')).click();
            await wait(()=>!button('Undo last settings change')&&settled(),'strength undo settled');
            const renewalUndo=await store.read(),original=renewalUndo.plans.find(x=>x.id===planId);
            check(same(original.weeks,ready.weeks)&&same(original.preferences,ready.preferences)&&same(original.constructionRecipe,ready.constructionRecipe)&&protectedData(renewalUndo,before),'exact strength undo and recipe');
            await (await import('/rewrite-engine/browser-ui-navigation-pilot.mjs')).navigateTrainingPage(document,'Exercises');
            const library=await wait(()=>host.querySelector('[data-custom-exercise-library]'),'custom definition library');library.open=true;
            (await wait(()=>button('Load custom definitions'),'load custom definitions')).click();
            await wait(()=>button('Create custom definition')&&settled(),'custom definitions loaded');
            const customBefore=await store.read();
            const field=(name,value)=>{const e=host.querySelector('[name="'+name+'"]');check(e,'custom field '+name);
                if(e.tagName==='SELECT')select(e,value);else{const proto=e.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype;
                    Object.getOwnPropertyDescriptor(proto,'value').set.call(e,value);e.dispatchEvent(new Event('input',{bubbles:true}));}};
            (await wait(()=>button('Create custom definition'),'create custom definition')).click();
            await wait(()=>host.querySelector('[data-custom-definition-form]'),'new definition form');
            field('customExerciseName','Personal bench setup');field('customExerciseBase','barbell_bench');field('customExerciseNotes','Seat setting 3');
            (await wait(()=>button('Review custom definition'),'review custom definition')).click();
            await wait(()=>host.querySelector('[data-custom-definition-review]')&&settled(),'custom definition preview');
            check(same(customBefore,await store.read()),'custom definition preview read only');
            (await wait(()=>button('Cancel definition review'),'cancel definition')).click();
            await wait(()=>!host.querySelector('[data-custom-definition-review]'),'definition cancel settled');
            check(same(customBefore,await store.read()),'custom definition cancellation read only');
            (await wait(()=>button('Review custom definition'),'repeat definition review')).click();
            (await wait(()=>button('Save reviewed definition'),'save definition')).click();
            await wait(()=>host.querySelector('[data-custom-definition]')&&settled(),'definition saved');
            const createdCustom=await store.read(),definition=createdCustom.profileEvents.at(-1).value;
            check(definition.name==='Personal bench setup'&&definition.baseExerciseId==='barbell_bench'&&definition.notes==='Seat setting 3'&&same(createdCustom.plans,customBefore.plans)&&protectedData(createdCustom,customBefore),'exact saved definition and protected training');
            (await wait(()=>button('Edit definition'),'edit definition')).click();await wait(()=>host.querySelector('[data-custom-definition-form]'),'edit definition form');
            field('customExerciseName','Personal bench setup B');field('customExerciseNotes','Seat setting 4');
            (await wait(()=>button('Review custom definition'),'review edited definition')).click();
            (await wait(()=>button('Save reviewed definition'),'save edited definition')).click();
            await wait(()=>host.querySelector('[data-custom-definition]')?.textContent.includes('Personal bench setup B')&&settled(),'definition edited');
            (await wait(()=>button('Review archive definition'),'archive definition')).click();
            (await wait(()=>button('Save reviewed definition'),'save archive')).click();
            await wait(()=>!host.querySelector('[data-custom-definition]')&&settled(),'definition archived');
            const checkbox=library.querySelector('input[type="checkbox"]');checkbox.click();
            (await wait(()=>button('Review restore definition'),'restore archived definition')).click();
            (await wait(()=>button('Save reviewed definition'),'save restore')).click();
            await wait(()=>host.querySelector('[data-custom-definition]')&&button('Review archive definition')&&settled(),'definition restored');
            const restoredCustom=await store.read(),events=restoredCustom.profileEvents.slice(customBefore.profileEvents?.length??0);
            check(events.length===4&&events.every(e=>e.value.exerciseId===definition.exerciseId)&&events[2].value.archived&&!events[3].value.archived&&events[3].value.notes==='Seat setting 4'&&same(restoredCustom.plans,customBefore.plans)&&protectedData(restoredCustom,customBefore),'custom identity and revision history retained');
            const customEvidence={created:true,edited:true,archived:true,restored:true,cancel:true,stableIdentity:true,historyUnchanged:true};
            console.log('M3E_CUSTOM_EXERCISE_DEFINITIONS',JSON.stringify(customEvidence));
            const evidence={actualWorkouts:12,review:true,reset:true,cancel:true,applied:true,undo:true,separatePermission:true,phaseRenewal:true,renewalCancel:true,renewalUndo:true,sets:[53,41,43,45],anchors:2,recipeReady:true,historyUnchanged:true,customDefinitions:customEvidence};
            console.log('M3E_FUTURE_PHASE_STRATEGY',JSON.stringify(evidence));return evidence;
        }
        const editor=await wait(()=>host.querySelector('[data-future-topology-editor]'),'topology editor');editor.open=true;
        const form=editor.querySelector('form');check(form,'eligible topology form');
        const edit=async()=>{select(form.elements.topologySplit,destinationSplit);await wait(()=>form.elements.topologySplit.value===destinationSplit,'split edit');
            select(form.elements.topologyDays,String(destinationDays));select(form.elements['priority-biceps'],'high');
            await wait(()=>host.querySelector('[data-topology-local-comparison]')?.textContent.includes('Biceps: Normal → High'),'local priority comparison');
            if(anchored){const mapping=host.querySelector('[data-topology-anchor-mapping]');check(mapping&&mapping.querySelectorAll('select').length===2,'all authored exposures shown');
                check(form.elements['anchor-day-0'].value===''&&form.elements['anchor-day-1'].value===''&&!button('Review future programming'),'explicit reassignment required after split change');
                select(form.elements['anchor-day-0'],'d1');await wait(()=>form.elements['anchor-day-0'].value==='d1','bench assignment');
                check(!button('Review future programming'),'unmapped squat blocks review');select(form.elements['anchor-day-1'],'d2');
                await wait(()=>button('Review future programming'),'all anchors mapped');}};
        if(rolling&&anchored){
            // Review a third exposure on the same actual completed source.
            // Do not alter the previously accepted two-anchor continuation.
            const add=async(exercise,day)=>{
                (await wait(()=>button('Add strength lift'),'add optional third exposure')).click();
                await wait(()=>form.elements['new-lift-0'],'third exposure fields');
                select(form.elements['new-lift-0'],exercise);select(form.elements['new-lift-day-0'],day);
                select(form.elements['new-lift-role-0'],'secondary_strength');
                await wait(()=>form.elements['new-lift-0'].value===exercise&&form.elements['new-lift-day-0'].value===day&&form.elements['new-lift-role-0'].value==='secondary_strength','local third exposure selection');
            };
            await add('barbell_bench','d1');
            check(!button('Review future programming')&&same(before,await store.read()),'duplicate retained exposure blocks local review');
            (await wait(()=>button('Remove lift'),'remove duplicate draft')).click();
            await wait(()=>!form.elements['new-lift-0'],'duplicate draft removed');
            const extra={dayId:'d2',exerciseId:'incline_db_press',sets:3,role:'secondary_strength'};
            await add(extra.exerciseId,extra.dayId);
            const current=p.preferences.anchors,request={operation:'advance_future_topology',sourcePlanId:planId,expectedWorkspaceRevision:before.revision,
                expectedPlanRevision:p.revision,targetPolicyVersion:p.policyVersion,asOf:Date.parse(reviewDate+'T12:00Z'),blockId:'additional-anchor-review',
                futureTopology:{split:p.preferences.split,days:p.preferences.days,musclePriorities:p.preferences.musclePriorities,anchorDayIds:current.map(a=>a.dayId),newAnchors:[extra]}};
            const duplicate=structuredClone(request);duplicate.futureTopology.newAnchors=[{...extra,dayId:current[0].dayId,exerciseId:current[0].exerciseId}];
            check((await controller.reviewPlan(duplicate)).reason==='FUTURE_TOPOLOGY_DUPLICATE_ANCHOR_MAPPING'&&same(before,await store.read()),'duplicate existing anchor refused by engine');
            const reference=await controller.reviewPlan(request);
            check(reference.status==='operation_review','additional anchor canonical review '+JSON.stringify({reason:reference.reason,detail:reference.detail}).slice(0,4000));
            const proposal=reference.proposal.plan,week=proposal.weeks.at(-1),all=[...current,extra],disclosure=reference.proposal.transition.futureTopologyConsent;
            check(same(proposal.preferences.anchors,all)&&same(proposal.constructionRecipe.input.phases[0].anchors,all)&&
                same(disclosure.newStrengthExposures,[extra])&&disclosure.anchorChanges.length===2&&
                week.audit.workingSets>=p.weeks.at(-1).audit.workingSets&&all.every(a=>week.sessions.find(s=>s.dayId===a.dayId)?.exercises.some(e=>e.exerciseId===a.exerciseId&&e.sets===a.sets&&e.prescription.role===a.role))&&
                same(before,await store.read()),'exact retained and added executable anchor review');
            (await wait(()=>button('Review future programming'),'mounted third exposure review')).click();
            const panel=await wait(()=>host.querySelector('[data-future-topology-consent]')&&host.querySelector('main')?.getAttribute('aria-busy')==='false'&&host.querySelector('[data-future-topology-consent]'),'mounted third exposure consent');
            check(panel.querySelectorAll('[data-reviewed-new-lift]').length===1&&panel.querySelector('[data-reviewed-new-lift]').dataset.reviewedNewLift===extra.exerciseId&&
                panel.querySelector('[data-reviewed-new-lift]').dataset.reviewedDay===extra.dayId&&panel.querySelector('[data-reviewed-anchor-mapping]')&&
                !button('Apply reviewed future programming')&&same(before,await store.read()),'separate exact third exposure consent');
            (await wait(()=>button('Cancel review'),'cancel additional exposure')).click();
            await wait(()=>!host.querySelector('[data-future-topology-consent]'),'additional exposure cancellation');
            (await wait(()=>button('Reset topology choices'),'reset additional exposure draft')).click();
            await wait(()=>!form.elements['new-lift-0']&&!host.querySelector('[data-topology-local-comparison]'),'additional exposure reset');
            check(same(before,await store.read()),'additional exposure preview and cancellation immutable');
            console.log('M3E_ADDITIONAL_STRENGTH_EXPOSURE_REVIEW',JSON.stringify({actualPredecessors:6,retained:current,added:extra,workingSets:[p.weeks.at(-1).audit.workingSets,week.audit.workingSets],separateConsent:true,duplicateRefused:true,cancel:true,historyUnchanged:true}));
        }
        await edit();(await wait(()=>button('Reset topology choices'),'reset topology')).click();
        await wait(()=>!host.querySelector('[data-topology-local-comparison]'),'local topology reset');
        if(anchored)check(form.elements['anchor-day-0'].value==='d1'&&form.elements['anchor-day-1'].value==='d3','reset restores original required days');
        check(same(before,await store.read()),'topology local edits read only');
        await edit();
        const review=async()=>{(await wait(()=>button('Review future programming'),'review topology')).click();
            await wait(()=>host.querySelector('[data-future-topology-consent]')&&host.querySelector('main')?.getAttribute('aria-busy')==='false','topology reviewed');};
        await review();check(same(before,await store.read()),'topology review read only');
        if(renewed||rolling||advancedTopology){
            const text=host.querySelector('[data-topology-working-sets]').textContent;
            const match=text.match(/(\d+)\s*→\s*(\d+)/);
            check(match&&Number(match[1])===previousSets&&Number(match[2])>=previousSets,'reviewed renewed topology dose');
            nextSets=Number(match[2]);
        }
        check(host.querySelector('[data-topology-working-sets]').textContent.includes(previousSets+' → '+nextSets)&&host.querySelector('[data-reviewed-week-card]'),'exact executable topology comparison');
        if(rolling)check(host.querySelector('[data-topology-rolling-history]')?.textContent.includes('104 archived weeks retained · 1 active weeks · 105 total weeks'),'exact rolling topology review');
        if(advancedTopology){
            disclosedCapacity=[...host.querySelectorAll('[data-topology-capacity]')].map(n=>({dayId:n.dataset.topologyCapacity,seconds:+n.dataset.seconds,
                maximumSeconds:+n.dataset.maximumSeconds,visits:+n.dataset.visits,maxVisits:+n.dataset.maxVisits,barbellVisits:+n.dataset.barbellVisits,maxBarbellVisits:+n.dataset.maxBarbellVisits}));
            disclosedDirectDose=[...host.querySelectorAll('[data-topology-direct-dose]')].map(n=>({id:n.dataset.topologyDirectDose,before:+n.dataset.before,
                after:+n.dataset.after,min:+n.dataset.min,max:+n.dataset.max}));
            check(disclosedCapacity.length===5&&disclosedCapacity.every(d=>d.maximumSeconds===7200&&d.seconds<=d.maximumSeconds&&d.visits<=d.maxVisits&&d.barbellVisits<=d.maxBarbellVisits)&&
                disclosedDirectDose.length===p.weeks.at(-1).audit.ledgers.filter(t=>t.id.startsWith('direct.')).length&&
                disclosedDirectDose.every(d=>d.before===p.weeks.at(-1).audit.ledgers.find(t=>t.id===d.id)?.actual&&d.after>=d.min&&d.after<=d.max),'exact advanced capacity and dose review');
            if(typeof window.captureRenewedTopology==='function'){
                for(const [selector,name] of [['[data-topology-capacity-review]','advanced-topology-capacity'],['[data-topology-direct-dose-review]','advanced-topology-direct-dose']]){
                    host.querySelector(selector).scrollIntoView({block:'start'});await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
                    await window.captureRenewedTopology(name);
                }
            }
        }
        if(anchored){const mapping=host.querySelector('[data-reviewed-anchor-mapping]');check(mapping&&mapping.textContent.includes('D3 → D2')&&mapping.textContent.includes('3 sets'),'exact reviewed lift mapping');
            if(renewed&&typeof window.captureRenewedTopology==='function'){
                mapping.scrollIntoView({block:'center'});await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
                await window.captureRenewedTopology('renewed-topology-authored-lift-review');
            }}
        check(!button('Apply reviewed future programming'),'topology separate consent required');
        (await wait(()=>button('Cancel review'),'cancel topology')).click();await wait(()=>!host.querySelector('[data-future-topology-consent]'),'cancel settled');
        check(same(before,await store.read()),'topology cancellation read only');
        await review();host.querySelector('input[name="futureTopologyConsent"]').click();
        (await wait(()=>button('Apply reviewed future programming'),'apply topology')).click();
        await wait(()=>button('Undo last settings change')&&!host.querySelector('[data-future-topology-consent]')&&host.querySelector('main')?.getAttribute('aria-busy')==='false','topology applied');
        const after=await store.read(),next=after.plans.find(p=>p.id===planId);
        check(next.preferences.split===destinationSplit&&next.preferences.days===destinationDays&&next.preferences.musclePriorities.biceps==='high'&&next.weeks.at(-1).audit.workingSets===nextSets&&
            (rolling?next.archivedBlocks?.length===1&&same(next.archivedBlocks[0].weeks,p.weeks)&&next.weeks.length===1:same(next.weeks.slice(0,-1),p.weeks))&&
            same(after.finishedWorkouts,before.finishedWorkouts)&&same(after.coachingReceipts,before.coachingReceipts)&&
            same(after.plans.filter(x=>x.id!==planId),before.plans.filter(x=>x.id!==planId)),'topology actual apply and exact history');
        if(advancedTopology){
            const last=next.weeks.at(-1);
            check(next.preferences.experience==='advanced'&&next.preferences.volumeApproach==='high_volume'&&next.preferences.musclePriorities.chest==='high'&&
                disclosedCapacity.every(d=>{const a=last.audit.days.find(x=>x.dayId===d.dayId),l=last.constructionLimits.days.find(x=>x.dayId===d.dayId);
                    return a.seconds===d.seconds&&a.visits===d.visits&&a.barbellVisits===d.barbellVisits&&l.maximumSeconds===d.maximumSeconds&&l.maxVisits===d.maxVisits&&l.maxBarbellVisits===d.maxBarbellVisits;})&&
                disclosedDirectDose.every(d=>{const t=last.audit.ledgers.find(x=>x.id===d.id);return t.actual===d.after&&t.min===d.min&&t.max===d.max;})&&
                last.sessions.every(s=>s.exercises.every(e=>e.sets>=2||e.prescription.role.endsWith('_strength'))),'exact approved advanced dose, capacity and multi-set accessories');
        }
        if(anchored){const expected=initialAnchors.map((a,i)=>({...a,dayId:['d1','d2'][i]}));
            check(same(next.preferences.anchors,expected)&&same(next.constructionRecipe.input.phases[0].anchors,expected)&&expected.every(a=>next.weeks.at(-1).sessions.find(s=>s.dayId===a.dayId).exercises.some(e=>e.exerciseId===a.exerciseId&&e.sets===a.sets&&e.prescription.role===a.role)),'exact authored executable exposures and recipe');}
        if(renewed||initialReplay){
            const last=next.weeks.at(-1),d=last.renewedTopologyDecision;
            check(d&&same(d.evidenceWeekIds,p.weeks.slice(-2).map(x=>x.id))&&same(d.sourceRecipe,p.constructionRecipe)&&
                (initialReplay?d.sourceBoundary==='initial_native':d.sourceBoundary===undefined),'exact topology decision');
            await (await import('./browser-ui-navigation-pilot.mjs')).navigateTrainingPage(document,'Program');
            const scope=await wait(()=>host.querySelector('[data-reconstruction-start-week]:not(:disabled)'),'topology scope');
            select(scope,last.id);await wait(()=>host.querySelector('[data-reconstruction-selected-count]')?.textContent==='1'&&(!rolling||
                host.querySelector('[data-reconstruction-archived-count]')?.textContent==='104'&&host.querySelector('[data-reconstruction-outside-count]')?.textContent==='104'),'exact topology scope');
            for(const operation of ['Optimize','Refresh']){
                const result=await ui.reviewReconstruction({workspaceRevision:after.revision,operation:operation.toLowerCase(),fromWeekId:last.id});
                check(result.status==='operation_unchanged'&&result.evidence?.renewedTopologyDecisionReplayed&&
                    (!initialReplay||result.evidence.initialTopologyDecisionReplayed===true)&&(!rolling||result.evidence.rollingHistoryReplayed===true&&
                        result.evidence.archivedWeeksVerified===104&&result.evidence.sourceActiveWeeks===104)&&result.evidence.workingSets===nextSets,'exact topology reconstruction '+JSON.stringify(result));
                (await wait(()=>button(operation),'mounted '+operation)).click();
                await wait(()=>host.querySelector('main')?.getAttribute('aria-busy')==='false'&&[...host.querySelectorAll('[role="status"]')].some(n=>n.textContent.includes(operation+': already up to date. Reconstructed '+nextSets+' working sets')),'mounted reconstruction result');
                check(same(after,await store.read()),'topology reconstruction immutable');
            }
            const {reviewRenewedOrdinaryReconstruction}=await import('./plan-operations.mjs');
            const req={operation:'optimize',sourcePlanId:planId,expectedWorkspaceRevision:after.revision,expectedPlanRevision:next.revision,targetPolicyVersion:next.policyVersion,scopeWeekIds:[last.id]};
            const missing=structuredClone(after);missing.finishedWorkouts.pop();
            check((await reviewRenewedOrdinaryReconstruction(missing,req,EXERCISES)).status!=='operation_unchanged','missing topology actual refusal');
            const altered=structuredClone(after);altered.plans.find(x=>x.id===planId).weeks.at(-1).renewedTopologyDecision.sourcePlanFingerprint='0'.repeat(64);
            check((await reviewRenewedOrdinaryReconstruction(altered,req,EXERCISES)).status!=='operation_unchanged','tampered topology source refusal');
            if(rolling){
                const layout=structuredClone(after);layout.plans.find(x=>x.id===planId).weeks.at(-1).renewedTopologyDecision.sourceHistoryLayoutFingerprint='0'.repeat(64);
                check((await reviewRenewedOrdinaryReconstruction(layout,req,EXERCISES)).status!=='operation_unchanged','tampered historical layout refused');
            }
            await (await import('./browser-ui-navigation-pilot.mjs')).navigateTrainingPage(document,'Program');
            (await wait(()=>button('Open coaching workspace'),'return to Coach')).click();
        }
        (await wait(()=>button('Undo last settings change'),'undo topology')).click();
        await wait(()=>!button('Undo last settings change')&&host.querySelector('main')?.getAttribute('aria-busy')==='false','topology undo settled');
        const undone=await store.read(),restored=undone.plans.find(p=>p.id===planId);
        check(same(restored.preferences,p.preferences)&&same(restored.weeks,p.weeks)&&same(restored.constructionRecipe,p.constructionRecipe)&&same(undone.finishedWorkouts,before.finishedWorkouts)&&same(undone.coachingReceipts,before.coachingReceipts),'topology exact undo');
        const evidence={review:true,cancel:true,consent:true,applied:true,undo:true,historyUnchanged:true,previousSets,nextSets,days:destinationDays,localReset:true,...(anchored?{anchors:2,benchDay:'d1',squatDay:'d2',explicitMappingRequired:true}:{})};
        if(renewed||initialReplay)Object.assign(evidence,{actual:true,actualWorkouts:advancedTopology?10:renewed?9:6,renewedTopologyDecisionReplayed:true,
            ...(advancedTopology?{advancedHighVolume:true,exactCapacityDisclosure:true,exactDirectDoseDisclosure:true,capacity:disclosedCapacity,directDose:disclosedDirectDose}:{}),
            ...(initialReplay?{initialTopologyDecisionReplayed:true}:{}),...(rolling?{rollingHistoryReplayed:true,archivedWeeks:104,activeWeeks:1,
                historicalSkippedSessions:306,actualBoundaryWorkouts:6,tamperedLayoutRefused:true}:{}),operations:['Optimize','Refresh'],missingActualRefused:true,tamperedSourceRefused:true});
        console.log(renewed?'M3E_RENEWED_FUTURE_TOPOLOGY':anchored?'M3E_FUTURE_TOPOLOGY_AUTHORED_ANCHORS':'M3E_FUTURE_TOPOLOGY',JSON.stringify(evidence));
        if(rolling&&anchored){
            // Execute the optional third exposure only after the original
            // two-anchor rolling topology review, reconstruction and undo.
            const sourceWorkspace=await store.read(),source=sourceWorkspace.plans.find(x=>x.id===planId),
                extra={dayId:'d2',exerciseId:'incline_db_press',sets:3,role:'secondary_strength'},
                all=[...source.preferences.anchors,extra],nav=(await import('./browser-ui-navigation-pilot.mjs')).navigateTrainingPage;
            const mount=async key=>{
                const session=createTrainingScreenSession(controller,{today:()=>reviewDate,
                    clock:()=>({timebaseId:key,wallMs:Date.parse(reviewDate+'T12:00Z'),elapsedMs:0}),newId:()=>key+'-'+(++serial)});
                await session.select(planId);
                const previousPage=host.querySelector('main[data-rewrite-page]');
                root.render(createElement(RewriteTrainingScreen,{key,session}));
                // React root.render schedules a new keyed tree. Do not click a
                // stale tab in the previous tree before the new Home mounts.
                await wait(()=>{const page=host.querySelector('main[data-rewrite-page]');
                    return page&&page!==previousPage&&page.dataset.rewritePage==='Home'&&page.getAttribute('aria-busy')==='false';},'fresh additional exposure Home mounted');
                await nav(document,'Program');(await wait(()=>button('Open coaching workspace'),'open additional exposure Coach')).click();
                await wait(()=>host.querySelector('main[data-rewrite-page="Coach"]')?.getAttribute('aria-busy')==='false','additional exposure Coach ready');
                return session;
            };
            const editAdditional=async()=>{
                const ed=await wait(()=>host.querySelector('[data-future-topology-editor]'),'additional exposure editor');ed.open=true;
                const form=ed.querySelector('form');
                check(source.preferences.anchors.every((a,i)=>form.elements['anchor-day-'+i].value===a.dayId),'retained original anchor days');
                (await wait(()=>button('Add strength lift'),'add third exposure')).click();
                await wait(()=>form.elements['new-lift-0'],'third exposure form');
                select(form.elements['new-lift-0'],extra.exerciseId);select(form.elements['new-lift-day-0'],extra.dayId);
                select(form.elements['new-lift-role-0'],extra.role);
                await wait(()=>button('Review future programming')&&form.elements['new-lift-0'].value===extra.exerciseId&&
                    form.elements['new-lift-day-0'].value===extra.dayId&&form.elements['new-lift-role-0'].value===extra.role,'valid additional exposure');
            };
            const reviewAdditional=async()=>{
                (await wait(()=>button('Review future programming'),'review third exposure')).click();
                const panel=await wait(()=>host.querySelector('[data-future-topology-consent]')&&host.querySelector('main')?.getAttribute('aria-busy')==='false'&&
                    host.querySelector('[data-future-topology-consent]'),'third exposure review');
                const item=panel.querySelector('[data-reviewed-new-lift]');
                check(panel.querySelectorAll('[data-reviewed-new-lift]').length===1&&item.dataset.reviewedNewLift===extra.exerciseId&&
                    item.dataset.reviewedDay===extra.dayId&&+item.dataset.reviewedSets===extra.sets&&item.dataset.reviewedRole===extra.role&&
                    panel.querySelector('[data-reviewed-anchor-mapping]')&&!button('Apply reviewed future programming'),'exact third exposure separate consent');
                if(typeof window.captureRenewedTopology==='function'){
                    item.scrollIntoView({block:'center'});await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
                    await window.captureRenewedTopology('additional-strength-exposure-consent');
                }
                return panel;
            };
            const applyAdditional=async panel=>{
                panel.querySelector('input[name="futureTopologyConsent"]').click();
                (await wait(()=>button('Apply reviewed future programming'),'approve third exposure')).click();
                await wait(()=>button('Undo last settings change')&&!host.querySelector('[data-future-topology-consent]')&&
                    host.querySelector('main')?.getAttribute('aria-busy')==='false','third exposure applied');
            };
            let screen=await mount('additional-exposure');await editAdditional();
            const base=await store.read(),basePlan=base.plans.find(x=>x.id===planId);
            check(same(basePlan,source)&&same(base.finishedWorkouts,sourceWorkspace.finishedWorkouts)&&same(base.coachingReceipts,sourceWorkspace.coachingReceipts),'additional source unchanged');
            let panel=await reviewAdditional();check(same(base,await store.read()),'third exposure preview read only');
            await applyAdditional(panel);
            const approved=await store.read(),plan=approved.plans.find(x=>x.id===planId),week=plan.weeks.at(-1);
            const request={operation:'advance_future_topology',sourcePlanId:planId,expectedWorkspaceRevision:base.revision,
                expectedPlanRevision:basePlan.revision,targetPolicyVersion:basePlan.policyVersion,asOf:Date.parse(reviewDate+'T12:00Z'),blockId:week.blockId,
                futureTopology:{split:source.preferences.split,days:source.preferences.days,musclePriorities:source.preferences.musclePriorities,
                    anchorDayIds:source.preferences.anchors.map(a=>a.dayId),newAnchors:[extra]}};
            const {reviewPlanOperation,reviewRenewedOrdinaryReconstruction}=await import('./plan-operations.mjs');
            const reference=await reviewPlanOperation(base,request);
            check(reference.status==='operation_review'&&same(reference.proposal.plan,plan)&&
                same(plan.preferences.anchors,all)&&same(plan.constructionRecipe.input.phases[0].anchors,all)&&
                same(plan.preferences.musclePriorities,source.preferences.musclePriorities)&&
                week.audit.status==='pass'&&week.audit.workingSets>=source.weeks.at(-1).audit.workingSets&&
                all.every(a=>week.sessions.find(s=>s.dayId===a.dayId)?.exercises.some(e=>e.exerciseId===a.exerciseId&&e.sets===a.sets&&e.prescription.role===a.role))&&
                same(plan.archivedBlocks?.[0]?.weeks,source.weeks)&&same(approved.finishedWorkouts,base.finishedWorkouts)&&same(approved.coachingReceipts,base.coachingReceipts),
                'exact additional canonical review and immutable archive '+JSON.stringify({reason:reference.reason,sets:week.audit.workingSets}));
            await nav(document,'Program');
            const scope=await wait(()=>host.querySelector('[data-reconstruction-start-week]:not(:disabled)'),'third exposure reconstruction scope');
            select(scope,week.id);await wait(()=>host.querySelector('[data-reconstruction-selected-count]')?.textContent==='1','third exposure exact scope');
            for(const operation of ['Optimize','Refresh']){
                const result=await screen.reviewReconstruction({workspaceRevision:approved.revision,operation:operation.toLowerCase(),fromWeekId:week.id});
                check(result.status==='operation_unchanged'&&result.evidence?.renewedTopologyDecisionReplayed&&result.evidence?.rollingHistoryReplayed&&
                    result.evidence.workingSets===week.audit.workingSets,'exact additional exposure reconstruction '+JSON.stringify(result));
                (await wait(()=>button(operation),'mounted third exposure '+operation)).click();
                await wait(()=>host.querySelector('main')?.getAttribute('aria-busy')==='false'&&[...host.querySelectorAll('[role="status"]')].some(n=>
                    n.textContent.includes(operation+': already up to date. Reconstructed '+week.audit.workingSets+' working sets')),'actual third exposure reconstruction');
                check(same(approved,await store.read()),'third exposure reconstruction immutable');
            }
            const req={operation:'optimize',sourcePlanId:planId,expectedWorkspaceRevision:approved.revision,expectedPlanRevision:plan.revision,
                targetPolicyVersion:plan.policyVersion,scopeWeekIds:[week.id]};
            const missing=structuredClone(approved);missing.finishedWorkouts.pop();
            check((await reviewRenewedOrdinaryReconstruction(missing,req,EXERCISES)).status!=='operation_unchanged','additional missing predecessor refused');
            const tampered=structuredClone(approved);tampered.plans.find(x=>x.id===planId).weeks.at(-1).renewedTopologyDecision.sourcePlanFingerprint='0'.repeat(64);
            check((await reviewRenewedOrdinaryReconstruction(tampered,req,EXERCISES)).status!=='operation_unchanged','additional tampered source refused');
            await nav(document,'Program');(await wait(()=>button('Open coaching workspace'),'return additional Coach')).click();
            (await wait(()=>button('Undo last settings change'),'undo third exposure')).click();
            await wait(()=>!button('Undo last settings change')&&host.querySelector('main')?.getAttribute('aria-busy')==='false','additional exposure undone');
            const undone=await store.read(),up=undone.plans.find(x=>x.id===planId);
            check(same(up.weeks,source.weeks)&&same(up.archivedBlocks,source.archivedBlocks)&&same(up.preferences,source.preferences)&&
                same(up.constructionRecipe,source.constructionRecipe)&&same(undone.finishedWorkouts,base.finishedWorkouts)&&same(undone.coachingReceipts,base.coachingReceipts),'exact third exposure undo');
            screen=await mount('additional-reapply');await editAdditional();panel=await reviewAdditional();await applyAdditional(panel);
            w=await store.read();const applied=w.plans.find(x=>x.id===planId).weeks.at(-1);
            check(same(applied.sessions,week.sessions)&&same(applied.audit,week.audit)&&same(w.finishedWorkouts,base.finishedWorkouts),'exact third exposure reapply');
            const gym=w.gymRegistry.gyms.find(g=>g.id===gymId),known=new Set(gym.movements.map(m=>m.exerciseId)),
                added=[...new Set(applied.sessions.flatMap(d=>d.exercises.map(e=>e.exerciseId)))].filter(id=>!known.has(id));
            if(added.length){
                const request={operationId:'additional-exposure-gym',expectedWorkspaceRevision:w.revision,expectedRegistryRevision:w.gymRegistry.revision,
                    defaultGymId:w.gymRegistry.defaultGymId,gyms:w.gymRegistry.gyms.map(g=>g.id!==gymId?g:{...g,movements:[...g.movements,
                        ...added.map(exerciseId=>({exerciseId,defaultId:exerciseId,variants:[{id:exerciseId,label:exerciseId,active:true,
                            stockId:'topology-stock',attachments:['none'],defaultAttachmentId:'none'}]}))]})};
                const reviewed=await controller.reviewGyms(request);
                check(reviewed.status==='gym_registry_review','additional equipment review');
                check((await controller.saveGyms({request,review:reviewed,approval:{accepted:true,fingerprint:reviewed.approvalFingerprint}})).status==='gym_registry_update_ready','additional equipment registered');
                w=await store.read();
            }
            const startWorkspace=w;
            for(const [j,offset] of [14,16,18].entries()){
                const today=dateAt(offset),plan=w.plans.find(x=>x.id===planId),slot=calendarToday(plan,today).next,day=applied.sessions[j],
                    workoutId=fixtureId+'-extra-'+j;
                check(slot?.weekId===applied.id&&slot.dayId===day.dayId,'additional exact scheduled slot');
                const started=await controller.start({expectedWorkspaceRevision:w.revision,expectedPlanRevision:plan.revision,planId,sessionId:slot.id,
                    workoutId,today,issuedAt:Date.parse(today+'T15:00Z'),equipment:day.exercises.map(e=>({slotId:e.slotId,gymId,equipmentInstanceId:e.exerciseId,
                        attachmentId:'none',inventory:topologyInventory,calibrationLoad:50}))});
                check(started.status==='training_ready','additional actual issuance '+JSON.stringify(started).slice(0,2500));w=await store.read();
                const issued=w.activeWorkout.rows.filter(r=>r.kind==='working');
                check(issued.length===day.exercises.reduce((n,e)=>n+e.sets,0)&&day.exercises.every(e=>issued.filter(r=>r.identity.slotId===e.slotId&&r.identity.exerciseId===e.exerciseId).length===e.sets),'exact additional issued working rows');
                for(const operation of ['optimize','refresh']){
                    const activeRequest={...req,operation,expectedWorkspaceRevision:w.revision,expectedPlanRevision:w.plans.find(p=>p.id===planId).revision,scopeWeekIds:[applied.id]};
                    const locked=await reviewRenewedOrdinaryReconstruction(w,activeRequest,EXERCISES);
                    check(locked.status==='operation_unresolved'&&locked.detail==='INVALID_OR_STALE_RECONSTRUCTION'&&same(w,await store.read()),'active workout reconstruction refused');
                }
                const event=async(type,extra={})=>{const a=w.activeWorkout,result=await controller.event({expectedWorkspaceRevision:w.revision,today,event:{
                    id:workoutId+'-'+a.revision,type,workoutId,expectedRevision:a.revision,at:a.lastEventAt+1000,...extra}});
                    check(result.status==='training_ready','additional actual event '+JSON.stringify(result).slice(0,2000));w=await store.read();};
                for(const row of w.activeWorkout.rows)await event('complete',{rowId:row.id,actual:{load:row.target.load,reps:row.target.reps,rir:row.target.rir,unit:'lb'}});
                await event('finish');
                const receipts=w.coachingReceipts.filter(r=>r.workoutId===workoutId);
                check(receipts.length===day.exercises.length&&day.exercises.every(e=>receipts.some(r=>r.identity.slotId===e.slotId&&
                    r.identity.exerciseId===e.exerciseId&&r.sets.length===e.sets&&r.sets.every(x=>x.status==='performed'))),'additional exact actual receipts');
            }
            const final=w.plans.find(x=>x.id===planId),completed=final.weeks.at(-1),receipts=w.coachingReceipts.filter(r=>r.weekId===completed.id);
            check(completed.status==='completed'&&same(completed.sessions,applied.sessions)&&same(completed.audit,applied.audit)&&
                same(final.preferences.anchors,all)&&same(final.archivedBlocks,startWorkspace.plans.find(x=>x.id===planId).archivedBlocks)&&
                same(w.finishedWorkouts.slice(0,base.finishedWorkouts.length),base.finishedWorkouts)&&same(w.coachingReceipts.slice(0,base.coachingReceipts.length),base.coachingReceipts)&&
                w.finishedWorkouts.length===base.finishedWorkouts.length+3&&receipts.reduce((n,r)=>n+r.sets.filter(x=>x.status==='performed').length,0)===applied.audit.workingSets&&
                all.every(a=>receipts.some(r=>r.dayId===a.dayId&&r.identity.exerciseId===a.exerciseId&&r.sets.length===a.sets)),'exact completed third exposure and protected archive');
            for(const operation of ['optimize','refresh']){
                const locked=await reviewRenewedOrdinaryReconstruction(w,{...req,operation,expectedWorkspaceRevision:w.revision,expectedPlanRevision:final.revision,scopeWeekIds:[completed.id]},EXERCISES);
                check(locked.status==='operation_unresolved'&&locked.detail==='EXACT_UNISSUED_TOPOLOGY_SCOPE_REQUIRED'&&same(w,await store.read()),'completed additional exposure reconstruction locked');
            }
            // Verify the real History destination displays the newly issued
            // movement using completed snapshots, without rewriting them.
            const historyDate=dateAt(19),historyUi=createTrainingScreenSession(controller,{today:()=>historyDate,
                clock:()=>({timebaseId:'additional-exposure-history',wallMs:Date.parse(historyDate+'T12:00Z'),elapsedMs:0}),newId:()=>fixtureId+'-extra-history-'+(++serial)});
            await historyUi.select(planId);const oldPage=host.querySelector('main[data-rewrite-page]');
            root.render(createElement(RewriteTrainingScreen,{key:'additional-exposure-history',session:historyUi}));
            await wait(()=>{const page=host.querySelector('main[data-rewrite-page]');return page&&page!==oldPage&&page.dataset.rewritePage==='Home'&&page.getAttribute('aria-busy')==='false';},'fresh additional history Home');
            await nav(document,'History');
            const filter=await wait(()=>host.querySelector('[data-history-exercise-filter]:not(:disabled)'),'additional movement history filter');
            check([...filter.options].some(o=>o.value===extra.exerciseId),'new movement available in history filter');
            select(filter,extra.exerciseId);
            const draftScope=await wait(()=>host.querySelector('[data-history-equipment-filter]:not(:disabled)'),'equipment scope available before first filter submission');
            check(draftScope.options.length>1&&host.querySelector('[data-training-history]')?.dataset.historyAppliedEquipmentScope==='',
                'exercise and physical equipment can be selected together before applying');
            (await wait(()=>button('Apply history filters'),'apply additional movement history')).click();
            const history=await controller.readHistory({filter:{exerciseId:extra.exerciseId}}),expected=w.finishedWorkouts.filter(x=>x.rows.some(r=>r.kind==='working'&&r.status==='performed'&&r.identity.exerciseId===extra.exerciseId));
            check(history.status==='training_history_ready'&&history.workouts.length===expected.length&&history.workouts.every(x=>expected.some(y=>y.workoutId===x.workoutId)),'exact additional movement verified history');
            const target=history.workouts.find(x=>x.workoutId===fixtureId+'-extra-1');
            check(target?.rows.filter(r=>r.kind==='working'&&r.status==='performed'&&r.identity.exerciseId===extra.exerciseId&&r.actual?.unit==='lb').length===extra.sets,'exact performed incline history');
            const historyCard=await wait(()=>host.querySelector('[data-history-match-count="'+expected.length+'"]')&&host.querySelector('main')?.getAttribute('aria-busy')==='false'&&host.querySelector('[data-history-workout="'+target.workoutId+'"]'),'mounted additional exposure history');
            check(same([...historyCard.querySelectorAll('[data-history-row]')].map(r=>r.dataset.historyRow),target.rows.map(r=>r.id))&&same(w,await store.read()),'all actual historical rows retained and no writes');
            const primary=host.querySelector('.wpb-rewrite-navigation .wpb-tabbar'),historyMain=host.querySelector('main[data-rewrite-page="History"]');
            const bounds=element=>element.getBoundingClientRect();
            const noOverlap=()=>{const a=bounds(primary),b=bounds(historyMain);return a.width>0&&a.height>0&&b.width>0&&b.height>0&&
                (a.top>=b.bottom-1||a.bottom<=b.top+1||a.right<=b.left+1||a.left>=b.right-1);};
            check(noOverlap()&&getComputedStyle(historyMain).overflowY==='auto'&&host.id==='root','isolated History uses production scroll boundary and nonoverlapping navigation');
            const matchingIds=target.rows.filter(r=>r.kind==='working'&&r.status==='performed'&&r.identity.exerciseId===extra.exerciseId).map(r=>r.id);
            const jump=historyCard.querySelector('[data-history-show-matches]');
            check(jump?.dataset.historyShowMatches===String(extra.sets)&&same([...historyCard.querySelectorAll('[data-history-matching-row]')].map(r=>r.dataset.historyMatchingRow),matchingIds),'exact matching row markers and count');
            jump.click();
            const matchedHeading=historyCard.querySelector('[data-history-matching-row] h4');
            await wait(()=>historyCard.querySelector('[data-history-recorded-rows]')?.open&&document.activeElement===matchedHeading,'matching History jump focuses exact recorded set');
            await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
            const chrome=historyMain.querySelector('.wpb-rewrite-chrome');
            const opaque=el=>{const color=getComputedStyle(el).backgroundColor;return !!color&&color!=='transparent'&&!/^rgba\(.*,[ ]*0\)$/.test(color);};
            const visibleHeading=heading=>{const a=bounds(heading),b=bounds(historyMain),c=bounds(chrome),n=bounds(primary);
                return noOverlap()&&a.top>=Math.max(b.top,c.bottom)-1&&a.bottom<=b.bottom+1&&
                    (a.bottom<=n.top+1||a.left>=n.right-1||a.right<=n.left+1);};
            check(opaque(chrome)&&opaque(primary)&&getComputedStyle(document.documentElement).getPropertyValue('--wpb-theme-bg').trim()&&
                parseFloat(getComputedStyle(historyMain).scrollPaddingTop)>=bounds(chrome).height&&visibleHeading(matchedHeading),
                'opaque themed sticky chrome and measured scroll clearance');
            const inspectButtons=[...historyCard.querySelectorAll('[data-history-inspect-row]')];
            const actualTarget=t=>t?(`${t.load} ${t.unit} · ${t.reps} reps · ${t.rir===null?'RIR not set':t.rir+' RIR'}`):'Not issued';
            check(same(inspectButtons.map(n=>n.dataset.historyInspectRow),matchingIds)&&
                inspectButtons.every((n,i)=>n.querySelector('[data-history-summary-actual]')?.textContent===actualTarget(target.rows.find(r=>r.id===matchingIds[i]).actual)&&
                    bounds(n).height>=47.5),'exact matching set summary targets and touch size');
            const lastMatch=inspectButtons.at(-1),lastHeading=[...historyCard.querySelectorAll('[data-history-matching-row]')].at(-1).querySelector('h4');
            lastMatch.click();await wait(()=>document.activeElement===lastHeading,'specific recorded set focused');
            await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
            check(visibleHeading(lastHeading)&&same([...historyCard.querySelectorAll('[data-history-row]')].map(r=>r.dataset.historyRow),target.rows.map(r=>r.id))&&
                same(w,await store.read()),'specific matching History focus visible and all original rows unchanged');
            if(typeof window.captureRenewedTopology==='function'){
                await window.captureRenewedTopology('additional-strength-exposure-history-matching-sets');
                historyCard.querySelector('[data-history-recorded-rows]').open=false;
                historyCard.scrollIntoView({block:'start'});await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
                check(visibleHeading(historyCard.querySelector('h3')),'record heading below sticky chrome');
                await window.captureRenewedTopology('additional-strength-exposure-history');
            }
            const matchingRow=target.rows.find(r=>r.id===matchingIds.at(-1)),identity=matchingRow.identity,
                registeredGym=w.gymRegistry.gyms.find(g=>g.id===identity.gymId),
                registeredVariant=registeredGym.movements.find(m=>m.exerciseId===identity.exerciseId).variants.find(v=>v.id===identity.equipmentInstanceId&&v.attachments.includes(identity.attachmentId)),
                exactLabels={gymLabel:registeredGym.label,equipmentLabel:registeredVariant.label,gymActive:registeredGym.active,equipmentActive:registeredVariant.active},
                context=[...historyCard.querySelectorAll('[data-history-equipment-context]')].find(node=>node.dataset.historyEquipmentContext===matchingRow.id);
            check(same(target.equipmentLabelsByRowId[matchingRow.id],exactLabels)&&
                context?.querySelector('[data-history-equipment-label]')?.textContent.includes('Current registry: '+exactLabels.gymLabel+' · '+exactLabels.equipmentLabel)&&
                context?.querySelector('[data-history-equipment-ids]')?.textContent===identity.gymId+' / '+identity.equipmentInstanceId+' / '+identity.attachmentId&&
                same(w,await store.read()),'exact current equipment labels and recorded identity read-only');
            const equipmentScope=JSON.stringify([identity.exerciseId,identity.gymId,identity.equipmentInstanceId,identity.attachmentId,matchingRow.actual.unit]);
            const scopeControl=await wait(()=>host.querySelector('[data-history-equipment-filter]:not(:disabled)'),'recorded equipment scope selector');
            const scopeOption=[...scopeControl.options].find(o=>o.value===equipmentScope);
            check(scopeOption?.textContent.includes(exactLabels.gymLabel+' · '+exactLabels.equipmentLabel)&&
                scopeOption.textContent.includes(matchingRow.actual.unit),'exact physical scope available from actual history');
            const scoped=await controller.readHistory({filter:{exerciseId:extra.exerciseId,equipmentScope}});
            const expectedScoped=expected.filter(x=>x.rows.some(r=>r.kind==='working'&&r.status==='performed'&&r.actual&&
                JSON.stringify([r.identity.exerciseId,r.identity.gymId,r.identity.equipmentInstanceId,r.identity.attachmentId,r.actual.unit])===equipmentScope));
            check(scoped.status==='training_history_ready'&&scoped.total===expectedScoped.length&&scoped.filter.equipmentScope===equipmentScope&&
                scoped.workouts.every(x=>expectedScoped.some(y=>y.workoutId===x.workoutId&&same(x.rows,y.rows)))&&
                (await controller.readHistory({filter:{exerciseId:extra.exerciseId,equipmentScope:JSON.stringify([identity.exerciseId,identity.gymId,identity.equipmentInstanceId,'wrong-attachment',matchingRow.actual.unit])}})).reason==='HISTORY_EQUIPMENT_SCOPE_UNAVAILABLE'&&
                (await controller.readHistory({filter:{equipmentScope}})).reason==='INVALID_HISTORY_FILTER'&&
                (await controller.readHistory({filter:{exerciseId:extra.exerciseId,equipmentScope:JSON.stringify([identity.exerciseId,identity.gymId,identity.equipmentInstanceId,identity.attachmentId,'kg'])}})).reason==='HISTORY_EQUIPMENT_SCOPE_UNAVAILABLE',
                'exact scoped history, invalid physical scope and unit refused');
            select(scopeControl,equipmentScope);(await wait(()=>button('Apply history filters'),'apply recorded equipment scope')).click();
            await wait(()=>host.querySelector('main')?.getAttribute('aria-busy')==='false'&&
                host.querySelector('[data-training-history]')?.dataset.historyAppliedEquipmentScope===equipmentScope&&
                [...host.querySelectorAll('button')].some(b=>b.textContent==='Apply history filters'&&b.disabled),
                'mounted exact equipment scope applied');
            const scopedCard=[...host.querySelectorAll('[data-history-workout]')].find(el=>el.dataset.historyWorkout===target.workoutId);
            check(scopedCard&&host.querySelector('[data-history-equipment-filter]').value===equipmentScope&&
                same([...scopedCard.querySelectorAll('[data-history-matching-row]')].map(r=>r.dataset.historyMatchingRow),matchingIds)&&
                same([...scopedCard.querySelectorAll('[data-history-row]')].map(r=>r.dataset.historyRow),target.rows.map(r=>r.id))&&same(w,await store.read()),
                'mounted equipment scope retains full workout and immutable history');
            const fullScope=host.querySelector('[data-history-selected-equipment]');
            check(fullScope?.textContent.includes('Applied equipment: '+scopeOption.textContent)&&
                getComputedStyle(fullScope).whiteSpace==='normal'&&fullScope.scrollWidth<=fullScope.clientWidth+1,
                'complete applied physical scope label visible and wrapping');
            if(typeof window.captureRenewedTopology==='function'){
                host.querySelector('[data-history-equipment-filter]').scrollIntoView({block:'center'});await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
                await window.captureRenewedTopology('additional-strength-exposure-history-equipment-filter');
            }
            (await wait(()=>button('Clear history filters'),'clear applied equipment scope')).click();
            await wait(()=>host.querySelector('[data-history-exercise-filter]')?.value===''&&
                !host.querySelector('[data-history-equipment-filter]')&&host.querySelector('main')?.getAttribute('aria-busy')==='false','all history filters cleared');
            select(host.querySelector('[data-history-exercise-filter]'),extra.exerciseId);
            const combinedScope=await wait(()=>host.querySelector('[data-history-equipment-filter]:not(:disabled)'),'combined exercise/equipment draft');
            select(combinedScope,equipmentScope);
            check(host.querySelector('[data-history-selected-equipment]')?.textContent.startsWith('Selected equipment: ')&&
                host.querySelector('[data-training-history]')?.dataset.historyAppliedEquipmentScope==='','unapplied scope remains a draft');
            (await wait(()=>button('Apply history filters'),'one-step exact exercise and equipment')).click();
            await wait(()=>host.querySelector('[data-training-history]')?.dataset.historyAppliedEquipmentScope===equipmentScope&&
                host.querySelector('main')?.getAttribute('aria-busy')==='false','combined exact scope applied');
            check(host.querySelector('[data-history-match-count]')?.dataset.historyMatchCount===String(expectedScoped.length)&&
                same(w,await store.read()),'one-step scope gives exact results without writes');
            const historyEquipmentContext={actual:true,exactCurrentLabels:true,exactRecordedIds:true,exactScope:true,wrongScopeRefused:true,mountedFilter:true,fullScopeLabel:true,oneStepFilter:true,allRowsRetained:true,readOnly:true};
            const historyMatchingSets={actual:true,matchingRows:matchingIds.length,allRows:target.rows.length,exactIds:true,focus:true,
                specificSetFocus:true,exactActualSummary:true,nonoverlappingNavigation:true,opaqueChrome:true,measuredScrollClearance:true,rootStyles:true,readOnly:true};
            console.log('M3E_HISTORY_MATCHING_SETS',JSON.stringify(historyMatchingSets));
            const exposureExecution={actual:true,actualPredecessors:base.finishedWorkouts.length,actualWorkouts:w.finishedWorkouts.length,
                actualDestinationWorkouts:3,retained:source.preferences.anchors,added:extra,workingSets:[source.weeks.at(-1).audit.workingSets,applied.audit.workingSets],
                registeredNewMovements:added.length,separateConsent:true,exactCanonicalReview:true,operations:['Optimize','Refresh'],undo:true,
                missingActualRefused:true,tamperedSourceRefused:true,exactReceipts:true,historyUnchanged:true,exactIssuedRows:true,activeAndCompletedScopeRefused:true,mountedHistory:true,historyMatches:expected.length};
            // The extra strength exposure is only useful if it survives the
            // next ordinary Auto Coach renewal, including a rolling archive.
            const {planWeekHistory}=await import('./continuous-history.mjs');
            const renewalBefore=w,sourceHistory=planWeekHistory(final),evidenceWeeks=sourceHistory.slice(-2).map(x=>x.id);
            check(sourceHistory.length===105&&sourceHistory.at(-1).id===completed.id&&sourceHistory.slice(-2).every(x=>x.status==='completed'),
                'additional exposure continuation uses exact rolling predecessors');
            await nav(document,'Program');
            (await wait(()=>button('Open coaching workspace'),'open additional exposure continuation')).click();
            await wait(()=>host.querySelector('main[data-rewrite-page="Coach"]')?.getAttribute('aria-busy')==='false','additional continuation Coach');
            const reviewNext=async()=>{
                (await wait(()=>button('Review next training block'),'review third exposure maintenance')).click();
                const panel=await wait(()=>host.querySelector('[data-native-maintenance-review]')&&host.querySelector('main')?.getAttribute('aria-busy')==='false'&&host.querySelector('[data-native-maintenance-review]'),'third exposure maintenance review');
                check(panel.dataset.maintenanceAction==='review_maintain_structure'&&
                    same([...panel.querySelectorAll('[data-maintenance-evidence-week]')].map(n=>n.dataset.evidenceWeekId),evidenceWeeks)&&
                    panel.querySelectorAll('[data-maintenance-exercise]').length===completed.sessions.reduce((n,s)=>n+s.exercises.length,0)&&
                    panel.textContent.includes(applied.audit.workingSets+' → '+applied.audit.workingSets+' working sets')&&
                    same(renewalBefore,await store.read()),'exact read-only third exposure maintenance');
                return panel;
            };
            await reviewNext();
            (await wait(()=>button('Cancel review'),'cancel third exposure maintenance')).click();
            await wait(()=>!host.querySelector('[data-settings-review]'),'third exposure maintenance cancelled');
            check(same(renewalBefore,await store.read()),'additional maintenance cancellation immutable');
            const nextPanel=await reviewNext();
            if(typeof window.captureRenewedTopology==='function'){nextPanel.scrollIntoView({block:'start'});await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));await window.captureRenewedTopology('additional-strength-exposure-maintenance');}
            (await wait(()=>button('Apply reviewed plan'),'apply third exposure maintenance')).click();
            await wait(()=>!host.querySelector('[data-settings-review]')&&host.querySelector('main')?.getAttribute('aria-busy')==='false','third exposure maintenance applied');
            const maintained=await store.read(),mp=maintained.plans.find(x=>x.id===planId),mw=mp.weeks.at(-1);
            const roster=week=>week.sessions.map(s=>[s.dayId,s.exercises.map(e=>[e.slotId,e.exerciseId,e.sets,e.prescription.role,e.prescription.reps,e.prescription.restSeconds])]);
            check(mw.absoluteWeek===106&&mw.coachMaintenanceDecision?.action==='review_maintain_structure'&&
                same(mw.coachMaintenanceDecision.evidenceWeekIds,evidenceWeeks)&&same(mp.preferences.anchors,all)&&
                same(planWeekHistory(mp).slice(0,-1),sourceHistory)&&same(mp.archivedBlocks,final.archivedBlocks)&&
                same(roster(mw),roster(completed))&&mw.audit.workingSets===applied.audit.workingSets&&
                same(mw.audit.ledgers,completed.audit.ledgers.map(l=>({...l,preferred:l.actual})))&&
                same(maintained.finishedWorkouts,renewalBefore.finishedWorkouts)&&same(maintained.coachingReceipts,renewalBefore.coachingReceipts),
                'third exposure maintenance retains all three authored anchors, canonical dose and exact history');
            await nav(document,'Program');
            const nextScope=await wait(()=>host.querySelector('[data-reconstruction-start-week]:not(:disabled)'),'third exposure maintenance scope');
            select(nextScope,mw.id);await wait(()=>host.querySelector('[data-reconstruction-selected-count]')?.textContent==='1','third exposure maintenance selected');
            for(const operation of ['Optimize','Refresh']){
                const reviewed=await historyUi.reviewReconstruction({workspaceRevision:maintained.revision,operation:operation.toLowerCase(),fromWeekId:mw.id});
                check(reviewed.status==='operation_unchanged'&&reviewed.evidence?.maintenanceDecisionReplayed&&
                    same(reviewed.evidence.evidenceWeeksVerified,evidenceWeeks)&&reviewed.evidence.workingSets===mw.audit.workingSets,
                    'third exposure maintenance reconstruction '+JSON.stringify(reviewed));
                (await wait(()=>button(operation),'mounted third exposure maintenance '+operation)).click();
                await wait(()=>host.querySelector('main')?.getAttribute('aria-busy')==='false'&&[...host.querySelectorAll('[role="status"]')].some(n=>
                    n.textContent.includes(operation+': already up to date. Reconstructed '+mw.audit.workingSets+' working sets')),'mounted third exposure maintenance reconstruction');
                check(same(maintained,await store.read()),'additional maintenance reconstruction immutable');
            }
            w=await store.read();
            let inlineHistoryEvidence;
            for(const [j,offset] of [21,23,25].entries()){
                const today=dateAt(offset),plan=w.plans.find(x=>x.id===planId),slot=calendarToday(plan,today).next,day=mw.sessions[j],workoutId=fixtureId+'-extra-maintained-'+j;
                check(slot?.weekId===mw.id&&slot.dayId===day.dayId,'exact maintained third exposure calendar slot');
                // Use the real issuance clock contract for a mounted live
                // workout. A missing anchor correctly triggers recovery in
                // production and cannot represent normal logging evidence.
                const issuedAt=Date.parse(today+'T15:00Z');
                let clockSample={timebaseId:workoutId+'-clock',wallMs:issuedAt,elapsedMs:0};
                const started=await controller.start({expectedWorkspaceRevision:w.revision,expectedPlanRevision:plan.revision,planId,sessionId:slot.id,workoutId,today,
                    issuedAt,clockSample,equipment:day.exercises.map(e=>({slotId:e.slotId,gymId,equipmentInstanceId:e.exerciseId,
                        attachmentId:'none',inventory:topologyInventory,calibrationLoad:50}))});
                check(started.status==='training_ready','maintained third exposure actual issuance '+JSON.stringify(started).slice(0,2000));w=await store.read();
                const issued=w.activeWorkout.rows.filter(r=>r.kind==='working');
                check(issued.length===day.exercises.reduce((n,e)=>n+e.sets,0)&&day.exercises.every(e=>issued.filter(r=>r.identity.slotId===e.slotId&&r.identity.exerciseId===e.exerciseId).length===e.sets),'exact maintained third exposure rows');
                if(j===1){
                    const incline=issued.find(r=>r.identity.exerciseId===extra.exerciseId),scope=JSON.stringify([incline.identity.exerciseId,incline.identity.gymId,incline.identity.equipmentInstanceId,incline.identity.attachmentId,incline.target.unit]);
                    const exact=await controller.readHistory({filter:{exerciseId:extra.exerciseId,equipmentScope:scope}});
                    check(exact.status==='training_history_ready'&&exact.total===1&&exact.workouts[0].workoutId===target.workoutId,'active third exposure exact predecessor');
                    const inlineUi=createTrainingScreenSession(controller,{today:()=>today,
                        clock:()=>({...clockSample}),newId:()=>fixtureId+'-inline-history-'+(++serial)});
                    const previousPage=host.querySelector('main[data-rewrite-page]');
                    root.render(createElement(RewriteTrainingScreen,{key:'additional-inline-history',session:inlineUi}));
                    await wait(()=>{const node=host.querySelector('main[data-rewrite-page]');return node&&node!==previousPage&&node.getAttribute('aria-busy')==='false'&&(node.dataset.rewritePage==='Workout'||node.dataset.rewritePage==='Home');},'fresh active inline history screen');
                    if(host.querySelector('main[data-rewrite-page="Home"]'))(await wait(()=>button('Resume workout'),'resume maintained workout')).click();
                    await wait(()=>host.querySelector('main[data-rewrite-page="Workout"]')?.getAttribute('aria-busy')==='false'&&
                        host.querySelector('[data-workout-duration-state]')?.dataset.workoutDurationState==='running','actual clocked active workout History mount');
                    const slotIds=[...new Set(w.activeWorkout.rows.map(r=>r.identity.slotId))];
                    if(host.querySelector('[data-selected-workout-slot]')?.dataset.selectedWorkoutSlot!==incline.identity.slotId){
                        const rail=await wait(()=>host.querySelectorAll('[aria-label="Workout exercises"] button')[slotIds.indexOf(incline.identity.slotId)],'actual incline slot in full workout');
                        rail.click();
                    }
                    const quick=await wait(()=>host.querySelector('[data-selected-workout-slot]')?.dataset.selectedWorkoutSlot===incline.identity.slotId&&
                        host.querySelector('[data-workout-slot]:not([hidden]) [data-workout-tool="history"]:not(:disabled)'),'visible incline History tool');
                    quick.click();
                    const inline=await wait(()=>host.querySelector('[data-workout-slot]:not([hidden]) [data-workout-inline-history]')&&host.querySelector('main')?.getAttribute('aria-busy')==='false'&&host.querySelector('[data-workout-slot]:not([hidden]) [data-workout-inline-history]'),'mounted exact inline History');
                    check(inline.dataset.inlineHistoryEquipmentScope===scope&&inline.dataset.inlineHistoryTotal==='1'&&
                        same([...inline.querySelectorAll('[data-workout-history-row]')].map(n=>n.dataset.workoutHistoryRow),matchingIds)&&
                        same(w,await store.read()),'exact controller scoped inline History and read-only active workout');
                    check(w.workoutClockAnchor?.workoutId===workoutId&&w.workoutClockAnchor.timebaseId===clockSample.timebaseId&&
                        host.querySelector('[data-workout-duration-state]')?.dataset.workoutDurationState==='running'&&
                        !host.textContent.includes('INVALID WORKOUT CLOCK SAMPLE')&&!host.textContent.includes('Restart remaining rest'),
                        'inline history normal workout clock; no recovery warning');
                    if(typeof window.captureRenewedTopology==='function'){
                        inline.scrollIntoView({block:'center'});await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
                        await window.captureRenewedTopology('additional-strength-exposure-inline-history');
                    }
                    (await wait(()=>button('Close history'),'close inline History')).click();
                    await wait(()=>!host.querySelector('[data-workout-inline-history]'),'inline History closed');
                    check(same(w,await store.read()),'closing inline History preserves active and completed training');
                    inlineHistoryEvidence={actual:true,exactEquipmentScope:true,matchingRows:matchingIds.length,priorWorkouts:exact.total,closed:true,readOnly:true,normalClock:true};
                }
                const event=async(type,extra={})=>{
                    const a=w.activeWorkout;
                    clockSample={...clockSample,wallMs:clockSample.wallMs+1000,elapsedMs:clockSample.elapsedMs+1000};
                    const result=await controller.event({expectedWorkspaceRevision:w.revision,today,clockSample,event:{
                    id:workoutId+'-'+a.revision,type,workoutId,expectedRevision:a.revision,at:a.lastEventAt+1000,...extra}});
                    check(result.status==='training_ready','maintained third exposure event '+JSON.stringify(result).slice(0,2000));w=await store.read();};
                for(const row of w.activeWorkout.rows)await event('complete',{rowId:row.id,actual:{load:row.target.load,reps:row.target.reps,rir:row.target.rir,unit:'lb'}});
                await event('finish');
            }
            const continued=w.plans.find(x=>x.id===planId),last=continued.weeks.at(-1),actualReceipts=w.coachingReceipts.filter(r=>r.weekId===last.id);
            check(last.status==='completed'&&same(last.sessions,mw.sessions)&&same(last.audit,mw.audit)&&same(continued.preferences.anchors,all)&&
                same(planWeekHistory(continued).slice(0,-1),sourceHistory)&&same(w.finishedWorkouts.slice(0,renewalBefore.finishedWorkouts.length),renewalBefore.finishedWorkouts)&&
                same(w.coachingReceipts.slice(0,renewalBefore.coachingReceipts.length),renewalBefore.coachingReceipts)&&
                w.finishedWorkouts.length===renewalBefore.finishedWorkouts.length+3&&
                actualReceipts.length===mw.sessions.reduce((n,d)=>n+d.exercises.length,0)&&mw.sessions.every(d=>d.exercises.every(e=>actualReceipts.some(r=>
                    r.dayId===d.dayId&&r.identity.slotId===e.slotId&&r.identity.exerciseId===e.exerciseId&&r.sets.length===e.sets&&r.sets.every(s=>s.status==='performed'))))&&
                all.every(a=>actualReceipts.some(r=>r.dayId===a.dayId&&r.identity.exerciseId===a.exerciseId&&r.sets.length===a.sets)),
                'maintained third exposure executed with exact receipts and prior history');
            const subsequentHistory=await controller.readHistory({filter:{exerciseId:extra.exerciseId}});
            const matching=w.finishedWorkouts.filter(x=>x.rows.some(r=>r.kind==='working'&&r.status==='performed'&&r.identity.exerciseId===extra.exerciseId));
            check(subsequentHistory.status==='training_history_ready'&&matching.length===expected.length+1&&
                same(subsequentHistory.workouts.map(x=>x.workoutId).sort(),matching.map(x=>x.workoutId).sort())&&
                same(w,await store.read()),'maintained incline history retains both actual exposures');
            const exactPages=[];
            for(const offset of [0,1]){
                const page=await controller.readHistory({offset,limit:1,filter:{exerciseId:extra.exerciseId,equipmentScope}});
                check(page.status==='training_history_ready'&&page.total===2&&page.workouts.length===1&&page.hasMore===(offset===0)&&
                    page.workouts.every(x=>matching.some(y=>y.workoutId===x.workoutId&&same(x.rows,y.rows))),'physical scope applied before exact history pagination');
                exactPages.push(page.workouts[0].workoutId);
            }
            check(inlineHistoryEvidence?.actual&&new Set(exactPages).size===2&&same(w,await store.read()),'two exact distinct scoped pages and immutable history');
            inlineHistoryEvidence.scopedPagination=true;inlineHistoryEvidence.completedScopeWorkouts=2;
            return {...evidence,historyMatchingSets,historyEquipmentContext,inlineHistoryEvidence,additionalStrengthExposure:exposureExecution,additionalStrengthContinuation:{actual:true,
                actualPredecessors:renewalBefore.finishedWorkouts.length,actualWorkouts:w.finishedWorkouts.length,actualDestinationWorkouts:3,
                absoluteWeek:106,archivedWeeks:104,anchors:all,workingSets:[applied.audit.workingSets,mw.audit.workingSets],
                evidenceWeeks,retainedRoster:true,canonicalLedgers:true,cancel:true,mountedApproval:true,operations:['Optimize','Refresh'],
                exactIssuedRows:true,exactReceipts:true,historyMatches:matching.length,historyUnchanged:true}};
        }
        if(!renewed&&!advancedTopology)return evidence;
        // Commit the reviewed topology again after testing undo. New
        // movements require an explicit reviewed gym registration; never
        // pretend that a source equipment receipt belongs to a new slot.
        const reopenedEditor=await wait(()=>host.querySelector('[data-future-topology-editor]'),'reopened topology editor');
        reopenedEditor.open=true;
        const newForm=reopenedEditor.querySelector('form');
        select(newForm.elements.topologySplit,destinationSplit);await wait(()=>newForm.elements.topologySplit.value===destinationSplit,'destination split');
        select(newForm.elements.topologyDays,String(destinationDays));select(newForm.elements['priority-biceps'],'high');
        if(anchored){select(newForm.elements['anchor-day-0'],'d1');await wait(()=>newForm.elements['anchor-day-0'].value==='d1','destination bench mapping');
            select(newForm.elements['anchor-day-1'],'d2');}
        await review();host.querySelector('input[name="futureTopologyConsent"]').click();
        (await wait(()=>button('Apply reviewed future programming'),'reapply topology')).click();
        await wait(()=>button('Undo last settings change')&&!host.querySelector('[data-future-topology-consent]')&&host.querySelector('main')?.getAttribute('aria-busy')==='false','destination topology applied');
        w=await store.read();const destination=w.plans.find(x=>x.id===planId).weeks.at(-1);
        check(destination.audit.workingSets===nextSets&&same(destination.sessions,next.weeks.at(-1).sessions)&&
            same(w.finishedWorkouts,before.finishedWorkouts)&&same(w.coachingReceipts,before.coachingReceipts),'exact destination reapply');
        const existingGym=w.gymRegistry.gyms.find(g=>g.id===gymId),known=new Set(existingGym.movements.map(m=>m.exerciseId));
        const added=[...new Set(destination.sessions.flatMap(s=>s.exercises.map(e=>e.exerciseId)))].filter(id=>!known.has(id));
        if(added.length){
            const gymEdit={operationId:fixtureId+'-destination-gym',expectedWorkspaceRevision:w.revision,expectedRegistryRevision:w.gymRegistry.revision,
                defaultGymId:w.gymRegistry.defaultGymId,gyms:w.gymRegistry.gyms.map(g=>g.id!==gymId?g:{...g,movements:[...g.movements,
                    ...added.map(exerciseId=>({exerciseId,defaultId:exerciseId,variants:[{id:exerciseId,label:exerciseId,active:true,
                        stockId:'topology-stock',attachments:['none'],defaultAttachmentId:'none'}]}))]})};
            const reviewed=await controller.reviewGyms(gymEdit);
            check(reviewed.status==='gym_registry_review','destination equipment review '+JSON.stringify(reviewed).slice(0,2000));
            check((await controller.saveGyms({request:gymEdit,review:reviewed,approval:{accepted:true,fingerprint:reviewed.approvalFingerprint}})).status==='gym_registry_update_ready','destination equipment registered');
            w=await store.read();
        }
        for(const [j,offset] of (advancedTopology?[14,15,17,18,19]:[21,22,24,25]).entries()){
            const today=dateAt(offset),plan=w.plans.find(x=>x.id===planId),slot=calendarToday(plan,today).next,
                day=destination.sessions[j],workoutId=fixtureId+'-destination-'+j;
            check(slot.weekId===destination.id&&slot.dayId===day.dayId,'exact destination scheduled slot');
            const started=await controller.start({expectedWorkspaceRevision:w.revision,expectedPlanRevision:plan.revision,planId,
                sessionId:slot.id,workoutId,today,issuedAt:Date.parse(today+'T15:00Z'),
                equipment:day.exercises.map(e=>({slotId:e.slotId,gymId,equipmentInstanceId:e.exerciseId,attachmentId:'none',
                    inventory:topologyInventory,calibrationLoad:50}))});
            check(started.status==='training_ready','destination actual issuance '+JSON.stringify(started).slice(0,3000));w=await store.read();
            const event=async(type,extra={})=>{
                const a=w.activeWorkout,result=await controller.event({expectedWorkspaceRevision:w.revision,today,event:{
                    id:workoutId+'-'+a.revision,type,workoutId,expectedRevision:a.revision,at:a.lastEventAt+1000,...extra}});
                check(result.status==='training_ready','destination actual event '+JSON.stringify(result).slice(0,2000));w=await store.read();
            };
            for(const row of w.activeWorkout.rows)await event('complete',{rowId:row.id,actual:{load:row.target.load,reps:row.target.reps,rir:row.target.rir,unit:'lb'}});
            await event('finish');
            const receipts=w.coachingReceipts.filter(r=>r.workoutId===workoutId);
            check(receipts.length===day.exercises.length&&receipts.reduce((n,r)=>n+r.sets.length,0)===day.exercises.reduce((n,e)=>n+e.sets,0)&&
                day.exercises.every(e=>receipts.some(r=>r.identity.slotId===e.slotId&&r.identity.exerciseId===e.exerciseId&&r.sets.every(x=>x.status==='performed'))),'exact destination actual dose');
        }
        const final=w.plans.find(x=>x.id===planId),completed=final.weeks.at(-1);
        check(completed.status==='completed'&&same(completed.sessions,destination.sessions)&&w.finishedWorkouts.length===before.finishedWorkouts.length+destinationDays&&
            same(w.finishedWorkouts.slice(0,before.finishedWorkouts.length),before.finishedWorkouts)&&same(w.coachingReceipts.slice(0,before.coachingReceipts.length),before.coachingReceipts),'immutable completed destination');
        const destinationEvidence={actual:true,actualWorkouts:(advancedTopology?10:9)+destinationDays,actualDestinationWorkouts:destinationDays,workingSets:nextSets,days:destinationDays,registeredNewMovements:added.length,
            anchors:anchored?2:0,exactDestinationDose:true,historyUnchanged:true};
        if(advancedTopology){
            check(completed.audit.workingSets===nextSets&&completed.sessions.length===5&&
                w.coachingReceipts.filter(r=>r.weekId===completed.id).reduce((sum,r)=>sum+r.sets.filter(x=>x.status==='performed').length,0)===nextSets&&
                same(completed.audit.ledgers,destination.audit.ledgers)&&same(completed.audit.days,destination.audit.days),'exact advanced completed dose and audited capacity');
            console.log('M3E_ADVANCED_TOPOLOGY_DESTINATION',JSON.stringify(destinationEvidence));
        }else{
            console.log('M3E_RENEWED_TOPOLOGY_DESTINATION',JSON.stringify(destinationEvidence));
        }
        if(!anchored&&!advancedTopology)return {...evidence,destination:destinationEvidence};
        const expectedAnchors=initialAnchors.map((a,i)=>({...a,dayId:['d1','d2'][i]}));
        const actualAnchors=expectedAnchors.map(a=>{
            const slot=completed.sessions.find(s=>s.dayId===a.dayId)?.exercises.find(e=>e.exerciseId===a.exerciseId&&e.sets===a.sets&&e.prescription.role===a.role);
            check(slot,'exact completed authored lift');
            const receipt=w.coachingReceipts.find(r=>r.weekId===completed.id&&r.dayId===a.dayId&&r.identity.slotId===slot.slotId);
            check(receipt?.sets.length===a.sets&&receipt.sets.every(s=>s.status==='performed'),'exact actual authored exposure');
            return {exerciseId:a.exerciseId,dayId:a.dayId,sets:a.sets};
        });
        const continuationBefore=await store.read(),continuationDate=dateAt(advancedTopology?20:26),continuationAsOf=Date.parse(continuationDate+'T12:00Z');
        const continuationUi=createTrainingScreenSession(controller,{today:()=>continuationDate,
            clock:()=>({timebaseId:'topology-continuation',wallMs:continuationAsOf,elapsedMs:0}),newId:()=>fixtureId+'-continuation-'+(++serial)});
        await continuationUi.select(planId);
        root.render(createElement(RewriteTrainingScreen,{key:'topology-continuation',session:continuationUi}));
        await (await import('./browser-ui-navigation-pilot.mjs')).navigateTrainingPage(document,'Program');
        (await wait(()=>button('Open coaching workspace'),'open continuation Coach')).click();
        await wait(()=>host.querySelector('main[data-rewrite-page="Coach"]')?.getAttribute('aria-busy')==='false','actual continuation Coach');
        const reviewContinuation=async()=>{
            (await wait(()=>button('Review next training block'),'review destination continuation')).click();
            const panel=await wait(()=>host.querySelector('[data-native-maintenance-review]')&&host.querySelector('main')?.getAttribute('aria-busy')==='false'&&host.querySelector('[data-native-maintenance-review]'),'actual destination continuation');
            const expectedEvidence=final.weeks.slice(-2).map(x=>x.id);
            check(panel.dataset.maintenanceAction==='review_maintain_structure'&&
                same([...panel.querySelectorAll('[data-maintenance-evidence-week]')].map(n=>n.dataset.evidenceWeekId),expectedEvidence)&&
                panel.querySelectorAll('[data-maintenance-exercise]').length===completed.sessions.reduce((n,s)=>n+s.exercises.length,0)&&
                panel.textContent.includes(nextSets+' → '+nextSets+' working sets')&&same(continuationBefore,await store.read()),'exact read-only destination maintenance');
            if(typeof window.captureRenewedTopology==='function'){
                panel.scrollIntoView({block:'start'});await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
                await window.captureRenewedTopology(advancedTopology?'advanced-topology-destination-maintenance':'renewed-topology-destination-maintenance');
            }
        };
        await reviewContinuation();(await wait(()=>button('Cancel review'),'cancel destination maintenance')).click();
        await wait(()=>!host.querySelector('[data-settings-review]'),'maintenance cancelled');
        check(same(continuationBefore,await store.read()),'cancel immutable');
        await reviewContinuation();(await wait(()=>button('Apply reviewed plan'),'apply destination maintenance')).click();
        await wait(()=>!host.querySelector('[data-settings-review]')&&host.querySelector('main')?.getAttribute('aria-busy')==='false','destination maintenance committed');
        const maintained=await store.read(),mp=maintained.plans.find(x=>x.id===planId),mw=mp.weeks.at(-1);
        const roster=week=>week.sessions.map(s=>[s.dayId,s.exercises.map(e=>[e.slotId,e.exerciseId,e.sets,e.prescription.reps,e.prescription.restSeconds])]);
        const maintenanceChecks={split:mp.preferences.split===destinationSplit,days:mp.preferences.days===destinationDays,
            anchors:same(mp.preferences.anchors,expectedAnchors),workingSets:mw.audit.workingSets===nextSets,
            roster:same(roster(mw),roster(completed)),
            // The existing adaptation compiler fixes the solver preference
            // to the retained actual dose. The actual dose and both bounds
            // must remain exact; do not mistake an old optimization target
            // for a prescription or loosen the full ledger comparison.
            ledgers:same(mw.audit.ledgers,completed.audit.ledgers.map(l=>({...l,preferred:l.actual}))),
            priorWeeks:same(mp.weeks.slice(0,-1),final.weeks),actuals:same(maintained.finishedWorkouts,continuationBefore.finishedWorkouts),
            receipts:same(maintained.coachingReceipts,continuationBefore.coachingReceipts),
            decision:mw.coachMaintenanceDecision?.action==='review_maintain_structure'};
        const previousLedgers=new Map(completed.audit.ledgers.map(l=>[l.id,l]));
        const currentLedgers=new Map(mw.audit.ledgers.map(l=>[l.id,l]));
        check(Object.values(maintenanceChecks).every(Boolean),'durable destination maintenance '+JSON.stringify({checks:maintenanceChecks,
            priorLedgerIds:[...previousLedgers.keys()],currentLedgerIds:[...currentLedgers.keys()],
            ledgerDifferences:[...new Set([...previousLedgers.keys(),...currentLedgers.keys()])].filter(id=>!same(previousLedgers.get(id),currentLedgers.get(id)))
                .map(id=>({id,before:previousLedgers.get(id),after:currentLedgers.get(id)})),
            rosterDifferences:maintenanceChecks.roster?[]:roster(mw).filter((row,i)=>!same(row,roster(completed)[i])),
            decision:mw.coachMaintenanceDecision?.action,anchors:mp.preferences.anchors}).slice(0,9000));
        await (await import('./browser-ui-navigation-pilot.mjs')).navigateTrainingPage(document,'Program');
        const maintenanceScope=await wait(()=>host.querySelector('[data-reconstruction-start-week]:not(:disabled)'),'destination maintenance scope');
        select(maintenanceScope,mw.id);await wait(()=>host.querySelector('[data-reconstruction-selected-count]')?.textContent==='1','exact destination maintenance scope');
        for(const operation of ['Optimize','Refresh']){
            const reviewed=await continuationUi.reviewReconstruction({workspaceRevision:maintained.revision,operation:operation.toLowerCase(),fromWeekId:mw.id});
            check(reviewed.status==='operation_unchanged'&&reviewed.evidence?.maintenanceDecisionReplayed&&reviewed.evidence.workingSets===nextSets&&
                same(reviewed.evidence.evidenceWeeksVerified,final.weeks.slice(-2).map(x=>x.id)),'destination maintenance reconstruction '+JSON.stringify(reviewed));
            (await wait(()=>button(operation),'mounted destination '+operation)).click();
            await wait(()=>host.querySelector('main')?.getAttribute('aria-busy')==='false'&&[...host.querySelectorAll('[role="status"]')].some(n=>n.textContent.includes(operation+': already up to date. Reconstructed '+nextSets+' working sets')),'mounted destination maintenance');
            check(same(maintained,await store.read()),'destination maintenance immutable');
        }
        if(advancedTopology){
            check(mp.preferences.experience==='advanced'&&mp.preferences.volumeApproach==='high_volume'&&
                mp.preferences.musclePriorities.chest==='high'&&mp.preferences.musclePriorities.biceps==='high'&&
                same(mw.audit.days,completed.audit.days)&&same(mw.constructionLimits,completed.constructionLimits)&&
                mw.sessions.every(s=>s.exercises.every(e=>e.sets>=2||e.prescription.role.endsWith('_strength'))),'retained advanced productive capacity and preferences');
            w=await store.read();
            for(const [j,offset] of [21,22,24,25,26].entries()){
                const today=dateAt(offset),plan=w.plans.find(x=>x.id===planId),slot=calendarToday(plan,today).next,
                    day=mw.sessions[j],workoutId=fixtureId+'-maintenance-workout-'+j;
                check(slot?.weekId===mw.id&&slot.dayId===day.dayId,'exact advanced maintenance slot');
                const started=await controller.start({expectedWorkspaceRevision:w.revision,expectedPlanRevision:plan.revision,planId,
                    sessionId:slot.id,workoutId,today,issuedAt:Date.parse(today+'T15:00Z'),
                    equipment:day.exercises.map(e=>({slotId:e.slotId,gymId,equipmentInstanceId:e.exerciseId,attachmentId:'none',
                        inventory:topologyInventory,calibrationLoad:50}))});
                check(started.status==='training_ready','advanced maintenance actual issuance '+JSON.stringify(started).slice(0,3000));w=await store.read();
                check(w.activeWorkout.rows.length===day.exercises.reduce((n,e)=>n+e.sets,0),'exact advanced issued dose');
                const event=async(type,extra={})=>{const a=w.activeWorkout,result=await controller.event({expectedWorkspaceRevision:w.revision,today,event:{
                    id:workoutId+'-'+a.revision,type,workoutId,expectedRevision:a.revision,at:a.lastEventAt+1000,...extra}});
                    check(result.status==='training_ready','advanced maintenance event '+JSON.stringify(result).slice(0,2000));w=await store.read();};
                for(const row of w.activeWorkout.rows)await event('complete',{rowId:row.id,actual:{load:row.target.load,reps:row.target.reps,rir:row.target.rir,unit:'lb'}});
                await event('finish');
                const receipts=w.coachingReceipts.filter(r=>r.workoutId===workoutId);
                check(receipts.length===day.exercises.length&&day.exercises.every(e=>receipts.some(r=>r.identity.slotId===e.slotId&&r.identity.exerciseId===e.exerciseId&&
                    r.sets.length===e.sets&&r.sets.every(x=>x.status==='performed'))),'exact advanced maintenance actual receipts');
            }
            const executed=w.plans.find(x=>x.id===planId),last=executed.weeks.at(-1);
            check(last.status==='completed'&&same(last.sessions,mw.sessions)&&same(last.audit,mw.audit)&&
                same(executed.weeks.slice(0,-1),final.weeks)&&w.finishedWorkouts.length===20&&
                same(w.finishedWorkouts.slice(0,maintained.finishedWorkouts.length),maintained.finishedWorkouts)&&
                same(w.coachingReceipts.slice(0,maintained.coachingReceipts.length),maintained.coachingReceipts)&&
                w.coachingReceipts.filter(r=>r.weekId===mw.id).reduce((sum,r)=>sum+r.sets.filter(x=>x.status==='performed').length,0)===nextSets,
                'immutable advanced maintenance completion and exact actual weekly dose');
            // Review a further priority change after the destination and
            // its maintenance week have actually been completed.
            const priorityBefore=await store.read(),priorityPlan=priorityBefore.plans.find(x=>x.id===planId),
                priorityDate=dateAt(27);
            const priorityUi=createTrainingScreenSession(controller,{today:()=>priorityDate,
                clock:()=>({timebaseId:'advanced-priority-continuation',wallMs:Date.parse(priorityDate+'T12:00Z'),elapsedMs:0}),
                newId:()=>fixtureId+'-priority-'+(++serial)});
            await priorityUi.select(planId);
            root.render(createElement(RewriteTrainingScreen,{key:'advanced-priority-continuation',session:priorityUi}));
            await (await import('./browser-ui-navigation-pilot.mjs')).navigateTrainingPage(document,'Program');
            (await wait(()=>button('Open coaching workspace'),'open advanced priority Coach')).click();
            const editor=await wait(()=>host.querySelector('[data-future-topology-editor]'),'advanced priority editor');editor.open=true;
            const pf=editor.querySelector('form');
            check(pf&&pf.elements.topologySplit.value==='pplul'&&pf.elements.topologyDays.value==='5','exact retained topology');
            select(pf.elements['priority-traps'],'high');
            select(pf.elements['priority-forearms'],'high');
            await wait(()=>host.querySelector('[data-topology-local-comparison]')?.textContent.includes('Traps: Maintenance → High')&&
                host.querySelector('[data-topology-local-comparison]')?.textContent.includes('Forearms: Maintenance → High'),'actual two muscle priority edits');
            const priorityReview=async()=>{
                (await wait(()=>button('Review future programming'),'review advanced priorities')).click();
                return await wait(()=>host.querySelector('[data-future-topology-consent]')&&host.querySelector('main')?.getAttribute('aria-busy')==='false'&&
                    host.querySelector('[data-future-topology-consent]'),'advanced priorities reviewed');
            };
            let pp=await priorityReview();
            const readDose=panel=>[...panel.querySelectorAll('[data-topology-direct-dose]')].map(d=>({id:d.dataset.topologyDirectDose,
                before:+d.dataset.before,after:+d.dataset.after,min:+d.dataset.min,max:+d.dataset.max,text:d.textContent}));
            const pd=readDose(pp);
            const focusDose=pd.filter(d=>['direct.traps','direct.forearms'].includes(d.id));
            const pm=pp.querySelector('[data-topology-working-sets]').textContent.match(/(\d+)\s*→\s*(\d+)/);
            check(pm&&+pm[1]===nextSets&&+pm[2]>=nextSets&&focusDose.length===2&&focusDose.every(d=>d.after>=d.min&&d.after>0&&
                d.text.includes('Reviewed range: '+d.min/1000+'–'+d.max/1000+' sets'))&&
                same(priorityBefore,await store.read()),'exact advanced priorities and read-only review');
            if(typeof window.captureRenewedTopology==='function'){
                pp.querySelector('[data-topology-direct-dose-review]').scrollIntoView({block:'start'});
                await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
                await window.captureRenewedTopology('advanced-priority-continuation-dose');
            }
            check(!button('Apply reviewed future programming'),'independent priority consent');
            (await wait(()=>button('Cancel review'),'cancel advanced priorities')).click();
            await wait(()=>!host.querySelector('[data-future-topology-consent]'),'priority cancellation');
            check(same(priorityBefore,await store.read()),'priority cancellation immutable');
            pp=await priorityReview();
            check(same(readDose(pp),pd),'exact repeated priority review');
            pp.querySelector('input[name="futureTopologyConsent"]').click();
            (await wait(()=>button('Apply reviewed future programming'),'apply advanced priorities')).click();
            await wait(()=>!host.querySelector('[data-future-topology-consent]')&&button('Undo last settings change')&&host.querySelector('main')?.getAttribute('aria-busy')==='false','priority applied');
            const priorityAfter=await store.read(),pa=priorityAfter.plans.find(x=>x.id===planId),pw=pa.weeks.at(-1);
            check(pa.preferences.split==='pplul'&&pa.preferences.days===5&&pa.preferences.musclePriorities.traps==='high'&&
                pa.preferences.musclePriorities.forearms==='high'&&pa.preferences.musclePriorities.chest==='high'&&pa.preferences.musclePriorities.biceps==='high'&&
                pa.preferences.volumeApproach==='high_volume'&&pa.preferences.experience==='advanced'&&pw.audit.workingSets===+pm[2]&&
                pw.audit.status==='pass'&&pd.every(d=>{const l=pw.audit.ledgers.find(x=>x.id===d.id);return l?.actual===d.after&&l.min===d.min&&l.max===d.max;})&&
                pw.sessions.every(s=>s.exercises.every(e=>e.sets>=2||e.prescription.role.endsWith('_strength')))&&
                same(pa.weeks.slice(0,-1),priorityPlan.weeks)&&same(priorityAfter.finishedWorkouts,priorityBefore.finishedWorkouts)&&
                same(priorityAfter.coachingReceipts,priorityBefore.coachingReceipts)&&same(priorityAfter.gymRegistry,priorityBefore.gymRegistry),
                'exact durable advanced focus prescription and prior history');
            await (await import('./browser-ui-navigation-pilot.mjs')).navigateTrainingPage(document,'Program');
            const ps=await wait(()=>host.querySelector('[data-reconstruction-start-week]:not(:disabled)'),'priority reconstruction scope');
            select(ps,pw.id);await wait(()=>host.querySelector('[data-reconstruction-selected-count]')?.textContent==='1','exact priority scope');
            for(const operation of ['Optimize','Refresh']){
                const reviewed=await priorityUi.reviewReconstruction({workspaceRevision:priorityAfter.revision,operation:operation.toLowerCase(),fromWeekId:pw.id});
                check(reviewed.status==='operation_unchanged'&&reviewed.evidence?.renewedTopologyDecisionReplayed&&
                    reviewed.evidence.workingSets===pw.audit.workingSets&&same(reviewed.evidence.evidenceWeeksVerified,priorityPlan.weeks.slice(-2).map(x=>x.id)),
                    'exact advanced priority reconstruction '+JSON.stringify(reviewed));
                (await wait(()=>button(operation),'mounted priority '+operation)).click();
                await wait(()=>host.querySelector('main')?.getAttribute('aria-busy')==='false'&&[...host.querySelectorAll('[role="status"]')].some(n=>n.textContent.includes(operation+': already up to date. Reconstructed '+pw.audit.workingSets+' working sets')),'mounted priority reconstruction');
                check(same(priorityAfter,await store.read()),'priority reconstruction immutable');
            }
            const {reviewRenewedOrdinaryReconstruction}=await import('./plan-operations.mjs');
            const req={operation:'refresh',sourcePlanId:planId,expectedWorkspaceRevision:priorityAfter.revision,expectedPlanRevision:pa.revision,targetPolicyVersion:pa.policyVersion,scopeWeekIds:[pw.id]};
            const missing=structuredClone(priorityAfter);missing.finishedWorkouts.pop();
            check((await reviewRenewedOrdinaryReconstruction(missing,req,EXERCISES)).status!=='operation_unchanged','missing priority actual refused');
            const altered=structuredClone(priorityAfter);altered.plans.find(x=>x.id===planId).weeks.at(-1).renewedTopologyDecision.sourcePlanFingerprint='0'.repeat(64);
            check((await reviewRenewedOrdinaryReconstruction(altered,req,EXERCISES)).status!=='operation_unchanged','tampered priority source refused');
            await (await import('./browser-ui-navigation-pilot.mjs')).navigateTrainingPage(document,'Program');
            (await wait(()=>button('Open coaching workspace'),'return to priority Coach')).click();
            (await wait(()=>button('Undo last settings change'),'undo advanced priorities')).click();
            await wait(()=>!button('Undo last settings change')&&host.querySelector('main')?.getAttribute('aria-busy')==='false','priority undo settled');
            const pu=await store.read(),up=pu.plans.find(x=>x.id===planId);
            check(same(up.weeks,priorityPlan.weeks)&&same(up.preferences,priorityPlan.preferences)&&same(up.constructionRecipe,priorityPlan.constructionRecipe)&&
                same(pu.finishedWorkouts,priorityBefore.finishedWorkouts)&&same(pu.coachingReceipts,priorityBefore.coachingReceipts),'exact priority undo');
            // Reapply the exact reviewed specialization after proving undo.
            const reopened=await wait(()=>host.querySelector('[data-future-topology-editor]'),'reopened priority editor');reopened.open=true;
            const rp=reopened.querySelector('form');
            select(rp.elements['priority-traps'],'high');select(rp.elements['priority-forearms'],'high');
            await wait(()=>button('Review future programming'),'specialization reapply ready');
            pp=await priorityReview();
            check(same(readDose(pp),pd),'exact specialization reapply dose');
            pp.querySelector('input[name="futureTopologyConsent"]').click();
            (await wait(()=>button('Apply reviewed future programming'),'reapply specialization')).click();
            await wait(()=>!host.querySelector('[data-future-topology-consent]')&&button('Undo last settings change')&&host.querySelector('main')?.getAttribute('aria-busy')==='false','specialization reapplied');
            w=await store.read();
            const specialized=w.plans.find(x=>x.id===planId).weeks.at(-1);
            check(same(specialized.sessions,pw.sessions)&&same(specialized.audit,pw.audit)&&same(specialized.constructionLimits,pw.constructionLimits)&&
                same(w.finishedWorkouts,priorityBefore.finishedWorkouts)&&same(w.coachingReceipts,priorityBefore.coachingReceipts),'exact specialization reapply');
            const sg=w.gymRegistry.gyms.find(g=>g.id===gymId),knownSpecialized=new Set(sg.movements.map(m=>m.exerciseId));
            const addedSpecialized=[...new Set(specialized.sessions.flatMap(d=>d.exercises.map(e=>e.exerciseId)))].filter(id=>!knownSpecialized.has(id));
            if(addedSpecialized.length){
                const request={operationId:fixtureId+'-specialization-gym',expectedWorkspaceRevision:w.revision,expectedRegistryRevision:w.gymRegistry.revision,
                    defaultGymId:w.gymRegistry.defaultGymId,gyms:w.gymRegistry.gyms.map(g=>g.id!==gymId?g:{...g,movements:[...g.movements,
                        ...addedSpecialized.map(exerciseId=>({exerciseId,defaultId:exerciseId,variants:[{id:exerciseId,label:exerciseId,active:true,
                            stockId:'topology-stock',attachments:['none'],defaultAttachmentId:'none'}]}))]})};
                const reviewed=await controller.reviewGyms(request);
                check(reviewed.status==='gym_registry_review','specialization equipment review '+JSON.stringify(reviewed).slice(0,2000));
                check((await controller.saveGyms({request,review:reviewed,approval:{accepted:true,fingerprint:reviewed.approvalFingerprint}})).status==='gym_registry_update_ready','specialization equipment registered');
                w=await store.read();
            }
            const specializationStart=w;
            for(const [j,offset] of [28,29,31,32,33].entries()){
                const today=dateAt(offset),plan=w.plans.find(x=>x.id===planId),slot=calendarToday(plan,today).next,
                    day=specialized.sessions[j],workoutId=fixtureId+'-specialization-workout-'+j;
                check(slot?.weekId===specialized.id&&slot.dayId===day.dayId,'exact specialization slot');
                const started=await controller.start({expectedWorkspaceRevision:w.revision,expectedPlanRevision:plan.revision,planId,
                    sessionId:slot.id,workoutId,today,issuedAt:Date.parse(today+'T15:00Z'),
                    equipment:day.exercises.map(e=>({slotId:e.slotId,gymId,equipmentInstanceId:e.exerciseId,attachmentId:'none',
                        inventory:topologyInventory,calibrationLoad:50}))});
                check(started.status==='training_ready','specialization actual issuance '+JSON.stringify(started).slice(0,3000));w=await store.read();
                check(w.activeWorkout.rows.length===day.exercises.reduce((n,e)=>n+e.sets,0),'exact specialization issued dose');
                const event=async(type,extra={})=>{const a=w.activeWorkout,result=await controller.event({expectedWorkspaceRevision:w.revision,today,event:{
                    id:workoutId+'-'+a.revision,type,workoutId,expectedRevision:a.revision,at:a.lastEventAt+1000,...extra}});
                    check(result.status==='training_ready','specialization actual event '+JSON.stringify(result).slice(0,2000));w=await store.read();};
                for(const row of w.activeWorkout.rows)await event('complete',{rowId:row.id,actual:{load:row.target.load,reps:row.target.reps,rir:row.target.rir,unit:'lb'}});
                await event('finish');
                const receipts=w.coachingReceipts.filter(r=>r.workoutId===workoutId);
                check(receipts.length===day.exercises.length&&day.exercises.every(e=>receipts.some(r=>r.identity.slotId===e.slotId&&r.identity.exerciseId===e.exerciseId&&
                    r.sets.length===e.sets&&r.sets.every(x=>x.status==='performed'))),'exact specialization actual receipts');
            }
            const specializedPlan=w.plans.find(x=>x.id===planId),specializedCompleted=specializedPlan.weeks.at(-1),
                specializedReceipts=w.coachingReceipts.filter(r=>r.weekId===specialized.id);
            check(specializedCompleted.status==='completed'&&same(specializedCompleted.sessions,specialized.sessions)&&same(specializedCompleted.audit,specialized.audit)&&
                same(specializedPlan.weeks.slice(0,-1),priorityPlan.weeks)&&w.finishedWorkouts.length===25&&
                same(w.finishedWorkouts.slice(0,specializationStart.finishedWorkouts.length),specializationStart.finishedWorkouts)&&
                same(w.coachingReceipts.slice(0,specializationStart.coachingReceipts.length),specializationStart.coachingReceipts)&&
                same(w.gymRegistry,specializationStart.gymRegistry)&&
                specializedReceipts.reduce((sum,r)=>sum+r.sets.filter(x=>x.status==='performed').length,0)===specialized.audit.workingSets,
                'exact specialization completed dose and immutable history');
            // First-time authored strength exposures on an existing
            // advanced specialization. Use a real productive maintenance
            // boundary so all normal renewal/evidence gates still apply.
            let mountedRenewalResult=null;
            const mountBoundary=async(offset,key)=>{
                const at=dateAt(offset),boundaryUi=createTrainingScreenSession(controller,{today:()=>at,
                    clock:()=>({timebaseId:key,wallMs:Date.parse(at+'T12:00Z'),elapsedMs:0}),newId:()=>fixtureId+'-'+(key.startsWith('specialized-observed-')?'obs-'+offset:key)+'-'+(++serial)});
                await boundaryUi.select(planId);
                mountedRenewalResult=null;
                const observedUi={...boundaryUi,reviewNextBlock:async args=>{
                    const result=await boundaryUi.reviewNextBlock(args);
                    mountedRenewalResult=result;
                    return result;
                }};
                root.render(createElement(RewriteTrainingScreen,{key,session:observedUi}));
                await (await import('./browser-ui-navigation-pilot.mjs')).navigateTrainingPage(document,'Program');
                (await wait(()=>button('Open coaching workspace'),'open '+key+' Coach')).click();
                await wait(()=>host.querySelector('main[data-rewrite-page="Coach"]')?.getAttribute('aria-busy')==='false','actual '+key+' Coach');
                return boundaryUi;
            };
            await mountBoundary(34,'specialized-maintenance');
            const beforeSpecialMaintenance=await store.read();
            (await wait(()=>button('Review next training block'),'specialized maintenance review')).click();
            const smPanel=await wait(()=>host.querySelector('[data-native-maintenance-review]')&&host.querySelector('main')?.getAttribute('aria-busy')==='false'&&
                host.querySelector('[data-native-maintenance-review]'),'specialized maintenance panel');
            check(smPanel.dataset.maintenanceAction==='review_maintain_structure'&&
                smPanel.textContent.includes(specialized.audit.workingSets+' → '+specialized.audit.workingSets+' working sets')&&same(beforeSpecialMaintenance,await store.read()),
                'exact specialized maintenance before lift configuration');
            (await wait(()=>button('Apply reviewed plan'),'approve specialized maintenance')).click();
            await wait(()=>!host.querySelector('[data-settings-review]')&&host.querySelector('main')?.getAttribute('aria-busy')==='false','specialized maintenance saved');
            w=await store.read();const smWeek=w.plans.find(x=>x.id===planId).weeks.at(-1);
            check(same(roster(smWeek),roster(specializedCompleted))&&
                same(smWeek.audit.ledgers,specializedCompleted.audit.ledgers.map(l=>({...l,preferred:l.actual})))&&
                same(w.finishedWorkouts,beforeSpecialMaintenance.finishedWorkouts)&&same(w.coachingReceipts,beforeSpecialMaintenance.coachingReceipts),'exact specialized maintenance roster and history');
            const reviewedPhaseRestorations=[];
            const observedRestorationStarts=[];
            const finishReviewedWeek=async(week,offsets,key,{hardMisses=false,restoreProductive=false}={})=>{
                const prior=await store.read();w=prior;
                for(const [j,offset] of offsets.entries()){
                    const today=dateAt(offset),plan=w.plans.find(x=>x.id===planId),slot=calendarToday(plan,today).next,
                        day=week.sessions[j],workoutId=fixtureId+'-'+key+'-'+j;
                    check(slot?.weekId===week.id&&slot.dayId===day.dayId,'exact '+key+' calendar slot');
                    const request={expectedWorkspaceRevision:w.revision,expectedPlanRevision:plan.revision,planId,
                        sessionId:slot.id,workoutId,today,issuedAt:Date.parse(today+'T15:00Z'),
                        equipment:day.exercises.map(e=>({slotId:e.slotId,gymId,equipmentInstanceId:e.exerciseId,attachmentId:'none',
                            inventory:topologyInventory,calibrationLoad:50}))};
                    let started=await controller.start(request);
                    if(restoreProductive){
                        const before=w;
                        check(started.status!=='training_ready'&&started.reason==='EXACT_PRODUCTIVE_RESTORATION_START_REVIEW_REQUIRED'&&same(before,await store.read()),'ordinary start must require exact productive restoration');
                        const reviewed=await controller.reviewStart(request);
                        check(reviewed.status==='workout_start_review'&&reviewed.mayAutoApply===false&&same(before,await store.read()),'read-only observed productive restoration '+JSON.stringify(reviewed).slice(0,3000));
                        const decision=week.coachRecoveryDecision;
                        const bindings=reviewed.request.equipment.filter(b=>b.restoration?.approved);
                        const disclosed=reviewed.waveRestorationReviews?.filter(r=>r.ordinaryRecovery===true)??[];
                        check(disclosed.length===bindings.length&&disclosed.every(r=>{
                            const b=bindings.find(x=>x.slotId===r.slotId),e=reviewed.issuance.exercises.find(x=>x.identity.slotId===r.slotId);
                            return b&&e&&b.restoration.productiveReceiptId===r.productive.receiptId&&b.restoration.recoveryReceiptId===r.recovery.receiptId&&same(r.targets,e.targets.filter(t=>t.kind==='working'));
                        }),'ordinary observed restoration exact disclosed sources and working targets');
                        check(bindings.length===day.exercises.length&&bindings.every(b=>{
                            const a=before.coachingReceipts.find(r=>r.receiptId===b.restoration.productiveReceiptId),
                                z=before.coachingReceipts.find(r=>r.receiptId===b.restoration.recoveryReceiptId);
                            return a?.planId===planId&&z?.planId===planId&&a.weekId===decision.evidenceWeekIds[0]&&z.weekId===decision.evidenceWeekIds[1]&&
                                a.identity.slotId===b.slotId&&same(a.identity,z.identity)&&a.completedAt<z.completedAt&&
                                reviewed.reviews.some(r=>r.slotId===b.slotId&&r.referenceId===a.receiptId);
                        }),'exact reviewed observed restoration receipt bindings');
                        const wrong=structuredClone(reviewed.request);wrong.equipment[0].restoration.productiveReceiptId=wrong.equipment[0].restoration.recoveryReceiptId;
                        check((await controller.start(wrong)).status!=='training_ready'&&same(before,await store.read()),'wrong observed restoration refused');
                        started=await controller.start(reviewed.request);
                        check(started.status==='training_ready'&&same((await store.read()).activeWorkout.issuance,reviewed.issuance),'exact approved observed restoration issuance');
                        observedRestorationStarts.push({dayId:day.dayId,slots:bindings.length});
                    }
                    if(['POST_PEAK_STRENGTH_RESTORATION_APPROVAL_REQUIRED','POST_PEAK_ACCESSORY_RESTORATION_APPROVAL_REQUIRED'].includes(started.reason)){
                        const refused=started,before=w,review=await controller.reviewStart(request);
                        check(week.phase==='hypertrophy_accumulation'&&key.startsWith('specialized-post-peak')&&
                            review.status==='workout_start_review'&&review.mayAutoApply===false&&review.waveRestorationReviews?.length>0&&same(before,await store.read()),
                            'explicit specialized post-peak start review '+JSON.stringify(review).slice(0,3000));
                        for(const r of review.waveRestorationReviews){
                            const a=before.coachingReceipts.find(x=>x.receiptId===r.productive.receiptId),
                                b=before.coachingReceipts.find(x=>x.receiptId===r.recovery.receiptId);
                            check(a?.planId===planId&&b?.planId===planId&&same(a.identity,r.identity)&&same(b.identity,r.identity)&&a.completedAt<b.completedAt&&
                                r.targets.length===day.exercises.find(e=>e.slotId===r.slotId)?.sets,'exact specialized restoration sources and dose');
                        }
                        const wrong=structuredClone(review.request),binding=wrong.equipment.find(e=>e.slotId===refused.detail.slotId);
                        check(binding?.restoration,'reviewed binding required');
                        binding.restoration.productiveReceiptId=binding.restoration.recoveryReceiptId;
                        const bad=await controller.start(wrong);
                        check(bad.status!=='training_ready'&&same(before,await store.read()),'wrong specialized restoration consent refused');
                        started=await controller.start(review.request);
                        check(started.status==='training_ready'&&same((await store.read()).activeWorkout.issuance,review.issuance),'exact approved specialized restoration issuance');
                        reviewedPhaseRestorations.push({dayId:day.dayId,slots:review.waveRestorationReviews.length,
                            strength:review.waveRestorationReviews.filter(r=>r.reason==='RESTORE_PRE_PEAK_STRENGTH_CAPACITY').length,
                            accessory:review.waveRestorationReviews.filter(r=>r.reason==='RESTORE_PRE_PEAK_ACCESSORY_BASELINE').length});
                    }
                    check(started.status==='training_ready',key+' actual issuance '+JSON.stringify(started).slice(0,3000));w=await store.read();
                    check(w.activeWorkout.rows.filter(r=>r.kind==='working').length===day.exercises.reduce((n,e)=>n+e.sets,0),'exact '+key+' working rows');
                    const event=async(type,extra={})=>{const a=w.activeWorkout,result=await controller.event({expectedWorkspaceRevision:w.revision,today,event:{
                        id:workoutId+'-'+a.revision,type,workoutId,expectedRevision:a.revision,at:a.lastEventAt+1000,...extra}});
                        check(result.status==='training_ready',key+' event '+JSON.stringify(result).slice(0,2000));w=await store.read();};
                    for(const row of w.activeWorkout.rows){
                        const prescription=day.exercises.find(e=>e.slotId===row.identity.slotId)?.prescription;
                        const miss=hardMisses&&row.kind==='working'&&prescription?.reps[0]>1;
                        const reps=miss?Math.max(1,Math.min(prescription.reps[0]-3,row.target.reps-3)):row.target.reps;
                        await event('complete',{rowId:row.id,actual:{load:row.target.load,reps,rir:miss?0:row.target.rir,unit:'lb'}});
                    }
                    await event('finish');
                    const receipts=w.coachingReceipts.filter(r=>r.workoutId===workoutId);
                    check(receipts.length===day.exercises.length&&day.exercises.every(e=>receipts.some(r=>r.identity.slotId===e.slotId&&r.identity.exerciseId===e.exerciseId&&
                        r.sets.length===e.sets&&r.sets.every(x=>x.status==='performed'))),'exact '+key+' actual receipts');
                }
                const plan=w.plans.find(x=>x.id===planId),last=plan.weeks.find(x=>x.id===week.id);
                check(last?.status==='completed'&&same(last.sessions,week.sessions)&&same(last.audit,week.audit)&&
                    w.finishedWorkouts.length===prior.finishedWorkouts.length+offsets.length&&
                    same(w.finishedWorkouts.slice(0,prior.finishedWorkouts.length),prior.finishedWorkouts)&&
                    same(w.coachingReceipts.slice(0,prior.coachingReceipts.length),prior.coachingReceipts)&&
                    w.coachingReceipts.filter(r=>r.weekId===week.id).reduce((n,r)=>n+r.sets.filter(x=>x.status==='performed').length,0)===week.audit.workingSets,
                    'immutable completed '+key+' dose');
            };
            await finishReviewedWeek(smWeek,[35,36,38,39,40],'specialized-maintenance');
            const liftBefore=await store.read(),liftPlan=liftBefore.plans.find(x=>x.id===planId);
            check(liftBefore.finishedWorkouts.length===30&&!liftPlan.preferences.anchors?.length,'actual specialized anchorless boundary');
            const liftUi=await mountBoundary(41,'new-strength-exposures');
            const lifts=[{dayId:'d1',exerciseId:'barbell_bench',sets:3,role:'primary_strength'},
                {dayId:'d3',exerciseId:'back_squat',sets:3,role:'primary_strength'},
                {dayId:'d4',exerciseId:'incline_db_press',sets:3,role:'secondary_strength'}];
            const editLifts=async()=>{
                const editor=await wait(()=>host.querySelector('[data-future-topology-editor]'),'new lift editor');editor.open=true;
                const form=editor.querySelector('form');
                for(const [i,a] of lifts.entries()){
                    (await wait(()=>button('Add strength lift'),'add explicit lift')).click();
                    await wait(()=>form.elements['new-lift-'+i],'new lift form');
                    select(form.elements['new-lift-'+i],a.exerciseId);
                    select(form.elements['new-lift-day-'+i],a.dayId);
                    select(form.elements['new-lift-role-'+i],a.role);
                    await wait(()=>form.elements['new-lift-'+i].value===a.exerciseId&&form.elements['new-lift-day-'+i].value===a.dayId,'explicit lift selection');
                }
                check(same(liftBefore.finishedWorkouts,(await store.read()).finishedWorkouts),'local lift choices do not change actuals');
            };
            const checkLiftReview=async()=>{
                (await wait(()=>button('Review future programming'),'review new strength exposures')).click();
                const panel=await wait(()=>host.querySelector('[data-future-topology-consent]')&&host.querySelector('main')?.getAttribute('aria-busy')==='false'&&
                    host.querySelector('[data-future-topology-consent]'),'reviewed strength exposures');
                const exact=[...panel.querySelectorAll('[data-reviewed-new-lift]')].map(n=>({dayId:n.dataset.reviewedDay,exerciseId:n.dataset.reviewedNewLift,
                    sets:+n.dataset.reviewedSets,role:n.dataset.reviewedRole}));
                check(same(exact,lifts)&&!button('Apply reviewed future programming'),'exact lift consent before approval');
                if(typeof window.captureRenewedTopology==='function'){
                    panel.querySelector('[data-reviewed-new-strength-exposures]').scrollIntoView({block:'start'});
                    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
                    await window.captureRenewedTopology('advanced-new-strength-exposure-review');
                }
                return panel;
            };
            const invalidRequest={operation:'advance_future_topology',sourcePlanId:planId,expectedWorkspaceRevision:liftBefore.revision,
                expectedPlanRevision:liftPlan.revision,targetPolicyVersion:liftPlan.policyVersion,asOf:Date.parse(dateAt(41)+'T12:00Z'),
                blockId:fixtureId+'-invalid-lift',futureTopology:{split:'pplul',days:5,musclePriorities:liftPlan.preferences.musclePriorities,newAnchors:[{...lifts[0],dayId:'d9'}]}};
            check((await controller.reviewPlan(invalidRequest)).reason==='EXACT_NEW_STRENGTH_EXPOSURES_REQUIRED'&&same(liftBefore,await store.read()),'invalid new lift mapping refusal');
            await editLifts();await checkLiftReview();
            (await wait(()=>button('Cancel review'),'cancel lift review')).click();
            await wait(()=>!host.querySelector('[data-future-topology-consent]'),'lift review cancelled');
            check(same(liftBefore,await store.read()),'new lift cancellation immutable');
            let lp=await checkLiftReview();lp.querySelector('input[name="futureTopologyConsent"]').click();
            (await wait(()=>button('Apply reviewed future programming'),'approve new lifts')).click();
            await wait(()=>!host.querySelector('[data-future-topology-consent]')&&button('Undo last settings change')&&host.querySelector('main')?.getAttribute('aria-busy')==='false','new lifts approved');
            const liftApproved=await store.read(),lap=liftApproved.plans.find(x=>x.id===planId),law=lap.weeks.at(-1);
            check(same(lap.preferences.anchors,lifts)&&same(lap.constructionRecipe.input.phases[0].anchors,lifts)&&
                same(lap.preferences.musclePriorities,liftPlan.preferences.musclePriorities)&&law.audit.workingSets>=smWeek.audit.workingSets&&
                lifts.every(a=>law.sessions.find(d=>d.dayId===a.dayId)?.exercises.some(e=>e.exerciseId===a.exerciseId&&e.sets===a.sets&&e.prescription.role===a.role))&&
                same(lap.weeks.slice(0,-1),liftPlan.weeks)&&same(liftApproved.finishedWorkouts,liftBefore.finishedWorkouts)&&
                same(liftApproved.coachingReceipts,liftBefore.coachingReceipts),'exact executable new lifts and preserved specialization');
            await (await import('./browser-ui-navigation-pilot.mjs')).navigateTrainingPage(document,'Program');
            const ls=await wait(()=>host.querySelector('[data-reconstruction-start-week]:not(:disabled)'),'new lift reconstruction scope');
            select(ls,law.id);await wait(()=>host.querySelector('[data-reconstruction-selected-count]')?.textContent==='1','new lift scope');
            for(const operation of ['Optimize','Refresh']){
                const reviewed=await liftUi.reviewReconstruction({workspaceRevision:liftApproved.revision,operation:operation.toLowerCase(),fromWeekId:law.id});
                check(reviewed.status==='operation_unchanged'&&reviewed.evidence?.renewedTopologyDecisionReplayed&&reviewed.evidence.workingSets===law.audit.workingSets,'new lift exact reconstruction '+JSON.stringify(reviewed));
                (await wait(()=>button(operation),'mounted new lifts '+operation)).click();
                await wait(()=>host.querySelector('main')?.getAttribute('aria-busy')==='false'&&[...host.querySelectorAll('[role="status"]')].some(n=>n.textContent.includes(operation+': already up to date. Reconstructed '+law.audit.workingSets+' working sets')),'mounted lift reconstruction');
                check(same(liftApproved,await store.read()),'new lift reconstruction immutable');
            }
            await (await import('./browser-ui-navigation-pilot.mjs')).navigateTrainingPage(document,'Program');
            (await wait(()=>button('Open coaching workspace'),'return to new lift Coach')).click();
            (await wait(()=>button('Undo last settings change'),'undo new lifts')).click();
            await wait(()=>!button('Undo last settings change')&&host.querySelector('main')?.getAttribute('aria-busy')==='false','new lift undo');
            const liftUndone=await store.read(),lup=liftUndone.plans.find(x=>x.id===planId);
            check(same(lup.weeks,liftPlan.weeks)&&same(lup.preferences,liftPlan.preferences)&&same(lup.constructionRecipe,liftPlan.constructionRecipe)&&
                same(liftUndone.finishedWorkouts,liftBefore.finishedWorkouts)&&same(liftUndone.coachingReceipts,liftBefore.coachingReceipts),'exact new lift undo');
            await editLifts();lp=await checkLiftReview();lp.querySelector('input[name="futureTopologyConsent"]').click();
            (await wait(()=>button('Apply reviewed future programming'),'reapply new lifts')).click();
            await wait(()=>!host.querySelector('[data-future-topology-consent]')&&button('Undo last settings change')&&host.querySelector('main')?.getAttribute('aria-busy')==='false','new lifts reapplied');
            w=await store.read();const actualLiftWeek=w.plans.find(x=>x.id===planId).weeks.at(-1);
            check(same(actualLiftWeek.sessions,law.sessions)&&same(actualLiftWeek.audit,law.audit),'exact reapplied lift prescriptions');
            const liftGym=w.gymRegistry.gyms.find(g=>g.id===gymId),liftKnown=new Set(liftGym.movements.map(m=>m.exerciseId)),
                liftAdded=[...new Set(actualLiftWeek.sessions.flatMap(d=>d.exercises.map(e=>e.exerciseId)))].filter(id=>!liftKnown.has(id));
            if(liftAdded.length){
                const request={operationId:fixtureId+'-lift-gym',expectedWorkspaceRevision:w.revision,expectedRegistryRevision:w.gymRegistry.revision,
                    defaultGymId:w.gymRegistry.defaultGymId,gyms:w.gymRegistry.gyms.map(g=>g.id!==gymId?g:{...g,movements:[...g.movements,
                        ...liftAdded.map(exerciseId=>({exerciseId,defaultId:exerciseId,variants:[{id:exerciseId,label:exerciseId,active:true,
                            stockId:'topology-stock',attachments:['none'],defaultAttachmentId:'none'}]}))]})};
                const reviewed=await controller.reviewGyms(request);
                check(reviewed.status==='gym_registry_review','new lift equipment review');
                check((await controller.saveGyms({request,review:reviewed,approval:{accepted:true,fingerprint:reviewed.approvalFingerprint}})).status==='gym_registry_update_ready','reviewed lift equipment registration');
            }
            await finishReviewedWeek(actualLiftWeek,[42,43,45,46,47],'new-strength-exposures');
            const liftReceipts=w.coachingReceipts.filter(r=>r.weekId===actualLiftWeek.id);
            check(w.finishedWorkouts.length===35&&lifts.every(a=>liftReceipts.some(r=>r.dayId===a.dayId&&r.identity.exerciseId===a.exerciseId&&r.sets.length===a.sets&&r.sets.every(x=>x.status==='performed'))),'actual configured strength lift dose');
            const newStrengthExposures={actual:true,actualWorkouts:35,actualPredecessors:30,actualDestinationWorkouts:5,
                workingSets:[specialized.audit.workingSets,smWeek.audit.workingSets,actualLiftWeek.audit.workingSets],lifts,registeredNewMovements:liftAdded.length,
                invalidMappingRefused:true,review:true,cancel:true,separateConsent:true,undo:true,operations:['Optimize','Refresh'],historyUnchanged:true};
            // Establish two comparable actual weeks with the newly authored
            // lift identities before enabling a phase rotation.
            await mountBoundary(48,'authored-lift-maintenance');
            const anchoredBefore=await store.read(),abp=anchoredBefore.plans.find(x=>x.id===planId);
            (await wait(()=>button('Review next training block'),'anchored maintenance review')).click();
            const amp=await wait(()=>host.querySelector('[data-native-maintenance-review]')&&host.querySelector('main')?.getAttribute('aria-busy')==='false'&&
                host.querySelector('[data-native-maintenance-review]'),'anchored maintenance panel');
            check(amp.dataset.maintenanceAction==='review_maintain_structure'&&
                amp.textContent.includes(actualLiftWeek.audit.workingSets+' → '+actualLiftWeek.audit.workingSets+' working sets')&&
                same(anchoredBefore,await store.read()),'exact anchored productive maintenance review');
            (await wait(()=>button('Apply reviewed plan'),'approve anchored maintenance')).click();
            await wait(()=>!host.querySelector('[data-settings-review]')&&host.querySelector('main')?.getAttribute('aria-busy')==='false','anchored maintenance saved');
            w=await store.read();const anchoredWeek=w.plans.find(x=>x.id===planId).weeks.at(-1);
            check(same(roster(anchoredWeek),roster(actualLiftWeek))&&
                same(anchoredWeek.audit.ledgers,actualLiftWeek.audit.ledgers.map(l=>({...l,preferred:l.actual})))&&
                same(w.finishedWorkouts,anchoredBefore.finishedWorkouts)&&same(w.coachingReceipts,anchoredBefore.coachingReceipts),'anchored maintenance retained roster and dose');
            await finishReviewedWeek(anchoredWeek,[49,50,52,53,54],'authored-lift-maintenance');
            const strategyBefore=await store.read(),strategyPlan=strategyBefore.plans.find(x=>x.id===planId);
            check(strategyBefore.finishedWorkouts.length===40&&same(strategyPlan.preferences.anchors,lifts)&&!strategyPlan.continuous.permissions.phase,
                'two actual authored-lift weeks with no implicit phase permission');
            const phaseUi=await mountBoundary(55,'authored-powerbuilding');
            const strategyEditor=await wait(()=>host.querySelector('[data-phase-strategy-editor]'),'actual phase strategy editor');strategyEditor.open=true;
            const strategyForm=strategyEditor.querySelector('form');
            select(strategyForm.elements.phaseStrategyGoal,'powerbuilding');
            await wait(()=>strategyForm.elements['phaseWeeks-peak'],'powerbuilding phase lengths');
            select(strategyForm.elements['phaseWeeks-peak'],'2');
            await wait(()=>strategyForm.elements['phaseWeeks-peak'].value==='2','reviewable two-week peak');
            const reviewStrategy=async()=>{
                (await wait(()=>button('Review future phase strategy'),'review authored powerbuilding strategy')).click();
                const p=await wait(()=>host.querySelector('[data-phase-strategy-review]')&&host.querySelector('main')?.getAttribute('aria-busy')==='false'&&
                    host.querySelector('[data-phase-strategy-review]'),'reviewed powerbuilding strategy');
                check(p.textContent.toLowerCase().includes('coach phase permission required')&&same(strategyBefore,await store.read()),'strategy review does not imply phase consent');
            };
            await reviewStrategy();(await wait(()=>button('Cancel review'),'cancel strategy')).click();
            await wait(()=>!host.querySelector('[data-phase-strategy-review]'),'strategy cancellation');
            check(same(strategyBefore,await store.read()),'strategy cancellation immutable');
            await reviewStrategy();(await wait(()=>button('Apply reviewed settings'),'save powerbuilding strategy')).click();
            await wait(()=>!host.querySelector('[data-settings-review]')&&host.querySelector('main')?.getAttribute('aria-busy')==='false','strategy committed');
            const strategySaved=await store.read(),sp=strategySaved.plans.find(x=>x.id===planId);
            check(sp.preferences.goal==='powerbuilding'&&same(sp.preferences.phaseStrategy.weeksByPhase,{hypertrophy_accumulation:4,strength_accumulation:3,peak:2})&&
                !sp.continuous.permissions.phase&&same(sp.weeks,strategyPlan.weeks)&&same(sp.preferences.anchors,lifts)&&
                same(sp.preferences.musclePriorities,strategyPlan.preferences.musclePriorities)&&
                same(strategySaved.finishedWorkouts,strategyBefore.finishedWorkouts)&&same(strategySaved.coachingReceipts,strategyBefore.coachingReceipts),'durable separate powerbuilding strategy');
            const permission=await wait(()=>host.querySelector('input[name="coach-permission-phase"]:not(:disabled)'),'explicit phase permission control');
            check(!permission.checked,'phase permission remains off');permission.click();
            (await wait(()=>button('Review coaching permissions'),'review separate phase permission')).click();
            await wait(()=>host.querySelector('[data-settings-review]')&&host.querySelector('main')?.getAttribute('aria-busy')==='false','phase permission reviewed');
            check(same(strategySaved,await store.read()),'permission preview read only');
            (await wait(()=>button('Apply reviewed settings'),'approve separate phase permission')).click();
            await wait(()=>!host.querySelector('[data-settings-review]')&&host.querySelector('main')?.getAttribute('aria-busy')==='false','phase permission committed');
            const phaseBefore=await store.read(),pbp=phaseBefore.plans.find(x=>x.id===planId);
            check(pbp.continuous.permissions.phase&&same(pbp.weeks,sp.weeks)&&same(pbp.preferences,sp.preferences)&&
                same(phaseBefore.finishedWorkouts,strategyBefore.finishedWorkouts)&&same(phaseBefore.coachingReceipts,strategyBefore.coachingReceipts),'phase permission metadata only');
            const {deriveBrowserRenewalInputs}=await import('./browser-renewal-inputs.mjs');
            const canonical=await deriveBrowserRenewalInputs(pbp,EXERCISES,fixtureId+'-independent-strength');
            check(canonical.status==='renewal_inputs_ready'&&canonical.templates.review_next_phase,'exact authored phase template');
            const {reviewContinuousRenewal}=await import('./continuous-renewal.mjs');
            const independent=await reviewContinuousRenewal(phaseBefore,{planId,expectedWorkspaceRevision:phaseBefore.revision,
                expectedPlanRevision:pbp.revision,targetPolicyVersion:pbp.policyVersion,asOf:Date.parse(dateAt(55)+'T12:00Z'),
                templates:canonical.templates,recoveryConstraints:canonical.recoveryConstraints,restorationConstraints:canonical.restorationConstraints});
            check(independent.status==='renewal_review_ready'&&independent.action==='review_next_phase','independent authored strength phase '+JSON.stringify(independent).slice(0,3000));
            const expectedStrength=independent.review.proposal.plan.weeks.slice(pbp.weeks.length);
            const inspectStrength=async()=>{
                (await wait(()=>button('Review next training block'),'review authored strength phase')).click();
                const panel=await wait(()=>host.querySelector('[data-native-phase-review="strength_accumulation"]')&&host.querySelector('main')?.getAttribute('aria-busy')==='false'&&
                    host.querySelector('[data-native-phase-review="strength_accumulation"]'),'native authored strength review');
                check(same([...panel.querySelectorAll('[data-phase-evidence-week]')].map(n=>n.dataset.phaseEvidenceWeek),pbp.weeks.slice(-2).map(x=>x.id))&&
                    same([...panel.querySelectorAll('[data-native-phase-week]')].map(n=>+n.dataset.phaseWorkingSets),expectedStrength.map(w=>w.audit.workingSets))&&
                    same(phaseBefore,await store.read()),'exact authored strength review evidence and dose');
                if(typeof window.captureRenewedTopology==='function'){
                    panel.scrollIntoView({block:'start'});await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
                    await window.captureRenewedTopology('advanced-authored-powerbuilding-review');
                }
            };
            await inspectStrength();(await wait(()=>button('Cancel review'),'cancel strength phase')).click();
            await wait(()=>!host.querySelector('[data-settings-review]'),'strength phase cancellation');
            check(same(phaseBefore,await store.read()),'strength phase cancel immutable');
            await inspectStrength();(await wait(()=>button('Apply reviewed plan'),'approve strength phase')).click();
            await wait(()=>!host.querySelector('[data-settings-review]')&&host.querySelector('main')?.getAttribute('aria-busy')==='false','strength phase committed');
            const strengthSaved=await store.read(),ssp=strengthSaved.plans.find(x=>x.id===planId),strengthWeeks=ssp.weeks.slice(pbp.weeks.length);
            // Bind the independent reference to the actual reviewed block
            // identity as well as the original immutable source. Strength
            // prescriptions may contain block-scoped progression identifiers.
            // Never normalize or discard any saved prescription fields.
            const exactInputs=await deriveBrowserRenewalInputs(pbp,EXERCISES,strengthWeeks[0]?.blockId);
            check(exactInputs.status==='renewal_inputs_ready','exact strength block reference inputs');
            const exactReference=await reviewContinuousRenewal(phaseBefore,{planId,expectedWorkspaceRevision:phaseBefore.revision,
                expectedPlanRevision:pbp.revision,targetPolicyVersion:pbp.policyVersion,asOf:Date.parse(dateAt(55)+'T12:00Z'),
                templates:exactInputs.templates,recoveryConstraints:exactInputs.recoveryConstraints,restorationConstraints:exactInputs.restorationConstraints});
            check(exactReference.status==='renewal_review_ready'&&exactReference.action==='review_next_phase','exact strength block reference '+JSON.stringify(exactReference).slice(0,2500));
            const exactRound=exactReference.review.proposal.plan.weeks.slice(pbp.weeks.length);
            const phaseChecks={threeWeeks:strengthWeeks.length===3,nativeReplay:!!strengthWeeks[0]?.coachPhaseDecision?.nativeReplay,
                sameIndependentDose:same(strengthWeeks.map(w=>w.audit.workingSets),expectedStrength.map(w=>w.audit.workingSets)),
                exactBlockReference:same(ssp,exactReference.review.proposal.plan),
                weeks:strengthWeeks.map((w,i)=>({phase:w.phase==='strength_accumulation',sessions:same(w.sessions,exactRound[i]?.sessions),
                    audit:same(w.audit,exactRound[i]?.audit),independentSessions:same(w.sessions,expectedStrength[i]?.sessions),
                    anchors:lifts.map(a=>({lift:a.exerciseId,day:a.dayId,ok:w.sessions.find(s=>s.dayId===a.dayId)?.exercises.some(e=>e.exerciseId===a.exerciseId&&e.sets===a.sets&&e.prescription.role===a.role)===true})),
                    firstDifferentRow:w.sessions.flatMap(s=>s.exercises).find((e,j)=>!same(e,exactRound[i]?.sessions.flatMap(s=>s.exercises)[j]))?.slotId??null})),
                prefix:same(ssp.weeks.slice(0,pbp.weeks.length),pbp.weeks),recipe:same(ssp.constructionRecipe,pbp.constructionRecipe),
                priorities:same(ssp.preferences.musclePriorities,pbp.preferences.musclePriorities),actuals:same(strengthSaved.finishedWorkouts,phaseBefore.finishedWorkouts),
                receipts:same(strengthSaved.coachingReceipts,phaseBefore.coachingReceipts)};
            check(phaseChecks.threeWeeks&&phaseChecks.nativeReplay&&phaseChecks.sameIndependentDose&&phaseChecks.exactBlockReference&&
                phaseChecks.weeks.every(w=>w.phase&&w.sessions&&w.audit&&w.anchors.every(a=>a.ok))&&phaseChecks.prefix&&phaseChecks.recipe&&phaseChecks.priorities&&phaseChecks.actuals&&phaseChecks.receipts,
                'canonical specialized strength phase and protected actuals '+JSON.stringify(phaseChecks));
            await (await import('./browser-ui-navigation-pilot.mjs')).navigateTrainingPage(document,'Program');
            const phaseScope=await wait(()=>host.querySelector('[data-reconstruction-start-week]:not(:disabled)'),'authored strength reconstruction scope');
            const strengthDoses=strengthWeeks.map(w=>w.audit.workingSets);
            for(const [i,operation] of ['Optimize','Refresh'].entries()){
                select(phaseScope,strengthWeeks[i].id);
                await wait(()=>host.querySelector('[data-reconstruction-selected-count]')?.textContent===String(3-i),'exact authored strength suffix');
                const reviewed=await phaseUi.reviewReconstruction({workspaceRevision:strengthSaved.revision,operation:operation.toLowerCase(),fromWeekId:strengthWeeks[i].id});
                check(reviewed.status==='operation_unchanged'&&reviewed.evidence?.phaseDecisionReplayed&&same(reviewed.evidence.workingSets,strengthDoses),
                    'authored strength exact reconstruction '+JSON.stringify(reviewed));
                (await wait(()=>button(operation),'mounted authored strength '+operation)).click();
                await wait(()=>host.querySelector('main')?.getAttribute('aria-busy')==='false'&&[...host.querySelectorAll('[role="status"]')].some(n=>n.textContent.includes(operation+': already up to date. Reconstructed the reviewed')&&n.textContent.includes(strengthDoses.join(' / ')+' weekly working sets')),'mounted authored strength reconstruction');
                check(same(strengthSaved,await store.read()),'authored strength reconstruction immutable');
            }
            // Register any new phase movements through the ordinary reviewed
            // inventory contract before issuing the first strength week.
            w=await store.read();
            const phaseGym=w.gymRegistry.gyms.find(g=>g.id===gymId),phaseKnown=new Set(phaseGym.movements.map(m=>m.exerciseId)),
                phaseAdded=[...new Set(strengthWeeks.flatMap(w=>w.sessions.flatMap(d=>d.exercises.map(e=>e.exerciseId))))].filter(id=>!phaseKnown.has(id));
            if(phaseAdded.length){
                const request={operationId:fixtureId+'-strength-phase-gym',expectedWorkspaceRevision:w.revision,expectedRegistryRevision:w.gymRegistry.revision,
                    defaultGymId:w.gymRegistry.defaultGymId,gyms:w.gymRegistry.gyms.map(g=>g.id!==gymId?g:{...g,movements:[...g.movements,
                        ...phaseAdded.map(exerciseId=>({exerciseId,defaultId:exerciseId,variants:[{id:exerciseId,label:exerciseId,active:true,
                            stockId:'topology-stock',attachments:['none'],defaultAttachmentId:'none'}]}))]})};
                const reviewed=await controller.reviewGyms(request);
                check(reviewed.status==='gym_registry_review','strength phase equipment review');
                check((await controller.saveGyms({request,review:reviewed,approval:{accepted:true,fingerprint:reviewed.approvalFingerprint}})).status==='gym_registry_update_ready','reviewed strength phase equipment registration');
            }
            await finishReviewedWeek(strengthWeeks[0],[56,57,59,60,61],'authored-strength-phase');
            check(w.finishedWorkouts.length===45,'actual authored strength first week');
            const authoredPowerbuilding={actual:true,actualWorkouts:45,actualPredecessors:40,actualStrengthWorkouts:5,productiveSets:anchoredWeek.audit.workingSets,
                strengthDoses,lifts,registeredNewMovements:phaseAdded.length,separateStrategy:true,separatePermission:true,mountedApproval:true,
                operations:['Optimize','Refresh'],exactSuffix:true,historyUnchanged:true};
            // Continue the actual specialized lineage rather than creating
            // a separate powerbuilding fixture or substituting forecast weeks.
            await finishReviewedWeek(strengthWeeks[1],[63,64,66,67,68],'specialized-strength-two');
            await finishReviewedWeek(strengthWeeks[2],[70,71,73,74,75],'specialized-strength-three');
            check(w.finishedWorkouts.length===55&&strengthWeeks.every(s=>w.plans.find(p=>p.id===planId).weeks.find(x=>x.id===s.id)?.status==='completed'),
                'all fifteen actual specialized strength workouts');
            const specializedPhases=[];
            for(const [phase,offset,expectedWeeks,predecessors,anchorSets] of [['peak',76,2,55,Math.max(1,Math.ceil(3*.67))],['hypertrophy_accumulation',90,4,65,3]]){
                const before=await store.read(),source=before.plans.find(p=>p.id===planId);
                check(before.finishedWorkouts.length===predecessors&&source.weeks.every(w=>w.status==='completed'),'completed actual specialized phase source '+phase);
                const screen=await mountBoundary(offset,'specialized-phase-'+phase);
                const focus=Object.entries(source.preferences.musclePriorities).filter(([,p])=>['high','specialization','primary'].includes(p));
                const inspect=async()=>{
                    (await wait(()=>button('Review next training block'),'review specialized '+phase)).click();
                    const panel=await wait(()=>host.querySelector('[data-native-phase-review="'+phase+'"]')&&host.querySelector('main')?.getAttribute('aria-busy')==='false'&&
                        host.querySelector('[data-native-phase-review="'+phase+'"]'),'exact specialized '+phase+' review');
                    check(same([...panel.querySelectorAll('[data-phase-evidence-week]')].map(n=>n.dataset.phaseEvidenceWeek),source.weeks.slice(-2).map(x=>x.id))&&
                        same([...panel.querySelectorAll('[data-phase-retained-priority]')].map(n=>[n.dataset.phaseRetainedPriority,n.dataset.priority]),focus)&&
                        same(before,await store.read()),'retained specialization choices and evidence '+phase);
                    const reviewedWeeks=[...panel.querySelectorAll('[data-native-phase-week]')];
                    check(reviewedWeeks.length===expectedWeeks,'exact reviewed specialized phase length');
                    if(typeof window.captureRenewedTopology==='function'){
                        const priorities=panel.querySelector('[data-phase-retained-priorities]');priorities.open=true;
                        panel.scrollIntoView({block:'start'});await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
                        await window.captureRenewedTopology('advanced-specialized-'+phase+'-review');
                    }
                    return reviewedWeeks.map(n=>({id:n.dataset.nativePhaseWeek,sets:+n.dataset.phaseWorkingSets}));
                };
                const initialReview=await inspect();
                (await wait(()=>button('Cancel review'),'cancel specialized '+phase)).click();
                await wait(()=>!host.querySelector('[data-settings-review]'),'cancelled specialized '+phase);
                check(same(before,await store.read()),'specialized phase cancel immutable');
                const reviewed=await inspect();check(same(initialReview.map(x=>x.sets),reviewed.map(x=>x.sets)),'repeat exact specialized phase dose');
                (await wait(()=>button('Apply reviewed plan'),'approve specialized '+phase)).click();
                await wait(()=>!host.querySelector('[data-settings-review]')&&host.querySelector('main')?.getAttribute('aria-busy')==='false','specialized phase committed');
                const saved=await store.read(),p=saved.plans.find(p=>p.id===planId),weeks=p.weeks.slice(source.weeks.length);
                const inputs=await deriveBrowserRenewalInputs(source,EXERCISES,weeks[0]?.blockId);
                check(inputs.status==='renewal_inputs_ready','exact specialized phase canonical input');
                const reference=await reviewContinuousRenewal(before,{planId,expectedWorkspaceRevision:before.revision,
                    expectedPlanRevision:source.revision,targetPolicyVersion:source.policyVersion,asOf:Date.parse(dateAt(offset)+'T12:00Z'),
                    templates:inputs.templates,recoveryConstraints:inputs.recoveryConstraints,restorationConstraints:inputs.restorationConstraints});
                // Peak's canonical rounded exposure policy uses ceil(sets * .67).
                // For three-set anchors this is three, not an assumed two.
                // The full reference comparison still binds every saved byte.
                const exactPhaseChecks={reference:reference.status==='renewal_review_ready'&&reference.action==='review_next_phase'&&same(p,reference.review.proposal.plan),
                    length:weeks.length===expectedWeeks,nativeReplay:!!weeks[0]?.coachPhaseDecision?.nativeReplay,
                    weeks:weeks.map((w,i)=>({phase:w.phase===phase,audit:w.audit.status==='pass',dose:w.audit.workingSets===reviewed[i].sets,
                        sets:w.audit.workingSets,anchors:lifts.map(a=>{const row=w.sessions.find(s=>s.dayId===a.dayId)?.exercises.find(e=>e.exerciseId===a.exerciseId&&e.prescription.role===a.role);
                            const expected=phase==='peak'?Math.max(1,Math.ceil(a.sets*.67)):a.sets;
                            return {exercise:a.exerciseId,expected,actual:row?.sets,ok:row?.sets===expected};})})),
                    preferences:same(p.preferences,source.preferences),prefix:same(p.weeks.slice(0,source.weeks.length),source.weeks),
                    recipe:same(p.constructionRecipe,source.constructionRecipe),actuals:same(saved.finishedWorkouts,before.finishedWorkouts),
                    receipts:same(saved.coachingReceipts,before.coachingReceipts)};
                check(exactPhaseChecks.reference&&exactPhaseChecks.length&&exactPhaseChecks.nativeReplay&&
                    exactPhaseChecks.weeks.every(w=>w.phase&&w.audit&&w.dose&&w.anchors.every(a=>a.ok))&&
                    exactPhaseChecks.preferences&&exactPhaseChecks.prefix&&exactPhaseChecks.recipe&&exactPhaseChecks.actuals&&exactPhaseChecks.receipts,
                    'exact committed specialized '+phase+' '+JSON.stringify(exactPhaseChecks));
                const doses=weeks.map(w=>w.audit.workingSets);
                await (await import('./browser-ui-navigation-pilot.mjs')).navigateTrainingPage(document,'Program');
                const scope=await wait(()=>host.querySelector('[data-reconstruction-start-week]:not(:disabled)'),'specialized '+phase+' reconstruction scope');
                for(const [i,operation] of ['Optimize','Refresh'].entries()){
                    select(scope,weeks[i].id);
                    await wait(()=>host.querySelector('[data-reconstruction-selected-count]')?.textContent===String(weeks.length-i),'exact specialized phase suffix');
                    const rr=await screen.reviewReconstruction({workspaceRevision:saved.revision,operation:operation.toLowerCase(),fromWeekId:weeks[i].id});
                    check(rr.status==='operation_unchanged'&&rr.evidence?.phaseDecisionReplayed&&same(rr.evidence.workingSets,doses)&&
                        same(rr.evidence.weekIds,weeks.slice(i).map(w=>w.id)),'exact specialized '+phase+' '+operation+' '+JSON.stringify(rr));
                    (await wait(()=>button(operation),'mounted specialized '+operation)).click();
                    await wait(()=>host.querySelector('main')?.getAttribute('aria-busy')==='false'&&[...host.querySelectorAll('[role="status"]')].some(n=>n.textContent.includes(operation+': already up to date. Reconstructed the reviewed')&&n.textContent.includes(doses.join(' / ')+' weekly working sets')),'mounted specialized phase reconstruction');
                    check(same(saved,await store.read()),'specialized phase reconstruction immutable');
                }
                w=await store.read();
                const gym=w.gymRegistry.gyms.find(g=>g.id===gymId),known=new Set(gym.movements.map(m=>m.exerciseId)),
                    added=[...new Set(weeks.flatMap(w=>w.sessions.flatMap(s=>s.exercises.map(e=>e.exerciseId))))].filter(id=>!known.has(id));
                if(added.length){
                    const request={operationId:fixtureId+'-'+phase+'-gym',expectedWorkspaceRevision:w.revision,expectedRegistryRevision:w.gymRegistry.revision,
                        defaultGymId:w.gymRegistry.defaultGymId,gyms:w.gymRegistry.gyms.map(g=>g.id!==gymId?g:{...g,movements:[...g.movements,
                            ...added.map(exerciseId=>({exerciseId,defaultId:exerciseId,variants:[{id:exerciseId,label:exerciseId,active:true,
                                stockId:'topology-stock',attachments:['none'],defaultAttachmentId:'none'}]}))]})};
                    const reviewed=await controller.reviewGyms(request);
                    check(reviewed.status==='gym_registry_review','specialized phase equipment review');
                    check((await controller.saveGyms({request,review:reviewed,approval:{accepted:true,fingerprint:reviewed.approvalFingerprint}})).status==='gym_registry_update_ready','specialized phase equipment registration');
                }
                const count=phase==='peak'?2:1;
                for(let i=0;i<count;i++){
                    const first=offset+1+i*7;
                    await finishReviewedWeek(weeks[i],[first,first+1,first+3,first+4,first+5],
                        (phase==='peak'?'specialized-peak':'specialized-post-peak')+'-'+i);
                }
                check(w.finishedWorkouts.length===predecessors+count*5,'exact actual destination workouts '+phase);
                specializedPhases.push({phase,actualPredecessors:predecessors,actualDestinationWorkouts:count*5,doses,
                    exactCanonicalReference:true,retainedPriorities:focus,anchorSets,operations:['Optimize','Refresh'],historyUnchanged:true});
            }
            check(w.finishedWorkouts.length===70&&reviewedPhaseRestorations.length>0&&
                reviewedPhaseRestorations.some(r=>r.strength>0)&&reviewedPhaseRestorations.some(r=>r.accessory>0),'actual specialized post-peak strength and accessory restoration');
            const specializedPhaseChain={actual:true,actualWorkouts:70,actualStrengthWorkouts:15,actualPeakWorkouts:10,actualReturnWorkouts:5,
                strengthDoses,phases:specializedPhases,restorations:reviewedPhaseRestorations,exactReceipts:true,historyUnchanged:true};
            let specializedObservedRecovery;
            if(observedRecovery){
                // Separate opt-in journey: retain the normal phase-chain
                // acceptance and test only actual recorded deterioration.
                const returned=w.plans.find(p=>p.id===planId).weeks.slice(-4);
                check(returned.length===4&&returned.every(x=>x.phase==='hypertrophy_accumulation')&&returned[0].status==='completed','real returned productive block');
                for(let i=1;i<4;i++){
                    const day=91+i*7;
                    await finishReviewedWeek(returned[i],[day,day+1,day+3,day+4,day+5],
                        'specialized-observed-productive-'+i,{hardMisses:i>=2});
                }
                const observedBefore=await store.read(),observedPlan=observedBefore.plans.find(p=>p.id===planId);
                const {assessContinuousCoaching}=await import('./coach-assessment.mjs');
                const assessment=assessContinuousCoaching({plan:observedPlan,receipts:observedBefore.coachingReceipts,
                    finishedWorkouts:observedBefore.finishedWorkouts,asOf:Date.parse(dateAt(118)+'T12:00Z')});
                check(observedBefore.finishedWorkouts.length===85&&assessment.status==='coach_assessment_ready'&&assessment.state==='recovery_review'&&
                    assessment.reason==='REPEATED_BROAD_HARD_MISSES'&&same(assessment.evidence.map(e=>e.weekId),returned.slice(-2).map(x=>x.id))&&
                    assessment.evidence.every(e=>e.hardMisses*100>=e.comparable*25&&e.signals.length>=2)&&
                    assessment.recommendations.some(r=>r.kind==='review_recovery_week'&&r.authority==='coach'),
                    'actual specialized observed recovery evidence '+JSON.stringify(assessment).slice(0,5000));
                const productive=returned.at(-1),doseTrace=[productive.audit.workingSets],reviews=[];
                for(const [action,offset,restoring] of [['review_recovery_week',118,false],['review_productive_restoration',125,true]]){
                    const before=await store.read(),source=before.plans.find(p=>p.id===planId),prior=source.weeks.at(-1),
                        expectedEvidence=source.weeks.slice(-2),screen=await mountBoundary(offset,'specialized-observed-'+action);
                    const focus=Object.entries(source.preferences.musclePriorities).filter(([,p])=>['high','specialization','primary'].includes(p));
                    // Resolve the actual read-only result before requiring the
                    // mounted panel. A safety hold is not a successful review.
                    const diagnosticInputs=await deriveBrowserRenewalInputs(source,EXERCISES,fixtureId+'-diagnostic-'+action);
                    check(diagnosticInputs.status==='renewal_inputs_ready','specialized recovery boundary inputs '+JSON.stringify(diagnosticInputs).slice(0,4000));
                    const diagnostic=await reviewContinuousRenewal(before,{planId,expectedWorkspaceRevision:before.revision,
                        expectedPlanRevision:source.revision,targetPolicyVersion:source.policyVersion,asOf:Date.parse(dateAt(offset)+'T12:00Z'),
                        templates:diagnosticInputs.templates,recoveryConstraints:diagnosticInputs.recoveryConstraints,restorationConstraints:diagnosticInputs.restorationConstraints});
                    const summarizeAssessment=a=>a?{status:a.status,state:a.state,reason:a.reason,evidence:a.evidence?.map(e=>({weekId:e.weekId,planned:e.planned,performed:e.performed,comparable:e.comparable,hardMisses:e.hardMisses,interrupted:e.interrupted,pain:e.pain,mixedEquipment:e.mixedEquipment})),recommendations:a.recommendations}:null;
                    if(restoring){
                        // The prior mounted fixture generated an overlong ID
                        // (unlike the application's UUID-based ID provider).
                        // Prove that exact invalid input is refused while the
                        // valid canonical source remains eligible.
                        const oldBlockId='renewal-'+fixtureId+'-specialized-observed-'+action+'-'+(serial+1);
                        check(oldBlockId.length>80,'previous fixture restoration ID exceeds canonical limit');
                        const invalid=await deriveBrowserRenewalInputs(source,EXERCISES,oldBlockId);
                        check(invalid.status==='renewal_inputs_ready','overlong ID derived without rewriting source');
                        const refusal=await reviewContinuousRenewal(before,{planId,expectedWorkspaceRevision:before.revision,
                            expectedPlanRevision:source.revision,targetPolicyVersion:source.policyVersion,asOf:Date.parse(dateAt(offset)+'T12:00Z'),
                            templates:invalid.templates,recoveryConstraints:invalid.recoveryConstraints,restorationConstraints:invalid.restorationConstraints});
                        check(refusal.status==='renewal_waiting'&&refusal.reason==='RENEWAL_CONSTRUCTION_UNRESOLVED'&&
                            refusal.detail?.review?.reason==='AUTOMATIC_RECOVERY_UNRESOLVED'&&
                            refusal.detail?.review?.detail?.reason==='COMPLETED_RECOVERY_BOUNDARY_REQUIRED'&&same(before,await store.read()),
                            'exact previous overlong restoration ID refusal '+JSON.stringify({length:oldBlockId.length,reason:refusal.reason,detail:refusal.detail?.review}).slice(0,3000));
                    }
                    const diagnosticSummary={action,actualWorkouts:before.finishedWorkouts.length,status:diagnostic.status,reason:diagnostic.reason,
                        assessment:summarizeAssessment(diagnostic.assessment??diagnostic.detail?.assessment),
                        constructionStatus:diagnostic.detail?.review?.status,constructionReason:diagnostic.detail?.review?.reason,
                        constructionDetail:diagnostic.detail?.review?.detail};
                    console.log('M3E_SPECIALIZED_RECOVERY_BOUNDARY',JSON.stringify(diagnosticSummary).slice(0,16000));
                    check(diagnostic.status==='renewal_review_ready'&&diagnostic.action===action&&same(before,await store.read()),
                        'exact specialized recovery boundary '+JSON.stringify(diagnosticSummary).slice(0,16000));
                    const inspect=async()=>{
                        mountedRenewalResult=null;
                        (await wait(()=>button('Review next training block'),'review specialized '+action)).click();
                        await wait(()=>mountedRenewalResult,'actual mounted recovery command result');
                        const actual=mountedRenewalResult,proposed=actual.review?.proposal?.plan?.weeks?.at(-1);
                        const mountedDiagnostic={status:actual.status,action:actual.action,reason:actual.reason,
                            assessment:summarizeAssessment(actual.assessment??actual.detail?.assessment),
                            constructionReason:actual.detail?.review?.reason,constructionDetail:actual.detail?.review?.detail,
                            proposedDecision:proposed?.coachRecoveryDecision,proposedSets:proposed?.audit?.workingSets,
                            transitionKeys:Object.keys(actual.review?.proposal?.transition??{}),
                            workspaceRevision:before.revision,blockId:proposed?.blockId};
                        check(actual.status==='renewal_review_ready'&&actual.action===action&&proposed?.coachRecoveryDecision?.nativeReplay,
                            'M3E_SPECIALIZED_MOUNTED_RECOVERY_BOUNDARY '+JSON.stringify(mountedDiagnostic).slice(0,16000));
                        check(proposed.blockId.length<=80,'valid mounted recovery block identity');
                        const panel=await wait(()=>host.querySelector('[data-native-recovery-review="'+action+'"]')&&host.querySelector('main')?.getAttribute('aria-busy')==='false'&&
                            host.querySelector('[data-native-recovery-review="'+action+'"]'),'actual specialized '+action+' '+JSON.stringify(mountedDiagnostic).slice(0,8000));
                        check(same([...panel.querySelectorAll('[data-recovery-evidence-week]')].map(n=>n.dataset.recoveryEvidenceWeek),expectedEvidence.map(w=>w.id))&&
                            panel.querySelector('[data-recovery-productive-baseline]')?.dataset.recoveryProductiveBaseline===productive.id&&
                            same([...panel.querySelectorAll('[data-recovery-retained-priority]')].map(n=>[n.dataset.recoveryRetainedPriority,n.dataset.priority]),focus)&&
                            same(before,await store.read()),'exact specialized recovery evidence and retained priorities');
                        const evidence=[...panel.querySelectorAll('[data-recovery-observed-week]')].map(n=>({id:n.dataset.recoveryObservedWeek,comparable:+n.dataset.comparable,misses:+n.dataset.hardMisses}));
                        if(!restoring)check(same(evidence,assessment.evidence.map(e=>({id:e.weekId,comparable:e.comparable,misses:e.hardMisses}))),'exact actual hard miss disclosure');
                        const doses=[...panel.querySelectorAll('[data-recovery-direct-dose]')].map(n=>({id:n.dataset.recoveryDirectDose,before:+n.dataset.previousMilliSets,
                            baseline:+n.dataset.productiveMilliSets,after:+n.dataset.proposedMilliSets,min:+n.dataset.recoveryDoseMin,max:+n.dataset.recoveryDoseMax}));
                        check(doses.length===productive.audit.ledgers.filter(t=>t.id.startsWith('direct.')).length&&doses.every(d=>
                            d.baseline===productive.audit.ledgers.find(t=>t.id===d.id)?.actual&&d.before===prior.audit.ledgers.find(t=>t.id===d.id)?.actual&&
                            d.after>=d.min&&d.after<=d.max&&(!restoring||d.after===d.baseline)),'exact specialized muscle bounds');
                        const roles=[...panel.querySelectorAll('[data-recovery-exercise]')].map(n=>({id:n.dataset.recoveryExercise,role:n.dataset.recoveryExerciseRole,sets:+n.dataset.proposedSets,rir:+n.dataset.proposedRir}));
                        if(typeof window.captureRenewedTopology==='function'){
                            panel.querySelector('[data-recovery-retained-priorities]').open=true;panel.scrollIntoView({block:'start'});
                            await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
                            await window.captureRenewedTopology('advanced-specialized-'+action);
                        }
                        return {doses,roles};
                    };
                    const first=await inspect();(await wait(()=>button('Cancel review'),'cancel '+action)).click();
                    await wait(()=>!host.querySelector('[data-settings-review]'),'cancelled '+action);check(same(before,await store.read()),'specialized recovery cancellation immutable');
                    const second=await inspect();check(same(first,second),'exact repeated recovery review');
                    (await wait(()=>button('Apply reviewed plan'),'approve '+action)).click();
                    await wait(()=>!host.querySelector('[data-settings-review]')&&host.querySelector('main')?.getAttribute('aria-busy')==='false','specialized recovery committed');
                    const saved=await store.read(),plan=saved.plans.find(p=>p.id===planId),week=plan.weeks.at(-1);
                    const inputs=await deriveBrowserRenewalInputs(source,EXERCISES,week.blockId);
                    check(inputs.status==='renewal_inputs_ready','exact specialized recovery inputs');
                    const reference=await reviewContinuousRenewal(before,{planId,expectedWorkspaceRevision:before.revision,expectedPlanRevision:source.revision,
                        targetPolicyVersion:source.policyVersion,asOf:Date.parse(dateAt(offset)+'T12:00Z'),templates:inputs.templates,
                        recoveryConstraints:inputs.recoveryConstraints,restorationConstraints:inputs.restorationConstraints});
                    const actualRows=week.sessions.flatMap(s=>s.exercises);
                    check(reference.status==='renewal_review_ready'&&reference.action===action&&same(plan,reference.review.proposal.plan)&&
                        week.coachRecoveryDecision?.nativeReplay&&same(week.coachRecoveryDecision.evidenceWeekIds,expectedEvidence.map(w=>w.id))&&
                        week.audit.status==='pass'&&same(plan.preferences,source.preferences)&&same(plan.constructionRecipe,source.constructionRecipe)&&
                        same(plan.weeks.slice(0,-1),source.weeks)&&same(saved.finishedWorkouts,before.finishedWorkouts)&&same(saved.coachingReceipts,before.coachingReceipts)&&
                        actualRows.length===productive.sessions.flatMap(s=>s.exercises).length&&
                        second.roles.length===actualRows.length&&second.roles.every((r,i)=>r.id===actualRows[i].slotId&&r.role===actualRows[i].prescription.role&&
                            r.sets===actualRows[i].sets&&r.rir===actualRows[i].prescription.rir)&&
                        second.doses.every(d=>{const l=week.audit.ledgers.find(x=>x.id===d.id);return l&&d.after===l.actual&&d.min===l.min&&d.max===l.max;})&&
                        lifts.every(a=>week.sessions.find(s=>s.dayId===a.dayId)?.exercises.some(e=>e.exerciseId===a.exerciseId&&e.prescription.role===a.role&&e.sets===(restoring?a.sets:2)))&&
                        (restoring?week.audit.workingSets===productive.audit.workingSets&&same(roster(week),roster(productive)):
                            week.phase==='recovery'&&week.audit.workingSets*100>=productive.audit.workingSets*50&&week.audit.workingSets*100<=productive.audit.workingSets*75&&
                            actualRows.every(e=>e.sets>=2&&e.prescription.rir===5)),
                        'exact specialized observed '+action+' '+JSON.stringify({reason:reference.reason,sets:week.audit.workingSets,baseline:productive.audit.workingSets}));
                    await (await import('./browser-ui-navigation-pilot.mjs')).navigateTrainingPage(document,'Program');
                    const scope=await wait(()=>host.querySelector('[data-reconstruction-start-week]:not(:disabled)'),'specialized recovery reconstruction scope');
                    select(scope,week.id);await wait(()=>host.querySelector('[data-reconstruction-selected-count]')?.textContent==='1','exact specialized recovery scope');
                    for(const operation of ['Optimize','Refresh']){
                        const replay=await screen.reviewReconstruction({workspaceRevision:saved.revision,operation:operation.toLowerCase(),fromWeekId:week.id});
                        check(replay.status==='operation_unchanged'&&replay.evidence?.recoveryDecisionReplayed&&replay.evidence.recoveryAction===action&&
                            replay.evidence.workingSets===week.audit.workingSets&&replay.evidence.productiveBaselineWeekId===productive.id,
                            'exact specialized recovery reconstruction '+JSON.stringify(replay));
                        (await wait(()=>button(operation),'mounted '+action+' '+operation)).click();
                        await wait(()=>host.querySelector('main')?.getAttribute('aria-busy')==='false'&&[...host.querySelectorAll('[role="status"]')].some(n=>n.textContent.includes(
                            operation+': already up to date. Reconstructed '+week.audit.workingSets+' working sets from the verified completed predecessor.')),'mounted specialized recovery reconstruction');
                        check(same(saved,await store.read()),'specialized recovery reconstruction immutable');
                    }
                    const day=offset+1;await finishReviewedWeek(week,[day,day+1,day+3,day+4,day+5],
                        'specialized-observed-'+action,{restoreProductive:restoring});
                    doseTrace.push(week.audit.workingSets);reviews.push({action,evidence:expectedEvidence.map(w=>w.id),exactBounds:true,retainedPriorities:focus,operations:['Optimize','Refresh']});
                }
                check(w.finishedWorkouts.length===95&&observedRestorationStarts.length===5&&doseTrace[0]===doseTrace[2],'complete specialized observed recovery and restored actuals');
                specializedObservedRecovery={actual:true,actualWorkouts:95,actualPredecessors:85,actualRecoveryWorkouts:5,actualRestorationWorkouts:5,
                    doseTrace,hardMisses:assessment.evidence.map(e=>({weekId:e.weekId,comparable:e.comparable,hardMisses:e.hardMisses})),
                    reviews,restorationStarts:observedRestorationStarts,exactReceipts:true,historyUnchanged:true};
            }
            const priorityDestination={actual:true,actualWorkouts:25,actualSpecializedWorkouts:5,workingSets:[nextSets,specialized.audit.workingSets],
                registeredNewMovements:addedSpecialized.length,exactReceipts:true,exactDose:true,historyUnchanged:true};
            const priorityContinuation={actual:true,actualWorkouts:20,split:'pplul',days:5,workingSets:[nextSets,pw.audit.workingSets],
                focusedMuscles:focusDose.map(({id,before,after,min,max})=>({id,before,after,min,max})),reviewedBounds:true,review:true,cancel:true,consent:true,
                operations:['Optimize','Refresh'],missingActualRefused:true,tamperedSourceRefused:true,undo:true,historyUnchanged:true};
            return {...evidence,destination:destinationEvidence,priorityContinuation,priorityDestination,newStrengthExposures,authoredPowerbuilding,specializedPhaseChain,...(specializedObservedRecovery?{specializedObservedRecovery}:{}),advancedContinuation:{actual:true,actualWorkouts:20,actualMaintenanceWorkouts:5,
                workingSets:[previousSets,nextSets,nextSets],retainedRoster:true,canonicalLedgers:true,exactCapacity:true,mountedApproval:true,
                operations:['Optimize','Refresh'],historyUnchanged:true}};
        }
        return {...evidence,destination:destinationEvidence,authoredContinuation:{actual:true,actualWorkouts:13,
            retainedActualAnchors:actualAnchors,workingSets:[previousSets,nextSets,nextSets],mountedApproval:true,
            operations:['Optimize','Refresh'],historyUnchanged:true}};
    }finally{root.unmount();host.remove();}
}

export async function runRenewedTopologyBrowserPilot({anchored=false,initialReplay=false,rolling=false,advancedTopology=false,observedRecovery=false}={}){
    const {openBrowserWorkspaceStore}=await import('./browser-workspace-store.mjs');
    const {createAppStorageOwnership}=await import('../modules/app-storage-ownership.js');
    const {EXERCISES}=await import('../modules/next-engine/exercise-db.js');
    const {createBrowserTrainingController}=await import('./browser-training-controller.mjs');
    const {createTrainingScreenSession}=await import('./browser-training-screen.mjs');
    const {RewriteTrainingScreen}=await import('./browser-training-view.mjs');
    const {createElement}=await import('react'),{createRoot}=await import('react-dom/client');
    const {calendarToday}=await import('./training-calendar.mjs');
    const owner=createAppStorageOwnership(navigator.locks);await owner.acquire();
    let store,fixtureRoot,disposeMotion,disposeLayout;
    const check=(v,m)=>{if(!v)throw Error(m);},same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
    try{
        check(!document.getElementById('root'),'isolated topology must not replace installed app root');
        fixtureRoot=document.createElement('div');fixtureRoot.id='root';fixtureRoot.dataset.topologyPilotRoot='true';document.body.append(fixtureRoot);
        const {readPresentationTheme,applyPresentationTheme}=await import('../modules/presentation-theme.js');
        // The installed entry applies its palette before first render. Mirror
        // that here without changing the fixture's stored boot preference.
        applyPresentationTheme(readPresentationTheme(),{storage:{setItem(){}}});
        const {installAppMotion}=await import('../modules/ui-motion.js');
        const {installNoticeLayout}=await import('../modules/ui-layout.js');
        disposeMotion=installAppMotion(fixtureRoot);disposeLayout=installNoticeLayout(fixtureRoot);
        store=await openBrowserWorkspaceStore({indexedDB,ownership:owner});
        check(await store.initializeEmpty({accepted:true}),'fresh topology workspace');
        const result=await runFutureTopologyBrowserJourney({store,controller:createBrowserTrainingController(store),check,same,
            createTrainingScreenSession,RewriteTrainingScreen,createElement,createRoot,EXERCISES,calendarToday,renewed:!initialReplay,initialReplay,anchored,rolling,advancedTopology,observedRecovery});
        const actual=await store.read();store.close();store=await openBrowserWorkspaceStore({indexedDB,ownership:owner});
        check(same(actual,await store.read()),'exact renewed topology cold replay');
        if(result.additionalStrengthExposure){result.additionalStrengthExposure.coldReplay=true;
            console.log('M3E_ADDITIONAL_STRENGTH_EXPOSURE_EXECUTION',JSON.stringify(result.additionalStrengthExposure));}
        if(result.additionalStrengthContinuation){result.additionalStrengthContinuation.coldReplay=true;
            console.log('M3E_ADDITIONAL_STRENGTH_EXPOSURE_CONTINUATION',JSON.stringify(result.additionalStrengthContinuation));}
        if(result.specializedObservedRecovery){result.specializedObservedRecovery.coldReplay=true;
            console.log('M3E_SPECIALIZED_OBSERVED_RECOVERY',JSON.stringify(result.specializedObservedRecovery));}
        if(result.specializedPhaseChain){result.specializedPhaseChain.coldReplay=true;
            console.log('M3E_SPECIALIZED_PHASE_CHAIN',JSON.stringify(result.specializedPhaseChain));}
        if(result.authoredPowerbuilding){result.authoredPowerbuilding.coldReplay=true;
            console.log('M3E_AUTHORED_SPECIALIZED_POWERBUILDING',JSON.stringify(result.authoredPowerbuilding));}
        if(result.newStrengthExposures){result.newStrengthExposures.coldReplay=true;
            console.log('M3E_NEW_STRENGTH_EXPOSURES',JSON.stringify(result.newStrengthExposures));}
        if(result.priorityDestination){result.priorityDestination.coldReplay=true;
            console.log('M3E_ADVANCED_PRIORITY_DESTINATION',JSON.stringify(result.priorityDestination));}
        if(result.priorityContinuation){result.priorityContinuation.coldReplay=true;
            console.log('M3E_ADVANCED_PRIORITY_CONTINUATION',JSON.stringify(result.priorityContinuation));}
        if(result.advancedContinuation){result.advancedContinuation.coldReplay=true;
            console.log('M3E_ADVANCED_TOPOLOGY_MAINTENANCE',JSON.stringify(result.advancedContinuation));}
        if(result.authoredContinuation){result.authoredContinuation.coldReplay=true;
            console.log('M3E_RENEWED_AUTHORED_TOPOLOGY_CONTINUATION',JSON.stringify(result.authoredContinuation));}
        return {...result,coldReplay:true};
    }finally{disposeLayout?.();disposeMotion?.();fixtureRoot?.remove();store?.close();owner.release();}
}
