// Offline strength benchmark feature. Historical Pursuit threshold tables
// are retained as a versioned heuristic, not population percentiles or
// verified competition standards. No prescriptions are produced.
const STANDARDS = {
    "bb-bench": [0.5, 0.75, 1.0, 1.5, 2.0], "inc-bb-bench": [0.4, 0.6, 0.85, 1.25, 1.6], "low-inc-bb-bench": [0.4, 0.6, 0.85, 1.25, 1.6], "high-inc-bb-bench": [0.35, 0.56, 0.75, 1.1, 1.45], "smith-bench": [0.5, 0.75, 1.0, 1.45, 1.9],
    "back-squat": [0.75, 1.25, 1.5, 2.25, 2.75], "front-squat": [0.6, 1.0, 1.3, 1.85, 2.25],
    "deadlift": [1.0, 1.5, 2.0, 2.5, 3.0], "sumo-dl": [1.0, 1.5, 2.0, 2.5, 3.0],
    "ohp": [0.35, 0.56, 0.8, 1.1, 1.4], "bb-row": [0.5, 0.75, 1.0, 1.35, 1.7], "cgbp": [0.45, 0.7, 0.95, 1.4, 1.85],
    "bb-curl": [0.2, 0.35, 0.5, 0.65, 0.85], "ez-curl": [0.2, 0.35, 0.5, 0.65, 0.85], "hip-thrust": [1.0, 1.5, 2.0, 2.75, 3.5],
    "decline-bench": [0.5, 0.75, 1.0, 1.5, 2.0], "seated-ohp": [0.35, 0.56, 0.8, 1.1, 1.4], "pendlay-row": [0.5, 0.75, 1.0, 1.35, 1.7],
    "box-squat": [0.75, 1.25, 1.5, 2.25, 2.75], "stiff-deadlift": [0.9, 1.35, 1.8, 2.3, 2.8], "rack-pull": [1.1, 1.6, 2.1, 2.7, 3.2]
};
const SCORE_PATTERN = {
    "bb-bench": "push", "inc-bb-bench": "push", "low-inc-bb-bench": "push", "high-inc-bb-bench": "push", "smith-bench": "push", "decline-bench": "push",
    "ohp": "push", "seated-ohp": "push", "cgbp": "push",
    "bb-row": "pull", "pendlay-row": "pull", "bb-curl": "pull", "ez-curl": "pull",
    "back-squat": "squat", "front-squat": "squat", "box-squat": "squat",
    "deadlift": "hinge", "sumo-dl": "hinge", "stiff-deadlift": "hinge", "rack-pull": "hinge", "hip-thrust": "hinge"
};
const SCORE_EQUIV = {
    "db-bench": { to: "bb-bench", k: 2.3 }, "inc-db-press": { to: "inc-bb-bench", k: 2.3 },
    "decline-db-press": { to: "decline-bench", k: 2.3 },
    "db-shoulder": { to: "ohp", k: 2.2 }, "seated-db-press": { to: "seated-ohp", k: 2.2 },
    "arnold": { to: "ohp", k: 2.1 },
    "db-row": { to: "bb-row", k: 1.8 }, "inc-db-row": { to: "bb-row", k: 1.9 }, "kroc-row": { to: "bb-row", k: 1.6 },
    "db-rdl": { to: "stiff-deadlift", k: 2.0 },
    "pullup": { to: "bb-row", k: 1.0, bw: true }, "chinup": { to: "bb-row", k: 1.0, bw: true },
    "dips-chest": { to: "bb-bench", k: 0.95, bw: true }
};
const levels=['Untrained','Beginner','Novice','Intermediate','Advanced','Elite'];
const aliases={barbell_bench:'bb-bench',back_squat:'back-squat',conventional_deadlift:'deadlift',
    sumo_deadlift:'sumo-dl',barbell_ohp:'ohp',barbell_row:'bb-row',hip_thrust:'hip-thrust',
    incline_db_press:'inc-db-press',one_arm_db_row:'db-row',db_rdl:'db-rdl'};
