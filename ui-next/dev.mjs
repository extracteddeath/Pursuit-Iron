// Local development harness for ui-next. Seeds a fresh workspace in this
// browser origin through the real store, controller and screen session (the
// same protocol the app uses), then mounts the ui-next shell. Development
// only: never imported by the app, never touches the original app's storage.
import {createElement} from 'react';
import {createRoot} from 'react-dom/client';
import {openBrowserWorkspaceStore} from '../rewrite-engine/browser-workspace-store.mjs';
import {createBrowserTrainingController} from '../rewrite-engine/browser-training-controller.mjs';
import {createTrainingScreenSession} from '../rewrite-engine/browser-training-screen.mjs';
import {createAppStorageOwnership} from '../modules/app-storage-ownership.js';
import {normalizeBuilderChoices} from '../rewrite-engine/browser-builder-choices.mjs';
import {readPresentationTheme,applyPresentationTheme} from '../modules/presentation-theme.js';
import {EXERCISES} from '../modules/next-engine/exercise-db.js';
import {fingerprint} from '../rewrite-engine/plan-operations.mjs';

const params=new URLSearchParams(location.search);
const platform=(()=>{
    const timebaseId=crypto.randomUUID();
    // dev.setToday() moves the calendar so simulated history spans days.
    globalThis.__devToday=params.get('today');
    const today=()=>globalThis.__devToday||new Date().toISOString().slice(0,10);
    return {newId:()=>crypto.randomUUID(),today,clock:()=>({timebaseId,wallMs:Date.now(),elapsedMs:Math.floor(performance.now())})};
})();

// A realistic default: the acceptance journey from the revision brief.
export const SAMPLE_CHOICES={name:'SekuFit Cycle',operation:'create_cycle',experience:'advanced',volumeApproach:'high_volume',
    minutes:75,barbellCap:2,equipment:['barbell','bench','rack','dumbbell','machine','cable','inclinebench','leg_press','pullup_bar'],
    musclePriorities:{chest:'high',biceps:'high',triceps:'high',traps:'high',forearms:'high'},
    allowBodyweight:true,allowTricepsOnLower:true,allowSupersets:true,includeWarmups:true,automaticPairing:'none',
    strengthStyle:'top_backoff',split:'ulppl',count:5,
    phases:[{phase:'hypertrophy_accumulation',weeks:5},{phase:'strength_accumulation',weeks:4}],
    anchors:[{dayId:'d1',exerciseId:'barbell_bench',sets:4,role:'primary_strength'},{dayId:'d2',exerciseId:'back_squat',sets:4,role:'primary_strength'},
        {dayId:'d3',exerciseId:'incline_db_press',sets:3,role:'secondary_strength'}],
    excludedExerciseIds:[]};

async function seed(session){
    let s=await session.read();
    if(s.status==='training_screen_ready')return s;
    const normal=normalizeBuilderChoices(SAMPLE_CHOICES);
    if(normal.status!=='builder_ready')throw Error('seed choices: '+JSON.stringify(normal));
    const review=await session.reviewCreatePlan({workspaceRevision:s.workspaceRevision,operation:SAMPLE_CHOICES.operation,
        preferences:normal.preferences,kind:normal.kind,input:normal.input,configuration:normal.configuration,calendar:normal.calendar});
    if(review.status!=='operation_review')throw Error('seed review: '+JSON.stringify(review).slice(0,400));
    const done=await session.acceptPlanSettings({accepted:true,fingerprint:review.approvalFingerprint});
    if(done.status!=='transaction_committed'&&done.status!=='training_screen_ready')console.warn('seed accept',done);
    s=await session.read();
    if(!new URLSearchParams(location.search).has('nogym'))await seedGym(session,s);
    return session.read();
}

export const stockOf=id=>{const eq=EXERCISES.find(e=>e.id===id)?.equipment??[];
    return eq.includes('barbell')?'barbell':eq.includes('dumbbell')?'rack:dumbbell':eq.includes('cable')?'cable':
        eq.some(x=>['machine','leg_press','smith'].includes(x))?'machine':eq.length===0||eq.every(x=>['pullup_bar','bench','bands'].includes(x))?'bodyweight':'machine';};
