// Biceps and brachialis (Haiden, Dec 28): a neutral, hammer or reverse grip
// biases elbow flexion toward the brachialis and brachioradialis; a supinated
// curl biases the biceps. Every curl still counts as a full biceps set; the
// brachialis has a row of its own beside it (muscle-parts.mjs), not a target.
const BRACHIALIS=/hammer|neutral|reverse|pronat|pinwheel|zottman|brachialis/;
export const muscleRegion=e=>e?.legacySubregion??(e?.movementFamily==='elbow_flexion'&&
    BRACHIALIS.test((e.id??'')+' '+String(e.name??'').toLowerCase()+' '+(e.legacyPattern??''))?'brachialis':null);
export const isCurl=e=>e?.movementFamily==='elbow_flexion'&&!e.flags?.compound;
export const brachialisCurl=e=>isCurl(e)&&muscleRegion(e)==='brachialis';
