// Tools — board Tools. Plate calculator against the default gym's barbell
// inventory (readGymDashboard), Epley 1RM (reps ≤ 12, as the board says) and
// an RIR load table from the athlete's best logged e1RM (readHistory).
import {Adapter} from '../board.js';
import {exerciseName} from '../models/today.mjs';
import {plateLook} from '../models/logger-set-card.mjs';

const num=n=>Number.isInteger(n)?String(n):String(Number(n.toFixed(2)));
export class ToolsAdapter extends Adapter{
    constructor(ctx){super(ctx);this.state={tab:0,target:null,bar:null,w:null,r:'5'};this.reg=null;this.hist=null;}
    mount(){
        void this.fetch(rev=>this.session.readGymDashboard({workspaceRevision:rev})).then(g=>{this.reg=g?.registry??null;this.forceUpdate();});
        void this.fetch(rev=>this.session.readHistory({workspaceRevision:rev,limit:50})).then(h=>{this.hist=h?.workouts??null;this.forceUpdate();});
    }
    renderVals(){
        const set=o=>this.setState(o);
        const seg=on=>({on:on?'true':'false',bg:on?'var(--s)':'transparent'});
        const chip=on=>({on:on?'true':'false',r:on?'12px':'999px',bg:on?'var(--p)':'var(--sch)',fg:on?'var(--op)':'var(--os)'});
        const gym=this.reg?.gyms?.find(g=>g.id===this.reg.defaultGymId)??this.reg?.gyms?.[0];
        const bars=(gym?.stocks??[]).filter(s=>['barbell','smith'].includes(s.inventory?.kind));
        const barInv=(bars.find(b=>b.inventory.kind==='barbell')??bars[0])?.inventory;
        const unit=barInv?.unit??gym?.stocks?.find(s=>s.inventory?.unit)?.inventory.unit??'lb',kg=unit==='kg';
        const S={...this.state,target:this.state.target??(kg?'100':'225'),w:this.state.w??(kg?'100':'225')};
        const barOpts=bars.length?bars.map(b=>[b.inventory.barWeight??0,b.label]):[kg?[20,'Olympic 20']:[45,'Olympic 45']];
        const bar=S.bar??barOpts[0][0];
        const pairs=(barInv?.platePairs??(kg?[25,20,15,10,5,2.5,1.25]:[45,35,25,10,5,2.5]).map(w=>({weight:w,pairs:9}))).slice().sort((a,b)=>b.weight-a.weight);
        const t=Number(S.target)||0;let side=Math.max(0,(t-bar)/2);const used=[];
        for(const p of pairs){let n=p.pairs;while(n>0&&side>=p.weight-1e-9){used.push(p.weight);side-=p.weight;n--;}}
        const ach=bar+2*used.reduce((a,b)=>a+b,0);
        const loadable=pairs.filter(p=>p.pairs>0),step=loadable.length?Math.min(...loadable.map(p=>p.weight))*2:5;
        const dn=x=>Math.max(bar,Math.floor((x-bar)/step+1e-9)*step+bar);
        const e1=(w,r)=>r===1?w:w*(1+r/30);
        const W=Number(S.w)||0,R=Math.min(12,Math.max(1,Number(S.r)||1)),E=Math.round(e1(W,R));
        let best=null;for(const w of this.hist??[])for(const r of w.rows)if(r.kind==='working'&&r.status==='performed'&&r.actual&&r.actual.reps<=10){
            const v=e1(r.actual.load,r.actual.reps);if(!best||v>best.v)best={v,id:r.identity.exerciseId};}
        const ref=best?Math.round(best.v):E;
        return {
            gymTxt:gym?'Calculators use your '+gym.label:'Calculators use a standard bar and plates',
            tabs:['Plates','1RM','RIR loads'].map((x,i)=>({t:x,...seg(S.tab===i),pick:()=>set({tab:i})})),tPlates:S.tab===0,tMax:S.tab===1,tRir:S.tab===2,
            loadTxt:'Target load · '+unit,target:S.target,setTarget:e=>set({target:e.target.value.replace(/[^0-9.]/g,'')}),
            barOpts:barOpts.map(([b,x])=>({t:x+(b?' · '+num(b):''),...chip(bar===b),pick:()=>set({bar:b})})),
            // The same plates as the logger's set card (shared logger-set-card model).
            plateVis:used.map(v=>plateLook(v,unit)).map(p=>({w:Math.round(p.width*0.75)+'px',h:Math.round(p.height*92)+'px',c:'var(--'+p.color+')'})),
            perSide:used.length?used.map(num).join(' · ')+' per side':'Empty bar',
            achTxt:Math.abs(ach-t)<1e-9?'Exactly '+num(ach)+' '+unit:'Closest you can load: '+num(ach)+' '+unit+' ('+(t-ach>0?'−':'+')+num(Math.abs(t-ach))+')',
            achFg:Math.abs(ach-t)<1e-9?'var(--osv)':'var(--err)',
            w:S.w,r:S.r,setW:e=>set({w:e.target.value.replace(/[^0-9.]/g,'')}),setR:e=>set({r:e.target.value.replace(/[^0-9]/g,'')}),
            e1:E+' '+unit,e1Note:Number(S.r)>12?'Reps capped at 12: estimates past that are unreliable.':'Epley, from '+R+' × '+W,
            pct:[[95,'≈2 reps'],[90,'≈4 reps'],[85,'≈6 reps'],[80,'≈8 reps'],[75,'≈10 reps'],[70,'≈13 reps']].map(([p,d])=>({p:p+'%',d,v:num(dn(E*p/100))+' '+unit})),
            refLift:best?exerciseName(this.screen,best.id):'1RM tab',refE1:String(ref),
            rirRows:[3,5,6,8,10,12].map(r=>({r,v:[0,1,2,3].map(x=>num(dn(ref/(1+(r+x)/30))))}))
        };
    }
}
