// One owner: the shared engine's progression view (rewrite-engine/progression-view.mjs), which the Android app reads through shared-host too.
export * from '../../rewrite-engine/progression-view.mjs';

// A change chosen during a workout waits until it ends (plan edits are
// locked while a workout runs). One pending change at a time.
const PENDING='pi:ui-next:pending-progression';
export function readPendingProgression(storage=globalThis.localStorage){
    try{const v=JSON.parse(storage?.getItem(PENDING)??'null');return v&&typeof v==='object'&&typeof v.exerciseId==='string'&&typeof v.dayId==='string'?v:null;}catch{return null;}
}
export function writePendingProgression(v,storage=globalThis.localStorage){
    try{v?storage?.setItem(PENDING,JSON.stringify(v)):storage?.removeItem(PENDING);}catch{}
    globalThis.dispatchEvent?.(new Event('pi:pending-progression'));
}
