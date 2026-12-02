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
    }else if(input.kind==='barbell'){
        const bar=amount(input.barWeight);
        if(bar===null||bar===0||!Array.isArray(input.platePairs)||input.platePairs.length>30)
            return failure('INVALID_BAR_INVENTORY');
        const pairs=new Map();
        for(const p of input.platePairs){
            const w=amount(p?.weight);
            if(w===null||w===0||!int(p.pairs,0,100)||pairs.has(w))
                return failure('INVALID_PLATE_PAIRS');
            pairs.set(w,p.pairs);
        }
        let reachable=new Set([bar]),work=0;
        for(const [w,count] of [...pairs].sort((a,b)=>a[0]-b[0])){
            const next=new Set();
            for(const load of reachable)for(let n=0;n<=count;n++){
                if(++work>MAX_WORK)return failure('INVENTORY_SEARCH_LIMIT');
                const total=load+2*w*n;
                if(total>MAX_LOAD)break;
                next.add(total);
                if(next.size>MAX_STATES)return failure('INVENTORY_SEARCH_LIMIT');
            }
            reachable=next;
        }
        values=[...reachable];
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
