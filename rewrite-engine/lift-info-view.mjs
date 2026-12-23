// The exercise info sheet's data (Overview, Charts, History, About), read once
// for both apps: the web logger (ui-next adapters/Workout.js) and the Android
// app (shared-host liftInfo). Read-only. Every number comes from the engine for
// one exact equipment scope; see lift-info.mjs for what each one is.
import {liftInfoModel} from './lift-info.mjs';
import {loggerWorkingScope,readCompleteScopedHistory,completeLiftStrengthEvidence} from './discovery-trends.mjs';

const EMPTY={status:'info_ready',dash:null,hist:null,points:[],sd:null};

// The scope a lift is shown for: the working rows of the workout under way, or
// with no workout, the scope last trained with that exercise.
export async function liftInfoScope(session,{workspaceRevision,exerciseId,rows=null}){
    if(rows)return {scope:loggerWorkingScope(rows)};
    const all=await session.readPerformanceDashboard({workspaceRevision});
    if(all?.status!=='performance_dashboard_ready')return {failure:all};
    const mine=(all.scopes??[]).filter(s=>s.exerciseId===exerciseId);
    return {scope:mine.slice().sort((a,b)=>(b.lastVerifiedAt??0)-(a.lastVerifiedAt??0))[0]?.id??null};
}

// Returns the engine reads behind the sheet ({status:'info_ready', dash, hist,
// points, sd}) or the engine's own refusal. With no scope there is nothing
// recorded, so every read is skipped.
export async function readLiftInfoSources(session,{workspaceRevision,exerciseId,scope,displayUnit,isCurrent=()=>true}){
    if(!scope)return EMPTY;
    if(!isCurrent())return {status:'history_unavailable',reason:'HISTORY_READ_SUPERSEDED'};
    const dash=await session.readPerformanceDashboard({workspaceRevision,scope});
    if(dash?.reason==='PERFORMANCE_SCOPE_UNAVAILABLE')return EMPTY;
    if(dash?.status!=='performance_dashboard_ready')return dash;
    const filter={exerciseId,equipmentScope:scope};
    const hist=await readCompleteScopedHistory((offset,limit)=>session.readHistory({workspaceRevision,offset,limit,filter}),
        {isCurrent,workspaceRevision,filter});
    if(hist.status!=='training_history_ready')return hist;
    const ev=completeLiftStrengthEvidence(hist,dash,scope);
    const sd=await session.readStrengthDashboard({workspaceRevision,displayUnit});
    return {status:'info_ready',dash,hist,points:ev.status==='lift_strength_evidence_ready'?ev.points:dash.strengthEvidence??[],
        sd:sd?.status==='strength_dashboard_ready'?sd:null};
}

// The sheet's model from those reads: {status:'lift_info_ready', scope, model,
// hasRecords, labels}.
export function liftInfoFromSources(r,scope){
    if(r?.status!=='info_ready')return {status:'lift_info_unavailable',reason:r?.reason??'HISTORY_UNAVAILABLE'};
    return {status:'lift_info_ready',scope,model:liftInfoModel({workouts:r.hist?.workouts??[],scope,records:r.dash?.records??{},
        strengthPoints:r.points,standards:r.sd?.standards??null,bodyWeight:r.sd?.profile?.bodyWeight??null}),
        hasRecords:!!r.dash,labels:r.dash?.selected?.equipmentLabels??null};
}
