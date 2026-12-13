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
import {BoardView} from './board.js';
import {ADAPTERS,TABLET} from './adapters/index.js';
import {readPresentationTheme} from '../modules/presentation-theme.js';

const NAV=[{id:'Main',label:'Today',icon:'today'},{id:'Plan',label:'Plan',icon:'plan'},{id:'Progress',label:'Progress',icon:'progress'},
    {id:'Exercises',label:'Exercises',icon:'library'},{id:'You',label:'You',icon:'you'}];
const ALIAS={today:'Main',plan:'Plan',progress:'Progress',library:'Exercises',you:'You',prep:'WorkoutPrep'};
// Which routes ui-next owns. Everything else falls back to classic.
export const PORTED=new Set(['Main','WorkoutPrep',...Object.keys(ADAPTERS)]);

// Light/dark: 'pi:ui-next-mode' = light | dark | system (default system).
// The palette id is the app's saved theme (same ids as tokens.json).
export function readMode(storage=globalThis.localStorage,mm=globalThis.matchMedia){
    let pref='system';try{pref=storage?.getItem('pi:ui-next-mode')||'system';}catch{}
    if(pref==='light'||pref==='dark')return pref;
    return mm?.('(prefers-color-scheme: dark)')?.matches?'dark':'light';
}
function usePalette(){
    const read=()=>({pal:readPresentationTheme(globalThis.localStorage),mode:readMode()});
    const [v,setV]=useState(read);
    useEffect(()=>{
        const mq=globalThis.matchMedia?.('(prefers-color-scheme: dark)'),f=()=>setV(read());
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

export function NextApp({session,initial,renderClassic,initialRoute}){
    const [screen,setScreen]=useState(initial),[snack,setSnack]=useState(null);
    const [nav,setNav]=useState(()=>({route:initialRoute??(initial?.view?.activeWorkout?'Workout':'Main'),params:{},stack:[]}));
    const {pal,mode}=usePalette(),wide=useWide();
    const refresh=useCallback(async()=>{const s=await session.read();setScreen(s);return s;},[session]);
    const screenRef=useRef(initial);useEffect(()=>{screenRef.current=screen;},[screen]);
    const go=useCallback((name,params={})=>{
        // Tablet boards link to "<Name>Tablet"; routes are phone names.
        name=String(name).replace(/Tablet$/,'');
        name=ALIAS[name]??name;
        // Boards link "Start workout" straight to Workout; without a workout in
        // progress that means the start review first.
        if(name==='Workout'&&!screenRef.current?.view?.activeWorkout)name='WorkoutPrep';
        if(name==='back'){setNav(n=>n.stack.length?{...n.stack.at(-1),stack:n.stack.slice(0,-1)}:{route:'Main',params:{},stack:[]});return;}
        setNav(n=>({route:name,params,stack:NAV.some(x=>x.id===name)?[]:[...n.stack,{route:n.route,params:n.params}].slice(-20)}));
        void refresh();
    },[refresh]);
    useEffect(()=>{globalThis.__nx={go,refresh,screen};},[go,refresh,screen]);
    const {route,params}=nav;
    const ctx=useMemo(()=>({session,screen,go,refresh,wide,params,toast:setSnack}),[session,screen,go,refresh,wide,params]);
    let body,chrome=false;
    if(route==='Main'){chrome=true;body=h(TodayScreen,{screen,onStart:m=>go('WorkoutPrep',{minutes:m}),onResume:()=>go('Workout'),
        onPlan:()=>go('Plan'),onSearch:()=>go('Search'),onCoach:()=>go('Coach'),onQuick:()=>go('QuickStart')});}
    else if(route==='WorkoutPrep')body=h(PrepScreen,{session,screen,initialMinutes:params.minutes??null,onBack:()=>go('back'),
        onStarted:async()=>{await refresh();go('Workout');}});
    else if(ADAPTERS[route]){
        const board=wide&&TABLET[route]?TABLET[route]:route;
        body=h(BoardView,{key:route+':'+board,name:board,Adapter:ADAPTERS[route],ctx});
    }
    else{chrome=!route.startsWith('Workout');
        body=renderClassic?h('div',{className:'nx-classic','data-classic-route':route},renderClassic(route)):
        h(Fragment,null,h(DetailBar,{title:route,onBack:()=>go('back')}),
            h(Scroll,null,h(Note,null,'Not ported to ui-next yet. In the app this route shows the classic rewrite screen.')));}
    const navEl=chrome?h(NavBar,{items:NAV,current:NAV.some(n=>n.id===route)?route:null,onGo:go}):null;
    return h('div',{className:'nx','data-ui-next':true,'data-pal':pal,'data-mode':mode,'data-route':route},h(Frame,{nav:navEl},body),
        snack&&h(Snackbar,{text:snack,onClose:()=>setSnack(null)}));
}
