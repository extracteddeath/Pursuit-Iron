// Discrete equipment inventory. Values are integer hundredths of the
// declared unit; no floating conversions or default stock assumptions.
// Plate counts are pairs, so a barbell increment is twice plate weight.
const int=(v,a,b)=>Number.isSafeInteger(v)&&v>=a&&v<=b;
const amount=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=5000&&
    Math.abs(v*100-Math.round(v*100))<1e-7?Math.round(v*100):null;
const failure=reason=>({status:'inventory_unresolved',reason});
const MAX_LOAD=500000,MAX_STATES=100000,MAX_WORK=3000000;
export function resolveLoadInventory(input){
    if(!input||!['lb','kg'].includes(input.unit))return failure('INVALID_UNIT');
    let values;
    if(input.kind==='exact'){
        if(!Array.isArray(input.loads)||!int(input.loads.length,1,MAX_STATES))
            return failure('INVALID_EXACT_LOADS');
        values=input.loads.map(amount);
        if(values.some(v=>v===null))return failure('INVALID_EXACT_LOADS');
    }else if(input.kind==='grid'){
        const lo=amount(input.minimum),hi=amount(input.maximum),step=amount(input.increment);
        if(lo===null||hi===null||step===null||step===0||lo>hi||Math.floor((hi-lo)/step)+1>MAX_STATES)
            return failure('INVALID_LOAD_GRID');
        values=[];
        for(let n=lo;n<=hi;n+=step)values.push(n);
    }else if(['barbell','smith'].includes(input.kind)){
        const result=plateSearch(input,false);
        if(result.status!=='plate_search_ready')return result;
        values=[...result.reachable.keys()];
    }else return failure('UNSUPPORTED_INVENTORY');
    const loads=[...new Set(values)].sort((a,b)=>a-b);
    if(!loads.length)return failure('NO_AVAILABLE_LOAD');
    return {status:'inventory_ready',unit:input.unit,loads};
}
export function loadHundredths(value){return amount(value);}
export function loadAtOrBelow(loads,ceiling){
    let lo=0,hi=loads.length;
    while(lo<hi){const mid=(lo+hi)>>>1;if(loads[mid]<=ceiling)lo=mid+1;else hi=mid;}
    return lo===0?null:loads[lo-1];
}
export function nextLoadAbove(loads,base){
    let lo=0,hi=loads.length;
    while(lo<hi){const mid=(lo+hi)>>>1;if(loads[mid]<=base)lo=mid+1;else hi=mid;}
    return lo===loads.length?null:loads[lo];
}

// The same bounded exact search supplies available loads and loading
// instructions. A Smith machine may have an explicitly zero effective
// starting weight; a free bar must have positive weight. No conversion
// or assumed stock. Preview tie-break: fewest pairs, then heavier first.
function plateSearch(input,withLayout){
    const bar=amount(input.barWeight);
    if(bar===null||(bar===0&&input.kind!=='smith')||!Array.isArray(input.platePairs)||input.platePairs.length>30)
        return failure('INVALID_BAR_INVENTORY');
    const pairs=new Map();
    for(const p of input.platePairs){
        const w=amount(p?.weight);
        if(w===null||w===0||!int(p.pairs,0,100)||pairs.has(w))return failure('INVALID_PLATE_PAIRS');
        pairs.set(w,p.pairs);
    }
    // Descending weight makes the tie-break deterministic regardless of
    // input order. Search stores only counts for an optimal layout.
    const stock=[...pairs].sort((a,b)=>b[0]-a[0]);
    let reachable=new Map([[bar,withLayout?{count:0,counts:[]}:null]]),work=0;
    for(const [w,count] of stock){
        const next=new Map();
        for(const [load,layout] of reachable)for(let n=0;n<=count;n++){
            if(++work>MAX_WORK)return failure('INVENTORY_SEARCH_LIMIT');
            const total=load+2*w*n;
            if(total>MAX_LOAD)break;
            if(!withLayout){next.set(total,null);}
            else{
                const candidate={count:layout.count+n,counts:[...layout.counts,n]},prior=next.get(total);
                const better=prior&&candidate.count===prior.count&&candidate.counts.some((v,i)=>
                    v>prior.counts[i]&&candidate.counts.slice(0,i).every((x,j)=>x===prior.counts[j]));
                if(!prior||candidate.count<prior.count||better)next.set(total,candidate);
            }
            if(next.size>MAX_STATES)return failure('INVENTORY_SEARCH_LIMIT');
        }
        reachable=next;
    }
    return {status:'plate_search_ready',reachable,stock,bar};
}
export function reviewPlateLoading(input,target){
    if(!input||!['lb','kg'].includes(input.unit)||!['barbell','smith'].includes(input.kind))
        return failure('PLATE_INVENTORY_REQUIRED');
    const requested=amount(target);
    if(requested===null)return failure('INVALID_TARGET_LOAD');
    const search=plateSearch(input,true);
    if(search.status!=='plate_search_ready')return search;
    const loads=[...search.reachable.keys()].sort((a,b)=>a-b);
    const lower=loadAtOrBelow(loads,requested),higher=nextLoadAbove(loads,requested);
    const describe=load=>load===null?null:{total:load/100,
        perSide:search.stock.map(([w],i)=>({weight:w/100,count:search.reachable.get(load).counts[i]}))
            .filter(p=>p.count>0),totalPlates:2*search.reachable.get(load).count};
    return {status:'plate_loading_review',unit:input.unit,kind:input.kind,barWeight:search.bar/100,
        target:requested/100,exact:lower===requested,atOrBelow:describe(lower),
        nextAbove:describe(higher),shortfall:lower===null?null:(requested-lower)/100,
        // The upper option is informational only, never authorized load.
        mayAutoApply:false};
}

// A saved load convention is not interchangeable with a different
// physical loading basis. Exact/grid inventories may represent explicitly
// reviewed fixed weights; a stock list alone cannot prove its physical
// identity. Reject definite contradictions without inferring new history.
export function legacyStockCompatible(stock,conventions){
    if(!stock||!Array.isArray(conventions)||!conventions.length||
        conventions.some(c=>!['barbell_total','smith_total','dumbbell_per_hand','machine_stack','cable_stack','bodyweight','external_load'].includes(c)))
        return false;
    const i=stock.inventory,r=resolveLoadInventory(i);
    if(r.status!=='inventory_ready')return false;
    // One default stock cannot silently stand for different physical
    // conventions across the remaining saved prescriptions.
    if(new Set(conventions).size!==1)return false;
    const mode=conventions[0];
    if(mode==='bodyweight')return i.kind==='exact'&&r.loads.length===1&&r.loads[0]===0;
    if(!r.loads.some(x=>x>0))return false;
    if(i.kind==='barbell')return mode==='barbell_total';
    if(i.kind==='smith')return mode==='smith_total';
    if(stock.id==='rack:dumbbell')return mode==='dumbbell_per_hand';
    // Generic external loading needs explicitly reviewed numeric stock.
    // It does not authorize use of archived actuals with an unknown basis.
    return ['exact','grid'].includes(i.kind);
}
