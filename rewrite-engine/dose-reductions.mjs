// What a reviewed Refresh or Restart would lower, one line per muscle (or the
// week's total sets), for the review the athlete approves. Web and Android
// show the same lines.
import {LABEL,ORDER} from './muscle-parts.mjs';
const span=weeks=>{const w=[...new Set(weeks)].sort((a,b)=>a-b),parts=[];
    for(let i=0;i<w.length;){let j=i;while(j+1<w.length&&w[j+1]===w[j]+1)j++;parts.push(j>i?w[i]+'–'+w[j]:String(w[i]));i=j+1;}
    return (w.length>1?'weeks ':'week ')+parts.join(', ');};
export function doseReductionRows(list){
    if(!Array.isArray(list)||!list.length)return [];
    const by=new Map();
    for(const r of list){const key=r.reason==='WORKING_SET_CONTRACTION'?'total':r.muscle;
        const g=by.get(key)??by.set(key,{key,weeks:[],drop:0}).get(key);
        g.weeks.push(r.week);g.drop=Math.max(g.drop,r.before-r.after);}
    // The athlete sees Lats, Upper back and Lower back, never one Back line:
    // a back total drop shows only when no region line says it already.
    if(by.has('back')){if(by.has('lats')||by.has('upper_back'))by.delete('back');else by.get('back').label='Lats and upper back';}
    const rank=k=>k==='total'?-1:ORDER.indexOf(k)<0?99:ORDER.indexOf(k);
    return [...by.values()].sort((a,b)=>rank(a.key)-rank(b.key)).map(g=>{
        const label=g.key==='total'?'Week total':g.label??LABEL[g.key]??String(g.key).replace(/_/g,' ');
        const many=new Set(g.weeks).size>1,n=g.drop+(g.drop===1?' set':' sets');
        return {key:g.key,label,weeks:[...new Set(g.weeks)].sort((a,b)=>a-b),drop:g.drop,
            text:label+': '+(many?'up to '+n:n)+' fewer in '+span(g.weeks)};
    });
}
