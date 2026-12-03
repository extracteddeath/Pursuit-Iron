import {reviewLegacyMigrationScope} from './legacy-migration-scope.mjs';
import {normalizeLegacyPrescription} from './legacy-prescription-review.mjs';
import {resolveLoadInventory,loadHundredths,loadAtOrBelow} from './load-inventory.mjs';
import {percentageProtocolFor,adaptPercentageSetBudget,PCT_SCHEMES} from '../modules/next-engine/percentage-protocols.js';
import {resolveLoadingMode} from '../modules/next-engine/loading.js';
import {shellDayForWeek} from '../modules/next-engine/shell-projection.js';
import {tierOf,parseRIRNum} from '../modules/training-domain/prescriptions.js';
import {fingerprint} from './plan-operations.mjs';

const fail=(reason,detail=null)=>({status:'legacy_percentage_inventory_unresolved',reason,detail});
const key=s=>typeof s==='string'&&s.trim().length>0&&s.length<=160&&
    !['__legacy_machine__','__unknown_gym__'].includes(s);
const modes=new Set(['barbell_total','dumbbell_per_hand','machine_stack','smith_total','cable_stack']);
const int=(n,a,b)=>Number.isSafeInteger(n)&&n>=a&&n<=b;

// Review one exact future occurrence using explicitly supplied physical
// inventory, not the legacy module's mutable active-gym globals. This
// retains the original wave position, basis and budget adaptation.
// It does not approve a future automatic increase or manufacture receipts.
export async function reviewLegacyPercentageInventory(capture,current,request={}){
    try{
        const scope=await reviewLegacyMigrationScope(capture,current,request);
        if(scope.status!=='legacy_migration_scope_review')return fail('LEGACY_SCOPE_NOT_READY',scope);
        return await reviewOccurrence(capture,scope,request);
    }catch(error){return fail('LEGACY_PERCENTAGE_INVENTORY_FAILED',String(error?.message??error));}
}

