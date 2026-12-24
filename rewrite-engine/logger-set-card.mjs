// The logger's set card, as plain values both apps draw: the loaded bar, the
// RIR choices with the planned one marked as the goal, and the live e1RM from
// the weight and reps typed. Display only: what can be loaded and logged stays
// with the engine's own stock and events.
import {workoutPlatePreview} from './workout-plate-preview.mjs';
import {loggerDraftEstimate} from './logger-strength.mjs';

// A standard bar and plates, for drawing the bar when the gym has no plate
// inventory registered. It never decides what can be loaded.
export function standardBarInventory(unit){
    return unit==='kg'?{kind:'barbell',unit:'kg',barWeight:20,
        platePairs:[25,20,15,10,5,2.5,1.25].map(weight=>({weight,pairs:weight>=20?8:4}))}:
        {kind:'barbell',unit:'lb',barWeight:45,platePairs:[45,35,25,10,5,2.5].map(weight=>({weight,pairs:weight===45?10:4}))};
}
// Plate sizes and colour roles follow the plate's weight class.
const CLASS={lb:[[45,'pl45',.94,22],[35,'pl35',.85,19],[25,'pl25',.74,16],[10,'pl10',.56,13],[5,'pl10',.45,11],[0,'amb',.36,9]],
    kg:[[25,'pl45',.94,22],[20,'pl35',.90,19],[15,'pl25',.80,16],[10,'suc',.68,13],[5,'pl10',.52,11],[2.5,'amb',.42,9],[0,'amb',.34,8]]};
const num=n=>String(Math.round(n*100)/100);
// One plate's colour role (a palette token name), height (share of the
// tallest) and width (px at full size), by its weight class.
export function plateLook(weight,unit){
    const [,color,height,width]=CLASS[unit==='kg'?'kg':'lb'].find(([min])=>weight>=min);
    return {weight,color,height,width};
}
// weightText is what the lifter typed, '' when nothing yet.
export function setCardBar(inventory,unit,weightText){
    const preset=!inventory;
    const inv=inventory??standardBarInventory(unit);
    const empty=typeof weightText!=='string'||!weightText.trim();
    const preview=workoutPlatePreview(inv,unit,empty?inv.barWeight:weightText);
    const plates=preview.status==='exact'?preview.plates:[];
    const rows=plates.map(w=>plateLook(w,unit));
    const text=empty?'Bar '+num(inv.barWeight)+' '+unit:preview.status==='exact'?
        (plates.length?plates.map(num).join(' · ')+' / side':'Bar only · '+num(inv.barWeight)+' '+unit):preview.text;
    return {status:preview.status,preset,barWeight:inv.barWeight,plates:rows,text};
}
// RIR 0 to 4, the planned value marked as the goal. picked is '' when unrated.
export function setCardRir(goal,picked){
    const p=picked===''||picked===null||picked===undefined?null:Math.min(4,Number(picked));
    return [0,1,2,3,4].map(v=>({value:v,label:String(v),goal:Number.isInteger(goal)&&Math.min(4,goal)===v,on:p===v}));
}
export function setCardE1rm(weightText,repsText,unit){
    const v=loggerDraftEstimate(weightText,repsText);
    return v===null?null:{value:v,text:'e1RM '+Math.round(v)+' '+unit};
}
