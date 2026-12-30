import {auditConstructedWeek} from './construct-week.mjs';
import {movementProfile} from './substitution-purpose.mjs';

// Evaluate linked changes atomically. Only a fully audited roster can be issued.
export function reallocateWeek(contract,result,catalog,policy,previous){
    if(!policy||result.status!=='constructed_for_review'||contract.pairs?.length)return result;
    const options=new Map(contract.options.map(o=>[o.id,o])),defs=new Map(catalog.map(e=>[e.id,e]));
    const original=result;
    let rows=result.proposal.rows.map(r=>({...r}));
    const carry=new Map();
    if(JSON.stringify(rows.map(r=>[r.optionId,r.sets]).sort())!==JSON.stringify(policy.roster)){
        // Only an exchange issued earlier in this very block may explain
        // a changed roster. Never import the previous week's set counts.
        if(!Array.isArray(previous)||!previous.some(m=>m.replacement)||rows.length!==policy.roster.length)return result;
        const generated=new Map(rows.map(r=>[r.optionId,r.sets]));
        for(const m of previous)if(m.replacement){
            const a=options.get(m.from),b=options.get(m.to);
            if(!a||!b||a.dayId!==b.dayId||b.exerciseId!==m.exerciseId||!b.retained||
                generated.has(m.from)||!generated.has(m.to)||!Array.isArray(m.addedExposure)||m.addedExposure.length)return result;
            carry.set(m.from,m.to);
        }
        const baseline=[];
        for(const [id,sets] of policy.roster){
            const o=options.get(id),to=carry.get(id)??id;
            if(!o||!generated.has(to))return result;
            if(generated.get(to)!==sets&&(o.balanceProtected||o.requiredSets||o.extensionSeconds||
                o.pairedGroup||o.barbell||defs.get(o.exerciseId)?.custom))return result;
            generated.delete(to);
            baseline.push({optionId:id,sets});
        }
        const audit=auditConstructedWeek(contract,baseline);
        if(audit.status!=='pass')return result;
        rows=baseline;
        result={...result,proposal:{...result.proposal,rows:baseline,audit}};
    }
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
        if(!f||axes.some(k=>!Number.isFinite(f[k])))return original;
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
    const compound=e=>!!(e.ex.flags?.compound||e.o.compound);
    const replaceable=e=>!e.o.barbell&&!e.o.pairedGroup&&(!e.o.retained||carry.size>0)&&!e.o.balanceOnly&&
        !e.o.fillOnly&&movementProfile(e.ex.id).dose==='reps';
    const dayIds=contract.days.map(d=>d.id);
    const dayOf=e=>e.o.dayId;
    const directOn=(day,k)=>rows.some(r=>{
        const o=options.get(r.optionId);
        return o.dayId===day&&o.credits[k]===1000;
    });
    const addedExposure=e=>e.direct.filter(k=>!directOn(dayOf(e),k));
    // The contract provides ordered sessions, not elapsed hours. Require an
    // intervening session on both sides, including the wrap to the next week.
    function spaced(pairs){
        for(const [,to] of pairs){
            const day=dayOf(to),i=dayIds.indexOf(day);
            for(const k of addedExposure(to)){
                if(!dayIds.some(d=>directOn(d,k))||dayIds.length<4)return false;
                for(const offset of [-1,1]){
                    const near=dayIds[(i+offset+dayIds.length)%dayIds.length];
                    const involves=e=>dayOf(e)===near&&(e.direct.includes(k)||
                        (e.ex.muscles[k.slice(7)]?.credit??0)>=.5);
                    if(directOn(near,k)||pairs.some(([,x])=>involves(x))||
                        rows.some(r=>{
                            const o=options.get(r.optionId);
                            return o.dayId===near&&(defs.get(o.exerciseId).muscles[k.slice(7)]?.credit??0)>=.5;
                        }))return false;
                }
            }
        }
        return true;
    }
    let audit=result.proposal.audit;
    for(let step=0;step<6;step++){
        const actual=new Map(audit.ledgers.map(t=>[t.id,t.actual/1000]));
        const gain=e=>goals.filter(t=>e.direct.includes(t.key)&&actual.get(t.key)<t.desired)
            .reduce((n,t)=>n+t.weight,0);
        const spare=(e,n)=>e.direct.every(k=>goals.some(t=>t.key===k&&actual.get(k)-n>=t.keep));
        const overflow=d=>Math.max(0,d.seconds-(policy.seconds?.[d.dayId]??Infinity));
        const over=audit.days.filter(d=>overflow(d)>0);
        let best=null;
        function consider(pairs,score,replace=false,transfers=[]){
            if(best&&best.score>=score)return;
            // A carried trial can adjust counts but cannot change a single
            // retained identity or introduce an unrelated substitution.
            if(carry.size&&(!replace||pairs.length!==carry.size||
                pairs.some(([a,b])=>carry.get(a.o.id)!==b.o.id)))return;
            const delta=new Map(),total=axes.map(()=>0);
            const changes=[...pairs.map(([a,b])=>[a,b,replace?a.row.sets:1,replace]),...transfers];
            for(const [a,b,count] of changes){
                for(const [e,n] of [[a,-1],[b,1]]){
                    if(!delta.has(e.o.dayId))delta.set(e.o.dayId,axes.map(()=>0));
                    const day=delta.get(e.o.dayId);
                    axes.forEach((k,i)=>{
                        const change=n*e.ex.fatigue[k]*count;
                        day[i]+=change;
                        total[i]+=change;
                    });
                }
            }
            if(total[0]>0||total[1]>0)return;
            for(const [id,d] of delta)if(d.some((n,i)=>!Number.isFinite(n)||stress.get(id)[i]+n>limits[i]))return;
            const trial=rows.map(r=>({...r}));
            for(const [a,b,count,swap] of changes){
                if(swap)trial[rows.indexOf(a.row)].optionId=b.o.id;
                else {
                    trial[rows.indexOf(a.row)].sets-=count;
                    trial[rows.indexOf(b.row)].sets+=count;
                }
            }
            const check=auditConstructedWeek(contract,trial);
            if(check.status!=='pass')return;
            if(policy.seconds&&check.days.some(d=>overflow(d)>overflow(audit.days.find(x=>x.dayId===d.dayId))))return;
            if(goals.every(t=>check.ledgers.find(l=>l.id===t.key)?.actual>=1000*t.keep))
                best={score,pairs,check,delta,trial,replace,transfers};
        }
        // A short availability window can require moving work even when
        // every weekly target is met. Keep the same exercise and history.
        for(const day of over)for(const from of entries){
            if(from.o.dayId!==day.dayId||!canGive(from))continue;
            for(const to of entries){
                if(to.ex.id!==from.ex.id||dayOf(to)===day.dayId||!canTake(to)||!sameMuscle(from,to))continue;
                consider([[from,to]],1e6+Math.min(overflow(day),from.o.activeSeconds+from.o.restSeconds));
            }
        }
        if(policy.balance){
            const key='direct.'+policy.balance;
            const counts=new Map(dayIds.map(id=>[id,0]));
            for(const r of rows){
                const o=options.get(r.optionId);
                if(o.credits[key]===1000)counts.set(o.dayId,counts.get(o.dayId)+r.sets);
            }
            for(const from of entries){
                if(!canGive(from)||!from.direct.includes(key))continue;
                for(const to of entries){
                    const gap=counts.get(dayOf(from))-counts.get(dayOf(to));
                    if(gap>=2&&canTake(to)&&sameMuscle(from,to))
                        consider([[from,to]],100*gap+Number(from.ex.id===to.ex.id));
                }
            }
            // If a full day cannot take a set alone, return one set of
            // another existing lift. Never concentrate that lift further.
            if(!best){
                const receivers=new Map();
                for(const e of entries)if(canTake(e)&&!e.direct.includes(key)){
                    if(!receivers.has(e.ex.id))receivers.set(e.ex.id,[]);
                    receivers.get(e.ex.id).push(e);
                }
                let budget=512;
                exchanges:for(const from of entries){
                    if(!canGive(from)||!from.direct.includes(key))continue;
                    for(const to of entries){
                        const gap=counts.get(dayOf(from))-counts.get(dayOf(to));
                        if(gap<2||!canTake(to)||!sameMuscle(from,to))continue;
                        for(const out of entries){
                            if(dayOf(out)!==dayOf(to)||out.direct.includes(key)||!canGive(out))continue;
                            for(const into of receivers.get(out.ex.id)??[]){
                                if(dayOf(into)!==dayOf(from)||!sameMuscle(out,into)||out.row.sets<=into.row.sets)continue;
                                if(--budget<0)break exchanges;
                                consider([[from,to],[out,into]],100*gap+Number(from.ex.id===to.ex.id));
                            }
                        }
                    }
                }
            }
            // A second lift can share a capped visit, or open a new day.
            // Keep another exposure to the displaced muscle on that day.
            // The new lift takes N sets. Restore N sets of the displaced
            // exercise elsewhere and remove N sets of the target in total.
            if(!best&&!locked.has(policy.balance)){
                const unused=contract.options.filter(o=>o.credits[key]===1000&&
                    !rows.some(r=>options.get(r.optionId).exerciseId===o.exerciseId))
                    .map(o=>describe({optionId:o.id,sets:0}))
                    .filter(e=>e&&replaceable(e)&&canTake(e));
                let budget=512;
                search:for(const from of entries){
                    if(!from.direct.includes(key)||!canGive(from)||!replaceable(from))continue;
                    for(const next of unused){
                        const day=dayOf(next),gap=counts.get(dayOf(from))-counts.get(day);
                        if(gap<2||!sameMuscle(from,next)||entries.some(e=>dayOf(e)===day&&e.pattern===next.pattern))continue;
                        const local=entries.filter(e=>dayOf(e)===day&&e.direct.includes(key));
                        if(counts.get(day)&&(!local.length||local.some(e=>e.row.sets<e.o.maximumSets)))continue;
                        for(const out of entries){
                            const n=out.row.sets;
                            if(dayOf(out)!==day||!replaceable(out)||out.direct.includes(key)||
                                n<Math.max(2,next.o.minimumVisitSets)||n>next.o.maximumSets||
                                out.direct.some(k=>blocked.has(k)||locked.has(k.slice(7))||
                                    !entries.some(e=>e!==out&&dayOf(e)===day&&e.direct.includes(k))))continue;
                            for(const into of entries){
                                if(dayOf(into)===day||!replaceable(into)||!canTake(into)||into.ex.id!==out.ex.id||
                                    !sameMuscle(out,into)||into.row.sets+n>into.o.maximumSets)continue;
                                if(--budget<0)break search;
                                if(!spaced([[out,next]]))continue;
                                const move=Math.min(n,Math.floor(gap/2),from.row.sets-from.o.minimumVisitSets);
                                const rest=n-move;
                                const trim=local.find(e=>canGive(e)&&replaceable(e)&&sameMuscle(e,next)&&
                                    e.row.sets-rest>=e.o.minimumVisitSets);
                                if(rest&&!trim)continue;
                                const transfers=[[from,into,move]];
                                if(rest)transfers.push([trim,into,rest]);
                                consider([[out,next]],100*move*(gap-move)-rest,true,transfers);
                            }
                        }
                    }
                }
            }
            if(!best)break;
        }
        const donors=entries.filter(e=>canGive(e)&&spare(e,1));
        const targets=policy.balance?[]:entries.filter(e=>canTake(e)&&gain(e)>0);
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
        // Score complete rosters. A neutral swap can release setup time or
        // joint capacity for a second swap that cannot pass by itself.
        if(!best&&goals.some(t=>actual.get(t.key)<t.desired)){
            const alternatives=contract.options.filter(o=>!rows.some(r=>options.get(r.optionId).exerciseId===o.exerciseId))
                .map(o=>describe({optionId:o.id,sets:0})).filter(e=>e&&replaceable(e)&&canTake(e)&&
                    !entries.some(x=>x.pattern===e.pattern));
            const trades=[];
            for(const from of entries){
                if(!replaceable(from)||!duplicate(from)||
                    from.direct.some(k=>locked.has(k.slice(7))||blocked.has(k)))continue;
                for(const to of alternatives){
                    if(dayOf(to)!==dayOf(from)||from.row.sets<to.o.minimumVisitSets||
                        from.row.sets>to.o.maximumSets)continue;
                    trades.push([from,to]);
                }
            }
            function compose(pairs){
                const removed=new Set(pairs.map(([a])=>a));
                const added=pairs.map(([,b])=>b);
                if(removed.size!==pairs.length||new Set(added.map(e=>e.pattern)).size!==pairs.length)return;
                const change=new Map();
                for(const [a,b] of pairs){
                    if(!entries.some(e=>!removed.has(e)&&e.pattern===a.pattern))return;
                    for(const k of a.direct){
                        if(![...entries,...added].some(e=>!removed.has(e)&&dayOf(e)===dayOf(a)&&e.direct.includes(k)))return;
                        change.set(k,(change.get(k)??0)-a.row.sets);
                    }
                    for(const k of b.direct)change.set(k,(change.get(k)??0)+a.row.sets);
                }
                let benefit=0;
                for(const [k,n] of change){
                    const g=goals.find(t=>t.key===k);
                    if(!g||actual.get(k)+n<g.keep)return;
                    if(n>0){
                        if(n>g.desired-actual.get(k))return;
                        benefit+=n*g.weight;
                    }
                }
                if(!benefit||!spaced(pairs))return;
                const penalty=pairs.reduce((sum,[a,b])=>sum+10+Number(compound(a)!==compound(b))+
                    2*addedExposure(b).length,0);
                consider(pairs,benefit*100-penalty,true);
            }
            const useful=trades.filter(([a,b])=>b.direct.some(k=>!a.direct.includes(k)&&
                goals.some(t=>t.key===k&&actual.get(k)<t.desired)));
            for(const trade of useful)compose([trade]);
            // Round-robin across deficit-closing choices before expanding
            // deeper into supporting substitutions.
            let budget=2048;
            search:for(const helper of trades)for(const trade of useful){
                if(--budget<0)break search;
                if(trade[0]!==helper[0])compose([trade,helper]);
            }
            // Two helpers may be needed together, e.g. one frees grip
            // capacity and the other pays for the additional setup time.
            // Consider the whole transaction before accepting any change.
            if(!best&&useful.length){
                let remaining=4096;
                triples:for(let j=1;j<trades.length;j++)for(let i=0;i<j;i++){
                    const a=trades[i],b=trades[j];
                    if(--remaining<0)break triples;
                    if(a[0]===b[0]||a[1].pattern===b[1].pattern)continue;
                    for(const target of useful){
                        if(--remaining<0)break triples;
                        if(target[0]!==a[0]&&target[0]!==b[0])compose([target,a,b]);
                    }
                }
            }
        }
        if(!best)break;

        for(const [id,d] of best.delta)d.forEach((n,i)=>stress.get(id)[i]+=n);
        audit=best.check;
        for(const [a,b] of best.pairs)moves.push({from:a.o.id,to:b.o.id,step,
            ...(best.replace?{replacement:true,exerciseId:b.ex.id,
                fromCompound:compound(a),toCompound:compound(b),addedExposure:addedExposure(b).map(k=>k.slice(7))}:{})});
        for(const [a,b,sets] of best.transfers)moves.push({from:a.o.id,to:b.o.id,sets,step});
        best.trial.forEach((r,i)=>Object.assign(rows[i],r));
        if(best.replace)break;
    }
    if(!moves.length)return original;
    if(carry.size){
        const byId=new Map(rows.map(r=>[r.optionId,r]));
        rows=original.proposal.rows.map(r=>byId.get(r.optionId));
        if(rows.some(r=>!r))return original;
    }
    return {...result,proposal:{...result.proposal,rows,audit},evidence:{...result.evidence,weeklyReallocation:moves}};
}
