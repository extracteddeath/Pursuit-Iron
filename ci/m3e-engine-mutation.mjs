// Source mutation audit for the existing ordinary progression engine.
// Two detached temporary worktrees of exactly HEAD, no pushes or workflow actions.
import assert from 'node:assert/strict';
import {execFileSync,spawn} from 'node:child_process';
import {mkdtempSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const git=(cwd,...args)=>execFileSync('git',['-C',cwd,...args],{encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
const root=git(process.cwd(),'rev-parse','--show-toplevel'),sha=git(root,'rev-parse','HEAD');
if(process.env.GITHUB_SHA)assert.equal(sha,process.env.GITHUB_SHA,'Exact CI checkout required');
const temporary=mkdtempSync(join(tmpdir(),'iron-engine-mutation-'));
const files=['package.json',...['double-progression.test','double-progression','load-inventory','mixed-equipment-receipts','rep-flex','phase-load-continuity','load-transition','strength-loading','strength-intensity-curve'].map(x=>'rewrite-engine/'+x+'.mjs')];
const progression='rewrite-engine/double-progression.mjs',transition='rewrite-engine/load-transition.mjs';
const mutations=[
  {name:'cross-machine-history',file:progression,from:'identityFields.every(k=>a[k]===b[k])',to:"identityFields.filter(k=>k!=='equipmentInstanceId').every(k=>a[k]===b[k])",expected:'different machine, attachment, unit and future receipt are not history references'},
  {name:'unverified-receipt',file:progression,from:'if(h.verified!==true||h.completed!==true||!text(h.receiptId)||',to:'if(h.completed!==true||!text(h.receiptId)||',expected:'latest incompatible evidence, mixed loads and missing positions fail without invented targets'},
  {name:'single-miss-reduction',file:progression,from:'if(hardMisses.length>=Math.ceil(p.sets/2)){',to:'if(hardMisses.length>=1){',expected:'one difficult miss does not justify a reduction; majority evidence is required'},
  {name:'unbounded-stock-step',file:transition,from:'if(baseline<=0||next*100>baseline*110)',to:'if(baseline<=0)',expected:'discrete stock is not permission for excessive increases or decreases'},
];
const lanes=[];
function run(cwd){return new Promise((resolve,reject)=>{
  const child=spawn(process.execPath,['--test','--test-reporter=tap','rewrite-engine/double-progression.test.mjs'],{cwd,stdio:['ignore','pipe','pipe']});
  let stdout='',stderr='';child.stdout.on('data',x=>stdout+=x);child.stderr.on('data',x=>stderr+=x);
  child.on('error',reject);child.on('close',(status,signal)=>resolve({status,signal,stdout,stderr}));
});}
try{
  const started=performance.now();
  for(let i=0;i<2;i++){
    const path=join(temporary,'lane-'+i);
    git(root,'worktree','add','--detach','--no-checkout',path,sha);lanes.push(path);
    git(path,'checkout',sha,'--',...files);
    assert.equal(git(path,'rev-parse','HEAD'),sha);
  }
  const baseline=await run(lanes[0]);assert.equal(baseline.status,0,baseline.stdout+baseline.stderr);
  const results=await Promise.allSettled(lanes.map(async(cwd,lane)=>{
    for(const m of mutations.filter((_,i)=>i%lanes.length===lane)){
      const path=join(cwd,m.file),original=readFileSync(path,'utf8');
      assert.equal(original.split(m.from).length,2,'Mutation target must be unique: '+m.name);
      try{
        writeFileSync(path,original.replace(m.from,m.to));
        const r=await run(cwd);
        assert.equal(r.signal,null,'Mutant process interrupted');
        assert.equal(r.status,1,'Mutant survived: '+m.name);
        assert(r.stdout.split('\n').some(s=>/^not ok \d+ - /.test(s)&&s.includes(m.expected)),'Expected assertion missing: '+m.name+'\n'+r.stdout+r.stderr);
        console.log('IRON_ENGINE_MUTANT_KILLED '+m.name);
      }finally{writeFileSync(path,original);}
    }
  }));
  for(const result of results)if(result.status==='rejected')throw result.reason;
  console.log('IRON_ENGINE_MUTATIONS '+mutations.length+'/'+mutations.length+' '+JSON.stringify({sha,lanes:lanes.length,elapsedMs:Math.round(performance.now()-started)}));
}finally{
  // Only paths allocated by this invocation; never remove a caller's worktree.
  for(const lane of lanes.reverse())git(root,'worktree','remove','--force',lane);
  rmSync(temporary,{recursive:true,force:true});
}
