// Deliberately weaken isolated copies of the CI evidence collector.
// No repository source edits, workflow mutations, or persisted fixture changes.
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,writeFileSync,copyFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';

const source=new URL('./m3e-evidence.mjs',import.meta.url);
const test=new URL('./m3e-evidence.test.mjs',import.meta.url);
const original=readFileSync(source,'utf8');
const mutations=[
  {name:'partial-pagination',from:"assert.equal(entries.length,total,'Incomplete API pagination');",to:'',expected:'pagination requires every unique expected entry'},
  {name:'stale-job-attempt',from:'&&j.run_attempt===r.run_attempt',to:'',expected:'wrong SHA, branch, event, run and attempt must fail closed'},
  {name:'missing-milestone-workflow',from:"if(found.length!==1){blockers.push({path,reason:found.length?'ambiguous runs':'missing run'});continue;}",to:'if(found.length!==1)continue;',expected:'focused green is not milestone green'},
  {name:'release-authorization',from:'releaseAuthorized:false',to:'releaseAuthorized:true',expected:'full required CI is green only with exact successful jobs; never authorizes release'},
];
const root=mkdtempSync(join(tmpdir(),'iron-evidence-mutants-'));
try{
  const run=code=>{
    writeFileSync(join(root,'m3e-evidence.mjs'),code);
    copyFileSync(test,join(root,'m3e-evidence.test.mjs'));
    const result=spawnSync(process.execPath,['--test','--test-reporter=tap','m3e-evidence.test.mjs'],{cwd:root,encoding:'utf8',timeout:30000});
    assert.ok(!result.error&&!result.signal,'Test process did not run');
    return result;
  };
  const baseline=run(original);
  assert.equal(baseline.status,0,baseline.stdout+baseline.stderr);
  for(const m of mutations){
    assert.equal(original.split(m.from).length,2,'Mutation target must match exactly once: '+m.name);
    const result=run(original.replace(m.from,m.to));
    assert.equal(result.status,1,'Mutant survived: '+m.name);
    assert.ok(result.stdout.split('\n').some(line=>/^not ok \d+ - /.test(line)&&line.includes(m.expected)), 'Expected assertion not detected: '+m.name+'\n'+result.stdout);
    console.log('IRON_EVIDENCE_MUTANT_KILLED '+m.name);
  }
  console.log('IRON_EVIDENCE_MUTATIONS '+mutations.length+'/'+mutations.length);
}finally{rmSync(root,{recursive:true,force:true});}
