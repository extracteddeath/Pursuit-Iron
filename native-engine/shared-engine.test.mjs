// The shared engine bundle runs the web engine, unchanged, in a bare
// JavaScript context like the native app's (no structuredClone, TextEncoder,
// crypto, timers or DOM), through JSON text only. A full user journey runs
// through it: build a program, train a workout, read history, reopen from the
// saved envelope. The envelope is the web store's, so both apps read it.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {randomBytes} from 'node:crypto';
import {readFileSync,mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {decodeWorkspace,hostGymDraft} from '../rewrite-engine/shared-host.mjs';

const out=join(mkdtempSync(join(tmpdir(),'pursuit-engine-')),'pursuit-engine.js');
execFileSync(process.execPath,[new URL('../scripts/build-shared-engine.mjs',import.meta.url).pathname,out],{stdio:'pipe'});
const CODE=readFileSync(out,'utf8');
const entropy=()=>randomBytes(32).toString('hex');

function bareEngine(){
    const ctx=vm.createContext({});
    // An ES2022 engine, like the JVM tests' and older phones': the bundle brings what it needs from later years.
    vm.runInContext("for(const k of ['findLast','findLastIndex','toSorted','toReversed','toSpliced','with'])delete Array.prototype[k];",ctx);
    assert.equal(vm.runInContext("['structuredClone','TextEncoder','TextDecoder','crypto','setTimeout','atob'].filter(k=>typeof globalThis[k]!=='undefined').join()",ctx),'');
    vm.runInContext(CODE,ctx,{filename:'pursuit-engine.js'});
    const E=vm.runInContext('PursuitEngine',ctx);
    let saved=null;
    const call=async(method,arg)=>{const r=JSON.parse(await E.call(method,arg===undefined?null:JSON.stringify(arg),entropy()));if(r.saved)saved=r.saved;return r;};
    return {E,call,saved:()=>saved,open:async(raw,today)=>JSON.parse(await E.open(raw,entropy(),today))};
}
const CHOICES={name:'Shared',operation:'create_cycle',experience:'intermediate',volumeApproach:'balanced',minutes:60,barbellCap:2,
    equipment:['barbell','bench','rack','dumbbell','machine','cable'],musclePriorities:{},allowBodyweight:true,allowTricepsOnLower:true,allowSupersets:false,
    includeWarmups:true,automaticPairing:'none',strengthStyle:'top_backoff',split:'upper_lower',count:4,
    phases:[{phase:'hypertrophy_accumulation',weeks:4}],anchors:[],excludedExerciseIds:[]};

test('the bundle runs a whole journey in a bare JavaScript engine',{timeout:300000},async()=>{
    const host=bareEngine();
    const opened=await host.open(null,'2026-12-14');
    assert.equal(typeof opened.saved,'string','a new workspace comes back to be saved');
    assert.ok(opened.methods.includes('reviewCreatePlan')&&opened.methods.includes('event'),JSON.stringify(opened).slice(0,200));
    assert.match((await host.call('nope')).error,/UNKNOWN_ENGINE_METHOD/);
    let s=(await host.call('read')).result;
    const n=(await host.call('normalizeBuilderChoices',CHOICES)).result;
    assert.equal(n.status,'builder_ready');
    const r=await host.call('reviewCreatePlan',{workspaceRevision:s.workspaceRevision,operation:CHOICES.operation,
        preferences:n.preferences,kind:n.kind,input:n.input,configuration:n.configuration,calendar:n.calendar});
    assert.equal(r.result.status,'operation_review',JSON.stringify(r).slice(0,300));
    const a=await host.call('acceptPlanSettings',{accepted:true,fingerprint:r.result.approvalFingerprint});
    assert.equal(a.result.status,'transaction_committed');assert.ok(a.saved,'a committed call returns the envelope to save');
    // One workout: start (loads for first exposures), complete every row, finish.
    s=(await host.call('read')).result;
    const cal=[];let start;
    for(let k=0;k<30;k++){
        start=(await host.call('reviewStart',{workspaceRevision:s.workspaceRevision,calibrations:cal})).result;
        const slot=start.reason==='LOAD_REVIEW_REQUIRED'&&start.detail?.reviewed?.reason==='CALIBRATION_REQUIRED'?start.detail.slotId:null;
        if(!slot)break;cal.push({slotId:slot,load:45});
    }
    assert.equal(start.status,'workout_start_review',JSON.stringify(start).slice(0,300));
    const rd=start.request?.readiness;
    const st=(await host.call('acceptStart',rd?.accepted===true?{readinessAccepted:true,readinessReview:rd.review}:{})).result;
    assert.ok(['training_ready','training_screen_ready'].includes(st.status),JSON.stringify(st).slice(0,300));
    for(let guard=0;guard<200;guard++){
        s=(await host.call('read')).result;const w=s.view.activeWorkout,row=w?.rows.find(x=>x.status==='pending');if(!row)break;
        const t=row.target??row.issuedTarget,reps=Array.isArray(t.reps)?t.reps[0]:t.reps;
        const stock=s.view.actualEntryStock?.bySlotId?.[row.identity.slotId]?.loads?.find(x=>x>0),load=t.load??(stock?stock/100:45);
        const e=(await host.call('event',{workspaceRevision:s.workspaceRevision,workoutRevision:w.revision,type:'complete',rowId:row.id,
            actual:{load,unit:t.unit,reps,...(row.kind==='warmup'?{rir:null}:{rir:t.rir??2,rirSource:'reported'})}})).result;
        assert.equal(e.status,'training_ready',JSON.stringify(e).slice(0,300));
    }
    s=(await host.call('read')).result;
    const fin=(await host.call('event',{workspaceRevision:s.workspaceRevision,workoutRevision:s.view.activeWorkout.revision,type:'finish'})).result;
    assert.equal(fin.status,'training_ready');
    const hist=(await host.call('readHistory',{workspaceRevision:(await host.call('read')).result.workspaceRevision,limit:5})).result;
    assert.equal(hist.status,'training_history_ready');assert.equal(hist.workouts.length,1);
    // The saved envelope is the web store's: the web code decodes it, and a
    // fresh bare engine reopens it at the same revision.
    const raw=host.saved(),web=await decodeWorkspace(raw);
    const again=bareEngine();await again.open(raw,'2026-12-14');
    const reopened=(await again.call('read')).result;
    assert.equal(reopened.workspaceRevision,web.workspace.revision);
    assert.equal(reopened.view.plan.id,s.view.plan.id);
    assert.equal((await again.call('readHistory',{workspaceRevision:reopened.workspaceRevision,limit:5})).result.workouts.length,1);
    // A tampered envelope is refused, like the web store refuses it.
    const bad=JSON.parse(raw);bad.workspace.revision++;
    assert.match((await bareEngine().open(JSON.stringify(bad),'2026-12-14')).error,/WORKSPACE_INTEGRITY_CONFLICT/);
    console.log('SHARED_ENGINE_JOURNEY',JSON.stringify({methods:opened.methods.length,bundleBytes:CODE.length,revision:web.workspace.revision,workouts:1}));
});

test('the prelude hashes exactly like the platform',async()=>{
    const ctx=vm.createContext({});vm.runInContext(CODE,ctx);
    const {createHash}=await import('node:crypto');
    for(const text of ['','abc','é😀 Pursuit Iron',  'x'.repeat(1000)]){
        const got=vm.runInContext(`[...__pursuitSha256(new TextEncoder().encode(${JSON.stringify(text)}))].map(b=>b.toString(16).padStart(2,'0')).join('')`,ctx);
        assert.equal(got,createHash('sha256').update(text,'utf8').digest('hex'));
    }
    assert.equal(vm.runInContext('new TextDecoder().decode(new TextEncoder().encode("é😀 ok"))',ctx),'é😀 ok');
    assert.equal(vm.runInContext('atob(btoa("Pursuit\\u00ff"))',ctx),'Pursuit\u00ff');
});

test('Today for a native host: one call builds the program, one call reads Today',{timeout:300000},async()=>{
    const host=bareEngine();
    await host.open(null,'2026-12-14');
    let t=(await host.call('today')).result;
    assert.equal(t.program,null);assert.equal(t.days.length,0);
    assert.ok(['unavailable','select'].includes(t.model.state),t.model.state);
    const bad=await host.call('createPlanFromChoices',{...CHOICES,split:'nope'});
    assert.equal(bad.saved,undefined,'a refused build saves nothing');
    const c=await host.call('createPlanFromChoices',{...CHOICES,split:'ulppl',count:5,minutes:90,volumeApproach:'high_volume',
        phases:[{phase:'hypertrophy_accumulation',weeks:5},{phase:'strength_accumulation',weeks:4}]});
    assert.equal(c.result.status,'transaction_committed',JSON.stringify(c).slice(0,300));assert.ok(c.saved);
    t=(await host.call('today')).result;
    assert.equal(t.program.name.length>0,true);
    assert.equal(t.program.split,'ulppl');assert.equal(t.program.week,1);assert.ok(t.program.weeks>=9,String(t.program.weeks));
    assert.equal(t.days.length,5);assert.equal(t.days.filter(d=>d.next).length,1);
    assert.ok(['start','rest','blocked'].includes(t.model.state),t.model.state);
    assert.ok(t.model.outline.length>=4&&t.model.outline.every(x=>x.name&&/×/.test(x.dose)),JSON.stringify(t.model.outline));
    assert.equal(t.model.week.length,7);
    assert.equal(t.program.total,t.days.find(d=>d.next).sets);
    assert.ok(t.days.every(d=>d.preview.length>0&&Number.isInteger(d.minutes)&&d.minutes<=90),JSON.stringify(t.days.map(d=>d.minutes)));
    console.log('SHARED_TODAY',JSON.stringify({state:t.model.state,title:t.model.title,dose:t.model.dose,week:t.program.week+'/'+t.program.weeks,days:t.days.map(d=>d.title+' '+d.sets+'s '+d.minutes+'m')}));
});

test('createPlanFromChoices applies the split defaults the web builder applies',{timeout:600000},async()=>{
    const host=bareEngine();await host.open(null,'2026-12-14');
    // PHAT seeds its two power days; a glute split keeps its glute priority in
    // the saved preferences (the review refused the mismatch before).
    for(const c of [{split:'phat',count:5,minutes:90,phases:[{phase:'mixed_accumulation',weeks:6}]},
        {split:'glute_focus',count:4,minutes:60,phases:[{phase:'hypertrophy_accumulation',weeks:4}]},
        {split:'full_body',count:3,minutes:40,operation:'create_continuous',preset:'auto_coach',goal:'manual',phases:[{phase:'hypertrophy_accumulation',weeks:4}]}]){
        const r=await host.call('createPlanFromChoices',{...CHOICES,...c});
        assert.equal(r.result.status,'transaction_committed',c.split+' '+JSON.stringify(r.result).slice(0,200));
    }
});

test('recordWorkout records a workout a native logger kept itself',{timeout:600000},async()=>{
    const host=bareEngine();await host.open(null,'2026-12-14');
    assert.equal((await host.call('createPlanFromChoices',CHOICES)).result.status,'transaction_committed');
    const t=(await host.call('today')).result;
    // The logger has each lift's sets as Today listed them; log all but the
    // last set of the last lift, at 100 lb for 8 reps, 2 in reserve.
    const s=(await host.call('read')).result,ex=s.view.nextSession.session.exercises;
    const sets=ex.map((e,i)=>({slotId:e.slotId,sets:Array.from({length:e.sets-(i===ex.length-1?1:0)},()=>({load:100,reps:8,rir:2}))}));
    const nothing=await host.call('recordWorkout',{exercises:[{slotId:ex[0].slotId,sets:[]}]});
    assert.equal(nothing.result.reason,'NO_LOGGED_SETS');assert.equal(nothing.saved,undefined,'nothing logged starts nothing');
    const fresh=(await host.call('planWeeks')).result;
    assert.equal(fresh.status,'plan_weeks_ready',JSON.stringify(fresh).slice(0,200));assert.equal(fresh.weeks.length,t.program.weeks);
    assert.ok(fresh.weeks.every(w=>w.done===0&&w.planned>0&&w.muscles.length>0),'a new program shows its weeks before any workout');
    const r=await host.call('recordWorkout',{exercises:sets});
    assert.equal(r.result.status,'workout_recorded',JSON.stringify(r.result));
    assert.equal(r.result.completed,t.program.total-1);
    const hist=(await host.call('readHistory',{workspaceRevision:(await host.call('read')).result.workspaceRevision,limit:5})).result;
    assert.equal(hist.workouts.length,1);
    const after=(await host.call('today')).result;
    assert.ok(after.days.find(d=>d.dayId===t.days.find(x=>x.next).dayId).done,'the session shows done on Today');
    const w=(await host.call('planWeeks')).result,cur=w.weeks.find(x=>x.current),plan=(await host.call('read')).result.view.plan;
    assert.equal(w.status,'plan_weeks_ready');assert.equal(w.weeks.length,plan.weeks.length);
    assert.equal(cur.done,r.result.completed,'done is what was logged, not what was planned');
    assert.equal(w.weeks.filter(x=>x!==cur).reduce((n,x)=>n+x.done,0),0);
    for(const x of w.weeks)assert.equal(x.planned,x.days.reduce((n,d)=>n+d.sets,0));
    assert.deepEqual(cur.days.map(d=>[d.dayId,d.done,d.sets]),after.days.map(d=>[d.dayId,d.done,d.sets]),'the same days Today lists');
    const ids=cur.muscles.map(m=>m.id);
    assert.ok(ids.includes('lats')&&ids.includes('upper_back')&&!ids.includes('back'),ids.join());
    // Every muscle the plan trains directly has a row.
    const trained=plan.weeks[0].audit.ledgers.filter(l=>l.id.startsWith('direct.')&&l.actual>0&&l.id!=='direct.back').map(l=>l.id.slice(7));
    // Core shows as its parts, abs, obliques and serratus (Haiden, Dec 30).
    const shown=k=>w.weeks[0].muscles.some(m=>m.id===k||k==='core'&&['abs','obliques','serratus'].includes(m.id));
    assert.deepEqual(trained.filter(k=>!shown(k)),[]);
    console.log('PLAN_WEEKS',JSON.stringify(cur.muscles.map(m=>m.name+' '+m.direct+'+'+m.credited+'/'+m.minimum)));
    console.log('SHARED_RECORD',JSON.stringify({...r.result,next:after.model.title}));
});

test('Coach for a native host: observe a block, draft the next, decline, approve, undo',{timeout:900000},async()=>{
    const host=bareEngine();await host.open(null,'2026-12-14');
    const ask=async(m,arg)=>(await host.call(m,arg)).result;
    assert.equal((await ask('coach')).status,'coach_unavailable');
    assert.equal((await ask('createPlanFromChoices',{...CHOICES,split:'full_body',count:2,minutes:40,operation:'create_continuous',preset:'auto_coach',goal:'manual',
        phases:[{phase:'hypertrophy_accumulation',weeks:2}]})).status,'transaction_committed');
    let c=await ask('coach');
    assert.deepEqual([c.status,c.auto,c.block,c.week,c.weeks,c.blockDone,c.remaining],['coach_ready',true,1,1,2,false,4]);
    assert.equal(c.observed.performed,0);assert.equal(c.observed.rirDifference,null,'no effort logged is unknown, not zero');
    assert.deepEqual(await ask('draftNextBlock'),{status:'draft_unavailable',reason:'TRAINING_BOUNDARY_NOT_COMPLETED'});
    assert.equal((await ask('setCoachPermission',{id:'split',on:true})).status,'permission_changed');
    assert.equal((await ask('coach')).permissions.find(p=>p.id==='split').on,true);
    assert.equal((await ask('setCoachPermission',{id:'nope',on:true})).status,'permission_not_changed');
    let logged=0;
    for(let i=0;i<4;i++){
        const q=(await ask('previewWorkout')).exercises;
        const r=await ask('recordWorkout',{exercises:q.map(x=>({slotId:x.slotId,sets:x.sets.map(y=>({load:y.load??100,reps:y.reps,rir:2}))}))});
        assert.equal(r.status,'workout_recorded',JSON.stringify(r));logged+=r.completed;
    }
    c=await ask('coach');
    assert.deepEqual([c.blockDone,c.remaining,c.observed.performed],[true,0,logged]);assert.equal(c.observed.rirSets,logged);
    const d=await ask('draftNextBlock');
    assert.equal(d.status,'draft_ready',JSON.stringify(d));assert.equal(d.block,2);assert.ok(d.weeks>0&&d.days===2&&d.setsAfter>0);
    assert.ok(d.muscles.length>5);
    assert.equal((await ask('answerDraft',{fingerprint:d.fingerprint})).status,'draft_not_answered','an answer must be explicit');
    assert.equal((await ask('answerDraft',{fingerprint:d.fingerprint,accepted:false})).status,'draft_declined');
    const weeks=async()=>(await ask('planWeeks')).weeks.length;
    assert.equal(await weeks(),2,'a decline changes no plan');
    assert.equal((await ask('answerDraft',{fingerprint:d.fingerprint,accepted:true})).status,'draft_not_answered','a used draft is not approved');
    const declined=(await ask('coach')).declined;assert.ok(declined?.id,'the declined draft can be reopened');
    const again=await ask('draftNextBlock',{reopen:declined.id});
    assert.equal(again.status,'draft_ready',JSON.stringify(again));assert.equal(again.reconsiders,declined.id);
    assert.equal((await ask('answerDraft',{fingerprint:again.fingerprint,accepted:true})).status,'draft_not_answered','reopening must be named in the answer');
    assert.equal((await ask('answerDraft',{fingerprint:again.fingerprint,accepted:true,reconsiders:again.reconsiders})).status,'draft_approved');
    assert.equal(await weeks(),2+again.weeks);
    c=await ask('coach');
    assert.deepEqual([c.block,c.blockDone],[2,false]);
    const approved=c.history.find(h=>h.outcome==='approved'&&h.canUndo);assert.ok(approved,JSON.stringify(c.history));
    assert.ok(c.history.some(h=>h.outcome==='declined'));
    assert.equal((await ask('undoCoachDecision',{operationId:approved.id})).status,'decision_undone');
    assert.equal(await weeks(),2);
    console.log('SHARED_COACH',JSON.stringify({observed:c.observed,draft:{...again,muscles:again.muscles.length},history:c.history.map(h=>h.operation+' '+h.outcome+' '+h.reason)}));
});

test('strength for a native host: nothing invented, then levels from logged lifts and the lifter\'s details',{timeout:900000},async()=>{
    const host=bareEngine();await host.open(null);
    const ask=async(m,arg)=>(await host.call(m,arg)).result;
    let v=await ask('strength');
    assert.deepEqual([v.status,v.score,v.lifts.length,v.levels.length,v.club.estimated],['strength_ready',null,0,0,0]);
    assert.deepEqual(v.missing,['body_weight','reference']);
    const me={reference:'male',age:30,experience:'advanced',bodyWeightLbs:180};
    assert.deepEqual(await ask('syncProfile',me),{status:'profile_synced',saved:2});
    assert.deepEqual(await ask('syncProfile',me),{status:'profile_synced',saved:0},'the same details save nothing');
    assert.equal((await ask('syncProfile',{bodyWeightLbs:181.5})).saved,1);
    assert.equal((await ask('syncProfile',{reference:'other'})).status,'profile_not_synced');
    v=await ask('strength');assert.deepEqual([v.bodyWeight,v.reference,v.age,v.missing.length,v.score],[181.5,'male',30,0,null]);
    await ask('registerHostGym',HOME_GYM);
    assert.equal((await ask('createPlanFromChoices',{...CHOICES,split:'full_body',count:3,mainLifts:'strength',operation:'create_program',phases:[{phase:'strength_accumulation',weeks:4}]})).status,'transaction_committed');
    for(let i=0;i<3;i++){
        const q=(await ask('previewWorkout')).exercises;
        assert.equal((await ask('recordWorkout',{exercises:q.map(x=>({slotId:x.slotId,sets:x.sets.map((y,n)=>({load:y.load??(/bench|squat|deadlift/.test(x.slotId)?(n?160:185):60),reps:y.reps??8,rir:2}))}))})).status,'workout_recorded');
    }
    v=await ask('strength');
    assert.ok(v.score>0&&v.score<=100&&v.level,JSON.stringify(v).slice(0,400));
    assert.deepEqual(v.lifts.map(l=>l.exerciseId).sort(),['back_squat','barbell_bench','conventional_deadlift']);
    assert.equal(v.lifts.filter(l=>l.weakest).length,1);
    const bench=v.lifts.find(l=>l.exerciseId==='barbell_bench');
    assert.ok(bench.load>185&&bench.next.toGo>0&&bench.next.load===bench.next.toGo+Math.floor(bench.load),JSON.stringify(bench));
    assert.equal(v.club.lifted,555);assert.ok(v.club.complete&&v.club.estimated>555);
    console.log('SHARED_STRENGTH',JSON.stringify({score:v.score,level:v.level,lifts:v.lifts.map(l=>l.name+' '+l.load+' '+l.level),related:v.levels.filter(l=>l.related).map(l=>l.name+' as '+l.related),club:v.club.estimated}));
});

test('session preview for a native host: time per lift, what fits in less, and a shorter workout recorded as one',{timeout:900000},async()=>{
    const host=bareEngine();await host.open(null);
    const ask=async(m,arg)=>(await host.call(m,arg)).result;
    assert.equal((await ask('sessionPreview')).status,'preview_unavailable');
    await ask('createPlanFromChoices',{...CHOICES,split:'ulppl',count:5,minutes:90,phases:[{phase:'hypertrophy_accumulation',weeks:4}],musclePriorities:{forearms:'high',traps:'high'}});
    const p=await ask('sessionPreview',{minutes:[150,60,45,30,10]});
    console.log('SHARED_PREVIEW',JSON.stringify({t:p.title,min:Math.round(p.seconds/60),lifts:p.lifts.map(l=>l.name+' '+l.dose+' '+Math.round(l.seconds/60)+'m'),lengths:p.lengths.map(l=>l.minutes+':'+l.status+':'+(l.sets??l.reason))}));
    assert.equal(p.status,'preview_ready');assert.ok(p.lifts.every(l=>l.seconds>0&&l.restSeconds>0));
    assert.equal(p.lengths[0].status,'fits');
    const short=p.lengths.find(l=>l.status==='shorter');
    assert.ok(short.seconds<=short.minutes*60&&short.sets<p.sets&&Object.values(short.keep).some(n=>n===0||n<p.lifts[0].sets));
    // Dec 30: wrist curls rest a minute, so ten minutes can now hold a short
    // workout of them; it holds less than thirty minutes does.
    const ten=p.lengths.at(-1);
    assert.ok(ten.status==='too_short'||ten.status==='shorter'&&ten.sets<p.lengths.at(-2).sets,JSON.stringify(ten));
    // The shorter preview is what the shorter workout has, and it is recorded.
    const w=await ask('previewWorkout',{maximumMinutes:short.minutes});
    assert.equal(w.exercises.reduce((n,x)=>n+x.sets.length,0),short.sets);
    const exercises=w.exercises.map(x=>({slotId:x.slotId,sets:x.sets.map(y=>({load:y.load??40,reps:y.reps,rir:2}))}));
    const r=await ask('recordWorkout',{exercises,maximumMinutes:short.minutes});
    assert.equal(r.status,'workout_recorded',JSON.stringify(r).slice(0,300));
    assert.deepEqual([r.completed,r.refused.length],[short.sets,0]);
    assert.equal((await ask('sessionPreview',{minutes:[45]})).status,'preview_ready','and the plan moves on');
});

test('a shorter first workout at a gym with plates and dumbbells, before any lift has a weight',{timeout:900000},async()=>{
    const host=bareEngine();await host.open(null);
    const ask=async(m,arg)=>(await host.call(m,arg)).result;
    await ask('registerHostGym',HOME_GYM);
    assert.equal((await ask('createPlanFromChoices',{...CHOICES,split:'ulppl',count:5,minutes:60,equipment:['barbell','bench','rack','dumbbell','pullup_bar'],phases:[{phase:'hypertrophy_accumulation',weeks:4}],mainLifts:'powerbuilding',experience:'intermediate'})).status,'transaction_committed');
    const refused=await ask('previewWorkout',{maximumMinutes:30});
    assert.equal(refused.reason,'LOAD_REVIEW_REQUIRED','a shortened start needs weights first: '+JSON.stringify(refused).slice(0,300));
    const p=await ask('sessionPreview',{minutes:[45,30]}),short=p.lengths.findLast(l=>l.status==='shorter');
    assert.ok(short,JSON.stringify(p.lengths));
    const out=Object.values(short.keep).filter(n=>n===0).length;
    const exercises=p.lifts.filter(l=>short.keep[l.slotId]>0).map(l=>({slotId:l.slotId,sets:Array.from({length:short.keep[l.slotId]},()=>({load:50,reps:8,rir:2}))}));
    const r=await ask('recordWorkout',{exercises,maximumMinutes:short.minutes});
    assert.equal(r.status,'workout_recorded',JSON.stringify(r).slice(0,300));
    assert.equal(r.completed,short.sets);
    console.log('SHARED_SHORT_FIRST',short.minutes,short.sets,'left out',out);
});

test('a lift\'s tip and its progression, for a native host',{timeout:900000},async()=>{
    const host=bareEngine();await host.open(null);
    const ask=async(m,arg)=>(await host.call(m,arg)).result;
    await ask('createPlanFromChoices',{...CHOICES,split:'upper_lower',count:4});
    const lifts=(await ask('previewWorkout')).exercises;
    assert.ok(lifts.every(x=>x.method&&x.tip?.t&&x.tip.d&&!/undefined|null|NaN/.test(x.tip.d)),JSON.stringify(lifts.map(x=>x.tip)));
    assert.equal((await ask('progressionOptions',{slotId:'none'})).status,'progression_unavailable');
    let done=false;
    for(const x of lifts){
        const o=await ask('progressionOptions',{slotId:x.slotId});
        assert.equal(o.methods.filter(m=>m.active).length,1,x.slotId);
        const to=o.methods.find(m=>m.editable&&!m.active);if(!to||done)continue;
        const r=await ask('changeProgression',{slotId:x.slotId,method:to.id});
        if(r.status!=='progression_changed'){console.log('SHARED_PROGRESSION kept',x.slotId,to.id,r.reason);continue;}
        done=true;console.log('SHARED_PROGRESSION',x.slotId,x.method,'to',to.id,r.span);
        assert.equal((await ask('progressionOptions',{slotId:x.slotId})).methods.find(m=>m.active).id,to.id);
        assert.equal((await ask('undoPlanChange',{operationId:r.operationId})).status,'plan_change_undone');
    }
    assert.ok(done,'one lift changed');
    // A percentage scheme: chosen for a main lift of a strength program, with the weight it starts from.
    await ask('registerHostGym',HOME_GYM);
    assert.equal((await ask('createPlanFromChoices',{...CHOICES,split:'full_body',count:3,mainLifts:'strength',operation:'create_program',phases:[{phase:'strength_accumulation',weeks:4}]})).status,'transaction_committed');
    const shown=await ask('previewWorkout'),strength=shown.exercises;assert.ok(strength,JSON.stringify(shown));let set=false;
    for(const x of strength){
        const o=await ask('progressionOptions',{slotId:x.slotId}),to=o.schemes.find(k=>!k.why);
        assert.ok(o.schemes.every(k=>k.why||k.rows.length),x.slotId);
        if(!to)continue;
        assert.equal((await ask('changeProgression',{slotId:x.slotId,scheme:to.key})).reason,'STARTING_WEIGHT_REQUIRED');
        const r=await ask('changeProgression',{slotId:x.slotId,scheme:to.key,startingWeight:200});
        assert.equal(r.status,'progression_changed',JSON.stringify(r));
        const first=(await ask('previewWorkout')).exercises.find(y=>y.slotId===x.slotId).sets;
        assert.ok(first.every(y=>y.load>0&&y.load<200),JSON.stringify(first));
        assert.equal((await ask('progressionOptions',{slotId:x.slotId})).schemes.find(k=>k.active)?.key,to.key);
        // Clearing it takes its starting weight with it; undo brings both back.
        const cleared=await ask('changeProgression',{slotId:x.slotId,scheme:null});
        assert.equal(cleared.status,'progression_changed',JSON.stringify(cleared));
        assert.equal((await ask('progressionOptions',{slotId:x.slotId})).schemes.find(k=>k.active),undefined);
        assert.equal((await ask('undoPlanChange',{operationId:cleared.operationId})).status,'plan_change_undone');
        assert.equal((await ask('progressionOptions',{slotId:x.slotId})).schemes.find(k=>k.active)?.key,to.key);
        console.log('SHARED_PROGRESSION scheme',x.slotId,to.key);set=true;break;
    }
    assert.ok(set,JSON.stringify(strength.map(x=>x.slotId)));
});

test('a swapped lift is recorded as the lift that was done: one, two, part-way, and one the engine does not take',{timeout:900000},async()=>{
    for(const gym of [null,HOME_GYM])for(const which of ['one','two','part','unknown']){
        const host=bareEngine();await host.open(null);
        const ask=async(m,arg)=>{const r=await host.call(m,arg);if(r.saved)saved=r.saved;return r.result;};let saved=null;
        if(gym)await ask('registerHostGym',gym);
        assert.equal((await ask('createPlanFromChoices',{...CHOICES,split:'ulppl',count:5})).status,'transaction_committed');
        const plan=(await ask('previewWorkout')).exercises,can=[];
        for(const x of plan){if(/assisted/.test(x.slotId))continue;const o=await ask('swapOptions',{slotId:x.slotId});if(o.options.length)can.push([x.slotId,o.options]);}
        assert.ok(can.length>=2,JSON.stringify(plan.map(x=>x.slotId)));
        const picked=which==='two'?can.slice(0,2):can.slice(0,1),sets=(x,n=x.sets.length)=>Array.from({length:n},(_,i)=>({load:40,reps:x.sets[i].reps??8,rir:2}));
        const exercises=plan.flatMap(x=>{const p=picked.find(([id])=>id===x.slotId);
            if(!p)return [{slotId:x.slotId,sets:sets(x)}];
            const to=which==='unknown'?'not_a_lift':(which==='two'?p[1].find(o=>!picked.some(q=>q!==p&&q[1][0]===o)):p[1][0]).exerciseId;
            return which==='part'?[{slotId:x.slotId,sets:sets(x,1)},{slotId:x.slotId,swappedTo:to,sets:sets(x,x.sets.length-1)}]:[{slotId:x.slotId,swappedTo:to,sets:sets(x)}];});
        const r=await ask('recordWorkout',{exercises});
        assert.equal(r.status,'workout_recorded',which+JSON.stringify(r).slice(0,300));
        const w=JSON.parse(saved).workspace.finishedWorkouts.at(-1),text=JSON.stringify(w);
        console.log('SHARED_SWAP',gym?'gym':'no gym',which,r.completed,'refused',JSON.stringify(r.refused).slice(0,300),picked.map(([id,o])=>id+' > '+o.length).join(' '));
        const swapped=exercises.filter(e=>e.swappedTo),mine=r.refused.filter(x=>swapped.some(e=>e.slotId===x.slotId));
        if(which==='unknown')assert.deepEqual(mine.map(x=>x.exerciseId),['not_a_lift']);
        // Several swaps can't cross between equipment with and without known
        // weights: each is either recorded or reported, never dropped quietly.
        else for(const e of swapped)assert.notEqual(text.includes('"'+e.swappedTo+'"'),mine.some(x=>x.exerciseId===e.swappedTo),e.swappedTo);
        if(which==='one')assert.deepEqual(mine,[]);
    }
});

test('warm-ups for a native host: presets on the gym\'s own weights, and the plan\'s own',{timeout:900000},async()=>{
    const host=bareEngine();await host.open(null);
    const ask=async(m,arg)=>(await host.call(m,arg)).result;
    assert.equal((await ask('warmups',{exerciseId:'barbell_bench',load:185})).status,'warmups_unavailable','no gym yet');
    await ask('registerHostGym',HOME_GYM);
    const none=await ask('warmups',{exerciseId:'barbell_bench'});
    assert.deepEqual([none.status,none.bar,none.working,none.sets.length,none.loads[0]],['warmups_ready',45,null,0,45]);
    const w=await ask('warmups',{exerciseId:'barbell_bench',load:187});
    assert.equal(w.working,none.loads.filter(n=>n<=187).at(-1),'a weight the bar can make');
    assert.deepEqual([w.sets[0].step,w.sets[0].load,w.sets[0].reps,w.sets.at(-1).step],['empty_bar',45,10,'primer']);
    assert.ok(w.sets.every((x,i)=>none.loads.includes(x.load)&&x.load<w.working&&(!i||x.load>w.sets[i-1].load)),JSON.stringify(w.sets));
    assert.equal((await ask('warmups',{exerciseId:'barbell_bench',load:187,openWithBar:false})).sets[0].step,'ramp');
    assert.equal((await ask('warmups',{exerciseId:'barbell_bench',load:20})).working,45);
    assert.equal((await ask('warmups',{exerciseId:'barbell_bench',load:185,preset:'nope'})).reason,'UNKNOWN_WARMUP_PRESET');
    await ask('createPlanFromChoices',{...CHOICES,split:'full_body',count:3,mainLifts:'strength',operation:'create_program',phases:[{phase:'strength_accumulation',weeks:4}]});
    const q=(await ask('previewWorkout')).exercises,main=q.filter(x=>x.warmups.length);
    assert.ok(main.length>0&&main.length<q.length,'main lifts only: '+JSON.stringify(q.map(x=>[x.slotId,x.warmups.length])));
    assert.ok(main.every(x=>x.warmups.every(y=>y.load===null&&y.reps>0)),'no weight is guessed before the first workout');
    console.log('SHARED_WARMUPS',JSON.stringify({bench:w.sets.map(x=>x.load+'x'+x.reps),planned:main.map(x=>x.slotId+' '+x.warmups.map(y=>y.reps).join('/'))}));
});

test('schedule for a native host: fixed weekdays, training early and late, moving, skipping and undoing',{timeout:900000},async()=>{
    let saved=null,host;
    const day=async d=>{host=bareEngine();await host.open(saved,d);};
    const ask=async(m,arg)=>{const r=await host.call(m,arg);if(r.saved)saved=r.saved;return r.result;};
    const train=async()=>{const q=(await ask('previewWorkout')).exercises;
        return (await ask('recordWorkout',{exercises:q.map(x=>({slotId:x.slotId,sets:x.sets.map(y=>({load:y.load??100,reps:y.reps,rir:2}))}))})).status;};
    await day('2026-12-21'); // a Monday
    assert.equal((await ask('schedule')).status,'schedule_unavailable');
    assert.equal((await ask('createPlanFromChoices',{...CHOICES,split:'full_body',count:3,minutes:40,operation:'create_program'})).status,'transaction_committed');
    let v=await ask('schedule');
    assert.equal(v.fixed,false);assert.equal(v.days.length,3);assert.equal(v.upcoming[0].date,null);
    assert.deepEqual(await ask('trainToday'),{status:'schedule_unchanged'});
    assert.equal((await ask('changeSchedule',{action:'weekdays',weekdays:[0,2]})).status,'schedule_not_changed','one weekday for each day');
    const built=saved,fixed=await ask('changeSchedule',{action:'weekdays',weekdays:[4,0,2]});
    assert.equal(fixed.status,'schedule_changed',JSON.stringify(fixed));assert.ok(fixed.operationId);
    v=await ask('schedule');
    assert.deepEqual(v.days.map(d=>d.weekday),[0,2,4]);assert.deepEqual(v.upcoming.slice(0,3).map(e=>e.date),['2026-12-21','2026-12-23','2026-12-25']);
    assert.equal(await train(),'workout_recorded');
    const monday=saved;

    await day('2026-12-22'); // a day early
    assert.equal((await ask('schedule')).canStart,false);
    const early=await ask('trainToday');
    assert.deepEqual([early.status,early.from],['schedule_changed','2026-12-23'],JSON.stringify(early));
    assert.equal(await train(),'workout_recorded');

    // Picked on a Tuesday that is one of the days: it starts today, not next Monday.
    saved=built;await day('2026-12-22');
    assert.equal((await ask('changeSchedule',{action:'weekdays',weekdays:[0,1,4]})).status,'schedule_changed');
    v=await ask('schedule');
    assert.deepEqual([v.canStart,v.days.map(d=>d.weekday),v.upcoming.slice(0,4).map(e=>e.date)],[true,[1,4,0],['2026-12-22','2026-12-25','2026-12-28','2026-12-29']]);

    saved=monday;await day('2026-12-24'); // Wednesday was missed
    v=await ask('schedule');assert.equal(v.upcoming[0].missed,true);
    assert.equal((await ask('trainToday')).status,'schedule_changed');
    assert.equal(await train(),'workout_recorded');

    saved=monday;await day('2026-12-24');
    const id=(await ask('schedule')).upcoming[0].id,skip=await ask('changeSchedule',{action:'skip',sessionId:id});
    assert.equal(skip.status,'schedule_changed');assert.equal((await ask('schedule')).skipped[0].id,id);
    assert.equal((await ask('undoPlanChange',{operationId:skip.operationId})).status,'plan_change_undone');
    assert.equal((await ask('schedule')).skipped.length,0);
    assert.equal((await ask('changeSchedule',{action:'move',sessionId:id,date:'2026-12-26',rest:true})).status,'schedule_changed');
    assert.equal((await ask('schedule')).upcoming[0].date,'2026-12-26');
    assert.equal((await ask('changeSchedule',{action:'any_day'})).status,'schedule_changed');
    assert.deepEqual([(await ask('schedule')).fixed,(await ask('schedule')).canStart],[false,true]);
    assert.equal((await ask('changeSchedule',{action:'nope'})).status,'schedule_not_changed');
});

test('Coach options: change size, pause and resume, and a fixed program turned over to Auto Coach',{timeout:900000},async()=>{
    const host=bareEngine();await host.open(null,'2026-12-14');
    const ask=async(m,arg)=>(await host.call(m,arg)).result;
    const base={...CHOICES,split:'full_body',count:2,minutes:40,phases:[{phase:'hypertrophy_accumulation',weeks:4}]};
    assert.equal((await ask('createPlanFromChoices',{...base,operation:'create_continuous',preset:'auto_coach',goal:'manual'})).status,'transaction_committed');
    let c=await ask('coach');
    assert.equal(c.limits.size,null);assert.deepEqual(c.limits.options.map(o=>o.id),['small','medium','large']);
    assert.equal((await ask('setCoachProposalSize',{size:'small'})).status,'proposal_size_changed');
    assert.equal((await ask('coach')).limits.size,'small');
    assert.equal((await ask('setCoachProposalSize',{size:'huge'})).status,'proposal_size_not_changed');
    assert.equal((await ask('setCoachProposalSize',{size:null})).status,'proposal_size_changed');
    assert.equal((await ask('coach')).limits.size,null);
    assert.equal((await ask('setAutoCoach',{on:false})).status,'auto_coach_changed');
    c=await ask('coach');assert.deepEqual([c.continuous,c.auto],[true,false]);
    assert.deepEqual(await ask('setAutoCoach',{on:true}),{status:'auto_coach_changed',converted:false,afterWeek:null});
    assert.equal((await ask('coach')).auto,true);

    assert.equal((await ask('createPlanFromChoices',{...base,name:'Fixed',operation:'create_program'})).status,'transaction_committed');
    c=await ask('coach');assert.deepEqual([c.continuous,c.auto,c.limits],[false,false,null]);
    const weeks=(await ask('planWeeks')).weeks,t=await ask('setAutoCoach',{on:true});
    assert.equal(t.status,'auto_coach_changed',JSON.stringify(t));assert.equal(t.converted,true);assert.equal(t.afterWeek,4);
    c=await ask('coach');assert.equal(c.auto,true);
    assert.deepEqual((await ask('planWeeks')).weeks.map(w=>w.planned),weeks.map(w=>w.planned),'the weeks it has stay as they are');
    const undo=c.history.find(h=>h.canUndo);assert.ok(undo,JSON.stringify(c.history));
    assert.equal((await ask('undoCoachDecision',{operationId:undo.id})).status,'decision_undone');
    assert.equal((await ask('coach')).continuous,false);
    console.log('COACH_OPTIONS',JSON.stringify({t,undo}));
});

test('a strength goal gets main lifts; without the goal nothing is added',{timeout:600000},async()=>{
    const roles=async extra=>{const host=bareEngine();await host.open(null,'2026-12-14');
        assert.equal((await host.call('createPlanFromChoices',{...CHOICES,phases:[{phase:'strength_accumulation',weeks:4}],...extra})).result.status,'transaction_committed');
        return (await host.call('read')).result.view.plan.weeks[0].sessions.flatMap(s=>s.exercises).filter(e=>e.prescription.role==='primary_strength').map(e=>e.exerciseId).sort();};
    assert.deepEqual(await roles({mainLifts:'strength'}),['back_squat','barbell_bench','conventional_deadlift']);
    assert.deepEqual(await roles({}),[]);
});

test('a gym picked item by item: the list, and a program that fits it',{timeout:600000},async()=>{
    const host=bareEngine();await host.open(null,'2026-12-14');
    const g=(await host.call('gymGear')).result,ids=g.groups.flatMap(x=>x.items.map(i=>i.id));
    assert.ok(ids.includes('pecdeck')&&ids.includes('attachment:rope')&&g.presets.home.every(k=>ids.includes(k)));
    const gear=[...g.presets.home,'legcurl','not-a-thing'],fit=(await host.call('fitGymGear',{gear})).result;
    assert.ok(fit.equipment.includes('machine')&&fit.excludedExerciseIds.includes('pec-deck')&&!fit.excludedExerciseIds.includes('seated_leg_curl'));
    assert.equal((await host.call('createPlanFromChoices',{...CHOICES,...fit})).result.status,'transaction_committed');
    const used=new Set((await host.call('read')).result.view.plan.weeks.flatMap(w=>w.sessions.flatMap(s=>s.exercises.map(e=>e.exerciseId))));
    assert.deepEqual(fit.excludedExerciseIds.filter(id=>used.has(id)),[]);
});

test('previewWorkout gives the next workout\'s targets without starting or saving anything',{timeout:600000},async()=>{
    const host=bareEngine();await host.open(null,'2026-12-14');
    assert.equal((await host.call('createPlanFromChoices',CHOICES)).result.status,'transaction_committed');
    const first=await host.call('previewWorkout');
    assert.equal(first.result.status,'preview_ready',JSON.stringify(first.result));
    assert.equal(first.saved,undefined,'a preview saves nothing');
    assert.equal((await host.call('read')).result.view.activeWorkout,null,'a preview starts nothing');
    const d1=first.result.exercises,today=(await host.call('today')).result;
    assert.deepEqual(d1.map(e=>e.sets.length),today.model.outline.map(o=>Number(o.dose.split(' ')[0])),'same sets as Today lists');
    assert.ok(d1.every(e=>e.sets.every(x=>Number.isInteger(x.reps)&&Number.isInteger(x.rir)&&Number.isInteger(x.restSeconds))));
    // With no gym registered in the engine, loads are the lifter's to enter.
    assert.ok(d1.every(e=>e.sets.every(x=>x.load===null)));
    console.log('SHARED_PREVIEW',JSON.stringify(d1.map(e=>e.slotId.split(':')[1]+' '+e.sets.map(x=>x.reps+'@'+x.rir+' '+x.restSeconds+'s').join(','))));
});

const HOME_GYM={id:'home',label:'Home gym',unit:'lb',equipment:['barbell','bench','rack','dumbbell','machine','cable','pullup_bar'],
    barbell:{barWeight:45,platePairs:[{weight:45,pairs:4},{weight:25,pairs:2},{weight:10,pairs:2},{weight:5,pairs:2},{weight:2.5,pairs:2}]},
    dumbbells:{minimum:5,maximum:75,increment:5},
    stations:[{id:'cables',label:'Functional trainer',kind:'cable',minimum:5,maximum:200,increment:5,attachments:['rope','straight_bar','v_bar','lat_bar','d_handle']}]};
test('a registered host gym gives barbell, dumbbell and cable lifts target loads; a load it can\'t make is skipped, never stranded',{timeout:900000},async()=>{
    const host=bareEngine();await host.open(null,'2026-12-14');
    const g=await host.call('registerHostGym',HOME_GYM);
    assert.equal(g.result.status,'gym_registered',JSON.stringify(g.result));assert.ok(g.result.movements>50);
    assert.equal((await host.call('registerHostGym',HOME_GYM)).result.unchanged,true,'the same gym twice changes nothing');
    assert.equal((await host.call('createPlanFromChoices',CHOICES)).result.status,'transaction_committed');
    const log=async load=>{
        const q=(await host.call('previewWorkout')).result.exercises;
        return (await host.call('recordWorkout',{exercises:q.map((x,i)=>({slotId:x.slotId,sets:x.sets.map(()=>({load:load(i,q),reps:15,rir:2}))}))})).result;
    };
    // Day 1's first dumbbell or cable lift: 51 lb is a load neither the dumbbells nor the cable stack make.
    // (Chest-Supported Row is the machine row since Dec 27, so day 1 may hold no dumbbell lift; the lift is found by its gear.)
    const {EXERCISES}=await import('../modules/next-engine/exercise-db.js'),db=x=>x.slotId.startsWith('d1:')&&EXERCISES.find(e=>e.id===x.slotId.slice(3))?.equipment.some(g=>g==='dumbbell'||g==='cable');
    const d1=await log((i,q)=>i===q.findIndex(db)?51:50);
    assert.equal(d1.status,'workout_recorded',JSON.stringify(d1));
    assert.ok(d1.refused.length>0&&d1.refused.every(x=>x.load===51&&x.reason==='FIRST_EXPOSURE_ACTUAL_STOCK_REQUIRED'),JSON.stringify(d1.refused));
    assert.equal((await host.call('read')).result.view.activeWorkout,null,'no engine workout is left active');
    for(let k=0;k<4;k++)assert.equal((await log(()=>50)).status,'workout_recorded');
    const next=(await host.call('previewWorkout')).result.exercises;
    const loaded=next.filter(x=>x.sets.some(s=>s.load!==null));
    assert.ok(loaded.length>0,JSON.stringify(next));
    // Every load is one the gym can make (all its stocks step by 5 lb).
    assert.ok(loaded.every(x=>x.sets.every(s=>s.load>0&&s.load%5===0&&s.unit==='lb')),JSON.stringify(loaded));
    // Cable lifts carry the gym's attachments, each with its usual one first.
    const s=(await host.call('read')).result;
    const gym=(await host.call('readGymDashboard',{workspaceRevision:s.workspaceRevision})).result.registry.gyms.find(x=>x.id==='host:home');
    const onCable=id=>gym.movements.some(m=>m.exerciseId===id.split(':')[1]&&m.variants[0].stockId==='stack:cables');
    // Week 2 rotates lifts; by its third day cable lifts from week 1 come back.
    assert.equal((await log(()=>50)).status,'workout_recorded');
    const day3=(await host.call('previewWorkout')).result.exercises;
    assert.ok(day3.some(x=>onCable(x.slotId)&&x.sets.every(q=>q.load>0&&q.load%5===0)),'a cable lift gets a load: '+JSON.stringify(day3));
    const att=id=>gym.movements.find(m=>m.exerciseId===id).variants[0];
    assert.deepEqual(att('rope-pushdown').attachments,['rope','straight_bar','v_bar','lat_bar','d_handle']);
    assert.deepEqual(['rope-pushdown','lat-pulldown','seated-row','straight-bar-pushdown','cable_fly'].map(id=>att(id).defaultAttachmentId),
        ['rope','lat_bar','v_bar','straight_bar','d_handle']);
    console.log('SHARED_GYM',JSON.stringify(next.map(x=>x.slotId.split(':')[1]+' '+x.sets.map(s=>s.load).join('/'))));
});

test('host gym stations: a stack makes a stock, machines only for the lifts named, no attachments means none',()=>{
    const g=hostGymDraft({unit:'lb',equipment:['cable','machine'],stations:[
        {id:'cables',kind:'cable',minimum:5,maximum:200,increment:5},
        {id:'leg_curl',kind:'machine',minimum:10,maximum:150,increment:10,exerciseIds:['seated_leg_curl']},
        {id:'leg_ext',kind:'machine'}]});
    assert.deepEqual(g.stocks.map(x=>x.id),['stack:cables','stack:leg_curl','bodyweight'],'a station with no stack stays manual');
    const m=id=>g.movements.find(x=>x.exerciseId===id);
    assert.deepEqual(m('rope-pushdown').variants[0].attachments,['none']);
    assert.equal(m('seated_leg_curl').variants[0].stockId,'stack:leg_curl');
    assert.equal(m('leg_extension'),undefined,'a machine lift no station names stays manual');
});

test('the host switches, restarts, refreshes, duplicates and undoes plans in one call each',{timeout:900000},async()=>{
    const host=bareEngine();await host.open(null,'2026-12-14');
    const id=async()=>(await host.call('read')).result.selectedPlanId,week=async()=>(await host.call('today')).result.program.week;
    await host.call('createPlanFromChoices',CHOICES);const A=await id();
    await host.call('createPlanFromChoices',{...CHOICES,name:'Other',split:'full_body',count:3});const B=await id();
    assert.notEqual(A,B);
    assert.equal((await host.call('selectPlan',{planId:A})).result.status,'plan_selected');assert.equal(await id(),A);
    assert.equal((await host.call('selectPlan',{planId:'nope'})).result.reason,'PLAN_NOT_IN_LIBRARY');
    for(let k=0;k<4;k++){const q=(await host.call('previewWorkout')).result.exercises;
        await host.call('recordWorkout',{exercises:q.map(x=>({slotId:x.slotId,sets:x.sets.map(()=>({load:50,reps:12,rir:2}))}))});}
    assert.equal(await week(),2);
    assert.equal((await host.call('reconstructPlan',{planId:A,operation:'refresh'})).result.status,'plan_unchanged');
    assert.equal((await host.call('reviewPlanChange',{planId:A,operation:'refresh'})).result.status,'plan_unchanged');
    // The review both apps show before applying: the web's rows, and a fingerprint that applies only it.
    const v=(await host.call('reviewPlanChange',{planId:A,operation:'restart'})).result;
    assert.equal(v.status,'plan_change_review',JSON.stringify(v));
    assert.match(v.rows.find(x=>x.label==='Working sets').value,/^\d+ → \d+ over \d+ weeks?$/);
    assert.ok(v.rows.length>=2&&v.fingerprint,JSON.stringify(v));
    // A restart lists what it makes and keeps, as the web's restart review does.
    assert.deepEqual(v.rows.slice(0,2).map(x=>x.label),['New','This one'],JSON.stringify(v.rows));
    assert.equal(v.rows[2].label,'Working sets');
    assert.equal((await host.call('reconstructPlan',{planId:A,operation:'restart',fingerprint:'stale'})).result.reason,'PLAN_CHANGED_SINCE_REVIEW');
    assert.equal(await id(),A,'nothing applied');
    const v2=(await host.call('reviewPlanChange',{planId:A,operation:'restart'})).result;
    assert.deepEqual(v2.rows,v.rows,'the same review twice');
    const r=(await host.call('reconstructPlan',{planId:A,operation:'restart',fingerprint:v2.fingerprint})).result;
    assert.equal(r.status,'plan_changed',JSON.stringify(r));assert.notEqual(r.planId,A);assert.equal(await id(),r.planId);
    assert.equal(await week(),1,'a restart starts at week 1');
    const u=(await host.call('undoPlanChange',{operationId:r.operationId})).result;
    assert.equal(u.status,'plan_change_undone',JSON.stringify(u));assert.equal(u.planId,A);assert.equal(await week(),2);
    const d=(await host.call('reconstructPlan',{planId:B,operation:'duplicate'})).result;
    assert.equal(d.status,'plan_changed',JSON.stringify(d));assert.equal(await id(),d.planId);
    assert.equal((await host.call('read')).result.library.length,3);
});

test('builderOptions lists exactly the choice space the engine accepts',{timeout:300000},async()=>{
    const e=bareEngine();await e.open(null,'2026-12-14');
    const o=(await e.call('builderOptions')).result;
    assert.ok(o.splits.length>=10&&o.splits.every(s=>typeof s.id==='string'&&s.counts.length>0),JSON.stringify(o.splits));
    assert.ok(o.splits.some(s=>s.id==='ulppl'&&s.counts.includes(5)));
    assert.deepEqual(o.minutes,{min:20,max:240});
    // Every listed split at every listed count, and every listed phase, is accepted;
    // one step outside each listed bound is refused.
    for(const s of o.splits.filter(x=>x.id!=='custom'))for(const count of s.counts){
        const r=(await e.call('normalizeBuilderChoices',{...CHOICES,split:s.id,count})).result;
        assert.notEqual(r.reason,'INVALID_BUILDER_CHOICES',s.id+'/'+count+': '+JSON.stringify(r));
    }
    for(const phase of o.phases)
        assert.notEqual((await e.call('normalizeBuilderChoices',{...CHOICES,phases:[{phase,weeks:4}]})).result.reason,'INVALID_BUILDER_CHOICES',phase);
    for(const bad of [{minutes:o.minutes.min-1},{minutes:o.minutes.max+1},{barbellCap:o.barbellCap.max+1},{experience:'elite'},{equipment:['jetpack']}])
        assert.equal((await e.call('normalizeBuilderChoices',{...CHOICES,...bad})).result.reason,'INVALID_BUILDER_CHOICES',JSON.stringify(bad));
});

test('lift info for a native host: the web logger\'s info sheet, from the same engine reads',{timeout:600000},async()=>{
    // A gym with plates and dumbbells, so every lift has a physical scope.
    const host=bareEngine();await host.open(null,'2026-12-14');
    await host.call('registerHostGym',HOME_GYM);
    assert.equal((await host.call('createPlanFromChoices',{...CHOICES,equipment:['barbell','bench','rack','dumbbell','pullup_bar']})).result.status,'transaction_committed');
    const ex=(await host.call('read')).result.view.nextSession.session.exercises,first=ex[0];
    const none=(await host.call('liftInfo',{exerciseId:first.exerciseId})).result;
    assert.equal(none.status,'lift_info_ready',JSON.stringify(none).slice(0,200));
    assert.equal(none.scope,null);assert.equal(none.model.sessionCount,0,'nothing logged, nothing shown');assert.equal(none.hasRecords,false);
    const r=await host.call('recordWorkout',{exercises:ex.map(e=>({slotId:e.slotId,sets:Array.from({length:e.sets},(_,n)=>({load:50+5*n,reps:8,rir:2}))}))});
    assert.equal(r.result.status,'workout_recorded',JSON.stringify(r.result));
    assert.deepEqual(r.result.refused??[],[],'every set is makeable on these plates');
    const info=(await host.call('liftInfo',{exerciseId:first.exerciseId})).result;
    assert.equal(info.status,'lift_info_ready',JSON.stringify(info).slice(0,300));
    assert.ok(info.scope,'the scope last trained');assert.equal(info.hasRecords,true);
    const m=info.model,top=50+5*(first.sets-1);
    assert.equal(m.sessionCount,1);assert.equal(m.stats.sets,first.sets);assert.equal(m.stats.avgReps,8);
    assert.equal(m.stats.tonnage,Array.from({length:first.sets},(_,n)=>(50+5*n)*8).reduce((a,b)=>a+b,0));
    assert.equal(m.tiles.heaviest.v,top,JSON.stringify(m.tiles));
    assert.equal(m.history.length,1);assert.equal(m.history[0].sets.length,first.sets);
    assert.deepEqual((await host.call('liftInfo',{exerciseId:first.exerciseId,scope:info.scope})).result,info,'the same sheet for that scope given');
    console.log('SHARED_LIFT_INFO',JSON.stringify({scope:info.scope,tiles:m.tiles,repMax:m.repMax,level:m.level}).slice(0,600));
});

test('recap for a native host: the web recap\'s values after a recorded workout',{timeout:600000},async()=>{
    const host=bareEngine();await host.open(null,'2026-12-14');
    await host.call('registerHostGym',HOME_GYM);
    assert.equal((await host.call('createPlanFromChoices',{...CHOICES,equipment:['barbell','bench','rack','dumbbell','pullup_bar']})).result.status,'transaction_committed');
    assert.equal((await host.call('recap')).result.reason,'NO_FINISHED_WORKOUT','nothing finished yet');
    // Train until a lift comes round again, then beat its first weight.
    const seen=new Set();let ex,r;
    for(let k=0;k<4;k++){
        ex=(await host.call('read')).result.view.nextSession.session.exercises;
        const again=ex.some(e=>seen.has(e.exerciseId));
        r=await host.call('recordWorkout',{exercises:ex.map((e,i)=>({slotId:e.slotId,sets:Array.from({length:e.sets-(i?0:1)},()=>({load:again?55:50,reps:8,rir:2}))}))});
        assert.equal(r.result.status,'workout_recorded',JSON.stringify(r.result));
        if(again)break;ex.forEach(e=>seen.add(e.exerciseId));
        if(k===0){const first=(await host.call('recap')).result;assert.equal(first.status,'recap_ready');assert.deepEqual(first.records,[],'a first workout sets no records');}
    }
    const m=(await host.call('recap')).result;
    assert.equal(m.status,'recap_ready',JSON.stringify(m).slice(0,300));
    const total=ex.reduce((n,e)=>n+e.sets,0);
    assert.deepEqual(m.sets,{done:total-1,total},'a set left out counts against the total');
    assert.equal(m.volume.detail.split(' · ').reduce((n,x)=>n+Number(x.split(' ')[0].replace(/,/g,'')),0),(total-1)*440,m.volume.detail);
    assert.ok(m.records.length>0&&m.records.every(x=>x.name&&x.value&&x.up.startsWith('+')),JSON.stringify(m.records));
    assert.ok(m.muscles.length>0&&m.muscles.every(x=>x.week>=x.today),JSON.stringify(m.muscles));
    assert.ok(m.next?.exercises.length>0&&m.next.title,'the next session');
    assert.deepEqual((await host.call('recap',{workoutId:m.workoutId})).result,m,'the same recap by id');
    console.log('SHARED_RECAP',JSON.stringify({title:m.title,subtitle:m.subtitle,sets:m.sets,volume:m.volume,records:m.records.slice(0,2),next:m.next.title}).slice(0,800));
});

test('weekly volume for a native host: the web Progress weeks, logged against planned',{timeout:600000},async()=>{
    // Today from the clock, as on a phone, so the workout falls in this week.
    const host=bareEngine();await host.open(null);
    assert.equal((await host.call('createPlanFromChoices',CHOICES)).result.status,'transaction_committed');
    const before=(await host.call('weeklyVolume')).result;
    assert.equal(before.status,'weekly_volume_ready',JSON.stringify(before).slice(0,300));
    assert.equal(before.scope,'selected_program');assert.equal(before.rows.length,8);
    assert.equal(before.rows.reduce((n,r)=>n+r.actual,0),0,'nothing logged yet');
    const ex=(await host.call('read')).result.view.nextSession.session.exercises;
    const r=await host.call('recordWorkout',{exercises:ex.map(e=>({slotId:e.slotId,sets:Array.from({length:e.sets},()=>({load:100,reps:8,rir:2}))}))});
    assert.equal(r.result.status,'workout_recorded');
    const after=(await host.call('weeklyVolume')).result,week=after.rows.find(x=>x.actual>0);
    assert.equal(after.rows.reduce((n,x)=>n+x.actual,0),r.result.completed,'every logged working set counts once');
    // A flexible schedule dates no sessions ahead, so no week carries a planned count.
    assert.ok((week.planned===null||week.planned>=week.actual)&&week.completedSessions===1,JSON.stringify(week));
    console.log('SHARED_WEEKLY_VOLUME',JSON.stringify(week));
});

test('check-in, block focus, custom lifts and body measurements for a native host',{timeout:900000},async()=>{
    const host=bareEngine();await host.open(null,'2026-12-14');
    await host.call('registerHostGym',HOME_GYM);
    assert.equal((await host.call('createPlanFromChoices',{...CHOICES,minutes:120,equipment:['barbell','bench','rack','dumbbell','pullup_bar']})).result.status,'transaction_committed');
    // A low check-in turns on readiness advice for today; the plan is unchanged.
    const plan=JSON.stringify((await host.call('read')).result.view.plan.weeks);
    const low=(await host.call('checkIn',{energy:2,sleep:4,soreness:3,note:'Long shift'})).result;
    assert.equal(low.status,'checkin_saved',JSON.stringify(low));assert.equal(low.readinessAdvice,true);
    assert.deepEqual((await host.call('todayCheckIn')).result.checkIn,{date:'2026-12-14',energy:2,sleep:4,soreness:3,note:'Long shift'});
    let today=(await host.call('today')).result.model;
    assert.equal(today.insight?.t,'You said today is a hard day.',JSON.stringify(today.insight));
    assert.match(today.insight.d,/low energy/);
    assert.equal(JSON.stringify((await host.call('read')).result.view.plan.weeks),plan,'advice only');
    assert.equal((await host.call('checkIn',{energy:4,sleep:4,soreness:4})).result.readinessAdvice,false,'today\'s report corrected');
    today=(await host.call('today')).result.model;
    assert.notEqual(today.insight?.t,'You said today is a hard day.');
    // The focus note is the lifter's words with the program and its drafts.
    assert.equal((await host.call('setBlockFocus',{note:'  Bring up arms  '})).result.status,'block_focus_saved');
    assert.equal((await host.call('blockFocus')).result.note,'Bring up arms');
    assert.equal((await host.call('coach')).result.focusNote,'Bring up arms');
    assert.equal((await host.call('setBlockFocus',{note:'Bring up arms'})).result.changed,false);
    // A custom lift, then done in a workout as a lift added for today.
    const made=(await host.call('createCustomLift',{name:'Step calf raise, paused',baseExerciseId:'db_calf_raise'})).result;
    assert.equal(made.status,'custom_lift_created',JSON.stringify(made));assert.match(made.exerciseId,/^custom:/);
    assert.equal((await host.call('createCustomLift',{name:'Step calf raise, paused',baseExerciseId:'db_calf_raise'})).result.reason,'DUPLICATE_CUSTOM_EXERCISE_NAME');
    assert.deepEqual((await host.call('customLifts')).result.lifts.map(x=>x.name),['Step calf raise, paused']);
    const ex=(await host.call('read')).result.view.nextSession.session.exercises;
    const planned=ex.map(e=>({slotId:e.slotId,sets:Array.from({length:e.sets},()=>({load:50,reps:8,rir:2}))}));
    const r=(await host.call('recordWorkout',{exercises:[...planned,{added:made.exerciseId,sets:[{load:25,reps:12,rir:2},{load:25,reps:10,rir:1}]}]})).result;
    assert.equal(r.status,'workout_recorded',JSON.stringify(r));assert.deepEqual(r.refused,[],JSON.stringify(r.refused));
    assert.equal(r.completed,ex.reduce((n,e)=>n+e.sets,0)+2,'the added lift\'s two sets count');
    const info=(await host.call('liftInfo',{exerciseId:made.exerciseId})).result;
    assert.equal(info.model.sessionCount,1,JSON.stringify(info).slice(0,300));
    // Body measurements by site.
    assert.equal((await host.call('logMeasurement',{site:'waist',value:84,unit:'cm'})).result.status,'measurement_saved');
    let m=(await host.call('measurements')).result;
    assert.equal(m.status,'measurements_read',JSON.stringify(m));
    assert.deepEqual(m.sites.map(x=>[x.site,x.unit,x.rows.map(y=>y.value)]),[['waist','cm',[84]]]);
    assert.equal((await host.call('removeMeasurement',{measurementId:m.sites[0].rows[0].measurementId})).result.status,'measurement_removed');
    assert.deepEqual((await host.call('measurements')).result.sites,[]);
    console.log('SHARED_CHECKIN_FOCUS_CUSTOM',JSON.stringify({insight:low.readinessAdvice,custom:made.exerciseId,completed:r.completed}));
});

test('a finished Auto Coach block: the next block with the lifter\'s muscle focus',{timeout:900000},async()=>{
    const host=bareEngine();await host.open(null,'2026-12-14');
    const ask=async(m,arg)=>(await host.call(m,arg)).result;
    assert.equal((await ask('createPlanFromChoices',{...CHOICES,split:'full_body',count:2,minutes:90,operation:'create_continuous',preset:'auto_coach',goal:'manual',
        includeWarmups:false,phases:[{phase:'hypertrophy_accumulation',weeks:2}]})).status,'transaction_committed');
    assert.equal((await ask('focusNextBlock',{musclePriorities:{biceps:'high'}})).status,'draft_unavailable','only at a finished block');
    for(let i=0;i<4;i++){
        const q=(await ask('previewWorkout')).exercises;
        assert.equal((await ask('recordWorkout',{exercises:q.map(x=>({slotId:x.slotId,sets:x.sets.map(y=>({load:y.load??100,reps:y.reps,rir:2}))}))})).status,'workout_recorded');
    }
    assert.equal((await ask('setBlockFocus',{note:'Arms this block'})).status,'block_focus_saved');
    const plain=await ask('draftNextBlock'),d=await ask('focusNextBlock',{musclePriorities:{biceps:'high'}});
    assert.equal(d.status,'draft_ready',JSON.stringify(d).slice(0,600));
    assert.equal(d.focusNote,'Arms this block');assert.deepEqual(d.musclePriorities,{biceps:'high'});
    const arms=x=>x.muscles.filter(m=>['biceps','triceps'].includes(m.id)).reduce((n,m)=>n+m.after,0);
    assert.ok(arms(d)>arms(plain),JSON.stringify({focused:d.muscles,plain:plain.muscles}));
    const before=(await ask('planWeeks')).weeks.length;
    assert.equal((await ask('answerDraft',{fingerprint:d.fingerprint,accepted:true})).status,'draft_approved');
    assert.ok((await ask('planWeeks')).weeks.length>before,'the focused block is added');
    console.log('SHARED_FOCUS_NEXT',JSON.stringify({plain:arms(plain),focused:arms(d),weeks:d.weeks}));
});

test('a lift whose method changed before its first set still finds its weight in the workout',{timeout:900000},async()=>{
    for(const gym of [true,false]){
        const host=bareEngine();await host.open(null,'2026-12-14');
        const ask=async(m,arg)=>(await host.call(m,arg)).result;
        if(gym)await ask('registerHostGym',HOME_GYM);
        assert.equal((await ask('createPlanFromChoices',{...CHOICES,equipment:['barbell','bench','rack','dumbbell','pullup_bar']})).status,'transaction_committed');
        const first=(await ask('previewWorkout')).exercises[0],o=await ask('progressionOptions',{slotId:first.slotId});
        const to=o.methods.find(m=>!m.active&&m.editable);assert.ok(to,JSON.stringify(o.methods));
        assert.equal((await ask('changeProgression',{slotId:first.slotId,method:to.id})).status,'progression_changed');
        // No weight is asked for before the workout: RIR finds it.
        const p=await ask('previewWorkout');
        assert.equal(p.status,'preview_ready',JSON.stringify(p));
        const row=p.exercises.find(x=>x.slotId===first.slotId);
        assert.ok(row.sets.every(s=>s.load===null),JSON.stringify(row.sets));assert.equal(row.method,to.id);
        // 50 lb, not 40: the first lift is now the barbell bench (Chest-Supported Row left this dumbbell-only gym on Dec 27), and 40 lb is under the 45 lb bar.
        let r=await ask('recordWorkout',{exercises:p.exercises.map(x=>({slotId:x.slotId,sets:x.sets.map(y=>({load:y.load??50,reps:y.reps,rir:2}))}))});
        assert.equal(r.status,'workout_recorded',JSON.stringify(r));assert.deepEqual(r.refused,[]);
        if(!gym)continue;
        // Its next visit is issued from what was done.
        let again=null;
        for(let i=0;i<4&&!again;i++){
            const q=(await ask('previewWorkout')).exercises;
            again=q.find(x=>x.slotId===first.slotId);
            if(!again)r=await ask('recordWorkout',{exercises:q.map(x=>({slotId:x.slotId,sets:x.sets.map(y=>({load:y.load??50,reps:y.reps,rir:2}))}))});
        }
        assert.ok(again&&again.sets.every(s=>s.load===50),JSON.stringify(again));
        console.log('SHARED_OWNED_FIRST_EXPOSURE',JSON.stringify({gym,method:to.id,next:again.sets.map(s=>s.load)}));
    }
});

test('a lift\'s progression changes on a three-block cycle',{timeout:900000},async()=>{
    const host=bareEngine();await host.open(null,'2026-12-14');
    const ask=async(m,arg)=>(await host.call(m,arg)).result;
    await ask('registerHostGym',HOME_GYM);
    assert.equal((await ask('createPlanFromChoices',{...CHOICES,minutes:75,phases:[{phase:'hypertrophy_accumulation',weeks:5},
        {phase:'strength_accumulation',weeks:4},{phase:'hypertrophy_accumulation',weeks:5}]})).status,'transaction_committed');
    let changed=null;
    for(const x of (await ask('previewWorkout')).exercises){
        const o=await ask('progressionOptions',{slotId:x.slotId}),to=o.methods.find(m=>m.editable&&!m.active);
        if(!to||o.needs)continue;
        const t=Date.now(),r=await ask('changeProgression',{slotId:x.slotId,method:to.id});
        assert.equal(r.status,'progression_changed',JSON.stringify(r));
        changed={slotId:x.slotId,method:to.id,span:r.span,ms:Date.now()-t};break;
    }
    assert.ok(changed,'one lift changed');
    assert.equal((await ask('progressionOptions',{slotId:changed.slotId})).methods.find(m=>m.active).id,changed.method);
    console.log('SHARED_THREE_BLOCK_PROGRESSION',JSON.stringify(changed));
});

test('the set card and consistency squares come from the shared models',{timeout:900000},async()=>{
    const host=bareEngine();await host.open(null,'2026-12-14');
    const ask=async(m,arg)=>(await host.call(m,arg)).result;
    assert.equal((await ask('consistency')).model.activeDays,0);
    await ask('registerHostGym',HOME_GYM);
    assert.equal((await ask('createPlanFromChoices',{...CHOICES,equipment:['barbell','bench','rack','dumbbell','pullup_bar']})).status,'transaction_committed');
    const q=(await ask('previewWorkout')).exercises;
    assert.equal((await ask('recordWorkout',{exercises:q.map(x=>({slotId:x.slotId,sets:x.sets.map(y=>({load:y.load??40,reps:y.reps,rir:2}))}))})).status,'workout_recorded');
    const c=(await ask('consistency')).model;
    assert.equal(c.activeDays,1);assert.match(c.sub,/^Last 10 weeks · 1 active day/);
    // The gym's own plates load the bar.
    const bench=await ask('setCard',{exerciseId:'barbell_bench',unit:'lb',weight:'185',reps:'5',goalRir:2,pickedRir:1});
    assert.equal(bench.barbell,true);assert.equal(bench.bar.preset,false);assert.equal(bench.bar.text,'45 · 25 / side');
    assert.deepEqual(bench.rir.map(x=>[x.goal,x.on]),[[false,false],[false,true],[true,false],[false,false],[false,false]]);
    assert.match(bench.e1rm.text,/^e1RM \d+ lb$/);
    // Not a barbell lift: no bar.
    const db=await ask('setCard',{exerciseId:'cable_curl',unit:'lb',weight:'30',reps:'10'});
    assert.equal(db.barbell,false);assert.equal(db.bar,null);
});

test('a preview of the builder\'s program, and records for a set being logged',{timeout:900000},async()=>{
    const host=bareEngine();await host.open(null,'2026-12-14');
    const ask=async(m,arg)=>{const r=await host.call(m,arg);assert.ok(!r.error,JSON.stringify(r).slice(0,300));return r.result;};
    await ask('registerHostGym',HOME_GYM);
    const q={...CHOICES,equipment:['barbell','bench','rack','dumbbell','pullup_bar'],operation:'create_program',phases:[{phase:'hypertrophy_accumulation',weeks:2}],split:'full_body',count:2};
    const p=await ask('previewPlanFromChoices',q);
    assert.equal(p.status,'plan_preview_ready',JSON.stringify(p).slice(0,300));assert.equal(p.weeks.length,2);
    assert.equal((await ask('planWeeks')).weeks.length,0,'a preview saves nothing');
    assert.notEqual((await ask('previewPlanFromChoices',{...q,minutes:1})).status,'plan_preview_ready');
    assert.equal((await ask('createPlanFromChoices',q)).status,'transaction_committed');
    const made=await ask('planWeeks'),days=x=>x.weeks.map(w=>w.days.map(d=>[d.title,d.sets,d.minutes,d.preview]));
    assert.deepEqual(days(p),days(made),'the program created is the one previewed');
    const first=(await ask('read')).view.nextSession.session.exercises;
    const exerciseId=(first.find(e=>/db_|dumbbell/.test(e.exerciseId))??first.find(e=>e.prescription.loadingMode!=='bodyweight')).exerciseId;
    assert.deepEqual((await ask('setRecords',{exerciseId,set:{load:50,reps:8}})).records,[],'nothing to beat yet');
    const train=async load=>{const x=(await ask('read')).view.nextSession.session.exercises;
        const r=await ask('recordWorkout',{exercises:x.map(e=>({slotId:e.slotId,sets:Array.from({length:e.sets},()=>({load:e.prescription.loadingMode==='bodyweight'?0:load,reps:e.prescription.loadingMode==='bodyweight'?e.prescription.reps[1]:8,rir:2}))}))});assert.equal(r.status,'workout_recorded',JSON.stringify(r));};
    await train(50);
    const live=(await ask('setRecords',{exerciseId,set:{load:55,reps:8}})).records;
    assert.deepEqual(live.map(r=>r.metric),['estimated1RM','heaviestLoad','highestSetVolume','loadAtReps'],JSON.stringify(live));
    assert.deepEqual((await ask('setRecords',{exerciseId,before:[{load:55,reps:8}],set:{load:55,reps:8}})).records,[]);
    await train(50);await train(55);
    const recap=(await ask('recap')).records.find(r=>r.exerciseId===exerciseId);
    assert.equal(recap.value,live[0].value,'the recap names the same record');assert.equal(recap.up,live[0].up);
    console.log('SHARED_SET_RECORDS',JSON.stringify({live,recap}).slice(0,700));
});

test('a builder draft builds the same program the web builder makes',{timeout:900000},async()=>{
    const {builderRequest:webRequest}=await import('../rewrite-engine/builder-request.mjs');
    const host=bareEngine();await host.open(null,'2026-12-14');
    // A strength cycle with hand-edited blocks (a deload after the first, the
    // strength block's own style), two muscles raised, bench twice as priority.
    const draft={state:{kind:1,goal:1,exp:1,split:'upper_lower',days:4,len:75,mus:{side_delts:1,calves:2}},
        adv:{equipment:'standard',strengthStyle:'top_backoff'},
        blocks:[{phase:'hypertrophy_accumulation',weeks:4,deload:true},{phase:'strength_accumulation',weeks:3,strengthStyle:'straight_curve',deload:false}],
        lifts:{bench:{on:true,imp:'priority',n:2,variant:1},squat:{on:true,imp:'normal',n:1,variant:0},deadlift:{on:true,imp:'normal',n:1,variant:0},ohp:{on:false,imp:'normal',n:1,variant:0}}};
    const asked=(await host.call('builderRequest',draft)).result;
    assert.equal(asked.status,'builder_request_ready',JSON.stringify(asked).slice(0,300));
    assert.deepEqual(asked.choices,webRequest(draft),'the host sends exactly the web builder\'s request');
    assert.deepEqual(asked.choices.phases,[{phase:'hypertrophy_accumulation',weeks:4},{phase:'recovery',weeks:1},{phase:'strength_accumulation',weeks:3,strengthStyle:'straight_curve'}]);
    // A priority bench brings chest into focus too (Haiden's SekuFit plan).
    assert.deepEqual(asked.choices.musclePriorities,{side_delts:'high',calves:'maintenance',chest:'high'});
    assert.deepEqual(asked.choices.anchors.filter(a=>/bench/.test(a.exerciseId)).map(a=>[a.exerciseId,a.sets]),[['barbell_bench',5],['inc-bb-bench',4]]);
    const made=(await host.call('createPlanFromDraft',draft)).result;
    assert.equal(made.status,'transaction_committed',JSON.stringify(made).slice(0,300));
    const plan=(await host.call('read')).result.view.plan;
    assert.deepEqual(plan.weeks.map(w=>w.phase).filter((p,i,a)=>p!==a[i-1]),['hypertrophy_accumulation','recovery','strength_accumulation']);
    const ids=new Set(plan.weeks[0].sessions.flatMap(s=>s.exercises.map(e=>e.exerciseId)));
    assert.ok(ids.has('barbell_bench')&&ids.has('inc-bb-bench')&&ids.has('back_squat')&&ids.has('conventional_deadlift'),[...ids].join());
    // A lift asked more often than the split has days for it is refused, with the web builder's words.
    const tooMany=(await host.call('createPlanFromDraft',{...draft,lifts:{...draft.lifts,squat:{on:true,imp:'normal',n:3,variant:0}}})).result;
    assert.equal(tooMany.status,'builder_request_refused');assert.equal(tooMany.reason,'MAIN_LIFT_UNPLACED');
    assert.equal(tooMany.message,'Squat has only 2 fitting days. Edit Main lifts or change the split.');
});

test('lifts done beyond today\'s plan are logged as extra work',{timeout:900000},async()=>{
    const host=bareEngine();await host.open(null,'2026-12-14');
    const ask=async(m,arg)=>(await host.call(m,arg)).result;
    await ask('registerHostGym',HOME_GYM);
    assert.equal((await ask('createPlanFromChoices',{...CHOICES,minutes:60})).status,'transaction_committed');
    const calf=await ask('createCustomLift',{name:'Step calf raise, paused',baseExerciseId:'db_calf_raise'});
    assert.equal(calf.status,'custom_lift_created',JSON.stringify(calf));
    const q=(await ask('previewWorkout')).exercises;
    // Most planned sets skipped; a full session's time; one set below the usual two.
    const planned=q.map((x,i)=>({slotId:x.slotId,sets:x.sets.map((y,j)=>i<2&&j===0?{load:y.load??50,reps:y.reps,rir:2}:{skipped:true})}));
    const r=await ask('recordWorkout',{exercises:[...planned,{added:calf.exerciseId,sets:[{load:25,reps:12,rir:2},{load:25,reps:12,rir:1}]},
        {added:'cable_curl',sets:[{load:40,reps:15,rir:0}]}]});
    assert.equal(r.status,'workout_recorded',JSON.stringify(r));assert.deepEqual(r.refused,[],JSON.stringify(r.refused));
    assert.equal(r.completed,2+2+1,'both added lifts are logged');
    assert.equal((await ask('liftInfo',{exerciseId:calf.exerciseId})).model.sessionCount,1);
});

test('a builder draft previews the program it creates',{timeout:900000},async()=>{
    const host=bareEngine();await host.open(null,'2026-12-14');
    const ask=async(m,arg)=>(await host.call(m,arg)).result;
    const draft={state:{kind:0,goal:0,exp:1,split:'full_body',days:3,len:60,mus:{}},adv:{equipment:'standard'}};
    const preview=await host.call('previewPlanFromDraft',draft);
    assert.equal(preview.result.status,'plan_preview_ready',JSON.stringify(preview.result).slice(0,300));
    assert.equal(preview.saved,undefined,'a preview saves nothing');
    assert.equal((await ask('createPlanFromDraft',draft)).status,'transaction_committed');
    const made=await ask('planWeeks');
    assert.deepEqual(made.weeks.map(w=>w.days.map(d=>d.sets)),preview.result.weeks.map(w=>w.days.map(d=>d.sets)));
    const refused=await ask('previewPlanFromDraft',{...draft,lifts:{squat:{on:true,imp:'normal',n:5,variant:0}}});
    assert.equal(refused.status,'builder_request_refused');assert.match(refused.message,/^Squat has/);
});

test('a program with a changed progression method refreshes, duplicates and restarts',{timeout:900000},async()=>{
    const host=bareEngine();await host.open(null,'2026-12-14');
    const ask=async(m,arg)=>(await host.call(m,arg)).result;
    assert.equal((await ask('createPlanFromChoices',{...CHOICES,phases:[{phase:'hypertrophy_accumulation',weeks:5}]})).status,'transaction_committed');
    const q=(await ask('previewWorkout')).exercises,slot=q[2].slotId;
    const to=(await ask('progressionOptions',{slotId:slot})).methods.find(m=>m.editable&&!m.active);
    assert.equal((await ask('changeProgression',{slotId:slot,method:to.id})).status,'progression_changed');
    const methods=()=>ask('read').then(s=>s.view.plan.weeks.map(w=>w.sessions.flatMap(d=>d.exercises).find(e=>e.slotId===slot)?.prescription.progressionMethod));
    const planId=(await ask('today')).program.planId;
    // Refresh rebuilds the same program with the edit: nothing to change.
    assert.equal((await ask('reconstructPlan',{planId,operation:'refresh'})).status,'plan_unchanged');
    for(const operation of ['duplicate','restart']){
        const r=await ask('reconstructPlan',{planId,operation});
        assert.equal(r.status,'plan_changed',operation+' '+JSON.stringify(r));
        assert.ok((await methods()).every(m=>m===to.id),operation+' keeps the changed method');
    }
});

test('the live logger: start, log, edit, undo, skip and finish with the engine\'s own targets',{timeout:900000},async()=>{
    const host=bareEngine();await host.open(null,'2026-12-14');
    const ask=async(m,arg)=>(await host.call(m,arg)).result;
    assert.equal((await ask('createPlanFromChoices',CHOICES)).status,'transaction_committed');
    assert.equal((await ask('workout')).status,'no_workout');
    let w=await ask('startWorkout',{});
    assert.equal(w.status,'workout_ready',JSON.stringify(w).slice(0,300));
    const first=w.exercises.find(e=>e.sets.some(x=>x.kind==='working')),sets=first.sets.filter(x=>x.kind==='working');
    assert.equal(sets[0].target.load,null,'a first exposure starts with no weight: the first set sets it');
    assert.equal((await ask('finishWorkout')).status,'nothing_logged');
    // Warm-ups before the first working set are skipped, as the lifter can.
    for(const x of first.sets.filter(x=>x.kind!=='working'))w=await ask('skipSet',{rowId:x.rowId});
    w=await ask('logSet',{rowId:sets[0].rowId,load:100,reps:8,rir:2});
    assert.equal(w.status,'workout_ready',JSON.stringify(w).slice(0,300));
    const after=w.exercises.find(e=>e.slotId===first.slotId).sets.filter(x=>x.kind==='working');
    assert.deepEqual(after[0].done,{load:100,unit:'lb',reps:8,rir:2});
    assert.equal(after[1].target.load,null);
    assert.deepEqual(after[1].start,{load:100,reps:after[1].target.reps,source:'today'},'the next set starts from the last weight logged, as on the web');
    assert.equal(w.logged,1);
    w=await ask('editSet',{rowId:sets[0].rowId,load:105,reps:8,rir:2});
    assert.equal(w.exercises.find(e=>e.slotId===first.slotId).sets.find(x=>x.rowId===sets[0].rowId).done.load,105);
    w=await ask('undoSet',{rowId:sets[0].rowId});
    assert.equal(w.logged,0);
    w=await ask('logSet',{rowId:sets[0].rowId,load:100,reps:8,rir:2});
    assert.equal((await ask('logSet',{rowId:sets[1].rowId,load:-1,reps:8})).reason,'INVALID_SET');
    const done=await ask('finishWorkout');
    assert.equal(done.status,'workout_finished',JSON.stringify(done));
    assert.equal((await ask('workout')).status,'no_workout');
    const hist=(await host.call('readHistory',{workspaceRevision:(await ask('read')).workspaceRevision,limit:5})).result;
    assert.equal(hist.workouts.length,1);
    // A new workout can be discarded without saving anything.
    assert.equal((await ask('startWorkout',{})).status,'workout_ready');
    assert.equal((await ask('discardWorkout')).status,'workout_discarded');
    assert.equal((await ask('workout')).status,'no_workout');
});

test('the live logger swaps a lift and adds one during the workout',{timeout:900000},async()=>{
    const host=bareEngine();await host.open(null,'2026-12-14');
    const ask=async(m,arg)=>(await host.call(m,arg)).result;
    await ask('registerHostGym',HOME_GYM);
    assert.equal((await ask('createPlanFromChoices',{...CHOICES,equipment:HOME_GYM.equipment})).status,'transaction_committed');
    let w=await ask('startWorkout',{});assert.equal(w.status,'workout_ready',JSON.stringify(w).slice(0,300));
    const pick=o=>o.anyWeight?40:o.loads[Math.floor(o.loads.length/3)];
    const adds=await ask('workoutAddOptions');
    assert.equal(adds.status,'add_options_ready',JSON.stringify(adds).slice(0,300));
    const add=adds.options.find(o=>!w.exercises.some(e=>e.exerciseId===o.exerciseId));
    w=await ask('addToWorkout',{exerciseId:add.exerciseId,load:pick(add),sets:2,reps:12,rir:2});
    assert.equal(w.status,'workout_ready',JSON.stringify(w).slice(0,300));
    const added=w.exercises.find(e=>e.exerciseId===add.exerciseId);
    assert.equal(added.sets.filter(x=>x.kind==='working').length,2);
    // A lift added closes no other lift's swap, and can be swapped itself.
    for(const e of [w.exercises[0],added])assert.equal((await ask('workoutSwapOptions',{slotId:e.slotId})).status,'swap_options_ready');
    assert.equal((await ask('discardWorkout')).status,'workout_discarded');
    w=await ask('startWorkout',{});
    let lift,to;
    for(const e of w.exercises){
        const swaps=await ask('workoutSwapOptions',{slotId:e.slotId});
        assert.equal(swaps.status,'swap_options_ready',JSON.stringify(swaps).slice(0,300));
        if(swaps.options.length){lift=e;to=swaps.options[0];break;}
    }
    assert.ok(to,'a lift with something to swap to');
    w=await ask('swapInWorkout',{slotId:lift.slotId,exerciseId:to.exerciseId,load:pick(to)});
    assert.equal(w.status,'workout_ready',JSON.stringify(w).slice(0,300));
    assert.ok(w.exercises.some(e=>e.exerciseId===to.exerciseId),'the swapped-in lift is in the workout');
    assert.equal((await ask('addToWorkout',{exerciseId:add.exerciseId,load:-5})).reason,'INVALID_ADDITION');
});

test('the live logger adds and removes sets and times rest as the web does',{timeout:900000},async()=>{
    const host=bareEngine();await host.open(null,'2026-12-14');
    const ask=async(m,arg)=>(await host.call(m,arg)).result;
    await ask('registerHostGym',HOME_GYM);
    assert.equal((await ask('createPlanFromChoices',{...CHOICES,minutes:90,equipment:HOME_GYM.equipment})).status,'transaction_committed');
    let w=await ask('startWorkout',{});
    assert.equal(w.clock.rest,null,'no rest before the first set');
    // A lift this gym has weights saved for: an added set is checked against them.
    const {EXERCISES}=await import('../modules/next-engine/exercise-db.js');
    const lift=w.exercises.find(e=>EXERCISES.find(x=>x.id===(e.exerciseId??e.slotId.split(':')[1]))?.equipment.some(k=>k==='dumbbell'||k==='cable')&&e.sets.some(x=>x.kind==='working'));
    const working=()=>w.exercises.find(e=>e.slotId===lift.slotId).sets.filter(x=>x.kind==='working');
    for(const x of lift.sets.filter(x=>x.kind!=='working'))w=await ask('skipSet',{rowId:x.rowId});
    w=await ask('logSet',{rowId:working()[0].rowId,load:50,reps:8,rir:2});
    assert.ok(w.clock?.rest&&w.clock.rest.leftSeconds>0,JSON.stringify(w).slice(0,300));
    const left=w.clock.rest.leftSeconds;
    w=await ask('adjustRest',{delta:-30});assert.equal(w.status,'workout_ready',JSON.stringify(w).slice(0,300));
    assert.ok(w.clock.rest.leftSeconds<=left-29,JSON.stringify(w.clock));
    w=await ask('adjustRest',{dismiss:true});assert.equal(w.status,'workout_ready',JSON.stringify(w).slice(0,300));
    assert.ok(w.clock.rest===null||w.clock.rest.leftSeconds===0,JSON.stringify(w.clock));
    // One more set once the lift's planned sets are done, as the web's Add set,
    // and taken out again while it is still to do.
    for(const x of working().filter(x=>x.status==='pending'))w=await ask('logSet',{rowId:x.rowId,load:50,reps:8,rir:2});
    const before=working().length;
    const other=w.exercises.find(e=>e.slotId!==lift.slotId);
    assert.equal((await ask('addSet',{slotId:other.slotId})).reason,'SUPPLEMENTAL_SET_REQUIRES_CLEAN_COMPLETED_ORDINARY_SLOT','only a finished lift takes one');
    w=await ask('addSet',{slotId:lift.slotId});assert.equal(w.status,'workout_ready',JSON.stringify(w).slice(0,300));
    assert.equal(working().length,before+1);
    assert.equal((await ask('removeSet',{rowId:working()[0].rowId})).reason,'ONLY_PENDING_SUPPLEMENTAL_SET_CAN_BE_REMOVED');
    w=await ask('removeSet',{rowId:working().at(-1).rowId});assert.equal(w.status,'workout_ready',JSON.stringify(w).slice(0,300));
    assert.equal(working().length,before);
});

test('the live logger offers next-set coaching and applies it for today',{timeout:1200000},async()=>{
    const host=bareEngine();await host.open(null,'2026-12-14');
    const ask=async(m,arg)=>(await host.call(m,arg)).result;
    await ask('registerHostGym',HOME_GYM);
    // No machines: this gym's machines have no weight stock, so their lifts start with no load, and coaching needs two loaded lifts.
    // (Chest-Supported Row is the machine row since Dec 27; it used to be the second loaded lift here.)
    assert.equal((await ask('createPlanFromChoices',{...CHOICES,split:'full_body',count:3,equipment:HOME_GYM.equipment.filter(k=>k!=='machine'),
        liveAdjustmentEnabled:true,adaptiveRestEnabled:true})).status,'transaction_committed');
    const logAll=async(w,reps,rir)=>{
        for(const e of w.exercises)for(const x of e.sets){
            if(x.kind!=='working'){w=await ask('skipSet',{rowId:x.rowId});continue;}
            const cur=w.exercises.find(q=>q.slotId===e.slotId).sets.find(q=>q.rowId===x.rowId);
            w=await ask('logSet',{rowId:x.rowId,load:cur.start?.load??cur.target.load??50,reps,rir});
        }
        return w;
    };
    // Three ordinary workouts give every lift a weight to work from.
    for(let n=0;n<3;n++){await logAll(await ask('startWorkout',{}),10,2);assert.equal((await ask('finishWorkout')).status,'workout_finished');}
    let w=await ask('startWorkout',{}),found=null;
    for(const e of w.exercises){
        for(const x of e.sets.filter(x=>x.kind!=='working'))w=await ask('skipSet',{rowId:x.rowId});
        const work=e.sets.filter(x=>x.kind==='working');if(work.length<3||work[0].target.load===null)continue;
        // Two sets well short of the rep range at the planned effort.
        for(const x of work.slice(0,2)){const cur=w.exercises.find(q=>q.slotId===e.slotId).sets.find(q=>q.rowId===x.rowId);
            w=await ask('logSet',{rowId:x.rowId,load:cur.target.load,reps:4,rir:cur.target.rir});}
        const a=await ask('workoutAdvice',{slotId:e.slotId});
        if(a.status==='advice_ready'&&a.live){found={e,a};break;}
    }
    assert.ok(found,'a lift gets next-set coaching');
    const {e,a}=found;
    assert.ok(a.live.to.load<a.live.from.load,JSON.stringify(a.live));
    assert.equal(a.live.why,'The last two matching sets missed the rep range at the planned effort.');
    w=await ask('useAdvice',{kind:'live',adviceId:a.live.id});
    assert.equal(w.status,'workout_ready',JSON.stringify(w).slice(0,300));
    assert.equal(w.exercises.find(q=>q.slotId===e.slotId).sets.find(x=>x.rowId===a.live.rowId).target.load,a.live.to.load);
    // A set that beats its reps with more in reserve than planned gets a heavier next set.
    const other=w.exercises.find(q=>q.slotId!==e.slotId&&q.sets.filter(x=>x.kind==='working').length>=2&&
        q.sets.every(x=>x.kind!=='working'||x.status==='pending')&&q.sets.find(x=>x.kind==='working').target.load>0);
    assert.ok(other,'another lift with a weight to work from');
    {
        for(const x of other.sets.filter(x=>x.kind!=='working'))w=await ask('skipSet',{rowId:x.rowId});
        const t=other.sets.find(x=>x.kind==='working');
        w=await ask('logSet',{rowId:t.rowId,load:t.target.load,reps:t.target.reps+2,rir:t.target.rir+3});
        const up=await ask('workoutAdvice',{slotId:other.slotId});
        assert.equal(up.status,'advice_ready',JSON.stringify(up));
        assert.ok(up.live.to.load>up.live.from.load||up.live.to.reps>up.live.from.reps,JSON.stringify(up.live));
        assert.match(up.live.why,/^Your last set beat its reps with more in reserve than planned/);
    }
});

test('the live logger keeps a lift\'s pinned note and the workout\'s note',{timeout:900000},async()=>{
    const host=bareEngine();await host.open(null,'2026-12-14');
    const ask=async(m,arg)=>(await host.call(m,arg)).result;
    assert.equal((await ask('createPlanFromChoices',CHOICES)).status,'transaction_committed');
    let w=await ask('startWorkout',{});
    const lift=w.exercises.find(e=>e.sets.some(x=>x.kind==='working'));
    assert.equal(lift.note,null);
    w=await ask('pinNote',{exerciseId:lift.exerciseId,text:'Seat on 4'});
    assert.equal(w.status,'workout_ready',JSON.stringify(w).slice(0,300));
    assert.equal(w.exercises.find(e=>e.slotId===lift.slotId).note,'Seat on 4');
    w=await ask('pinNote',{exerciseId:lift.exerciseId,text:'Seat on 5'});
    assert.equal(w.exercises.find(e=>e.slotId===lift.slotId).note,'Seat on 5');
    for(const x of lift.sets.filter(x=>x.kind!=='working'))w=await ask('skipSet',{rowId:x.rowId});
    w=await ask('logSet',{rowId:lift.sets.find(x=>x.kind==='working').rowId,load:100,reps:8,rir:2});
    const done=await ask('finishWorkout',{note:'Felt strong'});
    assert.equal(done.status,'workout_finished');
    const notes=(await host.call('readWorkoutNotes',{workspaceRevision:(await ask('read')).workspaceRevision,workoutId:done.workoutId})).result;
    assert.ok(JSON.stringify(notes).includes('Felt strong'),JSON.stringify(notes).slice(0,300));
    assert.equal((await ask('pinNote',{exerciseId:lift.exerciseId,text:''})).status,'note_saved','an empty note removes the pin');
});

test('a missed bodyweight set holds bodyweight, and the next workouts start',{timeout:1200000},async()=>{
    const host=bareEngine();await host.open(null,'2026-12-14');
    const ask=async(m,arg)=>(await host.call(m,arg)).result;
    // 75 minutes: since Chest-Supported Row became the machine row (Dec 27) this dumbbell gym's 60-minute days hold no plank.
    assert.equal((await ask('createPlanFromChoices',{...CHOICES,split:'full_body',count:2,minutes:75,
        equipment:['barbell','bench','rack','dumbbell','pullup_bar'],phases:[{phase:'hypertrophy_accumulation',weeks:3}]})).status,'transaction_committed');
    // A plank short of its reps at no reserve, once before the target's
    // effort changes (week 1) and once before it stays the same (week 2).
    const planks=[];
    for(let n=0;n<6;n++){
        let w=await ask('startWorkout',{});
        assert.equal(w.status,'workout_ready','workout '+(n+1)+' '+JSON.stringify(w).slice(0,300));
        for(const e of w.exercises)for(const x of e.sets){
            if(x.kind!=='working'){w=await ask('skipSet',{rowId:x.rowId});continue;}
            const cur=w.exercises.find(q=>q.slotId===e.slotId).sets.find(q=>q.rowId===x.rowId);
            const plank=e.exerciseId==='weighted-plank';
            if(plank)planks.push({workout:n+1,...cur.target});
            const miss=plank&&(n===0||n===2);
            w=await ask('logSet',{rowId:x.rowId,load:cur.start?.load??cur.target.load??50,
                reps:miss?cur.target.reps-3:cur.target.reps,rir:miss?0:cur.target.rir});
            assert.equal(w.status,'workout_ready',JSON.stringify(w).slice(0,300));
        }
        assert.equal((await ask('finishWorkout')).status,'workout_finished');
    }
    assert.ok(planks.length>=6,JSON.stringify(planks));
    // Still bodyweight, still the plan's reps: nothing lighter to move to.
    assert.ok(planks.every(p=>p.load===0&&p.reps===20),JSON.stringify(planks));
});

test('a weighted plank done with added weight still lets the next workouts start',{timeout:1200000},async()=>{
    // The UI developer's report: full body, 3 days, 60 minutes, 4 weeks, with
    // the planks at 10 lb and the planned reps at RIR 2. Week 2's first day
    // wouldn't open.
    const host=bareEngine();await host.open(null,'2026-12-14');
    const ask=async(m,arg)=>(await host.call(m,arg)).result;
    await ask('registerHostGym',HOME_GYM);
    // Exercise the weighted-plank load path even if another core lift ranks first.
    const coreAlternatives=(await ask('catalog')).filter(e=>['abs','obliques','serratus'].some(m=>e.muscles[m]?.credit===1)&&e.id!=='weighted-plank').map(e=>e.id);
    assert.ok(coreAlternatives.includes('bicycle'));
    assert.equal((await ask('createPlanFromChoices',{...CHOICES,excludedExerciseIds:coreAlternatives,split:'full_body',count:3,minutes:60,
        equipment:['barbell','rack','bench','dumbbell'],phases:[{phase:'hypertrophy_accumulation',weeks:4}]})).status,'transaction_committed');
    const planks=[];
    for(let n=0;n<7;n++){
        let w=await ask('startWorkout',{});
        assert.equal(w.status,'workout_ready','workout '+(n+1)+' '+JSON.stringify(w).slice(0,300));
        for(const e of w.exercises)for(const x of e.sets){
            if(x.kind!=='working'){w=await ask('skipSet',{rowId:x.rowId});continue;}
            const cur=w.exercises.find(q=>q.slotId===e.slotId).sets.find(q=>q.rowId===x.rowId);
            const plank=e.exerciseId==='weighted-plank';
            if(plank)planks.push({workout:n+1,...cur.target});
            // A lift with no weight yet takes the first one the gym makes.
            let r;
            for(const load of plank?[10,0]:[cur.start?.load??cur.target.load,50,45,40,35,30,25,20,15,10].filter(v=>v!=null)){
                r=await ask('logSet',{rowId:x.rowId,load,reps:cur.target.reps,rir:cur.target.rir});
                if(r.status==='workout_ready'){if(plank)planks.at(-1).logged=load;break;}
            }
            assert.equal(r.status,'workout_ready',e.exerciseId+" "+JSON.stringify(cur).slice(0,400)+JSON.stringify(r).slice(0,200));w=r;
        }
        assert.equal((await ask('finishWorkout')).status,'workout_finished');
    }
    assert.ok(planks.some(p=>p.logged===10),'some planks logged with 10 lb '+JSON.stringify(planks));
    // The program prescribes bodyweight; added weight is the lifter's own.
    assert.ok(planks.every(p=>p.load===0),JSON.stringify(planks));
});

test('an extra set on a full day is logged as extra work, and the program is unchanged',{timeout:900000},async()=>{
    const host=bareEngine();await host.open(null,'2026-12-14');
    const ask=async(m,arg)=>(await host.call(m,arg)).result;
    await ask('registerHostGym',HOME_GYM);
    assert.equal((await ask('createPlanFromChoices',{...CHOICES,minutes:45,equipment:HOME_GYM.equipment})).status,'transaction_committed');
    const planned=async()=>JSON.stringify((await ask('planWeeks')).weeks.map(x=>x.days.map(d=>d.sets)));
    const plan=await planned();
    let w=await ask('startWorkout',{});
    assert.equal(w.status,'workout_ready',JSON.stringify(w).slice(0,300));
    // A lift the gym makes 50 or 45 lb for (dumbbells, a stack or the bare bar).
    let lift=null,load=null;
    const working=()=>w.exercises.find(e=>e.slotId===lift.slotId).sets.filter(x=>x.kind==='working');
    // The home gym registers no machine station, so a machine lift's weight is
    // found in the workout and has no stock to repeat an extra set from.
    const {EXERCISES}=await import('../modules/next-engine/exercise-db.js');
    const machineOnly=e=>EXERCISES.find(x=>x.id===e.exerciseId)?.equipment.some(k=>k==='machine'||k.startsWith('machine'));
    for(const e of w.exercises.filter(e=>e.sets.some(x=>x.kind==='working')&&!machineOnly(e))){
        const first=e.sets.find(x=>x.kind==='working');
        for(const l of [50,45]){const r=await ask('logSet',{rowId:first.rowId,load:l,reps:8,rir:2});if(r.status==='workout_ready'){w=r;load=l;break;}}
        if(load!==null){lift=e;break;}
    }
    assert.ok(lift,'a lift with a 50 or 45 lb weight');
    for(const x of lift.sets.filter(x=>x.kind!=='working'))w=await ask('skipSet',{rowId:x.rowId});
    for(const x of working().filter(x=>x.status==='pending')){
        w=await ask('logSet',{rowId:x.rowId,load,reps:8,rir:2});assert.equal(w.status,'workout_ready',JSON.stringify(w).slice(0,300));
    }
    const before=working().length;
    w=await ask('addSet',{slotId:lift.slotId});
    assert.equal(w.status,'workout_ready',JSON.stringify(w).slice(0,300));
    assert.equal(working().length,before+1);
    w=await ask('logSet',{rowId:working().at(-1).rowId,load,reps:7,rir:1});
    assert.equal(w.status,'workout_ready',JSON.stringify(w).slice(0,300));
    assert.equal((await ask('finishWorkout')).status,'workout_finished');
    const hist=(await host.call('readHistory',{workspaceRevision:(await ask('read')).workspaceRevision,limit:5})).result;
    assert.equal(hist.workouts[0].rows.filter(r=>r.identity.slotId===lift.slotId&&r.kind==='working'&&r.status==='performed').length,before+1);
    assert.equal(await planned(),plan,'the program\'s sets are not changed');
});

test('program detail for a native host: the web Program detail screen\'s values',{timeout:900000},async()=>{
    const host=bareEngine();await host.open(null,'2026-12-14');
    const ask=async(m,arg)=>(await host.call(m,arg)).result;
    assert.equal((await ask('programDetail')).status,'no_program');
    assert.equal((await ask('createPlanFromChoices',{...CHOICES,strengthStyle:'top_backoff',anchors:[]})).status,'transaction_committed');
    let d=await ask('programDetail');
    assert.equal(d.status,'program_detail_ready',JSON.stringify(d).slice(0,300));
    assert.equal(d.subtitle,'Block 1 of 1 · week 1 of 4 · Hypertrophy');
    assert.deepEqual(d.tabs,['Overview','Lifts','Muscles']);
    const weeks=(await ask('planWeeks')).weeks;
    assert.deepEqual(d.overview.wave.map(b=>b.value),weeks.map(w=>w.days.reduce((n,x)=>n+x.sets,0)),'the wave is the planned sets per week');
    assert.ok(d.overview.wave[0].current&&d.overview.weeks[0].current);
    assert.ok(d.lifts.options.length>0&&d.muscles.rows.length>0);
    assert.ok(d.muscles.rows.every(r=>r.directShare+r.creditedShare<1));
    // One workout: week 1 shows sets done.
    let w=await ask('startWorkout',{});
    const e=w.exercises.find(x=>x.sets.some(y=>y.kind==='working')),first=e.sets.find(y=>y.kind==='working');
    for(const x of e.sets.filter(y=>y.kind!=='working'))w=await ask('skipSet',{rowId:x.rowId});
    w=await ask('logSet',{rowId:first.rowId,load:45,reps:first.target.reps,rir:2});
    if(w.status!=='workout_ready')w=await ask('logSet',{rowId:first.rowId,load:50,reps:first.target.reps,rir:2});
    assert.equal(w.status,'workout_ready',JSON.stringify(w).slice(0,300));
    assert.equal((await ask('finishWorkout')).status,'workout_finished');
    d=await ask('programDetail',{lift:1});
    assert.equal(d.overview.weeks[0].done,1,JSON.stringify(d.overview.weeks));
    assert.equal(d.lifts.selected,Math.min(1,d.lifts.options.length-1));
});

test('your stats for a native host: the web You screen\'s numbers',{timeout:900000},async()=>{
    const host=bareEngine();await host.open(null,'2026-12-14');
    const ask=async(m,arg)=>(await host.call(m,arg)).result;
    let y=await ask('youStats');
    assert.equal(y.status,'you_stats_ready',JSON.stringify(y));
    assert.equal(y.workouts,0);assert.equal(y.lastWorkoutAt,null);assert.deepEqual(y.milestone,{target:1,progress:0});
    assert.equal((await ask('createPlanFromChoices',CHOICES)).status,'transaction_committed');
    let w=await ask('startWorkout',{});
    const e=w.exercises.find(x=>x.sets.some(s=>s.kind==='working'));
    for(const x of e.sets){
        if(x.kind!=='working'){w=await ask('skipSet',{rowId:x.rowId});continue;}
        w=await ask('logSet',{rowId:x.rowId,load:100,reps:8,rir:2});assert.equal(w.status,'workout_ready',JSON.stringify(w).slice(0,300));
    }
    assert.equal((await ask('finishWorkout')).status,'workout_finished');
    y=await ask('youStats');
    assert.equal(y.workouts,1);
    assert.equal(y.workingSets,e.sets.filter(x=>x.kind==='working').length,JSON.stringify(y));
    assert.equal(y.currentStreakWeeks,1);
    assert.ok(Number.isFinite(y.lastWorkoutAt));
    assert.deepEqual(y.milestone,{target:10,progress:0.1});
});

test('next-set coaching and adaptive rest turn on for the program a lifter already has',{timeout:900000},async()=>{
    const host=bareEngine();await host.open(null,'2026-12-14');
    const ask=async(m,arg)=>{const r=await host.call(m,arg);assert.ok(!r.error,JSON.stringify(r).slice(0,300));return r.result;};
    assert.equal(await ask('workoutReviews'),null,'no program, nothing to switch');
    assert.equal((await ask('setWorkoutReviews',{rest:true})).reason,'NO_PROGRAM');
    assert.equal((await ask('createPlanFromChoices',CHOICES)).status,'transaction_committed');
    // Next-set coaching starts on; lighter weights under double progression start off.
    assert.deepEqual(await ask('workoutReviews'),{nextSet:true,lighter:false,rest:false});
    const days=async()=>(await ask('planWeeks')).weeks.map(w=>w.days.map(d=>d.preview)),before=await days();
    assert.deepEqual(await ask('setWorkoutReviews',{rest:true}),{status:'workout_reviews_changed',nextSet:true,lighter:false,rest:true});
    assert.equal((await ask('setWorkoutReviews',{lighter:true})).status,'workout_reviews_changed');
    assert.deepEqual(await ask('workoutReviews'),{nextSet:true,lighter:true,rest:true},'each switch leaves the others alone');
    assert.equal((await ask('setWorkoutReviews',{nextSet:false,lighter:false})).status,'workout_reviews_changed');
    assert.deepEqual(await ask('workoutReviews'),{nextSet:false,lighter:false,rest:true});
    assert.deepEqual(await days(),before,'the program itself stays the same');
    assert.equal((await ask('setWorkoutReviews',{nextSet:'yes'})).reason,'EXPLICIT_ANSWER_REQUIRED');
    assert.equal((await ask('startWorkout',{})).status,'workout_ready');
    const locked=await ask('setWorkoutReviews',{rest:false});
    assert.equal(locked.status,'workout_reviews_not_changed');assert.equal(locked.reason,'ACTIVE_WORKOUT_LOCK');
    // Mid-week, with no workout running, the switch still works.
    let w=await ask('workout');
    for(const e of w.exercises)for(const x of e.sets){
        const cur=(w.exercises.find(q=>q.slotId===e.slotId)?.sets??[]).find(q=>q.rowId===x.rowId);
        if(!cur||cur.status!=='pending')continue;
        let r;for(const load of [cur.start?.load??cur.target.load,50,45,40,35,30,25,20,15,10,0].filter(v=>v!=null)){
            r=await ask('logSet',{rowId:x.rowId,load,reps:cur.target.reps,rir:cur.target.rir});if(r.status==='workout_ready')break;}
        if(r.status==='workout_ready')w=r;else w=await ask('skipSet',{rowId:x.rowId});
    }
    assert.equal((await ask('finishWorkout')).status,'workout_finished');
    const mid=await ask('setWorkoutReviews',{nextSet:true,rest:false});
    assert.equal(mid.status,'workout_reviews_changed',JSON.stringify(mid));
    assert.deepEqual(await ask('workoutReviews'),{nextSet:true,lighter:false,rest:false});
});

test('a program written by hand is saved as written, trained through its deload, and edited as a new version',{timeout:600000},async()=>{
    const host=bareEngine();await host.open(null,'2026-12-14');
    const ask=async(m,a={})=>{const r=await host.call(m,a);assert.equal(r.error,undefined,m+' '+JSON.stringify(r).slice(0,200));return r.result;};
    const lift=(exerciseId,sets,reps,o={})=>({exerciseId,sets,reps,rir:2,rest:120,method:'double',withNext:false,...o});
    const draft={name:'By hand',goal:'both',weeks:2,deload:true,days:[
        {label:'Push',lifts:[lift('barbell_bench',4,[3,5],{rest:180}),lift('pec-deck',3,[10,15])]},
        {label:'Pull',lifts:[lift('lat-pulldown',3,[8,12]),lift('leg_extension',2,[10,15])]}]};
    assert.equal((await ask('handProgramReview',{...draft,days:[]})).ready,false);
    const saved=await ask('saveHandProgram',draft);assert.equal(saved.status,'hand_program_saved',JSON.stringify(saved));
    const back=(await ask('handProgramDraft')).draft;
    assert.deepEqual(back.days.map(d=>[d.label,d.lifts.map(l=>[l.exerciseId,l.sets,l.reps,l.rir,l.rest])]),
        draft.days.map(d=>[d.label,d.lifts.map(l=>[l.exerciseId,l.sets,l.reps,l.rir,l.rest])]));
    // Two weeks and the deload, with no weights saved in the gym.
    for(let i=0;i<6;i++){
        let w=await ask('startWorkout',{});assert.equal(w.status,'workout_ready','workout '+(i+1)+' '+JSON.stringify(w).slice(0,300));
        for(let g=0;g<30;g++){const x=w.exercises.flatMap(e=>e.sets).find(x=>x.status==='pending'&&!x.done);if(!x)break;
            w=x.kind==='working'?await ask('logSet',{rowId:x.rowId,load:x.target.load??x.start?.load??100,reps:5,rir:3}):await ask('skipSet',{rowId:x.rowId});
            assert.equal(w.status,'workout_ready',JSON.stringify(w).slice(0,300));}
        await ask('finishWorkout');
    }
    // The six finished sessions changed the source. Never overwrite them with a stale draft.
    const before=host.saved();
    const stale=await ask('saveHandProgram',back);
    assert.equal(stale.reason,'HAND_SOURCE_CHANGED');
    assert.equal(host.saved(),before);
    const fresh=(await ask('handProgramDraft')).draft;
    assert.notEqual(fresh.sourceRevision,back.sourceRevision);
    fresh.days[1].lifts[0].sets=5;fresh.days[0].lifts.pop();fresh.name='By hand 2';
    // Two single-joint machine lifts can alternate; a barbell bench can't.
    assert.deepEqual((await ask('handProgramReview',{...draft,days:[{label:'A',lifts:[lift('barbell_bench',3,[5,8]),lift('pec-deck',3,[10,15]),lift('leg_extension',3,[10,15])]}]})).supersets,[[false,true,false]]);
    const next=await ask('saveHandProgram',fresh);assert.equal(next.status,'hand_program_saved',JSON.stringify(next));assert.notEqual(next.planId,saved.planId);
    const now=(await ask('handProgramDraft')).draft;
    assert.deepEqual([now.name,now.days[0].lifts.length,now.days[1].lifts[0].sets],['By hand 2',1,5]);
});

test('a saved program is archived or deleted, undone, and the only one stays',{timeout:300000},async()=>{
    const host=bareEngine();await host.open(null,'2026-12-14');
    const ask=async(m,a={})=>{const r=await host.call(m,a);assert.equal(r.error,undefined,m+' '+JSON.stringify(r).slice(0,200));return r.result;};
    const make=async name=>(await ask('saveHandProgram',{name,goal:'size',weeks:2,deload:false,days:[{label:'A',lifts:[{exerciseId:'pec-deck',sets:3,reps:[10,15],rir:2,rest:90,method:'double',withNext:false}]}]})).planId;
    const one=await make('One');
    assert.match((await ask('removePlan',{planId:one})).message,/only program/);
    const two=await make('Two');
    // The current one gives way to the other.
    assert.deepEqual(await ask('removePlan',{planId:two,action:'delete'}),{status:'plan_removed',action:'delete',planId:one});
    assert.equal((await ask('selectPlan',{planId:two})).status,'plan_not_selected');
    assert.equal((await ask('undoRemovePlan',{planId:two})).status,'plan_restored');
    assert.equal((await ask('selectPlan',{planId:two})).status,'plan_selected');
    assert.equal((await ask('removePlan',{planId:one,action:'archive'})).planId,two);
    assert.equal((await ask('removePlan',{planId:two,action:'erase'})).reason,'INVALID_REMOVAL');
});

test('the split and Main lifts steps explain the draft they build',{timeout:900000},async()=>{
    const host=bareEngine();await host.open(null,'2026-12-14');
    const ask=async(m,arg)=>(await host.call(m,arg)).result;
    const state={kind:1,goal:2,exp:1,split:'ulppl',days:5,len:60,mus:{}},adv={equipment:'full'};
    const {splits}=await ask('builderSplitChoices',{state,adv});
    const options=(await ask('builderOptions')).splits.filter(x=>x.id!=='custom'&&x.counts.includes(5)).map(x=>x.id).sort();
    assert.deepEqual(splits.map(x=>x.id).sort(),options,'every split for five days');
    assert.deepEqual([splits[0].id,splits[0].recommended,splits.filter(x=>x.recommended).length],['ulppl',true,1]);
    assert.deepEqual(splits[0].days,['Upper','Lower','Push','Pull','Legs']);
    // The days it shows are the days the program gets.
    const draft={state,adv},{model}=await ask('builderLiftChoices',draft),{choices}=await ask('builderRequest',draft);
    assert.deepEqual(model.days.map(d=>d.lifts!=='Accessory work only'),['d1','d2','d3','d4','d5'].map(id=>choices.anchors.some(a=>a.dayId===id)));
    assert.equal(model.summary,'Bench press 2× · Squat 1× · Deadlift 1×');
    // The default lifts bend to a gym with no barbell; that is no problem to report.
    const bare={state,adv:{equipment:'dumbbell'}},none=(await ask('builderLiftChoices',bare)).model;
    assert.deepEqual([none.warnings,none.days.every(d=>d.lifts==='Accessory work only')],[[],true]);
    assert.equal((await ask('builderSplitChoices',bare)).splits[0].issue,'');
    // The athlete's own lifts don't bend: both steps say so before the engine refuses.
    const own={...bare,lifts:{...none.chosen,squat:{on:true,imp:'priority',n:1,variant:0}}};
    assert.match((await ask('builderLiftChoices',own)).model.warnings.join(),/unavailable on day/);
    const far={state,adv,lifts:{...model.chosen,squat:{on:true,imp:'normal',n:3,variant:0}}};
    assert.match((await ask('builderLiftChoices',far)).model.refused.text,/Squat: only 2 fitting days/);
    assert.equal((await ask('builderRequest',far)).reason,'MAIN_LIFT_UNPLACED');
});

test('the cycle review for a builder draft is the web builder\'s review of the same request',{timeout:900000},async()=>{
    const host=bareEngine();await host.open(null,'2026-12-14');
    const ask=async(m,a)=>{const r=await host.call(m,a);assert.equal(r.error,undefined,m+' '+JSON.stringify(r).slice(0,200));return r.result;};
    const draft={state:{kind:0,goal:0,exp:1,split:'upper_lower',days:4,len:75,mus:{biceps:1}},adv:{equipment:'standard'}};
    const choices=(await ask('builderRequest',draft)).choices;
    for(const week of [0,2]){
        const a=await ask('cycleReviewFromDraft',{draft,week}),b=await ask('cycleReviewFromChoices',{choices,week});
        assert.equal(a.status,'cycle_review_ready',JSON.stringify(a).slice(0,300));
        assert.deepEqual(a,b,'the same review on both apps');
        assert.equal(a.selected,week);
        assert.ok(a.weeks.length>1&&a.muscles.length>8&&a.muscles.every(m=>Array.isArray(m.lifts)));
        assert.ok(a.muscles.some(m=>m.key==='lats')&&!a.muscles.some(m=>m.key==='back'));
    }
    const refused=await ask('cycleReviewFromDraft',{draft:{state:{}}});
    assert.notEqual(refused.status,'cycle_review_ready');
});
test('a quick workout runs in the engine like the web\'s: outside the program, logged, refused when the gym can\'t load it, finished into history',{timeout:900000},async()=>{
    const host=bareEngine();await host.open(null,'2026-12-14');
    const ask=async(m,arg)=>(await host.call(m,arg)).result;
    assert.equal((await ask('startQuickWorkout',{lifts:[{exerciseId:'barbell_bench'}]})).status,'workout_not_started','no gym yet: nothing to load');
    await ask('registerHostGym',HOME_GYM);
    const q=await ask('quickOptions');
    assert.equal(q.status,'quick_options_ready');assert.equal(q.active,false);
    assert.ok(q.lifts.some(l=>l.exerciseId==='barbell_bench'&&l.name==='Barbell Bench Press'));
    assert.equal(new Set(q.lifts.map(l=>l.exerciseId)).size,q.lifts.length,'each lift once');
    assert.equal((await ask('startQuickWorkout',{lifts:[]})).reason,'NO_LIFTS');
    assert.equal((await ask('startQuickWorkout',{lifts:[{exerciseId:'no_such_lift'}]})).reason,'LIFT_NOT_OFFERED');
    // With a program: the quick workout leaves its next session where it was.
    assert.equal((await ask('createPlanFromChoices',{...CHOICES,operation:'create_program'})).status,'transaction_committed');
    const before=(await ask('previewWorkout')).exercises.map(x=>x.slotId);
    let w=await ask('startQuickWorkout',{lifts:[{exerciseId:'barbell_bench',sets:2,reps:8},{exerciseId:'db_curl',sets:1,reps:12,rir:1}]});
    assert.equal(w.status,'workout_ready',JSON.stringify(w).slice(0,300));
    assert.deepEqual(w.exercises.map(e=>[e.name,e.sets.length]),[['Barbell Bench Press',2],['Dumbbell Curl',1]]);
    assert.deepEqual(w.exercises[1].sets[0].target,{load:null,unit:'lb',reps:12,rir:1,restSeconds:90},'the weight is left to the set logged');
    assert.equal((await ask('startWorkout')).workoutId,w.workoutId,'one workout at a time: the quick one reopens');
    assert.equal((await ask('workout')).workoutId,w.workoutId);
    w=await ask('logSet',{rowId:w.next.rowId,load:135,reps:8,rir:2});
    assert.deepEqual([w.status,w.logged,w.total],['workout_ready',1,3]);
    const curl=w.exercises[1].sets[0].rowId;
    assert.equal((await ask('logSet',{rowId:curl,load:135,reps:12})).status,'workout_not_changed','dumbbells stop at 75');
    w=await ask('logSet',{rowId:curl,load:30,reps:12,rir:1});
    w=await ask('editSet',{rowId:curl,load:30,reps:11,rir:1});
    assert.deepEqual(w.exercises[1].sets[0].done,{load:30,unit:'lb',reps:11,rir:1});
    assert.equal((await ask('finishWorkout',{})).status,'workout_finished');
    assert.equal((await ask('workout')).status,'no_workout');
    assert.deepEqual((await ask('previewWorkout')).exercises.map(x=>x.slotId),before,'the program is untouched');
    const s=(await host.call('read')).result,h=(await host.call('readHistory',{workspaceRevision:s.workspaceRevision})).result;
    assert.equal(h.workouts.length,1);
    const info=await ask('liftInfo',{exerciseId:'barbell_bench'});
    assert.ok(JSON.stringify(info).includes('135'),'the bench set counts toward its records: '+JSON.stringify(info).slice(0,300));
});
test('the injury journal and today\'s injury changes work as on the web: report, cut sets or lighten a lift, undo, resolve',{timeout:900000},async()=>{
    const host=bareEngine();await host.open(null,'2026-12-14');
    const ask=async(m,arg)=>(await host.call(m,arg)).result;
    let j=await ask('injuries');
    assert.deepEqual([j.status,j.active,j.resolved,j.lifts,j.undo],['injuries_ready',[],[],[],null]);
    assert.ok(j.regions.includes('shoulder')&&j.regions.includes('lower_back'));
    assert.equal((await ask('resolveInjury',{injuryId:'nope'})).reason,'INJURY_NOT_FOUND');
    await ask('registerHostGym',HOME_GYM);
    assert.equal((await ask('createPlanFromChoices',{...CHOICES,operation:'create_program'})).status,'transaction_committed');
    let w=await ask('startWorkout',{loads:Object.fromEntries((await ask('previewWorkout')).exercises.map(x=>[x.slotId,45]))});
    assert.equal(w.status,'workout_ready',JSON.stringify(w).slice(0,300));
    assert.equal((await ask('undoInjuryChange')).reason,'NOTHING_TO_UNDO');
    for(const region of ['shoulder','chest','knee','lower_back','elbow']){
        const r=await ask('reportInjury',{region,level:'sore',note:'During the workout'});
        assert.equal(r.status,'injury_saved',JSON.stringify(r));assert.ok(r.injuryId);
    }
    j=await ask('injuries');
    assert.equal(j.active.length,5);
    assert.deepEqual(Object.keys(j.active[0]).sort(),['eventId','impact','injuryId','level','note','region','reportedAt','resolvedAt','side']);
    assert.ok(j.lifts.length>0,'some lift today is touched');
    const again=await ask('reportInjury',{region:'knee',level:'sharp'});
    assert.equal(again.injuryId,j.active.find(x=>x.region==='knee').injuryId,'a second report on the same region updates that injury');
    assert.equal((await ask('injuries')).active.find(x=>x.region==='knee').impact,'skip','sharp stops the lift');
    const lift=j.lifts.find(x=>x.setsToSkip>0&&x.trimmable)??j.lifts[0];
    const sets=()=>w.exercises.find(e=>e.slotId===lift.slotId).sets;
    w=await ask('logSet',{rowId:sets()[0].rowId,load:100,reps:8,rir:2});
    assert.equal(w.status,'workout_ready');
    const pending=sets().filter(x=>x.status==='pending').length;
    w=await ask('protectLift',{slotId:lift.slotId});
    assert.equal(w.status,'workout_ready',JSON.stringify(w).slice(0,300));
    assert.ok(sets().filter(x=>x.status==='pending').length<pending,'fewer sets left');
    assert.equal((await ask('injuries')).undo,'sets');
    w=await ask('undoInjuryChange');
    assert.equal(sets().filter(x=>x.status==='pending').length,pending,'undo puts them back');
    const lighter=await ask('protectLift',{slotId:lift.slotId,load:80});
    if(lighter.status==='workout_ready'){
        w=lighter;assert.ok(sets().filter(x=>x.status==='pending').every(x=>x.target.load===80));
        assert.equal((await ask('injuries')).undo,'load');
        w=await ask('undoInjuryChange');assert.equal(w.status,'workout_ready');
    }else assert.match(lighter.reason,/^INJURY_LOAD_/,'only the engine\'s own reasons refuse a lighter weight');
    for(const x of (await ask('injuries')).active)assert.equal((await ask('resolveInjury',{injuryId:x.injuryId})).status,'injury_saved');
    j=await ask('injuries');
    assert.deepEqual([j.active.length,j.resolved.length],[0,5]);assert.ok(j.resolved.every(x=>x.resolvedAt>=x.reportedAt));
    assert.equal((await ask('reportInjury',{injuryId:j.resolved[0].injuryId,region:j.resolved[0].region,level:'twinge'})).status,'injury_saved','a resolved injury reopens with a new report');
    assert.equal((await ask('injuries')).active.length,1);
});
test('every lift\'s records from saved workouts, quick ones included, as the web reads them',{timeout:900000},async()=>{
    const host=bareEngine();await host.open(null,'2026-12-14');
    const ask=async(m,arg)=>(await host.call(m,arg)).result;
    assert.deepEqual(await ask('liftRecords'),{status:'lift_records_ready',lifts:[]});
    await ask('registerHostGym',HOME_GYM);
    let w=await ask('startQuickWorkout',{lifts:[{exerciseId:'barbell_bench',sets:3,reps:8},{exerciseId:'db_curl',sets:1,reps:10}]});
    for(const [load,reps] of [[135,8],[145,6],[155,3]])w=await ask('logSet',{rowId:w.next.rowId,load,reps,rir:1});
    w=await ask('logSet',{rowId:w.next.rowId,load:30,reps:10,rir:2});
    assert.equal((await ask('finishWorkout',{})).status,'workout_finished');
    const r=await ask('liftRecords');
    assert.equal(r.status,'lift_records_ready');
    const bench=r.lifts.find(l=>l.exerciseId==='barbell_bench');
    assert.deepEqual([bench.name,bench.unit,bench.heaviest.value,bench.bestSet.value,bench.bestSession.value],['Barbell Bench Press','lb',155,1080,2415]);
    assert.ok(bench.bestE1rm.value>155&&bench.heaviest.at>0);
    assert.deepEqual(bench.repMaxes.map(x=>[x.reps,x.load]),[[3,155],[6,145],[8,135]]);
    assert.equal(r.lifts.find(l=>l.exerciseId==='db_curl').heaviest.value,30);
});
