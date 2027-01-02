import {validEquipmentReceiptPartition} from './mixed-equipment-receipts.mjs';
import {clockInterruptedExposure} from './workout-clock.mjs';
import {restoreWorkout,workoutReceipts} from './session-runtime.mjs';
import {validProgressionContext} from './phase-load-continuity.mjs';
import {entryText} from './history-sharing.mjs';

// Actual performance only. Record scope deliberately excludes plan/slot so
// a program change cannot reset records; equipment, attachment and unit
// remain separate. Plateau scope includes the slot and comparable effort.
const key=v=>typeof v==='string'&&v.length>0;
const integer=(n,a,b)=>Number.isSafeInteger(n)&&n>=a&&n<=b;
const scope=r=>JSON.stringify(['exerciseId','gymId','equipmentInstanceId','attachmentId'].map(k=>r.identity[k]).concat(r.unit));
const slotScope=r=>JSON.stringify([scope(r),r.dayId??null,r.identity.slotId]);
// Track slot continuity separately from equipment-scoped record history.
// Returning to an old machine or movement after an intervening change
// must not resume its previous plateau window.
const continuitySlot=r=>JSON.stringify([r.planId??null,r.dayId??null,r.identity.slotId]);
const MAX_COMPARABLE_GAP_MS=42*86400000;
const stream=r=>JSON.stringify([r.planId??null,slotScope(r),r.progressionContext?.phase,
    r.progressionContext?.method,r.progressionContext?.reps,r.progressionContext?.rir,
    r.progressionContext?.straightCurve?.exposure??null,r.progressionContext?.repFlex??null,
    r.plannedWorkingSets,r.observedRest??null,r.observedTechnique??null]);
