// Shared read-only exercise discovery and recorded trend projection.
// No engine mutations, guessed inventory or cross-machine/unit comparisons.
const normalize=v=>String(v??'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const synonyms={db:['dumbbell'],bb:['barbell'],lat:['lats','pulldown'],lats:['lat','pulldown'],delts:['deltoid','shoulder','delt'],
    shoulders:['shoulder','delts','delt'],quads:['quadriceps'],hams:['hamstrings'],abs:['core','abdominal'],flye:['fly'],pulldowns:['pulldown']};
const field=(v)=>normalize(Array.isArray(v)?v.flat(Infinity).join(' '):v);
const contains=(hay,t)=>hay.split(' ').some(w=>w===t||w.startsWith(t));
export function rankExercises(catalog,query){
    const q=normalize(query),terms=q.split(' ').filter(Boolean),seen=new Set(),results=[];
    for(const e of catalog??[]){
        if(typeof e?.id!=='string'||typeof e.name!=='string'||seen.has(e.id))continue;
        seen.add(e.id);
        const name=normalize(e.name),id=normalize(e.id),aliases=field(e.aliases),
            primary=normalize(Object.entries(e.muscles??{}).filter(([,m])=>m?.role==='primary'||m?.credit===1).map(([m])=>m).join(' ')),
            other=normalize([e.movementFamily,e.legacyPart,e.legacySubregion,...Object.keys(e.muscles??{}),
                ...[e.equipment,e.equipmentAlternatives].flat(Infinity)].filter(Boolean).join(' '));
        let score=0;
        if(q&&name===q)score+=500;
        else if(q&&name.startsWith(q))score+=180;
        else if(q&&name.includes(q))score+=100;
        let valid=true;
        for(const t of terms){
            const variants=[t,...(Object.hasOwn(synonyms,t)?synonyms[t]:[])];
            const weight=Math.max(0,...variants.map(a=>contains(name,a)?20:contains(id,a)||contains(aliases,a)?16:
                contains(primary,a)?12:contains(other,a)?5:0));
            if(!weight){valid=false;break;}score+=weight;
        }
        if(valid)results.push({e,score});
    }
    return results.sort((a,b)=>b.score-a.score||a.e.name.localeCompare(b.e.name)||a.e.id.localeCompare(b.e.id)).map(x=>x.e);
}
export function recordedRowScope(row){
    if(row?.kind!=='working'||row.status!=='performed'||!row.actual)return null;
    return exactLoadScope(row.identity,row.actual.unit);
}
export function exactLoadScope(identity,u){
    const r=identity??{};
    const fields=[r.exerciseId,r.gymId,r.equipmentInstanceId,r.attachmentId,u];
    if(!fields.every(x=>typeof x==='string'&&x.length)||!['lb','kg'].includes(u))return null;
    return JSON.stringify(fields);
}
export function recordedScopeTrends(workouts,eligible=()=>true){
    const scopes=new Map();
    for(const w of workouts??[]){
        if(typeof w?.workoutId!=='string'||!Number.isFinite(w.finishedAt))continue;
        for(const r of w.rows??[]){
            const scope=recordedRowScope(r);
            if(!scope||!eligible(r.identity.exerciseId))continue;
            const {load,reps}=r.actual;
            if(!Number.isFinite(load)||load<=0||!Number.isSafeInteger(reps)||reps<1||reps>10)continue;
            const value=reps===1?load:load*(30+reps)/30;
            if(!scopes.has(scope)){const [exerciseId,gymId,equipmentInstanceId,attachmentId,unit]=JSON.parse(scope);
                scopes.set(scope,{scope,exerciseId,gymId,equipmentInstanceId,attachmentId,unit,byWorkout:new Map()});}
            const by=scopes.get(scope).byWorkout,old=by.get(w.workoutId);
            if(!old||old.value<value)by.set(w.workoutId,{workoutId:w.workoutId,at:w.finishedAt,value});
        }
    }
    return [...scopes.values()].map(({byWorkout,...s})=>({...s,points:[...byWorkout.values()].sort((a,b)=>a.at-b.at||a.workoutId.localeCompare(b.workoutId))}))
        .sort((a,b)=>b.points.length-a.points.length||b.points.at(-1).at-a.points.at(-1).at||a.scope.localeCompare(b.scope));
}

