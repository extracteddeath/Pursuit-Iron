import { createExerciseMap } from './exercise-db.js';
import { createTrainingSetEvents } from './events.js';
import { deriveMuscleLedger } from './ledgers.js';
import { publicMevLedger } from './public-mev.js';
import { estimateSessionMinutes } from './realizer-time-budget.js';
import { prescriptionForSimulationWeek } from './simulation.js';
import { createProgramAuditor } from './arbiter.js';
import { assessWeeklyRecovery } from './weekly-recovery.js';
import { createStrengthConstructionContract } from './strength-construction-contract.js';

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
    const snapshot=sessions=>{
        const events=createTrainingSetEvents(sessions,request.customExercises,map);
        return {sessions,events,muscleLedger:deriveMuscleLedger(events),regions:publicMevLedger(sessions,map),sets:count(sessions)};
    };
    const targets=plan.prescriptions;
    const loss=view=>targets.reduce((n,p)=>{
        const actual=view.muscleLedger[p.muscle];
        return n+weight(p)*(Math.max(0,p.target-actual.fractionalSets)+2*Math.max(0,p.directTarget-actual.directSets));
    },0)+plan.targets.reduce((n,t)=>n+weight(t)*(Math.max(0,plan.continuityRegionTargets[t.region]-view.regions[t.region])),0);
    const fits=sessions=>sessions.every(s=>s.estimatedMinutes<=s.maxMinutes+EPS);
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
            const exercises=s.exercises.map(e=>accessory(e)?{...e,sets:Math.min(e.sets,2)}:{...e});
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
        const plannedSets=Math.max(plan.floor,reference.sets);
        const slots=initial.flatMap((s,di)=>s.exercises.map((e,ei)=>({di,ei,def:map.get(e.exerciseId)})))
            .filter(({di,ei,def})=>def&&accessory(initial[di].exercises[ei])&&!def.flags.barbell);
        const caps=slots.map(({di,ei})=>{
            const e=projected[di].exercises[ei];
            return Math.max(initial[di].exercises[ei].sets,
                Math.min(request.preferences.volumeApproach==='minimalist'?3:5,e.workingSetCap??5,
                    Math.max(e.sets,2)));
        });
        const maxAwards=slots.reduce((n,{di,ei},i)=>n+Math.max(0,caps[i]-initial[di].exercises[ei].sets),0);
        let trials=0,awards=0;
        const rejected={time:0,dose:0,noBenefit:0};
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
                const score=benefit*100+ordinary+(e.sets===1?.1:0)-
                    Math.max(0,changed.estimatedMinutes-s.estimatedMinutes)*.001;
                if(!best||score>best.score+EPS)best={next,score};
            }
            if(!best)break;
            current=best.next;awards++;
        }
        const audited=evaluateAudit({...program,sessions:current.sessions,events:current.events,muscleLedger:current.muscleLedger});
        const recovery=assessWeeklyRecovery(current.sessions,request);
        const originalRecovery=assessWeeklyRecovery(reference.sessions,request);
        const floorGap=Math.max(0,plan.floor-current.sets);
        const valid=fits(current.sessions)&&!floorGap&&audited.result==='pass'&&recovery.hardCollisions<=originalRecovery.hardCollisions;
        result.push({week,sessions:current.sessions,sets:current.sets,referenceSets:reference.sets,initialSets,plannedSets,
            floorGap,focusLoss:loss(current),referenceLoss:loss(reference),audit:audited.result,
            findings:audited.findings.filter(f=>['major','critical'].includes(f.severity)),
            recoveryCollisions:recovery.hardCollisions,originalRecoveryCollisions:originalRecovery.hardCollisions,
            trials,awards,rejected,valid});
    }
    return {status:result.every(w=>w.valid)?'pass':'infeasible_shadow',weeks:result};
}
