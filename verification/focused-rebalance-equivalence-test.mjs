import assert from 'node:assert/strict';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {performance} from 'node:perf_hooks';
import {config,ids} from './m265-generation-fixture.mjs';
import * as current from '../modules/next-engine/volume-repair.js';
import {createStrengthConstructionContract,createRegionalDoseTargets,strengthEntryMinimumSets} from '../modules/next-engine/strength-construction-contract.js';
import {normalizeRequest,createMusclePrescriptions,strengthContinuityDose} from '../modules/next-engine/prescription.js';
import {generateProgram} from '../modules/next-engine/generate.js';
import {nextProgramToShellProgram} from '../modules/next-engine/app-shell-adapter.js';
import {createProgramAuditor} from '../modules/next-engine/arbiter.js';
import {constructStrengthWorkWeeks} from './strength-week-construction.mjs';


const base=process.env.REBALANCE_COMPARE_BASE;
if(!base){
    console.log('REBALANCE_DIFFERENTIAL_SKIPPED: exact pre-optimization checkout not supplied');
}else{
    const load=p=>import(pathToFileURL(path.join(base,p)).href);
    const old=await load('modules/next-engine/volume-repair.js');
    const api=await load('modules/engine-api.js');
    const focus=['chest','biceps','triceps','traps','forearms'];
    const scenarios=[['s60','ulppl',5,7010],['s90','ulppl',5,7010],['s120','ulppl',5,7010],
        ['s90','pplul',5,7011],['s90','upper_lower',4,7012]];
    let comparisons=0,changed=0;
    let shadowComparisons=0,shadowPassing=0;
    let volumeComparisons=0,volumeChanged=0,continuityComparisons=0,continuityChanged=0;
    const failures=[];
    for(const [session,split,days,seed] of scenarios){
        const name=JSON.stringify([session,split,days,seed]);
        try{
            const built=api.generateNextCycleForShell({legacyExercises:api.EXERCISES,templateId:'custom',
                blocks:[{phase:'hypertrophy_accumulation',weeks:10},{phase:'strength_accumulation',weeks:5},{phase:'peak',weeks:3}],
                adaptBetweenBlocks:true,adaptTrainingSplit:false,seed,makeId:ids('rebalance-'+seed),
                config:{...config,goal:'both',days,split,session,equipment:[...new Set([...config.equipment,'inclinebench'])],
                    focus:Object.fromEntries(focus.map(m=>[m,1])),focusList:focus,pressingPreference:'inc-bb-bench',
                    strengthPreferences:{bench_press:{priority:'primary',frequency:2,secondaryExerciseId:'inc-bb-bench'},
                        back_squat:{priority:'high',frequency:2},deadlift:{priority:'excluded'},overhead_press:{priority:'excluded'}}}});
            const [prior,strength]=built.blocks;
            const previous=old.captureShellVolumeSnapshot(prior,prior.config.weeks,api.EXERCISES);
            assert.ok(previous&&!previous.missing);
            const request=normalizeRequest(strength.nextEngine.request);
            const evidence=JSON.stringify(previous);
            const plan=createStrengthConstructionContract(request,previous,strength.nextEngine.baseRequest);
            const total=previous.sessions.reduce((n,d)=>n+d.exercises.reduce((m,e)=>m+e.sets,0),0);
            assert.equal(plan.previousSets,total);
            assert.equal(plan.floor,old.strengthEntryMinimumSets(total,request));
            assert.equal(strengthEntryMinimumSets(total,request),plan.floor);
            assert.deepEqual(plan.targets,old.shellVolumeTargets(strength,request));
            assert.deepEqual(createRegionalDoseTargets(request,'strength_accumulation'),plan.targets);
            assert.deepEqual(plan.prescriptions,createMusclePrescriptions(request,'strength_accumulation').map(p=>({
                ...p,...strengthContinuityDose(p,previous.muscleLedger[p.muscle],request.preferences)
            })));
            assert.equal(JSON.stringify(previous),evidence,'Construction cannot mutate the actual preceding week');
            assert.deepEqual(createStrengthConstructionContract(request,previous,strength.nextEngine.baseRequest),plan,
                'Construction intent must be deterministic before realization');
            assert.equal(createStrengthConstructionContract(request,{...previous,missing:true}),null);
            console.log('STRENGTH_CONSTRUCTION_CONTRACT '+JSON.stringify({session,split,previousSets:total,floor:plan.floor,
                carryoverTarget:plan.carryoverTarget,largeCarryover:plan.largeCarryover}));

            // Shadow experiment: compare ordinary and construction-first
            // generation from identical normalized inputs. Inspect actual
            // shell weeks BEFORE running any post-projection repair.
            const runShadow=enabled=>{
                const started=performance.now();
                const built=generateProgram(request,{phase:'strength_accumulation',blockWeeks:strength.config.weeks,
                    preservePriorExerciseVariety:true,...(enabled?{strengthConstructionPrior:previous}:{})});
                const {program}=built;
                const shell=nextProgramToShellProgram(program,strength.config,api.EXERCISES,()=> 'shadow-'+seed);
                const saved={...shell,nextEngine:{...shell.nextEngine,program,request}};
                const audit=createProgramAuditor(request,'strength_accumulation');
                const weeks=Array.from({length:strength.config.weeks},(_,i)=>{
                    const view=current.captureShellVolumeSnapshot(saved,i+1,api.EXERCISES);
                    assert.ok(view&&!view.missing);
                    const checked=audit({...program,sessions:view.sessions,events:view.events,muscleLedger:view.muscleLedger});
                    const physicalSets=view.sessions.reduce((n,d)=>n+d.exercises.reduce((m,e)=>m+e.sets,0),0);
                    const focusedGap=plan.prescriptions.filter(p=>focus.includes(p.muscle)).reduce((n,p)=>n+
                        Math.max(0,p.target-view.muscleLedger[p.muscle].fractionalSets)+
                        Math.max(0,p.directTarget-view.muscleLedger[p.muscle].directSets),0);
                    return {sets:physicalSets,floorGap:Math.max(0,plan.floor-physicalSets),focusedGap,
                        singles:view.sessions.flatMap(d=>d.exercises).filter(e=>e.sets===1&&e.role.startsWith('hypertrophy')).length,
                        maxOverrun:Math.max(0,...view.sessions.map(d=>d.estimatedMinutes-d.maxMinutes)),
                        audit:checked.result,rows:view.sessions.map(d=>({day:d.day,intent:d.intent,
                            minutes:d.estimatedMinutes,rows:d.exercises.map(e=>[e.exerciseId,e.sets,e.role])})),
                        muscleLedger:view.muscleLedger,regions:view.regions};
                });
                return {baseAudit:program.audit.result,split:program.split.family,
                    reservationCount:built.diagnostics.allocationDecisionLog.filter(d=>d.reason.includes('construction-first predecessor dose')).length,
                    weeks,ms:Math.round(performance.now()-started)};
            };
            const ordinary=runShadow(false),shadow=runShadow(true);
            // Separate exact integer experiment uses the actual generated
            // roster but no saved-cell correction. Compare every executable
            // week with the existing fully finalized strength reference.
            const shadowProgram=generateProgram(request,{phase:'strength_accumulation',blockWeeks:strength.config.weeks,
                preservePriorExerciseVariety:true,strengthConstructionPrior:previous}).program;
            const started=performance.now();
            const constructed=constructStrengthWorkWeeks(shadowProgram,request,previous,strength.config.weeks,{
                baseRequest:strength.nextEngine.baseRequest,experience:request.athlete.experience});
            const solveMs=Math.round(performance.now()-started);
            const productiveStarted=performance.now();
            const productive=constructStrengthWorkWeeks(shadowProgram,request,previous,strength.config.weeks,{
                baseRequest:strength.nextEngine.baseRequest,experience:request.athlete.experience,
                curve:'productive_continuity'});
            const productiveMs=Math.round(performance.now()-productiveStarted);
            const capacityStarted=performance.now();
            const capacity=constructStrengthWorkWeeks(shadowProgram,request,previous,strength.config.weeks,{
                baseRequest:strength.nextEngine.baseRequest,experience:request.athlete.experience,curve:'productive_capacity'});
            const capacityMs=Math.round(performance.now()-capacityStarted);
            const capacityChecked=constructStrengthWorkWeeks(shadowProgram,request,previous,strength.config.weeks,{
                baseRequest:strength.nextEngine.baseRequest,experience:request.athlete.experience,
                curve:'productive_capacity',verifyEveryTrial:true});
            assert.deepEqual(capacity,capacityChecked,'Capacity objective trial ledgers must be exact');

            const productiveChecked=constructStrengthWorkWeeks(shadowProgram,request,previous,strength.config.weeks,{
                baseRequest:strength.nextEngine.baseRequest,experience:request.athlete.experience,
                curve:'productive_continuity',verifyEveryTrial:true});
            assert.deepEqual(productive,productiveChecked,'Productive curve trial ledgers must be exact');
            // Recovery-limited and minimalist lifters must not inherit the
            // experimental higher-volume curve merely because it was requested.
            for(const preferences of [{volumeApproach:'minimalist'},{responseCapacityScale:.8}]){
                const limited={...request,preferences:{...request.preferences,...preferences}};
                const fallback=constructStrengthWorkWeeks(shadowProgram,limited,previous,strength.config.weeks,
                    {curve:'productive_continuity'});
                assert.equal(fallback.curve,'reference_bounded');
                assert.equal(constructStrengthWorkWeeks(shadowProgram,limited,previous,strength.config.weeks,
                    {curve:'productive_capacity'}).curve,'reference_bounded');

            }

            const independentlyChecked=constructStrengthWorkWeeks(shadowProgram,request,previous,strength.config.weeks,{
                baseRequest:strength.nextEngine.baseRequest,experience:request.athlete.experience,verifyEveryTrial:true});
            assert.deepEqual(constructed,independentlyChecked,'Every trial and final ledger must match full ordered event reduction');
            assert.equal(constructStrengthWorkWeeks(shadowProgram,request,{...previous,missing:true},strength.config.weeks).status,'missing_predecessor');
            assert.equal(constructStrengthWorkWeeks(shadowProgram,request,previous,0).status,'unsupported');
            assert.throws(()=>nextProgramToShellProgram(shadowProgram,strength.config,api.EXERCISES,()=> 'invalid-'+seed,
                {plannedWorkWeeks:[]}),/Prospective strength weeks/);

            const referenceWeeks=Array.from({length:strength.config.weeks},(_,i)=>{
                const v=current.captureShellVolumeSnapshot(strength,i+1,api.EXERCISES);
                return {sets:v.sessions.reduce((n,d)=>n+d.exercises.reduce((m,e)=>m+e.sets,0),0),
                    muscleLedger:v.muscleLedger,regions:v.regions,
                    rows:v.sessions.map(d=>({day:d.day,minutes:d.estimatedMinutes,
                        rows:d.exercises.map(e=>[e.exerciseId,e.sets,e.role])}))};
            });
            // Separate quality comparison, not a hard gate on experimental
            // output: show actual direct/fractional deficits versus the
            // fully finalized reference and expose unused authored time.
            const compareQuality=result=>result.weeks.map((w,i)=>{
                const full=referenceWeeks[i];
                // Build the actual ledger from the same exact event authority
                // rather than inferring focused work from physical set totals.
                const actual=w.muscleLedger;
                const dose=actual?Object.fromEntries(focus.map(m=>[m,{
                    actual:actual[m],reference:full.muscleLedger[m],
                    directGap:Math.max(0,full.muscleLedger[m].directSets-actual[m].directSets),
                    fractionalGap:Math.max(0,full.muscleLedger[m].fractionalSets-actual[m].fractionalSets)
                }])):null;
                return {week:w.week,sets:w.sets,referenceSets:full.sets,physicalGap:full.sets-w.sets,
                    dose,sessions:w.sessions.map(d=>({day:d.day,minutes:d.estimatedMinutes,
                        minMinutes:plan.softMinutes[d.day]??0,maxMinutes:d.maxMinutes,
                        underfill:Math.max(0,(plan.softMinutes[d.day]??0)-d.estimatedMinutes),
                        spare:Math.max(0,d.maxMinutes-d.estimatedMinutes)}))};
            });
            let materialized=false;
            if(constructed.status==='pass'){
                const shell=nextProgramToShellProgram(shadowProgram,strength.config,api.EXERCISES,()=> 'constructed-'+seed,
                    {plannedWorkWeeks:constructed.weeks});
                const saved={...shell,nextEngine:{...shell.nextEngine,program:shadowProgram,request}};
                const audit=createProgramAuditor(request,'strength_accumulation');
                for(const [i,w] of constructed.weeks.entries()){
                    const v=current.captureShellVolumeSnapshot(saved,i+1,api.EXERCISES);
                    assert.ok(v&&!v.missing);
                    assert.deepEqual(v.sessions.map(d=>[d.day,d.estimatedMinutes,d.exercises.map(e=>[e.exerciseId,e.sets,e.role])]),
                        w.sessions.map(d=>[d.day,d.estimatedMinutes,d.exercises.map(e=>[e.exerciseId,e.sets,e.role])]));
                    assert.equal(audit({...shadowProgram,sessions:v.sessions,events:v.events,muscleLedger:v.muscleLedger}).result,'pass');
                }
                const invalid=structuredClone(constructed.weeks);
                invalid[0].sessions[0].exercises[0].prescription.restSeconds+=30;
                assert.throws(()=>nextProgramToShellProgram(shadowProgram,strength.config,api.EXERCISES,()=> 'invalid-'+seed,
                    {plannedWorkWeeks:invalid}),/protected roster or non-set prescription/);
                assert.throws(()=>nextProgramToShellProgram(shadowProgram,{...strength.config,progression:'manual'},api.EXERCISES,()=> 'manual-'+seed,
                    {plannedWorkWeeks:constructed.weeks}),/Prospective strength weeks/);
                materialized=true;
            }
            let productiveMaterialized=false;
            if(productive.status==='pass'){
                const shell=nextProgramToShellProgram(shadowProgram,strength.config,api.EXERCISES,()=> 'productive-'+seed,
                    {plannedWorkWeeks:productive.weeks});
                const saved={...shell,nextEngine:{...shell.nextEngine,program:shadowProgram,request}};
                const audit=createProgramAuditor(request,'strength_accumulation');
                for(const [i,w] of productive.weeks.entries()){
                    const v=current.captureShellVolumeSnapshot(saved,i+1,api.EXERCISES);
                    assert.ok(v&&!v.missing);
                    assert.deepEqual(v.sessions.map(d=>[d.day,d.estimatedMinutes,d.exercises.map(e=>[e.exerciseId,e.sets,e.role])]),
                        w.sessions.map(d=>[d.day,d.estimatedMinutes,d.exercises.map(e=>[e.exerciseId,e.sets,e.role])]));
                    assert.equal(audit({...shadowProgram,sessions:v.sessions,events:v.events,muscleLedger:v.muscleLedger}).result,'pass');
                }
                productiveMaterialized=true;
            }
            let capacityMaterialized=false;
            if(capacity.status==='pass'){
                const shell=nextProgramToShellProgram(shadowProgram,strength.config,api.EXERCISES,()=> 'capacity-'+seed,
                    {plannedWorkWeeks:capacity.weeks});
                const saved={...shell,nextEngine:{...shell.nextEngine,program:shadowProgram,request}};
                const audit=createProgramAuditor(request,'strength_accumulation');
                for(const [i,w] of capacity.weeks.entries()){
                    const v=current.captureShellVolumeSnapshot(saved,i+1,api.EXERCISES);
                    assert.ok(v&&!v.missing);
                    assert.deepEqual(v.sessions.map(d=>[d.day,d.estimatedMinutes,d.exercises.map(e=>[e.exerciseId,e.sets,e.role])]),
                        w.sessions.map(d=>[d.day,d.estimatedMinutes,d.exercises.map(e=>[e.exerciseId,e.sets,e.role])]));
                    assert.deepEqual(v.muscleLedger,w.muscleLedger);
                    assert.deepEqual(v.regions,w.regions);
                    assert.equal(audit({...shadowProgram,sessions:v.sessions,events:v.events,muscleLedger:v.muscleLedger}).result,'pass');
                }
                capacityMaterialized=true;
            }
            console.log('CAPACITY_CONSTRUCTION_SHADOW '+JSON.stringify({session,split,seed,capacityMs,
                status:capacity.status,materialized:capacityMaterialized,weeks:capacity.weeks}));
            console.log('CONSTRUCTION_QUALITY_DIFFERENTIAL '+JSON.stringify({session,split,seed,
                referenceBounded:compareQuality(constructed),productiveContinuity:compareQuality(productive),
                productiveCapacity:compareQuality(capacity)}));
            console.log('PRODUCTIVE_CURVE_SHADOW '+JSON.stringify({session,split,seed,productiveMs,
                status:productive.status,materialized:productiveMaterialized,weeks:productive.weeks}));
            assert.equal(JSON.stringify(previous),evidence);
            console.log('INTEGER_CONSTRUCTION_SHADOW '+JSON.stringify({session,split,seed,solveMs,materialized,
                status:constructed.status,weeks:constructed.weeks,referenceWeeks}));

            assert.equal(ordinary.reservationCount,0,'Default generation must not opt in');
            assert.equal(shadow.split,ordinary.split,'Locked split cannot drift');
            assert.equal(JSON.stringify(previous),evidence);
            shadowComparisons++;
            if(shadow.baseAudit==='pass'&&shadow.weeks.every(w=>w.audit==='pass'&&!w.maxOverrun&&!w.floorGap))shadowPassing++;
            console.log('CONSTRUCTION_SHADOW '+JSON.stringify({session,split,days,seed,ordinary,shadow}));
            const weakened=structuredClone(strength);
            // Deliberately make a repairable focused gap on the saved
            // strength block. Do not fabricate predecessor dose or a roster.
            const opening=old.captureShellVolumeSnapshot(weakened,1,api.EXERCISES);
            assert.ok(opening&&!opening.missing);
            for(const d of opening.sessions)for(const e of d.exercises){
                if(!['hypertrophy_compound','hypertrophy_isolation'].includes(e.role))continue;
                const def=api.EXERCISE_MAP.get(e.exerciseId);
                if(!def)continue;
                for(let w=1;w<=weakened.config.weeks;w++){
                    const cell=weakened.nextWeekPrescriptions[e.shellKey]?.[w];
                    // Deliberately create a pronounced but legal saved-cell dose gap.
                    // Keep every strength anchor and existing exercise identity.
                    if(cell&&Number.isFinite(cell.sets)&&cell.sets>1)cell.sets=1;
                }
            }
            // Exercise the distinct whole-block repair authority on the
            // exact same generated and weakened inputs. Compare all repair
            // decisions and output metadata, not just the eventual set total.
            if(split==='ulppl'&&session!=='s120')for(const source of [strength,weakened]){
                const frozen=JSON.stringify(source);
                let start=performance.now();
                const expected=old.repairShellVolume(source,api.EXERCISES,{freshGeneration:true});
                const oldMs=performance.now()-start;
                start=performance.now();
                const actual=current.repairShellVolume(source,api.EXERCISES,{freshGeneration:true});
                const newMs=performance.now()-start;
                assert.deepEqual(actual,expected,name+' whole-block volume repair');
                assert.equal(JSON.stringify(source),frozen);
                volumeComparisons++;if(actual.changed)volumeChanged++;
                console.log('VOLUME_REPAIR_DIFFERENTIAL '+JSON.stringify({session,seed,status:actual.status,changed:actual.changed,
                    oldMs:Math.round(oldMs),newMs:Math.round(newMs)}));
            }
            for(const [variant,source] of [['saved',strength],['underfilled',weakened]]){
                const frozen=JSON.stringify([prior,source,previous]);
                let start=performance.now();
                const expected=old.rebalanceFocusedStrengthEntry(prior,source,api.EXERCISES,previous);
                const oldMs=performance.now()-start;
                start=performance.now();
                const actual=current.rebalanceFocusedStrengthEntry(prior,source,api.EXERCISES,previous);
                const newMs=performance.now()-start;
                // Same version, same actual persisted inputs. Compare the
                // entire shell program, including all cells, notes and repair
                // metadata; do not hide differences by projecting a checksum.
                assert.deepEqual(actual,expected,name+'/'+variant+' full search output');
                assert.equal(JSON.stringify([prior,source,previous]),frozen,'Search cannot mutate persisted inputs');
                for(let week=1;week<=source.config.weeks;week++){
                    assert.deepEqual(current.captureShellVolumeSnapshot(actual,week,api.EXERCISES),
                        old.captureShellVolumeSnapshot(expected,week,api.EXERCISES),name+'/'+variant+'/week'+week);
                }
                const changes=actual.nextEngine.focusedStrengthDose?.changes?.length??0;
                comparisons++;if(changes)changed++;
                // The continuity search is distinct from entry rebalancing.
                // Compare it on identical persisted inputs and require real
                // accepted repairs, rather than certifying a no-op alone.
                start=performance.now();
                const oldContinuity=old.preserveStrengthWeekContinuity(prior,source,api.EXERCISES,previous);
                const oldContinuityMs=performance.now()-start;
                start=performance.now();
                const newContinuity=current.preserveStrengthWeekContinuity(prior,source,api.EXERCISES,previous);
                const newContinuityMs=performance.now()-start;
                assert.deepEqual(newContinuity,oldContinuity,name+'/'+variant+' complete continuity result');
                assert.equal(JSON.stringify([prior,source,previous]),frozen);
                const continuityChanges=newContinuity.nextEngine.strengthWeekContinuity?.changes?.length??0;
                continuityComparisons++;if(newContinuity!==source)continuityChanged++;
                console.log('CONTINUITY_DIFFERENTIAL '+JSON.stringify({session,split,days,seed,variant,
                    changes:continuityChanges,changed:newContinuity!==source,oldMs:Math.round(oldContinuityMs),newMs:Math.round(newContinuityMs)}));
                console.log('REBALANCE_DIFFERENTIAL '+JSON.stringify({session,split,days,seed,variant,changes,
                    oldMs:Math.round(oldMs),newMs:Math.round(newMs)}));
            }
        }catch(error){failures.push({name,error:String(error)});console.error('REBALANCE_DIFFERENTIAL_FAILURE '+JSON.stringify(failures.at(-1)));}
    }
    assert.deepEqual(failures,[],'Every search equivalence fixture must pass');
    assert.equal(comparisons,scenarios.length*2);
    assert.equal(shadowComparisons,scenarios.length);
    console.log('CONSTRUCTION_SHADOW_SUMMARY '+JSON.stringify({scenarios:shadowComparisons,passingBeforeRepair:shadowPassing}));
    assert.equal(volumeComparisons,4,'Whole-block repair differential must cover all selected inputs');
    assert.ok(changed>0,'Equivalence must exercise actual accepted focused-entry repair, not only no-op paths');
    assert.ok(volumeChanged>0,'Whole-block repair must exercise actual accepted changes');
    assert.equal(continuityComparisons,scenarios.length*2);
    assert.ok(continuityChanged>0,'Continuity comparison must exercise actual accepted repair');
    console.log('PASS focused rebalancing differential: '+comparisons+' complete search comparisons, '+changed+' changed sources');
}
