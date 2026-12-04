// Pure evidence reduction: no browser, network or timing dependencies.
const median=values=>{
    const a=[...values].sort((x,y)=>x-y),n=a.length;
    return n?(a[Math.floor((n-1)/2)]+a[Math.ceil((n-1)/2)])/2:null;
};
const p95=values=>{
    const a=[...values].sort((x,y)=>x-y);
    return a.length?a[Math.ceil(.95*a.length)-1]:null;
};
export function summarizeWorkerBenchmark({builds,expectedNames,pairCount,results}){
    const issues=[],summary=[],paired=[];
    const temperatures=['cold','warm'];
    const byKey=new Map(),key=(name,build,pair,temp)=>JSON.stringify([name,build,pair,temp]);
    for(const row of results){
        if(row.error){issues.push({type:'execution_failure',name:row.name,build:row.build,pair:row.pair,error:row.error});continue;}
        if(!expectedNames.includes(row.name)||!builds.includes(row.build)||!Number.isInteger(row.pair)||row.pair<0||row.pair>=pairCount||
            !temperatures.includes(row.temperature)||!Number.isFinite(row.ms)||row.ms<0||typeof row.programmingHash!=='string'||!/^[a-f0-9]{64}$/.test(row.programmingHash)){
            issues.push({type:'invalid_sample',name:row.name,build:row.build,pair:row.pair,temperature:row.temperature});continue;
        }
        const k=key(row.name,row.build,row.pair,row.temperature);
        if(byKey.has(k)){issues.push({type:'duplicate_sample',key:k});continue;}
        byKey.set(k,row);
    }
    for(const name of expectedNames){
        for(const build of builds){
            const hashes=new Set();
            for(const temperature of temperatures){
                const times=[];
                for(let pair=0;pair<pairCount;pair++){
                    const sample=byKey.get(key(name,build,pair,temperature));
                    if(!sample){issues.push({type:'missing_sample',name,build,pair,temperature});continue;}
                    times.push(sample.ms);hashes.add(sample.programmingHash);
                }
                if(times.length)summary.push({name,build,temperature,n:times.length,median:median(times),p95:p95(times),max:Math.max(...times)});
            }
            if(hashes.size>1)issues.push({type:'programming_drift',name,build,hashes:[...hashes]});
        }
        for(const temperature of temperatures){
            const deltas=[],ratios=[];
            for(let pair=0;pair<pairCount;pair++){
                const a=byKey.get(key(name,builds[0],pair,temperature)),b=byKey.get(key(name,builds[1],pair,temperature));
                if(!a||!b)continue;
                deltas.push(b.ms-a.ms);
                if(a.ms>0)ratios.push(b.ms/a.ms);
            }
            paired.push({name,temperature,n:deltas.length,medianDeltaMs:median(deltas),
                ratioSamples:ratios.length,medianRatio:median(ratios)});
        }
    }
    return {summary,paired,issues};
}
