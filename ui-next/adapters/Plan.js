// Plan — boards Plan / PlanTablet. Reads screen.view.plan (weeks, sessions,
// calendar entries, week audit ledgers) and the program library. Week chips
// show completed sessions as dots; days come from the selected week's
// sessions, dated from the calendar when it has dates. "Weekly sets" uses the
// engine's own audit ledgers (direct and fractional credit, minimum = MEV tick).
import {Adapter} from '../board.js';
import {sessionTitle,exerciseName,doseText,phaseTitle} from '../models/today.mjs';
import {muscleRows} from '../models/muscle-rows.mjs';

const SPLITS={full_body:'Full body',upper_lower:'Upper / Lower',ppl:'Push / Pull / Legs',ulppl:'Upper / Lower + PPL',pplul:'PPL + Upper / Lower',arnold:'Arnold split'};
const MODES={fixed_cycle:'Fixed cycle',fixed_block:'Fixed block',continuous:'Auto Coach',auto_coach:'Auto Coach'};
const MUS=[['chest','Chest'],['back','Back'],['quads','Quads'],['hamstrings','Hamstrings'],['side_delts','Side delts'],['biceps','Biceps'],['triceps','Triceps'],['glutes','Glutes'],['forearms','Forearms'],['traps','Traps'],['rear_delts','Rear delts'],['calves','Calves']];
const WD=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];

export class PlanAdapter extends Adapter{
    constructor(ctx){super(ctx);this.state={wk:null,open:null,menu:false,sel:null};}
    renderVals(){
        const st=this.state,s=this.screen;
        if(s?.status!=='training_screen_ready')return {phase:'No program selected',days:[],weeks:[],dose:[],acts:[],planName:'Plan',planSub:'Choose or build a program',blockLbl:''};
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
        const days=(week?.sessions??[]).map((ses,i)=>{
            const e=entryOf(week,ses.dayId),done=e?.status==='completed';
            const isNext=v.nextSession?.weekId===week.id&&v.nextSession?.session?.dayId===ses.dayId;
            const date=e?.completedOn??e?.date??null;
            const d=date?new Date(date+'T12:00:00Z'):null;
            const secs=week.audit?.days?.find(x=>x.dayId===ses.dayId)?.seconds;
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
        const rows=muscleRows(week?.audit?.ledgers,MUS);
        const mx=Math.max(8,...rows.map(r=>r.dv+r.fv,r=>r.mev))*1.1;
        const dose=rows.map(r=>({m:r.m,d:(r.dv/mx*100).toFixed(1)+'%',c:(r.fv/mx*100).toFixed(1)+'%',mev:(r.mev/mx*100).toFixed(1)+'%',t:Math.round(r.dv)+(r.fv>=0.5?' +'+Math.round(r.fv):'')}));
        const sel=days[selIdx]??days[0];
        return {
            planName:lib?.name??plan.preferences?.name??'Program',
            planSub:[SPLITS[plan.preferences?.split]??'',plan.preferences?.days?plan.preferences.days+' days':'',MODES[v.mode?.mode]??''].filter(Boolean).join(' · '),
            blockLbl:week?'Block '+blockN.get(week.blockId):'',
            menu:st.menu,openMenu:()=>this.setState({menu:true}),closeMenu:()=>this.setState({menu:false}),
            acts:[['Program details','Block, weekly volume, main lifts and muscles at a glance','M4 5h16v14H4zM8 9h8M8 13h5','ProgramDetail.dc.html','var(--sch)'],
                ['Adjust targets','Sets, reps, RIR and rest in this program, week by week','M4 20h4L19 9l-4-4L4 16zM14 6l4 4','Program.dc.html','var(--pc)'],
                ['Change anything','Add, remove, swap or reorder any exercise or day, then save a new version','M4 7h10M4 12h16M4 17h7M17 4v6M14 7h6','HandProgram.dc.html?edit=1','var(--pc)'],
                ['Optimize','Re-check this block against your history and goals','M4 17l6-6 4 4 6-8','OptimizeRefresh.dc.html?optimize=1','var(--pc)'],
                ['Restart from week 1','Start this program again as a new copy · every workout you logged is kept','M4 12a8 8 0 1 0 3-6.2M4 4v4h4','OptimizeRefresh.dc.html?restart=1','var(--tc)'],
                ['Compare blocks','Weekly sets, days and session length side by side','M4 6h16M4 12h10M4 18h6','BlockCompare.dc.html','var(--sch)'],
                ['New program','Start from goal, schedule and split','M12 5v14M5 12h14','Builder.dc.html','var(--tc)'],
                ['Build by hand','Write your own days, exercises, sets and reps','M12 5v14M5 12h14','HandProgram.dc.html','var(--tc)'],
                ['All programs','Your programs, routines, templates and codes','M4 6h16M4 12h16M4 18h10','ProgramLibrary.dc.html','var(--sch)']]
                .map((a,k)=>({t:a[0],d:a[1],icon:a[2],href:a[3],tint:a[4],line:k?'1px solid var(--schh)':'0'})),
            phase:week?phaseTitle(week.phase)+' · week '+week.weekInBlock+(week.status==='planned'&&!entries.some(e=>e.weekId===week.id)?' · draft':''):'',
            days,sel:sel?{...sel,today:sel.isToday}:{},dose,
            weeks:plan.weeks.map((w,i)=>{const on=i===wk,n=w.sessions.length,c=entries.filter(e=>e.weekId===w.id&&e.status==='completed').length;
                return {l:'W'+w.absoluteWeek,sel:on?'true':'false',r:on?'16px':'999px',bg:on?'var(--p)':'var(--sch)',fg:on?'var(--op)':'var(--os)',
                    dots:Array.from({length:n},(_,j)=>j<c?(on?'var(--op)':'var(--p)'):(on?'var(--veil2)':'var(--ov)')),pick:()=>this.setState({wk:i,open:null,sel:null})};})
        };
    }
}
