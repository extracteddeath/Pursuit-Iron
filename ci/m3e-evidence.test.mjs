import {test} from 'node:test';
import assert from 'node:assert/strict';
import {flattenPages,summarize,milestoneJobs} from './m3e-evidence.mjs';
const sha='a'.repeat(40),branch='draft/m3e-numeric-history-after-b926';
const fixture=()=>{
 const runs=Object.keys(milestoneJobs).map((path,i)=>({id:i+1,path,head_sha:sha,head_branch:branch,event:'push',run_attempt:2,status:'completed',conclusion:'success'}));
 const jobs=runs.map(r=>milestoneJobs[r.path].map((name,i)=>({id:r.id*100+i,name,head_sha:sha,run_id:r.id,run_attempt:2,status:'completed',conclusion:'success',started_at:'2026-12-17T01:00:00Z',completed_at:'2026-12-17T01:01:00Z',steps:[]})));
 return {runs,jobs};
};
const report=(f,options={milestone:true})=>summarize(sha,f.runs,f.jobs,options);
test('full required CI is green only with exact successful jobs; never authorizes release',()=>{const r=report(fixture());assert.equal(r.status,'required-ci-green');assert.equal(r.releaseAuthorized,false);assert.deepEqual(r.metrics,{runs:5,jobs:7,completedJobMs:420000,longestJobMs:60000});});
test('focused green is not milestone green',()=>{const f=fixture();f.runs.pop();f.jobs.pop();assert.equal(report(f,{milestone:false}).status,'observed-ci-green');assert.equal(report(f).status,'not-green');});
test('absent and empty required job responses refuse',()=>{const f=fixture();f.jobs[0]=[];assert.equal(report(f).status,'not-green');assert.equal(summarize(sha,[],[],{milestone:true}).status,'missing');});
test('queued, skipped, cancelled and failed required jobs refuse and report failure steps',()=>{for(const conclusion of [null,'skipped','cancelled','failure']){const f=fixture();Object.assign(f.jobs[0][0],{status:conclusion?'completed':'queued',conclusion,steps:[{number:4,name:'Actual regression',conclusion:'failure'}]});const r=report(f);assert.equal(r.status,'not-green');assert.deepEqual(r.runs.find(x=>x.id===1).jobs[0].failedSteps,[{number:4,name:'Actual regression'}]);}});
test('wrong SHA, branch, event, run and attempt must fail closed',()=>{for(const [target,key,value] of [['run','head_sha','b'.repeat(40)],['run','head_branch','main'],['run','event','workflow_dispatch'],['job','head_sha','b'.repeat(40)],['job','run_id',42],['job','run_attempt',1]]){const f=fixture();(target==='run'?f.runs[0]:f.jobs[0][0])[key]=value;assert.throws(()=>report(f),/provenance/);}});
test('duplicate matching workflow runs cannot establish milestone evidence',()=>{const f=fixture();f.runs.push({...f.runs[0],id:90});f.jobs.push([{...f.jobs[0][0],id:9000,run_id:90}]);assert.equal(report(f).status,'not-green');});
test('pagination requires every unique expected entry',()=>{const p=[{total_count:2,jobs:[{id:1}]},{total_count:2,jobs:[{id:2}]}];assert.equal(flattenPages(p,'jobs').length,2);assert.throws(()=>flattenPages(p.slice(0,1),'jobs'),/Incomplete/);assert.throws(()=>flattenPages([p[0],p[0]],'jobs'),/Duplicate/);assert.throws(()=>flattenPages([p[0],{...p[1],total_count:3}],'jobs'),/changed/);});
