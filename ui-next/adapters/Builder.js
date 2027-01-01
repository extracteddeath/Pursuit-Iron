// New program — board Builder (+ Tablet). Six steps map onto the engine's
// builder choices (normalizeBuilderChoices); reaching the review step runs
// reviewCreatePlan, whose dose ledger fills "Weekly direct sets" and whose
// first session is the Day 1 preview. Create = acceptPlanSettings → Plan.
// Equipment, session cap and strength style come from the current plan when
// there is one (BuilderAdvanced edits them; not ported yet).
import {plainReason} from '../models/plain-reason.mjs';
import {setsWithCredit,splitCredit} from '../../rewrite-engine/muscle-rows.mjs';
import {createElement as h,Fragment,useState} from 'react';
import {describeBuilderConstructionFailure,describeBuilderReviewRefusal} from '../../rewrite-engine/browser-builder-choices.mjs';
import {EXERCISES} from '../../modules/next-engine/exercise-db.js';
import {Adapter} from '../board.js';
import {ORDER,LABEL} from '../../rewrite-engine/muscle-parts.mjs';
import {normalizeBuilderChoices,editBuilderTopology,BUILDER_SPLITS,BUILDER_MUSCLES} from '../../rewrite-engine/browser-builder-choices.mjs';
import {methodPolicyForSplit,publicSplitName} from '../../modules/next-engine/method-policy.js';
import {exerciseName,doseText,liftDetail} from '../models/today.mjs';
import {equipSummary,GymChecklist,saveGearGym,gymEquipment,gymChoice,draftEditableGear} from '../screens/builder-equipment.js';
import {flattenBlocks,blocksSummary,Timeline} from '../screens/cycle-editor.js';
import {builderDraft,resetBuilderDraft,ADV_DEFAULTS,EQUIPMENT_PRESETS} from '../models/builder-draft.mjs';
import {builderRequest,reviewBuilderRequest,builderProposalProblem,explainBuilderFailure,builderCycleDefaults as cycleDefaults,BUILDER_GOAL_PHASE,BUILDER_CYCLES,NAMED_WEEKS,TEMPLATE_START} from '../../rewrite-engine/builder-request.mjs';
import {builderSplitChoices,builderLiftChoices,builderDayLabel,recommendedSplit as recommend} from '../../rewrite-engine/builder-guide.mjs';
import {gearChoice} from '../models/gear.mjs';
import {cycleReview} from '../../rewrite-engine/cycle-review.mjs';
import {Sheet} from '../kit.js';
import {bannedIds,withBans,banLiftOf,liftSwapsOf,withoutSwaps,applyLiftSwaps,creationSwapOptionsOn} from '../../rewrite-engine/lift-bans-host.mjs';
import {displayName} from '../../rewrite-engine/catalog-contract.mjs';
import {planBuilds} from '../models/plan-builds.mjs';
import {takenNames} from '../../rewrite-engine/program-names.mjs';
import {builderSuggestedName} from '../../rewrite-engine/builder-request.mjs';

// What can be a focus: the engine's own muscles in the order every breakdown
// lists them, with abs, obliques and serratus apart. Back is one choice, for
// lats and upper back together.
const MUSCLES=[['Chest','chest'],['Back','back'],...ORDER.filter(k=>BUILDER_MUSCLES.includes(k)&&k!=='chest').map(k=>[LABEL[k],k])];
// The split ranking and Strength lifts summary are the shared engine's
// (rewrite-engine/builder-guide.mjs), the same ones the Android builder shows;
// named methods are seeded by editBuilderTopology. Custom needs the authored
// day editor (DayEditor board), so it is not offered here yet.
const GOAL_PHASE=BUILDER_GOAL_PHASE;
export const CYCLE=BUILDER_CYCLES;
const LENS=[40,60,90,120,150];
const duration=m=>({40:'20–40 min',60:'40–60 min',90:'60–90 min',120:'90–120 min',150:'120+ min (150 max)'})[m]??m+' min';
function timeControl(S,set){
 const update=len=>set({len,exact:true});
 const button=(delta,label)=>h('button',{'aria-label':label,disabled:S.len+delta<20||S.len+delta>240,
   onClick:()=>update(S.len+delta),style:{height:48,width:48,borderRadius:18,background:'var(--sch)',color:'var(--os)',fontSize:22}},delta<0?'−':'+');
 return h('section',{style:{display:'grid',gap:6,background:'var(--scl)',borderRadius:20,padding:14}},
 h('strong',null,'Hard cap · '+S.len+' min'),
 h('div',{style:{display:'flex',alignItems:'center',gap:10}},button(-5,'Decrease cap by 5 minutes'),
 h('input',{type:'range',min:20,max:240,step:5,value:S.len,'aria-label':'Session cap in minutes','aria-valuetext':S.len+' minutes',
 onChange:e=>update(Number(e.target.value)),style:{minWidth:0,flex:1,height:48,accentColor:'var(--p)'}}),button(5,'Increase cap by 5 minutes')),
 h('small',{style:{lineHeight:1.5}},'20–240 min in 5-minute steps. The plan can finish early. Each estimate includes setup and rest.'));
}
const words=plainReason;

// Default blocks for the cycle editor: the goal's preset cycle.
export const builderCycleDefaults=()=>cycleDefaults(builderDraft);

