import {terminalPrimerBaseline} from './coach-phase.mjs';
import {planWeekHistory} from './continuous-history.mjs';
import {assessContinuousCoaching,reviewRecoveryExit,reviewPostRecoveryEvidenceWeek} from './coach-assessment.mjs';
import {visitPrescription,validReviewedRest,reviewedAccessoryRest} from './prescription-policy.mjs';
import {executablePredecessor} from './catalog-contract.mjs';
import {compileTechnique} from './technique-policy.mjs';
import {normalizePairs} from './pair-policy.mjs';
import {isPersonalSelection} from './custom-exercise-catalog.mjs';

const fail=(reason,detail=null)=>({status:'adaptation_unresolved',reason,detail});
const int=(n,a,b)=>Number.isSafeInteger(n)&&n>=a&&n<=b;
const key=s=>typeof s==='string'&&/^[A-Za-z0-9_.:-]{1,80}$/.test(s);
const order=(a,b)=>a<b?-1:a>b?1:0;
const eqPair=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const protectedRow=(e,week)=>week.protectedSlotIds?.includes(e.slotId)||e.userOwned===true||
    e.protected===true||e.prescription?.owner==='manual'||
    e.prescription?.progressionSelection?.source==='manual'||
    Object.values(e.prescription?.ownership??{}).includes('user');
const supported=new Set(['review_recovery_week','review_volume_reduction','review_productive_restoration','review_maintain_structure','review_evidence_maintenance']);

