// Timed hold (Android InlineTimedHoldControl): for hold exercises (plank,
// dead hang, wall sit …) the set's reps are seconds held. A countdown to the
// target; Stop writes the seconds held into the set, which is then logged
// as usual. Nothing is logged by the timer itself.
import {createElement as h,useEffect,useState} from 'react';
import {Icon} from '../kit.js';

// Catalog holds whose dose is seconds (their practical "reps" are seconds).
export const HOLD_EXERCISES=new Set(['plank','side-plank','weighted-plank','copenhagen','hollow-hold','l-sit','superman',
    'dead-hang','towel-hang','wall-sit','plate-pinch','farmers','suitcase-carry']);
const mmss=s=>Math.floor(s/60)+':'+String(s%60).padStart(2,'0');

export function HoldTimer({name,target,onDone}){
    const [goal,setGoal]=useState(Math.max(5,Number(target)||30)),[start,setStart]=useState(null),[held,setHeld]=useState(0),[open,setOpen]=useState(true);
    const [,tick]=useState(0);
    useEffect(()=>{if(start==null)return;const t=setInterval(()=>tick(x=>x+1),250);return ()=>clearInterval(t);},[start]);
    useEffect(()=>{setGoal(Math.max(5,Number(target)||30));setStart(null);setHeld(0);},[name,target]);
    const now=start!=null?held+Math.floor((Date.now()-start)/1000):held,left=Math.max(0,goal-now),done=now>=goal;
    const stop=()=>{const s=now;setStart(null);setHeld(s);if(s>0)onDone(s);};
    if(!open)return h('button',{type:'button',className:'nx-hold-pill','aria-label':'Open hold timer',onClick:()=>setOpen(true)},h(Icon,{name:'bolt',size:16}),start!=null?mmss(now):'Hold timer');
    return h('section',{className:'nx-hold','aria-label':'Hold timer for '+name,'data-hold-timer':''},
        h('div',{className:'top'},
            h('div',null,h('div',{className:'ov'},'Hold countdown'),h('div',{className:'t'},done?'Target reached · '+goal+' s':'Target '+goal+' s hold')),
            h('div',{className:'n','data-done':done?'':undefined,'aria-live':'polite'},start!=null||held?(done?mmss(now):left+' s'):goal+' s'),
            h('button',{type:'button',className:'x','aria-label':'Hide hold timer',onClick:()=>setOpen(false)},h(Icon,{name:'down',size:18}))),
        h('div',{className:'bar'},h('i',{style:{width:Math.min(100,now/goal*100)+'%'},'data-done':done?'':undefined})),
        h('div',{className:'acts'},
            h('button',{type:'button',className:'r','aria-label':'Shorter target',disabled:start!=null,onClick:()=>setGoal(g=>Math.max(5,g-5))},'−'),
            start!=null?h('button',{type:'button',className:'go',onClick:stop,'data-hold-stop':''},'Stop · '+now+' s'):
                h('button',{type:'button',className:'go',onClick:()=>{setHeld(0);setStart(Date.now());},'data-hold-start':''},h(Icon,{name:'play',size:18}),held?'Hold again':'Start hold'),
            h('button',{type:'button',className:'r','aria-label':'Longer target',disabled:start!=null,onClick:()=>setGoal(g=>Math.min(600,g+5))},'+')),
        held>0&&start==null&&h('div',{className:'hint'},held+' s entered as this set\'s seconds. Tap Log to save it.'));
}
