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
import {TodayScreen} from './screens/today.js';
import {PrepScreen} from './screens/prep.js';
import {PeakScreen} from './screens/peak.js';
import {CycleScreen} from './screens/cycle.js';
import {ProgramEditorScreen} from './screens/program-editor.js';
import {BuilderEquipmentScreen} from './screens/builder-equipment.js';
import {ShareScreen} from './screens/share.js';
import {CycleEditorScreen} from './screens/cycle-editor.js';
import {builderCycleDefaults} from './adapters/Builder.js';
import {StrengthScreen} from './screens/strength.js';
import {LibraryScreen} from './screens/library.js';
import {BoardView} from './board.js';
import {ADAPTERS,TABLET} from './adapters/index.js';
import {readTheme} from './theme.js';
import {ThemesScreen} from './screens/themes.js';

const NAV=[{id:'Main',label:'Today',icon:'today'},{id:'Plan',label:'Plan',icon:'plan'},{id:'Progress',label:'Progress',icon:'progress'},
    {id:'Exercises',label:'Exercises',icon:'library'},{id:'You',label:'You',icon:'you'}];
const ALIAS={BuilderPath:'BuilderEquipment',Program:'ProgramEditor',DayEditor:'ProgramEditor',today:'Main',plan:'Plan',progress:'Progress',library:'Exercises',you:'You',prep:'WorkoutPrep'};
// Which routes ui-next owns. Everything else falls back to classic.
export const PORTED=new Set(['Main','WorkoutPrep','Themes',...Object.keys(ADAPTERS)]);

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
// ui-next shows it as a bar that stays until Restart. Restart is held during a
// workout. The reload happens on controllerchange in index.html.
function useAppUpdate(){
    const [worker,setWorker]=useState(null),[applying,setApplying]=useState(false);
    useEffect(()=>{
        const sw=globalThis.navigator?.serviceWorker;if(!sw)return;
        let live=true;
        const check=()=>sw.getRegistration().then(reg=>{if(live&&sw.controller)setWorker(reg?.waiting??null);}).catch(()=>{});
        const ready=e=>{if(live)setWorker(e.detail?.waiting??null);};
        addEventListener('wpb:update-ready',ready);document.addEventListener('visibilitychange',check);sw.addEventListener('controllerchange',check);
        void check();
        return ()=>{live=false;removeEventListener('wpb:update-ready',ready);document.removeEventListener('visibilitychange',check);sw.removeEventListener('controllerchange',check);};
    },[]);
    const apply=useCallback(()=>{
        if(!worker||applying)return;
        if(worker.state!=='installed'){setWorker(null);return;}
        setApplying(true);
        try{globalThis.__pursuitUpdateRequested=true;worker.postMessage({type:'SKIP_WAITING'});}
        catch{globalThis.__pursuitUpdateRequested=false;setApplying(false);}
    },[worker,applying]);
    return {ready:!!worker,applying,apply};
}

