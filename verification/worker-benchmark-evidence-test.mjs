import assert from 'node:assert/strict';
import { contractGroups, contractPartition, integrationPartitions } from './contract-registry.mjs';
import { summarizeWorkerBenchmark } from './worker-benchmark-evidence.mjs';
const builds=[1095,1096],expectedNames=['standalone','forecast'],pairCount=3;
const rows=expectedNames.flatMap(name=>builds.flatMap((build,b)=>Array.from({length:pairCount},(_,pair)=>
    ['cold','warm'].map(temperature=>({name,build,pair,temperature,ms:(temperature==='cold'?20:10)+pair+(b?5:0),
        programmingHash:(b?'b':'a').repeat(64)}))).flat()));
const evalRows=results=>summarizeWorkerBenchmark({builds,expectedNames,pairCount,results});
const normal=evalRows(rows);
assert.deepEqual(normal.issues,[]);
assert.equal(normal.summary.length,8);
assert.equal(normal.paired.length,4);
assert.deepEqual(normal.summary[0],{name:'standalone',build:1095,temperature:'cold',n:3,median:21,p95:22,max:22});
assert.ok(normal.paired.every(p=>p.n===3&&p.medianDeltaMs===5));
assert.ok(evalRows(rows.slice(1)).issues.some(x=>x.type==='missing_sample'&&x.build===1095));
assert.ok(evalRows([...rows,rows[0]]).issues.some(x=>x.type==='duplicate_sample'));
assert.ok(evalRows(rows.map((r,i)=>i===0?{...r,error:'baseline refused'}:r)).issues.some(x=>x.type==='execution_failure'));
assert.ok(evalRows(rows.map((r,i)=>i===0?{...r,programmingHash:'c'.repeat(64)}:r)).issues.some(x=>x.type==='programming_drift'));
assert.ok(evalRows(rows.map((r,i)=>i===0?{...r,ms:NaN}:r)).issues.some(x=>x.type==='invalid_sample'));
assert.ok(evalRows(rows.filter(r=>r.name!=='forecast')).issues.some(x=>x.type==='missing_sample'&&x.name==='forecast'));
assert.ok(evalRows(rows.map((r,i)=>i===0?{...r,name:'unexpected'}:r)).issues.some(x=>x.type==='invalid_sample'));
assert.deepEqual(evalRows(rows.slice().reverse()),normal,'Sample arrival order cannot affect valid summary');
console.log('PASS worker benchmark evidence: complete pairs, exact medians, missing baseline, refusal, duplicates, drift, invalid input and order independence.');

const full=contractPartition('integration');
const partitioned=integrationPartitions.flatMap(p=>contractPartition('integration',p));
assert.equal(new Set(partitioned).size,partitioned.length,'Partitions cannot execute duplicate gates');
assert.deepEqual([...partitioned].sort(),[...full].sort(),'Every integration gate is still required');
for(const group of Object.keys(contractGroups))assert.deepEqual(contractPartition(group),contractGroups[group]);
assert.throws(()=>contractPartition('generation','remaining'));
assert.throws(()=>contractPartition('integration','misspelled'));
console.log('PASS integration partition registry: exhaustive, disjoint, explicit and preserves default full runs.');
