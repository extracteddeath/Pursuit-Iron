// First run — board Onboarding (+ Tablet). Shown on Today when the workspace
// has no saved program (screen status training_screen_selection_required with
// an empty library).
//   Start fresh: experience and gym type seed the builder draft (experience,
//   equipment preset), then "Build my program" opens the Builder.
//   Restore a backup / Upgrade from the old app: the existing reviewed import
//   flows (Data and backup). Nothing is restored or migrated from this screen.
// Units: there is no app-wide unit setting in the engine (ENGINE-HANDOFF 22);
// the choice is kept on this device and used as the manual-load unit when a
// workout starts without registered stock.
import {Adapter} from '../board.js';
import {builderDraft,resetBuilderDraft} from '../models/builder-draft.mjs';

export const UNIT_KEY='pi:ui-next-unit';
export const readUnit=()=>{try{return localStorage.getItem(UNIT_KEY)==='kg'?'kg':'lb';}catch{return 'lb';}};
const GYMS=[['Full gym','Barbells, machines, cables','full'],['Home gym','Rack, barbell, dumbbells','home'],['Dumbbells only','Adjustable or fixed','dumbbell']];

export class OnboardingAdapter extends Adapter{
    constructor(ctx){super(ctx);this.state={step:0,path:0,unit:readUnit(),exp:1,gym:0};}
    finish(){
        resetBuilderDraft();
        builderDraft.state={step:1,kind:1,goal:0,exp:this.state.exp,days:4,len:60,split:'upper_lower',mus:{},review:null,msg:''};
        builderDraft.adv={equipment:GYMS[this.state.gym][2]};
        this.ctx.go('Builder',{resume:'1'});
    }
    renderVals(){
        const S=this.state,set=o=>this.setState(o);
        const seg=on=>({on:on?'true':'false',bg:on?'var(--s)':'transparent'});
        const card=on=>({on:on?'true':'false',r:on?'16px':'24px',bg:on?'var(--p)':'var(--scl)',fg:on?'var(--op)':'var(--os)'});
        return {
            bars:[0,1,2].map(i=>i<=S.step?'var(--p)':'var(--schh)'),
            s0:S.step===0,s1new:S.step===1,s1restore:false,s2:S.step===2,showFoot:S.step<2,
            units:['lb','kg'].map(t=>({t,...seg(S.unit===t),pick:()=>{try{localStorage.setItem(UNIT_KEY,t);}catch{}set({unit:t});}})),
            paths:[['Start fresh','Build a program from your goal, schedule and gym'],['Restore a backup','Bring back programs, history and settings from a file'],['Upgrade from the old app','Move your programs and history over; you review it first']]
                .map((p,i)=>({t:p[0],d:p[1],...card(S.path===i),pick:()=>set({path:i})})),
            exp:[['New to lifting','Under a year of consistent training'],['Intermediate','1–4 years; you know RIR and progression'],['Advanced','4+ years; progress takes planning']]
                .map((e,i)=>({t:e[0],d:e[1],...card(S.exp===i),pick:()=>set({exp:i})})),
            gyms:GYMS.map((g,i)=>({t:g[0],d:g[1],...card(S.gym===i),pick:()=>set({gym:i})})),
            restoreTitle:'',restoreText:'',restoreRows:[],
            doneTitle:'Now, your program',doneText:'Pick a goal, days and split. You review the exact sets and time before anything is created.',
            doneHref:'',doneCta:'Build my program',done:()=>this.finish(),
            back:()=>S.step>0&&set({step:S.step-1}),backFg:S.step>0?'var(--p)':'var(--ol)',
            // Restore and upgrade use the existing reviewed flows in Data and backup.
            next:()=>{if(S.step===0&&S.path>0){this.ctx.go('Data');return;}set({step:Math.min(2,S.step+1)});},
            nextLbl:S.step===0&&S.path>0?'Open Data and backup':'Continue'
        };
    }
}