// Generate a constrained candidate from the actual executable exit roster.
// The supplied template provides reviewed equipment, day limits and athlete
// bounds, not the desired set counts. The coach determines those counts.
// No mutation, no synthetic history, no arbitrary replacement exercises.
export function compileCoachAdaptation({plan,receipts,asOf,action,template,volumeExperiment,amplifierSuspension,amplifierRestoration,recoveryAmplifierSuspensions=[],finishedWorkouts,futureSequentialEligibility,previewTemporaryAccessoryOmission=false}={}){
    if(!supported.has(action)||!template||!Array.isArray(template.catalog)||
        !Array.isArray(template.athleteDoseBounds)||!Array.isArray(template.phases)||
        template.phases.length!==1)return fail('INVALID_ADAPTATION_TEMPLATE');
    const restoring=action==='review_productive_restoration',evidenceOnly=action==='review_evidence_maintenance',
        maintaining=action==='review_maintain_structure'||evidenceOnly;
    if(evidenceOnly&&(volumeExperiment!==undefined||amplifierSuspension!==undefined||amplifierRestoration!==undefined||
        recoveryAmplifierSuspensions.length||template.phases[0].weeks!==1))
        return fail('EVIDENCE_MAINTENANCE_MUST_BE_UNCHANGED');
    const context={plan,receipts,asOf,finishedWorkouts};
    const assessment=evidenceOnly?reviewPostRecoveryEvidenceWeek(context):restoring?reviewRecoveryExit(context):assessContinuousCoaching(context);
    if(assessment.status!=='coach_assessment_ready'||!assessment.recommendations.some(r=>
        r.kind===(evidenceOnly?action:maintaining?'continue_current_structure':action)&&r.authority===(evidenceOnly?'athlete':'coach')))return fail('COACH_ACTION_NOT_SUPPORTED_BY_EVIDENCE',assessment);
    const history=planWeekHistory(plan),boundary=history.at(-1),primer=action==='review_maintain_structure'&&!volumeExperiment&&!amplifierSuspension&&!amplifierRestoration?
        terminalPrimerBaseline(plan,assessment):null,exit=restoring?history.at(-2):primer??boundary,recovery=action==='review_recovery_week';
    if(!exit||exit.status!=='completed'||exit.phase==='recovery'||assessment.evidence.at(-1)?.weekId!==boundary.id)
        return fail('PRODUCTIVE_EXIT_REQUIRED');
    if(amplifierSuspension!==undefined&&(!maintaining||volumeExperiment!==undefined||
        amplifierSuspension.status!=='amplifier_suspension_review'||amplifierSuspension.planId!==plan.id||
        amplifierSuspension.planRevision!==plan.revision||amplifierSuspension.weekId!==exit.id))
        return fail('INVALID_AMPLIFIER_SUSPENSION_CONTEXT');
    if(amplifierRestoration!==undefined&&(!maintaining||volumeExperiment!==undefined||amplifierSuspension!==undefined||
        amplifierRestoration.status!=='amplifier_restoration_review'||amplifierRestoration.planId!==plan.id||
        amplifierRestoration.planRevision!==plan.revision||amplifierRestoration.weekId!==exit.id))
        return fail('INVALID_AMPLIFIER_RESTORATION_CONTEXT');
    if(!Array.isArray(recoveryAmplifierSuspensions)||(!restoring&&recoveryAmplifierSuspensions.length)||
        new Set(recoveryAmplifierSuspensions.map(a=>a.slotId)).size!==recoveryAmplifierSuspensions.length)
        return fail('INVALID_RECOVERY_AMPLIFIER_SUSPENSIONS');
    const experiment=volumeExperiment!==undefined,reverse=experiment&&volumeExperiment.disposition==='reverse';
    const experimentDelta=reverse?-1:1;
    if((!maintaining||experiment)&&!plan.continuous.permissions.volume)return fail('COACH_VOLUME_PERMISSION_REQUIRED');
    if(experiment&&(!maintaining||volumeExperiment.status!=='volume_experiment_review'||
        volumeExperiment.planId!==plan.id||volumeExperiment.planRevision!==plan.revision||
        volumeExperiment.baselineWeekId!==exit.id||!volumeExperiment.selectedSlotId||
        !volumeExperiment.candidates.some(c=>c.slotId===volumeExperiment.selectedSlotId)))
        return fail('INVALID_VOLUME_EXPERIMENT_CONTEXT');
    // An explicit coaching template must not silently weaken the saved
    // reviewed dose policy. The productive source's audited phase-local
    // floor (including continuity) is the authority for same-phase renewal.
    // Recovery receives the existing half-floor exception only once.
    // Restoration uses the productive predecessor, never the recovery floor.
    const saved=plan.preferences?.reviewedDoseBounds??[];
    if(!Array.isArray(saved)||new Set(saved.map(t=>t?.id)).size!==saved.length||
        saved.some(t=>!t||!key(t.id)||!int(t.max,0,600000)||!int(t.min,0,t.max)||
            !int(t.preferred,t.min,t.max)))return fail('INVALID_SAVED_REVIEWED_DOSE');
    let bounds=template.athleteDoseBounds;
    if(saved.length){
        if(exit.audit?.status!=='pass'||!Array.isArray(exit.audit.ledgers)||
            new Set(bounds.map(t=>t?.id)).size!==bounds.length||
            new Set(exit.audit.ledgers.map(t=>t?.id)).size!==exit.audit.ledgers.length)
            return fail('REVIEWED_DOSE_SOURCE_AUDIT_REQUIRED');
        const recomputed=executablePredecessor(exit,template.catalog,saved.map(t=>t.id));
        if(recomputed.status!=='predecessor_ready')return fail('REVIEWED_DOSE_SOURCE_UNRESOLVED',recomputed);
        const actual=new Map(recomputed.predecessor.ledger.map(t=>[t.id,t.actual]));
        const next=new Map(bounds.map(t=>[t.id,{...t}]));
        for(const t of saved){
            const row=next.get(t.id),source=exit.audit.ledgers.find(r=>r.id===t.id);
            if(!row)return fail('SAVED_REVIEWED_DOSE_TARGET_REQUIRED',t.id);
            if(!source||!int(source.min,0,t.max)||!int(source.max,source.min,t.max)||
                source.actual!==actual.get(t.id)||!int(source.actual,source.min,source.max))
                return fail('REVIEWED_DOSE_SOURCE_AUDIT_MISMATCH',t.id);
            if(!int(row.min,0,600000)||!int(row.max,row.min,600000)||
                !int(row.preferred,row.min,row.max))return fail('INVALID_ADAPTATION_DOSE_BOUNDS',t.id);
            row.min=Math.max(row.min,source.min);
            row.max=Math.min(row.max,t.max,source.max);
            if(row.min>row.max)return fail('SAVED_REVIEWED_DOSE_CONFLICT',t.id);
            row.preferred=Math.min(row.max,Math.max(row.min,row.preferred));
        }
        bounds=[...next.values()];
    }
    const phase=template.phases[0],targetPhase=recovery?'recovery':exit.phase;
    if(experiment){
        if(phase.weeks!==1||exit.audit?.status!=='pass'||!Array.isArray(exit.audit.ledgers)||
            !Array.isArray(exit.audit.days))return fail('AUDITED_SINGLE_WEEK_EXPERIMENT_REQUIRED');
        // An audit's observed duration is not its approved maximum.
        // Require the saved construction caps; do not invent them for
        // legacy plans or accept a caller-supplied larger limit.
        const limits=exit.constructionLimits;
        if(limits?.schemaVersion!==1||!Array.isArray(limits.days)||
            !Array.isArray(phase.days)||limits.days.length!==phase.days.length||
            new Set(limits.days.map(d=>d.dayId)).size!==limits.days.length||
            limits.days.some(d=>!int(d.maximumSeconds,1,14400)||
                !int(d.overheadSeconds,0,d.maximumSeconds)||!int(d.minVisits,0,30)||
                !int(d.maxVisits,1,30)||!int(d.maxBarbellVisits,0,30)))
            return fail('EXPERIMENT_ORIGINAL_CONSTRAINTS_REQUIRED');
        if(phase.days.some(d=>{
            const old=limits.days.find(x=>x.dayId===d.id);
            return !old||d.maximumSeconds>old.maximumSeconds||
                d.overheadSeconds!==old.overheadSeconds||
                d.maxVisits>old.maxVisits||(d.minVisits??0)<old.minVisits||
                d.maxBarbellVisits>old.maxBarbellVisits;
        }))return fail('EXPERIMENT_CONSTRAINT_RELAXATION');
        // The original audited dose bounds cannot be relaxed, including
        // recovery/window ledgers, which are checked after construction.
        const sourceBounds=new Map(exit.audit.ledgers.map(t=>[t.id,t]));
        bounds=bounds.map(t=>{const old=sourceBounds.get(t.id);return old?
            {...t,min:Math.max(t.min,old.min),max:Math.min(t.max,old.max),
                preferred:Math.max(Math.max(t.min,old.min),Math.min(t.preferred,t.max,old.max))}:t;});
        if(bounds.some(t=>t.min>t.max)||!bounds.some(t=>t.id===volumeExperiment.target))
            return fail('EXPERIMENT_REVIEWED_DOSE_CONFLICT');
    }
    if(!key(phase.id)||history.some(w=>w.blockId===phase.id)||
        !int(phase.weeks,1,recovery?1:6)||!Array.isArray(phase.days)||
        !Array.isArray(phase.visits))return fail('INVALID_ADAPTATION_PHASE');
    if(JSON.stringify(phase.days.map(d=>[d.id,d.intent??null]))!==
        JSON.stringify(exit.sessions.map(d=>[d.dayId,d.intent??null])))
        return fail('ADAPTATION_SPLIT_MISMATCH');
    // Derive grouping from the completed executable source, not a new
    // caller-authored pairing. A sequential group's ordinary visit dose
    // can change under the same reviewed rules as unpaired rows. An
    // alternating group's recovery dose is changed jointly and its clock
    // recompiled by the ordinary independent constructor.
    const sourceGroups=exit.sessions.flatMap(s=>(s.executionGroups??[]).map(g=>({s,g})));
    const pairs=sourceGroups.map(({g})=>({id:g.id,kind:g.kind,optionIds:[...g.optionIds],
        ...(g.kind==='superset'?{transitionSeconds:g.schedule?.transitionSeconds}:{})}));
    const pairOptions=exit.sessions.flatMap(s=>s.exercises.map(e=>({id:e.slotId,dayId:s.dayId,
        requiredSets:e.sets,maximumSets:e.sets,activeSeconds:e.activeSeconds,restSeconds:e.prescription.restSeconds})));
    const checked=normalizePairs(pairs,pairOptions);
    if(checked.status!=='pairs_ready'||sourceGroups.some(({s,g},i)=>{
        const compiled=checked.pairs[i],a=s.exercises.findIndex(e=>e.slotId===g.optionIds[0]);
        return !compiled||compiled.dayId!==s.dayId||a<0||s.exercises[a+1]?.slotId!==g.optionIds[1]||
            !eqPair(compiled.schedule,g.schedule??null);
    })||(phase.pairs!==undefined&&!eqPair(phase.pairs,pairs)))
        return fail('PAIRED_ADAPTATION_SOURCE_MISMATCH');
    const alternating=new Set(pairs.filter(p=>p.kind==='superset').flatMap(p=>p.optionIds));
    if(futureSequentialEligibility!==undefined&&(typeof futureSequentialEligibility!=='boolean'||action!=='review_maintain_structure'||
        !pairs.length||pairs.some(p=>p.kind!=='ordered_sequence')||experiment||amplifierSuspension||amplifierRestoration||
        plan.futureBlockIntent?.proposed?.allowSupersets!==futureSequentialEligibility||template.allowSupersets!==futureSequentialEligibility))
        return fail('EXACT_FUTURE_SEQUENTIAL_ELIGIBILITY_REQUIRED');
    const allowSupersets=futureSequentialEligibility??(exit.constructionLimits?.swapPolicy?.allowSupersets===true);
    if(alternating.size&&!allowSupersets)
        return fail('PAIRED_ALTERNATING_PERMISSION_REQUIRED');
    if(experiment&&alternating.has(volumeExperiment.selectedSlotId))
        return fail('PAIRED_ALTERNATING_VOLUME_REQUIRES_JOINT_REVIEW');
    const catalog=new Map(template.catalog.map(e=>[e.id,e]));
    const source=exit.sessions.flatMap(s=>s.exercises.map(e=>({dayId:s.dayId,e})));
    const visits=new Map(phase.visits.map(v=>[v.id,v]));
    const observations=new Map();
    for(const ev of assessment.evidence)for(const s of ev.signals)
        observations.set(s.slotId,(observations.get(s.slotId)??0)+s.hardMisses);
    const rows=[],techniqueChanges=[];
    for(const {dayId,e} of source){
        const v=visits.get(e.slotId),p=e.prescription,ex=catalog.get(e.exerciseId);
        if(!v||!ex||v.exerciseId!==e.exerciseId||v.dayId!==dayId||v.role!==p.role||
            !int(e.sets,1,20)||!int(v.maximumSets,e.sets,20)||
            !int(v.minimumVisitSets,1,e.sets)||v.setupSeconds!==e.setupSeconds||
            v.activeSeconds!==e.activeSeconds||(!p.restAdjustment&&v.restSeconds!==p.restSeconds))
            return fail('ADAPTATION_ROSTER_TEMPLATE_MISMATCH',e.slotId);
        // A one-week return to the productive split uses fresh standard
        // prescriptions. Never copy a prior block's intensity curve or single.
        if(['wave','e1rm','percentage'].includes(p.progressionMethod)||p.percentageProtocol||
            (p.strengthScheme&&!(primer&&p.role==='primary_strength'&&p.strengthScheme.kind==='top_backoff'))||
            (p.straightCurve&&!(primer&&['primary_strength','secondary_strength'].includes(p.role))))
            return fail('ADVANCED_PRESCRIPTION_ADAPTATION_REQUIRES_REVIEW',e.slotId);
        // The executed productive baseline, not the caller's template,
        // owns amplifier type and provenance. Legacy ambiguous context
        // requires explicit review rather than fabricated provenance.
        let technique=null;
        if(p.advancedTechnique){
            const ctx=p.techniqueContext;
            const compiled=ctx&&ctx.phase===exit.phase&&['manual','authored','automatic'].includes(ctx.source)?
                compileTechnique(ex,p.role,ctx.phase,ctx.experience,p.advancedTechnique.type):null;
            if(compiled?.status!=='technique_compiled'||JSON.stringify(compiled.proposal)!==JSON.stringify(p.advancedTechnique))
                return fail('AMPLIFIER_ADAPTATION_CONTEXT_REQUIRED',e.slotId);
            if(v.techniqueType!==undefined&&v.techniqueType!==p.advancedTechnique.type)
                return fail('AMPLIFIER_ADAPTATION_TEMPLATE_CONFLICT',e.slotId);
            const reviewedSuspension=amplifierSuspension?.slotId===e.slotId&&amplifierSuspension.dayId===dayId;
            if(reviewedSuspension&&(ctx.source!=='automatic'||protectedRow(e,exit)||
                amplifierSuspension.exerciseId!==e.exerciseId||amplifierSuspension.type!==p.advancedTechnique.type))
                return fail('AMPLIFIER_SUSPENSION_OWNERSHIP_CONFLICT',e.slotId);
            const recoveryHold=recoveryAmplifierSuspensions.find(a=>a.slotId===e.slotId&&a.dayId===dayId);
            if(recoveryHold&&(ctx.source!=='automatic'||protectedRow(e,exit)||recoveryHold.sourceWeekId!==exit.id||
                recoveryHold.exerciseId!==e.exerciseId||JSON.stringify(recoveryHold.protocol)!==JSON.stringify(p.advancedTechnique)))
                return fail('RECOVERY_AMPLIFIER_SUSPENSION_CONFLICT',e.slotId);
            const suspend=!!recoveryHold||reviewedSuspension||recovery||(!restoring&&!maintaining&&ctx.source==='automatic');
            if(!suspend)technique={techniqueType:p.advancedTechnique.type,techniquePhase:ctx.phase,
                techniqueExperience:ctx.experience,techniqueSource:ctx.source,
                ...(p.builderExtension===true&&ctx.source==='automatic'?{builderExtension:true}:{})};
            techniqueChanges.push({slotId:e.slotId,type:p.advancedTechnique.type,source:ctx.source,
                action:suspend?'suspend':restoring?'restore':'retain',
                reason:recoveryHold?'RECOVERY_ADVERSE_AMPLIFIER_SUSPENSION':reviewedSuspension?'REVIEWED_AMPLIFIER_SUSPENSION':recovery?'RECOVERY_WEEK':suspend?'REVIEWED_VOLUME_REDUCTION':restoring?
                    'PRODUCTIVE_BASELINE_RESTORATION':'PRODUCTIVE_CONTINUITY'});
        }else if(amplifierRestoration?.slotId===e.slotId&&amplifierRestoration.dayId===dayId){
            const a=amplifierRestoration,ctx=a.context;
            const compiled=compileTechnique(ex,p.role,targetPhase,ctx.experience,a.type);
            if(protectedRow(e,exit)||e.exerciseId!==a.exerciseId||ctx.source!=='automatic'||
                compiled.status!=='technique_compiled'||JSON.stringify(compiled.proposal)!==JSON.stringify(a.protocol)||
                (v.techniqueType!==undefined&&v.techniqueType!==a.type))
                return fail('AMPLIFIER_RESTORATION_CONTEXT_CONFLICT',e.slotId);
            // A suspension may outlive the slot id. Recover the runtime
            // guard from the reviewed source. Copies without that source
            // still require fresh evidence before issuing optional work.
            const suspended=history.find(w=>w.id===a.suspensionWeekId);
            const decision=[suspended?.amplifierSuspension,...(suspended?.recoveryAmplifierSuspensions??[])]
                .find(d=>d?.dayId===dayId&&d.exerciseId===e.exerciseId&&d.slotId===a.originalSlotId&&d.type===a.type);
            const original=decision&&history.find(w=>w.id===decision.sourceWeekId)?.sessions
                .find(d=>d.dayId===dayId)?.exercises.find(x=>x.slotId===decision.slotId&&x.exerciseId===e.exerciseId);
            technique={techniqueType:a.type,techniquePhase:targetPhase,techniqueExperience:ctx.experience,techniqueSource:'automatic',
                ...(!original||original.prescription.builderExtension===true?{builderExtension:true}:{})};
            techniqueChanges.push({slotId:e.slotId,type:a.type,source:'automatic',action:'restore',reason:'REVIEWED_AMPLIFIER_RESTORATION'});
        }else if(v.techniqueType!==undefined)return fail('AMPLIFIER_ADAPTATION_TEMPLATE_CONFLICT',e.slotId);
        let proposed=visitPrescription(ex,p.role,targetPhase,1,phase.weeks,p.effortContext);
        if(p.restAdjustment){
            if(!validReviewedRest(p)||!proposed||
                ![proposed.restSeconds,p.restSeconds].includes(v.restSeconds)||
                (v.reviewedRestSeconds!==undefined&&v.reviewedRestSeconds!==p.restSeconds))
                return fail('REVIEWED_REST_CONTINUITY_CONFLICT',e.slotId);
            proposed=reviewedAccessoryRest(proposed,p.restSeconds);
        }else if(v.reviewedRestSeconds!==undefined&&v.reviewedRestSeconds!==p.restSeconds)
            return fail('REVIEWED_REST_CONTINUITY_CONFLICT',e.slotId);
        if(!proposed||proposed.restSeconds!==p.restSeconds)
            return fail('ADAPTATION_PRESCRIPTION_UNAVAILABLE',e.slotId);
        const locked=protectedRow(e,exit);
        if(locked&&recovery&&!isPersonalSelection(e,exit))return fail('PROTECTED_RECOVERY_PRESCRIPTION',e.slotId);
        const floor=Math.min(e.sets,Math.max(2,v.minimumVisitSets));
        rows.push({v,e,locked,floor,technique,sets:e.sets,signal:observations.get(e.slotId)??0,
            strength:p.role==='primary_strength'||p.role==='secondary_strength'});
    }
    if(amplifierSuspension&&!techniqueChanges.some(t=>t.slotId===amplifierSuspension.slotId&&
        t.reason==='REVIEWED_AMPLIFIER_SUSPENSION'))return fail('AMPLIFIER_SUSPENSION_SLOT_REQUIRED');
    if(amplifierRestoration&&!techniqueChanges.some(t=>t.slotId===amplifierRestoration.slotId&&
        t.reason==='REVIEWED_AMPLIFIER_RESTORATION'))return fail('AMPLIFIER_RESTORATION_SLOT_REQUIRED');
    if(recoveryAmplifierSuspensions.some(a=>!techniqueChanges.some(t=>t.slotId===a.slotId&&t.reason==='RECOVERY_ADVERSE_AMPLIFIER_SUSPENSION')))
        return fail('RECOVERY_AMPLIFIER_SUSPENSION_SLOT_REQUIRED');
    const original=rows.reduce((n,r)=>n+r.sets,0),temporaryAccessoryOmissions=[];
    if(!original)return fail('EMPTY_ADAPTATION_ROSTER');
    if(experiment){
        const selected=rows.find(r=>r.e.slotId===volumeExperiment.selectedSlotId);
        const candidate=volumeExperiment.candidates.find(c=>c.slotId===volumeExperiment.selectedSlotId);
        if(!selected||selected.locked||selected.strength||selected.technique||
            (reverse?selected.sets-1<selected.floor:selected.sets>=selected.v.maximumSets)||
            (reverse&&(candidate.before!==selected.sets||candidate.after!==selected.sets-1)))
            return fail('EXPERIMENT_SLOT_CAP_OR_PROTECTION');
        selected.sets+=experimentDelta;
    }else if(recovery){
        for(const r of rows)r.sets=Math.max(r.floor,Math.ceil(r.e.sets*.5));
        for(const p of pairs.filter(p=>p.kind==='superset')){
            const members=p.optionIds.map(id=>rows.find(r=>r.e.slotId===id));
            const rounds=Math.max(...members.map(r=>r.sets));
            for(const r of members)r.sets=rounds;
        }
        // The usual two-set floor remains the first recovery candidate.
        // A strength block with many short visits can exceed the existing
        // 75% cap even after halving every visit. Reduce only the minimum
        // number of independently reviewed ordinary, unpaired strength
        // exposures to one set, never an accessory or a protected row.
        // The explicit recovery template must permit that floor; normal
        // productive and peak prescriptions retain their existing minima.
        if(exit.phase==='strength_accumulation'&&rows.reduce((n,r)=>n+r.sets,0)*100>original*75){
            const paired=new Set(pairs.flatMap(p=>p.optionIds));
            const eligible=rows.filter(r=>r.strength&&!r.locked&&!r.technique&&!r.e.prescription.advancedTechnique&&
                r.e.prescription.loadingMode==='external_load'&&r.v.minimumVisitSets===1&&r.sets===2&&
                r.signal>0&&!paired.has(r.e.slotId))
                .sort((a,b)=>(a.e.prescription.role==='primary_strength'?1:0)-(b.e.prescription.role==='primary_strength'?1:0)||
                    b.signal-a.signal||order(a.v.id,b.v.id));
            for(const candidate of eligible){
                if(rows.reduce((n,r)=>n+r.sets,0)*100<=original*75)break;
                candidate.sets=1;
                const trial={sessions:exit.sessions.map(s=>({...s,exercises:s.exercises.map(e=>({
                    ...e,sets:rows.find(r=>r.e.slotId===e.slotId).sets}))}))};
                const checked=executablePredecessor(trial,template.catalog,bounds.map(t=>t.id));
                const actual=checked.status==='predecessor_ready'?new Map(checked.predecessor.ledger.map(t=>[t.id,t.actual])):null;
                if(!actual||bounds.some(t=>!int(t.min,0,600000)||!int(t.max,t.min,600000)||
                    !actual.has(t.id)||actual.get(t.id)<Math.ceil(t.min*.5)||actual.get(t.id)>t.max))
                    candidate.sets=2;
            }
        }
        // A separate read-only proposal for constrained hypertrophy. Do not
        // widen exercise-change permission or treat an omitted visit as a
        // zero-set executable prescription. The ordinary path still refuses.
        if(previewTemporaryAccessoryOmission===true&&exit.phase==='hypertrophy_accumulation'&&
            rows.reduce((n,r)=>n+r.sets,0)*100>original*75&&
            exit.audit?.status==='pass'&&exit.constructionLimits?.schemaVersion===1&&
            plan.continuous.permissions.volume&&plan.continuous.permissions.deload&&plan.continuous.permissions.phase&&
            !exit.sessions.some(s=>s.exercises.some(e=>e.sets<2))){
            const paired=new Set(pairs.flatMap(p=>p.optionIds)),limits=exit.constructionLimits.days;
            const candidates=rows.filter(r=>!r.locked&&!r.strength&&!r.technique&&!r.e.prescription.advancedTechnique&&
                !r.e.exerciseId.startsWith('custom:')&&r.e.prescription.role==='hypertrophy_isolation'&&
                r.e.prescription.loadingMode==='external_load'&&r.signal>0&&!paired.has(r.e.slotId))
                .sort((a,b)=>b.signal-a.signal||b.sets-a.sets||order(a.v.id,b.v.id));
            const targetIds=bounds.map(t=>t.id),chosen=[];
            const validTrial=()=>{
                const trial={sessions:exit.sessions.map(s=>({...s,exercises:s.exercises.filter(e=>rows.find(r=>r.e.slotId===e.slotId).sets>0)
                    .map(e=>({...e,sets:rows.find(r=>r.e.slotId===e.slotId).sets}))}))};
                if(trial.sessions.some(s=>{
                    const old=limits.find(d=>d.dayId===s.dayId),next=phase.days.find(d=>d.id===s.dayId);
                    return !old||!next||s.exercises.length<Math.max(1,old.minVisits,next.minVisits??0)||
                        !s.exercises.some(e=>e.prescription.role==='hypertrophy_compound');
                }))return false;
                const checked=executablePredecessor(trial,template.catalog,targetIds);
                if(checked.status!=='predecessor_ready')return false;
                const actual=new Map(checked.predecessor.ledger.map(t=>[t.id,t.actual]));
                return bounds.every(t=>int(t.min,0,600000)&&int(t.max,t.min,600000)&&actual.has(t.id)&&
                    actual.get(t.id)>=Math.ceil(t.min*.5)&&actual.get(t.id)<=t.max);
            };
            let explored=0;
            const search=(start,sets)=>{
                if(++explored>12000)return false;
                if(sets*100<=original*75)return sets*100>=original*50&&validTrial();
                for(let i=start;i<candidates.length;i++){
                    const r=candidates[i],count=r.sets;r.sets=0;chosen.push({r,count});
                    if(validTrial()&&search(i+1,sets-count))return true;
                    chosen.pop();r.sets=count;
                    if(explored>12000)break;
                }
                return false;
            };
            if(search(0,rows.reduce((n,r)=>n+r.sets,0))){
                for(const {r,count} of chosen)temporaryAccessoryOmissions.push({dayId:r.v.dayId,slotId:r.e.slotId,
                    exerciseId:r.e.exerciseId,productiveSets:r.e.sets,recoverySetsOmitted:count,hardMisses:r.signal});
            }
        }
    }else if(!restoring&&!maintaining){
        // Target about 10% less straight work, with a maximum 20% loss.
        // Only affected unprotected accessory visits lose sets. Never
        // remove an exercise or create a new one-set accessory.
        const target=Math.max(1,Math.ceil(original*.10)),limit=Math.floor(original*.20);
        if(target>limit)return fail('INSUFFICIENT_VOLUME_RESOLUTION');
        const candidates=rows.filter(r=>!r.locked&&!r.strength&&!alternating.has(r.e.slotId)&&r.signal>0&&r.sets>r.floor)
            .sort((a,b)=>b.signal-a.signal||b.sets-a.sets||order(a.v.id,b.v.id));
        // Work from independently recomputed exit dose. Each removal
        // respects reviewed minima AND explicit predecessor continuity.
        // Round-robin passes avoid stripping a single accessory while
        // still allowing multiple safe removals when few slots are eligible.
        const targetIds=bounds.map(t=>t.id);
        const exitDose=executablePredecessor(exit,template.catalog,targetIds);
        if(exitDose.status!=='predecessor_ready')return fail('ADAPTATION_DOSE_UNRESOLVED',exitDose);
        const actual=new Map(exitDose.predecessor.ledger.map(t=>[t.id,t.actual]));
        const floors=new Map(bounds.map(t=>[t.id,t.min]));
        for(const t of bounds)if(!int(t.min,0,600000)||!int(t.max,t.min,600000))
            return fail('INVALID_ADAPTATION_DOSE_BOUNDS',t.id);
        const continuity=phase.minimumPreviousDoseRatios??[];
        if(!Array.isArray(continuity)||continuity.some(t=>!t||!floors.has(t.id)||!int(t.permille,0,1000))||
            new Set(continuity.map(t=>t.id)).size!==continuity.length)return fail('INVALID_ADAPTATION_DOSE_CONTINUITY');
        for(const t of continuity)floors.set(t.id,Math.max(floors.get(t.id),Math.ceil(actual.get(t.id)*t.permille/1000)));
        if(candidates.reduce((n,r)=>n+r.sets-r.floor,0)<target)return fail('INSUFFICIENT_SAFE_ACCESSORY_REDUCTION');
        for(const r of candidates){
            const one=executablePredecessor({sessions:[{dayId:r.v.dayId,exercises:[{...r.e,sets:1}]}]},template.catalog,targetIds);
            if(one.status!=='predecessor_ready')return fail('ADAPTATION_DOSE_UNRESOLVED',one);
            r.removalCredits=one.predecessor.ledger;
        }
        let removed=0;
        while(removed<target){
            let progressed=false;
            for(const r of candidates){
                if(removed>=target)break;
                if(r.sets<=r.floor||r.removalCredits.some(t=>actual.get(t.id)-t.actual<floors.get(t.id)))continue;
                r.sets--;removed++;progressed=true;
                for(const t of r.removalCredits)actual.set(t.id,actual.get(t.id)-t.actual);
            }
            if(!progressed)return fail('ADAPTATION_REVIEWED_DOSE_CONFLICT',{requestedRemoval:target,safeRemoval:removed});
        }
    }
    const proposedSets=rows.reduce((n,r)=>n+r.sets,0);
    if(experiment?proposedSets!==original+experimentDelta:restoring||maintaining?proposedSets!==original:recovery?(proposedSets*100<original*50||proposedSets*100>original*75):
        (proposedSets*100<original*80||proposedSets*100>original*90))
        return fail('ADAPTATION_OUTSIDE_BOUNDED_DOSE',{original,proposedSets});
    // Recompute per-target direct/fractional/region credit for the exact
    // candidate. Keep original reviewed hard ceilings; normal reductions
    // cannot violate reviewed productive minima. Recovery uses half minima.
    const week={sessions:exit.sessions.map(s=>({...s,exercises:s.exercises.filter(e=>rows.find(r=>r.e.slotId===e.slotId).sets>0).map(e=>({
        ...e,sets:rows.find(r=>r.e.slotId===e.slotId).sets}))}))};
    const actual=executablePredecessor(week,template.catalog,bounds.map(t=>t.id));
    if(actual.status!=='predecessor_ready')return fail('ADAPTATION_DOSE_UNRESOLVED',actual);
    const dose=new Map(actual.predecessor.ledger.map(t=>[t.id,t.actual]));
    for(const t of bounds){
        if(!int(t.min,0,600000)||!int(t.max,t.min,600000)||
            dose.get(t.id)>(t.max)||dose.get(t.id)<(recovery?Math.ceil(t.min*.5):t.min))
            return fail('ADAPTATION_REVIEWED_DOSE_CONFLICT',{targetId:t.id,actual:dose.get(t.id)});
    }
    const nextVisits=rows.filter(r=>r.sets>0).map(({v,e,sets,technique})=>{
        const copy={...structuredClone(v),requiredSets:sets,minimumVisitSets:sets,maximumSets:sets};
        for(const field of ['techniqueType','techniquePhase','techniqueExperience','techniqueSource','builderExtension','optionalSingle'])delete copy[field];
        if(technique)Object.assign(copy,technique);
        delete copy.reviewedRestSeconds;
        copy.restSeconds=e.prescription.restSeconds;
        if(e.prescription.restAdjustment)copy.reviewedRestSeconds=e.prescription.restSeconds;
        // Preserve the original selected progression authority. No
        // evidence-driven method change is part of a dose adjustment.
        delete copy.progressionSelection;delete copy.loadingMode;delete copy.effortContext;
        if(e.prescription.effortContext!==undefined)copy.effortContext=structuredClone(e.prescription.effortContext);
        if(e.prescription.progressionSelection!==undefined){
            copy.progressionSelection=structuredClone(e.prescription.progressionSelection);
            copy.loadingMode=e.prescription.loadingMode;
        }
        return copy;
    });
    const input={...structuredClone(template),policyVersion:'explicit-phase-curves-v1',
        ...(pairs.length?{allowSupersets}:{}),
        athleteDoseBounds:bounds.map(t=>({...t,min:recovery?Math.ceil(t.min*.5):t.min,
            preferred:dose.get(t.id)})),
        phases:[{...structuredClone(phase),phase:targetPhase,visits:nextVisits,
            ...(pairs.length?{pairs}:{}),
            doseCurve:{entryPermille:1000,exitPermille:1000},targetCurves:{},
            minimumWorkingSets:proposedSets,maximumWorkingSets:proposedSets,
            minimumPreviousSetRatioPermille:reverse?Math.floor(proposedSets*1000/original):restoring||maintaining?1000:recovery?500:800,
            maximumPreviousSetRatioPermille:experiment?Math.ceil(proposedSets*1000/original):1000,
            minimumPreviousDoseRatios:recovery?[]:structuredClone(phase.minimumPreviousDoseRatios??[]),
            automaticTechniques:false,retainPreviousVisits:temporaryAccessoryOmissions.length===0,allowSplitChangeFromPrevious:false}]};
    return {status:'adaptation_compiled',input,evidence:{action,assessment,...(primer?{primerBaselineWeekId:primer.id}:{}),originalSets:original,
        proposedSets,techniqueChanges,...(temporaryAccessoryOmissions.length?{temporaryAccessoryOmissions:structuredClone(temporaryAccessoryOmissions)}:{}),...(recoveryAmplifierSuspensions.length?{recoveryAmplifierSuspensions:structuredClone(recoveryAmplifierSuspensions)}:{}),...(amplifierRestoration?{amplifierRestoration:structuredClone(amplifierRestoration)}:{}),...(amplifierSuspension?{amplifierSuspension:structuredClone(amplifierSuspension)}:{}),...(experiment?{volumeExperiment:structuredClone(volumeExperiment)}:{}),...(restoring?{productiveBaselineWeekId:exit.id,recoveryWeekId:boundary.id,
            recoverySets:boundary.sessions.flatMap(s=>s.exercises).reduce((n,e)=>n+e.sets,0)}:{}),
        changes:rows.map(r=>({slotId:r.e.slotId,before:restoring?
            boundary.sessions.flatMap(s=>s.exercises).find(e=>e.slotId===r.e.slotId)?.sets??0:r.e.sets,after:r.sets}))
            .filter(r=>r.before!==r.after),policyVersion:'coach-adaptation-v1'}};
}