// A complete home gym covering every exercise in the seeded plan.
export async function seedGym(session,s){
    // ?fullgym registers every catalog movement (alternatives for live swaps);
    // otherwise only the plan's movements.
    const ids=new URLSearchParams(location.search).has('fullgym')?EXERCISES.filter(e=>!String(e.id).startsWith('custom:')).map(e=>e.id):
        [...new Set(s.view.plan.weeks.flatMap(w=>w.sessions.flatMap(x=>x.exercises.map(e=>e.exerciseId))))];
    const stocks=[
        {id:'barbell',label:'Olympic barbell',inventory:{kind:'barbell',unit:'lb',barWeight:45,platePairs:[{weight:45,pairs:4},{weight:35,pairs:1},{weight:25,pairs:2},{weight:10,pairs:2},{weight:5,pairs:2},{weight:2.5,pairs:2}]}},
        {id:'rack:dumbbell',label:'Dumbbells',inventory:{kind:'grid',unit:'lb',minimum:5,maximum:120,increment:5}},
        {id:'machine',label:'Machines',inventory:{kind:'grid',unit:'lb',minimum:10,maximum:300,increment:10}},
        {id:'cable',label:'Cable stack',inventory:{kind:'grid',unit:'lb',minimum:5,maximum:200,increment:5}},
        {id:'bodyweight',label:'Bodyweight',inventory:{kind:'exact',unit:'lb',loads:[0]}}];
    const stockFor=stockOf;
    const _unused=id=>{const eq=EXERCISES.find(e=>e.id===id)?.equipment??[];
        return eq.includes('barbell')?'barbell':eq.includes('dumbbell')?'rack:dumbbell':eq.includes('cable')?'cable':
            eq.some(x=>['machine','leg_press','smith'].includes(x))?'machine':eq.length===0||eq.every(x=>['pullup_bar','bench','bands'].includes(x))?'bodyweight':'machine';};
    const gym={id:'home',label:'Home gym',active:true,equipment:[...new Set(EXERCISES.filter(e=>ids.includes(e.id)).flatMap(e=>e.equipment))],
        stocks,movements:ids.map(id=>({exerciseId:id,defaultId:'A',variants:[{id:'A',label:'Standard',stockId:stockFor(id),active:true,attachments:['none'],defaultAttachmentId:'none'}]}))};
    const r=await session.reviewGymChange({workspaceRevision:s.workspaceRevision,registryRevision:0,gyms:[gym],defaultGymId:'home'});
    if(r.status!=='gym_registry_review')throw Error('seed gym review: '+JSON.stringify(r).slice(0,500));
    const a=await session.acceptGymChange({fingerprint:r.approvalFingerprint,accepted:true});
    if(!['gym_registry_update_ready','gym_registry_already_applied'].includes(a.status))throw Error('seed gym accept: '+JSON.stringify(a).slice(0,500));
}

