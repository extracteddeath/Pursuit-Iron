// Runtime helpers for compiled boards (see ui-next/tools/boards.mjs).
// css(): a board's inline style string → React style object (cached).
const cache=new Map();
export function css(s){
    if(!s)return undefined;
    if(typeof s==='object')return s;
    let o=cache.get(s);if(o)return o;
    o={};
    for(const part of s.split(';')){
        const i=part.indexOf(':');if(i<0)continue;
        const k=part.slice(0,i).trim(),v=part.slice(i+1).trim();if(!k||v==='')continue;
        o[k.startsWith('--')?k:k.replace(/-([a-z])/g,(_,c)=>c.toUpperCase())]=v;
    }
    if(cache.size>4000)cache.clear();
    cache.set(s,o);return o;
}