const bad=s=>s.pain||s.interrupted||s.techniqueBreakdown||s.recordIneligible===true;
const cents=n=>Number.isFinite(n)&&n>=0&&n<=100000&&Math.abs(n*100-Math.round(n*100))<1e-6?Math.round(n*100):null;
export function repMax(load,reps){
    const l=cents(load);
    if(!(l>0)||!integer(reps,1,10))return null;
    return (reps===1?l:Math.round(l*(30+reps)/30))/100;
}
const metrics=sets=>{
    const m={heaviestLoad:0,totalLoadVolume:0,highestSetVolume:0,totalReps:0,estimated1RM:0,workingSets:sets.length};
    const byLoad={},byReps={};
    for(const s of sets){
        const l=cents(s.load),v=l*s.reps;
        m.heaviestLoad=Math.max(m.heaviestLoad,l);
        m.totalLoadVolume+=v;m.highestSetVolume=Math.max(m.highestSetVolume,v);m.totalReps+=s.reps;
        // Epley on actual performed reps, no RIR inflation; a single is
        // actual load and high-rep extrapolation is not a strength record.
        if(s.reps<=10&&l>0)m.estimated1RM=Math.max(m.estimated1RM,Math.round(repMax(s.load,s.reps)*100));
        byLoad[l]=Math.max(byLoad[l]??0,s.reps);
        byReps[s.reps]=Math.max(byReps[s.reps]??0,l);
    }
    return {...m,...Object.fromEntries(Object.entries(byLoad).map(([l,r])=>['repsAtLoad:'+l,r])),
        ...Object.fromEntries(Object.entries(byReps).map(([r,l])=>['loadAtReps:'+r,l]))};
};
export const performanceMetrics=metrics;
// Session-only highlight for actual ordinary sets, using the record estimator.
// Caller supplies current replay-verified workout rows. Never awards a PR.
export function reviewWorkoutBestSets(rows){
    const groups=new Map();
    for(const r of Array.isArray(rows)?rows:[]){
        const a=r?.actual;
        if(r?.kind!=='working'||r.status!=='performed'||r.manualSupplementalSet||r.injuryLoadProtection||
            !key(r.id)||!a||bad(a)||a.nonComparable||!['lb','kg'].includes(a.unit)||
            a.unit!==r.target?.unit||!integer(a.reps,1,10)||!(cents(a.load)>0)||
            !['exerciseId','gymId','equipmentInstanceId','attachmentId'].every(k=>key(r.identity?.[k])))continue;
        const value=metrics([a]).estimated1RM;
        const id=scope({identity:r.identity,unit:a.unit}),prior=groups.get(id);
        if(!prior||value>prior.value)groups.set(id,{rowId:r.id,value,unit:a.unit});
    }
    return Object.fromEntries([...groups.values()].map(r=>[r.rowId,r]));
}
function validSupplemental(r){
    if(r.supplementalSets===undefined)return true;
    if(!Array.isArray(r.supplementalSets)||r.supplementalSets.length!==1||r.mixedEquipment||r.plannedWorkingSets>=20)return false;
    const e=r.supplementalSets[0];
    return e&&key(e.rowId)&&key(e.baseRowId)&&e.rowId!==e.baseRowId&&e.position===r.plannedWorkingSets+1&&
        e.target?.kind==='working'&&e.target.owner==='manual'&&e.target.unit===r.unit&&cents(e.target.load)!==null&&
        integer(e.target.reps,1,100)&&integer(e.target.rir,1,10)&&integer(e.completedAt,1,r.completedAt)&&
        (e.status==='skipped'?e.actual===null:e.status==='performed'&&e.actual?.unit===r.unit&&
            cents(e.actual.load)!==null&&integer(e.actual.reps,1,100)&&
            (e.actual.rir===null||integer(e.actual.rir,0,10)));
}
function valid(r){
    return r?.verified===true&&r.completed===true&&key(r.receiptId)&&key(r.workoutId)&&
        ['exerciseId','slotId','gymId','equipmentInstanceId','attachmentId'].every(k=>key(r.identity?.[k]))&&
        ['lb','kg'].includes(r.unit)&&integer(r.completedAt,1,Number.MAX_SAFE_INTEGER)&&
        integer(r.plannedWorkingSets,1,20)&&validSupplemental(r)&&Array.isArray(r.sets)&&r.sets.length===r.plannedWorkingSets&&
        new Set(r.sets.map(s=>s.position)).size===r.sets.length&&r.sets.every(s=>integer(s.position,1,r.plannedWorkingSets)&&
        (s.status==='skipped'||s.status==='performed'&&cents(s.load)!==null&&integer(s.reps,1,100)&&
            (s.rir===null||integer(s.rir,0,10))));
}
const plateauEligible=r=>validProgressionContext(r.progressionContext)&&r.progressionContext.sets===r.plannedWorkingSets&&['foundation','hypertrophy_accumulation','mixed_accumulation','strength_accumulation','intensification'].includes(r.progressionContext.phase)&&
    !r.progressionContext.straightCurve&&!r.strengthScheme&&!r.percentageProtocol&&!r.legacyPercentage&&!r.manualEffort&&
    !r.mixedEquipment&&!r.clockInterruptedExposure&&!r.temporarySession&&!r.temporaryLoad&&!r.interruptionReturn&&!r.shortened&&!r.timeLimitedSession&&!r.observedTechniqueAdverse&&
    !r.supplementalSets?.length&&r.sets.every(s=>s.status==='performed'&&!bad(s)&&!s.nonComparable&&s.rir!==null);
