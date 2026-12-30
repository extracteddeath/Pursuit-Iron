// A saved gym's weights, for the screens that edit them: the plates every bar
// at the gym shares, adding the first bar, dumbbells or cable stack to a gym
// that was made without any, and setting up the lifts that can now be loaded.
// Each function changes the gym it is given; saving is still one reviewed
// registry change (gym-registry.mjs).
import {EXERCISES} from '../modules/next-engine/exercise-db.js';
import {hostGymDraft} from './shared-host.mjs';
import {ALL_GEAR,GEAR_MARK,coarseEquipment,gearAllows,gymGear,storedEquipment} from './gym-gear.mjs';

const kindOf=s=>s.inventory?.kind;
export const gymBars=gym=>(gym?.stocks??[]).filter(s=>['barbell','smith'].includes(kindOf(s)));
export const gymUnit=(gym,fallback='lb')=>gymBars(gym)[0]?.inventory.unit??gym?.stocks?.find(s=>s.inventory?.unit)?.inventory.unit??fallback;
/** The gym's plates, heaviest first. Its bars share them, the Smith machine's too. */
export function gymPlates(gym){
    const by=new Map();
    for(const s of gymBars(gym))for(const p of s.inventory.platePairs??[])by.set(p.weight,Math.max(by.get(p.weight)??0,p.pairs));
    return [...by].map(([weight,pairs])=>({weight,pairs})).sort((a,b)=>b.weight-a.weight);
}
/** Sets one plate's pairs on every bar; from is the weight it had before, pairs 0 takes it out. */
export function setGymPlate(gym,{weight,pairs,from=weight}){
    const next=[...gymPlates(gym).filter(p=>p.weight!==weight&&p.weight!==from),...(pairs>0?[{weight,pairs}]:[])].sort((a,b)=>b.weight-a.weight);
    for(const s of gymBars(gym))s.inventory={...s.inventory,platePairs:structuredClone(next)};
}
const START={barbell:{id:'bar:barbell',gear:'barbell'},smith:{id:'bar:smith',gear:'smith'},dumbbells:{id:'rack:dumbbell',gear:'dumbbell'},cable:{id:'stack:cables',gear:'cable'}};
const plates={lb:[[45,4],[25,2],[10,2],[5,2],[2.5,2]],kg:[[25,2],[20,4],[15,2],[10,2],[5,2],[2.5,2],[1.25,2]]};
export const hasGymStock=(gym,kind)=>kind==='dumbbells'?(gym?.stocks??[]).some(s=>/dumbbell/i.test(s.id+' '+s.label)):
    kind==='cable'?(gym?.stocks??[]).some(s=>/cable/i.test(s.id+' '+s.label)):gymBars(gym).some(s=>kindOf(s)===kind);
/** The first bar, dumbbells or cable stack of a gym that has none, with usual weights to change. */
export function addGymStock(gym,kind,unit=gymUnit(gym)){
    const start=START[kind];if(!start||hasGymStock(gym,kind))return false;
    const lb=unit!=='kg',shared=gymPlates(gym),pairs=shared.length?shared:plates[lb?'lb':'kg'].map(([weight,n])=>({weight,pairs:n}));
    const inventory={barbell:{kind:'barbell',unit,barWeight:lb?45:20,platePairs:pairs},smith:{kind:'smith',unit,barWeight:lb?15:7,platePairs:pairs},
        dumbbells:{kind:'grid',unit,minimum:lb?5:2,maximum:lb?100:40,increment:lb?5:2},cable:{kind:'grid',unit,minimum:lb?5:2.5,maximum:lb?200:90,increment:lb?5:2.5}}[kind];
    gym.stocks.push({id:start.id,label:{barbell:'Barbell',smith:'Smith machine',dumbbells:'Dumbbells',cable:'Cable machine'}[kind],inventory:structuredClone(inventory)});
    if(!gym.equipment.includes(start.gear))gym.equipment=gymGear(gym)?storedEquipment([...gymGear(gym),start.gear]):[...gym.equipment,start.gear];
    refitGym(gym);
    return true;
}
/**
 * Sets up every lift this gym can do and load that it had no setup for, the way
 * a new gym's lifts are. Lifts already set up are left as they are.
 */
export function refitGym(gym){
    const by=kind=>gymBars(gym).find(s=>kindOf(s)===kind),grid=s=>kindOf(s)==='grid'?s.inventory:null,unit=gymUnit(gym);
    const db=(gym.stocks??[]).find(s=>/dumbbell/i.test(s.id+' '+s.label)),stacks=(gym.stocks??[]).filter(s=>s!==db&&grid(s)&&/cable/i.test(s.id+' '+s.label));
    const gear=gymGear(gym),equipment=gear?coarseEquipment(gear):gym.equipment;
    const bar=s=>({barWeight:s.inventory.barWeight,platePairs:s.inventory.platePairs});
    const attachments=(gear??ALL_GEAR).filter(k=>k.startsWith('attachment:')).map(k=>k.slice(11)).flatMap(k=>k==='handle'?['single_handle','d_handle']:[k]);
    // The stock a new setup loads from: the gym's own one of that kind.
    const own=new Map([['bar:barbell',by('barbell')?.id],['bar:smith',by('smith')?.id],['rack:dumbbell',db?.id],['bodyweight',(gym.stocks??[]).find(s=>/bodyweight/i.test(s.id+' '+s.label))?.id]]);
    stacks.forEach((s,i)=>own.set('stack:cable-'+i,s.id));
    const draft=hostGymDraft({id:'refit',label:'refit',unit,equipment:gear?[...equipment,...gear.filter(k=>k.startsWith('attachment:')),GEAR_MARK]:equipment,
        ...(by('barbell')?{barbell:bar(by('barbell'))}:{}),...(by('smith')?{smith:bar(by('smith'))}:{}),
        // Which lifts dumbbells load doesn't depend on their weights.
        ...(db?{dumbbells:{minimum:5,maximum:10,increment:5}}:{}),
        stations:stacks.map((s,i)=>({id:'cable-'+i,label:s.label,kind:'cable',minimum:5,maximum:10,increment:5,attachments}))});
    if(!own.get('bodyweight')){const s=draft.stocks.find(x=>x.id==='bodyweight');gym.stocks.push(s);own.set('bodyweight',s.id);}
    const can=gear?new Set(EXERCISES.filter(e=>gearAllows(e,gear)).map(e=>e.id)):null,have=new Set(gym.movements.map(m=>m.exerciseId));
    for(const m of draft.movements)if(!have.has(m.exerciseId)&&(!can||can.has(m.exerciseId)))
        gym.movements.push({...m,variants:m.variants.map(v=>({...v,stockId:own.get(v.stockId)}))});
}