// Internal only: all callers must first verify the entire capture/scope.
async function reviewOccurrence(capture,scope,request){
        const w=scope.proposal.eligible.find(x=>x.absoluteWeek===request.absoluteWeek);
        const source=capture.packet.source,cycle=capture.status==='legacy_cycle_capture_ready';
        const program=w&&(cycle?source.programs.find(p=>p.id===w.programId):source.program);
        const scheme=program?.config?.percentScheme;
        if(!w||!program||!Object.hasOwn(PCT_SCHEMES,scheme))return fail('ELIGIBLE_PERCENTAGE_OCCURRENCE_REQUIRED');
        if(scheme==='gzclp')return fail('LEGACY_STAGE_HISTORY_REVIEW_REQUIRED');
        const s=capture.packet.weeks[w.absoluteWeek-1].sessions.find(x=>x.dayId===request.dayId),
            row=s?.exercises.find(x=>x.slotId===request.slotId);
        const authored=program.days.find(x=>x.id===s?.dayId),
            day=authored&&shellDayForWeek(program,authored,w.weekIndex);
        const slot=row?.projectedPrescription?.shellSlot,tier=day&&tierOf(day,slot);
        if(!row||!int(slot,0,day?.exercises?.length-1)||!tier||day.exercises[slot]!==row.legacyExerciseId)
            return fail('ELIGIBLE_PERCENTAGE_SLOT_REQUIRED');
        const cell=row.resolvedCell,normalized=normalizeLegacyPrescription(row,program);
        if(normalized.status!=='legacy_prescription_normalized'||
            normalized.row.blockers.some(b=>['REST_REVIEW_REQUIRED','ROLE_REVIEW_REQUIRED'].includes(b)))
            return fail('LEGACY_PERCENTAGE_PRESCRIPTION_UNRESOLVED',normalized);
        const effortRange=normalized.row.rirRange;
        if(cell.ownership?.reps==='user'||cell.ownership?.rir==='user'||cell.tech||cell.effortProfile||
            row.projectedPrescription?.supersetGroup)
            return fail('LEGACY_PERCENTAGE_CONTEXT_REVIEW_REQUIRED',{slotId:row.slotId,ownership:cell.ownership,
                technique:cell.tech??null,effortProfile:cell.effortProfile??null,supersetGroup:row.projectedPrescription?.supersetGroup??null});
        const saved=program.nextEngine.request,daySettings=saved.schedule.days.find(d=>d.day===s.sourceDay);
        if(!daySettings)return fail('SAVED_DAY_SETTINGS_REQUIRED');
        const loadingMode=saved.equipment.loading?.exerciseOverrides?.[row.exerciseId]?.mode??
            program.nextEngine.displayLoadingModes?.[row.exerciseId]??
            resolveLoadingMode(row.exerciseId,daySettings.equipmentOverride??saved.equipment.available,saved.equipment.loading);
        const eq=request.equipment;
        if(!eq||!key(eq.gymId)||!key(eq.machineInstanceId)||!key(eq.attachmentId)||
            !modes.has(loadingMode)||eq.loadingMode!==loadingMode)
            return fail('EXACT_LEGACY_LOADING_CONVENTION_REQUIRED',{saved:loadingMode,requested:eq?.loadingMode??null});
        const unit=program.trainingMaxUnit??program.config.unit,
            basis=program.trainingMax?.[row.legacyExerciseId],base=loadHundredths(basis);
        if(!['lb','kg'].includes(unit)||!base)return fail('EXPLICIT_LEGACY_BASIS_REQUIRED');
        const stock=resolveLoadInventory(request.inventory);
        if(stock.status!=='inventory_ready'||stock.unit!==unit)return fail('EXACT_SAME_UNIT_INVENTORY_REQUIRED',stock.reason);
        // Preserve the actual legacy percentage calculation including any
        // explicit week multiplier. Independently bound each snapped load
        // to stock at or below the unrounded ceiling, never round upward.
        const raw=percentageProtocolFor({scheme,tm:basis,weekIndex:w.weekIndex,
            weeksTotal:program.config.weeks,dayType:day.type,tier});
        if(!raw?.sets?.length)return fail('LEGACY_PERCENTAGE_TARGETS_UNAVAILABLE');
        const rounded=raw.sets.map(t=>{
            const snapped=loadAtOrBelow(stock.loads,Math.floor(t.weight*100+1e-7));
            return {...t,rawLoad:t.weight,weight:snapped===null?null:snapped/100};
        });
        if(rounded.some(t=>!t.weight||!Number.isFinite(t.weight)))return fail('PERCENTAGE_LOAD_UNAVAILABLE',
            {slotId:row.slotId,unavailable:rounded.filter(t=>!t.weight||!Number.isFinite(t.weight)).map(t=>t.rawLoad)});
        const adapted=adaptPercentageSetBudget({...raw,sets:rounded},row.sets);
        if(!adapted||adapted.sets.length!==row.sets)return fail('LEGACY_PERCENTAGE_BUDGET_UNRESOLVED');
        const targets=adapted.sets.map((t,i)=>({position:i+1,load:t.weight,unit,
            reps:Number.parseInt(t.reps,10),rir:t.amrap?0:parseRIRNum(cell.rir),
            rirRange:t.amrap?[0,0]:[...effortRange],amrap:!!t.amrap,pct:t.pct,rawLoad:t.rawLoad}));
        // The incumbent publishes the midpoint of a saved integer RIR
        // band, including half-integer effort. Preserve that evidence;
        // the rewrite runtime still requires a separate integer effort
        // review. Do not round a source midpoint merely to pass a schema.
        const invalid=targets.filter(t=>!int(t.reps,1,100)||!Number.isFinite(t.rir)||t.rir<0||t.rir>10||
            t.rir!==(t.rirRange[0]+t.rirRange[1])/2||
            !stock.loads.includes(loadHundredths(t.load))||t.load>t.rawLoad+1e-7);
        if(invalid.length)return fail('LEGACY_PERCENTAGE_TARGET_INVALID',{slotId:row.slotId,invalid});
        const requiredReviews=['EXACT_EQUIPMENT_BASIS_APPROVAL_REQUIRED'];
        if(targets.some(t=>!Number.isInteger(t.rir)))requiredReviews.push('FRACTIONAL_LEGACY_RIR_REVIEW_REQUIRED');
        if(targets.some(t=>t.amrap))requiredReviews.push('LEGACY_AMRAP_EFFORT_REVIEW_REQUIRED');
        const proposal={schemaVersion:1,sourceFingerprint:capture.packet.sourceFingerprint,
            scopeFingerprint:scope.scopeFingerprint,source:{programId:program.id,absoluteWeek:w.absoluteWeek,
                weekIndex:w.weekIndex,dayId:s.dayId,slotId:row.slotId,exerciseId:row.exerciseId,legacyExerciseId:row.legacyExerciseId},
            scheme,tier,dayType:day.type??null,originalWeeks:program.config.weeks,phase:w.phase,
            savedBasis:{load:basis,unit,description:PCT_SCHEMES[scheme].basis},
            equipment:structuredClone(eq),inventory:structuredClone(request.inventory),
            setBudget:row.sets,originalProtocolSets:adapted.protocolSets,adapted:adapted.adapted,
            restSeconds:normalized.row.restSeconds,targets,requiredReviews,rounding:'available_at_or_below',
            legacyWeekScalingRetained:raw.sets.some(t=>Math.abs(t.weight-basis*t.pct)>1e-7),
            referenceOnly:true,mayAuthorizeLoad:false,mayAutoApply:false};
        return {status:'legacy_percentage_inventory_review',proposal,reviewFingerprint:await fingerprint(proposal),mayAutoApply:false};
}

