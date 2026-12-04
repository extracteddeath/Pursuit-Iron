import {reviewLegacyPercentageCompletion} from './legacy-percentage-completion.mjs';
import {compilePercentagePrescription,reviewProtocolLoads} from './percentage-prescription.mjs';
import {loadHundredths} from './load-inventory.mjs';
import {fingerprint} from './plan-operations.mjs';

const fail=(reason,detail=null)=>({status:'legacy_percentage_renewal_unresolved',reason,detail});
const key=s=>typeof s==='string'&&s.trim().length>0&&s.length<=160;
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);

// Detached planning preview only. A partially migrated legacy 5/3/1
// wave cannot count as a native completed protocol or earn a TM increase.
// Compile a fresh four-week native loading wave from an explicit held or
// reduced basis; do not register the basis, issue a session, or change
// accessory volume. Full-week construction is a separate acceptance gate.
export async function reviewLegacy531Renewal(capture,current,contract,candidate,workspace,request={}){
    try{
        if(!key(request.nextBlockId)||!key(request.nextPlanId)||!key(request.basisRevision)||
            !Number.isSafeInteger(request.asOf)||request.asOf<1||
            !Array.isArray(request.choices)||!request.choices.length||
            request.nextPlanId===workspace?.plans?.[0]?.id)
            return fail('EXPLICIT_FRESH_WAVE_REVIEW_REQUIRED');
        const completion=await reviewLegacyPercentageCompletion(capture,current,contract,candidate,workspace);
        if(completion.status!=='legacy_percentage_completion_review')return fail('LEGACY_COMPLETION_NOT_READY',completion);
        if(workspace.finishedWorkouts.some(w=>w.finishedAt>request.asOf))return fail('RENEWAL_PRECEDES_TRAINING');
        const oldPlan=workspace.plans[0],last=oldPlan.weeks.at(-1);
        if(oldPlan.weeks.some(w=>w.blockId===request.nextBlockId))return fail('FRESH_BLOCK_ID_REQUIRED');
        const refs=last.sessions.flatMap(s=>s.exercises.filter(e=>e.prescription.legacyPercentageReference)
            .map(e=>({exercise:e,reference:e.prescription.legacyPercentageReference.reference})));
        if(!refs.length||refs.some(({exercise,reference})=>reference.scheme!=='531'||reference.tier!=='t1'||
            !['primary_strength','secondary_strength'].includes(exercise.prescription.role)||
            reference.source.weekIndex%4!==0))
            return fail('COMPLETE_TERMINAL_531_STRENGTH_WAVE_REQUIRED');
        const choices=new Map(request.choices.map(c=>[c?.sourceSlotId,c]));
        if(choices.size!==request.choices.length||choices.size!==refs.length||
            new Set(request.choices.map(c=>c?.nextSlotId)).size!==refs.length)
            return fail('EXACT_RENEWAL_LIFT_CHOICES_REQUIRED');
        const lifts=[];
        for(const {exercise,reference:r} of refs){
            const choice=choices.get(exercise.slotId),previous=loadHundredths(r.savedBasis.load),
                proposed=loadHundredths(choice?.load);
            if(!choice||!key(choice.nextSlotId)||!proposed||!previous||choice.unit!==r.savedBasis.unit||
                proposed>previous)return fail('EXPLICIT_NON_INCREASING_LEGACY_BASIS_REQUIRED',exercise.slotId);
            const evidence=completion.proposal.occurrences.filter(o=>o.source.slotId===exercise.slotId);
            if(!evidence.length||evidence.some(o=>!equal(o.savedBasis,r.savedBasis)))
                return fail('LEGACY_RENEWAL_BASIS_HISTORY_CHANGED',exercise.slotId);
            const failed=evidence.some(o=>!o.successful);
            if(failed&&proposed>=previous)return fail('FAILED_LEGACY_EFFORT_REQUIRES_REDUCED_BASIS',exercise.slotId);
            const identity={exerciseId:exercise.exerciseId,slotId:choice.nextSlotId,gymId:r.equipment.gymId,
                equipmentInstanceId:r.equipment.machineInstanceId,attachmentId:r.equipment.attachmentId};
            const basis={approved:true,planId:request.nextPlanId,blockId:request.nextBlockId,kind:'training_max',
                identity,revision:request.basisRevision,approvedAt:request.asOf,load:choice.load,unit:choice.unit};
            const weeks=[];
            for(let week=1;week<=4;week++){
                const protocol=compilePercentagePrescription({scheme:'531',tier:'t1',blockId:request.nextBlockId,
                    week,weeks:4,phase:'strength_accumulation'});
                const loads=reviewProtocolLoads({protocol,basis,identity,planId:request.nextPlanId,inventory:r.inventory,asOf:request.asOf});
                if(loads.status!=='progression_review')return fail('RENEWAL_LOAD_PREVIEW_UNRESOLVED',{slotId:exercise.slotId,week,loads});
                weeks.push({protocol,targets:loads.targets});
            }
            lifts.push({sourceSlotId:exercise.slotId,identity,previousBasis:r.savedBasis,proposedBasis:choice.load,
                unit:choice.unit,failedEffort:failed,weeks});
        }
        const proposal={schemaVersion:1,completionFingerprint:completion.reviewFingerprint,
            nextPlanId:request.nextPlanId,nextBlockId:request.nextBlockId,basisRevision:request.basisRevision,
            asOf:request.asOf,lifts,blockers:[...completion.proposal.blockers,'FULL_WEEK_CONSTRUCTION_REQUIRED'],
            mayAdvanceBasis:false,mayAutoApply:false,mayActivate:false};
        return {status:'legacy_531_renewal_review',proposal,reviewFingerprint:await fingerprint(proposal)};
    }catch(error){return fail('LEGACY_531_RENEWAL_FAILED',String(error?.message??error));}
}
