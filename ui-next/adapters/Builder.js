// New program — board Builder (+ Tablet). Six steps map onto the engine's
// builder choices (normalizeBuilderChoices); reaching the review step runs
// reviewCreatePlan, whose dose ledger fills "Weekly direct sets" and whose
// first session is the Day 1 preview. Create = acceptPlanSettings → Plan.
// Equipment, session cap and strength style come from the current plan when
// there is one (BuilderAdvanced edits them; not ported yet).
import {createElement as h} from 'react';
import {describeBuilderConstructionFailure,describeBuilderReviewRefusal} from '../../rewrite-engine/browser-builder-choices.mjs';
import {EXERCISES} from '../../modules/next-engine/exercise-db.js';
import {catalogExerciseEligible} from '../../rewrite-engine/catalog-contract.mjs';
import {Adapter} from '../board.js';
import {normalizeBuilderChoices,editBuilderTopology,builderDays,BUILDER_SPLITS} from '../../rewrite-engine/browser-builder-choices.mjs';
import {methodPolicyForSplit,publicSplitName} from '../../modules/next-engine/method-policy.js';
import {exerciseName,doseText} from '../models/today.mjs';
import {placeLifts,LIFTS} from '../models/strength-lifts.mjs';
import {equipSummary} from '../screens/builder-equipment.js';
import {flattenBlocks,blocksSummary} from '../screens/cycle-editor.js';
import {builderDraft,resetBuilderDraft,ADV_DEFAULTS,EQUIPMENT_PRESETS} from '../models/builder-draft.mjs';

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
export const CYCLE=[[['hypertrophy_accumulation',5],['mixed_accumulation',4]],[['hypertrophy_accumulation',4],['strength_accumulation',4],['peak',2]],[['hypertrophy_accumulation',5],['strength_accumulation',4]]];
const LENS=[40,60,90,120,150,75];
const duration=m=>({40:'20–40 min',60:'40–60 min',90:'60–90 min',120:'90–120 min',150:'120+ min (150 max)',75:'75 min exact cap'})[m]; // engine floor is 40 min (ENGINE-HANDOFF 17)
const recommend=days=>days<=3?'full_body':days===4?'upper_lower':days===5?'ulppl':'ppl';
const words=r=>String(r??'').toLowerCase().replace(/_/g,' ');

// Default blocks for the cycle editor: the goal's preset cycle.
export function builderCycleDefaults(){const S=builderDraft.state;if(!S)return null;const A={...ADV_DEFAULTS,...builderDraft.adv};
    return CYCLE[S.goal].map(([phase,weeks])=>({phase,weeks:A.blockWeeks??weeks,deload:false}));}

