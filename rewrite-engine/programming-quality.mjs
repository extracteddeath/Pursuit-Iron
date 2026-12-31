// Shared post-projection metrics. No engine's stored summary or score is
// authoritative. Report axes independently: more sets are not always
// better, especially in recovery/peak. These are programming proxies,
// not evidence of greater real-world muscle growth or strength gains.
const sum=xs=>xs.reduce((a,b)=>a+b,0);
const ratio=(a,b)=>b?Math.round(1000*a/b)/1000:null;
const unique=xs=>[...new Set(xs)].sort();
const backRegions=['lats','upper_back'];
// Independently recompute the regional contribution from each executed row.
// Haiden's pick (Dec 30): the neutral-grip seated cable rows credit lats in
// full and the chest-supported machine row at half. Written out again here so
// this check stays independent of catalog-contract's copy.
const ROW_LATS={'seated-row':1,'close-cable-row':1,chest_supported_row:.5};
function regionCredit(ex,region){
    if(!ex)return 0;
    const f=ex.movementFamily,p=ex.legacyPart;
    if(region==='lats'&&Object.hasOwn(ROW_LATS,ex.id))return ROW_LATS[ex.id];
    if(region==='lats'){
        if(p==='upper_back')return .4;
        if(p==='lats'||f==='vertical_pull'||f==='shoulder_extension')return 1;
        return f==='horizontal_pull'?.4:0;
    }
    if(p==='lats')return f==='shoulder_extension'?0:.4;
    if(p==='upper_back'||f==='horizontal_pull')return 1;
    return f==='vertical_pull'?.4:0;
}
const directRegion=(ex,m)=>regionCredit(ex,m)===1&&ex?.muscles.back?.credit===1;