// ?fixture=NAME mounts an engine-exported synthetic acceptance fixture
// (rewrite-engine/test-fixtures/export-fixture.mjs, saved to ui-next/.dev-fixtures/NAME.json)
// in a fresh in-memory store with the fixture's own clock, today and id prefix.
// Nothing is persisted; reload restarts from the fixture.
async function openFixtureSession(name){
    if(!/^[a-z0-9_-]+$/.test(name))throw Error('fixture name');
    const fx=await (await fetch('./.dev-fixtures/'+name+'.json')).json();
    if(fx.synthetic!==true||!fx.workspace)throw Error('not a synthetic fixture');
    let w=structuredClone(fx.workspace);
    if(await fingerprint(w)!==fx.workspaceFingerprint)throw Error('fixture fingerprint mismatch');
    const store={read:async()=>structuredClone(w),compareAndSwap:async(expected,next)=>{
        if(expected.revision!==w.revision||expected.fingerprint!==await fingerprint(w))return false;
        w=structuredClone(next);return true;}};
    let serial=0;const t0=performance.now();
    globalThis.__devToday=fx.today;
    const plat={today:()=>globalThis.__devToday,newId:()=>fx.nextIdPrefix+'ui-'+(++serial),
        clock:()=>({timebaseId:fx.clock.timebaseId,wallMs:fx.clock.wallMs+Math.floor(performance.now()-t0),elapsedMs:fx.clock.elapsedMs+Math.floor(performance.now()-t0)})};
    const controller=createBrowserTrainingController(store);
    const session=createTrainingScreenSession(controller,plat);
    globalThis.__fixture={scenario:fx.scenario,stage:fx.stage,targetWorkoutId:fx.targetWorkoutId??null,removalId:fx.removalId??null};
    return {session,screen:await session.read(),store,controller,platform:plat};
}

export async function openDevSession(){
    if(params.get('fixture'))return openFixtureSession(params.get('fixture'));
    const owner=createAppStorageOwnership(navigator.locks);
    await owner.acquire();
    const store=await openBrowserWorkspaceStore({indexedDB,ownership:owner});
    try{await store.read();}catch(e){if(e.code==='WORKSPACE_NOT_INITIALIZED')await store.initializeEmpty({accepted:true});else throw e;}
    const controller=createBrowserTrainingController(store);
    const session=createTrainingScreenSession(controller,platform);
    const screen=new URLSearchParams(location.search).has('empty')?await session.read():await seed(session);
    return {session,screen,store,controller,platform};
}

const addDays=(iso,n)=>new Date(Date.parse(iso+'T12:00:00Z')+n*86400000).toISOString().slice(0,10);
// Train N scheduled sessions through the real protocol (start review → accept
// → complete every row near target → finish), one day apart, so Progress,
// History and the logger have real evidence. Returns the last finish result.
// `miss(row)` → true logs that working set 2 reps short (for renewal tests).
export async function simulate(session,n=6,{startDay,miss}={}){
    const guess={barbell:95,'rack:dumbbell':30,machine:80,cable:30,bodyweight:0};
    let day=startDay??addDays(globalThis.__devToday||new Date().toISOString().slice(0,10),-2*n),last=null;
    for(let i=0;i<n;i++){
        globalThis.__devToday=day;
        let s=await session.read();
        const ex=s.view?.nextSession?.session?.exercises??[];
        // Ask only for loads the engine refuses without (like Prep); everything
        // else starts unset and gets an actual weight below.
        const cal=[];let r;
        for(let k=0;k<20;k++){
            r=await session.reviewStart({workspaceRevision:s.workspaceRevision,calibrations:cal});
            const slot=r.reason==='LOAD_REVIEW_REQUIRED'&&r.detail?.reviewed?.reason==='CALIBRATION_REQUIRED'?r.detail.slotId:null;
            if(!slot)break;
            const e=ex.find(x=>x.slotId===slot);
            cal.push({slotId:slot,load:guess[stockOf(e?.exerciseId)]??50,...(e?.prescription?.strengthScheme?{kind:'initial_top_set'}:{})});
        }
        if(r.status!=='workout_start_review')throw Error('simulate review '+i+': '+JSON.stringify(r).slice(0,400));
        const rd=r.request?.readiness;
        const a=await session.acceptStart(rd?.accepted===true?{readinessAccepted:true,readinessReview:rd.review}:{});
        if(a.status!=='training_ready'&&a.status!=='training_screen_ready')throw Error('simulate start '+i+': '+JSON.stringify(a).slice(0,300));
        for(let guard=0;guard<200;guard++){
            s=await session.read();const w=s.view.activeWorkout;
            const row=w?.rows.find(x=>x.status==='pending');if(!row)break;
            const t=row.target??row.issuedTarget;
            let reps=Array.isArray(t.reps)?((i+guard)%3===0?t.reps[1]:t.reps[0]):t.reps;
            const missed=row.kind!=='warmup'&&miss?.(row);if(missed)reps=Math.max(1,reps-2);
            // Unset first-exposure target: a stock load near the usual guess.
            let load=t.load;
            if(load==null){
                const g=guess[stockOf(row.identity.exerciseId)]??50,st=s.view.actualEntryStock?.bySlotId?.[row.identity.slotId]?.loads?.map(x=>x/100);
                load=st?.length?st.reduce((b,x)=>Math.abs(x-g)<Math.abs(b-g)?x:b,st[0]):g;
                if(row.kind!=='warmup'&&load<=0)load=st?.find(x=>x>0)??g;
            }
            const actual={load,unit:t.unit,reps,
                ...(row.kind==='warmup'?{rir:null}:{rir:missed?0:t.rir??2,rirSource:'reported'})};
            const e=await session.event({workspaceRevision:s.workspaceRevision,workoutRevision:w.revision,type:'complete',rowId:row.id,actual});
            if(e.status!=='training_ready')throw Error('simulate complete '+i+': '+JSON.stringify(e).slice(0,500));
        }
        s=await session.read();
        last=await session.event({workspaceRevision:s.workspaceRevision,workoutRevision:s.view.activeWorkout.revision,type:'finish'});
        if(last.status!=='training_ready')throw Error('simulate finish '+i+': '+JSON.stringify(last).slice(0,500));
        console.log('SIM',i+1,'of',n,day);
        day=addDays(day,i%3===2?2:1);
    }
    globalThis.__devToday=day;
    return last;
}

