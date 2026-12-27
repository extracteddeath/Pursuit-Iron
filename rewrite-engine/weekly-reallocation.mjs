import {auditConstructedWeek} from './construct-week.mjs';
import {movementProfile} from './substitution-purpose.mjs';

// Evaluate linked changes atomically. Only a fully audited roster can be issued.
export function reallocateWeek(contract,result,catalog,policy){
    if(!policy||result.status!=='constructed_for_review'||contract.pairs?.length)return result;
    const options=new Map(contract.options.map(o=>[o.id,o])),defs=new Map(catalog.map(e=>[e.id,e]));
    const rows=result.proposal.rows.map(r=>({...r}));
    if(JSON.stringify(rows.map(r=>[r.optionId,r.sets]).sort())!==JSON.stringify(policy.roster))return result;
    const describe=row=>{
        const o=options.get(row.optionId),ex=defs.get(o?.exerciseId);
        if(!ex||o.requiredSets||o.balanceProtected||o.extensionSeconds||ex.custom)return null;
        const direct=Object.entries(o.credits).filter(([k,n])=>k.startsWith('direct.')&&n===1000).map(([k])=>k).sort();
        const action=movementProfile(ex.id);
        if(!direct.length||!action||!ex.fatigue)return null;
        return {o,row,ex,direct,pattern:JSON.stringify([action.action,action.position,direct])};
    };
    const entries=rows.map(describe).filter(Boolean);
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
    const locked=new Set(policy.regional??[]);
    const canGive=e=>e.row.sets>e.o.minimumVisitSets&&!e.direct.some(k=>locked.has(k.slice(7))||blocked.has(k));
    const canTake=e=>e.row.sets<e.o.maximumSets&&!e.direct.some(k=>blocked.has(k))&&
        !Object.keys(e.ex.muscles).some(m=>blocked.has('direct.'+m));
    const duplicate=e=>entries.some(x=>x!==e&&x.pattern===e.pattern&&x.ex.legacySubregion===e.ex.legacySubregion);
    const sameMuscle=(a,b)=>a.direct.length===b.direct.length&&a.direct.every(k=>b.direct.includes(k));
    const isolation=e=>!e.ex.flags?.compound&&!e.o.compound&&!e.o.barbell&&!e.o.pairedGroup&&
        !e.o.retained&&!e.o.balanceOnly&&!e.o.fillOnly&&(e.direct.length===1||e.direct.length===2&&e.direct.includes('direct.back'))&&movementProfile(e.ex.id).dose==='reps';
    let audit=result.proposal.audit;
    for(let step=0;step<6;step++){
        const actual=new Map(audit.ledgers.map(t=>[t.id,t.actual/1000]));
        const gain=e=>goals.filter(t=>e.direct.includes(t.key)&&actual.get(t.key)<t.desired)
            .reduce((n,t)=>n+t.weight,0);
        const spare=(e,n)=>e.direct.every(k=>goals.some(t=>t.key===k&&actual.get(k)-n>=t.keep));
        let best=null;
        function consider(pairs,score,replace=false){
            if(best&&best.score>=score)return;
            const delta=new Map(),total=axes.map(()=>0);
            for(const [a,b] of pairs){
                for(const [e,n] of [[a,-1],[b,1]]){
                    if(!delta.has(e.o.dayId))delta.set(e.o.dayId,axes.map(()=>0));
                    const day=delta.get(e.o.dayId);
                    axes.forEach((k,i)=>{
                        const change=n*e.ex.fatigue[k]*(replace?a.row.sets:1);
                        day[i]+=change;
                        total[i]+=change;
                    });
                }
            }
            if(total[0]>0||total[1]>0)return;
            for(const [id,d] of delta)if(d.some((n,i)=>!Number.isFinite(n)||stress.get(id)[i]+n>limits[i]))return;
            const trial=rows.map(r=>({...r}));
            for(const [a,b] of pairs){
                if(replace)trial[rows.indexOf(a.row)].optionId=b.o.id;
                else {
                    trial[rows.indexOf(a.row)].sets--;
                    trial[rows.indexOf(b.row)].sets++;
                }
            }
            const check=auditConstructedWeek(contract,trial);
            if(check.status==='pass'&&goals.every(t=>check.ledgers.find(l=>l.id===t.key)?.actual>=1000*t.keep))
                best={score,pairs,check,delta,trial,replace};
        }
        const donors=entries.filter(e=>canGive(e)&&spare(e,1));
        const targets=entries.filter(e=>canTake(e)&&gain(e)>0);
        for(const to of targets)for(const from of donors){
            if(from.direct.some(k=>to.direct.includes(k)))continue;
            consider([[from,to]],gain(to)*100+(from.o.dayId===to.o.dayId?15:0)+(duplicate(from)?10:0)+
                from.ex.fatigue.systemic-to.ex.fatigue.systemic+from.row.sets-to.row.sets);
        }
        // Free a slot on the receiving day by relocating one existing dose.
        // Bridge credit cancels exactly. Never progress a partial transaction.
        let remaining=512;
        bridges:for(const to of targets){
            if(best&&best.score>=gain(to)*100)continue;
            for(const out of entries){
                if(out.o.dayId!==to.o.dayId||!canGive(out)||out.direct.some(k=>to.direct.includes(k)))continue;
                for(const into of entries){
                    if(into.o.dayId===out.o.dayId||!sameMuscle(out,into)||!canTake(into))continue;
                    for(const from of donors){
                        if(from.direct.some(k=>to.direct.includes(k)||into.direct.includes(k)))continue;
                        if(--remaining<0)break bridges;
                        consider([[from,into],[out,to]],gain(to)*100-20+(duplicate(from)?10:0)+
                            (from.o.dayId===into.o.dayId?5:0));
                    }
                }
            }
        }
        // Last resort. A repeated isolation can fund an unfilled target on
        // an existing exposure day. Never transfer its load or history.
        if(!best){
            const alternatives=contract.options.filter(o=>!rows.some(r=>options.get(r.optionId).exerciseId===o.exerciseId))
                .map(o=>describe({optionId:o.id,sets:0})).filter(e=>e&&isolation(e)&&canTake(e)&&gain(e)>0);
            for(const from of entries){
                const n=from.row.sets;
                if(!isolation(from)||!duplicate(from)||!spare(from,n)||from.direct.some(k=>locked.has(k.slice(7))||blocked.has(k))||
                    !entries.some(e=>e!==from&&e.o.dayId===from.o.dayId&&sameMuscle(e,from)))continue;
                for(const to of alternatives){
                    if(to.o.dayId!==from.o.dayId||n<to.o.minimumVisitSets||n>to.o.maximumSets||
                        !goals.some(t=>to.direct.includes(t.key)&&t.desired-actual.get(t.key)>=n)||
                        !entries.some(e=>e.o.dayId===to.o.dayId&&sameMuscle(e,to))||
                        entries.some(e=>e.pattern===to.pattern||e.ex.id===to.ex.id))continue;
                    consider([[from,to]],gain(to)*n*100,true);
                }
            }
        }
        if(!best)break;
        best.trial.forEach((r,i)=>Object.assign(rows[i],r));
        for(const [id,d] of best.delta)d.forEach((n,i)=>stress.get(id)[i]+=n);
        audit=best.check;
        for(const [a,b] of best.pairs)moves.push({from:a.o.id,to:b.o.id,step,
            ...(best.replace?{replacement:true,exerciseId:b.ex.id}:{})});
        if(best.replace)break;
    }
    if(!moves.length)return result;
    return {...result,proposal:{...result.proposal,rows,audit},evidence:{...result.evidence,weeklyReallocation:moves}};
}
