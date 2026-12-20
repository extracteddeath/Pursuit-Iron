// Read-only exact-head Actions evidence. No run creation, cancellation, or publication.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';

const repository='extracteddeath/Pursuit-Iron';
const branch='draft/m3e-numeric-history-after-b926';
export const milestoneJobs={
  '.github/workflows/m3e-focused-prototype-engine-contracts.yml':['contracts'],
  '.github/workflows/m3e-milestone-regression.yml':['full-kernel','controlled-engine-benchmark'],
  '.github/workflows/m3e-feature-batch.yml':['source-contracts','targeted-browser'],
  '.github/workflows/iron-native-portable.yml':['kotlin'],
  '.github/workflows/iron-focused-migration-share.yml':['focused-contracts'],
};
const positiveId=n=>Number.isSafeInteger(n)&&n>0;
const exactSha=s=>typeof s==='string'&&/^[0-9a-f]{40}$/.test(s);
export function flattenPages(pages,key){
  assert.ok(Array.isArray(pages)&&pages.length>0,'Missing API pages');
  const total=pages[0].total_count;
  assert.ok(Number.isSafeInteger(total)&&total>=0,'Invalid API total');
  const entries=pages.flatMap(p=>{assert.equal(p.total_count,total,'API total changed during collection');assert.ok(Array.isArray(p[key]));return p[key]});
  assert.equal(entries.length,total,'Incomplete API pagination');
  assert.ok(entries.every(x=>positiveId(x.id))&&new Set(entries.map(x=>x.id)).size===total,'Duplicate or invalid API ID');
  return entries;
}
function elapsed(start,end){
  if(!start||!end)return null;
  const ms=Date.parse(end)-Date.parse(start);
  assert.ok(Number.isFinite(ms)&&ms>=0,'Invalid job timestamps');return ms;
}
export function summarize(sha,runs,jobLists,{milestone=false}={}){
  assert.ok(exactSha(sha),'Supply a full exact commit SHA');
  assert.ok(runs.length===jobLists.length,'Missing job responses');
  assert.ok(new Set(runs.map(r=>r.id)).size===runs.length,'Duplicate runs');
  const rows=runs.map((r,i)=>{
    assert.ok(r.head_sha===sha&&r.head_branch===branch&&r.event==='push','Run provenance mismatch');
    assert.ok(positiveId(r.id)&&positiveId(r.run_attempt)&&typeof r.path==='string','Invalid run identity');
    const jobs=jobLists[i];
    assert.ok(new Set(jobs.map(j=>j.id)).size===jobs.length,'Duplicate jobs');
    const mapped=jobs.map(j=>{
      assert.ok(positiveId(j.id)&&j.head_sha===sha&&j.run_id===r.id&&j.run_attempt===r.run_attempt,'Job provenance mismatch');
      assert.ok(typeof j.name==='string'&&Array.isArray(j.steps),'Incomplete job details');
      return {id:j.id,name:j.name,status:j.status,conclusion:j.conclusion,ms:elapsed(j.started_at,j.completed_at),failedSteps:j.steps.filter(s=>s.conclusion==='failure').map(s=>({number:s.number,name:s.name}))};
    }).sort((a,b)=>a.name.localeCompare(b.name)||a.id-b.id);
    return {id:r.id,attempt:r.run_attempt,path:r.path,status:r.status,conclusion:r.conclusion,jobs:mapped};
  }).sort((a,b)=>a.path.localeCompare(b.path)||a.id-b.id);
  const required=milestone?Object.entries(milestoneJobs):[];
  const blockers=[];
  for(const [path,names] of required){
    const found=rows.filter(r=>r.path===path);
    if(found.length!==1){blockers.push({path,reason:found.length?'ambiguous runs':'missing run'});continue;}
    const run=found[0];
    if(run.status!=='completed'||run.conclusion!=='success')blockers.push({path,reason:'run not successful'});
    for(const name of names){
      const jobs=run.jobs.filter(j=>j.name===name);
      if(jobs.length!==1||jobs[0].status!=='completed'||jobs[0].conclusion!=='success')blockers.push({path,job:name,reason:'required job missing or not successful'});
    }
  }
  // Account for every observed result, including unrelated failures and incomplete responses.
  for(const r of rows){
    if(r.status!=='completed'||r.conclusion!=='success'||!r.jobs.length||r.jobs.some(j=>j.status!=='completed'||j.conclusion!=='success'))blockers.push({path:r.path,run:r.id,reason:'observed run or job incomplete/non-success'});
  }
  const allJobs=rows.flatMap(r=>r.jobs);
  return {sha,scope:milestone?'milestone':'observed-push-runs',status:!rows.length?'missing':blockers.length?'not-green':milestone?'required-ci-green':'observed-ci-green',releaseAuthorized:false,
    runs:rows,blockers,metrics:{runs:rows.length,jobs:allJobs.length,completedJobMs:allJobs.reduce((n,j)=>n+(j.ms??0),0),longestJobMs:Math.max(0,...allJobs.map(j=>j.ms??0))}};
}
function api(endpoint,key){
  const pages=JSON.parse(execFileSync('gh',['api','--paginate','--slurp',endpoint],{encoding:'utf8',maxBuffer:64*1024*1024}));
  return flattenPages(pages,key);
}
function main(){
  const args=process.argv.slice(2),sha=args[0];
  assert.ok(exactSha(sha)&&args.slice(1).every(a=>a==='--milestone')&&args.length<=2,'Usage: node ci/m3e-evidence.mjs FULL_SHA [--milestone]');
  const runs=api(`repos/${repository}/actions/runs?head_sha=${sha}&event=push&per_page=100`,'workflow_runs');
  const jobs=runs.map(r=>{assert.ok(positiveId(r.id)&&positiveId(r.run_attempt));return api(`repos/${repository}/actions/runs/${r.id}/attempts/${r.run_attempt}/jobs?per_page=100`,'jobs')});
  const report=summarize(sha,runs,jobs,{milestone:args.includes('--milestone')});
  // Refuse a report if the current run attempt changed while we fetched jobs.
  const again=api(`repos/${repository}/actions/runs?head_sha=${sha}&event=push&per_page=100`,'workflow_runs');
  const signature=rs=>JSON.stringify(rs.map(r=>[r.id,r.run_attempt,r.status,r.conclusion]).sort((a,b)=>a[0]-b[0]));
  assert.equal(signature(again),signature(runs),'Runs changed during collection; rerun');
  console.log(JSON.stringify(report,null,2));
  if(!['required-ci-green','observed-ci-green'].includes(report.status))process.exitCode=1;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main();
