// Every-setting sweep of the program builder, run on purpose (not in CI).
// Haiden, Dec 27: "test every setting and combination to make sure there's
// no unexpected behavior or competing rules". It builds and audits:
//   singles  every value of every setting, one at a time, from a base draft
//   pairs    every pair of values of any two settings (a greedy covering set)
//   sample   random drafts with every setting drawn at once (--sample N)
// (a muscle is left at its default 85% of the time, as athletes pick a few)
// and, for each of those, the drafts that check direction: the same draft
// without each focus muscle, with each Priority lift at Normal, with one more
// day, the next volume approach, the next session length, and without each
// Maintain muscle. Results are one JSON line per build; analyze prints the
// failures by kind.
//   node rewrite-engine/settings-sweep.mjs plan  <dir> [--sample N] [--seed S]
//   node rewrite-engine/settings-sweep.mjs build <dir> <shard> <shards>
//   node rewrite-engine/settings-sweep.mjs analyze <dir>
import vm from 'node:vm';import {randomBytes,createHash} from 'node:crypto';
import {readFileSync,writeFileSync,appendFileSync,mkdirSync,existsSync,mkdtempSync} from 'node:fs';
import {execFileSync} from 'node:child_process';import {tmpdir} from 'node:os';import {join} from 'node:path';
import {reviewBuilderRequest,ADV_DEFAULTS} from './builder-request.mjs';
import {BUILDER_SPLITS,BUILDER_MUSCLES} from './browser-builder-choices.mjs';

const [mode,dir,...rest]=process.argv.slice(2);
const flag=(k,d)=>{const i=rest.indexOf('--'+k);return i<0?d:rest[i+1];};
const LENGTHS=[30,45,60,75,90,120];
const SPLIT_DAYS=Object.entries(BUILDER_SPLITS).flatMap(([s,d])=>d.map(n=>s+':'+n));
const LIFT_KEYS=['bench','squat','deadlift','ohp'];
const LIFT_VALUES=['off','p1','p2','p3','n1','n2','m1'];
const liftOf=v=>v==='off'?{on:false,imp:'normal',n:1,variant:0}:{on:true,imp:{p:'priority',n:'normal',m:'maintain'}[v[0]],n:Number(v[1]),variant:0};
// Each setting: its values and where it sits in a draft. Settings that only
// change live coaching (live adjustment, lighter loads, adaptive rest) leave
// the prescription alone and are not swept.
export const SETTINGS=[
    {id:'kind',values:[0,1,2]},{id:'goal',values:[0,1,2]},{id:'exp',values:[0,1,2]},
    {id:'splitDays',values:SPLIT_DAYS},{id:'len',values:LENGTHS},
    ...BUILDER_MUSCLES.map(m=>({id:'mus.'+m,values:[0,1,2]})),
    ...['spreadSessions','forearmsOnLower','allowSupersets','allowBodyweight','allowTricepsOnLower','includeWarmups'].map(k=>({id:'adv.'+k,values:[true,false]})),
    {id:'adv.blockWeeks',values:[null,3,4,6,8]},{id:'adv.volumeApproach',values:['minimalist','balanced','high_volume']},
    {id:'adv.barbellCap',values:[0,1,2,3,12]},{id:'adv.automaticPairing',values:['none','ordered_sequence','superset']},
    {id:'adv.strengthStyle',values:['top_backoff','straight_curve']},{id:'adv.equipment',values:['full','standard','home','dumbbell']},
    {id:'adv.weeklyVolumeRamp',values:['standard','flat']},{id:'adv.maximumAccessorySets',values:[null,10,20]},
    {id:'adv.readinessMode',values:['off','advisory','review']},
    ...LIFT_KEYS.map(l=>({id:'lift.'+l,values:LIFT_VALUES})),...LIFT_KEYS.map(l=>({id:'variant.'+l,values:[0,1,2]}))];
