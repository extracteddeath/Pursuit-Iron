// Personal strength dashboard derived from the same replay-based PR
// authority as the workout screen. No normative percentile or competition
// certification, no automatic prescriptions or implied requirement to deadlift.
const categories={bench:['barbell_bench'],squat:['back_squat'],
    deadlift:['conventional_deadlift','sumo_deadlift']};
const fail=reason=>({status:'strength_profile_unresolved',reason});
const validRecord=r=>r&&Number.isSafeInteger(r.value)&&r.value>0&&
    typeof r.workoutId==='string'&&Number.isSafeInteger(r.completedAt)&&r.completedAt>0;
const convert=(n,from,to)=>from===to?n:from==='kg'?n/0.45359237:n*0.45359237;
const round=n=>Math.round(n*100)/100;
function parseScope(s){
    try{
        const a=JSON.parse(s);
        if(!Array.isArray(a)||a.length!==5||a.some(v=>typeof v!=='string'||!v)||!['lb','kg'].includes(a[4]))return null;
        const [exerciseId,gymId,equipmentInstanceId,attachmentId,unit]=a;
        return {exerciseId,gymId,equipmentInstanceId,attachmentId,unit};
    }catch{return null;}
}
export function projectStrengthProfile(performance,{selections={},displayUnit='lb',bodyWeight}={}){
    if(performance?.status!=='performance_review'||!performance.records||
        !['lb','kg'].includes(displayUnit)||!selections||typeof selections!=='object'||Array.isArray(selections)||
        Object.keys(selections).some(k=>!Object.hasOwn(categories,k))||
        (bodyWeight!==undefined&&(!['lb','kg'].includes(bodyWeight?.unit)||
            typeof bodyWeight.value!=='number'||!Number.isFinite(bodyWeight.value)||bodyWeight.value<=0)))
        return fail('INVALID_STRENGTH_PROFILE_REQUEST');
    const choices={bench:[],squat:[],deadlift:[]};
    for(const [scope,records] of Object.entries(performance.records)){
        const identity=parseScope(scope);
        if(!identity)return fail('INVALID_RECORD_SCOPE');
        const category=Object.keys(categories).find(k=>categories[k].includes(identity.exerciseId));
        if(!category)continue;
        const actual=records['loadAtReps:1']??null,estimate=records.estimated1RM??null;
        if((actual&&!validRecord(actual))||(estimate&&!validRecord(estimate)))return fail('INVALID_STRENGTH_RECORD');
        if(actual||estimate)choices[category].push({scope,identity,actual,estimate});
    }
    const selected={};
    for(const category of Object.keys(categories)){
        const pick=selections[category];
        if(pick!==undefined&&pick!==null&&!choices[category].some(x=>x.scope===pick))
            return fail('SELECTED_STRENGTH_SCOPE_UNAVAILABLE');
        // Even a single available scope needs explicit selection. A user
        // must be able to keep two gyms/machines separate in this dashboard.
        selected[category]=pick?choices[category].find(x=>x.scope===pick):null;
    }
    const body=bodyWeight?convert(bodyWeight.value,bodyWeight.unit,displayUnit):null;
    const lifts=Object.fromEntries(Object.entries(selected).map(([category,row])=>{
        const value=record=>record?{load:round(convert(record.value/100,row.identity.unit,displayUnit)),
            workoutId:record.workoutId,completedAt:record.completedAt}:null;
        const actual=value(row?.actual),estimated=value(row?.estimate);
        return [category,{scope:row?.scope??null,actualSingle:actual,estimated1RM:estimated,
            actualBodyweightMultiple:actual&&body?round(actual.load/body):null,
            estimatedBodyweightMultiple:estimated&&body?round(estimated.load/body):null}];
    }));
    const sum=(keys,kind)=>{
        const rows=keys.map(k=>selected[k]);
        if(rows.some(r=>!r?.[kind]))return null;
        // Compare unrounded physical total, not display-rounded components.
        return rows.reduce((n,r)=>n+convert(r[kind].value/100,r.identity.unit,'lb'),0);
    };
    const pair=['bench','squat'],three=[...pair,'deadlift'];
    const totals=keys=>Object.fromEntries(['actual','estimate'].map(kind=>{
        const lb=sum(keys,kind);
        return [kind,lb===null?null:round(convert(lb,'lb',displayUnit))];
    }));
    const actual=sum(three,'actual'),estimated=sum(three,'estimate');
    return {status:'strength_profile_ready',displayUnit,choices,lifts,
        benchSquatTotal:totals(pair),threeLiftTotal:totals(three),
        thousandPoundClub:{targetLb:1000,actualReached:actual===null?null:actual>=1000,
            estimatedReached:estimated===null?null:estimated>=1000,
            actualProgress:actual===null?null:round(actual/10),
            estimatedProgress:estimated===null?null:round(estimated/10),
            missingActualLifts:three.filter(k=>!selected[k]?.actual),
            missingEstimatedLifts:three.filter(k=>!selected[k]?.estimate)},
        historyCoverage:performance.historyCoverage??{scope:'available_replay_history'},
        combinedBestLiftsNotCompetitionTotal:true,estimateMethod:'Epley from performed reps 1–10',
        mayAutoApply:false};
}
