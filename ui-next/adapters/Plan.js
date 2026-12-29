// Plan — boards Plan / PlanTablet. Reads screen.view.plan (weeks, sessions,
// calendar entries, week audit ledgers) and the program library. Week chips
// show completed sessions as dots; days come from the selected week's
// sessions, dated from the calendar when it has dates. "Weekly sets" uses the
// engine's own audit ledgers (direct and fractional credit, minimum = MEV tick).
import {createElement as h} from 'react';
import {Adapter} from '../board.js';
import {Sheet} from '../kit.js';
import {ProgramSwitcher} from '../layouts/ProgramSwitcher.js';
import {sessionTitle,exerciseName,doseText,phaseTitle} from '../models/today.mjs';
import {planBlocks} from '../../rewrite-engine/plan-weeks.mjs';
import {muscleRows,setsWithCredit} from '../models/muscle-rows.mjs';
import {sessionWithOwnLifts,weekLedgersWithOwnLifts,screenOwnLiftCatalog,ownLiftSeconds} from '../../rewrite-engine/own-lifts.mjs';
import {sessionWithWeekSwap,weekLedgersWithWeekSwaps} from '../../rewrite-engine/week-swaps.mjs';

const SPLITS={full_body:'Full body',upper_lower:'Upper / Lower',ppl:'Push / Pull / Legs',ulppl:'Upper / Lower + PPL',pplul:'PPL + Upper / Lower',arnold:'Arnold split'};
const MODES={fixed_cycle:'Fixed cycle',fixed_block:'Fixed block',continuous:'Auto Coach',auto_coach:'Auto Coach'};
const MUS=[['chest','Chest'],['front_delts','Front delts'],['back','Back'],['quads','Quads'],['hamstrings','Hamstrings'],['side_delts','Side delts'],['biceps','Biceps'],['triceps','Triceps'],['glutes','Glutes'],['forearms','Forearms'],['traps','Traps'],['rear_delts','Rear delts'],['calves','Calves'],['core','Abs']];
const WD=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];