// One source verification for the complete future suffix, plus a final
// freshness check. No caller-provided week renumbering or subset of lifts.
// This manifest is prospective evidence, not a scheduled plan or approval.
export async function reviewLegacyPercentageSuffix(capture,current,request={}){
    try{
        if(typeof request.newPlanId!=='string'||!/^[A-Za-z0-9_.:-]{1,80}$/.test(request.newPlanId)||
            !Array.isArray(request.bindings)||request.bindings.length>20000)
            return fail('EXACT_PERCENTAGE_SUFFIX_BINDINGS_REQUIRED');
        const scope=await reviewLegacyMigrationScope(capture,current,request);
        if(scope.status!=='legacy_migration_scope_review')return fail('LEGACY_SCOPE_NOT_READY',scope);
        const p=capture.packet,cycle=capture.status==='legacy_cycle_capture_ready',
            programs=cycle?p.source.programs:[p.source.program];
        const occurrenceKey=(w,d,s)=>JSON.stringify([w,d,s]);
        const bindings=new Map();
        for(const b of request.bindings){
            if(!b||!int(b.absoluteWeek,1,104)||!key(b.dayId)||!key(b.slotId)||
                !b.equipment||!b.inventory)return fail('INVALID_PERCENTAGE_SUFFIX_BINDING');
            const k=occurrenceKey(b.absoluteWeek,b.dayId,b.slotId);
            if(bindings.has(k))return fail('DUPLICATE_PERCENTAGE_SUFFIX_BINDING',k);
            bindings.set(k,b);
        }
        const mapping=[],occurrences=[],used=new Set();
        let previousBlock=null,blockOrdinal=0,weekInBlock=0,ordinaryWorkingSets=0,percentageWorkingSets=0;
        for(const [i,w] of scope.proposal.eligible.entries()){
            const sourceWeek=p.weeks[w.absoluteWeek-1],program=programs.find(x=>x.id===w.programId);
            if(!program)return fail('LEGACY_PERCENTAGE_PROGRAM_UNRESOLVED',w.programId);
            const blockKey=JSON.stringify([w.programId,w.phase]);
            if(blockKey!==previousBlock){previousBlock=blockKey;blockOrdinal++;weekInBlock=0;}
            const destination={weekId:request.newPlanId+':week:'+(i+1),blockId:request.newPlanId+':block:'+blockOrdinal,
                absoluteWeek:i+1,weekInBlock:++weekInBlock};
            mapping.push({...destination,legacyProgramId:w.programId,legacyWeekIndex:w.weekIndex,
                legacyAbsoluteWeek:w.absoluteWeek,phase:w.phase,workingSets:sourceWeek.workingSets});
            let counted=0;
            for(const s of sourceWeek.sessions){
                const authored=program.days.find(d=>d.id===s.dayId),day=authored&&shellDayForWeek(program,authored,w.weekIndex);
                if(!day||day.exercises.length!==s.exercises.length)return fail('LEGACY_PERCENTAGE_ROSTER_UNRESOLVED',s.dayId);
                for(const row of s.exercises){
                    counted+=row.sets;
                    const tier=program.config.percentScheme&&tierOf(day,row.projectedPrescription.shellSlot);
                    if(!tier){ordinaryWorkingSets+=row.sets;continue;}
                    const k=occurrenceKey(w.absoluteWeek,s.dayId,row.slotId),binding=bindings.get(k);
                    if(!binding)return fail('MISSING_PERCENTAGE_SUFFIX_BINDING',{absoluteWeek:w.absoluteWeek,dayId:s.dayId,slotId:row.slotId});
                    const reviewed=await reviewOccurrence(capture,scope,{...binding,absoluteWeek:w.absoluteWeek,dayId:s.dayId,slotId:row.slotId});
                    if(reviewed.status!=='legacy_percentage_inventory_review')
                        return fail('PERCENTAGE_SUFFIX_OCCURRENCE_UNRESOLVED',{absoluteWeek:w.absoluteWeek,dayId:s.dayId,slotId:row.slotId,reviewed});
                    if(reviewed.proposal.setBudget!==row.sets)return fail('PERCENTAGE_SUFFIX_DOSE_MISMATCH',k);
                    used.add(k);percentageWorkingSets+=row.sets;
                    occurrences.push({destination:{...destination,dayId:s.dayId,slotId:row.slotId,exerciseId:row.exerciseId},
                        reference:reviewed.proposal,referenceFingerprint:reviewed.reviewFingerprint});
                }
            }
            if(counted!==sourceWeek.workingSets)return fail('PERCENTAGE_SUFFIX_DOSE_MISMATCH',w.absoluteWeek);
        }
        if(used.size!==bindings.size)return fail('UNEXPECTED_PERCENTAGE_SUFFIX_BINDING');
        if(!occurrences.length)return fail('NO_PERCENTAGE_SUFFIX_OCCURRENCES');
        const refreshed=await reviewLegacyMigrationScope(capture,current,request);
        if(refreshed.status!=='legacy_migration_scope_review'||refreshed.scopeFingerprint!==scope.scopeFingerprint)
            return fail('PERCENTAGE_SUFFIX_SOURCE_CHANGED');
        const proposal={schemaVersion:1,sourceFingerprint:p.sourceFingerprint,scopeFingerprint:scope.scopeFingerprint,
            newPlanId:request.newPlanId,protectedThrough:scope.proposal.protectedThrough,mapping,occurrences,
            ordinaryWorkingSets,percentageWorkingSets,totalWorkingSets:ordinaryWorkingSets+percentageWorkingSets,
            activationBlocked:true,mayAuthorizeLoad:false,mayAutoApply:false};
        return {status:'legacy_percentage_suffix_review',proposal,reviewFingerprint:await fingerprint(proposal),mayAutoApply:false};
    }catch(error){return fail('LEGACY_PERCENTAGE_SUFFIX_FAILED',String(error?.message??error));}
}
