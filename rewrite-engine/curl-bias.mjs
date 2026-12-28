// Biceps and brachialis (Haiden, Dec 28): a neutral, hammer or reverse grip
// biases elbow flexion toward the brachialis and brachioradialis; a supinated
// curl biases the biceps. Every curl still counts as a full biceps set; this
// is the share shown under Biceps, not a target of its own.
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
