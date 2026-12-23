// New program — board Builder (+ Tablet). Six steps map onto the engine's
// builder choices (normalizeBuilderChoices); reaching the review step runs
// reviewCreatePlan, whose dose ledger fills "Weekly direct sets" and whose
// first session is the Day 1 preview. Create = acceptPlanSettings → Plan.
// Equipment, session cap and strength style come from the current plan when
// there is one (BuilderAdvanced edits them; not ported yet).
import {createElement as h,Fragment,useState} from 'react';
import {describeBuilderConstructionFailure,describeBuilderReviewRefusal} from '../../rewrite-engine/browser-builder-choices.mjs';
import {EXERCISES} from '../../modules/next-engine/exercise-db.js';
import {catalogExerciseEligible} from '../../rewrite-engine/catalog-contract.mjs';
import {Adapter} from '../board.js';
import {normalizeBuilderChoices,editBuilderTopology,builderDays,BUILDER_SPLITS} from '../../rewrite-engine/browser-builder-choices.mjs';
import {methodPolicyForSplit,publicSplitName} from '../../modules/next-engine/method-policy.js';
import {exerciseName,doseText} from '../models/today.mjs';
import {placeLifts,LIFTS,effectiveLifts} from '../models/strength-lifts.mjs';
import {previewDayMuscles} from '../../rewrite-engine/automatic-intent.mjs';
import {equipSummary,GymChecklist,saveGearGym,gymEquipment,gymChoice,draftEditableGear,draftExclusions} from '../screens/builder-equipment.js';
import {flattenBlocks,blocksSummary,Timeline} from '../screens/cycle-editor.js';
import {builderDraft,resetBuilderDraft,ADV_DEFAULTS,EQUIPMENT_PRESETS} from '../models/builder-draft.mjs';
import {gearChoice} from '../models/gear.mjs';

const MUSCLES=[['Chest','chest'],['Back','back'],['Traps','traps'],['Front delts','front_delts'],['Lower back','lower_back'],['Adductors','adductors'],['Abductors','abductors'],['Side delts','side_delts'],['Rear delts','rear_delts'],['Biceps','biceps'],['Triceps','triceps'],
    ['Quads','quads'],['Hamstrings','hamstrings'],['Glutes','glutes'],['Calves','calves'],['Forearms','forearms'],['Abs','core'],['Neck','neck']];
const LABEL=Object.fromEntries([...MUSCLES.map(([l,k])=>[k,l]),['back','Back'],['traps','Traps'],['lats','Lats'],['upper_back','Upper back'],['front_delts','Front delts'],['adductors','Adductors'],['abductors','Abductors'],['lower_back','Lower back']]);
// Families and names come from the engine (BUILDER_SPLITS, publicSplitName);
// named methods are seeded by editBuilderTopology. Custom needs the authored
// day editor (DayEditor board), so it is not offered here yet.
const NAMED_WEEKS={five_three_one:4,five31_beginner:4,jt:3};
const INTENT={full:'Full',upper:'Upper',lower:'Lower',push:'Push',pull:'Pull',legs:'Legs',chest:'Chest',back_day:'Back',shoulders:'Shoulders',arms:'Arms',chest_back:'Chest + Back',
    shoulders_arms:'Shoulders + Arms',torso:'Torso',limbs:'Limbs',glute:'Glutes',core_day:'Core'};
const splitDesc=(k,n)=>{const p=methodPolicyForSplit(k);const seq=builderDays(k,n).map(d=>INTENT[d.intent]??String(d.intent).replace(/_/g,' ').replace(/^./,c=>c.toUpperCase())).join(' · ');
    return (p.mode==='pursuit_interpretation'?'Named method · ':'')+seq;};
