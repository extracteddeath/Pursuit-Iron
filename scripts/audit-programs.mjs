// Program audit across setups: builds the programs the builder would create
// for many setups through the shared engine bundle (the one both apps run)
// and checks each against rewrite-engine/program-audit.mjs. Prints the
// violations by rule and writes the full results as JSON for the review page.
//   node scripts/audit-programs.mjs [out.json] [--quick] [--only=<split>]
import vm from 'node:vm';import {randomBytes} from 'node:crypto';import {readFileSync,writeFileSync,mkdtempSync} from 'node:fs';
import {execFileSync} from 'node:child_process';import {tmpdir} from 'node:os';import {join} from 'node:path';
import {BUILDER_SPLITS} from '../rewrite-engine/browser-builder-choices.mjs';
const args=process.argv.slice(2),out=args.find(a=>!a.startsWith('--'))??null,quick=args.includes('--quick');
const only=args.find(a=>a.startsWith('--only='))?.slice(7);
// Narrow any dimension: --minutes=60 --experience=advanced,intermediate --count=5 ...
const pick=(name,all)=>{const v=args.find(a=>a.startsWith('--'+name+'='))?.slice(name.length+3);return v?all.filter(x=>v.split(',').includes(String(x))):all;};
const bundle=join(mkdtempSync(join(tmpdir(),'audit-')),'engine.js');
execFileSync(process.execPath,[new URL('./build-shared-engine.mjs',import.meta.url).pathname,bundle],{stdio:'pipe'});
const ctx=vm.createContext({});vm.runInContext(readFileSync(bundle,'utf8'),ctx);const E=vm.runInContext('PursuitEngine',ctx);
const ent=()=>randomBytes(32).toString('hex');await E.open(null,ent(),'2026-12-14');
const call=async(m,a)=>{const r=JSON.parse(await E.call(m,JSON.stringify(a),ent()));if(r.error)throw new Error(r.error+' '+r.message);return r.result;};
const GYM=['barbell','bench','rack','dumbbell','machine','cable','smith','inclinebench','leg_press','pullup_bar'];
const base={operation:'create_cycle',barbellCap:2,equipment:GYM,allowBodyweight:true,allowTricepsOnLower:true,allowSupersets:false,
    includeWarmups:true,automaticPairing:'none',strengthStyle:'top_backoff',anchors:[],excludedExerciseIds:[]};
const CYCLES={hypertrophy:[{phase:'hypertrophy_accumulation',weeks:6}],
    powerbuilding:[{phase:'hypertrophy_accumulation',weeks:6},{phase:'strength_accumulation',weeks:6},{phase:'peak',weeks:2}]};
const setups=[];
for(const [split,counts] of Object.entries(BUILDER_SPLITS)){
    if(split==='custom'||only&&split!==only)continue;
    for(const count of pick('count',counts))for(const experience of pick('experience',quick?['advanced']:['novice','intermediate','advanced']))
        for(const volumeApproach of pick('volume',quick?['balanced']:['minimalist','balanced','high_volume']))
            for(const minutes of pick('minutes',quick?[90]:[60,90]))for(const cycle of pick('cycle',quick?['powerbuilding']:Object.keys(CYCLES)))
                for(const focus of pick('focus',quick?['none']:['none','arms']))
                    setups.push({split,count,experience,volumeApproach,minutes,cycle,focus});
}
const results=[],byRule={};let built=0,refused=0;
const t0=Date.now();
for(const s of setups){
    const choices={...base,name:'Audit',split:s.split,count:s.count,experience:s.experience,volumeApproach:s.volumeApproach,minutes:s.minutes,
        phases:CYCLES[s.cycle],musclePriorities:s.focus==='arms'?{biceps:'high',triceps:'high'}:{},
        // A powerbuilding cycle gets the goal's main lifts, as the builder sends it.
        ...(s.cycle==='powerbuilding'?{mainLifts:'powerbuilding'}:{})};
    let r;try{r=await call('auditPlanFromChoices',choices);}catch(e){r={status:'error',reason:String(e).slice(0,200)};}
    if(!r?.weeks){refused++;results.push({setup:s,status:r?.status,reason:r?.reason??null});continue;}
    built++;
    for(const x of r.violations)(byRule[x.rule]??=[]).push({...x,setup:s});
    results.push({setup:s,status:r.status,violations:r.violations,weeks:r.weeks});
}
const failed=results.filter(r=>r.violations?.length).length;
console.log(`setups ${setups.length} · built ${built} · refused ${refused} · failing ${failed} · ${Math.round((Date.now()-t0)/1000)} s`);
for(const [rule,list] of Object.entries(byRule).sort((a,b)=>b[1].length-a[1].length)){
    const setupsHit=new Set(list.map(x=>JSON.stringify(x.setup))).size;
    console.log(rule.padEnd(26),String(list.length).padStart(5),'in',setupsHit,'setups · e.g.',JSON.stringify({...list[0],setup:undefined,rule:undefined}).slice(0,160),
        `${list[0].setup.split}/${list[0].setup.count}d/${list[0].setup.experience}/${list[0].setup.volumeApproach}/${list[0].setup.minutes}m/${list[0].setup.cycle}/${list[0].setup.focus}`);
}
if(out)writeFileSync(out,JSON.stringify({generatedAt:new Date().toISOString(),results}));
process.exitCode=failed?1:0;