const volumeNames={minimalist:'Lower',balanced:'Balanced',high_volume:'Higher'};
const rowStyle={display:'grid',gap:6,padding:14,borderRadius:18,background:'var(--scl)',fontSize:15,color:'var(--os)',textAlign:'left'};
// The program's name, first on the review step (Haiden, Dec 30): the builder
// suggests one from the plan, numbered when it's taken, and a name another
// program has can't be saved.
function nameField(a){
    const suggested=builderSuggestedName({...builderDraft,state:a.state,takenNames:takenNames(a.screen)});
    const typed=typeof builderDraft.name==='string'?builderDraft.name:null,taken=typed!==null&&takenNames(a.screen).some(n=>n.trim().toLowerCase()===typed.trim().toLowerCase());
    return h('label',{style:{...rowStyle,gap:8},'data-builder-name':''},h('strong',{style:{fontSize:17}},'Name'),
        h('input',{className:'nx-fld',value:typed??suggested,maxLength:80,'aria-label':'Program name',
            onChange:e=>{builderDraft.name=e.target.value;a.edit({});},onBlur:()=>{if(builderDraft.name!==undefined&&!builderDraft.name.trim())delete builderDraft.name;a.edit({});void a.review();}}),
        taken&&h('small',{role:'alert',style:{color:'var(--e)'}},'You already have a program called '+typed.trim()+'. Pick another name.'));
}
function options(label,current,choices,pick){
 return h('div',{role:'group','aria-label':label,style:{display:'flex',gap:6,flexWrap:'wrap'}},choices.map(([key,t])=>
   h('button',{key:String(key),'aria-pressed':current===key,onClick:()=>pick(key),style:{flex:'1 0 auto',minHeight:48,padding:'0 10px',fontSize:14,fontWeight:650,
      background:current===key?'var(--p)':'var(--sch)',color:current===key?'var(--op)':'var(--os)',borderRadius:15}},t)));
}
function workoutRules(a){
 const A={...ADV_DEFAULTS,...builderDraft.adv};
 const put=patch=>{
   const v={...builderDraft.adv,...patch};
   for(const k of Object.keys(patch))if(v[k]===ADV_DEFAULTS[k])delete v[k];
   builderDraft.adv=v;a.edit({});
 };
 const cap=A.barbellCap;
 const row=(title,control,help)=>h('section',{style:rowStyle},h('strong',null,title),control,help&&h('small',{style:{color:'var(--osv)',lineHeight:1.45}},help));
 return h('div',{style:{display:'grid',gap:10}},
 row('Supersets',options('Supersets',A.allowSupersets,[[false,'No supersets'],[true,'Allow supersets']],v=>put({allowSupersets:v,...(!v?{automaticPairing:'none'}:{})})),
 !A.allowSupersets?'Every exercise stands alone.':A.automaticPairing==='none'?'Pair exercises yourself, or turn on automatic pairing in Advanced.':'Automatic pairing · '+words(A.automaticPairing)),
 row('Barbell movements per workout',h('div',{style:{display:'grid',gap:6}},
 options('Barbell limit',cap,[0,1,2,3,12].map(n=>[n,n===12?'Any':String(n)]),n=>put({barbellCap:n})),
 h('select',{'aria-label':'Barbell movements per workout',value:cap>=4&&cap<=11?cap:'',onChange:e=>put({barbellCap:Number(e.target.value)}),style:{background:'var(--sch)',color:'var(--os)',borderRadius:12,padding:10,minHeight:46,fontSize:14}},
 h('option',{value:'',disabled:true},'More limits · 4 to 11'),Array.from({length:8},(_,i)=>h('option',{value:i+4,key:i},'Up to '+(i+4)+' movements')))),
 'Each exercise counts once. Any allows up to 12 movements.'),
 row('Bodyweight exercises',options('Bodyweight exercises',A.allowBodyweight,[[false,'Exclude'],[true,'Allow']],v=>put({allowBodyweight:v}))),
 row('Weekly volume',options('Weekly volume',A.volumeApproach,Object.entries(volumeNames),v=>put({volumeApproach:v})),
 'Higher volume can be harder to fit within your time limit.'));
}
// The main lifts, on the goal, split and review steps: easy to spot, with what is picked.
function mainLiftsCard(a,m){
 return h('button',{type:'button','data-main-lifts':'',onClick:()=>a.ctx.go('StrengthPriorities'),style:{display:'flex',alignItems:'center',gap:12,width:'100%',textAlign:'left',padding:'16px 18px',borderRadius:24,background:'var(--pc)',color:'var(--opc)'}},
  h('span',{style:{flex:1,minWidth:0,display:'grid',gap:2}},h('strong',{style:{fontSize:17}},m.method?'Main lifts':'Choose your main lifts'),h('span',{style:{fontSize:13,lineHeight:'18px'}},m.summary)),
  h('svg',{width:20,height:20,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:2.2,strokeLinecap:'round','aria-hidden':'true',style:{flex:'none'}},h('path',{d:'M9 6l6 6-6 6'})));
}
function rulesSummary(a){
 const A={...ADV_DEFAULTS,...builderDraft.adv};
 return h('button',{style:rowStyle,onClick:()=>{a.returning=true;a.edit({step:2})},'aria-label':'Edit workout rules'},
 h('strong',null,'Workout rules · Edit'),
 h('span',null,[A.allowSupersets?(A.automaticPairing==='none'?'Supersets allowed':words(A.automaticPairing)):'No supersets',
 A.barbellCap===12?'Any barbell count':A.barbellCap+' barbell '+(A.barbellCap===1?'movement':'movements')+' max',A.allowBodyweight?'Bodyweight allowed':'No bodyweight',volumeNames[A.volumeApproach]+' volume'].join(' · ')));
}
// What the cycle will create (rewrite-engine/cycle-review.mjs): sets each
// week as bars (peak and deload marked, tap one to see it), that week's days,
// and sets by muscle against its range with the lifts behind each number.
const TONE={low:'var(--err)',high:'var(--err)',ok:'var(--p)',none:'var(--osv)'};
export function WeekReview({plan,screen,priorities,constrained,onLift=null,swapped=null}){
 const [index,select]=useState(0),[open,setOpen]=useState(null);
 const v=cycleReview(plan,EXERCISES,{week:index,constrained}),w=plan.weeks[v.selected]??plan.weeks[0],sel=v.weeks[v.selected];
 const A={...ADV_DEFAULTS,...builderDraft.adv};
 const card={background:'var(--scl)',padding:'0 14px',borderRadius:18};
 const line={display:'flex',alignItems:'center',justifyContent:'space-between',gap:12,minHeight:46};
 return h('section',{style:{display:'grid',gridTemplateColumns:'minmax(0,1fr)',gap:8,fontSize:14,lineHeight:1.45}},
 h('h3',{style:{margin:'4px 0 0'}},'Sets each week'),
 h('div',{role:'listbox','aria-label':'Weeks',style:{...card,display:'flex',alignItems:'flex-end',gap:4,height:132,padding:'12px 10px 8px',overflowX:'auto'}},
 v.weeks.map(x=>h('button',{key:x.index,role:'option','aria-selected':x.index===v.selected,'aria-label':'Week '+x.week+' · '+x.phaseLabel+' · '+x.total+' sets',
   onClick:()=>{select(x.index);setOpen(null);},
   style:{flex:'1 0 18px',display:'grid',gridTemplateRows:'1fr auto',alignItems:'end',justifyItems:'center',height:'100%',gap:4,background:'none',padding:0,
     borderLeft:x.blockStart&&x.index?'1px dashed var(--ov)':'none'}},
   h('div',{style:{width:'70%',minWidth:10,height:Math.max(6,x.total/v.maxTotal*88),borderRadius:6,
     background:x.index===v.selected?'var(--p)':x.taper||x.deload?'var(--ol)':'var(--osv)',opacity:x.index===v.selected?1:.75}}),
   h('small',{style:{fontWeight:x.index===v.selected?700:400,color:x.index===v.selected?'var(--os)':'var(--osv)'}},x.taper?'P':x.deload?'D':String(x.week))))),
 h('strong',null,'Week '+sel.week+' · '+sel.phaseLabel+' · '+sel.total+' sets'),
 h('small',null,onLift?'Tap a day for its lifts, then a lift to swap or ban it.':'Tap a day for exercises, sets and reps.'),
 ...w.sessions.map((s,i)=>{
 // A swap is named by the lift's place in the first week (Haiden, Dec 28: one
 // list to see and edit, not a second one further down).
 const first=plan.weeks[0]?.sessions.find(d=>d.dayId===s.dayId),secs=w.audit?.days?.find(d=>d.dayId===s.dayId)?.seconds;
 return h('details',{key:v.selected+':'+s.dayId,style:card,open:!!onLift&&i===0||undefined},
 h('summary',{style:{cursor:'pointer',padding:'14px 0'}},h('strong',null,(i+1)+' · '+builderDayLabel(s.intent)),
 h('span',{style:{display:'block',marginLeft:18,color:'var(--osv)'}},s.exercises.length+' lifts · '+s.exercises.reduce((a,e)=>a+e.sets,0)+' sets'+(secs?' · '+Math.ceil(secs/60)+' min':''))),
 ...s.exercises.map((e,j)=>{
  const id=e.exerciseId??e.identity?.exerciseId,at=onLift&&first?.exercises.find(x=>x.exerciseId===id),name=exerciseName(screen,id);
  const body=[h('span',{key:'n'},name,swapped?.has(id)&&h('small',{style:{display:'block',color:'var(--p)'}},'Your swap')),h('strong',{key:'d',style:{textAlign:'right',minWidth:78}},liftDetail(e))];
  return at?h('button',{key:j,'data-builder-lift':at.slotId,'data-builder-day':s.dayId,onClick:()=>onLift({dayId:s.dayId,slotId:at.slotId,exerciseId:id,name}),
    style:{...line,width:'100%',borderTop:'1px solid var(--ov)',padding:'6px 0',background:'none',color:'var(--os)',textAlign:'left',fontSize:14}},...body):
   h('div',{key:j,style:{...line,borderTop:'1px solid var(--ov)',padding:'6px 0'}},...body);
 }));}),
 ['ulppl','pplul'].includes(plan.preferences.split)&&A.spreadSessions&&h('small',null,A.forearmsOnLower?'Forearms allowed on lower days. Change in Advanced settings → Exercise selection.':'Forearm work stays on upper days.'),
 h('h3',{style:{margin:'12px 0 0'}},'Sets by muscle'),
 h('small',null,'Week '+sel.week+' · the shaded band is the range for your experience and goal; the mark is the target. Direct sets, then +n for sets other lifts add.'),
 h('div',{style:card},v.muscles.map(m=>h(Fragment,{key:m.key},
 h('button',{onClick:()=>setOpen(open===m.key?null:m.key),'aria-expanded':open===m.key,
   style:{display:'grid',gridTemplateColumns:'minmax(95px, 34%) 1fr 52px',gap:8,alignItems:'center',minHeight:40,width:'100%',background:'none',color:'var(--os)',textAlign:'left',padding:0}},
   h('span',{style:{fontWeight:priorities[m.key]===1?700:400}},m.label),
   h('div',{style:{position:'relative',height:10,background:'var(--schh)',borderRadius:9}},
     m.range&&h('div',{style:{position:'absolute',left:m.range.min/v.scale*100+'%',width:Math.max(0,m.range.max-m.range.min)/v.scale*100+'%',top:0,bottom:0,background:'var(--ov)',borderRadius:9,opacity:.7}}),
     h('div',{style:{position:'absolute',left:0,top:2,bottom:2,width:Math.min(100,m.sets/v.scale*100)+'%',background:TONE[m.status],borderRadius:9}}),
     m.range&&h('div',{style:{position:'absolute',left:'calc('+m.range.target/v.scale*100+'% - 1px)',top:-3,bottom:-3,width:2,background:'var(--os)'}})),
   h('strong',{style:{textAlign:'right',color:m.status==='low'||m.status==='high'?'var(--err)':'var(--os)'}},(()=>{const x=splitCredit(m.lifts);return m.lifts?.length?setsWithCredit(x.direct,x.credited):String(m.sets);})())),
 open===m.key&&h('div',{style:{display:'grid',gap:2,padding:'0 0 10px 8px',color:'var(--osv)'}},
   m.range&&h('small',null,'Range '+m.range.min+'–'+m.range.max+' sets · target '+m.range.target+(m.status==='low'?' · below range':m.status==='high'?' · above range':'')),
   ...m.lifts.map((l,j)=>h('small',{key:j},l.name+' · day '+l.day+' · '+l.sets+' sets'+(l.direct||l.credit>=1?' · direct':' · helps ×'+l.credit+' = '+l.counts))))))),
 v.notes.length>0&&h('details',{style:{...card,padding:'0 14px 10px'}},h('summary',{style:{cursor:'pointer',padding:'14px 0',fontWeight:700}},'Notes · '+v.notes.length),
   ...v.notes.slice(0,30).map((x,i)=>h('small',{key:i,style:{display:'block'}},x.text))));
}
function overview(plan){
 if(!plan?.weeks?.length)return null;
 const rows=plan.weeks.flatMap((w,i)=>{
   if(i&&w.blockId===plan.weeks[i-1].blockId&&w.phase===plan.weeks[i-1].phase&&!(w.phase==='peak'&&i===plan.weeks.length-1))return [];
   const lifts=w.sessions.flatMap(s=>s.exercises.filter(e=>e.prescription?.role==='primary_strength').map(e=>{
      const p=e.prescription,sets=p.strengthScheme?.rows;
      const name=displayName(EXERCISES.find(x=>x.id===e.exerciseId))??e.exerciseId;
      return name+' · '+(sets?'top '+sets[0].reps[0]+(sets[0].reps[0]===1?' rep, ':' reps, ')+(sets.length-1)+' × '+sets[1].reps[0]+' back-off':e.sets+' × '+[...new Set(p.reps??[])].join('–'))+' · RIR '+(sets?.[0]?.rir??p.rir);
   }));
   return [h('div',{key:i,style:{display:'grid',gap:4,paddingTop:10}},h('strong',null,'Week '+(i+1)+' · '+words(w.phase)),...lifts.map((l,j)=>h('span',{key:j},l)))];
 });
 return h('details',{style:{borderRadius:16,background:'var(--scl)',padding:14,fontSize:14,lineHeight:1.45}},h('summary',{style:{fontWeight:700}},'Block preview · '+plan.weeks.length+' weeks'),rows);
}
const explain=r=>explainBuilderFailure(r);
const OPEN_WORKOUT='You can set up a program now. Finish or discard your workout before you create it.';
function equipment(){return builderDraft.equip?.list??EQUIPMENT_PRESETS[builderDraft.adv?.equipment??'full'].list;}
const rankSplits=S=>builderSplitChoices({...builderDraft,state:S});
function startOptions(a){
 const S=a.state;
 return h('section',{style:{display:'grid',gap:10}},
  a.screen?.view?.activeWorkout&&h('div',{role:'status','data-builder-open-workout':'',style:{...rowStyle,background:'var(--tc, var(--sch))'}},h('strong',null,'Workout in progress'),h('small',null,OPEN_WORKOUT)),
 h('button',{style:rowStyle,'data-builder-hand':'',onClick:()=>a.ctx.go('HandProgram')},h('strong',null,'Build by hand ›'),h('small',null,'Already have a program? Write your own days, exercises, sets and reps.')),
 h('button',{style:rowStyle,'data-builder-templates':'',onClick:()=>a.ctx.go('ProgramLibrary',{tab:1})},h('strong',null,'Start from a template ›'),h('small',null,'Pick a ready-made program and make it yours.')),
 options('Setup path',!!S.quick,[[true,'Quick setup'],[false,'Guided setup']],quick=>a.edit({quick})),
 h('small',null,S.quick?'Choose your goal and schedule. Review the suggested split and edit any setting before saving.':'Choose your goal, schedule, split and priorities. Every setting stays editable.'),
 // The gym is set up once. With one saved, a new program uses it and only names it.
 !a.gyms?h('div',{style:rowStyle},h('strong',null,'Training gym'),h('small',null,'Loading…')):
 a.gyms.length||a.gymsUnread?h('button',{style:rowStyle,onClick:()=>a.ctx.go('BuilderEquipment')},h('strong',null,'Training gym · '+equipSummary()+' ›'),h('small',null,'Tap to use another gym for this program')):
 h(Fragment,null,h('small',null,'Set up your gym once. It\'s saved for every program after this one.'),
 h(GymChecklist,{session:a.session,gear:draftEditableGear(),onChange:(gear,g)=>{
    builderDraft.equip=g?gymChoice(g):gearChoice(gear,{source:'custom',key:'custom',label:'My equipment'});if(g)a.gyms=[g];a.edit({});
 }})));
}
function suggestion(a,ranked){
 const best=ranked[0],current=ranked.find(x=>x.id===a.state.split);
 if(!best)return null;
 return h('section',{style:rowStyle,'aria-live':'polite'},
 h('strong',null,(best.issue?'Check split · ':'Suggested · ')+best.name),
 h('small',null,best.reason+' · '+equipment().length+' equipment types · '+a.state.len+' min cap'),
 current?.issue&&h('strong',{role:'alert'},current.name+' · '+current.issue),
 best.id!==current?.id&&h('button',{style:{...rowStyle,background:'var(--sch)'},onClick:()=>a.edit({split:best.id,splitPicked:true})},'Use '+best.name),
 current?.issue&&h('button',{style:{...rowStyle,background:'var(--sch)'},onClick:()=>a.ctx.go('BuilderEquipment')},'Review equipment'));
}
// The review step's swaps and bans (Haiden, Dec 27). The lifts themselves are
// tapped in the week view above (Dec 28: one list, not two). A swap is made
// when the program is created; a ban leaves the lift out of this program and
// every new one. A swap the program can't keep says why.
function liftsCard(a,results){
 const pick=a.state.pick;
 return h('section',{style:{display:'grid',gap:8},'data-builder-lifts':''},
  ...results.map((r,i)=>h('div',{key:'s'+i,style:{...rowStyle,gridTemplateColumns:'1fr auto',alignItems:'center'},'data-builder-swap':String(i)},
   h('small',{style:{color:r.kept?'var(--os)':'var(--er, #b3261e)'}},r.kept?'You swapped '+r.from+' for '+r.to+'.':'Your swap of '+(r.from??r.slotId.replace(r.dayId+':',''))+' → '+(r.to??r.exerciseId)+' on '+r.dayId+' can\'t be kept. '+(r.why??'')),
   h('button',{style:{color:'var(--p)',background:'none',fontSize:14},onClick:()=>a.unswap(i)},r.kept?'Undo':'Remove'))),
  pick&&h(Sheet,{title:pick.name,label:'Swap or ban '+pick.name,onClose:()=>a.setState({pick:null,options:null})},
   h('div',{style:{display:'grid',gap:6,padding:'0 4px 16px'}},
    h('small',null,'Swap it for · closest first'),
    a.state.options===null?h('small',{role:'status'},'Finding lifts…'):!a.state.options.length?h('small',null,a.state.optionsWhy??'Nothing can take its place in this program.'):
     a.state.options.map(o=>h('button',{key:o.exerciseId,'data-builder-swap-option':o.exerciseId,style:{...rowStyle,gridTemplateColumns:'1fr auto'},onClick:()=>a.swapTo(pick,o.exerciseId)},h('span',null,o.name),h('small',null,o.muscle??''))),
    h('button',{'data-builder-ban':'',style:{...rowStyle,background:'var(--sch)',textAlign:'center',fontWeight:600},onClick:()=>a.ban(pick)},'Ban '+pick.name),
    h('small',null,'A banned lift is left out of this program and every new one. You can bring it back in Advanced settings.'))));
}
const sessionTitleOf=d=>d.label&&d.label!==d.dayId?d.label:({upper:'Upper',lower:'Lower',push:'Push',pull:'Pull',legs:'Legs',full:'Full Body'}[d.intent]??'Day');
export class BuilderAdapter extends Adapter{
    constructor(ctx){
        super(ctx);
        const split=ctx.params?.split,days=split?(BUILDER_SPLITS[split]??[4]).find(d=>d>=2&&d<=6)??4:4;
        // Returning from Advanced settings resumes the same draft; a template
        // or a fresh "New program" starts a new one.
        if(builderDraft.state&&!split&&!ctx.params?.fresh)this.state={...builderDraft.state,closing:false,pick:null,shown:null,swapResults:[],note:'',review:null,msg:''};
        else{resetBuilderDraft();this.state={selectionSeed:crypto.getRandomValues(new Uint32Array(1))[0],step:0,kind:1,goal:0,...TEMPLATE_START[split],exp:1,days,len:60,splitPicked:!!split,split:split??recommend(days),mus:{},review:null,msg:''};}
        builderDraft.state=this.state;
        this.alive=true;this.reviewGeneration=0;this.builds=planBuilds();
    }
    mount(){
        this.builds.open();
        const before=builderDraft.equip,open=!before&&!builderDraft.adv?.equipment;
        this.gymsLoaded=this.fetch(rev=>this.session.readGymDashboard({workspaceRevision:rev})).catch(()=>null).then(r=>{
            if(!this.alive)return;
            // Gyms that can't be read are not "no gyms": nothing is asked or saved then.
            this.gymsUnread=r?.status!=='gym_registry_ready';
            this.gyms=(r?.registry?.gyms??[]).filter(g=>g.active&&gymEquipment(g).length);
            const g=this.gyms.find(x=>x.id===r.registry.defaultGymId)??this.gyms[0];
            // A gym picked here changes the choices, so any review is redone; a
            // review already under way (the review step) is otherwise kept.
            if(g&&open&&builderDraft.equip===before){builderDraft.equip=gymChoice(g);this.edit({});if(this.state.step===5)void this.review();}
            else this.setState({});
        });
        // B1128: experience is the athlete's, set in onboarding and edited in
        // the profile; program creation reads it and never asks.
        void this.fetch(rev=>this.session.readProfileDashboard({workspaceRevision:rev})).then(d=>{
            const i=['novice','intermediate','advanced'].indexOf(d?.profile?.settings?.experience);
            if(!this.alive)return;this.profileExp=i>=0;if(i>=0&&i!==this.state.exp)this.edit({exp:i});else this.forceUpdate();
        });
        if(!this.state.splitPicked)this.edit({});
        if(this.state.step===5)void this.review();
    }
    // Leaving the first step: the saved gym is known, or the one just described is
    // saved, so the next program doesn't ask. Not saved: this program still uses it.
    async keepGym(){
        if(this.leaving)return false;
        this.leaving=true;
        try{
            await this.gymsLoaded;
            if(this.alive&&!this.gyms.length&&!this.gymsUnread){
                const g=await saveGearGym(this.session,{gear:draftEditableGear(),label:'My gym'}).catch(()=>null);
                if(g&&this.alive){this.gyms=[g];builderDraft.equip=gymChoice(g);await this.ctx.refresh?.();}
            }
            return this.alive;
        }finally{this.leaving=false;}
    }
    unmount(){this.alive=false;this.reviewGeneration++;this.builds.close();this.session.invalidatePlanSettingsReview?.();
    }
    setState(u){if(!this.alive)return;super.setState(u);builderDraft.state=this.state;}
    edit(u){
        const next={...this.state,...u};
        if(!next.splitPicked){
            u.split=rankSplits(next)[0].id;
        }
        this.reviewGeneration++;this.session.invalidatePlanSettingsReview?.();this.setState({...u,review:null});}
    // The shared engine's request for this draft (rewrite-engine/builder-request.mjs),
    // so the Android builder builds exactly the same program from the same choices.
    choices(){return builderRequest({...builderDraft,state:this.state,takenNames:takenNames(this.screen)});}
    // The draft as it is reviewed: banned lifts left out (main lifts named here stay).
    draftWithBans(bans){
        let d=withoutSwaps({...builderDraft,state:this.state,takenNames:takenNames(this.screen)});
        if(!bans.length)return d;
        const first=reviewBuilderRequest(d);
        if(first.status!=='builder_request_ready')return d;
        return {...d,adv:{...(d.adv??{}),excludedExerciseIds:withBans(d.adv?.excludedExerciseIds??[],bans,(first.choices.anchors??[]).map(x=>x.exerciseId))}};
    }
    // A copy of the program with the swaps made, on a scratch session.
    async scratchBuild(n,q,revision=this.screen.workspaceRevision){
        const stage=await this.session.builderStage(),sc=stage.session,s=await sc.read();
        if(s.workspaceRevision!==revision)return null;
        const r=await sc.reviewCreatePlan({workspaceRevision:s.workspaceRevision,operation:n.operation??q.operation,
            preferences:n.preferences,kind:n.kind,input:n.input,configuration:n.configuration,calendar:n.calendar});
        if(r?.status!=='operation_review')return null;
        const a=await sc.acceptPlanSettings({accepted:true,fingerprint:r.approvalFingerprint});
        if(a?.status!=='transaction_committed')return null;
        const results=await applyLiftSwaps(sc,liftSwapsOf(builderDraft));
        return {sc,commit:stage.commit,results,plan:(await sc.read()).view?.plan??null};
    }
    async review(){
        if(!this.alive)return;const generation=++this.reviewGeneration;
        this.scratchCopy=null;
        this.setState({review:'pending',swapResults:[]});
        const prof=await this.session.readProfileDashboard({workspaceRevision:this.screen.workspaceRevision}).catch(()=>null);
        this.bans=bannedIds(prof?.status==='profile_dashboard_ready'?prof.profile:null);
        if(!this.alive||generation!==this.reviewGeneration)return;
        const checked=reviewBuilderRequest(this.draftWithBans(this.bans));
        if(checked.status!=='builder_request_ready'){this.setState({review:null,msg:checked.message});return;}
        const q=checked.choices,n=checked.normalized;
        this.setState({review:'pending',msg:''});
        const request={operation:n.operation??q.operation,preferences:n.preferences,kind:n.kind,input:n.input,configuration:n.configuration,calendar:n.calendar};
        // Built beside the page first, so the screen keeps moving meanwhile.
        await this.builds.create(this.session,request);
        if(!this.alive||generation!==this.reviewGeneration)return;
        const r=await this.run(()=>this.session.reviewCreatePlan({workspaceRevision:this.screen.workspaceRevision,...request}),{refresh:false});
        if(!this.alive||generation!==this.reviewGeneration)return;
        if(r?.status!=='operation_review'){this.setState({review:null,msg:explainBuilderFailure(r,q.minutes)});return;}
        const problem=builderProposalProblem(q,r);
        if(problem){this.setState({review:null,msg:problem.message});return;}
        this.built={n,q};
        const swaps=liftSwapsOf(builderDraft);
        const copy=swaps.length?await this.scratchBuild(n,q).catch(()=>null):null;
        if(!this.alive||generation!==this.reviewGeneration)return;
        this.scratchCopy=copy;
        this.setState({review:r,shown:copy?.plan??r.proposal.plan,swapResults:copy?.results??swaps.map(q=>({...q,kept:false,why:"Review unavailable. Remove this swap or retry the review."}))});
    }
    // The review step's lifts: what can take one's place, a swap, a ban.
    async openLift(pick){
        this.setState({pick,options:null});
        const generation=this.reviewGeneration;
        if(!this.scratchCopy&&this.built){
            const copy=await this.scratchBuild(this.built.n,this.built.q).catch(()=>null);
            if(!this.alive||generation!==this.reviewGeneration||this.state.pick!==pick)return;
            this.scratchCopy=copy;
        }
        const o=this.scratchCopy?await creationSwapOptionsOn(this.scratchCopy.sc,{dayId:pick.dayId,slotId:pick.slotId},this.bans??[]).catch(()=>null):null;
        if(!this.alive||generation!==this.reviewGeneration||this.state.pick!==pick)return;
        this.setState({options:o?.status==='swap_options_ready'?o.options:[],optionsWhy:o?.why??null});
    }
    // A swap is made on the copy already built, not by building the whole
    // cycle again (Haiden, Dec 28: every swap reloaded everything).
    async swapTo(pick,exerciseId){
        const q={dayId:pick.dayId,slotId:pick.slotId,sourceExerciseId:pick.exerciseId,exerciseId};
        builderDraft.liftSwaps=[...liftSwapsOf(builderDraft),q];
        this.setState({pick:null,options:null});
        const copy=this.scratchCopy,generation=this.reviewGeneration;
        if(!copy||!this.state.review||this.state.review==='pending'){void this.review();return;}
        this.setState({note:'Swapping '+pick.name+'…'});
        const done=await this.run(()=>applyLiftSwaps(copy.sc,[q]),{refresh:false}).catch(()=>null);
        if(!this.alive||generation!==this.reviewGeneration||this.scratchCopy!==copy)return;
        if(!Array.isArray(done)){void this.review();return;}
        copy.results=[...copy.results,...done];
        this.setState({note:'',shown:(await copy.sc.read()).view?.plan??this.state.shown,swapResults:copy.results});
    }
    unswap(i){
        const list=liftSwapsOf(builderDraft).filter((_,k)=>k!==i);
        builderDraft.liftSwaps=list;void this.review();
    }
    async ban(pick){
        this.setState({pick:null,options:null});
        const r=await this.run(()=>banLiftOf(this.session,{exerciseId:pick.exerciseId}));
        if(!this.alive)return;
        if(r?.status!=='lift_banned'){this.setState({msg:pick.name+' couldn\'t be banned.'});return;}
        // A swap to the banned lift no longer applies.
        builderDraft.liftSwaps=liftSwapsOf(builderDraft).filter(x=>x.exerciseId!==pick.exerciseId);
        this.setState({note:pick.name+' is banned. This program and new ones leave it out.'});
        void this.review();
    }
    swapsReady(){
        const swaps=liftSwapsOf(builderDraft),results=this.state.swapResults??[];
        return swaps.length===results.length&&swaps.every((q,i)=>results[i].kept&&
            ['dayId','slotId','exerciseId'].every(key=>q[key]===results[i][key]));
    }
    leaveDraft(discard){
        if(this.busy)return;
        this.alive=false;
        this.reviewGeneration++;
        this.session.invalidatePlanSettingsReview?.();
        if(discard)resetBuilderDraft();
        this.ctx.go('Plan');
    }
    async create(){
        const rv=this.state.review;if(!this.alive||this.busy||!rv||rv==='pending'||!this.swapsReady())return;
        const copy=this.scratchCopy;
        if(liftSwapsOf(builderDraft).length&&!copy)return;
        const r=liftSwapsOf(builderDraft).length?await this.run(async()=>({status:await copy.commit()?'transaction_committed':'review_stale'})):
            await this.run(()=>this.session.acceptPlanSettings({accepted:true,fingerprint:rv.approvalFingerprint}));
        if(!['transaction_committed','transaction_already_applied'].includes(r?.status)){this.setState({review:null,msg:'Not created · '+words(r?.reason??r?.status)});return;}
        if(!this.alive)return;
        resetBuilderDraft();
        this.ctx.go('Plan');
    }
    renderVals(){
        const S=this.state,set=o=>this.edit(o),step=S.step;
        const sel=on=>({r:on?'16px':'28px',bg:on?'var(--p)':'var(--scl)',fg:on?'var(--op)':'var(--os)',on:on?'true':'false'});
        const pill=on=>({r:on?'12px':'999px',bg:on?'var(--p)':'var(--sch)',fg:on?'var(--op)':'var(--os)',on:on?'true':'false'});
        const rv=S.review&&S.review!=='pending'?S.review:null;
        const preview=rv?'':S.review==='pending'?'Checking every week…':S.msg||'';
        const openWorkout=!!this.screen?.view?.activeWorkout;
        const weeks=this.choices().phases.reduce((n,p)=>n+p.weeks,0);
        const ranked=[2,3,4].includes(step)?rankSplits(S):[];
        return {
            closeBuilder:()=>{if(!this.busy)this.setState({closing:true});},
            closeChoice:S.closing?h(Sheet,{title:'Close new program?',label:'Close new program',onClose:()=>this.setState({closing:false})},
                h('button',{style:rowStyle,onClick:()=>{this.setState({closing:false});this.leaveDraft(false);}},'Keep draft'),
                h('button',{style:rowStyle,onClick:()=>this.leaveDraft(true)},'Discard draft')):null,
            start:step===0?startOptions(this):null,fit:[2,3,4].includes(step)?suggestion(this,ranked):null,
            step,mainLifts:[1,3,5].includes(step)?mainLiftsCard(this,builderLiftChoices({...builderDraft,state:S})):null,
            weekReview:rv?h(WeekReview,{key:rv.approvalFingerprint,plan:S.shown??rv.proposal.plan,screen:this.screen,priorities:S.mus,
                onLift:p=>void this.openLift(p),swapped:new Set((S.swapResults??[]).filter(r=>r.kept).map(r=>r.exerciseId)),
                constrained:rv.proposal.transition?.constrainedSessionReview??(rv.proposal.transition?.coverageSharePermille?{coverageSharePermille:rv.proposal.transition.coverageSharePermille}:null)}):null,
            overview:step===5?h("div",{style:{display:"grid",gap:8}},nameField(this),openWorkout&&h('div',{role:'status','data-builder-open-workout':'',style:{...rowStyle,background:'var(--tc, var(--sch))'}},h('strong',null,'Workout in progress'),h('small',null,OPEN_WORKOUT)),rulesSummary(this),S.kind===1&&methodPolicyForSplit(S.split).mode!=='pursuit_interpretation'&&h(Timeline,{blocks:builderDraft.blocks??builderCycleDefaults(),choose:i=>this.ctx.go('CycleEditor',{block:String(i)})}),preview&&h('div',{role:'status',style:rowStyle},preview),S.note&&h('div',{role:'status',style:rowStyle},S.note),overview(rv?.proposal?.plan),rv&&liftsCard(this,S.swapResults??[])):null,nextLabel:this.returning?'Return to review':S.quick&&step===2?'Review program':'Next',
            jump:n=>{this.returning=true;this.edit({step:n});},
            links:step===5?h('div',{style:{display:'grid',gap:6}},...[[0,['Fixed program','Cycle','Auto Coach'][S.kind]],[1,['Hypertrophy','Strength','Powerbuilding'][S.goal]+' · '+['New','Intermediate','Advanced'][S.exp]],[3,publicSplitName(S.split)],[4,Object.entries(S.mus).filter(([,v])=>v).map(([k,v])=>(v===1?'+ ':'− ')+LABEL[k]).join(', ')||'Muscle priorities']].map(([n,t])=>h('button',{key:n,onClick:()=>{this.returning=true;this.edit({step:n})},style:{display:'flex',gap:10,justifyContent:'space-between',background:'var(--scl)',padding:13,borderRadius:16,color:'var(--os)',textAlign:'left',fontSize:15}},t,h('span',{style:{color:'var(--p)'}},'Edit')))):null,
            sT:step===0,s0:step===1,s1:step===2,s2:step===3,s3:step===4,s4:step===5,notLast:step<5,
            kinds:[['Fixed program','One block that repeats. You change it when you want to.'],['Cycle','Blocks in phases, e.g. hypertrophy → strength → peak, with deloads.'],['Auto Coach','Continuous training. Each block is drafted from your results; you approve every change.']]
                .map((k,i)=>({t:k[0],d:k[1],...sel(S.kind===i),pick:()=>set({kind:i})})),
            eqSum:equipSummary(),isCycle:S.kind===1&&methodPolicyForSplit(S.split).mode!=='pursuit_interpretation',
            cycSum:blocksSummary(builderDraft.blocks??builderCycleDefaults()??[])+' · '+(builderDraft.blocks??builderCycleDefaults()??[]).map(b=>words(b.phase).replace(' accumulation','')).join(' → '),
            stepTxt:S.quick&&![3,4].includes(step)?(step===5?4:step+1)+' of 4':(step+1)+' of 6',bars:(S.quick&&![3,4].includes(step)?[0,1,2,5]:[0,1,2,3,4,5]).map(i=>i<=step?'var(--p)':'var(--schh)'),
            back:()=>{if(this.returning){this.returning=false;this.edit({step:5});void this.review()}else if(step>0)this.edit({step:S.quick&&step===5?2:step-1})},backFg:step>0?'var(--p)':'var(--ol)',
            next:async()=>{if(step===0&&!equipment().length){document.querySelector('[role=alert]')?.scrollIntoView({block:'center'});return;}if(step===0&&!await this.keepGym())return;const n=this.returning||S.quick&&step===2?5:Math.min(5,step+1);this.returning=false;if(n===3)this.edit({step:n});else this.setState({step:n});if(n===5&&!S.review)void this.review();},
            goals:[['Hypertrophy','Build muscle. Moderate reps, volume drives progress.'],['Strength','Get stronger on the big lifts. Heavier top sets, lower reps.'],['Powerbuilding','Build muscle and strength. A cycle finishes with a peak.']]
                .map((g,i)=>({t:g[0],d:g[1],...sel(S.goal===i),pick:()=>set({goal:i})})),
            hasExperience:true,levelName:['New','Intermediate','Advanced'][S.exp]+(this.profileExp===false?' (set it in your profile)':''),changeLevel:()=>this.ctx.go('Onboarding',{profile:'1'}),
            exp:['New','Intermediate','Advanced'].map((t,i)=>({t,on:S.exp===i?'true':'false',bg:S.exp===i?'var(--s)':'transparent',pick:()=>set({exp:i})})),
            days:[2,3,4,5,6].map((d,i)=>{const on=S.days===d;return {t:d,on:on?'true':'false',bg:on?'var(--p)':'var(--sch)',fg:on?'var(--op)':'var(--os)',
                r:on?'16px':(i===0?'28px 8px 8px 28px':i===3?'8px 28px 28px 8px':'8px'),
                pick:()=>set({days:d,splitPicked:!!S.splitPicked&&BUILDER_SPLITS[S.split].includes(d)})};}),
            timeControl:step===2?h('div',{style:{display:'grid',gap:14}},timeControl(S,set),workoutRules(this)):null,lens:LENS.map(m=>({t:duration(m),...pill(!S.exact&&S.len===m),pick:()=>set({len:m,exact:false})})),
            splits:step!==3?[]:ranked.map((x,i)=>({t:(i+1)+'. '+x.name,d:(x.method?'Named method · ':'')+x.days.join(' · ')+' · '+x.reason,rec:x.recommended,...sel(S.split===x.id),pick:()=>set({split:x.id,splitPicked:true})})),
            musc:MUSCLES.map(([t,k])=>{const v=S.mus[k]||0;
                return {t,stLbl:['normal','focus','reduce'][v],icon:['','+ ','− '][v],r:v===1?'12px':'999px',bg:v===1?'var(--p)':(v===2?'var(--tc)':'var(--sch)'),fg:v===1?'var(--op)':(v===2?'var(--otc)':'var(--os)'),
                    tap:()=>set({mus:{...S.mus,[k]:(v+1)%3}})};}),
            sum:[{v:S.days+'×',l:'per week'},{v:S.exact?S.len+' min':duration(S.len).split(' min')[0]+' min',l:S.exact?'hard cap':'cap '+S.len+' min'},S.kind===0?{v:weeks+' wk',l:'repeats'}:S.kind===1?{v:weeks+' wk',l:(n=>n+(n===1?' block':' blocks'))(this.choices().phases.filter(p=>p.phase!=='recovery').length)}:{v:'Ongoing',l:'blocks you approve'}],
            focusCount:Object.values(S.mus).filter(v=>v===1).length,
            preview:'',create:()=>void this.create(),createOff:!rv||!this.swapsReady()||this.busy||openWorkout,createOp:rv&&!this.busy&&!openWorkout?'1':'.5'
        };
    }
}