function dayReview(plan){
 const first=plan?.weeks?.[0];if(!first)return null;
 const A={...ADV_DEFAULTS,...builderDraft.adv};
 return h('section',{style:{background:'var(--scl)',padding:14,borderRadius:18,display:'grid',gap:8,fontSize:14}},
 h('strong',null,'Week 1 · '+first.audit.workingSets+' working sets'),
 ...first.sessions.map((s,i)=>h('div',{key:s.dayId,style:{display:'flex',justifyContent:'space-between',gap:10}},
 h('span',null,(i+1)+' · '+(INTENT[s.intent]??words(s.intent))),h('span',null,s.exercises.length+' lifts · '+s.exercises.reduce((a,e)=>a+e.sets,0)+' sets · '+Math.ceil(first.audit.days.find(d=>d.dayId===s.dayId).seconds/60)+' min'))),
 ['ulppl','pplul'].includes(plan.preferences.split)&&A.spreadSessions&&h('small',null,A.forearmsOnLower?'Forearms allowed on lower days. Change in Advanced settings → Exercise selection.':'Forearm work stays on upper days.'));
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
function rankSplits(keys,S){
 const A={...ADV_DEFAULTS,...builderDraft.adv},gear=new Set(builderDraft.equip?.list??EQUIPMENT_PRESETS[A.equipment].list),excluded=new Set(A.excludedExerciseIds??[]);
 return keys.map(k=>{
  const named=methodPolicyForSplit(k).mode==='pursuit_interpretation',p=placeLifts(k,S.days,builderDraft.lifts);
  const upper=p.days.filter(d=>LIFTS[0].fits.includes(d.intent)).length,lower=p.days.filter(d=>LIFTS[1].fits.includes(d.intent)).length;
  const limit=p.days.some(d=>p.anchors.filter(a=>d.id===a.dayId&&EXERCISES.find(e=>e.id===a.exerciseId)?.flags.barbell).length>A.barbellCap);
  const unavailable=p.anchors.some(a=>{const ex=EXERCISES.find(e=>e.id===a.exerciseId);return !ex||!catalogExerciseEligible(ex,gear,A.allowBodyweight,excluded)});
  const issue=named?(S.kind===2?'Check Auto Coach compatibility':'Uses its own main lifts'):p.refused.length?'Main lift frequency needs review':limit?'Review barbell limit':unavailable?'Check equipment and exclusions':'';
  const target=S.days<=3?S.days:2;
  const score=(k===recommend(S.days)?3:0)-Math.abs(upper-target)-Math.abs(lower-target)-(issue?20:0)+(S.goal!==0&&upper>=2&&lower>=2?3:0)+(S.exp===0&&k==='full_body'?4:0);
  return {k,score,reason:issue||upper+' bench '+(upper===1?'day':'days')+' · '+lower+' squat '+(lower===1?'day':'days')};
 }).sort((a,b)=>b.score-a.score);
}
export class BuilderAdapter extends Adapter{
    constructor(ctx){
        super(ctx);
        const split=ctx.params?.split,days=split?(BUILDER_SPLITS[split]??[4]).find(d=>d>=2&&d<=6)??4:4;
        // Returning from Advanced settings resumes the same draft; a template
        // or a fresh "New program" starts a new one.
        if(builderDraft.state&&!split&&!ctx.params?.fresh)this.state={...builderDraft.state,review:null,msg:''};
        else{resetBuilderDraft();this.state={step:0,kind:1,goal:0,exp:1,days,len:60,split:split??recommend(days),mus:{},review:null,msg:''};}
        builderDraft.state=this.state;
        this.alive=true;this.reviewGeneration=0;
    }
    mount(){if(this.state.step===5)void this.review();}
    unmount(){this.alive=false;this.reviewGeneration++;this.session.invalidatePlanSettingsReview?.();
    }
    setState(u){if(!this.alive)return;super.setState(u);builderDraft.state=this.state;}
    edit(u){this.reviewGeneration++;this.session.invalidatePlanSettingsReview?.();this.setState({...u,review:null});}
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
            }),anchors:[],excludedExerciseIds:[...(A.excludedExerciseIds??[])]};
        // Strength lifts step: our placement of the chosen main lifts, only where the
        // engine hasn't seeded the family's own anchors.
        const withLifts=q=>!named&&builderDraft.lifts&&!q.anchors.length?{...q,anchors:placeLifts(S.split,S.days,builderDraft.lifts).anchors}:q;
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
            const bad=placeLifts(this.state.split,this.state.days,builderDraft.lifts).refused[0];
            if(bad){this.setState({review:null,msg:LIFTS.find(l=>l.key===bad.key).name+' has '+bad.reason+'. Edit Strength lifts or change the split.'});return;}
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
        if(r?.status!=='operation_review'){this.setState({review:null,msg:r?.reason==='ACTIVE_WORKOUT_LOCK'?'Finish or end your workout first, then create the program.':explain(r)});return;}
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
        const ledger=rv?.proposal?.diff?.[0]?.doseComparison?.ledger??[];
        const direct=ledger.filter(x=>x.id.startsWith('direct.')).map(x=>({k:x.id.slice(7),v:Math.round((Number(x.after)||0)/1000)}));
        const prio=S.mus,rows=direct.filter(x=>x.v>0||prio[x.k]).sort((a,b)=>(prio[b.k]===1)-(prio[a.k]===1)||b.v-a.v).slice(0,Math.max(8,Object.values(prio).filter(Boolean).length));
        const day1=rv?.proposal?.plan?.weeks?.[0]?.sessions?.[0];
        const preview=day1?'Day 1 preview: '+day1.exercises.slice(0,6).map(e=>exerciseName(this.screen,e.exerciseId??e.identity?.exerciseId)+' '+doseText(e).replace(' × ','×')).join(' · '):
            S.review==='pending'?'Building your first block…':S.msg||'';
        const weeks=this.choices().phases.reduce((n,p)=>n+p.weeks,0),splits=Object.keys(BUILDER_SPLITS).filter(k=>k!=='custom'&&BUILDER_SPLITS[k].includes(S.days));
        return {
            overview:step===5?h("div",{style:{display:"grid",gap:8}},dayReview(rv?.proposal?.plan),overview(rv?.proposal?.plan)):null,nextLabel:this.returning?'Return to review':'Next',
            jump:n=>{this.returning=true;this.edit({step:n});},
            links:step===5?h('div',{style:{display:'grid',gap:6}},...[[0,['Fixed program','Cycle','Auto Coach'][S.kind]],[1,['Hypertrophy','Strength','Powerbuilding'][S.goal]+' · '+['New','Intermediate','Advanced'][S.exp]],[3,publicSplitName(S.split)],[4,Object.entries(S.mus).filter(([,v])=>v).map(([k,v])=>(v===1?'+ ':'− ')+LABEL[k]).join(', ')||'Muscle priorities']].map(([n,t])=>h('button',{key:n,onClick:()=>{this.returning=true;this.edit({step:n})},style:{display:'flex',gap:10,justifyContent:'space-between',background:'var(--scl)',padding:13,borderRadius:16,color:'var(--os)',textAlign:'left',fontSize:15}},t,h('span',{style:{color:'var(--p)'}},'Edit')))):null,
            sT:step===0,s0:step===1,s1:step===2,s2:step===3,s3:step===4,s4:step===5,notLast:step<5,
            kinds:[['Fixed program','One block that repeats. You change it when you want to.'],['Cycle','Blocks in phases, e.g. hypertrophy → strength → peak, with deloads.'],['Auto Coach','Continuous training. Each block is drafted from your results; you approve every change.']]
                .map((k,i)=>({t:k[0],d:k[1],...sel(S.kind===i),pick:()=>set({kind:i})})),
            eqSum:equipSummary(),isCycle:S.kind===1&&methodPolicyForSplit(S.split).mode!=='pursuit_interpretation',
            cycSum:blocksSummary(builderDraft.blocks??builderCycleDefaults()??[]),
            liftSum:(()=>{if(methodPolicyForSplit(S.split).mode==='pursuit_interpretation')return 'Set by '+publicSplitName(S.split);
                const on=LIFTS.filter(l=>builderDraft.lifts?.[l.key]?.on);
                return on.length?on.map(l=>l.name+' '+builderDraft.lifts[l.key].n+'×').join(' · '):'Main lifts, importance and days per week';})(),
            stepTxt:(step+1)+' of 6',bars:[0,1,2,3,4,5].map(i=>i<=step?'var(--p)':'var(--schh)'),
            back:()=>{if(this.returning){this.returning=false;this.edit({step:5});void this.review()}else if(step>0)this.edit({step:step-1})},backFg:step>0?'var(--p)':'var(--ol)',
            next:()=>{const n=this.returning?5:Math.min(5,step+1);this.returning=false;this.setState({step:n});if(n===5&&!S.review)void this.review();},
            goals:[['Hypertrophy','Build muscle. Moderate reps, volume drives progress.'],['Strength','Get stronger on the big lifts. Heavier top sets, lower reps.'],['Powerbuilding','Both: strength blocks around hypertrophy work.']]
                .map((g,i)=>({t:g[0],d:g[1],...sel(S.goal===i),pick:()=>set({goal:i})})),
            hasExperience:S.fromSetup&&!this.editLevel,levelName:['New','Intermediate','Advanced'][S.exp],changeLevel:()=>{this.editLevel=true;this.forceUpdate()},
            exp:['New','Intermediate','Advanced'].map((t,i)=>({t,on:S.exp===i?'true':'false',bg:S.exp===i?'var(--s)':'transparent',pick:()=>set({exp:i})})),
            days:[2,3,4,5,6].map((d,i)=>{const on=S.days===d;return {t:d,on:on?'true':'false',bg:on?'var(--p)':'var(--sch)',fg:on?'var(--op)':'var(--os)',
                r:on?'16px':(i===0?'28px 8px 8px 28px':i===3?'8px 28px 28px 8px':'8px'),
                pick:()=>set({days:d,split:BUILDER_SPLITS[S.split].includes(d)?S.split:recommend(d)})};}),
            lens:LENS.map(m=>({t:duration(m),...pill(S.len===m),pick:()=>set({len:m})})),
            splits:step!==3?[]:rankSplits(splits,S).map(({k,reason,score},i)=>({t:(i+1)+'. '+publicSplitName(k),d:splitDesc(k,S.days)+' · '+reason,rec:i===0&&score>-10,...sel(S.split===k),pick:()=>set({split:k})})),
            musc:MUSCLES.map(([t,k])=>{const v=S.mus[k]||0;
                return {t,stLbl:['normal','focus','reduce'][v],icon:['','+ ','− '][v],r:v===1?'12px':'999px',bg:v===1?'var(--p)':(v===2?'var(--tc)':'var(--sch)'),fg:v===1?'var(--op)':(v===2?'var(--otc)':'var(--os)'),
                    tap:()=>set({mus:{...S.mus,[k]:(v+1)%3}})};}),
            sum:[{v:S.days+'×',l:'per week'},{v:duration(S.len).split(' min')[0]+' min',l:'cap '+S.len+' min'},S.kind===0?{v:weeks+' wk',l:'repeats'}:S.kind===1?{v:weeks+' wk',l:(n=>n+(n===1?' block':' blocks'))(this.choices().phases.filter(p=>p.phase!=='recovery').length)}:{v:'Ongoing',l:'blocks you approve'}],
            rev:rows.map(r=>({m:LABEL[r.k]??r.k,v:r.v,w:Math.min(100,r.v/20*100)+'%',c:prio[r.k]===1?'var(--p)':(prio[r.k]===2?'#C9A35A':'var(--ov)')})),
            focusCount:Object.values(S.mus).filter(v=>v===1).length,
            preview,create:()=>void this.create(),createOff:!rv||this.busy,createOp:rv&&!this.busy?'1':'.5'
        };
    }
}
