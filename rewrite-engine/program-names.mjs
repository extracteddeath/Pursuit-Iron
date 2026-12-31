// Program names. Haiden, Dec 30: "Every single program is being saved as ULPPL
// 5 Days. There shouldn't be repeat names allowed", and the app suggests a
// name built from the plan ("Suggest a name"): the split, the days and the
// focus muscles, with a number when that name is taken. A name the lifter
// types that another program already has is refused until it's changed.
// Programs saved before this keep their names and can be renamed.
import {publicSplitName} from '../modules/next-engine/method-policy.js';
import {LABEL} from './muscle-parts.mjs';

const key=n=>String(n??'').trim().toLowerCase().replace(/\s+/g,' ');
export const NAME_LIMIT=80;
// Whether another saved program (active or archived) has this name.
export const nameTaken=(name,taken=[])=>!!key(name)&&taken.some(t=>key(t)===key(name));
// The name itself when free, else the same with the first free number.
export function freeName(name,taken=[]){
    const base=String(name).trim().slice(0,NAME_LIMIT-3);
    if(!nameTaken(base,taken))return base;
    for(let n=2;n<1000;n++){const next=base+' '+n;if(!nameTaken(next,taken))return next;}
    return base+' '+Date.now();
}
// "ULPPL 5 Days, Delts and Biceps": the split, the days and up to three focus muscles.
export function suggestedName({split,days,focus=[]}={}){
    const words=focus.map(m=>LABEL[m]??String(m).replace(/_/g,' ')).filter(Boolean).slice(0,3);
    const list=words.length>1?words.slice(0,-1).join(', ')+' and '+words.at(-1):words[0];
    return ((publicSplitName(split)??'Program')+(Number.isSafeInteger(days)?' '+days+' Days':'')+(list?', '+list:'')).slice(0,NAME_LIMIT);
}
// The names of the programs a screen holds: the library and its archive.
export const takenNames=screen=>[...(screen?.library??[]),...(screen?.archivedLibrary??[])].map(p=>p?.name).filter(n=>typeof n==='string');