export const BASE={kind:1,goal:0,exp:1,splitDays:'ulppl:5',len:60,'adv.volumeApproach':'balanced','adv.equipment':'full'};
// An unset Advanced setting is the app's default, and the draft leaves it
// out, as both apps do.
const value=(c,id)=>c[id]!==undefined?c[id]:BASE[id]!==undefined?BASE[id]:id.startsWith('adv.')&&Object.hasOwn(ADV_DEFAULTS,id.slice(4))?ADV_DEFAULTS[id.slice(4)]:SETTINGS.find(s=>s.id===id).values[0];
// A case (setting id → value) as the builder's draft.
export function draftOf(c){
    const [split,days]=value(c,'splitDays').split(':'),mus={},adv={},lifts={};let anyLift=false;
    for(const m of BUILDER_MUSCLES){const v=value(c,'mus.'+m);if(v)mus[m]=v;}
    for(const s of SETTINGS){const k=s.id.slice(4);if(s.id.startsWith('adv.')&&value(c,s.id)!==null&&value(c,s.id)!==ADV_DEFAULTS[k])adv[k]=value(c,s.id);}
    for(const l of LIFT_KEYS){const v=value(c,'lift.'+l);if(v!=='off')anyLift=true;lifts[l]={...liftOf(v),variant:value(c,'variant.'+l)};}
    return {state:{kind:value(c,'kind'),goal:value(c,'goal'),exp:value(c,'exp'),split,days:Number(days),len:value(c,'len'),mus},adv,lifts:anyLift?lifts:null};
}
const keyOf=c=>createHash('sha1').update(JSON.stringify(draftOf(c))).digest('hex').slice(0,16);
// A setting that only applies in some plans is refused elsewhere with a
// message the athlete sees. The sweep records that refusal, then takes the
// value back out (or lowers main-lift days, or lifts the barbell cap) so the
// rest of the combination is still built.
const REPAIRS={ACCESSORY_SET_CAP_ORDINARY_FINITE_HYPERTROPHY_REQUIRED:c=>({...c,'adv.maximumAccessorySets':null}),
    PHASE_ACCESSORY_CAP_ORDINARY_FINITE_HYPERTROPHY_REQUIRED:c=>({...c,'adv.maximumAccessorySets':null}),
    FLAT_VOLUME_RAMP_ORDINARY_FINITE_HYPERTROPHY_REQUIRED:c=>({...c,'adv.weeklyVolumeRamp':'standard'}),
    MAIN_LIFTS_EXCEED_BARBELL_CAP:c=>({...c,'adv.barbellCap':12}),
    MAIN_LIFT_UNPLACED:c=>{const l=LIFT_KEYS.find(k=>value(c,'lift.'+k)!=='off'&&value(c,'lift.'+k)[1]!=='1');
        if(l)return {...c,['lift.'+l]:value(c,'lift.'+l)[0]+'1'};
        const off=[...LIFT_KEYS].reverse().find(k=>value(c,'lift.'+k)!=='off');return off?{...c,['lift.'+off]:'off'}:null;}};
export function repaired(c){
    const refusals=[];
    for(let i=0;i<12;i++){const r=reviewBuilderRequest(draftOf(c));
        if(r.status==='builder_request_ready')return {case:c,refusals};
        refusals.push({reason:r.reason,message:r.message??null});
        const fix=REPAIRS[r.reason];const next=fix?fix(c):null;if(!next)return {case:c,refusals};c=next;}
    return {case:c,refusals};
}

// Pairs: greedy covering set, each new case picks per setting the value that
// covers the most pairs still open.
function pairCases(seed){
    let r=seed>>>0||1;const rnd=()=>(r=(r*1664525+1013904223)>>>0)/2**32;
    const S=SETTINGS,open=new Set();
    for(let i=0;i<S.length;i++)for(let j=i+1;j<S.length;j++)for(const a in S[i].values)for(const b in S[j].values)open.add(i+'|'+a+'|'+j+'|'+b);
    const out=[];
    while(open.size){
        const first=[...open][Math.floor(rnd()*open.size)].split('|').map(Number);
        const pick=new Array(S.length).fill(null);pick[first[0]]=first[1];pick[first[2]]=first[3];
        const order=S.map((_,i)=>i).filter(i=>pick[i]===null).sort(()=>rnd()-.5);
        for(const i of order){let best=0,score=-1;
            for(const a in S[i].values){let n=0;for(let j=0;j<S.length;j++)if(pick[j]!==null)n+=open.has(i<j?i+'|'+a+'|'+j+'|'+pick[j]:j+'|'+pick[j]+'|'+i+'|'+a)?1:0;
                if(n>score){score=n;best=Number(a);}}
            pick[i]=best;}
        for(let i=0;i<S.length;i++)for(let j=i+1;j<S.length;j++)open.delete(i+'|'+pick[i]+'|'+j+'|'+pick[j]);
        out.push(Object.fromEntries(S.map((s,i)=>[s.id,s.values[pick[i]]])));
    }
    return out;
}
// The drafts that check direction for one case.
function derived(c){
    const out=[],d=draftOf(c);
    for(const m of BUILDER_MUSCLES){const v=value(c,'mus.'+m);
        if(v===1)out.push({check:'focus_not_lower',muscle:m,ref:{...c,['mus.'+m]:0}});
        if(v===2)out.push({check:'maintain_not_higher',muscle:m,ref:{...c,['mus.'+m]:0}});}
    const MAIN={bench:'chest',squat:'quads',deadlift:'hamstrings'};
    for(const l of LIFT_KEYS){const v=value(c,'lift.'+l);if(v[0]==='p'&&MAIN[l])out.push({check:'priority_lift_not_lower',muscle:MAIN[l],ref:{...c,['lift.'+l]:'n'+v[1]}});}
    const [s,n]=value(c,'splitDays').split(':'),more=BUILDER_SPLITS[s].find(x=>x>Number(n));
    if(more)out.push({check:'more_days_keep_range',ref:{...c,splitDays:s+':'+more},refIsMore:true});
    const ap=['minimalist','balanced','high_volume'],i=ap.indexOf(value(c,'adv.volumeApproach'));
    if(i<2)out.push({check:'approach_not_lower',ref:{...c,'adv.volumeApproach':ap[i+1]},refIsMore:true});
    const li=LENGTHS.indexOf(value(c,'len'));
    if(li<LENGTHS.length-1)out.push({check:'longer_not_lower',ref:{...c,len:LENGTHS[li+1]},refIsMore:true});
    return out.map(x=>({...x,case:keyOf(c),refKey:keyOf(x.ref)}));
}

