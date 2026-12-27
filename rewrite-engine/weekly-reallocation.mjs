import {auditConstructedWeek} from './construct-week.mjs';
import {movementProfile} from './substitution-purpose.mjs';

// Keep exercise identities and training days intact. Trade individual
// working sets only. Hard recovery windows remain part of the full audit.
export function reallocateWeek(contract,result,catalog,policy){
    if(!policy||result.status!=='constructed_for_review'||contract.pairs?.length)return result;
    const options=new Map(contract.options.map(o=>[o.id,o])),defs=new Map(catalog.map(e=>[e.id,e]));
    const rows=result.proposal.rows.map(r=>({...r}));
    if(JSON.stringify(rows.map(r=>[r.optionId,r.sets]).sort())!==JSON.stringify(policy.roster))return result;
    const entries=rows.map(row=>{
        const o=options.get(row.optionId),ex=defs.get(o?.exerciseId);
        if(!ex||o.requiredSets||o.balanceProtected||o.extensionSeconds||ex.custom)return null;
        const direct=Object.entries(o.credits).filter(([k,n])=>k.startsWith('direct.')&&n===1000).map(([k])=>k);
        const action=movementProfile(ex.id);
        if(!direct.length||!action||!ex.fatigue)return null;
        return {o,row,ex,direct,pattern:JSON.stringify([action.action,action.position,direct])};
    }).filter(Boolean);
    const axes=['systemic','axial','lowerBack','shoulder','elbow','knee','grip'];
    const stress=new Map(contract.days.map(d=>[d.id,axes.map(()=>0)]));
    for(const row of rows){
        const o=options.get(row.optionId),f=defs.get(o?.exerciseId)?.fatigue;
        if(!f||axes.some(k=>!Number.isFinite(f[k])))return result;
        const day=stress.get(o.dayId);
        axes.forEach((k,i)=>day[i]+=row.sets*f[k]);
    }
    const limits=axes.map((_,i)=>Math.max(...[...stress.values()].map(d=>d[i])));
    const protection=new Set([...policy.focus,...policy.blocked].map(m=>'direct.'+m));
    const blocked=new Set(policy.blocked.map(m=>'direct.'+m));
    const goals=result.proposal.audit.ledgers.filter(t=>t.id.startsWith('direct.')).map(t=>{
        const desired=Math.max(Math.round(t.preferred/1000),Math.ceil(t.min/1000),policy.reserve[t.id.slice(7)]??0);
        return {key:t.id,desired,weight:contract.targets.find(x=>x.id===t.id)?.weight??1,keep:Math.min(t.actual/1000,Math.max(desired,
            Math.ceil(.8*t.actual/1000),protection.has(t.id)?t.actual/1000:0))};
    });
    const moves=[];
    let audit=result.proposal.audit;
    for(let step=0;step<6;step++){
        const actual=new Map(audit.ledgers.map(t=>[t.id,t.actual/1000]));
        let best=null;
        for(const to of entries){
            if(to.row.sets>=to.o.maximumSets||to.direct.some(k=>blocked.has(k))||
                Object.keys(to.ex.muscles).some(m=>blocked.has('direct.'+m)))continue;
            const gain=goals.filter(t=>to.direct.includes(t.key)&&actual.get(t.key)<t.desired)
                .reduce((n,t)=>n+t.weight,0);
            if(!gain)continue;
            for(const from of entries){
                if(from===to||from.row.sets<=from.o.minimumVisitSets||
                    from.direct.some(k=>to.direct.includes(k))||
                    goals.some(t=>from.direct.includes(t.key)&&actual.get(t.key)-1<t.keep))continue;
                const same=from.o.dayId===to.o.dayId;
                const dest=stress.get(to.o.dayId),a=from.ex.fatigue,b=to.ex.fatigue;
                if(b.systemic>a.systemic||b.axial>a.axial||
                    axes.some((k,i)=>dest[i]+b[k]-(same?a[k]:0)>limits[i]))continue;
                const day=audit.days.find(d=>d.dayId===to.o.dayId);
                const extra=to.o.activeSeconds+to.o.restSeconds-(same?from.o.activeSeconds+from.o.restSeconds:0);
                if(day.seconds+extra>contract.days.find(d=>d.id===to.o.dayId).maximumSeconds)continue;
                const repeated=entries.some(x=>x!==from&&x.pattern===from.pattern);
                const score=gain*100+(same?15:0)+(repeated?10:0)+(a.systemic-b.systemic)+from.row.sets-to.row.sets;
                if(best&&best.score>=score)continue;
                from.row.sets--;to.row.sets++;
                const check=auditConstructedWeek(contract,rows);
                from.row.sets++;to.row.sets--;
                if(check.status==='pass')best={score,from,to,check};
            }
        }
        if(!best)break;
        const {from,to,check}=best;
        from.row.sets--;to.row.sets++;
        for(const [i,k] of axes.entries()){
            stress.get(from.o.dayId)[i]-=from.ex.fatigue[k];
            stress.get(to.o.dayId)[i]+=to.ex.fatigue[k];
        }
        audit=check;
        moves.push({from:from.o.id,to:to.o.id});
    }
    if(!moves.length)return result;
    return {...result,proposal:{...result.proposal,rows,audit},evidence:{...result.evidence,weeklyReallocation:moves}};
}