export function NextApp({session,initial,renderClassic,initialRoute}){
    const [screen,setScreen]=useState(initial),[snack,setSnack]=useState(null);
    const [nav,setNav]=useState(()=>({route:initialRoute??((initial?.freestyleView??initial?.view)?.activeWorkout?'Workout':'Main'),params:{},stack:[]}));
    const theme=usePalette(),wide=useWide(),update=useAppUpdate();
    const screenRef=useRef(initial);useEffect(()=>{screenRef.current=screen;},[screen]);
    // Keep the ref current immediately: go('Workout') right after a start must see the new workout.
    // A read can briefly report TRAINING_COMMAND_PENDING (another command or a cold-start
    // recovery in flight). Retry for a few seconds instead of rendering an empty screen.
    const refresh=useCallback(async()=>{let s;
        for(let i=0;i<40;i++){s=await session.read();if(s?.reason!=='TRAINING_COMMAND_PENDING')break;await new Promise(r=>setTimeout(r,150));}
        screenRef.current=s;setScreen(s);return s;},[session]);
    const go=useCallback((name,params={})=>{
        // Tablet boards link to "<Name>Tablet"; routes are phone names.
        name=String(name).replace(/Tablet$/,'');
        name=ALIAS[name]??name;
        // Boards link "Start workout" straight to Workout; without a workout in
        // progress that means the start review first.
        if(name==='Workout'&&!(screenRef.current?.freestyleView??screenRef.current?.view)?.activeWorkout)name='WorkoutPrep';
        if(name==='back'){setNav(n=>n.stack.length?{...n.stack.at(-1),stack:n.stack.slice(0,-1)}:{route:'Main',params:{},stack:[]});return;}
        setNav(n=>({route:name,params,stack:NAV.some(x=>x.id===name)?[]:[...n.stack,{route:n.route,params:n.params}].slice(-20)}));
        void refresh();
    },[refresh]);
    useEffect(()=>{globalThis.__nx={go,refresh,screen};},[go,refresh,screen]);
    const {route,params}=nav;
    const ctx=useMemo(()=>({session,screen,go,refresh,wide,params,toast:setSnack}),[session,screen,go,refresh,wide,params]);
    let body,chrome=false;
    // First run: no saved program at all → onboarding instead of Today.
    const firstRun=screen?.status==='training_screen_selection_required'&&!(screen.library?.length)&&!screen.freestyleView?.activeWorkout&&!screen.view?.activeWorkout;
    if(route==='Main'&&firstRun)body=h(BoardView,{key:'Onboarding',name:wide?'OnboardingTablet':'Onboarding',Adapter:ADAPTERS.Onboarding,ctx});
    else if(route==='Main'){chrome=true;body=h(TodayScreen,{session,screen,onStart:m=>go('WorkoutPrep',{minutes:m}),onResume:()=>go('Workout'),
        onPlan:()=>go('Plan'),onSearch:()=>go('Search'),onCoach:()=>go('Coach'),onQuick:()=>go('QuickStart'),onRefresh:refresh,toast:setSnack});}
    else if(route==='Themes')body=h(ThemesScreen,{onBack:()=>go('back')});
    else if(route==='WorkoutPrep')body=h(PrepScreen,{session,screen,initialMinutes:params.minutes??null,onBack:()=>go('back'),onRefresh:refresh,
        onStarted:async()=>{await refresh();go('Workout');}});
    else if(route==='LibraryManage')body=h(LibraryScreen,{session,screen,go,onBack:()=>go('back'),onRefresh:refresh});
    else if(route==='CycleExplorer')body=h(CycleScreen,{session,screen,go,onBack:()=>go('back')});
    else if(route==='ProgramEditor')body=h(ProgramEditorScreen,{session,screen,onBack:()=>go('back'),onRefresh:refresh});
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
        body=h(BoardView,{key:route+':'+board+workoutKey+exerciseKey,name:board,Adapter:ADAPTERS[route],ctx});
    }
    else{chrome=!route.startsWith('Workout');
        body=renderClassic?h('div',{className:'nx-classic','data-classic-route':route},renderClassic(route)):
        h(Fragment,null,h(DetailBar,{title:route,onBack:()=>go('back')}),
            h(Scroll,null,h(Note,null,'Not ported to ui-next yet. In the app this route shows the classic rewrite screen.')));}
    if(NAV.some(n=>n.id===route)&&!(route==='Main'&&firstRun))chrome=true;
    const active=!!(screen?.freestyleView??screen?.view)?.activeWorkout;
    const navEl=chrome?h(NavBar,{items:NAV,current:NAV.some(n=>n.id===route)?route:null,onGo:go,
        fab:{active,onClick:()=>go(active?'Workout':'WorkoutPrep')}}):null;
    // "Dark gym mode" darkens the logger only; the app-wide choice is untouched.
    const mode=route==='Workout'&&theme.gymDark?'dark':theme.mode;
    return h('div',{className:'nx','data-ui-next':true,'data-pal':theme.palette,'data-mode':mode,'data-route':route},h(Frame,{nav:navEl},body),
        snack&&h(Snackbar,{text:snack,onClose:()=>setSnack(null)}),
        !snack&&update.ready&&!(route==='Workout'&&active)&&h('div',{'data-app-update':true},
            h(Snackbar,active?{text:'App update ready. Finish your workout to restart.'}:
                {text:update.applying?'Restarting…':'App update ready.',action:update.applying?null:'Restart',onAction:update.apply})));
}