if(mode==='plan'){
    mkdirSync(dir,{recursive:true});
    const seed=Number(flag('seed',27)),cases=new Map(),checks=[];
    const refusals=[];
    const add=(c,origin)=>{const f=repaired(c);for(const r of f.refusals)refusals.push(r);c=f.case;
        const k=keyOf(c);if(!cases.has(k))cases.set(k,{key:k,origin,case:c});return c;};
    add(BASE,'base');
    for(const s of SETTINGS)for(const v of s.values)add({...BASE,[s.id]:v},'single');
    for(const c of pairCases(seed))add(c,'pair');
    let r=seed;const rnd=()=>(r=(r*1664525+1013904223)>>>0)/2**32;
    for(let n=Number(flag('sample',0));n>0;n--)add(Object.fromEntries(SETTINGS.map(s=>[s.id,s.id.startsWith('mus.')&&rnd()<.85?0:s.values[Math.floor(rnd()*s.values.length)]])),'sample');
    for(const x of [...cases.values()].filter(x=>x.origin!=='derived'))for(const d of derived(x.case)){const ref=add(d.ref,'derived');checks.push({...d,refKey:keyOf(ref)});}
    const byReason={};for(const r of refusals){const o=byReason[r.reason]??={count:0,messages:new Set()};o.count++;o.messages.add(r.message);}
    writeFileSync(join(dir,'refusals.json'),JSON.stringify(Object.fromEntries(Object.entries(byReason).map(([k,v])=>[k,{count:v.count,messages:[...v.messages]}])),null,1));
    writeFileSync(join(dir,'cases.json'),JSON.stringify([...cases.values()]));
    writeFileSync(join(dir,'checks.json'),JSON.stringify(checks.map(({ref,...x})=>x)));
    const by=o=>[...cases.values()].filter(x=>x.origin===o).length;
    console.log('settings',SETTINGS.length,'values',SETTINGS.reduce((n,s)=>n+s.values.length,0),'builds',cases.size,
        'refusals repaired',refusals.length,'singles',by('single'),'pairs',by('pair'),'samples',by('sample'),'derived',by('derived'),'checks',checks.length);
}
if(mode==='build'){
    const [shard,shards]=rest.slice(0,2).map(Number),cases=JSON.parse(readFileSync(join(dir,'cases.json'),'utf8'));
    const root=new URL('..',import.meta.url).pathname,bundle=join(mkdtempSync(join(tmpdir(),'sweep-')),'engine.js');
    execFileSync(process.execPath,[root+'scripts/build-shared-engine.mjs',bundle],{stdio:'pipe'});
    const ctx=vm.createContext({});vm.runInContext(readFileSync(bundle,'utf8'),ctx);const E=vm.runInContext('PursuitEngine',ctx);
    const ent=()=>randomBytes(32).toString('hex'),file=join(dir,'results-'+shard+'.jsonl');
    const done=new Set(existsSync(file)?readFileSync(file,'utf8').split('\n').filter(Boolean).map(l=>JSON.parse(l).key):[]);
    for(const [i,x] of cases.entries()){
        if(i%shards!==shard||done.has(x.key))continue;
        const t=Date.now(),c=reviewBuilderRequest(draftOf(x.case));let row;
        if(c.status!=='builder_request_ready')row={status:'refused_by_builder',reason:c.reason,message:c.message};
        else{
            let r;try{await E.open(null,ent(),'2026-12-14');r=JSON.parse(await E.call('auditPlanFromChoices',JSON.stringify(c.choices),ent())).result;}
            catch(e){r={status:'error',reason:String(e?.message??e).slice(0,200)};}
            row=!r?.weeks?{status:r?.status??'error',reason:r?.reason??null,detail:r?.detail?JSON.stringify(r.detail).slice(0,300):null}:
                {status:'built',weeks:r.weeks.map(w=>({phase:w.phase,limited:!!w.limited,total:w.totalSets??null,
                    muscles:Object.fromEntries(Object.entries(w.muscles??{}).map(([m,v])=>[m,[v.sets,v.range?.min??null,v.range?.target??null]]))})),
                 violations:r.violations.map(v=>v.rule+(v.muscle?':'+v.muscle:'')+(v.week?'@'+v.week:''))};
        }
        appendFileSync(file,JSON.stringify({key:x.key,ms:Date.now()-t,...row})+'\n');
    }
}
if(mode==='analyze'){
    const cases=new Map(JSON.parse(readFileSync(join(dir,'cases.json'),'utf8')).map(x=>[x.key,x]));
    const res=new Map();for(let s=0;existsSync(join(dir,'results-'+s+'.jsonl'));s++)
        for(const l of readFileSync(join(dir,'results-'+s+'.jsonl'),'utf8').split('\n').filter(Boolean)){const j=JSON.parse(l);res.set(j.key,j);}
    const checks=JSON.parse(readFileSync(join(dir,'checks.json'),'utf8'));
    const label=k=>{const c=cases.get(k).case;return Object.entries(c).filter(([id,v])=>JSON.stringify(v)!==JSON.stringify(value({},id))).map(([id,v])=>id+'='+v).join(' ');};
    const out={builds:res.size,of:cases.size,status:{},refusals:{},violations:{},checks:{}};
    for(const [k,r] of res){out.status[r.status]=(out.status[r.status]??0)+1;
        if(r.status!=='built')(out.refusals[r.reason]??=[]).push(k);
        else for(const v of r.violations)(out.violations[v.split(/[:@]/)[0]]??=[]).push(k);}
    const building=w=>!w.limited&&!['recovery','deload','peak'].includes(w.phase);
    const sum=w=>Object.values(w.muscles).reduce((n,m)=>n+m[0],0);
    for(const c of checks){const a=res.get(c.case),b=res.get(c.refKey);const o=(out.checks[c.check]??={ran:0,failed:[]});
        if(a?.status!=='built'||b?.status!=='built'||a.weeks.length!==b.weeks.length)continue;o.ran++;
        const bad=[];
        a.weeks.forEach((w,i)=>{const v=b.weeks[i];if(!building(w)||w.phase!==v.phase)return;
            if(c.check==='focus_not_lower'||c.check==='priority_lift_not_lower'){const x=w.muscles[c.muscle]?.[0]??0,y=v.muscles[c.muscle]?.[0]??0;if(x<y-.01)bad.push('w'+(i+1)+' '+x+'<'+y);}
            if(c.check==='maintain_not_higher'){const x=w.muscles[c.muscle]?.[0]??0,y=v.muscles[c.muscle]?.[0]??0;if(x>y+.01)bad.push('w'+(i+1)+' '+x+'>'+y);}
            if(c.check==='more_days_keep_range')for(const [m,[s,min]] of Object.entries(w.muscles)){const t=v.muscles[m];if(min!=null&&s>=min&&t&&t[0]<(t[1]??0)-.01)bad.push('w'+(i+1)+' '+m+' '+t[0]+'<'+t[1]);}
            if(c.check==='approach_not_lower'||c.check==='longer_not_lower'){if(sum(v)<sum(w)-.01)bad.push('w'+(i+1)+' '+sum(v)+'<'+sum(w));}
        });
        if(bad.length)o.failed.push({case:label(c.case),muscle:c.muscle,weeks:bad.slice(0,4)});
    }
    for(const k of Object.keys(out.refusals))out.refusals[k]={count:out.refusals[k].length,example:label(out.refusals[k][0])};
    for(const k of Object.keys(out.violations))out.violations[k]={count:out.violations[k].length,example:label(out.violations[k][0])};
    writeFileSync(join(dir,'report.json'),JSON.stringify(out,null,1));
    console.log(JSON.stringify({builds:out.builds,of:out.of,status:out.status,refusals:Object.fromEntries(Object.entries(out.refusals).map(([k,v])=>[k,v.count])),
        violations:Object.fromEntries(Object.entries(out.violations).map(([k,v])=>[k,v.count])),
        checks:Object.fromEntries(Object.entries(out.checks).map(([k,v])=>[k,v.ran+' ran, '+v.failed.length+' failed']))}));
}