const unitOK=x=>['lb','kg'].includes(x);
const round=x=>Math.round(x*100)/100;
const convert=(x,from,to)=>from===to?x:from==='kg'?x/0.45359237:x*0.45359237;
const fail=reason=>({status:'strength_standards_unresolved',reason});
function ageFactor(a){
    if(a===undefined)return 1;
    return a<14?.80:a<17?.90:a<19?.96:a<=33?1:a<=39?.97:a<=44?.93:a<=49?.89:
        a<=54?.84:a<=59?.79:a<=64?.74:a<=69?.68:a<=74?.62:a<=79?.56:.50;
}
function scopeOf(scope){
    try{const a=JSON.parse(scope);if(!Array.isArray(a)||a.length!==5||a.some(x=>typeof x!=='string'||!x)||!unitOK(a[4]))return null;
        const [exerciseId,gymId,equipmentInstanceId,attachmentId,unit]=a;
        return {exerciseId,gymId,equipmentInstanceId,attachmentId,unit};
    }catch{return null;}
}
const recordOK=r=>r&&Number.isSafeInteger(r.value)&&r.value>0&&typeof r.workoutId==='string'&&
    Number.isSafeInteger(r.completedAt)&&r.completedAt>0;
const continuous=x=>x.levelIndex+(x.levelIndex===5?0:x.within);
const percent=x=>Math.round(x*20);
const maturity=n=>Math.max(0,Math.min(1,(n-1)/4));
const weightedMean=(rows,value,weight)=>{
    const total=rows.reduce((n,r)=>n+weight(r),0);
    return !rows.length?null:total>0?rows.reduce((n,r)=>n+value(r)*weight(r),0)/total:
        rows.reduce((n,r)=>n+value(r),0)/rows.length;
};
export function projectStrengthStandards(performance,options={}){
    const {bodyWeight,reference,age,selections={},equivalentScopes=[],displayUnit='lb'}=options;
    if(performance?.status!=='performance_review'||!performance.records||!bodyWeight||!unitOK(bodyWeight.unit)||
        typeof bodyWeight.value!=='number'||!Number.isFinite(bodyWeight.value)||bodyWeight.value<=0||
        !['male','female','unadjusted'].includes(reference)||!unitOK(displayUnit)||
        (age!==undefined&&(!Number.isInteger(age)||age<13||age>120))||
        !selections||typeof selections!=='object'||Array.isArray(selections)||
        !Array.isArray(equivalentScopes)||new Set(equivalentScopes).size!==equivalentScopes.length)
        return fail('INVALID_STRENGTH_STANDARDS_REQUEST');
    const body=convert(bodyWeight.value,bodyWeight.unit,displayUnit),factor=(reference==='female'?.72:1)*ageFactor(age);
    const choices={},unavailable=[];
    for(const [scope,records] of Object.entries(performance.records)){
        const identity=scopeOf(scope);
        if(!identity)return fail('INVALID_STRENGTH_RECORD_SCOPE');
        const id=Object.hasOwn(aliases,identity.exerciseId)?aliases[identity.exerciseId]:identity.exerciseId;
        const eq=Object.hasOwn(SCORE_EQUIV,id)?SCORE_EQUIV[id]:null,direct=Object.hasOwn(STANDARDS,id);
        if(!direct&&!eq)continue;
        const r=records.estimated1RM;
        if(!r)continue;
        if(!recordOK(r))return fail('INVALID_STRENGTH_RECORD');
        // Bodyweight PR estimates in the existing authority estimate external
        // load only. Do not silently add today's mass to a historical e1RM.
        if(eq?.bw){unavailable.push({scope,reason:'HISTORICAL_BODYWEIGHT_AND_LOAD_CONVENTION_REQUIRED'});continue;}
        const referenceId=direct?id:eq.to;
        if(!Object.hasOwn(STANDARDS,referenceId))return fail('UNKNOWN_STRENGTH_REFERENCE');
        const sourceLoad=convert(r.value/100,identity.unit,displayUnit);
        const comparableLoad=direct?sourceLoad:sourceLoad*eq.k;
        const thresholds=STANDARDS[referenceId].map(x=>x*factor*body);
        const index=thresholds.filter(t=>comparableLoad>=t).length,low=index?thresholds[index-1]:0;
        const within=index===5?1:Math.max(0,Math.min(1,(comparableLoad-low)/(thresholds[index]-low)));
        const choice={scope,identity,referenceId,pattern:SCORE_PATTERN[referenceId],sourceLoad:round(sourceLoad),
            benchmarkLoad:round(comparableLoad),estimated1RM:true,crossExerciseEstimate:!direct,
            equivalentMultiplier:direct?null:eq.k,levelIndex:index,level:levels[index],within,
            thresholds:thresholds.map(t=>round(direct?t:t/eq.k)),unit:displayUnit,
            nextMilestone:index===5?null:{load:Math.ceil(direct?thresholds[index]:thresholds[index]/eq.k),level:levels[index+1]},
            provenance:{workoutId:r.workoutId,completedAt:r.completedAt,recordValue:r.value,recordUnit:identity.unit}};
        (choices[id]??=[]).push(choice);
    }
    const selected=[];
    for(const [id,scope] of Object.entries(selections)){
        if(scope===null)continue;
        const row=choices[id]?.find(x=>x.scope===scope);
        if(!row)return fail('SELECTED_STRENGTH_STANDARD_SCOPE_UNAVAILABLE');
        // Conversions from per-hand dumbbell loads are optional; do not
        // infer how an old log stored paired weight.
        if(row.crossExerciseEstimate&&!equivalentScopes.includes(scope))return fail('EXPLICIT_EQUIVALENCE_LOAD_CONVENTION_REQUIRED');
        selected.push(row);
    }
    if(equivalentScopes.some(scope=>!Object.values(choices).flat().some(r=>r.scope===scope&&r.crossExerciseEstimate)))
        return fail('UNKNOWN_EQUIVALENCE_SCOPE');
    const evidence=performance.strengthEvidence;
    if(evidence!==undefined&&(!Array.isArray(evidence)||evidence.some(r=>!scopeOf(r.scope)||
        typeof r.workoutId!=='string'||!r.workoutId||!Number.isSafeInteger(r.completedAt)||r.completedAt<=0||
        !Number.isSafeInteger(r.estimated1RM)||r.estimated1RM<=0)||
        new Set(evidence.map(r=>JSON.stringify([r.scope,r.workoutId]))).size!==evidence.length))
        return fail('INVALID_STRENGTH_MATURITY_EVIDENCE');
    const byScope=new Map(),patternSessions=new Map();
    for(const r of evidence??[]){const list=byScope.get(r.scope)??[];list.push(r);byScope.set(r.scope,list);}
    if(evidence!==undefined)for(const row of selected){
        const history=byScope.get(row.scope)??[];
        if(!history.some(r=>r.workoutId===row.provenance.workoutId&&r.completedAt===row.provenance.completedAt&&r.estimated1RM===row.provenance.recordValue)||
            history.reduce((n,r)=>Math.max(n,r.estimated1RM),0)!==row.provenance.recordValue)return fail('STRENGTH_MATURITY_RECORD_MISMATCH');
        row.sessionCount=history.length;row.maturityWeight=maturity(history.length);
        const sessions=patternSessions.get(row.pattern)??new Set();for(const r of history)sessions.add(r.workoutId);patternSessions.set(row.pattern,sessions);
    }
    const byPattern={};
    for(const row of selected){
        const before=byPattern[row.pattern];
        if(!before||before.crossExerciseEstimate&&!row.crossExerciseEstimate||
            before.crossExerciseEstimate===row.crossExerciseEstimate&&continuous(row)>continuous(before))
            byPattern[row.pattern]=row;
    }
    const patterns=Object.entries(byPattern).map(([pattern,row])=>({pattern,score:percent(continuous(row)),scope:row.scope,
        level:row.level,crossExerciseEstimate:row.crossExerciseEstimate,
        ...(evidence!==undefined?{sessionCount:patternSessions.get(pattern).size,maturityWeight:maturity(patternSessions.get(pattern).size)}:{})}));
    // This first projection is an explicitly selected snapshot, not the
    // old maturity-weighted time series. No invented missing patterns.
    const patternMean=weightedMean(patterns,r=>r.score,r=>r.maturityWeight??1);
    const liftMean=weightedMean(selected,r=>continuous(r)*20,r=>r.maturityWeight??1);
    const overall=patterns.length?Math.round(.7*patternMean+.3*liftMean):null;
    return {status:'strength_standards_ready',policyVersion:'pursuit-legacy-heuristic-v1',displayUnit,reference,
        age:age??null,choices,selected,unavailable,patterns,overall,
        overallLevel:overall===null?null:levels[Math.min(5,Math.floor(overall/20))],
        missingPatterns:['push','pull','squat','hinge'].filter(k=>!byPattern[k]),
        historyCoverage:performance.historyCoverage??{scope:'available_replay_history'},
        normativePercentile:false,competitionStandard:false,estimatedSnapshot:true,
        weighting:evidence===undefined?'selected_snapshot_70_pattern_30_lift':'replayed_maturity_70_pattern_30_lift',mayAutoApply:false};
}