async function main(){
    applyPresentationTheme(params.get('theme')||readPresentationTheme(localStorage),{storage:localStorage});
    if(params.get('mode'))localStorage.setItem('pi:ui-next-mode',params.get('mode'));
    const dev=await openDevSession();
    globalThis.__dev=dev;dev.simulate=(n,o)=>simulate(dev.session,n,o);
    if(params.get('history')&&!dev.screen.view?.plan?.calendar?.entries?.some(e=>e.status==='completed')){
        const target=params.get('today');
        await simulate(dev.session,Number(params.get('history')),{startDay:new Date(Date.parse(target+'T12:00:00Z')-Number(params.get('history'))*1.4*86400000).toISOString().slice(0,10)});
        globalThis.__devToday=target;dev.screen=await dev.session.read();
    }
    if(params.has('dumpstart')){const ex=dev.screen.view.nextSession.session.exercises;const guess={barbell:95,'rack:dumbbell':30,machine:80,cable:30,bodyweight:0};const cal=ex.filter(e=>e.prescription.loadStatus==='calibration_or_verified_history_required').map(e=>({slotId:e.slotId,load:guess[stockOf(e.exerciseId)]??50}));dev.cal=cal;dev.start=await dev.session.reviewStart({workspaceRevision:dev.screen.workspaceRevision,calibrations:cal});dev.short=await dev.session.reviewStart({workspaceRevision:dev.screen.workspaceRevision,calibrations:cal,maximumMinutes:45});}
    const {NextApp}=await import('./app.js');
    const {RewriteTrainingScreen}=await import('../rewrite-engine/browser-training-view.mjs');
    const {openBuilderDraftStore}=await import('../rewrite-engine/browser-builder-draft.mjs');
    const builderDraftStore=openBuilderDraftStore({scope:'ui-next-dev',committedPlanIds:dev.screen.library?.map(p=>p.id)??[]});
    const root=createRoot(document.getElementById('root'));
    const render=()=>root.render(createElement(NextApp,{session:dev.session,initial:dev.screen,
        renderClassic:()=>createElement(RewriteTrainingScreen,{session:dev.session,builderDraftStore})}));
    render();
    document.documentElement.dataset.devReady='1';
}
if(!params.has('noboot'))main().catch(e=>{document.body.textContent='DEV BOOT FAILED: '+(e.stack||e);console.error(e);});
