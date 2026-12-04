import {planWeekHistory} from './continuous-history.mjs';

const key=s=>typeof s==='string'&&s.length>0&&s.length<=160;
const receiptKey=s=>typeof s==='string'&&s.length>0&&s.length<=1024;
const types=['myo_reps','drop_set','lengthened_partials'];
const reasons=['review_suspend_extension','review_recovery_before_extension','hold_extension_changes_until_comparable',
    'review_incomplete_extension','review_plateau_before_extension'];
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const identity=a=>JSON.stringify([a.dayId,a.exerciseId]);
const rowAt=(w,a)=>w?.sessions?.find(d=>d.dayId===a.dayId)?.exercises?.find(e=>e.slotId===a.slotId&&e.exerciseId===a.exerciseId);
const ids=(a,min,max)=>Array.isArray(a)&&a.length>=min&&a.length<=max&&a.every(receiptKey)&&new Set(a).size===a.length;
const validIdentity=a=>a&&key(a.dayId)&&key(a.slotId)&&key(a.exerciseId)&&types.includes(a.type);
const validSuspension=(a,seed=false)=>validIdentity(a)&&a.policyVersion==='amplifier-suspension-v1'&&
    key(a.sourceWeekId)&&ids(a.receiptIds,seed?0:1,seed?0:4)&&reasons.includes(a.reason)&&
    a.context?.source==='automatic'&&['hypertrophy_accumulation','mixed_accumulation'].includes(a.context.phase)&&
    ['intermediate','advanced'].includes(a.context.experience)&&a.protocol?.type===a.type&&
    a.protocol.policyVersion==='explicit-extension-v1'&&a.protocol.appliesTo==='last_working_set'&&
    a.protocol.additionalWorkingSets===0&&a.protocol.extraDoseCredit===0&&
    Array.isArray(a.protocol.stages)&&a.protocol.stages.length===({myo_reps:3,drop_set:2,lengthened_partials:1})[a.type];

// Structural/lineage validation, not authentication of imported bytes.
// Exact receipt evidence is recomputed at the review/apply boundary.
export function validAmplifierHistory(plan){
    const history=planWeekHistory(plan),positions=new Map(history.map((w,i)=>[w.id,i]));
    const seeds=plan.amplifierSuspensionSeeds??[];
    if(!Array.isArray(seeds)||seeds.length>600)return false;
    const active=new Map(),closed=new Map();
    for(const a of seeds){
        if(!validSuspension(a,true)||a.sourceWeekId!==history[0]?.id||a.suspensionWeekId!==history[0]?.id||
            !key(a.copyOrigin?.planId)||!key(a.copyOrigin?.suspensionWeekId)||a.copyOrigin.planId===plan.id||
            active.has(identity(a)))return false;
        active.set(identity(a),{decision:a,weekId:a.suspensionWeekId});
    }
    for(const [i,w] of history.entries()){
        const recovery=w.recoveryAmplifierSuspensions??[];
        if(!Array.isArray(recovery)||recovery.length>600)return false;
        const decisions=[...(w.amplifierSuspension===undefined?[]:[w.amplifierSuspension]),...recovery];
        const keys=new Set();
        for(const a of decisions){
            if(!validSuspension(a)||keys.has(identity(a))||positions.get(a.sourceWeekId)===undefined||
                positions.get(a.sourceWeekId)>=i)return false;
            keys.add(identity(a));
            const k=identity(a),prior=active.get(k),source=history[positions.get(a.sourceWeekId)];
            if(source.status!=='completed'||source.phase!==a.context.phase||!rowAt(source,a))return false;
            if(prior){
                if(!same(prior.decision,a))return false;
            }else{
                // A reviewed swap may remove the suspended movement from
                // the anchor week; keep its decision for later re-entry.
                active.set(k,{decision:a,weekId:w.id});
                closed.delete(k);
            }
        }
        const b=w.amplifierRestoration;
        if(b!==undefined){
            if(!validIdentity(b)||b.policyVersion!=='amplifier-restoration-v1'||
                !key(b.suspensionWeekId)||!ids(b.receiptIds,2,2)||keys.has(identity(b)))return false;
            const k=identity(b),prior=active.get(k),already=closed.get(k),row=rowAt(w,b);
            if(!row?.prescription?.advancedTechnique)return false;
            if(prior){
                if(prior.weekId!==b.suspensionWeekId||prior.decision.type!==b.type||
                    !same(prior.decision.protocol,row.prescription.advancedTechnique)||
                    !same(prior.decision.context,row.prescription.techniqueContext))return false;
                active.delete(k);closed.set(k,b);
            }else if(!already||!same(already,b))return false;
        }
        for(const day of w.sessions)for(const e of day.exercises??[]){
            if(e.prescription?.advancedTechnique&&active.has(JSON.stringify([day.dayId,e.exerciseId])))return false;
        }
    }
    return true;
}