const standard=['heaviestLoad','totalLoadVolume','highestSetVolume','totalReps','estimated1RM','workingSets'];
function compare(a,b){
    const am=metrics(a.sets),bm=metrics(b.sets);
    // An estimate exists only for a set of 10 reps or fewer. When either side
    // has none, the estimate is unavailable: no gain and no decline (I35).
    const gains=standard.filter(k=>am[k]>bm[k]&&!(k==='estimated1RM'&&(am[k]<=0||bm[k]<=0)));
    // At equal load and actual reps, higher RIR is an independent effort
    // marker. Only matched positions count; do not infer from averages.
    const positions=new Map(b.sets.map(t=>[t.position,t]));
    const effort=a.sets.some(s=>{
        const t=positions.get(s.position);
        return t&&t.load===s.load&&t.reps===s.reps&&s.rir>t.rir;
    });
    const matched=Object.keys(am).filter(k=>k.startsWith('repsAtLoad:')||k.startsWith('loadAtReps:')).filter(k=>Object.hasOwn(bm,k)&&am[k]>bm[k]);
    // Aggregate and best-set metrics can hide a real later-set change.
    // Do not award a gain for merely permuting identical actual sets.
    // A matched-position increase is directional evidence, not a PR or
    // permission to increase load. A simultaneous decline remains mixed.
    const workSignature=r=>JSON.stringify(r.sets.map(s=>[cents(s.load),s.reps]).sort((x,y)=>x[0]-y[0]||x[1]-y[1]));
    const positional=workSignature(a)!==workSignature(b)&&a.sets.some(s=>{
        const t=positions.get(s.position);
        return t&&s.load>=t.load&&s.reps>=t.reps&&(s.load>t.load||s.reps>t.reps);
    });
    return [...gains,...matched,...(positional?['matchedSetPerformance']:[]),...(effort?['matchedEffort']:[])];
}
// Receipts must be replay-verified by the caller. This pure review is also
// reusable by a migrated-history adapter after separate provenance checks.
export function reviewPerformanceReceipts(receipts,{minimumExposures=4,includeStrengthEvidence=false,includeRecency=false}={}){
    if(!Array.isArray(receipts)||!integer(minimumExposures,3,12)||receipts.some(r=>!valid(r))||
        new Set(receipts.map(r=>r.receiptId)).size!==receipts.length)
        return {status:'performance_unresolved',reason:'INVALID_RECEIPT_HISTORY'};
    // Separate receipt IDs cannot represent the same completed workout
    // slot twice. Also require all slots of a workout to share its finish time.
    const slots=new Map(),workoutTimes=new Map();
    for(const r of receipts){
        const k=JSON.stringify([r.workoutId,r.identity.slotId]);
        const group=slots.get(k)??[];group.push(r);slots.set(k,group);
        if(workoutTimes.has(r.workoutId)&&workoutTimes.get(r.workoutId)!==r.completedAt)
            return {status:'performance_unresolved',reason:'AMBIGUOUS_WORKOUT_TIME'};
        workoutTimes.set(r.workoutId,r.completedAt);
    }
    for(const group of slots.values()){
        if(group.length>1&&!validEquipmentReceiptPartition(group))return {status:'performance_unresolved',reason:'DUPLICATE_WORKOUT_SLOT'};
        if(group.length===1&&group[0].mixedEquipment)return {status:'performance_unresolved',reason:'INCOMPLETE_EQUIPMENT_PARTITION'};
    }
    const ordered=[...receipts].sort((a,b)=>a.completedAt-b.completedAt||a.receiptId.localeCompare(b.receiptId));
    // Multiple slots for the same movement in a workout form one session
    // volume record, rather than two competing records.
    const groups=new Map(),records=new Map(),events=[],plateaus=new Map(),streams=new Map(),lastStreams=new Map();
    for(const r of ordered){
        const id=JSON.stringify([scope(r),r.workoutId]);
        const g=groups.get(id)??{scope:scope(r),workoutId:r.workoutId,completedAt:r.completedAt,sets:[]};
        if(g.completedAt!==r.completedAt)return {status:'performance_unresolved',reason:'AMBIGUOUS_WORKOUT_TIME'};
        g.sets.push(...r.sets.filter(s=>s.status==='performed'&&!bad(s)));
        for(const e of r.supplementalSets??[])if(e.status==='performed'&&e.actual&&!bad(e.actual))g.sets.push({...e.actual,position:e.position,status:'performed'});
        groups.set(id,g);
        const k=stream(r),slot=continuitySlot(r),last=lastStreams.get(slot);
        if(last&&last!==k){streams.delete(last);plateaus.delete(last);}
        lastStreams.set(slot,k);
        let series=streams.get(k)??[];
        if(series.length&&r.completedAt-series.at(-1).completedAt>MAX_COMPARABLE_GAP_MS)series=[];
        // An interrupted/noncomparable exposure resets a plateau window.
        if(!plateauEligible(r)){streams.set(k,[]);plateaus.set(k,{status:'insufficient_comparable_history',receiptId:r.receiptId});continue;}
        if(series.at(-1)?.completedAt===r.completedAt)return {status:'performance_unresolved',reason:'AMBIGUOUS_EXPOSURE_TIME'};
        series.push(r);streams.set(k,series.slice(-minimumExposures));
        const window=series.slice(-minimumExposures);
        if(window.length<2){plateaus.set(k,{status:'insufficient_comparable_history',exposures:window.length,receiptId:r.receiptId});continue;}
        const gains=compare(r,window.at(-2));
        const priorGains=window.slice(1).flatMap((x,i)=>compare(x,window[i]));
        const decline=compare(window.at(-2),r);
        const status=gains.length?'progressing':decline.length?'review_regression':window.length<minimumExposures?'insufficient_comparable_history':
            priorGains.length?'recent_progress':'plateau_candidate';
        // Separate directional evidence from the legacy progress label.
        // A single worse session or a tradeoff is not repeated regression.
        const directions=window.slice(1).map((x,i)=>{
            const up=compare(x,window[i]).length>0,down=compare(window[i],x).length>0;
            return up&&down?'mixed':up?'improved':down?'declined':'flat';
        });
        const trend=directions.at(-1)==='mixed'?'mixed_performance':
            directions.slice(-2).length===2&&directions.slice(-2).every(x=>x==='declined')?'repeated_regression':
            directions.at(-1)==='declined'?'single_regression':
            directions.at(-1)==='improved'?'improvement':status==='plateau_candidate'?'stable_plateau':'flat_latest';
        plateaus.set(k,{status,gains,declines:decline,exposures:window.length,receiptId:r.receiptId,
            trend,directions,mayAutoApply:false});
    }
    const strengthEvidence=[],latestVerifiedByScope=new Map();
    for(const g of groups.values()){
        if(!g.sets.length)continue;
        if(includeRecency===true)latestVerifiedByScope.set(g.scope,Math.max(g.completedAt,latestVerifiedByScope.get(g.scope)??0));
        const prev=records.get(g.scope)??{},m=metrics(g.sets);
        if(includeStrengthEvidence===true&&m.estimated1RM>0){
            const best=g.sets.find(s=>Math.round(repMax(s.load,s.reps)*100)===m.estimated1RM);
            strengthEvidence.push({scope:g.scope,workoutId:g.workoutId,completedAt:g.completedAt,
                estimated1RM:m.estimated1RM,load:best.load,reps:best.reps});
        }
        const next={...prev};
        for(const [metric,value] of Object.entries(m)){
            if(value<=0)continue;
            if(prev[metric]&&value>prev[metric].value)events.push({id:JSON.stringify([g.scope,g.workoutId,metric]),
                scope:g.scope,workoutId:g.workoutId,completedAt:g.completedAt,metric,value,previous:prev[metric].value});
            if(!prev[metric]||value>prev[metric].value)next[metric]={value,workoutId:g.workoutId,completedAt:g.completedAt};
        }
        records.set(g.scope,next);
    }
    return {status:'performance_review',records:Object.fromEntries(records),events,plateaus:Object.fromEntries(plateaus),
        ...(includeStrengthEvidence===true?{strengthEvidence}:{}),
        ...(includeRecency===true?{latestVerifiedByScope:Object.fromEntries(latestVerifiedByScope)}:{}),
        units:{load:'hundredths of receipt unit',loadVolume:'hundredths of receipt unit × reps',estimated1RM:'hundredths of receipt unit'}};
}
// Derived only from an independently replayed workout; these fields are
// comparison metadata, not additions to immutable stored receipt schemas.
export function performanceComparisonContext(state,receipt){
    const slot=receipt.identity.slotId;
    const work=state.rows.filter(r=>r.kind==='working'&&r.identity.slotId===slot);
    const protocol=state.issuance.exercises.find(e=>e.identity.slotId===slot)?.technique?.protocol??state.events.find(e=>e.type==='start_manual_amplifier'&&e.review?.slotId===slot)?.review.protocol;
    const extensions=state.rows.filter(r=>r.kind==='extension'&&r.identity.slotId===slot);
    const group=state.executionGroups?.find(g=>g.optionIds?.includes(slot));
    return {clockInterruptedExposure:clockInterruptedExposure(state,slot),observedRest:{working:work.map(r=>[r.issuedTarget.restSeconds,r.target.restSeconds]),
        group:group?structuredClone(group):null},
        ...(protocol||extensions.length?{observedTechnique:{protocol:protocol??null,
            stages:extensions.map(x=>[x.stage,x.status])},observedTechniqueAdverse:extensions.some(x=>
                x.actual?.pain||x.actual?.interrupted||x.actual?.nonComparable||x.actual?.techniqueBreakdown||
                x.status==='performed'&&x.actual?.reps<x.issuedTarget.repRange[0])}: {})};
}
// An optional read-local replay observer can retain states already verified in
// this pass. It is never an input to performance calculation or authority.
// One finished workout's receipts, kept by its exact bytes: records, strength,
// club, achievements and history all read the same ones. Always a fresh copy.
const finishedReceipts=new Map(),FINISHED_LIMIT=600;
function receiptsOf(snapshot,onReplay){
    const bytes=snapshot?.status==='finished'?entryText(snapshot):null,known=bytes===null?undefined:finishedReceipts.get(bytes);
    if(known&&typeof onReplay!=='function')return {workoutId:known.workoutId,receipts:JSON.parse(known.receipts)};
    const replay=restoreWorkout(snapshot);
    if(replay.status!=='session_ready')return {reason:'WORKOUT_REPLAY_REQUIRED'};
    if(known)return {workoutId:known.workoutId,receipts:JSON.parse(known.receipts),state:replay.state};
    const r=workoutReceipts(replay.state);
    if(r.status!=='receipts_ready')return {reason:'FINISHED_WORKOUT_REQUIRED'};
    const receipts=r.receipts.map(x=>({...x,...performanceComparisonContext(replay.state,x)})),text=JSON.stringify(receipts);
    if(bytes!==null){
        if(finishedReceipts.size>=FINISHED_LIMIT)finishedReceipts.delete(finishedReceipts.keys().next().value);
        finishedReceipts.set(bytes,{workoutId:replay.state.workoutId,receipts:text});
    }
    return {workoutId:replay.state.workoutId,receipts,state:replay.state};
}
export function reviewFinishedPerformance(snapshots,options,onReplay){
    if(!Array.isArray(snapshots))return {status:'performance_unresolved',reason:'INVALID_WORKOUT_HISTORY'};
    const receipts=[],ids=new Set();
    for(const snapshot of snapshots){
        const one=receiptsOf(snapshot,onReplay);
        if(one.reason==='WORKOUT_REPLAY_REQUIRED'||one.workoutId!==undefined&&ids.has(one.workoutId))
            return {status:'performance_unresolved',reason:'WORKOUT_REPLAY_REQUIRED'};
        if(one.reason)return {status:'performance_unresolved',reason:one.reason};
        ids.add(one.workoutId);receipts.push(...one.receipts);
        if(typeof onReplay==='function')onReplay(snapshot,one.state);
    }
    return reviewPerformanceReceipts(receipts,options);
}

