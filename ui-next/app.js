// ui-next shell. Owns navigation and the palette/mode attributes only.
//
// Routes are prototype board names (Main, Workout, Plan …). A route is one of:
//   - a hand-ported screen (screens/*.js) — Today and WorkoutPrep;
//   - a compiled board (boards/<Name>.js) driven by an adapter (adapters/<Name>.js);
//   - not ported yet → the existing rewrite screen ("classic"), so the app
//     stays complete while screens move over.
// Boards navigate with $go('<Board>'); links between boards work as in the
// prototype. At ≥840px a board's <Name>Tablet variant is used when it exists.
import {createElement as h,Fragment,useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {Frame,NavBar,Snackbar,Scroll,DetailBar,Note} from './kit.js';
import {ScreenGuard} from './screens/screen-guard.js';
import {TodayScreen} from './screens/today.js';
import {GymFitScreen,GymFitNotice} from './screens/gym-fit.js';
import {PrepScreen} from './screens/prep.js';
import {StartAsk} from './screens/start-ask.js';
import {TodaySwapSheet} from './screens/today-swap.js';
import {startNow} from './models/start-now.mjs';
import {refusalText} from './models/prep.mjs';
import {PeakScreen} from './screens/peak.js';
import {CycleScreen} from './screens/cycle.js';
import {queueSession} from './models/session-queue.mjs';
import {ProgramEditorScreen} from './screens/program-editor.js';
import {SekuFitScreen} from './screens/sekufit.js';
import {HandProgramScreen} from './screens/hand-program.js';
import {BuilderEquipmentScreen} from './screens/builder-equipment.js';
import {ShareScreen} from './screens/share.js';
import {CycleEditorScreen} from './screens/cycle-editor.js';
import {builderCycleDefaults} from './adapters/Builder.js';
import {StrengthScreen} from './screens/strength.js';
import {BoardView,loadBoard} from './board.js';
import {resolveRoute} from './models/routes.mjs';
import {ADAPTERS,TABLET} from './adapters/index.js';
import {readTheme} from './theme.js';
import {ThemesScreen} from './screens/themes.js';
import {TermHost,TermsScreen} from './screens/terms.js';
import {autoBackups} from './models/auto-backups.mjs';
import {AboutScreen} from './screens/about.js';

const NAV=[{id:'Main',label:'Today',icon:'today'},{id:'Plan',label:'Plan',icon:'plan'},{id:'Progress',label:'Progress',icon:'progress'},
    {id:'Exercises',label:'Exercises',icon:'library'},{id:'You',label:'You',icon:'you'}];
// Which routes ui-next owns. Everything else falls back to classic.
export const PORTED=new Set(['Main','WorkoutPrep','Themes','TrainingTerms','About',...Object.keys(ADAPTERS)]);

// Palette and light/dark come from one model (theme.js), chosen only on the
// Theme screen. Kept for callers: readMode() → the resolved mode.
export function readMode(){return readTheme().mode;}
function usePalette(){
    const [v,setV]=useState(readTheme);
    useEffect(()=>{
        const mq=globalThis.matchMedia?.('(prefers-color-scheme: dark)'),f=()=>setV(readTheme());
        mq?.addEventListener?.('change',f);addEventListener('storage',f);addEventListener('pi:theme',f);
        return ()=>{mq?.removeEventListener?.('change',f);removeEventListener('storage',f);removeEventListener('pi:theme',f);};
    },[]);
    return v;
}
function useWide(){
    const q='(min-width: 840px)';
    const [w,setW]=useState(()=>!!globalThis.matchMedia?.(q).matches);
    useEffect(()=>{const m=globalThis.matchMedia?.(q);const f=()=>setW(m.matches);m?.addEventListener?.('change',f);return ()=>m?.removeEventListener?.('change',f);},[]);
    return w;
}

// A downloaded release waits until the lifter restarts the app (index.html
// announces it as wpb:update-ready). The classic screen showed this as a card;
// ui-next shows it as a bar that stays until Restart. Swiped away, it is back the
// next time the app is opened. Restart is held during a workout. The reload
// happens on controllerchange in index.html.
function useAppUpdate(){
    const [worker,setWorker]=useState(null),[applying,setApplying]=useState(false),[away,setAway]=useState(false);
    useEffect(()=>{
        const sw=globalThis.navigator?.serviceWorker;if(!sw)return;
        let live=true;
        const check=()=>sw.getRegistration().then(reg=>{if(live&&sw.controller)setWorker(reg?.waiting??null);}).catch(()=>{});
        const ready=e=>{if(live){setAway(false);setWorker(e.detail?.waiting??null);}};
        const back=()=>{if(live&&document.visibilityState==='visible')setAway(false);void check();};
        addEventListener('wpb:update-ready',ready);document.addEventListener('visibilitychange',back);sw.addEventListener('controllerchange',check);
        void check();
        return ()=>{live=false;removeEventListener('wpb:update-ready',ready);document.removeEventListener('visibilitychange',back);sw.removeEventListener('controllerchange',check);};
    },[]);
    const apply=useCallback(()=>{
        if(!worker||applying)return;
        if(worker.state!=='installed'){setWorker(null);return;}
        setApplying(true);
        try{globalThis.__pursuitUpdateRequested=true;worker.postMessage({type:'SKIP_WAITING'});}
        catch{globalThis.__pursuitUpdateRequested=false;setApplying(false);}
    },[worker,applying]);
    return {ready:!!worker&&!away,applying,apply,hide:()=>setAway(true)};
}

// The tabs a lifter opens next: their numbers and code are fetched once the
// first screen has settled, so they open complete.
const NEXT_TABS=['You','Progress','Exercises'];
function useTabsAhead(session,screen,ready){
    const key=ready?JSON.stringify([screen?.workspaceRevision,screen?.selectedPlanId]):null;
    useEffect(()=>{
        if(!key)return;let live=true;
        const t=setTimeout(async()=>{
            // Start opens the workout, so its code is here before it is pressed.
            loadBoard('Workout').catch(()=>{});loadBoard('Plan').catch(()=>{});
            // Each finished workout once, between frames; after that the tabs' numbers come quickly.
            await session.warmHistory?.(()=>new Promise(r=>(globalThis.requestIdleCallback??(f=>setTimeout(f,16)))(()=>r(),{timeout:250}))).catch(()=>{});
            for(const name of NEXT_TABS){
                loadBoard(name).catch(()=>{});if(!live)return;
                try{await new ADAPTERS[name]({session:session.ahead,screen,go(){},refresh:async()=>screen,params:{}}).load();}catch{/* the tab reads for itself when opened */}
            }
        },1200);
        return ()=>{live=false;clearTimeout(t);};
    },[session,key]);
}

export function NextApp({session:engine,initial,initialRoute}){
    const session=useMemo(()=>queueSession(engine),[engine]);
    const [screen,setScreen]=useState(initial),[snack,setSnack]=useState(null);
    const [nav,setNav]=useState(()=>({route:initialRoute??((initial?.freestyleView??initial?.view)?.activeWorkout?'Workout':'Main'),params:{},stack:[]}));
    const theme=usePalette(),wide=useWide(),update=useAppUpdate();
    const screenRef=useRef(initial);useEffect(()=>{screenRef.current=screen;},[screen]);
    // Keep the ref current immediately: go('Workout') right after a start must see the new workout.
    // A read can briefly report TRAINING_COMMAND_PENDING (another command or a cold-start
    // recovery in flight). Retry for a few seconds instead of rendering an empty screen.
    // Moving between screens shows the screen just read and checks it once the new one
    // has its numbers; any other refresh reads again first.
    const refresh=useCallback(async moved=>{let s;
        for(let i=0;i<40;i++){s=await session.read(moved===true?{check:true}:{fresh:true});if(s?.reason!=='TRAINING_COMMAND_PENDING')break;await new Promise(r=>setTimeout(r,150));}
        screenRef.current=s;setScreen(s);return s;},[session]);
    const quickStartRef=useRef(null);
    const go=useCallback((name,params={})=>{
        const to=resolveRoute(name,params);
        if(to.notice){setSnack(to.notice);return;}
        name=to.name;params=to.params;
        // Boards link "Start workout" straight to Workout; without a workout in
        // progress that starts one (quickStart).
        if(name==='Workout'&&!(screenRef.current?.freestyleView??screenRef.current?.view)?.activeWorkout){
            if(quickStartRef.current){void quickStartRef.current(params?.minutes??null);return;}
            return;
        }
        if(name==='back'){setNav(n=>n.stack.length?{...n.stack.at(-1),stack:n.stack.slice(0,-1)}:{route:'Main',params:{},stack:[]});return;}
        setNav(n=>({route:name,params,stack:NAV.some(x=>x.id===name)?[]:[...n.stack,{route:n.route,params:n.params}].slice(-20)}));
        void refresh(true);
    },[refresh]);
    // Start goes straight into the workout, a swapped lift with it. A lift with
    // no history has no weight yet: it is picked during the workout from the rep
    // and RIR target. When the engine needs one answer first, a sheet asks for
    // that alone (screens/start-ask.js); only a program whose training max isn't
    // set yet opens the page that sets it.
    const starting=useRef(false),[startBusy,setStartBusy]=useState(false),[need,setNeed]=useState(null);
    const quickStart=useCallback(async(minutes,answers={})=>{
        if(starting.current)return;starting.current=true;setStartBusy(true);
        try{
            const r=await startNow(session,{minutes,...answers}).catch(e=>({status:'refused',reason:e?.message}));
            if(r.status==='started'){setNeed(null);setSnack(null);await refresh();go('Workout');return;}
            if(r.status==='ask'){setNeed({...r,minutes,answers});return;}
            setNeed(null);
            if(r.status==='page'){go('WorkoutPrep',{minutes});return;}
            setSnack(refusalText(screenRef.current,r.review??{reason:r.reason}));
        }finally{starting.current=false;setStartBusy(false);}
    },[session,refresh,go]);
    quickStartRef.current=quickStart;
    useEffect(()=>{globalThis.__nx={go,refresh,screen,session};},[go,refresh,screen,session]);
    const {route,params}=nav;
    useTabsAhead(session,screen,!!screen?.view?.plan&&!screen.selectionLocked&&route!=='Workout');
    // A copy of everything, once a day and after a workout (models/auto-backups.mjs),
    // made when the app has been still for a while.
    const copyKey=screen?.workspaceRevision!=null&&!screen.selectionLocked&&!(screen.freestyleView??screen.view)?.activeWorkout?screen.workspaceRevision:null;
    useEffect(()=>{if(copyKey===null)return;const t=setTimeout(()=>void autoBackups().keepToday(session.ahead??session),8000);return ()=>clearTimeout(t);},[session,copyKey]);
    const ctx=useMemo(()=>({session,screen,go,refresh,wide,params,toast:setSnack}),[session,screen,go,refresh,wide,params]);
    let body,chrome=false;
    // First run: no saved program at all → onboarding instead of Today.
    const firstRun=screen?.status==='training_screen_selection_required'&&!(screen.library?.length)&&!screen.freestyleView?.activeWorkout&&!screen.view?.activeWorkout;
    if(route==='Main'&&screen?.sekuFit&&firstRun&&!screen.selectionLocked)
        body=h(BoardView,{key:'ProgramLibrary',name:wide&&TABLET.ProgramLibrary?'ProgramLibraryTablet':'ProgramLibrary',Adapter:ADAPTERS.ProgramLibrary,ctx});
    else if(route==='Main'&&firstRun)body=h(BoardView,{key:'Onboarding',name:wide?'OnboardingTablet':'Onboarding',Adapter:ADAPTERS.Onboarding,ctx});
    else if(route==='Main'){chrome=true;body=h(TodayScreen,{session,screen,starting:startBusy,onStart:m=>quickStart(m),onResume:()=>go('Workout'),
        onPlan:()=>go('Plan'),onSearch:()=>go('Search'),onCoach:()=>go('Coach'),onQuick:()=>go('QuickStart'),onRefresh:refresh,toast:setSnack,
        notice:screen?.sekuFit?h('div',null,h('button',{className:'nx-obtn',onClick:()=>go('SekuFit')},
            screen.sekuFit.week>18?'SekuFit Advanced · Results':'SekuFit Advanced · Week '+screen.sekuFit.week+' ›'),h(GymFitNotice,{session,screen,go})):h(GymFitNotice,{session,screen,go})});}
    else if(route==='GymFit')body=h(GymFitScreen,{session,screen,go,onBack:()=>go('back'),onRefresh:refresh,toast:setSnack});
    else if(route==='TrainingTerms')body=h(TermsScreen,{onBack:()=>go('back')});
    else if(route==='About')body=h(AboutScreen,{onBack:()=>go('back'),onHelp:()=>go('Search',{scope:'Help'}),toast:setSnack});
    else if(route==='Themes')body=h(ThemesScreen,{onBack:()=>go('back')});
    else if(route==='WorkoutPrep')body=h(PrepScreen,{session,screen,initialMinutes:params.minutes??null,onBack:()=>go('back'),onRefresh:refresh,
        onStarted:async()=>{await refresh();go('Workout');}});
    else if(route==='CycleExplorer')body=h(CycleScreen,{session,screen,go,onBack:()=>go('back')});
    else if(route==='ProgramEditor')body=h(ProgramEditorScreen,{session,screen,onBack:()=>go('back'),onRefresh:refresh,onRewrite:()=>go('HandProgram',{edit:'1'}),onLift:id=>go('LiftDetail',{exerciseId:id})});
    else if(route==='SekuFit')body=h(SekuFitScreen,{session,history:params.history,initialTab:params.tab,onBack:()=>{void refresh();go('back');}});
    else if(route==='HandProgram')body=h(HandProgramScreen,{key:params.edit?'edit':'new',session,screen,params,onBack:()=>go('back'),
        onSaved:async name=>{await refresh();go('Plan');setSnack(name+' is saved and is now your program.');}});
    else if(route==='BuilderEquipment')body=h(BuilderEquipmentScreen,{session,screen,onBack:()=>go('Builder',{resume:1})});
    else if(route==='ImportProgram')body=h(ShareScreen,{key:JSON.stringify(params),session,screen,params,onBack:()=>go('back'),onImported:async()=>{await refresh();go('Plan');}});
    else if(route==='CycleEditor')body=h(CycleEditorScreen,{screen,defaults:builderCycleDefaults(),initialBlock:ctx.params?.block===undefined?null:Number(ctx.params.block),onBack:()=>go('Builder',{resume:1})});
    else if(route==='StrengthPriorities')body=h(StrengthScreen,{onBack:()=>go('Builder',{resume:1})});
    else if(route==='PeakEvent')body=h(PeakScreen,{session,screen,onBack:()=>go('back'),onRefresh:refresh});
    else if(ADAPTERS[route]){
        const board=wide&&TABLET[route]?TABLET[route]:route;
        // Workout-specific adapters load on mount. Reusing one for a different
        // historical workout would retain its old data or unsaved edit state.
        const workoutKey=['Recap','Session','HistoryEdit'].includes(route)?':'+JSON.stringify(params.workoutId??null):'';
        const exerciseKey=['Exercises','LiftDetail','ExerciseEditor'].includes(route)?':'+JSON.stringify(params.exerciseId??null):'';
        body=h(BoardView,{key:route+':'+board+workoutKey+exerciseKey,name:board,Adapter:ADAPTERS[route],
            // Search's Back link names Today; it goes back to where Search was opened.
            ctx:route==='Search'&&!wide?{...ctx,go:(n,p)=>go(n==='Main'?'back':n,p)}:ctx});
    }
    else{chrome=!route.startsWith('Workout');
        body=h(Fragment,null,h(DetailBar,{title:route,onBack:()=>go('back')}),
            h(Scroll,null,h(Note,null,'This screen isn\'t available yet.')));}
    if(NAV.some(n=>n.id===route)&&!(route==='Main'&&firstRun))chrome=true;
    const active=!!(screen?.freestyleView??screen?.view)?.activeWorkout;
    const navEl=chrome?h(NavBar,{items:NAV,current:NAV.some(n=>n.id===route)?route:null,onGo:go,
        fab:{active,onClick:()=>active?go('Workout'):quickStart(null)}}):null;
    // "Dark gym mode" darkens the logger only; the app-wide choice is untouched.
    const mode=route==='Workout'&&theme.gymDark?'dark':theme.mode;
    return h('div',{className:'nx','data-ui-next':true,'data-pal':theme.palette,'data-mode':mode,'data-route':route},h(Frame,{nav:navEl},h(ScreenGuard,{at:route+JSON.stringify(params??null),onBack:()=>go('back'),onHome:()=>go('Main')},body)),
        need?.ask==='swap'&&h(TodaySwapSheet,{key:need.lift.slotId,session,lift:need.lift,why:'Its equipment is out of use at your gym. Pick another lift and the workout starts.',
            onClose:()=>setNeed(null),onDone:()=>void quickStart(need.minutes,need.answers)}),
        need&&need.ask!=='swap'&&h(StartAsk,{key:need.ask+(need.lift?.slotId??need.slotId??''),need,busy:startBusy,onClose:()=>setNeed(null),onAnswer:a=>void quickStart(need.minutes,
            {...need.answers,...a,loads:{...need.answers.loads,...a.loads},injury:{...need.answers.injury,...a.injury}})}),
        h(TermHost,{onAll:route==='TrainingTerms'?null:()=>go('TrainingTerms')}),
        snack&&h(Snackbar,{key:snack.text??snack,...(snack.text?snack:{text:snack}),onClose:()=>setSnack(null)}),
        !snack&&update.ready&&!(route==='Workout'&&active)&&h('div',{'data-app-update':true},
            h(Snackbar,active?{stay:true,onClose:update.hide,text:'App update ready. Finish your workout to restart.'}:
                {stay:true,onClose:update.applying?undefined:update.hide,text:update.applying?'Restarting…':'App update ready.',action:update.applying?null:'Restart',onAction:update.apply})));
}