// Use local civil days, not elapsed 24-hour subtraction across DST boundaries.
export function civilMonday(timestamp){
    if(!Number.isFinite(timestamp))return null;
    const d=new Date(timestamp);
    if(!Number.isFinite(d.getTime()))return null;
    d.setDate(d.getDate()-((d.getDay()+6)%7));
    d.setHours(0,0,0,0);
    return d.getTime();
}
// Collect a complete history at a single caller-supplied revision. A stale
// response is returned unchanged so the caller can retry the entire snapshot.
// Never publish partial, duplicate, or non-advancing pagination.
export async function readCompleteScopedHistory(readPage,{limit=50,isCurrent=()=>true,workspaceRevision,filter}={}){
    const workouts=[],seen=new Set();
    const refuse=reason=>({status:'history_unavailable',reason});
    const normalized=f=>JSON.stringify(Object.entries(f??{}).filter(([,v])=>v!=='').sort(([a],[b])=>a.localeCompare(b)));
    if(!Number.isSafeInteger(limit)||limit<1||limit>50)return refuse('HISTORY_PAGE_INVALID');
    let offset=0,source=null;
    while(isCurrent()){
        const p=await readPage(offset,limit);
        if(!isCurrent())break;
        if(p?.status!=='training_history_ready')return p??refuse('HISTORY_RESPONSE_MISSING');
        if(!Number.isSafeInteger(p.workspaceRevision)||p.workspaceRevision<0||
            typeof p.historySnapshot!=='string'||!p.historySnapshot||
            !p.filter||typeof p.filter!=='object'||Array.isArray(p.filter)||
            (workspaceRevision!==undefined&&p.workspaceRevision!==workspaceRevision)||
            (filter!==undefined&&normalized(p.filter)!==normalized(filter)))
            return refuse('HISTORY_PAGE_SOURCE_MISMATCH');
        const identity=JSON.stringify([p.workspaceRevision,p.historySnapshot,normalized(p.filter),p.timeZone,p.total]);
        if(source!==null&&source!==identity)return refuse('HISTORY_PAGE_SOURCE_MISMATCH');
        source=identity;
        if(!Number.isSafeInteger(p.total)||p.total<0||p.offset!==offset||p.limit!==limit||
            !Array.isArray(p.workouts)||typeof p.hasMore!=='boolean'||
            p.workouts.length!==Math.min(limit,Math.max(0,p.total-offset))||
            p.hasMore!==(offset+p.workouts.length<p.total))
            return refuse('HISTORY_PAGE_INVALID');
        for(const w of p.workouts){
            if(typeof w?.workoutId!=='string'||!w.workoutId||seen.has(w.workoutId))
                return refuse('HISTORY_PAGE_DUPLICATE_OR_INVALID_ID');
            seen.add(w.workoutId);workouts.push(w);
        }
        if(!p.hasMore)return {status:'training_history_ready',workouts,hasMore:false,workspaceRevision:p.workspaceRevision,
            historySnapshot:p.historySnapshot,total:p.total,filter:structuredClone(p.filter)};
        offset+=p.workouts.length;
    }
    return refuse('HISTORY_READ_SUPERSEDED');
}

// The logger may contain performed rows on earlier equipment and pending rows
// on its replacement. Do not compare those as one strength series.
export function loggerWorkingScope(rows){
    const working=(rows??[]).filter(r=>r.kind==='working'&&r.status!=='skipped');
    if(!working.length)return null;
    const scopes=working.map(r=>exactLoadScope(r.identity,r.status==='performed'?r.actual?.unit:(r.target??r.issuedTarget)?.unit));
    return scopes[0]&&scopes.every(s=>s===scopes[0])?scopes[0]:null;
}
export function loggerScopedHistory(history,scope,limit=4){
    if(!scope)return {best:null,sessions:[]};
    let best=null;const sessions=[];
    for(const w of history?.workouts??[]){
        for(const e of w.recapEvidence?.strength??[]){
            if(e.scope===scope&&Number.isFinite(e.estimated1RM)&&e.estimated1RM>0)
                best=Math.max(best??0,e.estimated1RM/100);
        }
        if(sessions.length<limit){
            const rows=(w.rows??[]).filter(r=>recordedRowScope(r)===scope);
            if(rows.length)sessions.push({at:w.finishedAt,rows});
        }
    }
    // A bounded recent page is not sufficient to claim an all-time record.
    return {best:history?.hasMore===false?best:null,sessions};
}

