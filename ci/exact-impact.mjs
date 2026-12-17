// Pipe the jobs response for one GitHub Actions run attempt to stdin.
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {selectGates,gates} from './m3e-focused-runner.mjs';

const [sha,run,attempt]=process.argv.slice(2);
assert.match(sha??'',/^[0-9a-f]{40}$/);
assert.match(run??'',/^[1-9][0-9]*$/);
assert.match(attempt??'',/^[1-9][0-9]*$/);
const git=(...args)=>execFileSync('git',args,{encoding:'utf8',maxBuffer:32*1024*1024});
const paths=(...args)=>git(...args).split('\0').filter(Boolean).sort();
const parent=git('rev-parse',sha+'^1').trim();
const changes=paths('diff','--no-renames','--name-only','-z',parent,sha);
const files=new Set(paths('ls-tree','-r','--name-only','-z',sha));
const {mode,selected}=selectGates(changes,{fileExists:p=>files.has(p)});
const response=JSON.parse(readFileSync(0,'utf8'));
assert.ok(response.jobs.length>0&&response.jobs.length===response.total_count,'Incomplete jobs response');
const jobs=response.jobs.map(job=>{
    assert.ok(job.head_sha===sha&&String(job.run_id)===run&&String(job.run_attempt)===attempt,'Job provenance mismatch');
    return {id:job.id,status:job.status,conclusion:job.conclusion,
        failedSteps:job.steps.filter(s=>s.conclusion==='failure').map(s=>s.number)};
}).sort((a,b)=>a.id-b.id);
console.log(JSON.stringify({sha,parent,run,attempt,jobs,changes,focusedImpact:{mode,
    inventory:gates.length,selected:selected.map(g=>g.name)}},null,2));