export class PlanAdapter extends Adapter{
    constructor(ctx){super(ctx);this.state={wk:null,open:null,menu:false,sel:null};}
    // Your programs opens over the tab: Plan?programs=1, from the menu or any link.
    overlay(){
        const go=(n,p)=>this.ctx.go(n,p);
        if(this.ctx.params?.programs)return h(ProgramSwitcher,{session:this.session,screen:this.screen,go,refresh:()=>this.ctx.refresh(),
            onClose:()=>{this.state={...this.state,wk:null,open:null,sel:null};go('Plan');}});
        if(!this.state.menu)return null;
        // Drawn here and not by the board, whose menu sits under the tab bar.
        const close=()=>this.setState({menu:false}),lib=this.screen?.library?.find(p=>p.id===this.screen.selectedPlanId);
        return h(Sheet,{title:lib?.name??'Programs',label:'Program',onClose:close},h('div',{className:'nx-gr'},this.menuRows().map(([title,sub,to,params])=>
            h('button',{key:title,type:'button',className:'nx-li',style:{width:'100%',textAlign:'left'},onClick:()=>{close();go(to,params);}},
                h('span',{className:'b'},h('span',{className:'t'},title),h('span',{className:'s'},sub))))));
    }
    // Edit program is the button beside this menu. Everything about this
    // program is here once; everything about the others is in Your programs.
    menuRows(){
        const s=this.screen,ready=s?.status==='training_screen_ready',n=s?.library?.length??0;
        return [['Your programs',n>1?'Switch, archive or delete · '+n+' saved':'Switch, archive, delete or import','Plan',{programs:'1'}],
            ['Create a program','Let the app build it, start from a template or write your own','Builder',{}],
            ...(ready?[['Program details','Block, weekly volume, main lifts and muscles','ProgramDetail',{}],
                ['Update or restart','Fit the rest to your results, start again from week 1, or copy it','OptimizeRefresh',{}]]:[])];
    }
    renderVals(){
        const st=this.state,s=this.screen;
        if(s?.status!=='training_screen_ready')return {phase:'No program selected',days:[],weeks:[],wblocks:[],dose:[],planName:'Plan',planSub:'Choose or build a program',blockLbl:'', menu:false,acts:[],openMenu:()=>this.setState({menu:true})};
        const v=s.view,plan=v.plan,entries=plan.calendar?.entries??[];
        const lib=s.library?.find(p=>p.id===s.selectedPlanId);
        const nextWeekId=v.nextSession?.weekId;
        const curIdx=Math.max(0,plan.weeks.findIndex(w=>w.id===nextWeekId));
        const wk=st.wk??curIdx;
        const week=plan.weeks[wk];
        const today=v.calendar?.today;
        const blockN=new Map();plan.weeks.forEach(w=>{if(!blockN.has(w.blockId))blockN.set(w.blockId,blockN.size+1);});
        const entryOf=(w,d)=>entries.find(e=>e.weekId===w.id&&e.dayId===d);
        const nextIdx=(week?.sessions??[]).findIndex(ses=>v.nextSession?.weekId===week.id&&v.nextSession?.session?.dayId===ses.dayId);
        const selIdx=st.sel??Math.max(0,nextIdx);
        // Days and weekly sets as the workout does them, as planWeeks reads them for Android:
        // a day still to come in a week under way takes its swaps and edits (week-swaps.mjs), then the lifter's own lifts.
        const cat=screenOwnLiftCatalog(s),withOwn=x=>week?sessionWithOwnLifts(plan,week,sessionWithWeekSwap(plan,week,x,cat),cat):x;
        const days=(week?.sessions??[]).map((engineSes,i)=>{const ses=withOwn(engineSes);
            const e=entryOf(week,ses.dayId),done=e?.status==='completed';
            const isNext=v.nextSession?.weekId===week.id&&v.nextSession?.session?.dayId===ses.dayId;
            const date=e?.completedOn??e?.date??null;
            const d=date?new Date(date+'T12:00:00Z'):null;
            const audited=week.audit?.days?.find(x=>x.dayId===ses.dayId)?.seconds,secs=Number.isFinite(audited)?audited+ses.exercises.slice(engineSes.exercises.length).reduce((n,x)=>n+ownLiftSeconds(x),0):audited;
            const sets=ses.exercises.reduce((n,x)=>n+x.sets,0);
            const draft=week.status==='planned'&&!e;
            const stLabel=done?'Done':isNext?(v.activeWorkout?'In progress':date===today?'Today':'Next'):draft?'Draft':'Planned';
            const hi=isNext;
            return {wd:d?WD[d.getUTCDay()]:'Day',dt:d?String(d.getUTCDate()):String(i+1),n:sessionTitle(ses),
                s:ses.exercises.length+' lifts · '+sets+' sets'+(Number.isFinite(secs)?' · '+Math.ceil(secs/60)+' min':''),
                // Android: the next session is the primaryContainer card; done days
                // stay quiet with a success status pill.
                st:stLabel,bg:hi?'var(--pc)':(done?'var(--sc)':'var(--scl)'),fg:hi?'var(--opc)':'var(--os)',
                tbg:hi?'var(--surf)':(done?'var(--sucC)':'var(--schh)'),
                open:(st.open??(isNext?i:-1))===i,exp:(st.open??(isNext?i:-1))===i?'true':'false',isToday:hi&&v.canStart,
                lifts:ses.exercises.map(x=>({n:exerciseName(s,x.exerciseId),d:doseText(x)})),
                toggle:()=>this.setState({open:(st.open??(isNext?i:-1))===i?-1:i}),
                on:selIdx===i?'true':'false',ring:selIdx===i?'inset 0 0 0 2px var(--p)':'none',r:'20px',pick:()=>this.setState({sel:i})};
        });
        const rows=muscleRows(week?weekLedgersWithWeekSwaps(plan,week,weekLedgersWithOwnLifts(plan,week,cat),cat):[],MUS);
        const mx=Math.max(8,...rows.map(r=>r.dv+r.fv,r=>r.mev))*1.1;
        const dose=rows.map(r=>({m:r.m,d:(r.dv/mx*100).toFixed(1)+'%',c:(r.fv/mx*100).toFixed(1)+'%',mev:(r.mev/mx*100).toFixed(1)+'%',t:setsWithCredit(r.dv,r.fv)}));
        const sel=days[selIdx]??days[0];
        const chips=plan.weeks.map((w,i)=>{const on=i===wk,n=w.sessions.length,c=entries.filter(e=>e.weekId===w.id&&e.status==='completed').length;
            return {l:'W'+w.absoluteWeek,sel:on?'true':'false',r:on?'16px':'999px',bg:on?'var(--p)':'var(--sch)',fg:on?'var(--op)':'var(--os)',
                dots:Array.from({length:n},(_,j)=>j<c?(on?'var(--op)':'var(--p)'):(on?'var(--veil2)':'var(--ov)')),pick:()=>this.setState({wk:i,open:null,sel:null})};});
        return {
            planName:lib?.name??plan.preferences?.name??'Program',
            // What the name doesn't already say: a program named "Upper / Lower · 4 days" shows only its mode under it.
            planSub:(()=>{const name=lib?.name??plan.preferences?.name??'Program';
                return [SPLITS[plan.preferences?.split]??'',plan.preferences?.days?plan.preferences.days+' days':'',MODES[v.mode?.mode]??''].filter(x=>x&&!name.includes(x)).join(' · ');})(),
            blockLbl:week?'Block '+blockN.get(week.blockId):'',
            menu:false,acts:[],openMenu:()=>this.setState({menu:true}),
            phase:week?phaseTitle(week.phase)+' · week '+week.weekInBlock+(week.status==='planned'&&!entries.some(e=>e.weekId===week.id)?' · draft':''):'',
            days,sel:sel?{...sel,today:sel.isToday}:{},dose,
            weeks:chips,
            // The program's blocks over their weeks (shared planBlocks, as Android draws them).
            wblocks:planBlocks(plan.weeks,nextWeekId).map(b=>({n:String(b.n),l:(b.fromWeek===b.toWeek&&b.n>1?'':'Block '+b.n+' · ')+b.title,
                fw:b.current?'800':'600',fg:b.current?'var(--p)':'var(--osv)',bar:b.current?'var(--p)':'var(--ov)',weeks:chips.slice(b.fromWeek-1,b.toWeek)}))
        };
    }
}