// Internal, read-only reuse of exact replay-derived receipts. Keep one
// bounded controller-local cache, never accept caller-provided receipts.
// Aggregate the complete current history on every invocation; no cached
// PRs, provenance, or partial history can become authority.
// Works out one finished workout's receipts ahead of the views that read them all.
export function warmFinishedWorkout(snapshot){receiptsOf(snapshot);}
export function createStrictFinishedPerformanceReader(){
    const retained=new Map(),maxEntries=256,maxCharacters=4*1024*1024;
    let characters=0;
    function remove(id){const entry=retained.get(id);if(entry){characters-=entry.size;retained.delete(id);}}
    return (snapshots,options={})=>{
        let replayed=0,reused=0,mismatch=null;
        const finish=result=>({result,metrics:{replayed,reused,retained:retained.size,retainedCharacters:characters}});
        if(!Array.isArray(snapshots))return finish({status:'performance_unresolved',reason:'INVALID_WORKOUT_HISTORY'});
        const receipts=[],ids=new Set();
        // Remove entries absent from this revision, including corrections
        // represented as deletion. Reappearance requires fresh replay.
        const present=new Set(snapshots.map(s=>s?.workoutId));
        for(const id of retained.keys())if(!present.has(id))remove(id);
        for(const snapshot of snapshots){
            const id=snapshot?.workoutId,source=entryText(snapshot),entry=retained.get(id);
            if(ids.has(id))return finish({status:'performance_unresolved',reason:'WORKOUT_REPLAY_REQUIRED'});
            if(entry&&entry.source===source){
                reused++;ids.add(id);receipts.push(...entry.receipts);continue;
            }
            remove(id);replayed++;
            const replay=restoreWorkout(snapshot);
            if(replay.status!=='session_ready'||ids.has(replay.state.workoutId))
                return finish({status:'performance_unresolved',reason:'WORKOUT_REPLAY_REQUIRED'});
            ids.add(replay.state.workoutId);
            const r=workoutReceipts(replay.state);
            if(r.status!=='receipts_ready')return finish({status:'performance_unresolved',reason:'FINISHED_WORKOUT_REQUIRED'});
            const projected=r.receipts.map(x=>({...x,...performanceComparisonContext(replay.state,x)}));
            receipts.push(...projected);
            if(replay.state!==snapshot&&source!==JSON.stringify(replay.state)){
                mismatch??=replay.state.workoutId;continue;
            }
            const size=source.length+JSON.stringify(projected).length;
            if(size>maxCharacters)continue;
            while(retained.size>=maxEntries||characters+size>maxCharacters)remove(retained.keys().next().value);
            retained.set(id,{source,receipts:structuredClone(projected),size});characters+=size;
        }
        const result=reviewPerformanceReceipts(receipts,options);
        if(result.status!=='performance_review')return finish(result);
        return finish(mismatch===null?result:{status:'performance_unresolved',reason:'EXACT_PERFORMANCE_HISTORY_MISMATCH',workoutId:mismatch});
    };
}

