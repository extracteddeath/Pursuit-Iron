// Compare blocks — board BlockCompare. Read-only comparison of up to three
// blocks of the active plan from the plan itself (no estimates): planned
// working sets per week, days, session titles, average planned session time
// (audit.days seconds), phase and length; per-muscle planned direct and
// credited sets (audit.ledgers, first non-deload week); and per-exercise
// working-set changes between the last two selected blocks.
import {Adapter} from '../board.js';
import {exerciseName,phaseTitle,sessionTitle} from '../models/today.mjs';

const LABEL={chest:'Chest',back:'Back',lats:'Lats',upper_back:'Upper back',side_delts:'Side delts',rear_delts:'Rear delts',front_delts:'Front delts',biceps:'Biceps',
    triceps:'Triceps',quads:'Quads',hamstrings:'Hamstrings',glutes:'Glutes',calves:'Calves',core:'Abs',traps:'Traps',forearms:'Forearms',adductors:'Adductors',
    abductors:'Abductors',neck:'Neck',lower_back:'Lower back'};
const k=v=>Math.round((v??0)/100)/10,n=v=>Number.isInteger(v)?String(v):v.toFixed(1);
const line=(x,i)=>({...x,line:i?'1px solid var(--schh)':'0'});

export class BlockCompareAdapter extends Adapter{
    constructor(ctx){super(ctx);this.state={sel:null,toast:''};}
    renderVals(){
        const S=this.state,set=o=>this.setState(o),scr=this.screen,plan=scr.view?.plan;
        const base={toastOn:!!S.toast,toast:S.toast,hideToast:()=>set({toast:''}),blocks:[],table:[],mus:[],exs:[],exOn:false,exT:'',cols:'1fr',foot:''};
        if(!plan)return {...base,foot:'No program yet.'};
        // A Coach draft (CoachProposal › Compare) adds its new blocks as "draft" columns; nothing is applied.
        const draft=this.ctx.params?.draft;
        const extra=draft?draft.weeks.filter(w=>!plan.weeks.some(x=>x.id===w.id)):[];
        const weeksAll=[...plan.weeks,...extra];
        const ids=[...new Set(weeksAll.map(w=>w.blockId))];
        if(ids.length<2)return {...base,blocks:ids.map((id,i)=>({t:'Block '+(i+1),on:'true',r:'12px',bg:'var(--p)',fg:'var(--op)',pick:()=>{}})),
            foot:'Only one block so far. Blocks can be compared once the next one is approved.'};
        const cur=scr.view?.nextSession?.weekId?plan.weeks.find(w=>w.id===scr.view.nextSession.weekId)?.blockId:null;
        const info=ids.map((id,i)=>{const ws=weeksAll.filter(w=>w.blockId===id),isDraft=ws.every(w=>extra.includes(w));
            const done=ws.every(w=>w.status==='completed');
            const ref=ws.find(w=>!/deload|recovery/.test(String(w.phase)))??ws[0];
            const days=ref.sessions.length,secs=(ref.audit?.days??[]).map(d=>d.seconds).filter(Number.isFinite);
            return {id,i,ws,ref,label:'Block '+(i+1)+' · '+(isDraft?'draft':id===cur?'now':done?'done':'next'),
                sets:ref.audit?.workingSets??ref.sessions.reduce((a,s)=>a+s.exercises.reduce((b,e)=>b+e.sets,0),0),days,
                split:[...new Set(ref.sessions.map(sessionTitle))].join(' · '),avg:secs.length?Math.round(secs.reduce((a,b)=>a+b,0)/secs.length/60):null,
                phase:phaseTitle(ref.phase),weeks:ws.length,
                led:Object.fromEntries((ref.audit?.ledgers??[]).map(l=>[l.id,l.actual]))};});
        const sel=(S.sel??info.slice(-3).map(x=>x.i)).filter(i=>info[i]).sort((a,b)=>a-b);
        const pick=info.filter(x=>sel.includes(x.i));
        const toggle=i=>{const has=sel.includes(i);if(has&&sel.length<=2){set({toast:'Compare at least two blocks'});return;}
            set({sel:has?sel.filter(x=>x!==i):[...sel,i].slice(-3)});};
        const cols='minmax(0,1.4fr) repeat('+pick.length+',minmax(0,1fr))';
        const cell=(vals,hl)=>vals.map((t,j)=>({t:String(t),fg:hl&&j>0&&String(t)!==String(vals[j-1])?'var(--p)':'var(--os)'}));
        const table=[['',...pick.map(x=>'B'+(x.i+1))],['Sets / week',...pick.map(x=>x.sets)],['Days',...pick.map(x=>x.days)],
            ['Days are',...pick.map(x=>x.split.length>14?x.split.split(' · ').map(t=>t[0]).join(''):x.split)],
            ['Avg session',...pick.map(x=>x.avg?x.avg+' min':'—')],['Phase',...pick.map(x=>x.phase)],['Weeks',...pick.map(x=>x.weeks)]]
            .map(([kk,...v],i)=>line({k:kk,w:i?400:800,v:cell(v,i>0)},i));
        // Back is shown as its parts, as on the plan.
        const muscles=Object.keys(LABEL).filter(m=>m!=='back'&&pick.some(x=>(x.led['direct.'+m]??0)>0));
        const mus=muscles.map((m,i)=>line({k:LABEL[m],v:cell(pick.map(x=>{const d=k(x.led['direct.'+m]),c=Math.max(0,Math.round((k(x.led['region.'+m]??x.led['fractional.'+m])-d)*10)/10);
            return n(d)+(c?' ('+n(c)+')':'');}),true)},i));
        // Per-exercise working sets, last two selected blocks (by exercise, summed over the reference week).
        const [A,B]=pick.slice(-2);
        const sum=x=>{const m=new Map();for(const s of x.ref.sessions)for(const e of s.exercises)m.set(e.exerciseId,(m.get(e.exerciseId)??0)+e.sets);return m;};
        const a=sum(A),b=sum(B),all=[...new Set([...a.keys(),...b.keys()])];
        const exs=all.map(id=>{const x=a.get(id),y=b.get(id);
            return {n:exerciseName(scr,id),d:x&&y?x+' → '+y:x?x+' → removed':'new · '+y,tag:x&&y?(y>x?'+'+(y-x):y<x?'−'+(x-y):''):x?'−'+x:'new',
                fg:x&&y?(y===x?'var(--osv)':y>x?'var(--p)':'var(--err)'):x?'var(--err)':'var(--p)',ord:x&&y&&x===y?1:0};})
            .sort((p,q)=>p.n.localeCompare(q.n));
        // Changes only; unchanged exercises collapse into one line.
        const same=exs.filter(e=>e.ord===1).length,changed=exs.filter(e=>e.ord===0);
        const shown=[...changed,...(same?[{n:same===exs.length?'No exercise changes':same+' more unchanged',d:'',tag:'',fg:'var(--osv)'}]:[])].map(line);
        return {...base,
            blocks:info.map(x=>{const on=sel.includes(x.i);return {t:(on?'✓ ':'')+x.label,on:on?'true':'false',r:on?'12px':'999px',bg:on?'var(--p)':'var(--sch)',fg:on?'var(--op)':'var(--os)',pick:()=>toggle(x.i)};}),
            cols,table,mus,exOn:exs.length>0,exT:'Working sets per exercise · B'+(A.i+1)+' → B'+(B.i+1),exs:shown,
            foot:'Planned numbers from each block’s first full week. Changes in colour.'+(extra.length?' The draft isn’t applied until you approve it in Coach.':'')};
    }
}
