// What Refresh, Restart or Duplicate would change, as rows both apps show
// before the lifter applies it: working sets over the weeks it touches, then
// each muscle whose direct sets a week change (at most eight), from the
// engine's own reconstruction review (proposal.diff).
const words=r=>String(r??'').toLowerCase().replace(/_/g,' ');
const cap=t=>t.charAt(0).toUpperCase()+t.slice(1);

export function reconstructionRows(review){
    const diff=review?.proposal?.diff??[];if(!diff.length)return [];
    const sum=f=>diff.reduce((n,d)=>n+f(d),0);
    const out=[{label:'Working sets',value:sum(d=>d.previousSets)+' → '+sum(d=>d.proposedSets)+' over '+diff.length+' week'+(diff.length===1?'':'s')}];
    const m=new Map();
    for(const d of diff)for(const x of d.doseComparison?.ledger??[])if(x.id.startsWith('direct.')){const o=m.get(x.id)??{b:0,a:0};o.b+=x.before;o.a+=x.after;m.set(x.id,o);}
    const ch=[...m].filter(([,o])=>o.b!==o.a).map(([id,o])=>({label:cap(words(id.slice(7))),value:o.b/1000/diff.length+' → '+o.a/1000/diff.length+' sets / week'}));
    return [...out,...(ch.length?ch.slice(0,8):[{label:'Muscles',value:'same sets per muscle'}])];
}
