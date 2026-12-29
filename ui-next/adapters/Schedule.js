// Schedule — board Schedule (spec board). Engine calendar (training-calendar):
//   flexible ("In order, any day"): sessions run in order, undated.
//   strict ("Fixed weekdays"): anchorDate + a weekday offset per plan day.
// Changes are reviewPlanSettings({kind:'calendar', calendar:{action,…}}) →
// acceptPlanSettings, second tap: set_mode, shift_remaining (catch up from a
// date), move_session (one dated workout), skip (with a reason), restore_skipped.
// Missed / due sessions come from view.calendar.
import {plainReason} from '../models/plain-reason.mjs';
import {Adapter} from '../board.js';
import {sessionTitle} from '../models/today.mjs';

const WD=['M','Tu','W','Th','F','Sa','Su'],W1=['M','T','W','T','F','S','S'],WDL=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
const words=plainReason;
const parse=d=>new Date(d+'T12:00:00');
const ymd=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const add=(d,n)=>{const x=parse(d);x.setDate(x.getDate()+n);return ymd(x);};
const dow=d=>(parse(d).getDay()+6)%7;
const nice=d=>parse(d).toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric'});

export class ScheduleAdapter extends Adapter{
    constructor(ctx){super(ctx);this.state={edit:false,days:null,move:null,pending:null,toast:''};}
    async apply(key,calendar,label){
        const st=this.state;
        if(st.pending?.key===key){
            const r=await this.run(()=>this.session.acceptPlanSettings({accepted:true,fingerprint:st.pending.review.approvalFingerprint}));
            const ok=!/unresolved|refus/.test(r?.status??'');
            this.setState({pending:null,...(ok?{edit:false,move:null}:{}),toast:ok?label+' · done':'Not changed · '+words(r?.reason)});return;
        }
        const r=await this.run(()=>this.session.reviewPlanSettings({workspaceRevision:this.screen.workspaceRevision,kind:'calendar',calendar}),{refresh:false});
        if(r?.status!=='operation_review'){this.setState({pending:null,toast:'Can’t do that · '+words(r?.detail?.reason??r?.reason)});return;}
        this.setState({pending:{key,review:r},toast:label+'? Tap again to confirm.'});
    }
    renderVals(){
        const S=this.state,set=o=>this.setState(o),v=this.screen.view,plan=v?.plan,cal=v?.calendar,pc=plan?.calendar;
        const blank={modes:[],strip:[],rows:[],skipped:[],wds:[],mapping:[],missOpts:[],moveOpts:[],toastOn:!!S.toast,toast:S.toast,hideToast:()=>set({toast:''})};
        if(!plan||!pc||!cal)return {...blank,sub:'No program',modeTxt:'Pick a program to schedule it.',listT:''};
        const today=cal.today,strict=pc.mode==='strict',pend=k=>S.pending?.key===k;
        const name=e=>{const s=plan.weeks.find(w=>w.id===e.weekId)?.sessions.find(x=>x.dayId===e.dayId);return s?sessionTitle(s):e.dayId;};
        const letter=e=>name(e).replace(/^Full Body |^Day /,'').slice(0,2);
        const dayIds=[...new Set(pc.entries.map(e=>e.dayId))];
        const perWeek=dayIds.length;
        const planned=pc.entries.filter(e=>e.status==='planned');
        // Week strip: strict → this week's dated sessions; flexible → completed this week + the next ones in order.
        const mon=add(today,-dow(today));
        const strip=[...Array(7)].map((_,i)=>{const d=add(mon,i),e=pc.entries.find(x=>(x.date??x.completedOn)===d);
            const on=!!e,done=e?.status==='completed',isToday=d===today;
            return {w:W1[i],t:e?letter(e):'·',bg:done?'var(--pc)':on?'var(--sch)':'var(--scl)',fg:done?'var(--opc)':on?'var(--os)':'var(--osv)',...(isToday?{bg:on?'var(--p)':'var(--sch)',fg:on?'var(--op)':'var(--os)'}:{})};});
        // Editor for fixed weekdays: pick exactly perWeek days; sessions map in order.
        const curDays=strict?dayIds.map(id=>pc.patterns.find(p=>p.dayId===id)?.offset).filter(x=>x!=null):[];
        const days=(S.days??(curDays.length?curDays:[0,1,3,4,5].slice(0,perWeek))).slice().sort((a,b)=>a-b);
        const nextMon=add(mon,7);
        // Start this week if every chosen day is still ahead (today included), else next Monday.
        const anchor=days.length&&days.every(d=>d>=dow(today))?mon:nextMon;
        const mapping=dayIds.map((id,i)=>({n:days[i]!=null?WDL[days[i]]:'—',d:name(planned.find(e=>e.dayId===id)??{dayId:id,weekId:planned[0]?.weekId}),actOn:false}));
        const back2=days.some((d,i)=>i>0&&d-days[i-1]===1);
        // Missed / due
        const missed=cal.missed??[],due=cal.due??[];
        const firstMiss=missed[0];
        const rows=(strict?planned.filter(e=>e.date&&e.date>=today).slice(0,7):planned.slice(0,4)).map((e,i)=>({
            n:strict?nice(e.date):(i===0?'Next: ':'Then: ')+name(e),d:strict?name(e):(i===0?'whenever you next train':'in order'),
            actOn:i===0||strict,actTxt:strict?'Move':'Skip',
            act:()=>strict?set({move:{id:e.id,date:e.date>today?e.date:today,mode:'one'}}):
                void this.apply('skip:'+e.id,{action:'skip',sessionId:e.id,reason:'Skipped from schedule'},'Skip '+name(e))}));
        const skipped=pc.entries.filter(e=>e.status==='skipped').slice(-5).map(e=>({n:name(e),d:'Week '+e.absoluteWeek+' · skipped'+(e.date?' · '+nice(e.date):''),actOn:true,
            actTxt:pend('restore:'+e.id)?'Confirm':'Restore',act:()=>void this.apply('restore:'+e.id,{action:'restore_skipped',sessionId:e.id,...(strict?{date:today}:{})},'Restore '+name(e))}));
        const mv=S.move,mvE=mv&&pc.entries.find(e=>e.id===mv.id);
        return {...blank,st:{},stl:[],
            sub:(this.screen.library?.find(p=>p.id===this.screen.selectedPlanId)?.name??'Program')+' · '+perWeek+' sessions a week',
            modes:[['In order, any day',false],['Fixed weekdays',true]].map(([t,m])=>{const on=(S.edit?true:strict)===m;return {t,on:on?'true':'false',bg:on?'var(--s)':'transparent',
                pick:()=>m?set({edit:true,days:null,pending:null}):strict?void this.apply('mode:flexible',{action:'set_mode',mode:'flexible'},'Switch to in order, any day'):set({edit:false})};}),
            modeTxt:strict?'Sessions are on fixed weekdays. A missed day can be caught up, skipped, or left as missed.':'Sessions run in order whenever you train. Miss a day and the next session waits for you — nothing doubles up.',
            strip,
            editOn:S.edit,
            wds:WD.map((t,i)=>{const on=days.includes(i);return {t,aria:WDL[i],on:on?'true':'false',bg:on?'var(--p)':'var(--sch)',fg:on?'var(--op)':'var(--os)',
                pick:()=>set({days:on?days.filter(x=>x!==i):[...days,i].slice(-perWeek),pending:null})};}),
            mapping,
            editNote:days.length!==perWeek?'Pick '+perWeek+' days for a '+perWeek+'-session week. Fewer days than sessions isn’t allowed here; change sessions per week in the program.':
                'Starts '+nice(anchor)+'.'+(back2?' Some sessions fall on back-to-back days.':''),
            editFg:days.length!==perWeek?'var(--err)':'var(--osv)',
            applyLbl:pend('mode:strict')?'Confirm schedule':'Review schedule',
            applyMode:()=>days.length===perWeek&&void this.apply('mode:strict',{action:'set_mode',mode:'strict',anchorDate:anchor,patterns:dayIds.map((id,i)=>({dayId:id,offset:days[i]}))},'Use fixed weekdays'),
            cancelMode:()=>set({edit:false,days:null,pending:null}),
            missOn:strict&&!!firstMiss&&!S.edit,missT:firstMiss?nice(firstMiss.date)+' was missed':'',missD:firstMiss?name(firstMiss)+' is still next. Choose how to catch up:':'',
            missOpts:firstMiss?[
                {t:pend('shift')?'Tap again to confirm':'Do it today',d:'It moves to today; the rest shift by the same amount',pick:()=>void this.apply('shift',{action:'shift_remaining',sessionId:firstMiss.id,date:today},'Catch up from today'),bg:'transparent',mark:''},
                {t:pend('skipm')?'Tap again to confirm':'Skip it',d:'Marked skipped; the next session comes up',pick:()=>void this.apply('skipm',{action:'skip',sessionId:firstMiss.id,reason:'Missed on '+firstMiss.date},'Skip '+name(firstMiss)),bg:'transparent',mark:''},
                {t:'Keep the calendar',d:'It stays missed; nothing moves',pick:()=>set({toast:'Nothing changed'}),bg:'transparent',mark:''}]:[],
            listT:strict?'Next 7 days':'Next up',rows,skippedOn:skipped.length>0,skipped,
            moveOn:!!mvE,moveT:mvE?'Move '+name(mvE):'',today,moveDate:mv?.date??today,setMoveDate:e=>set({move:{...mv,date:e.target.value},pending:null}),
            moveOpts:mvE?[['one','Only this workout','The rest stay on their days'],['rest','This and the rest','Everything after shifts by the same amount']].map(([k,t,d])=>({t,d,bg:mv.mode===k?'var(--pc)':'transparent',mark:mv.mode===k?'✓':'',pick:()=>set({move:{...mv,mode:k},pending:null})})):[],
            moveNote:'Order and recovery spacing are kept; a move that breaks them is refused.',
            moveLbl:pend('move')?'Confirm move':'Review move',
            doMove:()=>mvE&&void this.apply('move',{action:mv.mode==='one'?'move_session':'shift_remaining',sessionId:mvE.id,date:mv.date},'Move to '+nice(mv.date)),
            cancelMove:()=>set({move:null,pending:null})
        };
    }
}