// Notification presentation is separate from historical metric records.
// Several independently earned metrics in one movement/workout become
// one stable notification; incomplete older scope coverage is explicitly
// withheld rather than claiming an unverified all-time personal record.
export function reviewPRNotifications({events,workoutId,unmatchedReceipts=[],unknownHistoricalCoverage=false}={}){
    if(!Array.isArray(events)||!key(workoutId)||!Array.isArray(unmatchedReceipts)||typeof unknownHistoricalCoverage!=='boolean')
        return {status:'pr_notifications_unresolved',reason:'INVALID_PR_NOTIFICATION_INPUT'};
    const unknown=unknownHistoricalCoverage||unmatchedReceipts.some(r=>!['lb','kg'].includes(r?.unit)||
        !['exerciseId','gymId','equipmentInstanceId','attachmentId'].every(k=>key(r.identity?.[k])));
    const incomplete=new Set(unknown?[]:unmatchedReceipts.map(scope));
    const groups=new Map(),withheld=[];
    for(const e of events.filter(e=>e.workoutId===workoutId)){
        if(unknown||incomplete.has(e.scope)){withheld.push(e.id);continue;}
        const id=JSON.stringify([e.scope,workoutId]);
        const g=groups.get(id)??{id,scope:e.scope,workoutId,completedAt:e.completedAt,metrics:[]};
        g.metrics.push({eventId:e.id,metric:e.metric,value:e.value,previous:e.previous});
        groups.set(id,g);
    }
    return {status:'pr_notifications_ready',notifications:[...groups.values()],
        withheldEventIds:withheld,coverage:unknown?'unknown_legacy_scope':incomplete.size?'partial_scope_coverage':'available_replay_history'};
}

// Archived/raw workouts have not been independently replayed. Keep their
// presence distinct from verified new records and scoped receipt-only
// history. Unknown coverage cannot establish an all-time personal best.
export function referenceOnlyHistoryCoverage(workspace){
    const known=new Set((workspace.finishedWorkouts??[]).map(w=>w.workoutId));
    const receiptOnly=new Set((workspace.coachingReceipts??[]).filter(r=>!known.has(r.workoutId)).map(r=>r.workoutId));
    const history=workspace.history??[];
    const raw=Array.isArray(history)?history.filter(r=>!known.has(r?.workoutId??r?.id)&&!receiptOnly.has(r?.workoutId??r?.id)).length:null;
    const stage=workspace.legacyLibraryStage,count=stage?.inventory?.history?.total;
    const archived=stage===undefined?0:Number.isSafeInteger(count)&&count>=0?count:null;
    // Counts may overlap after a reviewed import; never claim an exact
    // deduplicated lifetime total when the identities are not comparable.
    return {rawRecords:raw,archivedRecords:archived,unknown:raw===null||raw>0||archived===null||archived>0};
}
