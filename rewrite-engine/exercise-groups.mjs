import {withParts,LABEL} from './muscle-parts.mjs';
// The Exercises screen's groups and muscle filter, the same on web and
// Android. Haiden (Dec 24): show Upper back, Lats and Lower back, never
// "Back". A back lift (the catalog's "back") is a Lats lift when it pulls
// from overhead or the catalog names it lat-biased, otherwise an Upper back
// lift (rows, face pulls); traps and neck sit with the upper back.
export const EXERCISE_GROUPS=Object.freeze(['Chest','Upper back','Lats','Lower back','Legs','Shoulders','Arms','Core']);
const BY_MUSCLE=Object.freeze({chest:'Chest',lats:'Lats',upper_back:'Upper back',traps:'Upper back',neck:'Upper back',lower_back:'Lower back',
    quads:'Legs',hamstrings:'Legs',glutes:'Legs',calves:'Legs',adductors:'Legs',abductors:'Legs',
    side_delts:'Shoulders',front_delts:'Shoulders',rear_delts:'Shoulders',biceps:'Arms',triceps:'Arms',forearms:'Arms',brachialis:'Arms',core:'Core',abs:'Core',obliques:'Core',serratus:'Core',tibialis:'Legs'});
const backRegion=ex=>ex?.legacyPart==='lats'||['vertical_pull','shoulder_extension'].includes(ex?.movementFamily)?'lats':'upper_back';
// A muscle of the lift, with "back" named by its region.
export const regionOf=(ex,m)=>m==='back'?backRegion(ex):m;
// The lift's muscles of one role (primary by default) as every breakdown
// names them (muscle-parts.mjs), "back" by its region.
export function primaryRegions(ex,role='primary'){
    return [...new Set(Object.entries(withParts(ex)?.muscles??{}).filter(([,m])=>m.role===role).map(([m])=>regionOf(ex,m)))];
}
// Everything the lift trains, for its details: its own muscles first.
export function exerciseMuscles(ex){
    return Object.entries(withParts(ex)?.muscles??{}).map(([m,v])=>({key:regionOf(ex,m),label:LABEL[regionOf(ex,m)]??m,role:v.role,credit:v.credit}))
        .sort((a,b)=>Number(b.role==='primary')-Number(a.role==='primary')||b.credit-a.credit);
}
export function exerciseGroup(ex){return BY_MUSCLE[primaryRegions(ex)[0]]??null;}
