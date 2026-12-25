import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const count=10;
const clock=()=>performance.now();
const measure=async fn=>{const start=clock(),value=await fn();return {value,ms:clock()-start};};
async function load(){
    const [fixture,engine]=await Promise.all([import('./benchmark-fixture.mjs'),import('./plan-operations.mjs')]);
    return {...fixture,...engine};
}
async function sample(api,minutes){
    const {preferences,input}=api.focusedCycleFixture(minutes);
    const construction={kind:'automatic',preferences,input};
    const empty={revision:0,plans:[],history:[]};
    const req={operation:'create_cycle',expectedWorkspaceRevision:0,targetPolicyVersion:'rewrite-v1',
        newPlanId:'benchmark',preferences,construction};
    const create=await measure(()=>api.reviewPlanOperation(empty,req));
    assert.equal(create.value.status,'operation_review',JSON.stringify(create.value.detail));
    const approval=r=>({accepted:true,fingerprint:r.approvalFingerprint});
    const apply=await measure(()=>api.applyPlanOperation(empty,create.value,approval(create.value)));
    assert.equal(apply.value.status,'operation_applied_for_persistence');
    const w=apply.value.workspace,p=w.plans[0],weeks=p.weeks;
    assert.equal(weeks.length,18);
    const sets=weeks.map(x=>x.audit.workingSets);
    assert.ok(sets[9]>=130&&sets[10]>=Math.ceil(sets[9]*.5)&&sets[17]<sets[15],String(sets));
    assert.ok(weeks.every(x=>x.audit.status==='pass'&&x.audit.days.every(d=>d.seconds<=minutes*60)&&
        x.sessions.every(s=>s.exercises.every(e=>e.sets>=2))));
    const edit={...req,operation:'optimize',sourcePlanId:p.id,expectedPlanRevision:p.revision,
        expectedWorkspaceRevision:w.revision,scopeWeekIds:weeks.map(x=>x.id)};
    const noop=await measure(()=>api.reviewPlanOperation(w,edit));
    assert.equal(noop.value.status,'operation_unchanged',JSON.stringify(noop.value.detail));
    const changed=await measure(()=>api.reviewPlanOperation(w,{...edit,operation:'refresh',targetPolicyVersion:'rewrite-v2'}));
    assert.equal(changed.value.status,'operation_review',JSON.stringify(changed.value.detail));
    assert.deepEqual(changed.value.proposal.plan.weeks.map(x=>x.sessions),weeks.map(x=>x.sessions));
    return {createReviewMs:create.ms,applyMs:apply.ms,optimizeNoopMs:noop.ms,refreshReviewMs:changed.ms,
        sets,executableHash:await api.fingerprint(weeks.map(x=>x.sessions))};
}
function stats(xs){
    const sorted=[...xs].sort((a,b)=>a-b),round=x=>Math.round(x*100)/100;
    return {min:round(sorted[0]),median:round((sorted[4]+sorted[5])/2),
        p95NearestRank:round(sorted[Math.ceil(sorted.length*.95)-1]),max:round(sorted.at(-1))};
}
if(process.argv[2]==='--child'){
    const start=clock(),api=await load(),importMs=clock()-start;
    const result=await sample(api,Number(process.argv[3]));
    console.log(JSON.stringify({...result,importMs}));
}else{
    for(const minutes of [90,120]){
        const cold=[],warm=[];
        for(let i=0;i<count;i++){
            const start=clock(),child=spawnSync(process.execPath,[fileURLToPath(import.meta.url),'--child',String(minutes)],
                {encoding:'utf8',timeout:30000,maxBuffer:1024*1024});
            assert.equal(child.status,0,child.stderr||String(child.error));
            cold.push({...JSON.parse(child.stdout.trim()),processWallMs:clock()-start});
        }
        const api=await load();await sample(api,minutes); // excluded warm-up
        for(let i=0;i<count;i++)warm.push(await sample(api,minutes));
        const all=[...cold,...warm];
        assert.ok(all.every(x=>x.executableHash===all[0].executableHash),'non-deterministic executable output');
        const summarize=rows=>Object.fromEntries(Object.keys(rows[0]).filter(k=>k.endsWith('Ms')).map(k=>[k,stats(rows.map(r=>r[k]))]));
        console.log('REWRITE_BENCHMARK '+JSON.stringify({minutes,node:process.version,samplesPerMode:count,
            cold:summarize(cold),warm:summarize(warm),sets:all[0].sets,executableHash:all[0].executableHash,
            raw:{cold,warm}}));
    }
}