export function measureProgramming(weeks,{catalog,focus=[],intents,maximumMinutes,barbellCap,
    excluded=[],equipment,eligible,allowBodyweight=false,anchorsByPhase={}}){
    const defs=new Map(catalog.map(e=>[e.id,e]));
    const muscles=unique(catalog.flatMap(e=>Object.keys(e.muscles)));
    const weekly=weeks.map((w,i)=>{
        const days=w.days.map((d,index)=>{
            const rows=d.exercises,sets=sum(rows.map(e=>e.sets)),ids=rows.map(e=>e.id);
            return {index,intent:d.intent,sets,minutes:d.minutes,visits:rows.length,
                singleSetVisits:rows.filter(e=>e.sets===1).length,
                singleSetAccessoryVisits:rows.filter(e=>e.sets===1&&!e.role?.endsWith('_strength')).length,
                barbellVisits:rows.filter(e=>defs.get(e.id)?.flags?.barbell).length,
                unknown:unique(ids.filter(id=>!defs.has(id))),duplicates:unique(ids.filter((id,i)=>ids.indexOf(id)!==i)),
                excluded:unique(ids.filter(id=>excluded.includes(id))),
                unavailable:unique(ids.filter(id=>defs.has(id)&&!eligible(defs.get(id),new Set(equipment),allowBodyweight,new Set(excluded)))),
                invalidSets:rows.filter(e=>!Number.isInteger(e.sets)||e.sets<1).length,
                families:unique(ids.map(id=>defs.get(id)?.movementFamily).filter(Boolean))};
        });
        const rows=w.days.flatMap(d=>d.exercises),workingSets=sum(days.map(d=>d.sets));
        const direct=Object.fromEntries(muscles.map(m=>[m,sum(rows.map(e=>defs.get(e.id)?.muscles[m]?.credit===1?e.sets:0))]));
        const fractional=Object.fromEntries(muscles.map(m=>[m,Math.round(sum(rows.map(e=>e.sets*(defs.get(e.id)?.muscles[m]?.credit??0)))*1000)/1000]));
        const frequency=Object.fromEntries(muscles.map(m=>[m,w.days.filter(d=>d.exercises.some(e=>defs.get(e.id)?.muscles[m]?.credit===1)).length]));
        for(const m of backRegions){
            direct[m]=sum(rows.map(e=>directRegion(defs.get(e.id),m)?e.sets:0));
            fractional[m]=Math.round(sum(rows.map(e=>e.sets*regionCredit(defs.get(e.id),m)))*1000)/1000;
            frequency[m]=w.days.filter(d=>d.exercises.some(e=>directRegion(defs.get(e.id),m))).length;
        }
        const anchors=anchorsByPhase[w.phase]??[];
        // A peak runs its main lifts at their first-week count, then two sets
        // (Haiden's SekuFit plan, Dec 25 2026), on full-body days.
        let peakWeek=0;for(let k=i-1;k>=0&&weeks[k].phase==='peak';k--)peakWeek++;
        const fullPeak=w.phase==='peak'&&w.days.length>=4&&w.days.every(d=>d.intent==='full');
        const minimum=a=>w.phase==='peak'&&peakWeek>0?Math.min(a.minimumSets,2):a.minimumSets;
        // A peak's test week holds only the primary lifts' primers, each on
        // its own day (Dec 25 2026): its days are a subset, and other anchors rest.
        const primer=w.phase==='peak'&&peakWeek>0&&rows.length>0&&rows.every(e=>e.role==='primary_strength');
        const missingAnchors=primer?anchors.filter(a=>(a.role??'primary_strength')==='primary_strength'&&!rows.some(e=>e.id===a.id&&e.sets>=minimum(a))):
            anchors.filter(a=>!w.days[a.day]?.exercises.some(e=>e.id===a.id&&e.role?.endsWith('_strength')&&e.sets>=minimum(a)));
        const keys=unique(w.days.flatMap((d,j)=>d.exercises.map(e=>JSON.stringify([j,e.id]))));
        const previous=i?weeks[i-1]:null,old=previous?unique(previous.days.flatMap((d,j)=>d.exercises.map(e=>JSON.stringify([j,e.id])))):[];
        return {week:i+1,phase:w.phase,workingSets,direct,fractional,frequency,days,missingAnchors,
            scheduleMatches:fullPeak||primer||JSON.stringify(days.map(d=>d.intent))===JSON.stringify(intents),
            largestDayShare:ratio(Math.max(...days.map(d=>d.sets)),workingSets),
            daySetSpread:Math.max(...days.map(d=>d.sets))-Math.min(...days.map(d=>d.sets)),
            retainedVisits:previous?keys.filter(k=>old.includes(k)).length:null,
            predecessorVisits:previous?old.length:null};
    });
    const transitions=weekly.slice(1).flatMap((w,i)=>{
        const p=weekly[i];if(w.phase===p.phase)return [];
        return [{from:p.phase,to:w.phase,fromWeek:p.week,toWeek:w.week,
            workingSetRatio:ratio(w.workingSets,p.workingSets),
            focusDirectRatios:Object.fromEntries(focus.map(m=>[m,ratio(w.direct[m],p.direct[m])])),
            retainedVisitRatio:ratio(w.retainedVisits,w.predecessorVisits)}];
    });
    const days=weekly.flatMap(w=>w.days);
    return {weeks:weekly,transitions,summary:{
        weekCount:weekly.length,workingSets:sum(weekly.map(w=>w.workingSets)),
        singleSetVisits:sum(days.map(d=>d.singleSetVisits)),
        singleSetAccessoryVisits:sum(days.map(d=>d.singleSetAccessoryVisits)),
        invalidSetRows:sum(days.map(d=>d.invalidSets)),
        unknownVisits:sum(days.map(d=>d.unknown.length)),duplicateVisits:sum(days.map(d=>d.duplicates.length)),
        excludedVisits:sum(days.map(d=>d.excluded.length)),unavailableVisits:sum(days.map(d=>d.unavailable.length)),
        barbellCapViolations:days.filter(d=>d.barbellVisits>barbellCap).length,
        timeCapViolations:days.filter(d=>!Number.isFinite(d.minutes)||d.minutes>maximumMinutes+1e-6).length,
        emptySessions:days.filter(d=>d.sets===0).length,
        scheduleMismatchWeeks:weekly.filter(w=>!w.scheduleMatches).length,
        missingAnchorClaims:sum(weekly.map(w=>w.missingAnchors.length)),
        focusDirectTotals:Object.fromEntries(focus.map(m=>[m,sum(weekly.map(w=>w.direct[m]??0))])),
        focusFractionalTotals:Object.fromEntries(focus.map(m=>[m,sum(weekly.map(w=>w.fractional[m]??0))]))
    }};
}


// Evaluate both projections against the SAME predeclared phase bands.
// These are rewrite reference-policy targets, not an independent
// physiological gold standard. Dynamic predecessor floors are excluded
// here so the comparator cannot move the goalposts for either engine.
export function measureReferenceDose(measured,referenceWeeks){
    if(!Array.isArray(measured?.weeks)||!Array.isArray(referenceWeeks)||
        measured.weeks.length!==referenceWeeks.length||
        measured.weeks.some((w,i)=>w.phase!==referenceWeeks[i].phase))
        return {status:'incomparable',reason:'REFERENCE_PHASE_OR_WEEK_MISMATCH'};
    const observations=[];
    for(const [i,w] of measured.weeks.entries()){
        for(const t of referenceWeeks[i].targets){
            const [kind,muscle]=t.id.split('.');
            if(!['direct','fractional','region'].includes(kind))continue;
            const dose=w[kind==='region'?'fractional':kind][muscle];
            if(!Number.isFinite(dose))return {status:'incomparable',reason:'UNKNOWN_MUSCLE',muscle};
            const actual=Math.round(dose*1000);
            observations.push({week:i+1,phase:w.phase,id:t.id,actual,min:t.min,preferred:t.preferred,max:t.max,
                below:Math.max(0,t.min-actual),above:Math.max(0,actual-t.max),
                preferredShortfall:Math.max(0,t.preferred-actual)});
        }
    }
    const summarize=rows=>({checks:rows.length,belowMinimum:rows.filter(t=>t.below>0).length,
        aboveMaximum:rows.filter(t=>t.above>0).length,
        deficitMilliSets:sum(rows.map(t=>t.below)),excessMilliSets:sum(rows.map(t=>t.above)),
        preferredShortfallMilliSets:sum(rows.map(t=>t.preferredShortfall))});
    const byMuscle=Object.fromEntries(unique(observations.map(t=>t.id.split('.')[1])).map(m=>[m,{
        direct:summarize(observations.filter(t=>t.id==='direct.'+m)),
        fractional:summarize(observations.filter(t=>t.id==='fractional.'+m||t.id==='region.'+m)),
        directRange:[Math.min(...measured.weeks.map(w=>w.direct[m])),Math.max(...measured.weeks.map(w=>w.direct[m]))],
        fractionalRange:[Math.min(...measured.weeks.map(w=>w.fractional[m])),Math.max(...measured.weeks.map(w=>w.fractional[m]))],
        directFrequencyRange:[Math.min(...measured.weeks.map(w=>w.frequency[m])),Math.max(...measured.weeks.map(w=>w.frequency[m]))]
    }]));
    const byPhase=Object.fromEntries(unique(observations.map(t=>t.phase)).map(p=>[p,
        summarize(observations.filter(t=>t.phase===p))]));
    return {status:'measured',summary:summarize(observations),byMuscle,byPhase,
        violations:observations.filter(t=>t.below||t.above)};
}


