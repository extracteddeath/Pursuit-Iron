// ui-next shell. Owns navigation and the palette/mode attributes only.
// Ported destinations render ui-next screens; anything not ported yet renders
// the existing rewrite screen ("classic"), so the app stays complete while
// screens move over one by one.
import {createElement as h,Fragment,useCallback,useEffect,useState} from 'react';
import {Frame,NavBar,Snackbar,Scroll,DetailBar,Note} from './kit.js';
import {TodayScreen} from './screens/today.js';
import {PrepScreen} from './screens/prep.js';
import {readPresentationTheme} from '../modules/presentation-theme.js';

const NAV=[{id:'today',label:'Today',icon:'today'},{id:'plan',label:'Plan',icon:'plan'},{id:'progress',label:'Progress',icon:'progress'},
    {id:'library',label:'Exercises',icon:'library'},{id:'you',label:'You',icon:'you'}];
// Which routes ui-next owns. Everything else falls back to classic.
export const PORTED=new Set(['today','prep']);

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
        mq?.addEventListener?.('change',f);addEventListener('storage',f);
        return ()=>{mq?.removeEventListener?.('change',f);removeEventListener('storage',f);};
    },[]);
    return v;
}

export function NextApp({session,initial,renderClassic}){
    const [screen,setScreen]=useState(initial),[route,setRoute]=useState('today'),[snack,setSnack]=useState(null),[minutes,setMinutes]=useState(null);
    const {pal,mode}=usePalette();
    const refresh=useCallback(async()=>{const s=await session.read();setScreen(s);return s;},[session]);
    const go=id=>{setRoute(id);refresh();};
    let body;
    if(route==='today')body=h(TodayScreen,{screen,onStart:m=>{setMinutes(m);setRoute('prep');},onResume:()=>setRoute('classic:workout'),
        onPlan:()=>go('plan'),onSearch:()=>go('classic:search'),onCoach:()=>go('classic:coach'),onQuick:()=>go('classic:freestyle')});
    else if(route==='prep')body=h(PrepScreen,{session,screen,initialMinutes:minutes,onBack:()=>setRoute('today'),
        onStarted:async()=>{await refresh();setRoute('classic:workout');setSnack('Workout started');}});
    else body=renderClassic?h('div',{className:'nx-classic','data-classic-route':route},renderClassic(route)):
        h(Fragment,null,h(DetailBar,{title:NAV.find(n=>n.id===route)?.label??'Not ported',onBack:()=>setRoute('today')}),
            h(Scroll,null,h(Note,null,'Not ported to ui-next yet. In the app this route shows the classic rewrite screen.')));
    const nav=route.startsWith('classic')||route==='prep'?null:h(NavBar,{items:NAV,current:route,onGo:go});
    return h('div',{className:'nx','data-ui-next':true,'data-pal':pal,'data-mode':mode},h(Frame,{nav},body),
        snack&&h(Snackbar,{text:snack,onClose:()=>setSnack(null)}));
}
