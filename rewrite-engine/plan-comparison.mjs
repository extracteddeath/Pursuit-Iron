import {validatePlanHistory,planWeekHistory} from './continuous-history.mjs';
import {validateCalendar} from './training-calendar.mjs';
import {executablePredecessor} from './catalog-contract.mjs';
import {planCustomCatalog,mergeHistoricalCustomCatalog} from './custom-exercise-catalog.mjs';
import {restoreWorkout,workoutReceipts} from './session-runtime.mjs';

const fail=(reason,detail=null)=>({status:'plan_comparison_unresolved',reason,detail});
const key=x=>typeof x==='string'&&x.length>0&&x.length<=160;
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const sum=xs=>xs.reduce((a,b)=>a+b,0);
const average=xs=>xs.length?Math.round(sum(xs)*1000/xs.length)/1000:null;
const group=(xs,keyOf)=>{const m=new Map();for(const x of xs){const k=keyOf(x),a=m.get(k)??[];a.push(x);m.set(k,a);}return m;};
const doseOf=(sessions,catalog,targets)=>{
    const d=executablePredecessor({sessions},catalog,targets);
    return d.status==='predecessor_ready'?{workingSets:d.predecessor.workingSets,
        milliSets:Object.fromEntries(d.predecessor.ledger.map(t=>[t.id,t.actual]))}:null;
};
// A read-only projection of the actual executable weeks. Distinguish
// planned straight work, measured completed rows and fractional estimates;
// no missing workout is turned into a zero, nor is a warmup/extension
// counted as an ordinary working set. Never change plan or coaching state.
export function reviewPlanComparison({workspace,planId,catalog,blockIds}={}){
    try{
        const plan=workspace?.plans?.find(p=>p.id===planId);
        if(!plan||!validatePlanHistory(plan)||!validateCalendar(plan)||
            !Array.isArray(catalog)||!catalog.length||catalog.length>5000||
            catalog.some(e=>!key(e?.id)||!e.muscles)||
            new Set(catalog.map(e=>e.id)).size!==catalog.length)return fail('INVALID_COMPARISON_SOURCE');
        catalog=planCustomCatalog(plan,catalog);
        if(!catalog)return fail('PLAN_CUSTOM_CATALOG_REVIEW_REQUIRED');
        const history=planWeekHistory(plan),available=[...new Set(history.map(w=>w.blockId))];
        const ids=blockIds??[...new Set(plan.weeks.map(w=>w.blockId))];
        if(!Array.isArray(ids)||!ids.length||ids.length>8||new Set(ids).size!==ids.length||
            ids.some(id=>!available.includes(id)))return fail('INVALID_COMPARISON_BLOCK_SCOPE');
        const selected=history.filter(w=>ids.includes(w.blockId));
        if(selected.length>208)return fail('COMPARISON_WEEK_LIMIT');
        const muscles=[...new Set(catalog.flatMap(e=>Object.keys(e.muscles)))].sort();
        const targets=[...new Set([...muscles,'lats','upper_back'].map(m=>'direct.'+m)),
            ...muscles.map(m=>'fractional.'+m),'region.lats','region.upper_back'];
        const snapshots=workspace.finishedWorkouts??[],receipts=workspace.coachingReceipts??[];
        if(!Array.isArray(snapshots)||snapshots.length>20000||!Array.isArray(receipts)||receipts.length>200000||
            snapshots.some(s=>!key(s?.workoutId))||receipts.some(r=>!key(r?.workoutId)))
            return fail('INVALID_COMPARISON_HISTORY');
        const byWorkout=group(snapshots,s=>s.workoutId),byReceipt=group(receipts,r=>r.workoutId);
        const bySession=new Map((plan.calendar?.entries??[]).map(e=>[JSON.stringify([e.weekId,e.dayId]),e]));
        const weeks=[];
        for(const w of selected){
            const planned=doseOf(w.sessions,catalog,targets);
            if(!planned)return fail('PLAN_DOSE_RECOMPUTATION_REQUIRED',w.id);
            const actualSessions=[],coverage=[],seen=new Set(),replayed=[];
            let warmups=0,extensions=0;
            for(const s of w.sessions){
                const entry=bySession.get(JSON.stringify([w.id,s.dayId]));
                if(entry?.status==='skipped'){
                    actualSessions.push({dayId:s.dayId,exercises:[]});
                    coverage.push({dayId:s.dayId,status:'explicitly_skipped'});continue;
                }
                if(entry?.status!=='completed'){
                    coverage.push({dayId:s.dayId,status:w.status==='completed'?'missing_completed_link':'not_finished'});
                    continue;
                }
                const candidates=byWorkout.get(entry.workoutId)??[];
                if(candidates.length!==1||seen.has(entry.workoutId)){
                    coverage.push({dayId:s.dayId,status:candidates.length===0?'missing_replay':'ambiguous_replay'});continue;
                }
                const snap=candidates[0],r=restoreWorkout(snap);
                if(r.status!=='session_ready'||r.state.status!=='finished'||!equal(r.state,snap)||
                    r.state.issuance.planId!==planId||r.state.issuance.weekId!==w.id||
                    r.state.issuance.dayId!==s.dayId){
                    coverage.push({dayId:s.dayId,status:'replay_conflict'});continue;
                }
                const derived=workoutReceipts(r.state);
                if(derived.status!=='receipts_ready'||!equal(derived.receipts,byReceipt.get(entry.workoutId)??[])){
                    coverage.push({dayId:s.dayId,status:'receipt_conflict'});continue;
                }
                seen.add(entry.workoutId);replayed.push(r.state);
                // Use replay rows, not planned count or equipment workload.
                const rows=r.state.rows.filter(x=>x.status==='performed');
                warmups+=rows.filter(x=>x.kind==='warmup').length;
                extensions+=rows.filter(x=>x.kind==='extension').length;
                const working=group(rows.filter(x=>x.kind==='working'),x=>x.identity.slotId);
                actualSessions.push({dayId:s.dayId,exercises:[...working.values()].map(a=>({
                    slotId:a[0].identity.slotId,exerciseId:a[0].identity.exerciseId,sets:a.length}))});
                coverage.push({dayId:s.dayId,status:'replayed',workoutId:entry.workoutId});
            }
            const full=coverage.every(c=>['replayed','explicitly_skipped'].includes(c.status));
            const observedCatalog=mergeHistoricalCustomCatalog(catalog,replayed);
            if(!observedCatalog)return fail('ACTUAL_CUSTOM_CATALOG_REVIEW_REQUIRED',w.id);
            const actual=actualSessions.length?doseOf(actualSessions,observedCatalog,targets):null;
            if(actualSessions.length&&!actual)return fail('ACTUAL_DOSE_RECOMPUTATION_REQUIRED',w.id);
            weeks.push({weekId:w.id,blockId:w.blockId,phase:w.phase,absoluteWeek:w.absoluteWeek,weekInBlock:w.weekInBlock,
                planned:{...planned,estimatedSeconds:w.audit?.days?.length===w.sessions.length&&
                    w.audit.days.every(d=>Number.isFinite(d.seconds)&&d.seconds>=0)?sum(w.audit.days.map(d=>d.seconds)):null,
                    sessions:w.sessions.map(s=>({dayId:s.dayId,intent:s.intent??null,exercises:s.exercises.map(e=>({
                        slotId:e.slotId,exerciseId:e.exerciseId,sets:e.sets,prescription:structuredClone(e.prescription)}))}))},
                observed:actual?{...actual,warmups,extensions,completeWeek:full}:null,
                coverage:{completeWeek:full,days:coverage}});
        }
        const blocks=[...group(weeks,w=>w.blockId)].map(([blockId,ws])=>{
            const completed=ws.filter(w=>w.observed?.completeWeek);
            return {blockId,phase:ws[0].phase,weekCount:ws.length,completedObservedWeeks:completed.length,
                plannedAverageWorkingSets:average(ws.map(w=>w.planned.workingSets)),
                observedAverageWorkingSets:average(completed.map(w=>w.observed.workingSets)),
                plannedAverageMilliSets:Object.fromEntries(targets.map(t=>[t,average(ws.map(w=>w.planned.milliSets[t]))])),
                observedAverageMilliSets:Object.fromEntries(targets.map(t=>[t,average(completed.map(w=>w.observed.milliSets[t]))])),
                weekIds:ws.map(w=>w.weekId)};
        });
        return {status:'plan_comparison_ready',planId,planRevision:plan.revision,workspaceRevision:workspace.revision,
            blocks,weeks,availableBlockIds:available,units:'milli_sets',fractionalIsCatalogEstimate:true,
            observedAveragesScope:'only_complete_replayed_or_explicitly_skipped_weeks',
            mayAutoApply:false};
    }catch(e){return fail('COMPARISON_CONTRACT_INVALID',String(e?.message??e));}
}