const GOAL_PHASE=['hypertrophy_accumulation','strength_accumulation','mixed_accumulation'];
export const CYCLE=[[['hypertrophy_accumulation',5],['mixed_accumulation',4]],[['hypertrophy_accumulation',4],['strength_accumulation',4],['peak',2]],[['hypertrophy_accumulation',5],['strength_accumulation',4],['peak',2]]];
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
const recommend=days=>days<=3?'full_body':days===4?'upper_lower':days===5?'ulppl':'ppl';
const words=r=>String(r??'').toLowerCase().replace(/_/g,' ');

// Default blocks for the cycle editor: the goal's preset cycle.
export function builderCycleDefaults(){const S=builderDraft.state;if(!S)return null;const A={...ADV_DEFAULTS,...builderDraft.adv};
    return CYCLE[S.goal].map(([phase,weeks])=>({phase,weeks:A.blockWeeks??weeks,deload:false}));}

const volumeNames={minimalist:'Lower',balanced:'Balanced',high_volume:'Higher'};
const rowStyle={display:'grid',gap:6,padding:14,borderRadius:18,background:'var(--scl)',fontSize:15,color:'var(--os)',textAlign:'left'};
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
function rulesSummary(a){
 const A={...ADV_DEFAULTS,...builderDraft.adv};
 return h('button',{style:rowStyle,onClick:()=>{a.returning=true;a.edit({step:2})},'aria-label':'Edit workout rules'},
 h('strong',null,'Workout rules · Edit'),
 h('span',null,[A.allowSupersets?(A.automaticPairing==='none'?'Supersets allowed':words(A.automaticPairing)):'No supersets',
 A.barbellCap===12?'Any barbell count':A.barbellCap+' barbell '+(A.barbellCap===1?'movement':'movements')+' max',A.allowBodyweight?'Bodyweight allowed':'No bodyweight',volumeNames[A.volumeApproach]+' volume'].join(' · ')));
}
function WeekReview({plan,screen,priorities}){
 const [index,select]=useState(0),w=plan.weeks[index]??plan.weeks[0];
 const A={...ADV_DEFAULTS,...builderDraft.adv};
 const rows=w.audit.ledgers.filter(l=>l.id.startsWith('direct.')).map(l=>({key:l.id.slice(7),sets:l.actual/1000}))
   .sort((a,b)=>(priorities[b.key]===1)-(priorities[a.key]===1)||b.sets-a.sets||a.key.localeCompare(b.key));
 const max=Math.max(1,...rows.map(r=>r.sets));
 const card={background:'var(--scl)',padding:'0 14px',borderRadius:18};
 const line={display:'flex',alignItems:'center',justifyContent:'space-between',gap:12,minHeight:46};
 return h('section',{style:{display:'grid',gridTemplateColumns:'minmax(0,1fr)',gap:8,fontSize:14,lineHeight:1.45}},
 h('select',{'aria-label':'Preview week',value:index,onChange:e=>select(Number(e.target.value)),style:{...card,color:'var(--os)',fontWeight:700,minHeight:52,width:'100%',minWidth:0}},
 plan.weeks.map((week,i)=>h('option',{key:i,value:i},'Week '+(i+1)+' · '+words(week.phase).replace(' accumulation','')+' · '+week.audit.workingSets+' sets'))),
 h('small',null,'Tap a day for exercises, sets and reps.'),
 ...w.sessions.map((s,i)=>h('details',{key:index+':'+s.dayId,style:card},
 h('summary',{style:{cursor:'pointer',padding:'14px 0'}},h('strong',null,(i+1)+' · '+(INTENT[s.intent]??words(s.intent))),
 h('span',{style:{display:'block',marginLeft:18,color:'var(--osv)'}},s.exercises.length+' lifts · '+s.exercises.reduce((a,e)=>a+e.sets,0)+' sets · '+Math.ceil(w.audit.days.find(d=>d.dayId===s.dayId).seconds/60)+' min')),
 ...s.exercises.map((e,j)=>h('div',{key:j,style:{...line,borderTop:'1px solid var(--ov)',padding:'6px 0'}},
 h('span',null,exerciseName(screen,e.exerciseId??e.identity?.exerciseId)),
 h('strong',{style:{textAlign:'right',minWidth:78}},doseText(e)))))),
 ['ulppl','pplul'].includes(plan.preferences.split)&&A.spreadSessions&&h('small',null,A.forearmsOnLower?'Forearms allowed on lower days. Change in Advanced settings → Exercise selection.':'Forearm work stays on upper days.'),
 h('h3',{style:{margin:'12px 0 0'}},'Weekly direct sets'),
 h('small',null,'Week '+(index+1)+' · Lats and upper back overlap with Back. Zero means no direct sets.'),
 h('div',{style:card},rows.map(r=>h('div',{key:r.key,style:{display:'grid',gridTemplateColumns:'minmax(95px, 38%) 1fr 32px',gap:8,alignItems:'center',minHeight:36}},
 h('span',null,LABEL[r.key]??words(r.key)),h('div',{style:{height:8,background:'var(--schh)',borderRadius:9}},
 h('div',{style:{height:'100%',width:r.sets/max*100+'%',background:priorities[r.key]===1?'var(--p)':'var(--osv)',borderRadius:9}})),
 h('strong',{style:{textAlign:'right'}},r.sets)))));
}
function overview(plan){
 if(!plan?.weeks?.length)return null;
 const rows=plan.weeks.flatMap((w,i)=>{
   if(i&&w.blockId===plan.weeks[i-1].blockId&&w.phase===plan.weeks[i-1].phase&&!(w.phase==='peak'&&i===plan.weeks.length-1))return [];
   const lifts=w.sessions.flatMap(s=>s.exercises.filter(e=>e.prescription?.role==='primary_strength').map(e=>{
      const p=e.prescription,sets=p.strengthScheme?.rows;
      const name=EXERCISES.find(x=>x.id===e.exerciseId)?.name??e.exerciseId;
      return name+' · '+(sets?'top '+sets[0].reps[0]+(sets[0].reps[0]===1?' rep, ':' reps, ')+(sets.length-1)+' × '+sets[1].reps[0]+' back-off':e.sets+' × '+[...new Set(p.reps??[])].join('–'))+' · RIR '+(sets?.[0]?.rir??p.rir);
   }));
   return [h('div',{key:i,style:{display:'grid',gap:4,paddingTop:10}},h('strong',null,'Week '+(i+1)+' · '+words(w.phase)),...lifts.map((l,j)=>h('span',{key:j},l)))];
 });
 return h('details',{style:{borderRadius:16,background:'var(--scl)',padding:14,fontSize:14,lineHeight:1.45}},h('summary',{style:{fontWeight:700}},'Block preview · '+plan.weeks.length+' weeks'),rows);
}
function explain(r){
 const info=describeBuilderConstructionFailure(r),cause=r?.detail,slot=cause?.detail;
 if(cause?.reason==='REQUIRED_LIFT_UNAVAILABLE')return (EXERCISES.find(e=>e.id===slot.exerciseId)?.name??'A main lift')+' cannot be placed on day '+slot.dayId?.slice(1)+'. Check Strength lifts, available equipment and exclusions.';
 if(info?.deficits?.length){const d=info.deficits[0];return 'Week '+info.week+' fell short on '+(LABEL[d.id.split('.').pop()]??words(d.id))+': '+d.achieved+' of '+d.required+' sets in the closest attempt. '+(info.capacityClassification==='time_saturated_attempt'?'Review time per session.':'Review priorities, exercise exclusions or split.')+' Your draft is saved.'}
 return describeBuilderReviewRefusal(r)?.message??'Review your choices and try again.';
}
function equipment(){return builderDraft.equip?.list??EQUIPMENT_PRESETS[builderDraft.adv?.equipment??'full'].list;}
function rankSplits(keys,S){
 const A={...ADV_DEFAULTS,...builderDraft.adv},gear=new Set(equipment()),excluded=new Set(draftExclusions(A.excludedExerciseIds));
 const available=EXERCISES.filter(e=>(A.barbellCap||!e.flags.barbell)&&catalogExerciseEligible(e,gear,A.allowBodyweight,excluded));
 const focus=Object.keys(S.mus).filter(k=>S.mus[k]===1);
 const direct=new Set(available.flatMap(e=>Object.keys(e.muscles??{}).filter(m=>e.muscles[m].credit===1)));
 const missing=focus.filter(k=>!direct.has(k));
 return keys.map(k=>{
  const named=methodPolicyForSplit(k).mode==='pursuit_interpretation',p=placeLifts(k,S.days,builderDraft.lifts??(S.goal>0?effectiveLifts({state:{...S,split:k}}):null));
  const seeded=editBuilderTopology({split:null,anchors:[],phases:[{phase:'hypertrophy_accumulation',weeks:6}]},k,S.days).anchors;
  const lifts=seeded.length?seeded:p.anchors;
  const upper=p.days.filter(d=>LIFTS[0].fits.includes(d.intent)).length,lower=p.days.filter(d=>LIFTS[1].fits.includes(d.intent)).length;
  const limit=p.days.find(d=>lifts.filter(a=>d.id===a.dayId&&EXERCISES.find(e=>e.id===a.exerciseId)?.flags.barbell).length>A.barbellCap);
  const unavailable=lifts.find(a=>!available.some(ex=>ex.id===a.exerciseId));
  const groups=p.days.map(d=>previewDayMuscles(d.intent,k));
  const thin=groups.filter(g=>g.length&&g.filter(m=>direct.has(m)).length<2).length;
  const hits=focus.reduce((sum,k)=>sum+Math.min(2,groups.filter(g=>g.includes(k)&&direct.has(k)).length),0);
  const issue=!gear.size?'Select equipment':!available.length?'No eligible exercises':!seeded.length&&p.refused.length?'Reduce main lift frequency or change split':
    limit?'Day '+limit.id.slice(1)+' exceeds your barbell limit':unavailable?(EXERCISES.find(e=>e.id===unavailable.exerciseId)?.name??'Required lift')+' unavailable · check gym or exclusions':
    missing.length?'No direct option for '+missing.map(m=>LABEL[m]).join(', '):named&&S.kind===2?'Check Auto Coach compatibility':'';
  const target=S.days<=3?S.days:2;
  const score=(k===recommend(S.days)?3:0)-Math.abs(upper-target)-Math.abs(lower-target)-(issue?40:0)-(named?12:0)
    +(S.goal!==0&&upper>=2&&lower>=2?3:0)+(S.exp===0&&k==='full_body'?4:0)+hits*2-thin*4
    -(S.len<=35?groups.filter(g=>g.length>8).length:0)+(k==='glute_focus'&&focus.includes('glutes')?5:0);
  return {k,score,issue,reason:issue||(named?'Method sets its own lifts':upper+' bench days · '+lower+' squat days')+(focus.length?' · '+hits+' priority matches':'')};
 }).sort((a,b)=>b.score-a.score);
}
function startOptions(a){
 const S=a.state;
 return h('section',{style:{display:'grid',gap:10}},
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
 const best=ranked[0],current=ranked.find(x=>x.k===a.state.split);
 if(!best)return null;
 return h('section',{style:rowStyle,'aria-live':'polite'},
 h('strong',null,(best.issue?'Check split · ':'Suggested · ')+publicSplitName(best.k)),
 h('small',null,best.reason+' · '+equipment().length+' equipment types · '+a.state.len+' min cap'),
 current?.issue&&h('strong',{role:'alert'},publicSplitName(current.k)+' · '+current.issue),
 best.k!==current?.k&&h('button',{style:{...rowStyle,background:'var(--sch)'},onClick:()=>a.edit({split:best.k,splitPicked:true})},'Use '+publicSplitName(best.k)),
 current?.issue&&h('button',{style:{...rowStyle,background:'var(--sch)'},onClick:()=>a.ctx.go('BuilderEquipment')},'Review equipment'));
}
export class BuilderAdapter extends Adapter{
    constructor(ctx){
        super(ctx);
        const split=ctx.params?.split,days=split?(BUILDER_SPLITS[split]??[4]).find(d=>d>=2&&d<=6)??4:4;
        // Returning from Advanced settings resumes the same draft; a template
        // or a fresh "New program" starts a new one.
        if(builderDraft.state&&!split&&!ctx.params?.fresh)this.state={...builderDraft.state,review:null,msg:''};
        else{resetBuilderDraft();this.state={step:0,kind:1,goal:0,exp:1,days,len:60,splitPicked:!!split,split:split??recommend(days),mus:{},review:null,msg:''};}
        builderDraft.state=this.state;
        this.alive=true;this.reviewGeneration=0;
    }
    mount(){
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
                if(g){this.gyms=[g];builderDraft.equip=gymChoice(g);await this.ctx.refresh?.();}
            }
            return this.alive;
        }finally{this.leaving=false;}
    }
    unmount(){this.alive=false;this.reviewGeneration++;this.session.invalidatePlanSettingsReview?.();
    }
    setState(u){if(!this.alive)return;super.setState(u);builderDraft.state=this.state;}
    edit(u){
        const next={...this.state,...u};
        if(!next.splitPicked){
            const keys=Object.keys(BUILDER_SPLITS).filter(k=>k!=='custom'&&BUILDER_SPLITS[k].includes(next.days));
            u.split=rankSplits(keys,next)[0].k;
        }
        this.reviewGeneration++;this.session.invalidatePlanSettingsReview?.();this.setState({...u,review:null});}
    choices(){
        const S=this.state,A={...ADV_DEFAULTS,...builderDraft.adv},ops=['create_program','create_cycle','create_continuous'];
        const rotate=S.kind===2&&S.goal>0&&A.rotate===true;
        const phases=rotate?[[S.goal===2?'hypertrophy_accumulation':'strength_accumulation',4],[S.goal===2?'strength_accumulation':'intensification',4],['peak',2]]:S.kind===0?[[GOAL_PHASE[S.goal],6]]:S.kind===1?CYCLE[S.goal]:[[GOAL_PHASE[S.goal],6]];
        // Blocks edited by hand (cycle kind): used exactly, never silently replaced below.
        const authored=S.kind===1&&builderDraft.blocks?flattenBlocks(builderDraft.blocks):null;
        const name=publicSplitName(S.split)+' · '+S.days+' days',named=methodPolicyForSplit(S.split).mode==='pursuit_interpretation';
        const base={name,operation:ops[S.kind],...(S.kind===2?{preset:'auto_coach',goal:rotate?(S.goal===2?'powerbuilding':'strength'):S.goal===0?'hypertrophy':'manual'}:{}),
            experience:['novice','intermediate','advanced'][S.exp],volumeApproach:A.volumeApproach,minutes:S.len,barbellCap:A.barbellCap,
            equipment:[...(builderDraft.equip?.list??EQUIPMENT_PRESETS[A.equipment].list)],
            musclePriorities:Object.fromEntries(Object.entries(S.mus).filter(([,v])=>v).map(([k,v])=>[k,v===1?'high':'maintenance'])),
             spreadSessions:A.spreadSessions,forearmsOnLower:A.forearmsOnLower,allowBodyweight:A.allowBodyweight,allowTricepsOnLower:A.allowTricepsOnLower,allowSupersets:A.allowSupersets,includeWarmups:A.includeWarmups,
            automaticPairing:A.allowSupersets?A.automaticPairing:'none',strengthStyle:A.strengthStyle,
            ...(A.weeklyVolumeRamp==='flat'?{weeklyVolumeRamp:'flat'}:{}),...(A.maximumAccessorySets!=null?{maximumAccessorySets:A.maximumAccessorySets}:{}),
            ...(A.directMinimumSets?{directMinimumSets:{...A.directMinimumSets}}:{}),...(A.readinessMode!=='off'?{readinessMode:A.readinessMode}:{}),...(A.liveAdjustmentEnabled?{liveAdjustmentEnabled:true}:{}),...(A.adaptiveRestEnabled?{adaptiveRestEnabled:true}:{}),...(A.directSessionCaps?{directSessionCaps:{...A.directSessionCaps}}:{}),
            split:null,count:S.days,phases:named?[{phase:'hypertrophy_accumulation',weeks:NAMED_WEEKS[S.split]??6}]:authored??phases.map(([phase,weeks])=>{
                const style=rotate&&({strength_accumulation:A.strengthBlock,intensification:A.intenseBlock,peak:A.peakBlock})[phase];
                return {phase,weeks:rotate?weeks:A.blockWeeks??weeks,...(style?{strengthStyle:style}:{})};
            }),anchors:[],excludedExerciseIds:draftExclusions(A.excludedExerciseIds)};
        // Strength lifts step: our placement of the chosen main lifts, only where the
        // engine hasn't seeded the family's own anchors.
        const lifts=effectiveLifts({...builderDraft,state:S});
        const withLifts=q=>!named&&lifts&&!q.anchors.length?{...q,anchors:placeLifts(S.split,S.days,lifts).anchors}:q;
        const goalBuilt=withLifts(editBuilderTopology(base,S.split,S.days));
        // The family topology may seed its own method-specific anchors and phase.
        // A rejected intent must reach review() unchanged, however: replacing a
        // selected cycle/Auto Coach or goal with a fixed hypertrophy program
        // would create a different program without an explicit user choice.
        return goalBuilt;
    }
    async review(){
        if(!this.alive)return;const generation=++this.reviewGeneration;
        const q=this.choices(),n=normalizeBuilderChoices(q);
        if(methodPolicyForSplit(this.state.split).mode!=='pursuit_interpretation'){
            const bad=placeLifts(this.state.split,this.state.days,effectiveLifts({...builderDraft,state:this.state})).refused[0];
            if(bad){this.setState({review:null,msg:LIFTS.find(l=>l.key===bad.key).name+' has '+bad.reason+'. Edit Strength lifts or change the split.'});return;}
        }
        if(n.status==='builder_ready'){
            const conflict=n.input.days.find(d=>q.anchors.filter(a=>a.dayId===d.id&&EXERCISES.find(e=>e.id===a.exerciseId)?.flags.barbell).length>q.barbellCap);
            if(conflict){this.setState({review:null,msg:'Day '+conflict.id.slice(1)+' needs more barbell movements than you allow. Edit workout rules or strength lifts.'});return;}
        }
        if(n.status!=='builder_ready'){const why={REVIEWED_STRENGTH_ANCHORS_REQUIRED:'Select at least one main lift under Strength lifts to use a rotating strength or powerbuilding plan.',REQUIRED_LIFT_EXCLUDED:'A main lift is on your exclusion list. Open Advanced settings → Exclude exercises to remove the conflict.',BUILDER_PERCENTAGE_FINITE_PLAN_REQUIRED:'This method runs as a fixed program or cycle, not Auto Coach. Go back and pick one of those.',
            REVIEWED_PHASE_STRATEGY_REQUIRED:'This method runs as a fixed program or cycle, not Auto Coach. Go back and pick one of those.',
            FLAT_VOLUME_RAMP_ORDINARY_FINITE_HYPERTROPHY_REQUIRED:'A flat weekly ramp works only for a fixed hypertrophy program. Change it in Advanced, or pick that program type.',
            DIRECT_SESSION_CAPS_ORDINARY_FINITE_HYPERTROPHY_REQUIRED:'Session caps work only for a fixed hypertrophy program with no automatic pairing or custom exercises. Change them in Advanced.',
            DIRECT_MINIMUM_FINITE_HYPERTROPHY_REQUIRED:'Direct reference minimums require an ordinary finite hypertrophy program or cycle with optional recovery weeks. Change the minimums in Advanced.',
            PHASE_ACCESSORY_CAP_ORDINARY_FINITE_HYPERTROPHY_REQUIRED:'Per-block accessory caps require an ordinary finite cycle, hypertrophy blocks, and no automatic pairing or global accessory cap.',
            INVALID_REVIEWED_ATHLETE_DOSE_BOUNDS:'A direct minimum exceeds its reference ceiling. Lower the minimum or review the overall volume and muscle priority.',
            ACCESSORY_SET_CAP_ORDINARY_FINITE_HYPERTROPHY_REQUIRED:'The accessory set cap works only for a fixed hypertrophy program with a standard split and no automatic pairing. Change it in Advanced.'}[n.reason];
            this.setState({review:null,msg:why??'These choices don’t build · '+words(n.reason)});return;}
        this.setState({review:'pending',msg:''});
        const r=await this.run(()=>this.session.reviewCreatePlan({workspaceRevision:this.screen.workspaceRevision,operation:n.operation??q.operation,
            preferences:n.preferences,kind:n.kind,input:n.input,configuration:n.configuration,calendar:n.calendar}),{refresh:false});
        if(!this.alive||generation!==this.reviewGeneration)return;
        if(r?.status!=='operation_review'){this.setState({review:null,msg:r?.reason==='ACTIVE_WORKOUT_LOCK'?'Finish or end your workout first, then create the program.':explain(r)+(q.minutes<40?' Try fewer main lifts, another training day or a longer cap. Your cap stays at '+q.minutes+' min.':'')});return;}
        const selected=new Set(q.equipment),excluded=new Set(q.excludedExerciseIds);
        const incompatible=r.proposal.plan.weeks.some(w=>w.sessions.some(d=>d.exercises.some(e=>{
            const ex=EXERCISES.find(x=>x.id===e.exerciseId);
            return ex&&!catalogExerciseEligible(ex,selected,q.allowBodyweight,excluded);
        })));
        if(incompatible){this.setState({review:null,msg:'This plan requires unavailable equipment. Check your gym or choose a different split.'});return;}
        if(r.proposal.plan.weeks.some(w=>w.audit.days.some(d=>d.seconds>q.minutes*60))){
            this.setState({review:null,msg:'A session exceeds your cap. Edit time, split or main lifts.'});return;
        }
        this.setState({review:r});
    }
    async create(){
        const rv=this.state.review;if(!rv||rv==='pending')return;
        const r=await this.run(()=>this.session.acceptPlanSettings({accepted:true,fingerprint:rv.approvalFingerprint}));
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
        const weeks=this.choices().phases.reduce((n,p)=>n+p.weeks,0),splits=Object.keys(BUILDER_SPLITS).filter(k=>k!=='custom'&&BUILDER_SPLITS[k].includes(S.days));
        const ranked=[2,3,4].includes(step)?rankSplits(splits,S):[];
        return {
            start:step===0?startOptions(this):null,fit:[2,3,4].includes(step)?suggestion(this,ranked):null,
            step,earlyLifts:step===3&&S.goal!==0?h('button',{style:rowStyle,onClick:()=>this.ctx.go('StrengthPriorities')},h('strong',null,'Choose main lifts'),h('small',null,'Set lift frequency to check which splits fit.')):null,
            weekReview:rv?h(WeekReview,{key:rv.approvalFingerprint,plan:rv.proposal.plan,screen:this.screen,priorities:S.mus}):null,
            overview:step===5?h("div",{style:{display:"grid",gap:8}},rulesSummary(this),S.kind===1&&methodPolicyForSplit(S.split).mode!=='pursuit_interpretation'&&h(Timeline,{blocks:builderDraft.blocks??builderCycleDefaults(),choose:i=>this.ctx.go('CycleEditor',{block:String(i)})}),preview&&h('div',{role:'status',style:rowStyle},preview),overview(rv?.proposal?.plan)):null,nextLabel:this.returning?'Return to review':S.quick&&step===2?'Review program':'Next',
            jump:n=>{this.returning=true;this.edit({step:n});},
            links:step===5?h('div',{style:{display:'grid',gap:6}},...[[0,['Fixed program','Cycle','Auto Coach'][S.kind]],[1,['Hypertrophy','Strength','Powerbuilding'][S.goal]+' · '+['New','Intermediate','Advanced'][S.exp]],[3,publicSplitName(S.split)],[4,Object.entries(S.mus).filter(([,v])=>v).map(([k,v])=>(v===1?'+ ':'− ')+LABEL[k]).join(', ')||'Muscle priorities']].map(([n,t])=>h('button',{key:n,onClick:()=>{this.returning=true;this.edit({step:n})},style:{display:'flex',gap:10,justifyContent:'space-between',background:'var(--scl)',padding:13,borderRadius:16,color:'var(--os)',textAlign:'left',fontSize:15}},t,h('span',{style:{color:'var(--p)'}},'Edit')))):null,
            sT:step===0,s0:step===1,s1:step===2,s2:step===3,s3:step===4,s4:step===5,notLast:step<5,
            kinds:[['Fixed program','One block that repeats. You change it when you want to.'],['Cycle','Blocks in phases, e.g. hypertrophy → strength → peak, with deloads.'],['Auto Coach','Continuous training. Each block is drafted from your results; you approve every change.']]
                .map((k,i)=>({t:k[0],d:k[1],...sel(S.kind===i),pick:()=>set({kind:i})})),
            eqSum:equipSummary(),isCycle:S.kind===1&&methodPolicyForSplit(S.split).mode!=='pursuit_interpretation',
            cycSum:blocksSummary(builderDraft.blocks??builderCycleDefaults()??[])+' · '+(builderDraft.blocks??builderCycleDefaults()??[]).map(b=>words(b.phase).replace(' accumulation','')).join(' → '),
            liftSum:(()=>{if(methodPolicyForSplit(S.split).mode==='pursuit_interpretation')return 'Set by '+publicSplitName(S.split);
                const lifts=effectiveLifts({...builderDraft,state:S}),on=LIFTS.filter(l=>lifts?.[l.key]?.on);
                return on.length?on.map(l=>l.name+' '+lifts[l.key].n+'×').join(' · '):'Main lifts, importance and days per week';})(),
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
            splits:step!==3?[]:ranked.map(({k,reason,score},i)=>({t:(i+1)+'. '+publicSplitName(k),d:splitDesc(k,S.days)+' · '+reason,rec:i===0&&score>-10,...sel(S.split===k),pick:()=>set({split:k,splitPicked:true})})),
            musc:MUSCLES.map(([t,k])=>{const v=S.mus[k]||0;
                return {t,stLbl:['normal','focus','reduce'][v],icon:['','+ ','− '][v],r:v===1?'12px':'999px',bg:v===1?'var(--p)':(v===2?'var(--tc)':'var(--sch)'),fg:v===1?'var(--op)':(v===2?'var(--otc)':'var(--os)'),
                    tap:()=>set({mus:{...S.mus,[k]:(v+1)%3}})};}),
            sum:[{v:S.days+'×',l:'per week'},{v:S.exact?S.len+' min':duration(S.len).split(' min')[0]+' min',l:S.exact?'hard cap':'cap '+S.len+' min'},S.kind===0?{v:weeks+' wk',l:'repeats'}:S.kind===1?{v:weeks+' wk',l:(n=>n+(n===1?' block':' blocks'))(this.choices().phases.filter(p=>p.phase!=='recovery').length)}:{v:'Ongoing',l:'blocks you approve'}],
            focusCount:Object.values(S.mus).filter(v=>v===1).length,
            preview:'',create:()=>void this.create(),createOff:!rv||this.busy,createOp:rv&&!this.busy?'1':'.5'
        };
    }
}