// Fixed selected roster and current replay-derived maturity weights.
// Recompute all prior bests without future observations. Current body
// mass/reference are fixed across the line; this is training-only change,
// not a historical bodyweight-adjusted score or a population percentile.
export function projectStrengthStandardsTrend(performance,options={}){
    const view=projectStrengthStandards(performance,options);
    if(view.status!=='strength_standards_ready')return view;
    if(!Array.isArray(performance.strengthEvidence))return fail('REPLAYED_STRENGTH_EVIDENCE_REQUIRED');
    if(!view.selected.length)return {status:'strength_standards_trend_ready',points:[],
        reason:'SELECT_STRENGTH_SCOPES',fixedBodyweight:true,mayAutoApply:false};
    const selected=new Map(view.selected.map(r=>[r.scope,r]));
    const evidence=performance.strengthEvidence.filter(r=>selected.has(r.scope))
        .sort((a,b)=>a.completedAt-b.completedAt||a.workoutId.localeCompare(b.workoutId)||a.scope.localeCompare(b.scope));
    const patternWeights=new Map(view.patterns.map(r=>[r.pattern,r.maturityWeight]));
    const factor=(options.reference==='female'?.72:1)*ageFactor(options.age);
    const body=convert(options.bodyWeight.value,options.bodyWeight.unit,view.displayUnit);
    const ladders=new Map(view.selected.map(r=>[r.scope,STANDARDS[r.referenceId].map(x=>x*factor*body)]));
    const best=new Map(),points=[];
    let i=0;
    while(i<evidence.length){
        const at=evidence[i].completedAt,workoutIds=new Set();
        do{
            const r=evidence[i++];workoutIds.add(r.workoutId);
            best.set(r.scope,Math.max(best.get(r.scope)??0,r.estimated1RM));
        }while(i<evidence.length&&evidence[i].completedAt===at);
        if(best.size!==selected.size)continue; // no invented missing lifts
        const rows=[...selected.values()].map(row=>{
            const source=convert(best.get(row.scope)/100,row.identity.unit,view.displayUnit);
            const load=source*(row.equivalentMultiplier??1),ladder=ladders.get(row.scope);
            const index=ladder.filter(t=>load>=t).length,low=index?ladder[index-1]:0;
            const within=index===5?1:Math.max(0,Math.min(1,(load-low)/(ladder[index]-low)));
            return {...row,levelIndex:index,within};
        });
        const byPattern=new Map();
        for(const r of rows){
            const previous=byPattern.get(r.pattern);
            if(!previous||previous.crossExerciseEstimate&&!r.crossExerciseEstimate||
                previous.crossExerciseEstimate===r.crossExerciseEstimate&&continuous(r)>continuous(previous))
                byPattern.set(r.pattern,r);
        }
        const patterns=[...byPattern.values()].map(r=>({pattern:r.pattern,scope:r.scope,score:percent(continuous(r)),
            maturityWeight:patternWeights.get(r.pattern)}));
        const overall=Math.round(.7*weightedMean(patterns,r=>r.score,r=>r.maturityWeight)+
            .3*weightedMean(rows,r=>continuous(r)*20,r=>r.maturityWeight));
        points.push({at,workoutIds:[...workoutIds],overall,patterns:patterns.map(({maturityWeight,...r})=>r)});
    }
    return {status:'strength_standards_trend_ready',policyVersion:'fixed-selected-strength-trend-v1',
        fixedBodyweight:true,fixedMaturityWeights:true,fixedSelection:true,
        bodyWeight:structuredClone(options.bodyWeight),reference:options.reference,age:options.age??null,
        historyCoverage:view.historyCoverage,points,mayAutoApply:false};
}

