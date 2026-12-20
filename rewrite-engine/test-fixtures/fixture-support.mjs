// DEVELOPMENT ONLY. No production imports, storage access or user input.
import assert from 'node:assert/strict';
import {EXERCISES} from '../../modules/next-engine/exercise-db.js';
import {reviewGymRegistryUpdate,applyGymRegistryUpdate,reviewGymBinding} from '../gym-registry.mjs';
import {fingerprint} from '../plan-operations.mjs';

export async function fixtureSnapshot({workspace,today,scenario,stage,serial,gymId,variantPrefix,equipment,inventory}){
    const w=structuredClone(workspace);
    assert.ok(!w.activeWorkout,'fixture snapshots are captured between workouts');
    assert.equal(w.plans.length,1);
    assert.equal(w.gymRegistry,undefined);
    const exerciseIds=[...new Set([...EXERCISES.map(e=>e.id),...w.plans[0].weeks.flatMap(x=>x.sessions.flatMap(s=>s.exercises.map(e=>e.exerciseId)))])];
    // Register real development-only equipment with exactly the identity
    // and inventory used when the historical sessions were issued.
    const gym={id:gymId,label:'Synthetic acceptance gym',active:true,equipment:[...equipment],
        stocks:[{id:'fixture-grid',label:'Fixture stock',inventory:structuredClone(inventory)}],
        movements:exerciseIds.map(exerciseId=>({exerciseId,defaultId:variantPrefix+exerciseId,
            variants:[{id:variantPrefix+exerciseId,label:'Fixture stock',active:true,stockId:'fixture-grid',
                attachments:['none'],defaultAttachmentId:'none'}]}))};
    const request={operationId:'fixture-register-gym',expectedWorkspaceRevision:w.revision,expectedRegistryRevision:0,defaultGymId:gymId,gyms:[gym]};
    const review=await reviewGymRegistryUpdate(w,request);
    assert.equal(review.status,'gym_registry_review',JSON.stringify(review).slice(0,2000));
    const result=await applyGymRegistryUpdate(w,{request,review,approval:{accepted:true,fingerprint:review.approvalFingerprint}});
    assert.equal(result.status,'gym_registry_update_ready',JSON.stringify(result).slice(0,2000));
    const saved=result.workspace;
    for(const key of ['plans','finishedWorkouts','coachingReceipts','operationJournal','history'])
        assert.deepEqual(saved[key],w[key]);
    for(const r of saved.coachingReceipts??[]){
        const binding=reviewGymBinding(saved,r.identity);
        assert.equal(binding.status,'gym_binding_ready',JSON.stringify(binding));
        assert.equal(binding.binding.equipmentInstanceId,r.identity.equipmentInstanceId);
        assert.deepEqual(binding.binding.inventory,inventory);
    }
    return {schemaVersion:1,synthetic:true,scenario,stage,today,selectedPlanId:saved.plans[0].id,
        clock:{timebaseId:'fixture-mounted-'+scenario,wallMs:Math.max(Date.parse(today+'T15:00Z'),...((saved.finishedWorkouts??[]).map(x=>x.finishedAt+1))),elapsedMs:0},
        nextIdPrefix:'fixture-mounted-'+scenario+'-'+serial+'-',workspaceFingerprint:await fingerprint(saved),
        workspace:saved};
}
