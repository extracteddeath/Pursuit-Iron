// Every step of a workout reads and saves the whole workspace, and finished
// workouts and their receipts only ever grow. Copying and hashing all of it
// for each logged set made the app slower with every workout.
//
// What the store has saved or verified is frozen, all the way down, piece by
// piece: each program, each finished workout, each receipt, each other field.
// A frozen piece can't change, so copies may hold the same one and its text is
// worked out once. The saved bytes and their fingerprint stay the same.
export const SHARED_HISTORY=Object.freeze(['finishedWorkouts','coachingReceipts','extensionReceipts','warmupReceipts']);
const LISTS=new Set([...SHARED_HISTORY,'plans']);
const shared=new WeakSet(),texts=new WeakMap(),canonicals=new WeakMap(),digests=new WeakMap();
const isObject=v=>v!==null&&typeof v==='object';

export const isSharedEntry=v=>isObject(v)&&shared.has(v);
function freeze(v){
    for(const k of Object.keys(v))if(isObject(v[k]))freeze(v[k]);
    return Object.freeze(v);
}
function share(v){
    if(isObject(v)&&!shared.has(v))shared.add(freeze(v));
    return v;
}
// For a workspace this store alone holds, as parsed from its saved bytes.
export function shareWorkspace(w,digest){
    for(const k of Object.keys(w)){
        if(LISTS.has(k)&&Array.isArray(w[k])){w[k].forEach(share);Object.freeze(w[k]);}
        else share(w[k]);
    }
    digests.set(Object.freeze(w),digest);
    return w;
}
export const sharedFingerprint=w=>isObject(w)?digests.get(w):undefined;

const pieces=(v,keep)=>keep(v)?v:Array.isArray(v)&&v.some(keep)?v.map(e=>keep(e)?e:structuredClone(e)):structuredClone(v);
export const copyHistory=entries=>entries.map(e=>isSharedEntry(e)?e:structuredClone(e));
// structuredClone(workspace), except that history already saved is not copied.
// Programs and everything else can be changed on the copy.
export function copyWorkspace(w){
    if(!isObject(w)||Array.isArray(w))return structuredClone(w);
    const next={};
    for(const k of Object.keys(w))next[k]=SHARED_HISTORY.includes(k)&&Array.isArray(w[k])?copyHistory(w[k]):structuredClone(w[k]);
    return next;
}
// The same for a step that replaces whole fields and changes nothing inside one.
export function keepWorkspace(w){
    if(!isObject(w)||Array.isArray(w))return structuredClone(w);
    const next={};
    for(const k of Object.keys(w))next[k]=pieces(w[k],isSharedEntry);
    return next;
}
// JSON.stringify(v), once per saved piece.
export function entryText(v){
    if(!isSharedEntry(v))return JSON.stringify(v);
    let text=texts.get(v);
    if(text===undefined)texts.set(v,text=JSON.stringify(v));
    return text;
}
export function canonicalEntry(v,build){
    let text=canonicals.get(v);
    if(text===undefined)canonicals.set(v,text=build(v));
    return text;
}
// The workspace as it will be read back from its saved text, and that text.
// conflict() throws when saving would change a value.
export function normalizeWorkspace(w,canonical,conflict){
    const plain=v=>{
        if(isSharedEntry(v))return v;
        const text=JSON.stringify(v),next=text===undefined?undefined:JSON.parse(text);
        if(next===undefined||canonical(next)!==canonical(v))conflict();
        return share(next);
    };
    const workspace={},parts=[];
    for(const k of Object.keys(w)){
        if(w[k]===undefined)continue;
        const listed=LISTS.has(k)&&Array.isArray(w[k]);
        workspace[k]=listed?w[k].map(plain):plain(w[k]);
        parts.push(JSON.stringify(k)+':'+(listed?'['+workspace[k].map(entryText).join(',')+']':entryText(workspace[k])));
    }
    return {workspace,text:'{'+parts.join(',')+'}'};
}
