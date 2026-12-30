// Biceps and brachialis (Haiden, Dec 28): a neutral, hammer or reverse grip
// biases elbow flexion toward the brachialis and brachioradialis; a supinated
// curl biases the biceps. Every curl still counts as a full biceps set; the
// brachialis has a row of its own beside it (muscle-parts.mjs), not a target.
const BRACHIALIS=/hammer|neutral|reverse|pronat|pinwheel|zottman|brachialis/;
export const muscleRegion=e=>e?.legacySubregion??(e?.movementFamily==='elbow_flexion'&&
    BRACHIALIS.test((e.id??'')+' '+String(e.name??'').toLowerCase()+' '+(e.legacyPattern??''))?'brachialis':null);
export const isCurl=e=>e?.movementFamily==='elbow_flexion'&&!e.flags?.compound;
export const brachialisCurl=e=>isCurl(e)&&muscleRegion(e)==='brachialis';
// lifts: [{exerciseId,sets}]. Sets of curls, and of those the brachialis ones.
export function curlShare(lifts,catalog){
    const byId=new Map(catalog.map(e=>[e.id,e]));let curls=0,brachialis=0;
    for(const l of lifts??[]){const ex=byId.get(l.exerciseId);if(!isCurl(ex))continue;curls+=l.sets;if(brachialisCurl(ex))brachialis+=l.sets;}
    return curls>0?{label:'Brachialis curls',sets:brachialis,of:curls}:null;
}

// Stop automatic specialization at this dose. Authored sets and hard
// minimums are independent of the search preference.
export const FLEXIBLE_PPL_CURL_GOAL=9;
export function flexibleCurlGoal(plan,week){
    const p=plan?.preferences;
    return p?.split==='ppl'&&p.experience==='advanced'&&p.volumeApproach==='high_volume'&&
        p.allowSupersets===false&&p.focus?.includes('biceps')&&plan.calendar?.mode==='flexible'&&
        week.sessions?.length===3&&week.phase==='hypertrophy_accumulation'?FLEXIBLE_PPL_CURL_GOAL:Infinity;
}
