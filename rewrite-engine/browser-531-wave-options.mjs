import {planWeekHistory,validatePlanHistory,ACTIVE_WEEK_LIMIT} from './continuous-history.mjs';
import {validateCalendar} from './training-calendar.mjs';
import {validPercentagePrescription} from './percentage-prescription.mjs';
import {validTrainingMaxRegistry} from './training-max.mjs';
import {validAccessoryRecoveryWeek} from './accessory-recovery.mjs';
import {reviewGymBinding} from './gym-registry.mjs';
const fail=reason=>({status:'native_wave_options_unresolved',reason});
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
// Only derive saved constraints and display options. The canonical append
// operation alone approves the new wave, completed evidence, bases and audit.
export function native531WaveOptions(workspace,plan,catalog){
    try{
        if(!plan||workspace.activeWorkout||workspace.legacyPercentageShadow||plan.continuous||plan.peakEvent||plan.legacyPercentageMigration||
            !validatePlanHistory(plan)||!validateCalendar(plan)||!validTrainingMaxRegistry(plan)||!Array.isArray(catalog))
            return fail('REVIEWED_NATIVE_WAVE_APPEND_REQUIRED');
        const history=planWeekHistory(plan),prior=history.slice(-4);
        if(history.some(w=>w.status!=='completed')||prior.length!==4||plan.weeks.length+4>ACTIVE_WEEK_LIMIT||
            prior.some((w,i)=>w.blockId!==prior[0].blockId||w.weekInBlock!==i+1||w.phase!=='strength_accumulation'||
                w.audit?.status!=='pass'||!validAccessoryRecoveryWeek(w)||w.sessions.some(s=>s.executionGroups?.length)))
            return fail('COMPLETE_UNPAIRED_531_PREDECESSOR_REQUIRED');
        const rows=w=>w.sessions.flatMap(s=>s.exercises),main=rows(prior[0]).filter(e=>e.prescription?.percentageProtocol);
        if(!main.length||prior.some(w=>{
            const a=rows(w).filter(e=>e.prescription?.percentageProtocol);
            return a.length!==main.length||a.some(e=>{const p=e.prescription.percentageProtocol;return !main.some(m=>m.slotId===e.slotId&&m.exerciseId===e.exerciseId)||
                !validPercentagePrescription(p)||p.scheme!=='531'||p.tier!=='t1'||p.blockId!==w.blockId||p.week!==w.weekInBlock||e.sets!==p.rows.length;})||
                rows(w).some(e=>!e.prescription?.percentageProtocol&&(e.prescription?.advancedTechnique||e.prescription?.legacyEffortProfile||
                    e.prescription?.legacyPercentageReference||e.prescription?.role?.endsWith('_strength')));
        }))return fail('EXACT_NATIVE_531_ROSTER_REQUIRED');
        const limits=prior.map(w=>w.constructionLimits),policy=limits[0]?.swapPolicy;
        if(!policy||!Array.isArray(policy.equipment)||!Array.isArray(policy.excludedExerciseIds)||typeof policy.allowBodyweight!=='boolean'||
            limits.some(l=>l?.schemaVersion!==1||!Array.isArray(l.days)||!same(l.swapPolicy,policy)))
            return fail('EXACT_SAVED_WAVE_CONSTRAINTS_REQUIRED');
        const weekDays=prior.map((w,i)=>w.sessions.map(s=>{
            const day=limits[i].days.find(d=>d.dayId===s.dayId),equipment=policy.dayEquipment?.find(d=>d.dayId===s.dayId);
            if(!day||!equipment||!Array.isArray(equipment.equipment))throw Error('EXACT_SAVED_WAVE_DAY_REQUIRED');
            return {id:s.dayId,...(s.intent!==undefined?{intent:s.intent}:{}),maximumSeconds:day.maximumSeconds,
                overheadSeconds:day.overheadSeconds,minVisits:day.minVisits,maxVisits:day.maxVisits,maxBarbellVisits:day.maxBarbellVisits,
                equipmentOverride:structuredClone(equipment.equipment)};
        }));
        const lifts=[];
        for(const m of main){
            const b=(plan.trainingMaxBases??[]).find(b=>b.blockId===prior[0].blockId&&b.identity.slotId===m.slotId&&b.identity.exerciseId===m.exerciseId);
            if(!b||b.sharedGroup||(plan.percentageRecalibrations??[]).some(r=>r.blockId===b.blockId&&r.slotId===m.slotId))
                return fail('EXACT_UNRECALIBRATED_WAVE_BASIS_REQUIRED');
            const binding=reviewGymBinding(workspace,b.identity);
            if(binding.status!=='gym_binding_ready'||binding.binding.inventory.unit!==b.unit)
                return fail('EXACT_REGISTERED_WAVE_EQUIPMENT_REQUIRED');
            // Require the same stock that was actually used for every exposure.
            for(const w of prior){
                const session=w.sessions.find(s=>s.exercises.some(e=>e.slotId===m.slotId)),entry=plan.calendar.entries.find(e=>e.weekId===w.id&&e.dayId===session?.dayId);
                const issued=(workspace.finishedWorkouts??[]).find(x=>x.workoutId===entry?.workoutId)?.issuance?.exercises?.find(e=>e.identity.slotId===m.slotId);
                if(!issued||!same(issued.identity,b.identity)||!same(issued.percentageInventory,binding.binding.inventory))
                    return fail('EXACT_REGISTERED_WAVE_EQUIPMENT_REQUIRED');
            }
            lifts.push({slotId:m.slotId,exerciseId:m.exerciseId,load:b.load,unit:b.unit,gymLabel:binding.gymLabel,equipmentLabel:binding.equipmentLabel});
        }
        return {status:'native_wave_options_ready',previousBlockId:prior[0].blockId,sourceWeeks:prior.map(w=>w.absoluteWeek),lifts,
            constraints:{catalog:structuredClone(catalog),equipment:structuredClone(policy.equipment),excludedExerciseIds:structuredClone(policy.excludedExerciseIds),
                allowBodyweight:policy.allowBodyweight,weekDays,recoveryBudgets:structuredClone(policy.recoveryBudgets??[]),muscleWindowBudgets:structuredClone(policy.muscleWindowBudgets??[])}};
    }catch{return fail('EXACT_SAVED_WAVE_CONSTRAINTS_REQUIRED');}
}
