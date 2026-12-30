// Every muscle the apps show, and what one set of a lift counts for in each
// (Haiden, Dec 30 2026: every breakdown lists obliques, serratus, abs,
// brachialis, tibialis, all shoulder heads, upper back, lower back and lats).
//
// The catalog and the engine's saved ledgers lump three groups together:
// "core" is abs, obliques and serratus, "biceps" holds the brachialis, and
// "calves" holds tibialis raises. Those entries are fingerprinted with every
// saved plan, so they stay as they are; this file tells the parts apart from
// the lift itself, the way lats and upper back are (regionalCredit). Screens
// read the parts here; the planner and its audit keep their own ledgers.
//
// Counting follows the rest of the app: 1 for the muscle the lift is for, .5
// for a real helper, .25 for a minor one.
import {EXERCISES} from '../modules/next-engine/exercise-db.js';
import {brachialisCurl} from './curl-bias.mjs';
import {CORE_PARTS,FOCUS_LEVELS,coreSplit,corePriority} from './core-parts.mjs';
import {weekDose,muscleRange} from './program-audit.mjs';

// The one list, in the order screens show it: chest, back, shoulders, arms,
// midsection, legs, neck.
export const MUSCLES=Object.freeze([['chest','Chest'],['lats','Lats'],['upper_back','Upper back'],['lower_back','Lower back'],['traps','Traps'],
    ['front_delts','Front delts'],['side_delts','Side delts'],['rear_delts','Rear delts'],
    ['biceps','Biceps'],['brachialis','Brachialis'],['triceps','Triceps'],['forearms','Forearms'],
    ['abs','Abs'],['obliques','Obliques'],['serratus','Serratus'],
    ['quads','Quads'],['hamstrings','Hamstrings'],['glutes','Glutes'],['adductors','Adductors'],['abductors','Abductors'],
    ['calves','Calves'],['tibialis','Tibialis'],['neck','Neck']].map(Object.freeze));
export const ORDER=Object.freeze(MUSCLES.map(([k])=>k));
export {CORE_PARTS};
// Names for the list, and for the engine's own groups where a note is about one.
export const LABEL=Object.freeze({...Object.fromEntries(MUSCLES),back:'Back',shoulders:'Shoulders',core:'Core'});
const tibialis=ex=>ex.movementFamily==='dorsiflexion'||ex.legacySubregion==='tibialis';
// Reaching the arm up or forward with the shoulder blade free also works the
// serratus: overhead pressing and push-ups, not a press lying on a bench.
const reaches=ex=>ex.flags?.compound===true&&(ex.movementFamily==='vertical_press'||
    ex.movementFamily==='horizontal_press'&&ex.flags?.bodyweight===true&&/push-?up/i.test(ex.id+' '+ex.name));

const r3=n=>Math.round(n*1000)/1000;
const KEPT=new WeakMap();
// The lift with its muscles as the screens list them. The same object back
// each time, so ledger credits kept per lift stay kept.
export function withParts(ex){
    if(!ex?.muscles)return ex;
    const kept=KEPT.get(ex);if(kept)return kept;
    const muscles={},add=(k,credit,role)=>{const had=muscles[k];if(credit>0&&!(had?.credit>=credit))muscles[k]={role,credit:r3(credit)};};
    const as=c=>c>=1?'primary':c>=.5?'secondary':'minor';
    for(const [m,v] of Object.entries(ex.muscles)){
        const c=v?.credit??0;
        if(m==='core')for(const [k,n] of Object.entries(coreSplit(ex)))add(k,c*n,c*n>=1?v.role:as(c*n));
        else if(m==='calves'&&tibialis(ex))add('tibialis',c,v.role);
        else muscles[m]=v;
        // Every elbow bend works the brachialis: a hammer, neutral or reverse
        // grip in full, a palms-up curl by half, a pull as much as the biceps.
        // The biceps keep their own number.
        if(m==='biceps'){const n=brachialisCurl(ex)?c:Math.min(c,.5);add('brachialis',n,n===c?v.role:as(n));}
    }
    if(reaches(ex))add('serratus',.25,'minor');
    const out=Object.freeze({...ex,muscles});
    KEPT.set(ex,out);KEPT.set(out,out);
    return out;
}
const CATALOGS=new WeakMap();
export function catalogWithParts(catalog=EXERCISES){
    let out=CATALOGS.get(catalog);
    if(!out){out=catalog.map(withParts);CATALOGS.set(catalog,out);CATALOGS.set(out,out);}
    return out;
}
// weekDose (program-audit.mjs) with every muscle told apart.
export const muscleDose=(week,catalog=EXERCISES)=>weekDose(week,catalogWithParts(catalog));

// Which of abs, obliques and serratus a program focuses. A program from
// before the split has one choice for all of it ("core"), shown as Abs.
export function coreFocus(prefs){
    const p=prefs?.musclePriorities??{},own=CORE_PARTS.filter(k=>FOCUS_LEVELS.includes(p[k]));
    return own.length||CORE_PARTS.some(k=>Object.hasOwn(p,k))?own:FOCUS_LEVELS.includes(p.core)?['abs']:[];
}
// A muscle's weekly range. The parts have one of their own only while they are
// a focus; brachialis and tibialis have none.
export function partRange(prefs,phase,key){
    if(CORE_PARTS.includes(key))return coreFocus(prefs).includes(key)?
        muscleRange({...prefs,musclePriorities:{core:corePriority(prefs.musclePriorities)}},phase,'core'):null;
    return key==='brachialis'||key==='tibialis'?null:muscleRange(prefs??{},phase,key);
}

// A saved week's ledgers with the parts in place of the groups, for the views
// that read ledgers: sessions are the week as it will be done, with swaps and
// the lifter's own lifts in. Calves lose tibialis raises, and what core has to
// reach is what the obliques and serratus lifts leave to the abs.
export function ledgersWithParts(ledgers,sessions,catalog=EXERCISES){
    const out=new Map((ledgers??[]).map(l=>[l.id,l])),full=new Map(catalogWithParts(catalog).map(e=>[e.id,e]));
    const sets={};let raises=0;
    for(const s of sessions??[])for(const e of s.exercises??[]){
        const ex=full.get(e.exerciseId);if(!ex)continue;
        for(const k of [...CORE_PARTS,'brachialis','tibialis']){const c=ex.muscles[k]?.credit??0;if(!c)continue;
            const t=sets[k]??={direct:0,all:0};t.all+=c*e.sets*1000;if(c===1)t.direct+=e.sets*1000;}
        raises+=(ex.muscles.tibialis?.credit??0)*e.sets*1000;
    }
    const core=out.get('direct.core');
    for(const k of ['direct.core','fractional.core'])out.delete(k);
    if(raises)for(const id of ['direct.calves','fractional.calves']){const l=out.get(id);if(l)out.set(id,{...l,actual:Math.max(0,l.actual-raises)});}
    for(const [k,t] of Object.entries(sets)){
        out.set('direct.'+k,{id:'direct.'+k,actual:t.direct,min:0});
        out.set('fractional.'+k,{id:'fractional.'+k,actual:Math.round(t.all),min:0});
    }
    const min=Math.max(0,(core?.min??0)-(sets.obliques?.direct??0)-(sets.serratus?.direct??0));
    if(min)out.set('direct.abs',{id:'direct.abs',actual:sets.abs?.direct??0,min});
    return [...out.values()];
}
