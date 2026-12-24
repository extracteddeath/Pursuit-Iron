// The program being written by hand. Kept on this device while it is unfinished,
// so leaving the screen or closing the app never loses it.
const KEY='pursuit.handProgram.v1';
const store=()=>{try{return globalThis.localStorage??null;}catch{return null;}};
export const emptyHandDraft=()=>({name:'',goal:'both',weeks:8,deload:true,days:[{label:'Day 1',lifts:[]}]});
const shaped=d=>!!d&&typeof d.name==='string'&&Array.isArray(d.days)&&d.days.every(x=>x&&Array.isArray(x.lifts));
export function readHandDraft(){try{const d=JSON.parse(store()?.getItem(KEY)??'null');return shaped(d)?d:null;}catch{return null;}}
export function keepHandDraft(d){try{store()?.setItem(KEY,JSON.stringify(d));}catch{/* storage full or blocked: the draft stays on screen */}}
export function clearHandDraft(){try{store()?.removeItem(KEY);}catch{/* same */}}
export const handDraftStarted=d=>!!d&&(!!d.name.trim()||d.days.some(x=>x.lifts.length));

// ---- edits: each returns a new draft ----
const day=(d,i,fn)=>({...d,days:d.days.map((x,k)=>k===i?fn(x):x)});
// A superset link only makes sense with a lift after it that doesn't link on.
const links=lifts=>lifts.map((l,i)=>l.withNext&&(!lifts[i+1]||lifts[i-1]?.withNext)?{...l,withNext:false}:l);
export const setLift=(d,i,j,o)=>day(d,i,x=>{
    const lifts=x.lifts.map((l,k)=>k===j?{...l,...o}:l);
    // Supersets alternate set for set: both lifts keep the same number of sets.
    if(o.sets!==undefined||o.withNext){const l=lifts[j];
        if(l.withNext&&lifts[j+1])lifts[j+1]={...lifts[j+1],sets:l.sets};
        else if(lifts[j-1]?.withNext)lifts[j-1]={...lifts[j-1],sets:l.sets};}
    return {...x,lifts:links(lifts)};});
export const addLift=(d,i,lift)=>day(d,i,x=>({...x,lifts:[...x.lifts,lift]}));
export const removeLift=(d,i,j)=>day(d,i,x=>({...x,lifts:links(x.lifts.filter((_,k)=>k!==j).map((l,k)=>k===j-1?{...l,withNext:false}:l))}));
export const moveLift=(d,i,from,to)=>day(d,i,x=>{const l=x.lifts.map(q=>({...q}));
    // Pull the moved lift out of its superset first; the others keep theirs.
    if(l[from-1]?.withNext)l[from-1].withNext=false;l[from].withNext=false;
    const [m]=l.splice(from,1);if(l[to-1]?.withNext)l[to-1].withNext=false;l.splice(to,0,m);return {...x,lifts:links(l)};});
export const addDay=d=>({...d,days:[...d.days,{label:'Day '+(d.days.length+1),lifts:[]}]});
export const copyDay=(d,i)=>{const c=structuredClone(d.days[i]);c.label=(c.label||'Day '+(i+1)).slice(0,33)+' copy';return {...d,days:[...d.days.slice(0,i+1),c,...d.days.slice(i+1)]};};
export const removeDay=(d,i)=>({...d,days:d.days.length>1?d.days.filter((_,k)=>k!==i):[{label:'Day 1',lifts:[]}]});
export const moveDay=(d,i,to)=>{const days=[...d.days];const [m]=days.splice(i,1);days.splice(to,0,m);return {...d,days};};
