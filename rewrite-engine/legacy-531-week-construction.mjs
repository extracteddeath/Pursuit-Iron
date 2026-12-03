import {reviewLegacy531Renewal} from './legacy-531-renewal.mjs';
import {catalogWeekContract,executablePredecessor} from './catalog-contract.mjs';
import {constructWeek} from './construct-week.mjs';
import {reviewWarmups,warmupSetupSeconds} from './warmup-policy.mjs';
import {fingerprint} from './plan-operations.mjs';

const fail=(reason,detail=null)=>({status:'legacy_531_week_review_unresolved',reason,detail});

// Explicit fixed-roster construction preview, not activation. Preserve
// the most recent productive accessory dose for the three loading weeks,
// and the original terminal accessory dose for the light week. Report
// every main-lift dose change rather than hiding it in an aggregate.
export async function reviewLegacy531WeekConstruction(capture,current,contract,candidate,workspace,request={}){
    try{
        if(request.accessoryPolicy!=='retain_source_productive_and_terminal')
            return fail('EXPLICIT_ACCESSORY_BASELINE_REQUIRED');
        const renewal=await reviewLegacy531Renewal(capture,current,contract,candidate,workspace,request);
        if(renewal.status!=='legacy_531_renewal_review')return fail('RENEWAL_PREVIEW_REQUIRED',renewal);
        const plan=workspace.plans[0],terminal=plan.weeks.at(-1),productive=plan.weeks.at(-2);
        if(!productive||productive.blockId!==terminal.blockId)
            return fail('PRODUCTIVE_PREDECESSOR_REQUIRED');
        const lifts=new Map(renewal.proposal.lifts.map(l=>[l.sourceSlotId,l]));
        const weeks=[];
        for(let week=1;week<=4;week++){
            const template=week===4?terminal:productive;
            const sourceContract=contract.weekContracts[plan.weeks.findIndex(w=>w.id===template.id)];
            if(!sourceContract||sourceContract.pairs?.length||template.sessions.some(s=>s.executionGroups?.length))
                return fail('PAIRED_OR_MISSING_WEEK_CONTRACT_REQUIRES_REVIEW');
            const sessions=[],visits=[],changes=[],used=new Set();
            let knownWarmups=0;
            for(const day of template.sessions){
                const exercises=[];
                for(const old of day.exercises){
                    const e=structuredClone(old),r=old.prescription.legacyPercentageReference?.reference;
                    if(r){
                        const lift=lifts.get(old.slotId),row=lift?.weeks[week-1];
                        if(!row||lift.identity.exerciseId!==e.exerciseId||r.scheme!=='531'||
                            r.source.weekIndex%4!==(week===4?0:3))
                            return fail('EXACT_PREDECESSOR_LIFT_REQUIRED',old.slotId);
                        if(e.prescription.owner==='manual'||Object.values(e.prescription.ownership??{}).includes('user')||
                            e.prescription.manualRirRange!==undefined||e.prescription.advancedTechnique||
                            e.prescription.legacyEffortProfile||e.prescription.straightCurve||e.prescription.strengthScheme)
                            return fail('PROTECTED_MAIN_LIFT_RENEWAL_REQUIRES_REVIEW',old.slotId);
                        const definition=contract.catalog.find(x=>x.id===e.exerciseId);
                        if(!definition?.flags?.barbell||e.prescription.role!=='primary_strength'||
                            e.prescription.loadingMode!=='external_load'||row.protocol.rows.some(t=>
                                t.reps<definition.practicalReps[0]||t.reps>definition.practicalReps[1]))
                            return fail('NATIVE_PERCENTAGE_PRESCRIPTION_INELIGIBLE',old.slotId);
                        used.add(old.slotId);
                        const warm=reviewWarmups({role:e.prescription.role,workingTargets:row.targets,inventory:r.inventory,
                            enabled:plan.preferences.includeWarmups,loadingMode:e.prescription.loadingMode,paired:false});
                        if(warm.status!=='warmup_ready')return fail('RENEWAL_WARMUP_UNRESOLVED',old.slotId);
                        e.setupSeconds=warmupSetupSeconds(e,warm.targets);
                        knownWarmups+=warm.targets.length;
                        e.slotId=lift.identity.slotId;e.sets=row.targets.length;
                        delete e.prescription.legacyPercentageReference;
                        // Match the native prescription-policy representation;
                        // scalar summary fields must describe the actual wave.
                        e.prescription={...e.prescription,progressionMethod:'percentage',percentageProtocol:row.protocol,
                            progressionSelection:{status:'method_selected',method:'percentage',source:'manual',reason:'AUTHORED_PERCENTAGE_PROTOCOL'},
                            reps:[Math.min(...row.protocol.rows.map(t=>t.reps)),Math.max(...row.protocol.rows.map(t=>t.reps))],
                            rir:Math.min(...row.protocol.rows.map(t=>t.rir)),repSource:'authored_percentage_protocol'};
                        delete e.prescription.repFlex;
                        changes.push({sourceSlotId:old.slotId,nextSlotId:e.slotId,from:old.sets,to:e.sets});
                    }else if(e.prescription.advancedTechnique||e.prescription.legacyEffortProfile)
                        return fail('ADVANCED_ACCESSORY_RENEWAL_REVIEW_REQUIRED',old.slotId);
                    exercises.push(e);
                    visits.push({id:e.slotId,exerciseId:e.exerciseId,dayId:day.dayId,role:e.prescription.role,
                        requiredSets:e.sets,minimumVisitSets:e.sets,maximumSets:e.sets,activeSeconds:e.activeSeconds,
                        setupSeconds:e.setupSeconds,restSeconds:e.prescription.restSeconds});
                }
                sessions.push({...day,exercises});
            }
            if(used.size!==lifts.size)return fail('INCOMPLETE_RENEWAL_LIFT_COVERAGE');
            const targetIds=Object.keys(capture.packet.weeks[0].muscleLedger).sort()
                .flatMap(m=>['direct.'+m,'fractional.'+m]);
            const before=executablePredecessor(template,contract.catalog,targetIds),
                after=executablePredecessor({sessions},contract.catalog,targetIds);
            if(before.status!=='predecessor_ready'||after.status!=='predecessor_ready')
                return fail('RENEWAL_LEDGER_UNRESOLVED');
            const targets=after.predecessor.ledger.map(t=>({id:t.id,min:t.actual,preferred:t.actual,max:t.actual,weight:1}));
            const adapted=catalogWeekContract({catalog:contract.catalog,equipment:contract.equipment,
                excludedExerciseIds:contract.excludedExerciseIds,allowBodyweight:contract.allowBodyweight,
                days:sourceContract.days,visits,targets,allowSupersets:false,
                recoveryBudgets:sourceContract.recoveryBudgets,muscleWindowBudgets:sourceContract.muscleWindowBudgets});
            if(adapted.status!=='ready_for_construction')return fail('RENEWAL_CONTRACT_UNRESOLVED',{week,adapted});
            const built=constructWeek(adapted.contract);
            if(built.status!=='constructed_for_review'||built.proposal.audit.status!=='pass'||
                built.proposal.audit.workingSets!==after.predecessor.workingSets||
                visits.some(v=>!built.proposal.rows.some(r=>r.optionId===v.id&&r.sets===v.requiredSets)))
                return fail('RENEWAL_WEEK_AUDIT_UNRESOLVED',{week,built});
            weeks.push({week,sourceWeekId:template.id,deload:week===4,sessions,audit:built.proposal.audit,
                previousWorkingSets:before.predecessor.workingSets,workingSets:after.predecessor.workingSets,
                accessoryWorkingSets:after.predecessor.workingSets-changes.reduce((n,c)=>n+c.to,0),
                mainLiftChanges:changes,knownWarmups,ledgerChanges:after.predecessor.ledger.map((t,i)=>({
                    id:t.id,previous:before.predecessor.ledger[i].actual,next:t.actual}))});
        }
        const proposal={schemaVersion:1,renewalFingerprint:renewal.reviewFingerprint,accessoryPolicy:request.accessoryPolicy,
            weeks,blockers:['FULL_RUNTIME_ISSUANCE_REVIEW_REQUIRED','ACCESSORY_EFFORT_AND_DELOAD_REVIEW_REQUIRED','SHADOW_NOT_PRODUCTION_EVIDENCE'],
            mayActivate:false,mayAutoApply:false};
        return {status:'legacy_531_week_construction_review',proposal,reviewFingerprint:await fingerprint(proposal)};
    }catch(error){return fail('RENEWAL_WEEK_CONSTRUCTION_FAILED',String(error?.message??error));}
}
