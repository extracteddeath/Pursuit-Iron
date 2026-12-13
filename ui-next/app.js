// ui-next shell. Owns navigation only. Ported destinations render ui-next
// screens; anything not ported yet renders the existing rewrite screen
// ("classic"), so the app stays complete while screens move over one by one.
import {createElement as h,Fragment,useCallback,useState} from 'react';
import {Frame,NavBar,Snackbar,Card,Button,AppBar,Scroll} from './kit.js';
import {TodayScreen} from './screens/today.js';
import {PrepScreen} from './screens/prep.js';

const NAV=[{id:'today',label:'Today',icon:'today'},{id:'plan',label:'Plan',icon:'plan'},{id:'progress',label:'Progress',icon:'progress'},
    {id:'library',label:'Exercises',icon:'library'},{id:'you',label:'You',icon:'you'}];
// Which routes ui-next owns. Everything else falls back to classic.
export const PORTED=new Set(['today','prep']);

export function NextApp({session,initial,renderClassic}){
    const [screen,setScreen]=useState(initial),[route,setRoute]=useState('today'),[snack,setSnack]=useState(null);
    const refresh=useCallback(async()=>{const s=await session.read();setScreen(s);return s;},[session]);
    const go=id=>{setRoute(id);refresh();};
    let body;
    if(route==='today')body=h(TodayScreen,{screen,onStart:()=>setRoute('prep'),onResume:()=>setRoute('classic:workout'),onPlan:()=>go('plan')});
    else if(route==='prep')body=h(PrepScreen,{session,screen,onBack:()=>setRoute('today'),
        onStarted:async()=>{await refresh();setRoute('classic:workout');setSnack('Workout started');}});
    else body=renderClassic?h('div',{className:'nx-classic','data-classic-route':route},renderClassic(route)):
        h(Fragment,null,h(AppBar,{title:NAV.find(n=>n.id===route)?.label??'Workout'}),h(Scroll,null,h(Card,null,
            h('p',null,'Not ported to ui-next yet. In the app this route shows the classic rewrite screen.'))));
    const nav=route.startsWith('classic')||route==='prep'?null:h(NavBar,{items:NAV,current:route,onGo:go});
    return h('div',{className:'nx','data-ui-next':true},h(Frame,{nav},body),
        snack&&h(Snackbar,{text:snack,onClose:()=>setSnack(null)}));
}
