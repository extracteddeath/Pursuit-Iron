// Answers of pure functions kept by what they were asked, for the plan builder:
// it builds a cycle many times over with one small thing changed, and most of the
// parts come out the same. The key is the whole question, so an answer is never
// used for another one. Callers get their own copy, unless copy is false.
const names=new WeakMap(),texts=new Map();
// A short name for a big value that is passed on unchanged (the exercise catalog).
export function nameOf(value){
    if(!value||typeof value!=='object')return JSON.stringify(value)??'none';
    let n=names.get(value);
    if(n===undefined){
        const text=JSON.stringify(value);n=texts.get(text);
        if(n===undefined){if(texts.size>=8)texts.delete(texts.keys().next().value);n='#'+(nameOf.next=(nameOf.next??0)+1);texts.set(text,n);}
        names.set(value,n);
    }
    return n;
}
export function memo(limit,{copy=true}={}){
    const kept=new Map();
    return (key,make)=>{
        let r=kept.get(key);
        if(r===undefined)r=make();else kept.delete(key);
        kept.set(key,r);
        if(kept.size>limit)kept.delete(kept.keys().next().value);
        return copy?structuredClone(r):r;
    };
}
