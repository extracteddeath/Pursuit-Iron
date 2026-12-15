// Development-only exact gate inventory copied from the prior focused workflow.
// Each command retains its original test names and required evidence markers.
import {spawn,spawnSync} from 'node:child_process';
import {existsSync,mkdtempSync,mkdirSync,openSync,closeSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {performance} from 'node:perf_hooks';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';

export const gates=[
  {
    "name": "Compare all original production topology families and frequencies",
    "command": "node rewrite-engine/original-engine-topology-parity.mjs",
    "tests": []
  },
  {
    "name": "Check changed browser and engine module syntax",
    "command": "for module in browser-training-view browser-training-screen browser-training-controller browser-builder-choices browser-builder-draft automatic-topologies scheduled-workout session-runtime warmup-policy; do\n  node --check \"rewrite-engine/$module.mjs\"\ndone",
    "tests": []
  },
  {
    "name": "Exact injury protection Undo after cold clock recovery",
    "command": "set -o pipefail\nnode --test rewrite-engine/injury-adjustment.test.mjs | tee \"$RUNNER_TEMP/prototype-injury-undo.log\"\ntest \"$(grep -Fc '# M3E_F17_INJURY_UNDO_CLOCK_RECOVERY ' \"$RUNNER_TEMP/prototype-injury-undo.log\")\" = 2\ntest \"$(grep -Fc '# M3E_INJURY_LOAD_PROTECTION ' \"$RUNNER_TEMP/prototype-injury-undo.log\")\" = 1\ntest \"$(grep -Fc '# M3E_REVIEWED_INJURY_RETURN_PROGRESSION ' \"$RUNNER_TEMP/prototype-injury-undo.log\")\" = 1\ngrep -F '# M3E_INJURY_RETURN_SOURCE_RECONCILIATION ' \"$RUNNER_TEMP/prototype-injury-undo.log\"",
    "tests": [
      "rewrite-engine/injury-adjustment.test.mjs"
    ]
  },
  {
    "name": "Reviewed initial and stale training-max proposals",
    "command": "set -o pipefail\nnode --test --test-name-pattern='actual registered in-workout percentage discovery|actual registered stale initial training max|actual reviewed same-workout training-max fraction' rewrite-engine/training-max.test.mjs | tee \"$RUNNER_TEMP/prototype-max-policy.log\"\ntest \"$(grep -Fc '# M3E_REVIEWED_INITIAL_TRAINING_MAX_PERCENT ' \"$RUNNER_TEMP/prototype-max-policy.log\")\" = 2\ngrep -F '# M3E_PERCENTAGE_DISCOVERY_FROM_ACTUAL ' \"$RUNNER_TEMP/prototype-max-policy.log\"\ngrep -F '# M3E_STALE_INITIAL_TRAINING_MAX_REVIEW ' \"$RUNNER_TEMP/prototype-max-policy.log\"\ngrep -F '# M3E_STALE_INITIAL_TRAINING_MAX_REPLACEMENT ' \"$RUNNER_TEMP/prototype-max-policy.log\"\ntest \"$(grep -Fc '# M3E_SAME_WORKOUT_TRAINING_MAX_FRACTION ' \"$RUNNER_TEMP/prototype-max-policy.log\")\" = 2",
    "tests": [
      "rewrite-engine/training-max.test.mjs"
    ]
  },
  {
    "name": "Actual peak event choice, date conflict and taper issuance",
    "command": "set -o pipefail\nnode --test rewrite-engine/peak-event.test.mjs | tee \"$RUNNER_TEMP/prototype-peak-event.log\"\ngrep -F '# M3E_PEAK_EVENT_FIXTURE_MOUNT ' \"$RUNNER_TEMP/prototype-peak-event.log\"\ngrep -F '# M3E_UNDATED_PEAK_REST_CONFLICT ' \"$RUNNER_TEMP/prototype-peak-event.log\"",
    "tests": [
      "rewrite-engine/peak-event.test.mjs"
    ]
  },
  {
    "name": "Actual terminal and interior planned deload fixture removal",
    "command": "set -o pipefail\nnode --test rewrite-engine/planned-deload-fixture.test.mjs | tee \"$RUNNER_TEMP/prototype-deload-fixture.log\"\ngrep -F '# M3E_PLANNED_DELOAD_FIXTURE_MOUNT ' \"$RUNNER_TEMP/prototype-deload-fixture.log\"",
    "tests": [
      "rewrite-engine/planned-deload-fixture.test.mjs"
    ]
  },
  {
    "name": "Actual exported reviewed max fraction choices and cold Undo",
    "command": "set -o pipefail\nnode --test rewrite-engine/max-fraction-fixture.test.mjs | tee \"$RUNNER_TEMP/prototype-max-fraction-fixtures.log\"\ntest \"$(grep -Fc '# M3E_MAX_FRACTION_FIXTURE_MOUNT ' \"$RUNNER_TEMP/prototype-max-fraction-fixtures.log\")\" = 3",
    "tests": [
      "rewrite-engine/max-fraction-fixture.test.mjs"
    ]
  },
  {
    "name": "Actual individual and linked reviewed renewal fractions",
    "command": "set -o pipefail\nnode --test --test-name-pattern='reviewed 85/90 individual 531 renewal|linked Beginner 85/90 renewal|actual registered Freestyle set discovers one atomic Beginner shared training max' rewrite-engine/training-max.test.mjs rewrite-engine/supplemental-basis.test.mjs | tee \"$RUNNER_TEMP/prototype-renewal-fraction.log\"\ngrep -F '# M3E_REVIEWED_INDIVIDUAL_RENEWAL_PERCENT ' \"$RUNNER_TEMP/prototype-renewal-fraction.log\"\ngrep -F '# M3E_REVIEWED_SHARED_RENEWAL_PERCENT ' \"$RUNNER_TEMP/prototype-renewal-fraction.log\"\ngrep -F '# M3E_SHARED_INITIAL_DISCOVERY ' \"$RUNNER_TEMP/prototype-renewal-fraction.log\"",
    "tests": [
      "rewrite-engine/training-max.test.mjs",
      "rewrite-engine/supplemental-basis.test.mjs"
    ]
  },
  {
    "name": "Independent authored exercise definition and actual Freestyle acceptance",
    "command": "set -o pipefail\nnode --test rewrite-engine/independent-exercise-definition.test.mjs rewrite-engine/training-profile.test.mjs | tee \"$RUNNER_TEMP/prototype-independent-exercise.log\"\ngrep -F '# M3E_INDEPENDENT_CUSTOM_EXERCISE ' \"$RUNNER_TEMP/prototype-independent-exercise.log\"\ngrep -F '# M3E_INDEPENDENT_PLANNED_ISOLATION ' \"$RUNNER_TEMP/prototype-independent-exercise.log\"\ngrep -F '# M3E_INDEPENDENT_PLANNED_PROGRESSION ' \"$RUNNER_TEMP/prototype-independent-exercise.log\"",
    "tests": [
      "rewrite-engine/independent-exercise-definition.test.mjs",
      "rewrite-engine/training-profile.test.mjs"
    ]
  },
  {
    "name": "Relative Coach proposal ceiling read",
    "command": "set -o pipefail\nnode --test rewrite-engine/coach-proposal-limits.test.mjs | tee \"$RUNNER_TEMP/prototype-relative-coach.log\"\ngrep -F '# M3E_RELATIVE_COACH_PROPOSAL_PREVIEW ' \"$RUNNER_TEMP/prototype-relative-coach.log\"\ngrep -F '# M3E_RELATIVE_COACH_CANDIDATE_GATE ' \"$RUNNER_TEMP/prototype-relative-coach.log\"\ngrep -F '# M3E_PERSISTED_COACH_PROPOSAL_SIZE ' \"$RUNNER_TEMP/prototype-relative-coach.log\"\ngrep -F '# M3E_AUTOMATIC_MINOR_COACH_COMMITTED ' \"$RUNNER_TEMP/prototype-relative-coach.log\"\ngrep -F '# M3E_AUTOMATIC_MINOR_BOUNDARY_COMMAND ' \"$RUNNER_TEMP/prototype-relative-coach.log\"\ngrep -F '# M3E_AUTOMATIC_MINOR_FIXTURE_MOUNT ' \"$RUNNER_TEMP/prototype-relative-coach.log\"\ngrep -F '# M3E_LIVE_ADVICE_FIXTURE_MOUNT ' \"$RUNNER_TEMP/prototype-relative-coach.log\"\ntest \"$(grep -Fc '# M3E_NEW_SYNTHETIC_FIXTURE_MOUNT ' \"$RUNNER_TEMP/prototype-relative-coach.log\")\" = 3",
    "tests": [
      "rewrite-engine/coach-proposal-limits.test.mjs"
    ]
  },
  {
    "name": "Actual manual amplifier pre-final clock recovery",
    "command": "set -o pipefail\nnode --test rewrite-engine/manual-amplifier-clock.test.mjs | tee \"$RUNNER_TEMP/prototype-manual-amplifier-clock.log\"\ntest \"$(grep -Fc '# M3E_MANUAL_AMPLIFIER_PRE_FINAL_RECOVERY ' \"$RUNNER_TEMP/prototype-manual-amplifier-clock.log\")\" = 2",
    "tests": [
      "rewrite-engine/manual-amplifier-clock.test.mjs"
    ]
  },
  {
    "name": "Pairing, average drafts and reviewed tuning",
    "command": "set -o pipefail\nnode --test rewrite-engine/session-runtime.test.mjs rewrite-engine/live-adjustment.test.mjs rewrite-engine/technique-runtime.test.mjs | tee \"$RUNNER_TEMP/prototype-domain.log\"\ngrep -F '# M3E_AVERAGE_DRAFT_ATOMIC ' \"$RUNNER_TEMP/prototype-domain.log\"\ngrep -F '# M3E_ATOMIC_PAIR_CONVERSION ' \"$RUNNER_TEMP/prototype-domain.log\"\ngrep -F '# M3E_EXPLICIT_PARTNER_SELECTION ' \"$RUNNER_TEMP/prototype-domain.log\"\ngrep -F '# M3E_GENERAL_PAIR_UNDO ' \"$RUNNER_TEMP/prototype-domain.log\"\ngrep -F '# M3E_ISSUED_PAIR_LOCAL_REMOVAL ' \"$RUNNER_TEMP/prototype-domain.log\"\ngrep -F '# M3E_PORTABLE_TUNING_FRAME ' \"$RUNNER_TEMP/prototype-domain.log\"\ngrep -F '# M3E_PORTABLE_TUNING_ACCEPTANCE ' \"$RUNNER_TEMP/prototype-domain.log\"\ngrep -F '# M3E_TUNING_UNDO ' \"$RUNNER_TEMP/prototype-domain.log\"\ngrep -F '# M3E_REST_ADVICE_UNDO ' \"$RUNNER_TEMP/prototype-domain.log\"",
    "tests": [
      "rewrite-engine/session-runtime.test.mjs",
      "rewrite-engine/live-adjustment.test.mjs",
      "rewrite-engine/technique-runtime.test.mjs"
    ]
  },
  {
    "name": "Registered inventory and active recovery transactions",
    "command": "set -o pipefail\nnode --test --test-name-pattern='Level workspace authority|active transitional effort repair|screen coaching review accepts exact clocked advice' rewrite-engine/scheduled-workout.test.mjs | tee \"$RUNNER_TEMP/prototype-owner.log\"\ngrep -F '# M3E_AVERAGE_DRAFT_STOCK_AUTHORITY ' \"$RUNNER_TEMP/prototype-owner.log\"\ngrep -F '# M3E_ACTIVE_EFFORT_RECONCILIATION ' \"$RUNNER_TEMP/prototype-owner.log\"\ngrep -F '# M3E_EFFORT_RECOVERY_INTERRUPTED_STORE ' \"$RUNNER_TEMP/prototype-owner.log\"\ngrep -F '# M3E_EFFORT_RECOVERY_CLOCK_AUTHORITY ' \"$RUNNER_TEMP/prototype-owner.log\"\ngrep -F '# M3E_REVIEWED_TUNING_CONSENT ' \"$RUNNER_TEMP/prototype-owner.log\"\ngrep -F '# M3E_SCREEN_TUNING_UNDO ' \"$RUNNER_TEMP/prototype-owner.log\"\ngrep -F '# M3E_SCREEN_REST_UNDO ' \"$RUNNER_TEMP/prototype-owner.log\"",
    "tests": [
      "rewrite-engine/scheduled-workout.test.mjs"
    ]
  },
  {
    "name": "Planned pair removal and reconstruction",
    "command": "set -o pipefail\nnode --test --test-name-pattern='planned per-day pair removal|planned terminal pair removal' rewrite-engine/plan-operations.test.mjs | tee \"$RUNNER_TEMP/prototype-plan.log\"\ngrep -F '# M3E_PLANNED_PAIR_REMOVAL_RETENTION ' \"$RUNNER_TEMP/prototype-plan.log\"\ngrep -F '# M3E_PLANNED_PAIR_REMOVAL_RENEWAL ' \"$RUNNER_TEMP/prototype-plan.log\"\ngrep -F '# M3E_PLANNED_PAIR_RENEWAL_BACKUP ' \"$RUNNER_TEMP/prototype-plan.log\"",
    "tests": [
      "rewrite-engine/plan-operations.test.mjs"
    ]
  },
  {
    "name": "Actual first-exposure issuance and original topology parity",
    "command": "set -o pipefail\nnode --test --test-name-pattern='first-exposure load unset|unconfigured default gym manual weight|unconfigured bodyweight ladder|session-only substitution audits|strict issuance requires exact next scheduled date|first strength discovery|fresh Freestyle unset weight|new physical machine and gym have unset|approved physical equipment switch before slot starts' rewrite-engine/scheduled-workout.test.mjs | tee \"$RUNNER_TEMP/prototype-first-load.log\"\ngrep -F '# M3E_FIRST_EXPOSURE_UNSET_LOAD ' \"$RUNNER_TEMP/prototype-first-load.log\"\ngrep -F '# M3E_DEFAULT_GYM_FIRST_EXPOSURE_SCREEN ' \"$RUNNER_TEMP/prototype-first-load.log\"\ntest \"$(grep -Fc '# M3E_FIRST_EXPOSURE_PAIR ' \"$RUNNER_TEMP/prototype-first-load.log\")\" = 2\ntest \"$(grep -Fc '# M3E_FIRST_EXPOSURE_SHORT ' \"$RUNNER_TEMP/prototype-first-load.log\")\" = 2\ngrep -F '# M3E_UNCONFIGURED_GYM_ACTUAL_LOGGING ' \"$RUNNER_TEMP/prototype-first-load.log\"\ngrep -F '# M3E_UNCONFIGURED_BODYWEIGHT_LADDER ' \"$RUNNER_TEMP/prototype-first-load.log\"\ngrep -F '# M3E_SESSION_ONLY_SUBSTITUTION ' \"$RUNNER_TEMP/prototype-first-load.log\"\ntest \"$(grep -Fc '# M3E_FIRST_STRENGTH_DISCOVERY ' \"$RUNNER_TEMP/prototype-first-load.log\")\" = 2\ngrep -F '# M3E_FREESTYLE_UNSET_LOAD ' \"$RUNNER_TEMP/prototype-first-load.log\"\nnode --test --test-name-pattern='restored original structural families|two-day Full Body retains original frequency|custom authored weekly topology|strict creation intent|PHUL gallery candidate|PHAT general builder|named 5/3/1 builder|named Texas method|named Beginner method|named tiered wave methods' rewrite-engine/browser-builder-draft.test.mjs | tee \"$RUNNER_TEMP/prototype-original-topology.log\"\ngrep -F '# M3E_ORIGINAL_STRUCTURAL_SPLIT_INTENT ' \"$RUNNER_TEMP/prototype-original-topology.log\"\ngrep -F '# M3E_TWO_DAY_FULL_BODY_CONSTRUCTION ' \"$RUNNER_TEMP/prototype-original-topology.log\"\ngrep -F '# PHUL_GENERAL_BUILDER_EXECUTION ' \"$RUNNER_TEMP/prototype-original-topology.log\"\ngrep -F '# PHAT_GENERAL_BUILDER_EXECUTION ' \"$RUNNER_TEMP/prototype-original-topology.log\"\ngrep -F '# M3E_NAMED_531_EXECUTION ' \"$RUNNER_TEMP/prototype-original-topology.log\"\ngrep -F '# M3E_NAMED_TEXAS_EXECUTION ' \"$RUNNER_TEMP/prototype-original-topology.log\"\ngrep -F '# M3E_NAMED_BEGINNER_EXECUTION ' \"$RUNNER_TEMP/prototype-original-topology.log\"\ngrep -F '# M3E_CUSTOM_AUTHORED_TOPOLOGY ' \"$RUNNER_TEMP/prototype-original-topology.log\"\ntest \"$(grep -Fc '# M3E_NAMED_TIERED_WAVE_EXECUTION ' \"$RUNNER_TEMP/prototype-original-topology.log\")\" = 2",
    "tests": [
      "rewrite-engine/scheduled-workout.test.mjs",
      "rewrite-engine/browser-builder-draft.test.mjs"
    ]
  },
  {
    "name": "Actual primary and secondary wave renewal",
    "command": "set -o pipefail\nnode --test rewrite-engine/wave-renewal.test.mjs | tee \"$RUNNER_TEMP/prototype-wave.log\"\ngrep -F '# M3E_SECONDARY_WAVE_RENEWAL ' \"$RUNNER_TEMP/prototype-wave.log\"",
    "tests": [
      "rewrite-engine/wave-renewal.test.mjs"
    ]
  }
];

const directTest=p=>/^rewrite-engine\/[\w.-]+\.test\.mjs$/.test(p);
const codeFile=p=>/^rewrite-engine\/[\w/.-]+\.mjs$/.test(p);
const fullFile=(g,p)=>g.command.split('\n').some(l=>l.includes('node --test ')&&!l.includes('--test-name-pattern')&&l.includes(p));
const extra=p=>({name:'Direct test: '+p,command:'node --test '+p,tests:[p]});
export function selectGates(changes,{full=false,fileExists=existsSync}={}){
    const paths=changes.filter(p=>!p.endsWith('.md'));
    // Only known, existing direct test-file-only changes may narrow the
    // historical gates. Runtime, fixture, deletion, unknown, missing diff,
    // and infrastructure changes retain all 16 original focused gates.
    const narrow=!full&&paths.length>0&&paths.every(p=>directTest(p)&&fileExists(p));
    const selected=narrow?gates.filter((g,i)=>i<2||g.tests.some(p=>paths.includes(p))):[...gates];
    const candidates=narrow?paths:paths.flatMap(p=>directTest(p)?[p]:codeFile(p)?[p.replace(/\.mjs$/,'.test.mjs')]:[]);
    for(const p of new Set(candidates)){
        if(directTest(p)&&fileExists(p)&&!selected.some(g=>fullFile(g,p)))selected.push(extra(p));
    }
    return {mode:narrow?'test-only':'full-focused',selected};
}
function readChanges(){
    const before=process.env.M3E_BEFORE??'',head=process.env.GITHUB_SHA??'';
    if(!/^[a-f0-9]{40}$/.test(before)||/^0+$/.test(before)||! /^[a-f0-9]{40}$/.test(head))return {changes:[],full:true};
    const actual=spawnSync('git',['rev-parse','HEAD'],{encoding:'utf8'});
    if(actual.status!==0||actual.stdout.trim()!==head)throw Error('CI must run on exact pushed SHA');
    const diff=spawnSync('git',['diff','--name-only','--no-renames','-z',before,head],{encoding:'utf8',maxBuffer:16*1024*1024});
    if(diff.status!==0)return {changes:[],full:true};
    return {changes:diff.stdout.split('\0').filter(Boolean),full:false};
}
function selfTest(){
    assert.equal(gates.length,16);
    assert.ok(gates.every(g=>g.command.length>0));
    const exists=()=>true;
    const t=selectGates(['rewrite-engine/manual-amplifier-clock.test.mjs'],{fileExists:exists});
    assert.equal(t.mode,'test-only');assert.equal(t.selected.length,3);
    assert.ok(t.selected.some(g=>g.name.includes('manual amplifier')));
    const filtered=selectGates(['rewrite-engine/training-max.test.mjs'],{fileExists:exists});
    assert.ok(filtered.selected.some(g=>g.name==='Direct test: rewrite-engine/training-max.test.mjs'));
    const newTest=selectGates(['rewrite-engine/new-test.test.mjs'],{fileExists:exists});
    assert.ok(newTest.selected.some(g=>g.name==='Direct test: rewrite-engine/new-test.test.mjs'));
    for(const changes of [[],['rewrite-engine/session-runtime.mjs'],['rewrite-engine/test-fixtures/automatic-minor.mjs'],['ci/m3e-milestone.json'],['unrecognized']]){
        const r=selectGates(changes,{fileExists:exists});assert.equal(r.mode,'full-focused');assert.ok(r.selected.length>=16);
    }
    assert.equal(selectGates(['rewrite-engine/deleted.test.mjs'],{fileExists:()=>false}).mode,'full-focused');
    assert.equal(selectGates(['rewrite-engine/manual-amplifier-clock.test.mjs'],{full:true,fileExists:exists}).mode,'full-focused');
    console.log('M3E_CI_SELECTOR_SELF_TEST',JSON.stringify({originalGates:16,manualAmplifierGates:t.selected.length,filteredFullTest:true,unknownFullFallback:true}));
}
async function runGate(g,root,index){
    const start=performance.now(),temp=mkdtempSync(join(root,'gate-'+index+'-')),log=join(temp,'output.log'),fd=openSync(log,'w');
    const status=await new Promise((resolve,reject)=>{
        const child=spawn('bash',['-euo','pipefail','-c',g.command],{stdio:['ignore',fd,fd],env:{...process.env,RUNNER_TEMP:temp,TMPDIR:temp}});
        child.on('error',reject);child.on('close',(code,signal)=>resolve({code,signal}));
    }).catch(error=>({code:1,error:String(error)})).finally(()=>closeSync(fd));
    const ms=Math.round(performance.now()-start),pass=status.code===0;
    console.log('::group::'+g.name+' ('+ms+' ms)');
    process.stdout.write(readFileSync(log,'utf8')+'\n');
    console.log('::endgroup::');
    console.log('M3E_CI_GATE_TIMING',JSON.stringify({gate:g.name,ms,pass,...status}));
    return {name:g.name,ms,pass};
}
async function main(){
    selfTest();
    if(process.argv.includes('--self-test'))return;
    const diff=readChanges(),{mode,selected}=selectGates(diff.changes,{full:diff.full||process.argv.includes('--full')});
    console.log('M3E_CI_SELECTION',JSON.stringify({mode,originalGates:gates.length,selected:selected.map(g=>g.name),changes:diff.changes}));
    const root=mkdtempSync(join(process.env.RUNNER_TEMP??tmpdir(),'m3e-focused-'));
    const start=performance.now(),results=[];let cursor=0;
    // Two bounded independent lanes avoid spawning more GitHub jobs per push.
    // All gates run even when one fails; final status is never softened.
    await Promise.all(Array.from({length:Math.min(2,selected.length)},async()=>{
        while(cursor<selected.length){const i=cursor++;results.push(await runGate(selected[i],root,i));}
    }));
    console.log('M3E_CI_TIMING',JSON.stringify({mode,gates:results.length,wallMs:Math.round(performance.now()-start),serialGateMs:results.reduce((n,g)=>n+g.ms,0),passed:results.filter(g=>g.pass).length,failed:results.filter(g=>!g.pass).map(g=>g.name)}));
    if(results.some(g=>!g.pass))process.exitCode=1;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await main();
