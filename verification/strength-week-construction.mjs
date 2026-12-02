import { createExerciseMap } from '../modules/next-engine/exercise-db.js';
import { createTrainingSetEvents } from '../modules/next-engine/events.js';
import { deriveMuscleLedger,emptyMuscleLedger } from '../modules/next-engine/ledgers.js';
import { publicMevLedger,publicRegionContribution,PUBLIC_MEV_REGIONS } from '../modules/next-engine/public-mev.js';
import { estimateSessionMinutes } from '../modules/next-engine/realizer-time-budget.js';
import { prescriptionForSimulationWeek } from '../modules/next-engine/simulation.js';
import { createProgramAuditor } from '../modules/next-engine/arbiter.js';
import { assessWeeklyRecovery } from '../modules/next-engine/weekly-recovery.js';
import { createStrengthConstructionContract } from '../modules/next-engine/strength-construction-contract.js';

const EPS=.001;
const accessory=e=>['hypertrophy_compound','hypertrophy_isolation'].includes(e.role)&&!e.advancedTechnique;
const weight=p=>({primary:3,specialization:2.6,high:1.9,normal:1,maintenance:.12}[p.priority]??1);
const count=sessions=>sessions.reduce((n,s)=>n+s.exercises.reduce((m,e)=>m+e.sets,0),0);