// Explicit historical bodyweight comparison: hold historical lifts
// constant, change only bodyweight, then compare current observed bests.
// The date, mass and exact unit come from the caller's reviewed log.
export function projectStrengthScoreAttribution(performance,options={},historical={}){
    const now=projectStrengthStandards(performance,options);
    if(now.status!=='strength_standards_ready')return now;
    if(!Array.isArray(performance.strengthEvidence)||!Number.isSafeInteger(historical.at)||historical.at<=0||
        !historical.bodyWeight||!unitOK(historical.bodyWeight.unit)||
        typeof historical.bodyWeight.value!=='number'||!Number.isFinite(historical.bodyWeight.value)||historical.bodyWeight.value<=0)
        return fail('EXACT_HISTORICAL_BODYWEIGHT_EVIDENCE_REQUIRED');
    if(!now.selected.length)return fail('SELECT_STRENGTH_SCOPES');
    const selected=new Set(now.selected.map(r=>r.scope)),oldRecords={};
    const evidence=performance.strengthEvidence.filter(r=>selected.has(r.scope)&&r.completedAt<=historical.at)
        .sort((a,b)=>a.completedAt-b.completedAt||a.workoutId.localeCompare(b.workoutId));
    for(const r of evidence){
        const prior=oldRecords[r.scope]?.estimated1RM;
        if(!prior||r.estimated1RM>prior.value)oldRecords[r.scope]={estimated1RM:{value:r.estimated1RM,workoutId:r.workoutId,completedAt:r.completedAt}};
    }
    if(Object.keys(oldRecords).length!==selected.size)return fail('HISTORICAL_SELECTED_SCOPE_COVERAGE_REQUIRED');
    // Use current maturity weights for the decomposition, as in the
    // fixed-roster trend. Reuse snapshot projections without weighting
    // evidence, then compose with the same selected-scope weights.
    const compose=view=>{
        const liftWeights=new Map(now.selected.map(r=>[r.scope,r.maturityWeight]));
        const patternWeights=new Map(now.patterns.map(r=>[r.pattern,r.maturityWeight]));
        return Math.round(.7*weightedMean(view.patterns,r=>r.score,r=>patternWeights.get(r.pattern))+
            .3*weightedMean(view.selected,r=>continuous(r)*20,r=>liftWeights.get(r.scope)));
    };
    const past={status:'performance_review',records:oldRecords};
    const scopedOptions={...options,equivalentScopes:(options.equivalentScopes??[]).filter(scope=>selected.has(scope))};
    const then=projectStrengthStandards(past,{...scopedOptions,bodyWeight:historical.bodyWeight});
    const counter=projectStrengthStandards(past,scopedOptions);
    if(then.status!=='strength_standards_ready'||counter.status!=='strength_standards_ready')return fail('HISTORICAL_STRENGTH_PROJECTION_REQUIRED');
    const before=compose(then),sameLiftsNewMass=compose(counter),after=now.overall;
    return {status:'strength_score_attribution_ready',at:historical.at,scoreThen:before,scoreNow:after,
        total:after-before,fromBodyweight:sameLiftsNewMass-before,fromTraining:after-sameLiftsNewMass,
        bodyWeightThen:structuredClone(historical.bodyWeight),bodyWeightNow:structuredClone(options.bodyWeight),
        fixedSelection:true,fixedMaturityWeights:true,causalClaim:false,mayAutoApply:false};
}