// Compare prescription intent separately from working-set volume. Do
// not claim a predicted load, realized RIR or a strength gain from a
// rep band. Native top/backoff and percentage prescriptions are expanded
// per position rather than trusting their scalar summary.
const asBand=x=>Number.isInteger(x)?[x,x]:Array.isArray(x)&&x.length===2?x:null;
const validBand=(b,min,max)=>b&&b.every(n=>Number.isInteger(n)&&n>=min&&n<=max)&&b[0]<=b[1];
export function measurePrescriptions(weeks,catalog){
    const defs=new Map(catalog.map(e=>[e.id,e]));
    const invalid=[],weekly=[];
    for(const [i,w] of weeks.entries()){
        const sets=[],top=[];
        for(const [day,d] of w.days.entries())for(const e of d.exercises){
            const p=e.prescription??{},ex=defs.get(e.id);
            const rows=p.percentageProtocol?.rows??p.strengthScheme?.rows??Array.from({length:e.sets},()=>p);
            if(rows.length!==e.sets){
                invalid.push({week:i+1,day,id:e.id,reason:'PRESCRIPTION_SET_COUNT_MISMATCH'});continue;
            }
            for(const [position,r] of rows.entries()){
                const reps=asBand(r.reps),rir=asBand(r.rir);
                if(!validBand(reps,1,100)||!validBand(rir,0,10)||!Number.isFinite(p.restSeconds)||p.restSeconds<0){
                    invalid.push({week:i+1,day,id:e.id,position:position+1,reason:'INVALID_REP_RIR_OR_REST'});continue;
                }
                if(ex?.practicalReps&&(reps[0]<ex.practicalReps[0]||reps[1]>ex.practicalReps[1]))
                    invalid.push({week:i+1,day,id:e.id,position:position+1,reason:'OUTSIDE_CATALOG_REP_RANGE',reps,practical:ex.practicalReps});
                const row={id:e.id,day,position:position+1,role:e.role,reps,rir};
                sets.push(row);
                if(position===0&&e.role==='primary_strength')top.push(row);
            }
        }
        const average=(rows,k)=>rows.length?Math.round(sum(rows.map(r=>(r[k][0]+r[k][1])/2))*100/rows.length)/100:null;
        const accessories=sets.filter(r=>!r.role?.endsWith('_strength'));
        weekly.push({week:i+1,phase:w.phase,sets:sets.length,primaryFirstSets:top,
            primaryAverageReps:average(top,'reps'),primaryAverageRir:average(top,'rir'),
            accessoryAverageReps:average(accessories,'reps'),accessoryAverageRir:average(accessories,'rir'),
            accessoryZeroRirSets:accessories.filter(r=>r.rir[0]===0).length});
    }
    const byPhase=Object.fromEntries(unique(weekly.map(w=>w.phase)).map(phase=>{
        const rows=weekly.filter(w=>w.phase===phase);
        return [phase,{weeks:rows.length,primaryAverageReps:rows.map(w=>w.primaryAverageReps),
            primaryAverageRir:rows.map(w=>w.primaryAverageRir),accessoryAverageRir:rows.map(w=>w.accessoryAverageRir),
            accessoryZeroRirSets:sum(rows.map(w=>w.accessoryZeroRirSets))}];
    }));
    return {weekly,byPhase,invalid,summary:{workingSets:sum(weekly.map(w=>w.sets)),
        invalidRows:invalid.length,invalidRepRirOrRest:invalid.filter(x=>x.reason==='INVALID_REP_RIR_OR_REST').length,
        outsidePracticalRange:invalid.filter(x=>x.reason==='OUTSIDE_CATALOG_REP_RANGE').length,
        setCountMismatch:invalid.filter(x=>x.reason==='PRESCRIPTION_SET_COUNT_MISMATCH').length}};
}
