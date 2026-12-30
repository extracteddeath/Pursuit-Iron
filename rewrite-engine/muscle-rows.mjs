// The shared engine's copy of ui-next/models/muscle-rows.mjs; same rules.
// Weekly sets per muscle from a constructed week's audit ledgers, for the
// Plan and program screens. Back is shown as its three regions (lats, upper
// back, lower back), never as one "Back" row: the engine keeps separate
// direct and regional ledgers for lats and upper back, and lower back is a
// muscle of its own. Regional totals are views of back work, not extra sets.
// Muscles with no sets are left out unless empty is set.
const FRACTIONAL={lats:'region.lats',upper_back:'region.upper_back'};
export const BACK_REGIONS=Object.freeze([['lats','Lats'],['upper_back','Upper back'],['lower_back','Lower back']]);
export function muscleRows(ledgers,muscles,{empty=false}={}){
    const L=new Map((ledgers??[]).map(l=>[l.id,l]));
    return muscles.flatMap(([k,m])=>k==='back'?BACK_REGIONS:[[k,m]]).map(([k,m])=>{
        const d=L.get('direct.'+k),f=L.get(FRACTIONAL[k]??'fractional.'+k);
        const dv=(d?.actual??0)/1000,fv=Math.max(0,((f?.actual??0)-(d?.actual??0))/1000),mev=(d?.min??0)/1000;
        return {k,m,dv,fv,mev};
    }).filter(r=>empty||r.dv+r.fv>0);
}
// The one way every screen writes a muscle's weekly sets: direct sets, then the
// sets other lifts credit as "+n" when they come to half a set or more (Plan,
// the builder's review, the muscle map; Android's program details).
export function setsWithCredit(direct,credited){
    const d=Math.round(direct??0),c=Math.round(Math.max(0,credited??0));
    return String(d)+((credited??0)>=0.5&&c>0?' +'+c:'');
}
// Direct and credited sets of a list of lifts {sets, credit, direct}.
export function splitCredit(lifts){
    let direct=0,credited=0;
    for(const l of lifts??[]){if(l.direct||l.credit>=1)direct+=l.sets;else credited+=l.sets*(l.credit??0);}
    return {direct,credited};
}
