// The one thing the engine needs before this workout starts, over the screen
// Start was pressed on (models/start-now.mjs says which). Nothing else is
// asked, and an ordinary start never opens it. Haiden, Dec 22: "There should
// never be screens like this since it's not user friendly", about setup
// screens before a workout.
import {createElement as h,Fragment,useState} from 'react';
import {Sheet,Button} from '../kit.js';
import {InjuryReturn,WaveRestore,PeakTiming} from './prep.js';
import {plannedLift} from '../../rewrite-engine/today-swap.mjs';

const TITLE={load:'Your first top set',injury:'Pick a starting weight',waves:'Back to your earlier weights',peak:'Your meet day'};
export function StartAsk({need,busy,onAnswer,onClose}){
    const [load,setLoad]=useState(''),[pick,setPick]=useState(null);
    const n=Number(load),ok=need.ask==='load'?load.trim()!==''&&Number.isFinite(n)&&n>=0:need.ask==='injury'?pick!==null:true;
    const answer=()=>onAnswer(need.ask==='load'?{loads:{[need.lift.slotId]:n}}:need.ask==='injury'?{injury:{[need.slotId]:pick}}:need.ask==='waves'?{waves:true}:{peak:true});
    const lift=need.ask==='injury'?plannedLift(need.screen.view?.plan,need.screen.view?.nextSession,need.slotId)?.exerciseId:null;
    return h(Sheet,{title:TITLE[need.ask],onClose},
        need.ask==='load'&&h(Fragment,null,
            h('p',{className:'nx-ed-small'},need.lift.name+' builds its other sets from the first one, '+(need.lift.reps?.join('–')??'')+' reps with '+need.lift.rir+' in reserve. Pick a weight you could do that with.'),
            h('label',{style:{display:'flex',alignItems:'center',gap:12}},
                h('input',{className:'nx-fld num',inputMode:'decimal',value:load,placeholder:'–',autoFocus:true,style:{width:120},'data-start-load':need.lift.slotId,
                    'aria-label':need.lift.name+' weight in '+(need.unit==='kg'?'kilograms':'pounds'),onChange:e=>setLoad(e.target.value.replace(/[^0-9.]/g,''))}),need.unit)),
        need.ask==='injury'&&h(InjuryReturn,{screen:need.screen,info:{[need.slotId]:{max:need.max,unit:need.unit,opts:need.opts,exerciseId:lift}},loads:{[need.slotId]:pick},setLoad:(_,v)=>setPick(v)}),
        need.ask==='waves'&&h(WaveRestore,{screen:need.screen,reviews:need.reviews}),
        need.ask==='peak'&&h(PeakTiming,{a:need.review}),
        h(Button,{full:true,disabled:!ok||busy,onClick:answer,'data-start-go':need.ask},busy?'Starting…':'Start workout'));
}
