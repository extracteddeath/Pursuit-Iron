import assert from 'node:assert/strict';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {performance} from 'node:perf_hooks';
import {config,ids} from './m265-generation-fixture.mjs';
import * as current from '../modules/next-engine/volume-repair.js';
import {createStrengthConstructionContract,createRegionalDoseTargets,strengthEntryMinimumSets} from '../modules/next-engine/strength-construction-contract.js';
import {normalizeRequest,createMusclePrescriptions,strengthContinuityDose} from '../modules/next-engine/prescription.js';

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
    assert.equal(volumeComparisons,4,'Whole-block repair differential must cover all selected inputs');
    assert.ok(changed>0,'Equivalence must exercise actual accepted focused-entry repair, not only no-op paths');
    assert.ok(volumeChanged>0,'Whole-block repair must exercise actual accepted changes');
    assert.equal(continuityComparisons,scenarios.length*2);
    assert.ok(continuityChanged>0,'Continuity comparison must exercise actual accepted repair');
    console.log('PASS focused rebalancing differential: '+comparisons+' complete search comparisons, '+changed+' changed sources');
}
