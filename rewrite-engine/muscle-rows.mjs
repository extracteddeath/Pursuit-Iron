// The shared engine's copy of ui-next/models/muscle-rows.mjs; same rules.
// Weekly sets per muscle from a constructed week's audit ledgers, for the
// Plan and program screens. Back is shown as its three regions (lats, upper
// back, lower back), never as one "Back" row: the engine keeps separate
// direct and regional ledgers for lats and upper back, and lower back is a
// muscle of its own. Regional totals are views of back work, not extra sets.
const FRACTIONAL={lats:'region.lats',upper_back:'region.upper_back'};
export const BACK_REGIONS=Object.freeze([['lats','Lats'],['upper_back','Upper back'],['lower_back','Lower back']]);
export function muscleRows(ledgers,muscles){
    const L=new Map((ledgers??[]).map(l=>[l.id,l]));
    return muscles.flatMap(([k,m])=>k==='back'?BACK_REGIONS:[[k,m]]).map(([k,m])=>{
        const d=L.get('direct.'+k),f=L.get(FRACTIONAL[k]??'fractional.'+k);if(!d&&!f)return null;
        const dv=(d?.actual??0)/1000,fv=Math.max(0,((f?.actual??0)-(d?.actual??0))/1000),mev=(d?.min??0)/1000;
        return {k,m,dv,fv,mev};
    }).filter(r=>r&&r.dv+r.fv>0);
}
