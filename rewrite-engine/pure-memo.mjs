// Answers of pure functions kept by what they were asked, for the plan builder:
// it builds a cycle many times over with one small thing changed, and most of the
// parts come out the same. The key is the whole question, so an answer is never
// used for another one. Callers get their own copy, unless copy is false.
const names=new WeakMap(),texts=new Map();
// Four 32-bit sums over the text, and its length: the same name for the same
// value in the page and in its worker.
export function digest(text){
    let a=0x9e3779b9,b=0x85ebca6b,c=0xc2b2ae35,d=0x27d4eb2f;
    for(let i=0;i<text.length;i++){
        const x=text.charCodeAt(i);
        a=Math.imul(a^x,0x01000193);b=Math.imul(b^x,0x5bd1e995)^b>>>13;c=Math.imul(c+x,0x85ebca77)^c>>>15;d=Math.imul(d^x+i,0xc2b2ae3d)^d>>>11;
    }
    return '#'+text.length+[a,b,c,d].map(n=>(n>>>0).toString(36)).join('.');
}
// A short name for a big value that is passed on unchanged (the exercise catalog).
export function nameOf(value){
    if(!value||typeof value!=='object')return JSON.stringify(value)??'none';
    let n=names.get(value);
    if(n===undefined){
        const text=JSON.stringify(value);n=texts.get(text);
        if(!n){texts.set(text,n=digest(text));if(texts.size>12)texts.delete(texts.keys().next().value);}
        names.set(value,n);
    }
    return n;
}
// structuredClone for the plain data plans are made of, several times quicker.
export function copyOf(v){
    if(v===null||typeof v!=='object')return v;
    if(Array.isArray(v)){const out=new Array(v.length);for(let i=0;i<v.length;i++)out[i]=copyOf(v[i]);return out;}
    if(Object.getPrototypeOf(v)!==Object.prototype)return structuredClone(v);
    const out={};
    for(const k of Object.keys(v))out[k]=copyOf(v[k]);
    return out;
}
// short: keep a digest of a long question, not its text.
export function memo(limit,{copy=true,short=false}={}){
    const kept=new Map();
    return (asked,make)=>{
        const key=short?digest(asked):asked;
        let r=kept.get(key);
        if(r===undefined)r=make();else kept.delete(key);
        kept.set(key,r);
        if(kept.size>limit)kept.delete(kept.keys().next().value);
        return copy?copyOf(r):r;
    };
}