// Shadow-only integer construction. No saved shell cells, issued history,
// user overrides or roster edits enter this authority. The weekly simulation
// owns anchors, rep/RIR progression, technique and rest. This solver owns
// only prospective accessory integer counts on that same stable roster.
// A failed final audit is a refusal, not permission to publish or repair.
export function constructStrengthWorkWeeks(program,request,prior,weeks,options={}){
    if(program?.phase!=='strength_accumulation'||!Number.isSafeInteger(weeks)||weeks<1||
        program.audit?.result!=='pass')return {status:'unsupported',weeks:[]};
    const plan=createStrengthConstructionContract(request,prior,options.baseRequest);
    if(!plan)return {status:'missing_predecessor',weeks:[]};
    const map=createExerciseMap(request.customExercises);
    const evaluateAudit=createProgramAuditor(request,'strength_accumulation');
    // Trial dose is an exact ordered reduction, not rounded arithmetic
    // on previously rounded totals. Reuse immutable exercise contributions
    // while preserving the original per-set addition and regional row order.
    // Materialize full training events only for independently audited weeks.
    const credits=new Map([...map].map(([id,def])=>[id,{
        muscles:Object.entries(def.muscles).map(([m,v])=>[m,v.credit]),
        regions:PUBLIC_MEV_REGIONS.map(r=>[r,publicRegionContribution(def,r)]).filter(([,v])=>v>0)
    }]));
    const snapshot=sessions=>{
        const muscleLedger=emptyMuscleLedger(),regions=Object.fromEntries(PUBLIC_MEV_REGIONS.map(r=>[r,0]));
        for(const session of sessions)for(const e of session.exercises){
            const contribution=credits.get(e.exerciseId);
            if(!contribution)continue;
            for(let i=0;i<e.sets;i++)for(const [m,v] of contribution.muscles){
                muscleLedger[m].fractionalSets+=v;
                if(v>=1)muscleLedger[m].directSets++;
            }
            for(const [r,v] of contribution.regions)regions[r]+=e.sets*v;
        }
        for(const row of Object.values(muscleLedger)){
            row.fractionalSets=Math.round(row.fractionalSets*10)/10;
            row.directSets=Math.round(row.directSets*10)/10;
        }
        if(options.verifyEveryTrial===true){
            const full=createTrainingSetEvents(sessions,request.customExercises,map);
            if(JSON.stringify(muscleLedger)!==JSON.stringify(deriveMuscleLedger(full))||
                JSON.stringify(regions)!==JSON.stringify(publicMevLedger(sessions,map)))
                throw new Error('Strength construction trial ledger mismatch');
        }
        return {sessions,muscleLedger,regions,sets:count(sessions)};
    };
    const capacityCurve=options.curve==='productive_capacity'&&request.preferences.volumeApproach!=='minimalist'&&
        (request.preferences.responseCapacityScale??1)>=.9;
    const targets=plan.prescriptions;
    // Do not make a low predecessor direct ledger a ceiling on independent
    // priority work. Use the existing preferred landmarks, not the output
    // of the reference program as the optimization target.
    const directGoal=p=>capacityCurve&&['high','primary','specialization'].includes(p.priority)
        ?Math.max(p.directTarget,p.directPreferred):p.directTarget;
    const fractionalGoal=p=>capacityCurve&&p.priority!=='maintenance'
        ?Math.max(p.target,p.preferred):p.target;
    const regionGoal=t=>capacityCurve?plan.regionTargets[t.region]:plan.continuityRegionTargets[t.region];
    const loss=view=>targets.reduce((n,p)=>{
        const actual=view.muscleLedger[p.muscle];
        return n+weight(p)*(Math.max(0,fractionalGoal(p)-actual.fractionalSets)+2*Math.max(0,directGoal(p)-actual.directSets));
    },0)+plan.targets.reduce((n,t)=>n+weight(t)*(Math.max(0,regionGoal(t)-view.regions[t.region])),0);
    const fits=sessions=>sessions.every(s=>s.estimatedMinutes<=s.maxMinutes+EPS);
    const productiveCurve=capacityCurve||(options.curve==='productive_continuity'&&request.preferences.volumeApproach!=='minimalist'&&
        (request.preferences.responseCapacityScale??1)>=.9);
    const result=[];
    for(let week=1;week<=weeks;week++){
        const projected=program.sessions.map(s=>prescriptionForSimulationWeek(s,program.phase,week,weeks,{
            experience:options.experience??request.athlete.experience,exerciseMap:map,
            scheduledRecovery:options.scheduledRecovery===true
        }));
        const reference=snapshot(projected);
        // Set up meaningful two-set accessory visits where the projected
        // curve already supports them. One-set baseline rows remain a legal
        // seed, not a blanket requirement to inflate all accessory work.
        const initial=projected.map(s=>{
            const exercises=s.exercises.map(e=>accessory(e)&&(!productiveCurve||!map.get(e.exerciseId)?.flags.barbell)
                ?{...e,sets:Math.min(e.sets,2)}:{...e});
            return {...s,exercises,estimatedMinutes:estimateSessionMinutes(exercises)};
        });
        let current=snapshot(initial);
        const initialSets=current.sets;
        const ceiling=targets.map(p=>[p.muscle,Math.max(p.upper,reference.muscleLedger[p.muscle].fractionalSets)]);
        const regionalCeiling=plan.targets.map(t=>[t.region,Math.max(t.mrv,reference.regions[t.region])]);
        // The planned curve supplies a week-specific work budget. The hard
        // continuity floor is distinct from an optional carryover preference.
        // Never add filler to reach a number; every selected set must earn
        // useful marginal benefit under the same dose and clock constraints.
        // Experimental alternative to inheriting the accessory taper twice:
        // base programming already applies the strength phase volume policy.
        // Permit productive awards toward the existing predecessor carryover
        // preference, never beyond actual dose/time/recovery constraints.
        let plannedSets=Math.max(plan.floor,reference.sets,productiveCurve?plan.carryoverTarget:0);
        const slots=initial.flatMap((s,di)=>s.exercises.map((e,ei)=>({di,ei,def:map.get(e.exerciseId)})))
            .filter(({di,ei,def})=>def&&accessory(initial[di].exercises[ei])&&!def.flags.barbell);
        const caps=slots.map(({di,ei})=>{
            const e=projected[di].exercises[ei],base=program.sessions[di].exercises[ei];
            const def=map.get(e.exerciseId);
            const productive=productiveCurve&&targets.some(p=>p.priority!=='maintenance'&&p.preferred>0&&
                (def.muscles[p.muscle]?.credit??0)>=1&&
                (request.preferences.athleteResponse?.muscles?.[p.muscle]?.doseScale??1)>=1);
            // Retain up to the originally selected base dose, not a new
            // arbitrary set limit above the roster's generated prescription.
            return Math.max(initial[di].exercises[ei].sets,
                Math.min(request.preferences.volumeApproach==='minimalist'?3:5,e.workingSetCap??5,
                    Math.max(e.sets,2,productive?(capacityCurve&&def.fatigue.systemic<=2&&def.fatigue.axial<=1&&
                        e.role==='hypertrophy_isolation'?Math.min(5,e.workingSetCap??5):base.sets):0)));
        });
        const maxAwards=slots.reduce((n,{di,ei},i)=>n+Math.max(0,caps[i]-initial[di].exercises[ei].sets),0);
        // Capacity is a ceiling, not a required total. The prospective
        // search can stop after all useful targets saturate. This finite
        // maximum is derived exclusively from eligible row capacities.
        if(capacityCurve)plannedSets=Math.max(plannedSets,initialSets+maxAwards);
        const referenceRecovery=capacityCurve?assessWeeklyRecovery(reference.sessions,request).hardCollisions:null;
        let trials=0,awards=0;
        const rejected={time:0,dose:0,noBenefit:0,recovery:0};
        for(let step=0;step<maxAwards&&current.sets<plannedSets;step++){
            const beforeLoss=loss(current);
            let best=null;
            for(const [i,{di,ei,def}] of slots.entries()){
                const s=current.sessions[di],e=s.exercises[ei];
                if(e.sets>=caps[i])continue;
                const exercises=s.exercises.map((r,j)=>j===ei?{...r,sets:r.sets+1}:r);
                const changed={...s,exercises,estimatedMinutes:estimateSessionMinutes(exercises)};
                trials++;
                if(changed.estimatedMinutes>changed.maxMinutes+EPS){rejected.time++;continue;}
                const sessions=current.sessions.map((d,j)=>j===di?changed:d);
                const next=snapshot(sessions);
                if(ceiling.some(([m,v])=>next.muscleLedger[m].fractionalSets>v+EPS)||
                    regionalCeiling.some(([r,v])=>next.regions[r]>v+EPS)){rejected.dose++;continue;}
                const benefit=beforeLoss-loss(next);
                // If continuity targets are satisfied, preserve an existing
                // planned multi-set visit only when it independently serves
                // an ordinary preferred target; no arbitrary floor filler.
                const ordinary=targets.reduce((n,p)=>n+weight(p)*(
                    Math.min(next.muscleLedger[p.muscle].fractionalSets,p.preferred)-
                    Math.min(current.muscleLedger[p.muscle].fractionalSets,p.preferred)),0);
                if(benefit<=EPS&&ordinary<=EPS){rejected.noBenefit++;continue;}
                // Give an independently useful second direct set first
                // consideration on a focused muscle rather than creating a
                // collection of one-set visits while another row grows.
                const productiveSecond=productiveCurve&&e.sets===1&&targets.some(p=>
                    ['high','primary','specialization'].includes(p.priority)&&
                    (def.muscles[p.muscle]?.credit??0)>=1&&
                    current.muscleLedger[p.muscle].directSets+EPS<Math.max(p.directTarget,p.directPreferred));
                const score=benefit*100+ordinary+(e.sets===1?.1:0)+(productiveSecond?50:0)-
                    Math.max(0,changed.estimatedMinutes-s.estimatedMinutes)*.001;
                if(!best||score>best.score+EPS){
                    if(capacityCurve&&assessWeeklyRecovery(next.sessions,request).hardCollisions>referenceRecovery){
                        rejected.recovery++;continue;
                    }
                    best={next,score};
                }
            }
            if(!best)break;
            current=best.next;awards++;
        }
        const events=createTrainingSetEvents(current.sessions,request.customExercises,map);
        const actualLedger=deriveMuscleLedger(events),actualRegions=publicMevLedger(current.sessions,map);
        if(JSON.stringify(actualLedger)!==JSON.stringify(current.muscleLedger)||
            JSON.stringify(actualRegions)!==JSON.stringify(current.regions))
            throw new Error('Strength construction final ledger mismatch');
        const audited=evaluateAudit({...program,sessions:current.sessions,events,muscleLedger:actualLedger});
        const recovery=assessWeeklyRecovery(current.sessions,request);
        const originalRecovery=assessWeeklyRecovery(reference.sessions,request);
        const floorGap=Math.max(0,plan.floor-current.sets);
        const valid=fits(current.sessions)&&!floorGap&&audited.result==='pass'&&recovery.hardCollisions<=originalRecovery.hardCollisions;
        result.push({week,sessions:current.sessions,sets:current.sets,referenceSets:reference.sets,initialSets,plannedSets,
            muscleLedger:actualLedger,regions:actualRegions,
            floorGap,focusLoss:loss(current),referenceLoss:loss(reference),audit:audited.result,
            findings:audited.findings.filter(f=>['major','critical'].includes(f.severity)),
            recoveryCollisions:recovery.hardCollisions,originalRecoveryCollisions:originalRecovery.hardCollisions,
            singles:current.sessions.flatMap(s=>s.exercises).filter(e=>accessory(e)&&e.sets===1).length,
            trials,awards,rejected,valid});
    }
    return {status:result.every(w=>w.valid)?'pass':'infeasible_shadow',
        curve:capacityCurve?'productive_capacity':productiveCurve?'productive_continuity':'reference_bounded',weeks:result};
}