// Reconcile all replayed visits against the dashboard's exact scope, count
// and recent authoritative sample. Never reconstruct e1RM from raw rows.
export function completeLiftStrengthEvidence(history,dashboard,scope){
    const fail=reason=>({status:'history_unavailable',reason});
    if(history?.status!=='training_history_ready'||history.hasMore!==false||
        dashboard?.status!=='performance_dashboard_ready'||dashboard.selected?.id!==scope||
        !history.historySnapshot||history.historySnapshot!==dashboard.historySnapshot||
        history.workspaceRevision!==dashboard.workspaceRevision)
        return fail('LIFT_STRENGTH_SOURCE_MISMATCH');
    if(!Array.isArray(history.workouts)||!Array.isArray(dashboard.strengthEvidence)||
        !Number.isSafeInteger(dashboard.strengthEvidenceTotal)||dashboard.strengthEvidenceTotal<0)
        return fail('LIFT_STRENGTH_COVERAGE_REQUIRED');
    const points=[],seen=new Set();
    for(const w of history.workouts){
        if(typeof w?.workoutId!=='string'||seen.has(w.workoutId)||!Number.isSafeInteger(w.finishedAt)||
            w.recapEvidence?.strengthAvailable!==true||!Array.isArray(w.recapEvidence.strength))
            return fail('LIFT_STRENGTH_VISIT_UNAVAILABLE');
        seen.add(w.workoutId);
        const matches=w.recapEvidence.strength.filter(e=>e.scope===scope);
        if(matches.length>1||matches.some(e=>!Number.isSafeInteger(e.estimated1RM)||e.estimated1RM<=0))
            return fail('LIFT_STRENGTH_VISIT_UNAVAILABLE');
        if(matches.length)points.push({scope,workoutId:w.workoutId,completedAt:w.finishedAt,estimated1RM:matches[0].estimated1RM});
    }
    const byId=new Map(points.map(p=>[p.workoutId,p]));
    const sample=dashboard.strengthEvidence,sampleIds=new Set(sample.map(e=>e.workoutId));
    if(points.length!==dashboard.strengthEvidenceTotal||sample.length!==Math.min(30,points.length)||sampleIds.size!==sample.length||
        sample.some(e=>{const p=byId.get(e.workoutId);return !p||e.scope!==scope||e.completedAt!==p.completedAt||e.estimated1RM!==p.estimated1RM;}))
        return fail('LIFT_STRENGTH_COVERAGE_REQUIRED');
    return {status:'lift_strength_evidence_ready',points:points.sort((a,b)=>a.completedAt-b.completedAt||a.workoutId.localeCompare(b.workoutId))};
}

// Complete, exact replay history only. Actual logged sets are retained even
// when a receipt excludes them from performance; never derive a record from
// a raw row. Metrics are in hundredths of the recorded unit.
export function discoveryScopeHistory(history,workspaceRevision){
    const fail=()=>({status:'discovery_history_unavailable',scopes:new Map()});
    if(history?.status!=='training_history_ready'||history.workspaceRevision!==workspaceRevision||history.hasMore!==false||
        !history.historySnapshot||history.total!==history.workouts?.length||Object.values(history.filter??{}).some(Boolean))return fail();
    const scopes=new Map(),seen=new Set();
    const positive=n=>Number.isSafeInteger(n)&&n>0;
    for(const w of history.workouts){
        if(typeof w.workoutId!=='string'||seen.has(w.workoutId)||!Number.isSafeInteger(w.finishedAt)||!Array.isArray(w.rows))return fail();
        seen.add(w.workoutId);
        const per=new Map();
        for(const r of w.rows){const key=recordedRowScope(r);if(!key)continue;
            if(!Number.isFinite(r.actual.load)||r.actual.load<0||!positive(r.actual.reps))return fail();
            const list=per.get(key)??[];list.push(structuredClone(r.actual));per.set(key,list);}
        const evidence=w.recapEvidence,metrics=new Map();
        if(evidence?.strengthAvailable!==true||!Array.isArray(evidence.scopeMetrics)||!Array.isArray(evidence.strength))return fail();
        for(const entry of evidence.scopeMetrics){
            if(!per.has(entry.scope)||metrics.has(entry.scope)||![entry.heaviestLoad,entry.estimated1RM].every(n=>n===null||positive(n))||
                !Array.isArray(entry.loadAtReps)||new Set(entry.loadAtReps.map(x=>x.reps)).size!==entry.loadAtReps.length||
                entry.loadAtReps.some(x=>!positive(x.reps)||!positive(x.load)||x.load>entry.heaviestLoad))return fail();
            const points=evidence.strength.filter(x=>x.scope===entry.scope);
            if(points.length!==(entry.estimated1RM===null?0:1)||points.some(x=>x.estimated1RM!==entry.estimated1RM))return fail();
            const best=entry.loadAtReps.filter(x=>x.reps<=10).map(x=>({...x,value:x.reps===1?x.load:Math.round(x.load*(30+x.reps)/30)}))
                .sort((a,b)=>b.value-a.value||b.load-a.load||a.reps-b.reps)[0];
            if((best?.value??null)!==entry.estimated1RM)return fail();
            metrics.set(entry.scope,{heaviest:entry.heaviestLoad===null?null:entry.heaviestLoad/100,estimate:entry.estimated1RM===null?null:entry.estimated1RM/100,
                bestSet:best?{load:best.load/100,reps:best.reps}:null});
        }
        if(evidence.strength.some(x=>!metrics.has(x.scope)))return fail();
        for(const [key,sets] of per){
            const [exerciseId,gymId,equipmentInstanceId,attachmentId,unit]=JSON.parse(key);
            if(!scopes.has(key))scopes.set(key,{exerciseId,gymId,equipmentInstanceId,attachmentId,unit,sessions:[]});
            scopes.get(key).sessions.push({workoutId:w.workoutId,at:w.finishedAt,sets,...(metrics.get(key)??{heaviest:null,estimate:null,bestSet:null})});
        }
    }
    for(const s of scopes.values())s.sessions.sort((a,b)=>b.at-a.at||a.workoutId.localeCompare(b.workoutId));
    return {status:'discovery_history_ready',scopes};
}
