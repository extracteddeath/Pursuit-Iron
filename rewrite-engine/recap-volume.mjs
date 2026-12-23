// Read-only recap metrics. Recorded load x reps is not measured mechanical
// work. Do not combine pounds, kilograms, nominal bands or added bodyweight.
export function recapVolume(rows,exerciseFor){
    const totals=new Map();let unclassified=0;
    for(const r of rows??[]){
        if(r.kind!=='working'||r.status!=='performed'||!r.actual)continue;
        const {load,unit,reps}=r.actual;
        if(!['kg','lb'].includes(unit)||!Number.isFinite(load)||load<0||!Number.isSafeInteger(reps)||reps<1){
            unclassified++;continue;
        }
        const e=exerciseFor(r.identity?.exerciseId);
        // For unknown/custom definitions don't infer actual resistance from a
        // similarly named exercise or from today's gym.
        const kind=!e?'recorded':e.equipment?.includes('bands')?'nominal_band':e.flags?.bodyweight===true?'added_bodyweight':
            e.flags?.bodyweight===false&&Array.isArray(e.equipment)&&e.equipment.length?'external':'recorded';
        const key=kind+':'+unit,old=totals.get(key)??{kind,unit,volume:0,sets:0,reps:0};
        old.volume+=Math.round(load*100)*reps;
        old.sets++;old.reps+=reps;totals.set(key,old);
    }
    const groups=[...totals.values()].map(g=>({...g,volume:g.volume/100})).sort((a,b)=>a.kind.localeCompare(b.kind)||a.unit.localeCompare(b.unit));
    return {groups,unclassified};
}
const compact=n=>n>=1000?Math.round(n/100)/10+'k':String(Math.round(n*100)/100);
const label=g=>g.kind==='external'?g.unit+' × reps':g.kind==='nominal_band'?g.unit+' nominal × reps':
    g.kind==='added_bodyweight'?g.unit+' added × reps':g.unit+' recorded × reps';
export function recapVolumeDisplay(summary){
    const {groups,unclassified}=summary;
    const details=groups.map(g=>g.volume.toLocaleString('en-US',{maximumFractionDigits:2})+' '+label(g));
    if(unclassified)details.push(unclassified+' unclassified sets');
    if(groups.length===1&&!unclassified)return {heroValue:compact(groups[0].volume),heroLabel:label(groups[0]),detail:details.join(' · ')};
    return {heroValue:groups.length>1?'Mixed':'—',heroLabel:groups.length>1?'load groups':'recorded load',detail:details.join(' · ')};
}
export function recapRecordScope(scope){
    try{
        const s=JSON.parse(scope);
        if(Array.isArray(s)&&s.length===5&&s.every(x=>typeof x==='string')&&['lb','kg'].includes(s[4]))
            return {exerciseId:s[0],unit:s[4]};
    }catch{}
    return null;
}
